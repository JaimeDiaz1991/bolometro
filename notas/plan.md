# Plan BOLO-206: carrusel de lanzamiento de Instagram

## Objetivo
Generar sin coste 6 JPEG 1080x1350 (fondo FLUX.2 o de reserva + texto puesto por código) con pie y README, sin llamadas reales en esta ejecución.

## Estado encontrado
- `plugins/` NO existe: no hay `CONTRATOS.md` ni plantillas BOLO-132 en el worktree. Se crea lo mínimo y se avisa en el resumen.
- Reutilizable: `scripts/rrss-perfil.mjs` (lectura de tokens, Anton en base64, Playwright, test con `skipIf`), `scripts/generar-capturas.mjs` (web real desde `dist/` sin servidor, con `runnerImport` de `worker/index.js`), `scripts/color.mjs`.
- Lenguaje: Node ESM (`.mjs`), solo `fetch`/`FormData` nativos y `@playwright/test`. Sin dependencias nuevas.

## Archivos
Genéricos (nada de Bolómetro: marca, textos y rutas entran por parámetro):
- `plugins/rrss-autopiloto/CONTRATOS.md`: contrato de entrada (`prompts.json`, plantillas), salida (imagen + `.json`) y presupuesto. Media página.
- `plugins/rrss-autopiloto/fondos.mjs`: cliente de Workers AI con transporte inyectable, `--dry-run`, presupuesto y CLI.
- `plugins/rrss-autopiloto/componer.mjs`: HTML (fondo + plantilla) a JPEG 1080x1350 y comprobación de desbordes.

Específicos:
- `rrss/lanzamiento/brief.md`, `prompts.json`, `textos.json`, `pie.txt`, `README.md`.
- `rrss/lanzamiento/plantillas.mjs`: las 6 diapositivas (HTML + CSS con variables de los tokens).
- `scripts/rrss-lanzamiento.mjs`: lee tokens y `data/`, captura la web y llama a `componer`.
- `package.json`: scripts `rrss:fondos` y `rrss:lanzamiento`. `.gitignore`: `rrss/lanzamiento/fondos/` y `rrss/lanzamiento/salida/`.

## Pasos
1. `brief.md` (una página, 3 referencias en palabras) y `prompts.json`: 6 prompts en inglés con marcadores `{paper}`, `{ink}`, `{red}` (nunca literales), 4:5 y "no text, no letters, no logos, no recognizable people". Verificable: test.
2. `fondos.mjs`: POST multipart a `/accounts/{id}/ai/run/{modelo}` con `prompt`, `width`, `height`, `seed`, `input_image_0..n`; respuesta `result.image` en base64. Guarda imagen y `.json` (prompt, modelo, semilla, neuronas, fecha).
   - Referencias: logo y muestra de color rasterizados con Playwright, menores de 512x512.
   - Pedir 1088x1360 y recortar con `object-fit: cover`.
   - Modelos: `flux-2-klein-4b` (230 neuronas, por defecto) y `9b` (1450, con `--final`).
   - Presupuesto: registro por día UTC en `fondos/neuronas.json`; se corta ANTES de la llamada que pasaría de 9.000. Se anota también si la llamada falla.
   - El token solo sale de env y nunca aparece en logs, errores ni `.json`. `--dry-run` no llama a la red ni exige credenciales.
3. `componer.mjs`: recibe el navegador, las diapositivas y la carpeta de salida; fuentes en base64; comprueba que se cargan; `screenshot` JPEG. Sin fondo FLUX usa uno de reserva (CSS: colores de tokens + grano), así hoy salen muestras completas. Falla si un bloque de texto desborda o se sale del margen seguro.
4. `plantillas.mjs` + `textos.json`: (1) logo y "Todos los bolos, siempre al día"; (2) agenda en España con fechas, salas y entradas; (3) filtros ciudad/estilo/fecha con captura real en móvil dibujado; (4) ciudades en lista (no mapa); (5) grupos y estilos; (6) "Enlace en la bio" y aviso de IA.
   - (4) y (5) leen `data/bands/*.json` y `data/styles.json`: conciertos futuros, ciudad por `area ?? city`, las N más frecuentes y "y X más". "Destacados" = más conciertos futuros, desempate alfabético.
   - Autoajuste de cuerpo de letra o salto de línea para nombres largos. Solo logo propio.
5. `scripts/rrss-lanzamiento.mjs`: paso 3 sobre `dist/` (exige `npm run build`) con el patrón de `generar-capturas.mjs`, sin `sharp`.
6. `pie.txt` (aviso de IA, máx. 5 hashtags, alt de las 6) y `README.md`: generar, subir el carrusel, activar "Añadir etiqueta de IA" si el fondo es fotorrealista, borrar la publicación provisional del 13-12, y pasos manuales (token con Workers AI, `CLOUDFLARE_ACCOUNT_ID`, plan Free).
7. Generar las muestras en `notas/capturas/lanzamiento/` (6 JPEG) y pasar `python3 -m pytest -q` y `npm run check`.

## Tests (vitest, sin red)
- `tests-js/rrss-fondos.test.js`: dry-run no toca el transporte; con transporte falso, multipart y `.json` correctos; corta antes de 9.000 (también acumulando entre ejecuciones); error de API sin token en el mensaje.
- `tests-js/rrss-lanzamiento.test.js`:
  - Sin navegador: 6 prompts con la frase obligatoria y sin colores literales; plantillas sin literales de color (`tokens-no-hardcode` solo mira `web/src/*.css`); pie con IA, máx. 5 hashtags y 6 alt.
  - Con Chromium (`skipIf`, como rrss-perfil): 6 JPEG de 1080x1350; sin desbordes con la ciudad y el grupo más largos de `data/` forzados en (4) y (5).

## Datos de internet
Ninguno: no hace falta `investigador`.

## Riesgos y dudas
- Sin comprobar con la API real: formato multipart, límites de tamaño, nombres de modelos y coste en neuronas (tomados del ticket). Queda pendiente la primera ejecución real.
- Los fondos IA pueden traer texto o colores fuera de paleta: revisión visual antes de publicar. "Colores solo de tokens" se garantiza en el código, no en los píxeles generados.
- 6 fondos con 9b = 8.700 neuronas: casi sin margen para repetir el mismo día.
- En CI no hay Chromium: los tests de desbordes solo corren en local.
- La captura y las listas cambian con los datos y la fecha: regenerar justo antes de publicar.
- El secreto en GitHub Actions y la automatización quedan fuera (no se toca `.github/`).
- Aviso de BOLO-121 no localizado aquí: usar la mención de IA de `rrss/perfil/textos.json`.
