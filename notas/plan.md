# Plan BOLO-202: enlaces al repo tras la transferencia a la organización

## Objetivo
Cambiar toda referencia a `JaimeDiaz1991/bolometro` por `elbolometro/bolometro`.

## Hallazgos
- Solo hay dos apariciones (fuera de `.git`, `node_modules` y `dist`), ambas en `web/src/shared/accessibility.js`:
  - l. 2 `ISSUES_URL` -> `https://github.com/elbolometro/bolometro/issues/new`
  - l. 3 `MANUAL_REVIEW_URL` -> `https://github.com/elbolometro/bolometro/blob/main/docs/accesibilidad-revision-manual.md`
- `README.md:7` enlaza a `JaimeDiaz1991/poc_claude_engineer`: es otro repo, NO se toca.
- Usos de las constantes: solo `web/src/accessibility-view.js` y `tests-js/accessibility-view.test.js`
  (l. 34-35: comprueba que el href está en la página y que `ISSUES_URL` casa con `^https://github.com/.+/issues/new$`;
  pasa con cualquier dueño). `e2e/` no las usa. `MANUAL_REVIEW_URL` no tiene test.
- `search-box.js` ya no usa `ISSUES_URL` (enlaza a `/sugerir`); CLAUDE.md (BOLO-73) lo menciona aún, pero eso no
  contiene la cadena y queda fuera de este ticket.

## Pasos
1. En `web/src/shared/accessibility.js` sustituir `JaimeDiaz1991/bolometro` por `elbolometro/bolometro` en las dos constantes.
2. En `tests-js/accessibility-view.test.js` fijar las URLs nuevas para que una regresión se note:
   - `expect(ISSUES_URL).toBe("https://github.com/elbolometro/bolometro/issues/new")`
   - importar `MANUAL_REVIEW_URL`, `expect(hrefs).toContain(MANUAL_REVIEW_URL)` y
     `expect(MANUAL_REVIEW_URL).toBe("https://github.com/elbolometro/bolometro/blob/main/docs/accesibilidad-revision-manual.md")`.
3. Verificar: `grep -r "JaimeDiaz1991/bolometro" . --exclude-dir={.git,node_modules,dist}` sin salida.
4. `npm test` y `python3 -m pytest -q` en verde.

## Tests que lo demuestran
- `tests-js/accessibility-view.test.js` con las URLs nuevas fijadas.
- El grep del paso 3 vacío.

## Datos
No hacen falta datos de internet (no interviene el investigador).

## Riesgos / dudas
- GitHub redirige las URLs antiguas tras una transferencia, pero solo mientras no se cree otro repo
  `JaimeDiaz1991/bolometro`; por eso conviene cambiarlas.
- Fuera del alcance del grep: remoto git local, secretos de Actions y la config del despachador
  (`~/agentes-lab/scripts/despachador.py`) podrían seguir apuntando al dueño antiguo; que lo revise el orquestador.
