# Resultado BOLO-48 (programador): QA de favoritos

## Hecho
- Helper `tests-js/helpers/favorites-e2e.js` (vitest no lo recoge: `include` es `tests-js/**/*.test.js`).
- `tests-js/favorites-e2e.test.js` (14), `favorites-edge.test.js` (17), `favorites-a11y.test.js` (10). Estables en 3 ejecuciones seguidas; usan fake timers para toasts.
- `docs/plan-pruebas-favoritos.md` (matriz, limitaciones, checklist manual) y enlace en `CLAUDE.md`.
- axe-core 4.14.1 (versión exacta, devDependency): instala, `npm ci` pasa y funciona en happy-dom (sin `color-contrast` ni `region`).

## Bugs encontrados
| Severidad | Bug | Estado |
|---|---|---|
| Alto (accesibilidad) | `<time class="date-block" aria-label>` en las tarjetas de concierto: axe `aria-prohibited-attr`. Con los hijos `aria-hidden`, algunos lectores ignoran el aria-label y la fecha no se anuncia. | Corregido en `web/src/render.js` (`role="group"`) con test en `tests-js/render.test.js` |

No hay bugs críticos ni altos abiertos. No se encontraron fallos en la lógica de favoritos.

## Pendiente
- Checklist manual (Safari/ITP, móvil real, lectores de pantalla, Lighthouse): ver `docs/plan-pruebas-favoritos.md`.
- Limitación conocida (no es bug): ITP de Safari puede borrar favoritos tras 7 días sin visita.

## Verificación
`npm test` en verde, `npm run build` ok, `python3 -m pytest -q` 214 passed, `npm ci` ok. Sin commit, `VERSION` y Jira intactos.
