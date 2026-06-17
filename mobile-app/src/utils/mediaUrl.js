import { API_ORIGIN } from '../config/api'

export const resolveMediaUrl = (media, origin = API_ORIGIN) => {
  if (!media) return ''

  const raw = typeof media === 'string'
    ? media
    : media.url || media.secure_url || media.fileUrl || media.path || media.storagePath || ''

  const value = String(raw || '').trim()
  if (!value) return ''
  if (/^(https?:|data:|blob:|file:)/i.test(value)) return value

  const clean = value.replace(/\\/g, '/').replace(/^\/+/, '')
  const base = String(origin || '').replace(/\/+$/, '')

  if (/^api\/uploads\//i.test(clean)) return `${base}/${clean.replace(/^api\//i, '')}`
  if (/^uploads\//i.test(clean)) return `${base}/${clean}`
  if (/^api\/media\//i.test(clean)) return `${base}/${clean}`
  if (/^media\//i.test(clean)) return `${base}/api/${clean}`

  return `${base}/uploads/${clean}`
}
