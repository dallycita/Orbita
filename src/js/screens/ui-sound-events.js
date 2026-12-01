/**
 * Sonidos de la interfaz (cristal y eco, en la tonalidad del juego) y de la absorción de la
 * presentación, incluidos dos inspirados en datos reales: la sonificación de la NASA del agujero
 * negro de Perseo y el chirrido de ondas gravitacionales de LIGO.
 * Los clics y el paso del puntero sobre botones se escuchan en toda la página desde aquí.
 */

import { uiClick, uiGlass, uiHover } from '../audio/ui-sounds.js';
import { paused } from '../core/screen.js';
import { pzSnd } from '../audio/pause-sounds.js';

let lastHoveredButton = null;

/** Lo que este módulo hace al cargar el juego; main.js lo llama en orden. */
export function initUiSounds() {
  window.addEventListener('pointerover', event => {
    if (event.pointerType && event.pointerType !== 'mouse') {
      return;
    }
    const button = event.target && event.target.closest ? event.target.closest('button') : null;
    if (button && !button.disabled && button !== lastHoveredButton) {
      lastHoveredButton = button;
      if (paused) {
        pzSnd('hover');
      } else {
        uiHover();
      }
    }
    if (!button) {
      lastHoveredButton = null;
    }
  });
  window.addEventListener(
    'click',
    event => {
      const button = event.target && event.target.closest ? event.target.closest('button') : null;
      if (!button || button.disabled) {
        return;
      }
      if (button.id === 'quit' || paused || (button.closest && button.closest('.pzp'))) {
        return;
      } // La pausa tiene sus propios sonidos.
      if (button.classList.contains('glass') || button.classList.contains('arrow')) {
        uiGlass(button.classList.contains('l') ? -1 : 1);
        return;
      }
      if (button.classList.contains('scanbtn')) {
        return;
      }
      uiClick(
        button.classList.contains('bigplay') || button.classList.contains('play') ? 'play' : 'soft',
      );
    },
    true,
  );
}
