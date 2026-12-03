# Diseño del favorito (BOLO-41)

Especificación de diseño sin Figma (modo autónomo). Implementado sobre BOLO-39; decisiones de producto en `favoritos-decisiones.md`.

## Tokens
Colores `--accent`, `--on-accent`, `--surface-next`, `--border`, `--text-muted`, `--focus` (claro y oscuro, en `web/src/styles.css`); radio `--radius-pill`; área táctil mínima 44x44 px.

## Estados del botón (`.fav`)
| Estado | Glifo | Aspecto |
|---|---|---|
| Inactivo | ♡ | transparente, icono `--accent`, borde 1px `--border` |
| Activo (`aria-pressed=true`) | ♥ | fondo `--accent`, icono `--on-accent` |
| Hover | igual | fondo `--surface-next`, borde `--accent` (activo: se mantiene el relleno) |
| Foco (`:focus-visible`) | igual | contorno 3px `--focus`, desfase 2px |
| Pulsado | ♥ | microanimación `fav-pop`: escala 1 → 1,2 → 1 en 200 ms |
| Error de guardado | sin cambio | clase `fav-error`: borde 2px `--accent` durante 3 s, más toast `role=alert` (10 s) |
| Deshabilitado | no aplica | |

Animaciones y transiciones solo con `prefers-reduced-motion: no-preference`.

## Contraste
Calculado con los tokens (test `tests-js/favorites-design.test.js`): acento sobre fondo/superficie y `--on-accent` sobre acento >= 4,5:1; `--text-muted` >= 4,5:1; `--border` y `--focus` >= 3:1, en claro y oscuro. No se ha medido en navegador: conviene revisión visual.

## Ubicaciones
Ficha del grupo, tarjeta de concierto, directorio/resultados y lista `/favorites`. El corazón va a la derecha del nombre.

```
Móvil                       Escritorio
[ Los Uno            ♡ ]    [ Los Uno ........ 12 jun · Madrid  ♡ ]
[ 12 jun · Madrid      ]
```

## Toast con Deshacer
Abajo y centrado, 5 s (10 s en error), se pausa con hover/foco, `aria-atomic="true"`, margen inferior con `env(safe-area-inset-bottom)`. `role=status`; en error `role=alert`.

## Mis favoritos (`/favorites`)
Lista de grupos con enlace a la ficha, el próximo concierto (fecha y ciudad, o «Sin conciertos próximos.») y botón para quitar con Deshacer en el toast. Vacío: texto y 5 grupos sugeridos. Filtro «Solo favoritos» en la agenda (`?fav=1`); sin conciertos: «Tus grupos favoritos no tienen conciertos próximos.»

## Mensajes
Nota de dispositivo: «Los favoritos se guardan en este dispositivo y navegador.» Error de guardado: `favoritesSaveError`. Textos es/en en `web/src/locales/`.

## Accesibilidad
Etiqueta dinámica («Añadir/Quitar X de favoritos»), `aria-pressed`, glifo distinto por estado (no solo color), orden de foco natural (enlace, corazón), anuncios por toast.

## Validación
Revisión por el equipo con checklist (estados, contraste, foco, movimiento reducido). Pendiente: prueba con 5 usuarios reales (no posible en modo autónomo) y revisión visual en navegador.
