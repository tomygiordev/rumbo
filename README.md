<p align="center">
  <img src="brand/rumbo-firma-clara.svg#gh-light-mode-only" alt="Rumbo" width="260" />
  <img src="brand/rumbo-firma.svg#gh-dark-mode-only" alt="Rumbo" width="260" />
</p>

# Rumbo: salida de audio por pestaña

Extensión gratuita (Manifest V3) para navegadores de escritorio basados en Chromium que elige en qué dispositivo de audio suena cada pestaña: el video por los parlantes, la llamada o la música por los auriculares, sin cambiar la salida general de la computadora.

Antes se llamaba **Salida de audio**. Es la misma extensión: el repositorio, la página y el archivo `salida-de-audio.zip` conservan ese nombre.

**[Página del proyecto](https://tomygiordev.github.io/salida-de-audio/)** · **[Descargar ZIP](https://github.com/tomygiordev/salida-de-audio/releases/latest/download/salida-de-audio.zip)** · **[English](https://tomygiordev.github.io/salida-de-audio/en/)**

## Compatibilidad

- Navegadores Chromium de escritorio, versión 116 o posterior (Chrome, Edge, Brave, Opera, Vivaldi).
- La prueba automatizada pasó en **Brave** y **Edge**; en los demás no está verificada.
- No funciona en Firefox, Safari ni en celulares.
- No está publicada en ninguna tienda de extensiones: se instala como extensión descomprimida.

## Instalación

1. Descargá el ZIP y descomprimilo en una carpeta que vaya a quedar ahí (el navegador carga la extensión desde esa carpeta).
2. Abrí la página de extensiones (`chrome://extensions`, `edge://extensions`, `brave://extensions`, `opera://extensions` o `vivaldi://extensions`) y activá el modo de desarrollador. Los nombres de los botones pueden variar un poco según el navegador.
3. Hacé clic en **Cargar descomprimida** y elegí la carpeta `salida-de-audio` (si clonaste el repositorio, la carpeta `extension`).
4. Abrí Rumbo, presioná **Habilitar dispositivos** y aceptá el permiso.

## Uso

- Abrí el menú de Rumbo y elegí un dispositivo para la pestaña actual. Cambiar de dispositivo se aplica en vivo.
- **Predeterminado del sistema** libera la pestaña y devuelve el audio a la salida habitual.
- Las pestañas redirigidas muestran el indicador `ON` y aparecen en el menú con un botón **Liberar**.
- Si cerrás la pestaña o desconectás el dispositivo, la extensión libera la captura.
- `Alt+Shift+A` alterna la pestaña actual entre las salidas. Se cambia en la página de atajos (por ejemplo, `chrome://extensions/shortcuts`).

## Privacidad

Chromium solo muestra los nombres de tus parlantes y auriculares si la extensión tiene permiso de micrófono. Rumbo lo pide una vez, para su propio origen, y cierra la pista de inmediato: no graba nada. No usa scripts de contenido, no pide permisos sobre sitios web, no hace pedidos de red ni te rastrea.

Permisos del manifiesto: `tabCapture`, `offscreen`, `activeTab` y `storage`.

## Limitaciones

- Solo cambia la salida de audio por pestaña; no toca el micrófono ni la salida global del sistema.
- Con una pestaña redirigida, la pantalla completa puede quedar limitada a la ventana del navegador.
- No se pueden capturar páginas internas del navegador ni las tiendas de extensiones.
- Requiere un navegador de escritorio basado en Chromium. No funciona en Firefox, Safari ni en celulares.
- El primer permiso puede requerir que exista algún micrófono o entrada de audio.

## Cómo funciona

El audio de la pestaña se captura con `chrome.tabCapture` y un documento offscreen lo reproduce en el dispositivo elegido con `AudioContext.setSinkId`.

Los íconos se regeneran con `node extension/tools/make-icons.mjs`. La marca, la paleta y la voz están en [`brand/`](brand/README.md).

## In English

**Rumbo** is a free browser extension that lets you choose the audio output device for each tab, for example a video on your speakers and a call on your headphones. It is made for desktop Chromium browsers (version 116 or later); the automated test passed in Brave and Edge. It is not in any extension store: download the ZIP and load it unpacked. The extension's interface is in Spanish. More details on the [English page](https://tomygiordev.github.io/salida-de-audio/en/).

## Problemas y sugerencias

Abrí un [issue](https://github.com/tomygiordev/salida-de-audio/issues).
