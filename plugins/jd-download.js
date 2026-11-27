/**
 * RE-JD — plugin de ejemplo para ANI / BotService.
 *
 * Flujo (idea de Rey):
 *   1. Usuario: #jd <nombre o enlace>
 *   2. El bot le pide a JDownloader (por API) que analice el enlace.
 *   3. El servidor responde con los formatos disponibles.
 *   4. El bot le pregunta al usuario qué archivo quiere y en qué calidad.
 *   5. El usuario responde con el número; el bot descarga y envía el
 *      archivo por WhatsApp, y borra el temporal.
 *
 * Esto es un ejemplo adaptado al estilo de plugins de ANI: un handler
 * con `command` y un `before` para la respuesta de elección. No depende
 * de archivos de ANI que no existan aquí: el cliente JD vive en
 * lib/jdownloader.js de ESTE repo, y la lista de formatos en
 * lib/formats.js. Para usarlo en ANI, copia lib/ a lib/ y este plugin
 * a plugins/, y configura las variables de entorno de .env.example.
 *
 * El estado de la elección se guarda en memoria (pendingChoices) porque
 * es un prototipo. En producción debe persistir en la base de datos del
 * bot (la de chats de Rey), para que sobreviva a un reinicio.
 */

import fs from 'fs'
import { JDownloaderClient } from '../lib/jdownloader.js'
import { normalizeVariants, variantsText } from '../lib/formats.js'

const jd = new JDownloaderClient()
const pendingChoices = new Map() // sender -> { variants, chatId }

const handler = async (m, { conn, text, usedPrefix, command }) => {
  const input = (text || '').trim()
  if (!input) {
    return conn.reply(
      m.chat,
      `Uso: ${usedPrefix}${command} <nombre o enlace>\nEjemplo: ${usedPrefix}${command} https://ejemplo.com/archivo.zip`,
      m
    )
  }

  const health = await jd.health()
  if (!health.ok) {
    return conn.reply(
      m.chat,
      'El servidor de JDownloader no responde. Revisa que JD2 esté corriendo en tu servidor y que JD_API_URL esté bien.',
      m
    )
  }

  await conn.reply(m.chat, 'Buscando formatos en el servidor, espera...', m)
  let result
  try {
    result = await jd.ask(input, { chatId: m.chat })
  } catch (err) {
    return conn.reply(m.chat, `No pude pedirle formatos al servidor: ${err.message}`, m)
  }

  const variants = normalizeVariants(result.links)
  if (variants.length === 0) {
    return conn.reply(
      m.chat,
      'El servidor no encontró formatos para eso. Si pusiste un nombre, prueba pegando el enlace directo del archivo.',
      m
    )
  }

  if (variants.length === 1) {
    // Un solo formato: no hay nada que preguntar, se descarga directo.
    return downloadAndSend(conn, m, variants[0])
  }

  pendingChoices.set(m.sender, { variants, chatId: m.chat })
  return conn.reply(
    m.chat,
    `Encontré estos archivos. Responde con el número del que quieres:\n\n${variantsText(variants)}`,
    m
  )
}

handler.before = async (m, { conn }) => {
  const pending = pendingChoices.get(m.sender)
  if (!pending || !m.text) return false
  const choice = Number((m.text || '').trim())
  if (!Number.isInteger(choice) || choice < 1 || choice > pending.variants.length) return false
  pendingChoices.delete(m.sender)
  const variant = pending.variants[choice - 1]
  await downloadAndSend(conn, m, variant)
  return true
}

async function downloadAndSend (conn, m, variant) {
  await conn.reply(m.chat, `Descargando ${variant.nombre} (${variant.tamanoTexto})...`, m)
  try {
    const { filePath } = await jd.download(m.chat, {
      linkIds: [variant.variantId],
      fileName: variant.nombre
    })
    const file = filePath && fs.existsSync(filePath) ? filePath : null
    if (!file) {
      return conn.reply(m.chat, 'La descarga terminó pero no encontré el archivo en el servidor.', m)
    }
    await conn.sendMessage(m.chat, {
      document: fs.readFileSync(file),
      fileName: variant.nombre,
      mimetype: 'application/octet-stream'
    }, { quoted: m })
    // Limpieza del temporal: el archivo ya se envió, no se guarda.
    try { fs.unlinkSync(file) } catch {}
  } catch (err) {
    await conn.reply(m.chat, `No se pudo descargar: ${err.message}`, m)
  }
}

handler.help = ['jd <nombre o enlace>']
handler.tags = ['downloader']
handler.command = ['jd', 'jdownloader']
export default handler
