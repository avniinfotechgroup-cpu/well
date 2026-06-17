const trimTrailingSlash = (value) => String(value || '').replace(/\/+$/, '')

const getApiBaseUrl = () => trimTrailingSlash(import.meta.env.VITE_API_URL || '/api')

export const getMediaBaseUrl = () => {
  const apiBase = getApiBaseUrl()

  if (!apiBase || apiBase === '/api') return ''

  if (/^https?:\/\//i.test(apiBase)) {
    try {
      const parsed = new URL(apiBase)
      parsed.pathname = parsed.pathname.replace(/\/api\/?$/i, '')
      parsed.search = ''
      parsed.hash = ''
      return trimTrailingSlash(parsed.toString())
    } catch {
      return apiBase.replace(/\/api$/i, '')
    }
  }

  return apiBase.replace(/\/api$/i, '')
}

export const resolveMediaUrl = (media) => {
  if (!media) return ''

  const raw = typeof media === 'string'
    ? media
    : media.url || media.secure_url || media.fileUrl || media.path || media.storagePath || ''

  const value = String(raw || '').trim()
  if (!value) return ''

  if (/^(https?:|data:|blob:)/i.test(value)) return value

  const clean = value.replace(/\\/g, '/').replace(/^\/+/, '')
  const mediaBase = getMediaBaseUrl()

  if (/^api\/media\//i.test(clean)) return `${mediaBase}/${clean}`
  if (/^media\//i.test(clean)) return `${mediaBase}/api/${clean}`
  if (/^api\/uploads\//i.test(clean)) return `${mediaBase}/${clean.replace(/^api\//i, '')}`
  if (/^uploads\//i.test(clean)) return `${mediaBase}/${clean}`

  return `${mediaBase}/uploads/${clean}`
}
