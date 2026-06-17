import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Home, ArrowLeft } from 'lucide-react'

export default function NotFound() {
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="text-center">
          <div className="mx-auto h-24 w-24 text-primary-600">
            <svg
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              className="h-full w-full"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1}
                d="M9.172 16.172a4 4 0 015.656 0M9 12h6m-6-4h6m2 5.291A7.962 7.962 0 0112 15c-2.34 0-4.47-.881-6.08-2.33"
              />
            </svg>
          </div>
          
          <h1 className="mt-6 text-6xl font-bold text-gray-900">404</h1>
          
          <h2 className="mt-4 text-2xl font-bold text-gray-900">
            Page not found
          </h2>
          
          <p className="mt-2 text-base text-gray-600">
            Sorry, we couldn't find the page you're looking for.
          </p>
          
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
                Go home
              </Button>
            </Link>
          </div>
          
          <div className="mt-8">
            <p className="text-sm text-gray-500">
              If you think this is a mistake, please{' '}
              <a
                href="mailto:support@thepinwell.com"
                className="text-primary-600 hover:text-primary-500"
              >
                contact support
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}