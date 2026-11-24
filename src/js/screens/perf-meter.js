/**
 * Medidor de rendimiento para pruebas: se enciende en Ajustes o con ?medir en el enlace; apagado
 * no hace nada. Muestra cuadros por segundo, ms entre cuadros (mediana y peor 5 %), cuánto tarda
 * el código (lógica y dibujo) y los tirones (cuadros de más de 25 ms) de los últimos 10 s.
 * Si los ms entre cuadros son altos pero el código tarda poco, el límite es la tarjeta gráfica.
 */
import { effects } from '../core/run-state.js';

let MEDIR = false;
let medEl = null;
let medPrev = 0;
let medMid = 0;
let lastDisplayTime = 0;
// Últimos 120 cuadros: tiempo entre cuadros, tiempo de código y tiempo de lógica (en ms); y
// momentos de los tirones de los últimos 10 s.
const frameIntervals = [];
const codeTimes = [];
const updateTimes = [];
const jankTimes = [];
/**
 * Registra un cuadro al final del bucle principal y, cada 0,5 s, actualiza el recuadro del
 * medidor. `medMid` lo marca el bucle al terminar la lógica, para separar lógica y dibujo.
 *
 * @param {number} now Momento del cuadro que da requestAnimationFrame, en ms.
 * @param {number} t0 Momento en que empezó el código del cuadro (performance.now()), en ms.
 */
function medFrame(now, t0) {
  const codeEndTime = performance.now();
  if (medPrev) {
    frameIntervals.push(now - medPrev);
    if (now - medPrev > 25) {
      jankTimes.push(now);
    }
  }
  medPrev = now;
  codeTimes.push(codeEndTime - t0);
  updateTimes.push(medMid ? medMid - t0 : -1);
  medMid = 0;
  while (frameIntervals.length > 120) {
    frameIntervals.shift();
  }
  while (codeTimes.length > 120) {
    codeTimes.shift();
    updateTimes.shift();
  }
  while (jankTimes.length && now - jankTimes[0] > 10000) {
    jankTimes.shift();
  }
  if (now - lastDisplayTime < 500) {
    return;
  }
  lastDisplayTime = now;
  if (!medEl) {
    medEl = document.createElement('div');
    medEl.id = 'medidor';
    medEl.setAttribute('aria-hidden', 'true');
    medEl.style.cssText =
      'position:fixed;left:10px;bottom:10px;z-index:50;pointer-events:none;padding:8px 10px;border-radius:10px;background:rgba(5,7,13,.78);border:1px solid rgba(236,230,216,.18);font:400 10px/1.55 "Space Mono",ui-monospace,monospace;color:#ece6d8;white-space:pre;letter-spacing:.02em';
    document.body.appendChild(medEl);
  }
  const sortedCopy = values => [...values].sort((x, y) => x - y),
    percentile = (sorted, fraction) =>
      sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(fraction * sorted.length))] : 0;
  const sortedIntervals = sortedCopy(frameIntervals),
    sortedCodeTimes = sortedCopy(codeTimes),
    validUpdateTimes = updateTimes.filter(x => x >= 0),
    medianInterval = percentile(sortedIntervals, 0.5),
    fps = medianInterval ? 1000 / medianInterval : 0;
  const medianUpdateTime = validUpdateTimes.length
      ? percentile(sortedCopy(validUpdateTimes), 0.5)
      : -1,
    medianCodeTime = percentile(sortedCodeTimes, 0.5);
  const fpsColor = fps >= 55 ? '#8ff0c0' : fps >= 40 ? '#ffd36b' : '#ff7a6b';
  medEl.innerHTML =
    '<b style="color:' +
    fpsColor +
    ';font-weight:400">FPS ' +
    fps.toFixed(0).padStart(3) +
    '</b>   cuadro ' +
    medianInterval.toFixed(1) +
    ' ms (peor ' +
    percentile(sortedIntervals, 0.95).toFixed(1) +
    ')\n' +
    'código ' +
    medianCodeTime.toFixed(1) +
    ' ms' +
    (medianUpdateTime >= 0
      ? ' (lógica ' +
        medianUpdateTime.toFixed(1) +
        ' · dibujo ' +
        (medianCodeTime - medianUpdateTime).toFixed(1) +
        ')'
      : '') +
    '\n' +
    'tirones ' +
    jankTimes.length +
    ' en 10 s   partículas ' +
    effects.particles.length;
}

/** Lo que este módulo hace al cargar el juego; main.js lo llama en orden. */
export function initPerfMeter() {
  try {
    MEDIR =
      localStorage.getItem('orbita_medidor') === '1' ||
      /[?&#]medir\b/.test(location.search + location.hash);
  } catch (e) {}
}

/**
 * Cambia `MEDIR` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setMEDIR(value) {
  MEDIR = value;
  return value;
}

/**
 * Cambia `medEl` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setMedEl(value) {
  medEl = value;
  return value;
}

/**
 * Cambia `medMid` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setMedMid(value) {
  medMid = value;
  return value;
}

/**
 * Cambia `medPrev` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setMedPrev(value) {
  medPrev = value;
  return value;
}

export { MEDIR, medEl, medFrame, medMid, medPrev };
