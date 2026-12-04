# Plan BOLO-61: Ampliar el catálogo de grupos

Objetivo: que el usuario no pueda elegir un estilo que devuelva «Ningún concierto» (o se le avise antes), y llenar los estilos vacíos con grupos reales.

Estado: 4 grupos, 28 conciertos. Estilos sin conciertos: metal, indie, folk, hip-hop, electronica, jazz, blues, funk, flamenco. Hoy es 2026-12-04.
Nota: punk, rock, ska, reggae, latin y cumbia ya tienen grupos. El filtro cuenta descendientes, así que «rock» cuenta lo de punk.

## Parte A: código mínimo y robusto (programador)

Decisión: el Worker calcula `concerts` (nº de conciertos futuros, incluidos los descendientes) por estilo en `/api/styles`. El front deshabilita y marca con contador los estilos con 0. No se oculta ninguno, porque el catálogo es estable y así se ve qué hay.

1. `worker/index.js`, ruta `/api/styles` (línea ~258): devolver cada estilo con `concerts: <int>`.
   - Usar `repository.listConcerts({ style: slug, today })` (ya incluye descendientes y «hoy» en Europe/Madrid), o calcular en una pasada.
   - No tocar `repository.listStyles()`: lo usan sitemap y SEO, y no depende de «hoy».
   - Mantener ETag, s-maxage y `stale-while-revalidate` como están.
2. `web/src/render.js`, `renderFilters` / `selectField` (línea ~221-227): hoy se pasan solo los slugs. Pasar también `concerts` por estilo.
   - Etiqueta `Metal (0)` y `disabled` si el contador es 0. En los demás, `Rock (12)`.
   - El valor «Todos los estilos» siempre activo.
   - Si el slug actual de `?estilo=` tiene 0, mantenerlo seleccionable para no romper enlaces antiguos. En `app.js` ~329 ya se ignoran los desconocidos.
   - Si `concerts` no viene (API antigua o fallo), no deshabilitar nada: degradación segura.
3. `web/src/locales/{es,en}.json`: clave para el texto accesible, p. ej. `styleNoConcerts` («sin conciertos»). Usar `aria-label` o texto en la opción.
4. `docs/openapi.yaml`: añadir `concerts` (integer, >= 0) al esquema de estilo de `/api/styles`.
5. `CLAUDE.md` / `data/README.md`: una línea sobre el campo nuevo.
6. Páginas `/styles/:slug` sin conciertos: ya usan `noConcertsStyleOnly`. No cambian. Los enlaces a estilos vacíos en el directorio de estilos se dejan tal cual.

Tests (vitest):
- `tests-js/worker-api.test.js`: `/api/styles` incluye `concerts`; un estilo sin conciertos da 0; un padre suma los hijos; el contador no incluye conciertos pasados (fijar `today`).
- `tests-js/worker-cache.test.js`: el ETag sigue funcionando y cambia al cambiar los datos.
- `tests-js/filters-render.test.js` (o nuevo `style-filter-counts.test.js`):
  - opción con 0 `disabled` y con `(0)`; las demás con su contador;
  - el estilo activo con 0 por URL sigue visible;
  - sin `concerts` no hay nada deshabilitado.
- `tests-js/app-routes.test.js` y `tests-js/api.test.js`: ajustar los mocks de `fetchStyles`.
- Test de datos (pytest `tests/test_concerts.py` o JS con los datos reales): tras la parte B, todo estilo con `concerts` 0 queda deshabilitado en el filtro. Opcional como guarda: cada estilo con objetivo tiene >= 1 concierto futuro.

## Parte B: alta de grupos (investigador, flujo BOLO-32)

Objetivo: >= 2 grupos por estilo visible, con >= 1 concierto futuro cada uno. Mínimo aceptable: 1 grupo por estilo vacío (9 estilos). Un mismo grupo puede cubrir un estilo secundario, así que 6-10 grupos bastan.

Estilos objetivo (en este orden): metal, indie, folk, hip-hop, electronica, jazz, blues, funk, flamenco.

Reglas (`docs/plantilla-alta-grupo.md`, `data/README.md`):
- Grupos con gira en España a partir de 2026-12-05. Preferir artistas con agenda clara en su web oficial.
- Cada concierto futuro con 2 fuentes de hosts distintos entre `source`, `ticket_url` y `confirmed_by` (p. ej. web oficial + ticketera o Songkick). Lo valida pytest.
- Solo estilos de `data/styles.json`. Si falta alguno, proponerlo en `notas/investigacion.md`, no inventarlo.
- Control de homónimo: ciudad, discográfica y años; descartados registrados en `notas/investigacion.md`.
- Slug en kebab-case = nombre del archivo `data/bands/<slug>.json`. `checked_on` = fecha real de comprobación.
- Precio solo si la página de venta lo muestra. Sin datos personales ni correos. URLs `https://`.
- Si un grupo no tiene 2 fuentes para ningún concierto futuro, se descarta y se registra. No se inventan datos.
- Actualizar `updated_on` de cada grupo. `styles.json` solo se toca si hace falta.

Salida: `data/bands/*.json` nuevos, `notas/investigacion.md` (fuentes, homónimos descartados, estilos aún sin cobertura).

## Verificación

- `python3 -m pytest -q` en verde.
- `npm test` en verde; `npm run build:data` regenera el índice solo.
- Manual: en la portada, ningún estilo seleccionable da 0 resultados. Los que aún no tengan grupos aparecen deshabilitados con `(0)`.

## Riesgos y dudas

- Conseguir 2 fuentes de hosts distintos por concierto es lo más difícil (estilos de nicho como jazz o blues). Por eso A debe ir aunque B quede incompleta.
- El contador depende de «hoy», y la caché de `/api/styles` (`s-maxage`) puede mostrar un contador desfasado unas horas. Se acepta. Se puede reducir bajando el `s-maxage` de esa ruta.
- Cambio de contrato de la API: es aditivo (campo nuevo), compatible hacia atrás.
- Alternativa solo cliente, sin tocar la API: contar con `bandsWithStyle` más `allConcerts`. Se descarta porque duplica la lógica de descendientes y de «hoy».
