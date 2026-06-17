import { useState, useEffect } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { adminAPI } from '../../services/api'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import {
  ArrowLeft, User, Mail, Building2, MapPin, Calendar,
  CheckCircle, XCircle, Clock, Eye, Image as ImageIcon,
  Droplets, Ruler, AlertTriangle
} from 'lucide-react'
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

export default function StudentWellsDetail() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const studentId = searchParams.get('studentId')
  const studentName = searchParams.get('studentName')

  const [student, setStudent] = useState(null)
  const [wells, setWells] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedWell, setSelectedWell] = useState(null)

  useEffect(() => {
    if (studentId) {
      loadStudentWells()
    }
  }, [studentId])

  const loadStudentWells = async () => {
    setLoading(true)
    try {
      const response = await adminAPI.getStudentsWithWells({ studentId, limit: 1, page: 1 })
      const students = response.data?.data?.students || []
      const matchedStudent = students.find((row) => String(row._id) === String(studentId)) || students[0]

      if (matchedStudent) {
        setStudent(matchedStudent)
        setWells(Array.isArray(matchedStudent.wells) ? matchedStudent.wells : [])
        return
      }

      const studentRes = await adminAPI.getStudents()
      const allStudents = studentRes.data?.data?.users || []
      const foundStudent = allStudents.find((row) => String(row._id) === String(studentId))
      if (foundStudent) {
        setStudent(foundStudent)
      }
      setWells([])
    } catch (error) {
      toast.error('Failed to load student wells: ' + (error.response?.data?.message || error.message))
    } finally {
      setLoading(false)
    }
  }

  const getStatusConfig = (status) => {
    switch (status) {
      case 'approved':
        return { icon: CheckCircle, color: 'text-green-600', bg: 'bg-green-50', border: 'border-green-200', label: 'Approved' }
      case 'rejected':
        return { icon: XCircle, color: 'text-red-600', bg: 'bg-red-50', border: 'border-red-200', label: 'Rejected' }
      default:
        return { icon: Clock, color: 'text-yellow-600', bg: 'bg-yellow-50', border: 'border-yellow-200', label: 'Pending' }
    }
  }

  const approvedCount = wells.filter(w => w.mentorApprovalStatus === 'approved').length
  const pendingCount = wells.filter(w => w.mentorApprovalStatus === 'pending').length
  const rejectedCount = wells.filter(w => w.mentorApprovalStatus === 'rejected').length

  const formatJoinedDate = (value) => {
    if (!value) return '—'
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4 mr-2" /> Back
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              {studentName || student?.name || 'Student'}'s Wells
            </h1>
            <p className="text-sm text-gray-500 mt-1">View all well submissions and details</p>
          </div>
        </div>
      </div>

      {/* Student Info Card */}
      {student && (
        <Card>
          <div className="p-6">
            <div className="flex items-start gap-4">
              <div className="h-16 w-16 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white font-bold text-2xl flex-shrink-0">
                {student.name?.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1">
                <h2 className="text-xl font-semibold text-gray-900">{student.name}</h2>
                <div className="mt-2 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 text-sm">
                  <div className="flex items-center gap-2 text-gray-600">
                    <Mail className="h-4 w-4" />
                    {student.email}
                  </div>
                  <div className="flex items-center gap-2 text-gray-600">
                    <Building2 className="h-4 w-4" />
                    {student.institutionName || student.institutionId || '—'}
                  </div>
                  <div className="flex items-center gap-2 text-gray-600">
                    <User className="h-4 w-4" />
                    Student ID: {student._id?.slice(-6).toUpperCase()}
                  </div>
                  <div className="flex items-center gap-2 text-gray-600">
                    <Calendar className="h-4 w-4" />
                    Joined: {formatJoinedDate(student.createdAt)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <div className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500">Total Wells</p>
                <p className="text-3xl font-bold text-gray-900 mt-1">{wells.length}</p>
              </div>
              <MapPin className="h-10 w-10 text-blue-500" />
            </div>
            <p className="text-xs text-gray-500 mt-2">Out of 5 required</p>
          </div>
        </Card>

        <Card className="bg-green-50 border-green-200">
          <div className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-green-700">Approved</p>
                <p className="text-3xl font-bold text-green-900 mt-1">{approvedCount}</p>
              </div>
              <CheckCircle className="h-10 w-10 text-green-600" />
            </div>
            <p className="text-xs text-green-600 mt-2">Ready for admin review</p>
          </div>
        </Card>

        <Card className="bg-yellow-50 border-yellow-200">
          <div className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-yellow-700">Pending</p>
                <p className="text-3xl font-bold text-yellow-900 mt-1">{pendingCount}</p>
              </div>
              <Clock className="h-10 w-10 text-yellow-600" />
            </div>
            <p className="text-xs text-yellow-600 mt-2">Awaiting mentor review</p>
          </div>
        </Card>

        <Card className="bg-red-50 border-red-200">
          <div className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-red-700">Rejected</p>
                <p className="text-3xl font-bold text-red-900 mt-1">{rejectedCount}</p>
              </div>
              <XCircle className="h-10 w-10 text-red-600" />
            </div>
            <p className="text-xs text-red-600 mt-2">Need resubmission</p>
          </div>
        </Card>
      </div>

      {/* Wells List */}
      <Card>
        <div className="p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Well Submissions</h2>
          
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
            </div>
          ) : wells.length === 0 ? (
            <div className="text-center py-12 border-2 border-dashed border-gray-200 rounded-lg">
              <MapPin className="mx-auto h-12 w-12 text-gray-300" />
              <h3 className="mt-2 text-sm font-medium text-gray-900">No wells submitted yet</h3>
              <p className="mt-1 text-sm text-gray-500">This student hasn't uploaded any wells</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {wells.map((well, idx) => {
                const status = getStatusConfig(well.mentorApprovalStatus || 'pending')
                const StatusIcon = status.icon
                
                return (
                  <div key={well._id} className={`border-2 ${status.border} rounded-lg overflow-hidden hover:shadow-lg transition-shadow`}>
                    {/* Image */}
                    <div className="relative h-48 bg-gradient-to-br from-gray-100 to-gray-200">
                      {well.images?.[0] ? (
                        <img 
                          src={resolveMediaUrl(well.images[0])} 
                          alt="Well" 
                          className="w-full h-full object-cover"
                          onError={(e) => { e.target.style.display = 'none' }}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <ImageIcon className="h-16 w-16 text-gray-400" />
                        </div>
                      )}
                      
                      {/* Status Badge */}
                      <div className={`absolute top-3 right-3 ${status.bg} ${status.color} px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1 border ${status.border}`}>
                        <StatusIcon className="h-3.5 w-3.5" />
                        {status.label}
                      </div>

                      {/* Well Number */}
                      <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-sm px-3 py-1 rounded-full text-xs font-bold text-gray-900">
                        Well #{idx + 1}
                      </div>
                    </div>

                    {/* Content */}
                    <div className="p-4">
                      <div className="flex items-start gap-2 mb-3">
                        <MapPin className="h-4 w-4 text-gray-400 mt-0.5 flex-shrink-0" />
                        <p className="text-sm text-gray-900 font-medium line-clamp-2">
                          {well.address || 'Location not specified'}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 mb-3 text-xs">
                        <div className="bg-gray-50 px-2 py-1.5 rounded">
                          <p className="text-gray-500">Type</p>
                          <p className="font-semibold text-gray-900 capitalize">{well.wellType || '—'}</p>
                        </div>
                        <div className="bg-gray-50 px-2 py-1.5 rounded">
                          <p className="text-gray-500">Status</p>
                          <p className="font-semibold text-gray-900 capitalize">{well.operationalStatus || '—'}</p>
                        </div>
                        <div className="bg-gray-50 px-2 py-1.5 rounded flex items-center gap-1">
                          <Ruler className="h-3 w-3 text-gray-400" />
                          <div>
                            <p className="text-gray-500">Depth</p>
                            <p className="font-semibold text-gray-900">{well.depth || '—'}m</p>
                          </div>
                        </div>
                        <div className="bg-gray-50 px-2 py-1.5 rounded flex items-center gap-1">
                          <Droplets className="h-3 w-3 text-blue-400" />
                          <div>
                            <p className="text-gray-500">Water Level</p>
                            <p className="font-semibold text-gray-900">{well.waterLevel || '—'}m</p>
                          </div>
                        </div>
                      </div>

                      {/* Risk Indicators */}
                      {well.riskIndicators && well.riskIndicators.length > 0 && (
                        <div className="mb-3">
                          <div className="flex flex-wrap gap-1">
                            {well.riskIndicators.slice(0, 2).map((risk, riskIdx) => (
                              <span key={riskIdx} className="px-2 py-0.5 rounded text-xs bg-red-100 text-red-700 font-medium flex items-center gap-1">
                                <AlertTriangle className="h-3 w-3" />
                                {RISK_LABELS[risk] || risk}
                              </span>
                            ))}
                            {well.riskIndicators.length > 2 && (
                              <span className="px-2 py-0.5 rounded text-xs bg-gray-100 text-gray-600 font-medium">
                                +{well.riskIndicators.length - 2} more
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Metadata */}
                      <div className="flex items-center justify-between text-xs text-gray-500 mb-3">
                        <span className="flex items-center gap-1">
                          <ImageIcon className="h-3 w-3" />
                          {well.images?.length || 0} images
                        </span>
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {new Date(well.createdAt).toLocaleDateString('en-IN')}
                        </span>
                      </div>

                      {/* View Button */}
                      <Button 
                        size="sm" 
                        variant="outline" 
                        className="w-full"
                        onClick={() => navigate(`/wells/${well._id}`)}
                      >
                        <Eye className="h-3.5 w-3.5 mr-1.5" />
                        View Full Details
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </Card>
    </div>
  )
}
