/**
 * Sonidos de la pausa: abrir, cuenta 3·2·1, seguir, reintentar, volumen y silencio. Usan su propio
 * motor de sonido, porque el del juego se suspende durante la pausa.
 */
import { ROOT, volGain } from './engine.js';
import { settings } from '../core/settings.js';

let pauseAudioContext = null;

let pauseBus = null;

let pauseNoiseBuffer = null;

let lastPauseHoverTime = 0;

/**
 * Prepara el contexto de audio propio de la pausa (con el mismo eco de los botones del juego
 * y un búfer de ruido) y aplica el volumen de efectos.
 *
 * @returns {AudioContext} El contexto `pauseAudioContext`.
 */
function preparePauseAudio() {
  if (!pauseAudioContext) {
    pauseAudioContext = new (window.AudioContext || window.webkitAudioContext)();
    const output = pauseAudioContext.createGain(),
      compressor = pauseAudioContext.createDynamicsCompressor(),
      echoDelay = pauseAudioContext.createDelay(1),
      feedback = pauseAudioContext.createGain(),
      wet = pauseAudioContext.createGain();
    output.gain.value = 0.6;
    echoDelay.delayTime.value = 0.27;
    feedback.gain.value = 0.35;
    wet.gain.value = 0.45;
    pauseBus = pauseAudioContext.createGain();
    pauseBus.connect(output);
    pauseBus.connect(echoDelay);
    echoDelay.connect(feedback);
    feedback.connect(echoDelay);
    echoDelay.connect(wet);
    wet.connect(output);
    output.connect(compressor);
    compressor.connect(pauseAudioContext.destination);
    const bufferLength = pauseAudioContext.sampleRate;
    pauseNoiseBuffer = pauseAudioContext.createBuffer(
      1,
      bufferLength,
      pauseAudioContext.sampleRate,
    );
    const samples = pauseNoiseBuffer.getChannelData(0);
    for (let countNumber = 0; countNumber < bufferLength; countNumber++) {
      samples[countNumber] = Math.random() * 2 - 1;
    }
  }
  if (pauseAudioContext.state === 'suspended') {
    pauseAudioContext.resume();
  }
  pauseBus.gain.value = volGain(settings.volSfx);
  return pauseAudioContext;
}

/**
 * Nota de cristal, igual que `uiTone` pero en el contexto de la pausa.
 *
 * @param {number} semitones Semitonos sobre la nota base `ROOT`.
 * @param {number} startTime Momento de inicio, en segundos del reloj de `pauseAudioContext`.
 * @param {number} duration Duración, en segundos.
 * @param {number} gain Ganancia máxima.
 * @param {string} [type] Forma de onda; por defecto 'sine'.
 */
function playPauseTone(semitones, startTime, duration, gain, type) {
  const audio = pauseAudioContext,
    oscillator = audio.createOscillator(),
    envelope = audio.createGain(),
    lowpass = audio.createBiquadFilter();
  oscillator.type = type || 'sine';
  oscillator.frequency.value = ROOT * Math.pow(2, semitones / 12);
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 3200;
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + 0.006);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  oscillator.connect(lowpass);
  lowpass.connect(envelope);
  envelope.connect(pauseBus);
  oscillator.start(startTime);
  oscillator.stop(startTime + duration + 0.05);
}

/**
 * Soplo de aire: ruido con un filtro que barre de `startFrequency` a `endFrequency`.
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de `pauseAudioContext`.
 * @param {number} duration Duración, en segundos.
 * @param {number} startFrequency Frecuencia inicial del filtro, en Hz.
 * @param {number} endFrequency Frecuencia final del filtro, en Hz.
 * @param {number} gain Ganancia máxima.
 * @param {string} [type] Tipo de filtro; por defecto 'bandpass'.
 */
function playPauseAir(startTime, duration, startFrequency, endFrequency, gain, type) {
  const audio = pauseAudioContext,
    source = audio.createBufferSource(),
    filter = audio.createBiquadFilter(),
    envelope = audio.createGain();
  source.buffer = pauseNoiseBuffer;
  source.loop = true;
  filter.type = type || 'bandpass';
  filter.Q.value = 0.9;
  filter.frequency.setValueAtTime(startFrequency, startTime);
  filter.frequency.exponentialRampToValueAtTime(endFrequency, startTime + duration);
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + duration * 0.25);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  source.connect(filter);
  filter.connect(envelope);
  envelope.connect(pauseBus);
  source.start(startTime);
  source.stop(startTime + duration + 0.05);
}

/**
 * Golpe grave que se desliza de `startFrequency` a `endFrequency`.
 *
 * @param {number} startTime Momento de inicio, en segundos del reloj de `pauseAudioContext`.
 * @param {number} startFrequency Frecuencia inicial, en Hz.
 * @param {number} endFrequency Frecuencia final, en Hz.
 * @param {number} duration Duración, en segundos.
 * @param {number} gain Ganancia máxima.
 */
function playPauseBass(startTime, startFrequency, endFrequency, duration, gain) {
  const audio = pauseAudioContext,
    oscillator = audio.createOscillator(),
    envelope = audio.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(startFrequency, startTime);
  oscillator.frequency.exponentialRampToValueAtTime(endFrequency, startTime + duration);
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(gain, startTime + 0.015);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  oscillator.connect(envelope);
  envelope.connect(pauseBus);
  oscillator.start(startTime);
  oscillator.stop(startTime + duration + 0.05);
}

/**
 * Sonidos de la pausa.
 *
 * @param {string} kind 'open', 'go', 'count', 'launch', 'again', 'levels', 'mute', 'unmute',
 *   'slide' u 'hover'.
 * @param {number} [value] Número de la cuenta (3, 2, 1) para 'count', o volumen de 0 a 100 para
 *   'slide'.
 */
function pzSnd(kind, value) {
  if (settings.muted) {
    return;
  }
  try {
    preparePauseAudio();
    const startTime = pauseAudioContext.currentTime + 0.005;
    if (kind === 'open') {
      // El tiempo se detiene: el aire baja, tres notas de cristal que caen y un golpe grave.
      playPauseAir(startTime, 0.55, 3200, 260, 0.2, 'lowpass');
      playPauseBass(startTime, 140, 46, 0.5, 0.3);
      playPauseTone(19, startTime, 1.2, 0.06);
      playPauseTone(15, startTime + 0.07, 1.2, 0.05);
      playPauseTone(12, startTime + 0.14, 1.6, 0.055);
      playPauseTone(24, startTime + 0.14, 0.7, 0.012);
    } else if (kind === 'go') {
      playPauseTone(12, startTime, 1, 0.06);
      playPauseTone(19, startTime + 0.06, 1.1, 0.05);
      playPauseTone(24, startTime + 0.12, 1.3, 0.045);
      playPauseAir(startTime, 0.4, 400, 4200, 0.1);
    } else if (kind === 'count') {
      const semitone = { 3: 12, 2: 15, 1: 19 }[value] || 12;
      playPauseTone(semitone, startTime, 0.55, 0.075);
      playPauseTone(semitone + 12, startTime, 0.3, 0.018);
      playPauseBass(startTime, 110, 70, 0.14, 0.14);
    } else if (kind === 'launch') {
      // Vuelve el juego: un destello y el grave que te lanza.
      playPauseTone(24, startTime, 0.9, 0.05);
      playPauseTone(31, startTime + 0.03, 0.7, 0.02);
      playPauseAir(startTime, 0.35, 6000, 1200, 0.12, 'highpass');
      playPauseBass(startTime, 70, 140, 0.22, 0.2);
    } else if (kind === 'again') {
      // Reintentar: un rebobinado corto.
      playPauseAir(startTime, 0.32, 300, 3800, 0.16);
      playPauseTone(7, startTime, 0.5, 0.05);
      playPauseTone(12, startTime + 0.08, 0.7, 0.055);
      playPauseBass(startTime + 0.02, 60, 110, 0.2, 0.18);
    } else if (kind === 'levels') {
      // Niveles: el mismo cristal que las flechas del juego, de regreso.
      playPauseTone(19, startTime, 1.1, 0.06);
      playPauseTone(12, startTime + 0.07, 1.3, 0.055);
      playPauseTone(24, startTime + 0.07, 0.7, 0.015);
    } else if (kind === 'mute') {
      playPauseTone(12, startTime, 0.4, 0.045);
      playPauseTone(5, startTime + 0.06, 0.6, 0.04);
    } else if (kind === 'unmute') {
      playPauseTone(5, startTime, 0.4, 0.04);
      playPauseTone(12, startTime + 0.06, 0.6, 0.05);
    } else if (kind === 'slide') {
      // Al arrastrar: una nota que sube con el volumen, en la escala del juego.
      const scale = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24],
        semitone =
          scale[Math.min(scale.length - 1, Math.round((value / 100) * (scale.length - 1)))];
      playPauseTone(semitone, startTime, 0.35, 0.02 + (0.045 * value) / 100);
      playPauseTone(semitone + 12, startTime, 0.18, 0.008);
    } else if (kind === 'hover') {
      const now = performance.now();
      if (now - lastPauseHoverTime < 60) {
        return;
      }
      lastPauseHoverTime = now;
      const hoverNotes = [0, 3, 7, 10, 12, 15];
      playPauseTone(
        hoverNotes[Math.floor(Math.random() * hoverNotes.length)] + 12,
        startTime,
        0.9,
        0.04,
      );
    }
  } catch (error) {}
}

/** Tic de la cuenta atrás: envoltorio de `pzSnd('count', …)`. */
function pzTick(countNumber) {
  pzSnd('count', countNumber);
}

export { pzSnd, pzTick };
