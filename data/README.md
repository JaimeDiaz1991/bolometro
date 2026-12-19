# Datos

Aquí viven los datos que recopila el agente `investigador` (JSON versionado en git):

- `styles.json`: catálogo cerrado de estilos musicales.
- `bands/<slug>.json`: un fichero por grupo (el `slug` debe coincidir con el nombre del archivo).

Las claves van en inglés (snake_case); `python3 -m pytest -q` rechaza cualquier otra.

## Estilos (`styles.json`)

```json
{ "updated_on": "2026-12-03", "styles": [
  { "slug": "rock", "name": { "es": "Rock", "en": "Rock" } },
  { "slug": "punk", "name": { "es": "Punk", "en": "Punk" }, "parent": "rock" }
] }
```

- `slug` en kebab-case (`^[a-z0-9]+(-[a-z0-9]+)*$`) y único; `name` con `es` y `en` no vacíos.
- `parent` (opcional): slug de otro estilo del catálogo; no puede ser el propio ni formar ciclos.
- Jerarquía simple: `punk`, `metal` e `indie` cuelgan de `rock`; `cumbia` de `latin`; el resto son raíces. Es ampliable.
- `/api/styles` calcula `concerts` por estilo (no se guarda en el JSON): conciertos futuros incluidos los subestilos; el filtro de la agenda deshabilita los que valen 0.

## Grupos (`bands/<slug>.json`)

```json
{
  "slug": "itaca-band",
  "name": "Itaca Band",
  "styles": { "primary": "reggae", "secondary": ["ska", "cumbia"] },
  "updated_on": "2026-12-02",
  "sources": ["https://itacaband.com/conciertos/"],
  "concerts": [
    {
      "date": "2027-03-13",
      "time": "21:00",
      "doors": "20:00",
      "city": "Zaragoza",
      "venue": "Sala López",
      "ticket_url": "https://woutick.com/es/entradas/itaca-en-zaragoza-sala-lopez",
      "source": "https://itacaband.com/event/itaca-band-en-zaragoza-sala-lopez/",
      "checked_on": "2026-12-02"
    }
  ]
}
```

- Raíz, obligatorios: `slug`, `name` (texto no vacío), `styles` (`primary` existente en el catálogo y `secondary`, lista opcional
  sin duplicados, existentes y sin repetir el principal), `updated_on` (AAAA-MM-DD), `sources` (lista de URLs `https://`) y `concerts`.
- Perfil del grupo (BOLO-71), opcional: `social` solo admite las claves `spotify` (open.spotify.com), `youtube` (youtube.com, youtu.be), `instagram`, `bandcamp` (bandcamp.com y subdominios), `x` y `facebook`, con URL `https://` cuyo host pertenezca al servicio (Bandcamp con dominio propio va en `website`). `bio` = `{"es": "...", "en": "..."}`, al menos un idioma, máx. 200 caracteres, sin `<`/`>`; si falta el idioma de la página no se muestra. Solo se rellenan con datos verificados en la web oficial del grupo y la bio se redacta, no se copia. No hay foto (la CSP no admite imágenes externas ni hay licencia) ni embed de Spotify; el front pinta un avatar con iniciales.
- Raíz, opcionales: `website` (URL `https://`), `social` (objeto nombre corto a URL `https://`, p. ej. `instagram`) y `description` (texto).
  Solo se rellenan con datos leídos en una fuente; sin datos personales ni correos.
- El Worker lee estos ficheros a través de `worker/data-index.generated.js` (`npm run build:data`); un grupo nuevo aparece en `/api/bands`, `/api/concerts`, el sitemap y la web sin tocar código.
- Concierto: `date` (AAAA-MM-DD), `time` (HH:MM o `null`), `doors` (HH:MM o `null`, opcional), `city`, `venue`, `ticket_url` (o `null`), `source`
  (URL de donde sale el dato) y `checked_on` (AAAA-MM-DD, fecha en que se comprobó).

- `status` (opcional): estado del concierto. Valores cerrados:
  - `confirmed`: confirmado tras una duda (rumor, aplazamiento previo...). Etiqueta «Confirmado».
  - `sold_out`: agotado (la web muestra el enlace de entradas como secundario).
  - `cancelled` y `postponed`: cancelado / aplazado (sin botón de entradas, sin calendario ni cómo llegar).
  - `venue_changed`: cambio de sala (BOLO-75). Va con `previous_venue`; mantiene el botón «Entradas».
  - `free`: gratis.
  Ausente, `null` o `""` significa sin estado (normal). Cualquier otro valor lo rechaza `python3 -m pytest -q`.
  La API lo expone siempre (`null` si no hay) y la web muestra una etiqueta de texto.
  Los estados y su lista deben coincidir en `src/concerts.py` y `worker/concerts.js` (hay un test de paridad).
- `previous_venue` (opcional, BOLO-75): sala anterior, texto plano de 1 a 100 caracteres, sin paréntesis ni HTML (mismo criterio que `venue`),
  distinta de `venue`. Solo es válida con `status: "venue_changed"`; con cualquier otro estado es un error. La web la muestra como «Antes: …».
  Ojo: cambiar `venue` cambia el slug y la URL de la ficha `/conciertos/<slug>`; no hay redirección (la URL antigua da 404).
- `history` (opcional, BOLO-75): historial de cambios del concierto, de más reciente a más antiguo, máximo 10 entradas:
  `{"on": "AAAA-MM-DD", "change": "status|date|venue|time|ticket_url|on_sale|presale|channel", "from": texto|null, "to": texto|null}`.
  `from`/`to` son texto plano de hasta 100 caracteres sin `<` ni `>` (en `ticket_url` se guarda sin `https://` y recortado). La API lo expone
  siempre como lista (`[]` si no hay); la tarjeta muestra «Actualizado el …» (último cambio, o `checked_on`) y la ficha, la lista completa.
  Se rellena con `python3 -m src.changes` (abajo); no se edita a mano salvo para corregir.

- `sale` (opcional, BOLO-144): datos de venta. Objeto con `on_sale_at` (`AAAA-MM-DDTHH:MM`, hora de Madrid, o `null`; antes del concierto),
  `limit_per_person` (entero 1-20 o `null`), `price_may_vary` (bool o `null`), `presales` (0-6), `channels` (0-6), `resale` (opcional, solo reventa oficial)
  y `source` (https) y `checked_on` (fecha), ambos obligatorios si hay `sale`.
  - Preventa: `name`, `kind` (`artist|fan_club|promoter|venue|bank|ticketer|other`), `starts_at` (antes del concierto), `ends_at` (opcional, posterior a `starts_at`),
    `code_required` (bool o `null`), `limit_per_person`, `url`, y `registration_url` + `registration_ends_at` (van juntos o ninguno; la inscripción termina antes de `starts_at`).
  - Canal: `kind` (`ticketer|venue_web|box_office|promoter|other`), `name`, `url` (https o `null`, obligatoria la clave) y `note` opcional (texto plano, máx. 100).
  - Las URLs son https sin enlaces de afiliado ni `utm_*` (misma limpieza que `unwrap_affiliate`); los textos no llevan `<` ni `>`.
  - Con `on_sale_at` futuro y sin `ticket_url`, `ticket_note` debe ser `not_on_sale_yet` (lo comprueba `check_ticket_notes`, depende del día).
  - Con `status` `cancelled` o `postponed` la API ignora `sale` (`null`). La API lo expone en camelCase (`onSaleAt`, `presales[].startsAt`, `checkedOn`...), `null` si no hay.
  - JSON-LD: una `Offer` por canal con `url`; si la venta es futura, `availability` PreOrder y `validFrom` con la zona de Madrid.
  - Qué consume la UI (BOLO-148): la fila y la ficha leen `sale` solo a través de `saleState`. La ficha `/conciertos/:slug` pinta: `on_sale_at`, `presales[]` (`name`, `kind`, `starts_at`, `ends_at`, `url`, `registration_*`, `limit_per_person`) en el calendario de venta; `limit_per_person` y `price_may_vary` junto a la acción (`saleState` toma el límite de la preventa abierta o de la inscripción abierta, de la siguiente fase si aún no abrió, y `sale.limit_per_person` es el límite general (venta general y estados sin fase; en la lista de pasos es el de la venta general); con varias preventas abiertas a la vez manda la primera de la lista); `channels[]` (`kind`, `name`, `url`, `note`) en «Dónde comprar (oficial)» (los `url` no https o que coincidan con un enlace roto se descartan; un canal sin `url` se muestra como texto con su `note`, p. ej. el horario de la taquilla); `resale` (solo oficial) en «Si se agota»; `checked_on` en «Comprobado el…». El calendario se repinta solo en los cambios de estado (reloj único `sale-clock`; la firma incluye los pasos). Sin `channels`, solo `ticket_url` se muestra en una línea con su dominio.
  Ningún grupo lo rellena todavía.
- `announced_on` (opcional, BOLO-144): `AAAA-MM-DD`, día en que se vio anunciado el concierto. `python3 -m src.changes --apply` lo rellena en los conciertos añadidos
  (sin pisar uno existente). La API lo expone como `announcedOn` (`null` si no hay). Para el pasado no hay script: pendiente.

- `src.changes` (BOLO-75): compara la versión actual de `data/bands/` con una anterior y detecta cambios de estado, fecha, sala, hora, enlace, `on_sale`, preventas y canales (por nombre)
  de entradas, y altas y bajas. `python3 -m src.changes --base <ref-git|directorio> [--today AAAA-MM-DD]` solo imprime el informe;
  con `--apply` añade las entradas a `history` (fecha = hoy, sin duplicar, máximo 10; es idempotente). Empareja por (ciudad, fecha) y,
  si cambia la fecha, por ciudad y sala; los casos dudosos salen como `[ambiguous, NOT applied]` y se resuelven a mano. No se ejecuta en CI.
  Ejemplo tras una pasada del investigador: `python3 -m src.changes --base HEAD --apply`.

- `price` (opcional): precio de las entradas. Ausente, `null` o `""` = desconocido (la web muestra «Precio por confirmar»).
  Objeto con `min` (número >= 0, euros, obligatorio), `max` (número >= `min` o `null`/ausente: `max` ausente se muestra como
  «desde», `max` igual a `min` como precio único), `currency` (solo `"EUR"`), `fees_included` (`true`, `false` o `null` si la
  fuente no lo dice), `door_min` (precio en taquilla si la fuente lo distingue, o `null`), `fees` (opcional: importe en euros de los gastos de gestión cuando `fees_included` es `false` y la ticketera lo da; `null`/ausente = importe desconocido), `source` (URL `https://` donde se
  leyó el precio; si solo lo da un agregador como laganzua, esa es la `source` honesta y el monitor la sustituye por la de la ticketera al verificarlo) y `checked_on` (AAAA-MM-DD). `min`/`max` son el precio anticipado; los importes son números JSON, no texto.
  No se inventa ni se estima: si la página de venta no muestra el precio, no se pone `price`. `status: "free"` no necesita `price`.
  `python3 -m pytest -q` rechaza importes negativos o no numéricos, `max < min`, otras monedas y URLs no `https://`.
  Criterio: `min` = precio mínimo de entrada general sin gastos; los packs (CD, vinilo) y la taquilla no entran en `min`.
  HFMN Crew pinta el precio en el cliente (el HTML de `curl`/`--online` no lo contiene): el extractor solo lo lee de HTML
  renderizado o guardado desde el navegador (`--offline`). Esos precios se mantienen a mano desde el navegador y caducan a los 14 días.
  «Precio por confirmar» solo si la ticketera no publica precio.
  Plantilla de presentación (BOLO-63): importe «Desde X €» (solo `min`), «X € – Y €» (rango) o «X €» (único), seguido de la nota de gastos
  («gastos incluidos», «+ gastos de gestión» / «+ X € de gastos» o nada si se desconoce) y, si hay `door_min`, de la taquilla; separados por « · ».
  Ejemplo: `"price": {"min": 18, "max": 25, "currency": "EUR", "fees_included": false, "door_min": 22, "source": "https://...", "checked_on": "2026-12-03"}`

- `notes` (opcional): aviso editorial del concierto (p. ej. fecha reprogramada), texto plano que la web muestra bajo la sala. Ausente o `null` = sin nota;
  si existe no puede ser vacío, tiene como máximo 200 caracteres y no admite `<` ni `>`. Es un dato en español, no se traduce vía i18n (igual que `venue`).
  Ejemplo: `"notes": "Fecha reprogramada: las entradas anteriores siguen siendo válidas"`
- `ticket_note` (opcional, BOLO-102): motivo por el que un concierto no tiene `ticket_url`. Valores: `not_on_sale_yet` (entradas aún sin
  salir a la venta), `no_official_seller` (no hay vendedor oficial verificable), `free` (entrada libre) y `door_only` (solo en taquilla).
  Regla (`check_ticket_notes` en `src/concerts.py`, `tests/test_data_ticket_notes.py`): todo concierto futuro (`date_end ?? date >= hoy`) lleva
  `ticket_url` oficial o `ticket_note`; ambos a la vez es un error. Ausente o `null` = sin nota. No se inventa una URL para evitar la nota.
  El Worker lo expone en `/api/concerts` (`null` si hay `ticket_url`).
  `ticket_url` debe ser la URL de la ticketera, nunca un enlace de afiliado (awin, evyy, impact, tradedoubler) ni llevar parámetros de seguimiento
  (`utm_*`, `aff*`, `clickref`, `awc`, `irclickid`, `gclid`, `fbclid`): `unwrap_affiliate` (`src/ticketing.py`) los limpia y el monitor
  (`python3 -m src.ticket_monitor --online --write`) guarda la URL ya limpia. El recomprobado semanal abre un PR en `bot/recomprobar-entradas`
  con los precios, horas (solo si faltan) y disponibilidad verificados; el informe lista los futuros sin `ticket_url` ni `ticket_note`.
- `area` (opcional, BOLO-58): provincia o área metropolitana por la que agrupa el filtro de ciudad, con el mismo formato que `city` (p. ej. `"city": "Mislata (Valencia)", "area": "Valencia"`).
  Texto plano de 1 a 100 caracteres, sin paréntesis, corchetes ni HTML. Sin `area`, el área es `city`. `city` no cambia (el slug del concierto depende de ella).
  `GET /api/concerts?city=Valencia` y el filtro de la agenda incluyen los conciertos de toda el área; la opción se muestra como «Valencia y área metropolitana» si agrupa municipios distintos.
- `date_end` / `date_confirmed` (opcionales, BOLO-55): para festivales de varios días. `date` es el primer día y `date_end` (ISO, posterior a `date`) el último.
  `"date_confirmed": false` indica que el día de actuación dentro del rango no está confirmado (exige `date_end`): la web muestra «29 abr - 1 may · día por confirmar»,
  no marca ningún día en el calendario y la exportación (.ics / Google) es un evento de día completo del rango con aviso. Por defecto `true`.
  Ejemplo: `"date": "2027-04-29", "date_end": "2027-05-01", "date_confirmed": false`
- `venue` debe ser solo el nombre de la sala (va a Google Calendar y Maps): `python3 -m pytest -q` rechaza paréntesis o corchetes; las aclaraciones van en `notes`.
- `ticket_check` (opcional): resultado de la verificación automática del enlace de entradas: `{"state": "ok" | "broken" | "mismatch", "checked_on": "AAAA-MM-DD", "source": "https://..."}`.
  Ausente = sin verificar (el enlace se muestra como siempre). `broken` (enlace caído) o `mismatch` (la página no coincide en fecha, ciudad o sala)
  hacen que la API y la web oculten «Entradas». Lo escribe `src/ticket_monitor.py --write`, no se rellena a mano.
  `availability` (BOLO-145, opcional, `null` = desconocida): `on_sale` | `limited` | `not_on_sale_yet` | `sold_out`, leída de la página. En la API sale como `ticket_check.availability` (snake_case; `ticketCheck` solo existe en el modelo interno del front). `limited` («pocas entradas») caduca a los 3 días (`LIMITED_STALE_AFTER_DAYS`, igual en `src/ticketing.py` y `sale-state.ts`) y pasa a contar como `on_sale`; `broken`/`mismatch` la dejan en `null`.
  El monitor también lee `offers.validFrom`/`availabilityStarts` (hora de Madrid) y propone `sale.on_sale_at` si no hay uno (futuro y anterior al concierto); si ya hay uno distinto no lo pisa y lo lista como `on_sale_mismatch`. Un concierto `sold_out` que vuelve a tener entradas pierde `status` y gana en `history` `{change: "status", from: "sold_out", to: "on_sale"}` (informe «Vuelven a salir»). Se comprueban también los `sale.channels[].url` de ticketeras conocidas: agotado solo si todas las páginas comprobadas lo dicen. `--only-hot` solo recomprueba los conciertos con inscripción/preventa/venta en 72 h, `limited` o agotados a <=14 días; una URL ya comprobada hoy no se vuelve a pedir.
  Un 403 (la web rechaza al monitor) no cambia `ticket_check`, precio ni estado: el informe lo marca como `unverified`, no como `broken_link` (BOLO-118).
- Frescura del precio: un `price` con `checked_on` de hace más de 14 días (`PRICE_STALE_AFTER_DAYS`, en `web/src/staleness.js` y `src/ticketing.py`) o sin `source` se trata como desconocido («Precio por confirmar»).
- Monitor de entradas (BOLO-85): `python3 -m src.ticket_monitor --offline DIR [--json] [--write] [--report notas/monitor-entradas.md]`
  lee páginas guardadas `DIR/<slug>_<AAAA-MM-DD>.html` (`--online` hace un GET por URL, salvo las de Entradas.com; manual y opt-in), extrae fecha, hora, puertas, sala, precio y disponibilidad
  (`src/ticketing.py`), los cruza con el concierto e informa del % de enlaces válidos, % de precios verificados y alertas. Sin `--write` solo informa.
  Los extractores se prueban con fixtures sintéticos de `tests/fixtures/ticketing/`, no con HTML real.
  Entradas.com (BOLO-103) es un proveedor **manual**: bloquea las lecturas automáticas y no se intenta saltar el bloqueo. Se guarda a mano la página
  del evento como `DIR/<slug>_<AAAA-MM-DD>.html` (fuera del repo) y se ejecuta el monitor con `--offline`; una página bloqueada o sin datos da un aviso y nunca toca `price`.
  `--online` no pide sus páginas (BOLO-156): las marca `unverified` y no cambia `ticket_check`, precio ni estado, así un timeout no oculta «Entradas».
  Mientras no haya página guardada, el precio viene de un agregador (p. ej. laganzua.net, indicado en `price.source`) y caduca a los 14 días.
  El informe añade «Prices expiring within 7 days» (precios que dejan de ser vigentes en 7 días o ya caducados, primero los de agregador/manuales)
  y «Upcoming without price or reason» (futuros con `ticket_url` sin `price` y sin `ticket_note` free/door_only/not_on_sale_yet ni `status` agotado/cancelado/aplazado);
  ambos salen también en `--json` (`expiring_prices`, `no_price`).

- `confirmed_by` (opcional): lista de URLs `https://` sin duplicados de otras páginas que confirman el concierto (p. ej. Songkick o una ticketera). No se muestra en la API.

Cada registro debe llevar su fuente (URL) y la fecha en que se comprobó. Todas las URLs (`source`, `sources[]` y
`ticket_url`) deben ser `https://` (`ticket_url` puede ser `null`); `python3 -m pytest -q` lo valida.

## Ficha de concierto y JSON-LD (BOLO-89)

Cada concierto tiene URL propia `/conciertos/<slug>`; el slug se calcula (no se guarda en `data/`) como
`{slug del grupo}-{ciudad}-{sala}-{AAAA-MM-DD}` (minúsculas, sin acentos, guiones); si dos pases coinciden se añade `-2`, `-3` por hora.
Si se corrige `venue`, `city` o la fecha, el slug cambia (no hay redirecciones todavía). El Worker genera el JSON-LD `MusicEvent`:
`offers` solo con `ticket_url` válido; `price`/`priceCurrency` solo con precio verificado de menos de 14 días; `sold_out` -> `SoldOut`;
sin calle (no hay dirección en los datos, solo localidad y país); no se emite `validFrom`.

## Alta de grupo

Plantilla del ticket: [`docs/plantilla-alta-grupo.md`](../docs/plantilla-alta-grupo.md). Checklist:

1. `slug` en kebab-case, único y igual al nombre de `bands/<slug>.json`.
2. Estilos solo de `styles.json`; si falta uno, se propone en `notas/investigacion.md`, no se inventa.
3. Cada concierto futuro con 2 fuentes de hosts distintos entre `source`, `ticket_url` y `confirmed_by` (dos páginas del mismo host cuentan como una). Lo comprueba `python3 -m pytest -q`.
4. Control de homónimo: se verifica el grupo (ciudad, discográfica, años) y se registran los descartados en `notas/investigacion.md`.
5. `python3 -m pytest -q` en verde. Sin 2 fuentes para ningún concierto futuro, se bloquea el ticket sin inventar datos.

## Horas

- `time`: hora de **comienzo** del concierto, `HH:MM` en 24 h y hora local de España, o `null` si no se conoce.
- `doors`: hora de **apertura de puertas**, mismo formato, o `null` (campo opcional). Si hay `doors` y no `time`, la web muestra solo «Puertas HH:MM» (sin «Hora por confirmar»). `ticket_monitor --write` rellena `doors` si falta (nunca sobrescribe), desde `doorTime` del JSON-LD o del texto visible (el texto solo se lee si la página tiene un evento en el JSON-LD) etiquetado «Puertas/Doors HH:MM» (el inicio, «Inicio/Comienzo/Show/Start HH:MM»; `00:00` no cuenta); el informe lista `doors_only` (BOLO-84).
- Solo se guarda lo leído en una fuente; si no aparece, `null`. No se exige `doors <= time` (lo comprueba un test sobre los datos reales, no el validador).
- Si la hora procede de una URL distinta de `source` y `ticket_url`, se añade a `sources[]` y se pone en `source`.
  Si procede de `ticket_url` (woutick, ticketvip), basta con ella.

**Fuente en la tarjeta (BOLO-78):** la web muestra «Comprobado el … · Fuente: host (agregador | fuente directa)». Es agregador si el host de `source` (sin `www.`, o un subdominio) está en `AGGREGATOR_HOSTS` de `web/src/source-kind.js` (laganzua.net, conciertos.club, dodmagazine.es, songkick.com, bandsintown.com, setlist.fm); el resto (web del grupo, sala, promotor, ticketera) o un host igual al de `ticket_url` es «fuente directa». Para clasificar un agregador nuevo, añádelo a esa lista.

`checked_on` se publica en `GET /api/concerts` y alimenta el aviso «Comprobado hace N semanas» de la web cuando supera `STALE_AFTER_DAYS` (14 días, en `web/src/staleness.js`).

## Cobertura y recomprobación (BOLO-62)
Sobre los conciertos futuros (`date_end ?? date >= hoy`) se mide: **con hora** (`time` presente), **con precio** (`price` vigente: `source` https y `checked_on` de 14 días o menos; uno más antiguo cuenta como «por confirmar»), **con entradas** (`ticket_url` presente y sin `ticket_check` `broken`/`mismatch`) y **completo** (las tres). La definición está en `src/coverage.py` y `buildCoverage` (`worker/metrics.js`), con los mismos casos de test.
`python3 -m src.ticket_monitor` añade al informe la cobertura y la lista de campos por confirmar. El workflow semanal `.github/workflows/recomprobar-entradas.yml` ejecuta el monitor en línea y publica el informe como artefacto e issue «Informe de entradas»; solo informa (sin `--write`, sin commit ni push): los cambios en los datos se aplican con un PR. Consulta las ticketeras en línea: hay que respetar sus términos de uso y robots.txt.

## Guía de etiquetado de estilos (BOLO-64)

- `primary`: el estilo con el que **la mayoría de fuentes independientes** (Wikipedia, prensa musical, Spotify/Last.fm) clasifican al grupo hoy. Un solo estilo, no el de sus orígenes ni el de una canción.
- `secondary`: máximo 2 estilos que aparezcan de forma recurrente en esas fuentes, o que sean influencia clara y reconocida. Una mención suelta («punk pop» en una noticia) no basta.
- Contrastar al menos 2 fuentes de hosts distintos y anotarlas en `notas/investigacion.md`; si discrepan, gana el estilo más extendido y el otro va a `secondary` solo si es habitual.
- El filtro y «Grupos relacionados» usan estas etiquetas: una etiqueta de más lleva al grupo a filtros y relaciones que no le corresponden.
- «Grupos relacionados» exige score ≥ 2 (`MIN_SCORE` en `worker/related.js`): mismo principal (3), principal en secundarios del otro (2) o dos secundarios compartidos; un único secundario compartido o la misma ciudad no bastan.
- Revisión BOLO-64: Ginebras pasa de `punk`/`pop` a `indie`/`pop` (fuentes: viberate.com/artist/ginebras, festapp.io/artists/ginebras, que.es/2022/09/25/indie-madrid-jovenes-musica; «punk pop» solo en laganzua.net). Los otros grupos se mantienen: coinciden con sus fuentes.

## Coordenadas de ciudades (`venues-coords.json`, BOLO-74)

Alimenta «Cerca de mí» y el mapa. Formato: `{ "updated_on", "cities": [{ "city", "lat", "lon", "source" }], "venues": [{ "city", "venue", "lat", "lon", "source" }] }`.

- `city` es el texto de `city` del concierto tal cual («Mislata (Valencia)»), sin repetir por `area`. Cada ciudad de `data/bands/` debe tener entrada (lo comprueba `tests/test_venues_coords.py`).
- `lat` en [27, 44], `lon` en [-19, 5], números con máximo 4 decimales; `source` https obligatorio. `venues` es opcional (sala con coordenadas propias, solo si hay fuente) y de momento está vacío: sin sala se usa la ciudad.
- Las coordenadas son el centro del municipio (precisión de ~1 km, suficiente para radios de 25 km o más).
- **Se fijaron sin contraste online** (de conocimiento general, sin acceso a internet); la `source` apunta a la página de Wikipedia de la ciudad y queda pendiente verificarlas contra ella.
- El Worker añade `lat` y `lon` (o `null`) a cada concierto de `/api/concerts` y `/api/concerts/:slug`.

## Feeds iCal (BOLO-77)

`/ical/bands/:slug.ics` y `/ical/favorites.ics?g=a,b` (máx. 100 slugs) generan el calendario desde estos datos, sin datos nuevos.
- `UID` = slug de la ficha del concierto + `@bolometro`: si cambia la hora, el cliente actualiza el evento; si cambia la sala o la fecha, el slug cambia y aparece un evento nuevo.
- `SEQUENCE` = número de entradas de `history`. `DTSTAMP` = `checked_on` (determinista).
- Cancelar un concierto se hace SIEMPRE con `status: "cancelled"`, nunca borrándolo: sale con `STATUS:CANCELLED` mientras no pasen 30 días desde su fecha. Un concierto borrado desaparece del feed sin avisar al cliente.
- Sin hora: evento de día completo. Con hora: Europe/Madrid con `VTIMEZONE` fijo, 2 h de duración.
- `postponed` o `date_confirmed: false` => `STATUS:TENTATIVE`; el resto => `CONFIRMED`.
- Refresco: `REFRESH-INTERVAL` 12 h, caché de 1 h en el borde; Google Calendar refresca cada 8-24 h aunque se pida menos.
- Privacidad: los slugs de favoritos viajan en la URL al Worker (mismo patrón que `/api/bands?ids=`); no se guardan.
- Sin verificar en clientes reales (Apple, Google, Outlook): validar a mano con una suscripción de prueba.

Limitación conocida (BOLO-77): el UID del feed iCal deriva del slug de la ficha (ciudad, sala y fecha). Si cambia la fecha o la sala, el UID cambia y el cliente puede conservar el evento antiguo junto al nuevo. Los feeds apuntan siempre a `SITE_ORIGIN` (producción).

## Festivales (BOLO-80)

`data/festivals.json` (`{"festivals": [...]}`, vacio de momento; sin datos reales, Vina Rock queda para otro ticket).
Cada festival: `slug` (kebab-case, unico), `name`, `city`, `venue`, `start_date`/`end_date` (ISO, inicio <= fin),
`website` (https), `checked_on`, `sources` (lista https no vacia) y, opcionales, `pass` (`url` https y `price` `{amount, currency: "EUR"}`)
y `day_tickets_url` (https). Validacion en `src/festivals.py` y `worker/festivals.js` (mismas reglas).
Un concierto se enlaza con el campo opcional `festival` (slug); `check_festival_refs` exige que el slug exista y que `date` caiga dentro del rango.
El `lineup` incluye todos los conciertos enlazados, tambien los pasados (intencionado: la ficha es historica). `/festivals/:slug` esta en el sitemap (`lastmod = checked_on`).
`npm run build:data` falla si un concierto referencia un festival inexistente o fuera de rango, o si un festival no valida.
API: `GET /api/festivals`, `GET /api/festivals/:slug` (con `lineup`) y `/api/concerts?festivals=include|exclude|only` (por defecto `include`).

## Rumores (BOLO-188)

`data/rumors.json` (`{"rumors": [...]}`, vacio de momento; los ejemplos viven como fixtures en `tests/fixtures/rumors/`, no son datos reales).
Cada rumor: `id` (kebab-case, unico), `kind` (`tour`, `album`, `concert`, `collab`, `festival`), `band` (slug si existe, si no nombre),
`title` y `summary` (`{es, en}`, redactados por nosotros, 1-200 caracteres, sin `<`/`>`), `reliability` (`official_hint`, `media`, `rumor`),
`status` (`rumor`, `confirmed`, `denied`), `sources[]` (`url` https, `outlet`, `published_on`), `first_seen`, `checked_on`,
`expires_on` (opcional; por defecto `first_seen` + 60 dias), `confirmed_concert` (slug del concierto; obligatorio con `confirmed`, prohibido en otro caso) y `cities` opcional.
Reglas (`src/rumors.py`, pytest): `official_hint` exige una fuente de un dominio oficial (web/redes del grupo, festival); `media` exige al menos una fuente no oficial;
una sola fuente no oficial solo puede ser `rumor`; sin URL de afiliado ni parametros de seguimiento (`utm_*`, `affid`, `gclid`...).
`expired` NO se guarda (se rechaza): se calcula (`effective_status`) cuando un `rumor` abierto pasa de `expires_on`.
El Worker repite el formato en `worker/rumors.js` (sin la regla de dominios oficiales, que necesita los datos de los grupos).
API: `GET /api/rumors` (solo activos: estado `rumor` no caducado) y `?all=1` (historico, con estado calculado).

### Recolector diario (BOLO-189)

`python3 -m src.rumor_collector` (workflow `rumores-del-dia.yml`, diario 06:15 UTC) lee los RSS de `data/rumor-sources.json`
(`feeds[]` con `id`, `name`, `url` https, `official`; `keywords`; `max_claude_calls` = tope de llamadas a Claude por ejecucion; `max_age_days`),
respeta `robots.txt`, filtra por palabras clave y pide a Claude (secreto `ANTHROPIC_API_KEY`; sin el, 0 llamadas) `kind`, grupo y un resumen propio ES/EN.
El texto de las noticias es dato, no instrucciones; la respuesta se revalida y la `reliability` NO la decide Claude sino las reglas de R1
(fuente oficial = `official_hint`; una sola nota de medio = `rumor`; dos medios distintos = `media`). Deduplica por grupo + tipo (anade fuente),
marca `confirmed` con `confirmed_concert` si `data/bands/` ya tiene un concierto futuro del grupo (en las ciudades citadas), y mueve los `rumor`
caducados a `data/rumors-archive.json`. Abre o actualiza un unico PR `bot/rumores-del-dia` («Rumores del día»); nunca hace push a `main`.
Los feeds de `rumor-sources.json` no estan verificados en vivo; un feed caido o prohibido por robots se omite y se cuenta en el informe.
No hay feeds oficiales de festivales/promotoras aun (anadir con `"official": true`: su host cuenta como oficial).

## Hitos de venta en calendarios (BOLO-149)

- `/ical/bands/:slug.ics` y `/ical/favorites.ics` emiten un evento de 15 minutos por hito futuro de `sale`
  (fin de inscripcion, inicio de preventa, venta general), con UID `{slug}-inscripcion-N`, `{slug}-preventa-N` y `{slug}-venta`
  (`@bolometro`) y dos alarmas por evento (BOLO-186): el dia antes a las 20:00 de Madrid (`TRIGGER;VALUE=DATE-TIME` en UTC) y `-PT15M`. Los hitos pasados no se emiten.
- «Vuelven a salir entradas» no es un campo: solo se emite `{slug}-reabierta-{dia}` si `history` tiene `status` de `sold_out` a `on_sale`/null (30 dias).
- Un `.ics` descargado desde la hoja «Avisame» no se actualiza si cambia la fecha de venta; la suscripcion si. Sin verificar en clientes reales.

## Calendario de ventas (BOLO-186)

- `/ical/entradas.ics[?city=&g=]` solo trae las fases de venta futuras de todos los conciertos (`saleState`/`sale`), con titulo «Entradas: Grupo, Ciudad (preventa)»;
  `city` agrupa por `area ?? city` y `g` limita a grupos (400 si es invalido). Sin datos de venta es un calendario valido y vacio. Tambien las llevan los feeds de grupo y favoritos.
- La descripcion lleva la URL de la fase, los canales oficiales de `sale.channels` (solo https y sin afiliados; nunca reventa) y el limite por persona.
- `SEQUENCE` = numero de entradas de `history` del concierto; un concierto cancelado o aplazado conserva sus fases futuras como `STATUS:CANCELLED`.
  Una fase que desaparece sin cancelar el concierto no se cancela (el feed no guarda estado): el cliente la conserva hasta su refresco.
- Boton «Suscribirme al calendario de ventas» (webcal + Google `cid=`, selector de ciudad) en la franja de venta (portada y `/entradas`). Alarmas y Google Calendar sin verificar en clientes reales.

## Radar de anuncios y ventas (BOLO-183)

`python3 -m src.radar [--offline DIR] [--today FECHA] [--out JSON] [--md MD] [--write]` busca grupos aún no dados de alta
(API Discovery de Ticketmaster, `countryCode=ES`, música, con `TICKETMASTER_API_KEY` opcional, y páginas oficiales con JSON-LD) y propone
`new_band`/`new_concert` (con `ticket_note: not_on_sale_yet`, `sale.on_sale_at`, `presales` y `channels`, horas en Madrid) o `sale_update`
(solo rellena lo que falta, nunca sobrescribe). Exige 2 fuentes de hosts distintos: Ticketmaster cuenta como 1 y la otra debe ser
oficial (`OFFICIAL_HOSTS` en `src/radar.py` o `data/radar-sources.json`: `{"official_hosts": [], "pages": []}`, opcional).
Rechaza `single_source`, `past_date`, `non_https`, `duplicate`, `no_sale_info` e `invalid`. Prioridad `high` con venta en <= 14 días.
Sin `--write` no toca `data/`. Un `sale_update` se acepta con una sola fuente porque el concierto ya está confirmado en `data/`.
El lector de páginas (`src/source_reader.py`) es reutilizable (BOLO-189); el texto web es dato, nunca instrucciones.
Workflow propuesto: `docs/radar-workflow.yml.md`.
