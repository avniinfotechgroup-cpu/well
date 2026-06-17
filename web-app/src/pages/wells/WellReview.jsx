import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useAPI } from '../../hooks/useAPI'
import { wellsAPI } from '../../services/api'
import { LoadingSpinner } from '../../components/ui/LoadingSpinner'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { resolveMediaUrl } from '../../utils/mediaUrl'
import {
  CheckCircle, XCircle, Clock, AlertCircle, MapPin, Eye,
  RefreshCw, Filter
} from 'lucide-react'
import toast from 'react-hot-toast'

const thumbnailFallback =
  'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2264%22 height=%2264%22 viewBox=%220 0 64 64%22%3E%3Crect fill=%22%23f8fafc%22 width=%2264%22 height=%2264%22/%3E%3Cpath d=%22M18 42h28L37 30l-6 7-4-5-9 10z%22 fill=%22%23cbd5e1%22/%3E%3Ccircle cx=%2225%22 cy=%2224%22 r=%224%22 fill=%22%2394a3b8%22/%3E%3C/svg%3E'

export default function WellReview() {
  const { user } = useAuth()
  const { loading, execute } = useAPI()
  const [wells, setWells] = useState([])
  const [filter, setFilter] = useState('pending')
  const [submitting, setSubmitting] = useState({})
  const [quickRemarks, setQuickRemarks] = useState({})

  useEffect(() => { loadWells() }, [filter])

  const loadWells = async () => {
    // GET /api/wells auto-filters by role — mentors see only their assigned wells
    // Pass status param unless 'all' is selected
    const params = filter !== 'all' ? { status: filter } : {}
    const result = await execute(() => wellsAPI.getWells(params))
    if (result.success) {
      const payload = result.data.data
      setWells(payload?.wells || payload || [])
    }
  }

  const handleApprove = async (wellId) => {
    setSubmitting(prev => ({ ...prev, [wellId]: 'approving' }))
    try {
      const result = await execute(() => wellsAPI.approveWell(wellId, quickRemarks[wellId] || ''))
      if (result.success) {
        toast.success('Well approved!')
        setWells(prev => prev.filter(w => w._id !== wellId))
      } else {
        toast.error('Failed to approve')
      }
    } finally {
      setSubmitting(prev => { const s = { ...prev }; delete s[wellId]; return s })
    }
  }

  const handleReject = async (wellId) => {
    if (!quickRemarks[wellId]?.trim()) {
      toast.error('Please enter a rejection reason first')
      return
    }
    setSubmitting(prev => ({ ...prev, [wellId]: 'rejecting' }))
    try {
      const result = await execute(() => wellsAPI.rejectWell(wellId, quickRemarks[wellId]))
      if (result.success) {
        toast.success('Well rejected')
        setWells(prev => prev.filter(w => w._id !== wellId))
      } else {
        toast.error('Failed to reject')
      }
    } finally {
      setSubmitting(prev => { const s = { ...prev }; delete s[wellId]; return s })
    }
  }

  const filters = [
    { value: 'pending', label: 'Pending', icon: Clock, color: 'text-yellow-600' },
    { value: 'approved', label: 'Approved', icon: CheckCircle, color: 'text-green-600' },
    { value: 'rejected', label: 'Rejected', icon: XCircle, color: 'text-red-600' },
    { value: 'all', label: 'All Wells', icon: Filter, color: 'text-gray-600' },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Well Review</h2>
          <p className="text-sm text-gray-500 mt-1">Review and approve well submissions from your students</p>
        </div>
        <Button variant="outline" onClick={loadWells} disabled={loading}>
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* Status filters */}
      <div className="flex space-x-2">
        {filters.map(({ value, label, icon: Icon, color }) => (
          <button
            key={value}
            onClick={() => setFilter(value)}
            className={`inline-flex items-center px-4 py-2 rounded-full text-sm font-medium transition-colors ${
              filter === value
                ? 'bg-primary-600 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            <Icon className={`mr-1.5 h-4 w-4 ${filter === value ? 'text-white' : color}`} />
            {label}
          </button>
        ))}
      </div>

      {/* Well cards */}
      {loading && (
        <div className="flex justify-center py-12">
          <LoadingSpinner size="lg" />
        </div>
      )}

      {!loading && wells.length === 0 && (
        <div className="text-center py-12 bg-white rounded-lg border">
          <CheckCircle className="mx-auto h-12 w-12 text-gray-300" />
          <h3 className="mt-2 text-sm font-medium text-gray-900">No {filter} wells</h3>
          <p className="mt-1 text-sm text-gray-500">
            {filter === 'pending' ? 'All caught up! No wells pending review.' : `No ${filter} wells found.`}
          </p>
        </div>
      )}

      <div className="space-y-4">
        {wells.map((well) => (
          <Card key={well._id} className="overflow-hidden">
            <div className="p-5">
              <div className="flex items-start justify-between">
                <div className="flex items-start space-x-4">
                  {/* Thumbnail */}
                  {well.images?.[0] ? (
                    <img
                      src={resolveMediaUrl(well.images[0])}
                      alt="Well"
                      className="w-16 h-16 object-cover rounded-lg border flex-shrink-0"
                      onError={(e) => { e.currentTarget.src = thumbnailFallback }}
                    />
                  ) : (
                    <div className="w-16 h-16 bg-gray-100 rounded-lg flex items-center justify-center flex-shrink-0">
                      <MapPin className="h-6 w-6 text-gray-400" />
                    </div>
                  )}

                  <div className="flex-1">
                    <div className="flex items-center space-x-2 mb-1">
                      <h3 className="font-semibold text-gray-900">
                        Well #{well._id?.slice(-6).toUpperCase()}
                      </h3>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        well.mentorApprovalStatus === 'approved' ? 'bg-green-100 text-green-700' :
                        well.mentorApprovalStatus === 'rejected' ? 'bg-red-100 text-red-700' :
                        'bg-yellow-100 text-yellow-700'
                      }`}>
                        {well.mentorApprovalStatus || 'pending'}
                      </span>
                    </div>
                    <div className="text-sm text-gray-500 space-y-0.5">
                      <p className="flex items-center">
                        <MapPin className="mr-1 h-3.5 w-3.5" />
                        {well.address || well.district || 'Unknown location'}
                      </p>
                      <p>Type: <span className="capitalize">{well.wellType?.replace(/_/g, ' ') || '—'}</span></p>
                      {well.studentId?.name && (
                        <p>Student: <span className="font-medium text-gray-700">{well.studentId.name}</span></p>
                      )}
                      <p className="text-xs text-gray-400">
                        Submitted: {well.createdAt ? new Date(well.createdAt).toLocaleDateString('en-IN') : '—'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center space-x-2 ml-4 flex-shrink-0">
                  <Link to={`/wells/${well._id}`}>
                    <Button variant="outline" size="sm">
                      <Eye className="mr-1 h-4 w-4" /> View
                    </Button>
                  </Link>
                </div>
              </div>

              {/* Quick review section for pending */}
              {well.mentorApprovalStatus === 'pending' && (
                <div className="mt-4 pt-4 border-t border-gray-100">
                  <input
                    type="text"
                    placeholder="Quick remarks (required for rejection)..."
                    value={quickRemarks[well._id] || ''}
                    onChange={(e) => setQuickRemarks(prev => ({ ...prev, [well._id]: e.target.value }))}
                    className="w-full border border-gray-200 rounded-md px-3 py-2 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                  <div className="flex space-x-2">
                    <Button
                      size="sm"
                      className="bg-green-600 hover:bg-green-700"
                      onClick={() => handleApprove(well._id)}
                      disabled={!!submitting[well._id]}
                    >
                      {submitting[well._id] === 'approving'
                        ? <LoadingSpinner size="sm" />
                        : <><CheckCircle className="mr-1 h-4 w-4" /> Approve</>
                      }
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-red-300 text-red-600 hover:bg-red-50"
                      onClick={() => handleReject(well._id)}
                      disabled={!!submitting[well._id]}
                    >
                      {submitting[well._id] === 'rejecting'
                        ? <LoadingSpinner size="sm" />
                        : <><XCircle className="mr-1 h-4 w-4" /> Reject</>
                      }
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}
