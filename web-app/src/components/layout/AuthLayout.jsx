export default function AuthLayout({ children }) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-100">

      {/* TOP HEADER */}
      <header className="bg-white border-b border-gray-200 z-20" style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
        <div className="w-full px-6 py-3 flex items-center justify-between">
          {/* Left: emblem + ministry text */}
          <div className="flex items-center gap-3">
            <img src={`${import.meta.env.BASE_URL}logos/mohua.png`} alt="MoHUA" className="h-10 w-auto object-contain" />
            <img src={`${import.meta.env.BASE_URL}logos/anuvadini.png`} alt="Anuvadini" className="h-10 w-auto object-contain ml-2" />
            <div className="leading-tight">
              <p className="text-xs font-semibold text-gray-800 leading-tight">Ministry of Housing and Urban Affairs</p>
              <p className="text-xs text-gray-500">Government of India</p>
            </div>
          </div>
          {/* Right: product name */}
          <div className="flex items-center gap-2">
            <span className="text-base font-bold text-blue-700 tracking-tight">The Pin Well</span>
          </div>
        </div>
      </header>

      {/* ── Split Body ── */}
      <div className="flex-1 flex">
        {/* Left Panel - Blue Gradient Hero */}
        <div
          className="hidden lg:flex lg:w-1/2 flex-col items-center justify-center p-14 relative overflow-hidden"
          style={{
            background: 'linear-gradient(135deg, #0f2d6e 0%, #1a4fba 45%, #2563eb 80%, #3b82f6 100%)'
          }}
        >
          {/* Dotted pattern overlay */}
          <div className="absolute inset-0 opacity-5" style={{
            backgroundImage: 'radial-gradient(circle, #fff 1px, transparent 1px)',
            backgroundSize: '24px 24px'
          }} />

          {/* Radial glow */}
          <div className="absolute inset-0" style={{
            background: 'radial-gradient(ellipse 70% 60% at 50% 30%, rgba(99,179,237,0.18) 0%, transparent 70%)'
          }} />

          {/* Wave shape at bottom */}
          <svg className="absolute bottom-0 left-0 w-full" viewBox="0 0 900 120" preserveAspectRatio="none">
            <path d="M0,80 C200,0 500,160 900,60 L900,120 L0,120 Z" fill="rgba(255,255,255,0.05)" />
            <path d="M0,100 C250,30 600,130 900,80 L900,120 L0,120 Z" fill="rgba(255,255,255,0.04)" />
          </svg>

          {/* Content */}
          <div className="relative z-10 flex flex-col items-center text-center max-w-md">
            {/* Hero text */}
            <p className="text-white/70 text-lg font-light mb-1 tracking-wide">Welcome to</p>
            <h1 className="text-5xl font-extrabold text-white leading-tight mb-4 drop-shadow-sm">
              The Pin Well
            </h1>
            <p className="text-blue-100/80 text-base max-w-sm mb-12 leading-relaxed">
              Securely access your institution's resources and manage well documentation across India.
            </p>

            {/* ── Illustration ── */}
            <div className="w-full max-w-xs" style={{ filter: 'drop-shadow(0 8px 32px rgba(37,99,235,0.35))' }}>
              <svg viewBox="0 0 340 280" fill="none" xmlns="http://www.w3.org/2000/svg">
                {/* Ground / floor */}
                <ellipse cx="170" cy="262" rx="140" ry="12" fill="rgba(255,255,255,0.07)" />

                {/* Shield back glow — larger + stronger */}
                <ellipse cx="170" cy="150" rx="105" ry="105" fill="rgba(255,255,255,0.07)" />
                <ellipse cx="170" cy="150" rx="72" ry="72" fill="rgba(255,255,255,0.06)" />

                {/* Main shield */}
                <path d="M170 30 L245 68 L245 156 Q245 210 170 240 Q95 210 95 156 L95 68 Z"
                  fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.55)" strokeWidth="2" />
                {/* Shield inner */}
                <path d="M170 48 L230 80 L230 152 Q230 196 170 220 Q110 196 110 152 L110 80 Z"
                  fill="rgba(255,255,255,0.10)" stroke="rgba(255,255,255,0.30)" strokeWidth="1.2" />

                {/* Check circle */}
                <circle cx="170" cy="140" r="36" fill="rgba(255,255,255,0.10)" />
                <circle cx="170" cy="140" r="32" fill="rgba(255,255,255,0.22)" stroke="rgba(255,255,255,0.65)" strokeWidth="2" />
                {/* Checkmark */}
                <path d="M154 140 L165 152 L188 126"
                  stroke="white" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />

                {/* Person */}
                <circle cx="170" cy="195" r="11" fill="rgba(255,255,255,0.22)" />
                <path d="M148 248 Q148 222 170 222 Q192 222 192 248"
                  fill="rgba(255,255,255,0.15)" />
                {/* Person detail line */}
                <line x1="170" y1="206" x2="170" y2="222" stroke="rgba(255,255,255,0.18)" strokeWidth="2" />

                {/* Left floating panel */}
                <rect x="14" y="87" width="66" height="50" rx="10"
                  fill="rgba(255,255,255,0.07)" />
                <rect x="18" y="90" width="62" height="44" rx="8"
                  fill="rgba(255,255,255,0.13)" stroke="rgba(255,255,255,0.38)" strokeWidth="1.2" />
                <rect x="26" y="100" width="30" height="4" rx="2" fill="rgba(255,255,255,0.45)" />
                <rect x="26" y="110" width="46" height="3" rx="1.5" fill="rgba(255,255,255,0.25)" />
                <rect x="26" y="117" width="38" height="3" rx="1.5" fill="rgba(255,255,255,0.2)" />
                <circle cx="70" cy="104" r="5" fill="rgba(99,230,140,0.7)" />

                {/* Right floating panel */}
                <rect x="256" y="82" width="72" height="54" rx="10"
                  fill="rgba(255,255,255,0.07)" />
                <rect x="260" y="85" width="64" height="48" rx="8"
                  fill="rgba(255,255,255,0.13)" stroke="rgba(255,255,255,0.38)" strokeWidth="1.2" />
                <rect x="268" y="96" width="28" height="4" rx="2" fill="rgba(255,255,255,0.45)" />
                <rect x="268" y="106" width="48" height="3" rx="1.5" fill="rgba(255,255,255,0.25)" />
                <rect x="268" y="113" width="38" height="3" rx="1.5" fill="rgba(255,255,255,0.2)" />
                <rect x="268" y="120" width="28" height="7" rx="3.5" fill="rgba(99,179,237,0.55)" />

                {/* Left lock */}
                <rect x="28" y="162" width="28" height="22" rx="6"
                  fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.32)" strokeWidth="1.2" />
                <path d="M34 162 L34 155 Q42 143 50 155 L50 162"
                  stroke="rgba(255,255,255,0.5)" strokeWidth="2" fill="none" strokeLinecap="round" />
                <circle cx="42" cy="173" r="3.5" fill="rgba(255,255,255,0.6)" />
                <line x1="42" y1="174" x2="42" y2="180" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />

                {/* Right lock */}
                <rect x="284" y="158" width="28" height="22" rx="6"
                  fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.32)" strokeWidth="1.2" />
                <path d="M290 158 L290 151 Q298 139 306 151 L306 158"
                  stroke="rgba(255,255,255,0.5)" strokeWidth="2" fill="none" strokeLinecap="round" />
                <circle cx="298" cy="169" r="3.5" fill="rgba(255,255,255,0.6)" />
                <line x1="298" y1="170" x2="298" y2="176" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />

                {/* Cloud icon top-left */}
                <path d="M38 58 Q38 46 50 46 Q52 38 62 38 Q72 38 74 46 Q82 46 82 56 Q82 64 74 64 L46 64 Q38 64 38 58 Z"
                  fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />

                {/* Cloud icon top-right */}
                <path d="M258 52 Q258 42 268 42 Q270 35 278 35 Q286 35 288 42 Q295 42 295 51 Q295 58 288 58 L265 58 Q258 58 258 52 Z"
                  fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />

                {/* Floating dots */}
                <circle cx="22" cy="130" r="4" fill="rgba(255,255,255,0.18)" />
                <circle cx="318" cy="128" r="3.5" fill="rgba(255,255,255,0.18)" />
                <circle cx="60" cy="232" r="5" fill="rgba(255,255,255,0.12)" />
                <circle cx="284" cy="228" r="4" fill="rgba(255,255,255,0.12)" />
                <circle cx="168" cy="18" r="3" fill="rgba(255,255,255,0.22)" />
              </svg>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL */}
        <div className="w-full lg:w-1/2 flex flex-col items-center justify-center py-10 px-4 relative"
          style={{
            background: 'radial-gradient(ellipse 90% 70% at 50% 50%, #f0f4ff 0%, #e8edf5 55%, #dde4f0 100%)'
          }}
        >
          {/* Subtle dot texture on right panel */}
          <div className="absolute inset-0 opacity-40" style={{
            backgroundImage: 'radial-gradient(circle, rgba(99,120,200,0.15) 1px, transparent 1px)',
            backgroundSize: '28px 28px'
          }} />
          {/* Floating card */}
          <div
            className="relative w-full bg-white rounded-2xl p-8 sm:p-10"
            style={{
              maxWidth: '440px',
              boxShadow: '0 20px 60px rgba(15,45,110,0.14), 0 4px 20px rgba(15,45,110,0.08), 0 1px 4px rgba(0,0,0,0.04)',
              transform: 'translateY(-4px)'
            }}
          >
            {children}
          </div>

          {/* Footer */}
          <p className="mt-8 text-xs text-gray-400 text-center">
            © 2026 Ministry of Housing and Urban Affairs. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  )
}