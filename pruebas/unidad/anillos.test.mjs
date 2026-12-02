// Prueba de la creación de anillos (game/rings.js) con semilla fija.
// El juego arma los anillos con un generador de azar con semilla (rng), así que, dada la misma
// semilla y el mismo nivel, los anillos deben salir SIEMPRE iguales (mismo tipo, misma velocidad
// de giro, misma cantidad de obstáculos). Esta prueba fija esa "foto" para el Sistema solar.
//
// Es la red de seguridad para la Fase 9 (convertir makeRing en una tabla de tipos): si al
// refactorizar cambia el orden o la cantidad de llamadas al azar, los anillos cambian y esta
// prueba falla. Mismo valor = mismo juego.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { run } from '../../src/js/core/state.js';
import { SEED, initCourses, setRngState } from '../../src/js/game/courses.js';
import { ensureRings } from '../../src/js/game/rings.js';

/** Arma la ventana de anillos de un nivel con la semilla fija y devuelve su firma. */
function firmaDeAnillos(galaxia, nivelDeAnillo) {
  initCourses();
  run.lvl = galaxia;
  run.level = nivelDeAnillo;
  run.rings = new Map();
  setRngState(SEED);
  ensureRings();
  return [...run.rings.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(
      ([nivel, anillo]) =>
        `${nivel}:${anillo.type}:w${anillo.w.toFixed(5)}:obs${anillo.obs.length}`,
    );
}

test('el Sistema solar (galaxia 0) arma siempre los mismos anillos con la semilla fija', () => {
  const esperado = [
    '0:clasico:w0.00000:obs0',
    '1:clasico:w0.48464:obs1',
    '2:clasico:w-0.62251:obs1',
    '3:clasico:w-0.53448:obs1',
    '4:clasico:w-0.66516:obs1',
    '5:clasico:w-0.57187:obs1',
    '6:clasico:w-0.60373:obs1',
    '7:muralla:w-0.54200:obs20',
  ];
  assert.deepEqual(firmaDeAnillos(0, 1), esperado);
});

test('armar los anillos dos veces con la misma semilla da el mismo resultado', () => {
  assert.deepEqual(firmaDeAnillos(0, 1), firmaDeAnillos(0, 1));
});
