/**
 * Rocas en 3D y su respaldo en 2D (sin WebGL), la carga del poder y el aura del planeta.
 * Las rocas se preparan una vez en imágenes pequeñas y luego solo se copian.
 */
import { BONE, CX, CY, DPR, PR, S, ctx, frac } from '../core/display.js';
import { run } from '../core/state.js';
import { chargeMax, sizeK } from '../game/planets.js';
import { effects, pipFlash, time, tutorialState } from '../core/run-state.js';
import { wh, whShock } from '../game/wormhole.js';
import { bend } from '../game/gravitational-lens.js';
import { doblesHechos } from '../game/progress.js';

/**
 * Dibuja un asteroide con la imagen ya preparada de su forma, giro y tamaño, con el lado
 * iluminado hacia el agujero negro. Si no hay imagen, dibuja un círculo del color de respaldo.
 *
 * @param {number} x Posición horizontal, en píxeles de pantalla.
 * @param {number} y Posición vertical, en píxeles de pantalla.
 * @param {number} r Radio, en píxeles de pantalla.
 * @param {number} seed Semilla que elige la forma.
 * @param {number} rotation Giro, en radianes.
 * @param {string} color Color CSS de respaldo.
 * @param {number} alpha Opacidad, de 0 a 1.
 */
function drawAst(x, y, r, seed, rotation, color, alpha) {
  let pixelScale = 1;
  try {
    const transform = ctx.getTransform && ctx.getTransform();
    pixelScale = transform ? Math.hypot(transform.a, transform.b) : window.devicePixelRatio || 1;
  } catch (e) {}
  const spriteRadius =
      ASTEROID_SPRITE_RADII.find(size => size >= r * pixelScale) ||
      ASTEROID_SPRITE_RADII[ASTEROID_SPRITE_RADII.length - 1],
    shape = Math.floor(frac(Math.abs(seed) * 0.137) * 8),
    frameIndex =
      Math.floor(
        ((((rotation % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2)) * 12,
      ) % 12;
  const sprite = getAsteroidSprite(shape, frameIndex, spriteRadius);
  if (!sprite) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  const angleToCenter = Math.atan2(CY - y, CX - x),
    drawSize = (sprite.width / pixelScale) * ((r * pixelScale) / spriteRadius);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(angleToCenter - Math.PI / 2);
  ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
  ctx.restore();
}

/**
 * Con el poder listo, dibuja un aura que late detrás del planeta: se nota de reojo sin quitar la
 * vista del anillo de arriba.
 *
 * @param {number} px Posición horizontal del planeta, en píxeles de pantalla.
 * @param {number} py Posición vertical del planeta, en píxeles de pantalla.
 */
function drawPowerAura(px, py) {
  if (run.charge < chargeMax()) {
    return;
  }
  const planetRadius = PR * S * 1.15 * sizeK(),
    beat = 0.5 + 0.5 * Math.sin(effects.readyT * 6),
    auraRadius = planetRadius * (2.1 + 0.35 * beat);
  const glow = ctx.createRadialGradient(px, py, planetRadius * 0.8, px, py, auraRadius);
  if (glow && glow.addColorStop) {
    glow.addColorStop(0, 'rgba(255,211,107,' + (0.55 + 0.25 * beat) + ')');
    glow.addColorStop(1, 'rgba(255,160,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, py, auraRadius, 0, Math.PI * 2);
    ctx.fill();
  }
  if (effects.chargeFlash > 0) {
    ctx.globalAlpha = effects.chargeFlash * 0.8;
    ctx.strokeStyle = '#fff1c4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py, planetRadius * (1.3 + (1 - effects.chargeFlash) * 2.5), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

/**
 * Dibuja el anillo de carga pegado al planeta (un arco por cada Perfecto), las chispas cuando
 * está lleno y, mientras se aprende el salto doble, una flecha con "desliza".
 *
 * @param {number} px Posición horizontal del planeta, en píxeles de pantalla.
 * @param {number} py Posición vertical del planeta, en píxeles de pantalla.
 * @param {number} zoom Zoom de la escena (no se usa).
 */
function drawCharge(px, py, zoom) {
  const planetRadius = PR * S * 1.15 * sizeK(),
    maxCharge = chargeMax(),
    isReady = run.charge >= maxCharge,
    ringRadius = planetRadius + 5,
    gap = 0.22,
    segmentAngle = (Math.PI * 2) / maxCharge;
  ctx.lineCap = 'round';
  if (maxCharge > 6) {
    // Con muchos Perfectos (Plutón) un solo arco que se llena se lee mejor que muchas rayitas.
    const flash = Math.max(...pipFlash),
      startAngle = -Math.PI / 2,
      endAngle = startAngle + Math.PI * 2 * Math.min(1, run.charge / maxCharge);
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = BONE;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(px, py, ringRadius, 0, Math.PI * 2);
    ctx.stroke();
    if (run.charge > 0) {
      ctx.globalAlpha = isReady ? 0.95 : 0.85;
      ctx.strokeStyle = '#ffd36b';
      ctx.lineWidth = 2.6 + flash * 2.2;
      ctx.beginPath();
      ctx.arc(px, py, ringRadius + flash * 1.5, startAngle, endAngle);
      ctx.stroke();
      if (!isReady) {
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#fff4cf';
        ctx.beginPath();
        ctx.arc(
          px + Math.cos(endAngle) * (ringRadius + flash * 1.5),
          py + Math.sin(endAngle) * (ringRadius + flash * 1.5),
          1.8 + flash * 1.5,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  } else {
    for (let i = 0; i < maxCharge; i++) {
      const startAngle = -Math.PI / 2 + i * segmentAngle + gap / 2,
        endAngle = startAngle + segmentAngle - gap,
        isFilled = i < run.charge;
      ctx.globalAlpha = isFilled ? (isReady ? 0.95 : 0.85) : 0.22;
      ctx.strokeStyle = isFilled ? '#ffd36b' : BONE;
      ctx.lineWidth = 2.6 + pipFlash[i] * 2.2;
      ctx.beginPath();
      ctx.arc(px, py, ringRadius + pipFlash[i] * 2, startAngle, endAngle);
      ctx.stroke();
    }
  }
  if (isReady && Math.random() < 0.5) {
    // estela de chispas doradas que salen del planeta
    const angle = Math.random() * Math.PI * 2,
      worldX = (px - CX) / S,
      worldY = (py - CY) / S;
    effects.particles.push({
      x: worldX + Math.cos(angle) * PR * 1.1,
      y: worldY + Math.sin(angle) * PR * 1.1,
      vx: Math.cos(angle) * 25,
      vy: Math.sin(angle) * 25 + 20,
      life: 0.5 + Math.random() * 0.4,
      col: Math.random() < 0.5 ? '#ffd36b' : '#ffb34d',
      s: 1 + Math.random() * 1.6,
    });
  }
  // Mientras se aprende el salto doble (menos de 3 usados), una flecha sube sobre el planeta.
  const isLearning = !tutorialState.tutorial && doblesHechos < 3;
  if (isReady && (isLearning || tutorialState.hintT > 0) && !wh && !whShock && !bend.on) {
    const arrowAlpha = isLearning ? 1 : Math.min(1, tutorialState.hintT),
      cycle = (time.t * 1.4) % 1,
      arrowBaseY = py - planetRadius - 12;
    for (let k = 0; k < 2; k++) {
      const phase = (cycle + k * 0.5) % 1,
        arrowY = arrowBaseY - phase * 22,
        alpha = Math.sin(Math.PI * phase);
      ctx.globalAlpha = arrowAlpha * alpha * 0.95;
      ctx.strokeStyle = '#ffd36b';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(px - 6, arrowY + 3);
      ctx.lineTo(px, arrowY - 3);
      ctx.lineTo(px + 6, arrowY + 3);
      ctx.stroke();
    }
    if (isLearning) {
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#ffd36b';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.font = '500 11px Unbounded, system-ui, sans-serif';
      if (ctx.letterSpacing !== undefined) {
        ctx.letterSpacing = '2px';
      }
      ctx.fillText('DESLIZA', px, arrowBaseY - 30);
      if (ctx.letterSpacing !== undefined) {
        ctx.letterSpacing = '0px';
      }
    }
  }
  ctx.globalAlpha = 1;
}

// Asteroides en 3D con WebGL, con la misma luz cálida del disco del agujero negro que los
// planetas. Cada roca es un elipsoide deformado con ruido, con cráteres hundidos de borde
// levantado, calculado con trazado de rayos.
const asteroidGL = (() => {
  let canvas = null,
    gl = null,
    program = null,
    uniforms = {},
    isReady = null;
  const FRAGMENT_SOURCE = `precision highp float;
    uniform vec2 uRes; uniform float uSeed, uAng; uniform vec3 uAx, uE, uLC;
    float h31(vec3 p){ p = fract(p*vec3(.1031, .11369, .13787)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y)*p.z); }
    float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
      return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
    float fbm(vec3 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++){ s += a*n3(p); p = p*2.03 + vec3(1.7, 9.2, 3.1); a *= .5; } return s; }
    mat3 rotA(vec3 ax, float a){ ax = normalize(ax); float c = cos(a), s = sin(a), C = 1. - c;
      return mat3(c + ax.x*ax.x*C, ax.y*ax.x*C + ax.z*s, ax.z*ax.x*C - ax.y*s,
                  ax.x*ax.y*C - ax.z*s, c + ax.y*ax.y*C, ax.z*ax.y*C + ax.x*s,
                  ax.x*ax.z*C + ax.y*s, ax.y*ax.z*C - ax.x*s, c + ax.z*ax.z*C); }
    float craters(vec3 p){
      vec3 q = normalize(p); float h = 0.;
      for (int i = 0; i < 16; i++){ float fi = float(i);
        vec3 c = normalize(vec3(h31(vec3(fi, uSeed, 1.)) - .5, h31(vec3(fi, uSeed, 2.)) - .5, h31(vec3(fi, uSeed, 3.)) - .5));
        float r = i < 5 ? .2 + .26*h31(vec3(fi, uSeed, 4.)) : .06 + .1*h31(vec3(fi, uSeed, 4.)), d = length(q - c)/r;
        h += (d < 1. ? (d*d - 1.)*r*.55 : 0.) + r*.22*exp(-pow((d - 1.)*3.2, 2.)); }   // cuenco hundido y borde levantado
      return h;
    }
    float sdf(vec3 p){ return (length(p/uE) - 1.)*.75 - .26*(fbm(p*1.1 + uSeed) - .5) - .06*(fbm(p*4.5 + uSeed*2.) - .5) - .018*(n3(p*16. + uSeed) - .5) - craters(p)*.34; }
    vec3 nrm(vec3 p){ vec2 e = vec2(.004, -.004);
      return normalize(e.xyy*sdf(p + e.xyy) + e.yyx*sdf(p + e.yyx) + e.yxy*sdf(p + e.yxy) + e.xxx*sdf(p + e.xxx)); }
    void main(){
      vec2 uv = (gl_FragCoord.xy/uRes*2. - 1.)*1.45;
      mat3 R = rotA(uAx, uAng), Ri = rotA(uAx, -uAng);
      vec3 ro = Ri*vec3(uv, 2.5), rd = Ri*vec3(0., 0., -1.);
      float t = 0., d = 1.; bool hit = false;
      for (int i = 0; i < 64; i++){ d = sdf(ro + rd*t); if (d < .0015){ hit = true; break; } t += d*.85; if (t > 5.) break; }
      if (!hit){ gl_FragColor = vec4(0.); return; }
      vec3 p = ro + rd*t, n = R*nrm(p);                       // normal en el espacio de la pantalla
      vec3 L = normalize(vec3(0., -1., .55)), V = vec3(0., 0., 1.);   // la luz viene de abajo: hacia el agujero negro
      float crd = clamp(-craters(p)*2.2, 0., 1.);
      float tone = fbm(p*3.1 + uSeed*3.), fine = fbm(p*11. + uSeed);
      vec3 alb = mix(vec3(.34, .33, .32), vec3(.62, .6, .57), tone)*(.8 + .38*fine)*(1. - .3*crd);   // regolito gris, más oscuro dentro de los cráteres
      alb = mix(alb, alb*vec3(1.08, .98, .86), smoothstep(.55, .75, fbm(p*1.8 + 7.)));                  // manchas un poco más cálidas
      float dif = max(dot(n, L), 0.), wrap = max(dot(n, L)*.6 + .4, 0.);
      float soft = max(dot(n, L)*.5 + .5, 0.);                                                        // luz que envuelve: la sombra no queda negra
      vec3 col = alb*(uLC*pow(dif, 1.05)*1.15 + uLC*soft*soft*.28 + vec3(.2, .21, .27)*(.65 + .35*n.z));                     // luz del disco + un poco de cielo
      col += vec3(1., .5, .2)*pow(1. - max(dot(n, V), 0.), 3.)*wrap*.55;                               // borde encendido por el disco
      col = col/(1. + col*.35); col = pow(col, vec3(.92));
      gl_FragColor = vec4(col, 1.);
    }`;
  function initGL() {
    if (isReady !== null) {
      return isReady;
    }
    isReady = false;
    try {
      canvas = document.createElement('canvas');
      gl = canvas.getContext('webgl', {
        premultipliedAlpha: false,
        preserveDrawingBuffer: true,
        antialias: false,
      });
      if (!gl) {
        return false;
      }
      const compileShader = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          console.warn('ASTGL', gl.getShaderInfoLog(shader));
          return null;
        }
        return shader;
      };
      const vertexShader = compileShader(
          gl.VERTEX_SHADER,
          'attribute vec2 aP; void main(){ gl_Position = vec4(aP, 0., 1.); }',
        ),
        fragmentShader = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SOURCE);
      if (!vertexShader || !fragmentShader) {
        return false;
      }
      program = gl.createProgram();
      gl.attachShader(program, vertexShader);
      gl.attachShader(program, fragmentShader);
      gl.bindAttribLocation(program, 0, 'aP');
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        return false;
      }
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      ['uRes', 'uSeed', 'uAng', 'uAx', 'uE', 'uLC'].forEach(
        name => (uniforms[name] = gl.getUniformLocation(program, name)),
      );
      isReady = true;
    } catch (e) {
      isReady = false;
    }
    return isReady;
  }
  /**
   * Dibuja una roca en una imagen, a doble resolución y luego reducida para suavizar los bordes.
   *
   * @param {number} shape Forma, de 0 a 7.
   * @param {number} frame Giro, de 0 a 11 (doceavos de vuelta).
   * @param {number} size Lado de la imagen, en píxeles reales.
   * @returns {HTMLCanvasElement|null} La imagen, o null sin WebGL.
   */
  function bake(shape, frame, size) {
    if (!initGL()) {
      return null;
    }
    const renderSize = size * 2;
    if (canvas.width !== renderSize || canvas.height !== renderSize) {
      canvas.width = renderSize;
      canvas.height = renderSize;
    }
    gl.viewport(0, 0, renderSize, renderSize);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const seed = shape * 7.31 + 1.7,
      fractional = x => x - Math.floor(x),
      random = index => fractional(Math.sin(seed * 91.7 + index * 12.9898) * 43758.5453);
    gl.uniform2f(uniforms.uRes, renderSize, renderSize);
    gl.uniform1f(uniforms.uSeed, seed);
    gl.uniform1f(uniforms.uAng, (frame / 12) * Math.PI * 2 + shape);
    gl.uniform3f(uniforms.uAx, 0.3 + random(1), 1, 0.2 + random(2) * 0.6);
    gl.uniform3f(
      uniforms.uE,
      1.18 + 0.14 * random(5),
      0.74 + 0.14 * random(3),
      0.8 + 0.12 * random(4),
    );
    gl.uniform3f(uniforms.uLC, 1.25, 0.98, 0.82);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = size;
    const spriteCtx = sprite.getContext('2d');
    if (!spriteCtx) {
      return null;
    }
    // Sombra suave detrás, para que la roca se despegue del cielo (como el halo de los planetas).
    const shadow = spriteCtx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.26,
      size / 2,
      size / 2,
      size * 0.44,
    );
    shadow.addColorStop(0, 'rgba(3,4,10,.22)');
    shadow.addColorStop(1, 'rgba(3,4,10,0)');
    spriteCtx.fillStyle = shadow;
    spriteCtx.fillRect(0, 0, size, size);
    spriteCtx.imageSmoothingEnabled = true;
    spriteCtx.imageSmoothingQuality = 'high';
    spriteCtx.drawImage(canvas, 0, 0, size, size);
    return sprite;
  }
  return { bake, ok: () => initGL() };
})();

const asteroidSpriteCache = {};

const ASTEROID_SPRITE_RADII = [8, 12, 16, 22, 30, 40, 54, 72];

// radios fijos en píxeles: la memoria no crece
/**
 * Devuelve (y guarda) la imagen de un asteroide. Con WebGL es la roca 3D; sin WebGL, un dibujo
 * 2D sombreado con cráteres.
 *
 * @param {number} shape Forma, de 0 a 7.
 * @param {number} frame Giro, de 0 a 11.
 * @param {number} spriteRadius Radio, en píxeles reales (uno de ASTEROID_SPRITE_RADII).
 * @returns {HTMLCanvasElement|null} La imagen, o null si no se pudo crear.
 */
function getAsteroidSprite(shape, frame, spriteRadius) {
  const key = shape + '_' + frame + '_' + spriteRadius;
  if (asteroidSpriteCache[key]) {
    return asteroidSpriteCache[key];
  }
  {
    const bakedSprite = asteroidGL.bake(shape, frame, Math.ceil(spriteRadius * 2.9) + 2);
    if (bakedSprite) {
      return (asteroidSpriteCache[key] = bakedSprite);
    }
  } // sin GPU sigue el dibujo 2D de abajo
  const size = Math.ceil(spriteRadius * 2.9) + 2,
    canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const spriteCtx = canvas.getContext('2d');
  if (!spriteCtx) {
    return null;
  }
  const cx = size / 2,
    cy = size / 2,
    rotation = (frame / 12) * Math.PI * 2,
    seed = shape * 7.31 + 1.7,
    pointCount = 13,
    points = [];
  const random = index => frac(Math.sin(seed * 91.7 + index * 12.9898) * 43758.5453);
  const elongation = 0.8 + 0.14 * random(99); // roca alargada tipo papa, no bola
  for (let i = 0; i < pointCount; i++) {
    const angle = (i / pointCount) * Math.PI * 2,
      radius = spriteRadius * (0.92 + 0.2 * random(i) + 0.08 * Math.sin(angle * 3 + seed)),
      localX = Math.cos(angle) * radius,
      localY = Math.sin(angle) * radius * elongation;
    points.push([
      cx + localX * Math.cos(rotation) - localY * Math.sin(rotation),
      cy + localX * Math.sin(rotation) + localY * Math.cos(rotation),
    ]);
  }
  const traceOutline = () => {
    spriteCtx.beginPath();
    for (let i = 0; i <= pointCount; i++) {
      const point = points[i % pointCount],
        nextPoint = points[(i + 1) % pointCount],
        midX = (point[0] + nextPoint[0]) / 2,
        midY = (point[1] + nextPoint[1]) / 2;
      i ? spriteCtx.quadraticCurveTo(point[0], point[1], midX, midY) : spriteCtx.moveTo(midX, midY);
    }
    spriteCtx.closePath();
  };
  // cuerpo: hueso cálido, la luz llega desde abajo (el disco del agujero negro)
  traceOutline();
  const body = spriteCtx.createLinearGradient(0, cy - spriteRadius, 0, cy + spriteRadius);
  body.addColorStop(0, '#887f71');
  body.addColorStop(0.42, '#c6bca8');
  body.addColorStop(0.8, '#ece3d0');
  body.addColorStop(1, '#f7efdf');
  spriteCtx.fillStyle = body;
  spriteCtx.fill();
  spriteCtx.save();
  traceOutline();
  spriteCtx.clip();
  // volumen: oscurece los bordes para que se lea redondeada
  const shading = spriteCtx.createRadialGradient(
    cx,
    cy + spriteRadius * 0.2,
    spriteRadius * 0.3,
    cx,
    cy,
    spriteRadius * 1.1,
  );
  shading.addColorStop(0, 'rgba(40,34,28,0)');
  shading.addColorStop(1, 'rgba(40,34,28,.45)');
  spriteCtx.fillStyle = shading;
  spriteCtx.fillRect(0, 0, size, size);
  // grano de roca (gira con ella)
  for (let j = 0; j < 46; j++) {
    const angle = rotation + random(200 + j) * 6.283,
      distance = spriteRadius * Math.sqrt(random(300 + j)),
      x = cx + Math.cos(angle) * distance,
      y = cy + Math.sin(angle) * distance * elongation,
      grainSize = Math.max(0.6, spriteRadius * (0.025 + 0.04 * random(400 + j)));
    spriteCtx.fillStyle = random(500 + j) < 0.55 ? 'rgba(60,52,44,.22)' : 'rgba(255,250,236,.18)';
    spriteCtx.beginPath();
    spriteCtx.arc(x, y, grainSize, 0, 6.283);
    spriteCtx.fill();
  }
  // cráteres de tamaños distintos: sombra dentro del lado de la luz, borde iluminado del lado
  // contrario
  const craterCount = 3 + Math.floor(random(7) * 3);
  for (let j = 0; j < craterCount; j++) {
    const angle = rotation + random(30 + j) * 6.283,
      distance = spriteRadius * (0.15 + 0.55 * random(40 + j)),
      craterRadius = spriteRadius * (j ? 0.08 + 0.13 * random(50 + j) : 0.2 + 0.08 * random(50)),
      x = cx + Math.cos(angle) * distance,
      y = cy + Math.sin(angle) * distance * elongation;
    spriteCtx.fillStyle = 'rgba(60,52,44,.22)';
    spriteCtx.beginPath();
    spriteCtx.ellipse(x, y, craterRadius, craterRadius * 0.85, 0, 0, 6.283);
    spriteCtx.fill();
    spriteCtx.fillStyle = 'rgba(42,36,30,.35)';
    spriteCtx.beginPath();
    spriteCtx.ellipse(
      x,
      y + craterRadius * 0.25,
      craterRadius * 0.85,
      craterRadius * 0.6,
      0,
      0,
      Math.PI,
    );
    spriteCtx.fill();
    spriteCtx.strokeStyle = 'rgba(255,248,232,.5)';
    spriteCtx.lineWidth = Math.max(0.7, craterRadius * 0.22);
    spriteCtx.beginPath();
    spriteCtx.ellipse(x, y, craterRadius, craterRadius * 0.85, 0, Math.PI * 1.12, Math.PI * 1.88);
    spriteCtx.stroke();
  }
  // borde naranja del lado que mira al agujero negro
  const rim = spriteCtx.createLinearGradient(0, cy + spriteRadius, 0, cy + spriteRadius * 0.2);
  rim.addColorStop(0, 'rgba(255,140,60,.8)');
  rim.addColorStop(0.45, 'rgba(255,120,50,.22)');
  rim.addColorStop(1, 'rgba(255,120,50,0)');
  spriteCtx.globalCompositeOperation = 'source-atop';
  spriteCtx.fillStyle = rim;
  spriteCtx.fillRect(0, 0, size, size);
  spriteCtx.globalCompositeOperation = 'source-over';
  spriteCtx.restore();
  // contorno: claro abajo (luz), casi invisible arriba
  traceOutline();
  const outline = spriteCtx.createLinearGradient(0, cy - spriteRadius, 0, cy + spriteRadius);
  outline.addColorStop(0, 'rgba(255,240,220,.12)');
  outline.addColorStop(1, 'rgba(255,200,150,.7)');
  spriteCtx.strokeStyle = outline;
  spriteCtx.lineWidth = Math.max(0.8, spriteRadius * 0.05);
  spriteCtx.stroke();
  return (asteroidSpriteCache[key] = canvas);
}

let prebakeQueue = null;

let prebakeKey = '';

// escala y densidad de píxeles con que se armó la cola
/**
 * Prepara las imágenes de los asteroides que usará la partida en pantallas sin partida (menús y
 * "Toca para escapar"), unas pocas por cuadro y sin pasar de 3 ms, para no crearlas en pleno
 * juego. Son exactamente las mismas imágenes que se crearían al jugar.
 */
function astPrebake() {
  const key = S + '_' + DPR;
  if (key !== prebakeKey) {
    prebakeKey = key;
    prebakeQueue = null;
  }
  if (!prebakeQueue) {
    // Primero los tamaños de los asteroides comunes (radio 9 a 10.5, aparecen desde el 40 %);
    // después los de "Respiración" (24, se encogen hasta el 30 %), que llegan más tarde y al
    // derretirse crecen hasta el 115 %.
    const spriteRadiusFor = radius =>
        ASTEROID_SPRITE_RADII.find(size => size >= radius) ||
        ASTEROID_SPRITE_RADII[ASTEROID_SPRITE_RADII.length - 1],
      smallestCommon = spriteRadiusFor(9 * S * DPR),
      largestCommon = spriteRadiusFor(10.5 * S * DPR),
      largest = spriteRadiusFor(24 * S * DPR * 1.15);
    const sizes = ASTEROID_SPRITE_RADII.filter(
      size => size >= smallestCommon && size <= largestCommon,
    ).concat(
      ASTEROID_SPRITE_RADII.filter(size => size < smallestCommon).reverse(),
      ASTEROID_SPRITE_RADII.filter(size => size > largestCommon && size <= largest),
    );
    prebakeQueue = [];
    for (const spriteRadius of sizes) {
      for (let frameIndex = 0; frameIndex < 12; frameIndex++) {
        for (let shape = 0; shape < 8; shape++) {
          prebakeQueue.push([shape, frameIndex, spriteRadius]);
        }
      }
    }
  }
  if (!prebakeQueue.length || !asteroidGL.ok()) {
    return;
  }
  const t0 = performance.now();
  for (let n = 0; n < 4 && prebakeQueue.length && performance.now() - t0 < 3; n++) {
    const [shape, frameIndex, spriteRadius] = prebakeQueue.shift();
    if (!asteroidSpriteCache[shape + '_' + frameIndex + '_' + spriteRadius]) {
      getAsteroidSprite(shape, frameIndex, spriteRadius);
    } else {
      n--;
    }
  }
}

// Continentes y nubes de la Tierra dibujada sin WebGL, en fracciones del radio.
const CONT = [
  { x: 0.1, y: -0.35, w: 0.42, h: 0.22 },
  { x: 0.45, y: 0.15, w: 0.3, h: 0.38 },
  { x: 0.8, y: -0.05, w: 0.35, h: 0.25 },
  { x: 0.62, y: 0.55, w: 0.22, h: 0.12 },
];

const CLOUD = [
  { x: 0.2, y: -0.6, w: 0.5 },
  { x: 0.55, y: -0.1, w: 0.4 },
  { x: 0.9, y: 0.4, w: 0.45 },
];

export { CLOUD, CONT, astPrebake, drawAst, drawCharge, drawPowerAura };
