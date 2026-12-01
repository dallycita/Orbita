/**
 * Controles: toques, gestos y teclado. Un toque hace algo distinto según la pantalla (`state`);
 * en partida salta, y deslizar hacia arriba justo después convierte el salto en salto doble.
 */
import {
  BONE,
  R0,
  elPanel,
  hudMode,
  musicStyle,
  refreshChips,
  setHudMode,
  setMusicStyle,
} from '../core/display.js';
import { AC, initAudio } from '../audio/engine.js';
import { startMusic, stopMusic } from '../audio/music-player.js';
import { run, setState, state } from '../core/state.js';
import { chargeMax } from '../game/planets.js';
import {
  effects,
  input,
  outcome,
  setGest,
  setPending,
  setPendingT,
  tutorialState,
} from '../core/run-state.js';
import { pushing } from '../game/beat.js';
import { wh, whTap } from '../game/wormhole.js';
import {
  doubleJump,
  jump,
  sesTries,
  setSesTries,
  showTry,
  start,
  upgradeToDouble,
} from '../game/run.js';
import { startTutorial } from '../game/tutorial.js';
import { pauseGame, pausePress, pzCount, resumeGame } from './pause.js';
import { endIntro } from './intro.js';
import { skipSplash, splashT } from './splash.js';
import { openLevels, setLvIndex, startLevel } from './levels.js';
import { openHome } from './home.js';

import { planetStep } from './planets.js';
import { LEVELS } from '../data/levels.js';
import { showStop, uiGlass } from '../audio/ui-sounds.js';
import {
  HOME_IN,
  homeT,
  paused,
  pendingTut,
  setHomeT,
  setLogoT0,
  setPendingTut,
} from '../core/screen.js';
import { elHome, elLv } from '../core/dom.js';

/**
 * Atiende un toque o la tecla de acción según la pantalla actual: pausa, botones de los paneles,
 * opciones de música y modo, saltar pantallas, empezar la partida o saltar.
 *
 * @param {PointerEvent} [event] Evento del toque; sin evento, viene del teclado.
 */
function handlePress(event) {
  if (paused) {
    pausePress(event);
    return;
  }
  if (event && event.target && event.target.closest && event.target.closest('#quit')) {
    if (event.cancelable) {
      event.preventDefault();
    }
    if (state === 'play') {
      pauseGame();
    } else if (state === 'dead') {
      setState('menu');
      stopMusic(true);
      openLevels();
    }
    return;
  }
  if (state === 'home' && homeT < HOME_IN) {
    setHomeT(HOME_IN + 0.6);
    setLogoT0(homeT - 3);
    showStop(0.3);
    if (elHome) {
      elHome.classList.remove('off');
    }
    return;
  }
  if (state === 'levels' || state === 'home' || state === 'planets' || state === 'missions') {
    return;
  }
  const actionButton =
    event && event.target && event.target.closest ? event.target.closest('[data-act]') : null;
  if (actionButton && (state === 'dead' || state === 'win')) {
    if (event.cancelable) {
      event.preventDefault();
    }
    if (elPanel.classList) {
      elPanel.classList.remove('wscr');
    }
    const action = actionButton.dataset.act;
    if (action === 'levels') {
      openLevels();
    } else if (action === 'lvl1') {
      startLevel(0);
    } else if (action === 'next' && LEVELS[run.lvl + 1]) {
      setLvIndex(run.lvl + 1);
      startLevel(run.lvl + 1);
    } else if (action === 'again' && outcome.canRestart) {
      start();
      setSesTries(sesTries + 1);
      showTry(0);
    }
    return;
  }
  const chip = event && event.target && event.target.closest ? event.target.closest('.chip') : null;
  if (chip && state !== 'play') {
    if (event.cancelable) {
      event.preventDefault();
    }
    initAudio();
    if (AC && AC.state === 'suspended') {
      AC.resume();
    }
    if (chip.dataset.music) {
      setMusicStyle(chip.dataset.music);
      refreshChips();
      try {
        localStorage.setItem('orbita_p1_musica', musicStyle);
      } catch (_) {}
      startMusic(); // Vista previa: se escucha completa mientras se elige.
    } else {
      setHudMode(chip.dataset.mode);
      refreshChips();
      try {
        localStorage.setItem('orbita_p1_modo', hudMode);
      } catch (_) {}
    }
    return;
  }
  if (event && event.cancelable) {
    event.preventDefault();
  }
  initAudio();
  if (AC && AC.state === 'suspended') {
    AC.resume();
  }
  if (state === 'pretitle') {
    openHome(true);
    return;
  }
  if (state === 'splash') {
    if (splashT > 0.8) {
      skipSplash();
    }
    return;
  }
  if (state === 'intro') {
    endIntro(true);
    return;
  }
  if (state === 'menu') {
    if (pendingTut) {
      setPendingTut(false);
      startTutorial();
    } else {
      start();
      showTry(0);
    }
    return;
  }
  if (state === 'win' && tutorialState.tutorial) {
    return;
  }
  if (state === 'win') {
    return;
  }
  if (state === 'dead') {
    if (outcome.canRestart) {
      start();
    }
    return;
  }
  if (state === 'play' && wh) {
    whTap();
    return;
  }
  if (state === 'play' && !run.jumping && !pushing) {
    jump();
    if (event && event.pointerId !== undefined) {
      setGest({ id: event.pointerId, y: event.clientY });
      if (run.charge >= chargeMax()) {
        setPending(true);
        setPendingT(0);
      } // Espera un instante por si es un deslizamiento hacia arriba (salto doble).
    }
  }
}
/** Fin del gesto táctil: si el dedo que termina es el del gesto activo, lo cierra. */
const endGesture = event => {
  if (input.gest && event.pointerId === input.gest.id) {
    setGest(null);
    setPending(false);
  }
};
/**
 * Tecla del poder (D o Mayúsculas): funciona antes de saltar y también en pleno salto; si no
 * está cargado, avisa cuántos Perfectos faltan.
 */
function powerKey() {
  if (state !== 'play' || wh) {
    return;
  }
  if (run.charge < chargeMax()) {
    const missingPerfects = chargeMax() - run.charge;
    if (!effects.texts.some(floatingText => floatingText.key === 'faltan')) {
      effects.texts.push({
        txt:
          'Te ' +
          (missingPerfects === 1 ? 'falta 1 Perfecto' : 'faltan ' + missingPerfects + ' Perfectos'),
        x: 0,
        y: -R0 - 30,
        life: 1,
        size: 13,
        col: BONE,
        center: true,
        key: 'faltan',
      });
    }
    return;
  }
  if (run.jumping) {
    upgradeToDouble();
  } else {
    doubleJump();
  }
}

/** Lo que este módulo hace al cargar el juego; main.js lo llama en orden. */
export function initControls() {
  // Deslizar más de 22 píxeles hacia arriba durante el toque mejora el salto a salto doble.
  window.addEventListener('pointermove', event => {
    if (!input.gest || event.pointerId !== input.gest.id) {
      return;
    }
    if (input.gest.y - event.clientY > 22) {
      setGest(null);
      if (input.pending) {
        upgradeToDouble();
      }
      setPending(false);
    }
  });
  window.addEventListener('pointerup', endGesture);
  window.addEventListener('pointercancel', endGesture);
  window.addEventListener('pointerdown', handlePress, { passive: false });
  // Teclado: Escape o P pausan; Espacio, Enter y flecha arriba actúan como un toque; las flechas
  // laterales recorren planetas y niveles.
  window.addEventListener('keydown', event => {
    if (event.code === 'Escape' || event.code === 'KeyP') {
      if (paused) {
        if (!pzCount) {
          resumeGame();
        }
      } else if (state === 'play') {
        pauseGame();
      }
      return;
    }
    if (paused) {
      if ((event.code === 'Space' || event.code === 'Enter') && !pzCount) {
        event.preventDefault();
        resumeGame();
      }
      return;
    }
    if (event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'Enter') {
      event.preventDefault();
      if (!event.repeat) {
        handlePress();
      }
    } else if (state === 'planets' && (event.code === 'ArrowRight' || event.code === 'ArrowLeft')) {
      uiGlass(event.code === 'ArrowRight' ? 1 : -1);
      planetStep(event.code === 'ArrowRight' ? 1 : -1);
    } else if (state === 'levels' && (event.code === 'ArrowRight' || event.code === 'ArrowLeft')) {
      const arrowButton =
        elLv &&
        elLv.querySelector &&
        elLv.querySelector(event.code === 'ArrowRight' ? '.arrow.r' : '.arrow.l');
      if (arrowButton && arrowButton.click) {
        arrowButton.click();
      }
    } else if (
      (event.code === 'KeyD' || event.code === 'ShiftLeft' || event.code === 'ShiftRight') &&
      !event.repeat
    ) {
      event.preventDefault();
      powerKey();
    }
  });
}
