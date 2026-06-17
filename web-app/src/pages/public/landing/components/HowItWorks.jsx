import { motion, useInView } from 'framer-motion'
import { useState, useRef } from 'react'
import { MapPin, Camera, Upload, CheckCircle, Award, Search, FileCheck, BookOpen, Users, ArrowRight, Sparkles, GraduationCap, UserCog } from 'lucide-react'

const studentSteps = [
  { icon: Search, title: 'Discover', description: 'Find wells near your institution', badge: 'Start' },
  { icon: MapPin, title: 'Visit', description: 'Capture GPS-enabled location data', badge: 'GPS' },
  { icon: Camera, title: 'Photograph', description: 'Take 3 photos: structure, close-up, context', badge: '3 Photos' },
  { icon: Upload, title: 'Upload', description: 'AI auto-fills metadata in the app', badge: 'AI' },
  { icon: FileCheck, title: 'Review', description: 'Verify AI details before submission', badge: 'Check' },
  { icon: CheckCircle, title: 'Approval', description: 'Mentor validates the submission', badge: 'Verify' },
  { icon: Award, title: 'Reward', description: 'Earn ₹200 per verified well', badge: '₹200' },
]

const mentorSteps = [
  { icon: BookOpen, title: 'Orient', description: 'Guide students and set quality standards', color: 'from-amber-500 to-orange-500' },
  { icon: Users, title: 'Monitor', description: 'Track submissions and progress', color: 'from-slate-700 to-slate-900' },
  { icon: CheckCircle, title: 'Verify', description: 'Approve authentic wells', color: 'from-emerald-600 to-emerald-800' },
  { icon: Award, title: 'Certify', description: 'Issue institutional reports', color: 'from-blue-700 to-indigo-800' },
]

export function HowItWorks() {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, amount: 0.1 })
  const [activeStep, setActiveStep] = useState(0)

  return (
    <section id="how-it-works" ref={ref} className="relative overflow-hidden bg-[radial-gradient(circle_at_20%_20%,rgba(255,153,51,0.12),transparent_45%),radial-gradient(circle_at_80%_10%,rgba(19,136,8,0.12),transparent_40%),linear-gradient(180deg,#f8f5ef,white)] py-32">
      <div className="absolute inset-0">
        <div className="absolute left-0 top-0 h-full w-full bg-[linear-gradient(90deg,rgba(15,23,42,0.05)_1px,transparent_1px),linear-gradient(180deg,rgba(15,23,42,0.05)_1px,transparent_1px)] bg-[size:26px_26px]" />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          className="mx-auto max-w-3xl text-center"
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={isInView ? { scale: 1 } : {}}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-3xl bg-slate-900 shadow-xl"
          >
            <Sparkles className="h-8 w-8 text-white" />
          </motion.div>
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-slate-600">
            Official Workflow
          </div>
          <h2 className="mt-6 font-display text-4xl font-bold text-slate-900 sm:text-5xl">
            Programme workflow for verified submissions
          </h2>
          <p className="mt-4 text-lg text-slate-600">Clear steps for students and mentors to deliver compliant, high-quality data.</p>
        </motion.div>

        {/* Students Section */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="mt-20"
        >
          <div className="flex items-center justify-center gap-4 mb-10">
            <motion.div
              whileHover={{ scale: 1.05 }}
              className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 shadow-lg"
            >
              <GraduationCap className="h-6 w-6 text-white" />
            </motion.div>
            <div className="text-center">
              <h3 className="text-2xl font-bold text-slate-900">For Students</h3>
              <p className="text-slate-500">8-Step Field Journey</p>
            </div>
            <div className="rounded-full bg-white px-4 py-1.5 text-sm font-bold text-slate-700 border border-slate-200">
              Earn ₹200 per well
            </div>
          </div>

          {/* Interactive Step Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {studentSteps.map((step, index) => {
              const Icon = step.icon
              const isActive = activeStep === index
              const isCompleted = activeStep > index

              return (
                <motion.div
                  key={step.title}
                  initial={{ opacity: 0, y: 30 }}
                  animate={isInView ? { opacity: 1, y: 0 } : {}}
                  transition={{ duration: 0.5, delay: 0.3 + index * 0.08 }}
                  whileHover={{ y: -8, scale: 1.02 }}
                  onClick={() => setActiveStep(index)}
                  className={`group relative cursor-pointer overflow-hidden rounded-3xl border-2 p-6 transition-all duration-300 ${
                    isActive
                      ? 'border-slate-900 bg-slate-50 shadow-xl'
                      : isCompleted
                        ? 'border-slate-200 bg-white shadow-md hover:border-slate-300'
                        : 'border-slate-200 bg-white/80 shadow-sm hover:border-slate-300 hover:shadow-lg'
                  }`}
                >
                  {/* Progress indicator */}
                  <div className={`absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-all ${
                    isActive ? 'bg-slate-900 text-white scale-110' : isCompleted ? 'bg-slate-200 text-slate-700' : 'bg-slate-100 text-slate-400'
                  }`}>
                    {isCompleted ? <CheckCircle className="h-5 w-5" /> : index + 1}
                  </div>

                  {/* Icon */}
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    className={`mb-4 flex h-14 w-14 items-center justify-center rounded-2xl transition-all ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-lg'
                        : 'bg-slate-100 text-slate-700 group-hover:bg-slate-200'
                    }`}
                  >
                    <Icon className={`h-7 w-7 ${isActive ? 'text-white' : 'text-slate-600 group-hover:text-slate-900'}`} />
                  </motion.div>

                  {/* Content */}
                  <div className="text-sm font-semibold text-slate-900 mb-1">{step.title}</div>
                  <div className="text-xs text-slate-500 mb-3">{step.description}</div>

                  {/* Badge */}
                  <div className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 group-hover:bg-slate-200 group-hover:text-slate-800'
                  }`}>
                    {step.badge}
                  </div>

                  {/* Active indicator line */}
                  {isActive && (
                    <motion.div
                      layoutId="activeIndicator"
                      className="absolute bottom-0 left-0 right-0 h-1 bg-slate-900"
                    />
                  )}
                </motion.div>
              )
            })}
          </div>
        </motion.div>

        {/* Connecting Line */}
        <motion.div
          initial={{ scaleX: 0 }}
          animate={isInView ? { scaleX: 1 } : {}}
          transition={{ duration: 1, delay: 0.8 }}
          className="my-16 flex items-center justify-center"
        >
          <div className="h-1 w-32 rounded-full bg-gradient-to-r from-amber-300 via-slate-300 to-emerald-300" />
          <motion.div
            animate={{ y: [0, 10, 0] }}
            transition={{ duration: 2, repeat: Infinity }}
            className="mx-4 flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-lg border-2 border-slate-200"
          >
            <ArrowRight className="h-5 w-5 text-slate-400" />
          </motion.div>
          <div className="h-1 w-32 rounded-full bg-gradient-to-r from-slate-300 via-blue-300 to-indigo-300" />
        </motion.div>

        {/* Mentors Section */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6, delay: 0.4 }}
        >
          <div className="flex items-center justify-center gap-4 mb-10">
            <motion.div
              whileHover={{ scale: 1.05 }}
              className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 shadow-lg"
            >
              <UserCog className="h-6 w-6 text-white" />
            </motion.div>
            <div className="text-center">
              <h3 className="text-2xl font-bold text-slate-900">For Faculty Mentors</h3>
              <p className="text-slate-500">4-Step Verification Flow</p>
            </div>
            <div className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-sm font-bold text-slate-700">
              ₹2,000 per batch
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-4">
            {mentorSteps.map((step, index) => {
              const Icon = step.icon

              return (
                <motion.div
                  key={step.title}
                  initial={{ opacity: 0, y: 30 }}
                  animate={isInView ? { opacity: 1, y: 0 } : {}}
                  transition={{ duration: 0.5, delay: 0.5 + index * 0.1 }}
                  whileHover={{ y: -8, scale: 1.02 }}
                  className="group relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition-all hover:shadow-xl"
                >
                  {/* Background gradient */}
                  <div className={`absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100 bg-gradient-to-br ${step.color}/5`} />

                  {/* Step number with gradient */}
                  <div className={`absolute -right-4 -top-4 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br ${step.color} opacity-20`}>
                    <span className="text-3xl font-bold text-white">{index + 1}</span>
                  </div>

                  {/* Icon */}
                  <motion.div
                    whileHover={{ scale: 1.05 }}
                    className={`relative mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br ${step.color} shadow-lg`}
                  >
                    <Icon className="h-8 w-8 text-white" />
                  </motion.div>

                  {/* Content */}
                  <div className="relative">
                    <h4 className="text-lg font-bold text-slate-900 mb-2">{step.title}</h4>
                    <p className="text-sm text-slate-500">{step.description}</p>
                  </div>
                </motion.div>
              )
            })}
          </div>

          {/* Info box */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={isInView ? { opacity: 1, scale: 1 } : {}}
            transition={{ duration: 0.5, delay: 0.9 }}
            className="mt-12 rounded-3xl border border-slate-200 bg-slate-50 p-8 text-center"
          >
            <div className="mx-auto max-w-2xl">
              <h4 className="text-xl font-bold text-slate-900 mb-2">Ready to make an impact?</h4>
              <p className="text-slate-600 mb-4">Join thousands of students and mentors across India in documenting our water heritage.</p>
              <div className="flex items-center justify-center gap-4 flex-wrap">
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <div className="h-2 w-2 rounded-full bg-amber-500" />
                  <span>2,000+ Students Registered</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <div className="h-2 w-2 rounded-full bg-slate-700" />
                  <span>200+ Institutions</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <div className="h-2 w-2 rounded-full bg-emerald-600" />
                  <span>5,000+ Wells Documented</span>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}