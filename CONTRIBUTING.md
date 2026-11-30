# Cómo contribuir a Órbita

Órbita es un juego en un solo archivo (`index.html`) que funciona con doble clic, sin dependencias
externas en tiempo de ejecución. El código vive en `src/` y se arma con esbuild.

> Este documento es un borrador de la Fase 18 de la limpieza. La dueña del proyecto lo revisa y ajusta.

## La única regla: el juego queda EXACTAMENTE igual

Cualquier cambio de limpieza o reorganización **no puede cambiar nada de lo que el jugador ve, oye o
juega, ni los datos guardados**. Solo cambia cómo está escrito y organizado el código.

### Lo FIJO (no se toca sin permiso explícito)

- **Lo que se ve:** pantallas, colores, animaciones, efectos, shaders, tamaños, posiciones, tipografías,
  textos (letra por letra) y los tiempos de cada animación.
- **Lo que se oye:** la música, cada sonido, los volúmenes y cuándo suena cada cosa.
- **Cómo se juega:** recorridos de anillos, velocidades, duraciones, poderes, dificultad, balance,
  misiones, logros, estrellas, polvo estelar, tutorial, pausa y controles (toque, deslizar, teclado).
- **Los datos guardados:** las claves de `localStorage` (`orbita_best_v2`, `orbita_estrellas`,
  `orbita_lvstars`, `orbita_mis`, `orbita_medidor`, `orbita_p1_…`–`orbita_p8_…`, `orbita_pl_nuevo`,
  `orbita_vol_mus`, `orbita_vol_sfx`) y el formato de lo que guardan, incluidos los nombres de los campos.
- **Los respaldos y casos raros:** el dibujo 2D sin WebGL, `prefers-reduced-motion`, los `try/catch` de
  `localStorage` y audio, y qué pasa si un shader no compila. No se ejecutan en una máquina normal, pero
  **no son código sin usar**.
- **Los ids, las clases y la estructura del HTML:** la huella identifica cada elemento por su ruta en la
  página.

Si una idea cambiaría algo FIJO: **detente, dilo, explica qué cambiaría y espera el visto bueno.** Si
dudas, trátalo como FIJO.

### Trampas (cambian el juego aunque el código "parezca igual")

1. **El orden del azar.** No muevas, juntes ni reordenes código que llama a `Math.random()` o a `rng()`,
   ni cambies cuántas veces se llaman. Mismo orden y misma cantidad.
2. **El orden de las operaciones con decimales.** `a*b*c` no siempre es `a*(b*c)`. No precalcules ni
   simplifiques fórmulas; mismos paréntesis.
3. **El orden de ejecución** (cada cuadro, `addEventListener`, `setTimeout`, nodos de audio) y **el orden
   de dibujo** (lo que se pinta después queda encima).
4. **La cascada de CSS.** Al juntar reglas, el estilo calculado final de cada elemento debe quedar
   idéntico. Ojo con `@media`, la especificidad y `:hover`, `:active`, `.on`, `.off`.
5. **Lo que se arma con texto:** claves, clases, HTML en `innerHTML`, atributos y acciones. Antes de
   decidir que algo "no se usa", búscalo también como texto en todo el proyecto.
6. **Las pruebas usan nombres internos del juego.** Si renombras o mueves algo que usan, actualiza
   `pruebas/` en el mismo commit.

## Estructura del código

```
src/
  index.html        esqueleto; esbuild inyecta JS y CSS aquí al armar
  js/
    main.js         arranque: llama a las funciones initX en orden
    core/           estado, geometría, ajustes, reloj, pantalla, display…
    data/           datos puros (niveles, planetas, peligros, misiones, recorridos)
    audio/           motor de sonido, música, efectos, sonidos de interfaz y pausa
    game/           partida, anillos, poderes, peligros, tutorial, controles…
    render/          dibujo: escena, planetas, agujero negro, fondos, sprites, HUD
    screens/         presentación, inicio, niveles, planetas, misiones, pausa…
    fuera/           íconos de flechas y su animación táctil (arrow-icons.js)
  css/              un archivo por pantalla o componente; se concatenan en orden
```

Reglas de módulos (ES modules, unidos por esbuild):

- Cada archivo importa lo que usa y exporta lo que ofrece.
- Una variable la cambia **solo su módulo dueño**; los demás usan su función (`setLevel(...)`), nunca
  asignan desde afuera.
- Lo que un módulo hace al cargar va en su función de arranque (`initX`), y `main.js` las llama en orden.
- Las dependencias van en una sola dirección (`data → core → audio → game → render → screens → main`),
  sin ciclos. `node build.mjs --check` lo exige.

## Guía de estilo

- **Código en inglés**, comentarios y documentación en español. Los textos del jugador no cambian (FIJO).
- `camelCase` variables/funciones, `PascalCase` clases, `UPPER_SNAKE_CASE` constantes, `kebab-case`
  archivos. Nada de abreviaturas inventadas.
- Líneas de 100 caracteres como máximo, una instrucción por línea, llaves siempre, sin ternarios anidados.
  Prettier se encarga del formato.
- Cada función hace una sola cosa; cada archivo, un solo tema.
- Encabezado de 2 a 5 líneas por archivo y JSDoc en las funciones exportadas y no obvias. Dentro de las
  funciones, solo el *por qué* de lo no obvio. **Nunca** historia de cambios ("antes", "nuevo", "v2",
  "ajuste final"), ni comentarios obvios, ni emojis.
- CSS: una regla por selector con el resultado final; `!important` solo si es indispensable y con un
  comentario de por qué; colores repetidos como variables en `:root`.
- No se renombran claves de `localStorage`, campos guardados, clases ni ids (FIJO).

## Cómo armar

```
node build.mjs            arma index.html desde src/
node build.mjs --check    verifica que index.html está al día y que no hay ciclos de imports
```

Después de **cualquier** cambio en `src/`, corre `node build.mjs` y sube `index.html` junto con `src/`.
`node build.mjs --check` debe pasar antes de cada commit (GitHub Actions también lo revisa).

## Cómo verificar un cambio

Trabaja en pasos pequeños, un commit por paso, con mensajes claros en español.

```
node build.mjs && node build.mjs --check
npm run format:check && npm run lint
node pruebas/huella.mjs ../huella-paso
node pruebas/huella.mjs --comparar ../huella-base ../huella-paso
node pruebas/audio.mjs --comparar          # solo si se tocó audio
```

- La **huella** (`pruebas/huella.mjs`) compara capturas, estilos calculados y partidas cuadro a cuadro
  contra la referencia `../huella-base`. **Aceptable:** "0 escenas con diferencias" o solo "ruido del
  dibujo por GPU" (unas decenas de píxeles mínimos). Cualquier otra diferencia significa que el paso
  cambió el juego: deshazlo y hazlo de otra forma.
- La huella **no** revisa el audio (corre sin sonido). Para eso está `pruebas/audio.mjs`, que genera el
  sonido en un `OfflineAudioContext` y compara una huella de las muestras contra `../audio-base`.
- Para cambios mecánicos (formato, comentarios, nombres) alcanza con comparar la estructura del programa:
  `node herramientas/misma-estructura.mjs <index-antes> index.html`. Si el programa es idéntico, el juego
  también.

## Lo que nunca se hace

- Cambiar algo FIJO sin permiso explícito.
- "Aprovechar" para arreglar errores, mejorar la fluidez o cambiar algo del juego (anótalo en
  `docs/pendientes-despues-de-limpieza.md` y sigue).
- Reordenar llamadas al azar, al dibujo, a eventos o al audio; precalcular o simplificar fórmulas.
- Borrar respaldos o casos raros porque "no se ejecutan".
- Juntar muchos cambios en un commit, reescribir el historial o hacer `push --force`.
- Seguir si el paso actual no pasó todas las comprobaciones.
