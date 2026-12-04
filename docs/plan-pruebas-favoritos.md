# Plan de pruebas de favoritos (BOLO-48)

## Alcance
Los favoritos son solo de cliente (localStorage `bolometro.favorites.v1`, sin login) y la analítica es opt-in.
Este plan cubre lo automatizable con vitest + happy-dom y lo que debe revisar una persona en navegadores y dispositivos reales.
Un agente no puede dar por validados Safari/ITP ni lectores de pantalla: eso es la checklist manual.

## Cómo ejecutar
- Automáticos: `npm test` (corren también en CI). Solo favoritos: `npx vitest run tests-js/favorites-e2e.test.js tests-js/favorites-edge.test.js tests-js/favorites-a11y.test.js`.
- Helper común: `tests-js/helpers/favorites-e2e.js` (app real, API falsa y storage falso: normal, lleno o bloqueado).
- axe-core (devDependency exacta) corre sobre agenda, ficha y `/favorites`, sin `color-contrast` (happy-dom no calcula estilos; lo cubre `theme-contrast.test.js`) ni `region`.

## Matriz de cobertura
| Requisito | Cobertura |
|---|---|
| Añadir/quitar desde ficha, tarjeta de concierto y directorio | `favorites-e2e` |
| Deshacer tras añadir y tras quitar; toast de 5 s | `favorites-e2e` |
| Mismo grupo en varios sitios sincronizado | `favorites-e2e` |
| Pantalla `/favorites` (vacía, lista, próximo concierto, foco al quitar) | `favorites-e2e`, `favorites-a11y` |
| Filtro «Solo favoritos» (`?fav=1`), combinado con ciudad, vacío | `favorites-e2e` |
| Persistencia al recargar | `favorites-e2e` |
| Varias pestañas (evento `storage`) | `favorites-e2e` |
| Modo privado / storage bloqueado / lleno / recuperación | `favorites-edge` |
| Cupo de 200 | `favorites-edge` |
| Datos corruptos | `favorites-edge` |
| Grupo eliminado (purga) y `/api/bands` vacío o caído | `favorites-edge` |
| Sin red / API caída | `favorites-edge` |
| Semántica ARIA, nombres únicos, toast, foco | `favorites-a11y` |
| axe-core | `favorites-a11y` |
| Contraste | `theme-contrast.test.js` y checklist manual |
| Safari/ITP, móvil real, lectores de pantalla, tamaño táctil, movimiento | checklist manual |

## Limitaciones conocidas
- Safari ITP puede borrar el almacenamiento de script tras 7 días sin interacción: usuarios poco recurrentes pueden perder favoritos. Es una limitación de la plataforma; el texto `favoritesStorageNote` ya avisa de que se guardan en el dispositivo y navegador.
- happy-dom no emula layout, foco visible ni animaciones.

## Checklist manual
Marca cada casilla al probar y anota el resultado en el registro final.

### Safari (escritorio e iOS)
- [ ] Añadir favoritos, cerrar y reabrir: persisten.
- [ ] Navegación privada: añadir funciona, al cerrar la pestaña se borran; comprobar que no hay errores visibles raros.
- [ ] ITP: tras 7 días sin visitar, ver si se pierden; verificar que el aviso `favoritesStorageNote` es correcto y suficiente.
- [ ] App añadida a la pantalla de inicio (PWA): los favoritos de Safari no se comparten con la app; comprobar el comportamiento.
- [ ] Dentro de un iframe (si aplica): el almacenamiento puede estar particionado.

### Chrome, Firefox y Edge
- [ ] Persistencia tras reabrir el navegador.
- [ ] Modo incógnito/privado: funciona y se borra al cerrar.
- [ ] Cuota llena (rellenar localStorage desde la consola): aparece el aviso de error y la lista sigue en memoria.
- [ ] Borrar datos del sitio: vuelve el estado vacío sin errores.
- [ ] Dos pestañas abiertas: añadir en una se refleja en la otra (corazones y `/favorites`).

### Móvil real (iOS y Android) y escritorio
- [ ] Objetivo táctil del corazón >= 44 px.
- [ ] El toast no tapa controles importantes y «Deshacer» se puede pulsar.
- [ ] Navegación solo con teclado: foco visible, Enter/Espacio alternan el corazón, «Deshacer» alcanzable.
- [ ] Orientación vertical y horizontal.
- [ ] Zoom 200 % sin pérdida de contenido.
- [ ] `prefers-reduced-motion`: la animación `fav-pop` no se muestra.
- [ ] Contraste del corazón y del toast en tema claro y oscuro.

### Lector de pantalla
- [ ] VoiceOver (macOS e iOS), NVDA y TalkBack: se anuncia «añadido/quitado» y el estado pulsado.
- [ ] «Deshacer» alcanzable por teclado; el toast se pausa con el foco.
- [ ] Lista de favoritos legible (encabezados, lista, contador).
- [ ] Tras quitar un favorito en `/favorites`, el foco queda en un sitio razonable.

### Herramientas
- [ ] axe DevTools y Lighthouse de accesibilidad en `/`, una ficha y `/favorites` (con y sin favoritos).

## Registro de resultados
| Fecha | Navegador / dispositivo | Resultado | Incidencia |
|---|---|---|---|
|  |  |  |  |
