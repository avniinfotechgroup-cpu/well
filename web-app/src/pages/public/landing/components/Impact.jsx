import { motion, useInView } from 'framer-motion'
import { useRef, useState, useEffect } from 'react'
import { Droplets, Users, Building, Database, Globe, Landmark, TrendingUp, Heart, Award, FileText, Cpu, Map } from 'lucide-react'

function AnimatedCounter({ end, duration = 1800, suffix = '', prefix = '' }) {
  const [count, setCount] = useState(0)
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true })

  useEffect(() => {
    if (!isInView) return
    let startTime = null
    const animate = (timestamp) => {
      if (!startTime) startTime = timestamp
      const progress = timestamp - startTime
      const percentage = Math.min(progress / duration, 1)
      const easeOutQuad = 1 - (1 - percentage) * (1 - percentage)
      const currentCount = Math.floor(end * easeOutQuad)
      setCount(currentCount)
      if (percentage < 1) requestAnimationFrame(animate)
      else setCount(end)
    }
    requestAnimationFrame(animate)
  }, [isInView, end, duration])

  return <span ref={ref}>{prefix}{count.toLocaleString()}{suffix}</span>
}

const stats = [
  { icon: Droplets, value: 10000, suffix: '', label: 'Wells to Document', color: 'from-blue-500 to-cyan-500' },
  { icon: Users, value: 2000, suffix: '+', label: 'Students Engaged', color: 'from-emerald-500 to-teal-500' },
  { icon: Building, value: 200, suffix: '+', label: 'Institutions', color: 'from-purple-500 to-violet-500' },
  { icon: Database, value: 100, suffix: '%', label: 'Digital Process', color: 'from-amber-500 to-orange-500' },
]

const impactIcons = [TrendingUp, Heart, Award, FileText, Cpu, Map]

const impacts = [
  { title: 'Water Conservation', description: 'Support sustainable groundwater management and urban resilience.' },
  { title: 'Youth Empowerment', description: 'Engage students in nation-building fieldwork.' },
  { title: 'Cultural Heritage', description: 'Preserve traditional water assets and knowledge.' },
  { title: 'Data-Driven Policy', description: 'Enable evidence-based planning and research.' },
  { title: 'Technology Adoption', description: 'Showcase AI at national documentation scale.' },
  { title: 'National Repository', description: "India's first verified, geo-tagged well database." },
]

export function Impact() {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, amount: 0.1 })

  return (
    <section ref={ref} className="relative overflow-hidden bg-[radial-gradient(circle_at_20%_20%,rgba(255,153,51,0.12),transparent_45%),radial-gradient(circle_at_80%_10%,rgba(19,136,8,0.12),transparent_40%),linear-gradient(180deg,#f8f5ef,white)] py-28">
      <div className="absolute inset-0">
        <div className="absolute left-0 top-0 h-full w-full bg-[linear-gradient(90deg,rgba(15,23,42,0.04)_1px,transparent_1px),linear-gradient(180deg,rgba(15,23,42,0.04)_1px,transparent_1px)] bg-[size:28px_28px]" />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          className="mx-auto max-w-3xl text-center"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-slate-600">
            <Landmark className="h-3.5 w-3.5 text-amber-600" />
            National Impact
          </div>
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="mt-6 font-display text-4xl font-bold text-slate-900 sm:text-5xl"
          >
            Measurable outcomes at national scale
          </motion.h2>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="mt-4 text-lg text-slate-600"
          >
            This mission-mode programme strengthens water conservation, youth engagement, and evidence-based policy.
          </motion.p>
        </motion.div>

        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat, index) => {
            const Icon = stat.icon
            return (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 30 }}
                animate={isInView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.5, delay: 0.3 + index * 0.1 }}
                whileHover={{ y: -6, scale: 1.02 }}
                className="group cursor-pointer rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm transition-all hover:shadow-xl"
              >
                <motion.div
                  whileHover={{ scale: 1.05 }}
                  className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br ${stat.color} shadow-lg`}
                >
                  <Icon className="h-7 w-7 text-white" />
                </motion.div>
                <motion.div
                  initial={{ scale: 0.5 }}
                  animate={isInView ? { scale: 1 } : {}}
                  transition={{ duration: 0.5, delay: 0.5 + index * 0.1 }}
                  className="text-3xl font-bold text-slate-900"
                >
                  <AnimatedCounter end={stat.value} suffix={stat.suffix} />
                </motion.div>
                <div className="mt-1 text-sm font-semibold text-slate-600">{stat.label}</div>
              </motion.div>
            )
          })}
        </div>

        <div className="mt-16 grid gap-6 lg:grid-cols-[1fr_1.1fr]">
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            animate={isInView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.5 }}
            whileHover={{ y: -4, shadow: "0 20px 40px rgba(0,0,0,0.08)" }}
            className="cursor-pointer rounded-3xl border border-slate-200 bg-white p-8 text-slate-900 shadow-sm transition-all hover:shadow-xl"
          >
            <div className="flex items-center gap-3">
              <motion.div
                whileHover={{ scale: 1.05 }}
                className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 shadow-lg"
              >
                <Globe className="h-6 w-6 text-white" />
              </motion.div>
              <div>
                <div className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Data Ownership</div>
                <div className="text-xl font-semibold text-slate-900">MoHUA Database</div>
              </div>
            </div>
            <motion.p
              initial={{ opacity: 0 }}
              animate={isInView ? { opacity: 1 } : {}}
              transition={{ duration: 0.5, delay: 0.7 }}
              className="mt-4 text-sm text-slate-600"
            >
              All data collected is owned by the Ministry of Housing and Urban Affairs and powers water conservation planning.
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.5, delay: 0.8 }}
              className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600"
            >
              Uses include urban planning, groundwater management, policy research, and conservation initiatives.
            </motion.div>
          </motion.div>

          <div className="grid gap-4 sm:grid-cols-2">
            {impacts.map((impact, index) => {
              const Icon = impactIcons[index]
              const colors = [
                'from-amber-500 to-orange-500',
                'from-emerald-600 to-emerald-800',
                'from-blue-700 to-indigo-800',
                'from-slate-700 to-slate-900',
                'from-rose-600 to-rose-800',
                'from-cyan-700 to-sky-800',
              ]
              return (
                <motion.div
                  key={impact.title}
                  initial={{ opacity: 0, y: 20 }}
                  animate={isInView ? { opacity: 1, y: 0 } : {}}
                  transition={{ duration: 0.5, delay: 0.6 + index * 0.08 }}
                  whileHover={{ y: -4, scale: 1.02 }}
                  className="group cursor-pointer rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:shadow-lg hover:border-slate-300"
                >
                  <div className="flex items-center gap-3">
                    <motion.div
                      whileHover={{ scale: 1.05 }}
                      className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${colors[index]} shadow-md`}
                    >
                      <Icon className="h-5 w-5 text-white" />
                    </motion.div>
                    <div className="text-sm font-semibold text-slate-900 group-hover:text-teal-700 transition-colors">{impact.title}</div>
                  </div>
                  <motion.div
                    initial={{ opacity: 0.7 }}
                    className="mt-2 text-xs text-slate-500"
                  >
                    {impact.description}
                  </motion.div>
                </motion.div>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}