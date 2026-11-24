/**
 * Ícono de las tres lunas de las misiones (una por misión del día), en SVG.
 */
import { MIS, misDef, misLoad } from '../game/missions.js';

/**
 * Arma el ícono de Misiones del inicio: una constelación de tres estrellas (una por misión del
 * día) dentro de un arco de progreso. Cada misión cumplida enciende una estrella y llena un
 * tercio del arco; con las tres, la constelación se une y el círculo se cierra.
 *
 * @returns {string} Contenido SVG (sin la etiqueta `<svg>`), en un cuadro de 100 × 100.
 */
function misMoons() {
  misLoad();
  const doneCount = Math.min(
    3,
    MIS.daily.filter(mission => mission.c || mission.p >= (misDef(mission.id) || { n: 1 }).n)
      .length,
  );
  const starPoints = [
      [25, 68],
      [50, 32],
      [75, 68],
    ],
    starPath = (x, y, r) =>
      'M' +
      x +
      ' ' +
      (y - r) +
      ' L' +
      (x + r * 0.26) +
      ' ' +
      (y - r * 0.26) +
      ' L' +
      (x + r) +
      ' ' +
      y +
      ' L' +
      (x + r * 0.26) +
      ' ' +
      (y + r * 0.26) +
      ' L' +
      x +
      ' ' +
      (y + r) +
      ' L' +
      (x - r * 0.26) +
      ' ' +
      (y + r * 0.26) +
      ' L' +
      (x - r) +
      ' ' +
      y +
      ' L' +
      (x - r * 0.26) +
      ' ' +
      (y - r * 0.26) +
      'Z';
  let svg =
    '<circle cx="50" cy="50" r="45" fill="none" stroke="#ece6d8" stroke-opacity=".2" stroke-width="5"/>';
  if (doneCount === 3) {
    svg +=
      '<circle class="lit" cx="50" cy="50" r="45" fill="none" stroke="#ff8a3d" stroke-width="6"/>';
  } else if (doneCount > 0) {
    const endAngle = -Math.PI / 2 + (Math.PI * 2 * doneCount) / 3;
    svg +=
      '<path class="lit" d="M50 5 A45 45 0 ' +
      (doneCount > 1 ? 1 : 0) +
      ' 1 ' +
      (50 + 45 * Math.cos(endAngle)).toFixed(1) +
      ' ' +
      (50 + 45 * Math.sin(endAngle)).toFixed(1) +
      '" fill="none" stroke="#ff8a3d" stroke-width="6" stroke-linecap="round"/>';
  }
  for (let i = 0; i < 2; i++) {
    const [ax, ay] = starPoints[i],
      [bx, by] = starPoints[i + 1],
      segmentLength = Math.hypot(bx - ax, by - ay),
      ux = (bx - ax) / segmentLength,
      uy = (by - ay) / segmentLength,
      gap = 15; // la línea se detiene antes de cada estrella, como en un mapa del cielo
    svg +=
      '<line x1="' +
      (ax + ux * gap).toFixed(1) +
      '" y1="' +
      (ay + uy * gap).toFixed(1) +
      '" x2="' +
      (bx - ux * gap).toFixed(1) +
      '" y2="' +
      (by - uy * gap).toFixed(1) +
      '" stroke="' +
      (doneCount === 3 ? '#ff8a3d' : '#8fd0ff') +
      '" stroke-opacity="' +
      (doneCount === 3 ? 0.85 : 0.6) +
      '" stroke-width="2.6" stroke-linecap="round"' +
      (doneCount === 3 ? '' : ' stroke-dasharray="4 5"') +
      '/>';
  }
  starPoints.forEach(([x, y], i) => {
    svg +=
      i < doneCount
        ? '<path class="lit" d="' + starPath(x, y, 11) + '" fill="#ff8a3d"/>'
        : '<path d="' +
          starPath(x, y, 10.5) +
          '" fill="none" stroke="#ece6d8" stroke-width="3.2" stroke-linejoin="round"/>';
  });
  return svg;
}

export { misMoons };
