# BOLO-65: auditoría de cobertura temporal

## Fechas de Itaca Band
- 2027-11-05 (Sala Mon, Madrid) y 2027-12-10 (Salamandra, L'Hospitalet): el año 2027 es correcto, no es un error.
- Fuentes: itacaband.com y Woutick (las URLs están en `data/bands/itaca-band.json`). La comprobación online es la
  de la auditoría del 2026-12-04 comentada en el ticket; en este reintento no se ha vuelto a consultar la web.
- Las dos fechas caen en viernes de 2027.

## Cobertura dic 2026 - ene 2027
Los datos ya incluyen: Raimundo Amador (5 y 23 dic), Estrella Morente (8 y 9 ene), Viva Suecia (16 ene) y
Jorge Pardo (29 ene). La observación del ticket (nada hasta febrero) está desfasada.

## Pendiente
- Itaca en El Gorrino de San Antón (15-16 ene 2027, Albacete): la auditoría del 2026-12-04 solo lo vio en Songkick.
  No se añade sin una segunda fuente de otro host.
- No se ha hecho una búsqueda exhaustiva de fechas que falten en los demás grupos.

## Decisión
No se implementa el mensaje «No hay conciertos hasta febrero» (opcional): ya no hay un hueco de dos meses.
Sin cambios de código ni de datos.
