export const WELL_IMAGE_FILES = [
  'WhatsApp Image 2026-04-08 at 11.11.07 AM.jpeg',
  'WhatsApp Image 2026-04-08 at 11.11.08 AM.jpeg',
  'WhatsApp Image 2026-04-08 at 11.11.09 AM.jpeg',
  'WhatsApp Image 2026-04-08 at 11.11.23 AM.jpeg',
  'WhatsApp Image 2026-04-08 at 11.11.24AM.jpeg',
]

export function resolveWellImage(fileName) {
  return encodeURI(`${import.meta.env.BASE_URL}well_images/${fileName}`)
}
