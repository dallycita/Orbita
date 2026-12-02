// Prueba de los poderes (game/powers.js): al activar cada poder, fija el estado que debe dejar
// (duración del escudo, de la predicción, del eclipse, etc.). Es la red de seguridad para la
// Fase 9 (poderes como objetos): si al reorganizarlos cambia lo que hace alguno, la prueba falla.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { run } from '../../src/js/core/state.js';
import { setCurPlanet } from '../../src/js/game/planets.js';
import {
  burnT,
  eclipseT,
  ghostT,
  periLeft,
  predT,
  shieldT,
  usePower,
} from '../../src/js/game/powers.js';

/** Deja la partida en un estado mínimo para activar un poder. */
function prepararPartida({ galaxia = 0, nivel = 5 } = {}) {
  run.lvl = galaxia;
  run.level = nivel;
  run.charge = 3;
  run.pAng = 0;
  run.pLevel = nivel;
  run.rings = new Map();
}

test('Saturno deja el escudo activo 1.5 s', () => {
  prepararPartida();
  setCurPlanet('saturno');
  usePower(false);
  assert.equal(shieldT, 1.5);
});

test('Neptuno deja la predicción 3 s', () => {
  prepararPartida();
  setCurPlanet('neptuno');
  usePower(false);
  assert.equal(predT, 3);
});

test('Luna deja la cámara lenta (eclipse) 2.5 s', () => {
  prepararPartida();
  setCurPlanet('luna');
  usePower(false);
  assert.equal(eclipseT, 2.5);
});

test('Sol deja el modo arder 1.5 s', () => {
  prepararPartida();
  setCurPlanet('sol');
  usePower(false);
  assert.equal(burnT, 1.5);
});

test('Mercurio regala 2 saltos instantáneos al toque', () => {
  prepararPartida();
  setCurPlanet('mercurio');
  usePower(false);
  assert.equal(periLeft, 2);
});

test('Mercurio a mitad de salto da invulnerabilidad breve (0.15 s)', () => {
  prepararPartida();
  setCurPlanet('mercurio');
  usePower(true);
  assert.equal(ghostT, 0.15);
});

test('Urano congela el anillo de arriba 3 s y el siguiente 3.6 s', () => {
  prepararPartida();
  run.rings.set(run.level + 1, { obs: [] });
  run.rings.set(run.level + 2, { obs: [] });
  setCurPlanet('urano');
  usePower(false);
  assert.equal(run.rings.get(run.level + 1).frozenT, 3);
  assert.equal(run.rings.get(run.level + 2).frozenT, 3.6);
});
