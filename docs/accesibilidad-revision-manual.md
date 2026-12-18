# Revisión manual de accesibilidad (WCAG 2.2 AA)

Complementa los tests automáticos (`npm run test:e2e`: axe, áreas táctiles, reflow y foco). Cada punto indica
rutas, pasos y resultado esperado. Rellena la fecha y el revisor (un alias, sin datos personales).

Ojo (BOLO-233): los e2e corren con datos sintéticos (`e2e/fixtures/data`) y la fecha fija `E2E_NOW`; no ven los textos
largos ni los casos raros de `data/`. La revisión manual se hace contra los datos reales (`npm run dev` o producción).

Rutas a revisar: `/`, `/bands/<slug>`, `/styles/<slug>`, `/conciertos/<slug>`, `/favorites`, `/accesibilidad`.
Estado de la declaración (`/accesibilidad`): conformidad parcial hasta cerrar esta lista.

| # | Punto | Pasos | Resultado esperado | Automático | Fecha | Revisor |
|---|-------|-------|--------------------|------------|-------|---------|
| 1 | Foco visible y orden | Recorrer con Tab cada ruta | Siempre hay un anillo de foco visible; el orden sigue la lectura | Parcial: foco no tapado (`e2e/target-size.spec.js`) | | |
| 2 | VoiceOver, Safari macOS | Cmd+F5; navegar por encabezados, regiones y botones | Un solo h1; los botones de cada concierto dicen grupo, sala, ciudad y fecha; el aviso «Enlace copiado» se anuncia | Nombres: `e2e/aria.spec.js` | | |
| 3 | VoiceOver, iOS | Ajustes > Accesibilidad; rotor de encabezados y enlaces | Igual que en macOS; el calendario se maneja por días | No | | |
| 4 | NVDA, Firefox y Chrome (Windows) | Lista de encabezados (H), botones (B), formularios (F) | Filtros etiquetados; el calendario anuncia mes y día pulsado | Parcial: `e2e/aria.spec.js` | | |
| 5 | Zoom 400 % y reflow | Zoom 400 % o ventana de 320 px | Sin scroll horizontal ni contenido cortado | Sí: reflow 320 px | | |
| 6 | Áreas táctiles 24x24 | Móvil real, pulsar botones y enlaces | Sin pulsaciones erróneas | Sí: `target-size.spec.js` y axe | | |
| 7 | Foco no tapado por el aviso de analítica | Borrar el almacenamiento, tabular con el aviso abierto | El elemento enfocado siempre se ve | Sí: `target-size.spec.js` | | |
| 8 | Claro y oscuro | Cambiar el tema del sistema | Texto legible, controles deshabilitados incluidos | Sí: axe en 4 proyectos | | |
| 9 | `prefers-reduced-motion` | Activar «Reducir movimiento» | Sin animaciones ni transiciones | Config (`reducedMotion`) | | |
| 10 | Idioma ES/EN | Cambiar el idioma en el selector | `lang` de la página, título y textos cambian a la vez | Parcial: axe «home in English» | | |
| 11 | Teclado sin trampas | Usar solo teclado, incluido el calendario | Se puede entrar y salir de todo; Escape cierra lo que se abra (menú «⋯» y diálogo de compartir, BOLO-93) | Parcial: `native-ui.spec.js` | | |

Los hallazgos de impacto moderate o minor de axe aparecen como anotaciones en el informe de Playwright y se
trasladan a «Limitaciones conocidas» de la declaración.

## Menú «Más acciones» de la tarjeta (BOLO-67)
- El botón «⋯» es un disclosure (`aria-expanded`, `aria-controls`), no un `role="menu"`: Tab recorre las opciones.
- BOLO-93: el menú es un `popover=auto` nativo (Esc, clic fuera y un solo menú abierto los gestiona el navegador) y Compartir, sin `navigator.share`, abre un `<dialog>` modal por tarjeta: Esc lo cierra, el foco vuelve al botón «⋯» y «Enlace copiado» se anuncia dentro del diálogo (`role="status"`). Comprobar a mano en Safari y Firefox (anclaje del menú, vuelco en 375 px) y que Tab fuera del menú no lo cierra (comportamiento nuevo, esperado).
- Comprobar con lector de pantalla: el nombre empieza por «Más acciones»; Escape cierra y devuelve el foco al botón; tras «Compartir» se anuncia el resultado en la región viva.
- Comprobar que la cabecera de mes sticky no tapa el elemento enfocado (WCAG 2.4.11) y que el contraste es AA en claro y oscuro.

## Cerca de mí y mapa (BOLO-74)
- Comprobar con lector de pantalla que el estado de «Cerca de mí» (`role="status"`) se anuncia tras pulsar, que los pines del mapa (`role="button"`, `aria-pressed`) se activan con Intro y Espacio y que el foco vuelve al pin o al botón «Mapa» al repintar. La lista sigue siendo la alternativa textual del mapa.

## Pendiente manual (BOLO-112, cartel)

Nada de esta lista se ha ejecutado todavía.

| Navegador o prueba | Qué comprobar | Resultado |
|---|---|---|
| Safari (macOS e iOS) | Anillo de foco, hojas inferiores (cierre al pulsar el fondo), menú sin anclaje, precarga de fuentes | |
| Firefox | Selects nativos, chips alcanzables con teclado y desplazamiento, barra y meses fijos | |
| VoiceOver y NVDA | Carga, datos antiguos y recuento tras filtrar se anuncian una sola vez | |
| Dispositivos reales | Áreas táctiles, safe-area, capturas | |
| Tema oscuro | Contraste visual del cartel completo | |
| Rendimiento | INP, CLS y LCP | |
