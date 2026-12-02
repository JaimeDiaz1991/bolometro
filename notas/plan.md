# Plan BOLO-1: listado de próximos conciertos de Itaca Band

## Objetivo
Publicar en la web del Bolómetro un listado, usable en el móvil, de los próximos conciertos de Itaca Band (fecha, ciudad, recinto, enlace a entradas si existe), ordenados por fecha, sin conciertos pasados y con fuente y fecha de actualización.

## Datos (necesita al `investigador`)
Sí hacen falta datos reales. El investigador deja `data/conciertos-itaca-band.json` y `notas/investigacion.md`.

Formato (UTF-8, JSON válido):
```json
{
  "artista": "Itaca Band",
  "actualizado_el": "2026-12-02",
  "fuentes": ["https://..."],
  "conciertos": [
    {
      "fecha": "2027-01-15",
      "hora": "21:00",
      "ciudad": "Barcelona",
      "recinto": "Sala Apolo",
      "url_entradas": "https://..." ,
      "fuente": "https://...",
      "comprobado_el": "2026-12-02"
    }
  ]
}
```
- `fecha` ISO `AAAA-MM-DD` (obligatoria); `hora` opcional `HH:MM` o `null`.
- `url_entradas` opcional (`null` si no hay); solo `https://`.
- `fuente` = URL concreta donde se vio el concierto; `comprobado_el` = fecha ISO.
- Fuentes preferentes: web oficial de la banda, sus redes, ticketeras (Ticketmaster, Entradas.com, Dice, Enterticket, etc.). Cruzar al menos dos si es posible; no inventar conciertos.
- Solo conciertos a partir de hoy (2026-12-02); incluir alguno pasado no es un error (el código los filtra).
- `notas/investigacion.md`: fuentes consultadas, discrepancias y huecos.

## Pasos
1. **Investigador**: crear `data/conciertos-itaca-band.json` con el formato anterior y `notas/investigacion.md`. Verificable: JSON carga con `json.load` y cada concierto tiene `fecha`, `ciudad`, `recinto`, `fuente`, `comprobado_el`.
2. **Modelo y carga** en `src/conciertos.py` (solo stdlib):
   - `@dataclass(frozen=True) Concierto`: `fecha: date`, `ciudad`, `recinto`, `url_entradas: str | None`, `fuente`, `comprobado_el: date`, `hora: str | None`.
   - `cargar_conciertos(ruta) -> (metadatos: dict, list[Concierto])`; valida campos obligatorios y fechas ISO; lanza `ValueError` claro si falta algo.
3. **Lógica** en `src/conciertos.py`:
   - `proximos(conciertos, hoy: date) -> list[Concierto]`: excluye `fecha < hoy` (un concierto de hoy SÍ se muestra) y ordena ascendente por `(fecha, hora, ciudad)`; `hora` `None` va al final del día.
   - `hoy` siempre inyectable (por defecto `date.today()` solo en el punto de entrada, nunca dentro de la lógica).
4. **Render HTML** en `src/conciertos.py` (o `src/render.py`): `generar_listado_html(metadatos, conciertos) -> str`, todo texto escapado con `html.escape`; enlace de entradas con `rel="noopener noreferrer" target="_blank"` y solo si empieza por `https://`. Cada elemento `<li data-fecha="AAAA-MM-DD">`. Fecha mostrada en español (p. ej. «sáb 15 ene 2027», con tabla propia de nombres, sin depender de `locale`). Mensaje «No hay conciertos anunciados» si la lista queda vacía. Pie con fuentes (enlaces) y «Última actualización: <actualizado_el>».
5. **`scripts/construir.py dist`**: lee el JSON, aplica `proximos(..., date.today())`, inserta el HTML en `dist/index.html` sustituyendo un marcador `<!-- CONCIERTOS -->` de `web/index.html`. Falla con código ≠ 0 si el marcador o el JSON no existen. Añadir `src` al `sys.path` o ejecutar con import relativo desde la raíz.
6. **`web/index.html`**: título «Próximos conciertos de Itaca Band», marcador `<!-- CONCIERTOS -->`, CSS mínimo responsive embebido (una columna, tipografía legible, enlaces táctiles ≥ 44 px), y un `<script>` mínimo que oculta los `<li data-fecha>` anteriores a la fecha local del navegador (y muestra el mensaje de vacío si no queda ninguno). Sin dependencias externas.
7. **Tests** (ver abajo). Verificable: `python3 -m pytest -q` en verde.
8. Prueba manual: `rm -rf dist && mkdir dist && cp -R web/. dist/ && python3 scripts/construir.py dist`, abrir `dist/index.html` con vista móvil. Añadir `dist/` a `.gitignore` si no está.

## Tests (`tests/test_conciertos.py`, `tests/test_construir.py`)
- Filtrado: conciertos de ayer excluidos, de hoy incluidos, de mañana incluidos (fecha `hoy` fija, p. ej. 2026-12-02).
- Ordenación: entrada desordenada sale ascendente; misma fecha se desempata por hora; hora `None` al final.
- Lista vacía y todos pasados → lista vacía (y el HTML muestra el mensaje de vacío).
- Carga: JSON de ejemplo en `tmp_path` se convierte en `Concierto`; falta de `fecha`/`recinto` o fecha no ISO → `ValueError`.
- Render: escapa `<script>` en ciudad/recinto; enlace de entradas presente solo cuando hay `url_entradas` https; aparecen fuente y fecha de actualización; cada `li` lleva `data-fecha`.
- Datos reales: `data/conciertos-itaca-band.json` carga sin errores y todos los registros tienen `fuente` y `comprobado_el`.
- Construir: ejecutar `construir.py` sobre un `tmp_path` con copia de `web/` produce `index.html` sin el marcador y con el listado.
- Mantener `tests/test_proyecto.py` en verde.

## Riesgos y dudas
- **Identidad del artista**: «Itaca Band» puede confundirse con otras bandas homónimas; el investigador debe confirmar que la fuente es la banda correcta (web/redes oficiales) y anotarlo.
- **Pocos o ningún dato**: puede no haber fechas anunciadas; la web debe verse bien con lista vacía.
- **Datos caducan**: el listado es estático; el JS evita mostrar pasados, pero no añade nuevos sin republicar. Se indica la fecha de actualización.
- **Zona horaria**: filtrar por fecha (no hora) evita casi todo; el build usa la fecha local de la máquina, el JS la del navegador.
- **Ticketeras**: URLs de entradas pueden ser de afiliados o caducar; usar la URL pública directa.
- **Datos personales**: no guardar correos ni teléfonos de contacto en `data/` (repo público).
