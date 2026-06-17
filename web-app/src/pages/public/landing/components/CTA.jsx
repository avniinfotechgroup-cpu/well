import { motion, useInView } from 'framer-motion'
import { useRef } from 'react'
import { ArrowRight, Users, GraduationCap, Building2 } from 'lucide-react'
import { Link } from 'react-router-dom'

export function CTA() {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, amount: 0.2 })

  return (
    <section ref={ref} className="relative overflow-hidden bg-slate-900 py-28 text-white">
      <div className="absolute inset-0">
        <div className="absolute left-0 top-0 h-1 w-full bg-gradient-to-r from-amber-500 via-white to-emerald-600" />
        <div className="absolute inset-0 opacity-15" style={{ backgroundImage: 'linear-gradient(90deg, rgba(255,255,255,0.2) 1px, transparent 1px), linear-gradient(180deg, rgba(255,255,255,0.2) 1px, transparent 1px)', backgroundSize: '28px 28px' }} />
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          className="mx-auto max-w-4xl text-center"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-white/80">
            Participation
          </div>
          <h2 className="mt-6 font-display text-4xl font-bold text-white sm:text-5xl">
            Register for the national mission to document <span className="text-amber-300">10,000 wells</span>
          </h2>
          <p className="mt-4 text-lg text-white/70">Official onboarding links for students, mentors, and institutions.</p>
        </motion.div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          <Card
            icon={GraduationCap}
            title="For Students"
            text="Earn money, gain experience, and make impact."
            buttonText="Register as Student"
            to="/login"
            buttonClass="from-amber-500 to-orange-500"
            delay={0.2}
            isInView={isInView}
          />
          <Card
            icon={Users}
            title="For Faculty"
            text="Guide students and earn honorarium."
            buttonText="Register as Mentor"
            to="/mentor-login"
            buttonClass="from-white to-white"
            delay={0.3}
            isInView={isInView}
          />
          <Card
            icon={Building2}
            title="For Institutions"
            text="Enable participation across your campus."
            buttonText="Admin Login"
            to="/admin-login"
            buttonClass="from-emerald-500 to-emerald-600"
            delay={0.4}
            isInView={isInView}
          />
        </div>
      </div>
    </section>
  )
}

function Card({ icon: Icon, title, text, buttonText, to, buttonClass, delay, isInView }) {
  const gradientClasses = {
    'from-amber-500 to-orange-500': 'bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:from-amber-600 hover:to-orange-600',
    'from-emerald-500 to-emerald-600': 'bg-gradient-to-r from-emerald-500 to-emerald-600 text-white hover:from-emerald-600 hover:to-emerald-700',
    'from-white to-white': 'bg-white text-slate-900 border border-slate-200 hover:bg-slate-50',
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={isInView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.6, delay }}
      whileHover={{ y: -8, shadow: "0 20px 40px rgba(0,0,0,0.12)" }}
      className="group cursor-pointer rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition-all hover:border-slate-300"
    >
      <motion.div
        whileHover={{ scale: 1.1, rotate: 5 }}
        transition={{ type: "spring", stiffness: 300 }}
        className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-md"
      >
        <Icon className="h-7 w-7" />
      </motion.div>
      <h3 className="mt-4 text-xl font-semibold text-slate-900 transition-colors">{title}</h3>
      <p className="mt-2 text-sm text-slate-600">{text}</p>
      <motion.div
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
      >
        <Link
          to={to}
          className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-semibold shadow-md transition-all hover:shadow-xl ${gradientClasses[buttonClass]}`}
        >
          {buttonText}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </Link>
      </motion.div>
    </motion.div>
  )
}