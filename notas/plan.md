# Plan BOLO-71: página de grupo enriquecida (avatar, bio, enlaces)

## Objetivo
`/bands/:slug` muestra un avatar generado con iniciales, una bio breve es/en y enlaces a web, Spotify, YouTube, Instagram y Bandcamp, todo opcional y expuesto en `/api/bands/:slug`.

## Estado actual relevante
- `src/concerts.py::_check_band_root` ya valida `website` (https), `social` (nombre -> https) y `description` (texto). Nada de eso llega al Worker ni al front, y ningún `data/bands/*.json` lo usa hoy.
- `worker/index.js::bandDetail` devuelve solo slug, name, styles, updated_on, sources, concerts, related. No hay validación equivalente en JS de los campos de grupo.
- El front pinta la cabecera con `web/src/render.js::renderBandCard(band, styles)` (nombre, ♡, estilos).

## Decisiones
- Foto: se descarta. La CSP no permite imágenes externas y no hay licencia verificable. Solo avatar generado en el front (círculo con iniciales, color derivado del slug, `aria-hidden`, sin imágenes ni `<img>`). Sin campo `image`.
- Embed de Spotify: descartado (choca con la CSP, `frame-src`). Solo enlace.
- Bio: campo nuevo opcional `bio` = `{ "es": "...", "en": "..." }`, máx. 200 caracteres por idioma, sin `<`/`>`. Si falta el idioma pedido no se pinta la bio (no se traduce a mano ni se usa el otro idioma). `description` queda como está (no se toca).
- Enlaces: se reutilizan `website` y `social`. Claves permitidas en `social`: `spotify`, `youtube`, `instagram`, `bandcamp`, `x`, `facebook`. Cada URL debe ser https y su host debe pertenecer al servicio. Spotify: `open.spotify.com`. YouTube: `youtube.com` o `youtu.be`. Instagram: `instagram.com`. Bandcamp: `bandcamp.com` o subdominios. Una clave desconocida o un host que no coincide es error de validación. Bandcamp con dominio propio queda fuera (se usa `website`).
- Datos: NO se inventa ninguno. No se tocan los 14 JSON de `data/bands/` salvo que un paso de investigación aporte datos verificados (ver abajo).

## Pasos (cada uno verificable)
1. Python, `src/concerts.py`: constantes `SOCIAL_HOSTS` y `BIO_MAX_LENGTH = 200`; en `_check_band_root` validar `social` (claves y hosts permitidos) y `bio` (objeto con `es`/`en`, al menos uno, texto no vacío, máx. 200, sin `<`/`>`). Verificar con `python3 -m pytest -q tests`.
2. Tests Python (`tests/`): casos válidos y erróneos (clave desconocida, host ajeno, http, bio larga, bio con `<`, idioma desconocido, `bio` no objeto). Un grupo sin ninguno de los campos sigue siendo válido.
3. Worker, nuevo `worker/band-profile.js` (puro): `sanitizeProfile(band)` devuelve `{ website, social, bio }` con la misma validación que en Python, filtrando en lugar de lanzar. Siempre `website: null`, `social: {}` y `bio: null` por defecto, para que el contrato sea estable.
4. Worker, `bandDetail` en `worker/index.js`: añadir `...sanitizeProfile(band)`. Mantener ETag, `Cache-Control` y el resto de rutas sin cambios. `/api/bands` (lista) y `?ids=` no cambian (resúmenes).
5. Tests JS del Worker (`tests-js/`): `band-profile.test.js` (filtrado de URL no https, host ajeno, clave desconocida, bio > 200) y ampliar el test de `/api/bands/:slug` (campos presentes y valores por defecto, 304 sigue funcionando).
6. i18n, `web/src/locales/{es,en}.json`: `bandLinksLabel`, `bandLinkWebsite`, `bandLinkSpotify`, `bandLinkYoutube`, `bandLinkInstagram`, `bandLinkBandcamp`, `bandLinkX`, `bandLinkFacebook`, `bandAvatarLabel`. Los tests existentes de paridad de claves es/en deben seguir pasando.
7. Front, nuevo `web/src/band-avatar.js` (puro): `initials(name)` (máx. 2 letras, tolerante a tildes y a nombres con símbolos o números) y `avatarHue(slug)`. En `renderBandCard`: avatar con `el()` (nunca `innerHTML`), bio con `textContent` solo si hay texto en el idioma actual (`lang` del `i18n`), y lista de enlaces `<ul class="band-links">` con `rel="noopener noreferrer"` y `target="_blank"`. Nombre accesible = texto visible + «(se abre en una pestaña nueva)» o equivalente de i18n, según la convención WCAG 2.5.3 del proyecto. El color del avatar se aplica con clases (`hue-0..11`) y no con `style` inline por la CSP.
8. CSS (`web/src/` hoja existente): avatar, bio y lista de enlaces; contraste AA en claro y oscuro; responsive en 375 px.
9. Tests del front (`tests-js/`, happy-dom): `band-avatar.test.js`; `band-card.test.js` (sin datos = igual que antes, con datos = avatar + bio por idioma + enlaces con rel y target, sin `<img>`, sin `<iframe>`, sin `innerHTML` con datos) y un test de axe para la tarjeta (patrón de `favorites-a11y`).
10. SEO opcional y pequeño: si hay bio en el idioma de la página, `worker/seo.js` la usa como meta description del grupo (fallback a `bandDescription`, máx. 160). Se incluye solo si no rompe `tests-js/seo.test.js`; si complica, queda fuera y se anota.
11. Docs: `data/README.md` (campos `bio` y `social` con claves y hosts, política de no inventar, sin foto ni embed, por qué), `docs/openapi.yaml` (esquema de `/api/bands/:slug`: `website`, `social`, `bio`), `docs/plantilla-alta-grupo.md` (campos opcionales nuevos con la regla «solo si se verifica en la web oficial del grupo; bio redactada en 1-2 líneas, no copiada») y la línea de BOLO-71 en `CLAUDE.md`.
12. Verificación final: `python3 -m pytest -q`, `npm test` (incluye build de datos), `npm run build`.

## Datos reales (investigador)
Por defecto no hacen falta, porque los campos son opcionales y el feature funciona sin ellos. Opcional y solo si el orquestador quiere demo: el investigador completa, para unos 3-5 grupos, `website` y `social` (Spotify, YouTube, Instagram, Bandcamp) leyéndolos de la web oficial del grupo o de perfiles verificados, con la fuente anotada en `notas/investigacion.md` (grupo, clave, URL, fuente, fecha). Las bios las redacta el investigador a partir de la web oficial, en es y en en, de 1-2 líneas. Formato final: los propios `data/bands/<slug>.json`. Si un dato no se puede verificar, se omite.

## Riesgos y dudas
- Un enlace externo puede cambiar o romperse. Se acepta, porque ya hay `checked_on`/`updated_on` por grupo, y fuera de alcance queda un monitor de enlaces.
- Bandcamp con dominio propio se rechaza por la validación de host y debe ir en `website`.
- Bio solo en un idioma: en el otro no se muestra. Es una decisión consciente.
- Ningún grupo tendrá datos tras este ticket si no se hace la investigación opcional, y entonces solo se verá el avatar.
- Los enlaces con `target="_blank"` no afectan a la CSP. Si cambian los tests de e2e/axe, comprobar nombre accesible.
- `worker/index.js` solo debe exportar funciones y el DO: la lógica nueva va en `worker/band-profile.js`.
