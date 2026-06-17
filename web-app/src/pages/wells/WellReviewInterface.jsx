import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useAPI } from '../../hooks/useAPI'
import { wellsAPI } from '../../services/api'
import { LoadingSpinner } from '../../components/ui/LoadingSpinner'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { resolveMediaUrl } from '../../utils/mediaUrl'
import { 
  Camera, 
  CheckCircle, 
  XCircle, 
  AlertCircle,
  User,
  Calendar,
  FileText,
  Eye,
  Download
} from 'lucide-react'
import toast from 'react-hot-toast'

const imageFallback =
  'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22300%22 height=%22300%22 viewBox=%220 0 300 300%22%3E%3Crect fill=%22%23f8fafc%22 width=%22300%22 height=%22300%22/%3E%3Cpath d=%22M70 205h160l-53-70-34 42-23-29-50 57z%22 fill=%22%23cbd5e1%22/%3E%3Ccircle cx=%22110%22 cy=%22100%22 r=%2218%22 fill=%22%2394a3b8%22/%3E%3Ctext x=%22150%22 y=%22242%22 font-family=%22Arial%22 font-size=%2218%22 fill=%22%2394a3b8%22 text-anchor=%22middle%22%3EImage unavailable%3C/text%3E%3C/svg%3E'

const RISK_LABELS = {
  // New values
  'Pollution Nearby':           'Pollution Nearby',
  'Encroachment Nearby':        'Encroachment Nearby',
  'Industrial Activity Nearby': 'Industrial Activity Nearby',
  'Waste Dump Around':          'Waste Dump Around',
  // Legacy fallbacks
  pollution:    'Pollution Nearby',
  encroachment: 'Encroachment Nearby',
  industrial:   'Industrial Activity Nearby',
  waste:        'Waste Dump Around',
}

export default function WellReviewInterface() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [well, setWell] = useState(null)
  const [remarks, setRemarks] = useState('')
  const [showRejectModal, setShowRejectModal] = useState(false)
  const [showApproveModal, setShowApproveModal] = useState(false)
  const { loading, error, execute } = useAPI()

  useEffect(() => {
    loadWell()
  }, [id])

  const loadWell = async () => {
    const result = await execute(() => wellsAPI.getWell(id))
    if (result.success) {
      const wellData = result.data?.data?.well || result.data?.well || result.data?.data
      setWell(wellData)
    }
  }

  const handleApprove = async () => {
    const result = await execute(() => wellsAPI.approveWell(id, remarks))
    if (result.success) {
      toast.success('Well approved successfully')
      navigate('/wells?status=pending')
    }
    setShowApproveModal(false)
    setRemarks('')
  }

  const handleReject = async () => {
    if (!remarks.trim()) {
      toast.error('Rejection remarks are required')
      return
    }
    
    const result = await execute(() => wellsAPI.rejectWell(id, remarks))
    if (result.success) {
      toast.success('Well rejected')
      navigate('/wells?status=pending')
    }
    setShowRejectModal(false)
    setRemarks('')
  }

  if (loading && !well) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (error && !well) {
    return (
      <div className="text-center py-12">
        <AlertCircle className="mx-auto h-12 w-12 text-red-400" />
        <h3 className="mt-2 text-sm font-medium text-gray-900">Error loading well</h3>
        <p className="mt-1 text-sm text-gray-500">{error}</p>
        <Button onClick={loadWell} className="mt-4">
          Try Again
        </Button>
      </div>
    )
  }

  if (!well) {
    return (
      <div className="text-center py-12">
        <AlertCircle className="mx-auto h-12 w-12 text-gray-400" />
        <h3 className="mt-2 text-sm font-medium text-gray-900">Well not found</h3>
        <p className="mt-1 text-sm text-gray-500">The requested well could not be found.</p>
      </div>
    )
  }

  const wellStatus = well?.mentorApprovalStatus || well?.status || 'pending'

  const getStatusColor = (status) => {
    switch (status) {
      case 'approved': return 'text-green-600 bg-green-100'
      case 'rejected': return 'text-red-600 bg-red-100'
      case 'pending': return 'text-yellow-600 bg-yellow-100'
      default: return 'text-gray-600 bg-gray-100'
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="md:flex md:items-center md:justify-between">
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-bold leading-7 text-gray-900 sm:truncate sm:text-3xl sm:tracking-tight">
            Well Review: {well.wellId}
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Submitted by {well.studentId?.name} • {new Date(well.createdAt).toLocaleDateString()}
          </p>
        </div>
        <div className="mt-4 flex space-x-3 md:ml-4 md:mt-0">
          <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium capitalize ${getStatusColor(wellStatus)}`}>
            {wellStatus}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Well Information */}
          <Card>
            <div className="p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">
                Well Information
              </h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Well Type</label>
                  <p className="mt-1 text-sm text-gray-900 capitalize">{well.wellType}</p>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700">Depth (meters)</label>
                  <p className="mt-1 text-sm text-gray-900">{well.depth || 'Not specified'}</p>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700">Water Level (meters)</label>
                  <p className="mt-1 text-sm text-gray-900">{well.waterLevel || 'Not specified'}</p>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700">Condition</label>
                  <p className="mt-1 text-sm text-gray-900 capitalize">{well.condition}</p>
                </div>
              </div>

              {well.riskIndicators && well.riskIndicators.length > 0 && (
                <div className="mt-4">
                  <label className="block text-sm font-medium text-gray-700">Risk Indicators</label>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {well.riskIndicators.map((risk, index) => (
                      <span key={index} className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                        {RISK_LABELS[risk] || risk}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {well.communityNotes && (
                <div className="mt-4">
                  <label className="block text-sm font-medium text-gray-700">Community Notes</label>
                  <p className="mt-1 text-sm text-gray-900">{well.communityNotes}</p>
                </div>
              )}
            </div>
          </Card>

          {/* Location Information */}
          <Card>
            <div className="p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">
                Location Information
              </h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Address</label>
                  <p className="mt-1 text-sm text-gray-900">{well.address}</p>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700">State</label>
                  <p className="mt-1 text-sm text-gray-900">{well.state}</p>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700">District</label>
                  <p className="mt-1 text-sm text-gray-900">{well.district}</p>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700">PIN Code</label>
                  <p className="mt-1 text-sm text-gray-900">{well.pincode}</p>
                </div>
              </div>
            </div>
          </Card>

          {/* Media Gallery */}
          <Card>
            <div className="p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">
                Media Gallery
              </h3>
              
              {well.images && well.images.length > 0 ? (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {well.images.map((image, index) => {
                    const imgUrl = resolveMediaUrl(image)
                    return (
                      <div key={index} className="relative group">
                        <div className="aspect-square bg-gray-100 rounded-lg overflow-hidden">
                          <img
                            src={imgUrl}
                            alt={`Well image ${index + 1}`}
                            className="w-full h-full object-cover"
                            onError={e => { e.currentTarget.src = imageFallback }}
                          />
                        </div>
                        <div className="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-50 transition-all duration-200 rounded-lg flex items-center justify-center">
                          <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 space-x-2">
                            <a href={imgUrl} target="_blank" rel="noopener noreferrer">
                              <Button size="sm" variant="outline" className="bg-white">
                                <Eye className="h-4 w-4" />
                              </Button>
                            </a>
                            <a href={imgUrl} download target="_blank" rel="noopener noreferrer">
                              <Button size="sm" variant="outline" className="bg-white">
                                <Download className="h-4 w-4" />
                              </Button>
                            </a>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="text-center py-8">
                  <Camera className="mx-auto h-8 w-8 text-gray-400" />
                  <p className="mt-2 text-sm text-gray-500">No images uploaded</p>
                </div>
              )}
            </div>
          </Card>

        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Student Information */}
          <Card>
            <div className="p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">
                Student Information
              </h3>
              
              <div className="space-y-3">
                <div className="flex items-center space-x-3">
                  <div className="h-10 w-10 bg-blue-100 rounded-full flex items-center justify-center">
                    <User className="h-5 w-5 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-900">{well.studentId?.name}</p>
                    <p className="text-xs text-gray-500">{well.studentId?.email}</p>
                  </div>
                </div>
                
                <div className="flex items-center space-x-3">
                  <Calendar className="h-4 w-4 text-gray-400" />
                  <div>
                    <p className="text-xs text-gray-500">Submitted</p>
                    <p className="text-sm text-gray-900">{new Date(well.createdAt).toLocaleDateString()}</p>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* Review Actions */}
          {wellStatus === 'pending' && ['mentor', 'admin', 'superadmin'].includes(user.role) && (
            <Card>
              <div className="p-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">
                  Review Actions
                </h3>
                
                <div className="space-y-3">
                  <Button 
                    onClick={() => setShowApproveModal(true)}
                    className="w-full"
                    disabled={loading}
                  >
                    <CheckCircle className="mr-2 h-4 w-4" />
                    Approve Well
                  </Button>
                  
                  <Button 
                    onClick={() => setShowRejectModal(true)}
                    variant="outline"
                    className="w-full border-red-300 text-red-700 hover:bg-red-50"
                    disabled={loading}
                  >
                    <XCircle className="mr-2 h-4 w-4" />
                    Reject Well
                  </Button>
                </div>
              </div>
            </Card>
          )}

          {/* Review History */}
          {well.reviewHistory && well.reviewHistory.length > 0 && (
            <Card>
              <div className="p-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">
                  Review History
                </h3>
                
                <div className="space-y-3">
                  {well.reviewHistory.map((review, index) => (
                    <div key={index} className="border-l-2 border-gray-200 pl-3">
                      <div className="flex items-center space-x-2">
                        <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(review.action)}`}>
                          {review.action}
                        </span>
                        <span className="text-xs text-gray-500">
                          {new Date(review.timestamp).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-sm text-gray-600 mt-1">{review.remarks}</p>
                      <p className="text-xs text-gray-500">by {review.reviewerId?.name}</p>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Approve Modal */}
      {showApproveModal && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white">
            <div className="mt-3">
              <div className="flex items-center justify-center w-12 h-12 mx-auto bg-green-100 rounded-full">
                <CheckCircle className="w-6 h-6 text-green-600" />
              </div>
              <div className="mt-3 text-center">
                <h3 className="text-lg font-medium text-gray-900">Approve Well</h3>
                <div className="mt-2 px-7 py-3">
                  <p className="text-sm text-gray-500">
                    Are you sure you want to approve this well? This will credit ₹200 to the student.
                  </p>
                  <textarea
                    className="mt-3 w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
                    rows="3"
                    placeholder="Optional approval remarks..."
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                  />
                </div>
                <div className="flex justify-center space-x-3 mt-4">
                  <Button
                    onClick={() => setShowApproveModal(false)}
                    variant="outline"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleApprove}
                    disabled={loading}
                  >
                    {loading ? <LoadingSpinner size="sm" className="mr-2" /> : null}
                    Approve
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {showRejectModal && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white">
            <div className="mt-3">
              <div className="flex items-center justify-center w-12 h-12 mx-auto bg-red-100 rounded-full">
                <XCircle className="w-6 h-6 text-red-600" />
              </div>
              <div className="mt-3 text-center">
                <h3 className="text-lg font-medium text-gray-900">Reject Well</h3>
                <div className="mt-2 px-7 py-3">
                  <p className="text-sm text-gray-500">
                    Please provide a reason for rejecting this well submission.
                  </p>
                  <textarea
                    className="mt-3 w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
                    rows="3"
                    placeholder="Rejection reason (required)..."
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    required
                  />
                </div>
                <div className="flex justify-center space-x-3 mt-4">
                  <Button
                    onClick={() => setShowRejectModal(false)}
                    variant="outline"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleReject}
                    disabled={loading || !remarks.trim()}
                    className="bg-red-600 hover:bg-red-700"
                  >
                    {loading ? <LoadingSpinner size="sm" className="mr-2" /> : null}
                    Reject
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
