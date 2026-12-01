/**
 * Motor de fondos en WebGL: compila el shader de cada galaxia, le pasa el estado del juego como
 * uniformes y copia el resultado al lienzo 2D del juego.
 * Usa un lienzo WebGL propio y fuera de pantalla; si WebGL falla, `draw` devuelve false y el juego
 * usa el fondo 2D. La interfaz pública es el objeto `GLBG`.
 */
import { CX, CY, H, S, SUN, W, ctx } from '../../core/display.js';
import { hole, time } from '../../core/run-state.js';

import { BG_VS } from './common.js';
import { FS_AND, FS_AND2 } from './andromeda.js';
import { FS_MW } from './milky-way.js';
import { FS_LMC } from './magellanic-clouds.js';
import { FS_GX } from './final.js';
import { FS_PHOTO } from './photo.js';
import { bandE, flow, jour, spd } from '../../core/journey.js';
import { rr } from '../../core/geometry.js';

const GLBG = (() => {
  let canvas = null,
    gl = null,
    programs = {},
    vertexBuffer = null,
    hasFailed = false,
    photoTextures = {};
  /**
   * Crea el contexto WebGL y el triángulo que cubre la pantalla, una sola vez.
   *
   * @returns {boolean} true si WebGL está disponible.
   */
  function initWebGL() {
    if (gl || hasFailed) {
      return !!gl;
    }
    try {
      if (!document.createElement) {
        hasFailed = true;
        return false;
      }
      canvas = document.createElement('canvas');
      gl =
        canvas &&
        canvas.getContext &&
        (canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false }) ||
          canvas.getContext('experimental-webgl', { preserveDrawingBuffer: true }));
      if (!gl || !gl.createShader) {
        gl = null;
        hasFailed = true;
        return false;
      }
      vertexBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      return true;
    } catch (error) {
      gl = null;
      hasFailed = true;
      return false;
    }
  }
  /**
   * Compila y enlaza (una vez) el programa de un fondo y guarda sus uniformes.
   *
   * @param {string} name Nombre del programa en la caché.
   * @param {string} fragmentSource Código GLSL del shader de fragmentos.
   * @returns {?{p: WebGLProgram, U: object}} El programa, o null si no compila.
   */
  function getProgram(name, fragmentSource) {
    if (programs[name] !== undefined) {
      return programs[name];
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
    const vertexShader = compileShader(gl.VERTEX_SHADER, BG_VS),
      fragmentShader = compileShader(gl.FRAGMENT_SHADER, fragmentSource);
    if (!vertexShader || !fragmentShader) {
      programs[name] = null;
      return null;
    }
    const p = gl.createProgram();
    gl.attachShader(p, vertexShader);
    gl.attachShader(p, fragmentShader);
    gl.bindAttribLocation(p, 0, 'p');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      programs[name] = null;
      return null;
    }
    const U = {};
    [
      'uRes',
      'uT',
      'uFlow',
      'uBeat',
      'uJour',
      'uSpd',
      'uBand',
      'uBH',
      'uWH',
      'uScale',
      'uImg',
      'uImgSize',
      'uFit',
      'uKind',
    ].forEach(uniformName => (U[uniformName] = gl.getUniformLocation(p, uniformName)));
    return (programs[name] = { p, U });
  }
  /**
   * Carga una fotografía como textura, una vez por nombre. Un lienzo se sube al momento; una
   * dirección se carga en segundo plano y queda lista (`ready`) al llegar.
   *
   * @param {string} name Nombre de la textura en la caché.
   * @param {string|HTMLCanvasElement} source Dirección (url o data:) o lienzo.
   * @returns {object} Registro de la textura: `{ready, w, h, tex}`.
   */
  function loadPhotoTexture(name, source) {
    if (photoTextures[name]) {
      return photoTextures[name];
    }
    const photoRecord = (photoTextures[name] = { ready: false, w: 1, h: 1, tex: null });
    if (source && source.getContext) {
      try {
        photoRecord.tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, photoRecord.tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        photoRecord.w = source.width;
        photoRecord.h = source.height;
        photoRecord.ready = true;
      } catch (error) {}
      return photoRecord;
    }
    try {
      const image = new Image();
      image.onload = () => {
        if (!gl) {
          return;
        }
        photoRecord.tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, photoRecord.tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        photoRecord.w = image.width;
        photoRecord.h = image.height;
        photoRecord.ready = true;
      };
      image.src = source;
    } catch (error) {}
    return photoRecord;
  }
  /**
   * Dibuja el fondo del nivel. Las galaxias detalladas se calculan a la resolución del
   * dispositivo (hasta 1,6×); las demás, a 900 píxeles como máximo.
   *
   * @param {string} kind Fondo: 'mw', 'lmc', 'and2', 'and', 'gx' o 'photo'.
   * @param {object} options beat (golpe de música, de 0 a 1), wh (agujero de gusano: x, y, radio en
   *   píxeles de pantalla y fuerza), kind (nivel, para 'gx'); para 'photo': name, src, fx, fy,
   *   zoom.
   * @returns {boolean} false si no se pudo dibujar; el juego usa entonces el fondo 2D.
   */
  function draw(kind, options) {
    if (!initWebGL()) {
      return false;
    }
    const program =
      kind === 'photo'
        ? getProgram('photo', FS_PHOTO)
        : kind === 'mw'
          ? getProgram('mw', FS_MW)
          : kind === 'lmc'
            ? getProgram('lmc', FS_LMC)
            : kind === 'and2'
              ? getProgram('and2', FS_AND2)
              : kind === 'gx'
                ? getProgram('gx', FS_GX)
                : getProgram('and', FS_AND);
    if (!program) {
      return false;
    }
    let photoRecord = null;
    if (kind === 'photo') {
      photoRecord = loadPhotoTexture(options.name, options.src);
      if (!photoRecord.ready) {
        return false;
      }
    }
    const resolutionScale =
        kind === 'mw' || kind === 'lmc' || kind === 'and2' || kind === 'gx'
          ? Math.min(window.devicePixelRatio || 1, 1.6, 2400 / Math.max(W, H))
          : Math.min(1, 900 / Math.max(W, H)),
      width = Math.max(2, Math.round(W * resolutionScale)),
      height = Math.max(2, Math.round(H * resolutionScale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.useProgram(program.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    // El agujero negro y su anillo de Einstein (la luz se dobla más cerca de él).
    const holeRadius = Math.max(rr(hole.sunLevel), SUN) * S;
    gl.uniform2f(program.U.uRes, width, height);
    gl.uniform1f(program.U.uT, time.t);
    gl.uniform1f(program.U.uFlow, flow);
    gl.uniform1f(program.U.uBeat, options.beat || 0);
    if (program.U.uJour) {
      gl.uniform1f(program.U.uJour, jour);
    }
    if (program.U.uSpd) {
      gl.uniform1f(program.U.uSpd, spd);
    }
    if (program.U.uBand) {
      gl.uniform1f(program.U.uBand, bandE);
    }
    gl.uniform3f(
      program.U.uBH,
      CX * resolutionScale,
      CY * resolutionScale,
      holeRadius * 1.9 * resolutionScale,
    );
    // WebGL cuenta la altura desde abajo, por eso se invierte la y.
    if (program.U.uWH) {
      const wormhole = options.wh;
      if (wormhole) {
        gl.uniform4f(
          program.U.uWH,
          wormhole[0] * resolutionScale,
          (H - wormhole[1]) * resolutionScale,
          wormhole[2] * resolutionScale,
          wormhole[3],
        );
      } else {
        gl.uniform4f(program.U.uWH, 0, 0, 1, 0);
      }
    }
    if (program.U.uScale) {
      gl.uniform1f(program.U.uScale, Math.max(W, H) * resolutionScale * 0.9);
    }
    if (program.U.uKind) {
      gl.uniform1f(program.U.uKind, options.kind || 0);
    }
    if (photoRecord) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, photoRecord.tex);
      gl.uniform1i(program.U.uImg, 0);
      gl.uniform2f(program.U.uImgSize, photoRecord.w, photoRecord.h);
      gl.uniform4f(program.U.uFit, options.fx || 0.5, options.fy || 0.4, options.zoom || 1.15, 0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(canvas, 0, 0, W, H);
    ctx.restore();
    return true;
  }
  return { draw, ok: () => initWebGL(), canvas: () => canvas };
})();

// Fotografía real para el fondo del Remolino; vacía, se usa el fondo dibujado.
let REMOLINO_PHOTO = '';
/**
 * Fuente de la fotografía del Remolino.
 *
 * @returns {?string} La dirección de la foto, o null para usar el fondo dibujado.
 */
function remolinoSource() {
  return REMOLINO_PHOTO || null;
}

export { GLBG, REMOLINO_PHOTO, remolinoSource };
