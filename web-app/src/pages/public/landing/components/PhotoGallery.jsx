import { motion, useInView } from 'framer-motion'
import { useRef } from 'react'
import { resolveWellImage } from '../wellImages'
import { Camera } from 'lucide-react'

export function PhotoGallery() {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, amount: 0.3 })

  const photos = [
    'WhatsApp Image 2026-04-08 at 11.11.07 AM.jpeg',
    'WhatsApp Image 2026-04-08 at 11.11.08 AM.jpeg',
    'WhatsApp Image 2026-04-08 at 11.11.09 AM.jpeg',
    'WhatsApp Image 2026-04-08 at 11.11.23 AM.jpeg',
  ]

  return (
    <section ref={ref} className="bg-[radial-gradient(circle_at_20%_20%,rgba(255,153,51,0.12),transparent_45%),radial-gradient(circle_at_80%_10%,rgba(19,136,8,0.12),transparent_40%),linear-gradient(180deg,#f8f5ef,white)] py-16 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-3 sm:px-4 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          className="mb-8 sm:mb-12 text-center"
        >
          <div className="mb-3 sm:mb-4 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 sm:px-4 py-1.5 sm:py-2 text-[10px] sm:text-xs font-semibold uppercase tracking-[0.25em] sm:tracking-[0.3em] text-slate-600">
            <Camera className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
            Field Evidence
          </div>
          <h2 className="font-display text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold text-slate-900">Verified Field Documentation</h2>
          <p className="mt-2 sm:mt-3 text-sm sm:text-base lg:text-lg text-slate-600">Representative photographs captured during approved field visits.</p>
        </motion.div>

        <div className="grid gap-4 sm:gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={isInView ? { opacity: 1, scale: 1 } : {}}
            transition={{ duration: 0.6 }}
            whileHover={{ scale: 1.02 }}
            className="relative cursor-pointer overflow-hidden rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xl"
          >
            <img
              src={resolveWellImage(photos[0])}
              alt="Well documentation"
              className="h-full w-full object-cover transition-transform duration-500 hover:scale-110"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 via-slate-900/20 to-transparent" />
            <div className="absolute bottom-4 sm:bottom-6 left-4 sm:left-6 text-white">
              <div className="text-xs sm:text-sm font-semibold">Heritage Wells</div>
              <div className="text-[10px] sm:text-xs text-white/80">MoHUA field documentation</div>
            </div>
          </motion.div>

          <div className="grid gap-3 sm:gap-6">
            {photos.slice(1).map((photo, index) => (
              <motion.div
                key={photo}
                initial={{ opacity: 0, y: 20 }}
                animate={isInView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.5, delay: 0.2 + index * 0.1 }}
                whileHover={{ scale: 1.03, y: -5 }}
                className="relative cursor-pointer overflow-hidden rounded-2xl sm:rounded-3xl border border-slate-200 shadow-lg"
              >
                <img
                  src={resolveWellImage(photo)}
                  alt={photo}
                  className="h-40 sm:h-48 md:h-56 w-full object-cover transition-transform duration-500 hover:scale-110"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 via-slate-900/20 to-transparent" />
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}