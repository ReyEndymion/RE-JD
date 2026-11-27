# RE-JD

Servicio JDownloader 2 como API para bots de WhatsApp, idea de Rey.

## La idea, en una frase

El bot no descarga nada directo: le pide a tu servidor el nombre de un archivo o un enlace, el servidor con JDownloader busca o usa el enlace, captura los formatos disponibles, y el bot le pregunta al usuario en WhatsApp **qué archivo quiere descargar y en qué calidad**, dependiendo de la respuesta del servidor. Cualquier archivo descargable, no solo MediaFire.

## Arquitectura

```
Usuario en WhatsApp
      |
      |  #jd <nombre o enlace>
      v
Bot (ANI / BotService) — plugins/jd-download.js
      |
      |  POST /linkgrabberv2/addLinks + queryLinks
      |  (HTTP, API local de JD2)
      v
Servidor de Rey — JDownloader 2 (Java, proceso aparte)
      |  busca / analiza el enlace, captura formatos
      v
Bot le muestra la lista al usuario -> usuario elige número
      |
      |  POST /linkgrabberv2/moveToDownloadlist + /downloadsV2/start
      v
JDownloader descarga -> bot envía el archivo por WhatsApp
      -> borra el temporal
```

JDownloader **no** es un módulo de JavaScript: es Java, su núcleo y sus plugins son Java. Por eso corre como servicio aparte en el servidor del bot, y el bot solo habla con él por HTTP. `yt-dlp` se mantiene como ruta principal para YouTube; JDownloader es el respaldo y la central para archivos y hosters.

## Archivos

| Archivo | Qué es |
| --- | --- |
| `lib/jdownloader.js` | Cliente de la API local de JD2: pedir formatos, descargar, cola de una descarga a la vez por chat, timeout y límite de tamaño. |
| `lib/formats.js` | Normaliza la respuesta de JD2 a una lista `{nombre, extensión, tamaño, calidad, host}` para mostrarla al usuario. |
| `plugins/jd-download.js` | Plugin de ejemplo para ANI / BotService: flujo `#jd` completo. |
| `docs/FLUJO.md` | Flujo completo en texto y lo que falta probar contra un JD2 real. |
| `.env.example` | Variables de entorno, sin valores reales. Copia a `.env`. |

## Cómo levantar JDownloader 2 en tu servidor

1. Instala Java (JD2 lo necesita) y descarga JDownloader 2.
2. Corre JD2 headless en tu servidor, **en un proceso aparte del bot**.
3. Activa el plugin **Remote Control / API** de JD2 y anota el puerto (por defecto `3129`).
4. Configura en JD2 la carpeta de descarga, que debe ser la misma que `DOWNLOAD_DIR` en tu `.env`.
5. Copia `.env.example` a `.env` y llena `JD_API_URL`, y usuario/contraseña solo si los configuraste en JD2.
6. Desde el bot, prueba con `#jd <un enlace de MediaFire>` y revisa que el servidor responda con formatos.

## Variables de entorno

Ver `.env.example`. Sin credenciales en el repo: `.env` está en `.gitignore`.

## Límites y advertencias

- **JDownloader es Java y pesado en RAM y disco.** Mantenlo separado del proceso del bot. Es el mismo problema de recursos por el que se abandonó SubBots.
- **Nunca expongas la API de JD2 a internet sin autenticación.** Por defecto escucha en `127.0.0.1`; si la abres, pon usuario y contraseña y, mejor, solo accesible desde tu red o por túnel.
- **Búsqueda por nombre:** JD2 por sí solo no busca por nombre en internet; analiza enlaces. Si el usuario escribe solo un nombre, el servidor debe resolverlo primero (ver `docs/FLUJO.md`); si no se resuelve, el bot le pide el enlace directo.
- **Límite de tamaño:** `MAX_FILE_MB` (por defecto 500). WhatsApp también tiene sus propios límites de envío; un archivo muy grande no se va a poder mandar por WhatsApp aunque JD2 lo baje.
- **Prototipo sin probar contra un JD2 real:** los endpoints usados son los documentados de la API local de JD2, pero hay que verificarlos contra el JD2 del servidor de Rey. Ver `docs/FLUJO.md`.

## Pruebas

```
node --check lib/jdownloader.js lib/formats.js plugins/jd-download.js
node --test test/
```

Las pruebas usan un stub del servidor JD, sin conectar a un JD real ni a WhatsApp.
