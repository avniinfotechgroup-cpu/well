import { useState, useEffect, useCallback, useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAPI } from '../../hooks/useAPI'
import { wellsAPI, adminAPI } from '../../services/api'
import { getStandardStateOptions, statesMatch } from '../../utils/indianStates'
import { LoadingSpinner } from '../../components/ui/LoadingSpinner'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { motion, AnimatePresence } from 'framer-motion'
import {
  MapPin, Search, Eye, CheckCircle, XCircle,
  RefreshCw, Camera, Calendar,
  ArrowLeft, User, Pencil, Download,
  X, Save, AlertTriangle, FileSpreadsheet, Filter,
  ChevronDown, ChevronRight, Users, UserCheck, Mail, Phone, Building2
} from 'lucide-react'
import { clsx } from 'clsx'
import toast from 'react-hot-toast'

const cardVariants = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 260, damping: 22 } },
}

const WELL_TYPES = ['stepwell', 'dug', 'ring-well', 'open-well', 'artesian']
const OPERATIONAL_STATUSES = ['functional', 'non-functional', 'partially-functional']
const PRIMARY_USAGES = ['domestic', 'irrigation', 'industrial', 'commercial']
const OWNERSHIPS = ['private', 'community', 'government']
const RISK_INDICATOR_OPTIONS = ['Pollution Nearby', 'Encroachment Nearby', 'Industrial Activity Nearby', 'Waste Dump Around']
const RISK_LABELS = {
  // New values (stored directly as labels)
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

function getWellCoordinates(well) {
  const latitude = Number(well?.latitude ?? well?.geoLocation?.coordinates?.[1])
  const longitude = Number(well?.longitude ?? well?.geoLocation?.coordinates?.[0])

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null

  return { latitude, longitude }
}

function getStudentContact(student) {
  return (
    student?.phone
    || student?.student_contact
    || student?.profile?.phone
    || student?.aicteProfile?.student_contact
    || student?.aicteProfile?.student_mobile
    || ''
  )
}

function getStudentCity(student) {
  return (
    student?.city
    || student?.aicteProfile?.student_city
    || student?.aicteProfile?.institute_location
    || ''
  )
}

function getStudentState(student) {
  return student?.state || student?.aicteProfile?.student_state || ''
}

function StudentProfileModal({ student, onClose }) {
  const details = [
    { label: 'Full Name', value: student.name, icon: User },
    { label: 'Email', value: student.email, icon: Mail },
    {
      label: 'Contact',
      value: getStudentContact(student),
      icon: Phone,
    },
    { label: 'State', value: getStudentState(student), icon: MapPin },
    { label: 'City', value: getStudentCity(student), icon: MapPin },
    {
      label: 'Institute',
      value: student.institutionName || student.institutionId?.replace(/^AICTE[-_]?/i, ''),
      icon: Building2,
    },
  ]

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 14 }}
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="student-profile-title"
      >
        <div className="relative bg-gradient-to-r from-blue-700 via-blue-600 to-cyan-500 px-6 py-6 text-white">
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2 transition hover:bg-white/25"
            aria-label="Close student profile"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-4 pr-10">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/20 text-2xl font-bold ring-1 ring-white/30">
              {student.name?.charAt(0)?.toUpperCase() || 'S'}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-100">Student Profile</p>
              <h2 id="student-profile-title" className="mt-1 text-2xl font-bold">{student.name || 'Student'}</h2>
            </div>
          </div>
        </div>

        <div className="grid gap-3 p-6 sm:grid-cols-2">
          {details.map(({ label, value, icon: Icon }) => (
            <div key={label} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <Icon className="h-4 w-4 text-blue-600" />
                {label}
              </div>
              <p className="mt-2 break-words text-sm font-semibold text-slate-900">
                {String(value || '').trim() || 'Not available'}
              </p>
            </div>
          ))}
        </div>
      </motion.div>
    </div>
  )
}

function RejectModal({ well, onClose, onConfirm, busy }) {
  const [remarks, setRemarks] = useState('')
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-6" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2 rounded-full bg-red-100"><XCircle className="h-5 w-5 text-red-600" /></div>
          <h2 className="text-lg font-semibold text-gray-900">Reject Well #{well._id?.slice(-6).toUpperCase()}</h2>
        </div>
        <p className="text-sm text-gray-500 mb-4">Provide a reason for rejecting this well (optional).</p>
        <textarea
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-red-400 outline-none resize-none"
          rows={3} placeholder="Rejection reason..." value={remarks}
          onChange={e => setRemarks(e.target.value)} />
        <div className="flex justify-end gap-2 mt-4">
          <Button variant="outline" size="sm" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button size="sm" className="bg-red-600 hover:bg-red-700 text-white" onClick={() => onConfirm(remarks, well.studentId)} disabled={busy}>
            {busy ? 'Rejecting…' : 'Reject Well'}
          </Button>
        </div>
      </div>
    </div>
  )
}

function EditWellModal({ well, onClose, onSaved }) {
  const [form, setForm] = useState({
    operationalStatus: well.operationalStatus || '',
    depth: well.depth ?? '',
    waterLevel: well.waterLevel ?? '',
    wellType: well.wellType || '',
    primaryUsage: well.primaryUsage || '',
    ownership: well.ownership || '',
    riskIndicators: well.riskIndicators || [],
    communityNotes: well.communityNotes || '',
  })
  const [saving, setSaving] = useState(false)

  const set = (key, val) => setForm(f => ({ ...f, [key]: val }))

  const toggleRisk = (r) => set('riskIndicators',
    form.riskIndicators.includes(r)
      ? form.riskIndicators.filter(x => x !== r)
      : [...form.riskIndicators, r])

  const handleSave = async () => {
    setSaving(true)
    try {
      // Prepare update payload - only include fields that have valid values
      const payload = {}

      // Required fields - only add if not empty
      if (form.operationalStatus && form.operationalStatus.trim()) {
        payload.operationalStatus = form.operationalStatus
      }
      if (form.wellType && form.wellType.trim()) {
        payload.wellType = form.wellType
      }
      if (form.primaryUsage && form.primaryUsage.trim()) {
        payload.primaryUsage = form.primaryUsage
      }
      if (form.ownership && form.ownership.trim()) {
        payload.ownership = form.ownership
      }
      if (form.communityNotes && form.communityNotes.trim()) {
        payload.communityNotes = form.communityNotes
      }

      // Risk indicators - always include (can be empty array)
      payload.riskIndicators = form.riskIndicators || []

      // Only include depth if it's a valid number
      const depthNum = parseFloat(form.depth)
      if (!isNaN(depthNum) && depthNum > 0) {
        payload.depth = depthNum
      }

      // Only include waterLevel if it's a valid number
      const waterLevelNum = parseFloat(form.waterLevel)
      if (!isNaN(waterLevelNum) && waterLevelNum >= 0) {
        payload.waterLevel = waterLevelNum
      }

      console.log('📤 [Edit Well] Sending payload:', payload)

      await adminAPI.updateWell(well._id, payload)
      toast.success('Well updated successfully')
      onSaved()
    } catch (err) {
      console.error('❌ [Edit Well] Error:', err)
      const errorMsg = err.response?.data?.message || err.response?.data?.error || 'Failed to update well'
      toast.error(errorMsg)
    } finally {
      setSaving(false)
    }
  }

  const field = 'w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-primary-400 outline-none'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 overflow-y-auto py-8" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg mx-4 p-6" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-full bg-blue-100"><Pencil className="h-4 w-4 text-blue-600" /></div>
            <h2 className="text-lg font-semibold text-gray-900">Edit Well #{well._id?.slice(-6).toUpperCase()}</h2>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Well Type</label>
              <select className={field} value={form.wellType} onChange={e => set('wellType', e.target.value)}>
                {WELL_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Operational Status</label>
              <select className={field} value={form.operationalStatus} onChange={e => set('operationalStatus', e.target.value)}>
                {OPERATIONAL_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Depth (m)</label>
              <input type="number" step="0.1" min="0.1" className={field} value={form.depth}
                onChange={e => set('depth', e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Water Level (m)</label>
              <input type="number" step="0.1" min="0" className={field} value={form.waterLevel}
                onChange={e => set('waterLevel', e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Primary Usage</label>
              <select className={field} value={form.primaryUsage} onChange={e => set('primaryUsage', e.target.value)}>
                {PRIMARY_USAGES.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Ownership</label>
              <select className={field} value={form.ownership} onChange={e => set('ownership', e.target.value)}>
                {OWNERSHIPS.map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1.5">Risk Indicators</label>
            <div className="flex flex-wrap gap-2">
              {RISK_INDICATOR_OPTIONS.map(r => (
                <button key={r} type="button" onClick={() => toggleRisk(r)}
                  className={clsx('px-3 py-1 rounded-full text-xs font-medium border transition-colors',
                    form.riskIndicators.includes(r)
                      ? 'bg-red-100 text-red-700 border-red-300'
                      : 'bg-gray-50 text-gray-600 border-gray-200 hover:border-red-200')}>
                  {RISK_LABELS[r]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Community Notes</label>
            <textarea className={field + ' resize-none'} rows={3} value={form.communityNotes}
              onChange={e => set('communityNotes', e.target.value)} placeholder="Optional notes..." />
          </div>
        </div>

        <div className="flex justify-end gap-2 mt-5 pt-4 border-t">
          <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button size="sm" onClick={handleSave} disabled={saving}>
            <Save className="h-3.5 w-3.5 mr-1.5" />
            {saving ? 'Saving…' : 'Save Changes'}
          </Button>
        </div>
      </div>
    </div>
  )
}

function ExportModal({ onClose, onExport, exporting }) {
  const [opts, setOpts] = useState({
    status: 'all',
    instituteName: '',
  })
  const set = (k, v) => setOpts(o => ({ ...o, [k]: v }))
  const field = 'w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-primary-400 outline-none'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-6" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-full bg-green-100"><FileSpreadsheet className="h-5 w-5 text-green-600" /></div>
            <h2 className="text-lg font-semibold text-gray-900">Export Excel</h2>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 text-gray-400"><X className="h-5 w-5" /></button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Approval Status</label>
            <select className={field} value={opts.status} onChange={e => set('status', e.target.value)}>
              <option value="all">All Wells</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Institute Name <span className="text-gray-400">(optional)</span>
            </label>
            <input type="text" className={field}
              placeholder="Search by institute name or institute ID"
              value={opts.instituteName} onChange={e => set('instituteName', e.target.value)} />
          </div>
        </div>

        <div className="flex justify-end gap-2 mt-6 pt-4 border-t">
          <Button variant="outline" size="sm" onClick={onClose} disabled={exporting}>Cancel</Button>
          <Button size="sm" onClick={() => onExport(opts)} disabled={exporting}>
            <Download className={`h-3.5 w-3.5 mr-1.5 ${exporting ? 'animate-bounce' : ''}`} />
            {exporting ? 'Exporting…' : 'Download Excel'}
          </Button>
        </div>
      </div>
    </div>
  )
}

export default function AdminAllWells() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { loading, execute } = useAPI()
  const statusFromUrl = searchParams.get('status')
  const initialStatusFilter = ['pending', 'approved', 'rejected'].includes(statusFromUrl) ? statusFromUrl : 'all'

  const [students, setStudents]     = useState([])  // Changed from wells to students
  const [expandedStudents, setExpandedStudents] = useState(new Set())  // Track expanded students
  const [totalCount, setTotalCount] = useState(0)
  const [searchTerm, setSearchTerm] = useState('')
  const [inputValue, setInputValue] = useState('')
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter)  // Filter by well status
  const [stateFilter, setStateFilter] = useState('all')
  const stateOptions = useMemo(() => getStandardStateOptions(), [])
  const [pagination, setPagination] = useState({ page: 1, limit: 12, total: 0 })

  // Get student filter from URL params
  const studentIdFromUrl = searchParams.get('studentId')
  const studentNameFromUrl = searchParams.get('studentName')

  // Action state
  const [actionBusy, setActionBusy] = useState({})  // keyed by wellId
  const [rejectModal, setRejectModal] = useState(null)  // well object or null
  const [editModal, setEditModal]   = useState(null)  // well object or null
  const [exportModal, setExportModal] = useState(false)
  const [profileStudent, setProfileStudent] = useState(null)
  const [exporting, setExporting]   = useState(false)

  // Set search term from URL on mount
  useEffect(() => {
    if (studentIdFromUrl && studentNameFromUrl) {
      setSearchTerm(studentNameFromUrl)
      setInputValue(studentNameFromUrl)
    }
  }, [studentIdFromUrl, studentNameFromUrl])

  useEffect(() => {
    const nextStatus = ['pending', 'approved', 'rejected'].includes(statusFromUrl) ? statusFromUrl : 'all'
    setStatusFilter(nextStatus)
    setPagination(prev => ({ ...prev, page: 1 }))
  }, [statusFromUrl])

  const loadWells = useCallback(async (page = 1) => {
    const params = {
      page,
      limit: pagination.limit,
      ...(searchTerm && { search: searchTerm }),
      ...(statusFilter && statusFilter !== 'all' && { status: statusFilter }),
      ...(stateFilter && stateFilter !== 'all' && { state: stateFilter }),
    }
    const result = await execute(() => adminAPI.getStudentsWithWells(params))
    console.log('📊 [AdminAllWells Web] Full Result:', JSON.stringify(result, null, 2))
    if (result.success) {
      console.log('📊 [AdminAllWells Web] result.data:', result.data)
      // Backend returns: { success: true, data: { students: [...], pagination: {...} } }
      // After execute wrapper: result.data = { success: true, data: { students: [...], pagination: {...} } }
      const payload = result.data?.data  // Need to access nested data
      console.log('📊 [AdminAllWells Web] payload:', payload)
      const list = payload?.students || []
      const total = payload?.pagination?.total ?? 0
      console.log('📊 [AdminAllWells Web] Parsed - Students:', list.length, 'Total:', total)
      setStudents(list)
      setTotalCount(total)
      setPagination(prev => ({ ...prev, page, total: payload?.pagination?.total || 0 }))
    } else {
      console.error('📊 [AdminAllWells Web] API Error:', result.error)
    }
  }, [searchTerm, statusFilter, stateFilter, pagination.limit])

  useEffect(() => { loadWells(1) }, [searchTerm, statusFilter, stateFilter])

  const handleSearch = (e) => {
    e.preventDefault()
    setSearchTerm(inputValue.trim())
    setPagination(prev => ({ ...prev, page: 1 }))
  }

  const setBusy = (id, val) => setActionBusy(prev => ({ ...prev, [id]: val }))

  const handleApprove = async (well, studentId) => {
    if (!confirm(`Approve well #${well._id?.slice(-6).toUpperCase()}?`)) return
    setBusy(well._id, 'approving')
    try {
      await adminAPI.updateWellStatus(well._id, 'approved', '')
      toast.success('Well approved')
      // Update the well in the student's wells array
      setStudents(students => students.map(s => 
        s._id === studentId 
          ? { ...s, wells: s.wells.map(w => w._id === well._id ? { ...w, mentorApprovalStatus: 'approved' } : w) }
          : s
      ))
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to approve well')
    } finally {
      setBusy(well._id, null)
    }
  }

  const handleRejectConfirm = async (remarks) => {
    const well = rejectModal
    const studentId = well.studentId
    setBusy(well._id, 'rejecting')
    try {
      await adminAPI.updateWellStatus(well._id, 'rejected', remarks)
      toast.success('Well rejected')
      // Update the well in the student's wells array
      setStudents(students => students.map(s => 
        s._id === studentId 
          ? { ...s, wells: s.wells.map(w => w._id === well._id ? { ...w, mentorApprovalStatus: 'rejected' } : w) }
          : s
      ))
      setRejectModal(null)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to reject well')
    } finally {
      setBusy(well._id, null)
    }
  }

  const toggleStudent = (studentId) => {
    setExpandedStudents(prev => {
      const next = new Set(prev)
      if (next.has(studentId)) {
        next.delete(studentId)
      } else {
        next.add(studentId)
      }
      return next
    })
  }

  const handleExport = async (opts = {}) => {
    setExporting(true)
    setExportModal(false)
    try {
      const params = {}
      if (opts.status && opts.status !== 'all') params.status = opts.status
      if (stateFilter && stateFilter !== 'all') params.state = stateFilter
      if (opts.instituteName?.trim()) params.instituteName = opts.instituteName.trim()

      const resp = await adminAPI.exportWells(params)
      const url = window.URL.createObjectURL(new Blob([resp.data]))
      const a = document.createElement('a')
      a.href = url
      a.download = `wells_export_${new Date().toISOString().split('T')[0]}.xlsx`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
      toast.success('Export downloaded')
    } catch (err) {
      toast.error('Export failed')
    } finally {
      setExporting(false)
    }
  }

  const totalPages = Math.ceil(pagination.total / pagination.limit)

  return (
    <div className="space-y-6">
      {rejectModal && (
        <RejectModal
          well={rejectModal}
          onClose={() => setRejectModal(null)}
          onConfirm={handleRejectConfirm}
          busy={!!actionBusy[rejectModal._id]}
        />
      )}
      {editModal && (
        <EditWellModal
          well={editModal}
          onClose={() => setEditModal(null)}
          onSaved={() => { 
            setEditModal(null)
            // Refresh the students list to show updated well data
            loadWells(pagination.page)
          }}
        />
      )}
      {exportModal && (
        <ExportModal
          onClose={() => setExportModal(false)}
          onExport={handleExport}
          exporting={exporting}
        />
      )}
      <AnimatePresence>
        {profileStudent && (
          <StudentProfileModal
            student={profileStudent}
            onClose={() => setProfileStudent(null)}
          />
        )}
      </AnimatePresence>

      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard/admin')}
            className="p-2 rounded-lg hover:bg-gray-100 transition-colors text-gray-500 hover:text-gray-700">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Student Well Reports</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              <Users className="inline h-3.5 w-3.5 text-blue-500 mr-1" />
              {totalCount} students with wells
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setExportModal(true)} disabled={exporting}>
            <Download className={`h-4 w-4 mr-2 ${exporting ? 'animate-bounce' : ''}`} />
            {exporting ? 'Exporting…' : 'Export Excel'}
          </Button>
          <Button variant="outline" onClick={() => loadWells(pagination.page)} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </motion.div>

      {/* Stat card */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
        <div className="bg-white rounded-xl shadow-sm border-t-4 border-t-green-500 p-5 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-500 mb-1">Total Students with Wells</p>
            <p className="text-3xl font-bold text-gray-900">{totalCount}</p>
            <p className="text-xs text-gray-400 mt-1">Students who have uploaded wells</p>
          </div>
          <div className="p-3 rounded-lg bg-green-100">
            <Users className="h-7 w-7 text-green-600" />
          </div>
        </div>
      </motion.div>

      {/* Search bar */}
      <div className="flex flex-col lg:flex-row gap-2">
        <form onSubmit={handleSearch} className="flex gap-2 flex-1">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search by student name, email, institution..."
              value={inputValue}
              onChange={e => setInputValue(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
            />
          </div>
          <Button type="submit" size="sm">
            <Search className="h-4 w-4" />
          </Button>
          {searchTerm && (
            <Button type="button" size="sm" variant="outline"
              onClick={() => { setInputValue(''); setSearchTerm('') }}>
              Clear
            </Button>
          )}
        </form>
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
        >
          <option value="all">All Status</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
        <select
          value={stateFilter}
          onChange={e => setStateFilter(e.target.value)}
          className="min-w-[160px] px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
        >
          <option value="all">All States</option>
          {stateOptions.map((state) => (
            <option key={state.key} value={state.key}>{state.label}</option>
          ))}
        </select>
      </div>

      {/* Content */}
      <AnimatePresence mode="wait">
        {loading ? (
          <motion.div key="loader" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="flex justify-center py-20">
            <LoadingSpinner size="lg" />
          </motion.div>
        ) : students.length === 0 ? (
          <motion.div key="empty" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            className="text-center py-16 bg-white rounded-xl border">
            <Users className="mx-auto h-12 w-12 text-gray-300 mb-3" />
            <h3 className="font-semibold text-gray-700">No students found</h3>
            <p className="text-sm text-gray-400 mt-1">
              {searchTerm ? `No results for "${searchTerm}"` : 'No students with wells in the system yet.'}
            </p>
          </motion.div>
        ) : (
          <motion.div key="list" initial="hidden" animate="show"
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}
            className="space-y-3">
            {students.map((student) => {
              const isExpanded = expandedStudents.has(student._id)
              const totalWells = student.wellCount || 0
              const approvedCount = student.wells?.filter(w => w.mentorApprovalStatus === 'approved').length || 0
              const pendingCount = student.wells?.filter(w => w.mentorApprovalStatus === 'pending').length || 0
              const rejectedCount = student.wells?.filter(w => w.mentorApprovalStatus === 'rejected').length || 0
              const mentorName = student.mentorName || student.mentorId?.name || ''
              const studentContact = getStudentContact(student)

              return (
                <motion.div key={student._id} variants={cardVariants}>
                  <Card className="overflow-hidden hover:shadow-md transition-shadow">
                    {/* Student Header - Always Visible */}
                    <div 
                      className="p-4 sm:p-5 cursor-pointer hover:bg-gray-50 transition-colors"
                      onClick={() => toggleStudent(student._id)}
                    >
                      <div className="flex items-start gap-4">
                        {/* Avatar */}
                        <div className="w-12 h-12 sm:w-14 sm:h-14 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex-shrink-0 flex items-center justify-center text-white font-bold text-lg">
                          {student.name?.charAt(0).toUpperCase()}
                        </div>

                          {/* Student Info */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                            <button
                              type="button"
                              className="rounded font-semibold text-gray-900 text-base underline decoration-blue-300 decoration-2 underline-offset-4 transition-colors hover:text-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                              onClick={(event) => {
                                event.stopPropagation()
                                setProfileStudent(student)
                              }}
                              aria-label={`View ${student.name}'s profile`}
                            >
                              {student.name}
                            </button>
                            {isExpanded ? (
                              <ChevronDown className="h-5 w-5 text-gray-400" />
                            ) : (
                              <ChevronRight className="h-5 w-5 text-gray-400" />
                            )}
                          </div>

                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500 mb-2">
                            <span className="flex items-center gap-1">
                              <User className="h-3 w-3" />
                              {student.email}
                            </span>
                            {studentContact && (
                              <span className="flex items-center gap-1">
                                <Phone className="h-3 w-3" />
                                {studentContact}
                              </span>
                            )}
                            {student.institutionId && (
                              <span className="flex items-center gap-1">
                                <MapPin className="h-3 w-3" />
                                {student.institutionName || student.institutionId?.replace(/^AICTE-/i, '') || '—'}
                              </span>
                            )}
                            <span className={clsx(
                              'flex items-center gap-1',
                              mentorName ? 'text-emerald-700' : 'text-amber-700'
                            )}>
                              <UserCheck className="h-3 w-3" />
                              Mentor: {mentorName || 'Unassigned'}
                            </span>
                          </div>

                          {/* Well Stats */}
                          <div className="flex flex-wrap gap-2">
                            <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-medium">
                              {totalWells} Total Wells
                            </span>
                            {approvedCount > 0 && (
                              <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-green-50 text-green-700 border border-green-200 font-medium">
                                <CheckCircle className="h-3 w-3" />
                                {approvedCount} Approved
                              </span>
                            )}
                            {pendingCount > 0 && (
                              <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-yellow-50 text-yellow-700 border border-yellow-200 font-medium">
                                <AlertTriangle className="h-3 w-3" />
                                {pendingCount} Pending
                              </span>
                            )}
                            {rejectedCount > 0 && (
                              <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-red-50 text-red-700 border border-red-200 font-medium">
                                <XCircle className="h-3 w-3" />
                                {rejectedCount} Rejected
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Expanded Wells List */}
                    {isExpanded && student.wells && student.wells.length > 0 && (
                      <div className="border-t bg-gray-50">
                        <div className="p-4 space-y-3">
                          {student.wells.map((well, index) => {
                            const approvalStatus = well.mentorApprovalStatus || 'pending'
                            const coordinates = getWellCoordinates(well)
                            const badgeCls = approvalStatus === 'approved'
                              ? 'bg-green-50 text-green-700 border-green-200'
                              : approvalStatus === 'rejected'
                                ? 'bg-red-50 text-red-700 border-red-200'
                                : 'bg-yellow-50 text-yellow-700 border-yellow-200'
                            const busy = actionBusy[well._id]

                            return (
                              <div key={well._id} className="bg-white rounded-lg border p-3">
                                <div className="flex items-start gap-3">
                                  {/* Thumbnail */}
                                  {well.images?.[0] ? (
                                    <img src={well.images[0]} alt="Well"
                                      className="w-14 h-14 object-cover rounded-lg border flex-shrink-0"
                                      onError={e => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex' }}
                                    />
                                  ) : null}
                                  <div className={clsx(
                                    'w-14 h-14 bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg flex-shrink-0 items-center justify-center border border-blue-200',
                                    well.images?.[0] ? 'hidden' : 'flex'
                                  )}>
                                    <MapPin className="h-6 w-6 text-blue-500" />
                                  </div>

                                  {/* Well Info */}
                                  <div className="flex-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2 mb-1">
                                      <h4 className="font-medium text-gray-900 text-sm">
                                        Well #{well._id?.slice(-6).toUpperCase()}
                                      </h4>
                                      <span className={clsx('inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium border', badgeCls)}>
                                        {approvalStatus === 'approved' ? <CheckCircle className="h-3 w-3" /> : approvalStatus === 'rejected' ? <XCircle className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                                        {approvalStatus}
                                      </span>
                                      {well.wellType && (
                                        <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-medium capitalize">
                                          {well.wellType.replace(/_/g, ' ')}
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-500 mb-2">
                                      {(well.address || well.district) && (
                                        <span className="flex items-center gap-1">
                                          <MapPin className="h-3 w-3" />
                                          {well.address || `${well.district}, ${well.state}`}
                                        </span>
                                      )}
                                      {well.images?.length > 0 && (
                                        <span className="flex items-center gap-1">
                                          <Camera className="h-3 w-3" />
                                          {well.images.length} image{well.images.length !== 1 ? 's' : ''}
                                        </span>
                                      )}
                                      {well.createdAt && (
                                        <span className="flex items-center gap-1">
                                          <Calendar className="h-3 w-3" />
                                          {new Date(well.createdAt).toLocaleDateString('en-IN')}
                                        </span>
                                      )}
                                    </div>

                                    {well.depth && (
                                      <p className="text-xs text-gray-400">
                                        Depth: {well.depth}m · Water level: {well.waterLevel ?? '—'}m
                                      </p>
                                    )}

                                    {coordinates && (
                                      <div className="mt-2 flex flex-wrap items-center gap-2">
                                        <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs text-slate-600">
                                          Lat: {coordinates.latitude.toFixed(6)}
                                        </span>
                                        <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs text-slate-600">
                                          Long: {coordinates.longitude.toFixed(6)}
                                        </span>
                                        <a
                                          href={`https://www.google.com/maps/search/?api=1&query=${coordinates.latitude},${coordinates.longitude}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          onClick={(event) => event.stopPropagation()}
                                          className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100"
                                        >
                                          <MapPin className="h-3.5 w-3.5" />
                                          Open in Google Maps
                                        </a>
                                      </div>
                                    )}
                                  </div>

                                  {/* Actions */}
                                  <div className="flex-shrink-0 flex flex-col gap-1">
                                    <Link to={`/wells/${well._id}`}>
                                      <Button variant="outline" size="sm">
                                        <Eye className="h-3.5 w-3.5" />
                                      </Button>
                                    </Link>
                                    <div className="flex gap-1">
                                      <Button size="sm" variant="outline"
                                        title="Approve well"
                                        className="border-green-300 text-green-700 hover:bg-green-50 disabled:opacity-40 p-1"
                                        onClick={(e) => { e.stopPropagation(); handleApprove(well, student._id) }}
                                        disabled={!!busy || approvalStatus === 'approved'}>
                                        {busy === 'approving' ? '…' : <CheckCircle className="h-3.5 w-3.5" />}
                                      </Button>
                                      <Button size="sm" variant="outline"
                                        title="Reject well"
                                        className="border-red-300 text-red-700 hover:bg-red-50 disabled:opacity-40 p-1"
                                        onClick={(e) => { e.stopPropagation(); setRejectModal({ ...well, studentId: student._id }) }}
                                        disabled={!!busy || approvalStatus === 'rejected'}>
                                        {busy === 'rejecting' ? '…' : <XCircle className="h-3.5 w-3.5" />}
                                      </Button>
                                      <Button size="sm" variant="outline"
                                        className="border-blue-300 text-blue-700 hover:bg-blue-50 p-1"
                                        onClick={(e) => { e.stopPropagation(); setEditModal(well) }}
                                        disabled={!!busy}>
                                        <Pencil className="h-3.5 w-3.5" />
                                      </Button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </Card>
                </motion.div>
              )
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pagination */}
      {!loading && pagination.total > pagination.limit && (
        <div className="flex items-center justify-between bg-white rounded-xl border px-4 py-3">
          <p className="text-sm text-gray-600">
            Page <span className="font-semibold">{pagination.page}</span> of <span className="font-semibold">{totalPages}</span>
            {' '}· <span className="font-semibold">{pagination.total}</span> wells
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline"
              onClick={() => loadWells(pagination.page - 1)}
              disabled={pagination.page <= 1 || loading}>
              ← Prev
            </Button>
            <Button size="sm" variant="outline"
              onClick={() => loadWells(pagination.page + 1)}
              disabled={pagination.page >= totalPages || loading}>
              Next →
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}


