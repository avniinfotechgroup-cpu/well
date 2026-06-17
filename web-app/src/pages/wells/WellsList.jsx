import { useState, useEffect } from 'react'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useAPI } from '../../hooks/useAPI'
import { wellsAPI, dashboardAPI } from '../../services/api'
import { LoadingSpinner } from '../../components/ui/LoadingSpinner'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { 
  MapPin, 
  Plus, 
  Search, 
  Eye, 
  CheckCircle, 
  XCircle, 
  Clock,
  AlertCircle,
  Download,
  RefreshCw,
  FileText,
  Camera,
  Calendar
} from 'lucide-react'
import { clsx } from 'clsx'

const RISK_LABELS = {
  // New values
  'Pollution Nearby':           'Pollution Nearby',
  'Encroachment Nearby':        'Encroachment Nearby',
  'Industrial Activity Nearby': 'Industrial Activity Nearby',
  'Waste Dump Around':          'Waste Dump Around',
  // Legacy fallbacks for old DB records
  pollution:    'Pollution Nearby',
  encroachment: 'Encroachment Nearby',
  industrial:   'Industrial Activity Nearby',
  waste:        'Waste Dump Around',
}

export default function WellsList() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [wells, setWells] = useState([])
  const [wellStats, setWellStats] = useState({
    total: 0,
    approved: 0,
    pending: 0,
    rejected: 0,
  })
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'all')
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0 })
  const [refreshToken, setRefreshToken] = useState(0)
  const { loading, error, execute } = useAPI()

  // Bump refreshToken when tab regains focus → triggers loadWells + loadAllWellsForCounts
  useEffect(() => {
    const refresh = () => setRefreshToken(t => t + 1)
    const handleVisibility = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('focus', refresh)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  // Load wells with current filters (also re-runs on refreshToken change)
  useEffect(() => {
    loadWells()
  }, [statusFilter, pagination.page, refreshToken])

  // Load count totals (also re-runs on refreshToken change)
  useEffect(() => {
    if (user?._id) {
      loadAllWellsForCounts()
    }
  }, [refreshToken, user?._id, user?.role])

  const loadAllWellsForCounts = async () => {
    const result = await execute(() => {
      if (user.role === 'admin' || user.role === 'superadmin') {
        return dashboardAPI.getAdminAnalytics()
      }

      if (user.role === 'mentor') {
        return dashboardAPI.getMentorDashboard(user._id)
      }

      return dashboardAPI.getStudentDashboard(user._id)
    })

    if (result.success) {
      const payload = result.data?.data || result.data || {}
      const dashboardData = payload.dashboard || payload.analytics || payload
      const counts = dashboardData.wells || dashboardData.progress || {}

      setWellStats({
        total: Number(counts.total) || 0,
        approved: Number(counts.approved) || 0,
        pending: Number(counts.pending) || 0,
        rejected: Number(counts.rejected) || 0,
      })
    }
  }

  const loadWells = async () => {
    const params = {
      page: pagination.page,
      limit: pagination.limit,
      search: searchTerm,
      ...(statusFilter !== 'all' && { status: statusFilter })
    }

    console.log('Loading wells with params:', params)

    const result = await execute(() => wellsAPI.getWells(params))
    if (result.success) {
      setWells(result.data.data || [])
      setPagination(prev => ({
        ...prev,
        total: result.data.pagination?.totalItems || 0
      }))
    }
  }

  const handleSearch = (e) => {
    e.preventDefault()
    setPagination(prev => ({ ...prev, page: 1 }))
    loadWells()
  }

  const handleStatusFilter = (status) => {
    setStatusFilter(status)
    setPagination(prev => ({ ...prev, page: 1 }))
    
    // Update URL params
    if (status === 'all') {
      searchParams.delete('status')
    } else {
      searchParams.set('status', status)
    }
    setSearchParams(searchParams)
  }

  const getStatusIcon = (status) => {
    switch (status) {
      case 'approved': return <CheckCircle className="h-5 w-5" />
      case 'rejected': return <XCircle className="h-5 w-5" />
      case 'pending': return <Clock className="h-5 w-5" />
      default: return <AlertCircle className="h-5 w-5" />
    }
  }

  const getStatusColor = (status) => {
    switch (status) {
      case 'approved': return 'bg-gradient-to-br from-green-50 to-green-100 text-green-700 border-green-200'
      case 'rejected': return 'bg-gradient-to-br from-red-50 to-red-100 text-red-700 border-red-200'
      case 'pending': return 'bg-gradient-to-br from-yellow-50 to-yellow-100 text-yellow-700 border-yellow-200'
      default: return 'bg-gradient-to-br from-gray-50 to-gray-100 text-gray-700 border-gray-200'
    }
  }

  const getStatusBadgeColor = (status) => {
    switch (status) {
      case 'approved': return 'text-green-600 bg-green-50 border border-green-200'
      case 'rejected': return 'text-red-600 bg-red-50 border border-red-200'
      case 'pending': return 'text-yellow-600 bg-yellow-50 border border-yellow-200'
      default: return 'text-gray-600 bg-gray-50 border border-gray-200'
    }
  }

  const getStatBorderColor = (status) => {
    switch (status) {
      case 'approved': return 'border-t-4 border-t-green-500'
      case 'pending': return 'border-t-4 border-t-yellow-500'
      case 'rejected': return 'border-t-4 border-t-red-500'
      default: return 'border-t-4 border-t-blue-500'
    }
  }

  const canReview = user.role === 'mentor' || user.role === 'admin' || user.role === 'superadmin'
  const canCreate = user.role === 'student'

  const stats = wellStats

  return (
    <div className="space-y-8">
      {/* Header Section */}
      <div>
        <h1 className="text-4xl font-extrabold text-gray-900">Wells Management</h1>
        <p className="mt-2 text-lg text-gray-600">
          {user.role === 'student' 
            ? '📝 Track your well submissions and view approval status'
            : '✅ Review and manage well documentation submissions'
          }
        </p>
      </div>

      {/* Stats Dashboard */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Total Wells Card */}
        <Card className={clsx('p-6 hover:shadow-lg transition-shadow duration-300', 'border-t-4 border-t-blue-500')}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600 mb-1">Total Submissions</p>
              <p className="text-3xl font-bold text-gray-900">{stats.total}</p>
              <p className="text-xs text-gray-500 mt-2">All submitted wells</p>
            </div>
            <div className="bg-blue-100 p-3 rounded-lg">
              <FileText className="h-6 w-6 text-blue-600" />
            </div>
          </div>
        </Card>

        {/* Approved Card */}
        <Card className={clsx('p-6 hover:shadow-lg transition-shadow duration-300', 'border-t-4 border-t-green-500')}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600 mb-1">Approved</p>
              <p className="text-3xl font-bold text-green-600">{stats.approved}</p>
              <p className="text-xs text-gray-500 mt-2">
                {stats.total > 0 ? `${((stats.approved / stats.total) * 100).toFixed(0)}% of total` : 'No wells yet'}
              </p>
            </div>
            <div className="bg-green-100 p-3 rounded-lg">
              <CheckCircle className="h-6 w-6 text-green-600" />
            </div>
          </div>
        </Card>

        {/* Pending Card */}
        <Card className={clsx('p-6 hover:shadow-lg transition-shadow duration-300', 'border-t-4 border-t-yellow-500')}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600 mb-1">Under Review</p>
              <p className="text-3xl font-bold text-yellow-600">{stats.pending}</p>
              <p className="text-xs text-gray-500 mt-2">Waiting for approval</p>
            </div>
            <div className="bg-yellow-100 p-3 rounded-lg">
              <Clock className="h-6 w-6 text-yellow-600" />
            </div>
          </div>
        </Card>

        {/* Rejected Card */}
        <Card className={clsx('p-6 hover:shadow-lg transition-shadow duration-300', 'border-t-4 border-t-red-500')}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600 mb-1">Rejected</p>
              <p className="text-3xl font-bold text-red-600">{stats.rejected}</p>
              <p className="text-xs text-gray-500 mt-2">Need resubmission</p>
            </div>
            <div className="bg-red-100 p-3 rounded-lg">
              <XCircle className="h-6 w-6 text-red-600" />
            </div>
          </div>
        </Card>
      </div>

      {/* Action Bar */}
      <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
        <div className="flex-1 w-full md:max-w-md">
          <form onSubmit={handleSearch} className="relative">
            <Search className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search by well ID, location, or address..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
            />
          </form>
        </div>
        <div className="flex gap-3 w-full md:w-auto">
          <Button 
            onClick={() => { setPagination(p => ({ ...p, page: 1 })); loadWells() }} 
            variant="outline"
            className="flex-1 md:flex-none"
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
          {canCreate && (
            <Button 
              onClick={() => navigate('/wells/new')}
              className="flex-1 md:flex-none"
            >
              <Plus className="mr-2 h-4 w-4" />
              New Well
            </Button>
          )}
        </div>
      </div>

      {/* Filter Tabs */}
      <Card className="p-4 md:p-6">
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'all', label: 'All Wells', icon: FileText },
            { key: 'pending', label: 'Under Review', icon: Clock },
            { key: 'approved', label: 'Approved', icon: CheckCircle },
            { key: 'rejected', label: 'Rejected', icon: XCircle }
          ].map((tab) => {
            const Icon = tab.icon
            const count = stats[tab.key === 'all' ? 'total' : tab.key]
            const isActive = statusFilter === tab.key
            
            return (
              <button
                key={tab.key}
                onClick={() => handleStatusFilter(tab.key)}
                className={clsx(
                  'flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium transition-all duration-200',
                  isActive
                    ? 'bg-primary-600 text-white shadow-md'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
                <span className={clsx(
                  'ml-2 px-2 py-0.5 rounded-full text-xs font-bold',
                  isActive ? 'bg-white bg-opacity-30' : 'bg-gray-300'
                )}>
                  {count}
                </span>
              </button>
            )
          })}
        </div>
      </Card>

      {/* Content Section */}
      {loading && (
        <div className="flex justify-center py-12">
          <LoadingSpinner size="lg" />
        </div>
      )} 

      {error && (
        <Card className="p-6 bg-red-50 border border-red-200">
          <div className="flex gap-4">
            <AlertCircle className="h-6 w-6 text-red-500 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-red-900">Error Loading Wells</h3>
              <p className="text-red-700 mt-1">{error}</p>
            </div>
          </div>
        </Card>
      )}

      {!loading && wells.length === 0 ? (
        <Card className="p-12 text-center">
          <div className="flex justify-center mb-4">
            <div className="bg-gray-100 p-4 rounded-full">
              <MapPin className="h-8 w-8 text-gray-400" />
            </div>
          </div>
          <h3 className="text-xl font-semibold text-gray-900 mb-2">No wells found</h3>
          <p className="text-gray-600 mb-6">
            {statusFilter === 'all' 
              ? 'No wells have been submitted yet. Start by submitting your first well!'
              : `No wells with status "${statusFilter}" found.`
            }
          </p>
          {canCreate && statusFilter === 'all' && (
            <Button onClick={() => navigate('/wells/new')}>
              <Plus className="mr-2 h-4 w-4" />
              Submit Your First Well
            </Button>
          )}
        </Card>
      ) : (
        <div className="space-y-4">
          {wells.map((well) => (
            <Card key={well._id} className="p-6 hover:shadow-lg transition-shadow duration-300">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Left Section - Main Info */}
                <div className="md:col-span-2">
                  <div className="flex items-start gap-4 mb-4">
                    <div className={clsx(
                      'p-3 rounded-lg',
                      well.status === 'approved' ? 'bg-green-100' :
                      well.status === 'pending' ? 'bg-yellow-100' :
                      well.status === 'rejected' ? 'bg-red-100' : 'bg-gray-100'
                    )}>
                      {getStatusIcon(well.status)}
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg font-bold text-gray-900">
                        {well.address}
                      </h3>
                      <div className="flex flex-wrap gap-2 mt-2">
                        <span className={clsx('px-3 py-1 rounded-full text-xs font-semibold capitalize', getStatusBadgeColor(well.status))}>
                          {well.status}
                        </span>
                        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                          {well.wellType}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Details Grid */}
                  <div className="grid grid-cols-2 gap-4 mt-4 text-sm">
                    <div className="bg-gray-50 p-3 rounded-lg">
                      <p className="text-gray-600 text-xs mb-1">📍 Location</p>
                      <p className="font-medium text-gray-900">{well.district}, {well.state}</p>
                    </div>
                    <div className="bg-gray-50 p-3 rounded-lg">
                      <p className="text-gray-600 text-xs mb-1">📬 Pincode</p>
                      <p className="font-medium text-gray-900">{well.pincode}</p>
                    </div>
                    <div className="bg-gray-50 p-3 rounded-lg">
                      <p className="text-gray-600 text-xs mb-1">💧 Depth/Level</p>
                      <p className="font-medium text-gray-900">{well.depth}m / {well.waterLevel}m</p>
                    </div>
                    <div className="bg-gray-50 p-3 rounded-lg">
                      <p className="text-gray-600 text-xs mb-1">🏗️ Condition</p>
                      <p className="font-medium text-gray-900 capitalize">{well.condition || 'Not specified'}</p>
                    </div>
                  </div>

                  {/* Metadata */}
                  <div className="flex flex-wrap gap-4 mt-4 text-xs text-gray-600">
                    <div className="flex items-center gap-1">
                      <Camera className="h-4 w-4" />
                      {well.images?.length || 0} images
                    </div>
                    <div className="flex items-center gap-1">
                      <Calendar className="h-4 w-4" />
                      {new Date(well.submittedAt).toLocaleDateString()}
                    </div>

                  </div>

                  {/* Risk Indicators */}
                  {well.riskIndicators && well.riskIndicators.length > 0 && (
                    <div className="mt-4">
                      <p className="text-xs text-gray-600 mb-2">⚠️ Risk Indicators:</p>
                      <div className="flex flex-wrap gap-2">
                        {well.riskIndicators.slice(0, 3).map((risk, idx) => (
                          <span key={idx} className="px-2 py-1 rounded text-xs bg-red-100 text-red-700 font-medium">
                            {RISK_LABELS[risk] || risk}
                          </span>
                        ))}
                        {well.riskIndicators.length > 3 && (
                          <span className="px-2 py-1 rounded text-xs bg-gray-100 text-gray-700 font-medium">
                            +{well.riskIndicators.length - 3} more
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Section - Actions & Status Timeline */}
                <div className="flex flex-col gap-4">
                  <div className="bg-gray-50 p-4 rounded-lg">
                    <h4 className="font-semibold text-gray-900 text-sm mb-3">Status Timeline</h4>
                    <div className="space-y-3 text-sm">
                      <div>
                        <p className="text-gray-600">Submitted:</p>
                        <p className="font-medium text-gray-900">{new Date(well.submittedAt).toLocaleDateString()}</p>
                      </div>
                      
                      {well.status === 'approved' && well.approvedAt && (
                        <div>
                          <p className="text-gray-600">Approved:</p>
                          <p className="font-medium text-green-600">{new Date(well.approvedAt).toLocaleDateString()}</p>
                        </div>
                      )}
                      
                      {well.status === 'rejected' && well.rejectedAt && (
                        <div>
                          <p className="text-gray-600">Rejected:</p>
                          <p className="font-medium text-red-600">{new Date(well.rejectedAt).toLocaleDateString()}</p>
                          {well.rejectionReason && (
                            <p className="text-gray-600 text-xs mt-1">{well.rejectionReason}</p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="space-y-2">
                    <Link to={`/wells/${well._id}`} className="w-full">
                      <Button variant="outline" size="sm" className="w-full justify-center">
                        <Eye className="mr-2 h-4 w-4" />
                        View Details
                      </Button>
                    </Link>
                    
                    {canReview && well.status === 'pending' && (
                      <Link to={`/wells/${well._id}/review`} className="w-full">
                        <Button size="sm" className="w-full justify-center">
                          Review Well
                        </Button>
                      </Link>
                    )}

                    {well.status === 'rejected' && canCreate && well.studentId?._id === user._id && (
                      <Button size="sm" variant="outline" className="w-full justify-center">
                        <Plus className="mr-2 h-4 w-4" />
                        Resubmit
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {!loading && wells.length > 0 && pagination.total > pagination.limit && (
        <Card className="p-4">
          <div className="flex items-center justify-between flex-col md:flex-row gap-4">
            <p className="text-sm text-gray-600">
              Showing <span className="font-semibold">{(pagination.page - 1) * pagination.limit + 1}</span> - <span className="font-semibold">{Math.min(pagination.page * pagination.limit, pagination.total)}</span> of <span className="font-semibold">{pagination.total}</span> wells
            </p>
            <div className="flex gap-2">
              <Button
                onClick={() => setPagination(prev => ({ ...prev, page: Math.max(1, prev.page - 1) }))}
                disabled={pagination.page === 1}
                variant="outline"
                size="sm"
              >
                ← Previous
              </Button>
              <Button
                onClick={() => setPagination(prev => ({ ...prev, page: prev.page + 1 }))}
                disabled={pagination.page * pagination.limit >= pagination.total}
                variant="outline"
                size="sm"
              >
                Next →
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  )
}
