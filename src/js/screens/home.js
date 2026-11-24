/**
 * Pantalla de inicio, como en Geometry Dash: se queda hasta que el jugador elige (jugar, planetas,
 * misiones, historia o ajustes).
 */
import { elHud, elPanel } from '../core/display.js';
import { AC, applyMute, initAudio } from '../audio/engine.js';
import { stopMusic } from '../audio/music-player.js';
import { setState } from '../core/state.js';
import { allPlanets, setAllPlanets } from '../game/planets.js';
import { setTutorial } from '../core/run-state.js';
import { setup } from '../game/run.js';
import { startIntro } from './intro.js';
import { openLevels, resetProgress } from './levels.js';
import {
  HOME_BIG,
  setHsBoost,
  setHsEvents,
  setHsFlare,
  setHsJet,
  setHsRipple,
  setHsShake,
} from './home-animation.js';

import { openPlanets } from './planets.js';
import { openMissions } from './missions.js';
import { MEDIR, medEl, setMEDIR, setMedEl, setMedPrev } from './perf-meter.js';
import { PLANET_SVG } from '../data/planets.js';
import { loadMute, setMuted, settings } from '../core/settings.js';
import { homeAmbience, introDrone, showStart, showStop } from '../audio/ui-sounds.js';
import {
  HOME_IN,
  homeT,
  registerScreen,
  setHomeT,
  setLogoT0,
  setPendingTut,
  setStoryReturn,
  setTutAfterStory,
  storySeen,
} from '../core/screen.js';
import { elHome, elLv, setElHome } from '../core/dom.js';
import { misReady } from '../game/missions.js';
import { misMoons } from '../render/mission-icons.js';
import { on } from '../core/events.js';

// a dónde volver después de ver la historia desde un menú
/**
 * Si hay un planeta recién desbloqueado que el jugador aún no vio.
 *
 * @returns {boolean} Verdadero si hay que marcar el botón de planetas.
 */
function hasNewPlanet() {
  try {
    return localStorage.getItem('orbita_pl_nuevo') === '1';
  } catch (error) {
    return false;
  }
}
/** Arma los botones de la pantalla de inicio y su hoja de ajustes. */
function renderHome() {
  if (!elHome) {
    return;
  }
  elHome.innerHTML =
    '<div class="playrow"><button type="button" class="plan' +
    (hasNewPlanet() ? ' new' : '') +
    '" data-h="planets" aria-label="Elegir planeta"><span class="orb"></span><svg viewBox="0 0 100 100" aria-hidden="true">' +
    PLANET_SVG.saturno +
    '</svg><span class="plabel">PLANETAS</span></button>' +
    '<button type="button" class="bigplay" data-h="play" aria-label="Jugar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" fill="#fff"/></svg></button><button type="button" class="plan mis' +
    (misReady() ? ' new' : '') +
    '" data-h="missions" aria-label="Misiones"><svg viewBox="0 0 100 100" aria-hidden="true">' +
    misMoons() +
    '</svg><span class="plabel">MISIONES</span></button></div>' +
    '<div class="playlbl">JUGAR</div>' +
    '<div class="row"><button type="button" class="sm" data-h="story">Historia</button><button type="button" class="sm" data-h="cfg">Ajustes</button></div>' +
    '<div class="sheet" role="dialog" aria-label="Ajustes"><h3>Ajustes</h3>' +
    '<button type="button" class="opt" data-h="snd"><span>Sonido</span><b>' +
    (settings.muted ? 'Apagado' : 'Encendido') +
    '</b></button>' +
    '<button type="button" class="opt" data-h="allp"><span>Todos los planetas (pruebas)</span><b>' +
    (allPlanets ? 'Sí' : 'No') +
    '</b></button>' +
    '<button type="button" class="opt" data-h="medir"><span>Medidor de rendimiento (pruebas)</span><b>' +
    (MEDIR ? 'Sí' : 'No') +
    '</b></button>' +
    '<button type="button" class="opt danger" data-h="reset"><span>Borrar progreso</span><b>Empezar de cero</b></button>' +
    '<button type="button" class="opt" data-h="close" style="justify-content:center"><span>Cerrar</span></button></div>';
  if (!elHome.querySelectorAll) {
    return;
  }
  elHome
    .querySelectorAll('[data-h]')
    .forEach(button =>
      button.addEventListener('click', () => homeAction(button.dataset.h, button)),
    );
}
/**
 * Atiende un botón de la pantalla de inicio.
 *
 * @param {string} action Acción del botón (su `data-h`): play, story, cfg, planets, snd, reset...
 * @param {HTMLElement} button El botón tocado (para cambiar su texto).
 */
function homeAction(action, button) {
  initAudio();
  if (AC && AC.state === 'suspended') {
    AC.resume();
  }
  applyMute();
  const sheet = elHome.querySelector ? elHome.querySelector('.sheet') : null;
  if (action === 'play') {
    if (!storySeen) {
      hideHome();
      startIntro();
    } else {
      hideHome(true);
      openLevels();
    }
  } else if (action === 'story') {
    hideHome();
    setStoryReturn('home');
    startIntro();
  } else if (action === 'tut') {
    hideHome();
    setTutAfterStory(true);
    startIntro();
  } else if (action === 'cfg') {
    if (sheet) {
      sheet.classList.add('on');
    }
  } else if (action === 'planets') {
    openPlanets();
  } else if (action === 'missions') {
    openMissions();
  } else if (action === 'medir') {
    setMEDIR(!MEDIR);
    try {
      localStorage.setItem('orbita_medidor', MEDIR ? '1' : '0');
    } catch (error) {}
    if (!MEDIR && medEl) {
      medEl.remove();
      setMedEl(null);
    }
    setMedPrev(0);
    const valueLabel = button.querySelector('b');
    if (valueLabel) {
      valueLabel.textContent = MEDIR ? 'Sí' : 'No';
    }
  } else if (action === 'allp') {
    setAllPlanets(!allPlanets);
    try {
      localStorage.setItem('orbita_p1_todos', allPlanets ? '1' : '0');
    } catch (error) {}
    const valueLabel = button.querySelector('b');
    if (valueLabel) {
      valueLabel.textContent = allPlanets ? 'Sí' : 'No';
    }
  } else if (action === 'close') {
    if (sheet) {
      sheet.classList.remove('on');
    }
  } else if (action === 'snd') {
    setMuted(!settings.muted);
    try {
      localStorage.setItem('orbita_p1_sonido', settings.muted ? '0' : '1');
    } catch (error) {}
    applyMute();
    const valueLabel = button.querySelector('b');
    if (valueLabel) {
      valueLabel.textContent = settings.muted ? 'Apagado' : 'Encendido';
    }
  } else if (action === 'reset') {
    const valueLabel = button.querySelector('b');
    // pide un segundo toque antes de borrar el progreso
    if (!button.dataset.sure) {
      button.dataset.sure = '1';
      if (valueLabel) {
        valueLabel.textContent = '¿Seguro? Toca otra vez';
        valueLabel.style.color = 'var(--sun)';
      }
      return;
    }
    hideHome();
    resetProgress();
  }
}
/**
 * Oculta la pantalla de inicio.
 *
 * @param {boolean} keepAmbience Mantener el sonido ambiente del inicio (al ir al selector de
 *   niveles).
 */
function hideHome(keepAmbience) {
  if (elHome) {
    elHome.classList.add('off');
  }
  if (!keepAmbience) {
    homeAmbience(false);
  }
  showStop(0.3);
}
/**
 * Abre la pantalla de inicio y deja la partida preparada detrás.
 *
 * @param {boolean} withIntro Hacer la animación de entrada (logo grande que se acomoda).
 */
function openHome(withIntro) {
  if (elLv) {
    elLv.classList.add('off');
  }
  setTutorial(false);
  setPendingTut(false);
  introDrone(false);
  setup();
  setState('home');
  renderHome();
  setHomeT(withIntro ? 0 : HOME_IN);
  setLogoT0(withIntro ? HOME_BIG + 0.45 : -99);
  setHsEvents({});
  setHsFlare(setHsBoost(setHsShake(setHsJet(setHsRipple(0)))));
  if (withIntro) {
    showStart();
  }
  if (elHome) {
    if (homeT >= HOME_IN) {
      elHome.classList.remove('off');
    } else {
      elHome.classList.add('off');
    }
  }
  elPanel.classList.add('hide');
  elHud.style.opacity = 0;
  stopMusic();
  applyMute();
  homeAmbience(true);
}

/** Lo que este módulo hace al cargar el juego; main.js lo llama en orden. */
export function initHome() {
  registerScreen('home', openHome);
  // las misiones avisan cuando cambia algo que muestra el inicio
  on('homeChanged', renderHome);
  setElHome(document.getElementById('home'));
  loadMute();
}

export { openHome, renderHome };
