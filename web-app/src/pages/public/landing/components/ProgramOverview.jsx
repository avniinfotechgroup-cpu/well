import { motion, useInView } from 'framer-motion'
import { useRef } from 'react'
import { Database, Users, ShieldCheck, FileText, CheckCircle2, ArrowRight, Landmark } from 'lucide-react'

const objectives = [
  {
    icon: Database,
    title: 'National Inventory',
    description: 'Verified, geo-tagged repository of traditional wells across India.',
  },
  {
    icon: Users,
    title: 'Student Engagement',
    description: 'AICTE-recognized internship with structured field documentation.',
  },
  {
    icon: ShieldCheck,
    title: 'Quality Assurance',
    description: 'AI screening plus mentor verification before data acceptance.',
  },
  {
    icon: FileText,
    title: 'Policy-Ready Data',
    description: 'Data for planning, conservation, and public reporting.',
  },
]

const pillars = [
  'Documentation only, no construction work',
  'Standard operating procedures for photos and videos',
  'Data owned and governed by MoHUA',
]

export function ProgramOverview() {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, amount: 0.1 })

  return (
    <section id="overview" ref={ref} className="relative overflow-hidden bg-[radial-gradient(circle_at_20%_20%,rgba(255,153,51,0.12),transparent_45%),radial-gradient(circle_at_80%_10%,rgba(19,136,8,0.12),transparent_40%),linear-gradient(180deg,#f8f5ef,white)] py-28">
      <div className="absolute inset-0">
        <div className="absolute left-0 top-0 h-full w-full bg-[linear-gradient(90deg,rgba(15,23,42,0.05)_1px,transparent_1px),linear-gradient(180deg,rgba(15,23,42,0.05)_1px,transparent_1px)] bg-[size:24px_24px]" />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-14 lg:grid-cols-[1.05fr_0.95fr]">
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            animate={isInView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.6 }}
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={isInView ? { scale: 1 } : {}}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-slate-600"
            >
              <Landmark className="h-3.5 w-3.5 text-amber-600" />
              Programme Mandate
            </motion.div>
            <motion.h2
              initial={{ opacity: 0, y: 20 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="mt-6 font-display text-4xl font-bold text-slate-900 sm:text-5xl"
            >
              What is the National Well Documentation Mission?
            </motion.h2>
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="mt-6 text-lg text-slate-600"
            >
              A mission-mode initiative by the Ministry of Housing and Urban Affairs to build India's first verified database of traditional wells. The programme mobilizes institutions, students, and mentors through a secure, end-to-end digital workflow.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6, delay: 0.3 }}
              whileHover={{ y: -4, shadow: "0 20px 40px rgba(0,0,0,0.08)" }}
              className="mt-10 cursor-pointer rounded-3xl border border-slate-200 bg-slate-50 p-6 shadow-sm transition-all hover:shadow-xl"
            >
              <div className="text-sm font-semibold text-slate-900">Programme Pillars</div>
              <div className="mt-4 grid gap-3">
                {pillars.map((item, index) => (
                  <motion.div
                    key={item}
                    initial={{ opacity: 0, x: -10 }}
                    animate={isInView ? { opacity: 1, x: 0 } : {}}
                    transition={{ duration: 0.5, delay: 0.4 + index * 0.1 }}
                    className="flex items-center gap-3 text-sm text-slate-600"
                  >
                    <motion.div
                      whileHover={{ scale: 1.2, rotate: 10 }}
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-100"
                    >
                      <CheckCircle2 className="h-4 w-4 text-teal-600" />
                    </motion.div>
                    {item}
                  </motion.div>
                ))}
              </div>
              <motion.div whileHover={{ x: 5 }} className="mt-6 flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer">
                View official workflow
                <ArrowRight className="h-4 w-4" />
              </motion.div>
            </motion.div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 30 }}
            animate={isInView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="grid gap-6 sm:grid-cols-2"
          >
            {objectives.map((item, index) => {
              const Icon = item.icon
              return (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 30 }}
                  animate={isInView ? { opacity: 1, y: 0 } : {}}
                  transition={{ duration: 0.5, delay: 0.3 + index * 0.1 }}
                  whileHover={{ y: -8, scale: 1.02 }}
                  className="group cursor-pointer rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition-all hover:shadow-xl hover:border-slate-300"
                >
                  <motion.div whileHover={{ scale: 1.05 }} className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-lg">
                    <Icon className="h-6 w-6" />
                  </motion.div>
                  <h3 className="text-lg font-semibold text-slate-900 group-hover:text-teal-700 transition-colors">{item.title}</h3>
                  <p className="mt-2 text-sm text-slate-600">{item.description}</p>
                </motion.div>
              )
            })}
          </motion.div>
        </div>
      </div>
    </section>
  )
}