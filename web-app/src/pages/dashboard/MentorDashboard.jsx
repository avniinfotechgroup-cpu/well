import { useState, useEffect } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useAPI } from '../../hooks/useAPI'
import { dashboardAPI, wellsAPI } from '../../services/api'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import {
  Users, Clock, CheckCircle,
  AlertCircle, DollarSign, IndianRupee, TrendingUp, RefreshCw, BarChart3,
  Mail, Phone, UserX, GraduationCap, X, MapPin, Camera, Calendar, Eye as EyeIcon, CreditCard
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import toast from 'react-hot-toast'
import { resolveMediaUrl } from '../../utils/mediaUrl'

const RISK_LABELS = {
  'Pollution Nearby': 'Pollution Nearby',
  'Encroachment Nearby': 'Encroachment Nearby',
  'Industrial Activity Nearby': 'Industrial Activity Nearby',
  'Waste Dump Around': 'Waste Dump Around',
  pollution: 'Pollution Nearby',
  encroachment: 'Encroachment Nearby',
  industrial: 'Industrial Activity Nearby',
  waste: 'Waste Dump Around',
}

function StudentWellsModal({ student, onClose }) {
  const [wells, setWells] = useState([])
  const [loading, setLoading] = useState(true)
  const { execute } = useAPI()

  useEffect(() => {
    loadStudentWells()
  }, [student.id])

  const loadStudentWells = async () => {
    setLoading(true)
    try {
      const result = await execute(() => wellsAPI.getStudentWells(student.id, {
        limit: 100
      }))
      if (result.success) {
        setWells(result.data.data || [])
      }
    } catch (error) {
      toast.error('Failed to load wells')
    } finally {
      setLoading(false)
    }
  }

  const getStatusColor = (status) => {
    switch (status) {
      case 'approved': return 'bg-green-50 text-green-700 border-green-200'
      case 'rejected': return 'bg-red-50 text-red-700 border-red-200'
      default: return 'bg-yellow-50 text-yellow-700 border-yellow-200'
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] overflow-hidden" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b bg-gradient-to-r from-blue-50 to-indigo-50">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 font-bold text-lg">
              {student.name?.charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">{student.name}'s Wells</h2>
              <p className="text-sm text-gray-600">{student.email}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[calc(90vh-120px)]">
          {loading ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
            </div>
          ) : wells.length === 0 ? (
            <div className="text-center py-12">
              <MapPin className="mx-auto h-12 w-12 text-gray-300 mb-3" />
              <h3 className="text-lg font-semibold text-gray-700">No wells submitted yet</h3>
              <p className="text-sm text-gray-500 mt-1">This student hasn't uploaded any wells</p>
            </div>
          ) : (
            <div className="space-y-4">
              {wells.map((well, idx) => {
                const status = well.mentorApprovalStatus || 'pending'
                return (
                  <div key={well._id} className="bg-white rounded-lg border border-gray-200 p-4 hover:shadow-md transition-shadow">
                    <div className="flex gap-4">
                      {/* Thumbnail */}
                      {well.images?.[0] ? (
                        <img
                          src={resolveMediaUrl(well.images[0])}
                          alt="Well"
                          className="w-20 h-20 object-cover rounded-lg border flex-shrink-0"
                          onError={(e) => { e.target.style.display = 'none' }}
                        />
                      ) : (
                        <div className="w-20 h-20 bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg flex items-center justify-center border border-blue-200 flex-shrink-0">
                          <MapPin className="h-8 w-8 text-blue-500" />
                        </div>
                      )}

                      {/* Well Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div>
                            <h4 className="font-semibold text-gray-900 text-base">
                              Well #{idx + 1}
                            </h4>
                            <p className="text-sm text-gray-600 mt-0.5">
                              <MapPin className="inline h-3.5 w-3.5 mr-1" />
                              {well.address || 'Location not specified'}
                            </p>
                          </div>
                          <span className={`px-3 py-1 rounded-full text-xs font-semibold capitalize border ${getStatusColor(status)}`}>
                            {status}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-sm mb-3">
                          <div className="bg-gray-50 px-3 py-2 rounded-lg">
                            <p className="text-xs text-gray-500">Type</p>
                            <p className="font-medium text-gray-900 capitalize">{well.wellType || '�'}</p>
                          </div>
                          <div className="bg-gray-50 px-3 py-2 rounded-lg">
                            <p className="text-xs text-gray-500">Depth / Water Level</p>
                            <p className="font-medium text-gray-900">{well.depth || '�'}m / {well.waterLevel || '�'}m</p>
                          </div>
                        </div>

                        {/* Risk Indicators */}
                        {well.riskIndicators && well.riskIndicators.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mb-3">
                            {well.riskIndicators.slice(0, 3).map((risk, riskIdx) => (
                              <span key={riskIdx} className="px-2 py-0.5 rounded text-xs bg-red-100 text-red-700 font-medium">
                                {RISK_LABELS[risk] || risk}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Metadata */}
                        <div className="flex flex-wrap gap-3 text-xs text-gray-500">
                          <span className="flex items-center gap-1">
                            <Camera className="h-3.5 w-3.5" />
                            {well.images?.length || 0} images
                          </span>
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            {new Date(well.createdAt).toLocaleDateString('en-IN')}
                          </span>
                        </div>

                        {/* View Details Button */}
                        <div className="mt-3">
                          <Link to={`/wells/${well._id}`} onClick={onClose}>
                            <Button size="sm" variant="outline" className="w-full sm:w-auto">
                              <EyeIcon className="h-3.5 w-3.5 mr-1.5" />
                              View Full Details
                            </Button>
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-between items-center p-4 border-t bg-gray-50">
          <p className="text-sm text-gray-600">
            Total: <span className="font-semibold">{wells.length}</span> wells
          </p>
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  )
}

function SkeletonCard() {
  return (
    <div className="bg-white rounded-lg shadow p-5 animate-pulse">
      <div className="flex items-center">
        <div className="h-12 w-12 bg-gray-200 rounded-md" />
        <div className="ml-5 flex-1 space-y-2">
          <div className="h-3 bg-gray-200 rounded w-3/4" />
          <div className="h-5 bg-gray-200 rounded w-1/2" />
        </div>
      </div>
      <div className="mt-3 h-3 bg-gray-200 rounded w-2/3" />
    </div>
  )
}

const containerVariants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08 } }
}
const cardVariants = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 260, damping: 22 } }
}

const COLOR_MAP = {
  blue: { bg: 'bg-blue-50', icon: 'text-blue-600' },
  green: { bg: 'bg-green-50', icon: 'text-green-600' },
  yellow: { bg: 'bg-yellow-50', icon: 'text-yellow-600' },
  purple: { bg: 'bg-purple-50', icon: 'text-purple-600' },
}

export default function MentorDashboard() {
  const { user } = useAuth()
  const [dashboardData, setDashboardData] = useState(null)
  const [selectedStudent, setSelectedStudent] = useState(null)
  const { loading, error, execute } = useAPI()

  useEffect(() => { loadDashboard() }, [])

  const loadDashboard = async () => {
    const result = await execute(() => dashboardAPI.getMentorDashboard(user._id))
    console.log('?? MentorDashboard - API Response:', result)
    if (result.success) {
      // Fix: Backend returns { success, data: { success, message, data: { dashboard } } }
      const data = result.data?.data?.dashboard || {}
      console.log('?? MentorDashboard - Dashboard data:', data)
      setDashboardData(data)
    } else {
      toast.error('Failed to load dashboard')
    }
  }

  const d = dashboardData
  const stats = {
    totalStudents: Number(d?.students?.total) || 0,
    capacity: Number(d?.students?.capacity) || 10,
    pendingWells: Number(d?.wells?.pending) || 0,
    approvedWells: Number(d?.wells?.approved) || 0,
    totalEarned: Number(d?.honorarium?.totalEarned) || 0,
    batchCount: Number(d?.honorarium?.batchCount) || 0,
    approvalRate: Number(d?.workload?.approvalRate) || 0,
    // BUG FIX: backend returns count (0-9), convert to percent for progress bar
    nextBatchCount: Number(d?.honorarium?.nextBatchProgress) || 0,
    nextBatchPct: Math.min(100, (Number(d?.honorarium?.nextBatchProgress) || 0) / 10 * 100),
  }

  const statCards = [
    { title: 'Students', value: stats.totalStudents, icon: Users, color: 'blue', sub: `Capacity: ${stats.capacity}` },
    { title: 'Pending Reviews', value: stats.pendingWells, icon: Clock, color: 'yellow', sub: 'Awaiting your action' },
    { title: 'Completed Reviews', value: stats.approvedWells, icon: CheckCircle, color: 'green', sub: `${stats.approvalRate.toFixed(0)}% approval rate` },
    { title: 'Earnings', value: `\u20B9${stats.totalEarned.toLocaleString('en-IN')}`, icon: IndianRupee, color: 'purple', sub: `${stats.batchCount} batches` },
  ]

  return (
    <div className="space-y-6">
      {selectedStudent && (
        <StudentWellsModal
          student={selectedStudent}
          onClose={() => setSelectedStudent(null)}
        />
      )}

      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="md:flex md:items-center md:justify-between"
      >
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Mentor Dashboard</h2>
          <p className="mt-1 text-sm text-gray-500">Manage students and review well submissions</p>
        </div>
        <div className="flex gap-2 mt-4 md:mt-0">
          <Link to="/mentor/bank-details">
            <Button variant="outline">
              <CreditCard className="h-4 w-4 mr-2" />
              Bank Details
            </Button>
          </Link>
          <Button variant="outline" onClick={loadDashboard} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Link to="/wells/review">
            <Button>
              <Clock className="mr-2 h-4 w-4" />
              Review Wells {stats.pendingWells > 0 && `(${stats.pendingWells})`}
            </Button>
          </Link>
        </div>
      </motion.div>

      <AnimatePresence mode="wait">
        {loading && !dashboardData ? (
          <motion.div key="skeleton" className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[...Array(4)].map((_, i) => <SkeletonCard key={i} />)}
          </motion.div>
        ) : (
          <motion.div key="cards" variants={containerVariants} initial="hidden" animate="show"
            className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {statCards.map((card) => {
              const c = COLOR_MAP[card.color]
              return (
                <motion.div key={card.title} variants={cardVariants}>
                  <Card className="overflow-hidden hover:shadow-md transition-shadow">
                    <div className="p-5">
                      <div className="flex items-center">
                        <div className={`p-3 rounded-md ${c.bg} flex-shrink-0`}>
                          <card.icon className={`h-6 w-6 ${c.icon}`} />
                        </div>
                        <div className="ml-4 flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-500 truncate">{card.title}</p>
                          <p className="text-2xl font-bold text-gray-900">{card.value}</p>
                        </div>
                      </div>
                      <p className="mt-3 text-xs text-gray-500">{card.sub}</p>
                    </div>
                  </Card>
                </motion.div>
              )
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {error && !dashboardData && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          className="rounded-md bg-red-50 border border-red-200 p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-500 flex-shrink-0" />
          <span className="text-sm text-red-700">{error}</span>
          <button onClick={loadDashboard} className="ml-auto text-sm font-medium text-red-600 hover:underline">Retry</button>
        </motion.div>
      )}

      {/* -- My Assigned Students -- shown FIRST so mentor sees students immediately */}
      <motion.div variants={cardVariants} initial="hidden" animate="show">
        <Card>
          <div className="p-6">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-primary-600" />
                My Assigned Students
                <span className="ml-2 px-2 py-0.5 bg-blue-100 text-blue-700 text-xs font-bold rounded-full">
                  {(d?.assignedStudents?.length || 0)}
                </span>
              </h3>
            </div>
            {(d?.assignedStudents?.length || 0) === 0 ? (
              <div className="text-center py-8">
                <UserX className="mx-auto h-10 w-10 text-gray-300" />
                <p className="mt-2 text-sm text-gray-500">No students assigned yet</p>
                <p className="text-xs text-gray-400 mt-1">Admin will assign students from your institution</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-100">
                  <thead>
                    <tr className="bg-gray-50">
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">#</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Student</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Email</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Wells</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Progress</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {d.assignedStudents.map((student, idx) => {
                      const wellStat = d.studentDetails?.find(s => String(s.studentId) === String(student.id))
                      const totalWells = wellStat?.totalWells || 0
                      const approvedWells = wellStat?.approvedWells || 0
                      const pct = Math.min(100, (totalWells / 5) * 100)

                      // Traffic light system: Red (1-2), Yellow (3-4), Green (5)
                      const getStatusColors = () => {
                        if (totalWells >= 5) {
                          return {
                            bg: 'bg-green-50',
                            avatarBg: 'bg-green-100',
                            avatarText: 'text-green-700',
                            nameText: 'text-green-900',
                            progressBar: 'bg-green-500',
                            progressText: 'text-green-600 font-semibold',
                            wellsText: 'font-bold text-green-700',
                            showCheck: true
                          }
                        } else if (totalWells >= 3) {
                          return {
                            bg: 'bg-yellow-50',
                            avatarBg: 'bg-yellow-100',
                            avatarText: 'text-yellow-700',
                            nameText: 'text-yellow-900',
                            progressBar: 'bg-yellow-500',
                            progressText: 'text-yellow-600 font-semibold',
                            wellsText: 'font-semibold text-yellow-700',
                            showCheck: false
                          }
                        } else if (totalWells >= 1) {
                          return {
                            bg: 'bg-red-50',
                            avatarBg: 'bg-red-100',
                            avatarText: 'text-red-700',
                            nameText: 'text-red-900',
                            progressBar: 'bg-red-500',
                            progressText: 'text-red-600 font-semibold',
                            wellsText: 'font-semibold text-red-700',
                            showCheck: false
                          }
                        } else {
                          return {
                            bg: '',
                            avatarBg: 'bg-gray-100',
                            avatarText: 'text-gray-700',
                            nameText: 'text-gray-900',
                            progressBar: 'bg-gray-300',
                            progressText: 'text-gray-400',
                            wellsText: 'text-gray-700',
                            showCheck: false
                          }
                        }
                      }

                      const colors = getStatusColors()

                      return (
                        <motion.tr key={student.id || idx}
                          initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: idx * 0.04 }}
                          className={`hover:bg-gray-50 ${colors.bg}`}>
                          <td className="px-4 py-3 text-sm text-gray-500 font-medium">{idx + 1}</td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <div className={`h-8 w-8 rounded-full ${colors.avatarBg} flex items-center justify-center ${colors.avatarText} font-bold text-sm flex-shrink-0`}>
                                {student.name?.charAt(0).toUpperCase()}
                              </div>
                              <span className={`text-sm font-medium ${colors.nameText}`}>{student.name}</span>
                              {colors.showCheck && (
                                <CheckCircle className="h-4 w-4 text-green-600" />
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="flex items-center gap-1.5 text-sm text-gray-500">
                              <Mail className="h-3.5 w-3.5 text-gray-400" />
                              {student.email}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-700">
                            <span className={colors.wellsText}>
                              {totalWells}/5
                            </span>
                            {approvedWells > 0 && (
                              <span className="ml-1 text-xs text-green-600">({approvedWells} approved)</span>
                            )}
                          </td>
                          <td className="px-4 py-3 w-32">
                            <div className="bg-gray-100 rounded-full h-2 overflow-hidden">
                              <div className={`${colors.progressBar} h-2 rounded-full transition-all duration-700`} style={{ width: `${pct}%` }} />
                            </div>
                            <span className={`text-xs ${colors.progressText} mt-0.5 block`}>{pct.toFixed(0)}%</span>
                          </td>
                          <td className="px-4 py-3">
                            <Button
                              size="sm"
                              variant="outline"
                              className="flex items-center gap-1.5"
                              onClick={() => setSelectedStudent(student)}
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                              </svg>
                              View Wells
                            </Button>
                          </td>
                        </motion.tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Card>
      </motion.div>

      <motion.div variants={containerVariants} initial="hidden" animate="show"
        className="grid grid-cols-1 gap-6">
        <motion.div variants={cardVariants}>
          <Card>
            <div className="p-6">
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-lg font-semibold text-gray-900">Pending Reviews</h3>
                <Link to="/wells/review"><Button variant="outline" size="sm">View all</Button></Link>
              </div>
              {(d?.pendingWells?.length || 0) === 0 ? (
                <div className="text-center py-8">
                  <CheckCircle className="mx-auto h-10 w-10 text-green-300" />
                  <p className="mt-2 text-sm text-gray-500">No pending reviews!</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {d.pendingWells.slice(0, 5).map((well, idx) => (
                    <motion.div key={well._id || idx}
                      initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.07 }}
                      className="flex items-center justify-between p-3 bg-yellow-50 rounded-lg border border-yellow-100">
                      <div className="flex items-center gap-3 min-w-0">
                        {well.images?.[0] && resolveMediaUrl(well.images[0]) ? (
                          <img
                            src={resolveMediaUrl(well.images[0])}
                            alt="well"
                            className="h-10 w-10 rounded-md object-cover flex-shrink-0 border border-yellow-200"
                            onError={(e) => { e.target.style.display = 'none' }}
                          />
                        ) : (
                          <Clock className="h-4 w-4 text-yellow-600 flex-shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">{well.address || 'Unknown'}</p>
                          <p className="text-xs text-gray-500">{well.studentId?.name || 'Student'}</p>
                        </div>
                      </div>
                      <Link to={`/wells/${well._id}/review`}>
                        <Button size="sm" variant="outline" className="ml-2">Review</Button>
                      </Link>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </motion.div>
      </motion.div>

      {(d?.studentDetails?.length || 0) > 0 && (
        <motion.div variants={cardVariants} initial="hidden" animate="show">
          <Card>
            <div className="p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-5 flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-primary-600" />
                Student Progress
              </h3>
              <div className="space-y-4">
                {d.studentDetails.slice(0, 6).map((student, idx) => {
                  const pct = Math.min(100, ((student.totalWells || 0) / 5) * 100)
                  return (
                    <motion.div key={student.studentId || idx}
                      initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                      transition={{ delay: idx * 0.06 }}>
                      <div className="flex justify-between text-sm mb-1">
                        <span className="font-medium text-gray-700">{student.studentName || 'Student'}</span>
                        <span className="text-gray-500">{student.totalWells || 0}/5 &middot; {student.approvedWells || 0} approved</span>
                      </div>
                      <div className="bg-gray-100 rounded-full h-2 overflow-hidden">
                        <motion.div className="bg-primary-500 h-2 rounded-full"
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.7, delay: 0.2 + idx * 0.05 }} />
                      </div>
                    </motion.div>
                  )
                })}
              </div>
            </div>
          </Card>
        </motion.div>
      )}

      {/* Overall Analysis Section */}
      <motion.div variants={cardVariants} initial="hidden" animate="show">
        <Card>
          <div className="p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-5 flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-primary-600" />
              Overall Analysis
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              {/* Completed Reviews */}
              <div className="bg-green-50 rounded-lg p-4 border border-green-200">
                <div className="flex items-center justify-between mb-2">
                  <CheckCircle className="h-8 w-8 text-green-600" />
                  <span className="text-3xl font-bold text-green-700">{stats.approvedWells}</span>
                </div>
                <p className="text-sm font-medium text-green-900">Completed Reviews</p>
                <p className="text-xs text-green-600 mt-1">Ready for admin review</p>
              </div>

              {/* Pending Wells */}
              <div className="bg-yellow-50 rounded-lg p-4 border border-yellow-200">
                <div className="flex items-center justify-between mb-2">
                  <Clock className="h-8 w-8 text-yellow-600" />
                  <span className="text-3xl font-bold text-yellow-700">{stats.pendingWells}</span>
                </div>
                <p className="text-sm font-medium text-yellow-900">Pending Reviews</p>
                <p className="text-xs text-yellow-600 mt-1">Awaiting your action</p>
              </div>

              {/* Rejected Wells */}
              <div className="bg-red-50 rounded-lg p-4 border border-red-200">
                <div className="flex items-center justify-between mb-2">
                  <AlertCircle className="h-8 w-8 text-red-600" />
                  <span className="text-3xl font-bold text-red-700">{d?.wells?.rejected || 0}</span>
                </div>
                <p className="text-sm font-medium text-red-900">Rejected Wells</p>
                <p className="text-xs text-red-600 mt-1">Need resubmission</p>
              </div>
            </div>

            {/* Summary Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 border-t border-gray-200">
              <div>
                <p className="text-xs text-gray-500">Total Reviewed</p>
                <p className="text-xl font-bold text-gray-900">{stats.approvedWells + (d?.wells?.rejected || 0)}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Approval Rate</p>
                <p className="text-xl font-bold text-green-600">{stats.approvalRate.toFixed(0)}%</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Active Students</p>
                <p className="text-xl font-bold text-blue-600">{stats.totalStudents}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Capacity Used</p>
                <p className="text-xl font-bold text-purple-600">{Math.round((stats.totalStudents / stats.capacity) * 100)}%</p>
              </div>
            </div>

            {/* Action Button */}
            <div className="mt-6 flex justify-center">
              <Link to="/wells/review">
                <Button className="w-full md:w-auto">
                  <CheckCircle className="mr-2 h-4 w-4" />
                  View All Wells for Review
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      </motion.div>
    </div>
  )
}
