import { clsx } from 'clsx'

export function Card({ children, className = '', ...props }) {
  return (
    <div className={clsx('card', className)} {...props}>
      {children}
    </div>
  )
}

export function CardHeader({ children, className = '', ...props }) {
  return (
    <div className={clsx('card-header', className)} {...props}>
      {children}
    </div>
  )
}

export function CardBody({ children, className = '', ...props }) {
  return (
    <div className={clsx('card-body', className)} {...props}>
      {children}
    </div>
  )
}

export function CardFooter({ children, className = '', ...props }) {
  return (
    <div className={clsx('card-footer', className)} {...props}>
      {children}
    </div>
  )
}

export function StatCard({ title, value, subtitle, icon, trend, className = '' }) {
  return (
    <Card className={clsx('stat-card', className)}>
      <CardBody>
        <div className="flex items-center">
          <div className="flex-1">
            <p className="stat-label">{title}</p>
            <p className="stat-number">{value}</p>
            {subtitle && (
              <p className="text-sm text-gray-600 mt-1">{subtitle}</p>
            )}
          </div>
          {icon && (
            <div className="flex-shrink-0">
              <div className="w-8 h-8 text-gray-400">
                {icon}
              </div>
            </div>
          )}
        </div>
        {trend && (
          <div className="mt-2 flex items-center text-sm">
            <span className={clsx(
              'flex items-center',
              {
                'text-green-600': trend.direction === 'up',
                'text-red-600': trend.direction === 'down',
                'text-gray-600': trend.direction === 'neutral'
              }
            )}>
              {trend.icon}
              <span className="ml-1">{trend.value}</span>
            </span>
            <span className="text-gray-500 ml-2">{trend.label}</span>
          </div>
        )}
      </CardBody>
    </Card>
  )
}