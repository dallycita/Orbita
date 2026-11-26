# Órbita — instrucciones para trabajar en este repo

- Edita solo `src/`. `index.html` es generado: después de cualquier cambio corre `node build.mjs` y súbelo junto con `src/`. `node build.mjs --check` debe pasar antes de cada commit (GitHub Actions también lo revisa).
- `src/js` son módulos ES: cada archivo importa lo que usa y exporta lo que ofrece. Una variable la cambia solo su módulo dueño; los demás usan su función (`setLevel(...)`). Lo que un módulo hace al cargar va en su función de arranque (`initX`), y `src/js/main.js` las llama en orden. esbuild los une en `index.html` (`node build.mjs`).
- Para cambios mecánicos (formato, comentarios) basta `node herramientas/misma-estructura.mjs <index-antes> index.html`: si el programa es idéntico, el juego también.
- `src/css/*.css` se concatenan en orden; el orden es la cascada (hay reglas posteriores que corrigen anteriores a propósito).
- Al mover o limpiar código, el juego debe quedar igual: corre `node pruebas/huella.mjs <dir>` antes y después y `node pruebas/huella.mjs --comparar <a> <b>` (capturas, estilos calculados y partidas cuadro a cuadro; unas decenas de píxeles de ruido de GPU son normales).
- La dueña del proyecto escribe en español: responde en español, explica los cambios en palabras sencillas y muestra imágenes antes de cambios visuales grandes. Lo visual y el realismo científico son la mayor fortaleza del juego; ningún planeta o poder debe dar demasiada ventaja (verificar balance con simulaciones cuando se toque la jugabilidad).

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
