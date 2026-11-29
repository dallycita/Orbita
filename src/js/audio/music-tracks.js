/**
 * Música sintetizada en vivo con Web Audio: instrumentos, estilos de cada galaxia y la alarma del
 * agujero negro. Todo va a 140 pulsos por minuto (para que la Respiración siga sincronizada) y
 * se suman capas a medida que se sube de anillo (`lv()`).
 * Cada `stepX(stepIndex, startTime)` programa una semicorchea; el reproductor (05) las llama
 * por adelantado.
 */
import { buzz, clamp, reduceMotion } from '../core/display.js';
import { AC, NOISE, ROOT, musicBus, noiseHit, setShaper, shaper } from './engine.js';
import { run, state } from '../core/state.js';
import { effects, hole, setShake, tutorialState } from '../core/run-state.js';
import { settings } from '../core/settings.js';

// Tempo: STEP es una semicorchea y TB un pulso, en segundos.
const BPM = 140;
const STEP = 60 / BPM / 4;
const TB = 60 / BPM;
let musicOn = false;
let nextT = 0;
let step = 0;
let schedTimer = null;
let kickQueue = [];
let musicStart = -1;
const PHONK_BASS = {
  0: [0, 0.42],
  6: [0, 0.28],
  10: [-2, 0.42],
  16: [0, 0.42],
  22: [3, 0.28],
  26: [-2, 0.42],
};
/**
 * Bombo de phonk; anota su momento en `kickQueue` para que el juego reaccione al golpe.
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 */
function dKick(startTime) {
  const oscillator = AC.createOscillator(),
    envelope = AC.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(165, startTime);
  oscillator.frequency.exponentialRampToValueAtTime(45, startTime + 0.12);
  envelope.gain.setValueAtTime(0.95, startTime);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.3);
  oscillator.connect(envelope);
  envelope.connect(musicBus);
  oscillator.start(startTime);
  oscillator.stop(startTime + 0.32);
  kickQueue.push(startTime);
}
/** Palmas: tres golpes muy seguidos de ruido de banda (~1600 Hz). */
function playClap(startTime) {
  for (let i = 0; i < 3; i++) {
    noiseHit(startTime + i * 0.011, i < 2 ? 0.03 : 0.17, 'bandpass', 1600, 0.55, musicBus);
  }
}
/** Charles (hi-hat): ruido agudo, corto (cerrado) o largo (abierto). */
function playHat(startTime, isOpen) {
  noiseHit(startTime, isOpen ? 0.17 : 0.035, 'highpass', 8000, isOpen ? 0.16 : 0.2, musicBus);
}
/**
 * Bajo 808 saturado (con una curva tanh compartida en `shaper`).
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 * @param {number} semitone Semitonos sobre la nota base.
 * @param {number} duration Duración, en segundos.
 */
function play808(startTime, semitone, duration) {
  const freq = (ROOT / 8) * Math.pow(2, semitone / 12);
  if (!shaper) {
    setShaper(AC.createWaveShaper());
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = i / 128 - 1;
      curve[i] = Math.tanh(x * 2.5);
    }
    shaper.curve = curve;
    const shaperGain = AC.createGain();
    shaperGain.gain.value = 0.55;
    shaper.connect(shaperGain);
    shaperGain.connect(musicBus);
  }
  const oscillator = AC.createOscillator(),
    envelope = AC.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(freq * 1.5, startTime);
  oscillator.frequency.exponentialRampToValueAtTime(freq, startTime + 0.06);
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(0.9, startTime + 0.01);
  envelope.gain.setValueAtTime(0.9, startTime + duration * 0.6);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  oscillator.connect(envelope);
  envelope.connect(shaper);
  oscillator.start(startTime);
  oscillator.stop(startTime + duration + 0.02);
}
// Estilos de música, todos al mismo tempo de 140.
// Anillo que decide cuántas capas suenan; en el menú se escucha completa.
const lv = () => (state === 'play' ? run.level : 30);
// Progresión en Sol# menor: i – VI – III – VII (Sol#m, Mi, Si, Fa#), dos compases cada acorde
const PROGRESSION = [
  [0, [0, 3, 7]],
  [-4, [0, 4, 7]],
  [3, [0, 4, 7]],
  [-2, [0, 4, 7]],
];
const noteFreq = semitone => (ROOT / 2) * Math.pow(2, semitone / 12); // Sol#3 como referencia
let echoInput = null;
/**
 * Eco compartido (retardo de tres cuartos de pulso con realimentación); se crea al primer uso.
 *
 * @returns {GainNode} Entrada del eco.
 */
function echoBus() {
  if (echoInput) {
    return echoInput;
  }
  echoInput = AC.createGain();
  const delay = AC.createDelay(1),
    feedback = AC.createGain(),
    wet = AC.createGain();
  delay.delayTime.value = TB * 0.75;
  feedback.gain.value = 0.38;
  wet.gain.value = 0.35;
  echoInput.connect(delay);
  delay.connect(feedback);
  feedback.connect(delay);
  delay.connect(wet);
  wet.connect(musicBus);
  return echoInput;
}
/**
 * Envolvente exponencial de ataque y caída sobre la ganancia de un nodo.
 *
 * @param {GainNode} gainNode Nodo de ganancia.
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 * @param {number} attack Ataque, en segundos.
 * @param {number} peak Ganancia máxima.
 * @param {number} decay Caída, en segundos.
 */
function env(gainNode, startTime, attack, peak, decay) {
  gainNode.gain.setValueAtTime(0.0001, startTime);
  gainNode.gain.exponentialRampToValueAtTime(peak, startTime + attack);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + attack + decay);
}
/**
 * Colchón de acorde con sierras desafinadas en ±6 centésimas y filtro pasa bajos.
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 * @param {number[]} freqs Frecuencias del acorde, en Hz.
 * @param {number} duration Duración, en segundos.
 * @param {number} gain Ganancia máxima.
 * @param {number} cutoff Corte del filtro, en Hz.
 */
function pad(startTime, freqs, duration, gain, cutoff) {
  const lowpass = AC.createBiquadFilter(),
    envelope = AC.createGain();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = cutoff;
  lowpass.Q.value = 0.5;
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + duration * 0.35);
  envelope.gain.setValueAtTime(gain, startTime + duration * 0.7);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.4);
  lowpass.connect(envelope);
  envelope.connect(musicBus);
  for (const freq of freqs) {
    for (const detune of [-6, 6]) {
      const oscillator = AC.createOscillator();
      oscillator.type = 'sawtooth';
      oscillator.frequency.value = freq;
      oscillator.detune.value = detune;
      oscillator.connect(lowpass);
      oscillator.start(startTime);
      oscillator.stop(startTime + duration + 0.5);
    }
  }
}
/**
 * Nota corta punteada.
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 * @param {number} freq Frecuencia, en Hz.
 * @param {number} gain Ganancia máxima.
 * @param {string} [type] Forma de onda; por defecto 'triangle'.
 * @param {boolean} [useEcho] true para mandarla también al eco.
 */
function playPluck(startTime, freq, gain, type, useEcho) {
  const oscillator = AC.createOscillator(),
    envelope = AC.createGain(),
    lowpass = AC.createBiquadFilter();
  oscillator.type = type || 'triangle';
  oscillator.frequency.value = freq;
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 2600;
  env(envelope, startTime, 0.005, gain, 0.28);
  oscillator.connect(lowpass);
  lowpass.connect(envelope);
  envelope.connect(musicBus);
  if (useEcho) {
    envelope.connect(echoBus());
  }
  oscillator.start(startTime);
  oscillator.stop(startTime + 0.32);
}
/**
 * Nota de bajo con filtro que se cierra hasta `cutoff`.
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 * @param {number} freq Frecuencia, en Hz.
 * @param {number} duration Duración, en segundos.
 * @param {number} gain Ganancia máxima.
 * @param {string} type Forma de onda.
 * @param {number} cutoff Corte final del filtro, en Hz.
 */
function playBassNote(startTime, freq, duration, gain, type, cutoff) {
  const oscillator = AC.createOscillator(),
    envelope = AC.createGain(),
    lowpass = AC.createBiquadFilter();
  oscillator.type = type;
  oscillator.frequency.value = freq;
  lowpass.type = 'lowpass';
  lowpass.frequency.setValueAtTime(cutoff * 2, startTime);
  lowpass.frequency.exponentialRampToValueAtTime(cutoff, startTime + duration * 0.6);
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + 0.01);
  envelope.gain.setValueAtTime(gain, startTime + duration * 0.7);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  oscillator.connect(lowpass);
  lowpass.connect(envelope);
  envelope.connect(musicBus);
  oscillator.start(startTime);
  oscillator.stop(startTime + duration + 0.02);
}
/**
 * Bombo suave y grave; también se anota en `kickQueue`.
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 * @param {number} gain Ganancia inicial.
 */
function softKick(startTime, gain) {
  const oscillator = AC.createOscillator(),
    envelope = AC.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(110, startTime);
  oscillator.frequency.exponentialRampToValueAtTime(38, startTime + 0.18);
  envelope.gain.setValueAtTime(gain, startTime);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.45);
  oscillator.connect(envelope);
  envelope.connect(musicBus);
  oscillator.start(startTime);
  oscillator.stop(startTime + 0.5);
  kickQueue.push(startTime);
}
/** Caja sintetizada: un golpe de ruido de banda más un tono que cae. */
function playSynthSnare(startTime) {
  noiseHit(startTime, 0.32, 'bandpass', 1800, 0.45, musicBus);
  const oscillator = AC.createOscillator(),
    envelope = AC.createGain();
  oscillator.type = 'triangle';
  oscillator.frequency.setValueAtTime(220, startTime);
  oscillator.frequency.exponentialRampToValueAtTime(140, startTime + 0.08);
  env(envelope, startTime, 0.003, 0.25, 0.12);
  oscillator.connect(envelope);
  envelope.connect(musicBus);
  oscillator.start(startTime);
  oscillator.stop(startTime + 0.15);
}
/**
 * Qué tan cerca está el agujero negro del planeta, según la distancia en anillos.
 *
 * @returns {number} De 0 (lejos o fuera de partida) a 1 (a punto de tragarlo).
 */
function dangerNow() {
  return state === 'play' ? clamp((1.7 - (run.pLevel - hole.sunLevel)) / 1.3, 0, 1) : 0;
}
// Zumbido disonante que tiembla, sube de tono y se acelera con el peligro.
let tension = null;
let tensT = 0;
/**
 * Enciende el zumbido de tensión, si no está sonando.
 */
function tensionOn() {
  if (!AC || tension) {
    return;
  }
  try {
    const g = AC.createGain(),
      tremolo = AC.createGain(),
      lfo = AC.createOscillator(),
      lfoGain = AC.createGain(),
      bp = AC.createBiquadFilter();
    g.gain.value = 0.0001;
    tremolo.gain.value = 0.5;
    lfo.frequency.value = 4;
    lfoGain.gain.value = 0.5;
    bp.type = 'bandpass';
    bp.frequency.value = 700;
    bp.Q.value = 0.8;
    const o1 = AC.createOscillator(),
      o2 = AC.createOscillator();
    o1.type = o2.type = 'sawtooth';
    o1.frequency.value = noteFreq(12);
    o2.frequency.value = noteFreq(13); // segunda menor: inquietante
    lfo.connect(lfoGain);
    lfoGain.connect(tremolo.gain);
    o1.connect(bp);
    o2.connect(bp);
    bp.connect(tremolo);
    tremolo.connect(g);
    g.connect(musicBus);
    o1.start();
    o2.start();
    lfo.start();
    tension = { g, lfo, o1, o2, bp };
  } catch (e) {}
}
/**
 * Ajusta el zumbido de tensión al peligro actual: volumen, temblor y tono suben con él.
 *
 * @param {number} danger Peligro, de 0 a 1 (ver `dangerNow`).
 */
function tensionSet(danger) {
  if (!tension) {
    return;
  }
  try {
    const now = AC.currentTime,
      pitchFactor = Math.pow(2, (3 * danger) / 12);
    tension.g.gain.setTargetAtTime(0.0001 + 0.2 * Math.pow(danger, 1.3), now, 0.15);
    tension.lfo.frequency.setTargetAtTime(4 + 11 * danger, now, 0.2);
    tension.o1.frequency.setTargetAtTime(noteFreq(12) * pitchFactor, now, 0.3);
    tension.o2.frequency.setTargetAtTime(noteFreq(13) * pitchFactor, now, 0.3);
    tension.bp.frequency.setTargetAtTime(700 + 1600 * danger, now, 0.2);
  } catch (e) {}
}
// Alarma del agujero negro: cuanto más cerca, más rápido y más fuerte late (golpe grave, sirena y
// latido). dangerFlash es la intensidad del destello rojo en pantalla.
let alarmTimer = 0;
let lastDanger = 0;
let dangerFlash = 0;
/**
 * Avanza la alarma cada cuadro: suena al entrar en peligro (más de 0,18) y luego se repite
 * cada 1,2 a 0,3 segundos según lo cerca que esté el agujero negro.
 *
 * @param {number} dt Tiempo desde el cuadro anterior, en segundos.
 */
function alarmTick(dt) {
  if (!AC || settings.muted || state !== 'play' || tutorialState.tutorial) {
    alarmTimer = 0;
    lastDanger = 0;
    return;
  }
  const danger = dangerNow();
  if (danger > 0.18 && lastDanger <= 0.18) {
    playAlarmHit(AC.currentTime + 0.01, danger, true);
  } // Aviso al entrar en peligro.
  lastDanger = danger;
  if (danger <= 0.18) {
    alarmTimer = 0;
    return;
  }
  alarmTimer -= dt;
  if (alarmTimer <= 0) {
    alarmTimer = 1.2 - 0.9 * Math.min(1, (danger - 0.18) / 0.72);
    playAlarmHit(AC.currentTime + 0.01, danger, false);
  }
}
/**
 * Un golpe de alarma: golpe grave, segundo latido, sirena, succión, vibración y destello.
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 * @param {number} danger Peligro, de 0 a 1.
 * @param {boolean} isFirst true en el aviso de entrada (vibración más larga).
 */
function playAlarmHit(startTime, danger, isFirst) {
  try {
    const intensity = Math.max(0, Math.min(1, (danger - 0.18) / 0.72)),
      out = AC.createGain();
    out.gain.value = 0.9;
    out.connect(musicBus);
    // golpe grave que se siente en el pecho
    const oscillator = AC.createOscillator(),
      envelope = AC.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(70 + 30 * intensity, startTime);
    oscillator.frequency.exponentialRampToValueAtTime(28, startTime + 0.35);
    envelope.gain.setValueAtTime(0.0001, startTime);
    envelope.gain.exponentialRampToValueAtTime(0.55 + 0.35 * intensity, startTime + 0.01);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.5);
    oscillator.connect(envelope);
    envelope.connect(out);
    oscillator.start(startTime);
    oscillator.stop(startTime + 0.55);
    // segundo latido, como un corazón acelerado
    const secondOsc = AC.createOscillator(),
      secondGain = AC.createGain();
    secondOsc.type = 'sine';
    secondOsc.frequency.setValueAtTime(60 + 25 * intensity, startTime + 0.16);
    secondOsc.frequency.exponentialRampToValueAtTime(30, startTime + 0.4);
    secondGain.gain.setValueAtTime(0.0001, startTime + 0.16);
    secondGain.gain.exponentialRampToValueAtTime(0.3 + 0.25 * intensity, startTime + 0.17);
    secondGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.5);
    secondOsc.connect(secondGain);
    secondGain.connect(out);
    secondOsc.start(startTime + 0.16);
    secondOsc.stop(startTime + 0.55);
    // sirena: dos tonos disonantes que caen, más agudos y fuertes con el peligro
    if (intensity > 0.15 || isFirst) {
      const sirenFreq = 520 + 380 * intensity;
      for (const [toneFreq, delay] of [
        [sirenFreq, 0],
        [sirenFreq * 1.06, 0.015],
      ]) {
        const sirenOsc = AC.createOscillator(),
          sirenGain = AC.createGain(),
          bandpass = AC.createBiquadFilter();
        sirenOsc.type = 'sawtooth';
        sirenOsc.frequency.setValueAtTime(toneFreq, startTime + delay);
        sirenOsc.frequency.exponentialRampToValueAtTime(toneFreq * 0.62, startTime + 0.42);
        bandpass.type = 'bandpass';
        bandpass.frequency.value = 1400;
        bandpass.Q.value = 1.2;
        sirenGain.gain.setValueAtTime(0.0001, startTime + delay);
        sirenGain.gain.exponentialRampToValueAtTime(
          isFirst ? 0.14 : 0.05 + 0.11 * intensity,
          startTime + delay + 0.02,
        );
        sirenGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.45);
        sirenOsc.connect(bandpass);
        bandpass.connect(sirenGain);
        sirenGain.connect(out);
        sirenOsc.start(startTime + delay);
        sirenOsc.stop(startTime + 0.5);
      }
    }
    // succión: ruido que sube, como aire que se escapa hacia el agujero
    if (intensity > 0.45) {
      const noiseSource = AC.createBufferSource();
      noiseSource.buffer = NOISE;
      const filter = AC.createBiquadFilter(),
        noiseGain = AC.createGain();
      filter.type = 'bandpass';
      filter.Q.value = 2;
      filter.frequency.setValueAtTime(300, startTime);
      filter.frequency.exponentialRampToValueAtTime(2500 + 2500 * intensity, startTime + 0.4);
      noiseGain.gain.setValueAtTime(0.0001, startTime);
      noiseGain.gain.exponentialRampToValueAtTime(0.1 * intensity, startTime + 0.3);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.45);
      noiseSource.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(out);
      noiseSource.start(startTime);
      noiseSource.stop(startTime + 0.5);
    }
    // vibración y un destello rojo leve en pantalla al ritmo de la alarma
    if (!reduceMotion) {
      setShake(Math.max(effects.shake, 1.5 + 4 * intensity));
    }
    buzz(isFirst ? [40, 40, 40] : 18);
    dangerFlash = 0.25 + 0.45 * intensity;
  } catch (e) {}
}
/**
 * Estilo Espacial: oscuro y cinematográfico, en medio tiempo.
 *
 * @param {number} stepIndex Paso de la música, en semicorcheas desde el inicio.
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 */
function stepEspacial(stepIndex, startTime) {
  const bar = Math.floor(stepIndex / 16),
    [root, tones] = PROGRESSION[Math.floor(bar / 2) % 4],
    beat = stepIndex % 16,
    ringLevel = lv();
  const danger = dangerNow();
  if (beat === 0 || beat === 8) {
    softKick(startTime, 0.8);
  }
  if (beat === 3 || beat === 11) {
    softKick(startTime, 0.35);
  } // latido doble
  if (danger > 0.4) {
    if (beat === 4 || beat === 12) {
      softKick(startTime, 0.7);
    }
    if (beat === 7 || beat === 15) {
      softKick(startTime, 0.3);
    }
  } // el corazón se acelera
  if (danger > 0.45 && (danger > 0.75 || beat % 2 === 0)) {
    noiseHit(startTime, 0.025, 'highpass', 7500, 0.04 + 0.1 * danger, musicBus);
  } // tic-tac
  if (beat % 4 === 0 && beat !== 0 && beat !== 8) {
    noiseHit(startTime, 0.05, 'highpass', 6000, 0.06, musicBus);
  }
  if (stepIndex % 32 === 0) {
    pad(
      startTime,
      [noteFreq(root - 12), ...tones.map(x => noteFreq(root + x))],
      32 * STEP,
      0.045,
      900,
    );
  }
  if (ringLevel >= 12 && beat % 16 === 0) {
    playBassNote(startTime, noteFreq(root - 24), 16 * STEP, 0.32, 'sine', 300);
  }
  if (ringLevel >= 5 && beat % 2 === 0) {
    const arpeggio = [0, 1, 2, 1, 0, 2, 1, 2],
      tone = tones[arpeggio[(beat / 2) % 8] % tones.length];
    playPluck(startTime, noteFreq(root + tone + 12), 0.07, 'triangle', true);
  }
  if (ringLevel >= 25 && beat === 0 && bar % 2 === 0) {
    playPluck(startTime, noteFreq(root + tones[2] + 24), 0.09, 'sine', true);
  }
  if (ringLevel >= 25 && beat % 2 === 1) {
    noiseHit(startTime, 0.03, 'highpass', 9000, 0.04, musicBus);
  }
}
/**
 * Estilo Synthwave: retro, con energía de persecución.
 *
 * @param {number} stepIndex Paso de la música, en semicorcheas desde el inicio.
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 */
function stepSynthwave(stepIndex, startTime) {
  const bar = Math.floor(stepIndex / 16),
    [root, tones] = PROGRESSION[Math.floor(bar / 2) % 4],
    beat = stepIndex % 16,
    ringLevel = lv();
  if (beat % 4 === 0) {
    dKick(startTime);
  }
  const danger = dangerNow();
  if (danger > 0.45 && (danger > 0.75 || beat % 2 === 0)) {
    noiseHit(startTime, 0.025, 'highpass', 7500, 0.04 + 0.1 * danger, musicBus);
  } // tic-tac
  if (beat % 2 === 0) {
    playBassNote(
      startTime,
      noteFreq(root - 12 + (beat % 4 === 2 ? 12 : 0)),
      STEP * 1.8,
      0.22,
      'sawtooth',
      500,
    );
  }
  if (ringLevel >= 5) {
    if (beat === 4 || beat === 12) {
      playSynthSnare(startTime);
    }
    if (beat % 4 === 2) {
      playHat(startTime, false);
    }
  }
  if (ringLevel >= 5 && stepIndex % 128 >= 124) {
    playSynthSnare(startTime);
  } // redoble cada 8 compases
  if (ringLevel >= 12 && stepIndex % 32 === 0) {
    pad(
      startTime,
      tones.map(x => noteFreq(root + x + 12)),
      32 * STEP,
      0.035,
      1800,
    );
  }
  if (ringLevel >= 25) {
    const upPattern = [0, 1, 2, 3],
      tone = upPattern[beat % 4] === 3 ? 12 : tones[upPattern[beat % 4]];
    playPluck(startTime, noteFreq(root + tone + 12), 0.055, 'square', true);
  }
}
/**
 * Estilo Phonk: bombo, palmas, platillos y bajo 808 en un ciclo de dos compases.
 *
 * @param {number} stepIndex Paso de la música, en semicorcheas desde el inicio.
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 */
function stepPhonk(stepIndex, startTime) {
  stepIndex = stepIndex % 32;
  const beat = stepIndex % 16,
    ringLevel = lv();
  if (beat === 0 || beat === 6 || beat === 10) {
    dKick(startTime);
  }
  if (beat % 2 === 0) {
    playHat(startTime, false);
  }
  if (ringLevel >= 5 && (beat === 4 || beat === 12)) {
    playClap(startTime);
  }
  if (ringLevel >= 12 && PHONK_BASS[stepIndex]) {
    play808(startTime, PHONK_BASS[stepIndex][0], PHONK_BASS[stepIndex][1]);
  }
  if (ringLevel >= 25) {
    if (beat === 2 || beat === 14) {
      playHat(startTime, true);
    }
    if (stepIndex === 30 || stepIndex === 31) {
      playHat(startTime + STEP / 2, false);
    }
  }
}
const SW_AT = 30; // Anillo donde la música se vuelve Synthwave.
let riserOn = false;
let switchAt = 0;
/**
 * Barrido de ruido que sube antes de un cambio de estilo.
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 * @param {number} duration Duración, en segundos.
 */
function riser(startTime, duration) {
  const noiseSource = AC.createBufferSource();
  noiseSource.buffer = NOISE;
  const filter = AC.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 1.2;
  filter.frequency.setValueAtTime(250, startTime);
  filter.frequency.exponentialRampToValueAtTime(6000, startTime + duration);
  const envelope = AC.createGain();
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(0.35, startTime + duration);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.05);
  noiseSource.connect(filter);
  filter.connect(envelope);
  envelope.connect(musicBus);
  noiseSource.start(startTime);
  noiseSource.stop(startTime + duration + 0.1);
}
/**
 * Golpe de llegada tras el barrido: ruido brillante y bombo.
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 */
function impact(startTime) {
  noiseHit(startTime, 1.4, 'highpass', 2500, 0.5, musicBus);
  dKick(startTime);
}
// Música de Andrómeda: otra galaxia, otra escala.
// Re# frigio (la 2ª menor le da un aire extraño y lejano), campanas metálicas, bajo ondulante y un
// ritmo sincopado 3-3-4
const ROOT_A = 311.13;
const PROG_ANDROMEDA = [
  [0, [0, 3, 7]],
  [1, [0, 4, 7]],
  [0, [0, 3, 7]],
  [-2, [0, 4, 7]],
]; // i – bII – i – bVII
const PHRYGIAN = [0, 1, 3, 7, 8, 10, 12, 13];
const andromedaFreq = semitone => (ROOT_A / 2) * Math.pow(2, semitone / 12); // tónica de Andrómeda (ROOT_A), una octava abajo
let andFast = false;
let switchMsg = '¡A toda velocidad!';
/**
 * Campana metálica por modulación de frecuencia.
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 * @param {number} freq Frecuencia, en Hz.
 * @param {number} gain Ganancia máxima.
 * @param {number} duration Duración, en segundos.
 */
function playFmBell(startTime, freq, gain, duration) {
  const carrier = AC.createOscillator(),
    modulator = AC.createOscillator(),
    modulatorGain = AC.createGain(),
    envelope = AC.createGain();
  carrier.type = 'sine';
  modulator.type = 'sine';
  carrier.frequency.value = freq;
  modulator.frequency.value = freq * 3.5;
  modulatorGain.gain.setValueAtTime(freq * 2.2, startTime);
  modulatorGain.gain.exponentialRampToValueAtTime(freq * 0.05, startTime + duration);
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + 0.004);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  modulator.connect(modulatorGain);
  modulatorGain.connect(carrier.frequency);
  carrier.connect(envelope);
  envelope.connect(musicBus);
  envelope.connect(echoBus());
  carrier.start(startTime);
  modulator.start(startTime);
  carrier.stop(startTime + duration + 0.05);
  modulator.stop(startTime + duration + 0.05);
}
/**
 * Bajo «reese»: osciladores desafinados con un filtro que se abre y se cierra.
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 * @param {number} freq Frecuencia, en Hz.
 * @param {number} duration Duración, en segundos.
 * @param {number} gain Ganancia máxima.
 */
function playReese(startTime, freq, duration, gain) {
  const lowpass = AC.createBiquadFilter(),
    envelope = AC.createGain();
  lowpass.type = 'lowpass';
  lowpass.Q.value = 3;
  lowpass.frequency.setValueAtTime(180, startTime);
  lowpass.frequency.linearRampToValueAtTime(520, startTime + duration * 0.5);
  lowpass.frequency.linearRampToValueAtTime(200, startTime + duration);
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + 0.03);
  envelope.gain.setValueAtTime(gain, startTime + duration * 0.8);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  lowpass.connect(envelope);
  envelope.connect(musicBus);
  for (const detune of [-14, 14]) {
    const oscillator = AC.createOscillator();
    oscillator.type = 'sawtooth';
    oscillator.frequency.value = freq;
    oscillator.detune.value = detune;
    oscillator.connect(lowpass);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.05);
  }
}
/**
 * Música de Andrómeda (Re# frigio). Con `andFast` todo va al doble en la recta final.
 *
 * @param {number} stepIndex Paso de la música, en semicorcheas desde el inicio.
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 */
function stepAndromeda(stepIndex, startTime) {
  const bar = Math.floor(stepIndex / 16),
    [root, tones] = PROG_ANDROMEDA[Math.floor(bar / 2) % 4],
    beat = stepIndex % 16,
    ringLevel = lv(),
    isFast = andFast || (state !== 'play' && ringLevel >= 31);
  // el mismo carácter del final desde el principio, más suave, y creciendo
  if (stepIndex % 32 === 0) {
    pad(
      startTime,
      [andromedaFreq(root - 12), ...tones.map(x => andromedaFreq(root + x))],
      32 * STEP,
      0.03,
      700,
    );
  }
  if (isFast || beat % 2 === 0) {
    // campanas corriendo en corcheas (al doble en el final)
    const noteIndex = (beat + bar * 3) % PHRYGIAN.length;
    playFmBell(
      startTime,
      andromedaFreq(root + PHRYGIAN[noteIndex] + (isFast ? 24 : 12)),
      isFast ? 0.05 : 0.045,
      isFast ? 0.45 : 0.55,
    );
  }
  if (beat === 0 || beat === 8) {
    playReese(startTime, andromedaFreq(root - 24), 8 * STEP, 0.18);
  } // bajo ondulante desde el inicio
  if (beat === 0 || beat === 8) {
    softKick(startTime, 0.7);
  } // pulso suave
  if (beat === 4 || beat === 12) {
    noiseHit(startTime, 0.05, 'bandpass', 3500, 0.14, musicBus);
  } // golpe seco
  if (ringLevel >= 15 && beat % 2 === 0) {
    playHat(startTime, false);
  } // platillos
  if (ringLevel >= 28) {
    if (beat % 4 === 0) {
      dKick(startTime);
    }
    if (beat === 4 || beat === 12) {
      playClap(startTime);
    }
  } // bombo constante
  if (isFast) {
    playHat(startTime, false);
    if (beat === 6 || beat === 14) {
      dKick(startTime);
    }
  } // recta final: todo al doble
  const danger = dangerNow();
  if (danger > 0.45 && (danger > 0.75 || beat % 2 === 0)) {
    noiseHit(startTime, 0.025, 'highpass', 7500, 0.04 + 0.1 * danger, musicBus);
  }
}

// Música de las Nubes de Magallanes: luminosa y aireada.
// Fa# lidio (la 4ª aumentada suena a asombro), notas de kalimba, un coro lejano y un bajo saltarín
// a contratiempo
const ROOT_MAGELLAN = 369.99;
const PROG_MAGELLAN = [
  [0, [0, 4, 7]],
  [2, [0, 4, 7]],
  [-3, [0, 3, 7]],
  [-5, [0, 4, 7]],
]; // I – II – vi – V
const LYDIAN = [0, 2, 4, 6, 7, 9, 11, 12];
const magellanFreq = semitone => (ROOT_MAGELLAN / 2) * Math.pow(2, semitone / 12); // tónica de Magallanes (ROOT_MAGELLAN), una octava abajo
/**
 * Nota de kalimba.
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 * @param {number} freq Frecuencia, en Hz.
 * @param {number} gain Ganancia máxima.
 * @param {number} duration Duración, en segundos.
 */
function playKalimba(startTime, freq, gain, duration) {
  const oscillator = AC.createOscillator(),
    overtone = AC.createOscillator(),
    envelope = AC.createGain();
  oscillator.type = 'triangle';
  oscillator.frequency.setValueAtTime(freq * 1.02, startTime);
  oscillator.frequency.exponentialRampToValueAtTime(freq, startTime + 0.03);
  overtone.type = 'sine';
  overtone.frequency.value = freq * 4.02;
  const overtoneGain = AC.createGain();
  overtoneGain.gain.setValueAtTime(gain * 0.25, startTime);
  overtoneGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.12);
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + 0.004);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  oscillator.connect(envelope);
  overtone.connect(overtoneGain);
  overtoneGain.connect(envelope);
  envelope.connect(musicBus);
  envelope.connect(echoBus());
  oscillator.start(startTime);
  overtone.start(startTime);
  oscillator.stop(startTime + duration + 0.05);
  overtone.stop(startTime + 0.15);
}
/**
 * Coro lejano: el acorde pasa por dos filtros de formante de vocal.
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 * @param {number[]} freqs Frecuencias del acorde, en Hz.
 * @param {number} duration Duración, en segundos.
 * @param {number} gain Ganancia máxima.
 */
function playChoir(startTime, freqs, duration, gain) {
  const formant1 = AC.createBiquadFilter(),
    formant2 = AC.createBiquadFilter(),
    envelope = AC.createGain();
  formant1.type = 'bandpass';
  formant1.frequency.value = 730;
  formant1.Q.value = 6;
  formant2.type = 'bandpass';
  formant2.frequency.value = 1090;
  formant2.Q.value = 8;
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + duration * 0.4);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.3);
  formant1.connect(envelope);
  formant2.connect(envelope);
  envelope.connect(musicBus);
  for (const freq of freqs) {
    const oscillator = AC.createOscillator(),
      vibrato = AC.createOscillator(),
      vibratoGain = AC.createGain();
    oscillator.type = 'sawtooth';
    oscillator.frequency.value = freq;
    vibrato.frequency.value = 5.2;
    vibratoGain.gain.value = freq * 0.006;
    vibrato.connect(vibratoGain);
    vibratoGain.connect(oscillator.frequency);
    oscillator.connect(formant1);
    oscillator.connect(formant2);
    oscillator.start(startTime);
    vibrato.start(startTime);
    oscillator.stop(startTime + duration + 0.35);
    vibrato.stop(startTime + duration + 0.35);
  }
}
/**
 * Bajo saltarín corto.
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 * @param {number} freq Frecuencia, en Hz.
 * @param {number} gain Ganancia máxima.
 */
function playBounceBass(startTime, freq, gain) {
  const oscillator = AC.createOscillator(),
    envelope = AC.createGain(),
    lowpass = AC.createBiquadFilter();
  oscillator.type = 'sawtooth';
  oscillator.frequency.value = freq;
  lowpass.type = 'lowpass';
  lowpass.Q.value = 4;
  lowpass.frequency.setValueAtTime(900, startTime);
  lowpass.frequency.exponentialRampToValueAtTime(160, startTime + 0.18);
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + 0.01);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.22);
  oscillator.connect(lowpass);
  lowpass.connect(envelope);
  envelope.connect(musicBus);
  oscillator.start(startTime);
  oscillator.stop(startTime + 0.25);
  const subOsc = AC.createOscillator(),
    subGain = AC.createGain();
  subOsc.type = 'sine';
  subOsc.frequency.value = freq / 2;
  subGain.gain.setValueAtTime(0.0001, startTime);
  subGain.gain.exponentialRampToValueAtTime(gain * 1.2, startTime + 0.01);
  subGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.25);
  subOsc.connect(subGain);
  subGain.connect(musicBus);
  subOsc.start(startTime);
  subOsc.stop(startTime + 0.28);
}
/**
 * Música de las Nubes de Magallanes (Fa# lidio).
 *
 * @param {number} stepIndex Paso de la música, en semicorcheas desde el inicio.
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 */
function stepMagallanes(stepIndex, startTime) {
  const bar = Math.floor(stepIndex / 16),
    [root, tones] = PROG_MAGELLAN[Math.floor(bar / 2) % 4],
    beat = stepIndex % 16,
    ringLevel = lv(),
    isFast = andFast || (state !== 'play' && ringLevel >= 31);
  if (stepIndex % 32 === 0) {
    playChoir(
      startTime,
      [magellanFreq(root - 12), ...tones.map(x => magellanFreq(root + x))],
      32 * STEP,
      0.05,
    );
  } // coro lejano
  if (isFast || beat % 2 === 0) {
    // kalimba en corcheas (al doble en el final)
    const pattern = [0, 2, 4, 7, 5, 4, 2, 1],
      noteIndex = (pattern[((beat / (isFast ? 1 : 2)) | 0) % 8] + bar) % LYDIAN.length;
    playKalimba(
      startTime,
      magellanFreq(root + LYDIAN[noteIndex] + (isFast ? 24 : 12)),
      isFast ? 0.07 : 0.08,
      isFast ? 0.3 : 0.5,
    );
  }
  if (beat % 4 === 2) {
    playBounceBass(startTime, magellanFreq(root - 12), 0.16);
  } // bajo saltarín a contratiempo
  if (beat === 0 || beat === 8) {
    softKick(startTime, 0.7);
  }
  if (beat % 2 === 1) {
    noiseHit(startTime, 0.035, 'bandpass', 6500, 0.05, musicBus);
  } // shaker
  if (beat === 4 || beat === 12) {
    noiseHit(startTime, 0.05, 'bandpass', 2800, 0.14, musicBus);
  }
  if (ringLevel >= 15 && beat % 2 === 0) {
    playHat(startTime, false);
  }
  if (ringLevel >= 28) {
    if (beat % 4 === 0) {
      dKick(startTime);
    }
    if (beat === 4 || beat === 12) {
      playClap(startTime);
    }
  }
  if (isFast) {
    playHat(startTime, false);
    if (beat === 6 || beat === 14) {
      dKick(startTime);
    }
    if (beat === 2 || beat === 10) {
      playBounceBass(startTime, magellanFreq(root), 0.12);
    }
  }
  const danger = dangerNow();
  if (danger > 0.45 && (danger > 0.75 || beat % 2 === 0)) {
    noiseHit(startTime, 0.025, 'highpass', 7500, 0.04 + 0.1 * danger, musicBus);
  }
}

// Música de los niveles 4 a 8: misma energía, identidad propia. Cada entrada (por índice de
// nivel) elige nota base, escala, progresión, instrumento principal, bajo, colchón y percusión.
const GAL_CFG = {
  3: {
    root: 220.0,
    scale: [0, 2, 3, 5, 7, 9, 10, 12],
    prog: [
      [0, [0, 3, 7]],
      [5, [0, 4, 7]],
      [3, [0, 4, 7]],
      [-2, [0, 4, 7]],
    ],
    lead: 'saw',
    pat: [0, 3, 6, 8, 11, 14],
    bass: 'reese',
    pad: 'pad',
    perc: 'tribal',
  }, // Centaurus A: La dórico, tambores
  4: {
    root: 277.18,
    scale: [0, 2, 3, 5, 7, 8, 11, 12],
    prog: [
      [0, [0, 3, 7]],
      [-4, [0, 4, 7]],
      [5, [0, 3, 7]],
      [7, [0, 4, 7]],
    ],
    lead: 'kal',
    pat: [0, 2, 4, 6, 8, 10, 12, 14],
    bass: 'bounce',
    pad: 'choir',
    perc: 'shaker',
  }, // Remolino: Do# menor armónica, en remolino
  5: {
    root: 329.63,
    scale: [0, 2, 4, 6, 7, 9, 11, 12],
    prog: [
      [0, [0, 4, 7]],
      [2, [0, 4, 7]],
      [-3, [0, 3, 7]],
      [-1, [0, 3, 7]],
    ],
    lead: 'bell',
    pat: [0, 2, 5, 8, 10, 13],
    bass: 'sub',
    pad: 'choir',
    perc: 'club',
  }, // Sombrero: Mi lidio, campanas
  6: {
    root: 174.61,
    scale: [0, 1, 4, 5, 7, 8, 10, 12],
    prog: [
      [0, [0, 4, 7]],
      [1, [0, 4, 7]],
      [0, [0, 4, 7]],
      [-2, [0, 3, 7]],
    ],
    lead: 'saw',
    pat: [0, 3, 6, 10, 12, 14],
    bass: 'reese',
    pad: 'pad',
    perc: 'club',
  }, // M87: Fa frigio dominante, oscuro
  7: {
    root: 207.65,
    scale: [0, 2, 3, 5, 7, 8, 10, 12],
    prog: [
      [0, [0, 3, 7]],
      [8, [0, 4, 7]],
      [3, [0, 4, 7]],
      [-2, [0, 4, 7]],
    ],
    lead: 'bell',
    pat: [0, 3, 6, 8, 11, 14],
    bass: 'reese',
    pad: 'choir',
    perc: 'tribal',
  }, // Sagitario A*: Sol# menor, épico
};
/**
 * Nota punteada de sierra filtrada.
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 * @param {number} freq Frecuencia, en Hz.
 * @param {number} gain Ganancia máxima.
 * @param {number} duration Duración, en segundos.
 */
function playPluckSaw(startTime, freq, gain, duration) {
  const oscillator = AC.createOscillator(),
    lowpass = AC.createBiquadFilter(),
    envelope = AC.createGain();
  oscillator.type = 'sawtooth';
  oscillator.frequency.value = freq;
  lowpass.type = 'lowpass';
  lowpass.Q.value = 5;
  lowpass.frequency.setValueAtTime(2600, startTime);
  lowpass.frequency.exponentialRampToValueAtTime(320, startTime + duration);
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + 0.005);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  oscillator.connect(lowpass);
  lowpass.connect(envelope);
  envelope.connect(musicBus);
  envelope.connect(echoBus());
  oscillator.start(startTime);
  oscillator.stop(startTime + duration + 0.05);
}
/**
 * Tambor tom: baja rápido de tono hasta `freq`.
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 * @param {number} freq Frecuencia final, en Hz.
 * @param {number} gain Ganancia máxima.
 */
function playTom(startTime, freq, gain) {
  const oscillator = AC.createOscillator(),
    envelope = AC.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(freq * 1.7, startTime);
  oscillator.frequency.exponentialRampToValueAtTime(freq, startTime + 0.12);
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + 0.005);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.32);
  oscillator.connect(envelope);
  envelope.connect(musicBus);
  oscillator.start(startTime);
  oscillator.stop(startTime + 0.35);
}
/**
 * Pulso sub grave.
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 * @param {number} freq Frecuencia, en Hz.
 * @param {number} gain Ganancia máxima.
 */
function playSubPulse(startTime, freq, gain) {
  const oscillator = AC.createOscillator(),
    envelope = AC.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.value = freq;
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + 0.01);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.3);
  oscillator.connect(envelope);
  envelope.connect(musicBus);
  oscillator.start(startTime);
  oscillator.stop(startTime + 0.32);
}
/**
 * Música genérica de los niveles 4 a 8, según su configuración en `GAL_CFG`.
 *
 * @param {number} stepIndex Paso de la música, en semicorcheas desde el inicio.
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 * @param {object} config Configuración del nivel (de `GAL_CFG`).
 */
function stepGalaxy(stepIndex, startTime, config) {
  const bar = Math.floor(stepIndex / 16),
    [root, tones] = config.prog[Math.floor(bar / 2) % 4],
    beat = stepIndex % 16,
    ringLevel = lv(),
    isFast = andFast || (state !== 'play' && ringLevel >= 31);
  const galaxyFreq = semitone => (config.root / 2) * Math.pow(2, semitone / 12);
  if (stepIndex % 32 === 0) {
    const chord = [galaxyFreq(root - 12), ...tones.map(x => galaxyFreq(root + x))];
    if (config.pad === 'choir') {
      playChoir(startTime, chord, 32 * STEP, 0.045);
    } else {
      pad(startTime, chord, 32 * STEP, 0.03, 700);
    }
  }
  if (isFast || config.pat.includes(beat)) {
    const noteIndex = ((isFast ? beat : config.pat.indexOf(beat)) + bar * 2) % config.scale.length,
      freq = galaxyFreq(root + config.scale[noteIndex] + (isFast ? 24 : 12));
    if (config.lead === 'bell') {
      playFmBell(startTime, freq, isFast ? 0.045 : 0.06, isFast ? 0.4 : 0.8);
    } else if (config.lead === 'kal') {
      playKalimba(startTime, freq, isFast ? 0.07 : 0.08, isFast ? 0.3 : 0.5);
    } else {
      playPluckSaw(startTime, freq, isFast ? 0.045 : 0.06, isFast ? 0.18 : 0.3);
    }
  }
  if (config.bass === 'reese' && (beat === 0 || beat === 8)) {
    playReese(startTime, galaxyFreq(root - 24), 8 * STEP, 0.18);
  }
  if (config.bass === 'bounce' && beat % 4 === 2) {
    playBounceBass(startTime, galaxyFreq(root - 12), 0.16);
  }
  if (config.bass === 'sub' && (beat === 0 || beat === 6 || beat === 10)) {
    playSubPulse(startTime, galaxyFreq(root - 24), 0.3);
  }
  if (beat === 0 || beat === 8) {
    softKick(startTime, 0.7);
  }
  if (config.perc === 'tribal') {
    if (beat === 4 || beat === 12) {
      playTom(startTime, 110, 0.3);
    }
    if (beat === 14) {
      playTom(startTime, 150, 0.22);
    }
  } else if (config.perc === 'shaker') {
    if (beat % 2 === 1) {
      noiseHit(startTime, 0.035, 'bandpass', 6500, 0.05, musicBus);
    }
    if (beat === 4 || beat === 12) {
      noiseHit(startTime, 0.05, 'bandpass', 2800, 0.14, musicBus);
    }
  } else if (beat === 4 || beat === 12) {
    playClap(startTime);
  }
  if (ringLevel >= 15 && beat % 2 === 0) {
    playHat(startTime, false);
  }
  if (ringLevel >= 28) {
    if (beat % 4 === 0) {
      dKick(startTime);
    }
    if ((beat === 4 || beat === 12) && config.perc !== 'club') {
      playClap(startTime);
    }
  }
  if (isFast) {
    playHat(startTime, false);
    if (beat === 6 || beat === 14) {
      dKick(startTime);
    }
  }
  const danger = dangerNow();
  if (danger > 0.45 && (danger > 0.75 || beat % 2 === 0)) {
    noiseHit(startTime, 0.025, 'highpass', 7500, 0.04 + 0.1 * danger, musicBus);
  }
}

/**
 * Órgano de tubos con trémolo y eco.
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 * @param {number[]} freqs Frecuencias del acorde, en Hz.
 * @param {number} duration Duración, en segundos.
 * @param {number} gain Ganancia máxima.
 * @param {number} [brightness] Brillo del filtro, de 0 a 1.
 */
function organ(startTime, freqs, duration, gain, brightness) {
  const lowpass = AC.createBiquadFilter(),
    envelope = AC.createGain(),
    tremolo = AC.createOscillator(),
    tremoloGain = AC.createGain();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 900 + 2600 * (brightness || 0);
  lowpass.Q.value = 0.4;
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + Math.min(1.2, duration * 0.3));
  envelope.gain.setValueAtTime(gain, startTime + duration * 0.8);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.6);
  tremolo.frequency.value = 5.6;
  tremoloGain.gain.value = gain * 0.06;
  tremolo.connect(tremoloGain);
  tremoloGain.connect(envelope.gain);
  lowpass.connect(envelope);
  envelope.connect(musicBus);
  envelope.connect(echoBus());
  // tubos del órgano: fundamental y armónicos (8', 4', 2 2/3', 2')
  for (const freq of freqs) {
    for (const [harmonic, level] of [
      [1, 1],
      [2, 0.5],
      [3, 0.22],
      [4, 0.18],
      [0.5, 0.55],
    ]) {
      const oscillator = AC.createOscillator(),
        harmonicGain = AC.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = freq * harmonic;
      harmonicGain.gain.value = level;
      oscillator.connect(harmonicGain);
      harmonicGain.connect(lowpass);
      oscillator.start(startTime);
      oscillator.stop(startTime + duration + 0.7);
    }
  }
  tremolo.start(startTime);
  tremolo.stop(startTime + duration + 0.7);
}

/**
 * Cambia `andFast` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setAndFast(value) {
  andFast = value;
  return value;
}

/**
 * Cambia `dangerFlash` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setDangerFlash(value) {
  dangerFlash = value;
  return value;
}

/**
 * Cambia `kickQueue` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setKickQueue(value) {
  kickQueue = value;
  return value;
}

/**
 * Cambia `musicOn` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setMusicOn(value) {
  musicOn = value;
  return value;
}

/**
 * Cambia `musicStart` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setMusicStart(value) {
  musicStart = value;
  return value;
}

/**
 * Cambia `nextT` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setNextT(value) {
  nextT = value;
  return value;
}

/**
 * Cambia `riserOn` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setRiserOn(value) {
  riserOn = value;
  return value;
}

/**
 * Cambia `schedTimer` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setSchedTimer(value) {
  schedTimer = value;
  return value;
}

/**
 * Cambia `step` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setStep(value) {
  step = value;
  return value;
}

/**
 * Cambia `switchAt` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setSwitchAt(value) {
  switchAt = value;
  return value;
}

/**
 * Cambia `switchMsg` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setSwitchMsg(value) {
  switchMsg = value;
  return value;
}

/**
 * Cambia `tensT` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setTensT(value) {
  tensT = value;
  return value;
}

export {
  GAL_CFG,
  ROOT_A,
  STEP,
  SW_AT,
  TB,
  alarmTick,
  andFast,
  dKick,
  dangerFlash,
  dangerNow,
  echoBus,
  impact,
  kickQueue,
  lv,
  musicOn,
  musicStart,
  nextT,
  organ,
  riser,
  riserOn,
  schedTimer,
  softKick,
  step,
  stepAndromeda,
  stepEspacial,
  stepGalaxy,
  stepMagallanes,
  stepPhonk,
  stepSynthwave,
  switchAt,
  switchMsg,
  tensT,
  tensionOn,
  tensionSet,
};
