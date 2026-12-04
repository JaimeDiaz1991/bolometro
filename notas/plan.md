# Plan BOLO-78: fuente y fecha de comprobación en cada concierto

## Objetivo
Mostrar en la tarjeta (y ficha) de concierto «Comprobado el 3 dic · Fuente: laganzua.net (agregador)» con la fuente enlazada, avisar si el dato es antiguo y distinguir fuente directa de agregador, solo en el front.

## Estado actual (hallazgos)
- La API ya expone por concierto `source` (https o null) y `checked_on` (`worker/concerts.js` l.153-154) y `price.source`/`price.checked_on`. No hace falta tocar el Worker ni `docs/openapi.yaml`.
- `web/src/view.js` (`toViewModel`) NO copia `c.source` al view model; sí calcula `updatedOn` (último `history[0].on` o `checked_on`) y `staleness` (`STALE_AFTER_DAYS = 14` en `web/src/staleness.js`).
- `render.js` `concertItem` ya pinta `.data-age` («Comprobado hace N semanas», solo si >14 días) y `.updated-on` («Actualizado el …»). Falta: fuente enlazada, fecha de comprobación explícita y tipo de fuente.
- Fuentes reales en `data/bands/*.json`: laganzua.net (la mayoría), conciertos.club, dodmagazine.es (agregadores/medios); itacaband.com, roigarena.com, salarazzmatazz.com, atlantidachamberorchestra.com, manueldefalla.org (web de grupo/sala/organizador); ticketeras woutick, universe, feverup, taquilla, koobit, enterticket, hfmncrew, ticketvip.

## Decisiones
- Umbral N: 14 días, se reutiliza `STALE_AFTER_DAYS` (no se crea otro). Con >14 días la línea lleva clase `stale` y texto de aviso (ya existe `.data-age`); no se duplica: se integra en la nueva línea.
- Criterio agregador vs oficial: nuevo módulo puro `web/src/source-kind.js` con `sourceKind(sourceUrl, ticketUrl)` -> `"aggregator" | "official"`.
  - `aggregator` si el host (sin `www.`) o un sufijo está en la lista explícita `AGGREGATOR_HOSTS = ["laganzua.net", "conciertos.club", "dodmagazine.es", "songkick.com", "bandsintown.com", "setlist.fm"]`.
  - `official` en el resto (web del grupo, sala, promotor o ticketera), y siempre si el host coincide con el de `ticket_url`.
  - Host se obtiene con `new URL()` en try/catch; URL inválida -> sin fuente (no se pinta).
  - Para no sobreafirmar, la etiqueta dice «Fuente directa»/«Direct source» en vez de «oficial», y el agregador «Agregador»/«Aggregator». Lista fácil de ampliar; documentar en `data/README.md`.
- Presentación: línea discreta bajo la tarjeta (`<p class="provenance">` o `span`, `font-size 0.8125rem`, `--text-muted`, igual que `.updated-on`). Sustituye a `.updated-on` y `.data-age` en una sola línea para no añadir altura (BOLO-67 compactó la tarjeta). Se mantiene `.updated-on` solo si hay `history` (último cambio) y no hay `checked_on`... simplificar: la línea nueva usa `checked_on`; `updatedOn` por historial se conserva como está si hay historial.
- Sin `source`: se muestra solo «Comprobado el …». Sin `checked_on`: no se muestra la línea de comprobación (la fuente sola sí).
- Precio: su `source`/`checked_on` NO se muestran en la tarjeta (ya hay regla de caducidad a 14 días y «Precio por confirmar»); queda fuera de alcance. Se menciona en la ficha solo si es trivial (opcional, no obligatorio).

## Pasos
1. `web/src/source-kind.js`: `sourceKind`, `sourceHost` (puros, sin DOM). Test `tests-js/source-kind.test.js`: laganzua con y sin `www.`, subdominio de agregador, ticketera, host igual al de `ticket_url`, URL inválida/`null`/http no https -> null, `javascript:` rechazado.
2. `web/src/view.js`: añadir al view model `source` (solo si `isHttps`), `sourceHost`, `sourceKind`, `checkedOn`, `checkedOnText` (`formatDate`, sin año si el formato existente lo permite; si no, el actual). Test en el de view existente.
3. `web/src/render.js` `concertItem`: sustituir el bloque `.data-age`/`.updated-on` por `provenanceLine(c)`:
   `<span class="provenance [stale]">` con texto `t("checkedOn",{date})`, separador « · » y, si hay fuente, `t("sourceLabel")` + `externalLink(c.source, c.sourceHost)` (rel noopener noreferrer, target _blank) + ` (` `t("sourceAggregator"|"sourceDirect")` `)`. Aviso: si `c.staleness`, añadir `t(staleKey)` (clave existente) tras la fecha. Todo con `el()`/textContent, nada de innerHTML.
   Mantener `.updated-on` cuando exista `history` para no romper BOLO-75 (o fusionarlo; decidir al implementar, y ajustar tests render.test.js l.474-493 y l.621-624).
4. Accesibilidad: el enlace con nombre accesible que empieza por el texto visible (WCAG 2.5.3): texto visible = host; `aria-label` solo si hace falta, p. ej. «laganzua.net, fuente de {{band}} en {{city}} el {{date}}» empezando por el host; nueva clave `sourceLinkFor`. Que el aviso de antigüedad no dependa solo del color (lleva texto). Contraste de `.provenance.stale` con `--text-muted`/`--text` en claro y oscuro (comprobar con axe en `e2e/`). Sin `role`, sin live region.
5. `web/src/styles.css`: `.provenance { display:block; font-size:.8125rem; color:var(--text-muted) }`, `.provenance.stale { color:var(--text) }` con subrayado de texto del aviso opcional; eliminar reglas que queden sin uso.
6. Ficha `/conciertos/:slug`: reutiliza `concertItem` (`renderConcertCard`), así que hereda la línea; sin cambios extra.
7. i18n (en `es.json` y `en.json`; el test `tests-js/i18n.test.js` exige paridad):
   - `checkedOn`: ES «Comprobado el {{date}}» / EN «Checked on {{date}}»
   - `sourceLabel`: ES «Fuente:» / EN «Source:»
   - `sourceAggregator`: ES «agregador» / EN «aggregator»
   - `sourceDirect`: ES «fuente directa» / EN «direct source»
   - `sourceLinkFor`: ES «{{host}}, fuente del concierto de {{band}} en {{city}} el {{date}}» / EN «{{host}}, source for {{band}} in {{city}} on {{date}}»
   - Reutilizar `staleDays/Weeks/Months` (ya existen en ambos) para el aviso.
8. Docs: `CLAUDE.md` (una línea BOLO-78 en Estructura), `data/README.md` (criterio de agregador y dónde editar `AGGREGATOR_HOSTS`).

## Tests que lo demuestran
- `tests-js/source-kind.test.js` (nuevo), caso por caso del paso 1.
- `tests-js/render.test.js`: línea con fecha y enlace a la fuente (`href`, `rel`, `target`, texto = host); etiqueta agregador vs fuente directa; aviso con >14 días y sin aviso a 14; sin `source` solo fecha; sin `checked_on` solo fuente; EN y ES; XSS: `source` con `"><img onerror>` no crea nodos (es https inválido o va como texto); ficha de concierto lo muestra.
- `tests-js/view.test.js` (o el que cubra `toViewModel`): campos nuevos.
- `tests-js/i18n.test.js`: paridad de claves.
- `tests-js/favorites-a11y.test.js`/axe en happy-dom no regresa; opcional en `e2e/` (axe claro/oscuro, móvil 375 px: la tarjeta no crece más de ~1 línea).
- Comandos: `npm test`, `python3 -m pytest -q` (no deben cambiar), `npm run build`.

## Datos reales
No hacen falta; no interviene el `investigador`. Los datos ya están en `data/bands/*.json`.

## Riesgos / dudas
- «Oficial» es una clasificación editorial: lista de agregadores explícita y etiqueta «fuente directa» para no afirmar más de lo sabido; dodmagazine.es es un medio (se trata como agregador). Confirmar con el usuario si quiere otra etiqueta.
- Hay conciertos con `source` de agregador pero con `ticket_url` de ticketera: la línea habla del dato del concierto, no de la compra.
- Altura de la tarjeta en 375 px (BOLO-67): una sola línea que pueda envolver; fusionar con «Actualizado el» para no sumar líneas.
- Las fuentes de precio quedan fuera: si se quiere, ticket aparte.
- Sin cambios de API: si luego se quiere `source` por precio en la UI, ya está en `/api/concerts`.
