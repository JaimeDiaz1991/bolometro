# Plan BOLO-48: QA de favoritos, plan de pruebas y tests end-to-end

## Objetivo
Cubrir los flujos de favoritos con tests de integración vitest + happy-dom (que corren en CI con `npm test`) y documentar en `docs/plan-pruebas-favoritos.md` lo no automatizable como checklist manual. Sin Playwright ni navegadores.

## Estado actual (leído)
- `favorites.js`: store inyectable (`storage`, `target`), tolerante a datos corruptos, `MAX_FAVORITES=200`, `status()` "error" si falla el storage, `prune(known)` (lista vacía = desconocido), evento `storage` entre pestañas.
- `favorite-button.js`: `renderFavoriteButton`, repinta con `favorites.subscribe`, toast con «Deshacer», `showError` si `!result.ok`, distingue cupo lleno.
- `favorites-view.js`: `paintFavorites` (vacío con sugerencias, lista con próximo concierto, nombre cae al slug si `bands` es null).
- `app.js`: `renderFavoritesRoute` hace prune con `/api/bands`, repinta al cambiar el store y tolera fallos de API (`.catch`). El filtro `?fav=1` vive en `filters.js` / `render.js`.
- Ya existen `favorites.test.js`, `favorite-button.test.js`, `favorites-view.test.js`, `toast.test.js`, `analytics.test.js`, `navigation-flow.test.js` (patrón: `renderRoute` + `startRouter` + API falsa). Los nuevos tests deben ser de flujo (varias piezas juntas), no repetir los unitarios.
- `package.json` solo tiene happy-dom, vite, vitest y wrangler. CI: `npm ci` + `npm test`. Un `npm install` nuevo solo vale si actualiza `package-lock.json` y pasa `npm ci`.

## Pasos (cada uno verificable)
1. Helper `tests-js/helpers/favorites-e2e.js`: monta la app (`renderRoute` + `startRouter`) en happy-dom con una API falsa configurable (bands, concerts, fallos) y un storage falso en memoria (con modos: lleno, bloqueado, corrupto). Un helper bajo `tests-js/` no debe ser recogido como test (comprobar el `include` de vitest).
2. `tests-js/favorites-e2e.test.js`, flujos:
   - Añadir y quitar desde la ficha (`/bands/:slug`, source `band`), desde la tarjeta de concierto (`concert`) y desde la búsqueda/directorio (`directory`). Comprobar `aria-pressed`, `aria-label`, glifo ♥/♡, toast y `localStorage`.
   - Deshacer tras añadir y tras quitar (clic en `.toast-action`); el toast desaparece y el estado vuelve.
   - Un mismo grupo en varios sitios: todos los corazones se sincronizan.
   - Pantalla `/favorites`: vacío con sugerencias, lista con próximo concierto, quitar desde ahí repinta y mueve el foco al encabezado o al vacío.
   - Filtro «Solo favoritos» (`?fav=1`): filtra, se conserva en la URL, vacío con `noConcertsFavorites`, y se combina con otros filtros.
   - Persistencia: crear un store nuevo sobre el mismo storage (simula recarga/reabrir) y repintar la ruta; los favoritos siguen.
   - Pestañas: disparar `StorageEvent` (`key=KEY` y `key=null`) en `window`; botones, `/favorites` y contador se actualizan. Ignorar otras claves.
3. `tests-js/favorites-edge.test.js`, casos límite:
   - Modo privado / `localStorage` que lanza en `getItem`, `setItem` o al acceder a la propiedad: el store sigue en memoria, `status()==="error"`, aviso `role=alert` en `/favorites`, toast de error, botón con `fav-error` y sin excepciones.
   - Almacenamiento lleno (`QuotaExceededError`): el alta se hace en memoria, devuelve `ok:false` y muestra el error. Después, si el storage se recupera, el siguiente guardado vuelve a `ok`.
   - Cupo de 200: el mensaje es `favoritesLimit` y no el de fallo de guardado.
   - Datos corruptos: JSON roto, `v` distinto de 1, `slugs` no array, slugs con mayúsculas o no strings, duplicados, más de 200, `null`. Resultado: lista limpia y sin romper la app. Comprobar que se sobrescribe bien en el siguiente guardado.
   - Grupo eliminado: favorito inexistente en `/api/bands` se purga (prune); con `/api/bands` vacío o fallido no se purga nada; en `/favorites` un slug sin datos se muestra con el slug como nombre.
   - Sin red / API falla: `fetchBands` y `fetchConcerts` rechazan o devuelven 500. `/favorites` se pinta igualmente (nombres = slug, sin «próximo concierto»), los corazones siguen funcionando y no hay excepciones sin capturar. Comprobar el aviso de error de la agenda al fallar `fetchConcerts`.
4. `tests-js/favorites-a11y.test.js`:
   - Estructural sin dependencias: cada `button.fav` tiene `type=button`, `aria-pressed`, `aria-label` con el nombre del grupo, glifo `aria-hidden`; el toast tiene `role=status` (y `alert` en error) y `aria-atomic`; `/favorites` tiene un solo `h1`, `h2` en orden, `ul/li` y `aria-live` en el contador; el foco se gestiona tras quitar. Los nombres accesibles son únicos por grupo. Ningún `innerHTML` con datos (ya cubierto por tests existentes; no duplicar).
   - axe-core: intentar `npm install -D axe-core` con versión exacta (el repo fija versiones). Si instala y `npm ci` pasa, ejecutar `axe.run` sobre `/`, una ficha y `/favorites` (con y sin favoritos) en happy-dom, desactivando solo la regla `color-contrast` (happy-dom no calcula estilos; el contraste ya lo cubre `theme-contrast.test.js`) y `region` si estorba. Si no instala o falla en happy-dom, omitir axe, dejarlo anotado en `notas/resultado.md` y pasar a checklist manual (axe DevTools / Lighthouse).
5. Revisión de bugs: si algún test revela un fallo real en `web/src/`, el programador lo corrige con el mínimo cambio y lo registra en `notas/resultado.md` con severidad. No debe quedar ninguno crítico o alto abierto. Los medios o bajos se documentan en el plan de pruebas.
6. `docs/plan-pruebas-favoritos.md` (español): alcance, matriz de cobertura (requisito del ticket -> test automático o apartado manual), cómo ejecutar, y checklist manual con casillas para:
   - Safari escritorio/iOS: ITP (borrado de datos tras 7 días sin interacción, aplicable a almacenamiento de script; verificar que el aviso de `favoritesStorageNote` es correcto), navegación privada (en Safari moderno `setItem` funciona pero se borra al cerrar), Intelligent Tracking Prevention con la app en un iframe o PWA, y comportamiento al añadir a la pantalla de inicio.
   - Chrome, Firefox, Edge: persistencia tras reabrir, modo incógnito, cuota llena (rellenar localStorage desde la consola), borrar datos del sitio, dos pestañas abiertas.
   - Móvil real (iOS y Android) y escritorio: tamaño del objetivo táctil (>=44px), el toast no tapa controles, teclado, orientación, zoom 200%, `prefers-reduced-motion` (animación `fav-pop`).
   - Lector de pantalla: VoiceOver (macOS e iOS), NVDA y TalkBack. Anunciar «añadido/quitado», estado pulsado, deshacer alcanzable por teclado, toast con pausa en foco, lista de favoritos y foco tras quitar.
   - Axe DevTools y Lighthouse accesibilidad manuales si el axe automático no entró.
   - Registro de resultados (fecha, navegador, resultado, incidencia) para rellenar por una persona.
7. Enlazar en `CLAUDE.md` (sección Estructura, una línea) el plan de pruebas y los nuevos tests. No cambiar `VERSION`.
8. Ejecutar `python3 -m pytest -q`, `npm test`, `npm run build`. Los tests nuevos no usan timers reales largos (usar `vi.useFakeTimers()` para el toast de 5 s y el de error de 10 s) para no ser inestables.

## Tests que lo demuestran
Los tres ficheros nuevos (`favorites-e2e`, `favorites-edge`, `favorites-a11y`) en verde con `npm test`, repetidos varias veces sin fallos intermitentes, y la CI existente (`npm ci` + `npm test` + build + dry-run) sin cambios de workflow.

## Datos reales de internet
No hacen falta. El investigador no interviene. Si se añade axe-core, es solo una devDependency desde npm.

## Riesgos y dudas abiertas
- happy-dom no calcula layout ni estilos reales (contraste, tamaño táctil, foco visible) ni emula ITP o Safari: todo eso va a la checklist manual. «Safari incl. ITP» y «lector de pantalla» no se pueden dar por validados por un agente.
- axe-core en happy-dom puede dar falsos positivos o negativos y puede no ser compatible con la versión 21. Mitigación: probarlo primero en un spike corto; si falla, no se añade.
- Añadir una dependencia exige actualizar `package-lock.json` y que `npm ci` pase; si la red falla en el entorno autónomo, se omite.
- Posible mismatch: `favorites.test.js` y `favorite-button.test.js` ya cubren varios casos límite; los nuevos deben ser de integración y evitar duplicados.
- El estado de módulo (`noteShown` en `favorite-button.js`, singleton `favorites`) puede filtrarse entre tests: usar `vi.resetModules()` y `vi.stubGlobal("localStorage", ...)` o importar de forma dinámica.
- Safari ITP: la regla de 7 días puede perder los favoritos de usuarios poco recurrentes. Es una limitación conocida y debe constar en la checklist y, si procede, en `favoritos-decisiones.md`; no es un bug a corregir en este ticket.
- El criterio «sin bugs críticos/altos abiertos» se medirá con el registro de `notas/resultado.md`, no se puede garantizar solo con tests automáticos.
