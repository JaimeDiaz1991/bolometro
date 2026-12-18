# Cuenta de redes sociales autogestionada con Claude (BOLO-119)

Investigación del 8 de diciembre de 2026. El plan de trabajo está en la épica BOLO-120 (BOLO-121 a BOLO-142).

## Alcance decidido: solo Instagram

Decisión posterior a la investigación (8 de diciembre de 2026). Telegram, Bluesky y Threads quedan aplazados (BOLO-122, 129, 131 y 135, sin talla). La comparativa de redes de abajo se conserva para cuando se retomen.

## Conclusión

- Se puede montar y es barato. La recomendación técnica inicial era empezar por Telegram y Bluesky por su alta más sencilla.
- No hay ninguna skill ni agente revisado que haga lo que se pide. Hay que construir un motor propio pequeño.
- «Autogestionada» es viable para publicar. Para interactuar, solo respondiendo a quien nos escribe, y al principio con aprobación.
- El límite real no es la IA sino el contenido: 14 grupos y 44 conciertos futuros, solo 1 en lo que queda de diciembre.

Fiabilidad: **[oficial]** leído en la documentación del proveedor; **[secundaria]** prensa o blogs, sin contrastar en origen.

## Redes

| Red | Decisión | Motivo |
|---|---|---|
| Telegram | Fase 1 | Bot API gratuita, con límites de frecuencia amplios para este uso [oficial](https://core.telegram.org/bots/faq) |
| Bluesky | Fase 1 | API abierta; publicar contenido propio es aceptable, la interacción automática masiva es spam [secundaria](https://getskyscraper.com/blog/how-to-create-bluesky-bot-typescript-atprotocol-2026). La documentación oficial no se pudo leer |
| Instagram | Fase 2 | Es donde está el público. Para una cuenta propia basta el acceso estándar, sin App Review; cuenta profesional, imagen JPEG en URL pública, token de 60 días renovable [oficial](https://developers.facebook.com/docs/instagram-platform/overview/). Límite de 100 publicaciones al día, aunque la misma página también dice 50 [oficial](https://developers.facebook.com/docs/instagram-platform/content-publishing/) |
| Threads | Fase 2 | 250 al día; con la cuenta como tester no haría falta revisión, pero las fuentes discrepan [secundaria](https://www.upload-post.com/threads-api/) |
| X | Fuera | Pago por uso: 0,015 $ por post y 0,20 $ si lleva enlace [secundaria](https://social-api.ai/blog/x-api-pricing-2026-pay-per-use) |
| TikTok | Fuera | Sin auditoría de la app solo publica en privado [secundaria](https://blog.lots.social/tiktok-content-posting-api) |
| Canales de WhatsApp | Fuera | Sin API oficial; las vías no oficiales arriesgan el bloqueo [secundaria](https://getkanal.com/blog/whatsapp-channels-feature-guide) |

Público en España: entre 25 y 34 años Instagram llega al 91 %, y entre 18 y 24 TikTok al 73 % [secundaria, IAB Spain y Comscore](https://datatonics.substack.com/p/546-feed-mensual-tendencias-y-datos). TikTok queda para más adelante, subiendo vídeos a mano si se quiere.

## Reglas que condicionan el diseño

- **Originalidad en Instagram:** desde abril de 2026 las cuentas que sobre todo republican contenido ajeno no se recomiendan [secundaria](https://techcrunch.com/2026/04/30/instagram-restricts-reach-of-content-aggregators-in-new-crackdown/). Por eso las imágenes se generan de nuestros datos.
- **Etiqueta de IA en Meta:** desde el 2 de diciembre de 2026 la imagen, vídeo o audio realista de IA sin etiquetar pierde alcance; lo estilizado queda exento [secundaria](https://techcrunch.com/2026/12/02/instagram-cracks-down-on-undisclosed-realistic-ai-generated-content/).
- **Política de uso de Anthropic** (vigente desde el 12 de noviembre de 2026): prohíbe bots que se hagan pasar por humanos, astroturfing y cuentas falsas, y exige avisar de que se habla con una IA [secundaria sobre el texto oficial](https://www.unite.ai/anthropic-updates-usage-policy-adding-model-abuse-and-deception-rules/).
- **Reglamento europeo de IA, art. 50:** obligaciones de transparencia aplicables desde agosto de 2026 [secundaria](https://artificialintelligenceact.eu/transparency-rules-article-50/). Declarar la cuenta como automatizada cubre lo prudente; no es asesoramiento legal.
- **Derechos:** no reutilizar carteles ni fotos de artistas sin permiso; citar al autor no basta [secundaria](https://pablomazaabogado.es/propiedad-intelectual-aplicada/ejemplos-de-infraccion-de-derechos-de-autor-en-redes-sociales/).

## Qué existe ya

| Opción | Qué da | Qué le falta |
|---|---|---|
| [Postiz](https://github.com/gitroomhq/postiz-app) y su [CLI/skill](https://github.com/gitroomhq/postiz-agent) (AGPL; el plugin está en el marketplace oficial) | Programar y publicar en muchas redes | No genera desde datos ni verifica; requiere su nube o un servidor propio |
| [social-media-skills](https://github.com/social-media-skills/skills) (MIT) | 106 skills de estrategia y redacción | Pide confirmación antes de publicar, por diseño |
| [claude-social-skills](https://github.com/isaacrowntree/claude-social-skills) (MIT) | CLI por red, con respuestas | Muy pequeño; casi sin probar contra servidores reales |
| [AutoViralAI](https://github.com/kgarbacinski/AutoViralAI) (MIT) | Bucle de aprendizaje | Solo Threads; aprobación en cada post |
| [social-media-agent](https://github.com/langchain-ai/social-media-agent) (MIT) | Borradores desde una URL | Solo X y LinkedIn; aprobación humana |
| [posta-skill](https://github.com/STGime/posta-skill) | Publicación multired | Servicio de pago; confirma antes de publicar |
| [Plugin de marketing de Anthropic](https://github.com/anthropics/knowledge-work-plugins/tree/main/marketing) | Voz de marca y borradores | No publica |

Postiz es la alternativa razonable si algún día se quieren muchas redes: sería un adaptador más del motor.

## Diseño

```
datos del proyecto -> adaptador -> planificador -> redactor (Claude) -> verificador -> publicador -> ledger -> informe
```

- **Genérico:** `plugins/rrss-autopiloto/` no sabe nada del proyecto. Cada proyecto aporta `config.json`, `voz.md`, un adaptador que imprime items en JSON y sus plantillas de imagen.
- **Skills:** `nueva-cuenta`, `redactar`, `revisar`, `informe`. **Agentes:** `redactor-social`, `verificador-social`.
- **Dónde corre:** GitHub Actions. El repo ya tiene `CLAUDE_CODE_OAUTH_TOKEN`, que gasta cuota de la suscripción [oficial](https://code.claude.com/docs/en/github-actions) (la misma que usa el despachador). Las tareas programadas en la nube de Claude Code son la alternativa, pero están en research preview [oficial](https://code.claude.com/docs/en/routines).
- **Seguridad:** Claude sin herramientas; quien redacta no tiene credenciales de redes y quien publica no usa IA.
- **Calidad:** hechos verificados por código, nueva comprobación justo antes de publicar y plantilla fija si Claude falla.
- **Autonomía:** simulación, aprobación (un PR por semana) y automático, con interruptor de parada.

### Actividad del perfil

Sí: novedades, cambios (agotado, cancelado), recordatorios, agenda semanal y respuestas a quien interpela. No: seguir en masa, «me gusta» automáticos, respuestas a desconocidos por palabras clave ni opiniones inventadas.

## Riesgos y pendientes

- **Poco inventario:** BOLO-139 añade un radar de conciertos nuevos que abre un PR; sigue haciendo falta fusionarlo.
- **Dominio:** promocionar un `*.workers.dev` da menos confianza que un dominio propio.
- **Sin comprobar:** documentación oficial de Bluesky, Threads, X, TikTok y WhatsApp. Las tareas que dependen de una API piden consultarla antes de implementar.
- **Instancia genérica:** vive en este repo porque el despachador solo trabaja aquí. Extraerla a un repo propio es una tarea manual posterior.
