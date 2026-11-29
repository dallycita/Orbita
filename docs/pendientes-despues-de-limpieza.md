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
- ⏳ **Shader de la esfera de los planetas** (`render/planets.js`): hay un bloque vacío
  `if (uSpec > 0. && uK != 0){ }` (L316) y el uniform `uLay` se declara (L251) y se pasa a `0` desde JS (L565)
  pero el GLSL nunca lo lee. En los cráteres, `c4` (L147) es un `vec2(0.)` que no se usa (⚠️ `c3` en L147-149
  **sí** se usa: la nota vieja era imprecisa).
- ✅ **Comentario viejo de la lente gravitacional** (`game/gravitational-lens.js:15-17`): ya corregido; el
  comentario describe `BEND_AT = { 3: [26, 28] }` y no queda rastro del viejo "anillos 27–33".
- ⏳ **Pantalla que nunca existe** (`screens/controls.js:93`, antes `19-controles.js` `press()`): la condición
  revisa `state === 'missions'`, pero **nada** pone `state` en ese valor (la pantalla de misiones se controla con
  `misOpen`, no con `state`). Esa parte del `OR` nunca se cumple.
- ✅ **Parámetro sin uso** (`render/sprites.js:102`, antes `21-dibujo.js`): `drawCharge(px, py, zoom)` no usa el
  tercer parámetro; ya está documentado así en su JSDoc ("Zoom de la escena (no se usa)"). Se mantiene por la firma.
- ⏳/✅ **Cálculos que no hacen nada** (`screens/level-cards.js`, antes `33-tarjetas-niveles.js`, `drawLevelsBG`):
  `zA`/`zB` (que valían siempre 1) ya se eliminaron ✅; queda `W / 2 - (i - scrollPos) * 0` (L671), el `* 0` que
  no hace nada ⏳.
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

- **CSS:** quedan 96 selectores repetidos que no se pudieron juntar sin riesgo de cambiar la cascada, 39
  `!important` y el orden por componente. Se resuelven al partir el CSS por componente, regla por regla.
- **Ternarios anidados (55):** se parten al rehacer cada función (fases 9 y 12), para no tocarlas dos veces.

## Pedido de la dueña para después de la limpieza

- 🔲 **Fluidez:** el juego se siente lento entre saltos. En el equipo de la dueña el medidor marca 30 FPS y baja hasta 12 (en una Mac rápida iba a 60): es rendimiento. El medidor marca "código" de 40 a 60 ms por cuadro: el procesador no alcanza (el cuadro debe caber en 16 ms). Revisar: objetos creados en cada cuadro (degradados, listas, textos), shadowBlur, la copia del fondo WebGL al lienzo y la resolución de dibujo. Primero medir con el "Medidor de rendimiento" en el celular
  para saber si es rendimiento (cuadros perdidos) o el ritmo del juego (duración del salto, cámara, cámara lenta del
  "Perfecto"). Lo segundo cambia cómo se juega.
- 🔲 **Planetas rescatados que nunca se mostraban** (`game/run.js`, `win()` y `die()`): se armaba el HTML de las
  tarjetas de "Rescatado/Rescatados" con su miniatura, pero solo se usaba para saber si hubo planetas nuevos; nunca
  entraba al panel. En la limpieza se reemplazó por `rescuedPlanets()`, que da lo mismo sin armar el HTML.
  Decidir si las tarjetas deben aparecer en el panel de victoria.
- ⏳ **Llamada repetida** (`game/beat.js`, `initBeatObjects`): llama dos veces a `updateWallet(false)` (L517 y L535).
- ⏳ **Multiplicación por 1** (`game/hazards.js`, dibujo de la onda): un `* 1` que no hace nada (L876).
- ⏳ **Restos en misiones** (`screens/missions.js`): `panelFx` se asigna (L43/L109) y nunca se lee; `misClaimSound`
  está definido (L185) pero el juego no lo llama (su arpegio está repetido dentro de `playClaimBurst`, que además
  recibe `amount` —L1016— sin usarlo).
- ⏳ **Anillo grueso que nunca se dibuja** (`screens/intro.js`, anillos del acercamiento): el bucle empieza en
  `ring = 1` (L599) y el trazo grueso es para `ring === 0` (L602), así que nunca se usa.
