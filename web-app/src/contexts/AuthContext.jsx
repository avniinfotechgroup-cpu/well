import { createContext, useContext, useReducer, useEffect } from 'react'
import { authAPI, persistAuthToken, getStoredAuthToken, clearStoredAuthToken } from '../services/api'
import toast from 'react-hot-toast'

export const AuthContext = createContext()

const initialState = {
  user: null,
  loading: true,
  error: null
}

function authReducer(state, action) {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, loading: action.payload }
    
    case 'SET_USER':
      return { ...state, user: action.payload, loading: false, error: null }
    
    case 'SET_ERROR':
      return { ...state, error: action.payload, loading: false }
    
    case 'LOGOUT':
      return { ...state, user: null, loading: false, error: null }
    
    default:
      return state
  }
}

export function AuthProvider({ children }) {
  const [state, dispatch] = useReducer(authReducer, initialState)

  // Inactivity timeout - 30 minutes (increased from 10)
  const INACTIVITY_TIMEOUT = 30 * 60 * 1000 // 30 minutes in milliseconds
  let inactivityTimer = null
  let lastActivityTime = Date.now()

  // Check if user is authenticated on app load
  useEffect(() => {
    checkAuth()
  }, [])

  // Setup inactivity timeout when user is logged in
  useEffect(() => {
    if (state.user) {
      setupInactivityTimeout()
      return () => {
        clearInactivityTimeout()
      }
    }
  }, [state.user])

  const setupInactivityTimeout = () => {
    // Clear any existing timer
    clearInactivityTimeout()

    // Reset timer on user activity
    const resetTimer = () => {
      const now = Date.now()
      // Only reset if at least 1 second has passed (avoid too frequent resets)
      if (now - lastActivityTime < 1000) return
      
      lastActivityTime = now
      clearInactivityTimeout()
      inactivityTimer = setTimeout(() => {
        handleInactivityLogout()
      }, INACTIVITY_TIMEOUT)
    }

    // Activity events to track - comprehensive list
    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart', 'click', 'keydown', 'wheel']
    
    // Add event listeners
    events.forEach(event => {
      document.addEventListener(event, resetTimer, true)
    })

    // Start initial timer
    resetTimer()

    // Store cleanup function
    window._clearInactivityListeners = () => {
      events.forEach(event => {
        document.removeEventListener(event, resetTimer, true)
      })
    }
  }

  const clearInactivityTimeout = () => {
    if (inactivityTimer) {
      clearTimeout(inactivityTimer)
      inactivityTimer = null
    }
    if (window._clearInactivityListeners) {
      window._clearInactivityListeners()
      window._clearInactivityListeners = null
    }
  }

  const handleInactivityLogout = async () => {
    toast.error('You have been logged out due to inactivity')
    await logout()
  }

  const checkAuth = async () => {
    const token = getStoredAuthToken()
    if (!token) {
      dispatch({ type: 'LOGOUT' })
      return
    }
    try {
      const response = await authAPI.me()
      
      if (response.data.success) {
        dispatch({ type: 'SET_USER', payload: response.data.data.user })
      } else {
        dispatch({ type: 'LOGOUT' })
      }
    } catch (error) {
      // Network error or not authenticated
      console.error('Auth check failed:', error.message)
      // Clear stale token if server couldn't validate it
      if (error.response?.status === 401 || error.response?.status === 500) {
        clearStoredAuthToken()
      }
      dispatch({ type: 'LOGOUT' })
    }
  }

  const login = async (credentials, options = {}) => {
    try {
      dispatch({ type: 'SET_LOADING', payload: true })
      clearStoredAuthToken()
      const response = await authAPI.login(credentials)
      
      if (response.data.success) {
        const user = response.data.data.user
        const token = response.data.data.token
        if (token) {
          persistAuthToken(token, options.rememberMe === true)
        }
        dispatch({ type: 'SET_USER', payload: user })
        toast.success(`Welcome back, ${user.name}!`)
        return { success: true, user }
      } else {
        const error = response.data.message || 'Login failed'
        dispatch({ type: 'SET_ERROR', payload: error })
        toast.error(error)
        return { success: false, error }
      }
    } catch (error) {
      const errorMessage =
        error.response?.data?.error ||
        error.response?.data?.details ||
        error.response?.data?.message ||
        'Login failed'
      dispatch({ type: 'SET_ERROR', payload: errorMessage })
      dispatch({ type: 'LOGOUT' })
      toast.error(errorMessage)
      return { success: false, error: errorMessage }
    } finally {
      dispatch({ type: 'SET_LOADING', payload: false })
    }
  }

  const logout = async () => {
    try {
      await authAPI.logout()
    } catch (error) {
      console.error('Logout error:', error)
    } finally {
      clearStoredAuthToken()
      dispatch({ type: 'LOGOUT' })
      toast.success('Logged out successfully')
    }
  }

  const forgotPassword = async (email, role) => {
    try {
      const response = await authAPI.forgotPassword(email, role)
      
      if (response.data.success) {
        toast.success('Password reset link sent to your email')
        return { success: true }
      } else {
        const error = response.data.error || response.data.message || 'Failed to send reset link'
        toast.error(error)
        return { success: false, error }
      }
    } catch (error) {
      if (!error.response) {
        const networkMessage = 'Unable to connect to the server. Please try again in a moment.'
        toast.error(networkMessage)
        return { success: false, error: networkMessage }
      }

      const rawErrorMessage =
        error.response?.data?.error ||
        error.response?.data?.details ||
        error.response?.data?.message ||
        'Failed to send reset link'

      let errorMessage = rawErrorMessage
      if (rawErrorMessage === "You're not an admin") {
        errorMessage = 'This email is not registered as an admin account.'
      } else if (rawErrorMessage === 'The provided email is not registered as a mentor account.') {
        errorMessage = 'This email is not registered as a mentor account.'
      } else if (rawErrorMessage === "You're not a student") {
        errorMessage = 'This email is not registered as a student account.'
      }

      toast.error(errorMessage)
      return { success: false, error: errorMessage }
    }
  }

  const resetPassword = async (token, password, role) => {
    try {
      const response = await authAPI.resetPassword(token, password, role)
      
      if (response.data.success) {
        toast.success('Password reset successfully')
        return { success: true }
      } else {
        const error = response.data.error || response.data.message || 'Password reset failed'
        toast.error(error)
        return { success: false, error }
      }
    } catch (error) {
      const errorMessage =
        error.response?.data?.error ||
        error.response?.data?.details ||
        error.response?.data?.message ||
        'Password reset failed'
      toast.error(errorMessage)
      return { success: false, error: errorMessage }
    }
  }

  const changePassword = async (currentPassword, newPassword) => {
    try {
      const response = await authAPI.changePassword(currentPassword, newPassword)
      
      if (response.data.success) {
        toast.success('Password changed successfully')
        return { success: true }
      } else {
        const error = response.data.message || 'Password change failed'
        toast.error(error)
        return { success: false, error }
      }
    } catch (error) {
      const errorMessage = error.response?.data?.message || 'Password change failed'
      toast.error(errorMessage)
      return { success: false, error: errorMessage }
    }
  }

  const updateProfile = async (profileData) => {
    try {
      const res = await authAPI.updateProfile(profileData)
      const updatedUser = res.data?.user || res.data?.data?.user || { ...state.user, ...profileData }
      dispatch({ type: 'SET_USER', payload: updatedUser })
      toast.success('Profile updated successfully')
      return { success: true, user: updatedUser }
    } catch (error) {
      const errorMessage = error.response?.data?.message || 'Profile update failed'
      toast.error(errorMessage)
      return { success: false, error: errorMessage }
    }
  }

  const updateProfileLocation = async (locationData) => {
    try {
      const res = await authAPI.updateProfileLocation(locationData)
      const updatedUser = res.data?.data?.user || { ...state.user, ...res.data?.data }
      dispatch({ type: 'SET_USER', payload: updatedUser })
      toast.success(res.data?.message || 'Profile location updated successfully')
      return { success: true, user: updatedUser, data: res.data?.data }
    } catch (error) {
      const errorMessage =
        error.response?.data?.error ||
        error.response?.data?.details ||
        error.response?.data?.message ||
        'Profile location update failed'
      toast.error(errorMessage)
      return { success: false, error: errorMessage }
    }
  }

  const value = {
    user: state.user,
    loading: state.loading,
    error: state.error,
    login,
    logout,
    forgotPassword,
    resetPassword,
    changePassword,
    updateProfile,
    updateProfileLocation,
    checkAuth
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
