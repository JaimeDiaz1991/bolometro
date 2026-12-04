# Plan BOLO-70: aviso de analítica menos intrusivo

1. `consent.js`: snooze de 14 días (`bolometro.analytics-snooze.v1`); decidir lo limpia.
2. `consent-banner.js`: el aviso solo sale al marcar el primer favorito (evento `bolometro:favorite-added`) si no hay decisión ni espera. Barra inferior compacta; cerrar/Esc = «no por ahora».
3. Pie: enlace «Privacidad» y botón «Preferencias de analítica» para cambiar la decisión.
4. Página `/privacidad` (ES/EN, indexable, sitemap, `run_worker_first`, metas en `seo.js`).
5. Tests vitest y e2e actualizados; docs.
