/**
 * El agujero negro y el logo de la presentación: el disco de acreción, su núcleo y las letras.
 */
import { BONE, clamp, ctx } from '../core/display.js';
import { time } from '../core/run-state.js';

// true cuando la letra Unbounded ya cargó; antes, el logo se dibuja con la letra del sistema
let splashFont = false;

/**
 * Marca si la letra del logo ya está lista.
 *
 * @param {boolean} value true cuando la letra cargó.
 * @returns {boolean} El mismo valor.
 */
function setSplashFont(value) {
  splashFont = value;
  return value;
}

/**
 * Dibuja el agujero negro de la marca visto casi desde arriba (como en el juego).
 *
 * @param {number} cx Centro horizontal, en píxeles de pantalla.
 * @param {number} cy Centro vertical, en píxeles de pantalla.
 * @param {number} radius Radio del horizonte, en píxeles de pantalla.
 * @param {number} alpha Opacidad, de 0 a 1.
 * @param {number} flare Destello del borde, de 0 a 1.
 */
function brandHole(cx, cy, radius, alpha, flare) {
  bhDiskK(cx, cy, radius, 0.96, 1.06, 1.6, 0, Math.PI * 2, alpha);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = bcol(0.95, 0.9);
  ctx.lineWidth = Math.max(1.2, radius * 0.03) + flare * 5;
  ctx.shadowColor = '#ff5a1f';
  ctx.shadowBlur = 10 + flare * 36;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.015, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

/**
 * Dibuja el logotipo ÓRBITA centrado, con su animación de entrada.
 *
 * @param {number} midX Centro horizontal del logotipo, en píxeles de pantalla.
 * @param {number} cy Línea central vertical, en píxeles de pantalla.
 * @param {number} fontSize Tamaño de letra, en píxeles de pantalla.
 * @param {number} [elapsed] Tiempo de la animación, en segundos (sin él, el logotipo completo).
 */
function drawLogo(midX, cy, fontSize, elapsed) {
  if (elapsed === undefined) {
    elapsed = 99;
  }
  ctx.save();
  const introProgress = easeIO2(clamp(elapsed / 1.0, 0, 1)),
    fullRadius = fontSize * LOGO.r,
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
    return (metrics && metrics.width) || text.length * fontSize * 0.75;
  };
  const wordWidth = measureWidth(word) + letterSpacing * (word.length - 1),
    cx =
      midX -
      (fullRadius * LOGO.disk + fullRadius * LOGO.txt + wordWidth) / 2 +
      fullRadius * LOGO.disk;
  const radius = fullRadius * (0.55 + 0.45 * introProgress);
  ctx.globalAlpha = introProgress;
  const glow = ctx.createRadialGradient(cx, cy, radius, cx, cy, radius * 4);
  glow.addColorStop(0, 'rgba(255,100,28,.16)');
  glow.addColorStop(1, 'rgba(255,100,28,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 4, 0, Math.PI * 2);
  ctx.fill();
  bhDisk(cx, cy, radius, Math.PI - 0.03, Math.PI * 2 + 0.03, introProgress, LOGO.disk);
  bhCore(cx, cy, radius, introProgress);
  bhDisk(cx, cy, radius, 0, Math.PI, introProgress, LOGO.disk);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = BONE;
  // letras una por una, subiendo suavemente (como en la presentación)
  for (let i = 0; i < word.length; i++) {
    const letterAlpha = clamp((elapsed - (0.7 + i * 0.16)) / 0.5, 0, 1);
    if (letterAlpha <= 0) {
      continue;
    }
    ctx.globalAlpha = easeIO2(letterAlpha);
    ctx.fillText(
      word[i],
      cx + fullRadius * LOGO.txt + measureWidth(word.slice(0, i)) + letterSpacing * i,
      cy + fontSize * 0.36 + (1 - easeIO2(letterAlpha)) * 8,
    );
  }
  ctx.globalAlpha = 1;
  // la Tierra sale disparada del agujero negro y se queda como el acento
  if (elapsed > 1.6) {
    drawAccent(cx, cy, radius, 1 - Math.pow(1 - clamp((elapsed - 1.6) / 0.55, 0, 1), 3));
  }
  ctx.restore();
}

const BR0 = 1.35;

const BR1 = 2.05;

const SK = Math.sin((37 * Math.PI) / 180);

/** Aceleración y frenado suaves (cuadrática): de 0 a 1 en v de 0 a 1. */
const easeIO2 = v => (v < 0.5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2);

/**
 * Color del disco para un brillo dado, interpolado en la paleta `DISK_PALETTE`.
 *
 * @param {number} brightness Brillo, de 0 a 1.
 * @param {number} alpha Opacidad, de 0 a 1.
 * @returns {string} Color CSS rgba.
 */
function bcol(brightness, alpha) {
  brightness = Math.max(0, Math.min(1, brightness));
  for (let i = 1; i < DISK_PALETTE.length; i++) {
    if (brightness <= DISK_PALETTE[i][0]) {
      const [pos0, color0] = DISK_PALETTE[i - 1],
        [pos1, color1] = DISK_PALETTE[i],
        blend = (brightness - pos0) / (pos1 - pos0);
      return (
        'rgba(' +
        color0.map((channel, j) => Math.round(channel + (color1[j] - channel) * blend)).join(',') +
        ',' +
        alpha +
        ')'
      );
    }
  }
  return 'rgba(255,246,222,' + alpha + ')';
}

/**
 * Dibuja media parte del disco inclinado a 37° (la de atrás si `from` > 1, si no la de delante),
 * en WebGL o, si no hay, con anillos 2D.
 *
 * @param {number} cx Centro horizontal, en píxeles de pantalla.
 * @param {number} cy Centro vertical, en píxeles de pantalla.
 * @param {number} radius Radio del horizonte, en píxeles de pantalla.
 * @param {number} from Ángulo inicial del arco, en radianes.
 * @param {number} to Ángulo final del arco, en radianes.
 * @param {number} alpha Opacidad, de 0 a 1.
 * @param {number} [outerRatio] Radio exterior del disco, en radios del horizonte (BR1 si se omite).
 */
function bhDisk(cx, cy, radius, from, to, alpha, outerRatio) {
  if (blackHoleGL.draw(from > 1 ? 0 : 1, cx, cy, radius, SK, BR0, outerRatio || BR1, alpha)) {
    return;
  }
  const innerRadius = radius * BR0,
    outerRadius = radius * (outerRatio || BR1),
    step = Math.max(1, radius * 0.02),
    stopCount = radius > 30 ? 56 : 28;
  for (let r = outerRadius; r >= innerRadius; r -= step) {
    const fade = Math.min(1, (outerRadius - r) / (radius * 0.4) + 0.15) * alpha;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r, r * SK, 0, from, to);
    ctx.strokeStyle = diskStrokeStyle(
      cx,
      cy,
      r,
      SK,
      innerRadius,
      outerRadius,
      fade,
      false,
      stopCount,
    );
    ctx.lineWidth = step * 1.8;
    ctx.stroke();
  }
}

/**
 * Dibuja el disco con cualquier inclinación y radios; un arco completo (de 0 a 2π) dibuja las dos
 * mitades.
 *
 * @param {number} cx Centro horizontal, en píxeles de pantalla.
 * @param {number} cy Centro vertical, en píxeles de pantalla.
 * @param {number} radius Radio del horizonte, en píxeles de pantalla.
 * @param {number} squash Aplastamiento vertical del disco (1: visto de frente).
 * @param {number} innerRatio Radio interior del disco, en radios del horizonte.
 * @param {number} outerRatio Radio exterior del disco, en radios del horizonte.
 * @param {number} from Ángulo inicial del arco, en radianes.
 * @param {number} to Ángulo final del arco, en radianes.
 * @param {number} alpha Opacidad, de 0 a 1.
 */
function bhDiskK(cx, cy, radius, squash, innerRatio, outerRatio, from, to, alpha) {
  if (from === 0 && to > 6) {
    if (blackHoleGL.draw(0, cx, cy, radius, squash, innerRatio, outerRatio, alpha)) {
      blackHoleGL.draw(1, cx, cy, radius, squash, innerRatio, outerRatio, alpha);
      return;
    }
  } else if (
    blackHoleGL.draw(from > 1 ? 0 : 1, cx, cy, radius, squash, innerRatio, outerRatio, alpha)
  ) {
    return;
  }
  const innerRadius = radius * innerRatio,
    outerRadius = radius * outerRatio,
    step = Math.max(1.6, radius * 0.035);
  for (let r = outerRadius; r >= innerRadius; r -= step) {
    const fade = Math.min(1, (outerRadius - r) / (radius * 0.35) + 0.15) * alpha;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r, r * squash, 0, from, to);
    ctx.strokeStyle = diskStrokeStyle(cx, cy, r, squash, innerRadius, outerRadius, fade, false);
    ctx.lineWidth = step * 1.3;
    ctx.stroke();
  }
}

// Agujero negro en alta calidad: el mismo diseño (mismos colores, misma forma, mismo giro),
// dibujado píxel a píxel en la GPU en un canvas aparte y copiado al lienzo principal.
const blackHoleGL = (() => {
  let canvas = null,
    gl = null,
    program = null,
    uniforms = {},
    isReady = null;
  const FRAGMENT_SHADER = `precision highp float;
    uniform vec2 uSize; uniform float uR, uK, uR0, uR1, uT, uAlpha, uPart, uScale;
    vec3 bcol(float b){ b = clamp(b, 0., 1.);
      vec3 c0 = vec3(50.,10.,4.)/255., c1 = vec3(150.,38.,8.)/255., c2 = vec3(255.,100.,28.)/255., c3 = vec3(255.,196.,96.)/255., c4 = vec3(255.,246.,222.)/255.;
      if (b < .35) return mix(c0, c1, b/.35); if (b < .6) return mix(c1, c2, (b - .35)/.25); if (b < .82) return mix(c2, c3, (b - .6)/.22); return mix(c3, c4, (b - .82)/.18); }
    float bbright(float th, float r, float r0, float r1){ float rad = 1. - (r - r0)/(r1 - r0), dop = .5 - .5*cos(th), s = .89 + .11*sin(th*5. + r/uR*7. - uT*2.4*pow(r0/r, 1.5));   // el dibujo del disco escala con su tamaño: no se vuelve un disco de vinilo al crecer
      return (.25 + .75*pow(max(rad, 0.), .8))*(.4 + .6*dop)*s; }
    void main(){
      vec2 p = (gl_FragCoord.xy - .5*uSize); p.y = -p.y;           // y hacia abajo, como el lienzo 2D
      vec4 o = vec4(0.);
      if (uPart < 1.5){                                             // disco: 0 = mitad de atrás (arriba), 1 = mitad de delante (abajo)
        float hm = uPart < .5 ? 1. - smoothstep(-.5, .5, p.y) : smoothstep(-1.5, -.5, p.y);   // mitades complementarias: sin costura
        float r = length(vec2(p.x, p.y/uK)), th = atan(p.y/uK, p.x);
        float r0 = uR*uR0, r1 = uR*uR1;
        if (r >= r0 - 1. && r <= r1 + 1.){
          float fade = min(1., (r1 - r)/(uR*.35) + .15)*uAlpha;
          float a = 1. - pow(1. - clamp(fade, 0., 1.), 2.2);
          a *= smoothstep(r0 - 1., r0 + 1., r)*smoothstep(r1 + 1., r1 - 1., r)*hm;
          vec3 c = bcol(bbright(th, r, r0, r1)); c = clamp(mix(vec3(dot(c, vec3(.299,.587,.114))), c, 1.12), 0., 1.);
          o = vec4(c*a, a);
        }
      } else {                                                      // la luz curvada alrededor de la esfera
        float rho = length(p), ph = atan(p.y, p.x), up = .5 - .5*sin(ph);
        float q = (rho/uR - 1.03)/(.08 + .16*up);
        if (q >= -.05 && q <= 1.05){
          float rd = uR*1.35 + clamp(q, 0., 1.)*uR*(2.05 - 1.35);
          float a = uAlpha*(1. - clamp(q, 0., 1.)*.6)*(.45 + .45*up);
          a = 1. - pow(1. - clamp(a, 0., 1.), .75/(.08 + .16*up));   // tantas capas como el dibujo original
          a *= smoothstep(-.05, .02, q)*smoothstep(1.05, .97, q);
          vec3 c = bcol(bbright(ph, rd, uR*1.35, uR*2.05)); c = clamp(mix(vec3(dot(c, vec3(.299,.587,.114))), c, 1.12), 0., 1.);
          o = vec4(c*a, a);
        }
      }
      gl_FragColor = o;
    }`;
  function init() {
    if (isReady !== null) {
      return isReady;
    }
    try {
      canvas = document.createElement('canvas');
      gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
      if (!gl) {
        isReady = false;
        return isReady;
      }
      const compileShader = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          throw new Error(gl.getShaderInfoLog(shader));
        }
        return shader;
      };
      program = gl.createProgram();
      gl.attachShader(
        program,
        compileShader(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'),
      );
      gl.attachShader(program, compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error('link');
      }
      gl.useProgram(program);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
        gl.STATIC_DRAW,
      );
      const positionLocation = gl.getAttribLocation(program, 'p');
      gl.enableVertexAttribArray(positionLocation);
      gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
      ['uSize', 'uR', 'uK', 'uR0', 'uR1', 'uT', 'uAlpha', 'uPart', 'uScale'].forEach(
        name => (uniforms[name] = gl.getUniformLocation(program, name)),
      );
      isReady = true;
    } catch (e) {
      isReady = false;
      try {
        console.warn('BHGL', e && e.message);
      } catch (_) {}
    }
    return isReady;
  }
  /**
   * Dibuja una parte del agujero negro centrada en (cx, cy) del lienzo principal, a la resolución
   * real de la pantalla.
   *
   * @param {number} part 0: mitad de atrás del disco; 1: mitad de delante; 2: anillo de luz.
   * @param {number} cx Centro horizontal, en píxeles de pantalla.
   * @param {number} cy Centro vertical, en píxeles de pantalla.
   * @param {number} radius Radio del horizonte, en píxeles de pantalla.
   * @param {number} squash Aplastamiento vertical del disco (1: visto de frente).
   * @param {number} innerRatio Radio interior del disco, en radios del horizonte.
   * @param {number} outerRatio Radio exterior del disco, en radios del horizonte.
   * @param {number} alpha Opacidad, de 0 a 1.
   * @returns {boolean} Falso si no hay WebGL (quien llama dibuja el respaldo 2D).
   */
  function draw(part, cx, cy, radius, squash, innerRatio, outerRatio, alpha) {
    if (!init() || !(radius > 2)) {
      return false;
    }
    let scale = 1;
    try {
      const transform = ctx.getTransform && ctx.getTransform();
      scale = transform ? Math.hypot(transform.a, transform.b) : window.devicePixelRatio || 1;
    } catch (e) {}
    const extent = part === 2 ? radius * 1.3 : radius * outerRatio + 2,
      width = Math.min(4096, Math.ceil(extent * 2 * scale) + 4),
      height =
        part === 2
          ? width
          : Math.min(4096, Math.ceil((radius * outerRatio * squash + 2) * 2 * scale) + 4);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uniforms.uSize, width, height);
    gl.uniform1f(uniforms.uR, radius * scale);
    gl.uniform1f(uniforms.uK, squash);
    gl.uniform1f(uniforms.uR0, innerRatio);
    gl.uniform1f(uniforms.uR1, outerRatio);
    gl.uniform1f(uniforms.uT, time.t);
    gl.uniform1f(uniforms.uAlpha, alpha);
    gl.uniform1f(uniforms.uPart, part);
    gl.uniform1f(uniforms.uScale, scale);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const previousAlpha = ctx.globalAlpha;
    ctx.globalAlpha = 1;
    ctx.drawImage(
      canvas,
      cx - width / scale / 2,
      cy - height / scale / 2,
      width / scale,
      height / scale,
    );
    ctx.globalAlpha = previousAlpha;
    return true;
  }
  return { draw };
})();

// ---- El logotipo: la Ó es el agujero negro a 37° y su acento es la Tierra ----
// Proporciones del logotipo, en tamaños de letra (r) y en radios del agujero (disk, txt).
const LOGO = { r: 0.42, disk: 1.8, txt: 1.55, track: 0.2, weight: 400 };

/**
 * Dibuja el acento de la Ó: la Tierra escapando, con una estela inclinada como un acento agudo.
 *
 * @param {number} cx Centro horizontal de la Ó, en píxeles de pantalla.
 * @param {number} cy Centro vertical de la Ó, en píxeles de pantalla.
 * @param {number} radius Radio del agujero de la Ó, en píxeles de pantalla.
 * @param {number} progress Avance del vuelo de la Tierra, de 0 (en el agujero) a 1 (en su lugar).
 */
function drawAccent(cx, cy, radius, progress) {
  const dx = 0.574,
    dy = -0.819,
    earthX = cx + radius * 0.55 - dx * (1 - progress) * radius * 3,
    earthY = cy - radius * 1.62 - dy * (1 - progress) * radius * 3;
  const earthRadius = Math.max(3, radius * 0.19),
    trailLength = radius * (0.55 + 0.25 * progress),
    tailX = earthX - dx * trailLength,
    tailY = earthY - dy * trailLength,
    sideX = -dy * earthRadius * 0.85,
    sideY = dx * earthRadius * 0.85;
  const trailGradient = ctx.createLinearGradient(tailX, tailY, earthX, earthY);
  if (trailGradient && trailGradient.addColorStop) {
    trailGradient.addColorStop(0, 'rgba(143,208,255,0)');
    trailGradient.addColorStop(1, 'rgba(143,208,255,.75)');
    ctx.fillStyle = trailGradient;
  } else {
    ctx.fillStyle = 'rgba(143,208,255,.5)';
  }
  ctx.beginPath();
  ctx.moveTo(tailX, tailY);
  ctx.lineTo(earthX + sideX, earthY + sideY);
  ctx.lineTo(earthX - sideX, earthY - sideY);
  ctx.closePath();
  ctx.fill();
  drawSplashEarth(earthX, earthY, earthRadius);
}

/**
 * Dibuja el horizonte negro y el anillo de luz curvada a su alrededor; va entre las dos mitades
 * del disco.
 *
 * @param {number} cx Centro horizontal, en píxeles de pantalla.
 * @param {number} cy Centro vertical, en píxeles de pantalla.
 * @param {number} radius Radio del horizonte, en píxeles de pantalla.
 * @param {number} alpha Opacidad del anillo, de 0 a 1.
 */
function bhCore(cx, cy, radius, alpha) {
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  // la luz curvada alrededor de la esfera: un solo anillo continuo, más grueso arriba y más fino
  // abajo
  const layerStep = radius > 30 ? 0.04 : 0.1,
    segmentCount = 120,
    stopCount = radius > 30 ? 48 : 28;
  if (blackHoleGL.draw(2, cx, cy, radius, 1, 1, 1, alpha)) {
    /* Con WebGL el anillo ya está dibujado. */
  } else {
    for (let layer = 0; layer <= 1.0001; layer += layerStep) {
      const layerRadius = radius * BR0 + layer * radius * (BR1 - BR0),
        gradient = ctx.createConicGradient ? ctx.createConicGradient(0, cx, cy) : null;
      if (gradient) {
        for (let i = 0; i <= stopCount; i++) {
          const angle = (i / stopCount) * Math.PI * 2,
            topWeight = 0.5 - 0.5 * Math.sin(angle);
          gradient.addColorStop(
            i / stopCount,
            bcol(
              diskBrightness(angle, layerRadius, radius * BR0, radius * BR1),
              alpha * (1 - layer * 0.6) * (0.45 + 0.45 * topWeight),
            ),
          );
        }
      }
      ctx.beginPath();
      for (let i = 0; i <= segmentCount; i++) {
        const angle = (i / segmentCount) * Math.PI * 2,
          topWeight = 0.5 - 0.5 * Math.sin(angle),
          ringRadius = radius * (1.03 + (0.08 + 0.16 * topWeight) * layer);
        const pointX = cx + Math.cos(angle) * ringRadius,
          pointY = cy + Math.sin(angle) * ringRadius;
        i ? ctx.lineTo(pointX, pointY) : ctx.moveTo(pointX, pointY);
      }
      ctx.closePath();
      ctx.strokeStyle = gradient || bcol(0.6, alpha * 0.45 * (1 - layer * 0.6));
      ctx.lineWidth = Math.max(1.8, radius * 0.03);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = bcol(0.95, 0.85);
  ctx.lineWidth = Math.max(1.2, radius * 0.022) + sfl * 5;
  ctx.shadowColor = '#ff5a1f';
  ctx.shadowBlur = sfl * 40;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.015, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

// Colores del disco según su brillo (de 0 a 1): de rojo oscuro a blanco cálido.
const DISK_PALETTE = [
  [0, [50, 10, 4]],
  [0.35, [150, 38, 8]],
  [0.6, [255, 100, 28]],
  [0.82, [255, 196, 96]],
  [1, [255, 246, 222]],
];

let sfl = 0;

/**
 * Brillo del disco en un punto: más brillante por dentro, más del lado que se acerca (efecto
 * Doppler) y con vetas que giran más rápido cerca del centro (como una órbita de Kepler).
 *
 * @param {number} angle Ángulo en el disco, en radianes.
 * @param {number} r Distancia al centro, en píxeles de pantalla.
 * @param {number} innerRadius Radio interior del disco, en píxeles de pantalla.
 * @param {number} outerRadius Radio exterior del disco, en píxeles de pantalla.
 * @returns {number} Brillo, de 0 a 1 aproximadamente.
 */
function diskBrightness(angle, r, innerRadius, outerRadius) {
  const radialFalloff = 1 - (r - innerRadius) / (outerRadius - innerRadius),
    doppler = 0.5 - 0.5 * Math.cos(angle),
    streaks =
      0.82 +
      0.18 *
        Math.sin(
          angle * 5 + (r / innerRadius) * 10 - time.t * 2.4 * Math.pow(innerRadius / r, 1.5),
        );
  return (0.25 + 0.75 * Math.pow(radialFalloff, 0.8)) * (0.4 + 0.6 * doppler) * streaks;
}

/**
 * Degradado cónico con el brillo del disco alrededor de un anillo; sin degradados cónicos en el
 * navegador, un solo color.
 *
 * @param {number} cx Centro horizontal, en píxeles de pantalla.
 * @param {number} cy Centro vertical, en píxeles de pantalla.
 * @param {number} r Radio del anillo, en píxeles de pantalla.
 * @param {number} squash Aplastamiento vertical del disco (1: visto de frente).
 * @param {number} innerRadius Radio interior del disco, en píxeles de pantalla.
 * @param {number} outerRadius Radio exterior del disco, en píxeles de pantalla.
 * @param {number} alpha Opacidad, de 0 a 1.
 * @param {boolean} lensMode Verdadero para usar el ángulo de pantalla sin corregir la inclinación.
 * @param {number} [stopCount] Cantidad de paradas de color (28 si se omite).
 * @returns {CanvasGradient|string} Estilo de trazo.
 */
function diskStrokeStyle(cx, cy, r, squash, innerRadius, outerRadius, alpha, lensMode, stopCount) {
  const gradient = ctx.createConicGradient ? ctx.createConicGradient(0, cx, cy) : null;
  if (!gradient) {
    return bcol(diskBrightness(Math.PI, r, innerRadius, outerRadius), alpha);
  }
  const totalStops = stopCount || 28;
  for (let i = 0; i <= totalStops; i++) {
    const screenAngle = (i / totalStops) * Math.PI * 2,
      angle = lensMode
        ? screenAngle
        : Math.atan2(Math.sin(screenAngle) / squash, Math.cos(screenAngle));
    gradient.addColorStop(
      i / totalStops,
      bcol(diskBrightness(angle, r, innerRadius, outerRadius), alpha),
    );
  }
  return gradient;
}

/**
 * Dibuja la Tierra pequeña del acento: océano, un continente y su lado de noche.
 *
 * @param {number} centerX Centro horizontal, en píxeles de pantalla.
 * @param {number} centerY Centro vertical, en píxeles de pantalla.
 * @param {number} r Radio, en píxeles de pantalla.
 */
function drawSplashEarth(centerX, centerY, r) {
  ctx.fillStyle = '#3d8bff';
  ctx.beginPath();
  ctx.arc(centerX, centerY, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(centerX, centerY, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#5ccf6b';
  ctx.beginPath();
  ctx.ellipse(centerX - r * 0.25, centerY - r * 0.15, r * 0.45, r * 0.3, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(10,14,30,.55)';
  ctx.beginPath();
  ctx.arc(centerX + r * 0.5, centerY - r * 0.5, r * 1.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Cambia `sfl` desde otro módulo (este módulo es su dueño).
 *
 * @param {*} value Valor nuevo.
 * @returns {*} El mismo valor, como el de una asignación.
 */
function setSfl(value) {
  sfl = value;
  return value;
}

export {
  BR0,
  BR1,
  LOGO,
  SK,
  bcol,
  bhCore,
  bhDisk,
  bhDiskK,
  brandHole,
  drawAccent,
  drawLogo,
  easeIO2,
  setSfl,
  setSplashFont,
  sfl,
  splashFont,
};
