/**
 * Lógica de las misiones diarias y los logros: avance, cobro, racha y lo que se guarda (orbita_mis).
 * Cuando una misión se completa avisa con el aviso missionReady; la pantalla de misiones lo muestra.
 */
import { tutorialState } from '../core/run-state.js';
import { MIS_ACH, MIS_DAILY } from '../data/missions.js';
import { emit } from '../core/events.js';
import { PLANETS_P } from './planets.js';
import { COIN_RINGS, LEVELS } from '../data/levels.js';
import { doblesHechos, lvStarsGot, setDoblesHechos } from './progress.js';

var MIS = null;

/**
 * Fecha local como texto `AAAA-MM-DD`, que identifica el día de las misiones.
 *
 * @param {number} [dayOffset] Días a sumar (por ejemplo -1 para ayer).
 * @returns {string} La fecha.
 */
function misToday(dayOffset) {
  const date = new Date();
  if (dayOffset) {
    date.setDate(date.getDate() + dayOffset);
  }
  return (
    date.getFullYear() +
    '-' +
    String(date.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(date.getDate()).padStart(2, '0')
  );
}

/**
 * Carga el progreso guardado la primera vez (con valores por defecto para campos faltantes) y
 * sortea las misiones del día si cambió la fecha.
 *
 * @returns {object} El progreso `MIS`.
 */
function misLoad() {
  if (!MIS) {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem('orbita_mis') || '{}') || {};
    } catch (e) {
      saved = {};
    }
    MIS = Object.assign(
      {
        polvo: 0,
        day: '',
        daily: [],
        bonus: false,
        streak: 0,
        lastBonus: '',
        st: { perf: 0, onda: 0 },
        ach: {},
        tierraLv: [],
        planetsWon: [],
        lvWon: [],
        andro1: false,
        sol: false,
        factSeen: false,
      },
      saved,
    );
  }
  misRoll();
  return MIS;
}

/** Guarda el estado de las misiones (`MIS`) en el navegador. */
function misSave() {
  try {
    localStorage.setItem('orbita_mis', JSON.stringify(MIS));
  } catch (e) {}
}

/**
 * Sortea las tres misiones del día, una por grupo. El sorteo sale de un hash de la fecha, así que
 * es el mismo durante todo el día aunque se recargue la página.
 */
function misRoll() {
  const day = misToday();
  if (MIS.day === day && MIS.daily.length === 3) {
    return;
  }
  MIS.day = day;
  MIS.bonus = false;
  let hash = 7;
  for (const char of day) {
    hash = (hash * 31 + char.charCodeAt(0)) | 0;
  }
  MIS.daily = [0, 1, 2].map(group => {
    const candidates = MIS_DAILY.filter(mission => mission.g === group);
    return { id: candidates[Math.abs(hash >> (group * 4)) % candidates.length].id, p: 0, c: false };
  });
  misSave();
}

/** Busca la definición de una misión por su id. */
const misDef = id => MIS_DAILY.find(mission => mission.id === id);

/**
 * Avanza las misiones diarias que esperan este evento y avisa en pantalla si alguna se completa.
 * No cuenta durante el tutorial.
 *
 * @param {string} eventName Evento: 'perf', 'streak3', 'reach', 'ring', 'star', 'win', 'onda', 'power'.
 * @param {number} [value] Valor alcanzado, para misiones de mejor marca (`max`); si falta, suma uno.
 */
function misEvent(eventName, value) {
  if (tutorialState.tutorial) {
    return;
  }
  misLoad();
  if (eventName === 'perf') {
    MIS.st.perf = (MIS.st.perf || 0) + 1;
  }
  if (eventName === 'onda') {
    MIS.st.onda = (MIS.st.onda || 0) + 1;
  }
  let hasNewlyCompleted = false;
  for (const mission of MIS.daily) {
    const definition = misDef(mission.id);
    if (!definition || definition.ev !== eventName || mission.c) {
      continue;
    }
    const wasComplete = mission.p >= definition.n;
    mission.p = Math.min(
      definition.n,
      definition.max ? Math.max(mission.p, value || 0) : mission.p + 1,
    );
    if (!wasComplete && mission.p >= definition.n) {
      hasNewlyCompleted = true;
    }
  }
  misSave();
  if (hasNewlyCompleted) {
    emit('missionReady');
  }
}

/**
 * Registra que se escapó de un nivel, para los logros (niveles con la Tierra, planetas usados,
 * Andrómeda en un intento, llegar al Sol) y la misión diaria de ganar.
 *
 * @param {number} levelIndex Índice del nivel ganado.
 * @param {string} [planet] Id del planeta usado; por defecto 'tierra'.
 * @param {number} tries Intentos usados en ese nivel.
 */
function misWin(levelIndex, planet, tries) {
  if (tutorialState.tutorial) {
    return;
  }
  misLoad();
  const addOnce = (list, item) => {
    if (!list.includes(item)) {
      list.push(item);
    }
  };
  addOnce(MIS.lvWon, levelIndex);
  addOnce(MIS.planetsWon, planet || 'tierra');
  if ((planet || 'tierra') === 'tierra') {
    addOnce(MIS.tierraLv, levelIndex);
  }
  if (levelIndex === 2 && tries === 1) {
    MIS.andro1 = true;
  }
  if (levelIndex === 7) {
    MIS.sol = true;
  }
  misEvent('win');
}

/**
 * Indica si hay algo listo para cobrar (misión, premio del día o logro), para marcar el botón.
 *
 * @returns {boolean} true si hay premios sin cobrar.
 */
function misReady() {
  misLoad();
  if (MIS.daily.some(mission => !mission.c && mission.p >= (misDef(mission.id) || { n: 1 }).n)) {
    return true;
  }
  if (!MIS.bonus && MIS.daily.every(mission => mission.c)) {
    return true;
  }
  return MIS_ACH.some(achievement => {
    const [current, goal] = achProg(achievement);
    return current >= goal && !MIS.ach[achievement.id];
  });
}

/**
 * Progreso de un logro.
 *
 * @param {object} achievement Logro de `MIS_ACH`.
 * @returns {Array} [valor actual, meta, texto de progreso para mostrar].
 */
function achProg(achievement) {
  const progress = MIS;
  switch (achievement.id) {
    case 'tierra8':
      return [progress.tierraLv.length, 8, progress.tierraLv.length + ' / 8 niveles'];
    case 'cada':
      return [
        progress.planetsWon.length,
        PLANETS_P.length,
        progress.planetsWon.length + ' de ' + PLANETS_P.length + ' planetas',
      ];
    case 'andro1':
      return [progress.andro1 ? 1 : 0, 1, achievement.d];
    case 'seis': {
      const [bestCount, levelIndex] = findBestStarLevel();
      return [
        bestCount >= 6 ? 1 : 0,
        1,
        levelIndex >= 0 && LEVELS[levelIndex]
          ? LEVELS[levelIndex].name + ' · ' + bestCount + ' de 6'
          : 'Todas las de un mismo nivel',
      ];
    }
    case 'perf100':
      return [
        Math.min(100, progress.st.perf || 0),
        100,
        (progress.st.perf || 0) >= 100
          ? achievement.d
          : Math.min(100, progress.st.perf || 0) + ' de 100',
      ];
    case 'ondas20':
      return [
        Math.min(20, progress.st.onda || 0),
        20,
        Math.min(20, progress.st.onda || 0) + ' de 20 · ' + achievement.d,
      ];
    case 'todos':
      return [progress.lvWon.length, 8, progress.lvWon.length + ' de 8 galaxias'];
    case 'sol':
      return [progress.sol ? 1 : 0, 1, achievement.d];
  }
  return [0, 1, ''];
}

/**
 * Busca el nivel donde se han recogido más estrellas.
 *
 * @returns {number[]} [estrellas recogidas, índice del nivel] (índice -1 si no hay ninguna).
 */
function findBestStarLevel() {
  let best = 0,
    bestLevel = -1;
  COIN_RINGS.forEach((coinRings, levelIndex) => {
    if (!coinRings) {
      return;
    }
    const gotStars = lvStarsGot(levelIndex);
    let count = 0;
    coinRings.forEach(ring => {
      if (gotStars.includes(ring)) {
        count++;
      }
    });
    if (count > best) {
      best = count;
      bestLevel = levelIndex;
    }
  });
  return [best, bestLevel];
}

/**
 * Cuenta un salto doble hecho (fuera del tutorial) y avanza la misión de poderes.
 */
function noteDouble() {
  if (tutorialState.tutorial) {
    return;
  }
  misEvent('power');
  setDoblesHechos(doblesHechos + 1);
  try {
    localStorage.setItem('orbita_p1_dobles', String(doblesHechos));
  } catch (e) {}
}

export {
  MIS,
  achProg,
  misDef,
  misEvent,
  misLoad,
  misReady,
  misRoll,
  misSave,
  misToday,
  misWin,
  noteDouble,
};
