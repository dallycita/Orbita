/**
 * Dibujo de la lente gravitacional: la esfera que curva la luz del fondo alrededor del agujero negro.
 */
import { CX, CY, H, S, W, ctx } from '../core/display.js';
import { GLBG } from './backgrounds/engine.js';
import { viewInside } from '../core/screen.js';
import { bend, bendRad, bendW } from '../game/gravitational-lens.js';

/** Dibuja la esfera del agujero de gusano con el cielo del otro lado dentro y un halo suave. */
function drawBendSphere() {
  if (bend.str < 0.01 || viewInside) {
    return;
  }
  const [worldX, worldY] = bendW(),
    x = CX + worldX * S,
    y = CY + worldY * S,
    radius = bendRad() * S * 0.92,
    skyCanvas = GLBG.canvas && GLBG.canvas();
  ctx.save();
  // la esfera tapa los anillos que pasan detrás: dentro se ve el otro lado (el mismo cielo
  // calculado en la GPU)
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.clip();
  if (skyCanvas && skyCanvas.width > 2) {
    ctx.drawImage(skyCanvas, 0, 0, W, H);
  } else {
    const fillGradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    fillGradient.addColorStop(0, '#e9e4ff');
    fillGradient.addColorStop(0.6, '#5b46c9');
    fillGradient.addColorStop(1, '#0b0820');
    ctx.fillStyle = fillGradient;
    ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  }
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = bend.str * 0.45;
  ctx.strokeStyle = '#eef0ff';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
  const haloGradient = ctx.createRadialGradient(x, y, radius, x, y, radius * 1.9);
  haloGradient.addColorStop(0, 'rgba(200,205,255,' + 0.28 * bend.str + ')');
  haloGradient.addColorStop(1, 'rgba(200,205,255,0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = haloGradient;
  ctx.beginPath();
  ctx.arc(x, y, radius * 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export { drawBendSphere };
