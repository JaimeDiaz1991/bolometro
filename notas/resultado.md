## Resultado BOLO-3 (programador): Worker con API + front en ES modules

**Estado:** plan implementado completo (pasos 1-11), tests primero en cada paso. Sin commit, push ni despliegue; `VERSION` sin tocar.

### Qué se hizo
- **npm**: `package.json` (`private`, `type: module`, `engines.node >=22.12.0`, scripts `test`, `build`, `dev`, `check:worker`),
  devDependencies exactas `vite 8.4.1`, `vitest 5.1.2`, `happy-dom 21.0.4`, `wrangler 4.170.0`; ninguna de producción.
  `package-lock.json` generado por `npm install` (solo registry.npmjs.org). `.nvmrc` = 24. `node_modules/` en `.gitignore`.
- **Worker** (`worker/conciertos.js`, `worker/index.js`): `GET|HEAD /api/conciertos` con «hoy» en Europe/Madrid, filtrado,
  orden (fecha, hora con null al final, ciudad) y saneado de URLs no https; 405 + `Allow`; 404 JSON en otras `/api/*`;
  el resto a `env.ASSETS`. `manejar(request, env, { ahora, datos })` permite inyectar reloj y datos en tests.
- **Front** (`web/src/`): `api.js`, `vista.js` (puro), `formato.js` (Intl, UTC), `mensajes.js` (catálogo + `t()`),
  `render.js` (DOM sin innerHTML), `app.js` (cargando → API → listado / error con «Reintentar»), `main.js`, `estilos.css`.
  `web/index.html` sin `<style>` ni script inline, con `<noscript>` y `#listado` `aria-live="polite"` `aria-busy`.
- **Python** reducido a validador: `src/conciertos.py` exige https en `fuente`, `fuentes[]` y `url_entradas` (o null), y
  que `ciudad`/`recinto` sean texto; `test_datos_reales_cargan` valida todos los `data/*.json`.
  Borrados `scripts/construir.py` y `tests/test_construir.py`.
- **wrangler.jsonc**: `main`, `assets.binding: ASSETS`, `run_worker_first: ["/api/*"]`.
- **CI**: `actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0` (SHA obtenido con
  `gh api repos/actions/setup-node/git/ref/tags/v7.2.0`), `npm ci`, `npm test`, `npm run build`, dry-run. Job `tests` intacto.
- **publicar.sh**: pytest → npm ci → npm test → build → `npx wrangler deploy` (wrangler del lock).
- **Docs**: README, CLAUDE.md, `scripts/prompt-agente.md`, agentes programador/revisor/planificador, `data/README.md`.

### Verificación
- `python3 -m pytest -q` → 49 passed
- `npm ci` → 119 paquetes; `npm test` → 7 archivos, 59 tests passed
- `npm run build` → `dist/index.html` + 1 JS (3.3 kB) + 1 CSS (1.3 kB)
- `npx wrangler deploy --dry-run --outdir .wrangler/dry-run` → OK, binding `env.ASSETS`
- `wrangler dev` local: `/api/conciertos` 200 JSON (9 conciertos, `hoy` 2026-12-02, cabeceras correctas), HEAD 200,
  POST 405 `Allow: GET, HEAD`, `/api/otra` 404 JSON, `/` 200 HTML, asset JS 200. Comprobación e2e con happy-dom
  usando los módulos del front contra la API local: 9 items, 8 botones «Entradas», pie con fuentes y actualización.

### Desviaciones del plan
- Nuevo módulo `web/src/app.js` (flujo cargando/error/reintento) para poder testear el reintento sin el arranque de `main.js`.
- `engines.node` = `>=22.12.0` (no `>=22`): es el mínimo que exigen wrangler 4.170 y vite 8.
- Validación extra en Python: `ciudad`/`recinto` deben ser texto (antes se convertían con `str()`).
- Tests de estructura (CSS 44px, `[hidden]`, `color-scheme`, sin script inline, versiones exactas) en `tests/test_proyecto.py`.
- También se actualizaron `.claude/agents/planificador.md` y `data/README.md`.

### Pendiente / avisos
- `npm audit`: 3 avisos «high» por `ws` dentro de `miniflare` (dependencia de wrangler, solo desarrollo local); no hay
  arreglo sin bajar a wrangler 3. No afecta al código desplegado.
- npm 11 avisa de que no ejecuta los scripts de instalación de `esbuild`, `workerd` y `fsevents` (allowScripts);
  todo funciona igual porque los binarios vienen como dependencias opcionales.
- Despachador (agentes-lab): `verificar()` debería hacer `npm ci` antes de `npm test` (riesgo ya señalado en el plan).
- Sin JS no hay listado (solo el aviso de `<noscript>`).
