# BOLO-58: filtro de ciudad con área metropolitana

- Datos: campo opcional `area` por concierto (provincia o área metropolitana, texto plano, mismo formato que `city`); se añade a L'Hospitalet (Barcelona), Mislata (Valencia), La Zubia (Granada) y Villarrobledo (Albacete). `city` no cambia (los slugs de concierto dependen de ella). Validación en `src/concerts.py`, `worker/concerts.js`, `data/README.md`, OpenAPI.
- Área efectiva = `area ?? city`. `/api/concerts?city=` filtra por área efectiva (sin acentos/mayúsculas) y, si no coincide con ningún área, por municipio exacto (compatibilidad). La API expone `area` en cada concierto.
- Front (`web/src/filters.js`, `app.js`): las opciones del filtro son las áreas efectivas, ordenadas con `localeCompare('es')`; la etiqueta es «Barcelona y área metropolitana» cuando el área incluye algún municipio distinto (clave i18n ES/EN). Valor en URL `?ciudad=Barcelona` sigue valiendo.
- Tests: pytest (campo `area`), vitest (filtro Worker, opciones/etiquetas/orden en front, datos reales: Barcelona incluye L'Hospitalet, Valencia incluye Mislata).
- Fuera de alcance: filtro adicional por municipio (el ticket lo marca como opcional).
