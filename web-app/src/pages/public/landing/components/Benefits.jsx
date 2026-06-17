import { motion, useInView } from 'framer-motion'
import { useRef } from 'react'
import { Award, IndianRupee, GraduationCap, Trophy, Briefcase, TrendingUp, FileCheck } from 'lucide-react'

const studentBenefits = [
  { icon: IndianRupee, title: '₹200 per verified well', description: 'Up to ₹1,000 for a maximum of five wells.' },
  { icon: Award, title: 'MoHUA Certificate', description: 'Digital internship certificate after verification.' },
  { icon: FileCheck, title: 'Verified Records', description: 'Mentor-approved submissions only.' },
  { icon: Briefcase, title: 'Official Credential', description: 'Government-recognized internship record.' },
]

const mentorBenefits = [
  { icon: IndianRupee, title: '₹2,000 per batch', description: 'Honorarium for every 10 students verified.' },
  { icon: Trophy, title: 'Certificate of Appreciation', description: 'Official recognition for mentors.' },
  { icon: TrendingUp, title: 'Mentor Console', description: 'Progress dashboards and approvals.' },
]

export function Benefits() {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, amount: 0.2 })

  return (
    <section id="benefits" ref={ref} className="bg-[radial-gradient(circle_at_20%_20%,rgba(255,153,51,0.12),transparent_45%),radial-gradient(circle_at_80%_10%,rgba(19,136,8,0.12),transparent_40%),linear-gradient(180deg,#f8f5ef,white)] py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          className="mx-auto max-w-3xl text-center"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-slate-600">
            Honorarium & Recognition
          </div>
          <h2 className="mt-6 font-display text-4xl font-bold text-slate-900 sm:text-5xl">
            Government-approved <span className="text-amber-700">Honorarium Structure</span>
          </h2>
          <p className="mt-4 text-lg text-slate-600">Transparent payouts, certificates, and verified participation.</p>
        </motion.div>

        <div className="mt-16 grid gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            animate={isInView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.6 }}
            className="space-y-6"
          >
            <motion.div
              whileHover={{ y: -4, shadow: "0 20px 40px rgba(0,0,0,0.08)" }}
              className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm transition-shadow"
            >
              <div className="mb-6 flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-lg">
                  <GraduationCap className="h-6 w-6" />
                </div>
                <div>
                  <div className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Students</div>
                  <div className="text-xl font-semibold text-slate-900">Honorarium Details</div>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {studentBenefits.map((benefit, index) => {
                  const Icon = benefit.icon
                  return (
                    <motion.div
                      key={benefit.title}
                      initial={{ opacity: 0, y: 20 }}
                      animate={isInView ? { opacity: 1, y: 0 } : {}}
                      transition={{ duration: 0.5, delay: index * 0.1 }}
                      whileHover={{ scale: 1.02, y: -3 }}
                      className="rounded-2xl border border-slate-200 bg-slate-50 p-4 cursor-pointer transition-all hover:border-slate-300 hover:shadow-lg"
                    >
                      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-700">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="text-sm font-semibold text-slate-900">{benefit.title}</div>
                      <div className="text-sm text-slate-500">{benefit.description}</div>
                    </motion.div>
                  )
                })}
              </div>
            </motion.div>

            <motion.div whileHover={{ y: -4, shadow: "0 20px 40px rgba(0,0,0,0.08)" }} className="rounded-3xl border border-slate-200 bg-white p-8 text-slate-900 shadow-sm transition-shadow">
              <div className="mb-6 flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-lg">
                  <Trophy className="h-6 w-6" />
                </div>
                <div>
                  <div className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Mentors</div>
                  <div className="text-xl font-semibold text-slate-900">Honorarium + Recognition</div>
                </div>
              </div>
              <div className="grid gap-4">
                {mentorBenefits.map((benefit, index) => {
                  const Icon = benefit.icon
                  return (
                    <motion.div
                      key={benefit.title}
                      initial={{ opacity: 0, y: 20 }}
                      animate={isInView ? { opacity: 1, y: 0 } : {}}
                      transition={{ duration: 0.5, delay: 0.4 + index * 0.1 }}
                      whileHover={{ scale: 1.02, y: -3 }}
                      className="rounded-2xl border border-slate-200 bg-slate-50 p-4 cursor-pointer transition-all hover:border-slate-300 hover:shadow-lg"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-700">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="text-sm font-semibold text-slate-900">{benefit.title}</div>
                          <div className="text-sm text-slate-600">{benefit.description}</div>
                        </div>
                      </div>
                    </motion.div>
                  )
                })}
              </div>
            </motion.div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 30 }}
            animate={isInView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.1 }}
            whileHover={{ y: -5, shadow: "0 20px 40px rgba(0,0,0,0.1)" }}
            className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm transition-shadow"
          >
            <div className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Payout Snapshot</div>
            <h3 className="mt-3 text-2xl font-semibold text-slate-900">Example Earnings</h3>
            <p className="mt-2 text-sm text-slate-500">This is a sample calculation for a full batch.</p>

            <div className="mt-6 space-y-4">
              {[
                { label: 'Student max wells', value: '5 wells', delay: 0.2 },
                { label: 'Student total earnings', value: '₹1,000', delay: 0.3 },
                { label: 'Mentor batch honorarium', value: '₹2,000', delay: 0.4 },
              ].map((item, index) => (
                <motion.div
                  key={item.label}
                  initial={{ opacity: 0, x: 20 }}
                  animate={isInView ? { opacity: 1, x: 0 } : {}}
                  transition={{ duration: 0.5, delay: item.delay }}
                  whileHover={{ scale: 1.02, x: -5 }}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 cursor-pointer transition-all hover:border-slate-300 hover:shadow-md"
                >
                  <div className="text-sm text-slate-600">{item.label}</div>
                  <div className="text-sm font-semibold text-slate-900">{item.value}</div>
                </motion.div>
              ))}
            </div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6, delay: 0.5 }}
              whileHover={{ scale: 1.02 }}
              className="mt-8 cursor-pointer rounded-2xl bg-slate-900 p-6 text-white shadow-lg transition-transform"
            >
              <div className="text-sm font-semibold uppercase tracking-[0.2em] text-white/80">Total Impact</div>
              <div className="mt-3 text-3xl font-bold">₹40L+ Payout Pool</div>
              <p className="mt-2 text-sm text-white/80">Program-wide honorarium and rewards distributed digitally.</p>
            </motion.div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}