# Plan BOLO-5: Rutas, API y nombres de datos en inglés

> Copiado del comentario del planificador en Jira (el formato se estropeó al pasar por Jira: algunas
> sub-viñetas de los pasos 2, 11 y 19 aparecen numeradas como pasos 3-8, 12-17 y 20-22).

## Decisiones del usuario (2026-12-02): se aceptan todas las propuestas

- Ruta antigua `/api/conciertos` → **404 JSON** (sin redirección).
- Campos de fecha → **`updated_on` / `checked_on`**.
- Mensajes de error de la API → **en inglés ya en BOLO-5** (`"Method not allowed"`, `"Not found"`).
- Alcance → **sí se renombran los identificadores de código** en BOLO-5 (no comentarios, docstrings ni textos visibles).
- `scripts/publicar.sh` se mantiene como alias de `scripts/publish.sh`.

## Objetivo

Pasar a inglés la ruta de la API, el contrato JSON, data/*.json , los nombres de archivos/scripts y los
identificadores

de código de los archivos afectados, sin cambiar ningún texto visible, e incluir las 6 mejoras que dejó el revisor
de BOLO-3.

## Decisión: ¿identificadores de código ya en BOLO-5? Sí (pero no comentarios ni textos)

• Renombrar los campos ( fecha → date}}…) obliga a tocar *todas* las líneas que usan datos en {{worker/ , web/src/ ,

src/ y en todos los tests; renombrar archivos obliga a tocar todos los import . Dejar proximos(lista, hoy) filtrando

c.date mezcla idiomas en la misma línea y obliga a BOLO-4 a volver a tocar las mismas líneas y los mismos tests.

• Por eso BOLO-5 traduce: *nombres de archivo, rutas, campos JSON, funciones, variables, constantes, parámetros,

claves del catálogo de mensajes, clases CSS, ids y data-* del DOM, nombres de funciones de test en Python.*

• Se quedan para BOLO-4: *comentarios, docstrings, descripciones de describe/it de vitest, mensajes de error de

validación de Python* (salvo el nombre del campo que contienen, que cambia solo) y **todos los textos visibles**

( MESSAGES.es , index.html , lang="es" , formatDate(..., "es") ).

• Así el diff de BOLO-5 es mecánico (renombrado) y BOLO-4 queda centrado en i18n y prosa.

## Tabla de renombrados

### Rutas y contrato

 **Antes**                                           | **Después**
-----------------------------------------------------|------------------------------------------------------------
 GET /api/conciertos                                 | GET /api/concerts (la antigua pasa a 404 , ver Dudas)
 {"error": "Método no permitido" } / "No encontrado" | "Method not allowed" / "Not found" (es contrato de API, no
                                                     | UI; ver Dudas)

### Campos JSON (API y data/*.json ; se mantiene snake_case)

 **Antes**                        | **Después**                      | **Dónde**
----------------------------------|----------------------------------|--------------------------------------------
 artista                          | artist                           | raíz (data y API)
 actualizado_el                   | updated_on                       | raíz (data y API)
 fuentes                          | sources                          | raíz (data y API)
 conciertos                       | concerts                         | raíz (data y API)
 hoy                              | today                            | raíz (solo API)
 fecha                            | date                             | concierto
 hora                             | time                             | concierto
 ciudad                           | city                             | concierto
 recinto                          | venue                            | concierto
 url_entradas                     | ticket_url                       | concierto
 fuente                           | source                           | concierto
 comprobado_el                    | checked_on                       | concierto (solo data; la API no lo expone)

### Archivos y carpetas

 **Antes**                                               | **Después**
---------------------------------------------------------|--------------------------------------------------------
 data/conciertos-itaca-band.json                         | data/concerts-itaca-band.json
 worker/conciertos.js                                    | worker/concerts.js
 src/conciertos.py                                       | src/concerts.py
 tests/test_conciertos.py                                | tests/test_concerts.py
 tests/test_proyecto.py                                  | tests/test_project.py
 web/src/estilos.css                                     | web/src/styles.css
 web/src/formato.js                                      | web/src/format.js
 web/src/mensajes.js                                     | web/src/messages.js
 web/src/vista.js                                        | web/src/view.js
 tests-js/conciertos.test.js                             | tests-js/concerts.test.js
 tests-js/formato.test.js                                | tests-js/format.test.js
 tests-js/mensajes.test.js                               | tests-js/messages.test.js
 tests-js/vista.test.js                                  | tests-js/view.test.js
 scripts/publicar.sh                                     | scripts/publish.sh + scripts/publicar.sh  **se queda
                                                         | como alias** ( exec "$(dirname "$0")/publish.sh" "$@"
                                                         | )
 worker/index.js , web/src/{api,app,main,render}.js ,    | sin cambio de nombre (ya en inglés)
 tests-js/{api,render,worker}.test.js                    |
 scripts/prompt-agente.md , notas/ , .claude/agents/*.md | **sin cambio** (los usan el despachador y el flujo de
 , VERSION , jobs tests / deploy                         | agentes de ambos repos)

### Identificadores

 **Archivo**         | **Antes → Después**
---------------------|--------------------------------------------------------------------------------------------
 worker/concerts.js  | esHttps}}→{{isHttps , hoyEnMadrid}}→{{todayInMadrid , proximos}}→{{upcoming ,
                     | respuestaConciertos}}→{{concertsResponse , comparar}}→{{compare ,
                     | lista/hoy/datos}}→{{list/today/data
 worker/index.js     | manejar}}→{{handle , datosPorDefecto}}→{{defaultData , CABECERAS_JSON}}→{{JSON_HEADERS ,
                     | cuerpo/cabeceras}}→{{body/headers , opciones {ahora, datos }→{{{now, data}}}
 web/src/api.js      | URL_API}}→{{API_URL , obtenerConciertos}}→{{fetchConcerts , datos}}→{{data
 web/src/app.js      | cargarYPintar(contenedor, obtener)}}→{{loadAndRender(container, fetcher, options)
 web/src/render.js   | pintarListado}}→{{renderList , pintarCargando}}→{{renderLoading , pintarError(c,
                     | alPulsar)}}→{{renderError(c, onRetry) , crear}}→{{el , enlaceExterno}}→{{externalLink ,
                     | itemConcierto}}→{{concertItem , pie}}→{{sourcesFooter , vacio/boton}}→{{empty/button
 web/src/view.js     | modeloDeVista}}→{{toViewModel ; modelo: actualizado}}→{{updated ,
                     | fuentes[{url,texto}]}}→{{sources[{url,text}] ,
                     | conciertos[{fecha,cuando,ciudad,recinto,entradas}]}}→{{concerts[{date,when,city,venue,tick
                     | ets}]
 web/src/format.js   | formatearFecha}}→{{formatDate
 web/src/messages.js | MENSAJES}}→{{MESSAGES ; claves
                     | cargando/error/reintentar/sinConciertos/entradas/fuentes/actualizado({fecha})}}→{{loading/
                     | error/retry/noConcerts/tickets/sources/updated({date}) . **Los textos en español no
                     | cambian.**
 CSS / DOM           | --acento}}→{{--accent ; clases .marca .conciertos .concierto .lugar .entradas .vacio
                     | .estado .reintentar .fuentes}}→{{.brand .concerts .concert .place .tickets .empty .status
                     | .retry .sources ; ids #listado #conciertos #sin-conciertos}}→{{#listing #concerts #no-
                     | concerts ; data-fecha}}→{{data-date
 src/concerts.py     | Concierto}}→{{Concert(date, city, venue, ticket_url, source, checked_on, time=None) ,
                     | cargar_conciertos}}→{{load_concerts (devuelve (metadata, concerts) ),
                     | es_https}}→{{is_https , CAMPOS_OBLIGATORIOS}}→{{REQUIRED_FIELDS ,
                     | PATRON_FECHA/HORA}}→{{DATE_PATTERN/TIME_PATTERN , _fecha_iso}}→{{_iso_date ,
                     | _concierto_desde_dict}}→{{_concert_from_dict . Usar import datetime as dt para que el
                     | campo date no se confunda con datetime.date .
 Tests Python        | funciones test_carga_*}}→{{test_load_* , RAIZ}}→{{ROOT , REGISTRO}}→{{RECORD ,
                     | METADATOS}}→{{METADATA , etc.
 ci.yml              | grupo de concurrencia deploy-produccion}}→{{deploy-production (no tocar name: Tests ni los
                     | jobs)

## Pasos (tests primero; al final de cada bloque, pytest y npm test en verde)

1. **Renombrar archivos** con git mv según la tabla (conserva historial). Crear scripts/publish.sh con el contenido

actual de publicar.sh y convertir publicar.sh en alias de una línea (ejecutable, #!/bin/zsh , comentario

«alias por compatibilidad con el despachador de agentes-lab»). Verificar: test -x de ambos. 2.  **Tests de Python
primero** ( tests/test_concerts.py , tests/test_project.py ): adaptar a campos/identificadores

ingleses y añadir: 3. las claves de cada data/*.json son exactamente {artist, updated_on, sources, concerts } y las
de cada concierto

⊆ {date, time, city, venue, ticket_url, source, checked_on } (guarda contra restos en español); 4. no existen las
rutas antiguas ( data/conciertos-*.json , worker/conciertos.js , src/conciertos.py , {{web/src/estilos.css}}…); 5.
scripts/publish.sh es ejecutable y contiene pytest, npm test , build y wrangler deploy ; scripts/publicar.sh

es ejecutable y delega en publish.sh ; 6.  main.js importa ./styles.css ; index.html tiene id="listing" con aria-
live
/ aria-busy y tabindex="-1" ; 7. objetivos táctiles de 44px con los selectores nuevos ( .tickets , .sources a , .
retry
); 8.  **contraste** (mejora 5): parsear styles.css , extraer --accent y el fondo de :root / body y de

@media (prefers-color-scheme: dark) ; calcular la razón WCAG y exigir ≥ 4.5 en ambos modos; el bloque

.sources no tiene opacity .

Verificar: fallan (rojo) por lo esperado. 9.  src/concerts.py : renombrar identificadores y campos. Verificar:
python3 -m pytest -q (los tests del modelo en verde). 10.  data/concerts-itaca-band.json : renombrar solo las claves
(valores intactos). Actualizar data/README.md con

el formato nuevo. Verificar: pytest en verde. 11.  **Tests del Worker primero** ( tests-js/concerts.test.js , tests-
js/worker.test.js ): adaptar y añadir: 12.  /api/concerts responde 200; /api/conciertos responde 404 JSON (o lo que
se decida en Dudas); 13. (mejora 1) x-content-type-options: nosniff en las respuestas 200, HEAD, 404 y 405; 14.
(mejora
2) source de un concierto http://… , javascript:… o ausente → null ; las https se mantienen; 15. (mejora 3)
/api/concerts/ (barra final) → 404 JSON sin llamar a ASSETS; el 405 **no** lleva cache-control ;

el test «fecha anterior a todos» calcula la fecha mínima de los datos reales ( min(c.date) ) y usa ese día a las

10:00Z en vez de fijar 2026-12-02 (no caduca cuando cambien los datos); 16. (mejora 6) orden por ciudad con
localeCompare("es") : misma fecha y hora, ["Bilbao", "Ávila", "Zaragoza"] →

["Ávila", "Bilbao", "Zaragoza"] (con comparación de texto plana «Ávila» quedaría la última); 17. claves exactas de
la respuesta {artist, updated_on, today, sources, concerts } y de cada concierto

{date, time, city, venue, ticket_url, source }. 18.  worker/concerts.js  **+**  worker/index.js : renombrar, ruta
/api/concerts , JSON_HEADERS con

x-content-type-options: nosniff (así lo llevan todas las respuestas JSON), saneado de source con isHttps ,

a.city.localeCompare(b.city, "es") . Verificar: tests del Worker en verde. 19.  **Tests del front primero** ( api ,
view , format , messages , render ): adaptar a nombres nuevos ( API_URL

= "/api/concerts" , claves del catálogo, clases/ids nuevos) y añadir (mejora 4): 20. tras pulsar «Reintentar» y
cargar bien, document.activeElement es el contenedor y tiene tabindex="-1" ; 21. si el reintento vuelve a fallar, el
foco también queda en el contenedor (no se pierde en body ); 22. en la carga inicial **no** se mueve el foco (no
robarlo al abrir la página).

Los tests que comprueban textos visibles siguen esperando el español actual. 23.  **Front** : renombrar en api.js ,
app.js , render.js , view.js , format.js , messages.js , main.js e

index.html (solo id/clase/comentario y tabindex="-1" ; título y textos iguales). Foco: {{loadAndRender(container,

fetcher, { focus })}}; el callback de reintento lo llama con {{{ focus: true }}} y, tras pintar (éxito o error),
hace

container.focus() (poner tabindex="-1" también desde JS si falta). Verificar: npm test y npm run build . 24.  **CSS
(mejora 5)** : {{:root { --accent: #c2410c }}} (≈5.2:1 sobre blanco); en @media (prefers-color-scheme: dark)

fijar fondo y texto explícitos (p. ej. {{body { background: #121212; color: #f2f2f2 }}}, para que el contraste no

dependa del navegador) y --accent: #fb923c (≈8:1 sobre #121212); quitar opacity de .sources (si se quiere más

tenue, usar un color que cumpla ≥ 4.5). Opcional: {{#listing:focus:not(:focus-visible) { outline: none }}}.

Verificar: test de contraste del paso 2 en verde. 25.  **Configuración y docs** : wrangler.jsonc (comentario),
ci.yml (comentario que cita publicar.sh → publish.sh ,

grupo de concurrencia), README.md (API /api/concerts , ejemplo JSON nuevo, ./scripts/publish.sh ), CLAUDE.md

de bolometro (estructura, API, publicación), data/README.md . notas/investigacion.md es histórico: no se toca.

Verificar: grep -rnE "api/conciertos|conciertos-
itaca|url_entradas|comprobado_el|actualizado_el|estilos\.css|formatearFecha|modeloDeVista|cargarYPintar"

excluyendo node_modules , .git , dist , .wrangler , logs y notas → sin resultados. 26.  **Comprobación final** :
python3 -m pytest -q , npm test , npm run build , npm run check:worker ; con

npm run dev , curl -i localhost:8787/api/concerts (200 + nosniff) y /api/conciertos (404). No tocar VERSION .

## Tests que demuestran que funciona

• pytest: validación con campos ingleses; guarda de claves en data/*.json ; rutas antiguas inexistentes; alias

publicar.sh → publish.sh ; contraste ≥ 4.5 en claro y oscuro; sin opacity en .sources ; tabindex="-1" en #listing .

• vitest: /api/concerts (200, HEAD, 405, 404, barra final), nosniff en todas, 405 sin cache-control , saneado de

source , orden con localeCompare("es") , fecha mínima calculada de los datos, foco tras «Reintentar» (éxito y fallo)

y no en la carga inicial, contrato de claves de la respuesta y del modelo de vista.

• CI: job tests en verde (pytest sigue teniendo tests) y wrangler deploy --dry-run empaqueta.

## Criterios de aceptación

• GET /api/concerts devuelve {artist, updated_on, today, sources, concerts:[{date, time, city, venue, ticket_url,
source}] }

con x-content-type-options: nosniff .

• Ningún nombre de archivo, ruta, campo JSON, identificador, clase/id CSS o script del repo queda en español

(excepciones: alias scripts/publicar.sh , scripts/prompt-agente.md , notas/ , .claude/agents/ ); comentarios,

docstrings y textos visibles siguen en español (BOLO-4).

• La web muestra los mismos textos que antes, con el acento legible (≥ 4.5:1) en modo oscuro.
• Las 6 mejoras del revisor implementadas, cada una con su test.
• VERSION sin cambios; job tests sin renombrar; scripts/publicar.sh sigue funcionando.

## Dependencia con agentes-lab (NO se cambia en este ticket)

/Users/jdt/agentes-lab/scripts/despachador.py cita scripts/publicar.sh :

• línea 616: sh(str(ruta / "scripts" / "publicar.sh"), cwd=ruta, timeout=900) . **Se ejecuta de verdad** : bolometro
no

tiene .github/workflows/publicar.yml , así que publica_en_actions() (línea 429) devuelve False y el despachador

despliega desde el Mac con este script **sobre el main recién fusionado** . Si BOLO-5 borrase publicar.sh , fallaría

el cierre del propio BOLO-5 (y de todos los BOLO siguientes).

• líneas 18-21, 67-68, 430, 606, 611 y 655: docstrings, logs y el mensaje de bloqueo.

Propuesta: mantener scripts/publicar.sh como alias en BOLO-5. Después, un ticket CONV hace que el despachador use

scripts/publish.sh si existe y, si no, scripts/publicar.sh (y actualiza los textos). Cuando esté desplegado, un
ticket

BOLO elimina el alias.

## Riesgos y dudas abiertas

27. **Ruta antigua**  /api/conciertos (decide el usuario): propuesta 404 (no hay consumidores externos conocidos y
Worker

y front se despliegan juntos). Alternativa: 301 a /api/concerts durante un tiempo. Riesgo menor: un index.html

en caché con el JS viejo fallaría hasta recargar. 28.  **Nombres de los campos de fecha** (decide el usuario):
updated_on / checked_on (fechas sin hora) o updated_at / checked_at . Propuesta: _on . 29.  **Mensajes de error de
la API** (decide el usuario): propuesta traducirlos aquí ( "Method not allowed" , "Not found" )

por ser contrato de API y no UI; si no, quedan para BOLO-4. 30.  **Alcance de identificadores** (decisión tomada,
confirmable): si el usuario prefiere que BOLO-5 sea solo

contrato/archivos, se quita la sección «Identificadores» y la asume BOLO-4, a costa de tocar dos veces lo mismo. 31.
**Doble despliegue (preexistente, fuera de alcance)** : el job deploy de CI despliega en cada push a main y además

el despachador ejecuta publicar.sh desde el Mac porque no encuentra publicar.yml . El CLAUDE.md de bolometro dice

que el despachador no despliega: es incoherente. Conviene un ticket aparte para dejar un solo camino. 32. El
investigador escribirá datos futuros con las claves nuevas: data/README.md debe documentarlas (paso 4); la guarda

de claves del paso 2 detectaría claves en español. 33. Diff grande pero mecánico: hacer los git mv en un commit
aparte de los cambios de contenido facilita la revisión.

