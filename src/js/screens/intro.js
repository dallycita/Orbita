/**
 * Historia de introducción: un agujero negro errante entra al sistema solar, se traga el Sol y
 * los planetas, y la cámara se acerca a la Tierra hasta la escala del juego.
 * Todo se mide con `introTime` (segundos desde el inicio) contra los tiempos `*_TIME`; las
 * posiciones están en unidades de un sistema de 224 de radio que `introScale` escala a la pantalla.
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
  elHud,
  elPanel,
  reduceMotion,
  rgba,
  stars,
} from '../core/display.js';
import { AC, master, noise, noiseHit, suck, thump } from '../audio/engine.js';
import { setAppear, setLvl, setState, state } from '../core/state.js';
import {
  effects,
  hole,
  setFlash,
  setHoleFlare,
  setPulse,
  setShake,
  setT,
  time,
} from '../core/run-state.js';

import { PLGL, drawBigPlanet, drawEarth } from '../render/planets.js';
import { homeAmbience, introDrone } from '../audio/ui-sounds.js';
import { bhDiskK } from '../render/black-hole.js';
import {
  openScreen,
  registerScreen,
  setIntroFade,
  setStoryReturn,
  setStorySeen,
  setTutAfterStory,
  storyReturn,
  tutAfterStory,
} from '../core/screen.js';
import { setDoblesHechos } from '../game/progress.js';
import { ZONES } from '../game/zones.js';
import { easeIO } from '../core/math.js';
import { MENU_HTML } from './menu.js';
import { rr } from '../core/geometry.js';

// Planetas de la intro. r: radio de la órbita y s: tamaño, en unidades de la intro.
const INTRO_PLANETS = [
  { n: 'Mercurio', r: 38, s: 3.5, c: '#a9a6a0' },
  { n: 'Venus', r: 60, s: 5.5, c: '#e3c27a' },
  { n: 'Tierra', r: 84, s: 6.5, earth: true },
  { n: 'Marte', r: 106, s: 4.5, c: '#c1543a' },
  { n: 'Júpiter', r: 134, s: 11, c: '#d7a86e', bands: true },
  { n: 'Saturno', r: 162, s: 9, c: '#e6cf8f', ring: true },
  { n: 'Urano', r: 186, s: 7, c: '#8fd3e0' },
  { n: 'Neptuno', r: 208, s: 7, c: '#3f6fd6' },
];
// Segundo de la intro en que el agujero negro se traga cada planeta.
const EAT_TIMES = {
  Mercurio: 6.6,
  Venus: 7.3,
  Marte: 8.0,
  Júpiter: 8.7,
  Saturno: 9.4,
  Urano: 10.1,
  Neptuno: 10.8,
};
// Tiempos de la intro, en segundos.
const INTRO_END = 15.9;
const ZOOM_START = 13.9;
const ZOOM_DURATION = 1.8;
const ENTER_TIME = 2.2;
const ARRIVE_TIME = 4.1;
const SUN_END_TIME = 5.8;
const DISK_END_TIME = 6.2;
const EARTH_PULL_TIME = 6.6;
const SUN_COLORS = ['#fff3cf', '#ffd36b', '#ff9a3d', '#ff5a1f'];
let introTime = 0;
let introPlanets = [];
let introParticles = [];
let introScale = 1;
let playedCues = {};
/**
 * Reinicia el reloj, las partículas y los planetas de la intro.
 */
function resetIntro() {
  introTime = 0;
  introParticles = [];
  playedCues = {};
  introPlanets = INTRO_PLANETS.map((planet, i) =>
    Object.assign({}, planet, {
      a: i * 2.1 + 0.4,
      eatAt: planet.earth ? null : EAT_TIMES[planet.n],
      done: false,
      ph: 0,
      rr: planet.r,
      sounded: false,
    }),
  );
}
// true solo la primera vez que se pide cada señal `cue`, para disparar sonidos una vez.
const isFirstCue = cue => (playedCues[cue] ? false : (playedCues[cue] = true));
/**
 * Posición del agujero negro: llega desde afuera por una curva de Bézier y se instala donde
 * estaba el Sol.
 *
 * @returns {{x: number, y: number}} Posición relativa al centro, en unidades de la intro.
 */
function getHolePosition() {
  if (introTime < ARRIVE_TIME) {
    const arriveProgress = easeIO(
      clamp((introTime - ENTER_TIME) / (ARRIVE_TIME - ENTER_TIME), 0, 1),
    );
    const startWeight = (1 - arriveProgress) * (1 - arriveProgress),
      controlWeight = 2 * (1 - arriveProgress) * arriveProgress,
      endWeight = arriveProgress * arriveProgress;
    return {
      x: startWeight * 320 + controlWeight * 240 + endWeight * 42,
      y: startWeight * -360 + controlWeight * 40 + endWeight * -14,
    };
  }
  const settleProgress = easeIO(
    clamp((introTime - ARRIVE_TIME) / (SUN_END_TIME - ARRIVE_TIME), 0, 1),
  );
  return { x: 42 * (1 - settleProgress), y: -14 * (1 - settleProgress) };
}
// El agujero negro crece al alimentarse; getDiskProgress y getSunProgress son el avance (de 0 a
// 1) del disco y de la destrucción del Sol.
const getHoleRadius = () =>
  8 + 12 * clamp((introTime - ARRIVE_TIME) / (DISK_END_TIME - ARRIVE_TIME), 0, 1);
const getDiskProgress = () => clamp((introTime - 4.8) / (DISK_END_TIME - 4.8), 0, 1);
const getSunProgress = () => clamp((introTime - ARRIVE_TIME) / (SUN_END_TIME - ARRIVE_TIME), 0, 1);

/**
 * Empieza la historia de introducción desde el principio.
 */
function startIntro() {
  homeAmbience(false);
  setState('intro');
  resetIntro();
  elPanel.classList.add('hide');
  elHud.style.opacity = 0;
  introDrone(true);
}
// Acercamiento final de la cámara: getZoomProgress es su avance (de 0 a 1) y getZoomTarget el
// aumento que deja la escena a la escala del juego. EARTH_ANGULAR_SPEED es la velocidad angular de
// la Tierra en la intro: con la tercera ley de Kepler, proporcional a r^-1,5 respecto de una
// órbita de 60.
const getZoomProgress = () => easeIO(clamp((introTime - ZOOM_START) / ZOOM_DURATION, 0, 1));
let EARTH_ANGULAR_SPEED;
const getHoleGameRadius = () => Math.max(rr(hole.sunLevel), SUN) * S;
const getZoomTarget = () => getHoleGameRadius() / (20 * introScale);
const getEarthEndRadius = () => (rr(0) * S) / (getZoomTarget() * introScale);
const getZoomFactor = () => 1 + (getZoomTarget() - 1) * getZoomProgress();
/**
 * Termina la intro, la marca como vista y vuelve a donde se abrió (inicio o niveles) o, la
 * primera vez, deja el panel listo para jugar el nivel 1.
 *
 * @param {boolean} wasSkipped true si se saltó; el juego aparece con un fundido más corto.
 */
function endIntro(wasSkipped) {
  setStorySeen(true);
  try {
    localStorage.setItem('orbita_p1_historia', '1');
  } catch (e) {}
  introDrone(false);
  setAppear(0);
  setIntroFade(wasSkipped ? 0.6 : 0);
  if (storyReturn && !tutAfterStory) {
    const returnTo = storyReturn;
    setStoryReturn(null);
    if (returnTo === 'levels') {
      openScreen('levels');
    } else {
      openScreen('home');
    }
    return;
  }
  setStoryReturn(null);
  setTutAfterStory(false);
  setLvl(0);
  setState('menu');
  elPanel.innerHTML = MENU_HTML();
  elPanel.classList.add('top');
  elPanel.classList.remove('hide');
}
/**
 * Sonido de un planeta tragado: un tono que cae con ruido sordo.
 */
function eatSound() {
  if (!AC) {
    return;
  }
  try {
    const now = AC.currentTime,
      osc = AC.createOscillator(),
      oscGain = AC.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 1.2);
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.exponentialRampToValueAtTime(0.3, now + 0.3);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
    osc.connect(oscGain);
    oscGain.connect(master);
    osc.start(now);
    osc.stop(now + 1.35);
    noiseHit(now, 1.1, 'lowpass', 2200, 0.3, master, 80);
  } catch (e) {}
}

/**
 * Avanza la intro: dispara los sonidos de cada momento, deshace el Sol, tira de las partículas
 * hacia el agujero negro y mueve los planetas.
 *
 * @param {number} dt Tiempo desde el cuadro anterior, en segundos.
 */
function updateIntro(dt) {
  if (state === 'intro') {
    introTime += dt;
  }
  setT(time.t + dt);
  setFlash(Math.max(0, effects.flash - dt * 2.2));
  setHoleFlare(Math.max(0, effects.holeFlare - dt * 1.4));
  setPulse(Math.max(0, effects.pulse - dt * 3.5));
  setShake(Math.max(0, effects.shake - dt * 25));
  introScale = Math.max(0.4, Math.min(W / 2 / 224, (CY - 80) / 224));
  if (introTime >= ENTER_TIME && isFirstCue('enter')) {
    noise(1.9, 80, 700, 0.3, 'lowpass');
    buzz([10, 60, 10, 60]);
  }
  if (introTime >= ARRIVE_TIME && isFirstCue('arrive')) {
    suck();
    setShake(reduceMotion ? 0 : 6);
    buzz([30, 30, 30, 30, 60]);
  }
  if (introTime >= SUN_END_TIME && isFirstCue('disk')) {
    setHoleFlare(1);
    setPulse(1);
    setFlash(0.5);
    thump();
    noise(0.7, 5000, 120, 0.45, 'lowpass');
    buzz(50);
  }
  const holePos = getHolePosition(),
    sunProgress = getSunProgress(),
    holeRadius = getHoleRadius();
  // El Sol se deshace en una espiral de fuego alrededor del agujero negro.
  if (state === 'intro' && sunProgress > 0 && sunProgress < 1) {
    const sunRadius = 20 * Math.pow(1 - sunProgress, 0.7),
      sunX = holePos.x * sunProgress * 0.5,
      sunY = holePos.y * sunProgress * 0.5;
    for (let i = 0; i < 6; i++) {
      const angle = Math.random() * Math.PI * 2,
        px = sunX + Math.cos(angle) * sunRadius,
        py = sunY + Math.sin(angle) * sunRadius;
      const dx = px - holePos.x,
        dy = py - holePos.y,
        dist = Math.hypot(dx, dy) || 1,
        speed = 90 + Math.random() * 80;
      introParticles.push({
        x: px,
        y: py,
        vx: (-dy / dist) * speed,
        vy: (dx / dist) * speed,
        life: 1.2 + Math.random(),
        col: SUN_COLORS[i % 4],
        s: 1.5 + Math.random() * 2.5,
      });
    }
  }
  for (const planet of introPlanets) {
    if (planet.done) {
      continue;
    }
    const angularSpeed = 0.9 * Math.pow(60 / planet.r, 1.5);
    if (planet.eatAt != null && introTime >= planet.eatAt) {
      if (!planet.sounded) {
        planet.sounded = true;
        eatSound();
        buzz(20);
      }
      planet.ph = Math.min(1, (introTime - planet.eatAt) / 1.3);
      planet.rr = planet.r + (holeRadius * 0.85 - planet.r) * Math.pow(planet.ph, 2.2);
      planet.a += (angularSpeed + 1.2 + 9 * planet.ph * planet.ph) * dt;
      if (Math.random() < 0.25 + planet.ph) {
        const ex = Math.cos(planet.a) * planet.rr,
          ey = Math.sin(planet.a) * planet.rr,
          speed = 40 + Math.random() * 60;
        introParticles.push({
          x: ex,
          y: ey,
          vx: -Math.sin(planet.a) * speed,
          vy: Math.cos(planet.a) * speed,
          life: 0.8 + Math.random() * 0.5,
          col: planet.c,
          s: 1.5 + Math.random() * 2,
        });
      }
      if (planet.ph >= 1) {
        planet.done = true;
        setHoleFlare(Math.max(effects.holeFlare, 0.7));
        setPulse(1);
        thump();
      }
    } else {
      // La Tierra llega arriba justo cuando aparece "Escapa".
      planet.a = planet.earth
        ? -Math.PI / 2 + EARTH_ANGULAR_SPEED * Math.min(0, introTime - ZOOM_START)
        : planet.a + angularSpeed * dt;
      if (planet.earth && introTime > EARTH_PULL_TIME) {
        const approach = easeIO(Math.min((introTime - EARTH_PULL_TIME) / 6, 1));
        planet.rr = planet.r - (planet.r - getEarthEndRadius()) * approach;
      }
    }
  }
  const pullStrength = introTime >= ARRIVE_TIME ? 260 : 0;
  for (const particle of introParticles) {
    const dx = particle.x - holePos.x,
      dy = particle.y - holePos.y,
      dist = Math.hypot(dx, dy) || 1;
    particle.vx -= (dx / dist) * pullStrength * dt;
    particle.vy -= (dy / dist) * pullStrength * dt;
    particle.vx *= Math.pow(0.6, dt);
    particle.vy *= Math.pow(0.6, dt);
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.life -= dt * (dist < holeRadius ? 4 : 0.6);
  }
  introParticles = introParticles.filter(particle => particle.life > 0);
  if (state === 'intro' && introTime > INTRO_END) {
    endIntro(false);
  }
}

// Id de cada planeta en el juego, para dibujarlo con su imagen.
const PLANET_IDS = {
  Mercurio: 'mercurio',
  Venus: 'venus',
  Marte: 'marte',
  Júpiter: 'jupiter',
  Saturno: 'saturno',
  Urano: 'urano',
  Neptuno: 'neptuno',
};
/**
 * Dibuja un planeta de la intro; al ser tragado se estira hacia el agujero negro y se desvanece.
 *
 * @param {object} planet Planeta de la intro.
 * @param {number} x Posición horizontal, en píxeles de pantalla.
 * @param {number} y Posición vertical, en píxeles de pantalla.
 * @param {number} radius Radio, en píxeles de pantalla.
 * @param {number} fall Avance de la caída, de 0 (intacto) a 1 (tragado).
 */
function drawIntroPlanet(planet, x, y, radius, fall) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(CY - y, CX - x) - Math.PI / 2);
  if (fall > 0) {
    ctx.translate(0, radius * 1.4 * fall * fall);
    ctx.scale(1 - 0.6 * fall, 1 + 2.8 * fall * fall);
    ctx.globalAlpha = 1 - clamp((fall - 0.82) / 0.18, 0, 1);
  }
  const planetId = PLANET_IDS[planet.n];
  if (planet.earth) {
    drawEarth(0, 0, radius);
  } else if (planetId && PLGL.ok()) {
    drawBigPlanet(planetId, 0, 0, radius, time.t * 0.3, false, 'below');
  } else {
    if (planet.ring) {
      ctx.strokeStyle = planet.c;
      ctx.lineWidth = Math.max(1, radius * 0.25);
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 2, radius * 0.55, 0.35, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = planet.c;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    if (planet.bands) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(120,70,30,.45)';
      ctx.fillRect(-radius, -radius * 0.35, radius * 2, radius * 0.18);
      ctx.fillRect(-radius, radius * 0.15, radius * 2, radius * 0.22);
      ctx.restore();
    }
    const shade = ctx.createLinearGradient(0, radius, 0, -radius);
    shade.addColorStop(0, 'rgba(10,14,30,0)');
    shade.addColorStop(0.5, 'rgba(10,14,30,.15)');
    shade.addColorStop(1, 'rgba(10,14,30,.75)');
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    if (planet.ring) {
      ctx.strokeStyle = planet.c;
      ctx.lineWidth = Math.max(1, radius * 0.25);
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 2, radius * 0.55, 0.35, 0, Math.PI);
      ctx.stroke();
    }
  }
  if (fall > 0) {
    ctx.globalAlpha = (1 - clamp((fall - 0.82) / 0.18, 0, 1)) * 0.85 * fall * fall;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}
/**
 * Texto de la historia que aparece y se desvanece entre dos momentos; se achica si no cabe.
 *
 * @param {string} text Texto; `\n` separa líneas.
 * @param {number} startTime Inicio, en segundos de la intro.
 * @param {number} endTime Fin, en segundos de la intro.
 * @param {number} size Tamaño de letra, en píxeles.
 * @param {number} y Centro vertical, en píxeles de pantalla.
 */
function drawCaption(text, startTime, endTime, size, y) {
  if (introTime < startTime || introTime > endTime) {
    return;
  }
  const alpha = Math.min(1, (introTime - startTime) / 0.4, (endTime - introTime) / 0.4),
    lines = text.split('\n');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = BONE;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let fontSize = size;
  ctx.font = '500 ' + fontSize + 'px Unbounded, system-ui, sans-serif';
  for (const line of lines) {
    const metrics = ctx.measureText ? ctx.measureText(line) : null,
      width = (metrics && metrics.width) || 0;
    if (width > W - 40) {
      fontSize = Math.min(fontSize, (size * (W - 40)) / width);
    }
  }
  ctx.font = '500 ' + fontSize + 'px Unbounded, system-ui, sans-serif';
  lines.forEach((line, i) =>
    ctx.fillText(line, CX, y + (i - (lines.length - 1) / 2) * fontSize * 1.4),
  );
  ctx.globalAlpha = 1;
}
/**
 * Dibuja un cuadro de la intro: órbitas, Sol, agujero negro, planetas, partículas y textos.
 */
function renderIntro() {
  const zone = ZONES[0],
    holePos = getHolePosition(),
    sunProgress = getSunProgress(),
    diskProgress = getDiskProgress();
  ctx.save();
  ctx.fillStyle = zone.bg;
  ctx.fillRect(0, 0, W, H);
  if (effects.shake > 0) {
    ctx.translate((Math.random() - 0.5) * effects.shake, (Math.random() - 0.5) * effects.shake);
  }
  const starFieldRadius = Math.max(W, H) * 0.62;
  for (const star of stars) {
    const zoom = getZoomProgress(),
      warp = Math.sin(Math.PI * zoom);
    const angle = star.a + time.t * 0.015,
      radius = star.r * starFieldRadius * (1 + zoom * 0.6),
      x = CX + Math.cos(angle) * radius,
      y = CY + Math.sin(angle) * radius;
    if (warp > 0.05) {
      const trailRadius = radius * (1 - 0.12 * warp);
      ctx.globalAlpha = 0.35 * warp;
      ctx.strokeStyle = BONE;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(CX + Math.cos(angle) * trailRadius, CY + Math.sin(angle) * trailRadius);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.12 + 0.22 * (0.5 + 0.5 * Math.sin(time.t * 1.3 + star.tw));
    ctx.fillStyle = BONE;
    ctx.fillRect(x, y, star.s * 0.8, star.s * 0.8);
  }
  ctx.strokeStyle = BONE;
  ctx.lineWidth = 1;
  for (const planet of introPlanets) {
    if (planet.done) {
      continue;
    }
    if (planet.earth) {
      ctx.globalAlpha = 0.18 + (0.82 - 0.18) * getZoomProgress();
      ctx.lineWidth = 1 + getZoomProgress();
      ctx.beginPath();
      ctx.arc(CX, CY, planet.rr * introScale * getZoomFactor(), 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
      continue;
    }
    ctx.globalAlpha =
      0.09 *
      (planet.eatAt != null && introTime >= planet.eatAt ? 1 - planet.ph : 1) *
      (1 - getZoomProgress());
    ctx.beginPath();
    ctx.arc(CX, CY, planet.r * introScale, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // El Sol: intacto, y luego estirado hacia el agujero negro.
  if (sunProgress < 1) {
    const sunRadius = 20 * Math.pow(1 - sunProgress, 0.7) * introScale,
      sunX = CX + holePos.x * sunProgress * 0.5 * introScale,
      sunY = CY + holePos.y * sunProgress * 0.5 * introScale;
    ctx.save();
    ctx.translate(sunX, sunY);
    if (sunProgress > 0) {
      ctx.rotate(
        Math.atan2(CY + holePos.y * introScale - sunY, CX + holePos.x * introScale - sunX),
      );
      ctx.scale(1 + 1.4 * sunProgress, 1 - 0.45 * sunProgress);
    }
    const glow = ctx.createRadialGradient(0, 0, sunRadius * 0.3, 0, 0, sunRadius * 3);
    glow.addColorStop(0, 'rgba(255,200,90,.5)');
    glow.addColorStop(1, 'rgba(255,160,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, sunRadius * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd36b';
    ctx.beginPath();
    ctx.arc(0, 0, sunRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.arc(0, 0, sunRadius * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // El agujero negro solo se ve por cómo dobla la luz, hasta que se alimenta y aparece su disco.
  if (introTime >= ENTER_TIME) {
    const zoomFactor = getZoomFactor(),
      holeX = CX + holePos.x * introScale * zoomFactor,
      holeY = CY + holePos.y * introScale * zoomFactor,
      holeRadius = getHoleRadius() * introScale * zoomFactor * (1 + effects.pulse * 0.06);
    if (diskProgress > 0) {
      ctx.globalAlpha = diskProgress;
      const glow = ctx.createRadialGradient(
        holeX,
        holeY,
        holeRadius * 0.9,
        holeX,
        holeY,
        holeRadius * 2.6,
      );
      glow.addColorStop(0, rgba(zone.s2, 0.42));
      glow.addColorStop(0.35, rgba(zone.s2, 0.1));
      glow.addColorStop(1, rgba(zone.s2, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(holeX, holeY, holeRadius * 2.6, 0, Math.PI * 2);
      ctx.fill();
      bhDiskK(holeX, holeY, holeRadius, 0.96, 1.06, 1.6, 0, Math.PI * 2, diskProgress);
    }
    ctx.globalAlpha = 0.18 * (1 - diskProgress);
    ctx.strokeStyle = BONE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(holeX, holeY, holeRadius * 1.8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(holeX, holeY, holeRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = diskProgress > 0.5 ? zone.s1 : BONE;
    ctx.globalAlpha = 0.55 + 0.45 * diskProgress;
    ctx.lineWidth = 1.4 + effects.holeFlare * 6;
    ctx.shadowColor = zone.s2;
    ctx.shadowBlur = diskProgress * (16 + effects.holeFlare * 40);
    ctx.beginPath();
    ctx.arc(holeX, holeY, holeRadius * 1.01, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }
  const zoomProgress = getZoomProgress();
  if (zoomProgress > 0) {
    const ringAlphas = [0.9, 0.47, 0.08, 0.04, 0.02];
    for (let ring = 1; ring < 5; ring++) {
      ctx.globalAlpha = zoomProgress * ringAlphas[ring];
      ctx.strokeStyle = BONE;
      ctx.lineWidth = ring === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.arc(CX, CY, rr(ring) * S, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  for (const planet of introPlanets) {
    if (planet.done) {
      continue;
    }
    let angle = planet.a,
      orbitRadius = planet.rr * introScale,
      planetSize = Math.max(2, planet.s * introScale);
    if (planet.earth) {
      orbitRadius *= getZoomFactor();
      planetSize = planetSize + (PR * S * 1.15 - planetSize) * zoomProgress;
    }
    const x = CX + Math.cos(angle) * orbitRadius,
      y = CY + Math.sin(angle) * orbitRadius;
    let jitterX = 0,
      jitterY = 0;
    if (planet.earth && introTime > EARTH_PULL_TIME && !reduceMotion) {
      const jitter = Math.min((introTime - EARTH_PULL_TIME) / 6, 1) * (1 - zoomProgress);
      jitterX = (Math.random() - 0.5) * 2.5 * jitter;
      jitterY = (Math.random() - 0.5) * 2.5 * jitter;
    }
    drawIntroPlanet(planet, x + jitterX, y + jitterY, planetSize, planet.ph);
    if (planet.ph > 0 && planet.ph < 0.85) {
      ctx.globalAlpha = 1 - planet.ph / 0.85;
      ctx.fillStyle = BONE;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '500 12px Unbounded, system-ui, sans-serif';
      ctx.fillText(
        planet.n,
        CX + Math.cos(planet.a) * planet.r * introScale,
        CY + Math.sin(planet.a) * planet.r * introScale - planet.s * introScale - 14,
      );
      ctx.globalAlpha = 1;
    }
  }
  for (const particle of introParticles) {
    ctx.globalAlpha = clamp(particle.life, 0, 1) * (1 - zoomProgress);
    ctx.fillStyle = particle.col;
    ctx.fillRect(
      CX + particle.x * introScale - particle.s / 2,
      CY + particle.y * introScale - particle.s / 2,
      particle.s,
      particle.s,
    );
  }
  ctx.globalAlpha = 1;
  const captionY = Math.max(70, CY - 236 * introScale);
  drawCaption('Nuestro sistema solar.', 0.4, 2.2, 16, captionY);
  drawCaption('Un agujero negro errante\nentró al sistema solar.', 2.3, 4.3, 15, captionY);
  drawCaption('Se tragó al Sol.', 4.4, 6.1, 16, captionY);
  drawCaption('Luego vino por los planetas.', 6.3, 8.0, 15, captionY);
  drawCaption('Solo queda la Tierra.', 12.2, 13.7, 16, captionY);
  drawCaption('Escapa.', 13.7, 15.0, 30, captionY);
  if (state === 'intro' && zoomProgress === 0) {
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = BONE;
    ctx.font = '300 12px Unbounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Toca para saltar la intro', CX, H - 34);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (effects.flash > 0) {
    ctx.globalAlpha = effects.flash * 0.45;
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
}

/** Lo que este módulo hace al cargar el juego; main.js lo llama en orden. */
export function initIntro() {
  registerScreen('intro', startIntro);
  resetIntro();
  try {
    setDoblesHechos(parseInt(localStorage.getItem('orbita_p1_dobles') || '0', 10) || 0);
  } catch (e) {}
  EARTH_ANGULAR_SPEED = 0.9 * Math.pow(60 / 84, 1.5);
}

export { endIntro, renderIntro, startIntro, updateIntro };
