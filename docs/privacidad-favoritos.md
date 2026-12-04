# Privacidad de los favoritos (borrador)

**Estado: borrador pendiente de validación legal/privacidad (BOLO-46).** Lo redacta un agente y no sustituye a esa validación. No hay página `/privacy`; este texto es la base cuando se cree.

## Español
Los favoritos se guardan únicamente en tu navegador, en el almacenamiento local del dispositivo. Usamos dos claves:
- `bolometro.favorites.v1`: la lista de grupos que marcas como favoritos.
- `bolometro.favorites-notice.v1`: recuerda que ya viste el aviso de que los favoritos se guardan en este dispositivo.

Finalidad: puramente funcional (mostrarte tus grupos). No usamos cookies para ello, no se envía nada a nuestros servidores, no hace falta cuenta y no se asocian a ningún identificador. Las métricas de uso de favoritos son locales y anónimas.

Cómo borrarlos: quita los grupos de favoritos o borra los datos del sitio en tu navegador. Si limpias los datos del navegador, se perderán; algunos navegadores (por ejemplo Safari con prevención de rastreo) pueden también borrarlos por sí mismos tras un tiempo sin uso, o no guardarlos en modo privado.

## English
Favorites are stored only in your browser, in your device's local storage. We use two keys:
- `bolometro.favorites.v1`: the list of bands you mark as favorites.
- `bolometro.favorites-notice.v1`: remembers that you have seen the notice that favorites are saved on this device.

Purpose: purely functional (showing you your bands). We do not use cookies for this, nothing is sent to our servers, no account is needed and nothing is linked to an identifier. Favorites usage metrics are local and anonymous.

How to delete them: remove the bands from your favorites or clear the site data in your browser. If you clear your browser data they will be lost; some browsers (for example Safari with tracking prevention) may also delete them after a period without use, or not keep them in private mode.
