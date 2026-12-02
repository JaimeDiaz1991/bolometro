# Bolómetro 🎸

Rastreador de conciertos: qué artistas tocan, dónde y cuándo.

Lo desarrolla de forma autónoma un equipo de agentes de Claude Code (planificador → investigador → programador → revisor)
a partir de los tickets del proyecto Jira `BOLO`. Es el segundo proyecto del laboratorio de agentes, tras el
[conversor de temperaturas](https://github.com/JaimeDiaz1991/poc_claude_engineer).

- Web: https://bolometro.agentes-lab.workers.dev
- API: `GET /api/concerts`
- Publicación: automática con el job `deploy` de `.github/workflows/ci.yml` en cada push a `main`.
  A mano (respaldo): `./scripts/publish.sh` (`scripts/publicar.sh` se mantiene como alias porque el despachador de
  agentes-lab todavía lo llama)

## Arquitectura

Un [Cloudflare Worker](https://developers.cloudflare.com/workers/) con assets estáticos:

- `worker/`: el Worker. Atiende `/api/*` y delega el resto en los assets (`env.ASSETS`).
  Los datos de `data/` se empaquetan con el Worker en cada despliegue.
- `web/`: el front, en ES modules sin librerías, construido con [Vite](https://vite.dev/) en `dist/`.
  Pide los conciertos a la API y los pinta con `createElement`/`textContent`.
  `view.js` (datos → modelo de vista) está separado de `render.js` (DOM); los textos salen de `i18n.js` (i18next) y `locales/*.json`.
- `src/` (Python): valida los JSON de `data/` (fechas, horas, campos obligatorios, URLs https).

### Idiomas de la interfaz

El código está en inglés; la interfaz se traduce con [i18next](https://www.i18next.com/): `es` (por defecto) y `en`.
El idioma sale de la elección guardada (`localStorage`, clave `bolometro.lang`), luego del idioma del navegador y,
si no está soportado, de `es`. Hay un selector de idioma en la página. Los datos (ciudades, recintos, URLs) no se traducen.

Añadir un idioma: copiar `web/src/locales/es.json` a `<idioma>.json` y traducirlo, añadirlo a `SUPPORTED`
(`web/src/i18n.js`) y como `<option value="<idioma>" lang="<idioma>">` en el selector de `web/index.html`.

### `GET /api/concerts` (también `HEAD`)

Próximos conciertos (fecha >= hoy en Europe/Madrid), ordenados por fecha, hora (sin hora al final del día) y ciudad.
Las URLs que no son `https://` se descartan (`sources[]`) o pasan a `null` (`ticket_url`, `source`).
Responde `200` con `cache-control: public, max-age=300`:

```json
{ "artist": "Itaca Band", "updated_on": "2026-12-02", "today": "2026-12-02",
  "sources": ["https://..."],
  "concerts": [{ "date": "2027-02-05", "time": null, "city": "Burgos", "venue": "Andén 56",
                 "ticket_url": "https://...", "source": "https://..." }] }
```

Otro método → `405` con `Allow: GET, HEAD` (`{"error": "Method not allowed"}`); otra ruta `/api/*` (incluidas
`/api/concerts/` y la antigua ruta en español) → `404` JSON (`{"error": "Not found"}`).
Todas las respuestas JSON llevan `x-content-type-options: nosniff`. Formato de `data/*.json`: ver `data/README.md`.

## Desarrollo

Requisitos: Python 3.12 y Node (versión en `.nvmrc`).

```sh
python3 -m pip install -r requirements-dev.txt
npm ci

python3 -m pytest -q   # validación de data/
npm test               # Worker y front (vitest)
npm run build          # front en dist/
npm run dev            # build + wrangler dev en http://localhost:8787
npm run check:worker   # empaqueta el Worker sin desplegar (lo mismo que el CI)
```

## Agentes

| Agente | Rol | Puede editar |
|---|---|---|
| `planificador` | Convierte el ticket en un plan (`notas/plan.md`) | Solo notas |
| `investigador` | Busca datos reales en la web y los guarda con su fuente | `data/` y notas |
| `programador` | Implementa en Python o JS con tests primero | Sí |
| `revisor` | Revisa con contexto limpio y da veredicto | No |
