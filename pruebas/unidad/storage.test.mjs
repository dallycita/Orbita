// Pruebas del guardado en el navegador (core/storage.js).
// Fijan el comportamiento cuando localStorage funciona Y cuando falla (modo privado, permisos),
// que es el caso que la huella no puede probar. Antes de tocar las lecturas del juego, estas
// pruebas tienen que seguir pasando.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { storageGet, storageSet } from '../../src/js/core/storage.js';

/** localStorage de mentira en memoria, para las pruebas. */
function localStorageEnMemoria() {
  const datos = {};
  return {
    getItem: clave => (clave in datos ? datos[clave] : null),
    setItem: (clave, valor) => {
      datos[clave] = String(valor);
    },
  };
}

/** localStorage que siempre falla, como cuando el navegador no deja usarlo. */
const localStorageQueFalla = {
  getItem() {
    throw new Error('localStorage bloqueado');
  },
  setItem() {
    throw new Error('localStorage bloqueado');
  },
};

test('storageGet devuelve lo guardado cuando la clave existe', () => {
  globalThis.localStorage = localStorageEnMemoria();
  storageSet('orbita_best_v2', '42');
  assert.equal(storageGet('orbita_best_v2', '0'), '42');
});

test('storageGet devuelve el fallback cuando la clave no existe', () => {
  globalThis.localStorage = localStorageEnMemoria();
  assert.equal(storageGet('no_existe', '0'), '0');
});

test('storageGet devuelve el fallback si localStorage falla (modo privado)', () => {
  globalThis.localStorage = localStorageQueFalla;
  assert.equal(storageGet('orbita_best_v2', 'porDefecto'), 'porDefecto');
});

test('storageGet usa null como fallback por defecto', () => {
  globalThis.localStorage = localStorageQueFalla;
  assert.equal(storageGet('lo_que_sea'), null);
});

test('storageSet no rompe el juego si localStorage falla', () => {
  globalThis.localStorage = localStorageQueFalla;
  assert.doesNotThrow(() => storageSet('orbita_estrellas', '100'));
});

test('guardar y leer de vuelta da el mismo valor', () => {
  globalThis.localStorage = localStorageEnMemoria();
  storageSet('orbita_estrellas', '7');
  assert.equal(storageGet('orbita_estrellas', '0'), '7');
});
