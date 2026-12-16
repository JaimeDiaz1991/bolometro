# BOLO-220 · Fuentes oficiales de Bolómetro

Conservar el retrato original de Bolazo y dejar identificadas las fuentes oficiales de los logos y el personaje.

1. Añadir a `tests-js/marca.test.js` una prueba de integridad del JPG con el SHA-256 del adjunto. Comprobar que falla antes de añadirlo.
2. Revisar metadatos personales y copiar el original de 1080 × 1080 sin recomprimir a `marca/bolazo.jpg`, fuera de los recursos públicos de la web.
3. Enlazar desde `docs/marca.md` el retrato de BOLO-220, el generador `scripts/marca/bolazo.mjs`, la paleta y los SVG de logo y favicon. Explicar cómo reutilizar cada pieza y regenerar derivados.
4. Ejecutar Vitest para marca y static-assets. Verificar el hash, la igualdad de los SVG con el generador y que la web queda intacta.

El adjunto y el repositorio bastan. No se requieren datos de internet.
El retrato y los dibujos generados pueden diferir. Evitar atribuir al generador el JPG o duplicar los logos.
