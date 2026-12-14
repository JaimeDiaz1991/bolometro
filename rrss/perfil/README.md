# Kit de perfil de Instagram (@elbolometro)

La API de Instagram no permite cambiar el perfil: se genera aquí y se sube a mano una vez (BOLO-123).

## Generar

    npm ci
    npx playwright install chromium   # solo la primera vez
    npm run rrss:perfil

Deja en esta carpeta `foto-perfil.png`, `destacada-{agenda,entradas,rumores,web}.png` y `perfil.json`.
No se suben a git: salen siempre de `tokens/`, `scripts/marca/bolazo.mjs` (Bolazo, ver `docs/marca.md`), la fuente Anton, `textos.json` (aquí se editan los textos) y `scripts/rrss-perfil.mjs`
(Anton, licencia OFL en `web/public/fonts/LICENSES/`). Pasa los PNG al móvil (AirDrop, Drive…).

## Subir desde el móvil

Los nombres de los menús pueden variar según la versión de la app.

1. **Foto**: perfil → «Editar perfil» → «Cambiar foto» → elegir `foto-perfil.png` sin ampliar.
2. **Nombre**: «Editar perfil» → «Nombre» → copiar `name` de `perfil.json`.
3. **Bio**: «Editar perfil» → «Presentación» → copiar `bio`.
4. **Categoría**: requiere cuenta profesional. «Editar perfil» → «Categoría» → `category` («Sitio web»).
5. **Enlace**: «Editar perfil» → «Enlaces» → «Añadir enlace externo» → pegar `link`.
6. **Destacadas** (agenda, entradas, rumores, web, por cada una):
   - Publicar `destacada-<nombre>.png` como historia, sin recortarla (una destacada necesita al menos una historia).
   - En el perfil, «Nuevo» (+) bajo la bio → elegir esa historia → poner el nombre (Agenda, Entradas, Rumores, Web).
   - «Editar portada»: elegir la misma imagen centrada → «Listo».
