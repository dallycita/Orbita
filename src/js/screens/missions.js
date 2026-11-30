/**
 * Misiones diarias, logros y polvo estelar: progreso guardado, panel de Misiones y sus dibujos.
 * Estrellas = habilidad (desbloquean); polvo estelar = constancia (compra). Hay tres misiones
 * diarias que cambian a medianoche. El progreso vive en `MIS` (localStorage `orbita_mis`).
 */
import { buzz } from '../core/display.js';
import { AC, ROOT, noise } from '../audio/engine.js';
import { PLANETS_P, curPlanet } from '../game/planets.js';
import { time } from '../core/run-state.js';

import { COIN_RINGS } from '../data/levels.js';

import { MIS_ACH, MIS_FACT } from '../data/missions.js';
import { settings } from '../core/settings.js';
import { PLGL, planetThumb } from '../render/planets.js';
import { uiGlass, uiTone } from '../audio/ui-sounds.js';
import { lvStarsGot } from '../game/progress.js';
import { MIS, achProg, misDef, misLoad, misRoll, misSave, misToday } from '../game/missions.js';
import { emit, on } from '../core/events.js';
import { elHome } from '../core/dom.js';
import { misMoons } from '../render/mission-icons.js';

/**
 * Ícono SVG de cristales de polvo estelar. Cada llamada usa un id de degradado distinto para que
 * varios íconos en la misma página no compartan el mismo `<linearGradient>`.
 *
 * @returns {string} Fragmento SVG.
 */
function buildCrystalIcon() {
  return (
    '<defs><linearGradient id="mcg' +
    (buildCrystalIcon.n = (buildCrystalIcon.n || 0) + 1) +
    '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8fffb"/><stop offset="1" stop-color="#3fc7b8"/></linearGradient></defs><path d="M9 3.0 L13.030000000000001 9.5 L9 16.0 L4.97 9.5Z" fill="url(#mcg' +
    buildCrystalIcon.n +
    ')"/><path d="M17.5 10.3 L20.104 14.5 L17.5 18.7 L14.896 14.5Z" fill="url(#mcg' +
    buildCrystalIcon.n +
    ')"/><path d="M10.5 16.2 L12.236 19 L10.5 21.8 L8.764 19Z" fill="#bff3ec"/>'
  );
}
var openAchievement = null;
var activeTab = 'diarias';
var countdownTimer = null;
var misOpen = false;
var tabSwitchDirection = 0;
/**
 * Aviso durante la partida: el ícono de las misiones aparece un instante arriba con la nueva
 * estrella encendida, con un tono suave.
 */
function showMissionPing() {
  let pingEl = document.getElementById('misping');
  if (!pingEl) {
    pingEl = document.createElement('div');
    pingEl.id = 'misping';
    pingEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(pingEl);
  }
  pingEl.innerHTML = '<svg viewBox="0 0 100 100">' + misMoons() + '</svg>';
  pingEl.classList.remove('go');
  // Leer el tamaño fuerza un reflujo para que la animación `.go` vuelva a empezar.
  void pingEl.offsetWidth;
  pingEl.classList.add('go');
  if (AC && !settings.muted) {
    try {
      const now = AC.currentTime;
      [19, 24].forEach((semitone, i) =>
        uiTone(ROOT * 2 * Math.pow(2, semitone / 12), now + i * 0.07, 0.6, 0.03),
      );
    } catch (e) {}
  }
}
/**
 * Racha de días seguidos con el premio diario cobrado; se pierde si se salta un día.
 *
 * @returns {number} Días de racha.
 */
function getStreakDays() {
  return MIS.lastBonus === misToday() || MIS.lastBonus === misToday(-1) ? MIS.streak : 0;
}
/**
 * Tiempo que falta para medianoche, cuando cambian las misiones.
 *
 * @returns {string} Texto `HH:MM:SS`.
 */
function getTimeUntilMidnight() {
  const now = new Date(),
    midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  let seconds = Math.max(0, Math.floor((midnight - now) / 1000));
  const hours = Math.floor(seconds / 3600);
  seconds -= hours * 3600;
  const minutes = Math.floor(seconds / 60);
  return (
    String(hours).padStart(2, '0') +
    ':' +
    String(minutes).padStart(2, '0') +
    ':' +
    String(seconds - minutes * 60).padStart(2, '0')
  );
}
let elMis;
/**
 * Abre el panel de Misiones sobre el inicio y actualiza cada segundo la cuenta regresiva (y las
 * misiones si pasa la medianoche con el panel abierto).
 */
function openMissions() {
  misLoad();
  misOpen = true;
  counterAnimation.v = null;
  misWhoosh(true);
  if (elMis) {
    elMis.classList.remove('still');
    clearTimeout(openMissions.st);
    openMissions.st = setTimeout(() => {
      if (misOpen) {
        elMis.classList.add('still');
      }
    }, 520);
  }
  if (elHome) {
    elHome.classList.add('off');
  }
  if (elMis) {
    elMis.classList.remove('off', 'out');
  }
  renderMissions();
  clearInterval(countdownTimer);
  countdownTimer = setInterval(() => {
    const timeEl = elMis && elMis.querySelector && elMis.querySelector('.mtime');
    if (timeEl) {
      timeEl.textContent = getTimeUntilMidnight();
    }
    if (MIS.day !== misToday()) {
      misRoll();
      renderMissions();
    }
  }, 1000);
}
/**
 * Sonido de abrir o cerrar el panel: un soplo filtrado que sube o baja, con un tono.
 *
 * @param {boolean} isOpening true al abrir, false al cerrar.
 */
function misWhoosh(isOpening) {
  if (!AC || settings.muted) {
    return;
  }
  try {
    noise(0.4, isOpening ? 500 : 2600, isOpening ? 2600 : 500, 0.1, 'bandpass');
    uiTone(
      ROOT * 2 * Math.pow(2, (isOpening ? 19 : 12) / 12),
      AC.currentTime + (isOpening ? 0.12 : 0),
      0.7,
      0.025,
    );
  } catch (e) {}
}
/** Cierra la pantalla de misiones y detiene su cuenta atrás. */
function closeMissions() {
  if (!misOpen) {
    return;
  }
  clearInterval(countdownTimer);
  misOpen = false;
  misWhoosh(false);
  if (elMis) {
    elMis.classList.add('out');
  }
  setTimeout(() => {
    if (!misOpen && elMis) {
      elMis.classList.add('off');
    }
  }, 320);
  emit('homeChanged');
  if (elHome) {
    elHome.classList.remove('off');
  }
}
/**
 * Arpegio de cobrar un premio. Hoy el juego no lo llama (el mismo arpegio está dentro de
 * `playClaimBurst`); se conserva porque la prueba de audio lo ejerce. Ver docs/pendientes.
 *
 * @param {boolean} isBig true para el arpegio largo (logros y premio del día).
 */
function misClaimSound(isBig) {
  if (!AC || settings.muted) {
    return;
  }
  try {
    const now = AC.currentTime;
    (isBig ? [12, 16, 19, 24, 28] : [19, 24, 28]).forEach((semitone, i) =>
      uiTone(ROOT * Math.pow(2, semitone / 12), now + i * 0.06, 1.2, 0.045),
    );
  } catch (e) {}
}
const DAILY_ICONS = {
  perf10: 'perf',
  streak3: 'streak',
  reach30: 'reach',
  ring100: 'rings',
  star2: 'star',
  win1: 'flag',
  onda3: 'onda',
  power3: 'power',
};
const ACHIEVEMENT_ICONS = {
  andro1: 'one',
  seis: 'star',
  perf100: 'perf',
  ondas20: 'onda',
  todos: 'galaxy',
  sol: 'q',
};
var planetThumbCache = {};
var miniIconCache = {};
// Miniaturas con el mismo lenguaje que los dibujos grandes del juego (brillos, colores de cada
// galaxia); se dibujan una vez y se guardan como imagen en `miniIconCache`.
function getMiniIcon(kind) {
  if (miniIconCache[kind]) {
    return miniIconCache[kind];
  }
  const SIZE = 88,
    canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const iconCtx = canvas.getContext && canvas.getContext('2d');
  if (!iconCtx) {
    return '';
  }
  const cx = SIZE / 2,
    cy = SIZE / 2;
  const drawGlow = (x, y, r, color, alpha) => {
    const gradient = iconCtx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, color.replace('A', alpha));
    gradient.addColorStop(1, color.replace('A', 0));
    iconCtx.fillStyle = gradient;
    iconCtx.beginPath();
    iconCtx.arc(x, y, r, 0, Math.PI * 2);
    iconCtx.fill();
  };
  const drawStar5 = (x, y, r, color) => {
    iconCtx.fillStyle = color;
    iconCtx.beginPath();
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 5,
        pointRadius = i % 2 ? r * 0.45 : r;
      iconCtx.lineTo(x + Math.cos(angle) * pointRadius, y + Math.sin(angle) * pointRadius);
    }
    iconCtx.closePath();
    iconCtx.fill();
  };
  const drawStar4 = (x, y, r, color) => {
    iconCtx.fillStyle = color;
    iconCtx.beginPath();
    for (let i = 0; i < 8; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 4,
        pointRadius = i % 2 ? r * 0.28 : r;
      iconCtx.lineTo(x + Math.cos(angle) * pointRadius, y + Math.sin(angle) * pointRadius);
    }
    iconCtx.closePath();
    iconCtx.fill();
  };
  const drawRing = (r, color, width) => {
    iconCtx.strokeStyle = color;
    iconCtx.lineWidth = width;
    iconCtx.beginPath();
    iconCtx.arc(cx, cy, r, 0, Math.PI * 2);
    iconCtx.stroke();
  };
  const drawSpiral = (color, coreColor) => {
    drawGlow(cx, cy, 34, color, 0.3);
    iconCtx.save();
    iconCtx.translate(cx, cy);
    iconCtx.scale(1, 0.6);
    iconCtx.rotate(-0.4);
    for (let arm = 0; arm < 2; arm++) {
      for (let i = 0; i < 44; i++) {
        const along = i / 44,
          angle = arm * Math.PI + along * 4.2,
          armRadius = 4 + along * 30;
        iconCtx.globalAlpha = (1 - along) * 0.9;
        iconCtx.fillStyle = i % 3 ? '#eef2ff' : color.replace('A', 1);
        iconCtx.beginPath();
        iconCtx.arc(
          Math.cos(angle) * armRadius,
          Math.sin(angle) * armRadius,
          1.4 + (1 - along) * 1.6,
          0,
          Math.PI * 2,
        );
        iconCtx.fill();
      }
    }
    iconCtx.restore();
    iconCtx.globalAlpha = 1;
    drawGlow(cx, cy, 9, coreColor, 0.95);
  };
  switch (kind) {
    case 'perf':
      drawGlow(cx, cy, 30, 'rgba(255,211,107,A)', 0.45);
      drawRing(24, 'rgba(255,211,107,.35)', 2);
      drawStar4(cx, cy, 17, '#ffd36b');
      drawStar4(cx, cy, 7, '#fff4d6');
      break;
    case 'streak':
      [
        [-18, 8],
        [0, -6],
        [18, 8],
      ].forEach(([dx, dy], i) => {
        drawGlow(cx + dx, cy + dy, 13, 'rgba(255,211,107,A)', 0.4);
        drawStar5(cx + dx, cy + dy, i === 1 ? 11 : 8, '#ffd36b');
      });
      break;
    case 'star':
      drawGlow(cx, cy, 30, 'rgba(255,211,107,A)', 0.5);
      drawStar5(cx, cy, 20, '#ffd36b');
      drawStar5(cx - 3, cy - 3, 7, '#fff4d6');
      break;
    case 'reach':
    case 'rings':
      drawRing(30, 'rgba(236,230,216,.28)', 1.5);
      drawRing(21, 'rgba(236,230,216,.45)', 1.5);
      drawRing(12, 'rgba(236,230,216,.7)', 2);
      iconCtx.fillStyle = '#05060c';
      iconCtx.beginPath();
      iconCtx.arc(cx, cy, 6, 0, Math.PI * 2);
      iconCtx.fill();
      drawGlow(cx, cy, 10, 'rgba(255,90,31,A)', 0.55);
      if (kind === 'rings') {
        [
          [0.6, 21],
          [2.4, 21],
          [4.1, 30],
          [5.3, 30],
          [1.4, 30],
        ].forEach(([angle, orbitRadius]) => {
          iconCtx.fillStyle = '#c9c2b2';
          iconCtx.beginPath();
          iconCtx.arc(
            cx + Math.cos(angle) * orbitRadius,
            cy + Math.sin(angle) * orbitRadius,
            2.6,
            0,
            Math.PI * 2,
          );
          iconCtx.fill();
        });
      }
      drawGlow(cx, cy - 30, 8, 'rgba(143,208,255,A)', 0.7);
      iconCtx.fillStyle = '#3d8bff';
      iconCtx.beginPath();
      iconCtx.arc(cx, cy - 30, 4, 0, Math.PI * 2);
      iconCtx.fill();
      break;
    case 'flag':
      drawGlow(cx, cy, 30, 'rgba(255,100,28,A)', 0.4);
      iconCtx.strokeStyle = 'rgba(255,138,61,.9)';
      iconCtx.lineWidth = 3;
      iconCtx.beginPath();
      iconCtx.ellipse(cx, cy, 22, 9, 0, 0, Math.PI * 2);
      iconCtx.stroke();
      iconCtx.fillStyle = '#000';
      iconCtx.beginPath();
      iconCtx.arc(cx, cy, 11, 0, Math.PI * 2);
      iconCtx.fill();
      iconCtx.strokeStyle = 'rgba(255,220,170,.9)';
      iconCtx.lineWidth = 1.5;
      iconCtx.beginPath();
      iconCtx.arc(cx, cy, 11.5, 0, Math.PI * 2);
      iconCtx.stroke();
      iconCtx.strokeStyle = 'rgba(143,208,255,.7)';
      iconCtx.lineWidth = 2;
      iconCtx.beginPath();
      iconCtx.moveTo(cx + 8, cy - 8);
      iconCtx.lineTo(cx + 22, cy - 24);
      iconCtx.stroke();
      iconCtx.fillStyle = '#3d8bff';
      iconCtx.beginPath();
      iconCtx.arc(cx + 24, cy - 26, 4.5, 0, Math.PI * 2);
      iconCtx.fill();
      break;
    case 'onda':
      for (let j = 0; j < 4; j++) {
        const progress = j / 4;
        iconCtx.strokeStyle = 'rgba(255,111,168,' + (1 - progress) * 0.9 + ')';
        iconCtx.lineWidth = 3 * (1 - progress) + 0.8;
        iconCtx.beginPath();
        iconCtx.arc(cx, cy, 8 + progress * 26, 0, Math.PI * 2);
        iconCtx.stroke();
      }
      drawGlow(cx, cy, 12, 'rgba(255,194,218,A)', 0.95);
      break;
    case 'power': {
      let rendered = null;
      try {
        rendered = PLGL.render('tierra', 40, 0.9, [-0.55, 0.45, 0.35], [1.1, 1.04, 0.96], 1);
      } catch (e) {}
      drawGlow(cx, cy, 34, 'rgba(255,211,107,A)', 0.35);
      iconCtx.strokeStyle = '#ffd36b';
      iconCtx.lineWidth = 3;
      iconCtx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const startAngle = -Math.PI / 2 + i * 2.094 + 0.25;
        iconCtx.beginPath();
        iconCtx.arc(cx, cy, 25, startAngle, startAngle + 2.094 - 0.5);
        iconCtx.stroke();
      }
      if (rendered) {
        const halfSize = 18 * rendered.pad;
        iconCtx.drawImage(rendered.cv, cx - halfSize, cy - halfSize, 2 * halfSize, 2 * halfSize);
      } else {
        iconCtx.fillStyle = '#3d8bff';
        iconCtx.beginPath();
        iconCtx.arc(cx, cy, 18, 0, Math.PI * 2);
        iconCtx.fill();
      }
      break;
    }
    case 'one':
      drawSpiral('rgba(156,192,255,A)', 'rgba(255,248,230,A)');
      break;
    case 'galaxy':
      drawSpiral('rgba(255,211,138,A)', 'rgba(255,248,230,A)');
      break;
    case 'q':
      iconCtx.strokeStyle = 'rgba(236,230,216,.18)';
      iconCtx.setLineDash([2, 5]);
      iconCtx.lineWidth = 1.5;
      iconCtx.beginPath();
      iconCtx.arc(cx, cy, 24, 0, Math.PI * 2);
      iconCtx.stroke();
      iconCtx.setLineDash([]);
      iconCtx.fillStyle = 'rgba(236,230,216,.12)';
      iconCtx.beginPath();
      iconCtx.arc(cx, cy, 6, 0, Math.PI * 2);
      iconCtx.fill();
      break;
  }
  return (miniIconCache[kind] = '<img src="' + canvas.toDataURL() + '" alt="">');
}
/**
 * Miniatura de un planeta para el panel. Solo se guarda cuando ya es imagen; mientras el planeta
 * en alta definición no está listo, se devuelve el respaldo sin guardarlo.
 *
 * @param {string} id Id del planeta.
 * @returns {string} HTML de la miniatura.
 */
function getPlanetThumb(id) {
  if (!planetThumbCache[id]) {
    const html = planetThumb(id);
    if (html.indexOf('<img') === 0) {
      planetThumbCache[id] = html;
    } else {
      return html;
    }
  }
  return planetThumbCache[id];
}
const GALAXY_COLORS = {
  'Sistema solar': '#ffd38a',
  'Nubes de Magallanes': '#ff8fbf',
  Andrómeda: '#9cc0ff',
  'Centaurus A': '#ffb27a',
  Remolino: '#9fd8ff',
  Sombrero: '#e9d4a2',
  M87: '#ffcf8a',
  'Sagitario A*': '#ff9a6b',
};
// Colorea los nombres de galaxias dentro de un texto con el color de cada una.
const tintGalaxyNames = text =>
  text.replace(
    /Sistema solar|Nubes de Magallanes|Andrómeda|Centaurus A|Remolino|Sombrero|M87|Sagitario A\*/g,
    name => '<span style="color:' + GALAXY_COLORS[name] + '">' + name + '</span>',
  );
const MISSION_COLORS = {
  onda3: '#ff8fbf',
  ondas20: '#ff8fbf',
  andro1: '#9cc0ff',
  seis: '#ffd36b',
  perf100: '#ffd36b',
  todos: '#ffd38a',
  sol: '#ffb347',
};
/**
 * Logro destacado: el más cercano a completarse, o uno listo para cobrar. Los secretos no se
 * muestran hasta completarse.
 *
 * @returns {number} Índice en `MIS_ACH`.
 */
function getFeaturedAchievement() {
  let bestIndex = 0,
    bestScore = -1;
  MIS_ACH.forEach((achievement, i) => {
    if (MIS.ach[achievement.id]) {
      return;
    }
    const [current, total] = achProg(achievement);
    if (achievement.secret && current < total) {
      return;
    }
    const score = current >= total ? 9 : current / total;
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  });
  return bestIndex;
}
/**
 * Redibuja todo el panel de Misiones (pestaña activa, tarjetas, contador de polvo) y conecta sus
 * botones.
 */
function renderMissions() {
  if (!elMis) {
    return;
  }
  misLoad();
  let starsGot = 0,
    starsTotal = 0;
  COIN_RINGS.forEach((ringSet, i) => {
    if (!ringSet) {
      return;
    }
    starsTotal += ringSet.size;
    const levelStars = lvStarsGot(i);
    ringSet.forEach(ringLevel => {
      if (levelStars.includes(ringLevel)) {
        starsGot++;
      }
    });
  });
  const crystalIcon =
    '<svg class="cr" viewBox="0 0 24 24" aria-hidden="true">' + buildCrystalIcon() + '</svg>';
  const starIcon =
    '<svg class="st" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>';
  const claimButton = key =>
    '<button type="button" class="claim" data-k="' + key + '">Reclamar</button>';
  const buildIcon = (kind, planetId, color) =>
    '<div class="mic"' +
    (color ? ' style="--mc:' + color + '"' : '') +
    '>' +
    (planetId ? getPlanetThumb(planetId) : getMiniIcon(kind)) +
    '</div>';
  const buildBar = (current, total) =>
    '<div class="mbar"><i><u style="width:' +
    Math.round((current / total) * 100) +
    '%"></u></i><small>' +
    current +
    '/' +
    total +
    '</small></div>';
  const buildReward = (amount, isDone) =>
    '<div class="rw"><span>+' +
    amount +
    ' ' +
    crystalIcon +
    '</span>' +
    (isDone ? '<small>hecho</small>' : '') +
    '</div>';
  const buildCard = (key, iconHTML, title, description, right, className, progress, extra) =>
    '<div class="mc' +
    (className ? ' ' + className : '') +
    '" data-r="' +
    key +
    '">' +
    iconHTML +
    '<div class="bd"><h3>' +
    title +
    '</h3>' +
    (description ? '<p>' + tintGalaxyNames(description) + '</p>' : '') +
    (extra || '') +
    (progress ? buildBar(progress[0], progress[1]) : '') +
    '</div>' +
    right +
    '</div>';
  let body = '';
  if (activeTab === 'diarias') {
    const claimedCount = MIS.daily.filter(mission => mission.c).length,
      doneCount = MIS.daily.filter(
        mission => mission.c || mission.p >= (misDef(mission.id) || { n: 1 }).n,
      ).length,
      allClaimed = claimedCount === 3;
    // Tarjeta de vidrio: tu planeta con sus tres lunas (una por misión) y el premio del día.
    body +=
      '<div class="mhero" data-r="bonus" style="--hc:#9ff0e4"><canvas class="mplanet" data-kind="moons" data-n="' +
      doneCount +
      '" aria-hidden="true"></canvas><div class="hb">' +
      '<div class="hk">Premio del día</div><div class="ha">' +
      crystalIcon +
      '+100</div><div class="hn">Nuevas en <span class="mtime">' +
      getTimeUntilMidnight() +
      '</span></div></div>' +
      (allClaimed && !MIS.bonus
        ? claimButton('bonus')
        : MIS.bonus
          ? '<div class="rw"><span>✓</span><small>hecho</small></div>'
          : '<div class="hseg">' +
            [0, 1, 2].map(i => '<b class="' + (i < claimedCount ? 'on' : '') + '"></b>').join('') +
            '</div>') +
      '</div>';
    body +=
      '<div class="mhead"><span>Misiones de hoy</span><span>' +
      claimedCount +
      ' / 3</span></div><div class="mcards">';
    MIS.daily
      .map((mission, i) => [mission, i])
      .sort((x, y) => (x[0].c ? 1 : 0) - (y[0].c ? 1 : 0))
      .forEach(([mission, i]) => {
        const def = misDef(mission.id);
        if (!def) {
          return;
        }
        const isDone = mission.p >= def.n;
        body += buildCard(
          'd' + i,
          buildIcon(DAILY_ICONS[def.id], null, MISSION_COLORS[def.id]),
          def.t,
          def.d,
          mission.c
            ? buildReward(def.rw, true)
            : isDone
              ? claimButton('d' + i)
              : buildReward(def.rw),
          mission.c ? 'got' : isDone ? 'go' : '',
          def.n > 1 && !mission.c ? [mission.p, def.n] : null,
        );
      });
    const streakDays = getStreakDays();
    body +=
      '</div><div class="mstreak"><span>Racha · <b>' +
      streakDays +
      (streakDays === 1 ? ' día' : ' días') +
      '</b></span><span class="days">' +
      [0, 1, 2, 3, 4, 5, 6]
        .map(i => '<b class="' + (i < streakDays ? 'on' : '') + '"></b>')
        .join('') +
      '</span><span class="sev">+250 ' +
      crystalIcon +
      '</span></div>';
  } else {
    const achievementsDone = MIS_ACH.filter(achievement => MIS.ach[achievement.id]).length,
      featuredIndex = getFeaturedAchievement(),
      featured = MIS_ACH[featuredIndex],
      [featuredCurrent, featuredTotal] = achProg(featured),
      featuredColor = MISSION_COLORS[featured.id] || '#8fd0ff';
    body +=
      '<div class="mhero" data-open="' +
      featuredIndex +
      '" data-r="a' +
      featuredIndex +
      '" style="--hc:' +
      featuredColor +
      '"><canvas class="mplanet" data-kind="' +
      featured.id +
      '" aria-hidden="true"></canvas><div class="hb">' +
      '<div class="hk">Más cerca</div><div class="ht">' +
      featured.t +
      '</div>' +
      (featuredCurrent < featuredTotal ? buildBar(featuredCurrent, featuredTotal) : '') +
      '</div>' +
      (featuredCurrent >= featuredTotal
        ? claimButton('a' + featuredIndex)
        : buildReward(featured.rw)) +
      '</div>';
    const buildAchievementCard = (achievement, index, iconHTML, extra) => {
      const [current, total, description] = achProg(achievement),
        isDone = current >= total,
        isClaimed = MIS.ach[achievement.id],
        isHidden = achievement.secret && !isDone;
      return (
        (isHidden ? '' : '<div data-open="' + index + '">') +
        buildCard(
          'a' + index,
          iconHTML,
          isHidden ? '???' : achievement.t,
          isHidden ? 'Un logro secreto' : achievement.d && total > 1 ? achievement.d : description,
          isClaimed
            ? buildReward(achievement.rw, true)
            : isDone
              ? claimButton('a' + index)
              : isHidden
                ? '<div class="rw dim">???</div>'
                : buildReward(achievement.rw),
          isClaimed ? 'got' : isDone ? 'go' : '',
          !isHidden && !isClaimed && total > 1 ? [current, total] : null,
          extra,
        ) +
        (isHidden ? '' : '</div>')
      );
    };
    const nextPlanetId = (
      PLANETS_P.find(planet => !MIS.planetsWon.includes(planet.id) && !planet.secret) ||
      PLANETS_P[0]
    ).id;
    const planetRow =
      '<div class="mpl">' +
      PLANETS_P.map(
        planet =>
          '<span class="' +
          (MIS.planetsWon.includes(planet.id) ? 'on' : '') +
          '">' +
          getPlanetThumb(planet.id) +
          '</span>',
      ).join('') +
      '</div>';
    const claimedRank = j => (MIS.ach[MIS_ACH[j].id] ? 1 : 0);
    const planetCards = [
      [0, 'tierra'],
      [1, nextPlanetId],
    ]
      .filter(([j]) => j !== featuredIndex)
      .sort((x, y) => claimedRank(x[0]) - claimedRank(y[0]));
    const skillCards = MIS_ACH.map((a, j) => j)
      .filter(j => j > 1 && j !== featuredIndex)
      .sort((x, y) => claimedRank(x) - claimedRank(y));
    if (planetCards.length) {
      body +=
        '<div class="mhead"><span>Planetas</span><span>' +
        achievementsDone +
        ' de ' +
        MIS_ACH.length +
        '</span></div><div class="mcards">' +
        planetCards
          .map(([j, planetId]) =>
            buildAchievementCard(
              MIS_ACH[j],
              j,
              buildIcon(null, planetId),
              j === 1 ? planetRow : '',
            ),
          )
          .join('') +
        '</div>';
    }
    body +=
      '<div class="mhead"><span>Habilidad</span><span>' +
      (planetCards.length ? '' : achievementsDone + ' de ' + MIS_ACH.length) +
      '</span></div><div class="mcards">' +
      skillCards
        .map(j =>
          buildAchievementCard(
            MIS_ACH[j],
            j,
            buildIcon(ACHIEVEMENT_ICONS[MIS_ACH[j].id], null, MISSION_COLORS[MIS_ACH[j].id]),
          ),
        )
        .join('') +
      '</div>';
  }
  const showAchievementsDot =
    activeTab === 'diarias' &&
    MIS_ACH.some(achievement => {
      const [current, total] = achProg(achievement);
      return current >= total && !MIS.ach[achievement.id];
    });
  const showDailyDot =
    activeTab === 'logros' &&
    (MIS.daily.some(mission => !mission.c && mission.p >= misDef(mission.id).n) ||
      (!MIS.bonus && MIS.daily.every(mission => mission.c)));
  const shownDust = counterAnimation.v !== null ? counterAnimation.v : MIS.polvo;
  elMis.innerHTML =
    '<button type="button" class="back" aria-label="Volver al inicio">' +
    ARC_L +
    CHEV_L +
    '</button><div class="mtop">MISIONES</div>' +
    '<div class="mwal"><span class="s">' +
    starIcon +
    '<b>' +
    starsGot +
    '</b><i>/ ' +
    starsTotal +
    '</i></span><span class="c">' +
    crystalIcon +
    '<b class="mpv">' +
    shownDust +
    '</b></span></div>' +
    '<div class="mpanel"><div class="mgrab" aria-hidden="true"></div><div class="mwrap"><div class="mtabs"><button type="button" class="' +
    (activeTab === 'diarias' ? 'on' : '') +
    '" data-t="diarias">Diarias' +
    (showDailyDot ? '<i></i>' : '') +
    '</button><button type="button" class="' +
    (activeTab === 'logros' ? 'on' : '') +
    '" data-t="logros">Logros' +
    (showAchievementsDot ? '<i></i>' : '') +
    '</button></div>' +
    body +
    '</div></div>' +
    (openAchievement !== null && activeTab === 'logros' ? buildDetailHTML(crystalIcon) : '') +
    (MIS.showFact
      ? '<div class="mfact"><b>Polvo estelar</b>Los granos de polvo que dejan las estrellas al morir son cristales diminutos, algunos más antiguos que el Sol.</div>'
      : '');
  if (!elMis.querySelectorAll) {
    return;
  }
  const backButton = elMis.querySelector('.back');
  if (backButton) {
    backButton.addEventListener('click', closeMissions);
  }
  elMis.querySelectorAll('.mtabs button').forEach(tabButton =>
    tabButton.addEventListener('click', () => {
      if (activeTab === tabButton.dataset.t) {
        return;
      }
      const direction = tabButton.dataset.t === 'logros' ? 1 : -1;
      activeTab = tabButton.dataset.t;
      uiGlass(direction);
      tabSwitchDirection = direction;
      renderMissions();
    }),
  );
  if (tabSwitchDirection) {
    elMis.classList.add('still');
    const wrap = elMis.querySelector('.mwrap');
    if (wrap) {
      wrap.style.setProperty('--sd', tabSwitchDirection * 14 + 'px');
      wrap.classList.add('swap');
    }
    tabSwitchDirection = 0;
  }
  enableSwipeToClose();
  elMis.querySelectorAll('[data-open]').forEach(cardEl =>
    cardEl.addEventListener('click', e => {
      if (e.target.closest && e.target.closest('.claim')) {
        return;
      }
      openAchievement = +cardEl.dataset.open;
      uiGlass(1);
      renderMissions();
    }),
  );
  const detail = elMis.querySelector('.mdet');
  if (detail) {
    const closeDetail = () => {
      const detailEl = elMis.querySelector('.mdet');
      if (detailEl) {
        detailEl.classList.add('out');
      }
      setTimeout(() => {
        openAchievement = null;
        renderMissions();
      }, 240);
      uiGlass(-1);
    };
    const backdrop = detail.querySelector('.mdbg');
    if (backdrop) {
      backdrop.addEventListener('click', closeDetail);
    }
    const closeButton = detail.querySelector('.mdx');
    if (closeButton) {
      closeButton.addEventListener('click', closeDetail);
    }
    const detailCard = detail.querySelector('.mdcard');
    let startY = null,
      dragY = 0;
    if (detailCard) {
      detailCard.addEventListener('pointerdown', e => {
        if (e.target.closest && e.target.closest('button')) {
          return;
        }
        startY = e.clientY;
        dragY = 0;
      });
      detailCard.addEventListener('pointermove', e => {
        if (startY === null) {
          return;
        }
        dragY = Math.max(0, e.clientY - startY);
        detailCard.style.transition = 'none';
        detailCard.style.transform = 'translateY(' + dragY + 'px)';
      });
      const endDrag = () => {
        if (startY === null) {
          return;
        }
        startY = null;
        detailCard.style.transition = 'transform .2s ease-out';
        if (dragY > 90) {
          closeDetail();
        } else {
          detailCard.style.transform = '';
        }
      };
      detailCard.addEventListener('pointerup', endDrag);
      detailCard.addEventListener('pointercancel', endDrag);
    }
  }
  elMis.querySelectorAll('.claim').forEach(button =>
    button.addEventListener('click', () => {
      const key = button.dataset.k;
      let amount = 0,
        isBig = false;
      if (key === 'bonus') {
        if (MIS.bonus) {
          return;
        }
        MIS.bonus = true;
        amount = 100;
        isBig = true;
        MIS.streak = MIS.lastBonus === misToday(-1) && MIS.streak < 7 ? MIS.streak + 1 : 1;
        MIS.lastBonus = misToday();
        if (MIS.streak === 7) {
          amount += 250;
        }
      } else if (key[0] === 'd') {
        const mission = MIS.daily[+key.slice(1)],
          def = mission && misDef(mission.id);
        if (!mission || mission.c || mission.p < def.n) {
          return;
        }
        mission.c = true;
        amount = def.rw;
      } else {
        const achievement = MIS_ACH[+key.slice(1)];
        if (!achievement || MIS.ach[achievement.id]) {
          return;
        }
        MIS.ach[achievement.id] = 1;
        amount = achievement.rw;
        isBig = true;
      }
      if (!MIS.factSeen) {
        MIS.factSeen = true;
        MIS.showFact = true;
        setTimeout(() => {
          if (MIS) {
            MIS.showFact = false;
            const factEl = elMis.querySelector && elMis.querySelector('.mfact');
            if (factEl) {
              factEl.classList.add('out');
            }
          }
        }, 6500);
      }
      const fromRect = button.getBoundingClientRect ? button.getBoundingClientRect() : null,
        oldDust = counterAnimation.v !== null ? counterAnimation.v : MIS.polvo;
      MIS.polvo += amount;
      misSave();
      buzz(isBig ? [20, 40, 20, 40, 60] : [15, 30, 15]);
      counterAnimation.v = oldDust;
      renderMissions();
      const rowEl = elMis.querySelector('[data-r="' + key + '"]');
      if (rowEl) {
        rowEl.classList.add('flash');
      }
      playClaimBurst(fromRect, isBig);
    }),
  );
}
/**
 * Vista ampliada del logro abierto (`openAchievement`), con su dibujo grande y su dato científico.
 *
 * @param {string} crystalIcon Ícono SVG de cristal para el premio.
 * @returns {string} HTML de la vista, o '' si no hay logro abierto.
 */
function buildDetailHTML(crystalIcon) {
  const achievement = MIS_ACH[openAchievement];
  if (!achievement) {
    return '';
  }
  const [current, total, description] = achProg(achievement),
    isDone = current >= total,
    isClaimed = MIS.ach[achievement.id],
    color = MISSION_COLORS[achievement.id] || '#8fd0ff';
  const right = isClaimed
    ? '<div class="mdok">✓ Conseguido</div>'
    : isDone
      ? '<button type="button" class="claim big" data-k="a' +
        openAchievement +
        '">Reclamar<em>+' +
        achievement.rw +
        '</em></button>'
      : '<div class="mdprog"><span>' +
        current +
        ' / ' +
        total +
        '</span><i><u style="width:' +
        Math.round((current / total) * 100) +
        '%"></u></i><b>+' +
        achievement.rw +
        ' ' +
        crystalIcon +
        '</b></div>';
  return (
    '<div class="mdet" style="--hc:' +
    color +
    '"><div class="mdbg"></div><div class="mdcard" data-r="a' +
    openAchievement +
    '"><div class="mgrab"></div><button type="button" class="mdx" aria-label="Cerrar">×</button>' +
    '<canvas class="mplanet mbig" data-kind="' +
    achievement.id +
    '" data-big="1" aria-hidden="true"></canvas>' +
    '<div class="mdt">' +
    achievement.t +
    '</div><div class="mdd">' +
    tintGalaxyNames(achievement.d || description) +
    '</div>' +
    right +
    (MIS_FACT[achievement.id]
      ? '<div class="mdf"><div class="mdk">Dato real</div><p>' +
        MIS_FACT[achievement.id] +
        '</p></div>'
      : '') +
    '</div></div>'
  );
}
// Número que muestra el contador durante la animación de cobro (null: el valor real).
var counterAnimation = { v: null, raf: 0 };
/**
 * Animación de cobro: la fila destella, salen cristales volando al contador y el número sube de
 * uno en uno con una escala de cristal.
 *
 * @param {Element} fromRect Elemento desde donde salen los cristales.
 * @param {boolean} isBig true para premios grandes (más cristales).
 */
function playClaimBurst(fromRect, isBig) {
  const counterEl = elMis.querySelector && elMis.querySelector('.mwal .c');
  if (!fromRect || !counterEl || !counterEl.getBoundingClientRect) {
    counterAnimation.v = null;
    renderMissions();
    return;
  }
  const hostRect = elMis.getBoundingClientRect(),
    counterRect = counterEl.getBoundingClientRect(),
    targetX = counterRect.left - hostRect.left + 8,
    targetY = counterRect.top - hostRect.top + 8;
  const crystalCount = isBig ? 14 : 9,
    fromX = fromRect.left - hostRect.left + fromRect.width / 2,
    fromY = fromRect.top - hostRect.top + fromRect.height / 2;
  for (let i = 0; i < crystalCount; i++) {
    const crystal = document.createElement('div');
    crystal.className = 'mfly';
    crystal.innerHTML = '<svg viewBox="0 0 24 24">' + buildCrystalIcon() + '</svg>';
    const startX = fromX + (Math.random() - 0.5) * 60,
      startY = fromY + (Math.random() - 0.5) * 30,
      midX = (startX + targetX) / 2 + (Math.random() - 0.5) * 120,
      midY = Math.min(startY, targetY) - 40 - Math.random() * 80;
    crystal.style.left = startX + 'px';
    crystal.style.top = startY + 'px';
    elMis.appendChild(crystal);
    const flyDelay = i * 45,
      flyDuration = 620 + Math.random() * 160;
    if (crystal.animate) {
      crystal.animate(
        [
          { transform: 'translate(0,0) scale(.4)', opacity: 0 },
          {
            transform:
              'translate(' + (midX - startX) * 0.5 + 'px,' + (midY - startY) + 'px) scale(1.2)',
            opacity: 1,
            offset: 0.35,
          },
          {
            transform:
              'translate(' + (targetX - startX) + 'px,' + (targetY - startY) + 'px) scale(.5)',
            opacity: 0.9,
          },
        ],
        {
          duration: flyDuration,
          delay: flyDelay,
          easing: 'cubic-bezier(.5,0,.6,1)',
          fill: 'forwards',
        },
      );
    }
    setTimeout(() => crystal.remove(), flyDuration + flyDelay + 40);
  }
  const startValue = counterAnimation.v,
    endValue = MIS.polvo,
    stepCount = Math.min(endValue - startValue, 24),
    startTime = performance.now() + 520,
    countDuration = 700 + stepCount * 25;
  let lastStep = -1;
  const updateCounter = now => {
    const progress = Math.max(0, Math.min(1, (now - startTime) / countDuration)),
      value = Math.round(startValue + (endValue - startValue) * progress),
      step = Math.floor(progress * stepCount);
    const valueEl = elMis.querySelector && elMis.querySelector('.mpv');
    if (valueEl) {
      valueEl.textContent = value;
    }
    if (step !== lastStep && progress > 0) {
      lastStep = step;
      if (AC && !settings.muted) {
        try {
          uiTone(
            ROOT * 2 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24][step % 11] / 12),
            AC.currentTime,
            0.25,
            0.03,
          );
        } catch (e) {}
      }
    }
    if (progress < 1) {
      counterAnimation.raf = requestAnimationFrame(updateCounter);
    } else {
      counterAnimation.v = null;
      const walletEl = elMis.querySelector && elMis.querySelector('.mwal .c');
      if (walletEl) {
        walletEl.classList.remove('pop');
        void walletEl.offsetWidth;
        walletEl.classList.add('pop');
      }
      if (AC && !settings.muted) {
        try {
          const arpeggioStart = AC.currentTime;
          (isBig ? [12, 16, 19, 24, 28] : [19, 24, 28]).forEach((semitone, i) =>
            uiTone(ROOT * Math.pow(2, semitone / 12), arpeggioStart + i * 0.06, 1.2, 0.045),
          );
        } catch (e) {}
      }
    }
  };
  cancelAnimationFrame(counterAnimation.raf);
  counterAnimation.raf = requestAnimationFrame(updateCounter);
}
/**
 * Permite cerrar el panel deslizándolo hacia abajo (más de 110 píxeles), solo si está desplazado
 * hasta arriba y el gesto no empieza en un botón.
 */
function enableSwipeToClose() {
  const panel = elMis.querySelector && elMis.querySelector('.mpanel');
  if (!panel || !panel.addEventListener) {
    return;
  }
  let startY = null,
    dragY = 0;
  panel.addEventListener('pointerdown', e => {
    if (panel.scrollTop > 2 || (e.target.closest && e.target.closest('button'))) {
      return;
    }
    startY = e.clientY;
    dragY = 0;
  });
  panel.addEventListener('pointermove', e => {
    if (startY === null) {
      return;
    }
    dragY = Math.max(0, e.clientY - startY);
    if (dragY > 4) {
      panel.style.transition = 'none';
      panel.style.transform = 'translateY(' + dragY + 'px)';
    }
  });
  const endDrag = () => {
    if (startY === null) {
      return;
    }
    startY = null;
    panel.style.transition = 'transform .25s ease-out';
    if (dragY > 110) {
      closeMissions();
    } else {
      panel.style.transform = '';
    }
  };
  panel.addEventListener('pointerup', endDrag);
  panel.addEventListener('pointercancel', endDrag);
}
/**
 * Redibuja los lienzos animados del panel; se llama cada cuadro mientras el panel está abierto.
 */
function misPlanetDraw() {
  if (!misOpen || !elMis || !elMis.querySelectorAll) {
    return;
  }
  elMis.querySelectorAll('.mplanet').forEach(drawPanelCanvas);
}
/**
 * Dibuja la ilustración animada de un lienzo del panel según su `data-kind` (planeta con lunas,
 * galaxia espiral, estrellas, onda de supernova…).
 *
 * @param {HTMLCanvasElement} canvas Lienzo a dibujar.
 */
function drawPanelCanvas(canvas) {
  if (!canvas || !canvas.getContext) {
    return;
  }
  const dpr = Math.min(2, window.devicePixelRatio || 1),
    width = canvas.clientWidth,
    height = canvas.clientHeight;
  if (!width || !height) {
    return;
  }
  if (canvas.width !== Math.round(width * dpr)) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  const canvasCtx = canvas.getContext('2d');
  canvasCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  canvasCtx.clearRect(0, 0, width, height);
  const cx = width / 2,
    cy = height / 2 + Math.sin(time.t * 0.8) * 1.5,
    radius = Math.min(width, height) * 0.3,
    orbitRadius = Math.max(width, 600) * 1.4,
    orbitCenterY = cy + orbitRadius;
  const kind = canvas.dataset ? canvas.dataset.kind : 'tierra8';
  if (
    canvas.dataset &&
    canvas.dataset.big &&
    (kind === 'tierra8' || kind === 'cada' || kind === 'sol')
  ) {
    // En la vista grande, el planeta va sobre su órbita.
    canvasCtx.strokeStyle = 'rgba(236,230,216,.18)';
    canvasCtx.lineWidth = 1.5;
    canvasCtx.beginPath();
    canvasCtx.arc(cx, orbitCenterY, orbitRadius, -Math.PI / 2 - 0.9, -Math.PI / 2 + 0.9);
    canvasCtx.stroke();
    const orbitGlow = canvasCtx.createLinearGradient(cx - radius * 1.4, 0, cx + radius * 1.4, 0);
    orbitGlow.addColorStop(0, 'rgba(255,161,85,0)');
    orbitGlow.addColorStop(0.5, 'rgba(255,161,85,.85)');
    orbitGlow.addColorStop(1, 'rgba(255,161,85,0)');
    canvasCtx.strokeStyle = orbitGlow;
    canvasCtx.lineWidth = 3;
    canvasCtx.beginPath();
    canvasCtx.arc(
      cx,
      orbitCenterY,
      orbitRadius,
      -Math.PI / 2 - (radius * 1.4) / orbitRadius,
      -Math.PI / 2 + (radius * 1.4) / orbitRadius,
    );
    canvasCtx.stroke();
  }
  const drawStar = (x, y, r, color, alpha) => {
    canvasCtx.save();
    canvasCtx.globalAlpha = alpha;
    canvasCtx.fillStyle = color;
    canvasCtx.beginPath();
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 5,
        pointRadius = i % 2 ? r * 0.45 : r;
      canvasCtx.lineTo(x + Math.cos(angle) * pointRadius, y + Math.sin(angle) * pointRadius);
    }
    canvasCtx.closePath();
    canvasCtx.fill();
    canvasCtx.restore();
  };
  const drawGlow = (x, y, r, color, alpha) => {
    const gradient = canvasCtx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, color.replace('A', alpha));
    gradient.addColorStop(1, color.replace('A', 0));
    canvasCtx.fillStyle = gradient;
    canvasCtx.beginPath();
    canvasCtx.arc(x, y, r, 0, Math.PI * 2);
    canvasCtx.fill();
  };
  if (kind === 'moons') {
    // Tu planeta con tres lunas: se encienden con cada misión completada.
    const litCount = +(canvas.dataset.n || 0),
      planetId = curPlanet || 'tierra',
      planetRadius = radius * 0.82,
      orbitRadiusX = radius * 1.5,
      orbitRadiusY = radius * 0.5;
    const drawMoon = (index, isFront) => {
      const angle = time.t * 0.5 + index * 2.094,
        sinAngle = Math.sin(angle);
      if (sinAngle > 0 !== isFront) {
        return;
      }
      const x = cx + Math.cos(angle) * orbitRadiusX,
        y = cy + sinAngle * orbitRadiusY,
        isLit = index < litCount;
      if (isLit) {
        drawGlow(x, y, 9, 'rgba(255,138,61,A)', 0.7);
      }
      canvasCtx.fillStyle = isLit ? '#ff8a3d' : '#2a3150';
      canvasCtx.beginPath();
      canvasCtx.arc(x, y, 3.6, 0, Math.PI * 2);
      canvasCtx.fill();
      if (!isLit) {
        canvasCtx.strokeStyle = 'rgba(143,208,255,.6)';
        canvasCtx.lineWidth = 1.2;
        canvasCtx.stroke();
      }
    };
    canvasCtx.strokeStyle = 'rgba(236,230,216,.22)';
    canvasCtx.lineWidth = 1;
    canvasCtx.beginPath();
    canvasCtx.ellipse(cx, cy, orbitRadiusX, orbitRadiusY, 0, Math.PI, Math.PI * 2);
    canvasCtx.stroke();
    for (let i = 0; i < 3; i++) {
      drawMoon(i, false);
    }
    let rendered = null;
    try {
      rendered = PLGL.render(
        planetId,
        2 * planetRadius * dpr,
        time.t * 0.35,
        [-0.55, 0.45, 0.35],
        [1.1, 1.04, 0.96],
        time.t,
      );
    } catch (e) {}
    if (rendered) {
      const halfSize = planetRadius * rendered.pad;
      canvasCtx.drawImage(rendered.cv, cx - halfSize, cy - halfSize, 2 * halfSize, 2 * halfSize);
    }
    canvasCtx.strokeStyle = 'rgba(236,230,216,.22)';
    canvasCtx.beginPath();
    canvasCtx.ellipse(cx, cy, orbitRadiusX, orbitRadiusY, 0, 0, Math.PI);
    canvasCtx.stroke();
    for (let i = 0; i < 3; i++) {
      drawMoon(i, true);
    }
    return;
  }
  if (kind === 'tierra8' || kind === 'cada' || kind === 'sol') {
    let planetId = kind === 'sol' ? 'sol' : 'tierra';
    if (kind === 'cada') {
      const nextPlanet = PLANETS_P.find(
        planet => !MIS.planetsWon.includes(planet.id) && !planet.secret,
      );
      if (nextPlanet) {
        planetId = nextPlanet.id;
      }
    }
    let rendered = null;
    try {
      rendered = PLGL.render(
        planetId,
        2 * radius * dpr,
        time.t * 0.35,
        [-0.55, 0.45, 0.35],
        [1.1, 1.04, 0.96],
        time.t,
      );
    } catch (e) {}
    if (rendered) {
      const halfSize = radius * rendered.pad;
      canvasCtx.drawImage(rendered.cv, cx - halfSize, cy - halfSize, 2 * halfSize, 2 * halfSize);
    } else {
      canvasCtx.fillStyle = '#2b63c9';
      canvasCtx.beginPath();
      canvasCtx.arc(cx, cy, radius, 0, Math.PI * 2);
      canvasCtx.fill();
    }
  } else if (kind === 'andro1' || kind === 'todos') {
    // Galaxia espiral que gira.
    const color = kind === 'andro1' ? 'rgba(156,192,255,A)' : 'rgba(255,211,138,A)';
    drawGlow(cx, cy, radius * 1.3, color, 0.35);
    canvasCtx.save();
    canvasCtx.translate(cx, cy);
    canvasCtx.scale(1, 0.55);
    canvasCtx.rotate(time.t * 0.15);
    for (let arm = 0; arm < 2; arm++) {
      for (let i = 0; i < 70; i++) {
        const along = i / 70,
          angle = arm * Math.PI + along * 4.2,
          armRadius = radius * (0.12 + along * 1.05);
        canvasCtx.globalAlpha = (1 - along) * 0.8;
        canvasCtx.fillStyle = i % 3 ? '#e8eeff' : color.replace('A', 1);
        canvasCtx.beginPath();
        canvasCtx.arc(
          Math.cos(angle) * armRadius,
          Math.sin(angle) * armRadius,
          1.6 + (1 - along) * 1.8,
          0,
          Math.PI * 2,
        );
        canvasCtx.fill();
      }
    }
    canvasCtx.restore();
    drawGlow(cx, cy, radius * 0.35, 'rgba(255,248,230,A)', 0.95);
  } else if (kind === 'seis') {
    // Seis estrellas en ronda.
    for (let i = 0; i < 6; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 3 + time.t * 0.2,
        x = cx + Math.cos(angle) * radius * 0.85,
        y = cy + Math.sin(angle) * radius * 0.85 * 0.8;
      drawGlow(x, y, 16, 'rgba(255,211,107,A)', 0.5);
      drawStar(x, y, 10, '#ffd36b', 1);
    }
  } else if (kind === 'perf100') {
    const pulse = 0.5 + 0.5 * Math.sin(time.t * 2.4);
    for (let j = 0; j < 3; j++) {
      canvasCtx.strokeStyle = 'rgba(255,211,107,' + (0.35 - j * 0.1) + ')';
      canvasCtx.lineWidth = 2;
      canvasCtx.beginPath();
      canvasCtx.arc(cx, cy, radius * (0.55 + j * 0.22 + pulse * 0.05), 0, Math.PI * 2);
      canvasCtx.stroke();
    }
    drawGlow(cx, cy, radius * 0.9, 'rgba(255,211,107,A)', 0.45);
    drawStar(cx, cy, radius * 0.45, '#ffd36b', 1);
  } else if (kind === 'ondas20') {
    // La onda de la supernova 1987A, en la Gran Nube de Magallanes.
    for (let j = 0; j < 4; j++) {
      const progress = (time.t * 0.35 + j / 4) % 1;
      canvasCtx.strokeStyle = 'rgba(255,111,168,' + (1 - progress) * 0.8 + ')';
      canvasCtx.lineWidth = 3 * (1 - progress) + 0.5;
      canvasCtx.beginPath();
      canvasCtx.arc(cx, cy, radius * (0.2 + progress * 1.1), 0, Math.PI * 2);
      canvasCtx.stroke();
    }
    drawGlow(cx, cy, radius * 0.4, 'rgba(255,194,218,A)', 0.9);
  }
}

/** Lo que este módulo hace al cargar el juego; main.js lo llama en orden. */
export function initMissions() {
  elMis = document.getElementById('missions');
  // la lógica de misiones avisa cuando una se completa; aquí se muestra
  on('missionReady', showMissionPing);
}

export { misOpen, misPlanetDraw, openMissions };
