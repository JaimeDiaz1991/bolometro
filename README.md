# Bolómetro 🎸

Rastreador de conciertos: qué artistas tocan, dónde y cuándo.

Lo desarrolla de forma autónoma un equipo de agentes de Claude Code (planificador → investigador → programador → revisor)
a partir de los tickets del proyecto Jira `BOLO`. Es el segundo proyecto del laboratorio de agentes, tras el
[conversor de temperaturas](https://github.com/JaimeDiaz1991/poc_claude_engineer).

- Web: https://bolometro.agentes-lab.workers.dev
- API: `GET /api/concerts`, `/api/bands`, `/api/bands/:slug`, `/api/bands/:slug/related`, `/api/styles` (ver más abajo)
- Publicación: automática con el job `deploy` de `.github/workflows/ci.yml` en cada push a `main`.
  A mano (respaldo): `./scripts/publish.sh` (`scripts/publicar.sh` se mantiene como alias porque el despachador de
  agentes-lab todavía lo llama)

## Arquitectura

Un [Cloudflare Worker](https://developers.cloudflare.com/workers/) con assets estáticos:

- `worker/`: el Worker. Atiende `/api/*`, `/sitemap.xml` y `/robots.txt`, inyecta el SEO por ruta en el HTML de
  `/bands/:slug` y `/styles/:slug`, y delega el resto en los assets (`env.ASSETS`). No conoce ningún grupo: lee de
  `worker/repository.js`, alimentado por `worker/data-index.generated.js` (lo genera `npm run build:data` a partir de
  `data/`, no se versiona; corre solo antes de `test`, `build` y `check:worker`).
- `web/`: el front, en ES modules (solo i18next en runtime), construido con [Vite](https://vite.dev/) en `dist/`.
  Rutas con History API: `/` (próximos conciertos con filtros), `/bands/:slug` (ficha del grupo y grupos relacionados)
  y `/styles/:slug` (grupos y conciertos de un estilo). Pide los datos a la API y los pinta con `createElement`/`textContent`.
  `view.js` (datos → modelo de vista) está separado de `render.js` (DOM); los textos salen de `i18n.js` (i18next) y `locales/*.json`.
- `src/` (Python): valida los JSON de `data/` (fechas, horas, campos obligatorios, URLs https).

### Idiomas de la interfaz

El código está en inglés; la interfaz se traduce con [i18next](https://www.i18next.com/): `es` (por defecto) y `en`.
El idioma sale de la elección guardada (`localStorage`, clave `bolometro.lang`), luego del idioma del navegador y,
si no está soportado, de `es`. Hay un selector de idioma en la página. Los datos (ciudades, recintos, URLs) no se traducen.

Añadir un idioma: copiar `web/src/locales/es.json` a `<idioma>.json` y traducirlo, añadirlo a `SUPPORTED`
(`web/src/i18n.js`) y como `<option value="<idioma>" lang="<idioma>">` en el selector de `web/index.html`.

### API (`GET`/`HEAD`, JSON)

| Ruta | Contenido |
|---|---|
| `/api/concerts?band=&style=&city=&from=&to=` | Próximos conciertos de todos los grupos (fecha >= hoy en Europe/Madrid), ordenados por fecha, hora (sin hora al final del día) y ciudad; cada uno con `band: {slug, name}`. `style` incluye sus descendientes, `city` ignora mayúsculas y acentos, `to` es inclusivo y `from` nunca es anterior a hoy; `artist`, `updated_on` y `sources` solo se rellenan si la consulta es de un único grupo; fechas inválidas → `400`. |
| `/api/bands` | Lista de grupos `{slug, name, styles}`. |
| `/api/bands/:slug` | Un grupo con sus próximos conciertos y grupos relacionados; slug desconocido → `404`. |
| `/api/bands/:slug/related` | Hasta 5 grupos relacionados con `score` y `reasons` (mismo estilo principal, estilos compartidos, misma ciudad en 90 días). |
| `/api/styles` | Catálogo de estilos. |

Las URLs que no son `https://` se descartan o pasan a `null`. Cada `200` lleva `ETag` (SHA-256 del cuerpo) y responde `304`
a `If-None-Match`; `cache-control: public, max-age=60, s-maxage=600, stale-while-revalidate=86400`. Los errores no se cachean.
Otro método → `405` con `Allow: GET, HEAD`; otra ruta `/api/*` → `404` JSON (`{"error": "Not found"}`).
Todas las respuestas JSON llevan `x-content-type-options: nosniff`. Formato de `data/*.json`: ver `data/README.md`.

### SEO

`/bands/:slug` y `/styles/:slug` salen con `title`, `description`, `canonical` y `og:*`/`twitter:*` propios (slug desconocido:
`200` + `noindex`, el front pinta el 404). `/sitemap.xml` y `/robots.txt` se generan desde los datos. El origen vive en `web/src/site.js`.

### Añadir un grupo

Con la plantilla [`docs/plantilla-alta-grupo.md`](docs/plantilla-alta-grupo.md): se crea `data/bands/<slug>.json` y,
al desplegar, aparece solo en la API, el sitemap y la web (no hay que tocar código).

## Desarrollo

Requisitos: Python 3.12 y Node (versión en `.nvmrc`).

```sh
python3 -m pip install -r requirements-dev.txt
npm ci

python3 -m pytest -q   # validación de data/ y del esqueleto del proyecto
npm test               # Worker y front (vitest)
npm run build          # front en dist/
npm run dev            # build + wrangler dev en http://localhost:8787
npm run check:worker   # empaqueta el Worker sin desplegar (lo mismo que el CI)
npm run test:e2e:install  # una vez: descarga Chromium para Playwright
npm run test:e2e       # accesibilidad: Playwright + axe (WCAG 2.2 AA) contra wrangler dev --local
```

## Agentes

| Agente | Rol | Puede editar |
|---|---|---|
| `planificador` | Convierte el ticket en un plan (`notas/plan.md`) | Solo notas |
| `investigador` | Busca datos reales en la web y los guarda con su fuente | `data/` y notas |
| `programador` | Implementa en Python o JS con tests primero | Sí |
| `revisor` | Revisa con contexto limpio y da veredicto | No |
