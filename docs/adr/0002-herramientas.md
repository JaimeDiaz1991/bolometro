# ADR 0002: herramientas de desarrollo (BOLO-95)

Estado: propuesto

## Contexto

El proyecto ya usaba Vite 8 y Vitest 5, pero no tenía linter, formateador ni comprobación de tipos. El código es JS con ES modules y
se empaqueta con Vite (front) y wrangler/esbuild (Worker). Se valoraron Vite+ (`vp`) y el modo navegador de Vitest.

## Decisión

- Añadir Oxlint (reglas `correctness` como error), Oxfmt y TypeScript (versiones exactas) como devDependencies.
- TypeScript estricto (`strict`, `noUncheckedIndexedAccess`), sin `any`, con migración gradual: `web/src/format.ts` y `web/src/shared/paths.ts`
  ya son TS; el resto sigue en JS (`allowJs`, sin `checkJs`). Los imports usan la extensión `.ts`; Vite, Vitest y esbuild la entienden.
- Oxfmt solo se aplica a ficheros TS y de configuración nuevos (`format:check` limitado a ellos) para no reformatear todo el repo.
- `npm run check` encadena lint, tipos, tests y build. CI ejecuta lint, format:check y typecheck en el job `tests`; un hook `pre-commit`
  (activado por `prepare`, `prepare` no falla ni hace ruido sin git; el hook se omite sin `node_modules`; `typecheck` solo cubre `web/src`) hace lo mismo en local.
- NO adoptar Vite+ por ahora: es una capa nueva sobre las mismas herramientas, con poco margen de ganancia (el proyecto ya usa Vite/Vitest
  directamente) y más riesgo de cambios en `wrangler`, CI y scripts del despachador. Revisable cuando madure.
- NO adoptar Vitest browser mode por ahora: happy-dom cubre los tests de DOM, Playwright + axe (`e2e/`) cubre el navegador real, y el modo
  navegador exigiría instalar un navegador en cada ejecución de `npm test` y en CI.

## Consecuencias

- Los errores de estilo y de tipos se detectan en segundos (Oxlint y tsc nativo) antes de llegar a revisión.
- Hay dos mundos (JS y TS) durante la migración; los tipos de los módulos JS importados se infieren y son débiles.
- Algunas reglas se silencian con comentario donde cambiar el código alteraría el comportamiento (`no-unsafe-finally` en `web/src/app.js`).
- Queda pendiente migrar más módulos a TS y ampliar Oxfmt cuando se decida reformatear el resto.
