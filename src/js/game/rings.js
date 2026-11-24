/**
 * Generación de los anillos de cada partida (con el azar con semilla de los recorridos) y la memoria de
 * los huecos del agujero de gusano.
 */
import { TB } from '../audio/music-tracks.js';
import { run } from '../core/state.js';
import { JUMP_DUR, curGoal, time, tutorialState } from '../core/run-state.js';
import { ringType, rng } from './courses.js';
import { RING_MUL, placeInGap } from './beat.js';
import { TUNE } from './hazards.js';
import { COIN_RINGS } from '../data/levels.js';
import { NEB_AT, OBJ_NEBULA, OBJ_PULSAR, PUL_AT } from '../data/hazards.js';

/**
 * Crea un anillo con sus obstáculos y su giro según el tipo que le toca en el nivel.
 *
 * @param {number} ringLevel Nivel de anillo (0 es el anillo de partida, sin obstáculos).
 * @returns {object} Anillo {obs, w, phase, type, …}; w es la velocidad de giro, en radianes por
 *   segundo.
 */
function makeRing(ringLevel) {
  if (ringLevel === 0) {
    return { obs: [], w: 0, phase: 0, type: 'clasico' };
  }
  const type = ringType(ringLevel),
    direction = rng() < 0.5 ? -1 : 1,
    baseAngle = rng() * Math.PI * 2,
    obs = [];
  const ring = { obs, w: 0, phase: 0, type };
  if (type === 'vacio') {
    ring.w = direction * 0.3;
    return ring;
  }
  if (type === 'uno') {
    obs.push({ a: baseAngle, r: 9, seed: rng() * 100 });
    ring.w = direction * 0.45;
    return ring;
  }
  if (type === 'gusano') {
    ring.w = 0;
    return ring;
  } // anillo donde se aparece dentro del gusano
  if (type === 'orbita') {
    // dentro del gusano: anillos quietos con uno o dos huecos; cada hueco queda a un lado del
    // anterior (izquierda o derecha)
    const prevGapCenter =
        gapCenters[ringLevel - 1] !== undefined ? gapCenters[ringLevel - 1] : -Math.PI / 2,
      hasTwoGaps = ringLevel < 40,
      side = rng() < 0.5 ? -1 : 1;
    const gapCenter = prevGapCenter + side * (0.4 + rng() * 0.4);
    gapCenters[ringLevel] = gapCenter;
    ring.gc = gapCenter;
    const halfGap = hasTwoGaps ? 0.68 : 0.6,
      angleStep = 0.21,
      angleDiff = (x, y) => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y)));
    const isLastDoubleGap = ringLevel === 39,
      gap1 = isLastDoubleGap ? gapCenter - 0.78 : gapCenter,
      // el último de dos huecos los junta: desde cualquiera llegas al hueco único que sigue
      gap2 = isLastDoubleGap ? gapCenter + 0.78 : gapCenter + Math.PI;
    for (let offset = 0; offset < Math.PI * 2 - 1e-6; offset += angleStep) {
      const angle = gapCenter + offset;
      if (angleDiff(angle, gap1) < halfGap || (hasTwoGaps && angleDiff(angle, gap2) < halfGap)) {
        continue;
      }
      obs.push({ a: angle, r: 8, seed: rng() * 100 });
    }
    if (isLastDoubleGap) {
      ring.g2 = [gap1, gap2];
    }
    ring.w = ringLevel >= 40 ? (rng() < 0.5 ? -1 : 1) * 0.14 : 0;
    return ring;
  }
  if (type === 'barrera') {
    for (let offset = 0; offset < Math.PI * 2 - 1e-6; offset += 0.2) {
      obs.push({ a: baseAngle + offset, r: 9, seed: rng() * 100 });
    }
    ring.w = direction * 0.25;
    return ring;
  }
  if (type === 'muralla') {
    // anillo casi lleno con uno o dos huecos
    const gapCount = run.lvl >= 6 && !tutorialState.tutorial ? 1 : 2,
      halfGap =
        run.lvl === 5 && !tutorialState.tutorial
          ? 0.38
          : !tutorialState.tutorial && TUNE[run.lvl]
            ? TUNE[run.lvl].hg
            : 0.46,
      angleStep = 0.22;
    for (let offset = 0; offset < Math.PI * 2 - 1e-6; offset += angleStep) {
      let inGap = false;
      for (let gapIndex = 0; gapIndex < gapCount; gapIndex++) {
        const gapAngle = (gapIndex * Math.PI * 2) / gapCount,
          delta = Math.atan2(Math.sin(offset - gapAngle), Math.cos(offset - gapAngle));
        if (Math.abs(delta) < halfGap) {
          inGap = true;
        }
      }
      if (!inGap) {
        obs.push({ a: baseAngle + offset, r: 9, seed: rng() * 100 });
      }
    }
    ring.w =
      direction *
      Math.min(0.5 + ringLevel * 0.006, 0.8) *
      (!tutorialState.tutorial ? RING_MUL[run.lvl] : 1);
  } else if (type === 'respiracion') {
    // 16 asteroides que se encogen en cada golpe: grandes cierran el anillo y chicos dejan pasar
    // a la Tierra con margen. El giro va con la música: en cada golpe en que se encogen hay un
    // hueco justo encima del planeta.
    const count = 16,
      spacing = (Math.PI * 2) / count;
    ring.w = (direction * spacing) / (4 * TB);
    ring.sync = true;
    const startAngle = -Math.PI / 2 - spacing / 2 - ring.w * JUMP_DUR;
    for (let i = 0; i < count; i++) {
      obs.push({ a: startAngle + i * spacing, r: 24, seed: rng() * 100 });
    }
  } else if (type === 'nova') {
    const angleStep = 0.22;
    ring.k = ringLevel;
    ring.na = baseAngle + 0.11;
    // la estrella también quema: no se atraviesa
    obs.push({ a: ring.na, r: 9, seed: 0, star: true });
    for (let offset = 0.22; offset < Math.PI * 2 - 0.2; offset += angleStep) {
      obs.push({ a: baseAngle + offset + 0.11, r: 9, seed: rng() * 100 });
    }
    ring.w = direction * 0.22;
  } else if (type === 'contragiro') {
    // dos arcos que giran en sentidos opuestos
    const arcLength = !tutorialState.tutorial && TUNE[run.lvl] ? TUNE[run.lvl].arc : 10,
      angleStep = 0.22;
    for (let i = 0; i < arcLength; i++) {
      obs.push({ a: baseAngle + i * angleStep, r: 9, seed: rng() * 100, dir: 1 });
      obs.push({ a: baseAngle + Math.PI + i * angleStep, r: 9, seed: rng() * 100, dir: -1 });
    }
    ring.w =
      Math.min(0.42 + ringLevel * 0.005, 0.7) *
      (!tutorialState.tutorial && TUNE[run.lvl] ? TUNE[run.lvl].cg(ringLevel) : 1);
  } else if (type === 'escalera') {
    // todos los anillos del bloque giran igual y con el hueco alineado: se pueden encadenar
    let blockStart = ringLevel;
    while (blockStart > 1 && ringType(blockStart - 1) === 'escalera') {
      blockStart--;
    }
    const blockDirection = blockStart % 2 ? 1 : -1,
      halfGap = 0.45,
      angleStep = 0.22;
    for (let offset = 0; offset < Math.PI * 2 - 1e-6; offset += angleStep) {
      let inGap = false;
      for (let gapIndex = 0; gapIndex < 3; gapIndex++) {
        const gapAngle = (gapIndex * Math.PI * 2) / 3,
          delta = Math.atan2(Math.sin(offset - gapAngle), Math.cos(offset - gapAngle));
        if (Math.abs(delta) < halfGap) {
          inGap = true;
        }
      }
      if (!inGap) {
        obs.push({ a: offset + blockStart * 1.3, r: 9, seed: rng() * 100 });
      }
    }
    ring.w = blockDirection * 0.8;
    ring.phase = ring.w * time.t;
  } else if (type === 'marea' || type === 'arrastre') {
    // marea: acelera y frena y se deforma en óvalo · arrastre: el espacio te lleva consigo
    const count = ringLevel < 20 ? 2 : 3;
    for (let i = 0; i < count; i++) {
      obs.push({
        a: baseAngle + i * ((Math.PI * 2) / count) + (rng() - 0.5) * 0.4,
        r: 9.5,
        seed: rng() * 100,
      });
    }
    ring.w =
      direction *
      Math.min(
        type === 'marea' ? 0.6 + ringLevel * 0.006 : 0.5 + ringLevel * 0.005,
        type === 'marea' ? 0.95 : 0.8,
      ) *
      (!tutorialState.tutorial ? RING_MUL[run.lvl] : 1);
    ring.tid = rng() * Math.PI;
    ring.tv = 0.45 + rng() * 0.3;
    ring.ws = rng() * 6;
  } else if (type === 'freno') {
    // gira y de pronto cambia de sentido
    const count = ringLevel < 30 ? 2 : 3;
    for (let i = 0; i < count; i++) {
      obs.push({
        a: baseAngle + i * ((Math.PI * 2) / count) + (rng() - 0.5) * 0.4,
        r: 9.5,
        seed: rng() * 100,
      });
    }
    ring.w = direction * Math.min(0.9 + ringLevel * 0.01, 1.6);
    ring.sgn = 1;
    ring.ft = 0;
    ring.fp = 1.2 + rng() * 0.8;
    ring.flash = 0;
  } else {
    const randomSize = () => (ringLevel < 20 ? 9 : 9 + rng() * 1.5);
    const count =
      (ringLevel < 12 ? 1 : ringLevel < 32 ? 2 : 3) +
      (run.lvl >= 5 && !tutorialState.tutorial ? 1 : 0);
    const speed = Math.min(0.55 + ringLevel * 0.01, 1.05) * (0.85 + rng() * 0.3);
    for (let i = 0; i < count; i++) {
      obs.push({
        a: baseAngle + i * ((Math.PI * 2) / count) + (rng() - 0.5) * 0.5,
        r: randomSize(),
        seed: rng() * 100,
      });
    }
    ring.w = direction * speed * (!tutorialState.tutorial ? RING_MUL[run.lvl] : 1);
  }
  if (
    !tutorialState.tutorial &&
    (type === 'clasico' || type === 'muralla' || type === 'respiracion')
  ) {
    const nebulaRings = run.lvl === 2 ? OBJ_NEBULA : NEB_AT[run.lvl],
      pulsarRings = run.lvl === 2 ? OBJ_PULSAR : PUL_AT[run.lvl];
    if (nebulaRings && nebulaRings.has(ringLevel)) {
      ring.obj = placeInGap(ring, { kind: 'nebula' });
    } else if (pulsarRings && pulsarRings.has(ringLevel)) {
      ring.obj = placeInGap(ring, { kind: 'pulsar' });
    } else if (COIN_RINGS[run.lvl] && COIN_RINGS[run.lvl].has(ringLevel)) {
      ring.coin = placeInGap(ring, {});
    }
  }
  return ring;
}

/** Crea los anillos que faltan cerca del planeta (hasta 6 arriba) y borra los de muy abajo. */
function ensureRings() {
  for (
    let ringLevel = Math.max(0, run.level - 3);
    ringLevel <= Math.min(run.level + 6, curGoal());
    ringLevel++
  ) {
    if (!run.rings.has(ringLevel)) {
      run.rings.set(ringLevel, makeRing(ringLevel));
    }
  }
  for (const ringLevel of [...run.rings.keys()]) {
    if (ringLevel < run.level - 3) {
      run.rings.delete(ringLevel);
    }
  }
}

let gapCenters = {};

/**
 * Cambia `gapCenters` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
function setGapC(value) {
  gapCenters = value;
  return value;
}

export { ensureRings, setGapC };
