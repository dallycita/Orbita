/**
 * Fondo vivo del selector de niveles: cada destino (Sistema solar, Magallanes, Andrómeda,
 * Centaurus A, Remolino, Sombrero, M87, Sagitario A*) se dibuja en movimiento detrás de su tarjeta.
 * Lo suave (gas, polvo, brillo) sale de un shader WebGL a baja resolución; lo nítido (estrellas,
 * planetas, el Sol, los agujeros negros) se dibuja encima en 2D a resolución completa.
 */
import { H, W, ctx } from '../core/display.js';
import { time } from '../core/run-state.js';

import { LEVELS } from '../data/levels.js';
import { drawBigPlanet } from '../render/planets.js';
import { BR0, BR1, SK, bhCore, bhDiskK } from '../render/black-hole.js';
import { elLv } from '../core/dom.js';

// Una sola escena WebGL a pantalla completa: al deslizar, mezcla las dos galaxias vecinas y cada
// una se mueve con su tarjeta.
const levelsGL = (() => {
  let gl = null,
    canvas = null,
    program = null,
    uniforms = {},
    hasFailed = false,
    buffer = null;
  const FRAGMENT_SHADER = `
  precision highp float;
  uniform vec2 uRes; uniform float uT, uKA, uKB, uMix; uniform vec2 uCA, uCB; uniform float uS;
  float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
  vec2 h22(vec2 p){ float n = h21(p); return vec2(n, h21(p + n)); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ float s = 0., a = .5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6); for (int i = 0; i < 5; i++){ s += a*vn(p); p = m*p; a *= .5; } return s; }
  mat2 R2(float a){ return mat2(cos(a), -sin(a), sin(a), cos(a)); }
  vec3 stars(vec2 q, float sc, float dens, float bright){
    vec2 g = q/sc, id = floor(g), f = fract(g); vec3 c = vec3(0.);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
      vec2 o = vec2(x, y), cid = id + o; float n = h21(cid); if (n > dens) continue;
      vec2 sp = o + h22(cid*1.7); float dd = length(f - sp)*sc;
      float b = pow(h21(cid + 7.1), 6.)*1.6 + .12, tw = .7 + .3*sin(uT*(1. + 3.*n) + n*40.);
      vec3 col = mix(vec3(1., .82, .65), vec3(.72, .83, 1.), h21(cid + 3.3));
      c += col*b*tw*exp(-dd*dd*1.4)*bright;
    }
    return c;
  }
  // un disco iluminado por una fuente (para los planetas)
  vec3 planet(vec2 p, vec2 c, float r, vec3 col, vec2 light){
    vec2 d = (p - c)/r; float l2 = dot(d, d); if (l2 > 1.) return vec3(-1.);
    vec3 n = vec3(d, sqrt(1. - l2)); float lam = clamp(dot(n, normalize(vec3(light, .35))), 0., 1.);
    return col*(.06 + .94*lam);
  }
  // ---- 0 · el Sistema solar: el Sol vivo y sus planetas en órbita ----
  vec3 kSolar(vec2 p){
    float r = length(p), Rs = .15;
    float cor = exp(-max(r - Rs, 0.)*12.)*(.75 + .3*fbm(vec2(atan(p.y, p.x)*3., r*8. - uT*.25)));
    vec3 col = vec3(1., .62, .25)*cor*.9 + vec3(1., .5, .2)*exp(-r*4.)*.35;
    float ba = length(p/vec2(1., .36)); col += vec3(.55, .5, .45)*exp(-pow((ba - .715)/.025, 2.))*.06*(.5 + fbm(p*40.));   // cinturón de asteroides, como polvo
    return col;
  }
  // ---- 1 · las Nubes de Magallanes: irregulares, con la Tarántula y la Pequeña Nube ----
  vec3 kMag(vec2 p){
    vec2 w = p + .06*vec2(fbm(p*3. + uT*.03), fbm(p*3. - uT*.03));
    vec2 b = R2(.45)*(w - vec2(-.1, .05)); float bar = exp(-pow(abs(b.x)/.42, 2.) - pow(abs(b.y)/.09, 2.));
    float cloud = smoothstep(.35, .9, fbm(w*3.2 + 2.))*exp(-length(w - vec2(-.05, .02))/.5);
    vec3 col = vec3(1., .86, .65)*bar*.9 + vec3(.6, .72, 1.)*cloud*1.2;
    // la nebulosa de la Tarántula: filamentos rosados y su cúmulo central
    vec2 tq = w - vec2(.28, -.16); float tr = length(tq), fil = fbm(vec2(atan(tq.y, tq.x)*2.5, tr*14. - uT*.08));
    col += vec3(1., .35, .6)*smoothstep(.28, 0., tr)*(.4 + .9*fil)*1.1 + vec3(.9, .95, 1.)*exp(-tr*tr/.0004)*1.2;
    // la Pequeña Nube, más lejos, y el puente de estrellas
    float smc = exp(-length((w - vec2(.85, .62))*vec2(1., 1.6))/.16)*(.6 + .6*fbm(w*6.));
    col += vec3(.75, .82, 1.)*smc*.8;
    float bridge = exp(-pow(abs(dot(w - vec2(.3, .3), normalize(vec2(-.62, .78)))), 2.)/.006)*smoothstep(1.1, .3, length(w - vec2(.4, .35)));
    col += vec3(.6, .7, 1.)*bridge*fbm(w*9.)*.25;
    col *= 1. - .55*smoothstep(.62, .8, fbm(w*5. + 9.))*exp(-length(w)/.6);          // polvo oscuro
    return col;
  }
  // ---- 2 · Andrómeda: espiral muy inclinada, núcleo dorado, brazos azules, polvo, M32 y M110 ----
  vec3 kAnd(vec2 p){
    vec2 d = R2(-.62)*p; d.y /= .3; float r0 = length(d); d = R2(-uT*(.05 + .02/(r0 + .3)))*d;
    float r = length(d), ph = atan(d.y, d.x), tw = fbm(d*2.2 + 5.)*1.6, arm = 2.*(ph - log(r + .02)/.32) + tw, arms = .5 + .5*cos(arm);
    float clump = .55 + .9*fbm(d*9. + 1.3), disk = exp(-r/.4)*(.25 + .75*pow(arms, 2.2))*clump;
    float bulge = exp(-pow(r/.06, .65))*1.9 + exp(-r/.14)*.35;
    float lane = smoothstep(.45, .92, .5 + .5*cos(arm - .7)), dust = lane*smoothstep(.05, .16, r)*exp(-r/1.1)*(.5 + .9*fbm(d*11. + 7.));
    float hii = smoothstep(.7, .86, fbm(d*26. + 3.))*pow(arms, 3.)*smoothstep(.15, .3, r)*(1. - smoothstep(.55, .85, r));
    vec3 col = vec3(.5, .62, 1.)*disk + vec3(1., .86, .62)*bulge + vec3(1., .38, .62)*hii*2.4;
    col *= 1. - .85*clamp(dust, 0., 1.);
    vec2 m32 = p - vec2(.13, .1); col += vec3(1., .9, .75)*exp(-dot(m32, m32)/.0006)*.9;
    vec2 m110 = R2(.5)*(p - vec2(-.5, -.42)); m110.y /= .5; col += vec3(1., .9, .78)*exp(-dot(m110, m110)/.008)*.35;
    return col;
  }
  // ---- 3 · Centaurus A: elíptica gigante, franja de polvo torcida y chorros que salen disparados ----
  vec3 kCen(vec2 p){
    float r = length(p); vec3 col = vec3(1., .88, .7)*(exp(-pow(r/.1, .7))*1.2 + exp(-r/.35)*.45);
    vec2 q = R2(.38)*p; float yl = q.y - .07*sin(q.x*3.4 + .4) - .02*sin(q.x*9.);
    float lane = exp(-yl*yl/.0035)*smoothstep(.85, .25, abs(q.x))*(.6 + .7*fbm(q*14. + vec2(uT*.03, 0.)));
    col *= 1. - .92*clamp(lane, 0., 1.);
    col += vec3(1., .4, .62)*lane*smoothstep(.6, .85, fbm(q*30. + 2.))*1.2;
    // chorros perpendiculares: nudos de energía que viajan hacia afuera
    vec2 j = R2(.38 + 1.5708)*p; float s = abs(j.x), perp = j.y;
    float knots = .35 + .65*pow(.5 + .5*sin(s*22. - uT*2.6), 3.);
    float jet = exp(-perp*perp/(.00012 + s*s*.004))*smoothstep(.02, .08, s)*(1. - smoothstep(.55, 1.2, s))*knots;
    col += vec3(.55, .78, 1.)*jet*.9;
    for (int k = 0; k < 2; k++){ float sg = k == 0 ? 1. : -1.; vec2 lc = R2(.38 + 1.5708)*vec2(1.25*sg, .06); float lb = exp(-length((p - vec2(lc.x, -lc.y)))/.2);
      col += vec3(1., .5, .25)*lb*(.25 + .2*fbm(p*5. + uT*.05)); }
    return col;
  }
  // ---- 4 · el Remolino: espiral perfecta vista de frente y su vecina al final de un brazo ----
  vec3 kRem(vec2 p){
    vec2 c = p + vec2(.1, -.05); float r0 = length(c); vec2 d = R2(-uT*(.06 + .02/(r0 + .25)))*c;
    float r = length(d), ph = atan(d.y, d.x), arm = 2.*(ph - log(r + .02)/.28) + fbm(d*3.)*.8, arms = .5 + .5*cos(arm);
    float disk = exp(-r/.33)*(.15 + .85*pow(arms, 3.))*(.55 + .9*fbm(d*10.));
    float lane = smoothstep(.55, .95, .5 + .5*cos(arm - .55))*exp(-r/.9)*smoothstep(.04, .12, r);
    float hii = smoothstep(.68, .84, fbm(d*24. + 2.))*pow(arms, 3.)*smoothstep(.1, .25, r)*(1. - smoothstep(.45, .7, r));
    vec3 col = vec3(.52, .64, 1.)*disk*1.2 + vec3(1., .86, .62)*exp(-pow(r/.05, .7))*1.6 + vec3(1., .36, .6)*hii*2.4;
    col *= 1. - .8*lane;
    vec2 nc = p - vec2(.58, .52); float nb = exp(-length(nc)/.07);
    col += vec3(1., .85, .6)*nb*1.2*(1. - .5*exp(-pow(nc.y + .2*nc.x, 2.)/.0004)*smoothstep(.09, .02, length(nc)));
    col += vec3(.6, .7, 1.)*exp(-pow(length(p - vec2(.42, .35)) - .0, 2.)/.02)*.06;
    return col;
  }
  // ---- 5 · el Sombrero: casi de lado, núcleo enorme y su franja oscura con borde brillante ----
  vec3 kSom(vec2 p){
    vec2 q = R2(-.08)*p; float bulge = exp(-length(q*vec2(1., 1.4))/.2)*1.3 + exp(-length(q*vec2(.8, 1.2))/.55)*.25;
    vec3 col = vec3(1., .9, .72)*bulge;
    float re = length(q*vec2(1., 1./.16));
    float disk = exp(-pow((re - .62)/.28, 2.))*.5;
    col += vec3(1., .88, .72)*disk*(q.y > -.01 ? .6 : .35);
    float lane = exp(-pow((re - .66)/.07, 2.))*step(-.002, q.y)*(.6 + .6*fbm(vec2(q.x*12. + uT*.08, q.y*30.)));
    col *= 1. - .93*clamp(lane, 0., 1.);
    col += vec3(1., .8, .6)*exp(-pow((re - .78)/.03, 2.))*step(0., q.y)*.35;
    return col;
  }
  // ---- 6 · M87: elíptica gigante, el chorro con nudos y el anillo de la primera foto de un agujero negro ----
  vec3 kM87(vec2 p){
    float r = length(p); vec3 col = vec3(1., .86, .66)*(exp(-pow(r/.06, .6))*1.1 + exp(-r/.5)*.4);
    vec2 j = R2(.55)*p; float s = j.x, perp = j.y;
    float knots = .3 + .7*pow(.5 + .5*sin(s*30. - uT*3.), 4.);
    col += vec3(.6, .8, 1.)*exp(-perp*perp/(.00006 + s*s*.0016))*step(0., s)*(1. - smoothstep(.5, .95, s))*knots*1.2;
    return col;
  }
  // ---- 7 · Sagitario A*: el agujero negro de nuestra galaxia y las estrellas S que lo orbitan (S2 con su órbita real, e≈0,88) ----
  vec3 kSgr(vec2 p){
    float r = length(p), an = atan(p.y, p.x);
    float sw = fbm(vec2(an*2. + uT*.6 + 3./(r + .1), r*6.));
    vec3 col = vec3(1., .42, .18)*exp(-pow((r - .3)/.18, 2.))*sw*.4 + vec3(.5, .2, .12)*exp(-r/.9)*.12;
    col *= 1. - .6*smoothstep(.55, .75, fbm(p*3. + 4.));
    return col;
  }
  vec3 kind(float k, vec2 p){
    if (k < .5) return kSolar(p); if (k < 1.5) return kMag(p); if (k < 2.5) return kAnd(p); if (k < 3.5) return kCen(p);
    if (k < 4.5) return kRem(p); if (k < 5.5) return kSom(p); if (k < 6.5) return kM87(p); return kSgr(p);
  }
  void main(){
    vec2 q = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
    vec2 drift = vec2(sin(uT*.05), cos(uT*.04))*uRes.y*.006;
    vec3 col = vec3(.006, .007, .02) + vec3(.012, .01, .03)*(1. - q.y/uRes.y);
    vec2 pa = (q - uCA + drift)/uS, pb = (q - uCB + drift)/uS;
    if (uMix < .999){ float fa = smoothstep(2.4, .9, length(pa)); if (fa > 0.) col += kind(uKA, pa)*fa*(1. - uMix); }
    if (uMix > .001){ float fb = smoothstep(2.4, .9, length(pb)); if (fb > 0.) col += kind(uKB, pb)*fb*uMix; }
    col = 1. - exp(-col*1.3);
    col = mix(col, col*col*(3. - 2.*col), .3);
    vec2 uv = q/uRes; col *= .5 + .5*smoothstep(1.2, .35, length((uv - .5)*vec2(1.1, .9)));
    gl_FragColor = vec4(max(col, 0.), 1.);
  }`;
  /**
   * Crea el contexto WebGL y compila el shader la primera vez.
   *
   * @returns {boolean} true si WebGL está disponible.
   */
  function init() {
    if (gl || hasFailed) {
      return !!gl;
    }
    try {
      canvas = document.createElement('canvas');
      gl =
        canvas.getContext &&
        canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
      if (!gl || !gl.createShader) {
        gl = null;
        hasFailed = true;
        return false;
      }
      const compileShader = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          console.warn(gl.getShaderInfoLog(shader));
          return null;
        }
        return shader;
      };
      const vertexShader = compileShader(
          gl.VERTEX_SHADER,
          'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }',
        ),
        fragmentShader = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
      if (!vertexShader || !fragmentShader) {
        gl = null;
        hasFailed = true;
        return false;
      }
      program = gl.createProgram();
      gl.attachShader(program, vertexShader);
      gl.attachShader(program, fragmentShader);
      gl.bindAttribLocation(program, 0, 'p');
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl = null;
        hasFailed = true;
        return false;
      }
      ['uRes', 'uT', 'uKA', 'uKB', 'uMix', 'uCA', 'uCB', 'uS'].forEach(
        name => (uniforms[name] = gl.getUniformLocation(program, name)),
      );
      buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      return true;
    } catch (e) {
      gl = null;
      hasFailed = true;
      return false;
    }
  }
  /**
   * Dibuja la parte suave de dos galaxias vecinas mezcladas, a 520 píxeles como máximo.
   *
   * @param {number} width Ancho de la pantalla, en píxeles de pantalla.
   * @param {number} height Alto de la pantalla, en píxeles de pantalla.
   * @param {number} leftIndex Índice del destino de la izquierda.
   * @param {number} rightIndex Índice del destino de la derecha.
   * @param {number} mix Mezcla entre los dos, de 0 a 1.
   * @param {number[]} leftCenter Centro [x, y] del destino leftIndex, en píxeles de pantalla.
   * @param {number[]} rightCenter Centro [x, y] del destino rightIndex, en píxeles de pantalla.
   * @param {number} scale Tamaño de la galaxia, en píxeles de pantalla.
   * @returns {HTMLCanvasElement|null} La imagen, o null sin WebGL.
   */
  function soft(width, height, leftIndex, rightIndex, mix, leftCenter, rightCenter, scale) {
    if (!init()) {
      return null;
    }
    const resolutionScale = Math.min(1, 520 / Math.max(width, height)),
      canvasWidth = Math.max(2, Math.round(width * resolutionScale)),
      canvasHeight = Math.max(2, Math.round(height * resolutionScale));
    if (canvas.width !== canvasWidth || canvas.height !== canvasHeight) {
      canvas.width = canvasWidth;
      canvas.height = canvasHeight;
    }
    gl.viewport(0, 0, canvasWidth, canvasHeight);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(uniforms.uRes, canvasWidth, canvasHeight);
    gl.uniform1f(uniforms.uT, time.t);
    gl.uniform1f(uniforms.uKA, leftIndex);
    gl.uniform1f(uniforms.uKB, rightIndex);
    gl.uniform1f(uniforms.uMix, mix);
    gl.uniform2f(uniforms.uCA, leftCenter[0] * resolutionScale, leftCenter[1] * resolutionScale);
    gl.uniform2f(uniforms.uCB, rightCenter[0] * resolutionScale, rightCenter[1] * resolutionScale);
    gl.uniform1f(uniforms.uS, scale * resolutionScale);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return canvas;
  }
  return { soft, ok: () => init() };
})();
// lvCanvas: el lienzo de fondo del selector; lvArts: el recuadro de dibujo de cada tarjeta.
// Los asigna 25-selector-niveles.
let lvCanvas = null;
let lvArts = [];
// Parte nítida, a resolución completa: estrellas, planetas, el Sol y los agujeros negros.
let levelStars = null;
let levelStarSets = null; // grupos de estrellas propios de cada destino, ya calculados
/**
 * Generador pseudoaleatorio de Park y Miller: siempre da la misma serie para la misma semilla.
 *
 * @param {number} seed Semilla entera positiva.
 * @returns {function(): number} Función que devuelve el siguiente número, de 0 a 1.
 */
function seededRandom(seed) {
  let current = seed;
  return () => (current = (current * 16807) % 2147483647) / 2147483647;
}
/** Calcula una sola vez las estrellas del fondo y de cada destino. */
function prepareLevelStars() {
  if (levelStars) {
    return;
  }
  const random = seededRandom(9123);
  levelStars = [];
  for (let i = 0; i < 520; i++) {
    levelStars.push({
      x: random(),
      y: random(),
      s: random() < 0.92 ? 0.5 + random() * 0.8 : 1.2 + random() * 1.1,
      tw: random() * 6.28,
      sp: 0.5 + random() * 2,
      d: random() < 0.7 ? 0.3 : 1,
      c: random() < 0.5 ? '#ffffff' : random() < 0.5 ? '#cfe0ff' : '#ffe8cc',
    });
  }
  const centeredRandom = () => (random() + random() + random() - 1.5) / 1.5;
  levelStarSets = {
    1: Array.from({ length: 320 }, (_, i) =>
      i < 220
        ? { x: -0.08 + centeredRandom() * 0.55, y: 0.03 + centeredRandom() * 0.22, b: random() }
        : i < 290
          ? {
              x: 0.85 + centeredRandom() * 0.18,
              y: 0.62 + centeredRandom() * 0.1,
              b: random() * 0.7,
            }
          : { x: 0.28 + centeredRandom() * 0.05, y: -0.16 + centeredRandom() * 0.05, b: 1 },
    ),
    5: Array.from({ length: 150 }, () => {
      const angle = random() * 6.28,
        radius = Math.abs(centeredRandom()) * 1.1 + 0.1;
      return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius * 0.8, b: random() };
    }),
    6: Array.from({ length: 260 }, () => {
      const angle = random() * 6.28,
        radius = Math.abs(centeredRandom()) * 0.9 + 0.02;
      return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, b: random() };
    }),
    2: Array.from({ length: 120 }, () => {
      const angle = random() * 6.28,
        radius = Math.sqrt(random()) * 0.75;
      const x = Math.cos(angle) * radius,
        y = Math.sin(angle) * radius * 0.3,
        cosTilt = Math.cos(-0.62),
        sinTilt = Math.sin(-0.62);
      return { x: x * cosTilt - y * sinTilt, y: x * sinTilt + y * cosTilt, b: random() };
    }),
  };
}
/**
 * Dibuja un resplandor redondo que se desvanece hacia afuera.
 *
 * @param {number} x Centro horizontal, en píxeles de pantalla.
 * @param {number} y Centro vertical, en píxeles de pantalla.
 * @param {number} r Radio, en píxeles de pantalla.
 * @param {string} color Color CSS del centro.
 * @param {number} alpha Opacidad, de 0 a 1.
 */
function drawGlow(x, y, r, color, alpha) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
/**
 * Dibuja un grupo de estrellas que titilan.
 *
 * @param {Array<object>} list Estrellas {x, y, b}: posición relativa a la escala y brillo de 0 a 1.
 * @param {number} cx Centro horizontal, en píxeles de pantalla.
 * @param {number} cy Centro vertical, en píxeles de pantalla.
 * @param {number} scale Escala del destino, en píxeles de pantalla.
 * @param {string} color Color CSS.
 * @param {number} size Tamaño base de cada estrella, en píxeles de pantalla.
 */
function drawStarGroup(list, cx, cy, scale, color, size) {
  for (const star of list) {
    const twinkle = 0.6 + 0.4 * Math.sin(time.t * 2 + star.b * 40);
    ctx.globalAlpha = (0.35 + 0.65 * star.b) * twinkle * levelAlpha;
    ctx.fillStyle = color;
    const starSize = size * (0.6 + star.b);
    ctx.fillRect(
      cx + star.x * scale - starSize / 2,
      cy + star.y * scale - starSize / 2,
      starSize,
      starSize,
    );
  }
}
/**
 * Dibuja una estrella brillante con cuatro picos de difracción, como en las fotos de telescopios.
 *
 * @param {number} x Posición horizontal, en píxeles de pantalla.
 * @param {number} y Posición vertical, en píxeles de pantalla.
 * @param {number} size Tamaño, en píxeles de pantalla.
 * @param {number} alpha Opacidad, de 0 a 1.
 */
function drawSpikeStar(x, y, size, alpha) {
  ctx.globalAlpha = alpha * levelAlpha;
  ctx.lineWidth = 1;
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const gradient = ctx.createLinearGradient(x, y, x + dx * size * 1.6, y + dy * size * 1.6);
    gradient.addColorStop(0, 'rgba(235,242,255,.95)');
    gradient.addColorStop(1, 'rgba(235,242,255,0)');
    ctx.strokeStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx * size * 1.6, y + dy * size * 1.6);
    ctx.stroke();
  }
  drawGlow(x, y, size * 0.7, 'rgba(200,220,255,.55)', alpha * levelAlpha);
  drawGlow(x, y, size * 0.22, 'rgba(255,255,255,1)', alpha * levelAlpha);
}
/**
 * Posición en una órbita elíptica en el tiempo actual, resolviendo la ecuación de Kepler con
 * seis pasos de Newton.
 *
 * @param {number} semiMajorAxis Semieje mayor, en la unidad que se quiera (relativa a la escala).
 * @param {number} eccentricity Excentricidad, de 0 a 1.
 * @param {number} periapsisArg Argumento del periapsis, en radianes.
 * @param {number} period Periodo, en segundos.
 * @param {number} startAnomaly Anomalía media inicial, en radianes.
 * @returns {number[]} [x, y] respecto al foco, en la misma unidad que a.
 */
function keplerPosition(semiMajorAxis, eccentricity, periapsisArg, period, startAnomaly) {
  const meanAnomaly = (2 * Math.PI * time.t) / period + startAnomaly;
  let eccentricAnomaly = meanAnomaly;
  for (let i = 0; i < 6; i++) {
    eccentricAnomaly -=
      (eccentricAnomaly - eccentricity * Math.sin(eccentricAnomaly) - meanAnomaly) /
      (1 - eccentricity * Math.cos(eccentricAnomaly));
  }
  const r = semiMajorAxis * (1 - eccentricity * Math.cos(eccentricAnomaly)),
    trueAnomaly =
      2 *
      Math.atan2(
        Math.sqrt(1 + eccentricity) * Math.sin(eccentricAnomaly / 2),
        Math.sqrt(1 - eccentricity) * Math.cos(eccentricAnomaly / 2),
      );
  return [Math.cos(trueAnomaly + periapsisArg) * r, Math.sin(trueAnomaly + periapsisArg) * r];
}
let levelAlpha = 1; // opacidad del destino que se está dibujando, de 0 a 1
// Planetas del Sistema solar en la tarjeta: nombre y radio relativo a la escala.
const SOLAR_PLANETS = [
  ['mercurio', 0.022],
  ['venus', 0.036],
  ['tierra', 0.04],
  ['marte', 0.03],
  ['jupiter', 0.085],
  ['saturno', 0.07],
];
/**
 * Dibuja la parte nítida de un destino.
 *
 * @param {number} levelIndex Índice del destino (0 Sistema solar … 7 Sagitario A*).
 * @param {number} cx Centro horizontal, en píxeles de pantalla.
 * @param {number} cy Centro vertical, en píxeles de pantalla.
 * @param {number} scale Escala, en píxeles de pantalla.
 * @param {number} alpha Opacidad, de 0 a 1.
 */
function drawCrispLayer(levelIndex, cx, cy, scale, alpha) {
  levelAlpha = alpha;
  if (alpha < 0.01) {
    return;
  }
  ctx.save();
  if (levelIndex === 0) {
    // órbitas
    ctx.globalAlpha = 0.16 * alpha;
    ctx.strokeStyle = '#b8c4e6';
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      const orbitRadius = (0.3 + i * 0.17) * scale;
      ctx.beginPath();
      ctx.ellipse(cx, cy, orbitRadius, orbitRadius * 0.36, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    const planets = SOLAR_PLANETS.map(([id, relativeRadius], i) => {
      const orbitRadius = 0.3 + i * 0.17,
        angle = time.t * (0.9 / Math.pow(orbitRadius / 0.3, 1.5)) * 0.35 + i * 1.9;
      return {
        id,
        r: relativeRadius * scale,
        x: cx + Math.cos(angle) * orbitRadius * scale,
        y: cy + Math.sin(angle) * orbitRadius * 0.36 * scale,
        front: Math.sin(angle) > 0,
      };
    });
    const drawPlanet = planet => {
      const dx = cx - planet.x,
        dy = cy - planet.y,
        distance = Math.hypot(dx, dy) || 1;
      ctx.globalAlpha = alpha;
      drawBigPlanet(planet.id, planet.x, planet.y, Math.max(2, planet.r), time.t * 0.6, false, {
        x: dx / distance,
        y: dy / distance,
      });
    };
    planets.filter(planet => !planet.front).forEach(drawPlanet);
    // el Sol: disco nítido con borde más oscuro y manchas que hierven
    const sunRadius = 0.15 * scale,
      sunGradient = ctx.createRadialGradient(
        cx - sunRadius * 0.15,
        cy - sunRadius * 0.15,
        sunRadius * 0.05,
        cx,
        cy,
        sunRadius,
      );
    sunGradient.addColorStop(0, '#fffdf2');
    sunGradient.addColorStop(0.45, '#ffeab0');
    sunGradient.addColorStop(0.8, '#ffc061');
    sunGradient.addColorStop(1, '#f08a2c');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = sunGradient;
    ctx.beginPath();
    ctx.arc(cx, cy, sunRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, sunRadius, 0, Math.PI * 2);
    ctx.clip();
    for (let i = 0; i < 26; i++) {
      const angle = i * 2.39996 + time.t * 0.05 * ((i % 3) - 1),
        spotRadius = Math.sqrt((i + 0.5) / 26) * sunRadius * 0.95,
        x = cx + Math.cos(angle) * spotRadius,
        y = cy + Math.sin(angle) * spotRadius,
        pulse = 0.5 + 0.5 * Math.sin(time.t * 1.5 + i * 1.7);
      drawGlow(
        x,
        y,
        sunRadius * (0.08 + 0.06 * pulse),
        i % 2 ? 'rgba(255,255,240,.4)' : 'rgba(240,150,50,.18)',
        alpha * 0.45,
      );
    }
    ctx.restore();
    planets.filter(planet => planet.front).forEach(drawPlanet);
  } else if (levelIndex === 1) {
    drawStarGroup(levelStarSets[1], cx, cy, scale, '#e8f0ff', 1.4);
    for (let i = 0; i < 9; i++) {
      const angle = i * 0.7 + time.t * 0.1,
        offset = (i % 3) * 0.012 * scale;
      drawSpikeStar(
        cx + 0.28 * scale + Math.cos(angle) * offset,
        cy - 0.16 * scale + Math.sin(angle) * offset,
        5 + (i === 0 ? 5 : 0),
        0.9,
      );
    }
  } else if (levelIndex === 2) {
    drawStarGroup(levelStarSets[2], cx, cy, scale, '#dfe6ff', 1.2);
    drawGlow(cx + 0.13 * scale, cy + 0.1 * scale, 0.02 * scale, 'rgba(255,240,215,.95)', alpha);
    drawGlow(cx, cy, 0.025 * scale, 'rgba(255,250,235,1)', alpha);
  } else if (levelIndex === 3) {
    drawGlow(cx, cy, 0.03 * scale, 'rgba(255,245,225,.9)', alpha);
    drawSpikeStar(cx - 0.55 * scale, cy - 0.4 * scale, 9, 0.8);
    drawSpikeStar(cx + 0.62 * scale, cy + 0.3 * scale, 7, 0.7);
  } else if (levelIndex === 4) {
    drawGlow(cx - 0.1 * scale, cy + 0.05 * scale, 0.03 * scale, 'rgba(255,248,230,1)', alpha);
    drawGlow(cx + 0.58 * scale, cy - 0.52 * scale, 0.022 * scale, 'rgba(255,236,200,1)', alpha);
    drawSpikeStar(cx - 0.6 * scale, cy + 0.5 * scale, 8, 0.7);
  } else if (levelIndex === 5) {
    drawStarGroup(levelStarSets[5], cx, cy, scale, '#fff0d8', 1.3);
  } else if (levelIndex === 6) {
    drawStarGroup(levelStarSets[6], cx, cy, scale, '#ffe9cc', 1.2);
    // el anillo de la primera foto de un agujero negro (más brillante abajo)
    const ringRadius = 0.065 * scale;
    for (let i = 0; i < 48; i++) {
      const startAngle = (i / 48) * Math.PI * 2,
        endAngle = startAngle + (Math.PI * 2) / 48 + 0.01,
        brightness =
          0.45 +
          0.55 * (0.5 + 0.5 * Math.sin(startAngle)) +
          0.1 * Math.sin(time.t * 1.3 + startAngle * 2);
      ctx.globalAlpha = alpha * Math.min(1, brightness);
      ctx.strokeStyle =
        'rgb(255,' +
        Math.round(110 + 90 * brightness) +
        ',' +
        Math.round(40 + 60 * brightness) +
        ')';
      ctx.lineWidth = ringRadius * 0.32;
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius, startAngle, endAngle);
      ctx.stroke();
    }
    drawGlow(cx, cy, ringRadius * 2.2, 'rgba(255,120,40,.35)', alpha);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(cx, cy, ringRadius * 0.78, 0, Math.PI * 2);
    ctx.fill();
  } else if (levelIndex === 7) {
    // Sagitario A*: el mismo agujero negro de la introducción, con las estrellas S que lo orbitan
    const holeRadius = 0.19 * scale;
    const sStarOrbits = [
      [0.6, 0.88, 0.4, 16, 0],
      [0.72, 0.42, 2.1, 23, 2],
      [0.84, 0.55, 3.8, 30, 4],
      [0.96, 0.3, 5.2, 37, 1],
    ];
    ctx.globalAlpha = 0.13 * alpha;
    ctx.strokeStyle = '#aebfff';
    ctx.lineWidth = 1;
    for (const [semiMajorAxis, eccentricity, periapsisArg] of sStarOrbits) {
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const eccentricAnomaly = (i / 80) * Math.PI * 2,
          orbitRadius = semiMajorAxis * (1 - eccentricity * Math.cos(eccentricAnomaly)),
          trueAnomaly =
            2 *
            Math.atan2(
              Math.sqrt(1 + eccentricity) * Math.sin(eccentricAnomaly / 2),
              Math.sqrt(1 - eccentricity) * Math.cos(eccentricAnomaly / 2),
            );
        const x = cx + Math.cos(trueAnomaly + periapsisArg) * orbitRadius * scale,
          y = cy + Math.sin(trueAnomaly + periapsisArg) * orbitRadius * scale * 0.55;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    const starPositions = sStarOrbits.map(
      ([semiMajorAxis, eccentricity, periapsisArg, period, startAnomaly]) => {
        const [x, y] = keplerPosition(
          semiMajorAxis,
          eccentricity,
          periapsisArg,
          period,
          startAnomaly,
        );
        return [cx + x * scale, cy + y * scale * 0.55, y];
      },
    );
    starPositions
      .filter(star => star[2] < 0)
      .forEach(star => drawSpikeStar(star[0], star[1], 8, 1));
    ctx.globalAlpha = alpha;
    const glow = ctx.createRadialGradient(cx, cy, holeRadius, cx, cy, holeRadius * 4.2);
    glow.addColorStop(0, 'rgba(255,100,28,.24)');
    glow.addColorStop(1, 'rgba(255,100,28,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - holeRadius * 4.2, cy - holeRadius * 4.2, holeRadius * 8.4, holeRadius * 8.4);
    bhDiskK(cx, cy, holeRadius, SK, BR0, BR1, Math.PI - 0.03, Math.PI * 2 + 0.03, alpha);
    bhCore(cx, cy, holeRadius, alpha);
    bhDiskK(cx, cy, holeRadius, SK, BR0, BR1, 0, Math.PI, alpha);
    starPositions
      .filter(star => star[2] >= 0)
      .forEach(star => drawSpikeStar(star[0], star[1], 8, 1));
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}
// escala de cada galaxia dentro de su zona: Sistema solar, Magallanes, Andrómeda, Centaurus A,
// Remolino, Sombrero, M87, Sagitario A*
const LEVEL_SCALES = [1.0, 0.9, 1.22, 0.95, 0.88, 1.12, 1.6, 1.02];
/**
 * Dibuja el fondo completo del selector de niveles según cuánto se ha deslizado entre tarjetas.
 * Marca el selector con la clase 'live' cuando hay fondo WebGL.
 */
function drawLevelsBG() {
  if (!elLv || !elLv.querySelector) {
    return;
  }
  const track = elLv.querySelector('.track');
  if (!track) {
    return;
  }
  prepareLevelStars();
  const scrollPos = track.scrollLeft / Math.max(1, track.clientWidth);
  const leftIndex = Math.max(0, Math.min(LEVELS.length - 1, Math.floor(scrollPos))),
    rightIndex = Math.min(LEVELS.length - 1, leftIndex + 1),
    mix = Math.min(1, Math.max(0, scrollPos - leftIndex));
  const cardCenter = i => {
    const artBox = lvArts[i];
    if (!artBox || !artBox.getBoundingClientRect) {
      return [W / 2 - (i - scrollPos) * 0, H * 0.3];
    }
    const rect = artBox.getBoundingClientRect();
    return [rect.left + rect.width / 2, rect.top + rect.height / 2];
  };
  const art = lvArts[leftIndex],
    artRect = art && art.getBoundingClientRect ? art.getBoundingClientRect() : null;
  const baseSize =
    (artRect ? Math.min(artRect.width, artRect.height) : Math.min(W, H) * 0.46) * 0.95;
  // Mismo peso visual para todos los destinos: los objetos chicos (M87, Sombrero…) se agrandan,
  // sin salirse de la pantalla.
  const scaleFor = index =>
    Math.min(
      baseSize * (LEVEL_SCALES[index] || 1),
      W * 0.92,
      (artRect ? artRect.height : H) * 1.25,
    );
  const zoomLeft = 1,
    zoomRight = 1;
  const leftCenter = cardCenter(leftIndex),
    rightCenter = cardCenter(rightIndex);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#05060c';
  ctx.fillRect(0, 0, W, H);
  const softImage = levelsGL.soft(
    W,
    H,
    leftIndex,
    rightIndex,
    mix,
    leftCenter,
    rightCenter,
    scaleFor(leftIndex) * zoomLeft * (1 - mix) + scaleFor(rightIndex) * zoomRight * mix,
  );
  if (softImage) {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(softImage, 0, 0, W, H);
  }
  // Estrellas nítidas en dos profundidades, con paralaje: al deslizar, las lejanas se mueven poco
  // y las cercanas más.
  for (const star of levelStars) {
    const x =
        (((star.x * W - time.t * (star.d < 0.5 ? 2 : 5) - scrollPos * W * (0.05 + 0.22 * star.d)) %
          W) +
          W) %
        W,
      y = star.y * H;
    ctx.globalAlpha = (0.25 + 0.5 * star.d) * (0.65 + 0.35 * Math.sin(time.t * star.sp + star.tw));
    ctx.fillStyle = star.c;
    ctx.fillRect(x, y, star.s, star.s);
  }
  if (mix < 0.999) {
    drawCrispLayer(
      leftIndex,
      leftCenter[0],
      leftCenter[1],
      scaleFor(leftIndex) * zoomLeft,
      1 - mix,
    );
  }
  if (mix > 0.001) {
    drawCrispLayer(
      rightIndex,
      rightCenter[0],
      rightCenter[1],
      scaleFor(rightIndex) * zoomRight,
      mix,
    );
  }
  ctx.restore();
  elLv.classList.toggle('live', !!softImage);
}

/**
 * Cambia `lvArts` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setLvArts(value) {
  lvArts = value;
  return value;
}

/**
 * Cambia `lvCanvas` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
export function setLvCanvas(value) {
  lvCanvas = value;
  return value;
}

export { drawLevelsBG, lvArts, lvCanvas };
