# Plan BOLO-95: herramientas (Vite 8, Oxlint/Oxfmt, TypeScript estricto, Vitest)

## Estado
- Ya en Vite 8.4.1 y Vitest 5.1.2; sin linter, formateador ni TypeScript.

## Decisiones
- Vite+ 1.0 (`vp`): valorado, NO adoptado ahora (docs/adr/0002-herramientas.md). Revisable.
- Vitest browser mode: no se adopta (happy-dom + Playwright e2e cubren; requeriría navegador en CI). Queda en el ADR.
- Python (build/publicar) se queda.
- Oxfmt solo a ficheros TS y de config nuevos; Oxlint a web/ worker/ scripts/ tests-js/ e2e/.

## Pasos
1. devDeps `oxlint`, `oxfmt`, `typescript` (versiones exactas, últimas estables en npm). `.oxlintrc.json` (correctness como error). Scripts `lint`, `format:check`, `typecheck`, `check`.
2. Arreglar errores de Oxlint sin cambiar comportamiento.
3. `tsconfig.json` estricto (strict, noImplicitAny, noUncheckedIndexedAccess, allowImportingTsExtensions, noEmit).
4. Migrar a TS `web/src/format.js` (fechas y precio) y `web/src/shared/paths.js`, exportando tipo `Price`; actualizar imports/tests. 0 `any`.
5. Hook `.githooks/pre-commit` (lint + format:check + typecheck) con script `prepare` (`git config core.hooksPath .githooks`, silencioso sin git).
6. CI: pasos lint, format:check, typecheck en el job `tests`.
7. ADR `docs/adr/0002-herramientas.md` y nota en CLAUDE.md.
8. Verificar npm test, npm run build, pytest.
