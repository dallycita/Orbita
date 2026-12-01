/**
 * Dentro del agujero de gusano, modo ÓRBITA (anillos 30 a 41): la corriente lanza sola al planeta
 * al siguiente anillo cada pocos golpes de la música; tocar cambia el sentido en que gira sobre su
 * anillo, para quedar bajo el hueco. Entrada y salida son un portal corto (menos de un segundo)
 * hecho con la lente real: el mundo se estira y se abre en un círculo de luz con aberración
 * cromática. `wh` guarda el estado (ph: 'in', 'orb' u 'out'); null fuera del gusano.
 */
import {
  BONE,
  CX,
  CY,
  GAP,
  H,
  PR,
  R0,
  S,
  W,
  buzz,
  clamp,
  ctx,
  frac,
  reduceMotion,
} from '../core/display.js';
import { AC, ROOT, master, noise, noiseHit, thump } from '../audio/engine.js';
import { TB, dKick, echoBus, impact } from '../audio/music-tracks.js';
import {
  camera,
  run,
  setAppear,
  setCamLevel,
  setJumpTarget,
  setJumping,
  setLevel,
  setPAng,
  setPLevel,
  setScore,
  state,
} from '../core/state.js';
import { sizeK } from './planets.js';
import {
  effects,
  hole,
  setBurns,
  setFlash,
  setLastEaten,
  setPending,
  setPulse,
  setShake,
  setSunLevel,
  setTexts,
  setTrail,
  time,
  tutorialState,
} from '../core/run-state.js';
import { seenTypes } from './courses.js';
import { beatKick, beatTime } from './beat.js';
import { WH_K, WORM_COL, bend, bendW, lensP, setBend, setWhRip } from './gravitational-lens.js';
import { hazardTip } from './hazards.js';

import { settings } from '../core/settings.js';
import { misEvent } from './missions.js';
import { advanceJourney } from '../core/journey.js';
import { GOAL } from '../data/levels.js';
import { rr } from '../core/geometry.js';
import { ensureRings } from './rings.js';
import { emit } from '../core/events.js';
import { storageSet } from '../core/storage.js';

/**
 * Golpes de música entre lanzamientos: cuatro en los primeros anillos (para aprender), luego tres.
 *
 * @returns {number} Golpes de música.
 */
const whGap = () => (run.level + 1 < 34 ? 4 : 3);
// ORB_W: velocidad de giro sobre el anillo, en radianes por segundo; WH_IN y WH_OUT: duración
// del portal de entrada y de salida, en segundos.
const ORB_W = 1.75;
const WH_IN = 0.78;
const WH_OUT = 0.7;
let wh = null;
let whShock = null;
/**
 * Sonido de entrada: un tirón grave que sube, con el aire que se arrastra hacia la boca.
 *
 * @param {number} duration Duración, en segundos.
 */
function playWormholePullSound(duration) {
  if (!AC || settings.muted) {
    return;
  }
  try {
    const now = AC.currentTime,
      lowOscillator = AC.createOscillator(),
      lowGain = AC.createGain(),
      highOscillator = AC.createOscillator(),
      highGain = AC.createGain();
    lowOscillator.type = 'sine';
    lowOscillator.frequency.setValueAtTime(48, now);
    lowOscillator.frequency.exponentialRampToValueAtTime(190, now + duration);
    lowGain.gain.setValueAtTime(0.0001, now);
    lowGain.gain.exponentialRampToValueAtTime(0.5, now + duration * 0.85);
    lowGain.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.25);
    highOscillator.type = 'triangle';
    highOscillator.frequency.setValueAtTime(ROOT / 2, now);
    highOscillator.frequency.exponentialRampToValueAtTime(ROOT * 2, now + duration);
    highGain.gain.setValueAtTime(0.0001, now);
    highGain.gain.exponentialRampToValueAtTime(0.06, now + duration * 0.9);
    highGain.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.15);
    lowOscillator.connect(lowGain);
    lowGain.connect(master);
    highOscillator.connect(highGain);
    highGain.connect(master);
    lowOscillator.start(now);
    highOscillator.start(now);
    lowOscillator.stop(now + duration + 0.3);
    highOscillator.stop(now + duration + 0.2);
    noiseHit(now, duration + 0.1, 'bandpass', 300, 0.32, master, 7000);
  } catch (e) {}
}
/** Sonido de salida: un golpe con eco. */
function playWormholeBoomSound() {
  if (!AC || settings.muted) {
    return;
  }
  try {
    const now = AC.currentTime;
    dKick(now);
    noiseHit(now, 1.1, 'lowpass', 5000, 0.45, master, 120);
    const echo = echoBus();
    [12, 7, 0].forEach((semitones, i) => {
      const oscillator = AC.createOscillator(),
        envelope = AC.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = ROOT * Math.pow(2, semitones / 12);
      envelope.gain.setValueAtTime(0.0001, now + i * 0.06);
      envelope.gain.exponentialRampToValueAtTime(0.07, now + i * 0.06 + 0.01);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.06 + 0.9);
      oscillator.connect(envelope);
      envelope.connect(echo);
      envelope.connect(master);
      oscillator.start(now + i * 0.06);
      oscillator.stop(now + i * 0.06 + 1);
    });
  } catch (e) {}
}
const MOUTH_GROWTH = 46; // cuánto crece la boca al entrar (hasta cubrir toda la pantalla)
/**
 * Empieza la entrada al gusano desde la posición actual del planeta: fija la lente al máximo y
 * corta el salto en curso.
 */
function whEnter() {
  const [wx, wy] = bendW(),
    orbitRadius = rr(run.pLevel);
  wh = {
    ph: 'in',
    t: 0,
    dir: 1,
    ex: Math.cos(run.pAng) * orbitRadius,
    ey: Math.sin(run.pAng) * orbitRadius,
    wx,
    wy,
    nextB: 0,
  };
  setJumping(false);
  setPending(false);
  setTexts(effects.texts.filter(text => !text.tip));
  bend.fixed = true;
  bend.str = 1;
  bend.grow = 1;
  setShake(reduceMotion ? 0 : 3);
  buzz([20, 30, 50]);
  playWormholePullSound(WH_IN * 0.85);
}
/** Termina la entrada: el planeta aparece dentro, sobre el anillo WH_K, y empieza ÓRBITA. */
function finishWormholeEntry() {
  wh.ph = 'orb';
  setBend({ str: 0, a: -Math.PI / 2, L: 0, on: false, grow: 1, fixed: false });
  setLevel(WH_K);
  setPLevel(WH_K);
  setPAng(-Math.PI / 2);
  setJumpTarget(1);
  setTrail([]); // del otro lado el planeta aparece sobre el anillo WH_K, sin estela
  setScore(run.score + 1);
  if (!tutorialState.tutorial) {
    misEvent('ring');
    misEvent('reach', run.level);
  }
  emit('ringChanged');
  ensureRings();
  setAppear(0);
  setPulse(1);
  setFlash(0.25);
  setShake(reduceMotion ? 0 : 6);
  const beatIndex = Math.floor(beatTime() / TB);
  wh.gapB = 4;
  wh.nextB = beatIndex + 3 + (beatIndex % 2);
  try {
    if (AC) {
      impact(AC.currentTime);
    }
  } catch (e) {}
  buzz(30);
  thump();
  hazardTip('orbVisto', 'Órbita', 'Toca para cambiar de sentido', WORM_COL);
}
/** Empieza la salida del gusano: la otra boca se abre detrás del planeta y lo escupe. */
function whStartOut() {
  wh.ph = 'out';
  wh.t = 0;
  // la otra boca queda justo detrás de ti y te escupe hacia afuera
  setBend({ str: 1, a: run.pAng, L: run.level - 0.55, on: true, grow: MOUTH_GROWTH, fixed: true });
  setShake(reduceMotion ? 0 : 6);
  buzz([30, 40, 60]);
  playWormholeBoomSound();
}
/**
 * Termina la salida: apaga la lente, lanza las ondas por los anillos y la onda de choque, aleja
 * el agujero negro y, la primera vez, muestra el dato real sobre los agujeros de gusano.
 */
function finishWormholeExit() {
  const [mouthX, mouthY] = bendW();
  wh = null;
  setBend({ str: 0, a: -Math.PI / 2, L: 0, on: false, grow: 1, fixed: false });
  setWhRip({ t: 0, x: mouthX, y: mouthY });
  whShock = { t: 0, cx: CX + mouthX * S, cy: CY + mouthY * S };
  setSunLevel(Math.min(hole.sunLevel, run.level - 2.2));
  setLastEaten(Math.floor(hole.sunLevel));
  setBurns([]);
  setPulse(1);
  setShake(reduceMotion ? 0 : 7);
  thump();
  buzz([40, 60]);
  for (let i = 0; i < 40; i++) {
    const angle = Math.random() * Math.PI * 2,
      speed = 50 + Math.random() * 200;
    effects.particles.push({
      x: mouthX,
      y: mouthY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.6 + Math.random() * 0.6,
      col: ['#ffffff', WORM_COL, '#9fd8ff', '#ffb3e6'][i % 4],
      s: 1.5 + Math.random() * 2,
    });
  }
  effects.texts.push({
    txt: '¡Saliste del gusano!',
    x: 0,
    y: -R0 - 72,
    life: 1.6,
    size: 20,
    col: WORM_COL,
    center: true,
  });
  if (!seenTypes.whDato) {
    seenTypes.whDato = 1;
    storageSet('orbita_p1_vistos', JSON.stringify(seenTypes));
    effects.texts.push({
      txt: 'Dato real: la relatividad los permite,',
      x: 0,
      y: -R0 - 140,
      life: 3.8,
      size: 11,
      col: BONE,
      center: true,
    });
    effects.texts.push({
      txt: 'pero nadie ha visto uno todavía',
      x: 0,
      y: -R0 - 126,
      life: 3.8,
      size: 11,
      col: BONE,
      center: true,
    });
  }
}
/** Toque en modo ÓRBITA: invierte el sentido de giro sobre el anillo. */
function whTap() {
  if (!wh || wh.ph !== 'orb') {
    return;
  }
  wh.dir *= -1;
  wh.flipT = 1;
  noise(0.06, 2500, 7000, 0.07, 'highpass');
  buzz(8);
}
/**
 * Avanza un cuadro el portal de entrada o de salida: hace crecer o encoger la boca y mueve el
 * planeta hacia su centro.
 *
 * @param {number} dt Tiempo del cuadro, en segundos.
 */
function whTrans(dt) {
  wh.t += dt;
  advanceJourney(dt, 1.5 + 3 * clamp(wh.t / WH_IN, 0, 1), Math.min(1, run.level / GOAL));
  setCamLevel(camera.camLevel + (run.level - camera.camLevel) * Math.min(1, dt * 6));
  if (wh.ph === 'in') {
    const progress = clamp(wh.t / WH_IN, 0, 1),
      fallProgress = clamp(progress / 0.5, 0, 1),
      fallEased = fallProgress * fallProgress;
    // la boca crece hacia ti hasta cubrir la pantalla
    bend.grow = 1 + (MOUTH_GROWTH - 1) * Math.pow(progress, 2.6);
    const x = wh.ex + (wh.wx - wh.ex) * fallEased,
      // la Tierra cae hacia su centro (y la lente la estira en arco)
      y = wh.ey + (wh.wy - wh.ey) * fallEased;
    setPAng(Math.atan2(y, x));
    setPLevel((Math.hypot(x, y) - R0) / GAP + camera.camLevel);
    if (Math.random() < 0.6) {
      const [lensedX, lensedY] = lensP(x, y);
      effects.particles.push({
        x: lensedX,
        y: lensedY,
        vx: (wh.wx - lensedX) * 2,
        vy: (wh.wy - lensedY) * 2,
        life: 0.35,
        col: Math.random() < 0.5 ? '#ffffff' : WORM_COL,
        s: 1.4,
      });
    }
    if (progress >= 1) {
      finishWormholeEntry();
    }
  } else {
    const progress = clamp(wh.t / WH_OUT, 0, 1),
      eased = 1 - Math.pow(1 - progress, 3);
    bend.grow = 1 + (MOUTH_GROWTH - 1) * Math.pow(1 - eased, 2.2);
    bend.str = 1 - clamp((progress - 0.7) / 0.3, 0, 1); // la boca se encoge detrás de ti y se apaga
    if (progress >= 1) {
      finishWormholeExit();
    }
  }
}
/**
 * Dibuja el anillo de luz del portal con los colores separados, como en una lente real
 * (aberración cromática).
 *
 * @param {number} x Centro horizontal, en píxeles de pantalla.
 * @param {number} y Centro vertical, en píxeles de pantalla.
 * @param {number} radius Radio, en píxeles de pantalla.
 * @param {number} alpha Opacidad, de 0 a 1.
 * @param {number} width Grosor base, en píxeles de pantalla.
 */
function drawChromaticRing(x, y, radius, alpha, width) {
  if (radius < 1 || alpha <= 0.01) {
    return;
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha * 0.25;
  ctx.strokeStyle = WORM_COL;
  ctx.lineWidth = width * 7;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
  const spread = width * 1.3;
  [
    ['#ff6fb5', -spread],
    ['#7fd6ff', spread],
    ['#ffffff', 0],
  ].forEach(([color, offset]) => {
    ctx.globalAlpha = alpha * (offset ? 0.75 : 0.95);
    ctx.strokeStyle = color;
    ctx.lineWidth = width * (offset ? 1.1 : 0.9);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, radius + offset), 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.restore();
}
/**
 * Dibuja cómo se ve todo estando dentro: el mismo cielo y los mismos anillos vistos a través de
 * la garganta del gusano, la corriente, hacia dónde gira el planeta y cuánto falta para el
 * siguiente lanzamiento.
 *
 * @param {number} alpha Opacidad del efecto, de 0 a 1.
 */
function drawInside(alpha) {
  if (alpha <= 0.01) {
    return;
  }
  const currentBeatTime = beatTime(),
    kick = beatKick(),
    halfDiagonal = Math.hypot(W, H) * 0.5,
    throatRadius = halfDiagonal * (0.8 + 0.015 * Math.sin(time.t * 1.3)) + kick * 4;
  ctx.save();
  ctx.globalAlpha = alpha * 0.1;
  ctx.fillStyle = '#5a46d6';
  ctx.fillRect(0, 0, W, H);
  // la corriente: luz que fluye hacia afuera, más rápida en cada golpe
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (let i = 0; i < 44; i++) {
    const angle = i * 2.399 + 0.4,
      u = frac(time.t * 0.55 + frac(Math.sin(i * 12.9898) * 43758.5453) + kick * 0.02),
      r = (((R0 * 0.8 + u * (halfDiagonal - R0 * 0.8)) * S) / 1.6) * 1.6;
    ctx.globalAlpha = alpha * Math.sin(Math.PI * u) * 0.22;
    ctx.strokeStyle = i % 3 ? WORM_COL : '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(CX + Math.cos(angle) * r, CY + Math.sin(angle) * r);
    ctx.lineTo(CX + Math.cos(angle) * (r + 26 + 30 * u), CY + Math.sin(angle) * (r + 26 + 30 * u));
    ctx.stroke();
  }
  // luz de afuera que da vueltas en el borde de la garganta (la misma imagen, repetida)
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2 + time.t * 0.35 * (i % 2 ? 1 : -1);
    ctx.globalAlpha = alpha * 0.16;
    ctx.strokeStyle = i % 2 ? '#9fd8ff' : '#ffb3e6';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(CX, CY, throatRadius * (0.97 + 0.02 * (i % 3)), angle, angle + 0.22);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  const throatShadow = ctx.createRadialGradient(
    CX,
    CY,
    throatRadius * 0.86,
    CX,
    CY,
    throatRadius * 1.12,
  );
  if (throatShadow && throatShadow.addColorStop) {
    throatShadow.addColorStop(0, 'rgba(6,4,22,0)');
    throatShadow.addColorStop(0.45, 'rgba(10,6,34,' + 0.55 * alpha + ')');
    throatShadow.addColorStop(1, 'rgba(4,3,14,' + 0.92 * alpha + ')');
    ctx.globalAlpha = 1;
    ctx.fillStyle = throatShadow;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
  drawChromaticRing(CX, CY, throatRadius * 0.9, alpha * 0.55, 1.6);
  if (!wh || wh.ph !== 'orb' || state !== 'play') {
    return;
  }
  // hacia dónde giras: tres flechitas delante de la Tierra, sobre tu anillo
  const orbitRadius = rr(run.pLevel) * S,
    flipGlow = wh.flipT || 0;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = WORM_COL;
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 3; i++) {
    const angle = run.pAng + wh.dir * (0.2 + i * 0.1),
      x = CX + Math.cos(angle) * orbitRadius,
      y = CY + Math.sin(angle) * orbitRadius,
      tx = -Math.sin(angle) * wh.dir,
      ty = Math.cos(angle) * wh.dir,
      nx = Math.cos(angle),
      ny = Math.sin(angle),
      arrowSize = 4.5;
    ctx.globalAlpha = (0.75 - i * 0.22) * (1 + flipGlow * 0.3);
    ctx.beginPath();
    ctx.moveTo(x - tx * arrowSize + nx * arrowSize, y - ty * arrowSize + ny * arrowSize);
    ctx.lineTo(x, y);
    ctx.lineTo(x - tx * arrowSize - nx * arrowSize, y - ty * arrowSize - ny * arrowSize);
    ctx.stroke();
  }
  // cuánto falta para que la corriente te lance: un arco alrededor de la Tierra que se llena con la
  // música
  const beatGap = wh.gapB || 2,
    launchProgress = clamp((currentBeatTime / TB - (wh.nextB - beatGap)) / beatGap, 0, 1),
    planetX = CX + Math.cos(run.pAng) * orbitRadius,
    planetY = CY + Math.sin(run.pAng) * orbitRadius,
    arcRadius = PR * S * 1.15 * sizeK() + 6;
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = WORM_COL;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(planetX, planetY, arcRadius, -Math.PI / 2, -Math.PI / 2 + launchProgress * Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.arc(planetX, planetY, arcRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Cambia `wh` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setWh(value) {
  wh = value;
  return value;
}

/**
 * Cambia `whShock` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setWhShock(value) {
  whShock = value;
  return value;
}

export {
  ORB_W,
  WH_IN,
  WH_OUT,
  drawInside,
  wh,
  whEnter,
  whGap,
  whShock,
  whStartOut,
  whTap,
  whTrans,
};
