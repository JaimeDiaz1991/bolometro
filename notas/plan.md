# Plan BOLO-32: Agentes y flujo de alta de grupo

## Objetivo
Dejar documentado y comprobado por tests el flujo «Añadir grupo» (slug, estilos del catálogo, >=2 fuentes por concierto, control de homónimos) y demostrarlo añadiendo un 2.º grupo español real de extremo a extremo.

## Decisiones
- Plantilla de ticket: `docs/plantilla-alta-grupo.md` (versionada; Jira no se versiona). Se enlaza desde `data/README.md` y `CLAUDE.md` (una línea). Campos: nombre, slug propuesto, estilo principal y secundarios (del catálogo), web/redes oficiales, URL de la fuente principal, criterios de homónimo (ciudad de origen, discográfica, años) y criterio de aceptación.
- Regla de >=2 fuentes por concierto: NO va en el esquema que carga `load_concerts` (rompería el Viña Rock de itaca-band, que solo tiene `source` y `ticket_url: null`, y lo nuevo no debe romper datos legados). Se define como función de `src/concerts.py` (`concert_source_hosts(concert, ...)`: hosts distintos entre `source`, `ticket_url` y el nuevo campo opcional `confirmed_by`, lista de URLs https) y se exige con un test sobre los datos reales. Dos URLs del mismo host cuentan como una fuente (web oficial + woutick sí; dos páginas de itacaband.com no).
- Campo nuevo opcional `confirmed_by` por concierto: lista de URLs `https://` sin duplicados; validado en `_concert_from_dict` (error claro si no es lista o hay URL no https). No afecta a la API (el Worker lo ignora; comprobar que `scripts/build-data-index.mjs` no falla con una clave extra).
- Itaca: el test tiene una lista explícita `SINGLE_SOURCE_LEGACY = {("itaca-band", "2027-04-29")}` y el investigador intentará corroborarlo con una segunda fuente (cartel oficial de Viña Rock, ya hay Songkick en `sources`); si lo logra, se vacía la lista. Los demás conciertos de Itaca ya cumplen (web del grupo + woutick/ticketvip).
- Homónimos: no es automatizable; es regla del investigador y se registra en `notas/investigacion.md` (qué homónimos se descartaron y por qué). El validador solo exige que el `slug` sea único (ya lo hace).

## Pasos
1. Validador (`src/concerts.py`): añadir `confirmed_by` opcional y la función de recuento de fuentes. Verificable: tests unitarios en `tests/test_concerts.py`.
2. Tests (ver abajo) primero en rojo, luego en verde.
3. `.claude/agents/investigador.md`: añadir sección «Alta de grupo»: elegir `slug` kebab-case = nombre de archivo; `styles.primary/secondary` solo del `data/styles.json` (si falta uno, no inventarlo: proponerlo en `notas/investigacion.md`); >=2 fuentes de hosts distintos por concierto (`source` + `ticket_url` o `confirmed_by`); solo conciertos futuros; comprobación de homónimos con registro; no inventar nada; ejecutar `python3 -m pytest -q` antes de terminar.
4. `scripts/prompt-agente.md`: en el paso 2 (investigador) añadir: si el ticket es de tipo «Añadir grupo» (o sigue `docs/plantilla-alta-grupo.md`), pedir al investigador crear `data/bands/<slug>.json` y comprobar `pytest`; si no hay >=2 fuentes para ningún concierto futuro, bloquear el ticket sin inventar. Mantener los `{{ }}` escapados y los placeholders del despachador intactos (hay un test de formato, ver abajo).
5. `data/README.md`: sección «Alta de grupo» con la checklist, el campo `confirmed_by`, la regla de >=2 fuentes (por host) y el control de homónimos; enlace a la plantilla.
6. Crear `docs/plantilla-alta-grupo.md`.
7. Datos reales: el investigador crea `data/bands/<slug>.json` del 2.º grupo (ver abajo) y `notas/investigacion.md`.
8. Comprobar que el front y el Worker lo muestran sin cambiar código: `npm run build:data`, `npm test`, `npm run build` (la API y `/bands/:slug` deben listar los dos grupos; el directorio de grupos ya es dinámico). Si algún test JS tiene afirmaciones fijas «solo hay un grupo», ajustarlas al mínimo.
9. Sin tocar `VERSION`.

## Tests
- `tests/test_concerts.py`:
  - `confirmed_by` válido (lista https) se acepta; inválido (no lista, `http://`, duplicado) falla.
  - `concert_source_hosts`: source + ticket_url de hosts distintos = 2; mismo host = 1; `ticket_url: null` + `confirmed_by` de otro host = 2.
  - Datos reales: todo concierto de todos los `data/bands/*.json` tiene >=2 hosts, salvo `SINGLE_SOURCE_LEGACY`; la lista legada solo puede contener pares que existen (evita que se quede obsoleta).
  - Datos reales: >=2 grupos, slugs únicos, nombres únicos (control básico de homónimos), cada grupo con >=1 concierto futuro respecto a `checked_on` (no depender de la fecha de hoy para que el test no caduque).
- `tests/test_project.py`: los tres documentos (`investigador.md`, `prompt-agente.md`, `data/README.md`) mencionan `slug`, `styles.json`, «2 fuentes» y «homónimo»; la plantilla existe y contiene esos campos; `prompt-agente.md` sigue siendo formateable con `str.format` con sus placeholders (`clave`, `tipo`, `resumen`, `descripcion`, `comentarios`, `resultado`).
- JS: `npm test` completo en verde.

## Datos reales para el investigador
- Un 2.º grupo español real, elegido con criterio: con conciertos futuros (posteriores al 2026-12-03) anunciados en >=2 hosts distintos (web/redes oficiales + ticketera como woutick, Wegow, Dice, Ticketmaster, Songkick, o prensa). Preferible un estilo distinto de reggae/ska que ya esté en el catálogo (p. ej. punk, indie, folk, metal, hip-hop, flamenco) para que `/styles/:slug` y relacionados tengan sentido, y un nombre sin homónimos graves para limitar el riesgo.
- Entregable: `data/bands/<slug>.json` con el formato de `data/README.md` (>=3 conciertos si existen; `time`/`doors`/`price` solo si se leen en una fuente; `checked_on` de hoy), más `notas/investigacion.md` (fuentes por concierto, homónimos descartados, dudas).
- Si ningún grupo cumple la regla de 2 fuentes, no se inventa nada: se entregan agentes, docs, plantilla y validador, y el orquestador bloquea el ticket explicando el criterio de aceptación no cumplido.

## Riesgos y dudas
- `confirmed_by` amplía el esquema: confirmar que no rompe `scripts/build-data-index.mjs` ni los tests del Worker.
- «Dos fuentes» por host puede ser laxo (una ticketera que copia al grupo); se acepta, y el investigador debe preferir fuentes independientes.
- Los conciertos futuros caducan: por eso el test usa `checked_on`, no la fecha actual.
- Si los agentes no pueden usar WebSearch/WebFetch en modo autónomo, el paso 7 queda bloqueado.
