import { useEffect, useState } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { useAuth } from '../../hooks/useAuth'
import { Eye, EyeOff, Mail, Lock, ArrowRight, Users } from 'lucide-react'
import toast from 'react-hot-toast'

const REMEMBER_EMAIL_KEY = 'rememberedEmail:mentor'

export default function MentorLogin() {
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const { login, logout, user, loading } = useAuth()

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
    setValue
  } = useForm()

  useEffect(() => {
    const rememberedEmail = localStorage.getItem(REMEMBER_EMAIL_KEY)
    if (rememberedEmail) {
      setValue('email', rememberedEmail)
      setRememberMe(true)
    }
  }, [setValue])

  if (user && !loading) {
    if (user.role === 'student') return <Navigate to="/login" replace />
    if (user.role === 'admin' || user.role === 'superadmin') return <Navigate to="/dashboard/admin" replace />
    return <Navigate to="/dashboard/mentor" replace />
  }

  const onSubmit = async (data) => {
    try {
      const result = await login(
        { email: data.email, password: data.password, portal: 'mentor' },
        { rememberMe }
      )
      if (!result.success) {
        setError('root', { message: result.error })
      } else if (result.user) {
        const role = result.user.role
        if (role !== 'mentor') {
          await logout()
          toast.dismiss()
          const msg = role === 'student'
            ? 'Students must use the Student Portal to sign in.'
            : 'Admins must use the Admin Portal to sign in.'
          setError('root', { message: msg })
        } else if (rememberMe) {
          localStorage.setItem(REMEMBER_EMAIL_KEY, data.email)
        } else {
          localStorage.removeItem(REMEMBER_EMAIL_KEY)
        }
      }
    } catch {
      setError('root', { message: 'Login failed. Please try again.' })
    }
  }

  const handleRememberChange = (event) => {
    const nextValue = event.target.checked
    setRememberMe(nextValue)

    if (!nextValue) {
      localStorage.removeItem(REMEMBER_EMAIL_KEY)
    }
  }

  return (
    <div>
      {/* Card heading */}
      <div className="mb-8 pb-6 border-b border-gray-100">
        <div className="flex items-center gap-2 mb-2">
          <Users className="h-5 w-5 text-purple-600" />
          <span className="text-xs font-semibold text-purple-600 uppercase tracking-wider">Mentor Portal</span>
        </div>
        <h2 className="text-[1.6rem] font-bold leading-snug" style={{ color: '#0c1a3a' }}>
          Mentor Portal Login
        </h2>
        <p className="mt-2.5 text-sm text-gray-400 leading-relaxed">
          For registered mentors only
        </p>
      </div>

      {/* Error banner */}
      {errors.root && (
        <div className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 flex items-center gap-2">
          <svg className="h-4 w-4 text-red-500 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
          </svg>
          <p className="text-sm text-red-700">{errors.root.message}</p>
        </div>
      )}

      <form className="space-y-5" onSubmit={handleSubmit(onSubmit)}>
        {/* Email */}
        <div>
          <label className="block text-sm font-medium text-gray-600 mb-1.5">
            Email address <span className="text-red-500">*</span>
          </label>
          <div className="relative group">
            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
              <Mail className="text-gray-400 group-focus-within:text-purple-500 transition-colors" style={{ width: 18, height: 18 }} />
            </span>
            <input
              type="email"
              placeholder="Mentor email address"
              autoComplete="email"
              {...register('email', {
                required: 'Email is required',
                pattern: {
                  value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                  message: 'Invalid email address'
                }
              })}
              className={`block w-full pl-10 pr-10 py-3 rounded-xl text-sm border transition-all duration-150 outline-none
                focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500 shadow-sm
                ${errors.email
                  ? 'border-red-300 bg-red-50 focus:ring-red-200'
                  : 'border-gray-200 bg-gray-50 hover:border-gray-300 focus:bg-white'
                }`}
            />
          </div>
          {errors.email && (
            <p className="mt-1 text-xs text-red-500 flex items-center gap-1"><span>⚠</span> {errors.email.message}</p>
          )}
        </div>

        {/* Password */}
        <div>
          <label className="block text-sm font-medium text-gray-600 mb-1.5">
            Password <span className="text-red-500">*</span>
          </label>
          <div className="relative group">
            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
              <Lock className="text-gray-400 group-focus-within:text-purple-500 transition-colors" style={{ width: 18, height: 18 }} />
            </span>
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="••••••••"
              autoComplete="current-password"
              {...register('password', {
                required: 'Password is required',
                minLength: { value: 3, message: 'Password must be at least 3 characters' }
              })}
              className={`block w-full pl-10 pr-10 py-3 rounded-xl text-sm border transition-all duration-150 outline-none
                focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500 shadow-sm
                ${errors.password
                  ? 'border-red-300 bg-red-50 focus:ring-red-200'
                  : 'border-gray-200 bg-gray-50 hover:border-gray-300 focus:bg-white'
                }`}
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-gray-600 transition-colors"
              onClick={() => setShowPassword(!showPassword)}
              tabIndex={-1}
            >
              {showPassword ? <EyeOff style={{ width: 18, height: 18 }} /> : <Eye style={{ width: 18, height: 18 }} />}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1 text-xs text-red-500 flex items-center gap-1"><span>⚠</span> {errors.password.message}</p>
          )}
        </div>

        <div className="flex items-center justify-between pt-0.5">
          <label className="flex items-center gap-2 cursor-pointer select-none group">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={handleRememberChange}
              className="h-4 w-4 rounded text-purple-600 border-gray-300 focus:ring-purple-500 cursor-pointer"
            />
            <span className="text-sm text-gray-600 group-hover:text-gray-800 transition-colors">Remember me</span>
          </label>

          <Link
            to="/forgot-password?role=mentor"
            className="text-sm font-medium text-purple-600 hover:text-purple-700 transition-colors"
          >
            Forgot password?
          </Link>
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl font-bold text-white text-sm
            transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2
            disabled:opacity-60 disabled:cursor-not-allowed hover:scale-[1.015] active:scale-[0.985]"
          style={{
            background: isSubmitting ? '#c4b5fd' : 'linear-gradient(135deg, #6d28d9 0%, #7c3aed 50%, #8b5cf6 100%)',
            boxShadow: isSubmitting ? 'none' : '0 6px 20px rgba(124,58,237,0.45), 0 2px 6px rgba(124,58,237,0.25)'
          }}
        >
          {isSubmitting ? (
            <svg className="animate-spin" style={{ width: 18, height: 18 }} fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="white" strokeWidth="4" />
              <path className="opacity-75" fill="white" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          ) : (
            <ArrowRight style={{ width: 18, height: 18 }} />
          )}
          Sign in as Mentor
        </button>
      </form>

      {/* Links */}
      <div className="mt-4 flex flex-row gap-3">
        <Link to="/login" className="flex-1 flex items-center justify-center py-3 px-3 rounded-xl font-semibold text-sm border-2 border-blue-500 text-blue-600 hover:bg-blue-50 transition-all duration-200">
          ← Student Login
        </Link>
        <Link to="/admin-login" className="flex-1 flex items-center justify-center py-3 px-3 rounded-xl font-semibold text-sm border-2 border-red-500 text-red-600 hover:bg-red-50 transition-all duration-200">
          Login as Admin →
        </Link>
      </div>
    </div>
  )
}
