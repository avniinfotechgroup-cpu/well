import axios from 'axios'
import * as SecureStore from 'expo-secure-store'
import Constants from 'expo-constants'
import Toast from 'react-native-toast-message'
import { Platform } from 'react-native'

let sessionAuthToken = null

export const setSessionAuthToken = (token) => {
  sessionAuthToken = token ? String(token) : null
}

export const getPersistedAuthToken = async () => SecureStore.getItemAsync('authToken')

export const getAuthToken = async () => sessionAuthToken || getPersistedAuthToken()

export const persistAuthToken = async (token, rememberMe = false) => {
  const tokenString = typeof token === 'string' ? token : String(token)
  sessionAuthToken = tokenString

  if (rememberMe) {
    await SecureStore.setItemAsync('authToken', tokenString)
  } else {
    await SecureStore.deleteItemAsync('authToken').catch(() => {})
  }

  return tokenString
}

export const clearAuthToken = async () => {
  sessionAuthToken = null
  await SecureStore.deleteItemAsync('authToken').catch(() => {})
}

// ─── API Configuration ───────────────────────────────────────────────────────
// Backend URL is read from .env -> EXPO_PUBLIC_API_URL.
const FALLBACK_API_URL = 'http://localhost:5000/api'

const extractHostFromUrl = (value) => {
  const text = String(value || '').trim()
  if (!text) return ''

  try {
    const normalized = text.includes('://') ? text : `http://${text}`
    return new URL(normalized).hostname || ''
  } catch {
    return text.replace(/:\d+.*$/, '')
  }
}

const resolveLocalDeviceApiUrl = (apiUrl) => {
  const currentUrl = String(apiUrl || '').trim()
  if (!currentUrl) return currentUrl

  const isLocalhostUrl = /(^|\/)localhost(?::\d+)?(\/|$)/i.test(currentUrl)
    || /(^|\/)127\.0\.0\.1(?::\d+)?(\/|$)/i.test(currentUrl)

  if (!isLocalhostUrl || Platform.OS === 'web') {
    return currentUrl
  }

  const expoHost = extractHostFromUrl(
    Constants.expoConfig?.hostUri
    || Constants.manifest?.debuggerHost
    || Constants.expoGoConfig?.debuggerHost
  )

  if (!expoHost) return currentUrl

  return currentUrl
    .replace(/https?:\/\/localhost(?::\d+)?/i, `http://${expoHost}:5000`)
    .replace(/https?:\/\/127\.0\.0\.1(?::\d+)?/i, `http://${expoHost}:5000`)
}

const resolveApiBaseUrl = () => {
  const resolved = (
    process.env.EXPO_PUBLIC_API_URL ||
    Constants.expoConfig?.extra?.apiUrl ||
    FALLBACK_API_URL
  ).trim()

  return resolveLocalDeviceApiUrl(resolved)
}

export const API_BASE_URL = resolveApiBaseUrl()
export const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '')

// Create axios instance
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Create a separate instance with longer timeout for media operations
const mediaApi = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000,
})

// Create a separate instance with longer timeout for admin operations
const adminApi = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000,
})

// ─── Token injection helper ───────────────────────────────────────────────────
const attachToken = async (config) => {
  try {
    const token = await getAuthToken()
    if (token) config.headers.Authorization = `Bearer ${token}`
  } catch (e) {
    console.error('Token read error:', e)
  }
  return config
}

// ─── Error handling helper ────────────────────────────────────────────────────
const handleResponseError = async (error) => {
  console.log('❌ API Error:', {
    url: error.config?.url,
    status: error.response?.status,
    message: error.response?.data?.message,
  })

  if (error.response?.status === 401) {
    await clearAuthToken()
    Toast.show({ type: 'error', text1: 'Session Expired', text2: 'Please login again' })
  } else if (error.response?.status === 403) {
    Toast.show({ type: 'error', text1: 'Access Denied', text2: 'You do not have permission' })
  } else if (error.response?.status === 429) {
    Toast.show({ type: 'error', text1: 'Too Many Requests', text2: 'Please try again later' })
  } else if (error.response?.status >= 500) {
    const url = String(error.config?.url || '')
    if (!url.includes('/wells/analyze-images')) {
      Toast.show({ type: 'error', text1: 'Server Error', text2: 'Please try again later' })
    }
  } else if (!error.response) {
    Toast.show({ type: 'error', text1: 'Network Error', text2: `Cannot reach ${API_BASE_URL}` })
  }

  return Promise.reject(error)
}

// Apply interceptors to all instances
for (const instance of [api, mediaApi, adminApi]) {
  instance.interceptors.request.use(attachToken, (e) => Promise.reject(e))
  instance.interceptors.response.use((res) => res, handleResponseError)
}

// ─── Auth API ─────────────────────────────────────────────────────────────────
export const authAPI = {
  login: (credentials) => api.post('/auth/login', credentials),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
  forgotPassword: (email, role) =>
    api.post('/auth/forgot-password', role ? { email, role } : { email }),
  resetPassword: (token, password, role) =>
    api.post('/auth/reset-password', role ? { resetToken: token, newPassword: password, role } : { resetToken: token, newPassword: password }),
  changePassword: (currentPassword, newPassword) =>
    api.post('/auth/change-password', { currentPassword, newPassword }),
  setPassword: (newPassword) => api.put('/auth/set-password', { newPassword }),
  validateToken: (token) => api.post('/auth/validate', { token }),
}

// ─── Wells API ────────────────────────────────────────────────────────────────
export const wellsAPI = {
  getWells: (params = {}) => api.get('/wells', { params }),
  getWell: (id) => api.get(`/wells/${id}`),
  searchWells: (params = {}) => api.get('/wells/search', { params }),
  createWell: (data) => api.post('/wells', data),
  updateWell: (id, data) => api.put(`/wells/${id}`, data),
  approveWell: (id, remarks) => api.put(`/wells/${id}/approve`, { remarks: remarks || '' }),
  rejectWell: (id, remarks) => api.put(`/wells/${id}/reject`, { remarks: remarks || '' }),
  getStudentWells: (studentId, params = {}) => api.get(`/wells/student/${studentId}`, { params }),
  getMentorWells: (mentorId, params = {}) => api.get(`/wells/mentor/${mentorId}`, { params }),
  getPendingWells: (mentorId, params = {}) =>
    api.get(`/wells/mentor/${mentorId}/pending`, { params }),
  getWorkflowStats: (mentorId) => api.get(`/wells/mentor/${mentorId}/workflow-stats`),
  searchWells: (params = {}) => api.get('/wells/search', { params }),
  getWellStatistics: (params = {}) => api.get('/wells/statistics', { params }),
  bulkApprove: (wellIds, remarks) => api.post('/wells/bulk-approve', { wellIds, remarks }),
  getAIAnalysis: (id) => api.get(`/wells/${id}/ai-analysis`),
  retryAIAnalysis: (id) => api.post(`/wells/${id}/ai-analysis/retry`),
  // Upload 1-3 images → AI depth/water-level estimation → returns auto-fill values + saved image URLs
  analyzeImages: (formData) =>
    mediaApi.post('/wells/analyze-images', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 220000,
    }),
}

// ─── Dashboard API ────────────────────────────────────────────────────────────
export const dashboardAPI = {
  getStudentDashboard: (studentId) =>
    api.get('/dashboard/student', { params: studentId ? { studentId } : {} }),
  getMentorDashboard: (mentorId) =>
    api.get('/dashboard/mentor', { params: mentorId ? { mentorId } : {} }),
  getAdminAnalytics: (params = {}) => api.get('/dashboard/admin', { params }),
  getGeographicDistribution: () => api.get('/dashboard/geographic'),
  getWellTypeDistribution: () => api.get('/dashboard/well-types'),
  getFinancialSummary: () => api.get('/dashboard/financial'),
  getTimelineData: () => api.get('/dashboard/timeline'),
  getPerformanceMetrics: () => api.get('/dashboard/performance'),
  getSystemHealth: () => api.get('/dashboard/health'),
}

// ─── Honorarium API ───────────────────────────────────────────────────────────
export const honorariumAPI = {
  getSummary: () => api.get('/honorarium/summary'),
  getUserSummary: (userId) => api.get(`/honorarium/user/${userId}`),
  getInstitutionReport: (institutionId) =>
    api.get(`/honorarium/institution/${institutionId}`),
  getSystemStats: () => api.get('/honorarium/system-stats'),
  processPending: () => api.post('/honorarium/process-pending'),
  exportData: (params = {}) => api.get('/honorarium/export', { params }),
}

// ─── Media API ────────────────────────────────────────────────────────────────
export const mediaAPI = {
  uploadMedia: (formData) =>
    mediaApi.post('/media/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  getMedia: (fileId) => api.get(`/media/${fileId}`),

  deleteMedia: (fileId) => api.delete(`/media/${fileId}`),
}

// ─── Geocoding API ────────────────────────────────────────────────────────────
export const geocodingAPI = {
  reverseGeocode: (latitude, longitude) =>
    api.get('/geocoding/reverse', { params: { latitude, longitude } }),
  forwardGeocode: (address, state, district) =>
    api.get('/geocoding/forward', { params: { address, state, district } }),
  getBoundaries: (latitude, longitude) =>
    api.get('/geocoding/boundaries', { params: { latitude, longitude } }),
  getNearbyPlaces: (latitude, longitude, radius = 1000) =>
    api.get('/geocoding/nearby', { params: { latitude, longitude, radius } }),
  validateCoordinates: (latitude, longitude) =>
    api.post('/geocoding/validate', { latitude, longitude }),
}

// ─── Users API (Admin) ────────────────────────────────────────────────────────
export const usersAPI = {
  getUsers: (params = {}) => api.get('/users', { params }),
  getUser: (id) => api.get(`/users/${id}`),
  createUser: (data) => api.post('/users', data),
  updateUser: (id, data) => api.put(`/users/${id}`, data),
  deleteUser: (id, payload = {}) => api.delete(`/users/${id}`, { data: payload }),
  activateUser: (id) => api.put(`/users/${id}/activate`),
  deactivateUser: (id) => api.put(`/users/${id}/deactivate`),
}

const toQueryString = (params = {}) => {
  const entries = Object.entries(params).filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
  if (entries.length === 0) return ''
  return entries
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&')
}

// ─── Admin API ────────────────────────────────────────────────────────────────
export const adminAPI = {
  previewTeachersExcel: (formData) =>
    adminApi.post('/admin/teachers/preview', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  uploadTeachersExcel: (formData) =>
    adminApi.post('/admin/teachers/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  onboardSelectedTeachers: (teachers) =>
    adminApi.post('/admin/teachers/onboard', { teachers }),
  resetMentorPasswords: (mentorIds) =>
    adminApi.post('/admin/teachers/reset-passwords', { mentorIds }),
  getTeachersTemplateUrl: () => `${API_BASE_URL}/admin/teachers/template`,
  createBunches: (institutionId) =>
    adminApi.post('/admin/assignments/create-bunches', { institutionId }),
  getMatchedMentorsForStudent: (studentId) =>
    adminApi.get(`/admin/assignments/student/${studentId}/matched-mentors`),
  getMatchedMentorsForStudents: (studentIds) =>
    adminApi.post('/admin/assignments/students/matched-mentors', { studentIds }),
  assignStudentToMentor: (studentId, mentorId) =>
    adminApi.post(`/admin/assignments/student/${studentId}/assign`, { mentorId }),
  unassignStudent: (studentId) =>
    adminApi.delete(`/admin/assignments/student/${studentId}/unassign`),
  assignStudentsToMentorsBulk: (assignments) =>
    adminApi.post('/admin/assignments/students/assign-bulk', { assignments }),
  getInstitutions: (params = {}) => adminApi.get('/admin/institutions', { params }),
  getAuditLogs: (params = {}) => adminApi.get('/admin/audit-logs', { params }),
  getMentors: (params = {}) => adminApi.get('/admin/mentors', { params }),
  getStudents: (params = {}) => adminApi.get('/admin/students', { params }),
  // Get students assigned to a specific mentor
  getMentorStudents: (mentorId) => adminApi.get(`/admin/mentor/${mentorId}/students`),
  // Admin approve or reject a well
  updateWellStatus: (id, status, remarks = '') =>
    adminApi.put(`/admin/wells/${id}/status`, { status, remarks }),
  // Admin edit well details
  updateWell: (id, data) => adminApi.put(`/admin/wells/${id}`, data),
  // Build direct URL for authenticated Excel export downloads
  getWellsExportUrl: (params = {}) => {
    const query = toQueryString(params)
    return `${API_BASE_URL}/admin/wells/export${query ? `?${query}` : ''}`
  },
  // Update mentor details
  updateMentor: (id, data) => adminApi.put(`/admin/teachers/${id}`, data),
  // Enable/disable student account from admin management.
  disableStudent: (id, reason = '') => adminApi.put(`/admin/students/${id}/disable`, { reason }),
  enableStudent: (id) => adminApi.put(`/admin/students/${id}/enable`),
  updateStudent: (id, data) => adminApi.put(`/admin/students/${id}`, data),
  // Get students with their wells grouped
  getStudentsWithWells: (params = {}) => adminApi.get('/admin/students-with-wells', { params }),
}

// ─── Bank Details API ────────────────────────────────────────────────────────
export const bankDetailsAPI = {
  // Student/Mentor: fetch own bank details
  getBankDetails: () => api.get('/bank-details'),

  // Student: submit/update own bank details
  submitBankDetails: (formData) =>
    mediaApi.post('/bank-details', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  // Mentor: submit/update own bank details
  submitMentorBankDetails: (formData) =>
    mediaApi.post('/bank-details/mentor', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  // Admin/Superadmin: list all student bank details
  getAllBankDetails: (params = {}) => adminApi.get('/bank-details/admin/all', { params }),

  // Admin/Superadmin: list all mentor bank details
  getAllMentorBankDetails: (params = {}) => adminApi.get('/bank-details/admin/mentors', { params }),

  // Admin/Superadmin: verify a user's bank details
  verifyBankDetails: (userId, payload = {}) =>
    adminApi.put(`/bank-details/admin/${userId}/verify`, payload),
}

// ─── Notifications API ────────────────────────────────────────────────────────
export const notificationsAPI = {
  getNotifications: (params = {}) => api.get('/notifications', { params }),
  getUnreadCount: () => api.get('/notifications/unread-count'),
  markAsRead: (id) => api.put(`/notifications/${id}/read`),
  markAllAsRead: () => api.put('/notifications/mark-all-read'),
  deleteNotification: (id) => api.delete(`/notifications/${id}`),
}

export default api
