/**
 * Lógica de la partida en cada cuadro: tiempo y cámara lenta, giro de los anillos, salto y
 * aterrizaje, avance del agujero negro, choques con asteroides y peligros, y agujero de gusano.
 */
import { BONE, CX, CY, PR, R0, S, SUN, buzz, reduceMotion } from '../core/display.js';
import { AC, noise, thump } from '../audio/engine.js';
import {
  TB,
  alarmTick,
  andFast,
  dangerFlash,
  dangerNow,
  kickQueue,
  musicOn,
  musicStart,
  setDangerFlash,
  setSwitchAt,
  setTensT,
  switchAt,
  switchMsg,
  tensT,
  tensionSet,
} from '../audio/music-tracks.js';
import {
  camera,
  run,
  setAppear,
  setAstFade,
  setCamLevel,
  setCrossed,
  setJumpT,
  setJumpTarget,
  setJumping,
  setLevel,
  setPAng,
  setPLevel,
  state,
} from '../core/state.js';
import {
  catchMargin,
  chargeMax,
  HIT_RADIUS_FRACTION,
  jumpDur,
  MULTI_JUMP_BASE_S,
  MULTI_JUMP_PER_RING_S,
  sizeK,
} from './planets.js';
import {
  effects,
  hole,
  input,
  outcome,
  pipFlash,
  setBurns,
  setChargeFlash,
  setCulpritT,
  setDeadT,
  setFlash,
  setHintT,
  setHoleFlare,
  setLandPop,
  setParticles,
  setPending,
  setPendingT,
  setPulse,
  setReadyT,
  setShake,
  setSlowTimer,
  setSunLevel,
  setT,
  setTexts,
  setTimeScale,
  setWinT,
  time,
  tutorialState,
} from '../core/run-state.js';
import {
  HOLE_MUL,
  beatTime,
  lastBeatIdx,
  obsAng,
  obsRad,
  pushFrom,
  pushT,
  pushing,
  setLastBeatIdx,
  setPushT,
  setPushing,
  stretchAt,
} from './beat.js';
import { novaSrc, setNovaSrc } from './hazard-state.js';
import {
  burnT,
  caronteSaves,
  ghostT,
  powerUpdate,
  ringSpark,
  setLastJT,
  shieldT,
  vaporize,
} from './powers.js';
import { ORB_W, setWhShock, wh, whEnter, whGap, whShock, whTrans } from './wormhole.js';
import {
  BEND_R,
  WH_EXIT,
  WH_K,
  bend,
  bendUpdate,
  bendW,
  lensP,
  setWhRip,
  whRip,
} from './gravitational-lens.js';
import { NOVA_LIFE, hazardsUpdate, novaBurst, novaHit, novaSound } from './hazards.js';
import { die, eatRings, jump, onLand } from './run.js';

import { introFade, setIntroFade } from '../core/screen.js';
import { advanceJourney, setJourneyBand } from '../core/journey.js';
import { GOAL } from '../data/levels.js';
import { zoneOf } from './zones.js';
import { rr } from '../core/geometry.js';

// Velocidad con que el agujero negro crece y persigue al planeta (en anillos por segundo).
const HOLE_SPEED_TUTORIAL = 0.1; // en el tutorial avanza muy lento
const HOLE_SPEED_BASE = 0.2; // velocidad base fuera del tutorial
const HOLE_SPEED_PER_LEVEL = 0.006; // cuánto acelera por cada anillo ya alcanzado
const HOLE_SPEED_MAX_EXTRA = 0.26; // tope de esa aceleración por nivel
const HOLE_CATCHUP_DISTANCE = 2.4; // si te alejás más de estos anillos, el agujero acelera
const HOLE_CATCHUP_RATE = 1.15; // qué tan fuerte acelera para alcanzarte

// Ritmos de suavizado del juego (por segundo): qué tan rápido algo se acerca a su objetivo.
const CAMERA_FOLLOW_RATE = 6; // la cámara sigue al anillo del planeta
const ANGLE_SNAP_RATE = 5; // el planeta se endereza hacia arriba del todo
const SLOWMO_RECOVERY_RATE = 5; // el tiempo vuelve a la normalidad tras la cámara lenta

/**
 * Avanza el juego un cuadro.
 *
 * @param {number} dt Tiempo real desde el cuadro anterior, en segundos (antes de la cámara lenta).
 */
function update(dt) {
  // tiempo real: cámara lenta, sacudida, destello
  if (time.slowTimer > 0) {
    setSlowTimer(time.slowTimer - dt);
  } else {
    setTimeScale(time.timeScale + (1 - time.timeScale) * Math.min(1, dt * SLOWMO_RECOVERY_RATE));
  }
  setCulpritT(Math.max(0, outcome.culpritT - dt));
  setHintT(Math.max(0, tutorialState.hintT - dt));
  if (input.pending) {
    setPendingT(input.pendingT + dt);
    if (input.pendingT > 0.09) {
      setPending(false);
    }
  }
  const beatIndex = AC && musicOn && musicStart >= 0 ? Math.floor(beatTime() / TB) : -1;
  if (beatIndex !== lastBeatIdx) {
    setLastBeatIdx(beatIndex);
    if (beatIndex >= 0 && beatIndex % 2 === 0 && state === 'play' && !reduceMotion) {
      const planetRadius = rr(run.pLevel),
        originX = Math.cos(run.pAng) * planetRadius,
        originY = Math.sin(run.pAng) * planetRadius,
        isCharged = run.charge >= chargeMax();
      for (let i = 0; i < 4; i++) {
        const angle = Math.random() * Math.PI * 2,
          speed = 30 + Math.random() * 40;
        effects.particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0.35 + Math.random() * 0.2,
          col: isCharged ? '#ffd36b' : '#cfe6ff',
          s: 1 + Math.random() * 1.2,
        });
      }
    }
  }
  updateEffectTimers(dt);
  const scaledDt = dt * time.timeScale;
  setT(time.t + scaledDt);
  powerUpdate(dt, scaledDt);
  updateRings(dt, scaledDt);

  if (run.lvl === 2 && !tutorialState.tutorial) {
    novaSound();
  }
  bendUpdate(dt * time.timeScale);
  if (whShock) {
    whShock.t += dt;
    if (whShock.t > 1.1) {
      setWhShock(null);
    }
  }
  if (whRip) {
    whRip.t += dt;
    if (whRip.t > 1.1) {
      setWhRip(null);
    }
  }
  if (wh && wh.flipT) {
    wh.flipT = Math.max(0, wh.flipT - dt * 4);
  }
  if (updateGameplay(dt, scaledDt)) {
    return;
  }
  setHoleFlare(Math.max(0, effects.holeFlare - dt * 1.4));
  setIntroFade(Math.max(0, introFade - dt * 1.6));
  updateSwallow(dt);

  updateEffects(dt, scaledDt);
}

/**
 * Simula al jugador este cuadro: trayecto, giro sobre el anillo, empuje y salto, crecimiento
 * del agujero negro, colisiones con asteroides, novas y peligros, y el avance de la muerte y la
 * victoria. Devuelve true si la partida terminó este cuadro (muerte o entrada al gusano), para
 * que update() corte el resto igual que antes.
 *
 * @param {number} dt Tiempo real del cuadro, en segundos.
 * @param {number} scaledDt Tiempo del cuadro afectado por la cámara lenta.
 * @returns {boolean} true si update() debe cortar aquí este cuadro.
 */
function updateGameplay(dt, scaledDt) {
  if (state === 'play' && wh && wh.ph !== 'orb') {
    whTrans(dt);
  } else if (state === 'play') {
    advanceJourney(
      scaledDt,
      0.35 + (run.jumping ? 1.1 : 0) + (andFast ? 0.35 : 0),
      Math.min(1, run.level / GOAL),
    );
    const journeyBand = andFast ? 3 : run.level >= 28 ? 2 : run.level >= 15 ? 1 : 0;
    setJourneyBand(journeyBand, scaledDt);
    if (wh && wh.ph === 'orb') {
      // dentro del gusano: giras tú sobre el anillo, y la corriente te lanza en el golpe
      setPAng(
        Math.atan2(
          Math.sin(run.pAng + wh.dir * ORB_W * scaledDt),
          Math.cos(run.pAng + wh.dir * ORB_W * scaledDt),
        ),
      );
      const orbBeatIndex = Math.floor(beatTime() / TB);
      if (!run.jumping && run.level < WH_EXIT && orbBeatIndex >= wh.nextB) {
        jump();
        wh.gapB = whGap();
        wh.nextB = orbBeatIndex + wh.gapB;
        setPulse(1);
      }
    } else if (!run.jumping && !pushing) {
      const landedRing = run.rings.get(run.level);
      if (landedRing && landedRing.type === 'arrastre') {
        setPAng(run.pAng + landedRing.w * scaledDt);
      } else {
        const angleToTop = Math.atan2(
          Math.sin(-Math.PI / 2 - run.pAng),
          Math.cos(-Math.PI / 2 - run.pAng),
        );
        if (Math.abs(angleToTop) > 0.0005) {
          setPAng(run.pAng + angleToTop * Math.min(1, scaledDt * ANGLE_SNAP_RATE));
        }
      }
      setPAng(Math.atan2(Math.sin(run.pAng), Math.cos(run.pAng)));
    }
    if (pushing) {
      setPushT(pushT + scaledDt);
      const pushProgress = Math.min(pushT / 0.32, 1);
      setPLevel(pushFrom + (run.level - pushFrom) * (1 - Math.pow(1 - pushProgress, 3)));
      if (pushProgress >= 1) {
        setPushing(false);
        setPLevel(run.level);
      }
    }
    if (run.jumping) {
      const jumpDuration =
        run.jumpTarget >= 2
          ? MULTI_JUMP_BASE_S + (run.jumpTarget - 2) * MULTI_JUMP_PER_RING_S
          : jumpDur();
      setJumpT(run.jumpT + scaledDt);
      const jumpProgress = Math.min(run.jumpT / jumpDuration, 1);
      setPLevel(run.level + run.jumpTarget * (1 - Math.pow(1 - jumpProgress, 3)));
      if (
        run.jumpTarget >= 2 &&
        ((!run.crossed && run.pLevel >= run.level + 1) ||
          (run.jumpTarget === 3 &&
            run.crossed === true &&
            run.pLevel >= run.level + 2 &&
            setCrossed(2)))
      ) {
        // la Tierra atraviesa el anillo y lo rompe
        setCrossed(true);
        setShake(reduceMotion ? 0 : 6);
        setPulse(1);
        const nextRingRadius = rr(run.level + 1),
          breakX = Math.cos(run.pAng) * nextRingRadius,
          breakY = Math.sin(run.pAng) * nextRingRadius;
        for (let i = 0; i < 34; i++) {
          const angle = Math.random() * Math.PI * 2,
            speed = 60 + Math.random() * 200;
          effects.particles.push({
            x: breakX,
            y: breakY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0.6 + Math.random() * 0.6,
            col: i % 2 ? BONE : zoneOf(run.level).s2,
            s: 2 + Math.random() * 3,
          });
        }
        noise(0.35, 5000, 200, 0.4, 'lowpass');
      }
      if (jumpProgress >= 1) {
        setJumping(false);
        setLevel(run.level + run.jumpTarget);
        setPLevel(run.level);
        setLastJT(run.jumpTarget);
        onLand(run.jumpTarget >= 2);
        setJumpTarget(1);
      }
    }
    setCamLevel(
      camera.camLevel + (run.level - camera.camLevel) * Math.min(1, scaledDt * CAMERA_FOLLOW_RATE),
    );
    // El agujero negro crece y se come los anillos; si el planeta se queda quieto, lo alcanza.
    // Si el planeta se aleja más de 2,4 anillos, acelera para no quedarse atrás.
    const distanceToHole = run.pLevel - hole.sunLevel;
    // en el tutorial avanza muy lento
    let holeSpeed =
      (tutorialState.tutorial
        ? HOLE_SPEED_TUTORIAL
        : HOLE_SPEED_BASE + Math.min(run.level * HOLE_SPEED_PER_LEVEL, HOLE_SPEED_MAX_EXTRA)) *
      (HOLE_MUL[run.lvl] || 1);
    if (distanceToHole > HOLE_CATCHUP_DISTANCE) {
      holeSpeed += (distanceToHole - HOLE_CATCHUP_DISTANCE) * HOLE_CATCHUP_RATE;
    }
    if (!(wh && wh.ph === 'orb')) {
      setSunLevel(hole.sunLevel + holeSpeed * scaledDt);
    } // dentro del gusano el agujero negro no te puede seguir
    eatRings();
    if (hole.sunLevel >= run.pLevel - catchMargin()) {
      const caughtRadius = rr(run.pLevel);
      die(Math.cos(run.pAng) * caughtRadius, Math.sin(run.pAng) * caughtRadius, 'sun');
      return true;
    }
    effects.trail.push({ a: run.pAng, l: run.pLevel });
    if (effects.trail.length > 22) {
      effects.trail.shift();
    }

    const planetRadius = rr(run.pLevel),
      [planetX, planetY] = lensP(
        Math.cos(run.pAng) * planetRadius,
        Math.sin(run.pAng) * planetRadius,
      );
    if (!wh && bend.on && run.jumping && run.level === WH_K - 1) {
      // saltas dentro de la boca
      const [mouthX, mouthY] = bendW();
      if (
        Math.hypot(
          Math.cos(run.pAng) * planetRadius - mouthX,
          Math.sin(run.pAng) * planetRadius - mouthY,
        ) <
        BEND_R * 0.8
      ) {
        whEnter();
        return true;
      }
    }
    const ringsToCheck =
      run.jumping && run.jumpTarget === 1 && !input.pending ? [run.level + 1] : [];
    for (const k of ringsToCheck) {
      const ring = run.rings.get(k);
      if (!ring) {
        continue;
      }
      const ringRadius = rr(k);
      for (const o of ring.obs) {
        if (o.melt) {
          continue;
        }
        const obstacleAngle = obsAng(ring, o),
          stretchedRadius = ringRadius * stretchAt(ring, obstacleAngle),
          [obstacleX, obstacleY] = lensP(
            Math.cos(obstacleAngle) * stretchedRadius,
            Math.sin(obstacleAngle) * stretchedRadius,
          );
        const distance = Math.hypot(planetX - obstacleX, planetY - obstacleY);
        if (
          distance < PR * sizeK() + obsRad(ring, o) * HIT_RADIUS_FRACTION &&
          shieldT > 0 &&
          !o.shSp
        ) {
          o.shSp = 1;
          ringSpark(obstacleX, obstacleY);
        }
        if (
          distance < PR * sizeK() + obsRad(ring, o) * HIT_RADIUS_FRACTION &&
          burnT > 0 &&
          ghostT <= 0 &&
          shieldT <= 0
        ) {
          vaporize(ring, o, CX + obstacleX * S, CY + obstacleY * S);
          continue;
        }
        if (
          distance < PR * sizeK() + obsRad(ring, o) * HIT_RADIUS_FRACTION &&
          ghostT <= 0 &&
          shieldT <= 0
        ) {
          if (caronteSaves(planetX, planetY, obstacleX, obstacleY)) {
            break;
          }
          die(planetX, planetY, k === run.level ? 'hit' : 'jump', { k, o });
          return true;
        }
      }
    }
    if (novaSrc.length) {
      const beatNow = beatTime();
      for (const nova of novaSrc) {
        const burstIndex = Math.floor((beatNow - nova.b0) / nova.P);
        if (burstIndex >= 0 && burstIndex < nova.n && burstIndex !== nova.lastB) {
          nova.lastB = burstIndex;
          novaBurst(nova);
        }
      }
      setNovaSrc(
        novaSrc.filter(
          nova =>
            !(beatNow > nova.b0 + (nova.n - 1) * nova.P + NOVA_LIFE * (nova.big ? 1.6 : 1) + 0.2),
        ),
      );
      if (
        run.jumping &&
        run.jumpTarget === 1 &&
        !input.pending &&
        novaHit(planetX, planetY, beatNow, camera.camLevel) &&
        ghostT <= 0 &&
        shieldT <= 0
      ) {
        if (!caronteSaves(planetX, planetY)) {
          die(planetX, planetY, 'nova');
          return true;
        }
      }
    }
    const hazardHit = hazardsUpdate(scaledDt, planetX, planetY);
    if (hazardHit && ghostT <= 0 && shieldT <= 0) {
      if (!caronteSaves(planetX, planetY)) {
        die(planetX, planetY, hazardHit);
        return true;
      }
    }
  } else {
    setCamLevel(
      camera.camLevel + (run.level - camera.camLevel) * Math.min(1, scaledDt * CAMERA_FOLLOW_RATE),
    );
    if (state === 'dead' && hole.sunLevel < run.level + 3 && (!hole.swallow || hole.swallow.done)) {
      setSunLevel(hole.sunLevel + 0.9 * scaledDt);
      eatRings();
    }
  }
  if (state === 'dead') {
    setDeadT(outcome.deadT + scaledDt);
    advanceJourney(scaledDt, 0);
  }
  if (state === 'win') {
    setWinT(outcome.winT + dt);
    advanceJourney(dt, 2 + outcome.winT * 4, 1);
    setJourneyBand(3, dt);
    setPLevel(run.pLevel + dt * (1.2 + outcome.winT * 4));
    setSunLevel(hole.sunLevel - dt * (0.6 + outcome.winT * 0.8));
    effects.trail.push({ a: run.pAng, l: run.pLevel });
    if (effects.trail.length > 30) {
      effects.trail.shift();
    }
  }
  return false;
}

/**
 * Avanza la animación del planeta cuando el agujero negro lo traga: lo arrastra en espiral,
 * lanza chispas y, al completarse, dispara el destello, el golpe y la vibración finales.
 *
 * @param {number} dt Tiempo real del cuadro, en segundos.
 */
function updateSwallow(dt) {
  if (hole.swallow && !hole.swallow.done) {
    hole.swallow.p = Math.min(1, hole.swallow.p + dt / 1.8);
    const swallowProgress = hole.swallow.p,
      holeRadius = Math.max(rr(hole.sunLevel), SUN);
    hole.swallow.r =
      hole.swallow.r0 + (holeRadius * 0.88 - hole.swallow.r0) * Math.pow(swallowProgress, 2.2);
    hole.swallow.a += (1.1 + 9 * swallowProgress * swallowProgress) * dt;
    if (Math.random() < 0.35 + swallowProgress) {
      const angle = hole.swallow.a,
        sparkX = Math.cos(angle) * hole.swallow.r,
        sparkY = Math.sin(angle) * hole.swallow.r,
        speed = 60 + Math.random() * 70;
      effects.particles.push({
        x: sparkX,
        y: sparkY,
        vx: -Math.sin(angle) * speed - Math.cos(angle) * 30,
        vy: Math.cos(angle) * speed - Math.sin(angle) * 30,
        life: 0.7 + Math.random() * 0.6,
        col: ['#2b63c9', '#4fa35a', '#ffffff', '#8fd0ff'][Math.floor(Math.random() * 4)],
        s: 1.5 + Math.random() * 2,
      });
    }
    if (swallowProgress >= 1) {
      hole.swallow.done = true;
      setFlash(0.7);
      setPulse(1);
      setHoleFlare(1);
      setShake(reduceMotion ? 0 : 10);
      noise(0.6, 6000, 150, 0.5, 'lowpass');
      thump();
      buzz(70);
    }
  }
}

/**
 * Avanza las colecciones de efectos del cuadro: partículas (atraídas al centro), textos
 * flotantes, destellos de anillos quemados y los restos que caen en espiral, y descarta los
 * que ya murieron.
 *
 * @param {number} dt Tiempo real del cuadro, en segundos.
 * @param {number} scaledDt Tiempo del cuadro afectado por la cámara lenta.
 */
function updateEffects(dt, scaledDt) {
  for (const particle of effects.particles) {
    const centerDistance = Math.hypot(particle.x, particle.y) || 1;
    particle.vx += (-particle.x / centerDistance) * 140 * scaledDt;
    particle.vy += (-particle.y / centerDistance) * 140 * scaledDt;
    particle.vx *= Math.pow(0.6, scaledDt);
    particle.vy *= Math.pow(0.6, scaledDt);
    particle.x += particle.vx * scaledDt;
    particle.y += particle.vy * scaledDt;
    particle.life -= scaledDt * 0.8;
    if (centerDistance < Math.max(rr(hole.sunLevel), SUN)) {
      particle.life -= scaledDt * 3;
    }
  }
  setParticles(effects.particles.filter(particle => particle.life > 0));
  for (const text of effects.texts) {
    text.life -= dt;
    if (!text.center) {
      text.y -= dt * 22;
    }
  }
  setTexts(effects.texts.filter(text => text.life > 0));
  for (const burn of effects.burns) {
    burn.life -= dt * 1.6;
  }
  const holeRadius = Math.max(rr(hole.sunLevel), SUN);
  for (const debrisPiece of effects.debris) {
    debrisPiece.r -= (14 + 1400 / Math.max(debrisPiece.r, 10)) * dt;
    debrisPiece.a += (0.4 + 70 / Math.max(debrisPiece.r, 10)) * dt;
    if (debrisPiece.r < holeRadius) {
      debrisPiece.r = holeRadius + 120 + Math.random() * 120;
      debrisPiece.a = Math.random() * Math.PI * 2;
    }
  }
  setBurns(effects.burns.filter(burn => burn.life > 0));
}

/**
 * Descuenta los temporizadores de efectos del cuadro (destellos, sacudida, pulso, carga, etc.),
 * dispara el pulso de cada golpe de la música, el cambio de sección y el tic de tensión y alarma.
 *
 * @param {number} dt Tiempo real del cuadro, en segundos.
 */
function updateEffectTimers(dt) {
  for (let i = 0; i < 10; i++) {
    pipFlash[i] = Math.max(0, pipFlash[i] - dt * 3);
  }
  setChargeFlash(Math.max(0, effects.chargeFlash - dt * 1.6));
  setReadyT(run.charge >= chargeMax() && state === 'play' ? effects.readyT + dt : 0);
  setAstFade(Math.max(0, run.astFade - dt * 5));
  setAppear(Math.min(1, run.appear + dt * 5));
  setLandPop(Math.max(0, effects.landPop - dt * 6));
  setShake(Math.max(0, effects.shake - dt * 40));
  setFlash(Math.max(0, effects.flash - dt * 2.6));
  setPulse(Math.max(0, effects.pulse - dt * 3.5));
  if (AC) {
    while (kickQueue.length && AC.currentTime >= kickQueue[0]) {
      kickQueue.shift();
      setPulse(1);
      if (dangerNow() > 0.55) {
        buzz(14);
      }
    }
  }
  if (switchAt && AC && AC.currentTime >= switchAt) {
    setSwitchAt(0);
    setFlash(0.35);
    setPulse(1);
    buzz([20, 30, 40]);
    effects.texts.push({
      txt: switchMsg,
      x: 0,
      y: -R0 - 96,
      life: 1.6,
      size: 20,
      col: zoneOf(run.level).s2,
      center: true,
    });
  }
  setTensT(tensT + dt);
  if (tensT > 0.08) {
    setTensT(0);
    tensionSet(dangerNow());
  }
  alarmTick(dt);
  setDangerFlash(Math.max(0, dangerFlash - dt * 2.2));
}

/**
 * Hace girar cada anillo del nivel según su tipo (marea, freno, sincronizado o normal) y
 * descuenta sus temporizadores de poder (congelado de Urano, viento de Neptuno).
 *
 * @param {number} dt Tiempo real del cuadro, en segundos.
 * @param {number} scaledDt Tiempo del cuadro ya afectado por la cámara lenta.
 */
function updateRings(dt, scaledDt) {
  const currentRing = run.rings.get(run.level),
    frozenRing =
      state === 'play' && !run.jumping && currentRing && currentRing.type === 'arrastre'
        ? run.rings.get(run.level + 1)
        : null;
  for (const ring of run.rings.values()) {
    if (ring.tid !== undefined) {
      ring.tid += (ring.tv || 0.5) * scaledDt;
    }
    if (ring === frozenRing && !ring.sync) {
      continue;
    }
    const previousPhase = ring.phase,
      isFrozen = ring.frozenT > 0;
    if (isFrozen) {
      ring.frozenT -= dt;
    } // Urano: el anillo congelado no gira (y al soltarse sigue desde ahí, sin saltos)
    if (ring.holdT > 0) {
      ring.holdT -= dt;
      continue;
    } // Neptuno: el viento sostiene el hueco encima de ti un momento
    if (ring.type === 'marea') {
      ring.phase += ring.w * (1 + 0.8 * Math.sin(time.t * 1.4 + ring.ws)) * scaledDt;
      if (isFrozen) {
        ring.poff = (ring.poff || 0) + ring.phase - previousPhase;
      }
      continue;
    }
    if (ring.type === 'freno') {
      ring.ft += scaledDt;
      ring.flash = Math.max(0, ring.flash - scaledDt * 4);
      if (ring.ft >= ring.fp) {
        ring.ft = 0;
        ring.sgn *= -1;
        if (run.rings.get(run.level + 1) === ring && state === 'play') {
          ring.flash = 1;
          noise(0.06, 3000, 900, 0.12, 'bandpass');
        }
      }
      ring.phase += ring.w * ring.sgn * scaledDt;
    } else if (ring.sync) {
      ring.phase = ring.w * beatTime();
    } else {
      ring.phase += ring.w * scaledDt;
    }
    if (isFrozen) {
      ring.poff = (ring.poff || 0) + ring.phase - previousPhase;
    }
  }
}

export { update };
