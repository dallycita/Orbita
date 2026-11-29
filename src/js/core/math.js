/**
 * Funciones de números compartidas (curvas de suavizado).
 */

/** Suavizado in-out (0→1): acelera hasta la mitad y frena al final. */
const easeIO = x => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

export { easeIO };
