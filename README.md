# Bolómetro 🎸

Rastreador de conciertos: qué artistas tocan, dónde y cuándo.

Lo desarrolla de forma autónoma un equipo de agentes de Claude Code (planificador → investigador → programador → revisor)
a partir de los tickets del proyecto Jira `BOLO`. Es el segundo proyecto del laboratorio de agentes, tras el
[conversor de temperaturas](https://github.com/JaimeDiaz1991/poc_claude_engineer).

- Web: https://bolometro.agentes-lab.workers.dev
- API: `GET /api/conciertos`
- Publicar a mano: `./scripts/publicar.sh` (lo hace el despachador al cerrar cada ticket)

## Arquitectura

Un [Cloudflare Worker](https://developers.cloudflare.com/workers/) con assets estáticos:

- `worker/`: el Worker. Atiende `/api/*` y delega el resto en los assets (`env.ASSETS`).
  Los datos de `data/` se empaquetan con el Worker en cada despliegue.
- `web/`: el front, en ES modules sin librerías, construido con [Vite](https://vite.dev/) en `dist/`.
  Pide los conciertos a la API y los pinta con `createElement`/`textContent`.
  `vista.js` (datos → modelo de vista) está separado de `render.js` (DOM); los textos salen de `mensajes.js`.
- `src/` (Python): valida los JSON de `data/` (fechas, horas, campos obligatorios, URLs https).

### `GET /api/conciertos` (también `HEAD`)

Próximos conciertos (fecha >= hoy en Europe/Madrid), ordenados por fecha, hora (sin hora al final del día) y ciudad.
Las URLs que no son `https://` se descartan. Responde `200` con `cache-control: public, max-age=300`:

```json
{ "artista": "Itaca Band", "actualizado_el": "2026-12-02", "hoy": "2026-12-02",
  "fuentes": ["https://..."],
  "conciertos": [{ "fecha": "2027-02-05", "hora": null, "ciudad": "Burgos", "recinto": "Andén 56",
                   "url_entradas": "https://...", "fuente": "https://..." }] }
```

Otro método → `405` con `Allow: GET, HEAD`; otra ruta `/api/*` → `404` JSON.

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

El despliegue en Cloudflare se hace desde GitHub Actions al fusionar en `main` (job `deploy` de `.github/workflows/ci.yml`).
