# Plan BOLO-156: Entradas.com no debe marcarse como `broken`

**Objetivo:** en `--online` no pedir las páginas de Entradas.com y tratarlas como no verificadas, para que el botón «Entradas» no se oculte por un timeout.

No hace falta investigador ni red.

## Pasos
1. Tests primero (en `tests/`, p. ej. `test_ticketing_monitor_entradas.py`); deben fallar antes del cambio.
2. `src/ticket_monitor.py`: constante propia, `NOT_FETCHED_PROVIDERS = ("entradas_com",)`. No reutilizar `MANUAL_PROVIDERS`
   (incluye `hfmn_crew`, que sí se lee online) ni cambiarla.
3. `run()`, rama online: si `detect_provider(url)` (URL ya desenvuelta) está en la constante, `url_ok, html = None, ""`
   sin llamar a `fetcher`, sin pausa y sin activar `requests_done`. La rama `--offline` no se toca.
4. `verify_concert()`: con `url_ok None`, el detalle de `unverified` depende del proveedor:
   `manual provider, not fetched: <url>` para Entradas.com; `HTTP 403, not checked: <url>` para el resto. Ajustar su docstring.
5. Documentación: docstring del módulo y `data/README.md` (líneas 119-127: `--online` no pide Entradas.com; lo marca `unverified`).
6. `python3 -m pytest -q` en verde.

## Tests
- Online con `write=True` y URL de entradas.com: `fetcher` no se llama, el concierto queda idéntico (`ticket_check`, `price`, `status`),
  la única alerta es `unverified` y su detalle no contiene «403».
- Lo mismo sin `ticket_check` previo: no se crea.
- Enlace de afiliado (awin) que apunta a entradas.com: tampoco se pide.
- `hfmn_crew` online: `fetcher` sí se llama.
- Otro proveedor con timeout (`urlopen` lanza `TimeoutError`): sigue `broken` y `broken_link`.
- Ya cubierto y debe seguir pasando: 403 y 404/410/500 (`test_ticketing_monitor_403.py`), `--offline` de Entradas.com
  (`test_ticketing_monitor.py`).

## Datos
Revisados `data/bands/*.json`: hay 5 conciertos con enlace de Entradas.com (celtas-cortos, jorge-pardo, raimundo-amador x2,
the-next-movement) y ninguno tiene `ticket_check`. No hay marcas `broken` ni `mismatch` en los datos. No hay que corregir nada.

## Riesgos y dudas
- Una marca `broken` de Entradas.com que ya exista en otra rama o PR sin fusionar no se limpiaría con `--online`;
  habría que quitarla en ese PR o revisarla con `--offline`.
- Un enlace de Entradas.com realmente caído ya no se detecta en `--online`; solo revisándolo a mano.
- `link_valid_pct` sigue contando los no verificados como no válidos (igual que con el 403). No se cambia.
- Con `--write`, un enlace de afiliado se guarda desenvuelto aunque no se verifique (comportamiento actual, se mantiene).
