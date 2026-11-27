# Flujo completo — RE-JD

## Flujo en texto

```
1. Usuario en WhatsApp
   #jd <nombre del archivo o enlace>
        |
2. Bot (plugins/jd-download.js)
   - Revisa que JD2 responda (health: queryPackages vacío)
   - Manda el texto a lib/jdownloader.js -> ask(input)
        |
3. Cliente JD (lib/jdownloader.js)
   - POST /linkgrabberv2/addLinks
     { links, packageName, autostart: false, deepDecrypt: true,
       destinationFolder: DOWNLOAD_DIR }
   - Espera y consulta:
     POST /linkgrabberv2/queryPackages
     POST /linkgrabberv2/queryLinks { packageUUIDs: [...] }
        |
4. Servidor — JDownloader 2 (Java, proceso aparte)
   - Analiza el enlace (o el texto que le llegó)
   - Captura los enlaces/variantes que el hoster ofrece:
     nombre, tamaño, host y, si aplica, calidad/resolución
        |
5. Bot normaliza la respuesta (lib/formats.js)
   - Lista única: { variantId, nombre, extensión, tamaño,
     calidad, host, url }, ordenada por tamaño
        |
6. Bot le pregunta al usuario
   - 1 variante: descarga directo, sin preguntar
   - Varias: muestra la lista numerada, el usuario responde
     con el número (plugins/jd-download.js -> handler.before)
        |
7. Descarga (lib/jdownloader.js -> download)
   - POST /linkgrabberv2/moveToDownloadlist { linkIds }
   - POST /downloadsV2/start
   - Consulta POST /downloadsV2/queryLinks hasta que finished
   - Una descarga a la vez por chat (ChatQueue)
   - Límite de tamaño MAX_FILE_MB; si se pasa, se cancela
        |
8. Envío y limpieza
   - El bot envía el archivo por WhatsApp (documento)
   - Borra el temporal del servidor
```

## Búsqueda por nombre: el punto que falta resolver

JDownloader, por sí solo, **no busca por nombre** en internet: su trabajo es analizar enlaces y descargar lo que el hoster ofrece. Por eso el flujo tiene dos caminos:

- **El usuario pega un enlace** -> JD2 lo analiza directo. Este es el camino que sí funciona hoy con la API local.
- **El usuario escribe solo un nombre** -> alguien tiene que resolver ese nombre a un enlace antes de mandarlo a JD2. Opciones, en orden de simpleza:
  1. El bot le pide el enlace directo (lo que hace este prototipo si JD2 no devuelve variantes).
  2. El servidor tiene un buscador por nombre (por hoster o general) que devuelve enlaces candidatos, y esos se mandan a JD2.
  3. Se usa yt-dlp para YouTube (ruta principal para YouTube, ya decidida) y JD2 solo para hosters de archivos.

Esto hay que decidirlo con Rey antes de prometer la búsqueda por nombre como función terminada.

## Qué falta probar contra un JD2 real en el servidor de Rey

1. Que JD2 headless arranque y el plugin Remote Control / API escuche en el puerto configurado (por defecto 3129).
2. Que `POST /linkgrabberv2/addLinks` + `queryPackages` + `queryLinks` devuelvan variantes para un enlace de MediaFire.
3. Que `moveToDownloadlist` + `downloadsV2/start` + `queryLinks` descarguen el archivo y dejen `saveTo` donde el bot lo pueda leer.
4. Que la autenticación (si se activa en JD2) funcione con `JD_API_USER` / `JD_API_PASSWORD`.
5. Un archivo grande (cerca del límite) y un enlace que JD2 no reconoce, para ver el error real y el mensaje que le llega al usuario.
6. El plugin en ANI con un chat de prueba: pedir formatos, elegir número, recibir el documento.

## Decisiones ya tomadas

- yt-dlp sigue como ruta principal para YouTube; JD2 es respaldo y central para archivos/hosters.
- Una descarga a la vez por chat; cola simple en `ChatQueue`.
- Temporales se borran después de enviar por WhatsApp.
- Credenciales solo en variables de entorno, nunca en el repo.
