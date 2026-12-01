/**
 * Dibujo de la partida: asteroides, la Tierra, el aura y el anillo de carga del planeta, la cámara
 * que sigue el salto y el cuadro completo (dentro y fuera del agujero de gusano).
 * Los asteroides se dibujan una vez en imágenes pequeñas (8 formas × 12 giros × tamaño) y en el
 * juego solo se copian, así va rápido incluso en celulares.
 */
import { CX, CY, H, S, W, clamp, ctx } from '../core/display.js';
import { camera, run, setCamLevel, state } from '../core/state.js';
import { time } from '../core/run-state.js';
import { WH_IN, WH_OUT, drawInside, wh, whShock } from '../game/wormhole.js';
import { renderScene } from './scene.js';

import { setHideEarth, setViewInside } from '../core/screen.js';

// Cámara que se dibuja. La lógica (choques, puntos, agujero negro) usa camLevel, que se queda
// quieta durante el salto y arranca de golpe al aterrizar. Para dibujar se usa una cámara "de
// resorte" que sube junto con el salto, acelera y frena sin saltos y llega al mismo lugar en el
// mismo tiempo. Quieta, es idéntica a camLevel.
let springCamLevel = 0;
let springCamVelocity = 0;
let lastSpringTime = 0;
/**
 * Avanza la cámara de resorte un cuadro (resorte con amortiguación crítica, frecuencia 9 por
 * segundo). Fuera de la partida, o tras una pausa larga, se iguala a camLevel.
 */
function stepSpringCamera() {
  const dt = time.t - lastSpringTime;
  lastSpringTime = time.t;
  const isFollowing =
    (state === 'play' || state === 'dead') &&
    !wh &&
    dt >= 0 &&
    dt < 0.1 &&
    Math.abs(springCamLevel - camera.camLevel) < 1.5;
  if (!isFollowing) {
    springCamLevel = camera.camLevel;
    springCamVelocity = 0;
    return;
  }
  const SPRING_RATE = 9,
    targetLevel = run.jumping ? run.pLevel : run.level;
  springCamVelocity +=
    (SPRING_RATE * SPRING_RATE * (targetLevel - springCamLevel) -
      2 * SPRING_RATE * springCamVelocity) *
    dt;
  springCamLevel += springCamVelocity * dt;
  if (
    !run.jumping &&
    Math.abs(run.level - camera.camLevel) < 0.002 &&
    Math.abs(springCamLevel - camera.camLevel) < 0.002
  ) {
    springCamLevel = camera.camLevel;
    springCamVelocity = 0;
  }
}
/**
 * Dibuja el cuadro completo con la cámara de resorte; camLevel vuelve a su valor al terminar,
 * aunque el dibujo falle.
 */
function render() {
  stepSpringCamera();
  const savedCamLevel = camera.camLevel;
  setCamLevel(springCamLevel);
  try {
    renderFrame();
  } finally {
    setCamLevel(savedCamLevel);
  }
}
/** Elige qué dibujar: fuera, entrando, dentro o saliendo del agujero de gusano (y su onda). */
function renderFrame() {
  setHideEarth(false);
  setViewInside(false);
  if (!wh) {
    renderScene();
    if (whShock) {
      drawShock();
    }
    return;
  }
  if (wh.ph === 'orb') {
    setViewInside(true);
    renderScene();
    drawInside(1);
    setViewInside(false);
    return;
  }
  if (wh.ph === 'in') {
    const progress = clamp(wh.t / WH_IN, 0, 1),
      zoom = 1 + 0.18 * progress * progress,
      centerX = CX + wh.wx * S,
      centerY = CY + wh.wy * S;
    setHideEarth(progress > 0.62);
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(0.12 * progress * progress);
    ctx.scale(zoom, zoom);
    ctx.translate(-centerX, -centerY);
    renderScene();
    ctx.restore();
    setHideEarth(false);
    // ya adentro: el mismo cielo a través de la garganta
    if (progress > 0.8) {
      ctx.save();
      ctx.globalAlpha = (progress - 0.8) / 0.2;
      setViewInside(true);
      setHideEarth(true);
      renderScene();
      drawInside(1);
      setViewInside(false);
      setHideEarth(false);
      ctx.restore();
    }
    return;
  }
  // salida
  const progress = clamp(wh.t / WH_OUT, 0, 1);
  renderScene();
  if (progress < 0.3) {
    ctx.save();
    ctx.globalAlpha = 1 - progress / 0.3;
    drawInside(1);
    ctx.restore();
  }
}
/** Dibuja la onda de choque violeta que se expande al salir del agujero de gusano. */
function drawShock() {
  const shock = whShock;
  if (!shock) {
    return;
  }
  const fade = clamp(shock.t / 1.1, 0, 1),
    radius = 300 * shock.t * S;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const gradient = ctx.createRadialGradient(
    shock.cx,
    shock.cy,
    Math.max(0, radius - 40 * S),
    shock.cx,
    shock.cy,
    radius + 40 * S,
  );
  if (gradient && gradient.addColorStop) {
    gradient.addColorStop(0, 'rgba(200,190,255,0)');
    gradient.addColorStop(0.5, 'rgba(200,190,255,' + 0.16 * (1 - fade) + ')');
    gradient.addColorStop(1, 'rgba(200,190,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

export { render };
