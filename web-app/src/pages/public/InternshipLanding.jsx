import { Navigation } from './landing/components/Navigation'
import { Hero } from './landing/components/Hero'
import { ProgramOverview } from './landing/components/ProgramOverview'
import { HowItWorks } from './landing/components/HowItWorks'
import { Benefits } from './landing/components/Benefits'
import { Technology } from './landing/components/Technology'
import { Timeline } from './landing/components/Timeline'
import { Impact } from './landing/components/Impact'
import { FAQ } from './landing/components/FAQ'
import { CTA } from './landing/components/CTA'
import { PartnerLogos } from './landing/components/PartnerLogos'
import { PhotoGallery } from './landing/components/PhotoGallery'
import { Footer } from './landing/components/Footer'

export default function InternshipLanding() {
  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_20%_20%,rgba(255,153,51,0.12),transparent_45%),radial-gradient(circle_at_80%_10%,rgba(19,136,8,0.12),transparent_40%),linear-gradient(180deg,#f8f5ef,white)] overflow-x-hidden">
      <Navigation />
      <Hero />
      <PartnerLogos />
      <PhotoGallery />
      <ProgramOverview />
      <HowItWorks />
      <Benefits />
      <Technology />
      <Timeline />
      <Impact />
      <FAQ />
      <CTA />
      <Footer />
    </div>
  )
}
