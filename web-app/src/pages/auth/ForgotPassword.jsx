import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { LoadingSpinner } from '../../components/ui/LoadingSpinner'
import { Mail, ArrowLeft, CheckCircle } from 'lucide-react'

export default function ForgotPassword() {
  const [searchParams] = useSearchParams()
  const role = searchParams.get('role')
  const validRole = role === 'student' || role === 'mentor'
  const backTo = role === 'mentor' ? '/mentor-login' : role === 'admin' ? '/admin-login' : '/login'
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState('')
  const { forgotPassword } = useAuth()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    if (!validRole) {
      setError('Invalid reset link. Please open Forgot Password from the correct login portal.')
      setLoading(false)
      return
    }

    const result = await forgotPassword(email, role)
    
    if (result.success) {
      setSuccess(true)
    } else {
      setError(result.error)
    }
    
    setLoading(false)
  }

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 py-6 sm:py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-md w-full space-y-6 sm:space-y-8">
          <Card className="p-6 sm:p-8">
            <div className="text-center">
              <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-green-100">
                <CheckCircle className="h-6 w-6 text-green-600" />
              </div>
              <h2 className="mt-4 sm:mt-6 text-2xl sm:text-3xl font-extrabold text-gray-900">
                Check your email
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-gray-600">
                We've sent a password reset link to
              </p>
              <p className="font-medium text-gray-900">{email}</p>
            </div>

            <div className="mt-8 space-y-4">
              <p className="text-sm text-gray-600 text-center">
                Didn't receive the email? Check your spam folder or try again.
              </p>
              
              <div className="flex flex-col space-y-3">
                <Button
                  onClick={() => setSuccess(false)}
                  variant="outline"
                  className="w-full"
                >
                  Try different email
                </Button>
                
                <Link to={backTo}>
                  <Button variant="outline" className="w-full">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to login
                  </Button>
                </Link>
              </div>
            </div>
          </Card>
        </div>
      </div>
    )
  }

  if (!validRole) {
    return (
      <div className="bg-white py-6 sm:py-8 px-4 sm:px-6 md:px-10 shadow-lg sm:rounded-lg">
        <div className="space-y-6 sm:space-y-8">
          <div>
            <h2 className="text-center text-xl sm:text-2xl md:text-3xl font-extrabold text-gray-900">
              Invalid Forgot Password Link
            </h2>
            <p className="mt-2 text-center text-xs sm:text-sm text-gray-600 px-2">
              Please open forgot password from Student, Mentor, or Admin login page.
            </p>
          </div>

          <div className="space-y-3">
            <Link to="/login">
              <Button variant="outline" className="w-full">Student Login</Button>
            </Link>
            <Link to="/mentor-login">
              <Button variant="outline" className="w-full">Mentor Login</Button>
            </Link>
            <Link to="/admin-login">
              <Button variant="outline" className="w-full">Admin Login</Button>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white py-6 sm:py-8 px-4 sm:px-6 md:px-10 shadow-lg sm:rounded-lg">
      <div className="space-y-6 sm:space-y-8">
        <div>
          <h2 className="text-center text-xl sm:text-2xl md:text-3xl font-extrabold text-gray-900">
            Forgot your password?
          </h2>
          <p className="mt-2 text-center text-xs sm:text-sm text-gray-600 px-2">
            Enter your email address and we'll send you a link to reset your password.
          </p>
        </div>

        <form className="space-y-5 sm:space-y-6" onSubmit={handleSubmit}>
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-md p-4">
                <div className="text-sm text-red-600">{error}</div>
              </div>
            )}

            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700">
                Email address
              </label>
              <div className="mt-1 relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Mail className="h-5 w-5 text-gray-400" />
                </div>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="appearance-none block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md placeholder-gray-400 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                  placeholder="Enter your email"
                />
              </div>
            </div>

            <div>
              <Button
                type="submit"
                disabled={loading || !email}
                className="w-full text-base sm:text-sm py-3 sm:py-2"
              >
                {loading ? (
                  <>
                    <LoadingSpinner size="sm" className="mr-2" />
                    Sending reset link...
                  </>
                ) : (
                  'Send reset link'
                )}
              </Button>
            </div>

            <div className="text-center">
              <Link
                to={backTo}
                className="text-xs sm:text-sm text-primary-600 hover:text-primary-500 flex items-center justify-center"
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to login
              </Link>
            </div>
          </form>
        </div>
      </div>
  )
}