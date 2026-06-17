import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { 
  X, 
  Home, 
  Users, 
  MapPin, 
  BarChart3, 
  FileText, 
  DollarSign,
  User,
  Plus,
  CheckSquare,
  Upload,
  Shuffle,
  CreditCard,
  ShieldAlert
} from 'lucide-react'
import { clsx } from 'clsx'

const navigationByRole = {
  student: [
    { name: 'Dashboard',     href: '/dashboard/student', icon: Home },
    { name: 'Bank Details',  href: '/bank-details',      icon: CreditCard },
    { name: 'Honorarium',    href: '/honorarium',        icon: DollarSign },
  ],
  mentor: [
    { name: 'Dashboard',     href: '/dashboard/mentor', icon: Home },
    { name: 'Review Wells',  href: '/wells/review',     icon: CheckSquare },
    { name: 'Bank Details',  href: '/mentor/bank-details', icon: CreditCard },
    { name: 'Overall Analysis', href: '/analysis',      icon: BarChart3 },
  ],
  admin: [
    { name: 'Dashboard',           href: '/dashboard/admin',    icon: Home },
    { name: 'Wells Connections',   href: '/admin/wells-connections', icon: MapPin },
    { name: 'State Wise Distribution', href: '/admin/state-wise-distribution', icon: BarChart3 },
    { name: 'Mentor Management',   href: '/admin/teachers',     icon: Upload },
    { name: 'Student Management',  href: '/admin/assignments',  icon: Shuffle },
    { name: 'Data Integrity',      href: '/admin/data-integrity', icon: ShieldAlert },
    { name: 'Bank Details',        href: '/admin/bank-details', icon: CreditCard },
    { name: 'Reports',             href: '/reports',            icon: FileText },
  ],
}
navigationByRole.superadmin = navigationByRole.admin

const secondaryNavigation = [
  { name: 'Profile',  href: '/profile',  icon: User },
]

export default function Sidebar({ open, setOpen, collapsed = false }) {
  const location = useLocation()
  const { user } = useAuth()

  const filteredNavigation = navigationByRole[user?.role] || navigationByRole.student

  // Helper function to determine if a nav item is active
  const isNavItemActive = (href) => {
    const pathname = location.pathname
    
    // Exact match takes priority
    if (pathname === href) return true
    
    // For parent routes, check startsWith but exclude if a more specific route matches
    if (pathname.startsWith(href + '/')) {
      // Find if there's a more specific (longer) matching href
      const moreSpecificMatch = filteredNavigation.some(item => 
        item.href !== href && 
        item.href.length > href.length && 
        pathname.startsWith(item.href)
      )
      return !moreSpecificMatch
    }
    
    return false
  }

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-gradient-to-b from-primary-700 to-primary-800">
      {/* Logo Section */}
      <div className={clsx('flex items-center h-20 flex-shrink-0 px-4 border-b border-primary-600 shadow-md', collapsed ? 'justify-center' : 'justify-center')}>
        <div className="text-center">
          {collapsed ? (
            <h1 className="text-white text-lg font-bold tracking-tight">TPW</h1>
          ) : (
            <>
              <h1 className="text-white text-xl font-bold tracking-tight">
                The Pin Well
              </h1>
              <p className="text-primary-200 text-xs mt-1">Well Management System</p>
            </>
          )}
        </div>
      </div>

      {/* Navigation */}
      <div className="flex-1 flex flex-col overflow-y-auto">
        {/* Main Navigation */}
        <nav className="flex-1 px-3 py-6 space-y-1.5">
          {filteredNavigation.map((item) => {
            const isActive = isNavItemActive(item.href)
            
            return (
              <Link
                key={item.name}
                to={item.href}
                title={collapsed ? item.name : undefined}
                className={clsx(
                  'group flex items-center px-3 py-3 text-sm font-medium rounded-lg transition-all duration-150 ease-in-out',
                  {
                    'justify-center': collapsed,
                    'bg-white bg-opacity-20 text-white shadow-sm backdrop-blur-sm': isActive,
                    'text-primary-100 hover:bg-white hover:bg-opacity-10 hover:text-white': !isActive
                  }
                )}
                onClick={() => setOpen(false)}
              >
                <item.icon
                  className={clsx(
                    'flex-shrink-0 h-5 w-5 transition-transform duration-150',
                    {
                      'mr-0': collapsed,
                      'mr-3': !collapsed,
                      'text-white scale-110': isActive,
                      'text-primary-300 group-hover:text-white group-hover:scale-105': !isActive
                    }
                  )}
                />
                {!collapsed && <span className="flex-1">{item.name}</span>}
                {isActive && !collapsed && (
                  <div className="w-1 h-5 bg-white rounded-full" aria-hidden="true" />
                )}
              </Link>
            )
          })}
        </nav>

        {/* Divider */}
        <div className="mx-3 my-2 border-t border-primary-600 opacity-50" />

        {/* Secondary Navigation */}
        <nav className="px-3 pb-6 space-y-1.5">
          {!collapsed && (
            <p className="text-primary-300 text-xs font-semibold px-3 py-2 uppercase tracking-wider opacity-70">
              Account
            </p>
          )}
          {secondaryNavigation.map((item) => {
            const isActive = location.pathname === item.href
            
            return (
              <Link
                key={item.name}
                to={item.href}
                title={collapsed ? item.name : undefined}
                className={clsx(
                  'group flex items-center px-3 py-3 text-sm font-medium rounded-lg transition-all duration-150 ease-in-out',
                  {
                    'justify-center': collapsed,
                    'bg-white bg-opacity-20 text-white shadow-sm backdrop-blur-sm': isActive,
                    'text-primary-100 hover:bg-white hover:bg-opacity-10 hover:text-white': !isActive
                  }
                )}
                onClick={() => setOpen(false)}
              >
                <item.icon
                  className={clsx(
                    'flex-shrink-0 h-5 w-5 transition-transform duration-150',
                    {
                      'mr-0': collapsed,
                      'mr-3': !collapsed,
                      'text-white scale-110': isActive,
                      'text-primary-300 group-hover:text-white group-hover:scale-105': !isActive
                    }
                  )}
                />
                {!collapsed && <span className="flex-1">{item.name}</span>}
                {isActive && !collapsed && (
                  <div className="w-1 h-5 bg-white rounded-full" aria-hidden="true" />
                )}
              </Link>
            )
          })}
        </nav>
      </div>

      {/* User Info Footer */}
      <div className="flex-shrink-0 px-3 py-4 border-t border-primary-600">
        <div className={clsx('flex items-center bg-white bg-opacity-10 rounded-lg px-3 py-2.5', collapsed ? 'justify-center' : 'space-x-3')}>
          <div className="w-8 h-8 rounded-full bg-white bg-opacity-30 flex items-center justify-center">
            <span className="text-white text-xs font-bold">
              {user?.name?.charAt(0)?.toUpperCase() || 'U'}
            </span>
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <p className="text-white text-sm font-medium truncate">
                {user?.name || 'User'}
              </p>
              <p className="text-primary-200 text-xs capitalize truncate">
                {user?.role || 'student'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* Mobile sidebar overlay */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div 
            className="fixed inset-0 bg-black bg-opacity-50 backdrop-blur-sm transition-opacity duration-300"
            onClick={() => setOpen(false)}
          />
          <div className="relative flex-1 flex flex-col max-w-xs w-full h-full animate-in slide-in-from-left-full duration-300">
            <div className="absolute top-0 right-0 -mr-12 pt-4">
              <button
                type="button"
                className="flex items-center justify-center h-10 w-10 rounded-full hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-white transition-colors"
                onClick={() => setOpen(false)}
              >
                <X className="h-6 w-6 text-white" />
              </button>
            </div>
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Desktop sidebar */}
      <div className={clsx('hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:z-30 transition-all duration-300', collapsed ? 'lg:w-20' : 'lg:w-64')}>
        <div className="flex-1 flex flex-col min-h-0">
          <SidebarContent />
        </div>
      </div>
    </>
  )
}