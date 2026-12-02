# Órbita

La Tierra escapa de un agujero negro saltando entre anillos que giran, al ritmo de la música, a través de 8 galaxias reales: del Sistema solar hasta Sagitario A\*.

Es un juego web: HTML, CSS y JavaScript sin librerías, con Canvas 2D, shaders de WebGL para los fondos, planetas y el agujero negro, y la música generada en vivo con Web Audio.

## Jugar

Abre `index.html` en el navegador. Es un solo archivo con todo adentro.

## Trabajar en el juego

Necesitas [Node.js](https://nodejs.org) 18 o más nuevo. La primera vez corre `npm install` (instala las herramientas: esbuild para armar, ESLint y Prettier para el estilo, y Playwright para las pruebas).

```bash
npm run dev      # abre http://localhost:5173 y recarga solo cada vez que guardas
npm run build    # arma index.html a partir de src/
npm run check    # comprueba que index.html está al día y que no hay ciclos de imports
npm run lint     # revisa el estilo del código
npm run format   # ordena el formato con Prettier
```

**La regla más importante: se edita `src/`, nunca `index.html`.** `index.html` se genera solo; si lo editas a mano, el próximo `build` borra el cambio. Antes de subir un cambio, corre `npm run build` (con `npm run dev` abierto se hace solo). GitHub también lo revisa en cada subida.

## Dónde está cada cosa

```
src/
  index.html   la página: lienzo, botones fijos y las marcas donde entran el estilo y el código
  css/         el estilo, un archivo por pantalla (lo de abajo pisa a lo de arriba)
  js/          el juego, en módulos agrupados por tema
  js/fuera/    lo poco que vive fuera del juego (íconos de las flechas)
index.html     el juego armado (no se edita a mano)
build.mjs dev.mjs   las herramientas para armar y para trabajar con recarga
pruebas/       las pruebas: huella visual (huella.mjs) y de audio (audio.mjs)
material/      imágenes de diseño y muestras de música (no son parte del juego)
docs/          documentación: el plan de limpieza, los pendientes y las ideas
```

### El estilo (`src/css/`)

Un archivo por pantalla, concatenados en orden: `01-base` (colores y página), `02-navegacion` (flechas y botón de volver), `03-inicio`, `04-niveles`, `05-planetas`, `06-misiones`, `07-partida` (marcador, botón de pausa, "Intento N"), `08-panel` (antes de jugar, victoria y derrota) y `09-pausa`.

### El código (`src/js/`)

El código son módulos ES agrupados por tema. Cada carpeta es un tema; dentro, cada archivo importa lo que usa y exporta lo que ofrece.

| Carpeta    | Qué tiene                                                                                                                                |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `data/`    | datos puros, sin lógica: niveles, planetas, peligros, misiones y recorridos                                                              |
| `core/`    | cimientos: estado, pantalla actual, reloj, geometría, guardado (`storage.js`), eventos y utilidades (`math`, `dom`)                      |
| `audio/`   | el sonido: motor, música de cada galaxia, efectos y sonidos de la interfaz                                                               |
| `game/`    | la partida: anillos, poderes, peligros, agujero de gusano, lente gravitacional, tutorial, controles y `update` (lo que pasa cada cuadro) |
| `render/`  | el dibujo: la escena, planetas, agujero negro, fondos, sprites y el HUD                                                                  |
| `screens/` | las pantallas: presentación, historia, inicio, selector de niveles, planetas, misiones y pausa                                           |
| `fuera/`   | íconos de las flechas (lo único que vive fuera del juego)                                                                                |

`main.js` arranca: llama en orden la función de arranque de cada módulo (`initX`) y después empieza el bucle del juego (`loop.js`). Cada variable tiene un solo módulo dueño; los demás la leen importándola y la cambian con una función del dueño (por ejemplo `setLevel`), nunca desde afuera. Las dependencias van en una sola dirección (`data → core → audio → game → render → screens → main`), sin ciclos, y `npm run check` lo verifica. esbuild une todo en `index.html`, que sigue siendo un solo archivo que funciona con doble clic.

Para el detalle de cómo trabajar sin romper el juego, ver `CONTRIBUTING.md`.

## Comprobar que nada cambió

`pruebas/huella.mjs` juega el juego solo, de forma exacta y repetible (mismo azar, reloj falso), y guarda una "huella": una captura de cada pantalla y de las 8 galaxias, el estilo calculado de cada elemento y el estado de cada partida cuadro a cuadro. Sirve para cambios internos (ordenar, limpiar) que no deben cambiar nada.

```bash
npx playwright install chromium                # una vez: baja el navegador de prueba
node pruebas/huella.mjs antes                  # antes del cambio
node pruebas/huella.mjs despues                # después
node pruebas/huella.mjs --comparar antes despues
```

Las capturas pueden diferir en unos pocos píxeles por cómo dibuja la tarjeta gráfica (pasa incluso entre dos corridas iguales); el comparador lo indica aparte.
