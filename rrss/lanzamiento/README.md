# Carrusel de lanzamiento (BOLO-206)

## Antes, una vez (manual)
Cuenta en plan Workers Free; token con permiso Workers AI (Read y Edit); `CLOUDFLARE_ACCOUNT_ID` y `CLOUDFLARE_API_TOKEN` en el entorno (nunca en el repo).

## Generar
1. `npm ci` y, si falta, `npx playwright install chromium`.
2. `npm run rrss:fondos -- --dry-run` enseña prompts y neuronas sin llamar a la red.
3. `npm run rrss:fondos` (modelo 4b, ~230 neuronas por fondo). Para la versión final, `-- --final` (9b, ~1450; 8.700 los seis, casi todo el día; tope 9.000).
4. `npm run rrss:lanzamiento` deja los 6 JPEG en `rrss/lanzamiento/salida/`. Sin fondos en `fondos/` usa los de reserva.

Las listas salen de `data/` y de la fecha del día: generar justo antes de publicar.

## Subir
1. Revisar cada fondo: sin letras, logos, personas reconocibles ni colores ajenos a la marca.
2. Nueva publicación, seleccionar los 6 JPEG en orden, formato 4:5.
3. Pegar el pie de `pie.txt` y poner el texto alternativo de cada diapositiva.
4. Si algún fondo parece fotorrealista, activar «Añadir etiqueta de IA».
5. Publicar y borrar la publicación provisional del 13-12.

Sin probar contra la API real: la primera ejecución debe confirmar nombres de modelos, formato y coste.
