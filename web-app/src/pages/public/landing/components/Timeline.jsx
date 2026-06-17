import { motion, useInView } from 'framer-motion'
import { useRef } from 'react'
import { Calendar, GraduationCap, Building2, Award, IndianRupee, Shield, MapPin, Users } from 'lucide-react'

const phases = [
  {
    phase: 'Phase I',
    title: 'Awareness & Registration',
    description: 'Institution onboarding, student registration, and mentor allocation.',
  },
  {
    phase: 'Phase II',
    title: 'Field Execution',
    description: 'Field visits, uploads, mentor verification, and monitoring.',
  },
  {
    phase: 'Phase III',
    title: 'Evaluation & Closure',
    description: 'Data validation, honorarium processing, and reports.',
  },
]

const stats = [
  { icon: IndianRupee, value: '₹200', label: 'Per Well', sub: 'Student Earning' },
  { icon: GraduationCap, value: '2,000+', label: 'Students', sub: 'Expected' },
  { icon: Building2, value: '200+', label: 'Institutions', sub: 'Across India' },
  { icon: Award, value: 'Certificate', label: 'MoHUA Endorsed', sub: 'Official Recognition' },
]

export function Timeline() {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, amount: 0.2 })

  return (
    <section id="timeline" ref={ref} className="bg-[radial-gradient(circle_at_20%_20%,rgba(255,153,51,0.12),transparent_45%),radial-gradient(circle_at_80%_10%,rgba(19,136,8,0.12),transparent_40%),linear-gradient(180deg,#f8f5ef,white)] py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          className="mx-auto max-w-3xl text-center"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-slate-600">
            <Calendar className="h-3.5 w-3.5" />
            Programme Schedule
          </div>
          <h2 className="mt-6 font-display text-4xl font-bold text-slate-900 sm:text-5xl">
            Implementation roadmap for <span className="text-amber-700">10,000 wells</span>
          </h2>
          <p className="mt-4 text-lg text-slate-600">Phased delivery with measurable checkpoints and reporting.</p>
        </motion.div>

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat, index) => {
            const Icon = stat.icon
            const gradients = [
              'from-amber-500 to-orange-500',
              'from-slate-700 to-slate-900',
              'from-emerald-600 to-emerald-800',
              'from-blue-700 to-indigo-800',
            ]
            return (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 20 }}
                animate={isInView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                whileHover={{ y: -6, scale: 1.02 }}
                className="group cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 text-center transition-all hover:border-slate-300 hover:shadow-xl"
              >
                <motion.div whileHover={{ scale: 1.15, rotate: 5 }} className={`mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br ${gradients[index]} shadow-lg`}>
                  <Icon className="h-7 w-7 text-white" />
                </motion.div>
                <div className="text-2xl font-bold text-slate-900">{stat.value}</div>
                <div className="text-sm font-semibold text-slate-700">{stat.label}</div>
                <div className="text-xs text-slate-500 mt-1">{stat.sub}</div>
              </motion.div>
            )
          })}
        </div>

        <div className="relative mt-16 grid gap-6 lg:grid-cols-3">
          <div className="absolute left-0 right-0 top-8 hidden h-1 rounded-full bg-gradient-to-r from-amber-200 via-slate-200 to-emerald-200 lg:block" />
          {phases.map((phase, index) => (
            <motion.div
              key={phase.phase}
              initial={{ opacity: 0, y: 30 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6, delay: index * 0.1 }}
              whileHover={{ y: -6, shadow: "0 20px 40px rgba(0,0,0,0.1)" }}
              className="relative cursor-pointer rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition-all hover:border-slate-300"
            >
              <motion.div
                whileHover={{ scale: 1.1, rotate: 360 }}
                transition={{ duration: 0.5 }}
                className="absolute -top-4 left-6 flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white shadow-lg lg:-top-5"
              >
                {index + 1}
              </motion.div>
              <div className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400">{phase.phase}</div>
              <div className="mt-2 text-xl font-semibold text-slate-900">{phase.title}</div>
              <p className="mt-3 text-sm text-slate-500">{phase.description}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}