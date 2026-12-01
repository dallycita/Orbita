# Pendientes para después de la limpieza

Cosas que se encontraron durante la limpieza y que NO se cambiaron, porque la limpieza no cambia el juego.
Cada una se decide aparte, cuando termine la limpieza.

**Estado verificado contra el código actual el 2026-11-29** (se añadieron las rutas de hoy, porque el doc
original citaba los nombres de archivo de antes de modularizar):

- ✅ **ya resuelto** durante la limpieza (nada que hacer).
- ⏳ **resto confirmado**: sigue ahí; quitarlo cambia el programa pero no lo que se ve ni se oye (se hará en un paso con huella).
- 🔲 **decisión de la dueña**: cambia la jugabilidad; no se toca sin tu visto bueno.
- ℹ️ informativo o FIJO.

## Funciones desactivadas que se quitaron del código

- **Mensajes de luz en Andrómeda** (antes `20-logica.js`, dentro de `if (false && lvl === 2 …)`): al cambiar de
  banda de luz mostraban "Ultravioleta: brillan las estrellas jóvenes", "Infrarrojo: ahora ves el polvo" y
  "Todas las luces a la vez". Nunca se ejecutaban. El código original está en la etiqueta `antes-de-limpieza`.
- **Planetas del Sistema solar en el fondo** (antes `22-viaje-sistema-solar.js`: `SOLAR_PATH`, `drawBgPlanet`):
  dibujaban los planetas pasando en su orden real, pero nada los llamaba. También en `antes-de-limpieza`.

## Posibles errores o restos encontrados (no se cambiaron)

- 🔲 **El tutorial nunca se ofrece al empezar** (`core/run-state.js:48`: `tutorialDone: true`). Solo se llega a él
  desde "Repetir tutorial". Confirmar si es intencional ("se aprende jugando").
- ✅/⏳ **Shader de la esfera de los planetas** (`render/planets.js`): el bloque vacío
  `if (uSpec > 0. && uK != 0){ }` ya se quitó (commit `fc04d01`) ✅. Queda ⏳: el uniform `uLay` se declara y se
  pasa a `0` desde JS pero el GLSL nunca lo lee, y `c4` es un `vec2(0.)` sin uso en los cráteres (⚠️ `c3` **sí**
  se usa). Tocar uniforms del shader es más delicado; se deja para una revisión aparte.
- ✅ **Comentario viejo de la lente gravitacional** (`game/gravitational-lens.js:15-17`): ya corregido; el
  comentario describe `BEND_AT = { 3: [26, 28] }` y no queda rastro del viejo "anillos 27–33".
- ⏳ **Pantalla que nunca existe** (`screens/controls.js:93`, antes `19-controles.js` `press()`): la condición
  revisa `state === 'missions'`, pero **nada** pone `state` en ese valor (la pantalla de misiones se controla con
  `misOpen`, no con `state`). Esa parte del `OR` nunca se cumple.
- ✅ **Parámetro sin uso** (`render/sprites.js:102`, antes `21-dibujo.js`): `drawCharge(px, py, zoom)` no usa el
  tercer parámetro; ya está documentado así en su JSDoc ("Zoom de la escena (no se usa)"). Se mantiene por la firma.
- ✅ **Cálculos que no hacen nada** (`screens/level-cards.js`, `drawLevelsBG`): `zA`/`zB` ya se habían
  eliminado, y el `W / 2 - (i - scrollPos) * 0` se quitó en el commit `fc04d01`.
- ℹ️ **Números de nivel mezclados:** en comentarios y shaders los niveles van del 1 al 8 (Magallanes es el 2); en
  el código `lvl` empieza en 0 (`lvl === 1` es Magallanes).
- ℹ️ **Evento con número** (`data/missions.js`, `game/run.js:492`, antes `34-misiones.js`): la misión `streak3` usa
  el evento `'streak3'`; las demás usan nombres sin número (`'perf'`, `'ring'`). Es coherente de punta a punta.
- ℹ️ **Clave guardada con "v2"**: el récord se guarda en `orbita_best_v2`. Es FIJO (cambiarla borraría el récord de
  los jugadores), así que se queda.
- 🔲 **Escudo de Saturno** (`game/powers.js:244`): un comentario decía "3 segundos sin choques", pero el código da
  `shieldT = 1.5`. Confirmar cuánto debe durar.
- ✅ **Parámetro sin uso** (`game/powers.js:426`, antes `12-poderes.js`): `powerUpdate(dt, gameDt)` no usa el
  segundo parámetro; ya está documentado así ("Tiempo de juego del cuadro… (no se usa aquí)").
- 🔲 **Agujero de gusano** (`game/gravitational-lens.js:20`, antes `13-agujero-de-gusano.js`): se describía como
  "anillos 30 a 41", pero el código usa `WH_K = 29`. Probablemente es contar desde 0 o desde 1; confirmar.

## Pendiente de la limpieza misma (para la Fase 7)

- **CSS (Fase 5, en curso):** ya se juntaron las reglas repetidas de `02-navegacion`, `07-partida` y `08-panel`
  (completos) y subsets seguros de `05-planetas` y `06-misiones`. Falta `04-niveles` (40+ selectores repetidos,
  15 `!important`, con una sola escena de huella — diferido por riesgo) y las cadenas de override con `!important`
  de `.back`/`.arrow` en `05-planetas`. Para hacerlas con seguridad conviene agregar escenas de huella de los
  estados `:hover`/`:active`/`.done`/`.nuevo` primero.
- **Ternarios anidados (55):** se parten al rehacer cada función (fases 9 y 12), para no tocarlas dos veces.

## Pedido de la dueña para después de la limpieza

- 🔲 **Fluidez:** el juego se siente lento entre saltos. En el equipo de la dueña el medidor marca 30 FPS y baja hasta 12 (en una Mac rápida iba a 60): es rendimiento. El medidor marca "código" de 40 a 60 ms por cuadro: el procesador no alcanza (el cuadro debe caber en 16 ms). Revisar: objetos creados en cada cuadro (degradados, listas, textos), shadowBlur, la copia del fondo WebGL al lienzo y la resolución de dibujo. Primero medir con el "Medidor de rendimiento" en el celular
  para saber si es rendimiento (cuadros perdidos) o el ritmo del juego (duración del salto, cámara, cámara lenta del
  "Perfecto"). Lo segundo cambia cómo se juega.
- 🔲 **Planetas rescatados que nunca se mostraban** (`game/run.js`, `win()` y `die()`): se armaba el HTML de las
  tarjetas de "Rescatado/Rescatados" con su miniatura, pero solo se usaba para saber si hubo planetas nuevos; nunca
  entraba al panel. En la limpieza se reemplazó por `rescuedPlanets()`, que da lo mismo sin armar el HTML.
  Decidir si las tarjetas deben aparecer en el panel de victoria.
- ✅ **Llamada repetida** (`game/beat.js`, `initBeatObjects`): se quitó la llamada repetida a `updateWallet(false)`
  (queda una) en el commit `fc04d01`.
- ✅ **Multiplicación por 1** (`game/hazards.js`, dibujo de la onda): el `* 1` se quitó en el commit `fc04d01`.
- ✅/ℹ️ **Restos en misiones** (`screens/missions.js`): en el commit `fc04d01` se quitó `panelFx` (nunca leído) y
  el parámetro `amount` sin uso de `playClaimBurst`. `misClaimSound` se **conservó** y se documentó como no usada
  (su arpegio está duplicado en `playClaimBurst`): borrarla obligaba a tocar la prueba de audio `pruebas/audio.mjs`,
  que la ejerce; queda para esa revisión.
- ✅ **Anillo grueso que nunca se dibuja** (`screens/intro.js`, anillos del acercamiento): se simplificó
  `ctx.lineWidth` a `1` (el trazo grueso de `ring === 0` nunca se usaba) en el commit `fc04d01`.

## Trabajo de la limpieza varado o no verificable (decisión de la dueña)

- ✅ **Rama `fase13-2-a4cbca` recuperada** (commit `2e60564`, 2026-11-30). Una sesión anterior repartió
  la Fase 13 entre cuatro subagentes por grupos de archivos. Los grupos 1, 3 y 4 se habían juntado; el
  grupo 2 quedó colgado con 14 commits que renombran 14 archivos (`audio/horizon-track.js`,
  `audio/pause-sounds.js`, `core/state.js`, `game/courses.js`, `game/gravitational-lens.js`,
  `game/update.js`, `render/backgrounds/engine.js`, `render/backgrounds/fallback-2d.js`,
  `render/frame.js`, `screens/controls.js`, `screens/home.js`, `screens/menu.js`, `screens/planets.js`,
  `screens/ui-sound-events.js`). La rama había quedado vieja y chocaba con el JSDoc de la Fase 16 (commit
  `64c7ffb`) en `horizon-track.js`, `pause-sounds.js`, `controls.js` y `planets.js`. Se resolvieron esos
  conflictos tomando el renombre y re-aplicando el JSDoc, y se pasó la compuerta completa: `build --check`
  sin ciclos, lint y formato sin regresión (272→270 problemas), huella 102/102 escenas idénticas, y audio
  de las escenas del Horizonte (nivel 0, que usa `horizon-track.js`) y de la pausa con **eventos idénticos**
  y muestras ≤ 1e-3 (ruido de mezclador). Con esto la Fase 13 tiene juntos los cuatro grupos.

- 🔲 **Cambio en `main` que no está en `limpieza`** (`2c96880`, 2026-11-21). "Fondos de Centaurus A a
  Sagitario A*: cada galaxia compila solo su parte del shader": para los fondos de galaxia (`gx`) compila
  un programa por tipo con `uKind` como constante, en vez de un shader grande con `uniform float uKind`
  (ayuda en GPUs que tropiezan con el shader ramificado). Es **posterior** al tag `antes-de-limpieza`, así
  que ni la huella de referencia ni `limpieza` lo tienen. Toca `src/js/32-fondos-9-motor.js`, que la
  limpieza reemplazó por `render/backgrounds/engine.js`, de modo que el merge final de la Fase 20 chocará
  ahí. Decidir si se porta a la estructura nueva; si se porta, como cambia lo que se dibuja en esas
  galaxias, habría que rehacer la referencia de la huella desde un estado que ya incluya el cambio.

- ℹ️ **Límite de la huella para la Fase 5 (`04-niveles.css` y `.back`/`.arrow`).** La huella captura
  estados por clase (`.done`, `.nuevo`) si se agregan escenas que los activen vía `localStorage`, pero
  **no puede forzar `:hover` ni `:active`** desde JavaScript. Las cadenas de override con `:hover`/`:active`
  e `!important` de `04-niveles.css` y de `.back`/`.arrow` en `05-planetas.css` por eso **no son
  verificables** por la huella, ni siquiera con el método de la Fase 0.3 (agregar escenas). Juntar esas
  reglas queda como trabajo manual con revisión a ojo. El resto de `04-niveles` son casi todos duplicados
  repartidos entre `@media` de altura (overrides responsivos a propósito), que no se deben juntar.
