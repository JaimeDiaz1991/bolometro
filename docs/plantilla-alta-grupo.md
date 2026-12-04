# Plantilla: Añadir grupo

Copia este texto en la descripción del ticket Jira (tipo `Tarea`, resumen «Añadir grupo: <nombre>»).

- **Nombre**: nombre oficial del grupo.
- **Slug propuesto**: kebab-case (`a-z`, `0-9`, guiones); será el nombre de `data/bands/<slug>.json`.
- **Estilo principal**: un `slug` de `data/styles.json`.
- **Estilos secundarios**: opcionales, también de `data/styles.json` (sin repetir el principal). Si falta un estilo, no se inventa: se propone en `notas/investigacion.md`.
- **Web y redes oficiales**: URLs `https://`.
- **Fuente principal**: URL de la agenda de conciertos.
- **Criterios de homónimo**: ciudad de origen, discográfica, años de actividad u otros datos para no confundirlo con otro grupo del mismo nombre.
- **Criterio de aceptación**:
  - `data/bands/<slug>.json` válido (`python3 -m pytest -q` en verde).
  - Solo conciertos futuros, cada uno con 2 fuentes de hosts distintos (`source` + `ticket_url` o `confirmed_by`).
  - Reprogramaciones y avisos del concierto: campo opcional `notes` (máx. 200 caracteres, sin HTML), no en `venue`.
  - Homónimos descartados registrados en `notas/investigacion.md`.
  - Si no hay 2 fuentes para ningún concierto futuro, el ticket se bloquea sin inventar datos.

Nota (BOLO-73): el buscador de la agenda enlaza «Sugiere un grupo» al formulario de issues de GitHub con el título «Band suggestion: <búsqueda>». Esos issues pueden usar esta plantilla para el alta.
