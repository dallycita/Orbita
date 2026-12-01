/**
 * Guardado del jugador en el navegador (localStorage), con las mismas claves de siempre.
 * Envuelve el acceso en try/catch: si el navegador no deja (modo privado, permisos), guardar no
 * hace nada y leer devuelve el valor de respaldo, en vez de romper el juego.
 */

/**
 * Lee una clave de localStorage.
 *
 * @param {string} key Clave guardada.
 * @param {string|null} [fallback] Valor si la clave no existe o si el navegador no deja leer.
 * @returns {string|null} El valor guardado, o `fallback`.
 */
export function storageGet(key, fallback = null) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value;
  } catch (error) {
    return fallback;
  }
}

/**
 * Guarda una clave en localStorage. Si el navegador no deja, no hace nada.
 *
 * @param {string} key Clave guardada.
 * @param {string} value Valor ya convertido a texto.
 */
export function storageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (error) {}
}
