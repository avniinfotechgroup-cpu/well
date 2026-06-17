import axios from 'axios'
import toast from 'react-hot-toast'

const LOCAL_API_BASE_URL = '/api'

const resolveApiBaseUrl = () => {
  const envUrl = import.meta.env.VITE_API_URL
  if (envUrl && String(envUrl).trim()) {
    return String(envUrl).trim()
  }

  return LOCAL_API_BASE_URL
}

const PUBLIC_AUTH_PATHS = new Set([
  '/auth/login',
  '/auth/logout',
  '/auth/register',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/refresh',
  '/auth/validate',
  '/auth/login-diagnostics',
])

const isPublicAuthRequest = (config = {}) => {
  const url = String(config.url || '')
  const path = url.startsWith('http') ? new URL(url).pathname : url
  const normalizedPath = path.replace(resolveApiBaseUrl(), '').split('?')[0]
  return PUBLIC_AUTH_PATHS.has(normalizedPath) || PUBLIC_AUTH_PATHS.has(path)
}

export const getStoredAuthToken = () =>
  localStorage.getItem('authToken') || sessionStorage.getItem('authToken')

export const persistAuthToken = (token, rememberMe = false) => {
  const tokenString = typeof token === 'string' ? token : String(token)

  if (rememberMe) {
    localStorage.setItem('authToken', tokenString)
    sessionStorage.removeItem('authToken')
  } else {
    sessionStorage.setItem('authToken', tokenString)
    localStorage.removeItem('authToken')
  }

  return tokenString
}

export const clearStoredAuthToken = () => {
  localStorage.removeItem('authToken')
  sessionStorage.removeItem('authToken')
}

// Create axios instance
const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  timeout: 30000, // 30 seconds for regular API calls
  headers: {
    'Content-Type': 'application/json',
  },
})

// Request interceptor — attach Bearer token (same as mobile app)
api.interceptors.request.use(
  (config) => {
    if (!isPublicAuthRequest(config)) {
      const token = getStoredAuthToken()
      if (token) {
        config.headers['Authorization'] = `Bearer ${token}`
      }
    }
    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

// Response interceptor
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const suppressGlobalErrorToast = Boolean(error?.config?.suppressGlobalErrorToast)

    // Handle common errors
    if (suppressGlobalErrorToast) {
      return Promise.reject(error)
    }

    if (error.response?.status === 401) {
      const isLoginAttempt = isPublicAuthRequest(error?.config)
      if (!isLoginAttempt) {
        console.log('[API] 401 Unauthorized received, AuthContext will handle it')
      }
    } else if (error.response?.status === 403) {
      if (!isPublicAuthRequest(error?.config)) {
        toast.error('You do not have permission to perform this action')
      }
    } else if (error.response?.status === 429) {
      // Rate limited
      toast.error('Too many requests. Please try again later.')
    } else if (error.response?.status >= 500) {
      // Server error
      toast.error('Server error. Please try again later.')
    }
    
    return Promise.reject(error)
  }
)

// Auth API
export const authAPI = {
  login: (credentials) => {
    const portal = credentials?.portal;
    const config = portal ? { headers: { 'X-Login-Portal': portal } } : {};
    return api.post('/auth/login', credentials, config);
  },
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
  updateProfile: (data) => api.put('/auth/profile', data),
  updateProfileLocation: (data) => api.patch('/v1/profile/location', data),
  forgotPassword: (email, role) =>
    api.post('/auth/forgot-password', { email, role }, { suppressGlobalErrorToast: true }),
  resetPassword: (token, password, role) =>
    api.post('/auth/reset-password', { resetToken: token, newPassword: password, role }, { suppressGlobalErrorToast: true }),
  changePassword: (currentPassword, newPassword) => 
    api.post('/auth/change-password', { currentPassword, newPassword }),
  setPassword: (newPassword) => api.put('/auth/set-password', { newPassword }),
  validateToken: (token) => api.post('/auth/validate', { token }),
}

// Wells API
export const wellsAPI = {
  getWells: (params = {}) => api.get('/wells', { params }),
  getWell: (id) => api.get(`/wells/${id}`),
  createWell: (data) => api.post('/wells', data),
  updateWell: (id, data) => api.put(`/wells/${id}`, data),
  approveWell: (id, remarks) => api.put(`/wells/${id}/approve`, { remarks: remarks || '' }),
  rejectWell: (id, remarks) => api.put(`/wells/${id}/reject`, { remarks: remarks || '' }),
  getStudentWells: (studentId, params = {}) => api.get(`/wells/student/${studentId}`, { params }),
  getMentorWells: (mentorId, params = {}) => api.get(`/wells/mentor/${mentorId}`, { params }),
  getPendingWells: (mentorId, params = {}) => api.get(`/wells/mentor/${mentorId}/pending`, { params }),
  getWorkflowStats: (mentorId) => api.get(`/wells/mentor/${mentorId}/workflow-stats`),
  searchWells: (params = {}) => api.get('/wells/search', { params }),
  getWellsInArea: (params = {}) => api.get('/wells/area', { params }),
  getWellStatistics: (params = {}) => api.get('/wells/statistics', { params }),
  bulkApprove: (wellIds, remarks) => api.post('/wells/bulk-approve', { wellIds, remarks }),
  getAIAnalysis: (id) => api.get(`/wells/${id}/ai-analysis`),
  retryAIAnalysis: (id) => api.post(`/wells/${id}/ai-analysis/retry`),
  // Upload images and run AI depth/water-level estimation
  analyzeImages: (formData) => api.post('/wells/analyze-images', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 220000,
  }),
}

// Dashboard API
export const dashboardAPI = {
  getStudentDashboard: (studentId) => api.get('/dashboard/student', { params: { studentId } }),
  getMentorDashboard: (mentorId) => api.get('/dashboard/mentor', { params: { mentorId } }),
  getAdminAnalytics: (params = {}) => api.get('/dashboard/admin', { params }),
  getGeographicDistribution: () => api.get('/dashboard/geographic'),
  getWellTypeDistribution: () => api.get('/dashboard/well-types'),
  getFinancialSummary: () => api.get('/dashboard/financial'),
  getTimelineData: () => api.get('/dashboard/timeline'),
  getPerformanceMetrics: () => api.get('/dashboard/performance'),
  exportData: (params = {}) => api.get('/dashboard/export', { params }),
  getSystemHealth: () => api.get('/dashboard/health'),
}

// Honorarium API
export const honorariumAPI = {
  getSummary: () => api.get('/honorarium/summary'),
  getUserSummary: (userId) => api.get(`/honorarium/user/${userId}`),
  getInstitutionReport: (institutionId) => api.get(`/honorarium/institution/${institutionId}`),
  getSystemStats: () => api.get('/honorarium/system-stats'),
  processPending: () => api.post('/honorarium/process-pending'),
  processSelected: (payload) => api.post('/honorarium/process-selected', payload),
  exportData: (params = {}) => api.get('/honorarium/export', { params }),
}

// Create separate axios instance for media uploads with longer timeout
const mediaApi = axios.create({
  baseURL: resolveApiBaseUrl(),
  timeout: 120000, // 120 seconds for media uploads - allows time for backend processing
  // Note: Don't set Content-Type for FormData - let axios set it with proper boundary
  headers: {
  },
})

// Apply interceptors to media API
mediaApi.interceptors.request.use(
  (config) => {
    const token = getStoredAuthToken()
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

// Response interceptor for media API
mediaApi.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 413) {
      toast.error('File is too large. Please use smaller image files.')
    } else if (error.response?.status === 415) {
      toast.error('Invalid file type. Use JPG/PNG/HEIC image formats only.')
    }
    return Promise.reject(error)
  }
)

// Media API
// All media goes to ONE endpoint: POST /api/media/upload
// Field: 'images' (multiple)
export const mediaAPI = {
  uploadMedia: (formData) => mediaApi.post('/media/upload', formData),
  getMedia: (fileId) => api.get(`/media/${fileId}`),

  deleteMedia: (fileId) => api.delete(`/media/${fileId}`),
  getMediaMetadata: (fileId) => api.get(`/media/${fileId}/metadata`),
  getProviderInfo: () => api.get('/media/provider-info'),
  getHealthCheck: () => api.get('/media/health'),
}

// Geocoding API
export const geocodingAPI = {
  reverseGeocode: (latitude, longitude) => 
    api.get('/geocoding/reverse', { params: { latitude, longitude } }),
  forwardGeocode: (address, state, district) => 
    api.get('/geocoding/forward', { params: { address, state, district } }),
  getBoundaries: (latitude, longitude) => 
    api.get('/geocoding/boundaries', { params: { latitude, longitude } }),
  getNearbyPlaces: (latitude, longitude, radius = 1000) => 
    api.get('/geocoding/nearby', { params: { latitude, longitude, radius } }),
  batchGeocode: (addresses) => api.post('/geocoding/batch', { addresses }),
  validateCoordinates: (latitude, longitude) => 
    api.post('/geocoding/validate', { latitude, longitude }),
}

// Users API (for admin)
export const usersAPI = {
  getUsers: (params = {}) => api.get('/users', { params }),
  getUser: (id) => api.get(`/users/${id}`),
  createUser: (data) => api.post('/users', data),
  updateUser: (id, data) => api.put(`/users/${id}`, data),
  deleteUser: (id, payload = {}) => api.delete(`/users/${id}`, { data: payload }),
  activateUser: (id) => api.put(`/users/${id}/activate`),
  deactivateUser: (id) => api.put(`/users/${id}/deactivate`),
}

// Create separate axios instance for admin operations with longer timeout
const adminApi = axios.create({
  baseURL: resolveApiBaseUrl(),
  timeout: 120000, // 120 seconds for admin operations (Excel processing, bulk actions)
  headers: {}
})

// Apply same interceptors to admin API
adminApi.interceptors.request.use(
  (config) => {
    console.log(`[ADMIN API] ${config.method.toUpperCase()} ${config.url}`)
    const token = getStoredAuthToken()
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

adminApi.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      console.log('[ADMIN API] 401 Unauthorized')
    } else if (error.code === 'ECONNABORTED') {
      console.error('[ADMIN API] Request timeout')
      toast.error('Request timed out. Server may be processing. Please try again.')
    }
    return Promise.reject(error)
  }
)

// Admin API
// Routes: POST /admin/teachers/upload, POST /admin/assignments/create-bunches
//         GET /admin/institutions, GET /admin/audit-logs
export const adminAPI = {
  // Upload Excel file to create teacher accounts (120s timeout = plenty of time)
  uploadTeachersExcel: (formData) => (adminApi.post('/admin/teachers/upload', formData)),
  // Onboard selected teachers from uploaded preview rows
  onboardSelectedTeachers: (teachers) => adminApi.post('/admin/teachers/onboard', { teachers }),
  // Reset passwords for selected mentors and resend credentials emails
  resetMentorPasswords: (mentorIds) => adminApi.post('/admin/teachers/reset-passwords', { mentorIds }),
  // Create random mentor-student bunches for an institution
  createBunches: (institutionId) =>
    adminApi.post('/admin/assignments/create-bunches', { institutionId }),
  // Get active mentors from same institution for a student
  getMatchedMentorsForStudent: (studentId) =>
    adminApi.get(`/admin/assignments/student/${studentId}/matched-mentors`),
  // Get active mentors for selected students
  getMatchedMentorsForStudents: (studentIds) =>
    adminApi.post('/admin/assignments/students/matched-mentors', { studentIds }),
  getMatchedStudentsForMentor: (mentorId) =>
    adminApi.get(`/admin/assignments/mentor/${mentorId}/matched-students`),
  // Manually assign/reassign student to selected mentor
  assignStudentToMentor: (studentId, mentorId) =>
    adminApi.post(`/admin/assignments/student/${studentId}/assign`, { mentorId }),
  unassignStudent: (studentId) =>
    adminApi.delete(`/admin/assignments/student/${studentId}/unassign`),
  // Remove assigned student from mentor without deleting student account
  unassignStudentFromMentor: (mentorId, studentId) =>
    adminApi.delete(`/admin/assignments/mentor/${mentorId}/student/${studentId}`),
  // Manually assign/reassign selected students to mentors
  assignStudentsToMentorsBulk: (assignments) =>
    adminApi.post('/admin/assignments/students/assign-bulk', { assignments }),
  // Get all institutions with stats
  getInstitutions: (params = {}) => adminApi.get('/admin/institutions', { params }),
  // Get audit logs
  getAuditLogs: (params = {}) => adminApi.get('/admin/audit-logs', { params }),
  // Get all mentors from users collection (uses adminApi for reliable auth + 120s timeout)
  getMentors: (params = {}) => adminApi.get('/admin/mentors', { params }),
  // Get all students from users collection (fast, no populate)
  getStudents: (params = {}) => adminApi.get('/admin/students', { params }),
  // Get National Internship Portal students where pinwell_status = 1
  getPinwellStudents: (params = {}) => adminApi.get('/admin/pinwell-students', { params }),
  // Get National Internship Portal mentors where pinwell_status = 1
  getPinwellMentors: (params = {}) => adminApi.get('/admin/pinwell-mentors', { params }),
  // Invite selected PinWell portal users and create local accounts
  invitePinwellUsers: (role, users) => adminApi.post('/admin/pinwell-invitations', { role, users }),
  // Get students assigned to a specific mentor
  getMentorStudents: (mentorId) => adminApi.get(`/admin/mentor/${mentorId}/students`),
  // Admin approve or reject a well
  updateWellStatus: (id, status, remarks = '') => adminApi.put(`/admin/wells/${id}/status`, { status, remarks }),
  // Admin edit well details
  updateWell: (id, data) => adminApi.put(`/admin/wells/${id}`, data),
  // Export wells as Excel (returns blob)
  exportWells: (params = {}) => adminApi.get('/admin/wells/export', { params, responseType: 'blob' }),
  getFinalReport: (params = {}) => adminApi.get('/admin/final-report', { params }),
  exportFinalReport: (params = {}) => adminApi.get('/admin/final-report/export', { params, responseType: 'blob' }),
  getFinalReportMentorDetails: (params = {}) => adminApi.get('/admin/final-report/mentor-details', { params }),
  // Update mentor details
  updateMentor: (id, data) => adminApi.put(`/admin/teachers/${id}`, data),
  // Update student details
  updateStudent: (id, data) => adminApi.put(`/admin/students/${id}`, data),
  disableStudent: (id, reason = '') => adminApi.put(`/admin/students/${id}/disable`, { reason }),
  enableStudent: (id) => adminApi.put(`/admin/students/${id}/enable`),
  // Get students with their wells grouped
  getStudentsWithWells: (params = {}) => adminApi.get('/admin/students-with-wells', { params }),
  getActiveStudentsSubmissionProgress: (params = {}) => adminApi.get('/admin/students/submission-progress', { params }),
  getDataIntegrityReport: () => adminApi.get('/admin/data-integrity'),
  syncStudentAicteProfile: (studentId) => adminApi.post(`/admin/students/${studentId}/sync-aicte-profile`),
  syncStudentsAicteProfileBulk: (studentIds) => adminApi.post('/admin/students/sync-aicte-profile-bulk', { studentIds }),
}

// Bank Details API
export const bankDetailsAPI = {
  // Student: Submit/Update bank details
  submitBankDetails: (formData) => mediaApi.post('/bank-details', formData),
  // Mentor: Submit/Update bank details
  submitMentorBankDetails: (formData) => mediaApi.post('/bank-details/mentor', formData),
  // Student/Mentor: Get own bank details
  getBankDetails: () => api.get('/bank-details'),
  // Admin: Get all students bank details
  getAllBankDetails: (params = {}) => adminApi.get('/bank-details/admin/all', { params }),
  // Admin: Get all mentors bank details
  getAllMentorBankDetails: (params = {}) => adminApi.get('/bank-details/admin/mentors', { params }),
  // Admin: Verify bank details
  verifyBankDetails: (userId, isVerified) => adminApi.put(`/bank-details/admin/${userId}/verify`, { isVerified }),
  // Admin: Export student bank details to Excel
  exportBankDetails: (params = {}) => adminApi.get('/bank-details/admin/export', { params, responseType: 'blob' }),
  // Admin: Export mentor bank details to Excel
  exportMentorBankDetails: (params = {}) => adminApi.get('/bank-details/admin/mentors/export', { params, responseType: 'blob' }),
}

// Utility functions
export const downloadFile = async (url, filename) => {
  try {
    const response = await api.get(url, { responseType: 'blob' })
    const blob = new Blob([response.data])
    const downloadUrl = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(downloadUrl)
  } catch (error) {
    toast.error('Failed to download file')
    throw error
  }
}

export const uploadFile = async (file, onProgress) => {
  const formData = new FormData()
  formData.append('file', file)
  
  return api.post('/media/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (progressEvent) => {
      if (onProgress) {
        const percentCompleted = Math.round(
          (progressEvent.loaded * 100) / progressEvent.total
        )
        onProgress(percentCompleted)
      }
    },
  })
}

export default api

// Public API - no auth required
export const publicAPI = {
  getStateStats: () => api.get('/public/state-stats'),
}
