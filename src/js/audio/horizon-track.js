/**
 * "Horizonte de sucesos": la banda sonora del Sistema solar, sintetizada con Web Audio paso a paso
 * (stepCosmos). Es una persecución con dos personajes: el agujero negro (zumbido que late y un
 * motivo que cae medio tono, cada vez más seguido) y la Tierra (frase de cristal que corre).
 * Debajo, una escala de Shepard que sube sin fin; todo con reverberación de varios segundos.
 */
import { AC, NOISE, ROOT, musicBus, noiseHit } from './engine.js';
import { STEP, andFast, dangerNow, lv, organ, riserOn, softKick } from './music-tracks.js';
import { state } from '../core/state.js';
import { GOAL } from '../data/levels.js';

/** Estado del sintetizador: nodos de reverberación, zumbido, bus y sección actual. */
let hzS = null;
/**
 * Crea el estado del sintetizador la primera vez, o de nuevo si cambió el contexto de audio.
 *
 * @returns {object} El estado hzS.
 */
function ensureHorizonSynth() {
  if (hzS && hzS.ac === AC) {
    return hzS;
  }
  const bufferLength = Math.floor(AC.sampleRate * 6.5),
    impulse = AC.createBuffer(2, bufferLength, AC.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const samples = impulse.getChannelData(channel);
    for (let i = 0; i < bufferLength; i++) {
      const x = i / bufferLength;
      samples[i] = (Math.random() * 2 - 1) * Math.pow(1 - x, 3.2) * (i < 400 ? i / 400 : 1);
    }
  }
  const rev = AC.createConvolver();
  rev.buffer = impulse;
  const lowpass = AC.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 3800;
  const output = AC.createGain();
  output.gain.value = 0.85;
  rev.connect(lowpass);
  lowpass.connect(output);
  hzS = { ac: AC, rev, shep: 0, drone: null };
  output.connect(getHorizonBus());
  return hzS;
}
/**
 * Conecta un sonido a la salida: una parte directa y otra a la reverberación.
 *
 * @param {AudioNode} node Sonido que se conecta.
 * @param {number} dry Volumen directo, de 0 a 1.
 * @param {number} wet Volumen hacia la reverberación, de 0 a 1.
 */
function connectWithReverb(node, dry, wet) {
  const dryGain = AC.createGain(),
    wetGain = AC.createGain();
  dryGain.gain.value = dry;
  wetGain.gain.value = wet;
  node.connect(dryGain);
  node.connect(wetGain);
  dryGain.connect(getHorizonBus());
  wetGain.connect(ensureHorizonSynth().rev);
}
// el agujero negro: un zumbido continuo con dos voces casi iguales que "laten" entre sí
function startHorizonDrone() {
  const synth = ensureHorizonSynth();
  if (synth.drone) {
    return;
  }
  const now = AC.currentTime,
    g = AC.createGain(),
    lp = AC.createBiquadFilter();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.08, now + 4);
  lp.type = 'lowpass';
  lp.frequency.value = 260;
  lp.Q.value = 3;
  lp.connect(g);
  connectWithReverb(g, 0.8, 0.5);
  const f = ROOT / 4,
    oA = AC.createOscillator(),
    oB = AC.createOscillator(),
    oS = AC.createOscillator(),
    subGain = AC.createGain();
  oA.type = 'sawtooth';
  oB.type = 'sawtooth';
  oA.frequency.value = f;
  oB.frequency.value = f * 1.004;
  oS.type = 'sine';
  oS.frequency.value = f / 2;
  subGain.gain.value = 0.9;
  oA.connect(lp);
  oB.connect(lp);
  oS.connect(subGain);
  subGain.connect(g);
  [oA, oB, oS].forEach(oscillator => oscillator.start(now));
  synth.drone = { g, lp, oA, oB, oS, f };
}
/**
 * Apaga el zumbido del agujero negro.
 *
 * @param {boolean} quick Apagarlo casi al instante en vez de con un desvanecido.
 */
function hzDroneStop(quick) {
  if (!hzS || !hzS.drone) {
    return;
  }
  const drone = hzS.drone;
  hzS.drone = null;
  hzS.sec = null;
  try {
    const now = AC.currentTime,
      fadeTime = quick ? 0.08 : 1.2;
    drone.g.gain.cancelScheduledValues(now);
    drone.g.gain.setValueAtTime(Math.max(drone.g.gain.value, 0.0001), now);
    drone.g.gain.exponentialRampToValueAtTime(0.0001, now + fadeTime);
    [drone.oA, drone.oB, drone.oS].forEach(oscillator => oscillator.stop(now + fadeTime + 0.1));
  } catch (error) {}
}
// el motivo de la gravedad: dos notas graves y pesadas; la segunda cae medio tono
function playGravityMotif(startTime, frequency, gain) {
  for (const [noteFrequency, delay, duration] of [
    [frequency, 0, 0.55],
    [frequency * Math.pow(2, -1 / 12), 0.32, 1.6],
  ]) {
    const noteStart = startTime + delay,
      envelope = AC.createGain(),
      lowpass = AC.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.Q.value = 2;
    lowpass.frequency.setValueAtTime(1500, noteStart);
    lowpass.frequency.exponentialRampToValueAtTime(220, noteStart + duration);
    envelope.gain.setValueAtTime(0.0001, noteStart);
    envelope.gain.exponentialRampToValueAtTime(gain, noteStart + 0.025);
    envelope.gain.exponentialRampToValueAtTime(0.0001, noteStart + duration);
    lowpass.connect(envelope);
    connectWithReverb(envelope, 0.9, 0.45);
    for (const detune of [-9, 9]) {
      const oscillator = AC.createOscillator();
      oscillator.type = 'sawtooth';
      oscillator.frequency.value = noteFrequency;
      oscillator.detune.value = detune;
      oscillator.connect(lowpass);
      oscillator.start(noteStart);
      oscillator.stop(noteStart + duration + 0.05);
    }
    const sub = AC.createOscillator(),
      subGain = AC.createGain();
    sub.type = 'sine';
    sub.frequency.value = noteFrequency / 2;
    subGain.gain.setValueAtTime(0.0001, noteStart);
    subGain.gain.exponentialRampToValueAtTime(gain * 1.4, noteStart + 0.02);
    subGain.gain.exponentialRampToValueAtTime(0.0001, noteStart + duration);
    sub.connect(subGain);
    subGain.connect(getHorizonBus());
    sub.start(noteStart);
    sub.stop(noteStart + duration + 0.05);
  }
}
// la Tierra: cristal frágil, mucho eco
function playGlassNote(startTime, frequency, gain, duration) {
  const envelope = AC.createGain();
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + 0.005);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  connectWithReverb(envelope, 0.5, 0.9);
  for (const [ratio, level] of [
    [1, 1],
    [3, 0.12],
    [4.01, 0.06],
  ]) {
    const oscillator = AC.createOscillator(),
      partialGain = AC.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency * ratio;
    partialGain.gain.value = level;
    oscillator.connect(partialGain);
    partialGain.connect(envelope);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.05);
  }
}
// El tono que sube sin fin (escala de Shepard–Risset): siete voces separadas por octavas suben
// juntas; las de los extremos suenan bajito, así que el oído no nota dónde vuelve a empezar.
function playShepardTone(startTime, duration, gain, rate) {
  const synth = ensureHorizonSynth(),
    startPosition = synth.shep,
    bellCurve = x => Math.exp(-Math.pow((x - 3.5) / 1.25, 2));
  for (let i = 0; i < 7; i++) {
    const fromOctave = (i + startPosition) % 7,
      toOctave = fromOctave + rate;
    if (toOctave >= 7) {
      continue;
    }
    const oscillator = AC.createOscillator(),
      envelope = AC.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(55 * Math.pow(2, fromOctave), startTime);
    oscillator.frequency.exponentialRampToValueAtTime(
      55 * Math.pow(2, toOctave),
      startTime + duration,
    );
    envelope.gain.setValueAtTime(0.0001, startTime);
    envelope.gain.linearRampToValueAtTime(gain * bellCurve(fromOctave), startTime + 0.03);
    envelope.gain.linearRampToValueAtTime(gain * bellCurve(toOctave), startTime + duration);
    envelope.gain.linearRampToValueAtTime(0.0001, startTime + duration + 0.04);
    oscillator.connect(envelope);
    connectWithReverb(envelope, 0.35, 0.8);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.06);
  }
  synth.shep = (startPosition + rate) % 7;
}
/**
 * Bus propio de la banda sonora con compresión, para que suene llena y fuerte.
 *
 * @returns {AudioNode} Entrada del bus (se crea una vez por contexto de audio).
 */
function getHorizonBus() {
  const synth = ensureHorizonSynth();
  if (synth.bus) {
    return synth.bus;
  }
  const busInput = AC.createGain(),
    compressor = AC.createDynamicsCompressor(),
    output = AC.createGain();
  compressor.threshold.value = -20;
  compressor.knee.value = 8;
  compressor.ratio.value = 3.5;
  compressor.attack.value = 0.01;
  compressor.release.value = 0.25;
  busInput.connect(compressor);
  compressor.connect(output);
  output.gain.value = 1.6;
  output.connect(musicBus);
  synth.bus = busInput;
  return busInput;
}
/**
 * Coloca un sonido a la izquierda o a la derecha, si el navegador lo permite.
 *
 * @param {AudioNode} node Sonido.
 * @param {number} pan De -1 (izquierda) a 1 (derecha).
 * @returns {AudioNode} El nodo que hay que conectar después.
 */
function panNode(node, pan) {
  if (!AC.createStereoPanner) {
    return node;
  }
  const panner = AC.createStereoPanner();
  panner.pan.value = pan;
  node.connect(panner);
  return panner;
}
// cuerdas graves en staccato (spiccato): el motor de la persecución
function playStaccatoString(startTime, frequency, gain, pan, noteLength) {
  const envelope = AC.createGain(),
    lowpass = AC.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.Q.value = 1.2;
  lowpass.frequency.setValueAtTime(2600, startTime);
  lowpass.frequency.exponentialRampToValueAtTime(500, startTime + noteLength);
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + 0.008);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + noteLength);
  lowpass.connect(envelope);
  const pannedOutput = panNode(envelope, pan);
  connectWithReverb(pannedOutput, 0.9, 0.25);
  for (const detune of [-11, 0, 9]) {
    const oscillator = AC.createOscillator();
    oscillator.type = 'sawtooth';
    oscillator.frequency.value = frequency;
    oscillator.detune.value = detune;
    oscillator.connect(lowpass);
    oscillator.start(startTime);
    oscillator.stop(startTime + noteLength + 0.03);
  }
}
// "braam": un golpe de metales graves, enorme, como una sirena de barco en el espacio
function playBraam(startTime, frequency, gain, duration) {
  const envelope = AC.createGain(),
    lowpass = AC.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.Q.value = 4;
  lowpass.frequency.setValueAtTime(180, startTime);
  lowpass.frequency.exponentialRampToValueAtTime(1700, startTime + 0.35);
  lowpass.frequency.exponentialRampToValueAtTime(260, startTime + duration);
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + 0.06);
  envelope.gain.setValueAtTime(gain * 0.8, startTime + duration * 0.4);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  lowpass.connect(envelope);
  connectWithReverb(envelope, 0.8, 0.6);
  for (const [ratio, detune] of [
    [0.5, -6],
    [0.5, 7],
    [1, -4],
    [1, 5],
    [1.5, 0],
    [2, 3],
  ]) {
    const oscillator = AC.createOscillator();
    oscillator.type = 'sawtooth';
    oscillator.frequency.value = frequency * ratio;
    oscillator.detune.value = detune;
    oscillator.connect(lowpass);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.05);
  }
  const sub = AC.createOscillator(),
    subGain = AC.createGain();
  sub.type = 'sine';
  sub.frequency.value = frequency / 2;
  subGain.gain.setValueAtTime(0.0001, startTime);
  subGain.gain.exponentialRampToValueAtTime(gain * 1.6, startTime + 0.05);
  subGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  sub.connect(subGain);
  subGain.connect(getHorizonBus());
  sub.start(startTime);
  sub.stop(startTime + duration + 0.05);
}
// cuerdas agudas en trémolo: el nervio, la ansiedad (un racimo disonante que tiembla)
function playStringTremolo(startTime, frequencies, duration, gain) {
  const envelope = AC.createGain(),
    tremoloLfo = AC.createOscillator(),
    tremoloDepth = AC.createGain(),
    lowpass = AC.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 5200;
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + duration * 0.5);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.2);
  const amp = AC.createGain();
  amp.gain.value = 0.5;
  tremoloLfo.frequency.value = 13;
  tremoloDepth.gain.value = 0.5;
  tremoloLfo.connect(tremoloDepth);
  tremoloDepth.connect(amp.gain);
  lowpass.connect(amp);
  amp.connect(envelope);
  connectWithReverb(envelope, 0.6, 0.7);
  frequencies.forEach((frequency, i) => {
    const oscillator = AC.createOscillator();
    oscillator.type = 'sawtooth';
    oscillator.frequency.value = frequency;
    oscillator.detune.value = i % 2 ? 6 : -6;
    oscillator.connect(lowpass);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.25);
  });
  tremoloLfo.start(startTime);
  tremoloLfo.stop(startTime + duration + 0.25);
}
// coro lejano: la inmensidad del espacio
function playChoir(startTime, frequencies, duration, gain) {
  const formantLow = AC.createBiquadFilter(),
    formantHigh = AC.createBiquadFilter(),
    envelope = AC.createGain();
  formantLow.type = 'bandpass';
  formantLow.frequency.value = 600;
  formantLow.Q.value = 5;
  formantHigh.type = 'bandpass';
  formantHigh.frequency.value = 1040;
  formantHigh.Q.value = 7;
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + duration * 0.45);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.4);
  formantLow.connect(envelope);
  formantHigh.connect(envelope);
  connectWithReverb(envelope, 0.5, 0.9);
  for (const frequency of frequencies) {
    const oscillator = AC.createOscillator(),
      vibrato = AC.createOscillator(),
      vibratoDepth = AC.createGain();
    oscillator.type = 'sawtooth';
    oscillator.frequency.value = frequency;
    vibrato.frequency.value = 4.8 + Math.random();
    vibratoDepth.gain.value = frequency * 0.007;
    vibrato.connect(vibratoDepth);
    vibratoDepth.connect(oscillator.frequency);
    oscillator.connect(formantLow);
    oscillator.connect(formantHigh);
    oscillator.start(startTime);
    vibrato.start(startTime);
    oscillator.stop(startTime + duration + 0.45);
    vibrato.stop(startTime + duration + 0.45);
  }
}
// tambores épicos (taiko) con mucha sala, platillo al revés y golpe de platillo
function playTaiko(startTime, gain) {
  const oscillator = AC.createOscillator(),
    envelope = AC.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(140, startTime);
  oscillator.frequency.exponentialRampToValueAtTime(48, startTime + 0.3);
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + 0.004);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.55);
  oscillator.connect(envelope);
  connectWithReverb(envelope, 1, 0.35);
  oscillator.start(startTime);
  oscillator.stop(startTime + 0.6);
  const noise = AC.createBufferSource();
  noise.buffer = NOISE;
  const bandpass = AC.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.value = 220;
  bandpass.Q.value = 0.8;
  const noiseGain = AC.createGain();
  noiseGain.gain.setValueAtTime(gain * 0.5, startTime);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.12);
  noise.connect(bandpass);
  bandpass.connect(noiseGain);
  connectWithReverb(noiseGain, 1, 0.4);
  noise.start(startTime);
  noise.stop(startTime + 0.15);
}
/** Platillo al revés: ruido que crece hasta el tiempo startTime + duration (segundos de AC). */
function playReverseCymbal(startTime, duration, gain) {
  const noise = AC.createBufferSource();
  noise.buffer = NOISE;
  noise.loop = true;
  const highpass = AC.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.setValueAtTime(1500, startTime);
  highpass.frequency.exponentialRampToValueAtTime(7000, startTime + duration);
  const envelope = AC.createGain();
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + duration);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.03);
  noise.connect(highpass);
  highpass.connect(envelope);
  connectWithReverb(envelope, 0.7, 0.5);
  noise.start(startTime);
  noise.stop(startTime + duration + 0.05);
}
/** Golpe de platillo: ruido agudo que se apaga en unos 2 segundos. */
function playCrash(startTime, gain) {
  const noise = AC.createBufferSource();
  noise.buffer = NOISE;
  const highpass = AC.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 4500;
  const envelope = AC.createGain();
  envelope.gain.setValueAtTime(gain, startTime);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 2.2);
  noise.connect(highpass);
  highpass.connect(envelope);
  connectWithReverb(envelope, 0.7, 0.6);
  noise.start(startTime);
  noise.stop(startTime + 2.3);
}
/** Caja del Horizonte: un golpe corto de ruido de banda (~1900 Hz). */
function playSnare(startTime, gain) {
  noiseHit(startTime, 0.09, 'bandpass', 1900, gain, getHorizonBus());
}
// cuerdas: 3-3-2, el pulso de la persecución
const STRING_OSTINATO = [0, 0, 0, 12, 0, 0, 12, 0, 0, 0, 0, 12, 0, 7, 3, 0];
const ACCENT_STEPS = new Set([0, 3, 6, 8, 11, 14]);
// ---- la melodía que cambia: un mismo motivo (pegadizo) que se transforma por secciones ----
// Escala de Sol# menor en grados (0 = Sol#). El motivo se "secuencia" sobre los acordes: misma
// forma, otra altura.
const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10];
// Grado de la escala (`MINOR_SCALE`) a semitonos sobre Sol#, con octavas.
const degreeToSemitones = degree => {
  const octave = Math.floor(degree / 7),
    scaleStep = ((degree % 7) + 7) % 7;
  return MINOR_SCALE[scaleStep] + 12 * octave;
};
// el gancho (32 pasos, ritmo 3-3-2): sube, respira y cae al final, como la gravedad que te jala
const HOOK_A = {
  0: 7,
  3: 9,
  6: 11,
  8: 10,
  11: 9,
  14: 7,
  16: 6,
  19: 7,
  22: 9,
  24: 7,
  27: 6,
  30: 4,
};
// la respuesta: misma forma, pero termina hacia arriba (la Tierra todavía puede escapar)
const HOOK_B = {
  0: 7,
  3: 9,
  6: 11,
  8: 10,
  11: 9,
  14: 7,
  16: 9,
  19: 10,
  22: 11,
  24: 12,
  27: 11,
  30: 14,
};
// la versión lenta (para el respiro): las mismas notas clave, largas
const HOOK_SLOW = { 0: 7, 8: 9, 16: 11, 24: 13 };
// acordes: oscuros al principio; épicos (i – bVI – bIII – bVII) cuando suena el gancho; con bII en
// el respiro
const CHORD_PROGRESSIONS = {
  dark: [
    [0, 0],
    [5, 5],
    [1, 1],
    [4, 4],
  ],
  epic: [
    [0, 0],
    [5, 5],
    [2, 2],
    [6, 6],
  ],
  fall: [
    [5, 5],
    [6, 6],
    [0, 0],
    [0, 0],
  ],
};
const TRIADS = {
  0: [0, 3, 7],
  5: [0, 4, 7],
  2: [0, 4, 7],
  6: [0, 4, 7],
  1: [0, 4, 7],
  4: [0, 3, 7],
};
// patrones de cuerdas distintos para cada sección
const OSTINATOS = {
  a: [0, 0, 0, 12, 0, 0, 12, 0, 0, 0, 0, 12, 0, 7, 3, 0],
  b: [0, 0, 7, 0, 0, 7, 0, 12, 0, 0, 7, 0, 10, 7, 3, 7],
  c: [0, 12, 0, 12, 7, 12, 0, 12, 0, 12, 0, 12, 10, 12, 7, 12],
};
/**
 * Elige la sección de la música según qué tan lejos va el jugador.
 *
 * @param {number} ringLevel Nivel de anillo alcanzado.
 * @param {boolean} isFast Si está el tramo final rápido (clímax).
 * @returns {string} 'vacio', 'caza', 'eco', 'respiro', 'carrera' o 'climax'.
 */
function pickSection(ringLevel, isFast) {
  if (isFast) {
    return 'climax';
  }
  if (ringLevel < 7) {
    return 'vacio';
  }
  if (ringLevel < 15) {
    return 'caza';
  }
  if (ringLevel < 23) {
    return 'eco';
  }
  if (ringLevel < 28) {
    return 'respiro';
  }
  return 'carrera';
}
// voz principal: un sintetizador cálido parecido a cuerdas/metal suave, con vibrato que llega tarde
function playLead(startTime, frequency, gain, duration, brightness, pan) {
  const envelope = AC.createGain(),
    lowpass = AC.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.Q.value = 2;
  lowpass.frequency.setValueAtTime(700 + 2200 * brightness, startTime);
  lowpass.frequency.linearRampToValueAtTime(1100 + 3600 * brightness, startTime + 0.08);
  lowpass.frequency.exponentialRampToValueAtTime(600 + 1200 * brightness, startTime + duration);
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + 0.02);
  envelope.gain.setValueAtTime(gain * 0.85, startTime + duration * 0.6);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  lowpass.connect(envelope);
  connectWithReverb(panNode(envelope, pan || 0), 0.8, 0.6);
  const vibrato = AC.createOscillator(),
    vibratoDepth = AC.createGain();
  vibrato.frequency.value = 5.4;
  vibratoDepth.gain.setValueAtTime(0, startTime);
  vibratoDepth.gain.linearRampToValueAtTime(
    frequency * 0.008,
    startTime + Math.min(0.35, duration * 0.6),
  );
  vibrato.connect(vibratoDepth);
  for (const [waveType, detune] of [
    ['sawtooth', -7],
    ['sawtooth', 7],
    ['square', 0],
  ]) {
    const oscillator = AC.createOscillator();
    oscillator.type = waveType;
    oscillator.frequency.value = frequency;
    oscillator.detune.value = detune;
    vibratoDepth.connect(oscillator.frequency);
    oscillator.connect(lowpass);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.05);
  }
  vibrato.start(startTime);
  vibrato.stop(startTime + duration + 0.05);
}
/**
 * Programa un paso (semicorchea) de la banda sonora del Sistema solar.
 *
 * @param {number} stepIndex Número de paso desde que empezó la canción.
 * @param {number} startTime Momento en que suena el paso, en segundos del reloj de audio (AC).
 */
function stepCosmos(stepIndex, startTime) {
  ensureHorizonSynth();
  getHorizonBus();
  if (!hzS.drone) {
    startHorizonDrone();
  }
  const barStep = stepIndex % 16,
    phraseStep = stepIndex % 32,
    phrase = Math.floor(stepIndex / 32),
    ringLevel = lv(),
    progress = Math.min(1, ringLevel / GOAL);
  const isFast = andFast || (state !== 'play' && ringLevel >= 31),
    danger = dangerNow(),
    pitchDrop = 1 - 0.03 * danger;
  const section = pickSection(ringLevel, isFast),
    keyShift = isFast ? 2 : 0; // el clímax sube un tono: la sensación de "despegar"
  const progression =
    CHORD_PROGRESSIONS[
      section === 'vacio' || section === 'respiro'
        ? section === 'respiro'
          ? 'fall'
          : 'dark'
        : 'epic'
    ];
  const [chordDegree] = progression[phrase % 4],
    triad = TRIADS[chordDegree] || [0, 3, 7],
    rootDegree = degreeToSemitones(chordDegree);
  const toFrequency = semitones =>
    (ROOT / 2) * Math.pow(2, (semitones + keyShift) / 12) * pitchDrop;
  const isRolling = riserOn && phraseStep >= 16 && phraseStep < 28,
    isSilent = riserOn && phraseStep >= 28;
  // cambio de sección: golpe de platillo al entrar en una sección intensa
  if (barStep === 0 && hzS.sec !== section) {
    const previousSection = hzS.sec;
    hzS.sec = section;
    if (previousSection && (section === 'caza' || section === 'eco' || section === 'carrera')) {
      playCrash(startTime, 0.22);
      playBraam(startTime, toFrequency(rootDegree - 24), 0.14, 2.4);
    }
  }
  // el zumbido del agujero negro
  if (stepIndex % 4 === 0 && hzS.drone) {
    const drone = hzS.drone;
    drone.oB.frequency.setTargetAtTime(
      drone.f * pitchDrop * (1.003 + 0.02 * danger + 0.006 * progress),
      startTime,
      0.3,
    );
    drone.oA.frequency.setTargetAtTime(drone.f * pitchDrop, startTime, 0.3);
    drone.oS.frequency.setTargetAtTime((drone.f * pitchDrop) / 2, startTime, 0.3);
    drone.lp.frequency.setTargetAtTime(
      isSilent ? 120 : 220 + 900 * Math.max(danger, progress * 0.6) + (isFast ? 700 : 0),
      startTime,
      0.25,
    );
    drone.g.gain.setTargetAtTime(
      isSilent
        ? 0.0001
        : (0.05 + 0.07 * progress + 0.09 * danger + (isFast ? 0.05 : 0)) *
            (section === 'respiro' ? 0.45 : 1),
      startTime,
      isSilent ? 0.05 : 0.4,
    );
  }
  // el tono que sube sin fin (más presente en el respiro: la tensión no se va)
  if (barStep === 0 && ringLevel >= 6) {
    playShepardTone(
      startTime,
      16 * STEP,
      (0.006 +
        0.02 * progress +
        0.03 * danger +
        (isFast ? 0.02 : 0) +
        (section === 'respiro' ? 0.02 : 0)) *
        (isSilent ? 1.6 : 1),
      0.05 + 0.14 * danger + 0.04 * progress + (isFast ? 0.1 : 0),
    );
  }
  if (isRolling) {
    const rollStep = phraseStep - 16,
      snareEvery = rollStep < 6 ? 2 : 1;
    if (rollStep % snareEvery === 0) {
      playSnare(startTime, 0.05 + 0.035 * rollStep);
    }
    if (rollStep === 0) {
      playReverseCymbal(startTime, 12 * STEP, 0.12);
    }
  }
  if (isSilent) {
    return;
  }
  if (andFast && phraseStep === 0 && !hzS.crashed) {
    hzS.crashed = true;
    playCrash(startTime, 0.5);
    playBraam(startTime, toFrequency(rootDegree - 12), 0.2, 3.2);
  }
  // armonía: coro y órgano, cada dos compases (siguen los acordes)
  if (phraseStep === 0) {
    const chordFrequencies = [
      toFrequency(rootDegree - 12),
      ...triad.map(interval => toFrequency(rootDegree + interval)),
    ];
    playChoir(
      startTime,
      chordFrequencies.map(frequency => frequency * 2),
      32 * STEP,
      (0.03 + 0.02 * progress) * (section === 'respiro' ? 1.6 : 1) + (isFast ? 0.03 : 0),
    );
    organ(
      startTime,
      chordFrequencies,
      32 * STEP,
      (0.016 + 0.022 * progress + (isFast ? 0.03 : 0)) * (section === 'respiro' ? 0.5 : 1),
      progress * 0.7 + (isFast ? 0.4 : 0),
    );
  }
  if (ringLevel >= 12 && stepIndex % 64 === 48 && section !== 'respiro') {
    playReverseCymbal(startTime, 16 * STEP, 0.05 + 0.05 * progress);
  }
  // el perseguidor: dos notas que caen, cada vez más seguido; con metales desde la mitad
  const pullEvery = isFast ? 16 : danger > 0.6 || ringLevel >= 34 ? 16 : ringLevel >= 18 ? 32 : 64;
  if (stepIndex % pullEvery === 0) {
    playGravityMotif(
      startTime,
      toFrequency(rootDegree - 12 + 3),
      (0.05 + 0.04 * progress + 0.05 * danger) * (isFast ? 1.2 : 1),
    );
    if (ringLevel >= 16 && section !== 'respiro') {
      playBraam(
        startTime,
        toFrequency(rootDegree - 24 + 3),
        0.08 + 0.07 * progress + 0.06 * danger + (isFast ? 0.06 : 0),
        isFast ? 1.5 : 2.6,
      );
    }
  }
  // cuerdas en staccato: cada sección con su propio patrón
  const ostinato =
    section === 'climax' || section === 'carrera'
      ? OSTINATOS.c
      : section === 'eco'
        ? OSTINATOS.b
        : OSTINATOS.a;
  if (section !== 'vacio' && section !== 'respiro') {
    const playsEveryStep = ringLevel >= 14 || isFast,
      isAccent = ACCENT_STEPS.has(barStep);
    if (playsEveryStep || isAccent) {
      const frequency = toFrequency(rootDegree - 12 + ostinato[barStep]);
      playStaccatoString(
        startTime,
        frequency,
        (isAccent ? 0.07 : 0.035) *
          (0.7 + 0.4 * progress) *
          (isFast ? 1.35 : 1) *
          (1 + 0.4 * danger),
        -0.25,
        isAccent ? 0.22 : 0.13,
      );
      if (ringLevel >= 24 || isFast) {
        playStaccatoString(
          startTime,
          frequency * 2,
          (isAccent ? 0.04 : 0.02) * (isFast ? 1.3 : 1),
          0.3,
          0.12,
        );
      }
    }
  } else if (section === 'respiro' && barStep % 8 === 0) {
    playStaccatoString(startTime, toFrequency(rootDegree - 12), 0.05, -0.2, 0.5);
  } // en el respiro, solo un pulso lento
  // LA MELODÍA: el mismo gancho, contado de otra forma en cada sección
  const hook = phrase % 2 === 0 ? HOOK_A : HOOK_B,
    hookShift = chordDegree; // se mueve con los acordes (secuencia)
  const hookNote = (H, hookStep) =>
    H[hookStep] !== undefined ? degreeToSemitones(H[hookStep] + hookShift) : null;
  if (section === 'vacio') {
    // fragmentos: solo el inicio del gancho, lejano, en cristal
    if (phrase % 2 === 0 && (phraseStep === 0 || phraseStep === 3 || phraseStep === 6)) {
      const noteDegree = hookNote(HOOK_A, phraseStep);
      playGlassNote(startTime, toFrequency(noteDegree), 0.03, 1.8);
    }
  } else if (section === 'caza') {
    // el gancho completo, en cristal
    const noteDegree = hookNote(hook, phraseStep);
    if (noteDegree !== null) {
      playGlassNote(startTime, toFrequency(noteDegree), 0.034 + 0.01 * progress, 1.1);
    }
  } else if (section === 'eco') {
    // lo canta una voz cálida, y el cristal le responde una octava arriba
    const noteDegree = hookNote(hook, phraseStep);
    if (noteDegree !== null) {
      playLead(
        startTime,
        toFrequency(noteDegree),
        0.04,
        phraseStep % 8 === 6 || phraseStep % 8 === 0 ? 0.32 : 0.24,
        0.35,
        -0.15,
      );
    }
    const echoDegree = hookNote(hook, (phraseStep + 29) % 32);
    if (echoDegree !== null && barStep % 2 === 1) {
      playGlassNote(startTime, toFrequency(echoDegree + 12), 0.018, 0.7);
    }
  } else if (section === 'respiro') {
    // la misma melodía, lenta y enorme, en el coro y la voz: el respiro antes de la carrera
    const noteDegree = hookNote(HOOK_SLOW, phraseStep);
    if (noteDegree !== null) {
      playLead(startTime, toFrequency(noteDegree), 0.045, 8 * STEP * 1.1, 0.15, 0);
      playChoir(startTime, [toFrequency(noteDegree + 12)], 8 * STEP, 0.03);
    }
    if (barStep % 4 === 0) {
      playGlassNote(startTime, toFrequency(rootDegree + 19 + (barStep === 8 ? 3 : 0)), 0.016, 1.4);
    }
  } else if (section === 'carrera') {
    // la melodía en voz brillante + el bajo la responde invertida
    const noteDegree = hookNote(hook, phraseStep);
    if (noteDegree !== null) {
      playLead(startTime, toFrequency(noteDegree), 0.05, 0.22, 0.7, -0.1);
      playLead(startTime, toFrequency(noteDegree - 12), 0.025, 0.22, 0.3, 0.15);
    }
    const invertedDegree = hookNote(hook, phraseStep);
    if (invertedDegree !== null && phraseStep % 8 === 0) {
      playStaccatoString(
        startTime,
        toFrequency(rootDegree - 24 + (14 - (hook[phraseStep] - 7))),
        0.05,
        0,
        0.4,
      );
    }
  } else {
    // clímax: todo junto, una octava arriba, con coro y cristal doblando
    const noteDegree = hookNote(hook, phraseStep);
    if (noteDegree !== null) {
      playLead(startTime, toFrequency(noteDegree + 12), 0.045, 0.2, 0.9, -0.1);
      playLead(startTime, toFrequency(noteDegree), 0.04, 0.2, 0.6, 0.1);
      playGlassNote(startTime, toFrequency(noteDegree + 24), 0.015, 0.35);
    }
    if (phraseStep % 8 === 0) {
      playChoir(
        startTime,
        [toFrequency(rootDegree + 12), toFrequency(rootDegree + 19)],
        8 * STEP,
        0.025,
      );
    }
  }
  // cuerdas agudas temblando: ansiedad
  if (phraseStep === 0 && (ringLevel >= 20 || danger > 0.35)) {
    playStringTremolo(
      startTime,
      [toFrequency(rootDegree + 24), toFrequency(rootDegree + 25), toFrequency(rootDegree + 31)],
      32 * STEP,
      (0.006 + 0.012 * progress + 0.03 * danger + (isFast ? 0.012 : 0)) *
        (section === 'respiro' ? 1.8 : 1),
    );
  }
  // tambores: cambian por sección
  if (section === 'respiro') {
    if (phraseStep === 0) {
      playTaiko(startTime, 0.4);
    }
    if (phraseStep === 0 || phraseStep === 2) {
      softKick(startTime, phraseStep === 0 ? 0.3 + 0.3 * danger : 0.2 + 0.2 * danger);
    }
    return;
  }
  if (ringLevel >= 12 && (barStep === 0 || barStep === 2)) {
    softKick(startTime, barStep === 0 ? 0.55 + 0.25 * danger : 0.35 + 0.2 * danger);
  }
  if (section === 'caza' && (barStep === 0 || barStep === 10)) {
    playTaiko(startTime, 0.35);
  }
  if (section === 'eco' && (barStep === 0 || barStep === 6 || barStep === 10)) {
    playTaiko(startTime, 0.4);
  }
  if (section === 'carrera') {
    if (barStep === 0 || barStep === 6 || barStep === 10 || barStep === 13) {
      playTaiko(startTime, 0.5);
    }
    if (barStep === 4 || barStep === 12) {
      playSnare(startTime, 0.14);
    }
  }
  if (isFast) {
    if ([0, 3, 6, 8, 11, 14].includes(barStep)) {
      playTaiko(startTime, barStep === 0 || barStep === 8 ? 0.7 : 0.45);
    }
    if (barStep === 4 || barStep === 12) {
      playSnare(startTime, 0.22);
    }
    if (barStep % 2 === 1) {
      noiseHit(startTime, 0.025, 'highpass', 9000, 0.045, musicBus);
    }
  }
}

export { hzDroneStop, hzS, stepCosmos };
