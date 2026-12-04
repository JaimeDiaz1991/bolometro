# BOLO-55: fecha incierta / rango en festivales

- Datos: campos opcionales `date_end` (> `date`) y `date_confirmed` (false exige `date_end`); validados en `src/concerts.py`. Itaca Band en Viña Rock: 2027-04-29..2027-05-01, `date_confirmed: false`.
- Worker: `normalizeDateRange` expone `date_end`/`date_confirmed` en la API; JSON-LD añade `endDate`. OpenAPI y `data/README.md` actualizados.
- Front: «29 abr - 1 may · día por confirmar» en la tarjeta; el calendario no marca ningún día para fechas no confirmadas; `.ics`/Google = evento de día completo del rango con aviso en la descripción.
- Tests: pytest (validación + dato real), vitest (`date-range`, `ics`, `calendar`).
- Fuentes: las ya presentes en el dato (laganzua.net, lahiguera.net, festapp.io); no se investiga de nuevo.
