# Plan BOLO-3: de web estática a Cloudflare Worker con API + front en módulos JS

## Objetivo
Sustituir el HTML generado en el build (Python + script inline) por un Worker de Cloudflare que sirve
`GET /api/conciertos` (próximos conciertos filtrados en el servidor desde `data/`) y los assets de un front
en ES modules construido con Vite, que consume la API y pinta el listado, sin perder nada de lo que hay hoy.

## Funcionalidad que hay que conservar (criterios de no regresión)
- Listado de próximos conciertos (fecha >= hoy), orden (fecha, hora; sin hora al final del día; ciudad).
- Fecha legible en español + hora si existe; ciudad en negrita · recinto.
- Botón «Entradas» solo si la URL es `https://`, con `rel="noopener noreferrer"` y `target="_blank"`.
- Mensaje «No hay conciertos anunciados.» si la lista está vacía.
- Pie con «Fuentes:» (solo URLs https, texto sin `https://`) y «Última actualización: AAAA-MM-DD».
- Objetivos táctiles de 44px (`.entradas`, enlaces del pie, y el nuevo botón «Reintentar»), `color-scheme: light dark`,
  `[hidden] { display: none !important; }`, `<html lang="es">`, viewport móvil.
- Nada de `innerHTML` con datos: todo se pinta con `createElement`/`textContent` (sustituye al `escape()` de Python).

## Decisiones de diseño
1. **Estructura**
   ```
   worker/index.js          entrada del Worker: enrutado /api/* y delegación en env.ASSETS
   worker/conciertos.js     lógica pura: hoyEnMadrid(now), proximos(lista, hoy), esHttps(url), respuestaConciertos(datos, hoy)
   web/index.html           shell HTML (Vite root); sin script inline; <noscript> con aviso
   web/src/main.js          arranque: estado «cargando» → fetch → pintar / error
   web/src/api.js           obtenerConciertos(fetchFn = fetch) → JSON validado mínimamente; lanza Error si !ok
   web/src/vista.js         datos → modelo de vista (puro, sin DOM): textos de fecha, enlaces https, etc.
   web/src/render.js        modelo de vista → nodos DOM (lista, vacío, pie, error)
   web/src/mensajes.js      catálogo de textos de la UI en ES + función t(clave, params)
   web/src/formato.js       formatearFecha(iso, locale) con Intl.DateTimeFormat (timeZone UTC sobre la fecha ISO)
   web/src/estilos.css      el CSS actual, sacado del <style> inline
   tests-js/*.test.js       tests de vitest (Worker y front)
   ```
   Separar `vista.js` (puro) de `render.js` (DOM) deja listo BOLO-2: el calendario será otro renderizador sobre el
   mismo modelo de vista / la misma API. `mensajes.js` + `Intl` con locale parametrizable dejan listo BOLO-4
   (bastará con añadir `en` al catálogo y elegir locale). No se introduce aún ninguna librería de i18n.
2. **Datos**: el Worker hace `import datos from "../data/conciertos-itaca-band.json"` (wrangler/esbuild lo empaqueta).
   Los datos se publican con cada deploy, igual que ahora. Sin KV/D1: no hace falta.
3. **API** `GET /api/conciertos` (también `HEAD`) → 200, `content-type: application/json; charset=utf-8`,
   `cache-control: public, max-age=300`. Cuerpo:
   ```json
   { "artista": "...", "actualizado_el": "AAAA-MM-DD", "hoy": "AAAA-MM-DD",
     "fuentes": ["https://..."],
     "conciertos": [{ "fecha": "AAAA-MM-DD", "hora": "HH:MM"|null, "ciudad": "...", "recinto": "...",
                      "url_entradas": "https://..."|null, "fuente": "https://..." }] }
   ```
   - «Hoy» se calcula en zona `Europe/Madrid` (el Worker corre en UTC; los conciertos son en España).
     Sustituye al filtrado por fecha local del navegador.
   - El servidor ya sanea: `url_entradas` no https → `null`; `fuentes` no https → fuera.
   - Otro método en `/api/conciertos` → 405 con cabecera `Allow: GET, HEAD`. Otra ruta `/api/*` → 404 JSON.
     Cualquier otra ruta → `env.ASSETS.fetch(request)`.
   - Nombres de campos en español (coherentes con `data/`); se pasarán a inglés en BOLO-4 junto con el resto del código.
4. **wrangler.jsonc**: añadir `"main": "worker/index.js"` y en `assets`: `"binding": "ASSETS"`,
   `"run_worker_first": ["/api/*"]`. Se mantiene `"directory": "dist"` (salida de Vite) y el resto.
5. **Vite**: `vite.config.js` con `root: "web"`, `build.outDir: "../dist"`, `emptyOutDir: true`. Sin plugins.
   No se usa `@cloudflare/vite-plugin` (más acoplamiento y otra dependencia; wrangler ya empaqueta el Worker).
6. **Dependencias (devDependencies, versiones exactas sin `^`, `package-lock.json` versionado)**:
   `vite`, `vitest`, `happy-dom` (DOM para los tests del front), `wrangler` (v4; sustituye a `npx --yes wrangler@4`).
   Nada en `dependencies`: el código de producción no usa librerías. El Worker se testea en Node llamando a su
   `fetch(request, env)` con `Request`/`Response` nativos y un `env.ASSETS` falso; no se usa
   `@cloudflare/vitest-pool-workers` (pesado y atado a versiones concretas de vitest) salvo que haga falta.
   `package.json`: `"private": true`, `"type": "module"`, `"engines": {"node": ">=22"}`, scripts
   `test: vitest run`, `build: vite build`, `dev: vite build && wrangler dev`, `check:worker: wrangler deploy --dry-run --outdir .wrangler/dry-run`.
   Añadir `.nvmrc` con la LTS usada (22 o 24) y `node_modules/` a `.gitignore`.
7. **Python: se reduce a validar datos (no se retira del todo)**. Razones: (a) el despachador ejecuta siempre
   `python3 -m pytest -q` y pytest falla (código 5) si no recoge tests; (b) el `investigador` deja JSON en `data/` y
   la validación estricta actual (fechas ISO reales, HH:MM, campos obligatorios, tipos) es valiosa y ya está probada;
   (c) duplicarla en JS no aporta. Por tanto:
   - Se **borra** `scripts/construir.py` y `tests/test_construir.py` (el HTML ya no se genera en el build).
   - En `src/conciertos.py` se **quita** lo de render y filtrado (`fecha_en_espanol`, `generar_listado_html`,
     `_item_html`, `_enlace`, `proximos`, `DIAS`, `MESES`) y se **queda** el modelo + `cargar_conciertos` (validación).
     Se añade la regla de que `url_entradas`, `fuente` y cada `fuentes[]` sean `https://` (o `null` en `url_entradas`):
     los datos reales ya cumplen y así el investigador no puede colar URLs inseguras.
   - El Worker confía en que CI ha validado `data/`, pero sanea URLs igualmente (defensa en profundidad).

## Pasos (tests primero en cada uno)
1. **Andamiaje npm**: `package.json`, `package-lock.json` (`npm install -D -E vite vitest happy-dom wrangler@4`),
   `vite.config.js`, `vitest.config.js` (entorno `node` por defecto; los tests del front declaran
   `// @vitest-environment happy-dom`), `.nvmrc`, `.gitignore` (+`node_modules/`).
   Verificable: `npm ci && npm test` corre (aunque sea con un test trivial) y `npm run build` genera `dist/index.html`.
2. **Lógica del Worker** (`tests-js/conciertos.test.js` → `worker/conciertos.js`). Portar los casos de
   `tests/test_conciertos.py`: excluye ayer, incluye hoy y mañana; orden ascendente; misma fecha → por hora con
   `null` al final; misma fecha y hora → por ciudad; lista vacía; todos pasados. `hoyEnMadrid`:
   `2026-12-01T23:30:00Z` → `"2026-12-02"` (UTC+1) y `2027-07-01T22:30:00Z` → `"2027-07-02"` (UTC+2).
   `respuestaConciertos`: quita `http://` y `javascript:` de `url_entradas` (→ null) y de `fuentes`; no muta la entrada.
3. **Enrutado del Worker** (`tests-js/worker.test.js` → `worker/index.js`): GET `/api/conciertos` → 200, JSON,
   cabeceras correctas, `hoy` coherente y sin conciertos pasados (inyectar `now` vía un parámetro/función exportada
   para no depender del reloj); con los **datos reales** responde y todas las URLs son https; HEAD → 200 sin cuerpo;
   POST → 405 + `Allow`; `/api/otra` → 404 JSON; `/` y `/assets/x.js` → delega en `env.ASSETS.fetch` (mock).
4. **Front puro** (`tests-js/vista.test.js`, `tests-js/formato.test.js`, `tests-js/api.test.js`):
   `formatearFecha("2027-01-15","es")` contiene `15`, `ene` y `2027` y el día de la semana (no comparar la cadena
   exacta: depende de la versión de ICU); la fecha no se desplaza un día por zona horaria;
   vista: «· 21:00» solo si hay hora; enlace de entradas solo https; texto de fuente sin `https://`;
   `obtenerConciertos` con `fetch` falso: OK → datos; 500 o JSON sin `conciertos` → lanza error.
5. **Render DOM** (`tests-js/render.test.js`, happy-dom → `web/src/render.js`, `mensajes.js`): `<li class="concierto"
   data-fecha>` con `<time datetime>`; texto malicioso (`<script>`) aparece como texto, no como elemento; un solo
   «Entradas» con `rel`/`target` correctos; lista vacía → `#sin-conciertos` visible; pie con «Fuentes:» solo si hay
   https y siempre «Última actualización: …»; estado de error con botón «Reintentar» que vuelve a llamar a la API.
   Todos los textos salen de `mensajes.js` (test: ninguna cadena de UI literal en `render.js`, comprobando que
   `t()` devuelve las del catálogo).
6. **Shell HTML y CSS**: `web/index.html` con `<script type="module" src="/src/main.js">`, `<main>` con el `h1`
   actual, contenedor `aria-live="polite"` y `aria-busy` mientras carga, `<noscript>`; CSS movido a
   `web/src/estilos.css` (importado desde `main.js`) conservando 44px, `color-scheme` y la regla `[hidden]`;
   estilo del botón «Reintentar» con `min-height: 44px`.
   Tests: `tests/test_proyecto.py` sigue comprobando `web/index.html`; añadir en JS (o pytest) que el CSS contiene
   `[hidden] { display: none !important; }`, `min-height: 44px` y `color-scheme: light dark`, y que `index.html`
   no tiene `<!-- CONCIERTOS -->` ni `<script>` inline.
7. **Python a validador**: actualizar `tests/test_conciertos.py` (quitar tests de render/`proximos`/fecha; añadir
   tests de https obligatorio en `fuente`, `fuentes[]` y `url_entradas`) y después recortar `src/conciertos.py`.
   Borrar `scripts/construir.py` y `tests/test_construir.py`. Hacer que `test_datos_reales_cargan` valide **todos**
   los `data/*.json`.
8. **wrangler.jsonc** según la decisión 4. Verificable: `npm run build && npx wrangler deploy --dry-run --outdir
   .wrangler/dry-run` termina sin error; `npm run dev` y `curl localhost:8787/api/conciertos` devuelve el JSON y
   `/` la página con el listado.
9. **CI** (`.github/workflows/ci.yml`): mismo job `tests` (no renombrar `name: tests` ni `name: Tests`).
   Añadir tras los pasos de Python: `actions/setup-node` **fijado por SHA** con comentario de versión (como los
   actuales; buscar el SHA real del tag, no inventarlo), `node-version-file: .nvmrc`, `cache: npm`; luego
   `npm ci`, `npm test`, `npm run build`, `npx wrangler deploy --dry-run --outdir .wrangler/dry-run`
   (no necesita credenciales). Actualizar el comentario de cabecera («tests de Python y JS»).
10. **publicar.sh**: `python3 -m pytest -q` → `npm ci` → `npm test` → `npm run build` → `npx wrangler deploy`
    (el wrangler local del lock, no `npx --yes wrangler@4`). Quitar el `cp -R web/. dist/` y `construir.py`.
11. **Documentación**: README (requisitos Node, `npm ci`, `npm test`, `npm run dev`, `npm run build`, arquitectura
    Worker + API + front, endpoint); `CLAUDE.md` (Estructura y Publicación); `scripts/prompt-agente.md` punto 3
    (ya no hay `construir.py`: la web es `web/` construida con Vite y la API vive en `worker/`; tests:
    `python3 -m pytest -q` **y** `npm test`); `.claude/agents/programador.md` (implementa en Python **o JS**, ejecuta
    ambos juegos de tests); `.claude/agents/revisor.md` si menciona solo pytest. No tocar `VERSION`.

## Tests que demostrarán que funciona
- `python3 -m pytest -q`: validación de datos (incl. https) y datos reales válidos; portada existe.
- `npm test` (vitest): lógica de próximos/orden/zona horaria, enrutado y cabeceras del Worker (incl. datos reales),
  saneado de URLs, formato de fecha, cliente de API, render DOM seguro (sin inyección), estados vacío/error, catálogo.
- `npm run build` y `wrangler deploy --dry-run` en CI: el front y el Worker empaquetan.

## Criterios de aceptación
- CI verde en el job `tests` con Python + JS; ningún archivo de VERSION tocado.
- `GET /api/conciertos` en local devuelve solo conciertos con `fecha >= hoy (Madrid)`, ordenados y con URLs https.
- La página en local muestra lo mismo que la actual (listado, Entradas, vacío, fuentes, actualización), funciona en
  claro/oscuro y los objetivos táctiles miden >= 44px.
- No queda `scripts/construir.py`, ni HTML generado en Python, ni `<script>` inline.
- `package-lock.json` versionado, devDependencies con versión exacta, ninguna dependencia de producción.
- Nada de datos personales en el repo.

## Riesgos y dudas abiertas
- **Despachador (fuera de este repo)**: `verificar()` de `~/agentes-lab/scripts/despachador.py` ejecuta `npm test`
  si existe `package.json`, pero **no hace `npm ci`**: en un worktree recién creado sin `node_modules` fallará si el
  agente no lo instaló. Recomendado al orquestador: que `verificar()` haga `npm ci` antes de `npm test` cuando haya
  `package-lock.json` (cambio en agentes-lab, ticket aparte o CONV). `publicar.sh` ya hará su propio `npm ci`.
- **Sin JS no hay listado** (antes el HTML venía completo). Mitigación: `<noscript>` con aviso. Si se quiere
  SSR, sería otro ticket.
- **Primer pintado depende de la API**: estado «Cargando…» accesible y error con reintento.
- **Formato de fecha**: pasar de tablas propias a `Intl` cambia ligeramente el texto (p. ej. «vie, 15 ene 2027»).
  Se acepta porque es lo que necesita BOLO-4; los tests no fijan la cadena exacta.
- **SHA de `actions/setup-node`** y versiones exactas de vite/vitest/happy-dom/wrangler: el programador debe usar
  las reales y compatibles entre sí (vitest compatible con la versión de vite elegida).
- **Un solo artista/archivo de datos** importado estáticamente; si llegan más, habrá que agregarlos (fuera de alcance).
- **Nombres en español en la API**: se renombrarán en BOLO-4; hacerlo ya mezclaría alcances.
