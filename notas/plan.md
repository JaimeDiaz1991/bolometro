# Plan BOLO-16: «Hora por confirmar» y horas de los conciertos

> Nota: este plan se escribió con los nombres en español y se portó a los nombres en inglés tras BOLO-4/BOLO-5 (`hora` -> `time`, `puertas` -> `doors`, `vista.js` -> `view.js`, `mensajes.js` -> catálogos i18n `web/src/locales/{es,en}.json` con las claves `timeTbc` y `doors`, `horaPendiente` -> `timePending`, clase CSS `sin-hora` -> `time-pending`, `conciertos.py`/`conciertos.js` -> `concerts.py`/`concerts.js`, `data/conciertos-itaca-band.json` -> `data/concerts-itaca-band.json`). Los textos «Hora por confirmar» / «Time to be confirmed» y «Puertas {{time}}» / «Doors {{time}}» están en los dos idiomas.

## Objetivo
La web muestra «Hora por confirmar» cuando un concierto no tiene hora, muestra también la hora de puertas si existe, y los datos de `data/` se completan con las horas reales (puertas y comienzo) con su fuente.

## Decisiones
- Esquema: campo nuevo opcional `puertas` (HH:MM o null), junto al `hora` existente. `hora` sigue siendo el comienzo del concierto y no se renombra, para no romper Worker, tests ni datos. El Worker ordena por `hora`, así que no cambia el orden.
- Validación: `puertas` usa `PATRON_HORA`, igual que `hora`. Si falta o es null, queda en None. Un string vacío se trata como null, igual que hoy con `hora`.
- No se exige `puertas <= hora`: algunas fuentes dan solo puertas, y comparar daría falsos errores. Si hay `puertas` y no hay `hora`, es válido.
- Visualización (en `vista.js`):
  - Hay `hora`: «vie, 15 ene 2027 · 21:00».
  - Hay `puertas` y `hora`: se añade «· Puertas 20:00».
  - No hay `hora`: «sáb, 16 ene 2027 · Hora por confirmar». Si hay `puertas`, va antes: «… · Puertas 20:00 · Hora por confirmar».
  - Los textos van en `mensajes.js`, con las claves `horaPorConfirmar: "Hora por confirmar"` y `puertas: "Puertas {hora}"`. `t()` ya sustituye `{param}`.
- Modelo de vista: `modeloDeVista` construye `cuando` con `t()` y expone además `horaPendiente: boolean`. `render.js` sigue pintando `c.cuando` con `textContent` y pone la clase `sin-hora` en el `<time>` cuando `horaPendiente` es true. `estilos.css` le da un tono atenuado o cursiva. Sin `innerHTML`.
- `<time datetime>` se queda con `c.fecha`.
- Worker (`worker/conciertos.js`): `respuestaConciertos` hace whitelist de campos, así que hay que añadir `puertas: c.puertas ?? null`. Si no, la hora de puertas no llega a la web.

## Pasos (tests primero, en rojo)
1. Tests Python (`tests/test_conciertos.py`):
   - `puertas` válida ("20:00") se carga.
   - `puertas` ausente o null da None.
   - `puertas="8pm"` y `puertas="25:00"` lanzan ValueError con "puertas" en el mensaje.
   - Test sobre `data/conciertos-itaca-band.json` real: todo `puertas` y `hora` informados cumplen el patrón.
2. Tests JS:
   - `tests-js/mensajes.test.js`: existen `horaPorConfirmar` y `puertas`, y la sustitución de `{hora}` funciona.
   - `tests-js/vista.test.js`:
     - Con hora: «· 21:00» y `horaPendiente` false.
     - Sin hora: `cuando` contiene «Hora por confirmar» y `horaPendiente` true.
     - Con puertas y hora: contiene «Puertas 20:00».
     - Con puertas y sin hora: contiene ambas.
     - Actualizar el test existente de las líneas 22-24, que afirma «no contiene ·».
   - `tests-js/render.test.js`:
     - El `<time>` sin hora tiene el texto «Hora por confirmar» y la clase `sin-hora`.
     - Con hora no tiene esa clase.
     - El test del `<img onerror>` sigue pasando (texto, no HTML).
     - Los fixtures de las líneas 15-17 deben incluir `horaPendiente`.
   - `tests-js/conciertos.test.js`: línea ~103, la lista exacta de claves de la respuesta pasa a incluir `puertas`. Test nuevo: `puertas` ausente se normaliza a null.
   - `tests-js/worker.test.js`: la respuesta de `/api/conciertos` incluye `puertas`.
3. Implementar `src/conciertos.py`: campo `puertas: Optional[str] = None` en el dataclass y validación con un helper `_hora_opcional(registro, campo, posicion)` que sirva a `hora` y a `puertas`.
4. Implementar `worker/conciertos.js`, `web/src/mensajes.js`, `web/src/vista.js`, `web/src/render.js` y `web/src/estilos.css`.
5. Investigador: completar horas (ver abajo) en `data/conciertos-itaca-band.json`, añadiendo `puertas` donde haya dato. Actualizar `data/README.md` con el esquema (`hora` = comienzo, `puertas`, ambos HH:MM o null).
6. Ejecutar `python3 -m pytest -q`, `npm test` y `npm run build`.

## Datos reales (investigador)
Tareas:
- Para cada uno de los 10 conciertos de `data/conciertos-itaca-band.json`, buscar la hora de puertas y la de comienzo (24 h, HH:MM, hora local de España).
- Hoy solo Zaragoza, Bilbao y Madrid tienen `hora: "21:00"`. Faltan Burgos, Valladolid, Murcia, Mislata, Villarrobledo (Viña Rock) y L'Hospitalet.
- Verificar que las 21:00 existentes son comienzo y no puertas. Si la fuente dice que son puertas, moverlas a `puertas` y dejar `hora` con el comienzo real o null.

Fuentes, por orden:
1. La ficha de cada evento en `https://itacaband.com/event/...` (es el campo `fuente` de cada registro).
2. La página de venta (`url_entradas`): woutick.com y ticketvip.es suelen indicar puertas y comienzo.
3. Songkick (`https://www.songkick.com/artists/5865089-itaca-band/calendar`), la web de la sala y los perfiles oficiales de la banda.

Reglas:
- Solo se guarda un dato leído en una fuente. Si no se encuentra, queda en null; nada de estimaciones.
- Villarrobledo (Viña Rock): el día de actuación sigue sin confirmar. Dejar la hora en null salvo que se publique el cartel por días.
- Si la hora viene de una fuente distinta a la de `fuente` o `url_entradas`, añadirla a `fuentes[]` (https) y poner esa URL en el campo `fuente` del registro.
- Actualizar `comprobado_el` y `actualizado_el` con la fecha de la comprobación.
- Registrar en `notas/investigacion.md` qué horas se encontraron, en qué URL y cuáles no.

## Tests que demuestran que funciona
- pytest: validación de `puertas` y `hora`, y el JSON real cumple el esquema.
- vitest: vista, render, mensajes, Worker y API con `puertas`.
- `npm run build` sin errores.

## Archivos a tocar
`src/conciertos.py`, `tests/test_conciertos.py`, `worker/conciertos.js`, `web/src/{mensajes,vista,render}.js`, `web/src/estilos.css`, `tests-js/{mensajes,vista,render,conciertos,worker}.test.js`, `data/conciertos-itaca-band.json`, `data/README.md`, `notas/investigacion.md`. No tocar `VERSION`.

## Riesgos y dudas
- Las páginas de woutick, ticketvip e itacaband pueden cargar la hora con JavaScript o no mostrarla. Es probable que varias horas sigan sin encontrarse; la web seguirá mostrando «Hora por confirmar», que es lo esperado.
- Confundir puertas con comienzo en las fuentes: el investigador debe anotar cuál es cuál.
- Los tests de vista no deben depender de ICU para las horas: usar `toContain` o `toMatch`.
- Decisión abierta, no bloqueante: con solo `puertas` y sin `hora`, el plan muestra ambos textos. Cambiarlo es una línea en `vista.js`.
