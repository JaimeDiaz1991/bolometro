## Resultado BOLO-1

**Veredicto del revisor: APROBADO** (segunda vuelta). En la primera vuelta pidió CAMBIOS NECESARIOS: el CSS `.concierto { display:flex }` anulaba `[hidden]` y el JS no ocultaba los conciertos pasados; se corrigió con `[hidden] { display:none !important }` + test, más validación de tipos del JSON y tests extra (escapado de href, fuentes no https, fechas imposibles, desempate).

**Tests:** `python3 -m pytest -q` → 46 passed. Build `scripts/construir.py dist` OK: 9 conciertos ordenados de 2027-02-05 a 2027-12-10.

**Datos** (`data/conciertos-itaca-band.json`, comprobados el 2026-12-02): 8 salas de la gira «Jaleo» (Burgos, Valladolid, Murcia, Zaragoza, Bilbao, Mislata, Madrid, L'Hospitalet) + Viña Rock 2027.
Fuentes:
- Web oficial: https://itacaband.com/conciertos/ (y fichas de cada evento)
- Woutick (entradas de las salas), p. ej. https://woutick.com/es/entradas/itaca-en-burgos-anden-56
- TicketVIP: https://www.ticketvip.es/evento-entradas-itaca-band-valencia-2027
- Songkick: https://www.songkick.com/artists/5865089-itaca-band/calendar
- La Ganzúa (cartel Viña Rock 2027): https://www.laganzua.net/noticias/32866-el-festival-vina-rock-2027-desvela-parte-de-su-cartel-con-hard-gz-dubioza-kolektiv-o-rulo-y-la-contrabanda-a-la-cabeza

**Decisiones:** se retiró El Gorrino de San Antón (Villamalea, 15/01/2027) por aparecer solo en Songkick. En Viña Rock aún no se conoce el día exacto: se usa el primer día del festival (29/04) y se indica en el recinto. Las horas solo se muestran cuando web oficial y ticketera coinciden.

**Mejoras pendientes (no bloqueantes):** validar `url_entradas` https al cargar; campo `fecha_fin` para festivales.
