import React, { useState, useEffect } from 'react'
import { AlertCircle, Wifi, WifiOff, RefreshCw } from 'lucide-react'
import { Button } from './ui/Button'

export function ApiErrorBoundary({ children, fallback }) {
  const [isOnline, setIsOnline] = useState(navigator.onLine)
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  const handleRetry = () => {
    setRetryCount(prev => prev + 1)
    window.location.reload()
  }

  if (!isOnline) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md">
          <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">
            <div className="text-center">
              <WifiOff className="mx-auto h-12 w-12 text-orange-500" />
              <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
                No Internet Connection
              </h2>
              <p className="mt-2 text-center text-sm text-gray-600">
                Please check your internet connection and try again.
              </p>
            </div>

            <div className="mt-6">
              <Button
                onClick={handleRetry}
                className="w-full flex justify-center items-center"
                variant="primary"
              >
                <RefreshCw className="w-4 h-4 mr-2" />
                Try Again
              </Button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return children
}

export function ApiErrorFallback({ error, resetError }) {
  const getErrorMessage = (error) => {
    if (error?.response?.status === 401) {
      return {
        title: 'Authentication Required',
        message: 'Your session has expired. Please log in again.',
        action: 'Login',
        actionFn: () => window.location.href = '/login'
      }
    }
    
    if (error?.response?.status === 403) {
      return {
        title: 'Access Denied',
        message: 'You do not have permission to access this resource.',
        action: 'Go Back',
        actionFn: () => window.history.back()
      }
    }
    
    if (error?.response?.status >= 500) {
      return {
        title: 'Server Error',
        message: 'Our servers are experiencing issues. Please try again later.',
        action: 'Retry',
        actionFn: resetError
      }
    }
    
    if (error?.code === 'NETWORK_ERROR') {
      return {
        title: 'Network Error',
        message: 'Unable to connect to the server. Please check your connection.',
        action: 'Retry',
        actionFn: resetError
      }
    }
    
    return {
      title: 'Something went wrong',
      message: error?.message || 'An unexpected error occurred.',
      action: 'Retry',
      actionFn: resetError
    }
  }

  const errorInfo = getErrorMessage(error)

  return (
    <div className="min-h-96 flex flex-col justify-center items-center p-8">
      <div className="text-center max-w-md">
        <AlertCircle className="mx-auto h-12 w-12 text-red-500 mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 mb-2">
          {errorInfo.title}
        </h3>
        <p className="text-gray-600 mb-6">
          {errorInfo.message}
        </p>
        <Button onClick={errorInfo.actionFn} variant="primary">
          {errorInfo.action}
        </Button>
      </div>
    </div>
  )
}