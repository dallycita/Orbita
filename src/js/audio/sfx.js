/**
 * Efectos de sonido del juego: poder listo y victoria.
 */
import { AC, NOISE, ROOT, master } from './engine.js';

import { settings } from '../core/settings.js';
import { uiOut, uiTone } from './ui-sounds.js';

/** Sonido del poder listo: un arpegio brillante que sube y un destello. */
function powerReadySound() {
  if (!AC || settings.muted) {
    return;
  }
  try {
    const now = AC.currentTime;
    [0, 7, 12, 16, 19, 24].forEach((semitone, i) =>
      uiTone(ROOT * 2 * Math.pow(2, semitone / 12), now + i * 0.045, 0.9, 0.05),
    );
    const sweepOsc = AC.createOscillator(),
      sweepGain = AC.createGain();
    sweepOsc.type = 'sine';
    sweepOsc.frequency.setValueAtTime(ROOT, now);
    sweepOsc.frequency.exponentialRampToValueAtTime(ROOT * 4, now + 0.3);
    sweepGain.gain.setValueAtTime(0.0001, now);
    sweepGain.gain.exponentialRampToValueAtTime(0.08, now + 0.05);
    sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    sweepOsc.connect(sweepGain);
    sweepGain.connect(uiOut());
    sweepOsc.start(now);
    sweepOsc.stop(now + 0.45);
  } catch (e) {}
}

/** Fanfarria de victoria. */
function winSound() {
  if (!AC) {
    return;
  }
  try {
    const now = AC.currentTime + 0.05;
    const noiseSource = AC.createBufferSource();
    noiseSource.buffer = NOISE;
    const noiseFilter = AC.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.Q.value = 1;
    noiseFilter.frequency.setValueAtTime(300, now);
    noiseFilter.frequency.exponentialRampToValueAtTime(7000, now + 1.6);
    const noiseGain = AC.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.3, now + 1.5);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
    noiseSource.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(master);
    noiseSource.start(now);
    noiseSource.stop(now + 2);
    const playChord = (startTime, semitones, duration, peakGain) => {
      for (const semitone of semitones) {
        for (const detune of [-6, 6]) {
          const osc = AC.createOscillator(),
            voiceGain = AC.createGain(),
            lowpass = AC.createBiquadFilter();
          osc.type = 'sawtooth';
          osc.frequency.value = (ROOT / 2) * Math.pow(2, semitone / 12);
          osc.detune.value = detune;
          lowpass.type = 'lowpass';
          lowpass.frequency.value = 1800;
          voiceGain.gain.setValueAtTime(0.0001, startTime);
          voiceGain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.08);
          voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
          osc.connect(lowpass);
          lowpass.connect(voiceGain);
          voiceGain.connect(master);
          osc.start(startTime);
          osc.stop(startTime + duration + 0.1);
        }
      }
    };
    playChord(now + 1.6, [3, 7, 10, 15], 4.5, 0.03); // acorde luminoso (Si mayor)
    const playBell = (startTime, semitone, peakGain) => {
      const osc = AC.createOscillator(),
        bellGain = AC.createGain();
      osc.type = 'sine';
      osc.frequency.value = ROOT * 2 * Math.pow(2, semitone / 12);
      bellGain.gain.setValueAtTime(0.0001, startTime);
      bellGain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.005);
      bellGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 2.2);
      osc.connect(bellGain);
      bellGain.connect(master);
      osc.start(startTime);
      osc.stop(startTime + 2.3);
    };
    [3, 7, 10, 15].forEach((semitone, i) => playBell(now + 1.6 + i * 0.16, semitone, 0.08));
    const boomOsc = AC.createOscillator(),
      boomGain = AC.createGain();
    boomOsc.type = 'sine';
    boomOsc.frequency.setValueAtTime(80, now + 1.6);
    boomOsc.frequency.exponentialRampToValueAtTime(40, now + 3);
    boomGain.gain.setValueAtTime(0.7, now + 1.6);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
    boomOsc.connect(boomGain);
    boomGain.connect(master);
    boomOsc.start(now + 1.6);
    boomOsc.stop(now + 3.3);
  } catch (e) {}
}

export { powerReadySound, winSound };
