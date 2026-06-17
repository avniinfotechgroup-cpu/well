import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Menu, X } from 'lucide-react'
import { Link } from 'react-router-dom'

const navItems = [
  { name: 'Overview', href: '#overview' },
  { name: 'Process', href: '#how-it-works' },
  { name: 'Honorarium', href: '#benefits' },
  { name: 'Schedule', href: '#timeline' },
  { name: 'FAQs', href: '#faq' },
]

export function Navigation() {
  const [isScrolled, setIsScrolled] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const logoBase = import.meta.env.BASE_URL

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 40)
    }
    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const scrollToSection = (href) => {
    const element = document.querySelector(href)
    if (element) {
      const offsetTop = element.getBoundingClientRect().top + window.pageYOffset - 96
      window.scrollTo({ top: offsetTop, behavior: 'smooth' })
    }
    setIsMobileMenuOpen(false)
  }

  return (
    <>
      <motion.nav
        initial={{ y: -60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className={`fixed left-0 right-0 top-0 z-50 transition-all duration-300 ${
          isScrolled ? 'bg-white/95 shadow-sm shadow-slate-200' : 'bg-white/80'
        }`}
      >
        <div className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-3 sm:px-4 lg:px-8">
            <div className="flex h-16 sm:h-20 items-center justify-between">
              <motion.div whileHover={{ scale: 1.02 }} className="flex items-center gap-2 sm:gap-4">
                <div className="flex items-center gap-2 sm:gap-3">
                  <img
                    src={`${logoBase}logos/mohua.png`}
                    alt="MoHUA"
                    className="h-10 w-10 sm:h-12 sm:w-12 md:h-14 md:w-14 lg:h-16 lg:w-16 border border-slate-200 bg-white object-contain p-1 sm:p-1.5"
                  />
                  <img
                    src={`${logoBase}logos/anuvadini.png`}
                    alt="Anuvadini"
                    className="h-10 w-10 sm:h-12 sm:w-12 md:h-14 md:w-14 lg:h-16 lg:w-16 border border-slate-200 bg-white object-contain p-1 sm:p-1.5"
                  />
                </div>
                <div className="leading-tight">
                  <div className="font-display text-lg sm:text-xl lg:text-2xl font-bold text-slate-900">National Well Documentation Mission</div>
                  <div className="text-[10px] sm:text-xs font-semibold uppercase tracking-[0.2em] sm:tracking-[0.25em] text-slate-500 hidden xs:block">Pin The Well • MoHUA</div>
                </div>
              </motion.div>

              <div className="hidden items-center gap-1 sm:gap-2 md:flex">
                {navItems.map((item, index) => (
                  <motion.button
                    key={item.name}
                    onClick={() => scrollToSection(item.href)}
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.04 }}
                    className="rounded-full px-2 sm:px-3 md:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-slate-700 transition-all hover:bg-slate-100 hover:text-slate-900"
                  >
                    {item.name}
                  </motion.button>
                ))}
              </div>

              <div className="hidden items-center gap-2 sm:gap-3 md:flex">
                <Link
                  to="/login"
                  className="rounded-full px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-slate-700 transition-all hover:text-slate-900"
                >
                  Login
                </Link>
              </div>

              <button
                onClick={() => setIsMobileMenuOpen(true)}
                className="rounded-xl p-1.5 sm:p-2 text-slate-700 md:hidden"
              >
                <Menu className="h-5 w-5 sm:h-6 sm:w-6" />
              </button>
            </div>
          </div>
        </div>

        <div className="h-1 bg-gradient-to-r from-amber-500 via-white to-emerald-600" />
      </motion.nav>

      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur"
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 200, damping: 30 }}
              className="absolute right-0 top-0 h-full w-full max-w-sm bg-white p-6 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 sm:gap-3">
                  <img
                    src={`${logoBase}logos/mohua.png`}
                    alt="MoHUA"
                    className="h-8 w-8 sm:h-10 sm:w-10 rounded-full border border-slate-200 bg-white object-contain p-1"
                  />
                  <img
                    src={`${logoBase}logos/anuvadini.png`}
                    alt="Anuvadini"
                    className="h-8 w-8 sm:h-10 sm:w-10 rounded-full border border-slate-200 bg-white object-contain p-1"
                  />
                  <div>
                    <div className="font-display text-sm sm:text-base font-bold text-slate-900">National Well Mission</div>
                    <div className="text-[9px] sm:text-xs font-semibold uppercase tracking-[0.15em] sm:tracking-[0.2em] text-slate-500">Pin The Well</div>
                  </div>
                </div>
                <button
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="rounded-xl p-1.5 sm:p-2 text-slate-700"
                >
                  <X className="h-5 w-5 sm:h-6 sm:w-6" />
                </button>
              </div>

              <div className="mt-6 sm:mt-8 space-y-2 sm:space-y-3">
                {navItems.map((item) => (
                  <button
                    key={item.name}
                    onClick={() => scrollToSection(item.href)}
                    className="block w-full rounded-xl sm:rounded-2xl border border-slate-200 bg-slate-50 px-3 sm:px-4 py-2.5 sm:py-3 text-left text-xs sm:text-sm font-semibold text-slate-700"
                  >
                    {item.name}
                  </button>
                ))}
              </div>

              <div className="mt-6 sm:mt-8 space-y-2 sm:space-y-3">
                <Link
                  to="/login"
                  className="block w-full rounded-xl sm:rounded-2xl border border-slate-200 px-3 sm:px-4 py-2.5 sm:py-3 text-center text-xs sm:text-sm font-semibold text-slate-700"
                >
                  Login
                </Link>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}