# Contratos de rrss-autopiloto

Genérico: la marca, los textos, los colores y las rutas entran por parámetro.

## Fondos (`fondos.mjs`)
- Entrada: `{ "slides": [{ "id", "seed", "prompt" }] }`, con los marcadores ya sustituidos; hasta 4 PNG de referencia (< 512x512).
- Salida en `outDir`: `<id>.jpg|png`, `<id>.json` (prompt, modelo, semilla, neuronas, medidas, fecha) y `neuronas.json` (gasto por día UTC).
- Presupuesto: 9.000 neuronas estimadas al día; se corta antes de la llamada que lo superaría y las fallidas también cuentan.
- Credenciales solo por entorno: `CLOUDFLARE_ACCOUNT_ID` y `CLOUDFLARE_API_TOKEN`. `--dry-run` no usa red ni credenciales.
- CLI: `node fondos.mjs --prompts f.json --out dir [--final] [--dry-run]`.

## Montaje (`componer.mjs`)
- `compose(browser, { slides: [{ id, html, background? }], outDir, css, fonts: [{ family, weight, path }] })`: un JPEG 1080x1350 por diapositiva.
- La plantilla pone el fondo de reserva en `.frame`; el texto del HTML debe venir escapado.
- `data-text`: bloque que debe caber dentro del margen de 64 px (si no, error). `data-fit`: reduce el cuerpo hasta caber en su línea.
