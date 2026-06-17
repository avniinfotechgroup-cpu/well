import { useState, useEffect, useMemo } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { adminAPI, usersAPI } from '../../services/api'
import { getStandardStateOptions, statesMatch } from '../../utils/indianStates'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import {
  UserCheck,
  UserX,
  Upload,
  Users,
  CheckCircle,
  XCircle,
  AlertCircle,
  Download,
  FileText,
  Mail,
  Loader2,
  Key,
  RefreshCw,
  Shield,
  Phone,
  Building2,
  Eye,
  X,
  GraduationCap,
  Pencil,
  Gauge,
  ArrowRightLeft,
  UserPlus,
  Search
} from 'lucide-react'
import toast from 'react-hot-toast'
import * as XLSX from 'xlsx'

const normalizeMentorLookupValue = (value) => String(value || '').trim().toLowerCase()
const normalizeMentorInstitutionId = (value) => String(value || '').trim().replace(/^AICTE[-_]?/i, '')

const mapRegisteredMentor = (mentor = {}) => {
  const email = String(mentor.email || '').trim().toLowerCase()
  const uid = String(mentor.uid || '').trim()
  const institutePid = normalizeMentorInstitutionId(mentor.inst_pid || mentor.pid || mentor.institute_id)
  const institutionId = normalizeMentorInstitutionId(mentor.institute_id || institutePid)
  const fallbackId = normalizeMentorLookupValue([
    mentor.name,
    email,
    institutePid || institutionId,
  ].filter(Boolean).join('-')).replace(/[^a-z0-9_-]/g, '-')

  return {
    _id: `pinwell-mentor-${uid || email || fallbackId || 'mentor'}`,
    name: mentor.name || 'Registered Mentor',
    email,
    profile: { phone: mentor.phone || '' },
    phone: mentor.phone || '',
    institutionId,
    institutionName: mentor.institute_name || '',
    pid: institutePid || institutionId,
    inst_pid: institutePid,
    city: mentor.city || mentor.institute_location || '',
    state: mentor.state || '',
    isActive: false,
    approvedWellsCount: 0,
    assignedStudentsCount: 0,
    assignedStudents: [],
    isPortalOnly: true,
    isRegisteredMentor: true,
    sourceType: 'registered',
    pinwellUid: uid,
    pinwellStatus: mentor.pinwell_status,
  }
}

const mergeMentorsWithRegistered = (localMentors = [], registeredMentors = []) => {
  const localEmailSet = new Set(localMentors.map((mentor) => normalizeMentorLookupValue(mentor.email)).filter(Boolean))
  const localUidSet = new Set(localMentors.map((mentor) => normalizeMentorLookupValue(mentor.pinwellUid || mentor.uid)).filter(Boolean))

  const merged = localMentors.map((mentor) => {
    const email = normalizeMentorLookupValue(mentor.email)
    const matchedRegistered = registeredMentors.find((registeredMentor) => (
      normalizeMentorLookupValue(registeredMentor.email) === email
    ))

    return {
      ...mentor,
      sourceType: 'login',
      isRegisteredMentor: Boolean(matchedRegistered),
      pinwellUid: matchedRegistered?.uid || mentor.pinwellUid,
      pinwellStatus: matchedRegistered?.pinwell_status || mentor.pinwellStatus,
      pid: matchedRegistered?.inst_pid || mentor.pid || matchedRegistered?.pid || matchedRegistered?.institute_id,
      inst_pid: matchedRegistered?.inst_pid || mentor.inst_pid,
    }
  })

  registeredMentors.forEach((registeredMentor) => {
    const email = normalizeMentorLookupValue(registeredMentor.email)
    const uid = normalizeMentorLookupValue(registeredMentor.uid)
    if ((email && localEmailSet.has(email)) || (uid && localUidSet.has(uid))) return
    merged.push(mapRegisteredMentor(registeredMentor))
  })

  return merged
}

function StudentsModal({ mentor, onClose, onChanged }) {
  const [students, setStudents] = useState([])
  const [studentMeta, setStudentMeta] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [removingStudentId, setRemovingStudentId] = useState(null)
  const [reassignStudent, setReassignStudent] = useState(null)
  const [matchedMentors, setMatchedMentors] = useState([])
  const [targetMentorId, setTargetMentorId] = useState('')
  const [reassignLoading, setReassignLoading] = useState(false)

  useEffect(() => {
    adminAPI.getMentorStudents(mentor._id)
      .then(res => {
        setStudents(res.data?.data?.students || [])
        setStudentMeta(res.data?.data || null)
      })
      .catch(err => setError(err.response?.data?.message || 'Failed to load students'))
      .finally(() => setLoading(false))
  }, [mentor._id])

  const handleRemoveStudent = async (student) => {
    if (removingStudentId) return

    const confirmed = window.confirm(
      `Remove "${student.name}" from ${mentor.name}? The student account will not be deleted.`
    )

    if (!confirmed) return

    setRemovingStudentId(student._id)
    try {
      const response = await adminAPI.unassignStudentFromMentor(mentor._id, student._id)
      setStudents(prev => prev.filter(item => item._id !== student._id))
      toast.success(response?.data?.message || 'Student removed from mentor')
      onChanged?.()
    } catch (err) {
      toast.error(err.response?.data?.message || err.response?.data?.error || 'Failed to remove student')
    } finally {
      setRemovingStudentId(null)
    }
  }

  const handleOpenReassign = async (student) => {
    setReassignStudent(student)
    setMatchedMentors([])
    setTargetMentorId('')
    setReassignLoading(true)
    try {
      const res = await adminAPI.getMatchedMentorsForStudent(student._id)
      const mentors = res.data?.data?.mentors || []
      setMatchedMentors(mentors.filter(item => !item.isCurrentMentor && item.canAssign))
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load available mentors')
      setReassignStudent(null)
    } finally {
      setReassignLoading(false)
    }
  }

  const handleReassignStudent = async () => {
    if (!reassignStudent || !targetMentorId || reassignLoading) return

    setReassignLoading(true)
    try {
      const response = await adminAPI.assignStudentToMentor(reassignStudent._id, targetMentorId)
      setStudents(prev => prev.filter(item => item._id !== reassignStudent._id))
      toast.success(response?.data?.message || 'Student reassigned successfully')
      setReassignStudent(null)
      setMatchedMentors([])
      setTargetMentorId('')
      onChanged?.()
    } catch (err) {
      toast.error(err.response?.data?.message || err.response?.data?.error || 'Failed to reassign student')
    } finally {
      setReassignLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl mx-4 flex flex-col max-h-[85vh]" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-full bg-blue-100"><GraduationCap className="h-4 w-4 text-blue-600" /></div>
            <div>
              <h2 className="text-base font-semibold text-gray-900">Students of {mentor.name}</h2>
              <p className="text-xs text-gray-500">
                {mentor.institutionId || 'No institution'} · {studentMeta?.assignedStudentsCount ?? students.length} assigned
                · {studentMeta?.approvedWellsTotal ?? students.reduce((total, student) => total + (Number(student.approvedWells) || 0), 0)} approved wells
                · {studentMeta?.totalWellsTotal ?? students.reduce((total, student) => total + (Number(student.totalWells) || 0), 0)} total wells
                {studentMeta?.missingAssignedStudentsCount ? ` · ${studentMeta.missingAssignedStudentsCount} stale assignment reference(s) ignored` : ''}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto flex-1 px-6 py-4">
          {reassignStudent && (
            <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold uppercase text-amber-700">Reassign Student</p>
                  <p className="mt-1 text-sm font-semibold text-gray-900">{reassignStudent.name}</p>
                  <select
                    value={targetMentorId}
                    onChange={(event) => setTargetMentorId(event.target.value)}
                    disabled={reassignLoading}
                    className="mt-3 w-full rounded-md border border-amber-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="">Select available mentor</option>
                    {matchedMentors.map((item) => (
                      <option key={item._id} value={item._id}>
                        {item.name} - {item.assignedCount}/10 students
                      </option>
                    ))}
                  </select>
                  {!reassignLoading && matchedMentors.length === 0 && (
                    <p className="mt-2 text-xs text-amber-700">No mentor with available capacity found in this institution.</p>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setReassignStudent(null)} disabled={reassignLoading}>Cancel</Button>
                  <Button size="sm" onClick={handleReassignStudent} disabled={!targetMentorId || reassignLoading}>
                    {reassignLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ArrowRightLeft className="mr-2 h-4 w-4" />}
                    Move
                  </Button>
                </div>
              </div>
            </div>
          )}
          {loading ? (
            <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary-500" /></div>
          ) : error ? (
            <div className="text-center py-10 text-red-500 text-sm">{error}</div>
          ) : students.length === 0 ? (
            <div className="text-center py-12">
              <GraduationCap className="mx-auto h-10 w-10 text-gray-200 mb-3" />
              <p className="text-gray-500 text-sm">No students assigned yet</p>
            </div>
          ) : (
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-gray-500 border-b">
                  <th className="pb-2 pr-4 font-medium">Name</th>
                  <th className="pb-2 pr-4 font-medium">Email</th>
                  <th className="pb-2 pr-4 font-medium">Institute ID</th>
                  <th className="pb-2 pr-4 font-medium text-center">Total Wells</th>
                  <th className="pb-2 font-medium text-center">Approved</th>
                  <th className="pb-2 pl-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {students.map(s => (
                  <tr key={s._id} className="border-b last:border-0 hover:bg-gray-50">
                    <td className="py-2.5 pr-4 font-medium text-gray-800">{s.name}</td>
                    <td className="py-2.5 pr-4 text-gray-500 text-xs">{s.email}</td>
                    <td className="py-2.5 pr-4 text-gray-600 text-xs font-mono">
                      {s.institutionName || s.institutionId?.replace(/^AICTE-/i, '') || '—'}
                    </td>
                    <td className="py-2.5 pr-4 text-center">
                      <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 text-xs font-medium">{s.totalWells}</span>
                    </td>
                    <td className="py-2.5 text-center">
                      <span className="px-2 py-0.5 rounded-full bg-green-50 text-green-700 text-xs font-medium">{s.approvedWells}</span>
                    </td>
                    <td className="py-2.5 pl-4 text-right">
                      <button
                        type="button"
                        title="Move student to another mentor"
                        onClick={() => handleOpenReassign(s)}
                        disabled={reassignLoading || removingStudentId === s._id}
                        className="mr-2 inline-flex h-8 w-8 items-center justify-center rounded-md text-amber-600 transition-colors hover:bg-amber-50 hover:text-amber-800 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <ArrowRightLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title="Unassign student from mentor"
                        onClick={() => handleRemoveStudent(s)}
                        disabled={removingStudentId === s._id}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-red-500 transition-colors hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {removingStudentId === s._id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <UserX className="h-4 w-4" />
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
                <tr className="border-t bg-gray-50">
                  <td colSpan={3} className="py-2.5 pr-4 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Total
                  </td>
                  <td className="py-2.5 pr-4 text-center">
                    <span className="px-2 py-0.5 rounded-full bg-gray-200 text-gray-800 text-xs font-semibold">
                      {studentMeta?.totalWellsTotal ?? students.reduce((total, student) => total + (Number(student.totalWells) || 0), 0)}
                    </span>
                  </td>
                  <td className="py-2.5 text-center">
                    <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-800 text-xs font-semibold">
                      {studentMeta?.approvedWellsTotal ?? students.reduce((total, student) => total + (Number(student.approvedWells) || 0), 0)}
                    </span>
                  </td>
                  <td />
                </tr>
              </tbody>
            </table>
          )}
        </div>

        <div className="px-6 py-3 border-t text-right">
          <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  )
}

function AssignStudentsModal({ mentor, onClose, onChanged }) {
  const [mentorMeta, setMentorMeta] = useState(null)
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState([])
  const [assigning, setAssigning] = useState(false)

  useEffect(() => {
    adminAPI.getMatchedStudentsForMentor(mentor._id)
      .then((res) => {
        const data = res.data?.data || {}
        setMentorMeta(data.mentor || null)
        setStudents(Array.isArray(data.students) ? data.students : [])
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load matched students'))
      .finally(() => setLoading(false))
  }, [mentor._id])

  const searchQuery = search.trim().toLowerCase()
  const includesQuery = (value) => String(value ?? '').toLowerCase().includes(searchQuery)

  const filteredStudents = students.filter((student) => (
    !searchQuery
    || includesQuery(student.name)
    || includesQuery(student.email)
    || includesQuery(student.institutionName)
    || includesQuery(student.institutionId)
    || includesQuery(student.city)
    || includesQuery(student.state)
  ))

  const assignableStudents = filteredStudents
  const availableSlots = mentorMeta?.availableSlots ?? 0
  const capacityLimit = mentorMeta?.capacityLimit ?? 10
  const assignedCount = mentorMeta?.assignedCount ?? 0
  const maxSelectable = Math.min(mentorMeta?.maxSelectable ?? availableSlots, capacityLimit, 10)
  const institutionLabel = mentorMeta?.institutionName || mentor.institutionName || 'Same college'
  const pidLabel = mentorMeta?.pid || mentor.inst_pid || mentor.pid || mentor.institutionId?.replace(/^AICTE[-_]?/i, '') || '—'

  const maxSelectableIds = assignableStudents.map((student) => student._id).slice(0, maxSelectable)
  const allVisibleSelected = maxSelectableIds.length > 0 && maxSelectableIds.every((id) => selectedIds.includes(id))

  const toggleStudent = (studentId) => {
    setSelectedIds((prev) => {
      if (prev.includes(studentId)) {
        return prev.filter((id) => id !== studentId)
      }
      if (prev.length >= maxSelectable) {
        toast.error(`You can select up to ${maxSelectable} student(s) for this mentor`)
        return prev
      }
      return [...prev, studentId]
    })
  }

  const toggleSelectAll = () => {
    if (maxSelectable <= 0) {
      toast.error('This mentor has no available slots')
      return
    }

    if (allVisibleSelected) {
      setSelectedIds([])
      return
    }

    setSelectedIds(maxSelectableIds)
    if (assignableStudents.length > maxSelectable) {
      toast(`Selected ${maxSelectable} unassigned student(s) (mentor max ${capacityLimit})`, { icon: 'ℹ️' })
    }
  }

  const handleAssignSelected = async () => {
    if (selectedIds.length === 0) {
      toast.error('Select at least one student')
      return
    }

    setAssigning(true)
    try {
      const assignments = selectedIds.map((studentId) => ({
        studentId,
        mentorId: mentor._id,
      }))
      const response = await adminAPI.assignStudentsToMentorsBulk(assignments)
      const result = response.data?.data || {}
      toast.success(`Assigned ${result.totalSuccessful || 0} student(s). ${result.totalFailed || 0} failed.`)
      onChanged?.()
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.message || err.response?.data?.error || 'Failed to assign students')
    } finally {
      setAssigning(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl mx-4 flex flex-col max-h-[85vh]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-full bg-indigo-100"><UserPlus className="h-4 w-4 text-indigo-600" /></div>
            <div>
              <h2 className="text-base font-semibold text-gray-900">Assign Students to {mentor.name}</h2>
              <p className="text-xs text-gray-500">
                {institutionLabel} · PID {pidLabel} · {assignedCount}/{capacityLimit} assigned · select up to {maxSelectable} unassigned
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-6 py-3 border-b bg-gray-50">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search students by name, email, college, city, or state..."
              className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          {!loading && !error && (
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-gray-600">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleSelectAll}
                  disabled={maxSelectable <= 0 || assignableStudents.length === 0}
                  className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="font-medium">Select all unassigned (max {maxSelectable})</span>
              </label>
              <span>{filteredStudents.length} unassigned shown · {selectedIds.length}/{maxSelectable} selected</span>
            </div>
          )}
        </div>

        <div className="overflow-y-auto flex-1 px-6 py-4">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-gray-500">
              <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading matched students...
            </div>
          ) : error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
          ) : filteredStudents.length === 0 ? (
            <div className="text-center py-10 text-sm text-gray-500">
              {students.length === 0
                ? 'No unassigned students found for this mentor college/PID match.'
                : 'No students match your search.'}
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase tracking-wide text-gray-500">
                  <th className="pb-2 pr-3 w-10" />
                  <th className="pb-2 pr-4 font-medium">Student</th>
                  <th className="pb-2 pr-4 font-medium">College / PID</th>
                  <th className="pb-2 pr-4 font-medium">Location</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((student) => {
                  const isSelected = selectedIds.includes(student._id)
                  const isDisabled = maxSelectable <= 0 || (!isSelected && selectedIds.length >= maxSelectable)

                  return (
                    <tr key={student._id} className="border-b last:border-0 hover:bg-gray-50">
                      <td className="py-2.5 pr-3 align-top">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={isDisabled}
                          onChange={() => toggleStudent(student._id)}
                          className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-40"
                        />
                      </td>
                      <td className="py-2.5 pr-4 align-top">
                        <div className="font-medium text-gray-900">{student.name}</div>
                        <div className="text-xs text-gray-500">{student.email}</div>
                      </td>
                      <td className="py-2.5 pr-4 align-top text-xs text-gray-600">
                        <div>{student.institutionName || '—'}</div>
                        <div className="font-mono text-gray-500">{String(student.institutionId || student.pid || '').replace(/^AICTE[-_]?/i, '') || '—'}</div>
                        {student.matchReason && (
                          <div className="mt-1 text-[11px] font-medium text-indigo-600">
                            Matched by {student.matchReason === 'pid' ? 'PID' : 'college name'}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 align-top text-xs text-gray-600">
                        {[student.city, student.state].filter(Boolean).join(', ') || '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className="px-6 py-3 border-t flex items-center justify-between gap-3">
          <p className="text-xs text-gray-500">
            Shows unassigned students matched by PID or college name. Max {maxSelectable} can be selected.
          </p>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose} disabled={assigning}>Cancel</Button>
            <Button
              size="sm"
              onClick={handleAssignSelected}
              disabled={assigning || selectedIds.length === 0 || maxSelectable <= 0}
            >
              {assigning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-1" />
                  Assigning...
                </>
              ) : (
                <>Assign {selectedIds.length || ''} Student{selectedIds.length === 1 ? '' : 's'}</>
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function TeacherManagement() {
  const { user } = useAuth()
  
  // teachers = list accumulated from all uploads this session
  const [teachers, setTeachers] = useState([])
  const [uploading, setUploading] = useState(false)
  const [onboarding, setOnboarding] = useState(false)
  const [uploadResult, setUploadResult] = useState(null)
  const [selectedFile, setSelectedFile] = useState(null)
  const [uploadProgress, setUploadProgress] = useState('')
  const [previewTeachers, setPreviewTeachers] = useState([])
  const [previewErrors, setPreviewErrors] = useState([])
  const [selectedTeacherEmails, setSelectedTeacherEmails] = useState([])

  // All mentors from DB
  const [allMentors, setAllMentors] = useState([])
  const [mentorsLoading, setMentorsLoading] = useState(false)
  const [mentorsError, setMentorsError] = useState(null)
  const [mentorSearch, setMentorSearch] = useState('')
  const [mentorSourceFilter, setMentorSourceFilter] = useState('all')
  const [mentorStateFilter, setMentorStateFilter] = useState('all')
  const [mentorPage, setMentorPage] = useState(1)
  const [mentorPageSize, setMentorPageSize] = useState(25)

  const [mentorActionLoading, setMentorActionLoading] = useState(null) // mentor._id being actioned
  const [viewStudentsMentor, setViewStudentsMentor] = useState(null) // mentor for students modal
  const [assignStudentsMentor, setAssignStudentsMentor] = useState(null) // mentor for assign students modal
  const [selectedMentorIds, setSelectedMentorIds] = useState([])
  const [selectedRegisteredMentorIds, setSelectedRegisteredMentorIds] = useState([])
  const [resettingPasswords, setResettingPasswords] = useState(false)
  const [invitingRegisteredMentors, setInvitingRegisteredMentors] = useState(false)
  
  // Edit mentor state
  const [editMentorModal, setEditMentorModal] = useState(null) // mentor being edited
  const [editFormData, setEditFormData] = useState({})
  const [editLoading, setEditLoading] = useState(false)

  const fetchAllMentors = async () => {
    setMentorsLoading(true)
    setMentorsError(null)
    try {
      const result = await adminAPI.getMentors()
      console.log('📋 Mentors API response:', result.data)
      const list = result.data?.data?.users || []
      let registeredMentorsList = []

      try {
        const pinwellMentorsRes = await adminAPI.getPinwellMentors()
        const pinwellMentors = pinwellMentorsRes.data?.data?.mentors || []
        registeredMentorsList = Array.isArray(pinwellMentors) ? pinwellMentors : []
      } catch (pinwellErr) {
        console.error('Failed to fetch registered PinWell mentors:', pinwellErr.response?.data || pinwellErr.message)
      }

      const mergedMentors = mergeMentorsWithRegistered(Array.isArray(list) ? list : [], registeredMentorsList)
      console.log(`✅ Fetched ${list.length} mentors`)
      setAllMentors(mergedMentors)
    } catch (err) {
      console.error('❌ Failed to fetch mentors:', err.response?.status, err.response?.data || err.message)
      setMentorsError(`Failed to load mentors: ${err.response?.data?.message || err.message}`)
    } finally {
      setMentorsLoading(false)
    }
  }

  useEffect(() => {
    fetchAllMentors()
  }, [])

  useEffect(() => {
    setSelectedMentorIds(prev => prev.filter(id => allMentors.some(mentor => !mentor.isPortalOnly && mentor._id === id)))
    setSelectedRegisteredMentorIds(prev => prev.filter(id => allMentors.some(mentor => mentor.isPortalOnly && mentor._id === id)))
  }, [allMentors])

  useEffect(() => {
    setMentorPage(1)
  }, [mentorSearch, mentorSourceFilter, mentorStateFilter, mentorPageSize])

  const mentorStateOptions = useMemo(() => getStandardStateOptions(), [])

  const filteredMentors = allMentors.filter((mentor) => {
    if (mentorSourceFilter === 'login' && mentor.isPortalOnly) return false
    if (mentorSourceFilter === 'registered' && !(mentor.isRegisteredMentor || mentor.isPortalOnly)) return false
    if (mentorStateFilter !== 'all') {
      if (!statesMatch(mentor.state, mentorStateFilter)) return false
    }
    if (!mentorSearch.trim()) return true
    const q = mentorSearch.toLowerCase()
    const includesQuery = (value) => String(value ?? '').toLowerCase().includes(q)
    return (
      includesQuery(mentor.name) ||
      includesQuery(mentor.email) ||
      includesQuery(mentor.pinwellUid) ||
      includesQuery(mentor.institutionName) ||
      includesQuery(mentor.institutionId) ||
      includesQuery(mentor.pid) ||
      includesQuery(mentor.inst_pid)
    )
  })

  const selectedMentorCount = selectedMentorIds.length
  const mentorTotalPages = Math.max(1, Math.ceil(filteredMentors.length / mentorPageSize))
  const safeMentorPage = Math.min(mentorPage, mentorTotalPages)
  const mentorPageStart = filteredMentors.length === 0 ? 0 : (safeMentorPage - 1) * mentorPageSize + 1
  const mentorPageEnd = Math.min(safeMentorPage * mentorPageSize, filteredMentors.length)
  const paginatedMentors = filteredMentors.slice(mentorPageStart - 1, mentorPageEnd)
  const visibleMentorIds = paginatedMentors.filter(mentor => !mentor.isPortalOnly).map(mentor => mentor._id)
  const selectedVisibleCount = visibleMentorIds.filter(id => selectedMentorIds.includes(id)).length
  const allVisibleMentorsSelected = visibleMentorIds.length > 0 && selectedVisibleCount === visibleMentorIds.length
  const visibleRegisteredMentorIds = paginatedMentors.filter(mentor => mentor.isPortalOnly).map(mentor => mentor._id)
  const selectedRegisteredVisibleCount = visibleRegisteredMentorIds.filter(id => selectedRegisteredMentorIds.includes(id)).length
  const allVisibleRegisteredMentorsSelected = visibleRegisteredMentorIds.length > 0 && selectedRegisteredVisibleCount === visibleRegisteredMentorIds.length
  const mentorCapacityLimit = 10
  const activeMentors = allMentors.filter((mentor) => mentor.isActive !== false)
  const getAssignedCount = (mentor) => Number(mentor.assignedStudentsCount ?? (Array.isArray(mentor.assignedStudents) ? mentor.assignedStudents.length : 0)) || 0
  const assignedMentors = activeMentors.filter((mentor) => getAssignedCount(mentor) > 0).length
  const fullMentors = activeMentors.filter((mentor) => getAssignedCount(mentor) === mentorCapacityLimit).length
  const overCapacityMentors = activeMentors.filter((mentor) => getAssignedCount(mentor) > mentorCapacityLimit).length
  const registeredMentorsCount = allMentors.filter(
    (mentor) => (mentor.isPortalOnly || mentor.isRegisteredMentor) && mentor.isActive === false
  ).length

  const handleFileSelect = (event) => {
    const file = event.target.files[0]
    if (!file) return

    // Validate file type
    const validTypes = [
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/csv'
    ]
    
    if (!validTypes.includes(file.type)) {
      toast.error('Please select a valid Excel file (.xls or .xlsx)')
      return
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast.error('File size must be less than 5MB')
      return
    }

    setSelectedFile(file)
    setUploadResult(null)
    setPreviewTeachers([])
    setPreviewErrors([])
    setSelectedTeacherEmails([])
  }

  const handleUpload = async () => {
    if (!selectedFile) {
      toast.error('Please select a file first')
      return
    }

    setUploading(true)
    setUploadProgress('Reading and validating Excel file...')

    try {
      const fileBuffer = await selectedFile.arrayBuffer()
      const workbook = XLSX.read(fileBuffer, { type: 'array' })
      const sheetName = workbook.SheetNames[0]

      if (!sheetName) {
        throw new Error('Excel file is empty')
      }

      const worksheet = workbook.Sheets[sheetName]
      const rows = XLSX.utils.sheet_to_json(worksheet)

      const preparedTeachers = []
      const rowErrors = []
      const seenEmails = new Set()

      rows.forEach((row, index) => {
        const rowIndex = index + 2
        
        const institutionName = String(
          row['Institute Name'] ||
          row['Institution Name'] ||
          row.instituteName ||
          row.institutionName ||
          row.Institute ||
          ''
        ).trim()
        const name = String(row.Name || row.name || row['Teacher Name'] || row.teacher_name || row.NAME || '').trim()
        const email = String(row.Email || row.email || row.EMAIL || '').toLowerCase().trim()
        const institutionId = String(
          row['Institute PID'] ||
          row['Institution ID'] ||
          row['InstitutionId'] ||
          row['Institute ID'] ||
          row.institutionId ||
          row.INSTITUTION_ID ||
          row.PID ||
          row.pid ||
          ''
        ).trim()
        const phone = String(row['Phone Number'] || row.Phone || row.phone || row.Mobile || row.mobile || '').trim()
        const pid = String(
          row['Institute PID'] ||
          row.PID ||
          row.pid ||
          row['Personal ID'] ||
          row.personalId ||
          row['Institution ID'] ||
          row['Institute ID'] ||
          ''
        ).trim()
        const city = String(row.City || row.city || row.CITY || row['Mentor City'] || row.mentorCity || '').trim()
        const state = String(row.State || row.state || row.STATE || row['Mentor State'] || row.mentorState || '').trim().toUpperCase()

        // Check all required fields (ALL MANDATORY)
        const missingFields = []
        if (!name) missingFields.push('Name')
        if (!phone) missingFields.push('Phone Number')
        if (!institutionName) missingFields.push('Institute Name')
        if (!institutionId) missingFields.push('Institute PID')
        if (!pid) missingFields.push('Institute PID')
        if (!email) missingFields.push('Email')

        if (missingFields.length > 0) {
          rowErrors.push({ 
            row: rowIndex, 
            name: name || '—',
            email: email || '—',
            message: `Missing: ${missingFields.join(', ')}`,
            data: { institutionName, name, email, institutionId, phone, pid }
          })
          return
        }

        // Validate phone number (10 digits, Indian format)
        const phoneRegex = /^[6-9]\d{9}$/
        if (!phoneRegex.test(phone)) {
          rowErrors.push({ 
            row: rowIndex, 
            name,
            email,
            message: 'Invalid phone number format (must be 10 digits starting with 6-9)',
            data: { institutionName, name, email, institutionId, phone, pid }
          })
          return
        }

        // Validate institution ID format (alphanumeric, 3-50 characters)
        if (institutionId.length < 3 || institutionId.length > 50) {
          rowErrors.push({ 
            row: rowIndex, 
            name,
            email,
            message: 'Institute PID must be between 3 and 50 characters',
            data: { institutionName, name, email, institutionId, phone, pid }
          })
          return
        }

        // Validate PID format (alphanumeric, 3-50 characters) - MANDATORY
        if (pid.length < 3 || pid.length > 50) {
          rowErrors.push({ 
            row: rowIndex, 
            name,
            email,
            message: 'Institute PID must be between 3 and 50 characters',
            data: { institutionName, name, email, institutionId, phone, pid }
          })
          return
        }

        // Validate email format
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          rowErrors.push({ 
            row: rowIndex, 
            name,
            email,
            message: 'Invalid email format',
            data: { institutionName, name, email, institutionId, phone, pid }
          })
          return
        }

        if (city.length > 100) {
          rowErrors.push({ 
            row: rowIndex, 
            name,
            email,
            message: 'City cannot exceed 100 characters',
            data: { institutionName, name, email, institutionId, phone, pid, city, state }
          })
          return
        }

        if (state.length > 100) {
          rowErrors.push({ 
            row: rowIndex, 
            name,
            email,
            message: 'State cannot exceed 100 characters',
            data: { institutionName, name, email, institutionId, phone, pid, city, state }
          })
          return
        }

        // Check for duplicate email in current file
        if (seenEmails.has(email)) {
          rowErrors.push({ 
            row: rowIndex, 
            name,
            email,
            message: 'Duplicate email in file',
            data: { institutionName, name, email, institutionId, phone, pid }
          })
          return
        }

        seenEmails.add(email)
        preparedTeachers.push({ institutionName, name, email, institutionId, phone, pid, city, state, rowIndex })
      })

      setPreviewTeachers(preparedTeachers)
      setPreviewErrors(rowErrors)
      setSelectedTeacherEmails(preparedTeachers.map(t => t.email))
      setUploadResult(null)

      if (preparedTeachers.length === 0 && rowErrors.length > 0) {
        toast.error(`No valid mentors found. ${rowErrors.length} row(s) have errors.`, { duration: 4000 })
      } else if (preparedTeachers.length > 0 && rowErrors.length > 0) {
        toast.success(
          `${preparedTeachers.length} valid mentor(s) ready to onboard. ${rowErrors.length} row(s) skipped due to errors.`,
          { duration: 4500 }
        )
      } else if (preparedTeachers.length > 0) {
        toast.success(`${preparedTeachers.length} mentor(s) ready to onboard`, { duration: 3500 })
      } else {
        toast.error('No valid mentors found in the uploaded file')
      }

      const missingLocationCount = preparedTeachers.filter(t => !t.city || !t.state).length
      if (missingLocationCount > 0) {
        toast(
          `${missingLocationCount} mentor(s) are missing City/State. They can still be onboarded; location will be blank.`,
          { duration: 4500 }
        )
      }
    } catch (error) {
      console.error('Upload error:', error)
      setUploadProgress('')
      toast.error(error.message || 'Error reading Excel file')
    } finally {
      setUploading(false)
      setUploadProgress('')
    }
  }

  const handleToggleTeacherSelection = (email) => {
    setSelectedTeacherEmails(prev =>
      prev.includes(email) ? prev.filter(item => item !== email) : [...prev, email]
    )
  }

  const handleToggleSelectAll = () => {
    if (selectedTeacherEmails.length === previewTeachers.length) {
      setSelectedTeacherEmails([])
      return
    }
    setSelectedTeacherEmails(previewTeachers.map(t => t.email))
  }

  const handleOnboardSelected = async (onboardAll = false) => {
    const emailsToOnboard = onboardAll
      ? previewTeachers.map(t => t.email)
      : selectedTeacherEmails

    const selectedTeachers = previewTeachers.filter(t => emailsToOnboard.includes(t.email))

    if (selectedTeachers.length === 0) {
      toast.error('Please select at least one mentor to onboard')
      return
    }

    setOnboarding(true)
    setUploadProgress(`Onboarding ${selectedTeachers.length} selected mentors...`)

    try {
      const result = await adminAPI.onboardSelectedTeachers(selectedTeachers)

      if (result.data.success) {
        const data = result.data.data
        setUploadResult(data)

        toast.success(`Successfully onboarded ${data.created} mentors`, { duration: 4000 })

        if (data.results && data.results.length > 0) {
          const newTeachers = data.results.map((t, i) => ({
            _id: t.teacherId || `new-${Date.now()}-${i}`,
            institutionName: t.institutionName,
            name: t.name,
            email: t.email,
            city: t.city || '',
            state: t.state || '',
            institutionId: t.institutionId,
            password: t.password,
            emailSent: t.emailSent,
            isActive: true,
            createdAt: new Date().toISOString()
          }))

          setTeachers(prev => {
            const existingEmails = new Set(prev.map(t => t.email))
            const fresh = newTeachers.filter(t => !existingEmails.has(t.email))
            return [...fresh, ...prev]
          })
        }

        const createdEmailSet = new Set((data.results || []).map(t => String(t.email || '').toLowerCase()))
        const remainingPreview = previewTeachers.filter(t => !createdEmailSet.has(t.email))

        setPreviewTeachers(remainingPreview)
        setSelectedTeacherEmails(prev => prev.filter(email => !createdEmailSet.has(email)))

        if (remainingPreview.length === 0) {
          setSelectedFile(null)
          setPreviewErrors([])
        }

        fetchAllMentors()
      }
    } catch (error) {
      console.error('Onboard selected error:', error)

      if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
        toast.error('Onboarding timed out. Please try again.', { duration: 5000 })
      } else {
        toast.error(error.response?.data?.message || 'Error onboarding selected mentors')
      }

      if (error.response?.data?.data?.errors) {
        setUploadResult({
          created: 0,
          skipped: 0,
          errors: error.response.data.data.errors
        })
      }
    } finally {
      setOnboarding(false)
      setUploadProgress('')
    }
  }

  const handleToggleActive = async (mentor) => {
    if (mentorActionLoading) return
    const action = mentor.isActive ? 'deactivate' : 'activate'
    if (!window.confirm(`${action === 'deactivate' ? 'Deactivate' : 'Activate'} mentor "${mentor.name}"?`)) return
    setMentorActionLoading(mentor._id)
    try {
      let response
      if (mentor.isActive) {
        response = await usersAPI.deactivateUser(mentor._id)
      } else {
        response = await usersAPI.activateUser(mentor._id)
      }
      toast.success(response?.data?.message || `${mentor.name} ${mentor.isActive ? 'deactivated' : 'activated'}`)
      setAllMentors(prev => prev.map(m => m._id === mentor._id ? { ...m, isActive: !m.isActive } : m))
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to ${action} mentor`)
    } finally {
      setMentorActionLoading(null)
    }
  }

  const handleOpenEditModal = (mentor) => {
    setEditMentorModal(mentor)
    setEditFormData({
      name: mentor.name || '',
      email: mentor.email || '',
      phone: mentor.profile?.phone || '',
      institutionId: mentor.pid || mentor.institutionId || '',
      institutionName: mentor.institutionName || '',
      city: mentor.city || '',
      state: mentor.state || '',
      isActive: mentor.isActive ?? true
    })
  }

  const handleCloseEditModal = () => {
    setEditMentorModal(null)
    setEditFormData({})
  }

  const handleEditFormChange = (field, value) => {
    setEditFormData(prev => ({ ...prev, [field]: value }))
  }

  const handleSaveEditMentor = async () => {
    if (!editMentorModal) return

    // Validation
    if (!editFormData.name?.trim()) {
      toast.error('Name is required')
      return
    }
    if (!editFormData.email?.trim()) {
      toast.error('Email is required')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editFormData.email)) {
      toast.error('Invalid email format')
      return
    }
    if ((editFormData.city || '').trim().length > 100) {
      toast.error('City cannot exceed 100 characters')
      return
    }
    if ((editFormData.state || '').trim().length > 100) {
      toast.error('State cannot exceed 100 characters')
      return
    }

    setEditLoading(true)
    try {
      const institutePid = editFormData.institutionId?.trim() || ''
      const city = editFormData.city?.trim() || ''
      const state = editFormData.state?.trim().toUpperCase() || ''
      const response = await adminAPI.updateMentor(editMentorModal._id, {
        name: editFormData.name.trim(),
        email: editFormData.email.trim(),
        phone: editFormData.phone?.trim() || null,
        institutionId: institutePid,
        pid: institutePid,
        institutionName: editFormData.institutionName?.trim() || '',
        city,
        state,
        isActive: editFormData.isActive
      })

      toast.success('Mentor updated successfully')
      
      // Update mentor in list
      setAllMentors(prev => prev.map(m => 
        m._id === editMentorModal._id 
          ? { ...m, ...response.data.data.mentor }
          : m
      ))

      handleCloseEditModal()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update mentor')
    } finally {
      setEditLoading(false)
    }
  }

  const handleToggleMentorSelection = (mentorId) => {
    setSelectedMentorIds(prev =>
      prev.includes(mentorId)
        ? prev.filter(id => id !== mentorId)
        : [...prev, mentorId]
    )
  }

  const handleToggleRegisteredMentorSelection = (mentorId) => {
    setSelectedRegisteredMentorIds(prev =>
      prev.includes(mentorId)
        ? prev.filter(id => id !== mentorId)
        : [...prev, mentorId]
    )
  }

  const handleToggleSelectAllMentors = () => {
    if (visibleMentorIds.length === 0) {
      return
    }

    if (allVisibleMentorsSelected) {
      const visibleIdSet = new Set(visibleMentorIds)
      setSelectedMentorIds(prev => prev.filter(id => !visibleIdSet.has(id)))
      return
    }

    setSelectedMentorIds(prev => Array.from(new Set([...prev, ...visibleMentorIds])))
  }

  const handleToggleSelectAllRegisteredMentors = () => {
    if (visibleRegisteredMentorIds.length === 0) return

    if (allVisibleRegisteredMentorsSelected) {
      const visibleIdSet = new Set(visibleRegisteredMentorIds)
      setSelectedRegisteredMentorIds(prev => prev.filter(id => !visibleIdSet.has(id)))
      return
    }

    setSelectedRegisteredMentorIds(prev => Array.from(new Set([...prev, ...visibleRegisteredMentorIds])))
  }

  const handleInviteRegisteredMentors = async () => {
    const selectedRows = allMentors.filter((mentor) => (
      mentor.isPortalOnly && selectedRegisteredMentorIds.includes(String(mentor._id))
    ))

    if (selectedRows.length === 0) {
      toast.error('Select at least one registered-only mentor')
      return
    }

    if (!window.confirm(`Create local accounts and send invitation emails to ${selectedRows.length} registered mentor(s)?`)) return

    setInvitingRegisteredMentors(true)
    try {
      const response = await adminAPI.invitePinwellUsers('mentor', selectedRows)
      const data = response.data?.data || {}
      toast.success(`Invitations sent: ${data.invited || 0}. Created: ${data.created || 0}. Skipped: ${data.skipped || 0}.`)
      setSelectedRegisteredMentorIds([])
      await fetchAllMentors()
    } catch (error) {
      toast.error(error.response?.data?.message || error.response?.data?.error || 'Failed to send mentor invitations')
    } finally {
      setInvitingRegisteredMentors(false)
    }
  }

  const handleResetSelectedPasswords = async () => {
    if (selectedMentorCount === 0) {
      toast.error('Please select at least one mentor')
      return
    }

    const confirmed = window.confirm(
      `Reset password and resend credentials to ${selectedMentorCount} selected mentor(s)?`
    )

    if (!confirmed) {
      return
    }

    setResettingPasswords(true)

    try {
      const response = await adminAPI.resetMentorPasswords(selectedMentorIds)
      const data = response.data?.data || {}
      const emailsSent = data.emailsSent || 0
      const failed = data.failed || 0
      const failedRows = Array.isArray(data.results)
        ? data.results.filter(result => result.status !== 'email_sent')
        : []

      toast.success(`Credentials sent to ${emailsSent} mentor(s)`, { duration: 4500 })

      if (failed > 0) {
        const preview = failedRows
          .slice(0, 3)
          .map(item => item.email || item.mentorId)
          .filter(Boolean)
          .join(', ')

        toast.error(
          preview
            ? `${failed} mentor(s) failed: ${preview}${failed > 3 ? '...' : ''}`
            : `${failed} mentor(s) failed during reset`,
          { duration: 5500 }
        )
      }

      const successIdSet = new Set(
        (data.results || [])
          .filter(result => result.status === 'email_sent')
          .map(result => String(result.mentorId))
      )

      setSelectedMentorIds(prev => prev.filter(id => !successIdSet.has(id)))
      fetchAllMentors()
    } catch (error) {
      console.error('Reset mentor passwords error:', error)
      toast.error(error.response?.data?.error || 'Failed to reset mentor passwords')
    } finally {
      setResettingPasswords(false)
    }
  }

  const downloadTemplate = () => {
    // Create Excel template with sample data - ONLY Institute PID column (removed Institution ID)
    const templateData = [
      ['Name', 'Phone Number', 'Institute Name', 'Institute PID', 'City', 'State', 'Email'],
      ['Dr. Rajesh Kumar', '9876543210', 'Indian Institute of Technology Delhi', 'IIT-DELHI-001', 'Jaipur', 'RAJASTHAN', 'rajesh.kumar@iitd.ac.in'],
      ['Prof. Priya Sharma', '9123456789', 'National Institute of Technology Trichy', 'NIT-TRICHY-002', 'Ahmedabad', 'GUJARAT', 'priya.sharma@nitt.edu'],
      ['Dr. Amit Patel', '9988776655', 'Birla Institute of Technology Mesra', 'BIT-MESRA-003', 'Ranchi', 'JHARKHAND', 'amit.patel@bitmesra.ac.in'],
    ]

    // Create workbook and worksheet
    const workbook = XLSX.utils.book_new()
    const worksheet = XLSX.utils.aoa_to_sheet(templateData)

    // Set column widths for better readability
    worksheet['!cols'] = [
      { wch: 25 }, // Name
      { wch: 15 }, // Phone Number
      { wch: 50 }, // Institute Name
      { wch: 20 }, // Institute PID
      { wch: 18 }, // City
      { wch: 18 }, // State
      { wch: 35 }  // Email
    ]

    // Add worksheet to workbook
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Teachers')

    const instructions = [
      ['Instruction', 'Details'],
      ['Required columns', 'Name, Phone Number, Institute Name, Institute PID, Email'],
      ['Profile/location columns', 'City and State are saved in the mentor profile and used by reports.'],
      ['State format', 'Use consistent state names such as GUJARAT, RAJASTHAN, DELHI. Uploaded state values are trimmed and stored uppercase.'],
      ['Backward compatibility', 'Older files without City/State are accepted; blank values are saved as empty profile fields.']
    ]
    const instructionsSheet = XLSX.utils.aoa_to_sheet(instructions)
    instructionsSheet['!cols'] = [{ wch: 26 }, { wch: 100 }]
    XLSX.utils.book_append_sheet(workbook, instructionsSheet, 'Instructions')

    // Generate Excel file and trigger download
    XLSX.writeFile(workbook, 'teachers_template.xlsx')
    toast.success('Template downloaded successfully')
  }

  const selectedPreviewCount = selectedTeacherEmails.length
  const allPreviewSelected = previewTeachers.length > 0 && selectedPreviewCount === previewTeachers.length

  if (user.role !== 'admin' && user.role !== 'superadmin') {
    return (
      <div className="text-center py-12">
        <AlertCircle className="mx-auto h-12 w-12 text-red-400" />
        <h3 className="mt-2 text-sm font-medium text-gray-900">Access Denied</h3>
        <p className="mt-1 text-sm text-gray-500">
          You do not have permission to access this page
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {viewStudentsMentor && (
        <StudentsModal mentor={viewStudentsMentor} onClose={() => setViewStudentsMentor(null)} onChanged={fetchAllMentors} />
      )}
      {assignStudentsMentor && (
        <AssignStudentsModal mentor={assignStudentsMentor} onClose={() => setAssignStudentsMentor(null)} onChanged={fetchAllMentors} />
      )}
      
      {/* Edit Mentor Modal */}
      {editMentorModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={handleCloseEditModal}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg mx-4" onClick={e => e.stopPropagation()}>
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <h2 className="text-lg font-semibold text-gray-900">Edit Mentor Details</h2>
              <button onClick={handleCloseEditModal} className="p-1 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="px-6 py-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Name *</label>
                <input
                  type="text"
                  value={editFormData.name || ''}
                  onChange={(e) => handleEditFormChange('name', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Enter mentor name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email *</label>
                <input
                  type="email"
                  value={editFormData.email || ''}
                  onChange={(e) => handleEditFormChange('email', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Enter email address"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                <input
                  type="text"
                  value={editFormData.phone || ''}
                  onChange={(e) => handleEditFormChange('phone', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Enter phone number"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Institute PID</label>
                <input
                  type="text"
                  value={editFormData.institutionId || ''}
                  onChange={(e) => handleEditFormChange('institutionId', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Enter institute PID"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Institution Name</label>
                <input
                  type="text"
                  value={editFormData.institutionName || ''}
                  onChange={(e) => handleEditFormChange('institutionName', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Enter institution name"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
                  <input
                    type="text"
                    value={editFormData.city || ''}
                    onChange={(e) => handleEditFormChange('city', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="Enter city"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">State</label>
                  <input
                    type="text"
                    value={editFormData.state || ''}
                    onChange={(e) => handleEditFormChange('state', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="Enter state"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="editIsActive"
                  checked={editFormData.isActive ?? true}
                  onChange={(e) => handleEditFormChange('isActive', e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                />
                <label htmlFor="editIsActive" className="text-sm font-medium text-gray-700">Active</label>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-3 border-t flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={handleCloseEditModal} disabled={editLoading}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleSaveEditMentor} disabled={editLoading}>
                {editLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save Changes'
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
      
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Mentor Management</h1>
        <p className="mt-1 text-sm text-gray-500">
          Manage mentor accounts and monitor assignment capacity. Maximum 10 students per mentor.
        </p>
      </div>

      {/* Mentor Capacity Overview */}
      <Card>
        <div className="p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-md bg-cyan-50 text-cyan-700">
              <Gauge className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold text-gray-900">Mentor Overview</h2>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-6">
            {[
              { label: 'Total Mentors', value: allMentors.length, classes: 'border-gray-200 bg-gray-50 text-gray-900' },
              { label: 'Active Mentors', value: activeMentors.length, classes: 'border-green-200 bg-green-50 text-green-800' },
              { label: 'Assigned Mentors', value: assignedMentors, classes: 'border-blue-200 bg-blue-50 text-blue-800' },
              { label: 'Registered Mentors', value: registeredMentorsCount, classes: 'border-cyan-200 bg-cyan-50 text-cyan-800' },
              { label: 'Full Mentors', value: fullMentors, classes: 'border-amber-200 bg-amber-50 text-amber-800' },
              { label: 'Over Capacity', value: overCapacityMentors, classes: 'border-red-200 bg-red-50 text-red-800' },
            ].map((item) => (
              <div key={item.label} className={`rounded-md border p-4 ${item.classes}`}>
                <p className="text-2xl font-bold tabular-nums">{item.value}</p>
                <p className="mt-1 text-xs font-semibold">{item.label}</p>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* Upload + session teachers */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 xl:items-start">
      <Card>
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-medium text-gray-900">
              Bulk Upload and Onboard Mentors
            </h2>
            <Button
              variant="outline"
              size="sm"
              onClick={downloadTemplate}
            >
              <Download className="mr-2 h-4 w-4" />
              Download Template
            </Button>
          </div>

          <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 min-h-[220px] flex items-center justify-center">
            <div className="text-center">
              <FileText className="mx-auto h-12 w-12 text-gray-400" />
              <div className="mt-4">
                <label className="cursor-pointer">
                  <span className="mt-2 block text-sm font-medium text-gray-900">
                    {selectedFile ? selectedFile.name : 'Click to select Excel file'}
                  </span>
                  <input
                    type="file"
                    className="hidden"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileSelect}
                    disabled={uploading || onboarding}
                  />
                </label>
                <p className="mt-1 text-xs text-gray-500">
                  Excel file with teacher information (max 5MB). Next step: choose mentors to onboard.
                </p>
              </div>
              
              {selectedFile && (
                <div className="mt-4 space-y-3">
                  <Button
                    onClick={handleUpload}
                    disabled={uploading || onboarding}
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        {uploadProgress || 'Processing...'}
                      </>
                    ) : (
                      <>
                        <Upload className="mr-2 h-4 w-4" />
                        Upload and Review Mentors
                      </>
                    )}
                  </Button>
                  {(uploading || onboarding) && uploadProgress && (
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                      <div className="flex items-center">
                        <Loader2 className="h-4 w-4 animate-spin text-blue-600 mr-2" />
                        <span className="text-sm font-medium text-blue-800">{uploadProgress}</span>
                      </div>
                      <div className="mt-2 w-full bg-blue-200 rounded-full h-2">
                        <div className="bg-blue-600 h-2 rounded-full animate-pulse" style={{ width: '75%' }}></div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {previewTeachers.length > 0 && (
            <div className="mt-6 border border-indigo-200 rounded-lg p-4 bg-indigo-50/40">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-indigo-900">Select Mentors To Onboard</h3>
                  <p className="text-xs text-indigo-700 mt-1">
                    {selectedPreviewCount} of {previewTeachers.length} selected
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={handleToggleSelectAll} disabled={onboarding}>
                    {allPreviewSelected ? 'Clear All' : 'Select All'}
                  </Button>
                  <Button size="sm" onClick={() => handleOnboardSelected(false)} disabled={onboarding || selectedPreviewCount === 0}>
                    {onboarding ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Onboarding...
                      </>
                    ) : (
                      `Onboard Selected (${selectedPreviewCount})`
                    )}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => handleOnboardSelected(true)} disabled={onboarding || previewTeachers.length === 0}>
                    Onboard All
                  </Button>
                </div>
              </div>

              <div className="overflow-x-auto border border-indigo-100 rounded-lg bg-white">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Select</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Phone Number</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Institute Name</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Institute PID</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">City</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">State</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Email</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Excel Row</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {previewTeachers.map((teacher) => (
                      <tr key={`${teacher.email}-${teacher.rowIndex}`} className="hover:bg-indigo-50/40">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <input
                            type="checkbox"
                            checked={selectedTeacherEmails.includes(teacher.email)}
                            onChange={() => handleToggleTeacherSelection(teacher.email)}
                            className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                            disabled={onboarding}
                          />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">{teacher.name}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">{teacher.phone || '—'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{teacher.institutionName}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">{teacher.pid || teacher.institutionId || '—'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">{teacher.city || '—'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">{teacher.state || '—'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">{teacher.email}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-500">{teacher.rowIndex}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {previewErrors.length > 0 && (
            <div className="mt-4 bg-red-50 border border-red-200 rounded-lg p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-medium text-red-900">
                  Invalid Mentors ({previewErrors.length})
                </h3>
                <p className="text-xs text-red-600">These rows have validation errors and will be skipped</p>
              </div>
              
              <div className="overflow-x-auto border border-red-100 rounded-lg bg-white">
                <table className="min-w-full divide-y divide-gray-200 text-xs">
                  <thead className="bg-red-50">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-medium text-red-700 uppercase">Row</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-red-700 uppercase">Name</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-red-700 uppercase">Email</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-red-700 uppercase">Phone</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-red-700 uppercase">PID</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-red-700 uppercase">Error</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {previewErrors.map((error, index) => (
                      <tr key={`${error.row}-${index}`} className="hover:bg-red-50">
                        <td className="px-3 py-2 whitespace-nowrap text-red-600 font-medium">{error.row}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-gray-700">{error.name || '—'}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-gray-600">{error.email || '—'}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-gray-600">{error.data?.phone || '—'}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-gray-600">{error.data?.pid || '—'}</td>
                        <td className="px-3 py-2 text-red-700">{error.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              
              <div className="mt-3 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                <p className="text-xs text-yellow-800">
                  <strong>Note:</strong> You can still onboard the {previewTeachers.length} valid mentor(s). 
                  Fix the errors in these {previewErrors.length} row(s) and upload again to add them.
                </p>
              </div>
            </div>
          )}

          {/* Upload Result */}
          {uploadResult && (
            <div className="mt-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {uploadResult.created > 0 && (
                  <div className="bg-green-50 p-4 rounded-lg">
                    <div className="flex items-center">
                      <CheckCircle className="h-5 w-5 text-green-600 mr-2" />
                      <div>
                        <p className="text-sm font-medium text-green-900">
                          Created
                        </p>
                        <p className="text-2xl font-bold text-green-600">
                          {uploadResult.created}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {uploadResult.skipped > 0 && (
                  <div className="bg-yellow-50 p-4 rounded-lg">
                    <div className="flex items-center">
                      <AlertCircle className="h-5 w-5 text-yellow-600 mr-2" />
                      <div>
                        <p className="text-sm font-medium text-yellow-900">
                          Skipped
                        </p>
                        <p className="text-2xl font-bold text-yellow-600">
                          {uploadResult.skipped}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {uploadResult.errors && uploadResult.errors.length > 0 && (
                  <div className="bg-red-50 p-4 rounded-lg">
                    <div className="flex items-center">
                      <XCircle className="h-5 w-5 text-red-600 mr-2" />
                      <div>
                        <p className="text-sm font-medium text-red-900">
                          Errors
                        </p>
                        <p className="text-2xl font-bold text-red-600">
                          {uploadResult.errors.length}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Error Details */}
              {uploadResult.errors && uploadResult.errors.length > 0 && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                  <h3 className="text-sm font-medium text-red-900 mb-2">
                    Upload Errors:
                  </h3>
                  <ul className="list-disc list-inside space-y-1 text-sm text-red-700">
                    {uploadResult.errors.map((error, index) => (
                      <li key={index}>{error.message || error}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Success Details */}
              {uploadResult.results && uploadResult.results.length > 0 && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <h3 className="text-sm font-medium text-green-900 mb-2">
                    Created Teachers:
                  </h3>
                  <div className="space-y-2">
                    {uploadResult.results.slice(0, 5).map((teacher, index) => (
                      <div key={index} className="flex items-center justify-between text-sm">
                        <span className="text-green-700">{teacher.name}</span>
                        <div className="flex items-center space-x-2">
                          <span className="text-green-600">{teacher.email}</span>
                          {teacher.emailSent ? (
                            <Mail className="h-4 w-4 text-green-600" />
                          ) : (
                            <AlertCircle className="h-4 w-4 text-yellow-600" title="Email not sent" />
                          )}
                        </div>
                      </div>
                    ))}
                    {uploadResult.results.length > 5 && (
                      <p className="text-xs text-green-600">
                        And {uploadResult.results.length - 5} more...
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* Teachers List — populated directly from upload response */}
      <Card>
        <div className="p-6 h-full">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-medium text-gray-900">
              Teachers Created This Session
              <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                {teachers.length}
              </span>
            </h2>
          </div>

          {teachers.length === 0 ? (
            <div className="text-center py-12 border-2 border-dashed border-gray-200 rounded-lg min-h-[220px] flex flex-col items-center justify-center">
              <Users className="mx-auto h-10 w-10 text-gray-300" />
              <p className="mt-2 text-sm text-gray-500 px-4">
                Upload an Excel file — created teachers will appear here instantly
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Phone</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Institute Name</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Institute PID</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">City</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">State</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Email</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Temp Password</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Email Sent</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Created</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {teachers.map((teacher) => (
                    <tr key={teacher._id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">
                        {teacher.name}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                        {teacher.phone || '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                        {teacher.institutionName || '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                        {teacher.pid || teacher.institutionId?.replace(/^AICTE[-_]?/i, '') || '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                        {teacher.city || '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                        {teacher.state || '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                        {teacher.email}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {teacher.password ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-yellow-50 border border-yellow-200 text-xs font-mono text-yellow-800">
                            <Key className="h-3 w-3" />
                            {teacher.password}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {teacher.emailSent ? (
                          <span className="inline-flex items-center gap-1 text-xs text-green-700">
                            <Mail className="h-3 w-3" /> Sent
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-yellow-600">
                            <AlertCircle className="h-3 w-3" /> Not sent
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-400">
                        {new Date(teacher.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>
      </div>

      {/* All Teachers (Mentors) from DB */}
      <Card>
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-medium text-gray-900">
              All Teachers (Mentors)
              <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800">
                {allMentors.length}
              </span>
            </h2>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={handleResetSelectedPasswords}
                disabled={mentorsLoading || resettingPasswords || selectedMentorCount === 0}
              >
                {resettingPasswords ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Resending...
                  </>
                ) : (
                  <>
                    <Mail className="mr-2 h-4 w-4" />
                    Resend Passwords ({selectedMentorCount})
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleToggleSelectAllRegisteredMentors}
                disabled={visibleRegisteredMentorIds.length === 0 || invitingRegisteredMentors}
              >
                {allVisibleRegisteredMentorsSelected ? 'Clear Registered' : 'Select Registered'}
              </Button>
              <Button
                size="sm"
                onClick={handleInviteRegisteredMentors}
                disabled={selectedRegisteredMentorIds.length === 0 || invitingRegisteredMentors}
                className="bg-cyan-600 hover:bg-cyan-700"
              >
                {invitingRegisteredMentors ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Mail className="mr-2 h-4 w-4" />
                    Invite Registered ({selectedRegisteredMentorIds.length})
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchAllMentors}
                disabled={mentorsLoading || resettingPasswords}
              >
                {mentorsLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Refresh
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Search + filters */}
          <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_auto]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Search by name, email, UID or institution ID..."
                value={mentorSearch}
                onChange={(e) => setMentorSearch(e.target.value)}
                className="w-full rounded-md border border-gray-300 py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <select
              value={mentorSourceFilter}
              onChange={(e) => {
                setMentorSourceFilter(e.target.value)
                setSelectedMentorIds([])
              }}
              className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Mentors</option>
              <option value="login">Login Mentors</option>
              <option value="registered">Registered Mentors</option>
            </select>
            <select
              value={mentorStateFilter}
              onChange={(e) => {
                setMentorStateFilter(e.target.value)
                setSelectedMentorIds([])
                setSelectedRegisteredMentorIds([])
              }}
              className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All States</option>
              {mentorStateOptions.map(({ key, label }) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
            <div className="md:col-span-3">
              <p className="text-xs text-gray-500">
                {selectedMentorCount} selected
                {filteredMentors.length > 0 ? ` • ${selectedVisibleCount} in current page` : ''}
                {selectedRegisteredMentorIds.length > 0 ? ` • ${selectedRegisteredMentorIds.length} registered selected` : ''}
                {mentorStateFilter !== 'all' ? ` • State: ${mentorStateOptions.find((item) => item.key === mentorStateFilter)?.label || mentorStateFilter}` : ''}
              </p>
            </div>
          </div>

          <div className="mb-4 flex flex-col gap-3 rounded-lg border border-gray-200 bg-gray-50 px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="mt-1 text-xs text-gray-500">
              Showing <span className="font-semibold text-gray-900">{mentorPageStart}</span> to{' '}
              <span className="font-semibold text-gray-900">{mentorPageEnd}</span> of{' '}
              <span className="font-semibold text-gray-900">{filteredMentors.length}</span> mentors
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={mentorPageSize}
                onChange={(e) => setMentorPageSize(Number(e.target.value))}
                className="text-sm border border-gray-300 rounded-md bg-white px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
              </select>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setMentorPage(Math.max(1, safeMentorPage - 1))}
                disabled={safeMentorPage <= 1}
              >
                Previous
              </Button>
              <span className="min-w-24 text-center text-sm font-medium text-gray-700">
                Page {safeMentorPage} / {mentorTotalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setMentorPage(Math.min(mentorTotalPages, safeMentorPage + 1))}
                disabled={safeMentorPage >= mentorTotalPages}
              >
                Next
              </Button>
            </div>
          </div>

          {mentorsError && (
            <div className="mb-4 bg-red-50 border border-red-200 rounded-lg p-3 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
              <span className="text-sm text-red-700">{mentorsError}</span>
            </div>
          )}

          {mentorsLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
            </div>
          ) : allMentors.length === 0 ? (
            <div className="text-center py-12 border-2 border-dashed border-gray-200 rounded-lg">
              <Users className="mx-auto h-10 w-10 text-gray-300" />
              <p className="mt-2 text-sm text-gray-500">No mentors found in the database</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <input
                        type="checkbox"
                        checked={allVisibleMentorsSelected}
                        onChange={handleToggleSelectAllMentors}
                        className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                        disabled={resettingPasswords || mentorsLoading || visibleMentorIds.length === 0}
                        title={allVisibleMentorsSelected ? 'Clear current page selection' : 'Select current page mentors'}
                      />
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Phone</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Institute Name</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Institute PID</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">City</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">State</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Email</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Assigned Students</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Approved Wells</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Joined</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {paginatedMentors
                    .map((mentor) => {
                      const isPortalOnly = Boolean(mentor.isPortalOnly)
                      const isRegisteredSelected = selectedRegisteredMentorIds.includes(mentor._id)
                      return (
                      <tr key={mentor._id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <input
                            type="checkbox"
                            checked={isPortalOnly ? isRegisteredSelected : selectedMentorIds.includes(mentor._id)}
                            onChange={() => isPortalOnly ? handleToggleRegisteredMentorSelection(mentor._id) : handleToggleMentorSelection(mentor._id)}
                            className={`h-4 w-4 rounded border-gray-300 focus:ring-indigo-500 ${isPortalOnly ? 'text-cyan-600' : 'text-indigo-600'}`}
                            disabled={isPortalOnly ? invitingRegisteredMentors : resettingPasswords}
                            title={isPortalOnly ? 'Select registered mentor for invitation' : 'Select mentor'}
                          />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <div className="h-8 w-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-semibold text-sm">
                              {mentor.name?.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-gray-900">{mentor.name}</span>
                                {(mentor.isRegisteredMentor || isPortalOnly) && (
                                  <span className="inline-flex items-center rounded-full bg-cyan-50 px-2 py-0.5 text-[11px] font-semibold text-cyan-700">
                                    Registered
                                  </span>
                                )}
                              </div>
                              {mentor.pinwellUid && (
                                <p className="text-xs text-gray-400">UID: {mentor.pinwellUid}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                          {mentor.profile?.phone || '—'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                          {mentor.institutionName || mentor.institutionId?.replace(/^AICTE[-_]?/i, '') || '—'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                          {mentor.inst_pid || mentor.pid || mentor.institutionId?.replace(/^AICTE[-_]?/i, '') || '—'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                          {mentor.city || '—'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                          {mentor.state || '—'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                          {mentor.email}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-center">
                          {isPortalOnly ? (
                            <span className="text-xs font-medium text-gray-400">Not onboarded</span>
                          ) : (() => {
                            const assignedCount = getAssignedCount(mentor)
                            const isOver = assignedCount > mentorCapacityLimit
                            const isFull = assignedCount >= mentorCapacityLimit
                            return (
                              <div className="min-w-24">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className={`font-bold ${isOver ? 'text-red-700' : isFull ? 'text-amber-700' : 'text-gray-900'}`}>{assignedCount}/10</span>
                                  <span className={isOver ? 'text-red-600' : isFull ? 'text-amber-600' : 'text-green-600'}>
                                    {isOver ? `${assignedCount - mentorCapacityLimit} over` : isFull ? 'Full' : `${mentorCapacityLimit - assignedCount} left`}
                                  </span>
                                </div>
                                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray-100">
                                  <div
                                    className={`h-full rounded-full ${isOver ? 'bg-red-500' : isFull ? 'bg-amber-500' : assignedCount >= 8 ? 'bg-amber-400' : 'bg-green-500'}`}
                                    style={{ width: `${Math.min(100, (assignedCount / mentorCapacityLimit) * 100)}%` }}
                                  />
                                </div>
                                {isOver && (
                                  <button
                                    type="button"
                                    onClick={() => setViewStudentsMentor(mentor)}
                                    className="mt-1 text-[11px] font-semibold text-red-700 hover:text-red-900"
                                  >
                                    Manage overload
                                  </button>
                                )}
                              </div>
                            )
                          })()}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {isPortalOnly ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-cyan-100 text-cyan-700">
                              <GraduationCap className="h-3 w-3" /> Registered only
                            </span>
                          ) : mentor.isActive ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700">
                              <CheckCircle className="h-3 w-3" /> Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">
                              <XCircle className="h-3 w-3" /> Inactive
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-center">
                          <span className="text-sm text-gray-700 font-medium">{isPortalOnly ? '—' : (mentor.approvedWellsCount ?? 0)}</span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-400">
                          {isPortalOnly ? 'Portal' : mentor.createdAt ? new Date(mentor.createdAt).toLocaleDateString() : '—'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            {isPortalOnly ? (
                              <span className="text-xs font-medium text-gray-400">No local actions</span>
                            ) : (
                              <>
                                <button
                                  title="View assigned students"
                                  onClick={() => setViewStudentsMentor(mentor)}
                                  className="p-1.5 rounded text-blue-500 hover:text-blue-700 hover:bg-blue-50 transition-colors"
                                >
                                  <Eye className="h-4 w-4" />
                                </button>
                                <button
                                  title="Assign students from same college/PID"
                                  onClick={() => setAssignStudentsMentor(mentor)}
                                  disabled={!mentor.isActive || mentorActionLoading === mentor._id || resettingPasswords}
                                  className="p-1.5 rounded text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 transition-colors disabled:opacity-50"
                                >
                                  <UserPlus className="h-4 w-4" />
                                </button>
                                <button
                                  title="Edit mentor details"
                                  onClick={() => handleOpenEditModal(mentor)}
                                  disabled={mentorActionLoading === mentor._id || resettingPasswords}
                                  className="p-1.5 rounded text-indigo-500 hover:text-indigo-700 hover:bg-indigo-50 transition-colors disabled:opacity-50"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  title={mentor.isActive ? 'Deactivate' : 'Activate'}
                                  disabled={mentorActionLoading === mentor._id || resettingPasswords}
                                  onClick={() => handleToggleActive(mentor)}
                                  className={`p-1.5 rounded hover:bg-gray-100 transition-colors disabled:opacity-50 ${
                                    mentor.isActive ? 'text-amber-600 hover:text-amber-700' : 'text-green-600 hover:text-green-700'
                                  }`}
                                >
                                  {mentorActionLoading === mentor._id ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : mentor.isActive ? (
                                    <UserX className="h-4 w-4" />
                                  ) : (
                                    <UserCheck className="h-4 w-4" />
                                  )}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                      )
                    })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      {/* Instructions */}
      <Card className="bg-blue-50">
        <div className="p-6">
          <h3 className="text-sm font-medium text-blue-900 mb-2">
            Excel File Format Instructions:
          </h3>
          <ul className="list-disc list-inside space-y-1 text-sm text-blue-700">
            <li><strong>Required columns (ALL mandatory):</strong> Name, Phone Number, Institute Name, Institute PID, Email</li>
            <li><strong>Profile/location columns:</strong> City and State are saved in the mentor profile and used in reports</li>
            <li><strong>State:</strong> Use consistent spelling such as GUJARAT or RAJASTHAN. Uploaded values are stored uppercase.</li>
            <li><strong>Phone Number:</strong> Must be 10 digits starting with 6-9 (Indian mobile format)</li>
            <li><strong>Institute PID:</strong> 3-50 characters, alphanumeric. This is the unique identifier for the institution.</li>
            <li><strong>Email:</strong> Must be valid format and unique</li>
            <li>City and State are optional for old Excel compatibility; blank values will be saved as empty profile fields</li>
            <li>Required fields with missing values will be rejected</li>
            <li>Duplicate emails in the file will be rejected</li>
            <li>Random passwords will be generated and emailed to mentors</li>
            <li>Download the template above for correct format with sample data</li>
          </ul>
        </div>
      </Card>
    </div>
  )
}
