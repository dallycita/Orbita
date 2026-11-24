/**
 * Sonidos de la interfaz: notas de cristal al pasar y tocar botones, el ambiente de la pantalla de
 * inicio, el zumbido de la historia y los sonidos del espectáculo del inicio.
 */
import { AC, ROOT, master, noiseHit } from './engine.js';
import { settings } from '../core/settings.js';
import { echoBus } from './music-tracks.js';

/**
 * Sonido de cristal para las flechas: dos notas que suben (siguiente) o bajan (anterior).
 *
 * @param {number} direction Dirección: negativo baja, positivo sube.
 */
function uiGlass(direction) {
  if (!AC || settings.muted) {
    return;
  }
  try {
    const now = AC.currentTime,
      risingSteps = [12, 19],
      fallingSteps = [19, 12],
      steps = direction < 0 ? fallingSteps : risingSteps;
    uiTone(ROOT * Math.pow(2, steps[0] / 12), now, 1.1, 0.06);
    uiTone(ROOT * Math.pow(2, steps[1] / 12), now + 0.07, 1.3, 0.055);
    uiTone(ROOT * 2 * Math.pow(2, steps[1] / 12), now + 0.07, 0.7, 0.015);
  } catch (e) {}
}

/**
 * Enciende o apaga la música de misterio de los menús: un zumbido profundo que respira, notas de
 * cristal flotando y un viento cósmico. Encenderla dos veces no la duplica.
 *
 * @param {boolean} on Verdadero para encenderla (sube en 2,5 s); falso para apagarla (en 0,8 s).
 */
function homeAmbience(on) {
  if (!AC) {
    return;
  }
  try {
    const now = AC.currentTime;
    if (on && !ambience) {
      const g = AC.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(settings.muted ? 0.0001 : 0.9, now + 2.5);
      g.connect(master);
      const nodes = [];
      const lowpass = AC.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 260;
      lowpass.Q.value = 2;
      lowpass.connect(g);
      const lfo = AC.createOscillator(),
        lfoGain = AC.createGain();
      lfo.frequency.value = 0.07;
      lfoGain.gain.value = 160;
      lfo.connect(lfoGain);
      lfoGain.connect(lowpass.frequency);
      lfo.start(now);
      nodes.push(lfo);
      for (const [freq, waveType, level] of [
        [ROOT / 8, 'sine', 0.32],
        [(ROOT / 8) * 1.498, 'sine', 0.18],
        [(ROOT / 8) * 1.006, 'sawtooth', 0.08],
      ]) {
        const oscillator = AC.createOscillator(),
          oscillatorGain = AC.createGain();
        oscillator.type = waveType;
        oscillator.frequency.value = freq;
        oscillatorGain.gain.value = level;
        oscillator.connect(oscillatorGain);
        oscillatorGain.connect(lowpass);
        oscillator.start(now);
        nodes.push(oscillator);
      }
      const glass = AC.createGain();
      glass.gain.value = 0.018;
      glass.connect(g);
      glass.connect(echoBus());
      for (const [semitone, rate] of [
        [12, 0.11],
        [19, 0.07],
        [27, 0.05],
        [24, 0.13],
      ]) {
        const oscillator = AC.createOscillator(),
          oscillatorGain = AC.createGain(),
          tremolo = AC.createOscillator(),
          tremoloGain = AC.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = (ROOT / 2) * Math.pow(2, semitone / 12);
        oscillatorGain.gain.value = 0.5;
        tremolo.frequency.value = rate;
        tremoloGain.gain.value = 0.5;
        tremolo.connect(tremoloGain);
        tremoloGain.connect(oscillatorGain.gain);
        oscillator.connect(oscillatorGain);
        oscillatorGain.connect(glass);
        oscillator.start(now);
        tremolo.start(now);
        nodes.push(oscillator, tremolo);
      }
      ambience = { g, nodes };
    } else if (!on && ambience) {
      const fading = ambience;
      ambience = null;
      fading.g.gain.cancelScheduledValues(now);
      fading.g.gain.setValueAtTime(Math.max(fading.g.gain.value, 0.0001), now);
      fading.g.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
      fading.nodes.forEach(node => {
        try {
          node.stop(now + 0.9);
        } catch (e) {}
      });
    }
  } catch (e) {}
}

let ambience = null;

let uiBus = null;

let lastHoverTime = 0;

/**
 * Salida de los sonidos de interfaz, con eco de 0,27 segundos; se crea al primer uso.
 *
 * @returns {GainNode} Entrada de la salida.
 */
function uiOut() {
  if (uiBus) {
    return uiBus;
  }
  const busInput = AC.createGain(),
    delay = AC.createDelay(1),
    feedback = AC.createGain(),
    wet = AC.createGain();
  delay.delayTime.value = 0.27;
  feedback.gain.value = 0.35;
  wet.gain.value = 0.45;
  busInput.connect(master);
  busInput.connect(delay);
  delay.connect(feedback);
  feedback.connect(delay);
  delay.connect(wet);
  wet.connect(master);
  uiBus = busInput;
  return uiBus;
}

/**
 * Nota de cristal de la interfaz: ataque instantáneo y caída exponencial, con eco.
 *
 * @param {number} freq Frecuencia, en Hz.
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio (`AC.currentTime`).
 * @param {number} duration Duración, en segundos.
 * @param {number} gain Ganancia máxima.
 * @param {string} [type] Forma de onda; por defecto 'sine'.
 */
function uiTone(freq, startTime, duration, gain, type) {
  const oscillator = AC.createOscillator(),
    envelope = AC.createGain(),
    lowpass = AC.createBiquadFilter();
  oscillator.type = type || 'sine';
  oscillator.frequency.value = freq;
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 3200;
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + 0.006);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  oscillator.connect(lowpass);
  lowpass.connect(envelope);
  envelope.connect(uiOut());
  oscillator.start(startTime);
  oscillator.stop(startTime + duration + 0.05);
}

/**
 * Al pasar el puntero sobre un botón: una nota de cristal suave, distinta cada vez (como
 * máximo una cada 0,06 segundos).
 */
function uiHover() {
  if (!AC || settings.muted || AC.state !== 'running') {
    return;
  }
  try {
    const now = AC.currentTime;
    if (now - lastHoverTime < 0.06) {
      return;
    }
    lastHoverTime = now;
    const notes = [0, 3, 7, 10, 12, 15],
      semitone = notes[Math.floor(Math.random() * notes.length)] + 12;
    uiTone(ROOT * Math.pow(2, semitone / 12), now, 0.9, 0.045);
    uiTone(ROOT * 2 * Math.pow(2, semitone / 12), now + 0.01, 0.5, 0.012);
  } catch (e) {}
}

/**
 * Sonido de tocar un botón: una campana grave, o en Jugar, el agujero negro que "traga" el toque.
 *
 * @param {string} kind 'play' para los botones de jugar; cualquier otro valor, el sonido suave.
 */
function uiClick(kind) {
  if (!AC || settings.muted) {
    return;
  }
  try {
    const now = AC.currentTime;
    if (kind === 'play') {
      const oscillator = AC.createOscillator(),
        envelope = AC.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(260, now);
      oscillator.frequency.exponentialRampToValueAtTime(38, now + 0.9);
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(0.4, now + 0.02);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + 1);
      oscillator.connect(envelope);
      envelope.connect(master);
      oscillator.start(now);
      oscillator.stop(now + 1.05);
      noiseHit(now, 0.8, 'lowpass', 4000, 0.22, master, 90);
      uiTone(ROOT, now, 1.8, 0.08);
      uiTone(ROOT * Math.pow(2, 7 / 12), now + 0.06, 1.6, 0.05);
      uiTone(ROOT * 2, now + 0.12, 1.4, 0.035);
    } else {
      uiTone(ROOT / 2, now, 1.1, 0.1);
      uiTone((ROOT / 2) * Math.pow(2, 7 / 12), now + 0.03, 0.9, 0.05);
      const oscillator = AC.createOscillator(),
        envelope = AC.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(90, now);
      oscillator.frequency.exponentialRampToValueAtTime(48, now + 0.25);
      envelope.gain.setValueAtTime(0.25, now);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
      oscillator.connect(envelope);
      envelope.connect(master);
      oscillator.start(now);
      oscillator.stop(now + 0.32);
    }
  } catch (e) {}
}

// Sonido de la absorción en la presentación: showBus es su salida y bed el fondo continuo.
let showBus = null;

let bed = null;

/**
 * Salida de los sonidos de la absorción; se crea si no existe.
 *
 * @returns {GainNode} La salida.
 */
function showOut() {
  if (!showBus) {
    showBus = AC.createGain();
    showBus.gain.value = settings.muted ? 0 : 1;
    showBus.connect(master);
  }
  return showBus;
}

/**
 * Empieza el fondo de la absorción: un "inhalar" que nunca para, con la voz de Perseo y un
 * latido grave de presión gravitacional.
 */
function showStart() {
  if (!AC) {
    return;
  }
  try {
    const now = AC.currentTime;
    showStop(0.05);
    showBus = AC.createGain();
    showBus.gain.setValueAtTime(settings.muted ? 0 : 1, now);
    showBus.connect(master);
    const g = AC.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.38, now + 1.2);
    g.connect(showBus);
    const voiceGain = AC.createGain();
    voiceGain.gain.setValueAtTime(0.0001, now);
    voiceGain.gain.exponentialRampToValueAtTime(0.42, now + 1.8);
    voiceGain.connect(showBus);
    const nodes = perseusVoice(voiceGain, now);
    // Presión gravitacional: un latido grave, más sentido que escuchado.
    const pressureOsc = AC.createOscillator(),
      pressureGain = AC.createGain(),
      pulseLfo = AC.createOscillator(),
      pulseGain = AC.createGain();
    pressureOsc.type = 'sine';
    pressureOsc.frequency.value = 43;
    pressureGain.gain.value = 0.35;
    pulseLfo.frequency.value = 0.55;
    pulseGain.gain.value = 0.3;
    pulseLfo.connect(pulseGain);
    pulseGain.connect(pressureGain.gain);
    pressureOsc.connect(pressureGain);
    pressureGain.connect(g);
    pressureOsc.start(now);
    pulseLfo.start(now);
    nodes.push(pressureOsc, pulseLfo);
    const subOsc = AC.createOscillator(),
      subGain = AC.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.value = 31;
    subGain.gain.value = 0.4;
    subOsc.connect(subGain);
    subGain.connect(g);
    subOsc.start(now);
    nodes.push(subOsc);
    bed = { g, nodes };
  } catch (e) {}
}

/**
 * Apaga el fondo de la absorción con un desvanecido.
 *
 * @param {number} [fade] Duración del desvanecido, en segundos; por defecto 0,6.
 */
function showStop(fade) {
  if (!AC) {
    return;
  }
  try {
    const now = AC.currentTime,
      fadeTime = fade || 0.6;
    if (showBus) {
      const bus = showBus;
      showBus = null;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setValueAtTime(Math.max(bus.gain.value, 0.0001), now);
      bus.gain.exponentialRampToValueAtTime(0.0001, now + fadeTime);
    }
    if (bed) {
      const oldBed = bed;
      bed = null;
      oldBed.nodes.forEach(node => {
        try {
          node.stop(now + fadeTime + 0.1);
        } catch (e) {}
      });
    }
  } catch (e) {}
}

/**
 * Sonido de una roca que cae: sube de tono mientras acelera hacia el centro y se corta al
 * cruzar el horizonte de sucesos.
 *
 * @param {number} duration Duración de la caída, en segundos.
 * @param {number} pan Posición estéreo inicial, de -1 (izquierda) a 1 (derecha); termina al centro.
 */
function rockIn(duration, pan) {
  if (!AC || settings.muted) {
    return;
  }
  try {
    const now = AC.currentTime,
      out = showOut();
    let destination = out;
    if (AC.createStereoPanner) {
      const panner = AC.createStereoPanner();
      panner.pan.setValueAtTime(pan, now);
      panner.pan.linearRampToValueAtTime(0, now + duration);
      panner.connect(out);
      destination = panner;
    }
    // La "voz" de la roca se vuelve más aguda al caer (corrimiento al azul), hasta cortarse en el
    // horizonte.
    for (const [startFreq, endFreq, level, waveType] of [
      [55, 330, 0.2, 'sine'],
      [82, 495, 0.07, 'sine'],
      [110, 660, 0.03, 'triangle'],
    ]) {
      const oscillator = AC.createOscillator(),
        envelope = AC.createGain(),
        vibrato = AC.createOscillator(),
        vibratoGain = AC.createGain();
      oscillator.type = waveType;
      oscillator.frequency.setValueAtTime(startFreq, now);
      oscillator.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      vibrato.frequency.value = 5;
      vibratoGain.gain.value = startFreq * 0.02;
      vibrato.connect(vibratoGain);
      vibratoGain.connect(oscillator.frequency);
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(level, now + duration * 0.97);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.02);
      oscillator.connect(envelope);
      envelope.connect(destination);
      oscillator.start(now);
      vibrato.start(now);
      oscillator.stop(now + duration + 0.1);
      vibrato.stop(now + duration + 0.1);
    }
  } catch (e) {}
}

/**
 * Gran inhalación justo antes de tragarse la estrella: crece y se corta en seco.
 *
 * @param {number} duration Duración, en segundos.
 */
function bigSuck(duration) {
  if (!AC || settings.muted) {
    return;
  }
  try {
    const now = AC.currentTime,
      out = showOut();
    for (const [startFreq, endFreq, level, waveType, cutoff] of [
      [30, 90, 0.5, 'sine', 0],
      [45, 135, 0.18, 'sawtooth', 300],
      [60, 240, 0.06, 'sawtooth', 900],
    ]) {
      const oscillator = AC.createOscillator(),
        envelope = AC.createGain();
      oscillator.type = waveType;
      oscillator.frequency.setValueAtTime(startFreq, now);
      oscillator.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(level, now + duration * 0.98);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.02);
      if (cutoff) {
        const lowpass = AC.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.value = cutoff;
        oscillator.connect(lowpass);
        lowpass.connect(envelope);
      } else {
        oscillator.connect(envelope);
      }
      envelope.connect(out);
      oscillator.start(now);
      oscillator.stop(now + duration + 0.1);
    }
  } catch (e) {}
}

/**
 * "Voz" inspirada en la sonificación de la NASA del agujero negro del cúmulo de Perseo (2022):
 * un gemido grave que cambia lentamente de tono y de vocal.
 *
 * @param {AudioNode} destination Destino del sonido.
 * @param {number} startTime Momento de inicio, en segundos del reloj de audio.
 * @returns {OscillatorNode[]} Osciladores creados, para detenerlos después.
 */
function perseusVoice(destination, startTime) {
  const nodes = [];
  const formA = AC.createBiquadFilter(),
    formB = AC.createBiquadFilter(),
    mix = AC.createGain();
  formA.type = 'bandpass';
  formA.frequency.value = 420;
  formA.Q.value = 5;
  formB.type = 'bandpass';
  formB.frequency.value = 900;
  formB.Q.value = 7;
  mix.gain.value = 0.9;
  formA.connect(mix);
  formB.connect(mix);
  mix.connect(destination);
  // La "vocal" del gemido cambia despacio (ooo -> aaa).
  for (const [formant, rate, depth] of [
    [formA, 0.09, 160],
    [formB, 0.06, 300],
  ]) {
    const lfo = AC.createOscillator(),
      lfoGain = AC.createGain();
    lfo.frequency.value = rate;
    lfoGain.gain.value = depth;
    lfo.connect(lfoGain);
    lfoGain.connect(formant.frequency);
    lfo.start(startTime);
    nodes.push(lfo);
  }
  for (const [baseFreq, rate, depth, level] of [
    [ROOT / 8, 0.05, 0.09, 0.5],
    [(ROOT / 8) * 1.19, 0.037, 0.11, 0.32],
    [(ROOT / 16) * 1.5, 0.023, 0.07, 0.45],
    [(ROOT / 8) * 0.998, 0.061, 0.1, 0.28],
  ]) {
    const oscillator = AC.createOscillator(),
      oscillatorGain = AC.createGain(),
      lfo = AC.createOscillator(),
      lfoGain = AC.createGain();
    oscillator.type = 'sawtooth';
    oscillator.frequency.value = baseFreq;
    oscillatorGain.gain.value = level;
    lfo.frequency.value = rate;
    lfoGain.gain.value = baseFreq * depth;
    lfo.connect(lfoGain);
    lfoGain.connect(oscillator.frequency); // El tono se arrastra arriba y abajo.
    oscillator.connect(oscillatorGain);
    oscillatorGain.connect(formA);
    oscillatorGain.connect(formB);
    oscillator.start(startTime);
    lfo.start(startTime);
    nodes.push(oscillator, lfo);
  }
  return nodes;
}

/**
 * "Chirrido" inspirado en las ondas gravitacionales que detectó LIGO en 2015: sube de tono,
 * crece y se apaga de golpe (el "ringdown" tras la fusión).
 */
function gwChirp() {
  if (!AC || settings.muted) {
    return;
  }
  try {
    const now = AC.currentTime,
      out = showOut(),
      duration = 0.75;
    for (const [harmonic, level, waveType] of [
      [1, 0.55, 'sine'],
      [2, 0.14, 'sine'],
      [1, 0.08, 'triangle'],
    ]) {
      const oscillator = AC.createOscillator(),
        envelope = AC.createGain();
      oscillator.type = waveType;
      oscillator.frequency.setValueAtTime(32 * harmonic, now);
      oscillator.frequency.exponentialRampToValueAtTime(110 * harmonic, now + duration * 0.75);
      oscillator.frequency.exponentialRampToValueAtTime(320 * harmonic, now + duration);
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(level * 0.3, now + duration * 0.6);
      envelope.gain.exponentialRampToValueAtTime(level, now + duration * 0.98);
      envelope.gain.exponentialRampToValueAtTime(level * 0.2, now + duration + 0.06);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.35); // "ringdown"
      oscillator.connect(envelope);
      envelope.connect(out);
      oscillator.start(now);
      oscillator.stop(now + duration + 0.4);
    }
  } catch (e) {}
}

let droneNodes = null;

/**
 * Zumbido grave de fondo de la intro (55 Hz con una sierra levemente desafinada).
 *
 * @param {boolean} on true para encenderlo, false para apagarlo con un desvanecido.
 */
function introDrone(on) {
  if (!AC) {
    return;
  }
  try {
    const now = AC.currentTime;
    if (on) {
      const o = AC.createOscillator(),
        o2 = AC.createOscillator(),
        g = AC.createGain(),
        lowpass = AC.createBiquadFilter();
      o.type = 'sine';
      o.frequency.value = 55;
      o2.type = 'sawtooth';
      o2.frequency.value = 55.6;
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 220;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.22, now + 2.5);
      o.connect(g);
      o2.connect(lowpass);
      lowpass.connect(g);
      g.connect(master);
      o.start(now);
      o2.start(now);
      droneNodes = { o, o2, g };
    } else if (droneNodes) {
      const oldDrone = droneNodes;
      droneNodes = null;
      oldDrone.g.gain.cancelScheduledValues(now);
      oldDrone.g.gain.setValueAtTime(Math.max(oldDrone.g.gain.value, 0.0001), now);
      oldDrone.g.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
      oldDrone.o.stop(now + 0.7);
      oldDrone.o2.stop(now + 0.7);
    }
  } catch (e) {}
}

export {
  bigSuck,
  gwChirp,
  homeAmbience,
  introDrone,
  rockIn,
  showOut,
  showStart,
  showStop,
  uiClick,
  uiGlass,
  uiHover,
  uiOut,
  uiTone,
};
