/**
 * Base del sonido con Web Audio: el contexto `AC`, los buses (efectos en `master`, música en
 * `musicBus` → `musVol`, todo a `outBus` y un compresor), el volumen guardado y efectos simples.
 * `AC` es null hasta el primer toque (`initAudio`) o si el navegador no tiene audio: todo lo que
 * suena debe comprobarlo.
 */
import { settings } from '../core/settings.js';

let AC = null;
let master = null;
let musicBus = null;
let NOISE = null;
let shaper = null;
let outBus = null;
let musVol = null;
/**
 * Convierte el volumen del control en ganancia; la curva es cuadrática para que el control se
 * sienta parejo al oído.
 *
 * @param {number} volume Volumen, de 0 a 100.
 * @returns {number} Ganancia, de 0 a 1.
 */
const volGain = volume => Math.pow(volume / 100, 2);
/** Aplica `volMus` y `volSfx` a los buses con una transición corta (sin chasquidos). */
function applyVolumes() {
  if (!AC || !master || !musVol) {
    return;
  }
  try {
    const now = AC.currentTime;
    master.gain.setTargetAtTime(volGain(settings.volSfx), now, 0.03);
    musVol.gain.setTargetAtTime(volGain(settings.volMus), now, 0.03);
  } catch (e) {}
}
/** Guarda `volMus` y `volSfx` en el navegador. */
function saveVolumes() {
  try {
    localStorage.setItem('orbita_vol_mus', String(Math.round(settings.volMus)));
    localStorage.setItem('orbita_vol_sfx', String(Math.round(settings.volSfx)));
  } catch (e) {}
}
/**
 * Crea el contexto de audio y los buses, y prepara 2 s de ruido blanco (`NOISE`) para los
 * efectos. Debe llamarse tras un toque del usuario (los navegadores bloquean el audio antes).
 * Llamarla otra vez no hace nada.
 */
function initAudio() {
  if (AC) {
    return;
  }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    outBus = AC.createGain();
    outBus.gain.value = typeof settings.muted !== 'undefined' && settings.muted ? 0 : 0.6;
    const compressor = AC.createDynamicsCompressor();
    outBus.connect(compressor);
    compressor.connect(AC.destination);
    master = AC.createGain();
    master.gain.value = volGain(settings.volSfx);
    master.connect(outBus); // todos los efectos (SFX) entran aquí
    musVol = AC.createGain();
    musVol.gain.value = volGain(settings.volMus);
    musVol.connect(outBus);
    musicBus = AC.createGain();
    musicBus.gain.value = 0.0001;
    musicBus.connect(musVol);
    const noiseLength = AC.sampleRate * 2;
    NOISE = AC.createBuffer(1, noiseLength, AC.sampleRate);
    const samples = NOISE.getChannelData(0);
    for (let i = 0; i < noiseLength; i++) {
      samples[i] = Math.random() * 2 - 1;
    }
  } catch (e) {
    AC = null;
  }
}
const ROOT = 415.3; // tonalidad: Sol# menor (Sol#4 = 415,3 Hz)
// Escala pentatónica menor, en semitonos sobre ROOT.
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17];
/**
 * Toca un cencerro: dos ondas cuadradas desafinadas por un filtro de banda.
 *
 * @param {number} semitones Altura, en semitonos sobre ROOT.
 */
function cowbell(semitones) {
  if (!AC) {
    return;
  }
  try {
    const t0 = AC.currentTime,
      frequency = ROOT * Math.pow(2, semitones / 12);
    const oscillatorA = AC.createOscillator(),
      oscillatorB = AC.createOscillator();
    oscillatorA.type = oscillatorB.type = 'square';
    oscillatorA.frequency.value = frequency;
    oscillatorB.frequency.value = frequency * 1.48;
    const bandpass = AC.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = frequency * 1.7;
    bandpass.Q.value = 1.4;
    const envelope = AC.createGain();
    envelope.gain.setValueAtTime(0.0001, t0);
    envelope.gain.exponentialRampToValueAtTime(0.3, t0 + 0.004);
    envelope.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.26);
    oscillatorA.connect(bandpass);
    oscillatorB.connect(bandpass);
    bandpass.connect(envelope);
    envelope.connect(master);
    oscillatorA.start(t0);
    oscillatorB.start(t0);
    oscillatorA.stop(t0 + 0.3);
    oscillatorB.stop(t0 + 0.3);
  } catch (e) {}
}
/**
 * Programa un golpe de ruido filtrado que se apaga; empieza en un punto al azar del ruido para que
 * dos golpes seguidos no suenen idénticos. No comprueba `AC`.
 *
 * @param {number} t0 Momento de inicio, en segundos del reloj de audio.
 * @param {number} duration Duración, en segundos.
 * @param {string} type Tipo de filtro ('lowpass', 'highpass', 'bandpass'…).
 * @param {number} freq Frecuencia inicial del filtro, en Hz.
 * @param {number} gain Volumen inicial, de 0 a 1.
 * @param {AudioNode} dest Nodo de destino.
 * @param {number} [endFreq] Frecuencia final del filtro, en Hz (sin ella, el filtro no se mueve).
 */
function noiseHit(t0, duration, type, freq, gain, dest, endFreq) {
  const source = AC.createBufferSource();
  source.buffer = NOISE;
  const filter = AC.createBiquadFilter();
  filter.type = type;
  filter.Q.value = 0.9;
  filter.frequency.setValueAtTime(freq, t0);
  if (endFreq) {
    filter.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);
  }
  const envelope = AC.createGain();
  envelope.gain.setValueAtTime(gain, t0);
  envelope.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  source.connect(filter);
  filter.connect(envelope);
  envelope.connect(dest);
  source.start(t0, Math.random() * 0.8);
  source.stop(t0 + duration + 0.02);
}
/**
 * Toca ya un golpe de ruido filtrado por el bus de efectos.
 *
 * @param {number} duration Duración, en segundos.
 * @param {number} startFreq Frecuencia inicial del filtro, en Hz.
 * @param {number} endFreq Frecuencia final del filtro, en Hz.
 * @param {number} gain Volumen inicial, de 0 a 1.
 * @param {string} type Tipo de filtro ('lowpass', 'highpass', 'bandpass'…).
 */
function noise(duration, startFreq, endFreq, gain, type) {
  if (!AC) {
    return;
  }
  try {
    noiseHit(AC.currentTime, duration, type, startFreq, gain, master, endFreq);
  } catch (e) {}
}
/** Golpe grave y corto (de 110 a 55 Hz en 0,1 s). */
function thump() {
  if (!AC) {
    return;
  }
  try {
    const t0 = AC.currentTime,
      oscillator = AC.createOscillator(),
      envelope = AC.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(110, t0);
    oscillator.frequency.exponentialRampToValueAtTime(55, t0 + 0.1);
    envelope.gain.setValueAtTime(0.3, t0);
    envelope.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.15);
    oscillator.connect(envelope);
    envelope.connect(master);
    oscillator.start(t0);
    oscillator.stop(t0 + 0.17);
  } catch (e) {}
}
/** Sonido de ser tragado por el agujero negro: un tono y un ruido que caen durante 1,8 s. */
function suck() {
  if (!AC) {
    return;
  }
  try {
    const t0 = AC.currentTime,
      oscillator = AC.createOscillator(),
      envelope = AC.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(260, t0);
    oscillator.frequency.exponentialRampToValueAtTime(30, t0 + 1.8);
    envelope.gain.setValueAtTime(0.0001, t0);
    envelope.gain.exponentialRampToValueAtTime(0.45, t0 + 0.6);
    envelope.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.9);
    oscillator.connect(envelope);
    envelope.connect(master);
    oscillator.start(t0);
    oscillator.stop(t0 + 2);
    noiseHit(t0, 1.8, 'lowpass', 2200, 0.45, master, 70);
  } catch (e) {}
}
/** Bajo profundo que cae (de 110 a 28 Hz en 0,9 s), para golpes grandes. */
function sub() {
  if (!AC) {
    return;
  }
  try {
    const t0 = AC.currentTime,
      oscillator = AC.createOscillator(),
      envelope = AC.createGain();
    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(110, t0);
    oscillator.frequency.exponentialRampToValueAtTime(28, t0 + 0.9);
    const lowpass = AC.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 400;
    envelope.gain.setValueAtTime(0.5, t0);
    envelope.gain.exponentialRampToValueAtTime(0.0001, t0 + 1);
    oscillator.connect(lowpass);
    lowpass.connect(envelope);
    envelope.connect(master);
    oscillator.start(t0);
    oscillator.stop(t0 + 1.05);
  } catch (e) {}
}

/**
 * Cambia `shaper` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setShaper(value) {
  shaper = value;
  return value;
}

/** Sonido apagado por el jugador (se guarda en localStorage). */
/** Aplica `muted` al volumen general de salida. */
function applyMute() {
  if (AC && outBus) {
    try {
      outBus.gain.setValueAtTime(settings.muted ? 0 : 0.6, AC.currentTime);
    } catch (e) {}
  }
}

export {
  AC,
  NOISE,
  ROOT,
  SCALE,
  applyMute,
  applyVolumes,
  cowbell,
  initAudio,
  master,
  musVol,
  musicBus,
  noise,
  noiseHit,
  outBus,
  saveVolumes,
  shaper,
  sub,
  suck,
  thump,
  volGain,
};
