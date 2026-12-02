## Resultado BOLO-5 (programador): rutas, API y nombres de datos en inglés

**Estado:** plan implementado completo (pasos 1-26), tests primero en cada bloque. Sin push, merge ni despliegue;
`VERSION` sin tocar. Un commit solo con los `git mv` (`BOLO-5: Renombrar archivos al inglés (solo git mv)`); el resto
de cambios queda sin commit para la revisión.

### Qué se hizo

- **Renombrados (`git mv`)**: `data/concerts-itaca-band.json`, `worker/concerts.js`, `src/concerts.py`,
  `tests/test_concerts.py`, `tests/test_project.py`, `web/src/{styles.css,format.js,messages.js,view.js}`,
  `tests-js/{concerts,format,messages,view}.test.js`, `scripts/publicar.sh` → `scripts/publish.sh`.
- **Alias** `scripts/publicar.sh` (ejecutable, `#!/bin/zsh`): `exec "$(dirname "$0")/publish.sh" "$@"`.
- **API**: `GET /api/concerts`; `/api/conciertos`, `/api/concerts/` y subrutas → 404 JSON `{"error": "Not found"}`;
  405 → `{"error": "Method not allowed"}` sin `cache-control`.
- **Contrato JSON y data/**: `artist, updated_on, today, sources, concerts[{date, time, city, venue, ticket_url,
  source}]`; en `data/` además `checked_on`. Valores de los datos intactos (comprobado por script).
- **Identificadores** renombrados según la tabla del plan (Worker, front, Python, tests, CSS/DOM, claves del catálogo).
  Comentarios, docstrings, descripciones de vitest, mensajes de validación y textos visibles siguen en español.
- **Mejoras del revisor de BOLO-3**:
  1. `x-content-type-options: nosniff` en todas las respuestas JSON (`JSON_HEADERS`).
  2. `source` de cada concierto saneado con `isHttps` (http, `javascript:` o ausente → `null`).
  3. Barra final → 404 sin ASSETS; 405 sin `cache-control`; el test «fecha anterior a todos» usa la fecha mínima
     de los datos reales a las 10:00Z.
  4. Foco: `loadAndRender(container, fetcher, { focus })`; el reintento enfoca el contenedor (con `tabindex="-1"`)
     tras éxito o fallo; la carga inicial no mueve el foco.
  5. Contraste: `--accent: #c2410c` (5.18:1 sobre blanco); en oscuro `body { background: #121212; color: #f2f2f2 }`
     y `--accent: #fb923c` (8.28:1); sin `opacity` en `.sources`; test que calcula la razón WCAG desde el CSS.
  6. Orden por ciudad con `localeCompare(..., "es")`.
- **Docs**: `README.md`, `CLAUDE.md`, `data/README.md` (formato nuevo con ejemplo), comentarios de `scripts/publish.sh`.

### Verificación

- `python3 -m pytest -q` → 70 passed.
- `npm test` → 7 archivos, 69 tests passed.
- `npm run build` → OK (`dist/`).
- `npm run check:worker` → OK (dry-run).
- `wrangler dev` + curl: `/api/concerts` 200 con `nosniff` y claves nuevas; `/api/conciertos` 404 `{"error":"Not found"}`.
- Grep del paso 25: solo quedan coincidencias intencionadas en tests (rutas antiguas que se comprueba que no existen y
  el test del 404 de `/api/conciertos`).

### Fuera del plan / notas

- `ci.yml` de esta rama no tiene job `deploy` ni grupo de concurrencia `deploy-produccion`, ni cita `publicar.sh`:
  no había nada que cambiar.
- `wrangler.jsonc`: su comentario ya era genérico (`/api/*`); sin cambios.
- Orden por ciudad: `String(a.city).localeCompare(String(b.city), "es")` (con `String()` por robustez).
- CSS: añadido `#listing:focus:not(:focus-visible) { outline: none; }` (opcional del plan).
- `.claude/agents/investigador.md` no menciona claves concretas; no se toca (el formato está en `data/README.md`).

### Pendiente

- Ticket CONV para que el despachador use `scripts/publish.sh` y, después, ticket BOLO para quitar el alias.
- BOLO-4: traducir comentarios, docstrings, descripciones de tests, mensajes de validación y textos visibles.
