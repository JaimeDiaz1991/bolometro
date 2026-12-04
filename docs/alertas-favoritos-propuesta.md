# Alertas de favoritos: propuesta (BOLO-75)

**Estado: no implementado. Propuesta pendiente de revisión de producto y de validación legal/privacidad.**
BOLO-75 solo entrega los datos que harían falta (estados, `previous_venue`, `history` y `src/changes.py`). No hay suscripciones, tokens, envíos ni Durable Object de alertas.
Parte de `docs/favoritos-decisiones.md` (favoritos solo en cliente, sin cuenta) y `docs/analitica-favoritos.md` (analítica opt-in, sin slug).

## 1. Objetivo
Avisar a quien tiene un grupo en favoritos cuando ocurra algo relevante, sin crear cuentas ni perfiles.

## 2. Disparadores
Se alimentan de `python3 -m src.changes` (diff entre versiones de `data/bands/`) y del campo `history`:

| Disparador | Cómo se detecta |
|---|---|
| Nueva fecha | concierto `added` en el informe de `src.changes` para un grupo favorito |
| Salida de entradas | `ticket_url` pasa de `null` a un enlace (o `ticket_note: not_on_sale_yet` desaparece) |
| Cambio de estado | entrada `status` en `history` (`cancelled`, `postponed`, `venue_changed`, `sold_out`, `confirmed`) |

No se avisa de cambios de hora ni de enlace salvo decisión posterior. Los casos `ambiguous` no disparan nada hasta que alguien los resuelva.

## 3. Canales posibles (sin cuenta)
1. **Web push (VAPID)**: la suscripción del navegador (`endpoint` + claves) se guarda en el servidor. Sin datos personales directos, pero el `endpoint` identifica el dispositivo. No funciona en todos los iOS/navegadores.
2. **Email con enlace mágico / token**: el usuario escribe su correo, recibe un enlace de confirmación y otro de baja. Es un dato personal, con más obligaciones.

Recomendación inicial: web push primero (menos datos), email como segunda fase si hay demanda.

## 4. Arquitectura posible
- Cron del Worker (por ejemplo, tras cada despliegue o una vez al día) que lee los cambios recientes (`history` con `on` reciente) desde `worker/repository.js`.
- Almacén en Durable Object o KV (como `MetricsDO`): clave = hash SHA-256 del token de suscripción; valor = canal, endpoint o correo cifrado, lista de slugs (máx. 200, igual que favoritos), fecha de alta y de confirmación.
- El token de gestión es aleatorio (128 bits), solo se guarda su hash y viaja únicamente en los enlaces de confirmación y baja.
- **Doble opt-in**: la suscripción no está activa hasta confirmarla (push: confirmación en el navegador; email: enlace).
- **Baja en un clic** en cada aviso (enlace con el token, sin iniciar sesión) y desde `/privacidad`.
- **Minimización**: solo canal, destino y slugs; nada de IP, agente de usuario ni historial de envíos más allá del último aviso (para no duplicar).
- **Retención**: borrado automático de suscripciones sin confirmar a las 48 h, y de las inactivas o rebotadas (push 404/410, email devuelto) de inmediato; revisión anual.
- **Analítica**: sin slug en los eventos (regla vigente de `docs/analitica-favoritos.md`); solo contadores agregados (altas, bajas, envíos).
- **Envío**: web push firmado con VAPID desde el Worker; el email requiere un proveedor externo de envío (con acuerdo de encargado de tratamiento y registro SPF/DKIM/DMARC del dominio).

## 5. Privacidad y legal (pendiente de revisión)
- RGPD: base jurídica = consentimiento explícito; información previa (quién, qué datos, para qué, cuánto tiempo, derechos); derecho de supresión efectivo con la baja.
- LSSI (art. 21 y 22): los avisos por email solo con consentimiento previo y con baja sencilla y gratuita; los avisos son informativos, sin publicidad.
- Cambia el principio actual «favoritos solo en cliente»: hay que actualizar `/privacidad`, `docs/favoritos-decisiones.md` y el aviso de analítica.
- Bloqueante: validación legal/privacidad (la misma que ya está pendiente en `docs/favoritos-decisiones.md`) antes de escribir código.

## 6. Riesgos
- **Spam y abuso**: alguien suscribe correos ajenos (mitiga el doble opt-in), límite de suscripciones por IP y por día, y límite de slugs por suscripción.
- **Coste**: el proveedor de email y las llamadas del cron; web push es casi gratis. Hay que estimar volumen antes de elegir.
- **Entregabilidad**: dominio nuevo sin reputación; avisos que caen en spam; push no soportado en parte de los navegadores.
- **Falsos avisos**: un error de datos o un caso ambiguo no debe enviar nada; los avisos salen solo de cambios aplicados y revisados.

## 7. Criterios de aceptación para un ticket futuro
1. La suscripción no está activa sin confirmación explícita (doble opt-in) y se puede dar de baja en un clic desde cualquier aviso.
2. Se guarda solo el hash del token, el destino y los slugs; no hay IP ni datos extra; hay borrado automático según la retención acordada.
3. Un cambio de estado, una nueva fecha o la salida de entradas de un grupo favorito genera un único aviso (idempotente, sin duplicados) y un caso `ambiguous` no genera ninguno.
4. Los textos de aviso y de `/privacidad` están en es y en, y pasan la revisión de accesibilidad.
5. La analítica no incluye slugs y la validación legal está aprobada por escrito antes de publicar.
6. Tests: suscripción, confirmación, baja, límites, retención y disparadores con fixtures de `src.changes`.
