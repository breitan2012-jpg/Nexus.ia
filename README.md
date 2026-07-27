# Nexus

Interfaz de chat con IA conectada a los modelos de NVIDIA (NIM). Sitio estático + una función de Netlify que hace de puente hacia la API (así el navegador no choca con CORS).

## Qué incluye

- Historial de chats guardado en tu navegador (IndexedDB) — no hay servidor ni base de datos externa.
- Botón para borrar cualquier chat.
- Chat temporal: no se guarda en el historial.
- Subir imágenes (si tu modelo tiene "vision" en el nombre, Nexus puede verlas).
- Subir archivos de audio o grabar con el micrófono. La grabación en vivo se transcribe con el reconocimiento de voz del navegador (Chrome/Edge) y el texto se envía a la IA; los audios subidos ya grabados se adjuntan pero **no** se transcriben automáticamente (el navegador no lo permite sin un servicio externo).
- Tu clave de API de NVIDIA se guarda solo en tu navegador (localStorage), nunca en un servidor de Nexus.

## 1. Consigue tu clave de NVIDIA

Entra a **build.nvidia.com**, crea una cuenta gratuita y genera una clave de API (empieza con `nvapi-...`). Ese es el "PKI"/API key que vas a pegar en Ajustes dentro de la app.

## 2. Desplegar en Netlify

La forma más confiable (para que la función del chat funcione) es conectar un repositorio de Git:

1. Sube esta carpeta a un repositorio nuevo en GitHub.
2. En Netlify: **Add new site → Import an existing project** → elige el repositorio.
3. Netlify detecta automáticamente `netlify.toml` (publica la raíz y activa la función en `netlify/functions`). No hace falta configurar nada más ni variables de entorno — la clave la pone cada usuario dentro de la app.
4. Haz clic en **Deploy**. Cuando termine, abre la URL que te da Netlify.

También puedes probarlo en tu computadora antes de subirlo:
```
npm install -g netlify-cli
netlify dev
```
Esto levanta el sitio y la función en `http://localhost:8888`.

> Nota: el "deploy manual" arrastrando la carpeta a Netlify Drop solo sirve para vista previa del diseño; para que la función `chat.js` funcione de verdad necesitas el flujo de Git de arriba (o `netlify deploy` con la CLI).

## 3. Usar Nexus

1. Abre el sitio, entra a **Configuración** (ícono de engrane abajo del menú lateral).
2. Pega tu clave `nvapi-...` y, si quieres, cambia el modelo (por defecto `meta/llama-3.3-70b-instruct`).
3. Escribe, adjunta o graba, y envía.

## Límites a tener en cuenta

- Las imágenes viajan como base64 dentro de la petición; si son muy pesadas (varios MB) la función puede rechazarlas por el límite de tamaño de Netlify Functions (~6 MB por petición). Conviene subir imágenes ya comprimidas.
- El modelo debe tener capacidad de "vision" para poder interpretar imágenes; con un modelo solo de texto, la imagen se envía pero el modelo puede ignorarla o dar error.
- La cuenta gratuita de NVIDIA tiene límites de uso; si ves errores 429, espera un momento o revisa tu cuota en build.nvidia.com.
