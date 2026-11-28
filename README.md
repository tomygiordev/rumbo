# Salida de audio

Extensión Manifest V3 para navegadores de escritorio basados en Chromium (Chrome, Edge, Brave, Opera, Vivaldi) que elige en qué dispositivo suena cada pestaña: el video por los parlantes, la música por los auriculares.

**[Página del proyecto](https://tomygiordev.github.io/salida-de-audio/)** · **[Descargar ZIP](https://github.com/tomygiordev/salida-de-audio/releases/latest/download/salida-de-audio.zip)**

## Instalación

1. Descargá el ZIP y descomprimilo en una carpeta que vaya a quedar ahí (el navegador carga la extensión desde esa carpeta).
2. Abrí la página de extensiones (`chrome://extensions`, `edge://extensions`, `brave://extensions`, `opera://extensions` o `vivaldi://extensions`) y activá el modo de desarrollador. Los nombres de los botones pueden variar un poco según el navegador.
3. Hacé clic en **Cargar descomprimida** y elegí la carpeta `salida-de-audio` (si clonaste el repositorio, la carpeta `extension`).
4. Abrí la extensión, presioná **Habilitar dispositivos** y aceptá el permiso.

## Uso

- Abrí el popup y elegí un dispositivo para la pestaña actual. Cambiar de dispositivo se aplica en vivo.
- **Predeterminado del sistema** libera la pestaña y devuelve el audio a la salida habitual.
- Las pestañas redirigidas muestran el indicador `ON` y aparecen en el popup con un botón **Liberar**.
- Si cerrás la pestaña o desconectás el dispositivo, la extensión libera la captura.
- `Alt+Shift+A` alterna la pestaña actual entre las salidas. Se cambia en la página de atajos (por ejemplo, `chrome://extensions/shortcuts`).

## Privacidad

Chromium solo muestra los nombres de tus parlantes y auriculares si la extensión tiene permiso de micrófono. La extensión lo pide una vez, para su propio origen, y cierra la pista de inmediato: no graba nada. No usa scripts de contenido, no pide permisos sobre sitios web, no hace pedidos de red ni te rastrea.

Permisos del manifiesto: `tabCapture`, `offscreen`, `activeTab` y `storage`.

## Limitaciones

- Solo cambia la salida de audio por pestaña; no toca el micrófono ni la salida global del sistema.
- Con una pestaña redirigida, la pantalla completa puede quedar limitada a la ventana del navegador.
- No se pueden capturar páginas internas del navegador ni las tiendas de extensiones.
- Requiere un navegador de escritorio basado en Chromium. No funciona en Firefox, Safari ni en celulares.
- El primer permiso puede requerir que exista algún micrófono o entrada de audio.

## Cómo funciona

El audio de la pestaña se captura con `chrome.tabCapture` y un documento offscreen lo reproduce en el dispositivo elegido con `AudioContext.setSinkId`.

Los íconos se regeneran con `node extension/tools/make-icons.mjs`.

## Problemas y sugerencias

Abrí un [issue](https://github.com/tomygiordev/salida-de-audio/issues).
