import { motion, useInView } from 'framer-motion'
import { useRef } from 'react'
import { Smartphone, Brain, MapPin, Database, Shield, Zap } from 'lucide-react'
import { ImageWithFallback } from './figma/ImageWithFallback'
import { resolveWellImage } from '../wellImages'

const features = [
  { icon: MapPin, title: 'Geo-tagging', description: 'GPS capture with timestamped evidence.' },
  { icon: Brain, title: 'AI Recognition', description: 'Well type identification and duplicate screening.' },
  { icon: Database, title: 'Contextual Data', description: 'Auto-fetch administrative and locality metadata.' },
  { icon: Shield, title: 'Quality Assurance', description: 'Mentor verification before database entry.' },
  { icon: Zap, title: 'Monitoring', description: 'Live progress dashboards for institutions.' },
  { icon: Smartphone, title: 'Mentor Console', description: 'Fast approvals and institutional reporting.' },
]

const pipeline = [
  'Capture field photos and video',
  'AI extracts metadata and checks',
  'Mentor verification and approval',
  'MoHUA national repository update',
]

export function Technology() {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, amount: 0.2 })

  return (
    <section id="technology" ref={ref} className="bg-[radial-gradient(circle_at_20%_20%,rgba(255,153,51,0.12),transparent_45%),radial-gradient(circle_at_80%_10%,rgba(19,136,8,0.12),transparent_40%),linear-gradient(180deg,#f8f5ef,white)] py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          className="mx-auto max-w-3xl text-center"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-slate-600">
            Digital Architecture
          </div>
          <h2 className="mt-6 font-display text-4xl font-bold text-slate-900 sm:text-5xl">
            Secure pipeline for <span className="text-amber-700">verified submissions</span>
          </h2>
          <p className="mt-4 text-lg text-slate-600">Designed for accuracy, auditability, and national scale.</p>
        </motion.div>

        <div className="mt-16 grid gap-10 lg:grid-cols-[1fr_1.1fr]">
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            animate={isInView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.6 }}
            whileHover={{ y: -4, shadow: "0 20px 40px rgba(0,0,0,0.08)" }}
            className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm transition-shadow"
          >
            <div className="relative overflow-hidden rounded-2xl">
              <motion.div whileHover={{ scale: 1.05 }} className="overflow-hidden">
                <ImageWithFallback
                  src={resolveWellImage('WhatsApp Image 2026-04-08 at 11.11.09 AM.jpeg')}
                  alt="Well documentation technology"
                  className="h-[420px] w-full object-cover transition-transform duration-500"
                />
              </motion.div>
              <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 via-slate-900/10 to-transparent" />
            </div>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {pipeline.map((step, index) => (
                <motion.div
                  key={step}
                  initial={{ opacity: 0, x: -10 }}
                  animate={isInView ? { opacity: 1, x: 0 } : {}}
                  transition={{ duration: 0.5, delay: 0.3 + index * 0.1 }}
                  whileHover={{ scale: 1.02, x: 5 }}
                  className="flex cursor-pointer items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 transition-all hover:border-slate-300 hover:shadow-md"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-xs font-semibold text-white shadow-md">
                    {index + 1}
                  </div>
                  <div className="text-sm text-slate-600">{step}</div>
                </motion.div>
              ))}
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 30 }}
            animate={isInView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="grid gap-4 sm:grid-cols-2"
          >
            {features.map((feature, index) => {
              const Icon = feature.icon
              return (
                <motion.div
                  key={feature.title}
                  initial={{ opacity: 0, y: 20 }}
                  animate={isInView ? { opacity: 1, y: 0 } : {}}
                  transition={{ duration: 0.5, delay: 0.2 + index * 0.05 }}
                  whileHover={{ y: -4, shadow: "0 10px 30px rgba(0,0,0,0.08)" }}
                  className="cursor-pointer rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:border-slate-300"
                >
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-md"
                  >
                    <Icon className="h-6 w-6" />
                  </motion.div>
                  <div className="text-sm font-semibold text-slate-900">{feature.title}</div>
                  <div className="mt-2 text-sm text-slate-500">{feature.description}</div>
                </motion.div>
              )
            })}
          </motion.div>
        </div>
      </div>
    </section>
  )
}