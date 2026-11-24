/**
 * Entrada a la pantalla de inicio: un agujero negro enorme dobla la luz, se come rocas y destroza
 * una estrella; luego se aleja hasta su tamaño de juego mientras se forma el logotipo.
 * Incluye la música de misterio de los menús. El reloj de la animación es `homeT`, en segundos.
 */
import {
  BONE,
  CX,
  CY,
  H,
  PR,
  S,
  SUN,
  W,
  buzz,
  clamp,
  ctx,
  reduceMotion,
  stars,
} from '../core/display.js';
import { AC, ROOT, noiseHit } from '../audio/engine.js';
import { echoBus } from '../audio/music-tracks.js';
import { hole, time } from '../core/run-state.js';

import { settings } from '../core/settings.js';
import { drawPlayer } from '../render/planets.js';
import { BR0, BR1, SK, bhCore, bhDiskK, drawLogo, setSfl, sfl } from '../render/black-hole.js';
import { HOME_IN, homeT, logoT0 } from '../core/screen.js';
import { bigSuck, gwChirp, rockIn, showOut, showStop, uiOut, uiTone } from '../audio/ui-sounds.js';
import { easeIO } from '../core/math.js';
import { rr } from '../core/geometry.js';

// ---- La demostración: el agujero negro dobla la luz, se come rocas y destroza una estrella ----
// HOME_BIG: segundo en que el agujero empieza a alejarse; HOME_IN: segundo en que llega a su
// tamaño de juego (fin de la entrada).
const HOME_BIG = 6.4;
let hsRipple = 0;
let hsFlare = 0;
let hsBoost = 0;
let hsShake = 0;
let hsJet = 0;
let hsEvents = {};
const ROCKS = [
  [0.5, 0.3, 2.1, 1],
  [1.1, 2.4, 1.9, -1],
  [1.6, 4.1, 2.2, 1],
  [2.0, 5.3, 1.8, 1],
  [3.7, 1.2, 2.0, -1],
  [4.1, 3.4, 1.9, 1],
]; // [nace (s), ángulo (rad), duración de la caída (s), sentido del giro]
// La estrella destrozada por la marea (evento de disrupción de marea, TDE): empieza (s), dura (s)
// y ángulo inicial (rad).
const TIDAL_DISRUPTION = { t0: 2.3, dur: 2.7, a0: -0.25 };
/**
 * Toca un golpe grave que baja de tono, por la salida de sonido de la demostración.
 *
 * @param {number} startFreq Frecuencia inicial, en Hz.
 * @param {number} endFreq Frecuencia final, en Hz.
 * @param {number} duration Duración, en segundos.
 * @param {number} peakGain Volumen máximo, de 0 a 1.
 */
function playLowThump(startFreq, endFreq, duration, peakGain) {
  const now = AC.currentTime,
    osc = AC.createOscillator(),
    oscGain = AC.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(startFreq, now);
  osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
  oscGain.gain.setValueAtTime(0.0001, now);
  oscGain.gain.exponentialRampToValueAtTime(peakGain, now + 0.02);
  oscGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(oscGain);
  oscGain.connect(showOut());
  osc.start(now);
  osc.stop(now + duration + 0.05);
}
/**
 * Sonido de un momento de la demostración.
 *
 * @param {string} kind 'rock' (una roca cae), 'tear' (la estrella se estira) o 'feed' (se la
 *   traga).
 */
function hsSound(kind) {
  if (!AC || settings.muted) {
    return;
  }
  try {
    const now = AC.currentTime;
    if (kind === 'rock') {
      playLowThump(140, 42, 0.5, 0.35);
      uiTone(ROOT * Math.pow(2, [0, 3, 7, 10][Math.floor(Math.random() * 4)] / 12), now, 1.2, 0.05);
    } else if (kind === 'tear') {
      // la estrella se estira: un gemido que cae
      const osc = AC.createOscillator(),
        oscGain = AC.createGain(),
        lowpass = AC.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(330, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 2.4);
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(1800, now);
      lowpass.frequency.exponentialRampToValueAtTime(200, now + 2.4);
      oscGain.gain.setValueAtTime(0.0001, now);
      oscGain.gain.exponentialRampToValueAtTime(0.12, now + 0.6);
      oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
      osc.connect(lowpass);
      lowpass.connect(oscGain);
      oscGain.connect(showOut());
      osc.start(now);
      osc.stop(now + 2.7);
      const harmonicOsc = AC.createOscillator(),
        harmonicGain = AC.createGain();
      harmonicOsc.type = 'sine';
      harmonicOsc.frequency.setValueAtTime(660, now);
      harmonicOsc.frequency.exponentialRampToValueAtTime(110, now + 2.4);
      harmonicGain.gain.setValueAtTime(0.0001, now);
      harmonicGain.gain.exponentialRampToValueAtTime(0.05, now + 0.8);
      harmonicGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);
      harmonicOsc.connect(harmonicGain);
      harmonicGain.connect(showOut());
      harmonicOsc.start(now);
      harmonicOsc.stop(now + 2.6);
    } else if (kind === 'feed') {
      // se la traga: golpe, destello y chorros
      playLowThump(90, 30, 1.6, 0.9);
      noiseHit(now, 0.7, 'lowpass', 3000, 0.35, showOut(), 60);
      for (const [startFreq, endFreq, peakGain] of [
        [220, 1760, 0.06],
        [330, 2640, 0.03],
      ]) {
        const osc = AC.createOscillator(),
          oscGain = AC.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(startFreq, now + 0.1);
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + 1.3);
        oscGain.gain.setValueAtTime(0.0001, now + 0.1);
        oscGain.gain.exponentialRampToValueAtTime(peakGain, now + 0.5);
        oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
        osc.connect(oscGain);
        oscGain.connect(uiOut());
        osc.start(now + 0.1);
        osc.stop(now + 1.6);
      }
      uiTone(ROOT / 2, now, 3, 0.08);
      uiTone((ROOT / 2) * Math.pow(2, 7 / 12), now + 0.05, 2.8, 0.06);
      uiTone(ROOT, now + 0.1, 2.6, 0.05);
    }
  } catch (e) {}
}
/**
 * Toca una nota de cristal (con un armónico breve) con eco.
 *
 * @param {number} frequency Frecuencia, en Hz.
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio.
 * @param {number} duration Duración, en segundos.
 * @param {number} peakGain Volumen máximo, de 0 a 1.
 */
function playGlassNote(frequency, startTime, duration, peakGain) {
  const osc = AC.createOscillator(),
    harmonicOsc = AC.createOscillator(),
    noteGain = AC.createGain(),
    harmonicGain = AC.createGain();
  osc.type = 'sine';
  osc.frequency.value = frequency;
  harmonicOsc.type = 'sine';
  harmonicOsc.frequency.value = frequency * 2.01;
  noteGain.gain.setValueAtTime(0.0001, startTime);
  noteGain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.02);
  noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  harmonicGain.gain.setValueAtTime(0.0001, startTime);
  harmonicGain.gain.exponentialRampToValueAtTime(peakGain * 0.25, startTime + 0.01);
  harmonicGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.4);
  osc.connect(noteGain);
  harmonicOsc.connect(harmonicGain);
  harmonicGain.connect(noteGain);
  noteGain.connect(uiOut());
  noteGain.connect(echoBus());
  osc.start(startTime);
  harmonicOsc.start(startTime);
  osc.stop(startTime + duration + 0.05);
  harmonicOsc.stop(startTime + duration + 0.05);
}
/**
 * Sonidos del logotipo al formarse, en la misma tonalidad de la música de misterio: un respiro
 * grave cuando aparece la Ó, una nota por letra y la Tierra cayendo en el acento. Se llama cada
 * cuadro; `hsEvents` evita repetir cada sonido.
 */
function logoSounds() {
  if (!(logoT0 > 0) || !AC || settings.muted) {
    return;
  }
  const logoTime = homeT - logoT0,
    now = AC.currentTime;
  try {
    if (logoTime >= 0 && !hsEvents.Lsw) {
      hsEvents.Lsw = 1; // la Ó aparece: un respiro grave que sube y se abre
      const osc = AC.createOscillator(),
        oscGain = AC.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(ROOT / 4, now);
      osc.frequency.exponentialRampToValueAtTime(ROOT / 2, now + 1.2);
      oscGain.gain.setValueAtTime(0.0001, now);
      oscGain.gain.exponentialRampToValueAtTime(0.12, now + 0.8);
      oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
      osc.connect(oscGain);
      oscGain.connect(uiOut());
      osc.start(now);
      osc.stop(now + 1.9);
    }
    [12, 15, 19, 22, 24].forEach((semitone, i) => {
      if (logoTime >= 0.7 + i * 0.16 && !hsEvents['L' + i]) {
        hsEvents['L' + i] = 1;
        playGlassNote((ROOT / 2) * Math.pow(2, semitone / 12), now, 1.8, 0.045);
      }
    });
    if (logoTime >= 1.6 && !hsEvents.Lacc) {
      hsEvents.Lacc = 1;
      playGlassNote(ROOT * Math.pow(2, 7 / 12), now, 2.6, 0.05);
      playGlassNote(ROOT * 2, now + 0.12, 3, 0.03);
    }
  } catch (e) {}
}
/**
 * Avanza un cuadro la demostración: lanza a su hora cada sonido y golpe (rocas, estrella, onda
 * gravitacional) una sola vez, y apaga los destellos y temblores.
 *
 * @param {number} dt Tiempo del cuadro, en segundos.
 */
function updateHomeShow(dt) {
  hsFlare = Math.max(0, hsFlare - dt * 1.6);
  hsBoost = Math.max(0, hsBoost - dt * 0.5);
  hsShake = Math.max(0, hsShake - dt * 20);
  hsJet = Math.max(0, hsJet - dt * 0.75);
  setSfl(Math.max(sfl - dt * 1.3, hsFlare));
  ROCKS.forEach(([startTime, startAngle, fallDuration], i) => {
    if (homeT >= startTime && !hsEvents['s' + i]) {
      hsEvents['s' + i] = 1;
      rockIn(fallDuration, clamp(Math.cos(startAngle), -1, 1) * 0.85);
    }
  });
  if (homeT >= TIDAL_DISRUPTION.t0 + TIDAL_DISRUPTION.dur - 1.4 && !hsEvents.suck) {
    hsEvents.suck = 1;
    bigSuck(1.4);
  }
  if (homeT >= TIDAL_DISRUPTION.t0 + TIDAL_DISRUPTION.dur - 0.75 && !hsEvents.chirp) {
    hsEvents.chirp = 1;
    gwChirp();
  }
  if (hsEvents.feed) {
    hsRipple += dt;
  }
  if (homeT >= HOME_BIG && !hsEvents.bedOff) {
    hsEvents.bedOff = 1;
    showStop(1.5);
  }
  logoSounds();
  ROCKS.forEach(([startTime, , fallDuration], i) => {
    if (homeT >= startTime + fallDuration && !hsEvents['r' + i]) {
      hsEvents['r' + i] = 1;
      hsFlare = Math.max(hsFlare, 0.55);
      hsShake = Math.max(hsShake, 3);
      buzz(18);
      hsSound('rock');
    }
  });
  if (homeT >= TIDAL_DISRUPTION.t0 + 0.5 && !hsEvents.tear) {
    hsEvents.tear = 1;
    hsSound('tear');
    buzz([10, 40, 10, 40, 10, 40]);
  }
  if (homeT >= TIDAL_DISRUPTION.t0 + TIDAL_DISRUPTION.dur && !hsEvents.feed) {
    hsEvents.feed = 1;
    hsFlare = 1;
    hsBoost = 1;
    hsJet = 1;
    hsShake = reduceMotion ? 0 : 14;
    buzz([60, 40, 140]);
    hsSound('feed');
  }
}
/**
 * Punto de una trayectoria en espiral hacia el horizonte, cada vez más rápida al acercarse.
 *
 * @param {number} cx Centro horizontal del agujero, en píxeles de pantalla.
 * @param {number} cy Centro vertical del agujero, en píxeles de pantalla.
 * @param {number} R Radio del horizonte, en píxeles de pantalla.
 * @param {number} r0 Radio inicial, en píxeles de pantalla.
 * @param {number} a0 Ángulo inicial, en radianes.
 * @param {number} u Avance de la caída, de 0 a 1.
 * @param {number} dir Sentido del giro (1 o -1).
 * @returns {number[]} [x, y, r]: posición y distancia al centro, en píxeles de pantalla.
 */
function getSpiralPoint(cx, cy, horizonRadius, startRadius, startAngle, progress, direction) {
  const r = startRadius + (horizonRadius * 0.92 - startRadius) * Math.pow(progress, 1.7),
    angle = startAngle + direction * (progress * 1.6 + progress * progress * progress * 4.2);
  return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r * 0.82, r];
}
/**
 * Dibuja un cuadro de la entrada: el agujero negro grande (lente de estrellas, chorros, rocas en
 * espiral y la estrella destrozada) que se aleja hasta su lugar de juego.
 */
function renderHomeIntro() {
  const showTime = homeT,
    shrink = easeIO(clamp((showTime - HOME_BIG) / (HOME_IN - HOME_BIG), 0, 1));
  ctx.save();
  ctx.fillStyle = '#05060c';
  ctx.fillRect(0, 0, W, H);
  if (hsShake > 0) {
    ctx.translate((Math.random() - 0.5) * hsShake, (Math.random() - 0.5) * hsShake);
  }
  const bigRadius = Math.min(W, H) * 0.24 * (1 + 0.04 * clamp(showTime / HOME_BIG, 0, 1)),
    gameRadius = Math.max(rr(hole.sunLevel), SUN) * S;
  const radius = bigRadius + (gameRadius - bigRadius) * shrink,
    cx = W / 2 + (CX - W / 2) * shrink,
    cy = H * 0.47 + (CY - H * 0.47) * shrink;
  // La luz de las estrellas se dobla alrededor del agujero negro: cada estrella se aparta del
  // centro como RE²/d (RE = einsteinRadius, hace de radio de Einstein) y cerca del anillo se
  // estira en un arco.
  const starFieldRadius = Math.max(W, H) * 0.62,
    einsteinRadius = radius * 1.7;
  for (const star of stars) {
    const angle = star.a + time.t * 0.015;
    let x = CX + Math.cos(angle) * star.r * starFieldRadius,
      y = CY + Math.sin(angle) * star.r * starFieldRadius;
    const dx = x - cx,
      dy = y - cy,
      distance = Math.hypot(dx, dy) || 1;
    if (distance < radius * 1.02) {
      continue;
    }
    const lensedDistance =
      distance + ((einsteinRadius * einsteinRadius) / distance) * 0.45 * (1 - shrink);
    x = cx + (dx / distance) * lensedDistance;
    y = cy + (dy / distance) * lensedDistance;
    const stretch = clamp((einsteinRadius * 1.3) / distance, 0, 1) * (1 - shrink);
    ctx.globalAlpha = 0.14 + 0.3 * (0.5 + 0.5 * Math.sin(time.t * 1.3 + star.tw)) + 0.3 * stretch;
    ctx.fillStyle = BONE;
    if (stretch > 0.25) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(dy, dx) + Math.PI / 2);
      ctx.fillRect(
        -star.s * (1 + stretch * 3),
        -star.s * 0.4,
        star.s * 2 * (1 + stretch * 3),
        star.s * 0.8,
      );
      ctx.restore();
    } else {
      ctx.fillRect(x, y, star.s * 0.8, star.s * 0.8);
    }
  }
  ctx.globalAlpha = 1;
  const diskTilt = SK + (0.96 - SK) * shrink,
    diskInner = BR0 + (1.06 - BR0) * shrink,
    diskOuter = BR1 + (1.6 - BR1) * shrink;
  const glow = ctx.createRadialGradient(cx, cy, radius, cx, cy, radius * (4.5 + hsBoost * 2));
  glow.addColorStop(0, 'rgba(255,100,28,' + (0.22 + hsBoost * 0.35) + ')');
  glow.addColorStop(1, 'rgba(255,100,28,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-20, -20, W + 40, H + 40);
  if (shrink > 0) {
    const ringAlphas = [0.9, 0.47, 0.08, 0.04, 0.02];
    for (let i = 0; i < 5; i++) {
      ctx.globalAlpha = shrink * ringAlphas[i];
      ctx.strokeStyle = BONE;
      ctx.lineWidth = i === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.arc(CX, CY, rr(i) * S, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  bhDiskK(cx, cy, radius, diskTilt, diskInner, diskOuter, Math.PI - 0.03, Math.PI * 2 + 0.03, 1);
  // chorros de energía por los polos al alimentarse
  if (hsJet > 0) {
    for (const side of [-1, 1]) {
      const jetLength = radius * (3.2 + 2.5 * (1 - hsJet)),
        baseWidth = radius * 0.08,
        tipWidth = radius * 0.32,
        tipY = cy + side * jetLength;
      const jetGradient = ctx.createLinearGradient(cx, cy, cx, tipY);
      jetGradient.addColorStop(0, 'rgba(232,240,255,' + 0.85 * hsJet + ')');
      jetGradient.addColorStop(1, 'rgba(143,208,255,0)');
      ctx.fillStyle = jetGradient;
      ctx.beginPath();
      ctx.moveTo(cx - baseWidth, cy);
      ctx.lineTo(cx - tipWidth * (0.8 + 0.2 * Math.sin(time.t * 40)), tipY);
      ctx.lineTo(cx + tipWidth, tipY);
      ctx.lineTo(cx + baseWidth, cy);
      ctx.closePath();
      ctx.fill();
    }
  }
  bhCore(cx, cy, radius, 1 - 0.6 * shrink);
  bhDiskK(cx, cy, radius, diskTilt, diskInner, diskOuter, 0, Math.PI, 1);
  if (hsRipple > 0 && hsRipple < 2.2) {
    for (let i = 0; i < 4; i++) {
      const rippleAge = hsRipple - i * 0.18;
      if (rippleAge <= 0) {
        continue;
      }
      const rippleRadius = radius * (1.4 + rippleAge * 5),
        alpha = Math.max(0, 0.5 * (1 - rippleAge / 2.2)) * (1 - i * 0.2);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#e8f0ff';
      ctx.lineWidth = 2 * (1 - rippleAge / 2.2) + 0.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rippleRadius, rippleRadius * (0.55 + 0.45 * shrink), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (hsBoost > 0) {
    ctx.globalAlpha = hsBoost * 0.5;
    ctx.strokeStyle = '#fff3cf';
    ctx.lineWidth = radius * 0.12 * hsBoost;
    ctx.beginPath();
    ctx.ellipse(cx, cy, radius * 1.5, radius * 1.5 * diskTilt, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // rocas que caen en espiral y se estiran
  if (shrink === 0) {
    const startRadius = Math.max(W, H) * 0.62;
    ROCKS.forEach(([startTime, startAngle, fallDuration, direction]) => {
      const progress = (showTime - startTime) / fallDuration;
      if (progress <= 0 || progress >= 1) {
        return;
      }
      const trail = [];
      for (let j = 0; j < 7; j++) {
        const pointProgress = Math.max(0, progress - j * 0.035 * (0.4 + progress));
        trail.push(
          getSpiralPoint(cx, cy, radius, startRadius, startAngle, pointProgress, direction),
        );
      }
      ctx.lineCap = 'round';
      for (let j = trail.length - 1; j > 0; j--) {
        ctx.globalAlpha = (1 - j / trail.length) * 0.9;
        ctx.strokeStyle = j < 2 ? '#d8c6b0' : '#b49a7e';
        ctx.lineWidth = Math.max(1, (5 - j * 0.6) * (1 - progress * 0.5));
        ctx.beginPath();
        ctx.moveTo(trail[j - 1][0], trail[j - 1][1]);
        ctx.lineTo(trail[j][0], trail[j][1]);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ece6d8';
      ctx.beginPath();
      ctx.arc(trail[0][0], trail[0][1], 3.5 * (1 - progress * 0.6), 0, Math.PI * 2);
      ctx.fill();
    });
    // la estrella que es destrozada: se estira en un río de fuego que se enrolla alrededor del
    // disco
    const tearProgress = (showTime - TIDAL_DISRUPTION.t0) / TIDAL_DISRUPTION.dur;
    if (tearProgress > 0 && tearProgress < 1) {
      const tailLength = Math.min(0.6, tearProgress * 0.9),
        segmentCount = 40;
      ctx.lineCap = 'round';
      for (let j = 0; j < segmentCount; j++) {
        const progressA = Math.max(0, tearProgress - (tailLength * j) / segmentCount),
          progressB = Math.max(0, tearProgress - (tailLength * (j + 1)) / segmentCount);
        const pointA = getSpiralPoint(
            cx,
            cy,
            radius,
            startRadius * 0.95,
            TIDAL_DISRUPTION.a0,
            progressA,
            1,
          ),
          pointB = getSpiralPoint(
            cx,
            cy,
            radius,
            startRadius * 0.95,
            TIDAL_DISRUPTION.a0,
            progressB,
            1,
          );
        ctx.globalAlpha = (1 - j / segmentCount) * 0.95;
        ctx.strokeStyle = j < 6 ? '#fff6e0' : j < 18 ? '#ffd36b' : '#ff7a2a';
        ctx.lineWidth = Math.max(
          1,
          radius * 0.12 * (1 - j / segmentCount) * (tearProgress < 0.3 ? 0.6 + tearProgress : 1),
        );
        ctx.beginPath();
        ctx.moveTo(pointA[0], pointA[1]);
        ctx.lineTo(pointB[0], pointB[1]);
        ctx.stroke();
      }
      const head = getSpiralPoint(
          cx,
          cy,
          radius,
          startRadius * 0.95,
          TIDAL_DISRUPTION.a0,
          tearProgress,
          1,
        ),
        headRadius = radius * 0.22 * (1 - tearProgress * 0.7);
      const headGlow = ctx.createRadialGradient(
        head[0],
        head[1],
        0,
        head[0],
        head[1],
        headRadius * 3,
      );
      headGlow.addColorStop(0, 'rgba(255,246,224,.9)');
      headGlow.addColorStop(1, 'rgba(255,200,90,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = headGlow;
      ctx.beginPath();
      ctx.arc(head[0], head[1], headRadius * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff6e0';
      ctx.beginPath();
      ctx.ellipse(
        head[0],
        head[1],
        headRadius * (1 + tearProgress * 1.5),
        headRadius * (1 - tearProgress * 0.5),
        Math.atan2(head[1] - cy, head[0] - cx) + Math.PI / 2,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  if (shrink > 0.4) {
    ctx.globalAlpha = (shrink - 0.4) / 0.6;
    drawPlayer(CX, CY - rr(0) * S, PR * S * 1.15);
    ctx.globalAlpha = 1;
  }
  if (hsFlare > 0.6) {
    ctx.globalAlpha = (hsFlare - 0.6) * 0.6;
    ctx.fillStyle = '#fff6e0';
    ctx.fillRect(-20, -20, W + 40, H + 40);
    ctx.globalAlpha = 1;
  }
  if (showTime < 0.9) {
    ctx.globalAlpha = 1 - showTime / 0.9;
    ctx.fillStyle = '#05060c';
    ctx.fillRect(-20, -20, W + 40, H + 40);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (logoT0 > 0 && showTime >= logoT0) {
    drawLogo(W / 2, Math.max(120, H * 0.24), Math.min(46, W * 0.1), showTime - logoT0);
  }
}

/**
 * Cambia `hsBoost` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setHsBoost(value) {
  hsBoost = value;
  return value;
}

/**
 * Cambia `hsEvents` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setHsEvents(value) {
  hsEvents = value;
  return value;
}

/**
 * Cambia `hsFlare` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setHsFlare(value) {
  hsFlare = value;
  return value;
}

/**
 * Cambia `hsJet` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setHsJet(value) {
  hsJet = value;
  return value;
}

/**
 * Cambia `hsRipple` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setHsRipple(value) {
  hsRipple = value;
  return value;
}

/**
 * Cambia `hsShake` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setHsShake(value) {
  hsShake = value;
  return value;
}

export {
  HOME_BIG,
  hsBoost,
  hsEvents,
  hsFlare,
  hsJet,
  hsRipple,
  hsShake,
  logoSounds,
  renderHomeIntro,
  updateHomeShow,
};
