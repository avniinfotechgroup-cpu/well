import React, { createContext, useContext, useReducer, useEffect } from 'react'
import api, {
  authAPI,
  persistAuthToken,
  clearAuthToken,
  getPersistedAuthToken,
  setSessionAuthToken,
} from '../config/api'
import Toast from 'react-native-toast-message'

const AuthContext = createContext()

const initialState = {
  user: null,
  loading: true,
  error: null,
  isAuthenticated: false
}

function authReducer(state, action) {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, loading: action.payload }
    
    case 'SET_USER':
      return { 
        ...state, 
        user: action.payload, 
        loading: false, 
        error: null,
        isAuthenticated: !!action.payload
      }
    
    case 'SET_ERROR':
      return { ...state, error: action.payload, loading: false }
    
    case 'LOGOUT':
      return { 
        ...state, 
        user: null, 
        loading: false, 
        error: null,
        isAuthenticated: false
      }
    
    default:
      return state
  }
}

export function AuthProvider({ children }) {
  const [state, dispatch] = useReducer(authReducer, initialState)

  // Check if user is authenticated on app load
  useEffect(() => {
    checkAuth()
  }, [])

  const checkAuth = async () => {
    try {
      dispatch({ type: 'SET_LOADING', payload: true })
      
      const token = await getPersistedAuthToken()
      if (!token) {
        dispatch({ type: 'LOGOUT' })
        return
      }

      setSessionAuthToken(token)

      const response = await authAPI.me()
      
      if (response.data.success) {
        dispatch({ type: 'SET_USER', payload: response.data.data.user })
      } else {
        await clearAuthToken()
        dispatch({ type: 'LOGOUT' })
      }
    } catch (error) {
      console.error('Auth check failed:', error)
      await clearAuthToken()
      dispatch({ type: 'LOGOUT' })
    }
  }

  const login = async (credentials, allowedRoles = null, options = {}) => {
    try {
      dispatch({ type: 'SET_LOADING', payload: true })
      console.log('Login attempt with:', credentials.email)
      console.log('API Base URL:', api.defaults.baseURL)
      
      const response = await authAPI.login(credentials)
      console.log('Login response:', response.data)
      
      if (response.data.success) {
        const responseData = response.data.data
        console.log('Response data structure:', responseData)
        
        // Handle different possible response structures
        let user, token
        
        if (responseData.user && responseData.token) {
          user = responseData.user
          token = responseData.token
        } else if (responseData.data && responseData.data.user && responseData.data.token) {
          user = responseData.data.user
          token = responseData.data.token
        } else {
          user = responseData.user || responseData
          token = responseData.token || responseData.accessToken || responseData.authToken
        }
        
        if (!token) throw new Error('No token found in response')
        if (!user) throw new Error('No user data found in response')
        
        const tokenString = typeof token === 'string' ? token : String(token)

        // Role validation — allowedRoles passed by each login screen
        if (allowedRoles && !allowedRoles.includes(user.role)) {
          dispatch({ type: 'LOGOUT' })
          const portalName = allowedRoles.includes('student') ? 'Student' : allowedRoles.includes('mentor') ? 'Mentor' : 'Admin'
          const roleError = `This portal is for ${portalName}s only.`
          Toast.show({ type: 'error', text1: 'Access Denied', text2: roleError })
          return { success: false, error: roleError }
        }

        await persistAuthToken(tokenString, options.rememberMe === true)
        
        dispatch({ type: 'SET_USER', payload: user })
        
        Toast.show({
          type: 'success',
          text1: 'Welcome back!',
          text2: `Hello ${user.name}`
        })
        
        return { success: true, user }
      } else {
        const error = response.data.message || 'Login failed'
        dispatch({ type: 'SET_ERROR', payload: error })
        Toast.show({ type: 'error', text1: 'Login Failed', text2: error })
        return { success: false, error }
      }
    } catch (error) {
      console.log('Login error caught:', error)
      const errorMessage =
        error.response?.data?.error ||
        error.response?.data?.details ||
        error.response?.data?.message ||
        error.message ||
        'Login failed'
      dispatch({ type: 'SET_ERROR', payload: errorMessage })
      Toast.show({ type: 'error', text1: 'Login Failed', text2: errorMessage })
      return { success: false, error: errorMessage }
    }
  }

  const logout = async () => {
    try {
      await authAPI.logout()
    } catch (error) {
      console.error('Logout error:', error)
    } finally {
      await clearAuthToken()
      dispatch({ type: 'LOGOUT' })
      Toast.show({
        type: 'success',
        text1: 'Logged out',
        text2: 'See you next time!'
      })
    }
  }

  const changePassword = async (currentPassword, newPassword) => {
    try {
      const response = await authAPI.changePassword(currentPassword, newPassword)
      
      if (response.data.success) {
        Toast.show({
          type: 'success',
          text1: 'Password Changed',
          text2: 'Your password has been updated successfully'
        })
        return { success: true }
      } else {
        const error = response.data.message || 'Password change failed'
        Toast.show({
          type: 'error',
          text1: 'Password Change Failed',
          text2: error
        })
        return { success: false, error }
      }
    } catch (error) {
      const errorMessage = error.response?.data?.message || 'Password change failed'
      Toast.show({
        type: 'error',
        text1: 'Password Change Failed',
        text2: errorMessage
      })
      return { success: false, error: errorMessage }
    }
  }

  const forgotPassword = async (email, role) => {
    try {
      const response = await authAPI.forgotPassword(email, role)
      if (response.data.success) {
        const resetToken = response.data?.data?.resetToken || ''
        Toast.show({ type: 'success', text1: 'Email Sent', text2: 'Password reset link sent to your email' })
        return { success: true, resetToken }
      } else {
        const error = response.data.error || response.data.message || 'Failed to send reset link'
        Toast.show({ type: 'error', text1: 'Error', text2: error })
        return { success: false, error }
      }
    } catch (error) {
      if (!error.response) {
        const networkMessage = 'Unable to connect to the server. Please try again in a moment.'
        Toast.show({ type: 'error', text1: 'Error', text2: networkMessage })
        return { success: false, error: networkMessage }
      }

      const rawErrorMessage =
        error.response?.data?.error ||
        error.response?.data?.details ||
        error.response?.data?.message ||
        'Failed to send reset link'

      let errorMessage = rawErrorMessage
      if (rawErrorMessage === 'The provided email is not registered as a mentor account.') {
        errorMessage = 'This email is not registered as a mentor account.'
      }

      Toast.show({ type: 'error', text1: 'Error', text2: errorMessage })
      return { success: false, error: errorMessage }
    }
  }

  const resetPassword = async (token, password, role) => {
    try {
      const response = await authAPI.resetPassword(token, password, role)
      if (response.data.success) {
        Toast.show({ type: 'success', text1: 'Success', text2: 'Password reset successfully' })
        return { success: true }
      } else {
        const error = response.data.error || response.data.message || 'Password reset failed'
        Toast.show({ type: 'error', text1: 'Error', text2: error })
        return { success: false, error }
      }
    } catch (error) {
      const errorMessage =
        error.response?.data?.error ||
        error.response?.data?.details ||
        error.response?.data?.message ||
        'Password reset failed'
      Toast.show({ type: 'error', text1: 'Error', text2: errorMessage })
      return { success: false, error: errorMessage }
    }
  }

  const updateProfile = async (profileData) => {
    try {
      const updatedUser = { ...state.user, ...profileData }
      dispatch({ type: 'SET_USER', payload: updatedUser })
      Toast.show({ type: 'success', text1: 'Profile Updated', text2: 'Your profile has been updated' })
      return { success: true, user: updatedUser }
    } catch (error) {
      const errorMessage = error.response?.data?.message || 'Profile update failed'
      Toast.show({ type: 'error', text1: 'Error', text2: errorMessage })
      return { success: false, error: errorMessage }
    }
  }

  const value = {
    user: state.user,
    loading: state.loading,
    error: state.error,
    isAuthenticated: state.isAuthenticated,
    login,
    logout,
    changePassword,
    forgotPassword,
    resetPassword,
    updateProfile,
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