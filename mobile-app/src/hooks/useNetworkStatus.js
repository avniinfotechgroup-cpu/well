import { useState, useEffect } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'

export function useNetworkStatus() {
  const [isConnected, setIsConnected] = useState(true)
  const [connectionType, setConnectionType] = useState('unknown')

  useEffect(() => {
    // For now, we'll use a simple online/offline detection
    // In a real app, you'd use @react-native-netinfo/netinfo
    const checkConnection = async () => {
      try {
        // Simple connectivity check
        const response = await fetch('https://www.google.com', {
          method: 'HEAD',
          timeout: 5000
        })
        setIsConnected(response.ok)
      } catch (error) {
        setIsConnected(false)
      }
    }

    checkConnection()
    
    // Check connection every 30 seconds
    const interval = setInterval(checkConnection, 30000)

    return () => clearInterval(interval)
  }, [])

  return {
    isConnected,
    connectionType,
    isOnline: isConnected,
    isOffline: !isConnected
  }
}