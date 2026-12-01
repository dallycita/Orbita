/**
 * Poderes de cada planeta: se cargan con saltos Perfectos y se usan deslizando hacia arriba o con
 * la tecla D. Cada uno nace de un dato real del planeta y tiene su propio efecto visual y sonido.
 * Los efectos en curso viven en `pfx` ({k: tipo, t: segundos desde que empezó}); `powerUpdate` los
 * avanza y `drawPowerFx`, `drawPowerScene` y `drawRingPower` los dibujan.
 */
import { CX, CY, PR, R0, S, buzz, clamp, ctx, frac, reduceMotion } from '../core/display.js';
import { AC, ROOT, SCALE, cowbell, noise, sub } from '../audio/engine.js';
import {
  run,
  setCharge,
  setCrossed,
  setJumpT,
  setJumpTarget,
  setJumping,
  state,
} from '../core/state.js';
import {
  catchMargin,
  chargeMax,
  curP,
  curPlanet,
  jumpDur,
  pst,
  setShieldLeft,
  setUsedDouble,
  shieldLeft,
  sizeK,
} from './planets.js';
import {
  curGoal,
  effects,
  hole,
  setFlash,
  setHoleFlare,
  setLastEaten,
  setPending,
  setPulse,
  setShake,
  setShowHint,
  setSlowTimer,
  setSunLevel,
  setTexts,
  setTimeScale,
  time,
  tutorialState,
} from '../core/run-state.js';
import { obsAng } from './beat.js';

import { settings } from '../core/settings.js';

import { uiTone } from '../audio/ui-sounds.js';
import { rr } from '../core/geometry.js';
import { noteDouble } from './missions.js';

// Duraciones y factores de los poderes (en segundos salvo que se indique).
const ECLIPSE_SLOWMO_DURATION_S = 2.5; // Luna: cuánto dura la cámara lenta
const ECLIPSE_SLOWMO_SCALE = 0.42; // Luna: qué tan lento corre el tiempo (1 = normal)
const PERIHELION_FREE_JUMPS = 2; // Mercurio: saltos instantáneos que regala
const PERIHELION_GHOST_S = 0.15; // Mercurio: invulnerabilidad si se usa a mitad de salto
const SHIELD_DURATION_S = 1.5; // Saturno: tiempo sin choques
const FREEZE_DURATION_S = 3; // Urano: congela el anillo de arriba
const FREEZE_DURATION_FAR_S = 3.6; // Urano: el segundo anillo, un poco más
const PREDICT_DURATION_S = 3; // Neptuno: cuánto se ve la predicción de los asteroides

let ghostT = 0;
let shieldT = 0;
let eclipseT = 0;
let pfx = [];
let lastJT = 1;
let periLeft = 0;
let predT = 0;
let strainK = 0;
let burnT = 0;
let ringBoostNow = 0;
/**
 * Cuánto se estira el planeta por la marea del agujero negro: crece al acercarse a él y con la
 * fragilidad del planeta (resistencia negativa).
 *
 * @returns {number} Estiramiento, de 0 a 1 (0 fuera de partida o en el tutorial).
 */
function strainNow() {
  if (tutorialState.tutorial || state !== 'play') {
    return 0;
  }
  const fragility = clamp(-pst().res / 50, 0, 1),
    nearness = clamp((1.5 - (run.pLevel - hole.sunLevel - catchMargin())) / 1.1, 0, 1);
  return nearness * (0.25 + 0.75 * fragility);
}
/** Nombre del poder del planeta actual, o '' si no tiene. */
function getPowerName() {
  const planet = curP();
  return planet && planet.power ? planet.power[0] : '';
}
let bhWob = 0;
let BURN_DUR = 1.5;
/**
 * Anuncia un poder: destello de encendido, acorde propio del planeta y su nombre en pantalla.
 *
 * @param {string} [color] Color del destello y del texto, en CSS.
 */
function announcePower(color) {
  pfx.push({ k: 'ignite', t: 0, col: color || '#ffd36b' });
  setPulse(1);
  try {
    if (AC && !settings.muted) {
      const now = AC.currentTime;
      [0, 5, 12].forEach((semitones, i) =>
        uiTone(
          ROOT *
            Math.pow(
              2,
              (semitones +
                {
                  luna: 3,
                  mercurio: 9,
                  venus: 2,
                  marte: -2,
                  jupiter: -5,
                  saturno: 4,
                  urano: 7,
                  neptuno: 10,
                  pluton: -7,
                  sol: 0,
                }[curPlanet] || 0) / 12,
            ),
          now + i * 0.05,
          0.8,
          0.04,
        ),
      );
    }
  } catch (e) {}
  setTexts(
    effects.texts.filter(
      text => !text.tip && text.key !== 'pow' && text.y !== -R0 - 96 && text.y !== -R0 - 76,
    ),
  );
  effects.texts.push({
    txt: getPowerName(),
    x: 0,
    y: -R0 - 96,
    life: 1.4,
    size: 20,
    col: color || '#ffd36b',
    center: true,
    key: 'pow',
  });
}
/**
 * Usa el poder del planeta actual y gasta la carga. Plutón no tiene poder activo: Caronte lo
 * salva solo (ver `caronteSaves`), así que aquí solo avisa si está listo.
 *
 * @param {boolean} isMidJump Verdadero si se usa a mitad de un salto (Marte y Mercurio lo
 *   aprovechan).
 */
function usePower(isMidJump) {
  const planetId = curPlanet;
  if (planetId === 'pluton') {
    if (!effects.texts.some(text => text.key === 'pow')) {
      effects.texts.push({
        txt: shieldLeft > 0 ? 'Caronte está listo: te salvará una vez' : 'Caronte ya te salvó',
        x: 0,
        y: -R0 - 30,
        life: 1.2,
        size: 13,
        col: '#d9c7b4',
        center: true,
        key: 'pow',
      });
    }
    return;
  }
  setCharge(0);
  setShowHint(false);
  setPending(false);
  setUsedDouble(true);
  noteDouble();
  buzz([15, 30, 25]);
  const nextRing = run.rings.get(run.level + 1);
  if (planetId === 'marte') {
    usePowerMars(isMidJump);
  } else if (planetId === 'luna') {
    usePowerMoon();
  } else if (planetId === 'mercurio') {
    usePowerMercury(isMidJump);
  } else if (planetId === 'venus') {
    usePowerVenus(nextRing);
  } else if (planetId === 'jupiter') {
    usePowerJupiter();
  } else if (planetId === 'saturno') {
    usePowerSaturn();
  } else if (planetId === 'urano') {
    usePowerUranus(nextRing);
  } else if (planetId === 'neptuno') {
    usePowerNeptune();
  } else if (planetId === 'sol') {
    usePowerSun();
  }
}

/**
 * Marte (Monte Olimpo): salto triple, al toque o a mitad de salto.
 */
function usePowerMars(isMidJump) {
  // Monte Olimpo: salto triple
  const ringsUp = Math.min(3, curGoal() - run.level);
  if (isMidJump) {
    const jumpProgress = Math.min(run.jumpT / jumpDur(), 1),
      jumpEased = 1 - Math.pow(1 - jumpProgress, 3);
    setJumpT((1 - Math.cbrt(1 - jumpEased / ringsUp)) * (0.24 + (ringsUp - 2) * 0.1));
  } else {
    setJumping(true);
    setJumpT(0);
  }
  setJumpTarget(ringsUp);
  setCrossed(false);
  pfx.push({ k: 'olimpo', t: 0 });
  noise(0.4, 200, 5000, 0.3, 'bandpass');
  cowbell(SCALE[5] + 12);
  announcePower('#ff8a5c');
}

/**
 * Luna (Eclipse): cámara lenta un par de segundos.
 */
function usePowerMoon() {
  // Eclipse: cámara lenta
  eclipseT = ECLIPSE_SLOWMO_DURATION_S;
  setTimeScale(ECLIPSE_SLOWMO_SCALE);
  setSlowTimer(ECLIPSE_SLOWMO_DURATION_S);
  pfx.push({ k: 'eclipse', t: 0 });
  noise(1.2, 3000, 200, 0.2, 'lowpass');
  announcePower('#dfe6ff');
}

/**
 * Mercurio (Perihelio): los dos próximos saltos son instantáneos.
 */
function usePowerMercury(isMidJump) {
  // Perihelio: tus dos siguientes saltos son instantáneos
  periLeft = PERIHELION_FREE_JUMPS;
  if (isMidJump) {
    periLeft = PERIHELION_FREE_JUMPS - 1; // el salto en curso ya consume uno
    pfx.push({ k: 'destello', t: 0, a: run.pAng, l0: run.pLevel });
    setJumpT(99);
    ghostT = PERIHELION_GHOST_S;
  }
  setFlash(0.2);
  noise(0.18, 6000, 9000, 0.25, 'highpass');
  cowbell(SCALE[7] + 12);
  announcePower('#ffe9b8');
}

/**
 * Venus (Efecto invernadero): derrite los dos asteroides más cercanos del anillo de arriba.
 */
function usePowerVenus(nextRing) {
  // Efecto invernadero: derrite los dos asteroides más cercanos del anillo de arriba
  if (nextRing) {
    const nearest = nextRing.obs
      .filter(obstacle => !obstacle.melt && !obstacle.star)
      .map(obstacle => [
        Math.abs(
          Math.atan2(
            Math.sin(obsAng(nextRing, obstacle) - run.pAng),
            Math.cos(obsAng(nextRing, obstacle) - run.pAng),
          ),
        ),
        obstacle,
      ])
      .sort((a, b) => a[0] - b[0])
      .slice(0, 2);
    for (const [, obstacle] of nearest) {
      obstacle.melt = time.t;
    }
    nextRing.heatT = 1;
  }
  pfx.push({ k: 'calor', t: 0 });
  noise(0.9, 400, 2500, 0.3, 'bandpass');
  announcePower('#ffb070');
}

/**
 * Júpiter (Empujón gravitacional): aleja al agujero negro.
 */
function usePowerJupiter() {
  // Empujón gravitacional: aleja al agujero negro
  setSunLevel(Math.max(-1.6, hole.sunLevel - 0.4));
  setLastEaten(Math.min(hole.lastEaten, Math.floor(hole.sunLevel)));
  // El resto del empujón y el temblor del agujero negro llegan con la onda (ver powerUpdate).
  pfx.push({ k: 'empujon', t: 0, a: run.pAng, l: run.pLevel, left: 0.8 });
  sub();
  noise(0.8, 2500, 120, 0.4, 'lowpass');
  announcePower('#f0c08a');
}

/**
 * Saturno (Anillos protectores): un rato sin choques.
 */
function usePowerSaturn() {
  // Anillos protectores: un rato sin choques (shieldT, en segundos)
  shieldT = SHIELD_DURATION_S;
  pfx.push({ k: 'anillos', t: 0 });
  noise(0.5, 500, 4000, 0.2, 'bandpass');
  cowbell(SCALE[4] + 12);
  announcePower('#f3dfa6');
}

/**
 * Urano (Congelar): detiene los dos anillos de arriba.
 */
function usePowerUranus(nextRing) {
  // Congelar: los dos anillos de arriba se detienen (el segundo, un poco más)
  if (nextRing) {
    nextRing.frozenT = FREEZE_DURATION_S;
    nextRing.frz0 = FREEZE_DURATION_S;
    nextRing.frzA = run.pAng;
    nextRing.shat = 0;
  }
  {
    const secondRing = run.rings.get(run.level + 2);
    if (secondRing) {
      secondRing.frozenT = FREEZE_DURATION_FAR_S;
      secondRing.frz0 = FREEZE_DURATION_FAR_S;
      secondRing.frzA = run.pAng;
      secondRing.shat = 0;
    }
  }
  pfx.push({ k: 'hielo', t: 0 });
  noise(0.5, 7000, 2500, 0.18, 'highpass');
  announcePower('#bff0ff');
}

/**
 * Neptuno (Predicción): muestra dónde estarán los asteroides al caer.
 */
function usePowerNeptune() {
  // Predicción: ves dónde estarán los asteroides cuando caigas
  predT = PREDICT_DURATION_S;
  pfx.push({ k: 'viento', t: 0 });
  noise(0.6, 2500, 600, 0.2, 'bandpass');
  try {
    if (AC) {
      [0, 7, 12].forEach((semitones, i) =>
        uiTone(ROOT * 2 * Math.pow(2, semitones / 12), AC.currentTime + i * 0.07, 0.9, 0.035),
      );
    }
  } catch (e) {}
  announcePower('#9cc0ff');
}

/**
 * Sol (Arder): unos segundos en que los asteroides que tocas se vuelven plasma.
 */
function usePowerSun() {
  // Arder: 1.5 segundos en los que los asteroides que tocas se vuelven plasma
  burnT = BURN_DUR;
  pfx.push({ k: 'arder', t: 0 });
  setFlash(0.25);
  setShake(reduceMotion ? 0 : 5);
  sub();
  noise(1.4, 300, 3000, 0.35, 'bandpass');
  announcePower('#ffb347');
}

/**
 * Sol: vaporiza un asteroide que el planeta toca mientras arde (lo marca como fundido, con
 * chispas de plasma, temblor y sonido).
 *
 * @param {object} ring Anillo del asteroide.
 * @param {object} obstacle Asteroide.
 * @param {number} x Posición horizontal del choque, en píxeles de pantalla.
 * @param {number} y Posición vertical del choque, en píxeles de pantalla.
 */
function vaporize(ring, obstacle, x, y) {
  obstacle.melt = time.t;
  obstacle.burn = 1;
  setShake(Math.max(effects.shake, reduceMotion ? 0 : 4));
  setFlash(Math.max(effects.flash, 0.12));
  buzz([12]);
  const worldX = (x - CX) / S,
    worldY = (y - CY) / S;
  pfx.push({ k: 'plasma', t: 0, x: worldX, y: worldY });
  for (let i = 0; i < 34; i++) {
    const angle = Math.random() * Math.PI * 2,
      speed = 60 + Math.random() * 190;
    effects.particles.push({
      x: worldX,
      y: worldY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.35 + Math.random() * 0.45,
      col: ['#ffffff', '#fff3c4', '#ffd36b', '#ff9a3c', '#ff5a1f'][i % 5],
      s: 1.2 + Math.random() * 2.6,
    });
  }
  noise(0.35, 5000, 400, 0.3, 'lowpass');
}
/**
 * Caronte (Plutón): si algo iba a destruir al planeta con la carga llena, su luna se interpone
 * una sola vez, se rompe en pedazos de hielo y el choque frena al planeta (el agujero negro se
 * acerca).
 *
 * @param {number} x Posición horizontal del planeta, en unidades del mundo (centro en el agujero).
 * @param {number} y Posición vertical del planeta, en unidades del mundo.
 * @param {number} [targetX] Posición horizontal de lo que golpea; sin ella, el golpe viene del
 *   centro.
 * @param {number} [targetY] Posición vertical de lo que golpea, en unidades del mundo.
 * @returns {boolean} Verdadero si Caronte salvó al planeta.
 */
function caronteSaves(x, y, targetX, targetY) {
  if (
    tutorialState.tutorial ||
    curPlanet !== 'pluton' ||
    shieldLeft <= 0 ||
    run.charge < chargeMax()
  ) {
    return false;
  }
  const hitAngle =
    targetX !== undefined ? Math.atan2(targetY - y, targetX - x) : Math.atan2(-y, -x);
  pfx.push({ k: 'caronte', t: 0, x, y, a: hitAngle, ca: getCaronteAngle() });
  setShieldLeft(0);
  setCharge(0);
  ghostT = 0.9;
  setSunLevel(Math.min(run.pLevel - catchMargin() - 0.6, hole.sunLevel + 0.6));
  setFlash(0.4);
  setShake(reduceMotion ? 0 : 8);
  buzz([30, 20, 60]);
  noise(0.6, 3000, 200, 0.35, 'lowpass'); // el choque te frena: el agujero negro se acerca
  {
    const debrisX = x + Math.cos(hitAngle) * PR * sizeK() * 1.9,
      // Caronte se rompe en pedazos de hielo (gris, con su polo rojizo)
      debrisY = y + Math.sin(hitAngle) * PR * sizeK() * 1.9;
    for (let i = 0; i < 46; i++) {
      const angle = hitAngle + (Math.random() - 0.5) * 2.6,
        speed = 50 + Math.random() * 210;
      effects.particles.push({
        x: debrisX,
        y: debrisY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.7 + Math.random() * 0.7,
        col: ['#bdb5ad', '#8e8780', '#e9e4de', '#9a5a46', '#ffffff', '#6f6a66'][i % 6],
        s: i % 4 ? 1 + Math.random() * 1.5 : 2.4 + Math.random() * 2.6,
      });
    }
  }
  effects.texts.push({
    txt: '¡Caronte te salvó!',
    x: 0,
    y: -R0 - 96,
    life: 1.6,
    size: 20,
    col: '#d9c7b4',
    center: true,
  });
  return true;
}
/** Ángulo de Caronte en su órbita alrededor de Plutón, en radianes. */
const getCaronteAngle = () => time.t * 2.2;
/**
 * Saturno: con los anillos protectores, la roca que toca al planeta rebota en el disco de hielo y
 * salta en chispas.
 *
 * @param {number} x Posición horizontal del choque, en unidades del mundo.
 * @param {number} y Posición vertical del choque, en unidades del mundo.
 */
function ringSpark(x, y) {
  for (let i = 0; i < 26; i++) {
    const angle = Math.random() * Math.PI * 2,
      speed = 40 + Math.random() * 150;
    effects.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.4 + Math.random() * 0.5,
      col: ['#ffffff', '#f3e6c4', '#d9e8f0', '#cbb68a'][i % 4],
      s: 0.8 + Math.random() * 1.4,
    });
  }
  try {
    if (AC && !settings.muted) {
      [19, 24].forEach((semitones, i) =>
        uiTone(ROOT * 2 * Math.pow(2, semitones / 12), AC.currentTime + i * 0.04, 0.4, 0.03),
      );
    }
  } catch (e) {}
}
/**
 * Avanza un cuadro los poderes: descuenta sus tiempos, funde los asteroides derretidos, gira los
 * anillos empujados, aplica la onda de Júpiter cuando llega al agujero negro y suelta el polvo
 * del salto triple de Marte.
 *
 * @param {number} dt Tiempo real del cuadro, en segundos (sin la cámara lenta).
 * @param {number} gameDt Tiempo de juego del cuadro, en segundos (no se usa aquí).
 */
function powerUpdate(dt, gameDt) {
  ghostT = Math.max(0, ghostT - dt);
  shieldT = Math.max(0, shieldT - dt);
  burnT = Math.max(0, burnT - dt);
  eclipseT = Math.max(0, eclipseT - dt);
  predT = Math.max(0, predT - dt);
  if (eclipseT > 0 && time.slowTimer > 0) {
    setTimeScale(0.42);
  }
  for (const ring of run.rings.values()) {
    if (ring.revT) {
      ring.revT = Math.max(0, ring.revT - dt * 1.2);
    }
    if (ring.windT) {
      ring.windT = Math.max(0, ring.windT - dt * 1.5);
    }
    if (ring.heatT) {
      ring.heatT = Math.max(0, ring.heatT - dt * 0.9);
    }
    for (const obstacle of ring.obs) {
      if (
        obstacle.melt &&
        !obstacle.gone &&
        time.t - obstacle.melt > (obstacle.burn ? 0.16 : 0.7)
      ) {
        obstacle.gone = true;
        if (obstacle.burn) {
          continue;
        }
        const ringRadius = rr(ring.k !== undefined ? ring.k : run.level + 1),
          obstacleAngle = obsAng(ring, obstacle);
        // Gotas de roca fundida que caen hacia el agujero negro.
        for (let i = 0; i < 30; i++) {
          const angle = Math.random() * Math.PI * 2,
            speed = 15 + Math.random() * 70;
          effects.particles.push({
            x: Math.cos(obstacleAngle) * ringRadius,
            y: Math.sin(obstacleAngle) * ringRadius,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0.9 + Math.random() * 0.8,
            col: ['#fff1c0', '#ffb347', '#ff6a2a', '#d23a10', '#7a7068'][i % 5],
            s: 1.5 + Math.random() * 3,
          });
        }
      }
    }
    if (ring.spin) {
      ring.spin.t += dt / 0.4;
      const spinProgress = Math.min(1, ring.spin.t),
        eased = 1 - Math.pow(1 - spinProgress, 3);
      ring.off = ring.spin.from + (ring.spin.to - ring.spin.from) * eased;
      if (spinProgress >= 1) {
        ring.spin = null;
      }
    }
  }
  for (const effect of pfx) {
    effect.t += dt;
    if (effect.k === 'empujon' && effect.t >= 0.42 && effect.left > 0) {
      // la magnetosfera llega al agujero negro y lo empuja
      if (!effect.hit) {
        effect.hit = 1;
        setHoleFlare(1);
        bhWob = 1;
        setShake(reduceMotion ? 0 : 10);
        sub();
        noise(0.7, 1800, 90, 0.35, 'lowpass');
      }
      const pushAmount = Math.min(effect.left, dt * 2.8);
      effect.left -= pushAmount;
      setSunLevel(Math.max(-1.6, hole.sunLevel - pushAmount));
      setLastEaten(Math.min(hole.lastEaten, Math.floor(hole.sunLevel)));
    }
    if (effect.k === 'arder' && burnT > 0) {
      effect.t = Math.min(effect.t, 0.5);
    }
  }
  pfx = pfx.filter(
    effect => effect.t < (effect.k === 'arder' ? 1.2 : effect.k === 'viento' ? 3.2 : 1.6),
  );
  bhWob = Math.max(0, bhWob - dt * 1.1);
  if (run.jumping && run.jumpTarget === 3 && state === 'play' && Math.random() < 0.9) {
    // Marte: la tormenta de polvo que deja el salto
    const orbitRadius = rr(run.pLevel),
      x = Math.cos(run.pAng) * orbitRadius,
      y = Math.sin(run.pAng) * orbitRadius,
      angle = run.pAng + Math.PI + (Math.random() - 0.5) * 1.2,
      speed = 20 + Math.random() * 60;
    effects.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed + (Math.random() - 0.5) * 40,
      vy: Math.sin(angle) * speed + (Math.random() - 0.5) * 40,
      life: 0.8 + Math.random() * 0.7,
      col: ['#c8573a', '#e0866a', '#8f3a24', '#f0b090'][Math.floor(Math.random() * 4)],
      s: 2 + Math.random() * 3.5,
    });
  }
}
// ---- Efectos de los poderes sobre el planeta ----

/**
 * Número pseudoaleatorio fijo para cada par (i, k): da variaciones estables entre cuadros.
 *
 * @param {number} i Índice del elemento.
 * @param {number} k Canal (otro valor distinto para el mismo elemento).
 * @returns {number} Valor de 0 a 1.
 */
const hsh = (i, k) => frac(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453);
/** Transición suave (smoothstep) de 0 a 1 cuando x va de a a b. */
const smst = (edge0, edge1, x) => {
  const progress = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return progress * progress * (3 - 2 * progress);
};
/** @returns {number[]} Posición [x, y] del planeta, en píxeles de pantalla. */
function plPos() {
  const orbitRadius = rr(run.pLevel) * S;
  return [CX + Math.cos(run.pAng) * orbitRadius, CY + Math.sin(run.pAng) * orbitRadius];
}
/**
 * Traza un copo de hielo: estrella de seis puntas con el trazo actual.
 *
 * @param {number} x Centro horizontal, en píxeles de pantalla.
 * @param {number} y Centro vertical, en píxeles de pantalla.
 * @param {number} size Largo de cada brazo, en píxeles de pantalla.
 * @param {number} rotation Giro, en radianes.
 */
function flake(x, y, size, rotation) {
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const angle = rotation + (i * Math.PI) / 3,
      dx = Math.cos(angle) * size,
      dy = Math.sin(angle) * size;
    ctx.moveTo(x - dx, y - dy);
    ctx.lineTo(x + dx, y + dy);
  }
  ctx.stroke();
}
/**
 * Dibuja el aire que tiembla por el calor alrededor del planeta (tres contornos ondulados).
 *
 * @param {number} px Centro horizontal del planeta, en píxeles de pantalla.
 * @param {number} py Centro vertical del planeta, en píxeles de pantalla.
 * @param {number} r Radio del planeta, en píxeles de pantalla.
 * @param {string} color Color del trazo, en CSS.
 * @param {number} strength Intensidad, de 0 a 1.
 */
function heatHaze(px, py, r, color, strength) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    ctx.globalAlpha = strength * (0.22 - i * 0.05);
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (let j = 0; j <= 48; j++) {
      const angle = (j / 48) * Math.PI * 2,
        waveRadius =
          r * (1.22 + 0.16 * i) +
          Math.sin(angle * 7 + time.t * 13 + i * 2) * r * 0.045 +
          Math.sin(angle * 3 - time.t * 9) * r * 0.03;
      j
        ? ctx.lineTo(px + Math.cos(angle) * waveRadius, py + Math.sin(angle) * waveRadius)
        : ctx.moveTo(px + Math.cos(angle) * waveRadius, py + Math.sin(angle) * waveRadius);
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}
// ---- Caronte: la luna gris de Plutón, con su polo rojizo (Mordor Macula); mide la mitad que
// Plutón ----

/**
 * Posición de Caronte en su órbita inclinada alrededor de Plutón.
 *
 * @param {number} px Centro horizontal de Plutón, en píxeles de pantalla.
 * @param {number} py Centro vertical de Plutón, en píxeles de pantalla.
 * @param {number} r Radio de la órbita, en píxeles de pantalla.
 * @returns {number[]} [x, y, z]: posición en píxeles y profundidad (z < 0: detrás de Plutón).
 */
function caronteXY(px, py, r) {
  const angle = getCaronteAngle(),
    x = Math.cos(angle) * r * 2.4,
    y = Math.sin(angle) * r * 0.7;
  return [
    px + x * Math.cos(0.25) - y * Math.sin(0.25),
    py + x * Math.sin(0.25) + y * Math.cos(0.25),
    Math.sin(angle),
  ];
}
/** @returns {boolean} Verdadero si Caronte está listo para salvar a Plutón y debe verse. */
function caronteOn() {
  return (
    curPlanet === 'pluton' &&
    shieldLeft > 0 &&
    run.charge >= chargeMax() &&
    !tutorialState.tutorial &&
    state === 'play'
  );
}

/**
 * Cambia `burnT` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setBurnT(value) {
  burnT = value;
  return value;
}

/**
 * Cambia `eclipseT` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setEclipseT(value) {
  eclipseT = value;
  return value;
}

/**
 * Cambia `ghostT` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setGhostT(value) {
  ghostT = value;
  return value;
}

/**
 * Cambia `lastJT` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setLastJT(value) {
  lastJT = value;
  return value;
}

/**
 * Cambia `periLeft` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setPeriLeft(value) {
  periLeft = value;
  return value;
}

/**
 * Cambia `pfx` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setPfx(value) {
  pfx = value;
  return value;
}

/**
 * Cambia `predT` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setPredT(value) {
  predT = value;
  return value;
}

/**
 * Cambia `ringBoostNow` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setRingBoostNow(value) {
  ringBoostNow = value;
  return value;
}

/**
 * Cambia `shieldT` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setShieldT(value) {
  shieldT = value;
  return value;
}

/**
 * Cambia `strainK` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setStrainK(value) {
  strainK = value;
  return value;
}

export {
  BURN_DUR,
  bhWob,
  burnT,
  caronteOn,
  caronteSaves,
  caronteXY,
  eclipseT,
  flake,
  ghostT,
  heatHaze,
  hsh,
  lastJT,
  periLeft,
  pfx,
  plPos,
  powerUpdate,
  predT,
  ringBoostNow,
  ringSpark,
  shieldT,
  smst,
  strainK,
  strainNow,
  usePower,
  vaporize,
};
