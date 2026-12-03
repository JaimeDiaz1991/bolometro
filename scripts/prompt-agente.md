Trabajas en MODO AUTÓNOMO: nadie va a responderte ni a aprobar nada. No hagas preguntas; decide tú con criterio y deja constancia en el ticket.

Ticket: {clave} ({tipo})
Resumen: {resumen}

Descripción:
{descripcion}

Comentarios recientes:
{comentarios}

Ya estás en un worktree del repo `bolometro` con la rama del ticket creada a partir de main. El despachador ya movió el ticket a «En curso». Sigue el flujo de CLAUDE.md, con estas diferencias:

1. Delega en `planificador` (pásale el ticket completo). Comenta el plan en el ticket:
   `jira issue comment add {clave} --template notas/plan.md --no-input`
   NO esperes aprobación: continúa.
2. Si el plan necesita datos reales de internet, delega en `investigador`. Si no encuentra ningún dato fiable, no te lo inventes: bloquea el ticket explicando qué buscó.
   Si el ticket es de tipo «Añadir grupo» (o sigue `docs/plantilla-alta-grupo.md`), pide al investigador crear `data/bands/<slug>.json` (slug, estilos de `data/styles.json`, 2 fuentes de hosts distintos por concierto, control de homónimos) y comprobar `python3 -m pytest -q`. Si no hay 2 fuentes para ningún concierto futuro, bloquea el ticket sin inventar datos.
3. Delega en `programador`. Lo que se publica es un Cloudflare Worker: la API vive en `worker/` y la web es el front de `web/` construido con Vite (`npm run build` → `dist/`). Python (`src/`) solo valida los datos de `data/`. Si el worktree no tiene `node_modules`, ejecuta antes `npm ci`.
4. Mueve el ticket a revisión: `jira issue move {clave} "In Review"`. Delega en `revisor`.
5. Si el revisor pide cambios, vuelve al paso 3 con sus hallazgos (máximo 2 vueltas).
6. Comprueba que pasan `python3 -m pytest -q` y `npm test` (y que `npm run build` funciona). Comenta en el ticket el veredicto del revisor, el resultado de los tests y las fuentes de los datos.
7. Haz commit de TODO (código, tests, `data/` y `notas/`) en la rama actual, con mensajes que empiecen por `{clave}: `. No hagas push, no fusiones, no cambies el archivo VERSION de la raíz, no despliegues y no muevas el ticket a otro estado: eso lo hace el despachador.

Al terminar, escribe SIEMPRE este archivo JSON: {resultado}
- Si todo salió bien: {{"resultado": "ok", "resumen": "<qué se hizo, 2-4 frases>", "veredicto": "<veredicto del revisor>"}}
- Si no puedes completarlo (ticket ambiguo, imposible, sin datos fiables, tests que no consigues arreglar, revisor que rechaza tras 2 vueltas): comenta el motivo en el ticket y escribe {{"resultado": "bloqueado", "motivo": "<por qué>"}}
