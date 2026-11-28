# Rumbo · guía de marca

**Rumbo** es el nombre de la extensión que antes se llamaba «Salida de audio». Siempre va acompañado de la frase descriptiva **«salida de audio por pestaña»** (en inglés, *per-tab audio output*): el nombre se recuerda y la frase explica qué hace y es lo que la gente busca.

- Forma corta: `Rumbo`
- Forma completa: `Rumbo: salida de audio por pestaña`
- Idea: cada pestaña toma su propio rumbo, con su propio cable de luz hasta un parlante o unos auriculares.

## Marca

| Archivo | Uso |
| --- | --- |
| `rumbo-marca.svg` | Marca principal (grilla de 32). Una pestaña de porcelana de la que salen dos cables de luz, mandarina y menta, cada uno hasta su jack. Desde 24 px. |
| `rumbo-marca-16.svg` | Variante para 16 px: sin borde ni agujero en los jacks y trazos más gruesos. Solo para 16 px. |
| `rumbo-logotipo.svg` | Logotipo «rumbo» en porcelana, para fondos oscuros. La «o» es un jack con la señal mandarina. |
| `rumbo-logotipo-oscuro.svg` | Logotipo en abismo, para fondos porcelana. |
| `rumbo-firma.svg` / `rumbo-firma-clara.svg` | Marca + logotipo juntos, para fondos oscuros y claros. |
| `png/rumbo-marca-{16,32,48,128,512}.png` | Rasterizados. Los de 16 a 128 son los mismos íconos de la extensión. |
| `png/og-rumbo.jpg`, `png/og-rumbo-en.jpg` | Imagen para redes (1200 × 630), en español e inglés. |
| `src/estudio-render-codex.jpg` | Fondo de la imagen para redes. **Es una ilustración generada con Codex**, no una captura real: no usarla como captura del producto. |

El logotipo está dibujado a mano con trazo monolínea de 6 unidades, sin depender de ninguna fuente. No lo reescribas con una tipografía.

**Área de respeto:** alrededor de la marca, un cuarto de su ancho. **Tamaño mínimo:** marca 16 px (con la variante de 16), logotipo 56 px de ancho.

**No hacer:** cambiar los colores de los cables (mandarina siempre a la izquierda, menta a la derecha), rotar o deformar la marca, ponerle sombras de otros colores, poner el logotipo porcelana sobre fondo claro, o usar la marca vieja del parlante con ondas.

## Paleta «Estudio cobalto»

Son los únicos colores de la marca. Se usan con transparencia (por ejemplo `rgb(var(--c-celeste) / 0.3)`), nunca se agregan otros, ni blanco ni negro puros.

| Nombre | Hex | Uso |
| --- | --- | --- |
| Abismo | `#070B2B` | Fondo, sombras, texto sobre claro |
| Noche | `#0F1C6B` | Paneles, superficies hundidas, agujero de los jacks |
| Cobalto | `#2442E0` | Fondo de la marca, luz del estudio, acento en modo claro |
| Celeste | `#8FA6FF` | Bordes iluminados, texto secundario sobre oscuro |
| Porcelana | `#F4F1E8` | Objetos mate, la pestaña de la marca, texto principal |
| Mandarina | `#FF7A3D` | Señal A (video → parlantes) y acción principal: botones, indicador `ON` |
| Menta | `#5FF2C4` | Señal B (llamada o música → auriculares) y foco del teclado |

Contraste: porcelana sobre abismo y abismo sobre mandarina o porcelana pasan AA de sobra. No pongas texto mandarina ni menta sobre porcelana.

## Tipografía

Sin fuentes externas (la página no hace pedidos a otros servidores):

- **Rótulos y titulares:** `Bahnschrift` condensada en mayúsculas, con alternativas `DIN Condensed`, `Roboto Condensed`, `Arial Narrow`. Estilo serigrafía de equipo de audio.
- **Texto:** la fuente del sistema (`system-ui`, Segoe UI, Roboto).
- **Código y atajos:** `Cascadia Mono`, `SF Mono`, Consolas.

## Voz

- Español rioplatense, de vos: «Elegí», «Bajá», «Probalo».
- Corta y concreta: qué hace, cómo se instala, qué no hace.
- Honesta con los límites: decir que no está en ninguna tienda, que se instala como ZIP descomprimido, que la prueba automatizada pasó solo en Brave y Edge, y que no funciona en Firefox, Safari ni celulares.
- Privacidad dicha simple: «No graba nada». El permiso de micrófono existe solo para ver los nombres de los dispositivos.
- Nunca inventar números de usuarios, valoraciones, reseñas ni compatibilidades.

Frases de referencia:

- «Elegí por dónde suena cada pestaña.» / *Choose where each tab plays.*
- «Cada pestaña, con su propio cable.»
- «El video en los parlantes, la llamada en los auriculares.»

## Cómo regenerar

- Íconos de la extensión: `node extension/tools/make-icons.mjs` (misma geometría que las SVG, sin dependencias).
- Si cambiás la marca, actualizá a la vez `brand/*.svg`, el `<symbol id="s-marca">` de `docs/index.html` y `docs/en/index.html`, `docs/favicon.svg`, `extension/icons/rumbo-marca.svg` y la geometría de `make-icons.mjs`.
