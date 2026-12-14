# Marca: Bolazo

## Nombre y personalidad
Bolazo es la mascota de Bolómetro: un bolo con cara, fan de primera fila, que se entera de todo.
La web y el proyecto siguen llamándose «Bolómetro»; «Bolazo» es el personaje.
Tono: de tú, directo y gamberro sin faltar. Se ríe con el público, nunca de un artista, una sala o una persona.

## Reglas de dibujo
- Todo sale de `scripts/marca/bolazo.mjs`: no se retocan los SVG ni los PNG a mano.
- Silueta de bolo crema `#fff6e8` con contorno tinta `#16120f` de 13 u (en el favicon, más grueso).
- Siempre **dos rayas en el cuello**, del color de la variante.
- Cara con actitud: párpado a media asta, de reojo, lengua fuera, gritos, corazones.
- Brazos de goma (trazo 17 u) que salen de detrás del cuerpo, manos redondas blancas, piernas cortas y zapatillas con suela de color.
- Acabado pegatina troquelada: borde blanco (dilatación 16 u) y sombra dura tinta desplazada (14, 16).
- La base no cambia; cambian color, accesorio y gesto según el contexto.
- Fondos planos de la paleta; sin degradados ni fotos.
- A 16 y 32 px solo la cabeza (`faviconSvg`), con menos detalle.

## Paleta
Fuente única: `tokens/brand.json` (no alimenta el CSS de la web).

| Uso | Colores |
| --- | --- |
| Base | `ink` #16120f, `cream` #fff6e8, `white` #ffffff |
| Fondos | `naranja` #ff5a1f, `rosa` #ff3d9a, `lima` #c6ff3d, `azul` #2a37ff, `morado` #8b5cf6, `amarillo` #ffd23f |
| Detalles | `coral`, `lengua`, `colorete`, `cian`, `madera`, `mastil`, `metal` |

## Usos
Correctos: el personaje entero o la cabeza, con aire alrededor y sin deformar; junto al nombre «Bolómetro».

Incorrectos: cambiar colores o proporciones, girarlo fuera de las escenas, ponerlo sobre fondos con ruido,
quitar el borde de pegatina, usarlo para apoyar a un artista o marca concretos, o poner nombres de artistas en las piezas de marca.
En la web es decorativo (`alt=""`): el nombre lo da el texto.

## Catálogo de escenas (`sceneSvg(nombre)`)
| Nombre | Escena |
| --- | --- |
| `pogo` | En el pogo |
| `groupie` | Con pancarta y móvil (destacada «agenda») |
| `guitarra` | Tocando la guitarra |
| `micro` | Cantando al micro |
| `crowd` | Surfeando sobre el público |
| `pase` | Con pase y móvil (destacada «entradas») |
| `reojo` | Mirando de reojo (destacada «rumores») |
| `saludo` | Saludando (destacada «web») |

## Cómo regenerar
    npx playwright install chromium   # solo la primera vez
    npm run marca:iconos              # logo, favicons, iconos y og-image en web/public (se commitean)
    npm run rrss:perfil               # foto y destacadas de Instagram (no se commitean)
