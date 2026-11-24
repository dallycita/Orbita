/**
 * Progreso del jugador fuera de las partidas: estrellas recogidas por nivel y saltos dobles hechos.
 */

/**
 * Lee las estrellas ganadas en un nivel.
 *
 * @param {number} levelIndex Índice del nivel en LEVELS.
 * @returns {number[]} Las estrellas conseguidas (lista vacía si no hay o no hay localStorage).
 */
function lvStarsGot(levelIndex) {
  try {
    const starsByLevel = JSON.parse(localStorage.getItem('orbita_lvstars') || '{}');
    return Array.isArray(starsByLevel[levelIndex]) ? starsByLevel[levelIndex] : [];
  } catch (e) {
    return [];
  }
}

// Antes de jugar solo se muestra dónde estás y "toca para escapar"; la ayuda con íconos se muestra
// hasta que se domina el salto doble (cuenta guardada en `orbita_p1_dobles`).
let doblesHechos = 0;

/**
 * Cambia `doblesHechos` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
function setDoblesHechos(value) {
  doblesHechos = value;
  return value;
}

export { doblesHechos, lvStarsGot, setDoblesHechos };
