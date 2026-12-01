/**
 * Planetas en HD y pantalla de planetas: texturas procedurales en WebGL (PLGL), anillos, el
 * planeta del jugador en la partida y el carrusel de planetas con su escáner.
 * Sin WebGL todo cae a un dibujo 2D más simple (drawBigPlanet2D).
 */
import { BONE, H, W, ctx, cvs, rgba, stars } from '../core/display.js';
import { AC } from '../audio/engine.js';
import { setState, state } from '../core/state.js';
import { PLANETS_P, curPlanet, planetOk, setCurPlanet } from '../game/planets.js';
import { setT, time } from '../core/run-state.js';

import { settings } from '../core/settings.js';
import {
  STAT_ROWS,
  applyScanBars,
  pRot,
  scanApplyAt,
  scanK,
  scanLineT,
  scanOn,
  setPRot,
  setScan,
  setScanApplyAt,
  setScanK,
  setScanLineT,
  setScanOn,
  statWords,
} from './planet-scan.js';
import { PLGL, drawBigPlanet } from '../render/planets.js';
import { uiGlass, uiOut, uiTone } from '../audio/ui-sounds.js';
import { elHome, elPl, setElPl } from '../core/dom.js';
import { storageSet } from '../core/storage.js';

let planetIndex = 0;
let swapProgress = 0;
let swapDirection = 1;
let carouselTarget = 0;
let carouselPosition = 0;
let carouselDrag = 0;
let planetSlots = [];
let isScanning = false;
let scanTime = 0;
let scanBlend = 0;
let useFlash = 0;
/** Geometría del carrusel de planetas: radio base y centro, según el tamaño de pantalla. */
const getCarouselGeometry = () => ({ R0: Math.min(W * 0.2, H * 0.15), cx0: W / 2, cy0: H * 0.3 });

/**
 * Dibuja un cuadro de la pantalla de planetas: fondo, carrusel en órbita y escáner.
 *
 * @param {number} dt Tiempo desde el cuadro anterior, en segundos.
 */
function renderPlanetsScene(dt) {
  setT(time.t + dt);
  swapProgress = Math.max(0, swapProgress - dt * 3.2);
  const target = scanOn ? 1 : 0;
  setScanK(scanK + (target - scanK) * Math.min(1, dt * 4.2));
  if (Math.abs(target - scanK) < 0.003) {
    setScanK(target);
  }
  setPRot(pRot + dt * (0.35 + 7 * Math.sin(Math.PI * scanK)));
  if (scanOn && scanK > 0.9 && scanLineT < 1) {
    setScanLineT(Math.min(1, scanLineT + dt / 0.75));
  }
  if (scanApplyAt && performance.now() >= scanApplyAt) {
    setScanApplyAt(0);
    applyScanBars();
  }
  const planet = PLANETS_P[planetIndex],
    isLocked = !planetOk(planet),
    isHidden = planet.secret && !isLocked ? false : planet.secret && isLocked;
  ctx.save();
  ctx.fillStyle = '#05060c';
  ctx.fillRect(0, 0, W, H);
  const nebula = ctx.createRadialGradient(
    W / 2,
    H * 0.38,
    0,
    W / 2,
    H * 0.38,
    Math.max(W, H) * 0.6,
  );
  nebula.addColorStop(0, rgba(planet.col, isLocked ? 0.05 : 0.16));
  nebula.addColorStop(1, rgba(planet.col, 0));
  ctx.fillStyle = nebula;
  ctx.fillRect(0, 0, W, H);
  const starRadius = Math.max(W, H) * 0.62;
  for (const star of stars) {
    const angle = star.a + time.t * 0.01,
      x = W / 2 + Math.cos(angle) * star.r * starRadius,
      y = H * 0.4 + Math.sin(angle) * star.r * starRadius;
    ctx.globalAlpha = 0.15 + 0.35 * (0.5 + 0.5 * Math.sin(time.t * 1.3 + star.tw));
    ctx.fillStyle = BONE;
    ctx.fillRect(x, y, star.s * 0.8, star.s * 0.8);
  }
  if (scanK < 0.01) {
    drawPlanetOrbit(dt, planet);
    ctx.restore();
    return;
  }
  ctx.globalAlpha = 1 - swapProgress;
  const radius =
    Math.min(W * 0.27, H * 0.17) *
    (planet.id === 'pluton' ? 0.78 : 1) *
    (1 - swapProgress * 0.15) *
    (1 - 0.55 * scanK);
  const centerX = W / 2 + swapDirection * swapProgress * W * 0.25,
    centerY = H * 0.38 * (1 - scanK) + H * 0.165 * scanK + Math.sin(time.t * 0.8) * 4 * (1 - scanK);
  drawBigPlanet(planet.id, centerX, centerY, radius, pRot, isLocked && isHidden, 'left');
  // la línea del escáner recorre el planeta
  if (scanOn && scanLineT > 0 && scanLineT < 1) {
    const scanY = centerY - radius * 1.25 + radius * 2.5 * scanLineT,
      halfWidth = radius * 1.6;
    const gradient = ctx.createLinearGradient(
      centerX - halfWidth,
      scanY,
      centerX + halfWidth,
      scanY,
    );
    if (gradient && gradient.addColorStop) {
      gradient.addColorStop(0, 'rgba(143,208,255,0)');
      gradient.addColorStop(0.5, 'rgba(200,235,255,.95)');
      gradient.addColorStop(1, 'rgba(143,208,255,0)');
      ctx.fillStyle = gradient;
    }
    ctx.globalAlpha = 1;
    ctx.fillRect(centerX - halfWidth, scanY - 1, halfWidth * 2, 2);
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = '#8fd0ff';
    ctx.fillRect(
      centerX - halfWidth,
      centerY - radius * 1.25,
      halfWidth * 2,
      scanY - (centerY - radius * 1.25),
    );
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
/**
 * Carrusel de la pantalla de planetas: el elegido grande arriba y los demás sobre una órbita;
 * al cambiar de planeta, todo gira con él.
 *
 * @param {number} dt Tiempo desde el cuadro anterior, en segundos.
 * @param {object} planet Planeta elegido (de PLANETS_P).
 */
function drawPlanetOrbit(dt, planet) {
  const planetCount = PLANETS_P.length;
  carouselPosition += (carouselTarget - carouselPosition) * Math.min(1, dt * 7.5);
  const position = carouselPosition + carouselDrag;
  scanBlend += ((isScanning ? 1 : 0) - scanBlend) * Math.min(1, dt * 3.2);
  if (Math.abs((isScanning ? 1 : 0) - scanBlend) < 0.002) {
    scanBlend = isScanning ? 1 : 0;
  }
  // al entrar y salir del escaneo el planeta rueda rápido
  setPRot(pRot + dt * 6.5 * Math.sin(Math.PI * scanBlend));
  const geometry = getCarouselGeometry(),
    R0 = geometry.R0 * (1 - 0.3 * scanBlend),
    centerX = geometry.cx0,
    centerY =
      geometry.cy0 - geometry.R0 * 0.12 * scanBlend + Math.sin(time.t * 0.8) * 3 * (1 - scanBlend);
  const arcRadius = Math.max(W, H) * 1.25,
    arcTop = H * 0.45,
    arcCenterX = W / 2,
    arcCenterY = arcTop + arcRadius;
  const slotAngle = Math.asin(Math.min(0.95, Math.max(W * 0.3, R0 * 1.6) / arcRadius));
  const getArcSlot = offset => {
    const angle = offset * slotAngle;
    return [arcCenterX + arcRadius * Math.sin(angle), arcCenterY - arcRadius * Math.cos(angle)];
  };
  // la órbita: una línea tenue con un brillo naranja bajo el planeta elegido
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(236,230,216,.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(arcCenterX, arcCenterY, arcRadius, -Math.PI / 2 - 1.2, -Math.PI / 2 + 1.2);
  ctx.stroke();
  const glowGradient = ctx.createLinearGradient(W / 2 - R0 * 1.2, 0, W / 2 + R0 * 1.2, 0);
  if (glowGradient && glowGradient.addColorStop) {
    glowGradient.addColorStop(0, 'rgba(255,161,85,0)');
    glowGradient.addColorStop(0.5, 'rgba(255,161,85,.85)');
    glowGradient.addColorStop(1, 'rgba(255,161,85,0)');
    ctx.strokeStyle = glowGradient;
  }
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(
    arcCenterX,
    arcCenterY,
    arcRadius,
    -Math.PI / 2 - (R0 * 1.2) / arcRadius,
    -Math.PI / 2 + (R0 * 1.2) / arcRadius,
  );
  ctx.stroke();
  ctx.restore();
  // cada planeta en su lugar de la órbita; el de en medio sube y crece
  const visibleSlots = [];
  for (let i = 0; i < planetCount; i++) {
    let o = i - position;
    o = (((o % planetCount) + planetCount + planetCount / 2) % planetCount) - planetCount / 2;
    const ao = Math.abs(o);
    if (ao > 2.7) {
      continue;
    }
    let x, y, r;
    const firstSlot = getArcSlot(Math.sign(o) || 1),
      sideRadius = R0 * 0.36;
    if (ao <= 1) {
      const ease = ao * ao * (3 - 2 * ao);
      x = centerX + (firstSlot[0] - centerX) * ease;
      y = centerY + (firstSlot[1] - centerY) * ease;
      r = R0 + (sideRadius - R0) * ease;
    } else {
      const slot = getArcSlot(o);
      x = slot[0];
      y = slot[1];
      r = sideRadius * Math.pow(0.72, ao - 1);
    }
    visibleSlots.push({ i, o, ao, x, y, r });
  }
  visibleSlots.sort((a, b) => b.ao - a.ao);
  planetSlots = [];
  for (const entry of visibleSlots) {
    const slotPlanet = PLANETS_P[entry.i],
      isUnlocked = planetOk(slotPlanet);
    const fade =
        (1 - Math.max(0, (entry.ao - 2.1) / 0.6)) * (entry.ao > 0.5 ? 1 - 0.8 * scanBlend : 1),
      brightness = 0.5 + 0.5 * Math.max(0, 1 - entry.ao);
    const drawRadius = entry.r * (slotPlanet.id === 'pluton' ? 0.82 : 1);
    ctx.save();
    ctx.globalAlpha = fade * (isUnlocked ? brightness : 0.9);
    drawBigPlanet(slotPlanet.id, entry.x, entry.y, drawRadius, pRot + entry.i, !isUnlocked, {
      x: ((W / 2 - entry.x) / W) * 1.6 - 0.55,
      y: -0.45,
    });
    if (isUnlocked && entry.ao > 0.2) {
      ctx.globalAlpha = (1 - brightness) * 0.55 * fade;
      ctx.fillStyle = '#05060c';
      ctx.beginPath();
      ctx.arc(entry.x, entry.y, drawRadius * 1.02, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    if (slotPlanet.id === curPlanet && fade > 0.05) {
      // marca dorada bajo el planeta que estás usando
      const markY = entry.y + drawRadius * (slotPlanet.id === 'saturno' ? 0.95 : 1.22) + 6,
        markAlpha = fade * (0.75 + 0.25 * Math.sin(time.t * 3));
      ctx.save();
      ctx.globalAlpha = markAlpha * 0.35;
      ctx.fillStyle = '#ffd36b';
      ctx.beginPath();
      ctx.arc(entry.x, markY, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = markAlpha;
      ctx.beginPath();
      ctx.arc(entry.x, markY, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    planetSlots.push({
      i: entry.i,
      o: entry.o,
      x: entry.x,
      y: entry.y,
      r: Math.max(drawRadius, 26),
    });
  }
  if (useFlash > 0) {
    useFlash = Math.max(0, useFlash - dt * 1.6);
    const growth = 1 - useFlash;
    ctx.save();
    ctx.globalAlpha = useFlash * 0.8;
    ctx.strokeStyle = '#ffd36b';
    ctx.lineWidth = 2.5 * useFlash + 0.5;
    ctx.beginPath();
    ctx.arc(centerX, centerY, R0 * (1.05 + 0.55 * growth), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = useFlash * 0.25;
    ctx.fillStyle = '#ffd36b';
    ctx.beginPath();
    ctx.arc(centerX, centerY, R0 * 1.02, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (isScanning) {
    // escaneo: una mira que gira alrededor del planeta y una línea de luz que lo recorre
    scanTime += dt;
    const fadeIn = Math.min(1, scanTime / 0.5),
      reticleRadius = R0 * 1.16;
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.globalAlpha = 0.55 * fadeIn;
    ctx.strokeStyle = '#8fd0ff';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([2, 7]);
    ctx.lineDashOffset = -time.t * 12;
    ctx.beginPath();
    ctx.arc(0, 0, reticleRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.rotate(time.t * 0.35);
    ctx.globalAlpha = 0.9 * fadeIn;
    ctx.strokeStyle = '#ffa155';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, reticleRadius, -0.5, 0.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, reticleRadius, Math.PI - 0.5, Math.PI + 0.1);
    ctx.stroke();
    ctx.rotate(-time.t * 0.35);
    ctx.globalAlpha = 0.7 * fadeIn;
    ctx.strokeStyle = '#ece6d8';
    ctx.lineWidth = 1.4;
    for (let tick = 0; tick < 4; tick++) {
      const tickAngle = (tick * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(
        Math.cos(tickAngle) * (reticleRadius + 4),
        Math.sin(tickAngle) * (reticleRadius + 4),
      );
      ctx.lineTo(
        Math.cos(tickAngle) * (reticleRadius + 14),
        Math.sin(tickAngle) * (reticleRadius + 14),
      );
      ctx.stroke();
    }
    ctx.restore();
    const SWEEP_DURATION = 0.9,
      SWEEP_COUNT = 3;
    let sweepPhase = -1,
      sweepDirection = 1;
    if (scanTime < SWEEP_DURATION * SWEEP_COUNT) {
      const sweepIndex = Math.floor(scanTime / SWEEP_DURATION);
      sweepPhase = (scanTime - sweepIndex * SWEEP_DURATION) / SWEEP_DURATION;
      sweepDirection = sweepIndex % 2 ? -1 : 1;
    } else {
      const idleTime = (scanTime - SWEEP_DURATION * SWEEP_COUNT) % 3.5;
      if (idleTime < 1.2) {
        sweepPhase = idleTime / 1.2;
        sweepDirection = 1;
      }
    }
    if (sweepPhase >= 0) {
      const ease = sweepPhase * sweepPhase * (3 - 2 * sweepPhase),
        sweepFraction = sweepDirection > 0 ? ease : 1 - ease,
        scanY = centerY - R0 * 1.1 + 2.2 * R0 * sweepFraction,
        halfWidth = R0 * 1.12,
        strength = scanTime < SWEEP_DURATION * SWEEP_COUNT ? 1 : 0.45;
      const gradient = ctx.createLinearGradient(centerX - halfWidth, 0, centerX + halfWidth, 0);
      if (gradient && gradient.addColorStop) {
        gradient.addColorStop(0, 'rgba(143,208,255,0)');
        gradient.addColorStop(0.5, 'rgba(210,240,255,.95)');
        gradient.addColorStop(1, 'rgba(143,208,255,0)');
        ctx.fillStyle = gradient;
      }
      ctx.save();
      ctx.globalAlpha = strength;
      ctx.fillRect(centerX - halfWidth, scanY - 1, halfWidth * 2, 2);
      ctx.beginPath();
      ctx.arc(centerX, centerY, R0 * 1.02, 0, Math.PI * 2);
      ctx.clip(); // rejilla holográfica sobre la parte ya escaneada
      const gridTop = sweepDirection > 0 ? centerY - R0 * 1.1 : scanY,
        gridBottom = sweepDirection > 0 ? scanY : centerY + R0 * 1.1;
      ctx.globalAlpha = 0.1 * strength;
      ctx.fillStyle = '#8fd0ff';
      ctx.fillRect(centerX - halfWidth, gridTop, halfWidth * 2, gridBottom - gridTop);
      ctx.globalAlpha = 0.22 * strength;
      ctx.strokeStyle = '#8fd0ff';
      ctx.lineWidth = 1;
      const gridStep = Math.max(8, R0 / 7);
      ctx.beginPath();
      for (let gridY = centerY - R0; gridY < centerY + R0; gridY += gridStep) {
        if (gridY >= gridTop && gridY <= gridBottom) {
          ctx.moveTo(centerX - R0, gridY);
          ctx.lineTo(centerX + R0, gridY);
        }
      }
      for (let gridX = centerX - R0; gridX < centerX + R0; gridX += gridStep) {
        ctx.moveTo(gridX, gridTop);
        ctx.lineTo(gridX, gridBottom);
      }
      ctx.stroke();
      ctx.restore();
    }
  }
}
const POWER_ICONS = {
  luna: '<circle cx="12" cy="12" r="8"/><path d="M15.5 4.8a8 8 0 0 1 0 14.4 6.5 6.5 0 0 0 0-14.4z" class="f"/>',
  mercurio: '<path d="M13.5 2.5 5.5 13.5h6l-1 8 8-11h-6z"/>',
  venus: '<path d="M18.5 9A7 7 0 1 0 19 15"/><path d="M19.5 4v5h-5"/>',
  tierra: '<path d="M6 12.5l6-6 6 6M6 18.5l6-6 6 6"/>',
  marte: '<path d="M2.5 19.5 9.5 7l4 6 2.5-3.5 5.5 10z"/>',
  jupiter:
    '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3.5M12 18v3.5M2.5 12H6M18 12h3.5M5.3 5.3l2.4 2.4M16.3 16.3l2.4 2.4M18.7 5.3l-2.4 2.4M7.7 16.3l-2.4 2.4"/>',
  saturno:
    '<circle cx="12" cy="12" r="5"/><ellipse cx="12" cy="12" rx="10" ry="3.4" transform="rotate(-18 12 12)"/>',
  urano:
    '<path d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2 3.8 16.8M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5"/>',
  neptuno: '<path d="M3 8.5h11a3 3 0 1 0-3-3M3 12.5h16a3 3 0 1 1-3 3M3 16.5h7"/>',
  pluton: '<circle cx="9" cy="12" r="5.5"/><circle cx="18.5" cy="8" r="2.8"/>',
  sol: '<path d="M12 21.5c-4 0-6.5-2.8-6.5-6.3 0-3.7 3-5.4 3.5-9.7 2.4 1.6 3.4 3.8 3.4 5.6 1-.7 1.7-2 1.8-3.4 2.3 1.9 4.3 4.3 4.3 7.5 0 3.5-2.5 6.3-6.5 6.3z"/>',
};
/** Actualiza el HTML de la pantalla de planetas para el planeta elegido. */
function renderPlanets() {
  if (!elPl) {
    return;
  }
  const planet = PLANETS_P[planetIndex],
    isUnlocked = planetOk(planet),
    isSelected = planet.id === curPlanet,
    isHidden = planet.secret && !isUnlocked;
  const geometry = getCarouselGeometry(),
    SCAN_ICON =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  let scanButtonHTML = '';
  if (!isHidden) {
    scanButtonHTML =
      '<button type="button" class="pscan' +
      (isScanning ? ' on' : '') +
      '" style="left:' +
      (geometry.cx0 + geometry.R0 * (isScanning ? 0.62 : 0.78)).toFixed(0) +
      'px;top:' +
      (geometry.cy0 + geometry.R0 * (isScanning ? 0.42 : 0.78)).toFixed(0) +
      'px" aria-label="Escanear" aria-pressed="' +
      isScanning +
      '">' +
      SCAN_ICON +
      '<span>' +
      (isScanning ? 'Cerrar' : 'Escanear') +
      '</span></button>';
  }
  elPl.innerHTML =
    '<div class="pswipe"></div><button type="button" class="back" aria-label="Volver al inicio">' +
    ARC_L +
    CHEV_L +
    '</button><div class="ptop">PLANETAS</div>' +
    scanButtonHTML +
    '<div class="pinfo po" style="--dir:' +
    swapDirection +
    '"><div class="pidx">◂ ' +
    (planetIndex + 1) +
    ' / ' +
    PLANETS_P.length +
    ' ▸</div><div class="pname">' +
    (isHidden ? '???' : planet.name) +
    '</div>' +
    (isScanning && !isHidden
      ? '<div class="pread">' +
        STAT_ROWS.map(([statKey, label, hint, describe, isGood], i) => {
          const value = planet.st[statKey],
            color = value === 0 ? '#ece6d8' : isGood(value) ? '#7ad38a' : '#ff8a4d';
          const [word, effect] = statWords(statKey, value);
          return (
            '<div class="prc" style="animation-delay:' +
            (0.75 + i * 0.9) +
            's"><small>' +
            label +
            '</small><b style="color:' +
            color +
            '">' +
            word +
            '</b><i>' +
            effect +
            '</i><em>' +
            describe(planet).replace(/^[^:]*: /, '') +
            '</em></div>'
          );
        }).join('') +
        '</div>' +
        '<p class="ppowd"><span>' +
        planet.power[0] +
        '</span> · ' +
        planet.power[1] +
        '</p>'
      : '') +
    (isHidden || isScanning
      ? ''
      : '<div class="ppow' +
        (isUnlocked ? '' : ' off') +
        '"><svg viewBox="0 0 24 24" aria-hidden="true">' +
        (POWER_ICONS[planet.id] || POWER_ICONS.tierra) +
        '</svg>' +
        planet.power[0] +
        '</div>') +
    (isScanning && !isHidden
      ? ''
      : '<p class="pdesc">' + (isHidden ? 'Un planeta que no se rinde…' : planet.desc) + '</p>') +
    (isUnlocked && isSelected
      ? '<div class="pinuse"><i></i>En uso</div>'
      : isUnlocked
        ? '<button type="button" class="pbtn">' + 'Usar' + '</button>'
        : '<div class="plock">▸ ' + planet.how + '</div>') +
    '</div>';
  elPl.classList.toggle('scanning', scanOn && !isHidden);
  if (!elPl.querySelectorAll || !elPl.querySelector) {
    return;
  }
  elPl
    .querySelectorAll('.arrow')
    .forEach(arrowButton =>
      arrowButton.addEventListener('click', () => planetStep(Number(arrowButton.dataset.d))),
    );
  const swipeArea = elPl.querySelector('.pswipe');
  if (swipeArea && swipeArea.addEventListener) {
    let startX = null,
      dragDistance = 0;
    swipeArea.addEventListener('pointerdown', event => {
      startX = event.clientX;
      dragDistance = 0;
      try {
        swipeArea.setPointerCapture(event.pointerId);
      } catch (_) {}
    });
    swipeArea.addEventListener('pointermove', event => {
      if (startX === null) {
        return;
      }
      const dx = event.clientX - startX;
      dragDistance = Math.max(dragDistance, Math.abs(dx));
      carouselDrag = -dx / Math.max(160, W * 0.32);
    });
    const endSwipe = event => {
      if (startX === null) {
        return;
      }
      const dx = event.clientX - startX;
      startX = null;
      if (dragDistance > 30) {
        const steps = Math.round(-dx / Math.max(160, W * 0.32)) || (dx < 0 ? 1 : -1);
        carouselTarget += 0;
        carouselPosition += carouselDrag;
        carouselDrag = 0;
        uiGlass(steps > 0 ? 1 : -1);
        planetStep(steps);
        return;
      }
      carouselDrag = 0;
      const canvasRect = cvs.getBoundingClientRect
          ? cvs.getBoundingClientRect()
          : { left: 0, top: 0 },
        x = event.clientX - canvasRect.left,
        y = event.clientY - canvasRect.top; // tocar un planeta vecino lo trae al centro
      let closestSlot = null;
      for (const slot of planetSlots) {
        const distance = Math.hypot(x - slot.x, y - slot.y);
        if (
          distance < slot.r * 1.2 &&
          (!closestSlot || Math.abs(slot.o) < Math.abs(closestSlot.o))
        ) {
          closestSlot = slot;
        }
      }
      if (closestSlot && Math.abs(closestSlot.o) > 0.5) {
        const steps = Math.round(closestSlot.o);
        uiGlass(steps > 0 ? 1 : -1);
        planetStep(steps);
      }
    };
    swipeArea.addEventListener('pointerup', endSwipe);
    swipeArea.addEventListener('pointercancel', () => {
      startX = null;
      carouselDrag = 0;
    });
  }
  const useButton = elPl.querySelector('.pbtn');
  if (useButton && !useButton.disabled) {
    useButton.addEventListener('click', () => {
      setCurPlanet(planet.id);
      useFlash = 1;
      storageSet('orbita_p1_planeta', curPlanet);
      if (AC && !settings.muted) {
        try {
          const now = AC.currentTime;
          uiTone(880, now, 0.14, 0.05);
          uiTone(1320, now + 0.09, 0.22, 0.04);
        } catch (error) {}
      }
      renderPlanets();
    });
  }
  const backButton = elPl.querySelector('.back');
  if (backButton) {
    backButton.addEventListener('click', closePlanets);
  }
  const scanButton = elPl.querySelector('.scanbtn');
  if (scanButton) {
    scanButton.addEventListener('click', () => setScan(true));
  }
  const planetScanButton = elPl.querySelector('.pscan');
  if (planetScanButton) {
    planetScanButton.addEventListener('click', () => {
      isScanning = !isScanning;
      scanTime = 0;
      if (isScanning && AC && !settings.muted) {
        try {
          const now = AC.currentTime,
            oscillator = AC.createOscillator(),
            gain = AC.createGain();
          oscillator.type = 'sine';
          oscillator.frequency.setValueAtTime(500, now);
          oscillator.frequency.exponentialRampToValueAtTime(1800, now + 0.6);
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.exponentialRampToValueAtTime(0.05, now + 0.05);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
          oscillator.connect(gain);
          gain.connect(uiOut());
          oscillator.start(now);
          oscillator.stop(now + 0.75);
        } catch (error) {}
      }
      renderPlanets();
    });
  }
  const closeButton = elPl.querySelector('.sclose');
  if (closeButton) {
    closeButton.addEventListener('click', () => setScan(false));
  }
  if (scanOn && !isHidden) {
    setScanApplyAt(performance.now() + 120);
  }
  if (scanOn && isHidden) {
    setScanOn(false);
  }
}
/**
 * Pasa al planeta siguiente o anterior del carrusel.
 *
 * @param {number} steps Pasos: 1 siguiente, -1 anterior.
 */
function planetStep(steps) {
  isScanning = false;
  carouselTarget += steps;
  planetIndex = ((carouselTarget % PLANETS_P.length) + PLANETS_P.length) % PLANETS_P.length;
  swapDirection = steps > 0 ? 1 : -1;
  swapProgress = 1;
  renderPlanets();
  warmNextPlanet(steps);
}
/**
 * Prepara en segundo plano la textura HD del planeta que viene, para que el cambio sea fluido.
 *
 * @param {number} direction Dirección del último paso: 1 o -1.
 */
function warmNextPlanet(direction) {
  const nextPlanet =
    PLANETS_P[(planetIndex + (direction || 1) + PLANETS_P.length) % PLANETS_P.length];
  setTimeout(() => {
    try {
      if (state === 'planets') {
        PLGL.warm(nextPlanet.id, true);
      }
    } catch (error) {}
  }, 450);
}
/** Abre la pantalla de planetas con el planeta que usa el jugador al centro. */
function openPlanets() {
  try {
    localStorage.removeItem('orbita_pl_nuevo');
  } catch (error) {}
  setScanOn(false);
  setScanK(0);
  setState('planets');
  planetIndex = Math.max(
    0,
    PLANETS_P.findIndex(planet => planet.id === curPlanet),
  );
  carouselTarget = carouselPosition = planetIndex;
  carouselDrag = 0;
  swapProgress = 0;
  isScanning = false;
  renderPlanets();
  if (elPl) {
    elPl.classList.remove('off');
  }
  if (elHome) {
    elHome.classList.add('off');
  }
}
/** Cierra la pantalla de planetas y vuelve al inicio. */
function closePlanets() {
  setScanOn(false);
  if (elPl) {
    elPl.classList.remove('scanning');
  }
  if (elPl) {
    elPl.classList.add('off');
  }
  setState('home');
  if (elHome) {
    elHome.classList.remove('off');
  }
}

/** Lo que este módulo hace al cargar el juego; main.js lo llama en orden. */
export function initPlanetsScreen() {
  setElPl(document.getElementById('planets'));
}

export { openPlanets, planetStep, renderPlanetsScene };
