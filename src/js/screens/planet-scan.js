/**
 * Escáner de la pantalla de planetas: el planeta gira, se encoge y aparecen sus datos reales y
 * cómo se siente en el juego. El dibujo del escaneo está en 29-planetas-hd.
 */
import { AC, ROOT } from '../audio/engine.js';

import { settings } from '../core/settings.js';
import { uiOut, uiTone } from '../audio/ui-sounds.js';
import { elPl } from '../core/dom.js';

// scanOn: escaneo activo; scanK: avance de la animación, de 0 a 1; pRot: giro del planeta en
// radianes; scanLineT: avance de la línea de luz; scanApplyAt: cuándo crecen las barras
// (milisegundos de performance.now()).
let scanOn = false;
let scanK = 0;
let pRot = 0;
let scanLineT = 0;
let scanApplyAt = 0;
/**
 * Cómo se siente una característica en el juego: una palabra y su efecto (los números reales
 * van debajo).
 *
 * @param {string} stat Característica: 'size' (tamaño), 'vel' (velocidad) o 'res' (resistencia).
 * @param {number} percent Diferencia con la Tierra, en porcentaje.
 * @returns {string[]} [palabra, efecto].
 */
function statWords(stat, percent) {
  if (stat === 'size') {
    return percent <= -10
      ? ['Pequeño', 'pasa fácil por los huecos']
      : percent >= 10
        ? ['Grande', 'más difícil de esquivar']
        : ['Normal', 'como la Tierra'];
  }
  if (stat === 'vel') {
    return percent <= -10
      ? ['Lento', 'salta flotando']
      : percent >= 5
        ? ['Rápido', 'salta al instante']
        : ['Normal', 'como la Tierra'];
  }
  return percent <= -30
    ? ['Frágil', 'el agujero negro lo alcanza antes']
    : percent <= -8
      ? ['Algo frágil', 'aguanta un poco menos']
      : ['Firme', 'aguanta cerca del agujero negro'];
}
// filas de datos: [clave, título, texto de efecto, dato real del planeta, si el valor es ventaja]
const STAT_ROWS = [
  [
    'size',
    'Tamaño',
    percent =>
      percent <= -10
        ? 'Pequeño: pasa fácil por los huecos'
        : percent >= 10
          ? 'Grande: más difícil de esquivar'
          : 'Como la Tierra',
    planet => 'Diámetro real: ' + planet.d,
    percent => percent < 0,
  ],
  [
    'vel',
    'Velocidad',
    percent =>
      percent <= -10
        ? 'Lento: salta flotando'
        : percent >= 5
          ? 'Rápido: salta al instante'
          : 'Salto normal',
    planet => 'Velocidad en su órbita: ' + planet.v,
    percent => percent > 0,
  ],
  [
    'res',
    'Resistencia',
    percent =>
      percent <= -30
        ? 'Frágil: el agujero negro lo alcanza antes'
        : percent <= -8
          ? 'Algo frágil'
          : 'Firme cerca del agujero negro',
    planet => 'Densidad real: ' + planet.rho,
    percent => percent > 0,
  ],
];
/**
 * Hace crecer las barras de datos desde el centro (la Tierra) cuando el planeta termina de
 * encogerse, y luego muestra el poder.
 */
function applyScanBars() {
  if (!elPl || !elPl.querySelectorAll || !elPl.querySelector) {
    return;
  }
  elPl.querySelectorAll('.sbar i').forEach(bar => {
    const percent = Math.max(-50, Math.min(50, Number(bar.dataset.v)));
    bar.style.width = Math.abs(percent) + '%';
    bar.style.left = (percent >= 0 ? 50 : 50 - Math.abs(percent)) + '%';
  });
  elPl.querySelectorAll('.spips i').forEach(pip => {
    pip.style.opacity = '1';
  });
  const powerCard = elPl.querySelector('.spower');
  if (powerCard) {
    setTimeout(() => powerCard.classList.add('on'), 650);
  }
}
/** Sonido del escáner: un barrido que sube y un arpegio corto. */
function uiScan() {
  if (!AC || settings.muted) {
    return;
  }
  try {
    const now = AC.currentTime,
      out = uiOut();
    const osc = AC.createOscillator(),
      gainNode = AC.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(1300, now + 0.7);
    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.exponentialRampToValueAtTime(0.06, now + 0.35);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
    osc.connect(gainNode);
    gainNode.connect(out);
    osc.start(now);
    osc.stop(now + 0.8);
    [0, 3, 7, 12].forEach((semitone, i) =>
      uiTone(ROOT * 2 * Math.pow(2, semitone / 12), now + 0.75 + i * 0.15, 0.6, 0.035),
    );
  } catch (e) {}
}
/**
 * Empieza o termina el escaneo del planeta.
 *
 * @param {boolean} isScanning Escanear o dejar de escanear.
 */
function setScan(isScanning) {
  scanOn = isScanning;
  scanLineT = 0;
  if (elPl) {
    elPl.classList.toggle('scanning', isScanning);
  }
  if (isScanning) {
    uiScan();
    scanApplyAt = performance.now() + 650;
  }
}

/**
 * Cambia `pRot` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setPRot(value) {
  pRot = value;
  return value;
}

/**
 * Cambia `scanApplyAt` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setScanApplyAt(value) {
  scanApplyAt = value;
  return value;
}

/**
 * Cambia `scanK` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setScanK(value) {
  scanK = value;
  return value;
}

/**
 * Cambia `scanLineT` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setScanLineT(value) {
  scanLineT = value;
  return value;
}

/**
 * Cambia `scanOn` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setScanOn(value) {
  scanOn = value;
  return value;
}

export {
  STAT_ROWS,
  applyScanBars,
  pRot,
  scanApplyAt,
  scanK,
  scanLineT,
  scanOn,
  setScan,
  statWords,
};
