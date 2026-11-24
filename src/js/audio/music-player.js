/**
 * Reproductor de música: elige el estilo según el nivel, programa cada paso un poco por
 * adelantado en el reloj de Web Audio, cambia de estilo a mitad de partida y arranca o para.
 * Los cambios de estilo esperan al inicio de una frase de 32 pasos, tras un crescendo de 16.
 */
import { musicStyle, setMusicStyle } from '../core/display.js';
import { AC, master, musVol, musicBus } from './engine.js';
import {
  GAL_CFG,
  ROOT_A,
  STEP,
  SW_AT,
  andFast,
  echoBus,
  impact,
  musicOn,
  nextT,
  riser,
  riserOn,
  schedTimer,
  setAndFast,
  setKickQueue,
  setMusicOn,
  setMusicStart,
  setNextT,
  setRiserOn,
  setSchedTimer,
  setStep,
  setSwitchAt,
  setSwitchMsg,
  step,
  stepAndromeda,
  stepEspacial,
  stepGalaxy,
  stepMagallanes,
  stepPhonk,
  stepSynthwave,
  tensionOn,
} from './music-tracks.js';
import { hzDroneStop, hzS, stepCosmos } from './horizon-track.js';
import { run, state } from '../core/state.js';
import { tutorialState } from '../core/run-state.js';

/**
 * Programa un paso de la música del estilo actual. A cierta altura de la partida lanza un
 * crescendo y cambia a una versión más rápida (synthwave, o el modo rápido de las galaxias).
 *
 * @param {number} stepIndex Número de paso, de 0 a 127.
 * @param {number} startTime Momento en que suena, en segundos del reloj de Web Audio.
 */
function scheduleStep(stepIndex, startTime) {
  if (musicStyle === 'espacial' && state === 'play' && run.level >= SW_AT) {
    if (!riserOn && stepIndex % 32 === 16) {
      setRiserOn(true);
      riser(startTime, 16 * STEP);
    } else if (riserOn && stepIndex % 32 === 0) {
      setRiserOn(false);
      setMusicStyle('synthwave');
      impact(startTime);
      setSwitchAt(startTime);
      setSwitchMsg('¡A toda velocidad!');
    }
  }
  if (
    musicStyle !== 'espacial' &&
    musicStyle !== 'synthwave' &&
    musicStyle !== 'phonk' &&
    state === 'play' &&
    run.level >= 31 &&
    !andFast
  ) {
    if (!riserOn && stepIndex % 32 === 16) {
      setRiserOn(true);
      riser(startTime, 16 * STEP);
    } else if (riserOn && stepIndex % 32 === 0) {
      setRiserOn(false);
      setAndFast(true);
      impact(startTime);
      setSwitchAt(startTime);
      setSwitchMsg('¡Ya casi!');
    }
  }
  if (musicStyle === 'cosmos') {
    stepCosmos(stepIndex, startTime);
  } else if (musicStyle.startsWith('gal')) {
    stepGalaxy(stepIndex, startTime, GAL_CFG[+musicStyle.slice(3)]);
  } else if (musicStyle === 'magallanes') {
    stepMagallanes(stepIndex, startTime);
  } else if (musicStyle === 'andromeda') {
    stepAndromeda(stepIndex, startTime);
  } else if (musicStyle === 'synthwave') {
    stepSynthwave(stepIndex, startTime);
  } else if (musicStyle === 'phonk') {
    stepPhonk(stepIndex, startTime);
  } else {
    stepEspacial(stepIndex, startTime);
  }
}
/**
 * Programa los pasos que caen en los próximos 0,12 segundos; se llama cada 25 ms. Si el reloj
 * se atrasó (pestaña en segundo plano), salta al presente en lugar de tocar todo de golpe.
 */
function scheduleUpcomingSteps() {
  if (!AC || !musicOn) {
    return;
  }
  try {
    if (nextT < AC.currentTime - 0.2) {
      setNextT(AC.currentTime + 0.05);
    }
    while (nextT < AC.currentTime + 0.12) {
      scheduleStep(step, nextT);
      setNextT(nextT + STEP);
      setStep((step + 1) % 128);
    }
  } catch (e) {}
}
/** Arranca la música del nivel actual (o la del menú) desde el principio, con una entrada suave. */
function startMusic() {
  if (!AC) {
    return;
  }
  try {
    setMusicStyle(
      !tutorialState.tutorial && state !== 'home' && state !== 'levels'
        ? run.lvl >= 3
          ? 'gal' + run.lvl
          : run.lvl === 1
            ? 'magallanes'
            : run.lvl === 2
              ? 'andromeda'
              : 'cosmos'
        : 'espacial',
    );
    setRiserOn(false);
    setSwitchAt(0);
    setAndFast(false);
    setMusicOn(true);
    setStep(0);
    setNextT(AC.currentTime + 0.08);
    setKickQueue([]);
    setMusicStart(nextT);
    const now = AC.currentTime;
    musicBus.gain.cancelScheduledValues(now);
    musicBus.gain.setValueAtTime(0.0001, now);
    musicBus.gain.exponentialRampToValueAtTime(0.55, now + 0.25);
    if (!schedTimer) {
      setSchedTimer(setInterval(scheduleUpcomingSteps, 25));
    }
    setAndromedaAmbience(musicStyle === 'andromeda');
    if (hzS) {
      hzS.crashed = false;
    }
    tensionOn();
    scheduleUpcomingSteps();
  } catch (e) {}
}
let andromedaAmbience = null; // ambiente de Andrómeda sonando: {g, nodes}
/**
 * Enciende o apaga el ambiente grave de Andrómeda: cinco tonos que respiran lentamente.
 *
 * @param {boolean} isOn true para encender, false para apagar con un fundido de 0,6 segundos.
 */
function setAndromedaAmbience(isOn) {
  if (!AC) {
    return;
  }
  try {
    const now = AC.currentTime;
    if (andromedaAmbience) {
      const fadingAmbience = andromedaAmbience;
      andromedaAmbience = null;
      fadingAmbience.g.gain.cancelScheduledValues(now);
      fadingAmbience.g.gain.setValueAtTime(Math.max(fadingAmbience.g.gain.value, 0.0001), now);
      fadingAmbience.g.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
      fadingAmbience.nodes.forEach(node => {
        try {
          node.stop(now + 0.7);
        } catch (e) {}
      });
    }
    if (!isOn) {
      return;
    }
    const g = AC.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.22, now + 3);
    g.connect(musVol || master);
    const nodes = [],
      lowpass = AC.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 900;
    lowpass.connect(g);
    for (const [frequency, baseGain, lfoRate] of [
      [ROOT_A / 8, 0.35, 0.05],
      [(ROOT_A / 8) * 1.5, 0.18, 0.07],
      [(ROOT_A / 2) * 2.0, 0.03, 0.11],
      [(ROOT_A / 2) * 2.52, 0.025, 0.09],
      [(ROOT_A / 2) * 3.0, 0.02, 0.13],
    ]) {
      const osc = AC.createOscillator(),
        oscGain = AC.createGain(),
        lfo = AC.createOscillator(),
        lfoGain = AC.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      oscGain.gain.value = baseGain;
      lfo.frequency.value = lfoRate;
      lfoGain.gain.value = baseGain * 0.8;
      lfo.connect(lfoGain);
      lfoGain.connect(oscGain.gain);
      osc.connect(oscGain);
      oscGain.connect(lowpass);
      oscGain.connect(echoBus());
      osc.start(now);
      lfo.start(now);
      nodes.push(osc, lfo);
    }
    andromedaAmbience = { g, nodes };
  } catch (e) {}
}
/**
 * Detiene la música con un fundido.
 *
 * @param {boolean} [isQuick] true para un corte casi inmediato (0,06 s en vez de 0,35 s).
 */
function stopMusic(isQuick) {
  setAndromedaAmbience(false);
  try {
    hzDroneStop(isQuick);
  } catch (e) {}
  if (!AC) {
    return;
  }
  try {
    setMusicOn(false);
    const now = AC.currentTime;
    musicBus.gain.cancelScheduledValues(now);
    musicBus.gain.setValueAtTime(Math.max(musicBus.gain.value, 0.0001), now);
    musicBus.gain.exponentialRampToValueAtTime(0.0001, now + (isQuick ? 0.06 : 0.35));
  } catch (e) {}
}

export { startMusic, stopMusic };
