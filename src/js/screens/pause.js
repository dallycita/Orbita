/**
 * Pausa: congela el juego y suspende el audio (la música sigue justo donde quedó, al ritmo).
 * Se ve como la pantalla de "Escapaste", con controles de volumen; al seguir hay una cuenta
 * 3·2·1 para no volver de golpe. Sus sonidos usan otro contexto de audio (`pzAC`), porque `AC`
 * está suspendido mientras dura la pausa.
 */
import { buzz, elPanel, reduceMotion } from '../core/display.js';
import { AC, applyVolumes, saveVolumes } from '../audio/engine.js';
import { stopMusic } from '../audio/music-player.js';
import { bestOf, run, setState, state } from '../core/state.js';
import { curGoal, setGest, setPending, tutorialState } from '../core/run-state.js';

import { sesTries, setSesTries, showTry, start } from '../game/run.js';
import { openLevels } from './levels.js';

import { COIN_RINGS, LEVELS } from '../data/levels.js';
import { setVolMus, setVolSfx, settings } from '../core/settings.js';
import { lvStarsGot } from '../game/progress.js';
import { paused, setPaused } from '../core/screen.js';
import { setLast } from '../core/clock.js';
import { pzSnd, pzTick } from '../audio/pause-sounds.js';

let pzCount = null;
let savedPanelClass = '';
let volumeDrag = null;
const PAUSE_ICONS = {
  re: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.05-4.95" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M19 4.5v4h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  lv: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="2.6" fill="currentColor"/><circle cx="12" cy="12" r="6.2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="9.6" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".55"/></svg>',
  go: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>',
  mus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>',
  sfx: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
};
const STAR_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>';
/**
 * HTML de una fila de volumen (ícono para silenciar, nombre, barra deslizable y valor).
 *
 * @param {string} channel Canal: 'mus' (música) o 'sfx' (efectos).
 * @param {string} icon Ícono SVG.
 * @param {string} label Nombre visible.
 * @param {number} volume Volumen, de 0 a 100.
 * @returns {string} HTML de la fila.
 */
function buildVolumeRowHTML(channel, icon, label, volume) {
  return (
    '<div class="pz-vol' +
    (channel === 'sfx' ? ' fx' : '') +
    (volume <= 0 ? ' zero' : '') +
    '" data-vol="' +
    channel +
    '"><button type="button" class="ico" data-pz="mute-' +
    channel +
    '" aria-label="' +
    label +
    ': silenciar o activar">' +
    icon +
    '</button><span class="lb">' +
    label +
    '</span>' +
    '<span class="line" style="--v:' +
    volume +
    '%" role="slider" aria-label="Volumen de ' +
    label +
    '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
    Math.round(volume) +
    '"><i></i><b></b></span><span class="val">' +
    Math.round(volume) +
    '</span></div>'
  );
}
/**
 * Pausa la partida en curso y muestra el panel con el avance del nivel, las estrellas y los
 * botones. No hace nada si ya está en pausa o no se está jugando.
 */
function pauseGame() {
  if (paused || state !== 'play') {
    return;
  }
  setPaused(true);
  setGest(null);
  setPending(false);
  try {
    if (AC && AC.state === 'running') {
      AC.suspend();
    }
  } catch (e) {}
  buzz(12);
  pzSnd('open');
  const goal = curGoal(),
    currentRing = Math.min(run.level, goal),
    bestRing = tutorialState.tutorial ? 0 : Math.min(bestOf(run.lvl), goal),
    levelInfo = LEVELS[run.lvl] || LEVELS[0];
  const coinRings = !tutorialState.tutorial && COIN_RINGS[run.lvl] ? [...COIN_RINGS[run.lvl]] : [],
    collectedRings = new Set(lvStarsGot(run.lvl));
  for (const [ringLevel, ring] of run.rings) {
    if (ring.coin && ring.coin.got) {
      collectedRings.add(ringLevel);
    }
  }
  const starCount = coinRings.filter(ringLevel => collectedRings.has(ringLevel)).length;
  savedPanelClass = elPanel.className;
  elPanel.className = 'wscr pzp';
  elPanel.innerHTML =
    '<div class="title wtit">Pausa</div><div class="wtries">' +
    (tutorialState.tutorial ? 'Tutorial' : levelInfo.name) +
    ' · anillo ' +
    currentRing +
    ' de ' +
    goal +
    '</div>' +
    '<div class="pz-trip" style="--p:' +
    ((currentRing / goal) * 100).toFixed(1) +
    '%;--r:' +
    ((bestRing / goal) * 100).toFixed(1) +
    '%"><span class="bh"></span><span class="line"><i></i>' +
    (bestRing > 0 && bestRing < goal ? '<u class="rec"></u>' : '') +
    '<b class="me"></b></span><span class="exit"></span></div>' +
    (coinRings.length
      ? '<div class="wstars" aria-label="Estrellas: ' +
        starCount +
        ' de ' +
        coinRings.length +
        '">' +
        coinRings
          .map(
            (ringLevel, i) =>
              '<span class="' +
              (collectedRings.has(ringLevel) ? 'on' : '') +
              '" style="animation-delay:' +
              (0.3 + i * 0.07).toFixed(2) +
              's">' +
              STAR_ICON +
              '</span>',
          )
          .join('') +
        '</div>'
      : '') +
    '<div class="wact"><button type="button" class="wico" data-pz="again" aria-label="Reintentar">' +
    PAUSE_ICONS.re +
    '</button><button type="button" class="wgo" data-pz="go" aria-label="Seguir">' +
    PAUSE_ICONS.go +
    '</button><button type="button" class="wico" data-pz="levels" aria-label="Niveles">' +
    PAUSE_ICONS.lv +
    '</button></div>' +
    '<div class="pz-sl">' +
    buildVolumeRowHTML('mus', PAUSE_ICONS.mus, 'Música', settings.volMus) +
    buildVolumeRowHTML('sfx', PAUSE_ICONS.sfx, 'SFX', settings.volSfx) +
    '</div>';
  if (document.body && document.body.classList) {
    document.body.classList.add('paused');
  }
}
/**
 * Quita el panel de pausa y devuelve al panel las clases que tenía antes.
 */
function closePausePanel() {
  elPanel.className = savedPanelClass || 'hide';
  elPanel.innerHTML = '';
  if (document.body && document.body.classList) {
    document.body.classList.remove('paused');
  }
}
let lastVolumeStep = {};
/**
 * Sale de la pausa con una cuenta 3·2·1 (solo 1 con movimiento reducido) y luego reanuda el
 * juego y el audio. Reinicia `last` para que el tiempo en pausa no cuente como un cuadro largo.
 */
function resumeGame() {
  if (!paused || pzCount || !document.body.classList.contains('paused')) {
    return;
  }
  closePausePanel();
  let countdownEl = document.getElementById('pzcount');
  if (!countdownEl) {
    countdownEl = document.createElement('div');
    countdownEl.id = 'pzcount';
    countdownEl.setAttribute('aria-live', 'polite');
    document.body.appendChild(countdownEl);
  }
  const isQuick = reduceMotion;
  let count = isQuick ? 1 : 3;
  const showCount = () => {
    countdownEl.innerHTML = '<i></i><b>' + count + '</b>' + (count === 3 ? '<u>Prepárate</u>' : '');
    pzTick(count);
    buzz(8);
  };
  showCount();
  pzCount = setInterval(() => {
    count--;
    if (count > 0) {
      showCount();
      return;
    }
    clearInterval(pzCount);
    pzCount = null;
    countdownEl.innerHTML = '';
    pzSnd('launch');
    setPaused(false);
    setLast(performance.now());
    try {
      if (AC && AC.state === 'suspended') {
        AC.resume();
      }
    } catch (e) {}
  }, 620);
}
/**
 * Sale de la pausa sin cuenta, para reintentar o ir a los niveles.
 */
function leavePause() {
  if (pzCount) {
    clearInterval(pzCount);
    pzCount = null;
    const countdownEl = document.getElementById('pzcount');
    if (countdownEl) {
      countdownEl.innerHTML = '';
    }
  }
  closePausePanel();
  setPaused(false);
  setLast(performance.now());
  try {
    if (AC && AC.state === 'suspended') {
      AC.resume();
    }
  } catch (e) {}
}
/**
 * Cambia un volumen, actualiza su fila y lo guarda. Al arrastrar, suena una nota cada 10.
 *
 * @param {string} channel Canal: 'mus' o 'sfx'.
 * @param {number} volume Volumen, de 0 a 100 (se recorta a ese rango).
 * @param {Element} [row] Fila de volumen a actualizar.
 */
function setChannelVolume(channel, volume, row) {
  volume = Math.max(0, Math.min(100, Math.round(volume)));
  {
    const volumeStep = Math.round(volume / 10);
    if (volumeDrag && lastVolumeStep[channel] !== volumeStep) {
      lastVolumeStep[channel] = volumeStep;
      pzSnd('slide', volume);
    }
  }
  if (channel === 'mus') {
    setVolMus(volume);
  } else {
    setVolSfx(volume);
  }
  if (row) {
    const slider = row.querySelector('.line'),
      valueEl = row.querySelector('.val');
    if (slider) {
      slider.style.setProperty('--v', volume + '%');
      slider.setAttribute('aria-valuenow', String(volume));
    }
    if (valueEl) {
      valueEl.textContent = String(volume);
    }
    row.classList.toggle('zero', volume <= 0);
  }
  applyVolumes();
  saveVolumes();
}
// Volumen de cada canal antes de silenciarlo, para restaurarlo.
const volumeBeforeMute = { mus: 100, sfx: 100 };
/**
 * Atiende un toque en el panel de pausa: botones (seguir, reintentar, niveles, silenciar) o
 * el inicio del arrastre de una barra de volumen.
 *
 * @param {PointerEvent} e Evento del toque.
 */
function pausePress(e) {
  if (pzCount) {
    return;
  }
  const target = e && e.target && e.target.closest ? e.target : null;
  if (!target) {
    return;
  }
  const button = target.closest('[data-pz]'),
    row = target.closest('.pz-vol');
  if (e.cancelable) {
    e.preventDefault();
  }
  if (button) {
    const action = button.dataset.pz;
    if (action === 'go') {
      pzSnd('go');
      setTimeout(resumeGame, 140);
    } else if (action === 'again') {
      pzSnd('again');
      leavePause();
      start();
      setSesTries(sesTries + 1);
      showTry(0);
    } else if (action === 'levels') {
      pzSnd('levels');
      leavePause();
      setState('menu');
      stopMusic(true);
      openLevels();
    } else if (action === 'mute-mus' || action === 'mute-sfx') {
      const channel = action.slice(5),
        currentVolume = channel === 'mus' ? settings.volMus : settings.volSfx;
      if (currentVolume > 0) {
        volumeBeforeMute[channel] = currentVolume;
        pzSnd('mute');
        setChannelVolume(channel, 0, row);
      } else {
        setChannelVolume(channel, volumeBeforeMute[channel] || 80, row);
        pzSnd('unmute');
      }
      buzz(6);
    }
    return;
  }
  if (row && target.closest('.line')) {
    const slider = row.querySelector('.line'),
      rect = slider.getBoundingClientRect();
    volumeDrag = { k: row.dataset.vol, row, x0: rect.left, w: rect.width, id: e.pointerId };
    row.classList.add('drag');
    setChannelVolume(volumeDrag.k, ((e.clientX - rect.left) / rect.width) * 100, row);
  }
}
/** Fin del arrastre de volumen: suelta la fila y da una vibración corta. */
const endVolumeDrag = () => {
  if (volumeDrag) {
    volumeDrag.row.classList.remove('drag');
    lastVolumeStep[volumeDrag.k] = null;
    volumeDrag = null;
    buzz(6);
  }
};

/** Lo que este módulo hace al cargar el juego; main.js lo llama en orden. */
export function initPause() {
  window.addEventListener('pointermove', e => {
    if (
      !volumeDrag ||
      (e.pointerId !== undefined && volumeDrag.id !== undefined && e.pointerId !== volumeDrag.id)
    ) {
      return;
    }
    setChannelVolume(
      volumeDrag.k,
      ((e.clientX - volumeDrag.x0) / volumeDrag.w) * 100,
      volumeDrag.row,
    );
  });
  window.addEventListener('pointerup', endVolumeDrag);
  window.addEventListener('pointercancel', endVolumeDrag);
  // Si se sale de la app o llega una llamada, el juego se pausa solo.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'play' && !paused) {
      pauseGame();
    }
  });
}

export { pauseGame, pausePress, pzCount, resumeGame };
