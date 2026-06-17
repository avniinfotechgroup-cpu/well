import { Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { Button } from '../../components/ui/Button'
import { Home, ArrowLeft, Shield } from 'lucide-react'

export default function Unauthorized() {
  const { user } = useAuth()

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="text-center">
          <div className="mx-auto h-24 w-24 text-red-600">
            <Shield className="h-full w-full" />
          </div>
          
          <h1 className="mt-6 text-6xl font-bold text-gray-900">403</h1>
          
          <h2 className="mt-4 text-2xl font-bold text-gray-900">
            Access Denied
          </h2>
          
          <p className="mt-2 text-base text-gray-600">
            You don't have permission to access this page.
          </p>
          
          {user && (
            <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-md">
              <p className="text-sm text-blue-800">
                You are logged in as <strong>{user.name}</strong> with{' '}
                <strong className="capitalize">{user.role}</strong> role.
              </p>
              <p className="text-xs text-blue-600 mt-1">
                This page requires different permissions.
              </p>
            </div>
          )}
          
          <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
            <Button
              onClick={() => window.history.back()}
              variant="outline"
              className="inline-flex items-center"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Go back
            </Button>
            
            <Link to="/">
              <Button className="inline-flex items-center">
                <Home className="mr-2 h-4 w-4" />
                Go to dashboard
              </Button>
            </Link>
          </div>
          
          <div className="mt-8 space-y-4">
            <div className="bg-gray-50 border border-gray-200 rounded-md p-4">
              <h3 className="text-sm font-medium text-gray-900 mb-2">
                Need access to this page?
              </h3>
              <ul className="text-xs text-gray-600 space-y-1">
                <li>• Contact your system administrator</li>
                <li>• Verify you have the correct role assigned</li>
                <li>• Check if your account needs activation</li>
              </ul>
            </div>
            
            <p className="text-sm text-gray-500">
              For assistance, contact{' '}
              <a
                href="mailto:support@thepinwell.com"
                className="text-primary-600 hover:text-primary-500"
              >
                support@thepinwell.com
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}