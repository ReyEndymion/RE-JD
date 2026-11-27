/**
 * Pruebas simuladas de RE-JD con un stub del servidor JD2.
 * Sin JD real, sin WhatsApp.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { JDownloaderClient } from '../lib/jdownloader.js'
import { normalizeVariants, variantsText, qualityOf } from '../lib/formats.js'

function stubFetch () {
  const calls = []
  let lastPackageName = 'RE-JD test 1'
  const fetchFn = async (url, opts) => {
    calls.push({ url, body: JSON.parse(opts.body || '{}') })
    if (url.endsWith('/linkgrabberv2/addLinks')) {
      lastPackageName = JSON.parse(opts.body || '{}').packageName || lastPackageName
      return { ok: true, json: async () => ({ data: true }) }
    }
    if (url.endsWith('/linkgrabberv2/queryPackages')) {
      return { ok: true, json: async () => ({ data: [{ uuid: 'pkg-1', name: lastPackageName }] }) }
    }
    if (url.endsWith('/linkgrabberv2/queryLinks')) {
      return {
        ok: true,
        json: async () => ({
          data: [
            { uuid: 'link-720', name: 'archivo 720p.mp4', bytesTotal: 100 * 1024 * 1024, host: 'mediafire.com', url: 'https://example.com/a720' },
            { uuid: 'link-1080', name: 'archivo 1080p.mp4', bytesTotal: 300 * 1024 * 1024, host: 'mediafire.com', url: 'https://example.com/a1080' },
            { uuid: 'link-1080', name: 'archivo 1080p.mp4', bytesTotal: 300 * 1024 * 1024, host: 'mediafire.com', url: 'https://example.com/a1080' }
          ]
        })
      }
    }
    if (url.endsWith('/linkgrabberv2/moveToDownloadlist')) {
      return { ok: true, json: async () => ({ data: true }) }
    }
    if (url.endsWith('/downloadsV2/start')) {
      return { ok: true, json: async () => ({ data: true }) }
    }
    if (url.endsWith('/downloadsV2/queryLinks')) {
      return {
        ok: true,
        json: async () => ({
          data: [{ uuid: 'link-1080', name: 'archivo 1080p.mp4', bytesTotal: 300 * 1024 * 1024, finished: true, saveTo: './downloads/archivo 1080p.mp4' }]
        })
      }
    }
    return { ok: false, status: 404, text: async () => 'not found' }
  }
  return { fetchFn, calls }
}

test('ask devuelve variantes y formats las normaliza sin duplicados', async () => {
  const { fetchFn } = stubFetch()
  const jd = new JDownloaderClient({ apiUrl: 'http://127.0.0.1:3129', timeoutMs: 5000, downloadTimeoutMs: 5000 }, fetchFn)
  const result = await jd.ask('https://example.com/a1080', { chatId: 'test' })
  const variants = normalizeVariants(result.links)
  assert.equal(variants.length, 2)
  assert.equal(variants[0].calidad, '1080P')
  assert.equal(variants[0].tamanoBytes, 300 * 1024 * 1024)
  assert.equal(variants[1].calidad, '720P')
  assert.match(variantsText(variants), /1\. archivo 1080p\.mp4/)
})

test('qualityOf detecta 720p/1080p/4K y vacío cuando no hay', () => {
  assert.equal(qualityOf('video 720p.mp4'), '720P')
  assert.equal(qualityOf('pelicula 4K.mkv'), '4K')
  assert.equal(qualityOf('documento.pdf'), '')
})

test('download mueve a la lista, arranca y devuelve el archivo', async () => {
  const { fetchFn } = stubFetch()
  const jd = new JDownloaderClient({ apiUrl: 'http://127.0.0.1:3129', timeoutMs: 5000, downloadTimeoutMs: 5000 }, fetchFn)
  const out = await jd.download('chat-1', { linkIds: ['link-1080'] })
  assert.equal(out.bytesTotal, 300 * 1024 * 1024)
  assert.match(out.filePath, /1080p/)
})

test('health falla limpio cuando JD2 no responde', async () => {
  const failing = async () => { throw new Error('ECONNREFUSED') }
  const jd = new JDownloaderClient({ apiUrl: 'http://127.0.0.1:3129', timeoutMs: 1000 }, failing)
  const h = await jd.health()
  assert.equal(h.ok, false)
  assert.match(h.error, /ECONNREFUSED/)
})

test('ask sin input lanza error claro', async () => {
  const { fetchFn } = stubFetch()
  const jd = new JDownloaderClient({}, fetchFn)
  await assert.rejects(() => jd.ask('   '), /Falta el nombre o el enlace/)
})
