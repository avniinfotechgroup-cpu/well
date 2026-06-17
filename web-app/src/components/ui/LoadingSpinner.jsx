import { clsx } from 'clsx'

export function LoadingSpinner({ size = 'md', className = '' }) {
  const sizeClasses = {
    sm: 'h-4 w-4',
    md: 'h-8 w-8',
    lg: 'h-12 w-12',
    xl: 'h-16 w-16'
  }

  return (
    <div className={clsx('loading-spinner', sizeClasses[size], className)} />
  )
}

export function LoadingDots({ className = '' }) {
  return (
    <div className={clsx('loading-dots', className)}>
      <div className="loading-dot" style={{ animationDelay: '0ms' }} />
      <div className="loading-dot" style={{ animationDelay: '150ms' }} />
      <div className="loading-dot" style={{ animationDelay: '300ms' }} />
    </div>
  )
}

export function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <LoadingSpinner size="lg" />
        <p className="mt-4 text-gray-600">Loading...</p>
      </div>
    </div>
  )
}