# Plan BOLO-233: e2e deterministas (reloj fijo y datos de fixtures)

## Objetivo
Que `npm run test:e2e` dé el mismo resultado sea cual sea la fecha del sistema y lo que haya en `data/`. Para eso se fijan «hoy» en el Worker y en el navegador y se sirve un índice de datos sintético. `data/` no se toca.

## Qué hay hoy (investigación)
- **Worker**: `todayInMadrid(now)` (`worker/concerts.js:68`). `route()` (`worker/index.js:564`) ya admite `options.now`, que llega a `cachedConcerts`, `cachedPage` (clave de caché `d=`), `concertsCacheControl`/`storedCacheControl`, `icalFeed`/`buildFeed`, sitemap, vitals y metrics. Pero `export default { fetch(request, env) { return handle(request, env); } }` no lo pasa nunca, así que siempre usa la hora real. En `worker/` no se usa `Date.now`.
- **Datos**: `scripts/build-data-index.mjs` lee siempre `<root>/data` y escribe `worker/data-index.generated.js` (ignorado por git). Corre en `prebuild`, `pretest` y `precheck:worker`. El front no importa el índice (el Worker solo lo usa en `repository.js`).
- **webServer** (`playwright.config.js`): `npm run build && npx wrangler dev --local --port 8787`, con `reuseExistingServer: !CI`. Un `npm run dev` abierto en el 8787 se reutiliza con datos reales.
- **Cliente**: `new Date()`/`Date.now()` en `render.js` (destacado, franja, filas, provenance/stale), `sale-clock.js`, `sale-view.js`, `ticket-block.js`, `ticket-strip.js`, `favorites-view.js` (hoy en Madrid), `format.ts`/`shared/dates.ts` (`todayMadrid`/`todayInMadrid`), `consent.js` (snooze) y el selector de fechas (mes actual, «Este finde»). El service worker (`web/sw/sw.js`) no usa fechas.
- **Specs que dependen del contenido real**:
  - `realTargets` (`e2e/helpers/page.js`), usado en a11y, aria, bottom-nav, security, target-size y sale-ficha.
  - Specs que toman `concerts[0]` o `styles.find(concerts>0)` de la API: ssr-no-js, ssr-islands.
  - Specs que necesitan al menos 2 columnas y varios meses: desktop-layout (le afecta stale, BOLO-232), mobile-poster, native-ui.
  - filter-bar: primera ciudad.
  - date-filter: «Este finde», el primer día con conciertos y el día 15 del mes siguiente.
  - offline: necesita al menos 1 concierto futuro.
- **Relojes ya fijados**, solo en el cliente:
  - sale-row y sale-ficha: `page.clock.install(2026-12-10T08:00Z)`.
  - ticket-strip: `2026-12-08T11:00Z`.
  - Estos specs interceptan `/api/concerts` con fixtures propios, pero el Worker (SSR y slug de la ficha) sigue con datos y hora reales.

## Diseño
- **Instante fijo único**: `FIXED_NOW = "2026-12-10T08:00:00Z"` (jueves, 09:00 en Madrid). Vive en `e2e/fixtures/now.js` y coincide con sale-row y sale-ficha. Lo importan `playwright.config.js` y el fixture de Playwright.
- **Worker**: nuevo módulo puro `worker/test-clock.js` con `fixedNow(env, url)`. Devuelve un `Date` solo si se cumplen las dos condiciones:
  - `env.E2E_NOW` tiene el formato estricto `YYYY-MM-DDTHH:MM:SSZ` y es válido;
  - el host de la petición es `localhost` o `127.0.0.1`.

  En cualquier otro caso devuelve `undefined`. El `fetch` por defecto queda así: `handle(request, env, now ? { now } : {})`. La variable se pasa SOLO con `--var E2E_NOW:<FIXED_NOW>` en el comando de e2e. Nunca se pone en `wrangler.jsonc` ni en CI/deploy. En producción `options` sigue siendo `{}`, así que la caché, el ETag y el Cache-Control no cambian. Además, `worker/index.js` solo exporta funciones y el DO; la constante va en el módulo nuevo.
- **Datos**: `build-data-index.mjs` acepta `--data <dir>` (relativo a la raíz) mediante una función pura exportada `resolveDataDir(argv, root)`. Por defecto sigue siendo `data/`.
  - Nuevo export `dataSource` en el módulo generado (`"data"` o la ruta del fixture), para saber qué índice está montado.
  - Fixtures sintéticos en `e2e/fixtures/data/`: `styles.json`, `bands/*.json`, `venues-coords.json` y `festivals.json`.
  - Las fechas son absolutas, pero están elegidas en relación con `FIXED_NOW`. Como «hoy» está fijo, no hace falta generarlas en tiempo de ejecución.
- **webServer**:
  - Comando: `npm run build && node scripts/build-data-index.mjs --data e2e/fixtures/data && npx wrangler dev --local --port 8788 --var E2E_NOW:${FIXED_NOW}`.
  - Puerto propio (8788) para no reutilizar un `npm run dev` con datos reales.
  - `url` de espera: `/api/styles`.
- **Cliente**: `e2e/helpers/test.js` exporta `test` (que extiende `@playwright/test`) y `expect`.
  - Opción `now: [FIXED_NOW, { option: true }]`.
  - Fixture `page` que hace `page.clock.install({ time: new Date(now) })` antes de `use(page)`. Con `now: null` no lo instala. Tras `install`, el tiempo avanza con normalidad, así que los timers y los toasts siguen funcionando.
  - sale-row y sale-ficha quitan su `install` (usan el por defecto); `fastForward` sigue funcionando.
  - ticket-strip pasa a `test.use({ now: "2026-12-08T11:00:00Z" })`, porque solo depende del cliente.
- **Selectores**: `realTargets` deja de «descubrir» y devuelve slugs conocidos del fixture (`FIXTURE_TARGETS` en `e2e/fixtures/targets.js`). Lo mismo para ssr-no-js y ssr-islands (grupo, estilo y ciudad fijos). Los conteos (`toHaveCount(expected.length)`) se mantienen contra la API, que ya es determinista.

## Contenido mínimo del fixture (hoy = 2026-12-10, Madrid)
- **Estilos**:
  - `punk` (con subestilo `hardcore`) y `rock` con conciertos;
  - `metal` sin conciertos futuros, para que salga «Metal (0)» y siga valiendo el `?estilo=metal` de offline.
- **Ciudades**: 3, con coordenadas en `venues-coords.json`. Una tiene `area` que agrupa 2 municipios. Los nombres son reales de España, pero salas y grupos son inventados (`grupo-alfa`, `grupo-beta`...). Nada de datos personales.
- **Fechas**:
  - 1 concierto pasado (2026-11-20), que no debe salir;
  - 1 hoy (2026-12-10);
  - 2 el fin de semana (12 y 13 de diciembre);
  - 3 más en diciembre;
  - 4 en enero de 2027, uno el día 15 (date-filter);
  - 2 en febrero y 2 en junio de 2027.

  Así hay al menos 3 meses y al menos 3 filas por mes para tener columnas a 1280 px.
- **Venta y estados**:
  - `ticket_url` https + `price` + `checked_on` = 2026-12-08 en la mayoría;
  - 1 sin `ticket_url` con `ticket_note: "not_on_sale_yet"`;
  - 1 `sold_out`;
  - 1 con `sale.on_sale_at` 2026-12-11T10:00 (franja «urgent»);
  - 1 con `checked_on` de hace más de 14 días (stale a propósito: cubre BOLO-232 de forma estable).
- **Festival**: 1 en `festivals.json`, con 1 concierto enlazado.
- **Validez**: todo debe pasar `buildIndex` y las validaciones de `worker/concerts.js` y `worker/festivals.js`, y respetar la regla del slug (`data/README.md`).

## Pasos
1. Crear `e2e/fixtures/now.js` (`FIXED_NOW`, `FIXED_TODAY = "2026-12-10"`) y `e2e/fixtures/targets.js` (slugs de grupo, estilo, concierto y ciudad del fixture).
   - Verificar: `node -e "import('./e2e/fixtures/now.js')"`.
2. Escribir `e2e/fixtures/data/` según la sección anterior.
   - Verificar: `node scripts/build-data-index.mjs --data e2e/fixtures/data` termina sin error, y después `npm run build:data` deja otra vez `data/`.
3. `scripts/build-data-index.mjs`: `resolveDataDir(argv, root)` (`--data <dir>`; error si falta el valor o el directorio no existe) y export `dataSource`.
   - Verificar: tests de vitest (abajo); `npm test` sigue pasando con `data/`.
4. `worker/test-clock.js` (`fixedNow`) y conectarlo en `export default` de `worker/index.js`.
   - Verificar: tests de vitest; `npm run check:worker` sigue bien.
5. `playwright.config.js`: importar `FIXED_NOW`, nuevo comando de webServer y puerto 8788.
6. `e2e/helpers/test.js` con el fixture `now`. Cambiar todos los `e2e/*.spec.js` para que importen `test`/`expect` de ahí. Quitar los `page.clock.install` de sale-row y sale-ficha; ticket-strip con `test.use({ now })`.
7. `e2e/helpers/page.js`: `realTargets` devuelve `FIXTURE_TARGETS` (se puede mantener la firma con `request` ignorado o renombrarla a `targets()`). ssr-no-js y ssr-islands usan los slugs y la ciudad del fixture.
8. Spec canario `e2e/determinism.spec.js`:
   - `page.evaluate(() => Date.now())` está a menos de 1 min de `FIXED_NOW`;
   - `/api/concerts` no trae el concierto pasado del fixture y sí el de hoy;
   - `/api/bands` contiene exactamente los slugs del fixture, lo que confirma que el índice montado es el de fixtures.

   Falla rápido si se reutiliza un servidor con datos reales.
9. Test estático de vitest `tests-js/e2e-determinism.test.js` sobre el texto de `e2e/`:
   - ningún spec importa `test` de `@playwright/test` (solo `helpers/test.js`);
   - no hay `page.clock.install` fuera del helper;
   - no hay `new Date()` ni `Date.now()` sin argumento en specs y helpers;
   - no hay `request.get("/api/...")` usado para elegir slugs (heurística: `concerts[0]`, `styles.find(`);
   - `playwright.config.js` contiene `--data e2e/fixtures/data` y `E2E_NOW`;
   - `wrangler.jsonc` (vars) y `.github/workflows/*.yml` no contienen `E2E_NOW`.
10. Ejecutar `npm run test:e2e` completo y corregir los specs que fallen por el fixture (posibles ajustes: alturas de BOLO-116 en anotaciones, `filter-bar` con 170 px).
11. Viaje en el tiempo (criterio de «hecho»), job opcional `e2e-time-travel` en `ci.yml` (solo `workflow_dispatch`, NO bloquea deploy) en ubuntu. Instala `faketime` (`apt-get install -y faketime`) y ejecuta `faketime -f "+1d" npm run test:e2e`, y lo mismo con `+30d` y `+365d` (matriz). En local, macOS no tiene libfaketime: allí bastan el canario (paso 8) y la regla estática (paso 9).
12. Documentar en `CLAUDE.md` (línea de BOLO-96/e2e) y en `docs/accesibilidad-revision-manual.md` o en un comentario de `playwright.config.js`:
    - los e2e usan `e2e/fixtures/data` y `E2E_NOW`;
    - tras los e2e, `worker/data-index.generated.js` queda con fixtures hasta el siguiente `build`/`test`/`build:data`.

## Tests
- **vitest** `tests-js/test-clock.test.js`:
  - `fixedNow` devuelve el `Date` con `E2E_NOW` válido en `http://localhost:8788/` y en `127.0.0.1`;
  - devuelve `undefined` sin variable, con formato inválido (`2026-12-10`, `foo`, `2026-13-40T00:00:00Z`) y con host de producción (`bolometro.agentes-lab.workers.dev`);
  - `handle(...)` con `{ now }` de `fixedNow` da `/api/concerts` filtrado por ese día (con un repositorio de prueba, como en los tests existentes del Worker);
  - sin `E2E_NOW`, el ETag y el Cache-Control de `/api/concerts` son idénticos a los de `handle(request, env)` con el mismo `now` real inyectado.
- **vitest** en `tests-js/build-data-index.test.js`:
  - `resolveDataDir([], root)` devuelve `root/data`;
  - con `--data e2e/fixtures/data` devuelve esa ruta;
  - `--data` sin valor o con directorio inexistente lanza error;
  - `buildIndex("e2e/fixtures/data")` no lanza error y trae los slugs de `FIXTURE_TARGETS`;
  - `render` incluye `dataSource`;
  - el índice generado en `pretest` tiene `dataSource === "data"`.
- **vitest** `tests-js/e2e-fixtures.test.js`, contenido del fixture frente a `FIXED_TODAY`:
  - hay 1 concierto pasado, 1 hoy, 2 en el fin de semana, al menos 3 meses y al menos 3 filas por mes;
  - el estilo `metal` tiene 0 conciertos futuros;
  - hay un `ticket_note` en el concierto sin `ticket_url`;
  - todas las URLs son https.
- **vitest** `tests-js/e2e-determinism.test.js` (paso 9).
- **e2e**: `e2e/determinism.spec.js` más la suite completa en verde dos veces seguidas. Opcional: job `e2e-time-travel` con +1, +30 y +365 días.
- Python: sin cambios (`python3 -m pytest -q` debe seguir verde; `data/` no cambia).

## Datos reales
No hacen falta. No interviene el `investigador`; todos los datos son sintéticos y viven en `e2e/fixtures/data/`.

## Riesgos y dudas
- **Índice contaminado**: tras `npm run test:e2e`, `worker/data-index.generated.js` contiene fixtures. Un `npx wrangler deploy` manual sin `build` publicaría fixtures. Mitigaciones:
  - CI (`deploy`) y `scripts/publish.sh` siempre hacen `npm run build`, que regenera desde `data/`;
  - el export `dataSource` permite añadir más adelante un guard en `publish.sh` o `check:worker`.

  Alternativa más segura, a valorar por el programador: generar a otro archivo y usar el `alias` de wrangler. No está claro que esbuild acepte alias de rutas relativas; por eso no es el diseño base.
- **Seguridad de `E2E_NOW`**: si alguien la pusiera en `vars` de producción, no tendría efecto porque el host no es localhost. El test estático lo vigila igualmente.
- **Doble `clock.install`**: no se sabe si Playwright admite dos instalaciones en el mismo contexto; por eso se quitan las de los specs. Además, el `page.clock` no alcanza al service worker. Hoy el SW no usa fechas, pero si algún día filtra por fecha habría que revisarlo.
- **Deriva del reloj**: el Worker usa un instante congelado y el cliente avanza desde `FIXED_NOW`. Las suites duran minutos y no cruzan la medianoche de Madrid (09:00), así que no hay desfase de día.
- **Faketime**: libfaketime podría no interceptar a workerd o a Chromium (binarios estáticos, sandbox). Si no funciona, el criterio se apoya en el canario y en la regla estática. Esto queda anotado en el ticket.
- **Huecos que siguen sin verificar**: con fixtures, los e2e dejan de detectar problemas de los datos reales (alturas con textos largos, BOLO-116). Si se quiere esa cobertura, habría que hacer un smoke aparte contra `data/` que no bloquee.
- **Coherencia de fechas**: `FIXED_NOW` (2026-12-10) es anterior a la fecha real actual (2026-12-18). Da igual, porque todo depende de él, pero los fixtures deben revisarse si se cambia `FIXED_NOW`.

## Resultado de la implementación (programador)
- Hecho: pasos 1-10 y 12; paso 11 como job manual `e2e-time-travel` en `ci.yml` (solo `workflow_dispatch`, fuera de `needs` de `deploy`), sin ejecutar todavía.
- `playwright.config.js`: puerto 8788, `reuseExistingServer: false` (si el puerto está ocupado Playwright falla en vez de reutilizar un servidor con otros datos) y `globalTeardown` (`e2e/global-teardown.js`) que regenera `worker/data-index.generated.js` desde `data/` al terminar.
- Índice marcado con `export const dataSource` (`"data"` o `"e2e/fixtures/data"`); `build`, `test` y `check:worker` lo regeneran siempre desde `data/` (pre-scripts). Un test de vitest comprueba que el índice de `pretest` es `"data"`.
- Doble `page.clock.install` en Playwright 1.65.2 (comprobado con un script aparte): no lanza error, gana la última instalación (antes y después de `goto`) y `fastForward` sigue disparando timers. Aun así los specs ya no instalan su propio reloj: usan `test.use({ now })`.
- Hallazgo con los fixtures: el chip de estilo deshabilitado («Metal 0») tenía `aria-label` «Metal, sin conciertos» (axe `label-content-name-mismatch`, serious; con `data/` no salía porque todos los estilos tenían conciertos). Arreglado en `web/src/filter-bar.js`: «Metal 0, sin conciertos».
- `aria.spec.js`: el enlace de la cabecera es ahora exactamente «Entradas 1 venta esta semana» (el contador es determinista con el fixture).
- Python: `tests/test_e2e_fixtures.py` valida el fixture con los mismos validadores que `data/`.

## Lo que queda
- Viaje en el tiempo real (faketime) sin ejecutar: macOS no tiene libfaketime y no se ha instalado. Sustituto verificado: `tests-js/test-clock.test.js` mueve el `Date` del proceso +1, +30 y +365 días y el Worker (con `E2E_NOW` en localhost) da el mismo estado, ETag, Cache-Control y cuerpo en `/api/concerts`, `/api/styles`, `/api/bands`, `/sitemap.xml`, `/` y `/en`; el navegador no depende de la hora del sistema porque `page.clock.install` fija `Date`. Falta lanzar el job `e2e-time-travel` (no está claro que libfaketime alcance a workerd o a Chromium).
- Índice contaminado: si se interrumpe Playwright con fuerza (sin teardown) el índice queda con fixtures hasta el siguiente `build`/`test`/`build:data`. No hay guard en `publish.sh` con `dataSource` (siempre hace `npm run build` antes de desplegar).
- No ejecutar `npm test`/`npm run build` a la vez que los e2e: regeneran el índice y `wrangler dev` recargaría con `data/` (el canario lo detectaría solo si se ejecuta después).
- `page.clock` no alcanza al service worker (hoy no usa fechas).
- Con fixtures, los e2e ya no ven los textos largos de `data/` (alturas de BOLO-116); si se quiere esa cobertura, un smoke aparte contra `data/` que no bloquee.
- `mobile-poster.spec.js` sigue sobrescribiendo `notas/capturas/bolo-108-375.png` en cada ejecución (ahora con datos de fixture).
