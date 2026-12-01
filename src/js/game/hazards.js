/**
 * Peligros de la partida: ondas de supernova, novas, cometas, chorros de energía, llamaradas y
 * estrellas veloces. Los crea al aterrizar, los avanza cada cuadro, detecta si alcanzan al
 * planeta, los dibuja y les pone sonido. Su estado vive en 11-peligros-datos.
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
import { AC, NOISE, ROOT, noise } from '../audio/engine.js';
import { TB } from '../audio/music-tracks.js';
import { camera, run, state } from '../core/state.js';
import { sizeK } from './planets.js';
import {
  effects,
  hole,
  setFlash,
  setHoleFlare,
  setPulse,
  setShake,
  setTexts,
  time,
  tutorialState,
} from '../core/run-state.js';
import { seenTypes } from './courses.js';
import {
  NOVA_BAR,
  beatKick,
  beatPhase,
  beatTime,
  novaEnv,
  novaPush,
  novaTau,
  obsAng,
} from './beat.js';
import {
  beamCount,
  beams,
  comets,
  flareT,
  flareWarn,
  hot,
  hotT,
  novaSrc,
  setBeamCount,
  setBeams,
  setComets,
  setFlareT,
  setFlareWarn,
  setHot,
  setHotT,
  setNovaSrc,
  setSkyFlash,
  setSstars,
  setWaves,
  skyFlash,
  sstars,
  waves,
} from './hazard-state.js';

import { BEAM_AT, COMET_AT, COMET_TIME, FLARE_AT, SN_AT } from '../data/hazards.js';
import { settings } from '../core/settings.js';
import { misEvent } from './missions.js';
import { uiOut, uiTone } from '../audio/ui-sounds.js';
import { rr } from '../core/geometry.js';

// Novas por nivel y anillo: sp es la velocidad de la cáscara (unidades del juego por segundo),
// per el periodo entre cáscaras en golpes, gaps y gw el número y ancho (radianes) de los huecos,
// n cuántas cáscaras salen y big marca la gran nova final.
const NOVA_AT = {
  2: {
    6: { sp: 52, per: 8, gaps: 3, gw: 0.62, n: 3 },
    15: { sp: 58, per: 8, gaps: 3, gw: 0.52, n: 4 },
    24: { sp: 64, per: 6, gaps: 2, gw: 0.5, n: 5 },
    33: { sp: 70, per: 6, gaps: 2, gw: 0.44, n: 5 },
    43: { sp: 40, per: 99, gaps: 1, gw: 0.55, n: 1, big: 1 },
  },
};
const NOVA_LIFE = 5.2; // segundos que vive cada cáscara de nova (más en la grande)
/**
 * Sacudida, vibración y sonido de cristal cuando una nova lanza una cáscara.
 *
 * @param {object} source Fuente de nova (de novaSrc); source.big indica la gran nova.
 */
function novaBurst(source) {
  setShake(Math.max(effects.shake, reduceMotion ? 0 : source.big ? 9 : 3));
  buzz(source.big ? [30, 30, 80] : 18);
  if (AC && !settings.muted) {
    try {
      const now = AC.currentTime;
      noise(source.big ? 1.2 : 0.5, 7000, 900, source.big ? 0.26 : 0.14, 'highpass');
      [12, 19, 24].forEach((semitones, i) =>
        uiTone(
          ROOT * 2 * Math.pow(2, (semitones + (source.big ? -12 : 0)) / 12),
          now + i * 0.03,
          source.big ? 1.6 : 0.8,
          0.035,
        ),
      );
    } catch (e) {}
  }
}
/**
 * Crea una fuente de nova a un lado del agujero, dos anillos por encima (cuatro si es la grande),
 * sincronizada con los golpes de la música.
 *
 * @param {number} ringLevel Nivel de anillo donde aterrizó el planeta.
 * @param {object} config Configuración de NOVA_AT para ese anillo.
 */
function spawnNova(ringLevel, config) {
  const side = Math.random() < 0.5 ? -1 : 1,
    currentBeatTime = beatTime(),
    P = config.per * TB;
  const b0 = Math.ceil((currentBeatTime + 1.1) / TB) * TB; // el primer estallido cae en un golpe
  novaSrc.push({
    k: ringLevel + (config.big ? 4 : 2),
    ang: -Math.PI / 2 + side * (config.big ? 1.25 : 0.95 + Math.random() * 0.3),
    b0,
    P,
    n: config.n,
    sp: config.sp,
    gaps: config.gaps,
    gw: config.gw,
    big: !!config.big,
    rot: Math.random() * 6.28,
    done: false,
    lastB: -1,
  });
}
/**
 * Lista las cáscaras de nova vivas en un instante.
 *
 * @param {number} musicTime Tiempo de la música, en segundos.
 * @param {number} cameraLevel Nivel de anillo de la cámara.
 * @returns {Array<object>} Cáscaras {cx, cy, r, age, s, i}: centro y radio en unidades del
 *   juego, edad en segundos, fuente e índice de la cáscara.
 */
function getNovaShells(musicTime, cameraLevel) {
  const shells = [];
  for (const s of novaSrc) {
    const sourceRadius = R0 + (s.k - cameraLevel) * GAP,
      cx = Math.cos(s.ang) * sourceRadius,
      cy = Math.sin(s.ang) * sourceRadius;
    for (let i = 0; i < s.n; i++) {
      const burstTime = s.b0 + i * s.P,
        age = musicTime - burstTime;
      if (age < 0 || age > NOVA_LIFE * (s.big ? 1.6 : 1)) {
        continue;
      }
      shells.push({ cx, cy, r: 4 + age * s.sp * (s.big ? 1.5 : 1), age, s, i });
    }
  }
  return shells;
}
/**
 * Dice si el planeta toca un filamento (no un hueco) de alguna cáscara de nova.
 *
 * @param {number} planetX Posición horizontal del planeta, en unidades del juego desde el centro.
 * @param {number} planetY Posición vertical del planeta, en unidades del juego desde el centro.
 * @param {number} musicTime Tiempo de la música, en segundos.
 * @param {number} cameraLevel Nivel de anillo de la cámara.
 * @returns {boolean} true si lo toca.
 */
function novaHit(planetX, planetY, musicTime, cameraLevel) {
  const hitRadius = PR * sizeK() + 3.5;
  for (const shell of getNovaShells(musicTime, cameraLevel)) {
    const dx = planetX - shell.cx,
      dy = planetY - shell.cy,
      distance = Math.hypot(dx, dy);
    if (Math.abs(distance - shell.r) > hitRadius + (shell.s.big ? 4 : 2)) {
      continue;
    }
    const angle = Math.atan2(dy, dx) - shell.s.rot - shell.i * 0.9;
    let inGap = false;
    for (let gapIndex = 0; gapIndex < shell.s.gaps; gapIndex++) {
      const gapCenter = (gapIndex * Math.PI * 2) / shell.s.gaps + Math.PI / 2 + 0.35,
        angleFromGap = Math.atan2(Math.sin(angle - gapCenter), Math.cos(angle - gapCenter));
      if (Math.abs(angleFromGap) < shell.s.gw / 2) {
        inGap = true;
      }
    }
    if (!inGap) {
      return true;
    }
  }
  return false;
}
// Ajustes finos por nivel, probados con jugadores simulados: cg multiplica la velocidad de los
// contragiros según el anillo, wv la duración de la onda, hg es el ancho de los huecos de las
// murallas (radianes) y arc el número de piedras de cada arco del contragiro.
const TUNE = {
  1: { cg: ringLevel => (ringLevel >= 44 ? 2.0 : 1.7), wv: 0.48, hg: 0.4, arc: 10 },
  2: { cg: ringLevel => 1.8, wv: 1, hg: 0.46, arc: 10 },
};
// waveProx: qué tan cerca está la onda del planeta (0 a 1, suavizado); waveBeepT: segundos hasta
// el siguiente pitido de aviso.
let waveProx = 0;
let waveBeepT = 0;
/** Borra todos los peligros activos (al empezar o reiniciar una partida). */
function hazardsReset() {
  setComets([]);
  setBeams([]);
  setFlareT(0);
  setFlareWarn(0);
  setBeamCount(0);
  setWaves([]);
  setNovaSrc([]);
  setSstars([]);
}
/**
 * Muestra una sola vez (guardado en localStorage) el aviso que explica un peligro nuevo.
 *
 * @param {string} key Clave del peligro en seenTypes.
 * @param {string} title Título del aviso.
 * @param {string} subtitle Explicación corta.
 * @param {string} col Color CSS del título.
 */
function hazardTip(key, title, subtitle, col) {
  if (seenTypes[key]) {
    return;
  }
  seenTypes[key] = 1;
  try {
    localStorage.setItem('orbita_p1_vistos', JSON.stringify(seenTypes));
  } catch (e) {}
  setTexts(effects.texts.filter(text => !text.tip));
  effects.texts.push({
    txt: title,
    x: 0,
    y: -R0 - 96,
    life: 2.6,
    size: 20,
    col,
    center: true,
    tip: true,
  });
  effects.texts.push({
    txt: subtitle,
    x: 0,
    y: -R0 - 76,
    life: 2.6,
    size: 12,
    col: BONE,
    center: true,
    tip: true,
  });
}
/**
 * Al aterrizar en un anillo, lanza los peligros que el nivel tiene programados para ese anillo
 * (cometas, chorros, ondas de supernova, novas y llamaradas). No hace nada en el tutorial.
 */
function hazardsOnLand() {
  if (tutorialState.tutorial) {
    return;
  }
  const ringLevel = run.level;
  if (COMET_AT[run.lvl] && COMET_AT[run.lvl].has(ringLevel)) {
    const sg = Math.random() < 0.5 ? -1 : 1,
      span = 2.7,
      crossTime = COMET_TIME[run.lvl] || 2.5;
    comets.push({
      k: run.level,
      sg,
      ang: run.pAng - sg * span,
      w: span / crossTime,
      t: 0,
      delay: 0.55,
      left: span + 1.2,
    });
    if (run.lvl === 7) {
      comets.push({
        k: run.level,
        sg: -sg,
        ang: run.pAng + sg * span,
        w: span / crossTime,
        t: 0,
        delay: 0.55,
        left: span + 1.2,
      });
      hazardTip(
        'pinza',
        'Cometas en pinza',
        'Vienen por los dos lados: salta antes de que se cierren',
        '#bfe6ff',
      );
    }
    hazardTip('cometa', 'Cometa', 'Viene por tu anillo: salta antes de que te alcance', '#bfe6ff');
    if (AC && !settings.muted) {
      try {
        const now = AC.currentTime,
          oscillator = AC.createOscillator(),
          envelope = AC.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(330, now);
        oscillator.frequency.exponentialRampToValueAtTime(1320, now + 0.55 + crossTime);
        envelope.gain.setValueAtTime(0.0001, now);
        envelope.gain.exponentialRampToValueAtTime(0.06, now + 0.55 + crossTime * 0.9);
        envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.6 + crossTime);
        oscillator.connect(envelope);
        envelope.connect(uiOut());
        oscillator.start(now);
        oscillator.stop(now + 0.7 + crossTime);
      } catch (e) {}
    }
  }
  if (BEAM_AT[run.lvl] && BEAM_AT[run.lvl].has(ringLevel)) {
    const targetLevel = (setBeamCount(beamCount + 1) - 1) % 2 === 0 ? run.level + 1 : run.level;
    beams.push({ k: targetLevel, t: 0, warn: 1.2, fire: 0.35, fired: false });
    hazardTip(
      'rayo',
      'Chorro de energía',
      'No estés en el anillo que brilla cuando dispare',
      '#9fd4ff',
    );
    if (AC && !settings.muted) {
      try {
        const now = AC.currentTime,
          oscillator = AC.createOscillator(),
          envelope = AC.createGain();
        oscillator.type = 'sawtooth';
        oscillator.frequency.setValueAtTime(220, now);
        oscillator.frequency.exponentialRampToValueAtTime(880, now + 1.2);
        envelope.gain.setValueAtTime(0.0001, now);
        envelope.gain.exponentialRampToValueAtTime(0.05, now + 1.1);
        envelope.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
        oscillator.connect(envelope);
        envelope.connect(uiOut());
        oscillator.start(now);
        oscillator.stop(now + 1.3);
      } catch (e) {}
    }
  }
  if (SN_AT[run.lvl] && SN_AT[run.lvl][ringLevel] && !waves.some(wave => !wave.over)) {
    spawnWave(ringLevel + SN_AT[run.lvl][ringLevel], SN_AT[run.lvl][ringLevel]);
  }
  if (NOVA_AT[run.lvl] && NOVA_AT[run.lvl][ringLevel]) {
    spawnNova(ringLevel, NOVA_AT[run.lvl][ringLevel]);
  }
  if (FLARE_AT[run.lvl] && FLARE_AT[run.lvl].has(ringLevel)) {
    setFlareWarn(0.8);
    hazardTip('llamarada', 'Llamarada', 'El agujero negro te ciega: sigue tu ritmo', '#ffe2b0');
  }
}
/**
 * Posición de una estrella veloz en su órbita elíptica, resolviendo la ecuación de Kepler
 * (M = E - e·sen E) con cinco pasos de Newton.
 *
 * @param {object} orbit Órbita: P periodo (segundos), M0 anomalía media inicial, e excentricidad,
 *   a semieje mayor (unidades del juego) y w argumento del periapsis (radianes).
 * @param {number} orbitTime Tiempo, en segundos.
 * @returns {number[]} [x, y] respecto al agujero negro, en unidades del juego.
 */
function getKeplerPosition(orbit, orbitTime) {
  const M = 2 * Math.PI * (orbitTime / orbit.P) + orbit.M0;
  let E = M;
  for (let i = 0; i < 5; i++) {
    E -= (E - orbit.e * Math.sin(E) - M) / (1 - orbit.e * Math.cos(E));
  }
  const r = orbit.a * (1 - orbit.e * Math.cos(E)),
    nu =
      2 *
      Math.atan2(
        Math.sqrt(1 + orbit.e) * Math.sin(E / 2),
        Math.sqrt(1 - orbit.e) * Math.cos(E / 2),
      ),
    angle = nu + orbit.w;
  return [Math.cos(angle) * r, Math.sin(angle) * r];
}
/**
 * Programa una onda de supernova: sale en un golpe de la música (la grande, al inicio de un
 * compás) y llega al anillo límite en otro golpe. Mientras espera suena un rumor que crece.
 *
 * @param {number} L Nivel de anillo límite hasta donde llega la onda.
 * @param {number} reach Cuántos anillos por encima del planeta llega (3 o más es la grande).
 */
function spawnWave(L, reach) {
  const learn = !seenTypes.onda,
    phase = beatPhase();
  let wait = phase < 0 ? 0.9 : (1 - phase) * TB;
  while (wait < 0.75) {
    wait += TB;
  } // sale justo en un golpe de la música
  const big = reach >= 3;
  if (big && phase >= 0) {
    const bar = 4 * TB,
      releaseTime = beatTime() + wait;
    wait += (bar - (((releaseTime % bar) + bar) % bar)) % bar;
    if (wait < 1.2) {
      wait += bar;
    }
  } // la gran onda: al inicio de un compás
  const travelSeconds =
    (reach === 1 ? 2.6 : reach === 2 ? 4.2 : 5.4) *
    (learn ? 1.45 : 1) *
    (TUNE[run.lvl] ? TUNE[run.lvl].wv : 1);
  const T = Math.max(2, Math.round(travelSeconds / TB)) * TB; // y llega al límite en otro golpe
  waves.push({
    big,
    t: 0,
    wait,
    T,
    L,
    reach,
    k0: 0,
    wk: 0,
    learn,
    released: false,
    over: false,
    hitDone: false,
    safe: false,
    broken: 0,
    trail: [],
    trailT: 0,
    ph: [Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28],
    knots: Array.from({ length: 30 }, () => ({
      a: Math.random() * 6.28,
      s: Math.random(),
      f: 2 + Math.random() * 5,
    })),
  });
  if (AC && !settings.muted) {
    try {
      // un rumor grave que crece hasta el golpe de salida
      const now = AC.currentTime,
        oscillator = AC.createOscillator(),
        envelope = AC.createGain(),
        lowpass = AC.createBiquadFilter();
      oscillator.type = 'sawtooth';
      lowpass.type = 'lowpass';
      oscillator.frequency.setValueAtTime(55, now);
      oscillator.frequency.exponentialRampToValueAtTime(110, now + wait);
      lowpass.frequency.setValueAtTime(200, now);
      lowpass.frequency.exponentialRampToValueAtTime(1400, now + wait);
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(0.12, now + wait * 0.95);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + wait + 0.05);
      oscillator.connect(lowpass);
      lowpass.connect(envelope);
      envelope.connect(uiOut());
      oscillator.start(now);
      oscillator.stop(now + wait + 0.1);
    } catch (e) {}
  }
}
/**
 * Suelta la onda desde el agujero negro: sacudida, destello y el estampido con su silbido.
 *
 * @param {object} wave Onda de supernova (de waves).
 */
function releaseWave(wave) {
  wave.released = true;
  wave.k0 = Math.max(hole.sunLevel + 0.35, run.level - 2.4);
  wave.wk = wave.k0;
  setShake(Math.max(effects.shake, reduceMotion ? 0 : wave.big ? 14 : 6));
  setFlash(Math.max(effects.flash, wave.big ? 0.55 : 0.25));
  buzz(wave.big ? [60, 30, 60, 30, 90] : [30, 20, 30]);
  if (wave.big) {
    setSkyFlash(Math.max(skyFlash, 0.5));
  }
  if (AC && !settings.muted) {
    try {
      const now = AC.currentTime,
        oscillator = AC.createOscillator(),
        envelope = AC.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(90, now);
      oscillator.frequency.exponentialRampToValueAtTime(30, now + 0.6);
      envelope.gain.setValueAtTime(wave.big ? 0.95 : 0.7, now);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + (wave.big ? 1.4 : 0.7));
      oscillator.connect(envelope);
      envelope.connect(uiOut());
      oscillator.start(now);
      oscillator.stop(now + 1.5);
      noise(wave.big ? 1.4 : 0.7, 5000, 120, wave.big ? 0.5 : 0.35, 'lowpass');
      if (wave.big) {
        [0, 7, 12].forEach(semitones => {
          const chordOscillator = AC.createOscillator(),
            chordGain = AC.createGain();
          chordOscillator.type = 'sawtooth';
          chordOscillator.frequency.value = (ROOT / 2) * Math.pow(2, semitones / 12);
          const lowpass = AC.createBiquadFilter();
          lowpass.type = 'lowpass';
          lowpass.frequency.value = 900; // un acorde que retumba
          chordGain.gain.setValueAtTime(0.0001, now);
          chordGain.gain.exponentialRampToValueAtTime(0.06, now + 0.05);
          chordGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
          chordOscillator.connect(lowpass);
          lowpass.connect(chordGain);
          chordGain.connect(uiOut());
          chordOscillator.start(now);
          chordOscillator.stop(now + 2.3);
        });
      }
      const whineOscillator = AC.createOscillator(),
        whineGain = AC.createGain(),
        bandpass = AC.createBiquadFilter();
      whineOscillator.type = 'triangle';
      bandpass.type = 'bandpass';
      bandpass.frequency.value = 2200;
      bandpass.Q.value = 2; // el silbido de la onda viajando
      whineOscillator.frequency.setValueAtTime(600, now);
      whineOscillator.frequency.exponentialRampToValueAtTime(1800, now + wave.T);
      whineGain.gain.setValueAtTime(0.0001, now);
      whineGain.gain.exponentialRampToValueAtTime(0.05, now + 0.2);
      whineGain.gain.exponentialRampToValueAtTime(0.08, now + wave.T * 0.9);
      whineGain.gain.exponentialRampToValueAtTime(0.0001, now + wave.T + 0.05);
      whineOscillator.connect(bandpass);
      bandpass.connect(whineGain);
      whineGain.connect(uiOut());
      whineOscillator.start(now);
      whineOscillator.stop(now + wave.T + 0.1);
      wave.whine = { g: whineGain, o: whineOscillator };
    } catch (e) {}
  }
}
/**
 * La onda choca contra su anillo límite y se rompe en partículas, con un acorde brillante.
 *
 * @param {object} wave Onda de supernova (de waves).
 */
function breakWave(wave) {
  wave.broken = 0.001;
  const limitRadius = rr(wave.L);
  if (wave.big) {
    setSkyFlash(1);
    setFlash(Math.max(effects.flash, 0.6));
    setShake(Math.max(effects.shake, reduceMotion ? 0 : 10));
    setPulse(1);
    buzz([40, 30, 120]);
  }
  for (let i = 0; i < (wave.big ? 160 : 64); i++) {
    const angle = (i / 64) * Math.PI * 2 + Math.random() * 0.08,
      speed = 25 + Math.random() * 55;
    effects.particles.push({
      x: Math.cos(angle) * limitRadius,
      y: Math.sin(angle) * limitRadius,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.7 + Math.random() * 0.6,
      col: ['#ffffff', '#ffc2da', '#ff7fb0', '#ffd9a8'][i % 4],
      s: 1.2 + Math.random() * 2.2,
    });
  }
  if (AC && !settings.muted) {
    try {
      if (wave.whine) {
        const now = AC.currentTime;
        wave.whine.g.gain.cancelScheduledValues(now);
        wave.whine.g.gain.setValueAtTime(0.06, now);
        wave.whine.g.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
      }
      noise(0.5, 9000, 2500, 0.22, 'highpass');
      [24, 28, 31, 36].forEach((semitones, i) =>
        uiTone(ROOT * 2 * Math.pow(2, semitones / 12), AC.currentTime + i * 0.035, 0.9, 0.035),
      );
      if (wave.big) {
        [12, 19, 24, 28, 31, 36, 40, 43].forEach((semitones, i) =>
          uiTone(
            ROOT * 2 * Math.pow(2, semitones / 12),
            AC.currentTime + 0.12 + i * 0.06,
            1.6,
            0.03,
          ),
        );
        noise(1.6, 1200, 9000, 0.2, 'bandpass');
      }
    } catch (e) {}
  }
}
/**
 * El planeta quedó por encima del límite de la onda: cuenta para las misiones y suena el aviso.
 *
 * @param {object} wave Onda de supernova (de waves).
 */
function markWaveSafe(wave) {
  wave.safe = true;
  misEvent('onda');
  setPulse(1);
  buzz(10);
  if (AC && !settings.muted) {
    try {
      [12, 19].forEach((semitones, i) =>
        uiTone(ROOT * 2 * Math.pow(2, semitones / 12), AC.currentTime + i * 0.05, 0.5, 0.035),
      );
    } catch (e) {}
  }
}
/**
 * La onda alcanzó al planeta: la primera vez lo sobrecalienta; si ya estaba caliente, lo destruye.
 *
 * @param {object} wave Onda de supernova (de waves).
 * @param {number} planetX Posición horizontal del planeta, en unidades del juego desde el centro.
 * @param {number} planetY Posición vertical del planeta, en unidades del juego desde el centro.
 * @returns {string|undefined} 'onda' si el planeta muere.
 */
function catchPlanetInWave(wave, planetX, planetY) {
  wave.hitDone = true;
  if (hot) {
    return 'onda';
  }
  setHot(1);
  setHotT(0);
  setShake(reduceMotion ? 0 : 12);
  setFlash(0.45);
  buzz([60, 40, 80]);
  for (let i = 0; i < 34; i++) {
    const angle = Math.random() * Math.PI * 2,
      speed = 40 + Math.random() * 130;
    effects.particles.push({
      x: planetX,
      y: planetY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.5 + Math.random() * 0.6,
      col: ['#ffb347', '#ff6a2b', '#fff1c4', '#ff3d1f'][i % 4],
      s: 1.5 + Math.random() * 2.5,
    });
  }
  if (AC && !settings.muted) {
    try {
      const now = AC.currentTime,
        source = AC.createBufferSource();
      source.buffer = NOISE;
      const filter = AC.createBiquadFilter(),
        envelope = AC.createGain(); // chisporroteo
      filter.type = 'highpass';
      filter.frequency.value = 3500;
      envelope.gain.setValueAtTime(0.3, now);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
      source.connect(filter);
      filter.connect(envelope);
      envelope.connect(uiOut());
      source.start(now);
      source.stop(now + 1.25);
      const oscillator = AC.createOscillator(),
        oscillatorGain = AC.createGain();
      oscillator.type = 'sawtooth';
      oscillator.frequency.setValueAtTime(320, now);
      oscillator.frequency.exponentialRampToValueAtTime(70, now + 0.5);
      oscillatorGain.gain.setValueAtTime(0.18, now);
      oscillatorGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
      oscillator.connect(oscillatorGain);
      oscillatorGain.connect(uiOut());
      oscillator.start(now);
      oscillator.stop(now + 0.6);
    } catch (e) {}
  }
  return null;
}
/**
 * Avanza todos los peligros un cuadro y revisa si alguno alcanza al planeta.
 *
 * @param {number} dt Tiempo del cuadro, en segundos.
 * @param {number} planetX Posición horizontal del planeta, en unidades del juego desde el centro.
 * @param {number} planetY Posición vertical del planeta, en unidades del juego desde el centro.
 * @returns {string|null} La causa ('onda', 'comet', 'beam', 'sstar') si lo alcanza, o null.
 */
function hazardsUpdate(dt, planetX, planetY) {
  const hitRadius = PR * sizeK();
  // onda de supernova
  for (const wave of waves) {
    wave.t += dt;
    if (!wave.released) {
      setHoleFlare(Math.max(effects.holeFlare, 0.2 + 0.4 * Math.abs(Math.sin(wave.t * 12))));
      if (wave.t >= wave.wait) {
        releaseWave(wave);
      }
      continue;
    }
    const travelTime = wave.t - wave.wait;
    if (!wave.broken) {
      wave.wk = wave.k0 + (wave.L - wave.k0) * Math.min(1, travelTime / wave.T);
      wave.trailT += dt;
      if (wave.trailT > 0.12) {
        wave.trailT = 0;
        wave.trail.push({ k: wave.wk, a: 1 });
        if (wave.trail.length > 14) {
          wave.trail.shift();
        }
      }
      if (!wave.safe && !wave.hitDone && run.pLevel >= wave.L - 0.02) {
        markWaveSafe(wave);
      }
      if (!wave.safe && !wave.hitDone && wave.wk >= run.pLevel - 0.04) {
        const cause = catchPlanetInWave(wave, planetX, planetY);
        if (cause) {
          return cause;
        }
      }
      if (travelTime >= wave.T) {
        breakWave(wave);
      }
    } else {
      wave.broken += dt;
    }
    for (const trailPoint of wave.trail) {
      trailPoint.a -= dt * 1.1;
    }
    if (wave.broken > 0.9) {
      wave.over = true;
      if (wave.learn) {
        seenTypes.onda = 1;
        try {
          localStorage.setItem('orbita_p1_vistos', JSON.stringify(seenTypes));
        } catch (e) {}
      }
    }
  }
  setWaves(waves.filter(wave => !wave.over));
  let maxProximity = 0;
  for (const wave of waves) {
    if (wave.released && !wave.broken && !wave.safe && !wave.hitDone) {
      maxProximity = Math.max(maxProximity, clamp(1 - (run.pLevel - wave.wk) / 1.3, 0, 1));
    }
  }
  waveProx += (maxProximity - waveProx) * Math.min(1, dt * 10);
  if (waveProx > 0.15 && state === 'play') {
    waveBeepT -= dt;
    if (waveBeepT <= 0) {
      waveBeepT = 0.42 - 0.32 * waveProx; // un pitido que se acelera mientras se acerca
      if (AC && !settings.muted) {
        try {
          uiTone(
            ROOT * 4 * Math.pow(2, (hot ? 3 : 0) / 12),
            AC.currentTime,
            0.07,
            0.03 + 0.05 * waveProx,
            'square',
          );
        } catch (e) {}
      }
      buzz(8);
    }
  } else {
    waveBeepT = 0;
  }
  if (hot) {
    setHotT(hotT + dt);
  }
  setSkyFlash(Math.max(0, skyFlash - dt * 0.9));
  for (const comet of comets) {
    comet.t += dt;
    if (comet.t < comet.delay) {
      continue;
    }
    const step = comet.w * dt;
    comet.ang += comet.sg * step;
    comet.left -= step;
    if (Math.abs(run.pLevel - comet.k) < 0.4) {
      const cometRadius = rr(comet.k),
        x = Math.cos(comet.ang) * cometRadius,
        y = Math.sin(comet.ang) * cometRadius;
      if (Math.hypot(planetX - x, planetY - y) < hitRadius + 9) {
        return 'comet';
      }
    }
  }
  setComets(comets.filter(comet => comet.left > 0 && comet.k >= run.level - 1));
  for (const beam of beams) {
    beam.t += dt;
    if (beam.t >= beam.warn && !beam.fired) {
      beam.fired = true;
      setShake(reduceMotion ? 0 : 5);
      noise(0.35, 5000, 300, 0.35, 'lowpass');
      buzz(30);
    }
    if (
      beam.t >= beam.warn &&
      beam.t < beam.warn + beam.fire &&
      Math.abs(run.pLevel - beam.k) < 0.45
    ) {
      return 'beam';
    }
  }
  setBeams(beams.filter(beam => beam.t < beam.warn + beam.fire + 0.3));
  if (flareWarn > 0) {
    setFlareWarn(flareWarn - dt);
    setHoleFlare(Math.max(effects.holeFlare, ((0.8 - Math.max(0, flareWarn)) / 0.8) * 0.7));
    if (flareWarn <= 0) {
      setFlareT(0.75);
      noise(0.5, 7000, 500, 0.3, 'highpass');
    }
  }
  setFlareT(Math.max(0, flareT - dt));
  for (const star of sstars) {
    if (run.level < star.from) {
      continue;
    }
    const [x, y] = getKeplerPosition(star, time.t);
    star.trail.push([x, y]);
    if (star.trail.length > 14) {
      star.trail.shift();
    }
    if (run.jumping && Math.hypot(planetX - x, planetY - y) < hitRadius + 4.5) {
      return 'sstar';
    }
  }
  return null;
}
/**
 * Radio del frente irregular de la onda en un punto, sumando senos de varias frecuencias que se
 * mueven con el tiempo.
 *
 * @param {object} wave Onda de supernova (sus fases aleatorias en wave.ph).
 * @param {number} R Radio medio, en píxeles de pantalla.
 * @param {number} i Índice del punto en el contorno.
 * @param {number} N Número de puntos del contorno.
 * @param {number} wobble Amplitud de la irregularidad, en píxeles de pantalla.
 * @returns {number} Radio en ese punto, en píxeles de pantalla.
 */
function getWaveRadius(wave, R, i, N, wobble) {
  const angle = (i / N) * Math.PI * 2,
    phases = wave.ph;
  return (
    R +
    wobble *
      (0.35 * Math.sin(2 * angle + phases[0] + time.t * 0.5) +
        0.25 * Math.sin(5 * angle + phases[1] - time.t * 0.9) +
        0.2 * Math.sin(11 * angle + phases[2] + time.t * 1.7) +
        0.12 * Math.sin(23 * angle + phases[0] * 2 - time.t * 2.6) +
        0.08 * Math.sin(41 * angle + phases[1] * 3 + time.t * 3.3))
  );
}
/**
 * Dibuja la onda de supernova como en las fotos: un frente irregular con filamentos, nudos
 * brillantes y restos que siguen brillando, más el anillo límite que marca hasta dónde llega.
 *
 * @param {object} wave Onda de supernova (de waves).
 */
function drawWave(wave) {
  const pointCount = 128,
    kick = beatKick();
  ctx.save();
  // el anillo límite: hasta aquí llega la onda
  if (!wave.over) {
    const limitRadius = rr(wave.L) * S,
      fade = wave.broken ? Math.max(0, 1 - wave.broken * 1.4) : 1;
    if (limitRadius > 10) {
      const urgency = wave.safe ? 0 : waveProx * (0.5 + 0.5 * Math.sin(time.t * 22));
      ctx.globalAlpha = (0.18 + 0.2 * kick + 0.45 * urgency) * fade;
      ctx.strokeStyle = wave.safe ? '#ffe7a8' : '#ff6fa8';
      ctx.lineWidth = (7 + 6 * urgency) * S;
      ctx.beginPath();
      ctx.arc(CX, CY, limitRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = (0.75 + 0.25 * kick) * fade;
      ctx.strokeStyle = wave.safe ? '#fff3d0' : '#ffc2da';
      ctx.lineWidth = 2.6 * S;
      ctx.setLineDash([10 * S, 7 * S]);
      ctx.lineDashOffset = -time.t * 24;
      ctx.beginPath();
      ctx.arc(CX, CY, limitRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (wave.learn && !wave.safe && !wave.hitDone && state === 'play') {
        // la primera vez: una flecha dorada señala "sube"
        const orbitRadius = rr(run.pLevel) * S,
          dirX = Math.cos(run.pAng),
          dirY = Math.sin(run.pAng),
          perpX = -dirY,
          perpY = dirX;
        for (let j = 0; j < 2; j++) {
          const phase = frac(time.t * 1.6 + j * 0.5),
            arrowDistance = orbitRadius + (18 + phase * (limitRadius - orbitRadius - 26)),
            arrowX = CX + dirX * arrowDistance,
            arrowY = CY + dirY * arrowDistance;
          ctx.globalAlpha = Math.sin(Math.PI * phase) * 0.95;
          ctx.strokeStyle = '#ffd36b';
          ctx.lineWidth = 3 * S;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(arrowX - dirX * 7 * S + perpX * 7 * S, arrowY - dirY * 7 * S + perpY * 7 * S);
          ctx.lineTo(arrowX, arrowY);
          ctx.lineTo(arrowX - dirX * 7 * S - perpX * 7 * S, arrowY - dirY * 7 * S - perpY * 7 * S);
          ctx.stroke();
        }
      }
    }
  }
  if (!wave.released) {
    ctx.restore();
    return;
  }
  ctx.globalCompositeOperation = 'lighter';
  // restos de gas que siguen brillando detrás del frente
  for (const trailPoint of wave.trail) {
    if (trailPoint.a <= 0) {
      continue;
    }
    const trailRadius = rr(trailPoint.k) * S;
    if (trailRadius < 4) {
      continue;
    }
    ctx.globalAlpha = trailPoint.a * 0.16;
    ctx.strokeStyle = '#ff4f8f';
    ctx.lineWidth = 5 * S;
    ctx.setLineDash([2 * S, 9 * S]);
    ctx.lineDashOffset = trailPoint.k * 40;
    ctx.beginPath();
    for (let i = 0; i <= pointCount; i++) {
      const pointRadius = getWaveRadius(wave, trailRadius, i, pointCount, 5 * S),
        angle = (i / pointCount) * Math.PI * 2;
      i
        ? ctx.lineTo(CX + Math.cos(angle) * pointRadius, CY + Math.sin(angle) * pointRadius)
        : ctx.moveTo(CX + Math.cos(angle) * pointRadius, CY + Math.sin(angle) * pointRadius);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const frontRadius = rr(wave.wk) * S * (1 + (wave.broken ? wave.broken * 0.12 : 0)),
    frontAlpha = (wave.broken ? Math.max(0, 1 - wave.broken * 1.5) : 1) * (wave.big ? 1.35 : 1),
    wobble = (wave.big ? 7 : 4.5) * S + 3 * kick * S;
  if (frontRadius > 4 && frontAlpha > 0) {
    const traceFront = (inset, wobbleAmount) => {
      ctx.beginPath();
      for (let i = 0; i <= pointCount; i++) {
        const angle = (i / pointCount) * Math.PI * 2,
          pointRadius = getWaveRadius(wave, frontRadius - inset, i, pointCount, wobbleAmount);
        i
          ? ctx.lineTo(CX + Math.cos(angle) * pointRadius, CY + Math.sin(angle) * pointRadius)
          : ctx.moveTo(CX + Math.cos(angle) * pointRadius, CY + Math.sin(angle) * pointRadius);
      }
    };
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 0.16 * frontAlpha;
    ctx.strokeStyle = '#ff3d7f';
    ctx.lineWidth = (wave.big ? 56 : 34) * S;
    traceFront(8 * S, wobble);
    ctx.stroke(); // resplandor
    if (wave.big) {
      ctx.globalAlpha = 0.18 * frontAlpha;
      ctx.strokeStyle = '#ffd9a8';
      ctx.lineWidth = 18 * S;
      traceFront(-4 * S, wobble);
      ctx.stroke();
    }
    for (let j = 0; j < 4; j++) {
      ctx.globalAlpha = (0.3 - j * 0.06) * frontAlpha;
      ctx.strokeStyle = j % 2 ? '#c94bd8' : '#ff6fa8';
      ctx.lineWidth = (3.2 - j * 0.5) * S;
      ctx.setLineDash([(18 + j * 9) * S, (7 + j * 11) * S, (6 + j * 3) * S, (12 + j * 5) * S]);
      ctx.lineDashOffset = j * 37 + time.t * (j % 2 ? 9 : -7);
      traceFront((5 + j * 7) * S, wobble * (1.4 + j * 0.5));
      ctx.stroke();
    } // filamentos rotos detrás del frente
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.55 * frontAlpha;
    ctx.strokeStyle = '#ffc2da';
    ctx.lineWidth = 6 * S;
    traceFront(0, wobble);
    ctx.stroke();
    ctx.globalAlpha = 0.95 * frontAlpha;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8 * S;
    traceFront(0, wobble);
    ctx.stroke(); // el frente de choque
    // hilos radiales: material arrancado que queda atrás
    ctx.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const angle = (i / 26) * Math.PI * 2 + wave.ph[0] + 0.13 * Math.sin(i * 3.7),
        pointRadius = getWaveRadius(
          wave,
          frontRadius,
          (angle / (Math.PI * 2)) * pointCount,
          pointCount,
          wobble,
        ),
        strandLength = (5 + 22 * Math.pow(0.5 + 0.5 * Math.sin(i * 7.3 + time.t * 1.3), 3)) * S;
      ctx.globalAlpha = 0.12 * frontAlpha;
      ctx.strokeStyle = '#ff9cc4';
      ctx.lineWidth = 1.2 * S;
      ctx.beginPath();
      ctx.moveTo(CX + Math.cos(angle) * pointRadius, CY + Math.sin(angle) * pointRadius);
      ctx.lineTo(
        CX + Math.cos(angle) * (pointRadius - strandLength),
        CY + Math.sin(angle) * (pointRadius - strandLength),
      );
      ctx.stroke();
    }
    // nudos brillantes, como las "perlas" del anillo de la 1987A
    for (const knot of wave.knots) {
      const angle = knot.a + time.t * 0.05,
        pointRadius = getWaveRadius(
          wave,
          frontRadius,
          (angle / (Math.PI * 2)) * pointCount,
          pointCount,
          wobble,
        ),
        x = CX + Math.cos(angle) * pointRadius,
        y = CY + Math.sin(angle) * pointRadius,
        twinkle = 0.55 + 0.45 * Math.sin(time.t * knot.f + knot.s * 20);
      const knotGlow = ctx.createRadialGradient(x, y, 0, x, y, 7 * S);
      if (knotGlow && knotGlow.addColorStop) {
        knotGlow.addColorStop(0, 'rgba(255,255,255,1)');
        knotGlow.addColorStop(0.3, 'rgba(255,190,220,.7)');
        knotGlow.addColorStop(1, 'rgba(255,120,170,0)');
        ctx.fillStyle = knotGlow;
      }
      ctx.globalAlpha = twinkle * frontAlpha * (0.6 + 0.4 * kick);
      ctx.beginPath();
      ctx.arc(x, y, 7 * S, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
/**
 * Dibuja la nova de un anillo: estrella azul-blanca con picos de difracción, tres arcos de carga
 * (uno por golpe) y, al estallar, destello, ondas y restos.
 *
 * @param {object} ring Anillo de tipo 'nova' (posición de la estrella en ring.na + ring.phase).
 * @param {number} ringRadius Radio del anillo, en unidades del juego.
 * @param {number} alpha Opacidad, de 0 a 1.
 * @param {boolean} isNextRing true si es el anillo siguiente al del planeta (el único que
 *   estalla).
 */
function drawNova(ring, ringRadius, alpha, isNextRing) {
  const tau = novaTau(beatTime()),
    bar = NOVA_BAR(),
    starAngle = ring.na + ring.phase,
    x = CX + Math.cos(starAngle) * ringRadius * S,
    y = CY + Math.sin(starAngle) * ringRadius * S;
  const charge = Math.min(3, Math.floor(tau / TB)),
    envelope = novaEnv(tau);
  const grow = tau > 0.9 ? (tau - 0.9) / (bar - 0.9) : 0; // crece mientras se acerca el estallido
  const starRadius = (4.6 + 3.5 * grow * grow + 7 * envelope) * S,
    visibleAlpha = Math.max(0.15, alpha);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (envelope > 0 && isNextRing) {
    // el estallido: un resplandor suave (no ciega) y ondas de choque
    const flashStrength = 1 - Math.min(1, tau / 0.75),
      flashGlow = ctx.createRadialGradient(x, y, 0, x, y, (60 + 160 * (1 - flashStrength)) * S);
    if (flashGlow && flashGlow.addColorStop) {
      flashGlow.addColorStop(
        0,
        'rgba(225,240,255,' + (0.5 * flashStrength * visibleAlpha).toFixed(3) + ')',
      );
      flashGlow.addColorStop(
        0.4,
        'rgba(120,180,255,' + (0.18 * flashStrength * visibleAlpha).toFixed(3) + ')',
      );
      flashGlow.addColorStop(1, 'rgba(120,120,255,0)');
      ctx.fillStyle = flashGlow;
      ctx.beginPath();
      ctx.arc(x, y, (60 + 160 * (1 - flashStrength)) * S, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let j = 0; j < 3; j++) {
      const progress = Math.min(1, tau / (0.55 + j * 0.15));
      ctx.globalAlpha = (1 - progress) * (0.9 - j * 0.25) * visibleAlpha;
      ctx.strokeStyle = j === 1 ? '#a58cff' : '#d8eeff';
      ctx.lineWidth = (3.2 - j * 0.7) * S;
      ctx.beginPath();
      ctx.arc(x, y, (8 + progress * (70 + j * 22)) * S, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.55 * envelope * visibleAlpha;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2 * S;
    ctx.beginPath();
    ctx.arc(CX, CY, ringRadius * S, 0, Math.PI * 2);
    ctx.stroke(); // la órbita queda libre
  } else if (tau < 1.3 && isNextRing) {
    // restos: una cáscara azul y violeta que se apaga
    const progress = (tau - 0.5) / 0.8;
    for (let j = 0; j < 2; j++) {
      ctx.globalAlpha = Math.max(0, 0.28 - j * 0.1) * (1 - progress) * visibleAlpha;
      ctx.strokeStyle = j ? '#a58cff' : '#8fd0ff';
      ctx.lineWidth = (5 - j * 2) * S;
      ctx.beginPath();
      ctx.arc(x, y, (70 + j * 14 + progress * 12) * S, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // la estrella
  const starGlow = ctx.createRadialGradient(x, y, 0, x, y, starRadius * 4);
  if (starGlow && starGlow.addColorStop) {
    starGlow.addColorStop(0, 'rgba(255,255,255,' + visibleAlpha + ')');
    starGlow.addColorStop(0.14, 'rgba(220,240,255,' + (0.85 * visibleAlpha).toFixed(3) + ')');
    starGlow.addColorStop(0.4, 'rgba(120,190,255,' + (0.4 * visibleAlpha).toFixed(3) + ')');
    starGlow.addColorStop(1, 'rgba(140,90,255,0)');
    ctx.fillStyle = starGlow;
    ctx.beginPath();
    ctx.arc(x, y, starRadius * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.lineCap = 'round';
  const baseSpikeLength = starRadius * (3.2 + 2 * envelope);
  for (let i = 0; i < 4; i++) {
    const spikeAngle = (i * Math.PI) / 2 + 0.3 + starAngle * 0.2,
      spikeLength = baseSpikeLength * (i % 2 ? 0.65 : 1),
      spikeGradient = ctx.createLinearGradient(
        x - Math.cos(spikeAngle) * spikeLength,
        y - Math.sin(spikeAngle) * spikeLength,
        x + Math.cos(spikeAngle) * spikeLength,
        y + Math.sin(spikeAngle) * spikeLength,
      );
    if (spikeGradient && spikeGradient.addColorStop) {
      spikeGradient.addColorStop(0, 'rgba(160,200,255,0)');
      spikeGradient.addColorStop(0.5, 'rgba(240,250,255,' + (0.9 * visibleAlpha).toFixed(3) + ')');
      spikeGradient.addColorStop(1, 'rgba(160,200,255,0)');
      ctx.strokeStyle = spikeGradient;
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = Math.max(1, starRadius * 0.22);
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(spikeAngle) * spikeLength, y - Math.sin(spikeAngle) * spikeLength);
    ctx.lineTo(x + Math.cos(spikeAngle) * spikeLength, y + Math.sin(spikeAngle) * spikeLength);
    ctx.stroke();
  }
  ctx.restore();
  // los tres arcos de carga: uno se enciende en cada golpe
  if (isNextRing && envelope <= 0) {
    ctx.save();
    ctx.lineCap = 'round';
    const chargeRadius = 17 * S;
    for (let j = 0; j < 3; j++) {
      const isLit = j < charge,
        startAngle = -Math.PI / 2 + j * 2.094 + 0.22,
        endAngle = startAngle + 2.094 - 0.44;
      ctx.globalAlpha = (isLit ? 1 : 0.3) * visibleAlpha;
      ctx.strokeStyle = isLit ? (charge === 3 ? '#ffffff' : '#bfe0ff') : '#bfe0ff';
      ctx.lineWidth = (isLit && charge === 3 ? 3.6 : 2.8) * S;
      ctx.beginPath();
      ctx.arc(
        x,
        y,
        chargeRadius + (charge === 3 ? Math.sin(time.t * 30) * 1.2 * S : 0),
        startAngle,
        endAngle,
      );
      ctx.stroke();
    }
    ctx.restore();
  }
  // estelas de los asteroides que la onda empuja
  if (isNextRing && envelope > 0.05) {
    ctx.save();
    ctx.globalAlpha = 0.35 * envelope * visibleAlpha;
    ctx.strokeStyle = '#bfe0ff';
    ctx.lineWidth = 1.2 * S;
    for (const obstacle of ring.obs) {
      if (obstacle.star) {
        continue;
      }
      const obstacleAngle = obsAng(ring, obstacle),
        pushDistance = novaPush(ring, obstacleAngle, beatTime());
      ctx.beginPath();
      ctx.moveTo(
        CX + Math.cos(obstacleAngle) * (ringRadius + 4) * S,
        CY + Math.sin(obstacleAngle) * (ringRadius + 4) * S,
      );
      ctx.lineTo(
        CX + Math.cos(obstacleAngle) * (ringRadius + pushDistance * 0.85) * S,
        CY + Math.sin(obstacleAngle) * (ringRadius + pushDistance * 0.85) * S,
      );
      ctx.stroke();
    }
    ctx.restore();
  }
}
// último golpe en que sonó la nova; -1 si no hay nova en el anillo siguiente
let lastNovaBeat = -1;
/**
 * Sonido de la nova del anillo siguiente: en cada golpe una nota de cristal que sube (carga) y,
 * al empezar el compás, el estallido. Se llama cada cuadro.
 */
function novaSound() {
  const nextRing = run.rings.get(run.level + 1);
  if (!nextRing || nextRing.type !== 'nova' || state !== 'play') {
    lastNovaBeat = -1;
    return;
  }
  const beatIndex = Math.floor(beatTime() / TB);
  if (beatIndex === lastNovaBeat) {
    return;
  }
  const isFirstBeat = lastNovaBeat < 0;
  lastNovaBeat = beatIndex;
  if (isFirstBeat) {
    return;
  }
  const beatInBar = ((beatIndex % 4) + 4) % 4;
  if (beatInBar === 0) {
    setShake(Math.max(effects.shake, reduceMotion ? 0 : 4));
    buzz([20, 15, 40]);
    setFlash(Math.max(effects.flash, 0.12));
    if (AC && !settings.muted) {
      try {
        const now = AC.currentTime;
        noise(0.6, 9000, 1800, 0.22, 'highpass');
        [12, 19, 24, 28].forEach((semitones, i) =>
          uiTone(ROOT * 2 * Math.pow(2, semitones / 12), now + i * 0.02, 1.1, 0.04),
        );
        const oscillator = AC.createOscillator(),
          envelope = AC.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(120, now);
        oscillator.frequency.exponentialRampToValueAtTime(45, now + 0.4);
        envelope.gain.setValueAtTime(0.4, now);
        envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
        oscillator.connect(envelope);
        envelope.connect(uiOut());
        oscillator.start(now);
        oscillator.stop(now + 0.55);
      } catch (e) {}
    }
  } else if (AC && !settings.muted) {
    try {
      uiTone(
        ROOT * 2 * Math.pow(2, [0, 7, 12][beatInBar - 1] / 12),
        AC.currentTime,
        0.35,
        0.035 + beatInBar * 0.01,
      );
    } catch (e) {}
  }
}
/** Dibuja las cáscaras de nova (gas verde con nudos de oxígeno) y sus estrellas. */
function drawNovaShells() {
  const musicTime = beatTime(),
    pointCount = 140;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const shell of getNovaShells(musicTime, camera.camLevel)) {
    const lifetime = NOVA_LIFE * (shell.s.big ? 1.6 : 1),
      fade = Math.min(1, shell.age / 0.25) * Math.pow(1 - shell.age / lifetime, 0.8),
      centerX = CX + shell.cx * S,
      centerY = CY + shell.cy * S,
      r = shell.r * S;
    if (r < 2 || fade <= 0) {
      continue;
    }
    const isGap = angle => {
      const localAngle = angle - shell.s.rot - shell.i * 0.9;
      for (let gapIndex = 0; gapIndex < shell.s.gaps; gapIndex++) {
        const gapCenter = (gapIndex * Math.PI * 2) / shell.s.gaps + Math.PI / 2 + 0.35,
          angleFromGap = Math.atan2(
            Math.sin(localAngle - gapCenter),
            Math.cos(localAngle - gapCenter),
          );
        if (Math.abs(angleFromGap) < shell.s.gw / 2) {
          return true;
        }
      }
      return false;
    };
    const amplitude = Math.min(r * 0.035, 3.2 * S * (shell.s.big ? 1.5 : 1)),
      wobbleRadius = angle =>
        r +
        amplitude *
          (0.65 * Math.sin(angle * 5 + shell.i * 2) + 0.35 * Math.sin(angle * 9 - shell.age * 1.5));
    const strokeShell = (lineWidth, color, alpha) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.globalAlpha = alpha * fade;
      let isDrawing = false;
      ctx.beginPath();
      for (let i = 0; i <= pointCount; i++) {
        const angle = (i / pointCount) * Math.PI * 2,
          inGap = isGap(angle),
          x = centerX + Math.cos(angle) * wobbleRadius(angle),
          y = centerY + Math.sin(angle) * wobbleRadius(angle);
        if (inGap) {
          isDrawing = false;
          continue;
        }
        if (!isDrawing) {
          ctx.moveTo(x, y);
          isDrawing = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    };
    strokeShell((shell.s.big ? 46 : 30) * S, '#178a4c', 0.14); // resplandor amplio del gas
    strokeShell((shell.s.big ? 20 : 13) * S, '#2fbf73', 0.22); // el cuerpo de la cáscara
    strokeShell((shell.s.big ? 7 : 4.5) * S, '#4fe38f', 0.6); // la parte más densa
    strokeShell(1.8 * S, '#eafff2', 0.95); // el frente brillante
    for (let i = 0; i < 22; i++) {
      const angle = (i / 22) * Math.PI * 2 + shell.i,
        x = centerX + Math.cos(angle) * wobbleRadius(angle),
        y = centerY + Math.sin(angle) * wobbleRadius(angle);
      if (isGap(angle)) {
        continue;
      } // nudos de oxígeno
      if (i % 2) {
        continue;
      }
      const twinkle = 0.5 + 0.5 * Math.sin(time.t * 3 + i * 1.7),
        knotGlow = ctx.createRadialGradient(x, y, 0, x, y, 7 * S);
      if (knotGlow && knotGlow.addColorStop) {
        knotGlow.addColorStop(0, 'rgba(240,255,245,.95)');
        knotGlow.addColorStop(0.35, 'rgba(120,240,170,.5)');
        knotGlow.addColorStop(1, 'rgba(40,200,110,0)');
        ctx.fillStyle = knotGlow;
      }
      ctx.globalAlpha = fade * (0.45 + 0.45 * twinkle);
      ctx.beginPath();
      ctx.arc(x, y, 7 * S, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // la estrella: blanca con halo verde, se hincha antes de cada estallido
  for (const source of novaSrc) {
    const sourceRadius = R0 + (source.k - camera.camLevel) * GAP,
      x = CX + Math.cos(source.ang) * sourceRadius * S,
      y = CY + Math.sin(source.ang) * sourceRadius * S;
    const phase = (((musicTime - source.b0) % source.P) + source.P) % source.P,
      swell =
        musicTime < source.b0
          ? Math.max(0, 1 - (source.b0 - musicTime) / 1.2)
          : Math.max(0, (phase - (source.P - 1.2)) / 1.2),
      afterglow = musicTime >= source.b0 ? Math.max(0, 1 - phase / 0.35) : 0;
    const starRadius = (source.big ? 9 : 5.5) * S * (1 + swell * 0.6 + afterglow * 1.4),
      starGlow = ctx.createRadialGradient(x, y, 0, x, y, starRadius * 5);
    if (starGlow && starGlow.addColorStop) {
      starGlow.addColorStop(0, 'rgba(240,255,245,1)');
      starGlow.addColorStop(0.18, 'rgba(160,255,200,.75)');
      starGlow.addColorStop(1, 'rgba(40,200,110,0)');
      ctx.globalAlpha = 0.8 + 0.2 * swell;
      ctx.fillStyle = starGlow;
      ctx.beginPath();
      ctx.arc(x, y, starRadius * 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#eafff1';
    ctx.lineWidth = 0.9 * S;
    for (let i = 0; i < 4; i++) {
      const spikeAngle = (i * Math.PI) / 2 + 0.4,
        spikeLength = starRadius * (1.8 + afterglow * 1.6);
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(spikeAngle) * spikeLength, y - Math.sin(spikeAngle) * spikeLength);
      ctx.lineTo(x + Math.cos(spikeAngle) * spikeLength, y + Math.sin(spikeAngle) * spikeLength);
      ctx.stroke();
    }
  }
  ctx.restore();
}
/** Dibuja todos los peligros activos: ondas, novas, estrellas veloces, chorros y cometas. */
function drawHazards() {
  for (const wave of waves) {
    drawWave(wave);
  }
  if (novaSrc.length) {
    drawNovaShells();
  }
  drawSpeedStars();
  drawBeams();
  drawComets();
  ctx.globalAlpha = 1;
}

/**
 * Dibuja las estrellas veloces de M87: su órbita de Kepler punteada, su estela y su brillo.
 */
function drawSpeedStars() {
  // órbitas y estrellas veloces
  for (const star of sstars) {
    if (run.level < star.from) {
      continue;
    }
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = '#cfe2ff';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 5]);
    ctx.beginPath();
    for (let i = 0; i <= 64; i++) {
      const E = (i / 64) * Math.PI * 2,
        r = star.a * (1 - star.e * Math.cos(E)),
        nu =
          2 *
          Math.atan2(
            Math.sqrt(1 + star.e) * Math.sin(E / 2),
            Math.sqrt(1 - star.e) * Math.cos(E / 2),
          ),
        angle = nu + star.w;
      const x = CX + Math.cos(angle) * r * S,
        y = CY + Math.sin(angle) * r * S;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    star.trail.forEach(([x, y], i) => {
      ctx.globalAlpha = (i / star.trail.length) * 0.4;
      ctx.fillStyle = '#9fc6ff';
      ctx.beginPath();
      ctx.arc(CX + x * S, CY + y * S, 2.5 * S * (i / star.trail.length), 0, Math.PI * 2);
      ctx.fill();
    });
    const [x, y] = getKeplerPosition(star, time.t),
      starX = CX + x * S,
      starY = CY + y * S;
    const starGlow = ctx.createRadialGradient(starX, starY, 0, starX, starY, 10 * S);
    if (starGlow && starGlow.addColorStop) {
      starGlow.addColorStop(0, 'rgba(230,240,255,1)');
      starGlow.addColorStop(0.35, 'rgba(160,200,255,.6)');
      starGlow.addColorStop(1, 'rgba(120,170,255,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = starGlow;
      ctx.beginPath();
      ctx.arc(starX, starY, 10 * S, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Dibuja los rayos de energía: el anillo de aviso que parpadea y luego el disparo que se desvanece.
 */
function drawBeams() {
  // rayos de energía
  for (const beam of beams) {
    const beamRadius = rr(beam.k) * S;
    if (beamRadius < 4) {
      continue;
    }
    if (beam.t < beam.warn) {
      const blink = 0.5 + 0.5 * Math.sin(beam.t * 22);
      ctx.globalAlpha = 0.18 + 0.3 * blink * (beam.t / beam.warn);
      ctx.strokeStyle = '#9fd4ff';
      ctx.lineWidth = GAP * 0.55 * S;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(CX, CY, beamRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      const fade = 1 - (beam.t - beam.warn) / (beam.fire + 0.3);
      ctx.globalAlpha = Math.max(0, fade);
      ctx.strokeStyle = '#eef7ff';
      ctx.lineWidth = GAP * 0.8 * S;
      ctx.beginPath();
      ctx.arc(CX, CY, beamRadius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

/**
 * Dibuja los cometas rasantes: el camino iluminado sobre tu anillo, las colas de gas y polvo y la cabeza.
 */
function drawComets() {
  // cometas rasantes: el camino se ilumina y luego avanza por tu anillo
  for (const comet of comets) {
    const cometRadius = rr(comet.k) * S;
    if (cometRadius < 6) {
      continue;
    }
    const fade = Math.min(1, comet.left / 0.6);
    if (comet.k === run.level && !run.jumping) {
      const cometAngle = comet.ang,
        planetAngle = run.pAng,
        blink = comet.t < comet.delay ? 0.5 + 0.5 * Math.sin(comet.t * 30) : 0.55;
      ctx.globalAlpha = 0.35 * blink * fade;
      ctx.strokeStyle = '#bfe6ff';
      ctx.lineWidth = 6 * S;
      ctx.setLineDash([4 * S, 6 * S]);
      ctx.beginPath();
      ctx.arc(
        CX,
        CY,
        cometRadius,
        Math.min(
          cometAngle,
          cometAngle +
            comet.sg *
              (((((planetAngle - cometAngle) * comet.sg) % (Math.PI * 2)) + Math.PI * 2) %
                (Math.PI * 2)),
        ),
        Math.max(
          cometAngle,
          cometAngle +
            comet.sg *
              (((((planetAngle - cometAngle) * comet.sg) % (Math.PI * 2)) + Math.PI * 2) %
                (Math.PI * 2)),
        ),
      );
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const appear = Math.min(1, comet.t / comet.delay) * fade,
      headX = CX + Math.cos(comet.ang) * cometRadius,
      headY = CY + Math.sin(comet.ang) * cometRadius,
      outX = Math.cos(comet.ang),
      outY = Math.sin(comet.ang),
      sideX = -outY * comet.sg,
      sideY = outX * comet.sg;
    // cola de gas: recta, azul, alejándose del agujero negro
    const gasTailLength = 70 * S,
      gasTail = ctx.createLinearGradient(
        headX,
        headY,
        headX + outX * gasTailLength,
        headY + outY * gasTailLength,
      );
    if (gasTail && gasTail.addColorStop) {
      gasTail.addColorStop(0, 'rgba(150,200,255,.75)');
      gasTail.addColorStop(1, 'rgba(120,180,255,0)');
      ctx.fillStyle = gasTail;
    }
    ctx.globalAlpha = appear;
    ctx.beginPath();
    ctx.moveTo(headX + sideX * 4 * S, headY + sideY * 4 * S);
    ctx.lineTo(headX + outX * gasTailLength, headY + outY * gasTailLength);
    ctx.lineTo(headX - sideX * 4 * S, headY - sideY * 4 * S);
    ctx.closePath();
    ctx.fill();
    // cola de polvo: amarillenta y curvada hacia atrás de su movimiento
    const dustTailLength = 55 * S,
      dustEndX = headX + outX * dustTailLength - sideX * dustTailLength * 0.55,
      dustEndY = headY + outY * dustTailLength - sideY * dustTailLength * 0.55,
      dustTail = ctx.createLinearGradient(headX, headY, dustEndX, dustEndY);
    if (dustTail && dustTail.addColorStop) {
      dustTail.addColorStop(0, 'rgba(255,240,200,.7)');
      dustTail.addColorStop(1, 'rgba(255,220,170,0)');
      ctx.fillStyle = dustTail;
    }
    ctx.beginPath();
    ctx.moveTo(headX + outX * 5 * S, headY + outY * 5 * S);
    ctx.quadraticCurveTo(
      headX + outX * dustTailLength * 0.5 - sideX * dustTailLength * 0.1,
      headY + outY * dustTailLength * 0.5 - sideY * dustTailLength * 0.1,
      dustEndX,
      dustEndY,
    );
    ctx.lineTo(headX - sideX * 6 * S, headY - sideY * 6 * S);
    ctx.closePath();
    ctx.fill();
    // cabeza: coma brillante y núcleo
    const comaGlow = ctx.createRadialGradient(headX, headY, 0, headX, headY, 18 * S);
    if (comaGlow && comaGlow.addColorStop) {
      comaGlow.addColorStop(0, 'rgba(240,250,255,1)');
      comaGlow.addColorStop(0.35, 'rgba(170,215,255,.65)');
      comaGlow.addColorStop(1, 'rgba(130,190,255,0)');
      ctx.fillStyle = comaGlow;
      ctx.beginPath();
      ctx.arc(headX, headY, 18 * S, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(headX, headY, 5.5 * S * (0.5 + 0.5 * appear), 0, Math.PI * 2);
    ctx.fill();
  }
}
/** Dibuja el destello blanco de la llamarada del agujero negro sobre toda la pantalla. */
function drawFlare() {
  if (flareT <= 0) {
    return;
  }
  ctx.globalAlpha = flareT > 0.45 ? 0.95 : (flareT / 0.45) * 0.95;
  ctx.fillStyle = '#fff6ec';
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
}

/**
 * Cambia `waveBeepT` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setWaveBeepT(value) {
  waveBeepT = value;
  return value;
}

/**
 * Cambia `waveProx` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setWaveProx(value) {
  waveProx = value;
  return value;
}

export {
  NOVA_LIFE,
  TUNE,
  drawFlare,
  drawHazards,
  drawNova,
  hazardTip,
  hazardsOnLand,
  hazardsReset,
  hazardsUpdate,
  novaBurst,
  novaHit,
  novaSound,
  waveBeepT,
  waveProx,
};
