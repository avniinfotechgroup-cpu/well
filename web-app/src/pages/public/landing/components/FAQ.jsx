import { motion, useInView } from 'framer-motion'
import { useRef, useState } from 'react'
import { ChevronDown, HelpCircle, MessageCircle, Mail } from 'lucide-react'

export function FAQ() {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, amount: 0.1 })
  const [openIndex, setOpenIndex] = useState(0)

  const faqs = [
    { question: 'Who can participate in this programme?', answer: 'Only students from AICTE-affiliated institutions are eligible. Faculty members participate as mentors.' },
    { question: 'How many wells can each student document?', answer: 'Each student can document a maximum of five wells to ensure quality and fair participation.' },
    { question: 'How much will students earn?', answer: 'Students receive ₹200 per verified well. Documenting 5 wells yields ₹1,000.' },
    { question: 'How much will faculty mentors earn?', answer: 'Faculty mentors receive ₹2,000 per batch of 10 students supervised.' },
    { question: 'What photos need to be captured?', answer: 'Three photographs are required: full structure, close-up structural image, and surrounding contextual view, plus a 30-second reel.' },
    { question: 'Is GPS/location required?', answer: 'Yes. GPS/location services must be enabled. The app captures geo-coordinates and timestamps automatically.' },
    { question: 'Will we receive certificates?', answer: 'Yes. Students receive a digital internship certificate and faculty receive a Certificate of Appreciation.' },
    { question: 'Do we need to repair or construct wells?', answer: 'No. The programme is documentation-only. No construction is involved.' },
  ]

  return (
    <section id="faq" ref={ref} className="relative overflow-hidden bg-[radial-gradient(circle_at_20%_20%,rgba(255,153,51,0.12),transparent_45%),radial-gradient(circle_at_80%_10%,rgba(19,136,8,0.12),transparent_40%),linear-gradient(180deg,#f8f5ef,white)] py-28">
      <div className="absolute inset-0">
        <div className="absolute left-0 top-0 h-full w-full bg-[linear-gradient(90deg,rgba(15,23,42,0.05)_1px,transparent_1px),linear-gradient(180deg,rgba(15,23,42,0.05)_1px,transparent_1px)] bg-[size:26px_26px]" />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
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
              <HelpCircle className="h-3.5 w-3.5" />
              Official FAQs
            </motion.div>
            <motion.h2
              initial={{ opacity: 0, y: 20 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="mt-6 font-display text-4xl font-bold text-slate-900 sm:text-5xl"
            >
              Programme guidance and eligibility
            </motion.h2>
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="mt-4 text-lg text-slate-600"
            >
              Authoritative answers for students, mentors, and institutions.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6, delay: 0.3 }}
              whileHover={{ y: -4, shadow: "0 20px 40px rgba(0,0,0,0.12)" }}
              className="mt-10 cursor-pointer overflow-hidden rounded-3xl bg-slate-900 p-8 text-white shadow-xl"
            >
              <div className="flex items-center gap-3">
                <motion.div
                  whileHover={{ scale: 1.1, rotate: 10 }}
                  className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm"
                >
                  <MessageCircle className="h-6 w-6" />
                </motion.div>
                <div>
                  <div className="text-xs font-semibold uppercase tracking-[0.3em] text-white/70">Need Help?</div>
                  <div className="text-xl font-bold">Talk to our team</div>
                </div>
              </div>
              <p className="mt-4 text-sm text-white/80">Reach out for onboarding support or programme clarifications.</p>
              <motion.a
                href="mailto:support@thepinwell.in"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-slate-900 shadow-lg transition-all hover:shadow-xl"
              >
                <Mail className="h-4 w-4" />
                Contact Support
              </motion.a>
            </motion.div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 30 }}
            animate={isInView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="space-y-4"
          >
            {faqs.map((faq, index) => (
              <motion.div
                key={faq.question}
                initial={{ opacity: 0, y: 20 }}
                animate={isInView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.5, delay: 0.3 + index * 0.05 }}
                className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition-all hover:shadow-md"
              >
                <motion.button
                  onClick={() => setOpenIndex(openIndex === index ? -1 : index)}
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  className="flex w-full items-center justify-between px-6 py-5 text-left transition-colors hover:bg-slate-50"
                >
                  <span className="text-sm font-semibold text-slate-900 sm:text-base pr-4">{faq.question}</span>
                  <motion.div
                    animate={{ rotate: openIndex === index ? 180 : 0 }}
                    transition={{ duration: 0.3 }}
                    className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </motion.div>
                </motion.button>
                <motion.div
                  initial={false}
                  animate={{ height: openIndex === index ? 'auto' : 0, opacity: openIndex === index ? 1 : 0 }}
                  transition={{ duration: 0.3, ease: "easeInOut" }}
                  className="overflow-hidden"
                >
                  <div className="px-6 pb-5 text-sm text-slate-600 leading-relaxed">{faq.answer}</div>
                </motion.div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  )
}