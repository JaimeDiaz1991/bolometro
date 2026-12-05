# BOLO-99: capa de fechas

Hecho (parte 1): `web/src/shared/dates.ts` único (PlainDate por aritmética civil entera, offset Europe/Madrid por regla UE, Intl.DateTimeFormat / RelativeTimeFormat); sin `new Date(string)` ni `Date.parse` en `web/` y `worker/` (test `tests-js/no-date-string.test.js`); jsonld.js, ical.js, calendar.js, format.ts, festivals, related, metrics y concerts migrados.
Decisión: no se usa Temporal ni polyfill todavía (Safari no lo trae; el polyfill pesa ~100 kB). La API de `dates.ts` imita PlainDate/PlainTime, así que migrar luego es cambiar su interior.
Pendiente (tickets nuevos): Temporal nativo + import dinámico del polyfill; comprobar soporte en workerd; ics.js (web) y calendar.js aún usan Date.UTC numérico; usar relativeDays en la UI («faltan 3 días»); validar .ics/JSON-LD con validadores externos; regla oxlint propia (hoy lo vigila el test).
