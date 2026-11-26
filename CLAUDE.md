# Órbita — instrucciones para trabajar en este repo

- Edita solo `src/`. `index.html` es generado: después de cualquier cambio corre `node build.mjs` y súbelo junto con `src/`. `node build.mjs --check` debe pasar antes de cada commit (GitHub Actions también lo revisa).
- `src/js` son módulos ES: cada archivo importa lo que usa y exporta lo que ofrece. Una variable la cambia solo su módulo dueño; los demás usan su función (`setLevel(...)`). Lo que un módulo hace al cargar va en su función de arranque (`initX`), y `src/js/main.js` las llama en orden. esbuild los une en `index.html` (`node build.mjs`).
- Para cambios mecánicos (formato, comentarios) basta `node herramientas/misma-estructura.mjs <index-antes> index.html`: si el programa es idéntico, el juego también.
- `src/css/*.css` se concatenan en orden; el orden es la cascada (hay reglas posteriores que corrigen anteriores a propósito).
- Al mover o limpiar código, el juego debe quedar igual: corre `node pruebas/huella.mjs <dir>` antes y después y `node pruebas/huella.mjs --comparar <a> <b>` (capturas, estilos calculados y partidas cuadro a cuadro; unas decenas de píxeles de ruido de GPU son normales).
- La dueña del proyecto escribe en español: responde en español, explica los cambios en palabras sencillas y muestra imágenes antes de cambios visuales grandes. Lo visual y el realismo científico son la mayor fortaleza del juego; ningún planeta o poder debe dar demasiada ventaja (verificar balance con simulaciones cuando se toque la jugabilidad).

## graphify

Hay un mapa del código en `graphify-out/` (grafo de conocimiento). Cuando existe `graphify-out/graph.json`, consultá el mapa antes de tu primer grep, búsqueda o lectura de un archivo fuente para una pregunta sobre el código.

### Cómo buscar en el código (ahorrar tokens sin perder calidad)

1. Pregunta sobre una función o pieza concreta: primero `graphify explain "<nombre>"`, sin `--all` salvo que hagan falta todas las conexiones.
2. Relación entre dos piezas: `graphify path "<A>" "<B>" --undirected`. El mapa no registra bien el estado compartido (variables que una pieza escribe y otra lee), así que revisá también qué setters de `core/` usan las dos.
3. Pregunta general sobre un área (audio, pantallas, peligros…): `ls` de la carpeta más `graphify explain` sobre su archivo principal. No uses `graphify query` para esto.
4. `graphify query` solo si nada de lo anterior sirve, y siempre con `--budget 800`.
5. Cuando la respuesta está bajo un encabezado Markdown, `graphify section "<encabezado>"` imprime ese texto, así no hace falta abrir el .md.
- No repitas una consulta que ya respondió. No leas `GRAPH_REPORT.md` salvo para una revisión de arquitectura completa.

### Cómo leer el código

6. Leé solo las líneas que el mapa o una búsqueda ya ubicaron (con `offset` y `limit`), no archivos enteros.
7. Distinguí siempre la línea donde una función está definida de la línea donde se llama.
8. Las conexiones `EXTRACTED` son confiables. Las `INFERRED` y `AMBIGUOUS` hay que confirmarlas en el código antes de afirmarlas.

### Antes de cambiar algo

9. Confirmá los llamadores con una sola búsqueda (`grep -rn "nombre(" src/js`), porque el mapa puede omitir alguno.
10. Si el cambio toca la jugabilidad, corré la huella antes y después, como dice este CLAUDE.md.

### Después de cambiar algo

11. Corré `graphify update .` para mantener el mapa al día (solo AST, sin costo de API).

### Agentes

- Incluí estas reglas en el pedido de cualquier subagente que explore código.

Un `graphify-out/graph.json` versionado se reescribe entero en cada build, así que un diff grande en él dentro de un pull request es esperable. No lo marques como ruido ni sugieras saltarte la reconstrucción del grafo ni sus hooks.
