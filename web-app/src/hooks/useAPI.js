import { useQuery, useMutation, useQueryClient } from 'react-query'
import { 
  wellsAPI, 
  dashboardAPI, 
  honorariumAPI, 
  mediaAPI, 
  geocodingAPI,
  usersAPI 
} from '../services/api'
import toast from 'react-hot-toast'
import { useState } from 'react'

// General API hook for simple async operations
export function useAPI() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const execute = async (apiCall) => {
    try {
      setLoading(true)
      setError(null)
      const response = await apiCall()
      return { success: true, data: response.data }
    } catch (err) {
      const errorMessage = err.response?.data?.error || err.response?.data?.message || err.message || 'An error occurred'
      setError(errorMessage)
      return { success: false, error: errorMessage }
    } finally {
      setLoading(false)
    }
  }

  return { loading, error, execute }
}

// Wells hooks
export function useWells(params = {}) {
  return useQuery(['wells', params], () => wellsAPI.getWells(params), {
    keepPreviousData: true,
  })
}

export function useWell(id) {
  return useQuery(['well', id], () => wellsAPI.getWell(id), {
    enabled: !!id,
  })
}

export function useCreateWell() {
  const queryClient = useQueryClient()
  
  return useMutation(wellsAPI.createWell, {
    onSuccess: () => {
      queryClient.invalidateQueries(['wells'])
      queryClient.invalidateQueries(['studentDashboard'])
      queryClient.invalidateQueries(['mentorDashboard'])
      queryClient.invalidateQueries(['adminAnalytics'])
      toast.success('Well created successfully')
    },
    onError: (error) => {
      toast.error(error.response?.data?.message || 'Failed to create well')
    },
  })
}

export function useUpdateWell() {
  const queryClient = useQueryClient()
  
  return useMutation(
    ({ id, data }) => wellsAPI.updateWell(id, data),
    {
      onSuccess: (data, variables) => {
        queryClient.invalidateQueries(['well', variables.id])
        queryClient.invalidateQueries(['wells'])
        queryClient.invalidateQueries(['studentDashboard'])
        queryClient.invalidateQueries(['mentorDashboard'])
        toast.success('Well updated successfully')
      },
      onError: (error) => {
        toast.error(error.response?.data?.message || 'Failed to update well')
      },
    }
  )
}

export function useApproveWell() {
  const queryClient = useQueryClient()
  
  return useMutation(
    ({ id, remarks }) => wellsAPI.approveWell(id, remarks),
    {
      onSuccess: () => {
        queryClient.invalidateQueries(['wells'])
        queryClient.invalidateQueries(['studentDashboard'])
        queryClient.invalidateQueries(['mentorDashboard'])
        queryClient.invalidateQueries(['adminAnalytics'])
        queryClient.invalidateQueries(['honorarium'])
        toast.success('Well approved successfully')
      },
      onError: (error) => {
        toast.error(error.response?.data?.message || 'Failed to approve well')
      },
    }
  )
}

export function useRejectWell() {
  const queryClient = useQueryClient()
  
  return useMutation(
    ({ id, remarks }) => wellsAPI.rejectWell(id, remarks),
    {
      onSuccess: () => {
        queryClient.invalidateQueries(['wells'])
        queryClient.invalidateQueries(['studentDashboard'])
        queryClient.invalidateQueries(['mentorDashboard'])
        queryClient.invalidateQueries(['adminAnalytics'])
        toast.success('Well rejected')
      },
      onError: (error) => {
        toast.error(error.response?.data?.message || 'Failed to reject well')
      },
    }
  )
}

export function usePendingWells(mentorId, params = {}) {
  return useQuery(
    ['pendingWells', mentorId, params], 
    () => wellsAPI.getPendingWells(mentorId, params),
    {
      enabled: !!mentorId,
      refetchInterval: 30000, // Refetch every 30 seconds
    }
  )
}

export function useWorkflowStats(mentorId) {
  return useQuery(
    ['workflowStats', mentorId], 
    () => wellsAPI.getWorkflowStats(mentorId),
    {
      enabled: !!mentorId,
    }
  )
}

// Dashboard hooks
export function useStudentDashboard(studentId) {
  return useQuery(
    ['studentDashboard', studentId], 
    () => dashboardAPI.getStudentDashboard(studentId),
    {
      enabled: !!studentId,
      staleTime: 0,           // Always treat data as stale
      cacheTime: 0,           // Don't keep in cache between unmounts
      refetchOnMount: true,
      refetchOnWindowFocus: true,
      refetchInterval: 30000, // Poll every 30 s - same as mobile app
    }
  )
}

export function useMentorDashboard(mentorId) {
  return useQuery(
    ['mentorDashboard', mentorId], 
    () => dashboardAPI.getMentorDashboard(mentorId),
    {
      enabled: !!mentorId,
      staleTime: 0,
      cacheTime: 0,
      refetchOnMount: true,
      refetchOnWindowFocus: true,
      refetchInterval: 30000,
    }
  )
}

export function useAdminAnalytics(params = {}) {
  return useQuery(['adminAnalytics', params], () => dashboardAPI.getAdminAnalytics(params))
}

export function useGeographicDistribution() {
  return useQuery('geographicDistribution', dashboardAPI.getGeographicDistribution)
}

export function useWellTypeDistribution() {
  return useQuery('wellTypeDistribution', dashboardAPI.getWellTypeDistribution)
}

export function useFinancialSummary() {
  return useQuery('financialSummary', dashboardAPI.getFinancialSummary)
}

export function useTimelineData() {
  return useQuery('timelineData', dashboardAPI.getTimelineData)
}

export function usePerformanceMetrics() {
  return useQuery('performanceMetrics', dashboardAPI.getPerformanceMetrics)
}

export function useSystemHealth() {
  return useQuery('systemHealth', dashboardAPI.getSystemHealth, {
    refetchInterval: 60000, // Refetch every minute
  })
}

// Honorarium hooks
export function useHonorariumSummary() {
  return useQuery('honorariumSummary', honorariumAPI.getSummary)
}

export function useHonorariumSystemStats() {
  return useQuery('honorariumSystemStats', honorariumAPI.getSystemStats)
}

export function useProcessPendingHonoraria() {
  const queryClient = useQueryClient()
  
  return useMutation(honorariumAPI.processPending, {
    onSuccess: () => {
      queryClient.invalidateQueries(['honorarium'])
      toast.success('Pending honoraria processed successfully')
    },
    onError: (error) => {
      toast.error(error.response?.data?.message || 'Failed to process honoraria')
    },
  })
}

// Media hooks
export function useUploadMedia() {
  return useMutation(mediaAPI.uploadMedia, {
    onError: (error) => {
      toast.error(error.response?.data?.message || 'Failed to upload media')
    },
  })
}

// Geocoding hooks
export function useReverseGeocode(latitude, longitude) {
  return useQuery(
    ['reverseGeocode', latitude, longitude],
    () => geocodingAPI.reverseGeocode(latitude, longitude),
    {
      enabled: !!(latitude && longitude),
      staleTime: 5 * 60 * 1000, // 5 minutes
    }
  )
}

export function useForwardGeocode() {
  return useMutation(
    ({ address, state, district }) => geocodingAPI.forwardGeocode(address, state, district)
  )
}

export function useValidateCoordinates() {
  return useMutation(
    ({ latitude, longitude }) => geocodingAPI.validateCoordinates(latitude, longitude)
  )
}

// Users hooks (for admin)
export function useUsers(params = {}) {
  return useQuery(['users', params], () => usersAPI.getUsers(params), {
    keepPreviousData: true,
  })
}

export function useUser(id) {
  return useQuery(['user', id], () => usersAPI.getUser(id), {
    enabled: !!id,
  })
}

export function useCreateUser() {
  const queryClient = useQueryClient()
  
  return useMutation(usersAPI.createUser, {
    onSuccess: () => {
      queryClient.invalidateQueries(['users'])
      toast.success('User created successfully')
    },
    onError: (error) => {
      toast.error(error.response?.data?.message || 'Failed to create user')
    },
  })
}

export function useUpdateUser() {
  const queryClient = useQueryClient()
  
  return useMutation(
    ({ id, data }) => usersAPI.updateUser(id, data),
    {
      onSuccess: (data, variables) => {
        queryClient.invalidateQueries(['user', variables.id])
        queryClient.invalidateQueries(['users'])
        toast.success('User updated successfully')
      },
      onError: (error) => {
        toast.error(error.response?.data?.message || 'Failed to update user')
      },
    }
  )
}

// Export data hooks
export function useExportData() {
  return useMutation(
    (params) => dashboardAPI.exportData(params),
    {
      onError: (error) => {
        toast.error(error.response?.data?.message || 'Failed to export data')
      },
    }
  )
}

export function useExportHonorariumData() {
  return useMutation(
    (params) => honorariumAPI.exportData(params),
    {
      onError: (error) => {
        toast.error(error.response?.data?.message || 'Failed to export honorarium data')
      },
    }
  )
}
