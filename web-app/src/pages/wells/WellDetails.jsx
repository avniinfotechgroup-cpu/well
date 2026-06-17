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
  MapPin, CheckCircle, XCircle, Clock, AlertCircle, ArrowLeft,
  Droplets, Ruler, Activity, Camera, ThumbsUp, ThumbsDown
} from 'lucide-react'
import toast from 'react-hot-toast'

const imageFallback =
  'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22640%22 height=%22360%22 viewBox=%220 0 640 360%22%3E%3Crect fill=%22%23f8fafc%22 width=%22640%22 height=%22360%22/%3E%3Crect x=%221%22 y=%221%22 width=%22638%22 height=%22358%22 fill=%22none%22 stroke=%22%23dbe3ef%22 stroke-width=%222%22/%3E%3Ctext x=%22320%22 y=%22180%22 font-family=%22Arial%22 font-size=%2222%22 fill=%22%2394a3b8%22 text-anchor=%22middle%22%3EImage unavailable%3C/text%3E%3C/svg%3E'

export default function WellDetails() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { loading, execute } = useAPI()

  const [well, setWell] = useState(null)
  const [error, setError] = useState(null)
  const [reviewModal, setReviewModal] = useState(null) // 'approve' | 'reject'
  const [remarks, setRemarks] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [selectedImage, setSelectedImage] = useState(null)

  const isMentor = ['mentor', 'admin', 'superadmin'].includes(user?.role)
  useEffect(() => { 
    console.log('🔄 WellDetails - useEffect triggered, ID:', id)
    if (id) {
      loadWell()
    } else {
      console.error('❌ WellDetails - No ID provided!')
      setError('No well ID provided')
    }
  }, [id])

  const loadWell = async () => {
    try {
      console.log('🔍 WellDetails - Loading well ID:', id)
      setError(null) // Clear previous errors
      
      const result = await execute(() => wellsAPI.getWell(id))
      console.log('📦 WellDetails - Raw API Response:', result)
      
      if (!result) {
        console.error('❌ WellDetails - No result from API')
        setError('No response from server')
        toast.error('Failed to load well')
        return
      }
      
      if (result.success) {
        console.log('✅ WellDetails - Success response')
        console.log('📦 result.data:', result.data)
        
        // useAPI wraps response: result.data contains the backend response
        // Backend response: { success, data: { well: {...} }, message }
        // So we need: result.data.data.well
        const wellData = result.data?.data?.well || result.data?.well || result.data?.data
        
        console.log('📦 Extracted wellData:', wellData)
        
        if (!wellData) {
          console.error('❌ WellDetails - No well data in response!')
          console.error('Full result:', JSON.stringify(result, null, 2))
          setError('Well data not found in response')
          toast.error('Well not found')
          return
        }
        
        console.log('✅ WellDetails - Well loaded successfully:', {
          id: wellData._id,
          wellType: wellData.wellType,
          status: wellData.mentorApprovalStatus
        })
        
        setWell(wellData)
        if (wellData?.images?.length) setSelectedImage(resolveMediaUrl(wellData.images[0]))
      } else {
        console.error('❌ WellDetails - API returned success=false:', result)
        setError(result.error || 'Failed to load well details')
        toast.error(result.error || 'Failed to load well details')
      }
    } catch (error) {
      console.error('❌ WellDetails - Exception in loadWell:', error)
      setError(error.message || 'Failed to load well details')
      toast.error('Failed to load well details')
    }
  }

  const handleApprove = async () => {
    setSubmitting(true)
    try {
      const result = await execute(() => wellsAPI.approveWell(id, remarks))
      if (result.success) {
        toast.success('Well approved successfully!')
        setReviewModal(null)
        setRemarks('')
        loadWell()
      } else {
        toast.error('Failed to approve well')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleReject = async () => {
    if (!remarks.trim()) {
      toast.error('Please provide a reason for rejection')
      return
    }
    setSubmitting(true)
    try {
      const result = await execute(() => wellsAPI.rejectWell(id, remarks))
      if (result.success) {
        toast.success('Well rejected')
        setReviewModal(null)
        setRemarks('')
        loadWell()
      } else {
        toast.error('Failed to reject well')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const statusConfig = {
    approved: { icon: CheckCircle, color: 'text-green-600', bg: 'bg-green-100', label: 'Approved' },
    rejected: { icon: XCircle, color: 'text-red-600', bg: 'bg-red-100', label: 'Rejected' },
    pending: { icon: Clock, color: 'text-yellow-600', bg: 'bg-yellow-100', label: 'Pending Review' },
  }

  if (loading && !well) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (error || !well) {
    return (
      <div className="text-center py-12">
        <AlertCircle className="mx-auto h-12 w-12 text-red-400" />
        <h3 className="mt-2 text-sm font-medium text-gray-900">Well not found</h3>
        <p className="mt-1 text-sm text-gray-500">{error}</p>
        <Button onClick={() => navigate(-1)} className="mt-4">
          <ArrowLeft className="mr-2 h-4 w-4" /> Go Back
        </Button>
      </div>
    )
  }

  const currentStatus = well.mentorApprovalStatus || 'pending'
  const status = statusConfig[currentStatus] || statusConfig.pending
  const StatusIcon = status.icon

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <Button variant="ghost" onClick={() => navigate(-1)}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Back
          </Button>
          <div>
            <h2 className="text-2xl font-bold text-gray-900">
              Well #{well._id?.slice(-6).toUpperCase() || 'Unknown'}
            </h2>
            <p className="text-sm text-gray-500">{well.address || 'Location not specified'}</p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${status.bg} ${status.color}`}>
            <StatusIcon className="mr-1.5 h-4 w-4" />
            {status.label}
          </span>

          {isMentor && well.mentorApprovalStatus === 'pending' && (
            <>
              <Button onClick={() => setReviewModal('approve')} className="bg-green-600 hover:bg-green-700">
                <ThumbsUp className="mr-2 h-4 w-4" /> Approve
              </Button>
              <Button variant="outline" onClick={() => setReviewModal('reject')} className="border-red-300 text-red-600 hover:bg-red-50">
                <ThumbsDown className="mr-2 h-4 w-4" /> Reject
              </Button>
            </>
          )}

        </div>
      </div>

      {/* Image Gallery */}
      {well.images?.length > 0 && (
        <Card>
          <div className="p-6">
            <div className="flex items-center space-x-2 mb-4">
              <Camera className="h-5 w-5 text-gray-500" />
              <h3 className="font-medium text-gray-900">Photos ({well.images.length})</h3>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
              {/* Main image - takes 4 columns */}
              <div className="lg:col-span-4">
                <div className="relative w-full" style={{ paddingBottom: '56.25%' }}>
                  <img
                    src={selectedImage || imageFallback}
                    alt="Well"
                    className="absolute inset-0 w-full h-full object-contain bg-gray-50 rounded-lg border-2 border-gray-200"
                    onError={(e) => { e.currentTarget.src = imageFallback }}
                  />
                </div>
              </div>
              {/* Thumbnails - takes 1 column */}
              <div className="flex lg:flex-col gap-3 overflow-x-auto lg:overflow-y-auto lg:max-h-96 pb-2 lg:pb-0">
                {well.images.map((img, i) => (
                  <div
                    key={i}
                    onClick={() => setSelectedImage(resolveMediaUrl(img))}
                    className={`relative flex-shrink-0 w-24 h-20 lg:w-full lg:h-24 cursor-pointer rounded-lg overflow-hidden border-2 transition-all ${
                      selectedImage === resolveMediaUrl(img) 
                        ? 'border-primary-500 ring-2 ring-primary-200' 
                        : 'border-gray-200 hover:border-primary-300'
                    }`}
                  >
                    <img
                      src={resolveMediaUrl(img)}
                      alt={`Well ${i + 1}`}
                      className="w-full h-full object-cover"
                      onError={(e) => { e.currentTarget.src = imageFallback }}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Well Info Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Basic Info */}
        <Card>
          <div className="p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4 flex items-center">
              <MapPin className="mr-2 h-5 w-5 text-primary-600" /> Well Information
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
              <div className="space-y-1">
                <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Well Type</dt>
                <dd className="text-base font-semibold text-gray-900 capitalize">{well.wellType?.replace(/_/g, ' ') || '—'}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Operational Status</dt>
                <dd className={`text-base font-semibold capitalize ${
                  well.operationalStatus === 'functional' ? 'text-green-600' : 
                  well.operationalStatus === 'partially-functional' ? 'text-yellow-600' : 'text-red-600'
                }`}>
                  {well.operationalStatus?.replace(/-/g, ' ') || '—'}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Depth</dt>
                <dd className="text-base font-semibold text-gray-900 flex items-center">
                  <Ruler className="mr-1.5 h-4 w-4 text-gray-400" />
                  {well.depth ? `${well.depth} m` : '—'}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Water Level</dt>
                <dd className="text-base font-semibold text-gray-900 flex items-center">
                  <Droplets className="mr-1.5 h-4 w-4 text-blue-400" />
                  {well.waterLevel ? `${well.waterLevel} m` : '—'}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Primary Usage</dt>
                <dd className="text-base font-semibold text-gray-900 capitalize">{well.primaryUsage || '—'}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Ownership</dt>
                <dd className="text-base font-semibold text-gray-900 capitalize">{well.ownership || '—'}</dd>
              </div>
            </dl>
          </div>
        </Card>

        {/* Location Info */}
        <Card>
          <div className="p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4 flex items-center">
              <Activity className="mr-2 h-5 w-5 text-primary-600" /> Location & Status
            </h3>
            <dl className="space-y-4">
              {well.geoLocation?.coordinates && (
                <div className="space-y-1">
                  <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">GPS Coordinates</dt>
                  <dd className="text-sm font-semibold text-gray-900 font-mono break-all">
                    {well.geoLocation.coordinates[1]?.toFixed(6)}°N, {well.geoLocation.coordinates[0]?.toFixed(6)}°E
                  </dd>
                </div>
              )}
              {well.state && (
                <div className="space-y-1">
                  <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">State</dt>
                  <dd className="text-base font-semibold text-gray-900">{well.state}</dd>
                </div>
              )}
              {well.district && (
                <div className="space-y-1">
                  <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">District</dt>
                  <dd className="text-base font-semibold text-gray-900">{well.district}</dd>
                </div>
              )}
              {well.pincode && (
                <div className="space-y-1">
                  <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Pincode</dt>
                  <dd className="text-base font-semibold text-gray-900">{well.pincode}</dd>
                </div>
              )}
              <div className="space-y-1">
                <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Submitted</dt>
                <dd className="text-base font-semibold text-gray-900">
                  {well.createdAt ? new Date(well.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}
                </dd>
              </div>
              {well.approvalDate && (
                <div className="space-y-1">
                  <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Reviewed</dt>
                  <dd className="text-base font-semibold text-gray-900">
                    {new Date(well.approvalDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
                  </dd>
                </div>
              )}
              {well.mentorRemarks && (
                <div className="space-y-1">
                  <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">Mentor Remarks</dt>
                  <dd className="text-sm font-medium text-gray-700 italic bg-gray-50 p-3 rounded-lg border border-gray-200 break-words">
                    "{well.mentorRemarks}"
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </Card>
      </div>

      {/* Approve / Reject Modal */}
      {reviewModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <h3 className={`text-lg font-semibold mb-4 ${reviewModal === 'approve' ? 'text-green-700' : 'text-red-700'}`}>
              {reviewModal === 'approve' ? 'Approve Well Submission' : 'Reject Well Submission'}
            </h3>

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {reviewModal === 'approve' ? 'Approval remarks (optional)' : 'Reason for rejection (required)'}
              </label>
              <textarea
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                rows={3}
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                placeholder={reviewModal === 'approve' ? 'Great submission! Well documented...' : 'Please provide reason for rejection...'}
              />
            </div>

            <div className="flex space-x-3 justify-end">
              <Button variant="outline" onClick={() => { setReviewModal(null); setRemarks('') }}>
                Cancel
              </Button>
              <Button
                onClick={reviewModal === 'approve' ? handleApprove : handleReject}
                disabled={submitting}
                className={reviewModal === 'approve' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'}
              >
                {submitting ? <LoadingSpinner size="sm" /> : (reviewModal === 'approve' ? 'Approve' : 'Reject')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
