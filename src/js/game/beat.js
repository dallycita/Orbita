/**
 * Ritmo y objetos del recorrido: sincronía con los golpes de la música, estrellas (la moneda del
 * juego), nebulosas y púlsares, los recorridos de los niveles 4 a 8 y la nova de Andrómeda.
 * Varias constantes (COIN_RINGS, NEB_AT, PUL_AT) se completan más abajo en este mismo archivo.
 */
import { ctx, frac, reduceMotion } from '../core/display.js';
import { AC, ROOT } from '../audio/engine.js';
import { TB, musicOn, musicStart } from '../audio/music-tracks.js';
import {
  run,
  setAppear,
  setAstFade,
  setCrossed,
  setJumpT,
  setJumpTarget,
  setJumping,
  setLevel,
} from '../core/state.js';
import { curGoal, setPending, time } from '../core/run-state.js';

import { COIN_RINGS } from '../data/levels.js';
import { settings } from '../core/settings.js';
import { lvStarsGot } from './progress.js';
import { uiTone } from '../audio/ui-sounds.js';
import { rr } from '../core/geometry.js';

/**
 * Fase dentro del golpe actual de la música.
 *
 * @returns {number} De 0 (justo en el golpe) a 1; -1 si no suena música.
 */
function beatPhase() {
  return AC && musicOn && musicStart >= 0 ? frac(beatTime() / TB) : -1;
}
/**
 * Intensidad del golpe: 1 justo en el bombo y se apaga rápido (más suave con movimiento reducido).
 *
 * @returns {number} De 0 a 1.
 */
function beatKick() {
  const phase = beatPhase();
  return phase < 0 ? 0 : Math.exp(-phase * 7) * (reduceMotion ? 0.35 : 1);
}
/**
 * Respiración lenta con el bajo, un ciclo cada dos golpes.
 *
 * @returns {number} De 0 a 1; 0 si no suena música.
 */
function bassBreath() {
  return AC && musicOn && musicStart >= 0
    ? 0.5 - 0.5 * Math.cos(2 * Math.PI * frac(beatTime() / (2 * TB)))
    : 0;
}
let lastBeatIdx = -1;
/**
 * Tiempo de la canción descontando la latencia de salida del audio, para que lo visual coincida
 * con lo que se oye. Sin música usa el reloj del juego `t`.
 *
 * @returns {number} Segundos desde que empezó la música.
 */
function beatTime() {
  return AC && musicStart >= 0
    ? AC.currentTime - musicStart - (AC.outputLatency || AC.baseLatency || 0)
    : time.t;
}
/**
 * Ángulo real de un asteroide en su anillo. `poff` es lo que el anillo no giró mientras estuvo
 * congelado.
 *
 * @param {object} ring Anillo.
 * @param {object} obstacle Asteroide del anillo.
 * @returns {number} Ángulo, en radianes.
 */
const obsAng = (ring, obstacle) =>
  obstacle.a + (obstacle.dir || 1) * (ring.phase - (ring.poff || 0)) + (ring.off || 0);
/**
 * Tamaño real de un asteroide: en los anillos de respiración crece y se encoge con el ritmo.
 *
 * @param {object} ring Anillo.
 * @param {object} obstacle Asteroide del anillo.
 * @returns {number} Radio, en las mismas unidades que `obstacle.r`.
 */
function obsRad(ring, obstacle) {
  if (ring.type !== 'respiracion') {
    return obstacle.r;
  }
  const breathPhase = frac(beatTime() / (4 * TB)),
    size = 0.5 - 0.5 * Math.cos(2 * Math.PI * breathPhase); // respira cada 4 golpes: pequeño justo en el golpe
  return obstacle.r * (0.3 + 0.7 * size);
}
let wallet = 0;
let runCoins = 0;
let elWallet;
/**
 * Actualiza el contador de estrellas de la pantalla.
 *
 * @param {boolean} shouldPop Hacer la animación de salto si el total subió.
 */
function updateWallet(shouldPop) {
  if (!elWallet) {
    return;
  }
  // total de estrellas únicas de todo el juego, contado igual que en las tarjetas (por ejemplo
  // 2 / 48), con un anillo de progreso
  let collected = 0,
    total = 0;
  COIN_RINGS.forEach((coinRings, levelIndex) => {
    if (!coinRings) {
      return;
    }
    total += coinRings.size;
    const gotStars = lvStarsGot(levelIndex);
    coinRings.forEach(ring => {
      if (gotStars.includes(ring)) {
        collected++;
      }
    });
  });
  elWallet.innerHTML =
    '<svg class="wst" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg><b>' +
    collected +
    '</b><i>/ ' +
    total +
    '</i>';
  elWallet.setAttribute('aria-label', 'Estrellas: ' + collected + ' de ' + total);
  elWallet.classList.toggle('full', total > 0 && collected >= total);
  if (shouldPop && collected > (updateWallet.last || 0) && elWallet.classList) {
    elWallet.classList.remove('pop');
    void elWallet.offsetWidth;
    elWallet.classList.add('pop');
  }
  updateWallet.last = collected;
}
/** Sonido al recoger una estrella: cuatro notas que suben. */
function coinChime() {
  if (!AC || settings.muted) {
    return;
  }
  try {
    const now = AC.currentTime;
    [12, 16, 19, 24].forEach((semitones, i) =>
      uiTone(ROOT * Math.pow(2, semitones / 12), now + i * 0.05, 1.1, 0.045),
    );
  } catch (e) {}
}
/**
 * Dibuja una estrella para recoger, con brillo que late.
 *
 * @param {number} x Posición horizontal, en píxeles de pantalla.
 * @param {number} y Posición vertical, en píxeles de pantalla.
 * @param {number} size Tamaño, en píxeles de pantalla.
 * @param {number} alpha Opacidad, de 0 a 1.
 */
function drawCoin(x, y, size, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, size * 3);
  if (glow && glow.addColorStop) {
    glow.addColorStop(0, 'rgba(255,211,107,.6)');
    glow.addColorStop(1, 'rgba(255,190,80,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, size * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  const starRadius = size * (1.15 + 0.2 * Math.sin(time.t * 6));
  ctx.fillStyle = '#ffd36b';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5,
      r = i % 2 ? starRadius * 0.5 : starRadius * 1.3;
    i
      ? ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r)
      : ctx.moveTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,248,220,.9)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}
let pushing = false;
let pushT = 0;
let pushFrom = 0;
let starBoost = false;
/**
 * Coloca un objeto en el mayor hueco entre los asteroides del anillo, para que se pueda alcanzar.
 *
 * @param {object} ring Anillo con su lista de asteroides `obs`.
 * @param {object} extra Datos que se agregan al objeto.
 * @returns {object} El objeto con su ángulo `a`, en radianes, y `got: false`.
 */
function placeInGap(ring, extra) {
  if (!ring.obs.length) {
    return Object.assign({ a: 0, got: false }, extra);
  }
  const angles = ring.obs
    .map(obstacle => ((obstacle.a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2))
    .sort((x, y) => x - y);
  let bestGap = -1,
    bestAngle = 0;
  for (let i = 0; i < angles.length; i++) {
    const startAngle = angles[i],
      endAngle = i + 1 < angles.length ? angles[i + 1] : angles[0] + Math.PI * 2,
      gap = endAngle - startAngle;
    if (gap > bestGap) {
      bestGap = gap;
      bestAngle = startAngle + gap / 2;
    }
  }
  return Object.assign({ a: bestAngle, got: false }, extra);
}
/**
 * Dibuja una nebulosa: nubes rosadas que se mueven despacio y unas estrellitas.
 *
 * @param {number} x Posición horizontal, en píxeles de pantalla.
 * @param {number} y Posición vertical, en píxeles de pantalla.
 * @param {number} size Tamaño, en píxeles de pantalla.
 * @param {number} alpha Opacidad, de 0 a 1.
 */
function drawNebula(x, y, size, alpha) {
  ctx.save();
  for (let i = 0; i < 4; i++) {
    const offsetX = Math.cos(i * 1.7 + time.t * 0.6) * size * 0.8,
      offsetY = Math.sin(i * 2.3 + time.t * 0.5) * size * 0.6,
      r = size * (1.8 + 0.5 * Math.sin(time.t * 1.3 + i));
    const glow = ctx.createRadialGradient(x + offsetX, y + offsetY, 0, x + offsetX, y + offsetY, r);
    if (glow && glow.addColorStop) {
      glow.addColorStop(0, 'rgba(255,120,175,' + 0.5 * alpha + ')');
      glow.addColorStop(1, 'rgba(255,90,160,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x + offsetX, y + offsetY, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#fff3f8';
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(x + Math.cos(i * 2.1) * size * 0.6, y + Math.sin(i * 2.1) * size * 0.5, 1.4, 1.4);
  }
  ctx.restore();
}
/**
 * Dibuja un púlsar: un núcleo azul con dos rayos opuestos que giran.
 *
 * @param {number} x Posición horizontal, en píxeles de pantalla.
 * @param {number} y Posición vertical, en píxeles de pantalla.
 * @param {number} size Tamaño, en píxeles de pantalla.
 * @param {number} alpha Opacidad, de 0 a 1.
 */
function drawPulsar(x, y, size, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const angle = time.t * 5.5; // gira muy rápido, como un faro
  for (const beamOffset of [0, Math.PI]) {
    const beamX = Math.cos(angle + beamOffset),
      beamY = Math.sin(angle + beamOffset),
      perpX = -beamY,
      perpY = beamX,
      beamLength = size * 4.2;
    const beamGradient = ctx.createLinearGradient(
      x,
      y,
      x + beamX * beamLength,
      y + beamY * beamLength,
    );
    if (beamGradient && beamGradient.addColorStop) {
      beamGradient.addColorStop(0, 'rgba(200,225,255,.85)');
      beamGradient.addColorStop(1, 'rgba(140,190,255,0)');
      ctx.fillStyle = beamGradient;
    }
    ctx.beginPath();
    ctx.moveTo(x + perpX * size * 0.25, y + perpY * size * 0.25);
    ctx.lineTo(
      x + beamX * beamLength + perpX * size * 0.6,
      y + beamY * beamLength + perpY * size * 0.6,
    );
    ctx.lineTo(
      x + beamX * beamLength - perpX * size * 0.6,
      y + beamY * beamLength - perpY * size * 0.6,
    );
    ctx.lineTo(x - perpX * size * 0.25, y - perpY * size * 0.25);
    ctx.closePath();
    ctx.fill();
  }
  const coreGlow = ctx.createRadialGradient(x, y, 0, x, y, size * 1.8);
  if (coreGlow && coreGlow.addColorStop) {
    coreGlow.addColorStop(0, 'rgba(235,245,255,1)');
    coreGlow.addColorStop(0.4, 'rgba(150,200,255,.6)');
    coreGlow.addColorStop(1, 'rgba(120,170,255,0)');
    ctx.fillStyle = coreGlow;
    ctx.beginPath();
    ctx.arc(x, y, size * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
/**
 * Sonido al tocar una nebulosa o un púlsar.
 *
 * @param {boolean} isRising Notas que suben (nebulosa) o que bajan (púlsar).
 */
function objChime(isRising) {
  if (!AC || settings.muted) {
    return;
  }
  try {
    const now = AC.currentTime,
      notes = isRising ? [7, 12, 16, 19] : [19, 15, 12, 7];
    notes.forEach((semitones, i) =>
      uiTone(ROOT * Math.pow(2, semitones / 12), now + i * 0.06, 1.1, 0.04),
    );
  } catch (e) {}
}
/** La nebulosa lanza al jugador hasta dos anillos hacia arriba, sin pasar la meta. */
function starLaunch() {
  const ringsUp = Math.min(2, curGoal() - run.level);
  if (ringsUp <= 0) {
    return;
  }
  setJumping(true);
  setJumpT(0);
  setJumpTarget(ringsUp);
  setCrossed(false);
  starBoost = true;
  setPending(false);
}
/** El púlsar empuja al jugador un anillo hacia abajo. */
function starPush() {
  if (run.level <= 0) {
    return;
  }
  pushFrom = run.level;
  setLevel(run.level - 1);
  pushing = true;
  pushT = 0;
  setAppear(0);
  setAstFade(0);
}
// Niveles 4 a 8 (índices 3 a 7): recorridos de tipos de anillo, objetos y dificultad.
// Cada recorrido es [cantidad, tipo]; courseMaps lo expande a un tipo por nivel de anillo.
const LATE_LEVEL_COURSES = {
  3: [
    [4, 'clasico'],
    [3, 'freno'],
    [2, 'clasico'],
    [3, 'muralla'],
    [3, 'freno'],
    [2, 'clasico'],
    [3, 'contragiro'],
    [3, 'respiracion'],
    [3, 'freno'],
    [2, 'clasico'],
    [1, 'gusano'],
    [12, 'orbita'],
    [2, 'clasico'],
    [3, 'freno'],
    [3, 'escalera'],
  ], // 29: boca del gusano · 30–41: dentro, modo Órbita
  4: [
    [4, 'clasico'],
    [3, 'marea'],
    [2, 'clasico'],
    [3, 'marea'],
    [3, 'freno'],
    [3, 'respiracion'],
    [3, 'marea'],
    [2, 'clasico'],
    [3, 'contragiro'],
    [3, 'marea'],
    [3, 'muralla'],
    [3, 'escalera'],
    [3, 'marea'],
    [3, 'freno'],
    [3, 'marea'],
    [2, 'clasico'],
    [3, 'escalera'],
  ],
  5: [
    [4, 'clasico'],
    [3, 'muralla'],
    [2, 'clasico'],
    [3, 'freno'],
    [3, 'respiracion'],
    [3, 'muralla'],
    [2, 'clasico'],
    [3, 'contragiro'],
    [3, 'muralla'],
    [3, 'escalera'],
    [3, 'freno'],
    [3, 'muralla'],
    [2, 'clasico'],
    [3, 'respiracion'],
    [3, 'contragiro'],
    [3, 'freno'],
    [3, 'escalera'],
  ],
  6: [
    [3, 'clasico'],
    [3, 'arrastre'],
    [2, 'clasico'],
    [3, 'muralla'],
    [3, 'arrastre'],
    [3, 'freno'],
    [3, 'respiracion'],
    [3, 'arrastre'],
    [3, 'contragiro'],
    [3, 'muralla'],
    [3, 'arrastre'],
    [3, 'freno'],
    [3, 'escalera'],
    [3, 'arrastre'],
    [3, 'muralla'],
    [3, 'contragiro'],
    [2, 'escalera'],
  ],
  7: [
    [3, 'clasico'],
    [3, 'muralla'],
    [3, 'arrastre'],
    [3, 'freno'],
    [3, 'muralla'],
    [3, 'respiracion'],
    [3, 'contragiro'],
    [3, 'escalera'],
    [3, 'arrastre'],
    [3, 'muralla'],
    [3, 'freno'],
    [3, 'contragiro'],
    [3, 'respiracion'],
    [3, 'arrastre'],
    [3, 'freno'],
    [2, 'muralla'],
    [2, 'escalera'],
  ],
};
const courseMaps = {};
// multiplicadores por nivel: velocidad de los anillos y del agujero negro
const RING_MUL = [1, 1, 1.08, 1.1, 1.12, 1.25, 1.4, 1.55];
const HOLE_MUL = [1, 0.95, 1.05, 1.12, 1.14, 1.25, 1.35, 1.45];
/**
 * Cuánto se estira un anillo en un ángulo: por fuerzas de marea (óvalo que gira) o por la onda de
 * la nova.
 *
 * @param {object} ring Anillo.
 * @param {number} angle Ángulo, en radianes.
 * @returns {number} Factor del radio (1 = sin estirar).
 */
const stretchAt = (ring, angle) =>
  ring && ring.type === 'marea'
    ? 1 + 0.05 * Math.cos(2 * (angle - (ring.tid || 0)))
    : ring && ring.type === 'nova'
      ? 1 + novaPush(ring, angle, beatTime()) / Math.max(20, rr(ring.k))
      : 1;
// Andrómeda, nova: la estrella se carga 3 golpes y estalla al empezar cada compás; su onda empuja
// la muralla hacia afuera y abre la órbita un instante.
const NOVA_BAR = () => 4 * TB;
const novaTau = musicTime => {
  const barLength = NOVA_BAR();
  return ((musicTime % barLength) + barLength) % barLength;
}; // tiempo desde el último estallido
/**
 * Forma de la onda de la nova: sube rápido, se sostiene y se apaga suave.
 *
 * @param {number} tau Segundos desde el último estallido.
 * @returns {number} De 0 a 1.
 */
function novaEnv(tau) {
  if (tau < 0.07) {
    return tau / 0.07;
  }
  if (tau < 0.46) {
    return 1;
  }
  if (tau < 0.86) {
    const fadeProgress = (tau - 0.46) / 0.4;
    return 1 - fadeProgress * fadeProgress * (3 - 2 * fadeProgress);
  }
  return 0;
}
/**
 * Cuánto empuja la nova la muralla hacia afuera en un ángulo. Entre estallidos la muralla se
 * hincha un poco en cada golpe de carga; durante la onda, empuja más cerca de la estrella.
 *
 * @param {object} ring Anillo de nova (`na` es el ángulo de la estrella).
 * @param {number} angle Ángulo, en radianes.
 * @param {number} musicTime Tiempo de la canción, en segundos.
 * @returns {number} Empuje, en píxeles de pantalla.
 */
function novaPush(ring, angle, musicTime) {
  const tau = novaTau(musicTime),
    envelope = novaEnv(tau);
  if (envelope <= 0) {
    if (tau < TB) {
      return 0;
    }
    const beatsSince = Math.floor(tau / TB),
      sinceBeat = tau - beatsSince * TB;
    return (1.5 + 1.2 * beatsSince) * Math.exp(-sinceBeat * 9);
  }
  const novaAngle = ring.na + ring.phase,
    angleDistance = Math.abs(Math.atan2(Math.sin(angle - novaAngle), Math.cos(angle - novaAngle)));
  if (angleDistance < 0.01) {
    return 0;
  }
  return envelope * (32 + 24 * Math.exp(-angleDistance * 1.1));
} // en el ángulo exacto de la estrella no hay empuje: ella se queda en su lugar

/** Lo que este módulo hace al cargar el juego; main.js lo llama en orden. */
export function initBeatObjects() {
  try {
    wallet = parseInt(localStorage.getItem('orbita_estrellas') || '0', 10) || 0;
  } catch (e) {}
  elWallet = document.getElementById('wallet');
  updateWallet(false);
  for (const levelIndex in LATE_LEVEL_COURSES) {
    const course = ['clasico'];
    for (const [count, type] of LATE_LEVEL_COURSES[levelIndex]) {
      for (let j = 0; j < count; j++) {
        course.push(type);
      }
    }
    while (course.length < 60) {
      course.push('clasico');
    }
    courseMaps[levelIndex] = course;
  }
  COIN_RINGS[3] = new Set([3, 8, 12, 17, 23, 45]);
  COIN_RINGS[4] = new Set([1, 3, 4, 18, 23, 32]);
  COIN_RINGS[5] = new Set([3, 7, 13, 17, 24, 37]);
  COIN_RINGS[6] = new Set([1, 3, 7, 11, 20, 42]);
  COIN_RINGS[7] = new Set([1, 3, 4, 13, 16, 28]);
  updateWallet(false);
}

/**
 * Cambia `lastBeatIdx` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setLastBeatIdx(value) {
  lastBeatIdx = value;
  return value;
}

/**
 * Cambia `pushT` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setPushT(value) {
  pushT = value;
  return value;
}

/**
 * Cambia `pushing` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setPushing(value) {
  pushing = value;
  return value;
}

/**
 * Cambia `runCoins` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setRunCoins(value) {
  runCoins = value;
  return value;
}

/**
 * Cambia `starBoost` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setStarBoost(value) {
  starBoost = value;
  return value;
}

/**
 * Cambia `wallet` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setWallet(value) {
  wallet = value;
  return value;
}

export {
  HOLE_MUL,
  NOVA_BAR,
  RING_MUL,
  bassBreath,
  beatKick,
  beatPhase,
  beatTime,
  coinChime,
  courseMaps,
  drawCoin,
  drawNebula,
  drawPulsar,
  elWallet,
  lastBeatIdx,
  novaEnv,
  novaPush,
  novaTau,
  objChime,
  obsAng,
  obsRad,
  placeInGap,
  pushFrom,
  pushT,
  pushing,
  runCoins,
  starBoost,
  starLaunch,
  starPush,
  stretchAt,
  updateWallet,
  wallet,
};
