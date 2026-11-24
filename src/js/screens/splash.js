/**
 * Presentación de marca (10 s): el agujero negro se encoge hasta ser la Ó del logotipo de Órbita y
 * la Tierra escapa para ser su acento. También da el dibujo del agujero negro de la marca
 * (`bhDiskK`, `bhCore`, `brandHole`, `drawLogo`), que usan otras pantallas, con versión WebGL
 * (`blackHoleGL`) y respaldo 2D con degradados cónicos.
 */
import { BONE, CX, CY, H, W, buzz, clamp, ctx, elHud, elPanel, stars } from '../core/display.js';
import { AC, NOISE, ROOT, master, noiseHit } from '../audio/engine.js';
import { setState, state } from '../core/state.js';
import { effects, setFlash, setT, time } from '../core/run-state.js';
import { afterSplash } from './levels.js';
import {
  BR1,
  LOGO,
  bhCore,
  bhDisk,
  drawAccent,
  easeIO2,
  setSfl,
  setSplashFont,
  sfl,
  splashFont,
} from '../render/black-hole.js';

// SK: aplastamiento del disco visto a 37°; BR0 y BR1: radios interior y exterior del disco, en
// radios del horizonte.
const SPLASH_END = 10;
let splashT = 0;
let splashBus = null;
let hasFlared = false;

/**
 * Programa todo el sonido de la presentación de una vez: un rumor que crece, las letras como
 * notas, la Tierra que cae y un golpe final. Va por `splashBus` para poder apagarlo al saltarla.
 */
function splashSounds() {
  if (!AC) {
    return;
  }
  try {
    const now = AC.currentTime + 0.05;
    splashBus = AC.createGain();
    splashBus.gain.value = 0.9;
    splashBus.connect(master);
    const playTone = (type, startFreq, endFreq, startTime, duration, peak, attack) => {
      const oscillator = AC.createOscillator(),
        gain = AC.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(startFreq, startTime);
      if (endFreq) {
        oscillator.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);
      }
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(peak, startTime + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
      oscillator.connect(gain);
      gain.connect(splashBus);
      oscillator.start(startTime);
      oscillator.stop(startTime + duration + 0.05);
      return oscillator;
    };
    playTone('sine', 38, 58, now, 6, 0.35, 2.5); // rumor grave
    // Barrido de ruido que sube.
    const noiseSource = AC.createBufferSource();
    noiseSource.buffer = NOISE;
    const filter = AC.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(200, now + 3);
    filter.frequency.exponentialRampToValueAtTime(6000, now + 5.5);
    const noiseGain = AC.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now + 3);
    noiseGain.gain.exponentialRampToValueAtTime(0.28, now + 5.45);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 5.6);
    noiseSource.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(splashBus);
    noiseSource.start(now + 3);
    noiseSource.stop(now + 5.7);
    // Una nota por letra (escala pentatónica menor).
    [0, 3, 5, 7, 10].forEach((semitone, i) =>
      playTone(
        'triangle',
        ROOT * Math.pow(2, semitone / 12),
        0,
        now + 4 + i * 0.22,
        0.7,
        0.12,
        0.005,
      ),
    );
    // la Tierra cae en el acento
    playTone('sine', ROOT * 2 * Math.pow(2, 7 / 12), 0, now + 5.3, 1.4, 0.1, 0.004);
    playTone('sine', 72, 38, now + 5.5, 1.6, 0.9, 0.005); // golpe
    noiseHit(now + 5.5, 1.6, 'highpass', 3000, 0.35, splashBus);
    // Acorde final: cada nota con dos osciladores desafinados para que suene ancho.
    for (const semitone of [0, 3, 7, 12]) {
      for (const detune of [-7, 7]) {
        const oscillator = AC.createOscillator(),
          voiceGain = AC.createGain(),
          lowpass = AC.createBiquadFilter();
        oscillator.type = 'sawtooth';
        oscillator.frequency.value = (ROOT / 2) * Math.pow(2, semitone / 12);
        oscillator.detune.value = detune;
        lowpass.type = 'lowpass';
        lowpass.frequency.value = 1300;
        voiceGain.gain.setValueAtTime(0.0001, now + 5.5);
        voiceGain.gain.exponentialRampToValueAtTime(0.035, now + 5.6);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + 9.5);
        oscillator.connect(lowpass);
        lowpass.connect(voiceGain);
        voiceGain.connect(splashBus);
        oscillator.start(now + 5.5);
        oscillator.stop(now + 9.6);
      }
    }
    // Campanas.
    playTone('sine', ROOT * 4, 0, now + 5.55, 2.8, 0.07, 0.005);
    playTone('sine', ROOT * 4 * Math.pow(2, 7 / 12), 0, now + 5.6, 2.6, 0.05, 0.005);
  } catch (e) {}
}
/** Empieza la presentación: oculta el panel y el HUD y lanza su sonido. */
function startSplash() {
  setState('splash');
  splashT = 0;
  hasFlared = false;
  setSfl(0);
  elPanel.classList.add('hide');
  elHud.style.opacity = 0;
  splashSounds();
}
/** Salta la presentación: apaga su sonido en 0,25 s y pasa a lo que sigue. */
function skipSplash() {
  if (splashBus && AC) {
    try {
      const now = AC.currentTime;
      splashBus.gain.cancelScheduledValues(now);
      splashBus.gain.setValueAtTime(splashBus.gain.value, now);
      splashBus.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    } catch (e) {}
  }
  afterSplash();
}
/**
 * Avanza la presentación: destello cuando la Tierra cae en el acento (a 5,5 s) y fin a los 10 s.
 *
 * @param {number} dt Tiempo del cuadro, en segundos.
 */
function updateSplash(dt) {
  setT(time.t + dt);
  if (state === 'splash') {
    splashT += dt;
  }
  setFlash(Math.max(0, effects.flash - dt * 2));
  setSfl(Math.max(0, sfl - dt * 1.3));
  if (state === 'splash' && !hasFlared && splashT >= 5.5) {
    hasFlared = true;
    setFlash(0.35);
    setSfl(1);
    buzz([30, 40, 80]);
  }
  if (state === 'splash' && splashT >= SPLASH_END) {
    afterSplash();
  }
}
/**
 * Dibuja un cuadro de la presentación: el agujero negro grande viaja a su lugar en el logotipo y
 * se encoge hasta la Ó, salen las letras y la Tierra, y al final todo se funde a negro.
 */
function renderSplash() {
  const elapsed = splashT;
  ctx.save();
  ctx.fillStyle = '#05060c';
  ctx.fillRect(0, 0, W, H);
  const skyRadius = Math.max(W, H) * 0.62;
  for (const star of stars) {
    const x = CX + Math.cos(star.a + time.t * 0.004) * star.r * skyRadius,
      y = CY + Math.sin(star.a + time.t * 0.004) * star.r * skyRadius;
    ctx.globalAlpha = 0.1 + 0.2 * (0.5 + 0.5 * Math.sin(time.t * 1.3 + star.tw));
    ctx.fillStyle = BONE;
    ctx.fillRect(x, y, star.s * 0.8, star.s * 0.8);
  }
  ctx.globalAlpha = 1;
  const fontSize = Math.min(54, W * 0.11),
    finalRadius = fontSize * LOGO.r,
    word = 'RBITA',
    letterSpacing = fontSize * LOGO.track;
  ctx.font =
    LOGO.weight +
    ' ' +
    fontSize +
    'px ' +
    (splashFont ? 'Unbounded' : 'system-ui') +
    ', sans-serif';
  const measureWidth = text => {
    const metrics = ctx.measureText(text);
    return (metrics && metrics.width) || text.length * fontSize * 0.8;
  };
  const wordWidth = measureWidth(word) + letterSpacing * (word.length - 1),
    totalWidth = finalRadius * LOGO.disk + finalRadius * LOGO.txt + wordWidth,
    finalX = (W - totalWidth) / 2 + finalRadius * LOGO.disk,
    finalY = H * 0.45;
  const startRadius = Math.min(W, H) * 0.17,
    progress = easeIO2(clamp((elapsed - 3.3) / 2.2, 0, 1));
  const radius =
    startRadius * (0.94 + 0.06 * clamp(elapsed / 3.3, 0, 1)) +
    (finalRadius - startRadius * (0.94 + 0.06 * clamp(elapsed / 3.3, 0, 1))) * progress;
  const cx = W / 2 + (finalX - W / 2) * progress,
    cy = finalY,
    alpha = 1,
    dimAlpha = state === 'pretitle' ? 0.5 : 0.5 * (1 - clamp(elapsed / 1.2, 0, 1));
  const glow = ctx.createRadialGradient(cx, cy, radius, cx, cy, radius * 4.5);
  glow.addColorStop(0, 'rgba(255,100,28,' + 0.2 * alpha + ')');
  glow.addColorStop(1, 'rgba(255,100,28,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  const diskOuter = BR1 + (LOGO.disk - BR1) * progress; // el disco se acorta al convertirse en la O
  bhDisk(cx, cy, radius, Math.PI - 0.03, Math.PI * 2 + 0.03, alpha, diskOuter);
  bhCore(cx, cy, radius, alpha);
  bhDisk(cx, cy, radius, 0, Math.PI, alpha, diskOuter);
  if (dimAlpha > 0) {
    ctx.globalAlpha = dimAlpha;
    ctx.fillStyle = '#05060c';
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  // letras una por una, por delante del disco (el disco pasa por detrás de la R)
  const textX = cx + radius * LOGO.txt,
    baseline = cy + fontSize * 0.36;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  for (let i = 0; i < word.length; i++) {
    const letterAlpha = clamp((elapsed - (4 + i * 0.22)) / 0.32, 0, 1);
    if (letterAlpha <= 0) {
      continue;
    }
    const letterX = textX + measureWidth(word.slice(0, i)) + letterSpacing * i,
      letterY = baseline + (1 - easeIO2(letterAlpha)) * 14;
    ctx.globalAlpha = letterAlpha;
    ctx.fillStyle = BONE;
    ctx.fillText(word[i], letterX, letterY);
  }
  ctx.globalAlpha = 1;
  // la Tierra sale disparada del agujero negro y se convierte en el acento
  if (elapsed > 4.95) {
    const accentProgress = clamp((elapsed - 4.95) / 0.45, 0, 1);
    drawAccent(cx, cy, radius, 1 - Math.pow(1 - accentProgress, 3));
  }
  if (state === 'splash' && elapsed > 0.8 && elapsed < 9) {
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = BONE;
    ctx.font = '300 12px Unbounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Toca para saltar', CX, H - 34);
    ctx.globalAlpha = 1;
  }
  if (elapsed > 9.2) {
    ctx.globalAlpha = clamp((elapsed - 9.2) / 0.8, 0, 1);
    ctx.fillStyle = '#05060c';
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (effects.flash > 0) {
    ctx.globalAlpha = effects.flash * 0.4;
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
}

/** Lo que este módulo hace al cargar el juego; main.js lo llama en orden. */
export function initSplash() {
  try {
    if (document.fonts && document.fonts.load) {
      document.fonts.load('400 52px Unbounded').then(
        () => {
          setSplashFont(true);
        },
        () => {},
      );
    }
  } catch (e) {}
}

export { renderSplash, skipSplash, splashT, updateSplash };
