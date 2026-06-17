import { motion, useInView } from 'framer-motion'
import { useRef } from 'react'

export function PartnerLogos() {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, amount: 0.5 })
  const logoBase = import.meta.env.BASE_URL

  const partners = [
    { src: `${logoBase}logos/mohua.png`, alt: 'Ministry of Housing and Urban Affairs (MoHUA)' },
    { src: `${logoBase}logos/anuvadini.png`, alt: 'Anuvadini Foundation' },
  ]

  return (
    <section ref={ref} className="border-y border-slate-200 bg-[radial-gradient(circle_at_20%_20%,rgba(255,153,51,0.12),transparent_45%),radial-gradient(circle_at_80%_10%,rgba(19,136,8,0.12),transparent_40%),linear-gradient(180deg,#f8f5ef,white)] py-8 sm:py-10">
      <div className="mx-auto max-w-7xl px-3 sm:px-4 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.5 }}
          className="flex flex-col items-center gap-4 sm:gap-6 md:flex-row md:justify-between"
        >
          <div className="text-[10px] sm:text-xs font-semibold uppercase tracking-[0.25em] sm:tracking-[0.3em] text-slate-500">Official Partners</div>
          <div className="flex items-center gap-4 sm:gap-6">
            {partners.map((partner, index) => (
              <motion.div
                key={partner.src}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={isInView ? { opacity: 1, scale: 1 } : {}}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                whileHover={{ scale: 1.03, y: -4 }}
                className="flex cursor-pointer items-center justify-center rounded-xl sm:rounded-2xl border border-slate-200 bg-white px-4 sm:px-6 py-2 sm:py-3 shadow-sm transition-shadow hover:border-slate-300 hover:shadow-lg"
              >
                <img
                  src={partner.src}
                  alt={partner.alt}
                  className="h-10 sm:h-12 md:h-14 w-auto object-contain"
                  loading="lazy"
                />
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  )
}