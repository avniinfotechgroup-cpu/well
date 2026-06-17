import { motion, useInView } from 'framer-motion'
import { useRef } from 'react'
import { ArrowRight, MapPin, ShieldCheck, Users, Building2, Award, Globe } from 'lucide-react'
import { Link } from 'react-router-dom'
import HeroIndiaMap from '../../../../components/maps/HeroIndiaMap'

const highlights = [
  { icon: MapPin, title: 'Geo-Tagged Evidence', text: 'Location, timestamp, and field photos per well.' },
  { icon: ShieldCheck, title: 'Two-Step Verification', text: 'Mentor approval plus AI duplicate checks.' },
  { icon: Globe, title: 'National Repository', text: 'MoHUA-owned database for planning and research.' },
]

const stats = [
  { icon: Users, value: '2,000+', label: 'Students Enrolled' },
  { icon: Building2, value: '200+', label: 'Institutions' },
  { icon: Award, value: '₹200', label: 'Per Verified Well' },
]

const coverage = [
  { label: 'States onboarded', value: '28' },
  { label: 'Districts targeted', value: '250+' },
  { label: 'Mission goal', value: '10,000 wells' },
]

export function Hero() {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, amount: 0.2 })

  return (
    <section
      ref={ref}
      className="relative overflow-hidden bg-[radial-gradient(circle_at_20%_20%,rgba(255,153,51,0.12),transparent_45%),radial-gradient(circle_at_80%_10%,rgba(19,136,8,0.12),transparent_40%),linear-gradient(180deg,#f8f5ef,white)] pt-24 sm:pt-28 md:pt-32 lg:pt-36 pb-12 sm:pb-16 lg:pb-20"
    >
      <div className="absolute inset-0">
        <div className="absolute left-0 top-0 h-1 w-full bg-gradient-to-r from-amber-500 via-white to-emerald-600" />
        <div className="absolute right-0 top-1/4 hidden h-56 w-56 rounded-full border border-slate-200/60 bg-white/40 blur-3xl lg:block" />
        <div className="absolute bottom-10 left-10 hidden h-40 w-40 rounded-full border border-slate-200/50 bg-white/60 blur-2xl lg:block" />
      </div>

      <div className="relative mx-auto max-w-7xl px-3 sm:px-4 lg:px-8">
        <div className="grid items-center gap-8 lg:gap-12 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="space-y-8">
            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="font-display text-2xl sm:text-3xl md:text-4xl lg:text-5xl xl:text-6xl font-bold leading-tight text-slate-900"
            >
              National Mission for
              <span className="block text-slate-700">Traditional Well Documentation</span>
              <span className="block text-amber-700">(Pin The Well)</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="text-sm sm:text-base leading-relaxed text-slate-600"
            >
              A Government of India mission by the Ministry of Housing and Urban Affairs to create a verified, geo-tagged national inventory of traditional wells with AI and mentor-led validation.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6, delay: 0.3 }}
              className="grid gap-3 sm:gap-4 grid-cols-1 xs:grid-cols-2 lg:grid-cols-3"
            >
              {highlights.map((item, index) => {
                const Icon = item.icon
                return (
                  <motion.div
                    key={item.title}
                    initial={{ opacity: 0, y: 10 }}
                    animate={isInView ? { opacity: 1, y: 0 } : {}}
                    transition={{ duration: 0.4, delay: 0.4 + index * 0.1 }}
                    className="rounded-xl sm:rounded-2xl border border-slate-200 bg-white p-3 sm:p-4 shadow-sm"
                  >
                    <div className="mb-2 sm:mb-3 flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
                      <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-slate-900">{item.title}</div>
                    <div className="mt-1 text-[10px] sm:text-xs text-slate-500">{item.text}</div>
                  </motion.div>
                )
              })}
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6, delay: 0.4 }}
              className="flex flex-wrap items-center gap-2 sm:gap-4"
            >
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-4 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-white shadow-lg transition-all hover:bg-slate-800"
              >
                Register for the Mission
                <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </Link>
              <button
                onClick={() => {
                  const element = document.querySelector('#overview')
                  if (element) {
                    const offsetTop = element.getBoundingClientRect().top + window.pageYOffset - 96
                    window.scrollTo({ top: offsetTop, behavior: 'smooth' })
                  }
                }}
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-slate-700 transition-all hover:border-slate-300 hover:text-slate-900"
              >
                Read Programme Brief
              </button>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6, delay: 0.5 }}
              className="flex flex-wrap items-center gap-2 sm:gap-3 text-[10px] sm:text-xs text-slate-500"
            >
              {stats.map((stat) => {
                const Icon = stat.icon
                return (
                  <div key={stat.label} className="flex items-center gap-1.5 sm:gap-2 rounded-full border border-slate-200 bg-white px-2 sm:px-3 py-1.5 sm:py-2">
                    <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-700" />
                    <span className="font-semibold text-slate-900 text-xs sm:text-sm">{stat.value}</span>
                    <span className="text-[10px] sm:text-xs">{stat.label}</span>
                  </div>
                )
              })}
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={isInView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="rounded-2xl sm:rounded-3xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xl"
          >
            <HeroIndiaMap 
              height={240}
              onStateClick={(stateName) => {
                console.log('Selected state:', stateName)
                // You can add navigation or other actions here
              }}
            />

            <div className="mt-4 sm:mt-6 grid gap-2 sm:gap-3 grid-cols-1 xs:grid-cols-3">
              {coverage.map((item) => (
                <div key={item.label} className="rounded-xl sm:rounded-2xl border border-slate-200 bg-white px-3 sm:px-4 py-2 sm:py-3 text-center">
                  <div className="text-base sm:text-lg font-bold text-slate-900">{item.value}</div>
                  <div className="text-[10px] sm:text-xs text-slate-500">{item.label}</div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}