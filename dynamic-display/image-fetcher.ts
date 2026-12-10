const FETCH_TIMEOUT_MS = 8000
const COMMONS_API = 'https://commons.wikimedia.org/w/api.php'

export interface ImageFetchOptions {
  fallbackQuery?: string
}

function toThumbnailUrl(url: string, targetWidth: number): string {
  if (!url.includes('wikimedia.org')) return url

  const thumbMatch = url.match(/\/thumb\/(.+?)\/(\d+)px-([^/]+)$/)
  if (thumbMatch) {
    const currentWidth = parseInt(thumbMatch[2]!, 10)
    if (currentWidth > targetWidth) {
      return url.replace(/\/\d+px-([^/]+)$/, `/${targetWidth}px-$1`)
    }
    return url
  }

  const fullMatch = url.match(/\/commons\/([a-f0-9]\/[a-f0-9]{2}\/(.+))$/)
  if (fullMatch) {
    const path = fullMatch[1]!
    const filename = fullMatch[2]!
    return url.replace(`/commons/${path}`, `/commons/thumb/${path}/${targetWidth}px-${filename}`)
  }

  return url
}

function toFullResUrl(url: string): string | null {
  if (!url.includes('wikimedia.org')) return null
  const m = url.match(/\/thumb\/(.*?)\/\d+px-[^/]+$/)
  if (!m) return null
  return url.replace(/\/thumb\/(.*?)\/\d+px-[^/]+$/, `/$1`)
}

let activeAbort: AbortController | null = null

export function abortPendingFetch(): void {
  if (activeAbort) {
    activeAbort.abort()
    activeAbort = null
  }
}

export async function fetchImageToCanvas(
  url: string,
  width = 576,
  height = 240,
  options: ImageFetchOptions = {},
): Promise<HTMLCanvasElement> {
  abortPendingFetch()

  const controller = new AbortController()
  activeAbort = controller
  const signal = controller.signal

  const seen = new Set<string>()
  const urls: string[] = []
  const addUrl = (u: string | null | undefined) => {
    if (!u) return
    const trimmed = u.trim()
    if (!trimmed || seen.has(trimmed)) return
    seen.add(trimmed)
    urls.push(trimmed)
  }

  for (const candidate of imageUrlCandidates(url, width)) addUrl(candidate)
  for (const candidate of await resolveKnownImageUrls(url, width, signal)) addUrl(candidate)

  const query = normalizeQuery(options.fallbackQuery)
  for (const candidateQuery of imageSearchQueries(query)) {
    addUrl(await searchCommonsImage(candidateQuery, width, signal))
  }

  let lastErr: Error | null = null
  for (let i = 0; i < urls.length; i++) {
    const u = urls[i]!
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
    try {
      const res = await fetchWithTimeout(u, signal, FETCH_TIMEOUT_MS)
      if (!res.ok) { lastErr = new Error(`${res.status} ${u.slice(0, 60)}`); continue }
      const contentType = res.headers.get('content-type')?.toLowerCase() ?? ''
      if (contentType && !contentType.startsWith('image/')) {
        if (contentType.includes('text/html')) {
          const htmlImage = extractHtmlImageUrl(await res.text(), u)
          addUrl(htmlImage)
        }
        lastErr = new Error(`Not an image: ${contentType}`)
        continue
      }
      const blob = await res.blob()
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
      return renderToCanvas(blob, width, height)
    } catch (e) {
      if (signal.aborted) throw e
      lastErr = e instanceof Error ? e : new Error(String(e))
    }
  }
  throw lastErr ?? new Error('All URLs failed')
}

function imageSearchQueries(query: string): string[] {
  if (!query) return []
  const cleaned = query
    .replace(/[’']/g, ' ')
    .replace(/\b(mostra(?:mi|re)?|show|display|image|immagine|foto|photo|picture|of|di|del|della|un|una)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  const queries: string[] = []
  const target = cleaned || query
  if (/(^|\s)ges[uù](?=\s|$)/i.test(target) && !/(^|\s)(jesus|chiesa|church)(?=\s|$)/i.test(target)) {
    queries.push(target.replace(/(^|\s)ges[uù](?=\s|$)/gi, '$1Jesus Christ').trim())
  }
  queries.push(target, query)
  return [...new Set(queries.filter(Boolean))]
}

function imageUrlCandidates(url: string, width: number): string[] {
  const original = url.trim()
  if (!original) return []
  const thumbUrl = toThumbnailUrl(original, width)
  const fullRes = toFullResUrl(original) ?? toFullResUrl(thumbUrl)
  return [thumbUrl, original, fullRes].filter(Boolean) as string[]
}

async function resolveKnownImageUrls(url: string, width: number, signal: AbortSignal): Promise<string[]> {
  const parsed = parseUrl(url)
  if (!parsed) return []

  const host = parsed.hostname.toLowerCase()
  const path = parsed.pathname

  if (host === 'commons.wikimedia.org' && path.startsWith('/wiki/File:')) {
    const title = decodeURIComponent(path.slice('/wiki/'.length))
    const imageUrl = await resolveCommonsFile(title, width, signal)
    return imageUrl ? [imageUrl] : []
  }

  if (host.endsWith('.wikipedia.org') && path.startsWith('/wiki/')) {
    const imageUrl = await resolveWikipediaPageImage(parsed, signal)
    return imageUrl ? imageUrlCandidates(imageUrl, width) : []
  }

  return []
}

async function resolveCommonsFile(title: string, width: number, signal: AbortSignal): Promise<string | null> {
  const params = new URLSearchParams({
    action: 'query',
    titles: title,
    prop: 'imageinfo',
    iiprop: 'url|mime',
    iiurlwidth: String(width),
    format: 'json',
    origin: '*',
  })
  const res = await fetchWithTimeout(`${COMMONS_API}?${params}`, signal, FETCH_TIMEOUT_MS)
  if (!res.ok) return null
  const json = await res.json().catch(() => null)
  return imageUrlFromCommonsPages(json?.query?.pages)
}

async function searchCommonsImage(query: string, width: number, signal: AbortSignal): Promise<string | null> {
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: query,
    gsrnamespace: '6',
    gsrlimit: '8',
    prop: 'imageinfo',
    iiprop: 'url|mime',
    iiurlwidth: String(width),
    format: 'json',
    origin: '*',
  })
  const res = await fetchWithTimeout(`${COMMONS_API}?${params}`, signal, FETCH_TIMEOUT_MS)
  if (!res.ok) return null
  const json = await res.json().catch(() => null)
  return imageUrlFromCommonsPages(json?.query?.pages)
}

async function resolveWikipediaPageImage(url: URL, signal: AbortSignal): Promise<string | null> {
  const title = url.pathname.slice('/wiki/'.length)
  if (!title) return null
  const apiUrl = `${url.origin}/api/rest_v1/page/summary/${title}`
  const res = await fetchWithTimeout(apiUrl, signal, FETCH_TIMEOUT_MS)
  if (!res.ok) return null
  const json = await res.json().catch(() => null)
  return json?.originalimage?.source ?? json?.thumbnail?.source ?? null
}

function imageUrlFromCommonsPages(pages: unknown): string | null {
  if (!pages || typeof pages !== 'object') return null
  const values = Object.values(pages as Record<string, any>)
    .sort((a, b) => Number(a?.index ?? 999) - Number(b?.index ?? 999))

  for (const page of values) {
    const info = page?.imageinfo?.[0]
    const mime = String(info?.mime ?? '').toLowerCase()
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(mime)) continue
    return info?.thumburl ?? info?.url ?? null
  }

  return null
}

function extractHtmlImageUrl(html: string, baseUrl: string): string | null {
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const meta = doc.querySelector('meta[property="og:image"], meta[name="twitter:image"]')
    const content = meta?.getAttribute('content')
    return content ? new URL(content, baseUrl).toString() : null
  } catch {
    return null
  }
}

function normalizeQuery(value: string | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim().slice(0, 120)
}

function parseUrl(value: string): URL | null {
  try {
    return new URL(value.trim())
  } catch {
    return null
  }
}

async function fetchWithTimeout(url: string, signal: AbortSignal, ms: number): Promise<Response> {
  const controller = new AbortController()
  const abort = () => controller.abort()
  if (signal.aborted) controller.abort()
  else signal.addEventListener('abort', abort, { once: true })

  const timeout = setTimeout(() => {
    controller.abort()
  }, ms)
  try {
    return await fetch(url, { signal: controller.signal })
  } finally {
    clearTimeout(timeout)
    signal.removeEventListener('abort', abort)
  }
}

const MAX_DECODE_PX = 576
const MAX_BLOB_BYTES = 3 * 1024 * 1024

async function renderToCanvas(blob: Blob, w: number, h: number): Promise<HTMLCanvasElement> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(blob, {
      resizeWidth: MAX_DECODE_PX,
      resizeQuality: 'medium',
    })
  } catch {
    if (blob.size > MAX_BLOB_BYTES) throw new Error('Image too large for decode')
    bitmap = await createImageBitmap(blob)
  }

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#000000'
  ctx.fillRect(0, 0, w, h)

  const scale = Math.min(w / bitmap.width, h / bitmap.height)
  const dw = Math.round(bitmap.width * scale)
  const dh = Math.round(bitmap.height * scale)
  const dx = Math.round((w - dw) / 2)
  const dy = Math.round((h - dh) / 2)

  ctx.drawImage(bitmap, dx, dy, dw, dh)
  bitmap.close()

  ditherGreyscale16(ctx, w, h)

  return canvas
}

function ditherGreyscale16(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const imageData = ctx.getImageData(0, 0, w, h)
  const data = imageData.data

  const lum = new Float32Array(w * h)
  for (let i = 0; i < lum.length; i++) {
    lum[i] = data[i * 4]! * 0.299 + data[i * 4 + 1]! * 0.587 + data[i * 4 + 2]! * 0.114
  }

  let min = 255, max = 0
  for (let i = 0; i < lum.length; i++) {
    if (lum[i]! < min) min = lum[i]!
    if (lum[i]! > max) max = lum[i]!
  }
  const range = max - min
  if (range > 30) {
    const s = 255 / range
    for (let i = 0; i < lum.length; i++) {
      lum[i] = Math.min(255, Math.max(0, (lum[i]! - min) * s))
    }
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x
      const old = lum[idx]!
      const quantized = Math.round(old / 17) * 17
      const err = old - quantized
      lum[idx] = quantized

      if (x + 1 < w) lum[idx + 1] = lum[idx + 1]! + err * 7 / 16
      if (y + 1 < h && x > 0) lum[idx + w - 1] = lum[idx + w - 1]! + err * 3 / 16
      if (y + 1 < h) lum[idx + w] = lum[idx + w]! + err * 5 / 16
      if (y + 1 < h && x + 1 < w) lum[idx + w + 1] = lum[idx + w + 1]! + err * 1 / 16
    }
  }

  for (let i = 0; i < lum.length; i++) {
    const v = Math.min(255, Math.max(0, Math.round(lum[i]!)))
    data[i * 4] = v
    data[i * 4 + 1] = v
    data[i * 4 + 2] = v
  }

  ctx.putImageData(imageData, 0, 0)
}
