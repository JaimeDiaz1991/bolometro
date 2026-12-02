# Bolómetro 🎸

Rastreador de conciertos: qué artistas tocan, dónde y cuándo.

Lo desarrolla de forma autónoma un equipo de agentes de Claude Code (planificador → investigador → programador → revisor)
a partir de los tickets del proyecto Jira `BOLO`. Es el segundo proyecto del laboratorio de agentes, tras el
[conversor de temperaturas](https://github.com/JaimeDiaz1991/poc_claude_engineer).

- Web: https://bolometro.agentes-lab.workers.dev
- Tests: `python3 -m pytest -q`
- Publicar a mano: `./scripts/publicar.sh` (lo hace el despachador al cerrar cada ticket)

| Agente | Rol | Puede editar |
|---|---|---|
| `planificador` | Convierte el ticket en un plan (`notas/plan.md`) | Solo notas |
| `investigador` | Busca datos reales en la web y los guarda con su fuente | `data/` y notas |
| `programador` | Implementa en Python con tests primero | Sí |
| `revisor` | Revisa con contexto limpio y da veredicto | No |
