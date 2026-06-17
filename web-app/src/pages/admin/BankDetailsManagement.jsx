import { useState, useEffect } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { bankDetailsAPI } from '../../services/api'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { 
  Download, 
  Loader2, 
  Search, 
  FileText,
  CreditCard,
  Eye,
  X,
  User,
  Mail,
  MapPin,
  Users,
  CheckCircle
} from 'lucide-react'
import toast from 'react-hot-toast'

export default function BankDetailsManagement() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [students, setStudents] = useState([])
  const [mentors, setMentors] = useState([])
  const [activeTab, setActiveTab] = useState('students')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedStudent, setSelectedStudent] = useState(null)
  const [selectedMentor, setSelectedMentor] = useState(null)
  const [viewModalOpen, setViewModalOpen] = useState(false)

  useEffect(() => {
    if (activeTab === 'students') {
      loadStudentBankDetails()
    } else {
      loadMentorBankDetails()
    }
  }, [activeTab])

  const loadStudentBankDetails = async () => {
    setLoading(true)
    try {
      const response = await bankDetailsAPI.getAllBankDetails()
      setStudents(response.data?.data?.students || [])
    } catch (error) {
      console.error('Load error:', error)
      toast.error('Failed to load student bank details')
    } finally {
      setLoading(false)
    }
  }

  const loadMentorBankDetails = async () => {
    setLoading(true)
    try {
      const response = await bankDetailsAPI.getAllMentorBankDetails()
      setMentors(response.data?.data?.mentors || [])
    } catch (error) {
      console.error('Load error:', error)
      toast.error('Failed to load mentor bank details')
    } finally {
      setLoading(false)
    }
  }

  const handleExport = async () => {
    setExporting(true)
    try {
      const response = activeTab === 'students' 
        ? await bankDetailsAPI.exportBankDetails()
        : await bankDetailsAPI.exportMentorBankDetails()
      
      const url = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `${activeTab}-bank-details-${Date.now()}.xlsx`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      
      toast.success('Bank details exported successfully')
    } catch (error) {
      console.error('Export error:', error)
      toast.error('Failed to export bank details')
    } finally {
      setExporting(false)
    }
  }

  const handleViewDetails = (item) => {
    if (activeTab === 'students') {
      setSelectedStudent(item)
    } else {
      setSelectedMentor(item)
    }
    setViewModalOpen(true)
  }

  const filteredStudents = students.filter(student => {
    const searchLower = searchTerm.toLowerCase()
    return (
      student.name?.toLowerCase().includes(searchLower) ||
      student.email?.toLowerCase().includes(searchLower) ||
      student.bankDetails?.email?.toLowerCase().includes(searchLower) ||
      student.bankDetails?.accountNumber?.includes(searchLower) ||
      student.bankDetails?.ifscCode?.toLowerCase().includes(searchLower)
    )
  })

  const filteredMentors = mentors.filter(mentor => {
    const searchLower = searchTerm.toLowerCase()
    return (
      mentor.name?.toLowerCase().includes(searchLower) ||
      mentor.email?.toLowerCase().includes(searchLower) ||
      mentor.bankDetails?.email?.toLowerCase().includes(searchLower) ||
      mentor.bankDetails?.accountNumber?.includes(searchLower) ||
      mentor.bankDetails?.ifscCode?.toLowerCase().includes(searchLower)
    )
  })

  if (user.role !== 'admin' && user.role !== 'superadmin') {
    return (
      <div className="text-center py-12">
        <CreditCard className="mx-auto h-12 w-12 text-red-400" />
        <h3 className="mt-2 text-sm font-medium text-gray-900">Access Denied</h3>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* View Modal */}
      {viewModalOpen && (selectedStudent || selectedMentor) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setViewModalOpen(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden animate-in fade-in zoom-in duration-200" onClick={e => e.stopPropagation()}>
            {/* Header with gradient */}
            <div className="relative p-6 bg-gradient-to-r from-blue-600 to-indigo-600 text-white">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="h-16 w-16 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center border-2 border-white/30">
                    <CreditCard className="h-8 w-8 text-white" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold">Bank Account Details</h2>
                    <p className="text-blue-100 mt-1 flex items-center gap-2">
                      <User className="h-4 w-4" />
                      {activeTab === 'students' ? selectedStudent?.name : selectedMentor?.name}
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setViewModalOpen(false)} 
                  className="p-2 rounded-full hover:bg-white/20 transition-colors"
                >
                  <X className="h-6 w-6 text-white" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto max-h-[calc(90vh-180px)] bg-gray-50">
              {activeTab === 'students' ? (
                <div className="space-y-6">
                  {/* Personal Information Card */}
                  <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                      <User className="h-5 w-5 text-blue-600" />
                      Personal Information
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="bg-blue-50 rounded-lg p-4 border border-blue-100">
                        <label className="text-xs font-semibold text-blue-600 uppercase tracking-wide flex items-center gap-1">
                          <User className="h-3 w-3" />
                          Student Name
                        </label>
                        <p className="mt-2 text-sm font-medium text-gray-900">{selectedStudent?.name || '—'}</p>
                      </div>
                      <div className="bg-purple-50 rounded-lg p-4 border border-purple-100">
                        <label className="text-xs font-semibold text-purple-600 uppercase tracking-wide flex items-center gap-1">
                          <Mail className="h-3 w-3" />
                          Student Email
                        </label>
                        <p className="mt-2 text-sm text-gray-900 break-all">{selectedStudent?.email || '—'}</p>
                      </div>
                      <div className="bg-green-50 rounded-lg p-4 border border-green-100">
                        <label className="text-xs font-semibold text-green-600 uppercase tracking-wide">Account Holder</label>
                        <p className="mt-2 text-sm font-medium text-gray-900">{selectedStudent?.bankDetails?.accountHolderName || '—'}</p>
                      </div>
                      <div className="bg-orange-50 rounded-lg p-4 border border-orange-100">
                        <label className="text-xs font-semibold text-orange-600 uppercase tracking-wide">Father's Name</label>
                        <p className="mt-2 text-sm text-gray-900">{selectedStudent?.bankDetails?.fatherName || '—'}</p>
                      </div>
                      <div className="bg-indigo-50 rounded-lg p-4 border border-indigo-100">
                        <label className="text-xs font-semibold text-indigo-600 uppercase tracking-wide flex items-center gap-1">
                          <Mail className="h-3 w-3" />
                          Bank Email
                        </label>
                        <p className="mt-2 text-sm text-gray-900 break-all">{selectedStudent?.bankDetails?.email || '—'}</p>
                      </div>
                      <div className="bg-pink-50 rounded-lg p-4 border border-pink-100">
                        <label className="text-xs font-semibold text-pink-600 uppercase tracking-wide flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          Wells Progress
                        </label>
                        <p className="mt-2 text-lg font-bold text-gray-900">{selectedStudent?.wellsSubmitted || 0} / 5</p>
                      </div>
                    </div>
                  </div>

                  {/* Bank Details Card */}
                  <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                      <CreditCard className="h-5 w-5 text-green-600" />
                      Bank Account Details
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-lg p-4 border border-green-200">
                        <label className="text-xs font-semibold text-green-700 uppercase tracking-wide">Account Number</label>
                        <p className="mt-2 text-lg font-mono font-bold text-gray-900">{selectedStudent?.bankDetails?.accountNumber || '—'}</p>
                      </div>
                      <div className="bg-gradient-to-br from-blue-50 to-cyan-50 rounded-lg p-4 border border-blue-200">
                        <label className="text-xs font-semibold text-blue-700 uppercase tracking-wide">IFSC Code</label>
                        <p className="mt-2 text-lg font-mono font-bold text-gray-900">{selectedStudent?.bankDetails?.ifscCode || '—'}</p>
                      </div>
                      <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                        <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Bank Name</label>
                        <p className="mt-2 text-sm font-medium text-gray-900">{selectedStudent?.bankDetails?.bankName || '—'}</p>
                      </div>
                      <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                        <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Branch Name</label>
                        <p className="mt-2 text-sm text-gray-900">{selectedStudent?.bankDetails?.branchName || '—'}</p>
                      </div>
                    </div>
                  </div>

                  {/* Documents Card */}
                  <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                      <FileText className="h-5 w-5 text-orange-600" />
                      Uploaded Documents
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <label className="text-sm font-semibold text-gray-700 mb-3 block flex items-center gap-2">
                          <FileText className="h-4 w-4 text-blue-600" />
                          Passbook Image
                        </label>
                        {selectedStudent?.bankDetails?.passbookImage ? (
                          <div className="relative group">
                            <img 
                              src={`${import.meta.env.VITE_API_URL?.replace('/api', '') || ''}/${selectedStudent.bankDetails.passbookImage}`}
                              alt="Passbook"
                              className="w-full h-56 object-contain border-2 border-gray-200 rounded-xl bg-gray-50 hover:border-blue-400 transition-colors"
                            />
                            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 rounded-xl transition-colors" />
                          </div>
                        ) : (
                          <div className="w-full h-56 bg-gradient-to-br from-gray-100 to-gray-200 rounded-xl flex flex-col items-center justify-center border-2 border-dashed border-gray-300">
                            <FileText className="h-16 w-16 text-gray-400 mb-2" />
                            <p className="text-sm text-gray-500">No image uploaded</p>
                          </div>
                        )}
                      </div>
                      <div>
                        <label className="text-sm font-semibold text-gray-700 mb-3 block flex items-center gap-2">
                          <CreditCard className="h-4 w-4 text-green-600" />
                          ID Card Image
                        </label>
                        {selectedStudent?.bankDetails?.idCardImage ? (
                          <div className="relative group">
                            <img 
                              src={`${import.meta.env.VITE_API_URL?.replace('/api', '') || ''}/${selectedStudent.bankDetails.idCardImage}`}
                              alt="ID Card"
                              className="w-full h-56 object-contain border-2 border-gray-200 rounded-xl bg-gray-50 hover:border-green-400 transition-colors"
                            />
                            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 rounded-xl transition-colors" />
                          </div>
                        ) : (
                          <div className="w-full h-56 bg-gradient-to-br from-gray-100 to-gray-200 rounded-xl flex flex-col items-center justify-center border-2 border-dashed border-gray-300">
                            <CreditCard className="h-16 w-16 text-gray-400 mb-2" />
                            <p className="text-sm text-gray-500">No image uploaded</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Personal Information Card */}
                  <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                      <User className="h-5 w-5 text-blue-600" />
                      Personal Information
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="bg-blue-50 rounded-lg p-4 border border-blue-100">
                        <label className="text-xs font-semibold text-blue-600 uppercase tracking-wide flex items-center gap-1">
                          <User className="h-3 w-3" />
                          Mentor Name
                        </label>
                        <p className="mt-2 text-sm font-medium text-gray-900">{selectedMentor?.name || '—'}</p>
                      </div>
                      <div className="bg-purple-50 rounded-lg p-4 border border-purple-100">
                        <label className="text-xs font-semibold text-purple-600 uppercase tracking-wide flex items-center gap-1">
                          <Mail className="h-3 w-3" />
                          Mentor Email
                        </label>
                        <p className="mt-2 text-sm text-gray-900 break-all">{selectedMentor?.email || '—'}</p>
                      </div>
                      <div className="bg-green-50 rounded-lg p-4 border border-green-100">
                        <label className="text-xs font-semibold text-green-600 uppercase tracking-wide">Account Holder</label>
                        <p className="mt-2 text-sm font-medium text-gray-900">{selectedMentor?.bankDetails?.accountHolderName || '—'}</p>
                      </div>
                      <div className="bg-orange-50 rounded-lg p-4 border border-orange-100">
                        <label className="text-xs font-semibold text-orange-600 uppercase tracking-wide">Father's Name</label>
                        <p className="mt-2 text-sm text-gray-900">{selectedMentor?.bankDetails?.fatherName || '—'}</p>
                      </div>
                      <div className="bg-indigo-50 rounded-lg p-4 border border-indigo-100">
                        <label className="text-xs font-semibold text-indigo-600 uppercase tracking-wide flex items-center gap-1">
                          <Mail className="h-3 w-3" />
                          Bank Email
                        </label>
                        <p className="mt-2 text-sm text-gray-900 break-all">{selectedMentor?.bankDetails?.email || '—'}</p>
                      </div>
                      <div className="bg-pink-50 rounded-lg p-4 border border-pink-100">
                        <label className="text-xs font-semibold text-pink-600 uppercase tracking-wide flex items-center gap-1">
                          <Users className="h-3 w-3" />
                          Students Assigned
                        </label>
                        <p className="mt-2 text-lg font-bold text-blue-700">{selectedMentor?.studentsAssigned || 0}</p>
                      </div>
                      <div className="bg-teal-50 rounded-lg p-4 border border-teal-100 md:col-span-2">
                        <label className="text-xs font-semibold text-teal-600 uppercase tracking-wide flex items-center gap-1">
                          <CheckCircle className="h-3 w-3" />
                          Wells Reviewed
                        </label>
                        <p className="mt-2 text-lg font-bold text-green-700">{selectedMentor?.wellsReviewed || 0}</p>
                      </div>
                    </div>
                  </div>

                  {/* Bank Details Card */}
                  <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                      <CreditCard className="h-5 w-5 text-green-600" />
                      Bank Account Details
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-lg p-4 border border-green-200">
                        <label className="text-xs font-semibold text-green-700 uppercase tracking-wide">Account Number</label>
                        <p className="mt-2 text-lg font-mono font-bold text-gray-900">{selectedMentor?.bankDetails?.accountNumber || '—'}</p>
                      </div>
                      <div className="bg-gradient-to-br from-blue-50 to-cyan-50 rounded-lg p-4 border border-blue-200">
                        <label className="text-xs font-semibold text-blue-700 uppercase tracking-wide">IFSC Code</label>
                        <p className="mt-2 text-lg font-mono font-bold text-gray-900">{selectedMentor?.bankDetails?.ifscCode || '—'}</p>
                      </div>
                      <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                        <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Bank Name</label>
                        <p className="mt-2 text-sm font-medium text-gray-900">{selectedMentor?.bankDetails?.bankName || '—'}</p>
                      </div>
                      <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                        <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Branch Name</label>
                        <p className="mt-2 text-sm text-gray-900">{selectedMentor?.bankDetails?.branchName || '—'}</p>
                      </div>
                    </div>
                  </div>

                  {/* Documents Card */}
                  <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                      <FileText className="h-5 w-5 text-orange-600" />
                      Uploaded Documents
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <label className="text-sm font-semibold text-gray-700 mb-3 block flex items-center gap-2">
                          <FileText className="h-4 w-4 text-blue-600" />
                          Passbook Image
                        </label>
                        {selectedMentor?.bankDetails?.passbookImage ? (
                          <div className="relative group">
                            <img 
                              src={`${import.meta.env.VITE_API_URL?.replace('/api', '') || ''}/${selectedMentor.bankDetails.passbookImage}`}
                              alt="Passbook"
                              className="w-full h-56 object-contain border-2 border-gray-200 rounded-xl bg-gray-50 hover:border-blue-400 transition-colors"
                            />
                            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 rounded-xl transition-colors" />
                          </div>
                        ) : (
                          <div className="w-full h-56 bg-gradient-to-br from-gray-100 to-gray-200 rounded-xl flex flex-col items-center justify-center border-2 border-dashed border-gray-300">
                            <FileText className="h-16 w-16 text-gray-400 mb-2" />
                            <p className="text-sm text-gray-500">No image uploaded</p>
                          </div>
                        )}
                      </div>
                      <div>
                        <label className="text-sm font-semibold text-gray-700 mb-3 block flex items-center gap-2">
                          <CreditCard className="h-4 w-4 text-green-600" />
                          ID Card Image
                        </label>
                        {selectedMentor?.bankDetails?.idCardImage ? (
                          <div className="relative group">
                            <img 
                              src={`${import.meta.env.VITE_API_URL?.replace('/api', '') || ''}/${selectedMentor.bankDetails.idCardImage}`}
                              alt="ID Card"
                              className="w-full h-56 object-contain border-2 border-gray-200 rounded-xl bg-gray-50 hover:border-green-400 transition-colors"
                            />
                            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 rounded-xl transition-colors" />
                          </div>
                        ) : (
                          <div className="w-full h-56 bg-gradient-to-br from-gray-100 to-gray-200 rounded-xl flex flex-col items-center justify-center border-2 border-dashed border-gray-300">
                            <CreditCard className="h-16 w-16 text-gray-400 mb-2" />
                            <p className="text-sm text-gray-500">No image uploaded</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 p-6 border-t bg-white">
              <Button variant="outline" onClick={() => setViewModalOpen(false)} className="px-6">
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Bank Details Management</h1>
          <p className="mt-1 text-sm text-gray-500">
            View and verify {activeTab === 'students' ? 'student' : 'mentor'} bank account details
          </p>
        </div>
        <Button onClick={handleExport} disabled={exporting || (activeTab === 'students' ? students.length === 0 : mentors.length === 0)}>
          {exporting ? (
            <><Loader2 className="h-4 w-4 animate-spin mr-2" />Exporting...</>
          ) : (
            <><Download className="h-4 w-4 mr-2" />Export to Excel</>
          )}
        </Button>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="-mb-px flex space-x-8">
          <button
            onClick={() => setActiveTab('students')}
            className={`${
              activeTab === 'students'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm transition-colors`}
          >
            Students
            {students.length > 0 && (
              <span className={`ml-2 py-0.5 px-2 rounded-full text-xs ${
                activeTab === 'students' ? 'bg-blue-100 text-blue-600' : 'bg-gray-100 text-gray-600'
              }`}>
                {students.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('mentors')}
            className={`${
              activeTab === 'mentors'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm transition-colors`}
          >
            Mentors
            {mentors.length > 0 && (
              <span className={`ml-2 py-0.5 px-2 rounded-full text-xs ${
                activeTab === 'mentors' ? 'bg-blue-100 text-blue-600' : 'bg-gray-100 text-gray-600'
              }`}>
                {mentors.length}
              </span>
            )}
          </button>
        </nav>
      </div>

      <Card>
        <div className="p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex-1 min-w-[200px]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by name, email, account number..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          <div className="text-sm text-gray-600">
            Total: {activeTab === 'students' ? filteredStudents.length : filteredMentors.length} {activeTab === 'students' ? 'students' : 'mentors'}
          </div>
        </div>
      </Card>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
        </div>
      ) : activeTab === 'students' ? (
        filteredStudents.length === 0 ? (
          <Card>
            <div className="text-center py-12">
              <CreditCard className="mx-auto h-12 w-12 text-gray-300" />
              <h3 className="mt-2 text-sm font-medium text-gray-900">No bank details found</h3>
              <p className="mt-1 text-sm text-gray-500">Students will appear here after submitting bank details</p>
            </div>
          </Card>
        ) : (
          <Card>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Student</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Student Email</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Father Name</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Bank Email</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Account Number</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">IFSC Code</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Bank</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Wells</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Action</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredStudents.map(student => {
                    const wellsCount = student.wellsSubmitted || 0
                    let rowBgColor = ''
                    if (wellsCount === 5) rowBgColor = 'bg-green-50'
                    else if (wellsCount >= 3) rowBgColor = 'bg-yellow-50'
                    else if (wellsCount >= 1) rowBgColor = 'bg-red-50'
                    
                    return (
                      <tr key={student._id} className={`hover:bg-gray-100 ${rowBgColor}`}>
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">{student.name}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">{student.email}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{student.bankDetails?.fatherName || '—'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{student.bankDetails?.email || '—'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{student.bankDetails?.accountNumber || '—'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{student.bankDetails?.ifscCode || '—'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{student.bankDetails?.bankName || '—'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-center">
                          <span className={`font-semibold ${
                            wellsCount === 5 ? 'text-green-700' :
                            wellsCount >= 3 ? 'text-yellow-700' :
                            wellsCount >= 1 ? 'text-red-700' : 'text-gray-500'
                          }`}>{wellsCount} / 5</span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Button size="sm" variant="outline" onClick={() => handleViewDetails(student)}>
                            <Eye className="h-4 w-4 mr-1" />View
                          </Button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : (
        filteredMentors.length === 0 ? (
          <Card>
            <div className="text-center py-12">
              <CreditCard className="mx-auto h-12 w-12 text-gray-300" />
              <h3 className="mt-2 text-sm font-medium text-gray-900">No bank details found</h3>
              <p className="mt-1 text-sm text-gray-500">Mentors will appear here after submitting bank details</p>
            </div>
          </Card>
        ) : (
          <Card>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Mentor</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Mentor Email</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Father Name</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Bank Email</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Account Number</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">IFSC Code</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Bank</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Students</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Wells Reviewed</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Action</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredMentors.map(mentor => (
                    <tr key={mentor._id} className="hover:bg-gray-100">
                      <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">{mentor.name}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">{mentor.email}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{mentor.bankDetails?.fatherName || '—'}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{mentor.bankDetails?.email || '—'}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{mentor.bankDetails?.accountNumber || '—'}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{mentor.bankDetails?.ifscCode || '—'}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{mentor.bankDetails?.bankName || '—'}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-center">
                        <span className="font-semibold text-blue-700">{mentor.studentsAssigned || 0}</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-center">
                        <span className="font-semibold text-green-700">{mentor.wellsReviewed || 0}</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Button size="sm" variant="outline" onClick={() => handleViewDetails(mentor)}>
                          <Eye className="h-4 w-4 mr-1" />View
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      )}
    </div>
  )
}
