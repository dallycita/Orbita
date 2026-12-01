/**
 * Fondos de galaxias dibujados en 2D (canvas), de respaldo cuando el fondo WebGL no está
 * disponible: Gran Nube de Magallanes, Andrómeda y los fondos de los niveles 4 a 8.
 * Cada fondo se pinta una vez en un canvas aparte por tamaño de pantalla y luego solo se copia,
 * con un giro muy lento y estrellas que titilan encima. Los colores siguen las fotos reales.
 */
import { CX, CY, H, W, clamp, ctx } from '../../core/display.js';
import { time } from '../../core/run-state.js';

// ---- Dentro de Andrómeda: toda la pantalla es la galaxia (colores reales) ----
// Núcleo amarillo-blanco de estrellas viejas, brazos espirales azules de estrellas jóvenes,
// franjas de polvo café, nebulosas rosadas de hidrógeno donde nacen estrellas, y sus satélites M32
// y M110.
let andromedaCanvas = null;
let andromedaSizeKey = '';
/**
 * Pinta Andrómeda en un canvas del tamaño de la pantalla (con semilla fija, así sale igual cada
 * vez) y lo guarda hasta que cambie el tamaño.
 *
 * @returns {HTMLCanvasElement|null} El canvas, o null si el navegador no puede crearlo.
 */
function buildAndromeda() {
  const sizeKey = Math.round(W) + 'x' + Math.round(H);
  if (andromedaCanvas && andromedaSizeKey === sizeKey) {
    return andromedaCanvas;
  }
  if (!document.createElement) {
    return null;
  }
  const canvas = document.createElement('canvas');
  if (!canvas || !canvas.getContext) {
    return null;
  }
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * pixelRatio);
  canvas.height = Math.round(H * pixelRatio);
  const layerCtx = canvas.getContext('2d');
  if (!layerCtx || !layerCtx.setTransform) {
    return null;
  }
  layerCtx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  let seed = 4242;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const diagonal = Math.hypot(W, H),
    coreX = W * 0.06,
    coreY = H * 0.08;
  layerCtx.fillStyle = '#070618';
  layerCtx.fillRect(0, 0, W, H);
  const tint = layerCtx.createLinearGradient(0, 0, W, H);
  tint.addColorStop(0, 'rgba(60,40,90,.35)');
  tint.addColorStop(1, 'rgba(10,20,60,.35)');
  layerCtx.fillStyle = tint;
  layerCtx.fillRect(0, 0, W, H);
  // el plano de la galaxia: una banda azulada que cruza toda la pantalla
  layerCtx.save();
  layerCtx.translate(coreX, coreY);
  layerCtx.rotate(0.66);
  const band = layerCtx.createLinearGradient(0, -diagonal * 0.32, 0, diagonal * 0.32);
  band.addColorStop(0, 'rgba(90,110,220,0)');
  band.addColorStop(0.5, 'rgba(120,145,240,.2)');
  band.addColorStop(1, 'rgba(90,110,220,0)');
  layerCtx.fillStyle = band;
  layerCtx.fillRect(-diagonal * 0.3, -diagonal * 0.32, diagonal * 1.8, diagonal * 0.64);
  layerCtx.restore();
  // brazos espirales (espiral logarítmica en un disco inclinado)
  layerCtx.save();
  layerCtx.translate(coreX, coreY);
  layerCtx.rotate(0.66);
  layerCtx.scale(1, 0.45);
  const armPoints = [[], []];
  for (let arm = 0; arm < 2; arm++) {
    for (let i = 0; i < 1100; i++) {
      const angle = (i / 1100) * 6.2 + arm * Math.PI,
        radius = diagonal * 0.05 * Math.exp(0.26 * angle);
      if (radius > diagonal * 1.7) {
        break;
      }
      const jitterX = (random() - 0.5) * radius * 0.22,
        jitterY = (random() - 0.5) * radius * 0.22,
        x = Math.cos(angle) * radius + jitterX,
        y = Math.sin(angle) * radius + jitterY;
      armPoints[arm].push([Math.cos(angle) * radius * 0.93, Math.sin(angle) * radius * 0.93]);
      const blueShade = ['rgba(150,180,255,', 'rgba(185,205,255,', 'rgba(120,150,245,'][i % 3];
      layerCtx.fillStyle = blueShade + (0.18 + random() * 0.4) + ')';
      layerCtx.beginPath();
      layerCtx.arc(x, y, 0.6 + random() * 2.4, 0, Math.PI * 2);
      layerCtx.fill();
      if (i % 22 === 0) {
        // nebulosas rosadas: hidrógeno donde nacen estrellas
        const nebulaRadius = 5 + random() * 14,
          nebulaGradient = layerCtx.createRadialGradient(x, y, 0, x, y, nebulaRadius * 2.2);
        nebulaGradient.addColorStop(0, 'rgba(255,120,175,.55)');
        nebulaGradient.addColorStop(1, 'rgba(255,90,160,0)');
        layerCtx.fillStyle = nebulaGradient;
        layerCtx.beginPath();
        layerCtx.arc(x, y, nebulaRadius * 2.2, 0, Math.PI * 2);
        layerCtx.fill();
      }
    }
  }
  // franjas de polvo, por dentro de cada brazo
  layerCtx.lineCap = 'round';
  for (const points of armPoints) {
    for (const [lineWidth, alpha] of [
      [diagonal * 0.028, 0.32],
      [diagonal * 0.012, 0.45],
    ]) {
      layerCtx.strokeStyle = 'rgba(30,17,10,' + alpha + ')';
      layerCtx.lineWidth = lineWidth;
      layerCtx.beginPath();
      points.forEach(([x, y], i) => (i ? layerCtx.lineTo(x, y) : layerCtx.moveTo(x, y)));
      layerCtx.stroke();
    }
  }
  layerCtx.restore();
  // núcleo de estrellas viejas
  const coreGradient = layerCtx.createRadialGradient(coreX, coreY, 0, coreX, coreY, diagonal * 0.5);
  coreGradient.addColorStop(0, 'rgba(255,248,230,.95)');
  coreGradient.addColorStop(0.07, 'rgba(255,232,190,.7)');
  coreGradient.addColorStop(0.22, 'rgba(255,205,150,.28)');
  coreGradient.addColorStop(0.5, 'rgba(240,180,130,.08)');
  coreGradient.addColorStop(1, 'rgba(240,180,130,0)');
  layerCtx.fillStyle = coreGradient;
  layerCtx.fillRect(0, 0, W, H);
  // M32 (pequeña, compacta) y M110 (alargada, tenue)
  const m32x = coreX + diagonal * 0.14,
    m32y = coreY + diagonal * 0.16,
    m32 = layerCtx.createRadialGradient(m32x, m32y, 0, m32x, m32y, diagonal * 0.03);
  m32.addColorStop(0, 'rgba(255,240,210,.9)');
  m32.addColorStop(1, 'rgba(255,220,170,0)');
  layerCtx.fillStyle = m32;
  layerCtx.beginPath();
  layerCtx.arc(m32x, m32y, diagonal * 0.03, 0, Math.PI * 2);
  layerCtx.fill();
  layerCtx.save();
  layerCtx.translate(W * 0.88, H * 0.86);
  layerCtx.rotate(0.5);
  layerCtx.scale(1, 0.42);
  const m110 = layerCtx.createRadialGradient(0, 0, 0, 0, 0, diagonal * 0.07);
  m110.addColorStop(0, 'rgba(255,236,210,.55)');
  m110.addColorStop(1, 'rgba(255,220,180,0)');
  layerCtx.fillStyle = m110;
  layerCtx.beginPath();
  layerCtx.arc(0, 0, diagonal * 0.07, 0, Math.PI * 2);
  layerCtx.fill();
  layerCtx.restore();
  // un cielo lleno de estrellas de distintos colores
  for (let i = 0; i < 520; i++) {
    const x = random() * W,
      y = random() * H,
      size = random() < 0.9 ? 0.5 + random() * 0.9 : 1.4 + random() * 1.2;
    layerCtx.fillStyle =
      ['rgba(255,255,255,', 'rgba(200,215,255,', 'rgba(255,236,205,'][i % 3] +
      (0.35 + random() * 0.55) +
      ')';
    layerCtx.fillRect(x, y, size, size);
  }
  andromedaCanvas = canvas;
  andromedaSizeKey = sizeKey;
  return canvas;
}
// Estrellas que titilan sobre los fondos 2D: posiciones repartidas con la razón áurea (de 0 a 1
// del ancho y del alto) y fase propia.
let twinkleStars;
/** Dibuja el fondo de Andrómeda en toda la pantalla (respaldo 2D del fondo WebGL). */
function drawAndromeda() {
  const canvas = buildAndromeda();
  ctx.save();
  if (canvas) {
    const angle = Math.sin(time.t * 0.025) * 0.025; // la galaxia gira tan lento que apenas se nota
    ctx.translate(W / 2, H / 2);
    ctx.rotate(angle);
    ctx.scale(1.07, 1.07);
    ctx.translate(-W / 2, -H / 2);
    ctx.drawImage(canvas, 0, 0, W, H);
  } else {
    ctx.fillStyle = '#070618';
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
  for (const star of twinkleStars) {
    ctx.globalAlpha = 0.25 + 0.6 * Math.max(0, Math.sin(time.t * 1.7 + star.p));
    ctx.fillStyle = '#e8f0ff';
    ctx.fillRect(star.x * W, star.y * H, 1.8, 1.8);
  }
  ctx.globalAlpha = 1;
}

// ---- Dentro de la Gran Nube de Magallanes (como la muestran los telescopios) ----
// Barra central de estrellas viejas anaranjadas, nubes irregulares de estrellas azuladas, la
// nebulosa de la Tarántula (rosada, con su cúmulo R136), polvo oscuro, la Pequeña Nube a lo lejos
// con un puente tenue de estrellas, y los tres anillos de la supernova 1987A.
let magellanCanvas = null;
let magellanSizeKey = '';
/**
 * Pinta la Gran Nube de Magallanes en un canvas del tamaño de la pantalla y lo guarda hasta que
 * cambie el tamaño.
 *
 * @returns {HTMLCanvasElement|null} El canvas, o null si el navegador no puede crearlo.
 */
function buildMagellanicCloud() {
  const sizeKey = Math.round(W) + 'x' + Math.round(H);
  if (magellanCanvas && magellanSizeKey === sizeKey) {
    return magellanCanvas;
  }
  if (!document.createElement) {
    return null;
  }
  const canvas = document.createElement('canvas');
  if (!canvas || !canvas.getContext) {
    return null;
  }
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * pixelRatio);
  canvas.height = Math.round(H * pixelRatio);
  const layerCtx = canvas.getContext('2d');
  if (!layerCtx || !layerCtx.setTransform) {
    return null;
  }
  layerCtx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  let seed = 1987;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const diagonal = Math.hypot(W, H);
  layerCtx.fillStyle = '#04070e';
  layerCtx.fillRect(0, 0, W, H);
  const tint = layerCtx.createLinearGradient(0, H, W, 0);
  tint.addColorStop(0, 'rgba(10,40,60,.4)');
  tint.addColorStop(1, 'rgba(40,20,50,.3)');
  layerCtx.fillStyle = tint;
  layerCtx.fillRect(0, 0, W, H);
  // nubes irregulares de estrellas (la forma de la galaxia es desordenada, sin espirales)
  for (let i = 0; i < 34; i++) {
    const x = random() * W,
      y = random() * H,
      radius = diagonal * (0.05 + random() * 0.14),
      cloudGradient = layerCtx.createRadialGradient(x, y, 0, x, y, radius);
    cloudGradient.addColorStop(0, 'rgba(190,210,255,' + (0.06 + random() * 0.12) + ')');
    cloudGradient.addColorStop(1, 'rgba(160,190,255,0)');
    layerCtx.fillStyle = cloudGradient;
    layerCtx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  // la barra central: estrellas viejas, anaranjadas, cruzando en diagonal
  layerCtx.save();
  layerCtx.translate(W * 0.42, H * 0.56);
  layerCtx.rotate(-0.42);
  layerCtx.scale(1, 0.26);
  const bar = layerCtx.createRadialGradient(0, 0, 0, 0, 0, diagonal * 0.5);
  bar.addColorStop(0, 'rgba(255,225,180,.6)');
  bar.addColorStop(0.35, 'rgba(255,200,150,.22)');
  bar.addColorStop(1, 'rgba(255,190,140,0)');
  layerCtx.fillStyle = bar;
  layerCtx.beginPath();
  layerCtx.arc(0, 0, diagonal * 0.5, 0, Math.PI * 2);
  layerCtx.fill();
  layerCtx.restore();
  for (let i = 0; i < 500; i++) {
    const alongBar = (random() - 0.5) * 2,
      acrossBar = (random() - 0.5) * 0.28,
      x =
        W * 0.42 +
        Math.cos(-0.42) * alongBar * diagonal * 0.42 -
        Math.sin(-0.42) * acrossBar * diagonal * 0.42,
      y =
        H * 0.56 +
        Math.sin(-0.42) * alongBar * diagonal * 0.42 +
        Math.cos(-0.42) * acrossBar * diagonal * 0.42;
    layerCtx.fillStyle =
      'rgba(255,' +
      ((205 + random() * 40) | 0) +
      ',' +
      ((150 + random() * 60) | 0) +
      ',' +
      (0.25 + random() * 0.5) +
      ')';
    layerCtx.fillRect(x, y, 0.6 + random() * 1.4, 0.6 + random() * 1.4);
  }
  // polvo oscuro en manchas
  for (let i = 0; i < 10; i++) {
    const x = random() * W,
      y = random() * H,
      radius = diagonal * (0.04 + random() * 0.08),
      dustGradient = layerCtx.createRadialGradient(x, y, 0, x, y, radius);
    dustGradient.addColorStop(0, 'rgba(14,8,6,.55)');
    dustGradient.addColorStop(1, 'rgba(14,8,6,0)');
    layerCtx.fillStyle = dustGradient;
    layerCtx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  // la nebulosa de la Tarántula: rosada, con filamentos y su cúmulo de estrellas jóvenes R136
  const tarantulaX = W * 0.76,
    tarantulaY = H * 0.2,
    tarantulaRadius = diagonal * 0.17;
  for (let i = 0; i < 14; i++) {
    const angle = random() * Math.PI * 2,
      spread = tarantulaRadius * (0.2 + random() * 0.8),
      x = tarantulaX + Math.cos(angle) * spread * 0.6,
      y = tarantulaY + Math.sin(angle) * spread * 0.6,
      radius = tarantulaRadius * (0.25 + random() * 0.4),
      nebulaGradient = layerCtx.createRadialGradient(x, y, 0, x, y, radius);
    nebulaGradient.addColorStop(0, 'rgba(255,90,150,' + (0.18 + random() * 0.18) + ')');
    nebulaGradient.addColorStop(1, 'rgba(255,70,140,0)');
    layerCtx.fillStyle = nebulaGradient;
    layerCtx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  layerCtx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const startAngle = random() * Math.PI * 2;
    layerCtx.strokeStyle = 'rgba(255,150,190,' + (0.18 + random() * 0.2) + ')';
    layerCtx.lineWidth = 1 + random() * 2.5;
    layerCtx.beginPath();
    for (let j = 0; j <= 14; j++) {
      const angle = startAngle + j * 0.12 + Math.sin(j * 0.9 + i) * 0.15,
        radius = tarantulaRadius * (0.15 + j * 0.055);
      const x = tarantulaX + Math.cos(angle) * radius,
        y = tarantulaY + Math.sin(angle) * radius * 0.8;
      j ? layerCtx.lineTo(x, y) : layerCtx.moveTo(x, y);
    }
    layerCtx.stroke();
  }
  const r136 = layerCtx.createRadialGradient(
    tarantulaX,
    tarantulaY,
    0,
    tarantulaX,
    tarantulaY,
    tarantulaRadius * 0.18,
  );
  r136.addColorStop(0, 'rgba(235,245,255,.95)');
  r136.addColorStop(1, 'rgba(180,210,255,0)');
  layerCtx.fillStyle = r136;
  layerCtx.fillRect(
    tarantulaX - tarantulaRadius * 0.2,
    tarantulaY - tarantulaRadius * 0.2,
    tarantulaRadius * 0.4,
    tarantulaRadius * 0.4,
  );
  // la Pequeña Nube de Magallanes a lo lejos, y el puente de estrellas que las une
  const smallCloudX = W * 0.12,
    smallCloudY = H * 0.12;
  layerCtx.save();
  layerCtx.translate(smallCloudX, smallCloudY);
  layerCtx.rotate(0.5);
  layerCtx.scale(1, 0.55);
  const smallCloudGradient = layerCtx.createRadialGradient(0, 0, 0, 0, 0, diagonal * 0.08);
  smallCloudGradient.addColorStop(0, 'rgba(210,225,255,.5)');
  smallCloudGradient.addColorStop(1, 'rgba(190,210,255,0)');
  layerCtx.fillStyle = smallCloudGradient;
  layerCtx.beginPath();
  layerCtx.arc(0, 0, diagonal * 0.08, 0, Math.PI * 2);
  layerCtx.fill();
  layerCtx.restore();
  for (let i = 0; i < 70; i++) {
    const alongBridge = random(),
      x = smallCloudX + (W * 0.42 - smallCloudX) * alongBridge + (random() - 0.5) * diagonal * 0.05,
      y = smallCloudY + (H * 0.56 - smallCloudY) * alongBridge + (random() - 0.5) * diagonal * 0.05;
    layerCtx.fillStyle = 'rgba(200,220,255,' + (0.2 + random() * 0.4) + ')';
    layerCtx.fillRect(x, y, 1.1, 1.1);
  }
  // supernova 1987A: un punto brillante con su anillo interior y dos anillos exteriores
  const supernovaX = tarantulaX - tarantulaRadius * 0.55,
    supernovaY = tarantulaY + tarantulaRadius * 0.55;
  layerCtx.strokeStyle = 'rgba(255,220,200,.7)';
  layerCtx.lineWidth = 1;
  layerCtx.beginPath();
  layerCtx.ellipse(supernovaX, supernovaY, 5, 3, 0.5, 0, Math.PI * 2);
  layerCtx.stroke();
  layerCtx.strokeStyle = 'rgba(255,160,190,.45)';
  layerCtx.beginPath();
  layerCtx.ellipse(supernovaX - 3, supernovaY - 5, 12, 6, 0.5, 0, Math.PI * 2);
  layerCtx.stroke();
  layerCtx.beginPath();
  layerCtx.ellipse(supernovaX + 3, supernovaY + 5, 12, 6, 0.5, 0, Math.PI * 2);
  layerCtx.stroke();
  layerCtx.fillStyle = 'rgba(255,240,220,.95)';
  layerCtx.beginPath();
  layerCtx.arc(supernovaX, supernovaY, 1.4, 0, Math.PI * 2);
  layerCtx.fill();
  // muchas estrellas azuladas, jóvenes
  for (let i = 0; i < 480; i++) {
    const x = random() * W,
      y = random() * H,
      size = random() < 0.9 ? 0.5 + random() * 0.9 : 1.3 + random() * 1.3;
    layerCtx.fillStyle =
      ['rgba(255,255,255,', 'rgba(190,215,255,', 'rgba(170,200,255,'][i % 3] +
      (0.35 + random() * 0.55) +
      ')';
    layerCtx.fillRect(x, y, size, size);
  }
  magellanCanvas = canvas;
  magellanSizeKey = sizeKey;
  return canvas;
}
/** Dibuja el fondo de la Gran Nube de Magallanes en toda la pantalla (respaldo 2D). */
function drawMagallanes() {
  const canvas = buildMagellanicCloud();
  ctx.save();
  if (canvas) {
    const angle = Math.sin(time.t * 0.03) * 0.02;
    ctx.translate(W / 2, H / 2);
    ctx.rotate(angle);
    ctx.scale(1.07, 1.07);
    ctx.translate(-W / 2, -H / 2);
    ctx.drawImage(canvas, 0, 0, W, H);
  } else {
    ctx.fillStyle = '#04070e';
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
  for (const star of twinkleStars) {
    ctx.globalAlpha = 0.25 + 0.6 * Math.max(0, Math.sin(time.t * 1.9 + star.p));
    ctx.fillStyle = '#e8f4ff';
    ctx.fillRect(((star.x + 0.37) % 1) * W, ((star.y + 0.21) % 1) * H, 1.8, 1.8);
  }
  ctx.globalAlpha = 1;
}

// ---- Fondos de los niveles 4 a 8, como los muestran los telescopios ----
// Canvas ya pintados, por nivel y tamaño de pantalla ('nivel:anchoxalto').
const galaxyCanvasCache = {};
/**
 * Pinta una mancha de luz redonda con degradado radial.
 *
 * @param {CanvasRenderingContext2D} layerCtx Contexto donde pintar.
 * @param {number} x Centro horizontal, en píxeles de pantalla.
 * @param {number} y Centro vertical, en píxeles de pantalla.
 * @param {number} radius Radio, en píxeles de pantalla.
 * @param {string} innerColor Color del centro, en CSS.
 * @param {string} outerColor Color del borde, en CSS.
 */
function drawGlowBlob(layerCtx, x, y, radius, innerColor, outerColor) {
  const gradient = layerCtx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, innerColor);
  gradient.addColorStop(1, outerColor);
  layerCtx.fillStyle = gradient;
  layerCtx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}
// Pintores de cada fondo, por índice de nivel (3 a 7). Reciben el contexto, el ancho y alto y la
// diagonal de la pantalla (en píxeles) y un generador pseudoaleatorio con semilla fija.
const GALAXY_PAINTERS = {
  // Centaurus A: elíptica gigante y cálida, cruzada por una franja de polvo torcida con estrellas
  // jóvenes; chorros y lóbulos perpendiculares
  3: (layerCtx, W, H, diagonal, random) => {
    layerCtx.fillStyle = '#07060a';
    layerCtx.fillRect(0, 0, W, H);
    const centerX = W * 0.5,
      centerY = H * 0.38,
      laneAngle = -0.35,
      jetAngle = laneAngle + Math.PI / 2;
    for (const side of [-1, 1]) {
      const lobeX = centerX + Math.cos(jetAngle) * side * diagonal * 0.42,
        lobeY = centerY + Math.sin(jetAngle) * side * diagonal * 0.42;
      drawGlowBlob(
        layerCtx,
        lobeX,
        lobeY,
        diagonal * 0.24,
        'rgba(255,140,60,.2)',
        'rgba(255,120,50,0)',
      );
      layerCtx.fillStyle = 'rgba(160,200,255,.28)';
      layerCtx.beginPath();
      layerCtx.moveTo(centerX, centerY);
      layerCtx.lineTo(
        lobeX + Math.cos(laneAngle) * diagonal * 0.03,
        lobeY + Math.sin(laneAngle) * diagonal * 0.03,
      );
      layerCtx.lineTo(
        lobeX - Math.cos(laneAngle) * diagonal * 0.03,
        lobeY - Math.sin(laneAngle) * diagonal * 0.03,
      );
      layerCtx.closePath();
      layerCtx.fill();
    }
    drawGlowBlob(
      layerCtx,
      centerX,
      centerY,
      diagonal * 0.45,
      'rgba(255,236,205,.7)',
      'rgba(230,200,160,0)',
    );
    for (let i = 0; i < 700; i++) {
      const radius = Math.abs(random() + random() + random() - 1.5) * diagonal * 0.3,
        angle = random() * Math.PI * 2;
      layerCtx.fillStyle = 'rgba(255,230,195,' + (0.2 + random() * 0.5) + ')';
      layerCtx.fillRect(
        centerX + Math.cos(angle) * radius,
        centerY + Math.sin(angle) * radius * 0.85,
        1,
        1,
      );
    }
    layerCtx.save();
    layerCtx.translate(centerX, centerY);
    layerCtx.rotate(laneAngle);
    const dustLanePoint = u => {
      const p0 = [-diagonal * 0.48, diagonal * 0.02],
        p1 = [-diagonal * 0.15, -diagonal * 0.07],
        p2 = [diagonal * 0.15, diagonal * 0.07],
        p3 = [diagonal * 0.48, -diagonal * 0.02],
        v = 1 - u;
      return [
        v * v * v * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u * u * u * p3[0],
        v * v * v * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u * u * u * p3[1],
      ];
    };
    layerCtx.lineCap = 'round';
    for (const [lineWidth, alpha] of [
      [diagonal * 0.085, 0.55],
      [diagonal * 0.05, 0.85],
    ]) {
      layerCtx.strokeStyle = 'rgba(22,12,6,' + alpha + ')';
      layerCtx.lineWidth = lineWidth;
      layerCtx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const [x, y] = dustLanePoint(i / 40);
        i ? layerCtx.lineTo(x, y) : layerCtx.moveTo(x, y);
      }
      layerCtx.stroke();
    }
    for (let i = 0; i < 60; i++) {
      const [x, y] = dustLanePoint(random()),
        offset = (random() - 0.5) * diagonal * 0.07;
      if (i % 3 === 0) {
        drawGlowBlob(
          layerCtx,
          x,
          y + offset,
          5 + random() * 8,
          'rgba(255,120,175,.5)',
          'rgba(255,90,160,0)',
        );
      } else {
        layerCtx.fillStyle = 'rgba(170,200,255,.7)';
        layerCtx.fillRect(x, y + offset, 1.5, 1.5);
      }
    }
    layerCtx.restore();
  },
  // Remolino (M51): espiral vista de frente con dos brazos perfectos, regiones rosadas, polvo, y su
  // vecina NGC 5195 al final de un brazo
  4: (layerCtx, W, H, diagonal, random) => {
    layerCtx.fillStyle = '#050712';
    layerCtx.fillRect(0, 0, W, H);
    const centerX = W * 0.42,
      centerY = H * 0.46;
    let tipX = 0,
      tipY = 0;
    drawGlowBlob(
      layerCtx,
      centerX,
      centerY,
      diagonal * 0.5,
      'rgba(120,145,230,.14)',
      'rgba(90,110,220,0)',
    );
    for (let arm = 0; arm < 2; arm++) {
      const dustPoints = [];
      for (let i = 0; i < 900; i++) {
        const angle = (i / 900) * 6.6 + arm * Math.PI,
          radius = diagonal * 0.035 * Math.exp(0.3 * angle);
        if (radius > diagonal * 0.95) {
          break;
        }
        const x = centerX + Math.cos(angle) * radius + (random() - 0.5) * radius * 0.16,
          y = centerY + Math.sin(angle) * radius + (random() - 0.5) * radius * 0.16;
        layerCtx.fillStyle =
          ['rgba(150,180,255,', 'rgba(190,210,255,'][i % 2] + (0.2 + random() * 0.45) + ')';
        layerCtx.beginPath();
        layerCtx.arc(x, y, 0.6 + random() * 2, 0, Math.PI * 2);
        layerCtx.fill();
        if (i % 20 === 0) {
          drawGlowBlob(
            layerCtx,
            x,
            y,
            6 + random() * 12,
            'rgba(255,115,170,.5)',
            'rgba(255,90,160,0)',
          );
        }
        dustPoints.push([
          centerX + Math.cos(angle - 0.12) * radius * 0.95,
          centerY + Math.sin(angle - 0.12) * radius * 0.95,
        ]);
        if (arm === 0) {
          tipX = x;
          tipY = y;
        }
      }
      layerCtx.strokeStyle = 'rgba(25,15,10,.45)';
      layerCtx.lineWidth = diagonal * 0.014;
      layerCtx.lineCap = 'round';
      layerCtx.beginPath();
      dustPoints.forEach(([x, y], i) => (i ? layerCtx.lineTo(x, y) : layerCtx.moveTo(x, y)));
      layerCtx.stroke();
    }
    drawGlowBlob(
      layerCtx,
      centerX,
      centerY,
      diagonal * 0.13,
      'rgba(255,240,205,.9)',
      'rgba(255,210,150,0)',
    );
    const companionX = clamp(tipX, W * 0.2, W * 0.85),
      companionY = clamp(tipY, H * 0.1, H * 0.85);
    drawGlowBlob(
      layerCtx,
      companionX,
      companionY,
      diagonal * 0.08,
      'rgba(255,225,180,.75)',
      'rgba(240,200,150,0)',
    );
    layerCtx.strokeStyle = 'rgba(30,18,10,.6)';
    layerCtx.lineWidth = diagonal * 0.008;
    layerCtx.beginPath();
    layerCtx.moveTo(companionX - diagonal * 0.05, companionY - diagonal * 0.01);
    layerCtx.lineTo(companionX + diagonal * 0.04, companionY + diagonal * 0.02);
    layerCtx.stroke();
  },
  // Sombrero (M104): vista casi de lado, con un núcleo enorme y brillante, su franja oscura de
  // polvo y cientos de cúmulos globulares
  5: (layerCtx, W, H, diagonal, random) => {
    layerCtx.fillStyle = '#05050a';
    layerCtx.fillRect(0, 0, W, H);
    const centerX = W * 0.5,
      centerY = H * 0.36;
    for (let i = 0; i < 260; i++) {
      const radius = Math.abs(random() + random() - 1) * diagonal * 0.55,
        angle = random() * Math.PI * 2;
      drawGlowBlob(
        layerCtx,
        centerX + Math.cos(angle) * radius,
        centerY + Math.sin(angle) * radius * 0.8,
        2 + random() * 2.5,
        'rgba(255,235,200,.55)',
        'rgba(255,220,180,0)',
      );
    }
    layerCtx.save();
    layerCtx.translate(centerX, centerY);
    layerCtx.scale(1, 0.62);
    drawGlowBlob(layerCtx, 0, 0, diagonal * 0.34, 'rgba(255,246,225,.9)', 'rgba(240,215,170,0)');
    layerCtx.restore();
    layerCtx.save();
    layerCtx.translate(centerX, centerY);
    layerCtx.scale(1, 0.12);
    drawGlowBlob(layerCtx, 0, 0, diagonal * 0.6, 'rgba(225,200,155,.6)', 'rgba(210,180,140,0)');
    layerCtx.restore();
    layerCtx.fillStyle = 'rgba(18,10,6,.92)';
    layerCtx.beginPath();
    layerCtx.ellipse(
      centerX,
      centerY + diagonal * 0.012,
      diagonal * 0.5,
      diagonal * 0.02,
      0,
      0,
      Math.PI * 2,
    );
    layerCtx.fill();
    layerCtx.strokeStyle = 'rgba(255,225,190,.35)';
    layerCtx.lineWidth = 1.5;
    layerCtx.beginPath();
    layerCtx.ellipse(
      centerX,
      centerY + diagonal * 0.012,
      diagonal * 0.52,
      diagonal * 0.026,
      0,
      0,
      Math.PI * 2,
    );
    layerCtx.stroke();
  },
  // M87: elíptica gigante y suave, rodeada de miles de cúmulos globulares, con su chorro azul con
  // nudos; en el centro, el anillo de la primera fotografía
  6: (layerCtx, W, H, diagonal, random) => {
    layerCtx.fillStyle = '#07050a';
    layerCtx.fillRect(0, 0, W, H);
    const centerX = W * 0.32,
      centerY = H * 0.44;
    drawGlowBlob(
      layerCtx,
      centerX,
      centerY,
      diagonal * 0.6,
      'rgba(255,232,200,.55)',
      'rgba(240,205,160,0)',
    );
    for (let i = 0; i < 1100; i++) {
      const radius = Math.abs(random() + random() + random() - 1.5) * diagonal * 0.5,
        angle = random() * Math.PI * 2;
      layerCtx.fillStyle = 'rgba(255,225,185,' + (0.25 + random() * 0.5) + ')';
      layerCtx.fillRect(
        centerX + Math.cos(angle) * radius,
        centerY + Math.sin(angle) * radius,
        1.2,
        1.2,
      );
    }
    const jetAngle = -0.55,
      jetLength = diagonal * 0.5,
      jetGradient = layerCtx.createLinearGradient(
        centerX,
        centerY,
        centerX + Math.cos(jetAngle) * jetLength,
        centerY + Math.sin(jetAngle) * jetLength,
      );
    jetGradient.addColorStop(0, 'rgba(190,220,255,.85)');
    jetGradient.addColorStop(1, 'rgba(150,190,255,0)');
    layerCtx.fillStyle = jetGradient;
    layerCtx.beginPath();
    layerCtx.moveTo(centerX - Math.sin(jetAngle) * 2, centerY + Math.cos(jetAngle) * 2);
    layerCtx.lineTo(
      centerX + Math.cos(jetAngle) * jetLength - Math.sin(jetAngle) * diagonal * 0.02,
      centerY + Math.sin(jetAngle) * jetLength + Math.cos(jetAngle) * diagonal * 0.02,
    );
    layerCtx.lineTo(
      centerX + Math.cos(jetAngle) * jetLength + Math.sin(jetAngle) * diagonal * 0.02,
      centerY + Math.sin(jetAngle) * jetLength - Math.cos(jetAngle) * diagonal * 0.02,
    );
    layerCtx.lineTo(centerX + Math.sin(jetAngle) * 2, centerY - Math.cos(jetAngle) * 2);
    layerCtx.closePath();
    layerCtx.fill();
    for (let i = 1; i <= 6; i++) {
      const alongJet = i / 7,
        knotX = centerX + Math.cos(jetAngle) * jetLength * alongJet,
        knotY = centerY + Math.sin(jetAngle) * jetLength * alongJet;
      drawGlowBlob(
        layerCtx,
        knotX,
        knotY,
        diagonal * 0.012 * (1 + alongJet),
        'rgba(225,240,255,' + (0.8 - alongJet * 0.5) + ')',
        'rgba(180,215,255,0)',
      );
    }
    layerCtx.strokeStyle = 'rgba(255,140,60,.85)';
    layerCtx.lineWidth = 3;
    layerCtx.beginPath();
    layerCtx.arc(centerX, centerY, 7, 0, Math.PI * 2);
    layerCtx.stroke();
    layerCtx.fillStyle = '#000';
    layerCtx.beginPath();
    layerCtx.arc(centerX, centerY, 4.5, 0, Math.PI * 2);
    layerCtx.fill();
  },
  // Sagitario A*: el centro de nuestra galaxia, lleno de estrellas enrojecidas por el polvo, nubes
  // oscuras, el gas en espiral alrededor del agujero negro
  7: (layerCtx, W, H, diagonal, random) => {
    layerCtx.fillStyle = '#0a0607';
    layerCtx.fillRect(0, 0, W, H);
    const centerX = CX,
      centerY = CY;
    layerCtx.save();
    layerCtx.translate(centerX, centerY);
    layerCtx.rotate(-0.5);
    layerCtx.scale(1, 0.35);
    drawGlowBlob(layerCtx, 0, 0, diagonal * 0.8, 'rgba(255,170,110,.28)', 'rgba(200,110,70,0)');
    layerCtx.restore();
    for (let i = 0; i < 1500; i++) {
      const alongBand = (random() - 0.5) * 2,
        acrossBand = (random() + random() + random() - 1.5) * 0.5,
        x =
          centerX +
          Math.cos(-0.5) * alongBand * diagonal * 0.6 -
          Math.sin(-0.5) * acrossBand * diagonal * 0.35,
        y =
          centerY +
          Math.sin(-0.5) * alongBand * diagonal * 0.6 +
          Math.cos(-0.5) * acrossBand * diagonal * 0.35;
      layerCtx.fillStyle =
        ['rgba(255,200,150,', 'rgba(255,170,120,', 'rgba(255,240,220,'][i % 3] +
        (0.2 + random() * 0.6) +
        ')';
      layerCtx.fillRect(x, y, random() < 0.9 ? 1 : 2, random() < 0.9 ? 1 : 2);
    }
    for (let i = 0; i < 9; i++) {
      const x = random() * W,
        y = random() * H,
        radius = diagonal * (0.05 + random() * 0.09);
      drawGlowBlob(layerCtx, x, y, radius, 'rgba(10,5,4,.6)', 'rgba(10,5,4,0)');
    }
    layerCtx.strokeStyle = 'rgba(255,90,110,.32)';
    layerCtx.lineCap = 'round';
    for (let arm = 0; arm < 3; arm++) {
      layerCtx.lineWidth = 3 + arm;
      layerCtx.beginPath();
      for (let i = 0; i <= 30; i++) {
        const angle = arm * 2.1 + i * 0.1,
          radius = diagonal * (0.05 + i * 0.005);
        const x = centerX + Math.cos(angle) * radius,
          y = centerY + Math.sin(angle) * radius * 0.8;
        i ? layerCtx.lineTo(x, y) : layerCtx.moveTo(x, y);
      }
      layerCtx.stroke();
    }
    layerCtx.strokeStyle = 'rgba(255,120,100,.18)';
    layerCtx.lineWidth = diagonal * 0.025;
    layerCtx.beginPath();
    layerCtx.ellipse(centerX, centerY, diagonal * 0.22, diagonal * 0.12, -0.3, 0, Math.PI * 2);
    layerCtx.stroke();
  },
};
/**
 * Dibuja en toda la pantalla el fondo 2D de un nivel lejano; la primera vez lo pinta (con 420
 * estrellas encima) y lo guarda en `galaxyCanvasCache`.
 *
 * @param {number} levelIndex Índice del nivel, de 3 a 7 (una clave de `GALAXY_PAINTERS`).
 */
function drawGalBG(levelIndex) {
  const cacheKey = levelIndex + ':' + Math.round(W) + 'x' + Math.round(H);
  if (!galaxyCanvasCache[cacheKey] && document.createElement) {
    const canvas = document.createElement('canvas');
    if (canvas && canvas.getContext) {
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * pixelRatio);
      canvas.height = Math.round(H * pixelRatio);
      const layerCtx = canvas.getContext('2d');
      if (layerCtx && layerCtx.setTransform) {
        layerCtx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        let seed = 7000 + levelIndex * 131;
        const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        GALAXY_PAINTERS[levelIndex](layerCtx, W, H, Math.hypot(W, H), random);
        for (let k = 0; k < 420; k++) {
          const x = random() * W,
            y = random() * H,
            size = random() < 0.9 ? 0.5 + random() * 0.9 : 1.3 + random() * 1.2;
          layerCtx.fillStyle =
            ['rgba(255,255,255,', 'rgba(200,215,255,', 'rgba(255,236,205,'][k % 3] +
            (0.3 + random() * 0.55) +
            ')';
          layerCtx.fillRect(x, y, size, size);
        }
        galaxyCanvasCache[cacheKey] = canvas;
      }
    }
  }
  const canvas = galaxyCanvasCache[cacheKey];
  ctx.save();
  if (canvas) {
    const angle = Math.sin(time.t * 0.025) * 0.02;
    ctx.translate(W / 2, H / 2);
    ctx.rotate(angle);
    ctx.scale(1.07, 1.07);
    ctx.translate(-W / 2, -H / 2);
    ctx.drawImage(canvas, 0, 0, W, H);
  } else {
    ctx.fillStyle = '#06060c';
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
  for (const star of twinkleStars) {
    ctx.globalAlpha = 0.25 + 0.6 * Math.max(0, Math.sin(time.t * 1.6 + star.p + levelIndex));
    ctx.fillStyle = '#eef3ff';
    ctx.fillRect(
      ((star.x + levelIndex * 0.13) % 1) * W,
      ((star.y + levelIndex * 0.29) % 1) * H,
      1.8,
      1.8,
    );
  }
  ctx.globalAlpha = 1;
}

/** Lo que este módulo hace al cargar el juego; main.js lo llama en orden. */
export function initBackgrounds2d() {
  twinkleStars = Array.from({ length: 26 }, (_, i) => ({
    x: (i * 0.6180339) % 1,
    y: (i * 0.7548776) % 1,
    p: i * 1.7,
  }));
}

export { drawAndromeda, drawGalBG, drawMagallanes };
