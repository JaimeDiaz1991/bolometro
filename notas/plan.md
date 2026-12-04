# Plan BOLO-86 (épico) — primer tramo

El épico exige migrar a Astro/Hono, medir Core Web Vitals reales y páginas por concierto. La ADR 0001 (BOLO-87) lo deja
«propuesto, condicionado a prototipos y a validación humana», así que NO se migra de framework en modo autónomo.
Se entrega un tramo seguro y reversible:

1. HTML útil sin JS en `/bands/:slug`: el Worker rellena el `<noscript>` con nombre y próximos conciertos (escapado).
2. CSS nativo moderno: `@layer tokens, base` y `@view-transition` entre documentos (solo con movimiento permitido).

Pendiente (subtareas sugeridas): decisión humana sobre Astro vs. prerender, HTML en `/` y `/styles/:slug`, página por concierto
con JSON-LD Event, Speculation Rules (sin script inline), nesting/container queries/oklch, Lighthouse/axe en CI, medición p75.
