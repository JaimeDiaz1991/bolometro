# Plan BOLO-41: diseño del componente de favorito y pantalla "Mis favoritos"

## Objetivo
Entregar una especificación de diseño (`docs/favoritos-diseno.md`, sin Figma en modo autónomo), auditar el código de BOLO-39 frente a ella y aplicar los ajustes mínimos de CSS/JS con tests.

## Auditoría previa (código actual)
- OK: `.fav` 44x44, `aria-pressed` + `aria-label` dinámico, glifo distinto por estado (♥/♡), `:focus-visible` 3px, toast `role=status`/`alert` con Deshacer, pausa al hover/foco, nota de almacenamiento, aviso de error en la vista, tokens claro/oscuro.
- Huecos: (1) no hay estilo `:hover` en `.fav`; (2) sin microanimación ni `prefers-reduced-motion` para `.fav` y el toast; (3) sin estado visual de error en el botón (al fallar solo sale toast); (4) la lista `/favorites` no muestra el próximo concierto por grupo ni el estado de «quitar» con deshacer visible; (5) texto `noConcertsFavorites` es «Tus favoritos no tienen conciertos próximos.» y el ticket pide «Tus grupos favoritos no tienen conciertos próximos» (es y en); (6) contraste sin documentar (verificar `--accent` #b93c0a sobre #fff y `--on-accent` sobre acento en claro y oscuro, `--text-muted`, borde `--border` >=3:1); (7) el toast no tiene `aria-atomic` ni margen seguro en móvil (`env(safe-area-inset-bottom)`).

## Pasos
1. Escribir `docs/favoritos-diseno.md`: tokens usados (colores, radios, sombras, 44px), tabla de estados del botón (inactivo, activo, hover, focus, pressed, error, deshabilitado no aplica) con glifo, colores y contraste calculado; microanimación (scale 1 -> 1.2 -> 1, 200 ms, solo con `no-preference`); ubicaciones (ficha, tarjeta de concierto, directorio/resultados, lista de favoritos) con wireframes ASCII móvil y escritorio; toast con Deshacer (5 s, 10 s en error, pausa en hover/foco, posición); pantalla Mis favoritos (lista con próximo concierto, enlace a ficha, quitar); estado vacío con grupos populares; filtro «Solo favoritos» y su vacío; mensajes (nota de dispositivo, error de guardado); especificación a11y (etiquetas, orden de foco, contraste, área táctil, anuncios); tabla de textos es/en; sección «Validación»: revisión por el equipo (no hay 5 usuarios en modo autónomo), checklist y lo pendiente.
2. CSS en `web/src/styles.css`: `.fav:hover` (fondo `--surface-next`, borde acento); `.fav-on:hover`; `.fav.fav-error` (borde 2px acento + `aria-invalid` no, solo clase); animación `fav-pop` y transición del toast dentro de `@media (prefers-reduced-motion: no-preference)`; con `reduce` sin animaciones; `padding-bottom: env(safe-area-inset-bottom)` en `.toast`.
3. JS `web/src/favorite-button.js`: en fallo de `toggle`, añadir clase `fav-error` al botón (se quita en el siguiente click o tras 3 s) además del toast; añadir clase `fav-pop` al activar (se retira en `animationend`). Sin `innerHTML`.
4. `web/src/toast.js`: `aria-atomic="true"` en el contenedor.
5. `web/src/favorites-view.js`: mostrar bajo cada grupo el próximo concierto (fecha, ciudad) a partir de `data.concerts` (ya cargado; texto con clave nueva `favoritesNext` / `favoritesNoNext`); mantener enlace a ficha y botón de quitar.
6. Locales `es.json`/`en.json`: `noConcertsFavorites` -> «Tus grupos favoritos no tienen conciertos próximos.» / «Your favorite bands have no upcoming concerts.»; claves nuevas del paso 5. Comprobar paridad es/en.
7. Actualizar `CLAUDE.md` (una línea: `docs/favoritos-diseno.md`) y enlazar desde `docs/favoritos-decisiones.md`.

## Tests (vitest, `tests-js/`, happy-dom)
- `favorite-button.test.js`: fallo de guardado -> botón con `fav-error` y toast `role=alert`; al activar queda `fav-pop` y se retira con `animationend`; `aria-pressed`/`aria-label` siguen correctos.
- Nuevo `favorites-design.test.js`: lee `styles.css` y comprueba `.fav` con `min-width/min-height: 44px`, `:hover`, `:focus-visible`, que toda `animation`/`transition` de `.fav` y `.toast` está bajo `prefers-reduced-motion: no-preference`; calcula ratios de contraste con los tokens (texto >=4.5:1, borde/foco >=3:1, claro y oscuro).
- `favorites-view` (existente o nuevo): próximo concierto por grupo, vacío con sugerencias, quitar desde la lista y deshacer; filtro `?fav=1` sin conciertos muestra el texto nuevo.
- Test de paridad de claves es/en (si no existe ya).
- Final: `npm test` y `python3 -m pytest -q`.

## Datos de internet
No hacen falta. No interviene el `investigador`.

## Riesgos y dudas
- Criterio «validado con 5 usuarios» no es posible en autónomo: se documenta como revisión por el equipo y se deja la prueba con usuarios como pendiente explícito.
- Cambiar el texto de `noConcertsFavorites` puede romper tests existentes: actualizarlos.
- El próximo concierto depende de que `/api/concerts` traiga todos los favoritos; si falla, mostrar solo el nombre (sin romper).
- Los ratios de contraste se calculan, no se miden en navegador; recomendar revisión visual.
- Sin push, merge, despliegue ni cambio de `VERSION` (lo hace el despachador).
