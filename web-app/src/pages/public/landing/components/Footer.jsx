import { motion, useInView } from 'framer-motion'
import { useRef } from 'react'
import { Landmark, MapPin, ArrowRight, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'

export function Footer() {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, amount: 0.3 })

  const quickLinks = [
    { name: 'About', href: '#overview' },
    { name: 'How It Works', href: '#how-it-works' },
    { name: 'Benefits', href: '#benefits' },
    { name: 'Timeline', href: '#timeline' },
    { name: 'FAQ', href: '#faq' },
  ]

  const contactLinks = [
    { icon: MapPin, text: 'Ministry of Housing and Urban Affairs, New Delhi', href: '#' },
  ]

  const scrollToSection = (href) => {
    if (href.startsWith('#')) {
      const element = document.querySelector(href)
      if (element) {
        const offsetTop = element.getBoundingClientRect().top + window.pageYOffset - 90
        window.scrollTo({ top: offsetTop, behavior: 'smooth' })
      }
    }
  }

  return (
    <footer ref={ref} className="bg-slate-900 text-white">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[1.2fr_0.8fr_1fr]">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.6 }}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
                <Landmark className="h-6 w-6 text-amber-300" />
              </div>
              <div>
                <div className="font-display text-2xl font-bold text-white">Pin The Well</div>
                <div className="text-xs font-semibold uppercase tracking-[0.3em] text-white/60">MoHUA Mission</div>
              </div>
            </div>
            <p className="mt-4 max-w-md text-sm text-white/70">
              Join India’s national mission to verify and document 10,000 traditional wells through field evidence and AI validation.
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.1 }}
          >
            <div className="text-sm font-semibold uppercase tracking-[0.3em] text-white/60">Quick Links</div>
            <ul className="mt-4 space-y-3">
              {quickLinks.map((link, index) => (
                <motion.li
                  key={link.name}
                  initial={{ opacity: 0, x: -10 }}
                  animate={isInView ? { opacity: 1, x: 0 } : {}}
                  transition={{ duration: 0.4, delay: 0.3 + index * 0.05 }}
                >
                  <motion.button
                    onClick={() => scrollToSection(link.href)}
                    whileHover={{ x: 8 }}
                    className="flex items-center gap-2 text-sm text-white/70 transition-all hover:text-white"
                  >
                    <ArrowRight className="h-3.5 w-3.5 transition-transform hover:translate-x-1" />
                    {link.name}
                  </motion.button>
                </motion.li>
              ))}
            </ul>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.2 }}
          >
            <div className="text-sm font-semibold uppercase tracking-[0.3em] text-white/60">Technology Partner</div>
            <ul className="mt-4 space-y-4">
              <li className="flex items-start gap-3">
                <Sparkles className="mt-0.5 h-4 w-4 text-amber-300" />
                <span className="text-sm font-medium text-white/80">Anuvadini AI</span>
              </li>
              {contactLinks.map((contact) => {
                const Icon = contact.icon
                return (
                  <li key={contact.text}>
                    <a href={contact.href} className="flex items-start gap-3 text-sm text-white/70 hover:text-white transition-colors">
                      <Icon className="mt-0.5 h-4 w-4 text-amber-300" />
                      <span>{contact.text}</span>
                    </a>
                  </li>
                )
              })}
            </ul>
          </motion.div>
        </div>
      </div>

      <div className="border-t border-slate-200">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-6 text-xs text-slate-500 sm:flex-row">
          <span>© 2026 Pin The Well. All rights reserved.</span>
          <div className="flex items-center gap-6">
            <Link to="#" className="hover:text-slate-900">Privacy Policy</Link>
            <Link to="#" className="hover:text-slate-900">Terms of Service</Link>
            <Link to="#" className="hover:text-slate-900">Cookie Policy</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}