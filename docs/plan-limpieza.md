# Plan de limpieza y reorganización de Órbita (21 fases)

> Este documento es el plan que la dueña del proyecto definió para la limpieza. Se guardó
> aquí el 2026-11-30 para que sea duradero y toda sesión pueda seguirlo al pie de la letra;
> antes vivía solo en el chat. El texto de abajo es el plan tal cual, sin cambios.
>
> Nota de estado (no forma parte del plan): la estructura real aprobada en la Fase 1 no creó
> la carpeta `config/` que el ejemplo de la Fase 7 menciona; las constantes de la Fase 14 van
> "al inicio del archivo". El progreso por fase se lleva en `docs/pendientes-despues-de-limpieza.md`.

---

Lee estas instrucciones completas, con mucha atención, antes de tocar cualquier archivo. Vuelve a leer "La única regla" y la fase en curso cada vez que empieces una fase nueva. Si la conversación se alarga y ya no las tienes presentes, pídeme que te las vuelva a pegar.

# Limpieza y reorganización completa del código de Órbita

## 1. Qué se quiere

Quiero que TODO el código del juego quede ordenado, limpio, bien hecho y profesional, como un proyecto hecho con cuidado por personas que saben lo que hacen:

1. **Prioridad número uno: que un cambio en un lugar no rompa otro.** Hoy los archivos de `src/js` comparten un solo espacio de variables: cualquier archivo puede leer y cambiar las variables de cualquier otro, y por eso un cambio en un lado puede romper otro sin aviso. Al terminar, cada parte del juego debe tener límites claros: qué ofrece, qué usa y qué puede cambiar.
2. **Que cualquiera pueda entenderlo y trabajar en él:** nombres claros, comentarios útiles, archivos con un solo tema y líneas cortas.
3. **Que esté listo para crecer.** Antes de seguir editando cualquier cosa del juego, la base tiene que estar perfecta.

El tiempo no importa: puede tardar horas. Se revisa TODO, archivo por archivo, función por función y línea por línea. Se puede cambiar, mover, partir, renombrar o reescribir cualquier cosa del código, aunque haya que cambiarlo todo o dividirlo en muchos más archivos.

Situación actual:
- `src/js/` tiene 50 archivos y unas 8 100 líneas. Unas 2 700 líneas pasan de 100 caracteres, muchas con varias instrucciones seguidas. Se unen en orden numérico dentro de un solo `(() => { … })()`; no son módulos.
- `src/css/` tiene 9 archivos y unas 900 líneas, con capas de parches: secciones como "ajustes finales", "tarjeta v3" o "botón Escapar", reglas que pisan reglas anteriores del mismo selector, y `!important` para ganar.
- `build.mjs` arma `index.html`, el único archivo que se publica y que funciona con doble clic.
- Cada archivo de `src/js` empieza con una cabecera generada ("da / lo usan / usa / cambia"), escrita por `herramientas/dependencias.mjs`.
- `pruebas/huella.mjs` comprueba que el juego no cambió: capturas, estilos calculados y partidas cuadro a cuadro. `pruebas/rendimiento.mjs` y `pruebas/bot.js` son el jugador automático y la medición.

## 2. LA ÚNICA REGLA: el juego queda EXACTAMENTE igual

El juego debe quedar tal y como está, ni más ni menos. Esta limpieza no arregla errores, no mejora la fluidez, no cambia ningún detalle y no agrega nada. Solo cambia cómo está escrito y organizado el código.

### Lo FIJO (no puede cambiar)

- **Lo que se ve:** pantallas, colores, animaciones, efectos, shaders, tamaños, posiciones, tipografías, textos (letra por letra) y los tiempos de cada animación.
- **Lo que se oye:** la música, cada sonido, los volúmenes y cuándo suena cada cosa.
- **Cómo se juega:**
  - recorridos de anillos, velocidades y duraciones;
  - poderes, dificultad y balance;
  - misiones, logros, estrellas y polvo estelar;
  - tutorial y pausa;
  - controles: toque, deslizar y teclado.
- **Los datos guardados de los jugadores:**
  - Las claves de `localStorage` (`orbita_best_v2`, `orbita_estrellas`, `orbita_lvstars`, `orbita_mis`, `orbita_medidor`, `orbita_p1_…` a `orbita_p8_…`, `orbita_pl_nuevo`, `orbita_vol_mus`, `orbita_vol_sfx`).
  - El formato de lo que se guarda en ellas, incluidos los nombres de los campos de los objetos guardados (como `polvo`, `streak`, `daily`, `ach`, `planetsWon` de `MIS`). Si cambian, los jugadores pierden su progreso.
- **Los respaldos y casos raros:**
  - el dibujo 2D sin WebGL (`31-fondos-2d` y el dibujo de rocas sin GPU dentro de `astSprite`);
  - `prefers-reduced-motion`;
  - los `try/catch` de `localStorage` y audio;
  - lo que pasa si un shader no compila.

  No se ejecutan en una computadora normal, pero NO son código sin usar.
- **Los ids, las clases y la estructura del HTML.** La huella identifica cada elemento por su ruta en la página, así que se quedan con su nombre actual.
- **`index.html` sigue siendo un solo archivo**, sin dependencias externas nuevas, y funciona con doble clic.

Si un paso, una idea tuya o algo que yo te pida cambiaría algo FIJO:
1. DETENTE.
2. Escribe "Esto es FIJO".
3. Explícame qué cambiaría, en palabras sencillas.
4. Espera mi respuesta.

Lo FIJO solo cambia si yo lo pido sabiendo que es FIJO. Si dudas, trátalo como FIJO.

### Trampas: cambian el juego aunque el código "parezca igual"

1. **El orden del azar.** Hay unas 66 llamadas a `Math.random()`, más el generador `rng()` con semilla de los anillos. Si mueves, juntas, partes o reordenas código que los llama, o cambias cuántas veces se llaman, cambian las partidas. Mismo orden y misma cantidad de llamadas, siempre.
2. **El orden de las operaciones con decimales.** `a*b*c` no siempre da lo mismo que `a*(b*c)`, y `x*.5*.5` no es exactamente `x*.25`. Mismas operaciones, mismo orden y mismos paréntesis. No precalcules ni simplifiques fórmulas.
3. **El orden de ejecución.** Lo que pasa en cada cuadro, los `addEventListener`, los `setTimeout` y `setInterval`, y la creación de nodos de audio, siempre en el mismo orden.
4. **El orden de dibujo.** Lo que se dibuja después queda encima. Al partir `render`, todo se llama en el mismo orden exacto.
5. **La cascada de CSS.** Al juntar reglas, el estilo calculado final de cada elemento debe ser idéntico. Ojo con las media queries, la especificidad y `:hover`, `:active`, `.on` y `.off`.
6. **Lo que se arma con texto:**
   - claves (`'orbita_p' + (lvl + 1) + '_intentos'`);
   - clases (`classList.add('wscr')`);
   - HTML dentro de `innerHTML`;
   - atributos (`data-h="medir"`);
   - acciones (`A === 'levels'`).

   Antes de decidir que algo "no se usa", búscalo también como texto en todo el proyecto.
7. **Las pruebas usan nombres internos del juego** (`start()`, `jump()`, `state`, `lvl`, `t`, `deadT`, `tutorial`, `curPlanet`, `powerKey()`, `chargeMax()`, `ASTGL`…). Si renombras o mueves algo que usan, actualiza `pruebas/` en el mismo commit y comprueba que la huella corre las 54 escenas.
8. **La huella NO revisa el audio**, porque corre sin sonido. Antes de tocar archivos de audio o música (`02-audio`, `03-musica-ritmos`, `04-musica-horizonte`, `05-musica-reproductor`, `18-pausa`, `28-sonidos-interfaz`), crea la prueba de audio de la Fase 0.

## 3. Cómo trabajar (siempre)

- **Antes de empezar:** `git tag antes-de-limpieza`. Esa etiqueta es "el juego como debe quedar", para siempre.
- **Trabaja en la rama `limpieza`**, nunca directo en `main`. Se une a `main` solo cuando yo lo apruebe.
- **Huella de referencia, una sola vez:**

  ```
  npm install --no-save playwright && npx playwright install chromium
  node pruebas/huella.mjs ../huella-base
  ```

  Si agregas escenas nuevas a la huella, la referencia se vuelve a sacar desde `antes-de-limpieza`, nunca desde el código ya cambiado. Para eso, crea una copia con `git worktree add ../orbita-base antes-de-limpieza`, copia ahí la huella nueva y córrela en esa copia.
- **Pasos pequeños.** Cada paso hace UNA sola cosa. Después de cada paso:

  ```
  node build.mjs
  node build.mjs --check
  npm run lint && npm run format:check   (desde la Fase 2)
  npm test                               (desde la Fase 17)
  node pruebas/huella.mjs ../huella-paso
  node pruebas/huella.mjs --comparar ../huella-base ../huella-paso
  node pruebas/audio.mjs --comparar      (si se tocó audio)
  ```

  - **Aceptable:** "0 escenas con diferencias", o solo "ruido del dibujo por GPU" (unas decenas de píxeles mínimos, que salen incluso entre dos corridas iguales).
  - **Cualquier otra diferencia** significa que el paso cambió el juego: deshazlo, entiende por qué y hazlo de otra forma.
  - No sigas si el paso actual no pasó todo.
- **Un commit por paso**, con un mensaje claro en español (por ejemplo "Formatea src/js/18-pausa.js" o "Quita funciones sin usar de las misiones"). Historial real: commits pequeños, fechas reales, sin reescribir commits, sin `push --force` y sin juntar muchos cambios en uno. Al terminar cada fase, `git push` de la rama.
- **Al terminar cada fase, dame un informe** en español sencillo, sin jerga:
  1. qué se hizo, con ejemplos de antes y después;
  2. el resultado de la huella y la prueba de audio, y por qué demuestra que el juego quedó igual;
  3. qué fue FIJO y se dejó;
  4. qué sigue.

  ESPERA mi visto bueno antes de la siguiente fase.
- **Si dudas, pregunta.** Nunca "aproveches" para arreglar errores o mejorar algo del juego: anótalo en `docs/pendientes-despues-de-limpieza.md` y sigue.

## 4. Cómo debe quedar el código (guía de estilo, para cada línea)

**Formato**
- Líneas de 100 caracteres como máximo.
- Una instrucción por línea.
- Llaves siempre en `if`, `for` y `while`.
- Expresiones largas partidas, una idea por línea.
- Sin ternarios anidados.
- Prettier se encarga del formato.

**Nombres**
- **Código en inglés** (variables, funciones, archivos y carpetas). Comentarios y documentación en español. Los textos del jugador no cambian (FIJO).
- **Convenciones:** `camelCase` para variables y funciones, `PascalCase` para clases, `UPPER_SNAKE_CASE` para constantes y `kebab-case` para archivos.
- **Nombres completos que digan qué son:** `pzSnd` → `playPauseSound`, `pzAC` → `pauseAudioContext`, `astPre` → `pendingRockSprites`, `hzS` → `horizonState`, `rp` → `spriteRadius`, `U` → `uniforms`, `MIS` → `missionsState`, `wh` → `wormhole`, `pfx` → `powerEffects`.
- **Funciones con verbo** (`drawRing`, `updateHazards`) y booleanos como pregunta (`isPaused`, `hasShield`).
- **Letras sueltas** solo en bucles cortos (`i`, `j`) y en fórmulas estándar (`x`, `y`, `t`, `dt`). Sin abreviaturas inventadas; las comunes sí (`ctx`, `gl`, `dpr`).
- **No se renombran** las claves de `localStorage`, los campos guardados, las clases ni los ids (FIJO).

**Funciones y archivos**
- Cada función hace una sola cosa. Si pasa de ~40 líneas o de 3 niveles de sangría, son varias funciones.
- Cada archivo tiene un solo tema. Si pasa de ~300 líneas, se puede partir.
- Sin código repetido: lo que aparece 2 veces o más va en una función con nombre.

**Números**
- Los números con significado van en constantes con nombre y unidad (`COUNTDOWN_STEP_MS = 620`, `RING_GAP = 34`), al inicio del archivo o en `config/`.
- Mismo valor, misma operación y mismo orden.

**Comentarios**
- **Encabezado de 2 a 5 líneas en cada archivo:**

  ```
  /**
   * Menú de pausa: abrir, continuar con la cuenta 3·2·1, reintentar y salir a los niveles.
   * También guarda los volúmenes de música y efectos que el jugador elige aquí.
   */
  ```

- **JSDoc en cada función exportada y en las no obvias:**

  ```
  /**
   * Dibuja un asteroide con la imagen ya preparada de su forma, giro y tamaño.
   * Si no hay imagen (sin WebGL), dibuja un círculo del color de respaldo.
   *
   * @param {number} x Posición horizontal, en píxeles de pantalla.
   * @param {number} y Posición vertical, en píxeles de pantalla.
   * @param {number} radius Radio, en píxeles de pantalla.
   * @param {number} seed Semilla del asteroide; decide su forma.
   * @param {number} rotation Giro actual, en radianes.
   * @param {string} fallbackColor Color del círculo de respaldo.
   * @param {number} alpha Opacidad, de 0 a 1.
   */
  ```

- **Dentro de las funciones**, solo el *por qué* de las cosas no obvias, en presente, técnico y breve.
- **NUNCA historia de cambios:** nada de "ahora", "antes", "nuevo", "v2", "v3", "ajuste final", "arreglado", "por fin", "como se pidió" ni "para que ya no…".
  - ❌ `// rocas por adelantado: para no fabricarlas en pleno juego, donde cada una era un tirón`
  - ✅ `// Prepara las imágenes de los asteroides en pantallas sin partida, unas pocas por cuadro.`
- Nada obvio (`i++ // suma uno`), sin emojis y sin signos de exclamación.
- Los datos científicos reales conservan su comentario.

**CSS**
- Un archivo por pantalla o componente.
- UNA regla por selector, con el resultado final.
- `!important` solo si es indispensable, con un comentario de por qué.
- Orden por componente: contenedor, partes, estados (`.on`, `.off`, `:hover`, `:active`, `:focus-visible`) y media queries; los `@keyframes` al final del archivo.
- Colores repetidos como variables en `:root`, con el valor exacto.
- Comentarios de sección normales, sin historia.

## 5. Fases, en orden

Cada fase va en pasos pequeños, con todas las comprobaciones después de cada paso, el informe al final y mi visto bueno antes de seguir.

**FASE 0 · Redes de seguridad**
1. `git tag antes-de-limpieza`, la rama `limpieza` y la huella de referencia.
2. **Crea `pruebas/audio.mjs`.** Corre el motor de sonido en un `OfflineAudioContext`, con el azar con semilla y el reloj falso de la huella, y genera unos segundos de:
   - cada pista de música de cada nivel;
   - cada efecto (salto, aterrizaje, perfecto, poderes, muerte, victoria);
   - cada sonido de la pausa y de los botones.

   Guarda una huella (hash) de las muestras. Con `--comparar`, que diga cuáles cambiaron. Saca su referencia desde `antes-de-limpieza`. Si no se puede hacer confiable, dímelo: entonces los archivos de audio solo reciben cambios mecánicos (formato, nombres, comentarios) con cuidado extra.
3. **Revisa qué cubren las 54 escenas de la huella.** Si una zona que vas a reorganizar no está cubierta, agrégale una escena antes de tocarla y vuelve a sacar la referencia desde `antes-de-limpieza`. Revisa en especial:
   - cada poder en acción;
   - Ajustes;
   - completar una misión;
   - el polvo estelar;
   - el tutorial completo;
   - la pausa con la cuenta 3·2·1;
   - ganar un nivel;
   - los 8 niveles con más tiempo de juego;
   - el movimiento reducido;
   - el respaldo sin WebGL (una escena que desactive `getContext('webgl')`).
4. Informe: qué cubren las pruebas y qué no.

**FASE 1 · Leer todo y hacer el inventario**

Lee CADA archivo completo, línea por línea, y escribe `docs/inventario.md` con, por archivo:
- qué hace;
- sus funciones y para qué sirve cada una;
- sus variables propias;
- qué lee y qué CAMBIA de otros archivos (lo más importante para la prioridad uno);
- código que parece sin usar (todavía no se borra);
- código repetido;
- problemas de estilo: líneas largas, nombres crípticos, números sin nombre, comentarios de historia, funciones largas;
- zonas delicadas: azar, orden de dibujo, audio, `localStorage` y texto armado.

Después propón en `docs/arquitectura.md` cómo quedará el código:
- carpetas y archivos;
- qué ofrece cada módulo;
- quién depende de quién, en una sola dirección y sin ciclos;
- quién es el único dueño de cada parte del estado.

Muéstramela y espera mi visto bueno antes de la Fase 6.

**FASE 2 · Herramientas**
- **Prettier** (`printWidth: 100`, comillas simples, punto y coma, 2 espacios) y `.editorconfig`.
- **ESLint** con configuración plana (`eslint.config.js`) y estas reglas:
  - `no-unused-vars`, `prefer-const`, `no-var`;
  - `eqeqeq`, `curly`;
  - `max-len` 100, `max-depth` 3, `complexity` (como aviso al principio);
  - `no-shadow`, `no-implicit-globals`.

  Mientras no haya módulos, córrelo sobre el `index.html` armado o con la lista de globales compartidas.
- **Scripts:** `format`, `format:check`, `lint`, `test`, `huella` y `audio`.
- **GitHub Actions:** agrega `format:check` y `lint` cuando ya pasen.

**FASE 3 · Formato y cabeceras**
1. Quita las cabeceras "da / lo usan / usa / cambia" de todos los archivos. Ajusta `build.mjs` (`--check`, `--deps`), `CLAUDE.md`, `README.md` y GitHub Actions. `herramientas/dependencias.mjs` puede quedarse solo como reporte (`docs/dependencias.md`) hasta la Fase 6.
2. Prettier en todo, un archivo por commit.
3. Parte a mano lo que Prettier no parte: varias instrucciones en una línea, `if` sin llaves y ternarios anidados, SIN cambiar el orden de nada.
4. Los shaders (GLSL dentro de textos) por ahora solo reciben saltos de línea y sangría.

**FASE 4 · Quitar lo que no se usa**
1. **Candidatos:** salen del inventario, de ESLint y de la cobertura de Chrome mientras corre la huella.
2. **Por cada candidato:**
   1. Búscalo como nombre y como texto en todo el proyecto (HTML, CSS y pruebas).
   2. Si es un respaldo o un caso raro, es FIJO y se queda.
   3. Si de verdad no se usa, bórralo, un tema por commit, y pasa la huella.
3. **CSS sin usar:**
   - selectores que no coinciden en ninguna escena y cuyas clases no se agregan desde JavaScript;
   - `@keyframes` y variables sin uso;
   - reglas tapadas por completo.
4. **`versiones-anteriores/`, `diseno/`, `musica/` y `orbita_ideas_pendientes.md`:** PREGÚNTAME si se borran, se mueven o se quedan.

**FASE 5 · CSS sin parches**

Un archivo a la vez:
- junta todas las reglas de cada selector en UNA con el resultado final;
- quita los `!important` que sobran;
- ordena por componente;
- pasa los colores a variables;
- quita los títulos de historia.

Huella después de cada archivo: el estilo calculado debe quedar idéntico.

**FASE 6 · Módulos de verdad (el corazón de la prioridad uno)**
1. **Módulos ES** (`import`/`export`), empaquetados con esbuild por `build.mjs` en el mismo `index.html` de un solo archivo, que funciona con doble clic.
2. Cada módulo exporta solo lo que otros necesitan; el resto es privado.
3. **Dependencias en una sola dirección:** `config/data → core → audio → game → render → screens → main`. Agrega al armado una comprobación que falle si hay ciclos.
4. **El estado compartido tiene UN dueño.**
   - Hoy varios archivos cambian variables de otros (`state`, `level`, `t`, `paused`, `charge`…).
   - Los demás módulos lo leen con funciones o con el objeto exportado.
   - Lo cambian SOLO con funciones del dueño (`setScreen('menu')`, `addCharge()`), nunca asignando desde afuera.
5. **Avisos con eventos simples** (`core/events.js`, con `emit`/`on`) cuando así se evita que un módulo de abajo dependa de uno de arriba.
6. Migra de a un módulo, con huella después de cada uno. El orden de ejecución al cargar debe ser el mismo.
7. **Entrada de pruebas explícita**, por ejemplo `window.__orbitaTest`, solo en el armado de pruebas, con `start`, `jump`, `getState`…, para que las pruebas no dependan de nombres internos.
8. Al terminar, borra `herramientas/dependencias.mjs` y `docs/dependencias.md`.

**FASE 7 · Carpetas por tema**

Sin números en los nombres. Ejemplo; ajústalo al inventario y a la propuesta aprobada:

```
src/
  index.html
  main.js                arranque
  config/                constantes de ajuste
  data/                  courses.js, planets.js, levels.js, hazards.js, missions.js, texts.js
  core/                  loop.js, screen.js, storage.js, events.js, random.js, dom.js, math.js
  audio/                 engine.js, music-player.js, tracks/…, sfx.js, ui-sounds.js
  game/                  run.js, rings.js, ring-types/…, player.js, powers/…, hazards/…,
                         wormhole.js, gravitational-lens.js, tutorial.js, controls.js
  render/                scene.js, rocks.js, planets-gl.js, black-hole.js, backgrounds/…,
                         effects.js, hud.js
  shaders/               un .glsl por shader
  screens/               splash.js, intro.js, home.js, levels.js, planets.js, missions.js,
                         pause.js, panel.js, perf-meter.js
  css/                   un archivo por pantalla o componente
```

**FASE 8 · Estado agrupado**

Las variables sueltas se agrupan en objetos con dueño:
- `run`: la partida actual. `setup()` crea uno nuevo con los mismos valores iniciales de hoy.
- `player`.
- `camera`.
- `settings`.
- `progress`: se lee y guarda con las mismas claves de siempre.

**FASE 9 · Partir lo grande**
- **Pantallas como máquina de estados:** cada pantalla con `enter`, `update`, `render` y `exit`. `frame()` solo llama a la pantalla actual, en vez de la cadena `if (state === …)`, y mantiene el mismo orden dentro de cada una.
- **`makeRing` como tabla de tipos** (`RING_TYPES`), un archivo por tipo. Cada tipo llama a `rng()` las mismas veces y en el mismo orden.
- **Poderes y peligros:** un objeto cada uno, con `activate`, `update`, `draw` y `reset`.
- **`update` y `render`** partidos en funciones con nombre (`updateRings`, `drawRings`, `drawHud`…), llamadas en el mismo orden.
- Toda función de más de ~40 líneas se parte.

**FASE 10 · Datos y textos aparte**
- Recorridos (`COURSE`, `COURSE2`, `COURSE3` y los demás), planetas, niveles, peligros, misiones y logros pasan a `data/` como datos puros, con los mismos valores.
- Todos los textos del jugador van en `data/texts.js`, por pantalla, idénticos letra por letra.

**FASE 11 · Sin HTML armado con texto**

Lo que se arma con `innerHTML` pegando texto pasa a plantillas `<template>` o a funciones con `createElement`. El HTML resultante debe ser idéntico: mismos elementos, mismo orden, mismas clases y atributos. Los textos que vienen de datos van con `textContent`.

**FASE 12 · Sin código repetido**
- `storage.get(key, fallback)` / `storage.set(key, value)` con el `try/catch` adentro, y las mismas claves.
- Las cuatro ramas de intentos en `start()` (`attempts`, `attempts2`, `attempts3`, `attX[lvl]`) se reemplazan por una función que guarda en la misma clave de siempre.
- Las referencias del DOM en `core/dom.js`.
- Los degradados y brillos repetidos, en funciones con nombre.
- Los botones con el mismo comportamiento, conectados de una sola forma.
- Las funciones GLSL repetidas, en un archivo común, SOLO si son idénticas.

**FASE 13 · Nombres**

Revisa cada nombre según la guía:
- Usa "Rename Symbol" (F2), nunca buscar y reemplazar texto.
- Un tema por commit, con huella después de cada uno.
- Actualiza las pruebas si hace falta.

**FASE 14 · Números con nombre**

Tiempos, tamaños, velocidades, duraciones, radios y colores pasan a constantes con unidad. Mismo valor, misma operación y mismo orden.

**FASE 15 · Shaders legibles**
- Cada shader en su `.glsl` en `src/shaders/`, metido como texto por el armado.
- Dentro: una instrucción por línea, nombres claros y un comentario corto por función, que diga qué calcula y de dónde sale la ciencia.
- Los uniforms se renombran solo a la vez en el shader y en el JS.
- Las operaciones NO cambian, ni de orden.

**FASE 16 · Comentarios y JSDoc**

En cada archivo y cada función:
- encabezado por archivo;
- JSDoc donde corresponde;
- el *por qué* donde haga falta;
- BORRA todos los comentarios de historia y los obvios.

**FASE 17 · Tipos y pruebas pequeñas**
- **`// @ts-check` en cada archivo**, con tipos JSDoc (`@typedef` de anillo, asteroide, partida, planeta y nivel). Arregla lo que marque sin cambiar el comportamiento. Si es un error real del juego, NO lo arregles: anótalo en `docs/pendientes-despues-de-limpieza.md`.
- **`node:test` (`npm test`)** para:
  - el tamaño de los asteroides;
  - la seguridad de un salto;
  - la carga y duración de los poderes;
  - la creación de anillos con semilla fija (mismo resultado que antes);
  - leer y guardar el progreso con las mismas claves.

**FASE 18 · Documentación y orden del repositorio**
- **`README.md`:** qué es, cómo correrlo y armarlo, la estructura y cómo comprobar con la huella.
- **`docs/arquitectura.md` final:** el bucle (toque → update → render), las pantallas, los módulos y la dirección de dependencias, y los dueños del estado.
- **Guías:** `docs/agregar-un-nivel.md`, `docs/agregar-un-planeta-y-su-poder.md` y `docs/agregar-un-tipo-de-anillo.md`.
- **`CONTRIBUTING.md`:** lo FIJO, la guía de estilo y cómo comprobar un cambio.
- **`CHANGELOG.md`**, con una primera entrada que diga que el código se reorganizó sin cambios en el juego.
- **`package.json`** con versión `1.0.0` y descripción. `LICENSE`: PREGÚNTAME.
- Revisa `.gitignore`.
- Actualiza `CLAUDE.md` con la estructura, los comandos, la guía de estilo y la regla de lo FIJO.

**FASE 19 · Segunda revisión, línea por línea**

Vuelve a leer CADA archivo completo con esta lista:
- [ ] ¿Cada línea mide 100 caracteres o menos y tiene una sola instrucción?
- [ ] ¿Cada nombre dice qué es, en inglés y sin abreviaturas inventadas?
- [ ] ¿Cada función hace una sola cosa y tiene JSDoc si corresponde?
- [ ] ¿Queda algún número con significado sin nombre?
- [ ] ¿Queda algún comentario de historia?
- [ ] ¿Queda código repetido, o código sin usar que no sea un respaldo?
- [ ] ¿Cada archivo tiene un solo tema e importa solo lo que usa?
- [ ] ¿Algún módulo cambia el estado de otro sin pasar por su dueño?
- [ ] ¿Queda algún `!important` sin razón o algún selector repetido?
- [ ] ¿Pasan `format:check`, `lint`, `test`, la huella y la prueba de audio?

Corrige, con huella después de cada corrección.

**FASE 20 · Cierre**
1. Huella completa y prueba de audio contra `antes-de-limpieza`: 0 diferencias reales.
2. Dame una lista para probar a mano:
   - cada pantalla;
   - un nivel de cada galaxia;
   - cada planeta y su poder;
   - la pausa;
   - las misiones;
   - Ajustes;
   - que mi progreso guardado siga ahí.
3. Con mi visto bueno: pull request de `limpieza` a `main` con el resumen de todas las fases, y unirlo.
4. Etiqueta `v1.0.0`.

## 6. Lo que NUNCA se hace

- Cambiar algo FIJO sin que yo lo pida sabiendo que es FIJO.
- Arreglar errores, mejorar la fluidez o "aprovechar" para cambiar algo del juego.
- Renombrar claves de `localStorage`, campos guardados, clases o ids.
- Reordenar llamadas al azar, al dibujo, a eventos o al audio.
- Precalcular o simplificar fórmulas.
- Borrar respaldos o casos raros porque "no se ejecutan".
- Renombrar con buscar y reemplazar texto.
- Juntar muchos cambios en un commit, cambiar fechas, reescribir el historial o hacer `push --force`.
- Seguir si el paso actual no pasó todas las comprobaciones.
- Empezar una fase sin mi visto bueno.

Empieza ahora con la FASE 0. Al terminarla, dame el informe y espera mi visto bueno.
