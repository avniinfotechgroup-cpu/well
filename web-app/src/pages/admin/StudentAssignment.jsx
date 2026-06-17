import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import * as XLSX from 'xlsx'
import { useAuth } from '../../hooks/useAuth'
import { adminAPI, wellsAPI } from '../../services/api'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import {
  Users,
  Shuffle,
  CheckCircle,
  AlertCircle,
  UserCheck,
  UserX,
  Loader2,
  RefreshCw,
  Search,
  GraduationCap,
  Building2,
  Filter,
  Eye,
  Edit,
  Download,
  X,
  ToggleLeft,
  ToggleRight,
  DownloadCloud,
} from 'lucide-react'
import toast from 'react-hot-toast'

const normalizeInstitutionId = (value) => String(value || '').trim().replace(/^AICTE[-_]?/i, '')

const formatJoinedDate = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

const normalizeLookupValue = (value) => String(value || '').trim().toLowerCase()

const getRegisteredStudentName = (student = {}) => [
  student.student_first_name,
  student.student_middle_name,
  student.student_last_name,
].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()

const getRegisteredStudentCity = (student = {}) => String(
  student.student_city || student.city || student.institute_location || student.aicteProfile?.student_city || ''
).trim()

const getRegisteredStudentState = (student = {}) => String(
  student.student_state || student.state || student.aicteProfile?.student_state || ''
).trim().toUpperCase()

const getStudentContact = (student = {}) => String(
  student.profile?.phone
  || student.aicteProfile?.student_contact
  || student.phone
  || student.student_contact
  || ''
).trim()

const getStudentUid = (student = {}) => String(
  student.pinwellUid
  || student.aicteProfile?.student_uid
  || student.internshipId
  || ''
).trim()

const getAssignedMentorName = (student, mentorMap = {}) => {
  if (!student?.mentorId) return null
  const mentorId = String(student.mentorId)
  if (student.mentorName) return student.mentorName
  const mentor = mentorMap[mentorId]
  if (typeof mentor === 'string') return mentor
  if (mentor?.name) return mentor.name
  return 'Unknown mentor'
}

const mapRegisteredStudent = (student = {}) => {
  const email = String(student.student_email || '').trim()
  const uid = String(student.uid || '').trim()
  const institutionId = normalizeInstitutionId(student.institute_id)
  const city = getRegisteredStudentCity(student)
  const state = getRegisteredStudentState(student)
  const fallbackId = normalizeLookupValue([
    getRegisteredStudentName(student),
    email,
    institutionId,
  ].filter(Boolean).join('-')).replace(/[^a-z0-9_-]/g, '-')

  return {
    _id: `pinwell-${uid || email || fallbackId || 'student'}`,
    name: getRegisteredStudentName(student) || 'Registered Student',
    email,
    phone: String(student.student_contact || '').trim(),
    institutionId,
    institutionName: student.institute_name || '',
    city,
    state,
    mentorId: null,
    wellsSubmitted: 0,
    isActive: false,
    isPortalOnly: true,
    isRegisteredStudent: true,
    sourceType: 'registered',
    pinwellUid: uid,
    pinwellStatus: student.pinwell_status,
    aicteProfile: {
      student_contact: String(student.student_contact || '').trim(),
      student_city: city,
      student_state: state,
    },
  }
}

const mergeStudentsWithRegistered = (localStudents = [], registeredStudents = []) => {
  const localEmailSet = new Set(localStudents.map((student) => normalizeLookupValue(student.email)).filter(Boolean))
  const localUidSet = new Set(localStudents.map((student) => normalizeLookupValue(student.pinwellUid || student.uid)).filter(Boolean))
  const merged = localStudents.map((student) => {
    const email = normalizeLookupValue(student.email)
    const matchedRegistered = registeredStudents.find((registeredStudent) => (
      normalizeLookupValue(registeredStudent.student_email) === email
    ))

    return {
      ...student,
      sourceType: 'login',
      isRegisteredStudent: Boolean(matchedRegistered),
      pinwellUid: matchedRegistered?.uid || student.pinwellUid,
      pinwellStatus: matchedRegistered?.pinwell_status || student.pinwellStatus,
      phone: student.phone || matchedRegistered?.student_contact || '',
      city: student.city || (matchedRegistered ? getRegisteredStudentCity(matchedRegistered) : ''),
      state: student.state || (matchedRegistered ? getRegisteredStudentState(matchedRegistered) : ''),
      aicteProfile: {
        ...(student.aicteProfile || {}),
        student_contact: student.aicteProfile?.student_contact || matchedRegistered?.student_contact || '',
        student_city: student.aicteProfile?.student_city || (matchedRegistered ? getRegisteredStudentCity(matchedRegistered) : ''),
        student_state: student.aicteProfile?.student_state || (matchedRegistered ? getRegisteredStudentState(matchedRegistered) : ''),
      },
    }
  })

  registeredStudents.forEach((registeredStudent) => {
    const email = normalizeLookupValue(registeredStudent.student_email)
    const uid = normalizeLookupValue(registeredStudent.uid)
    if ((email && localEmailSet.has(email)) || (uid && localUidSet.has(uid))) return
    merged.push(mapRegisteredStudent(registeredStudent))
  })

  return merged
}

export default function StudentAssignment() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [students, setStudents] = useState([])
  const [mentors, setMentors] = useState([])
  const [institutions, setInstitutions] = useState([])
  const [selectedInstitution, setSelectedInstitution] = useState('all') // 'all' or specific ID
  const [studentsLoading, setStudentsLoading] = useState(false)
  const [assigning, setAssigning] = useState(false)
  const [assignmentResult, setAssignmentResult] = useState(null)
  const [studentSearch, setStudentSearch] = useState('')
  const [studentSourceFilter, setStudentSourceFilter] = useState('all')
  const [studentPage, setStudentPage] = useState(1)
  const [studentPageSize, setStudentPageSize] = useState(25)
  const [manualModalOpen, setManualModalOpen] = useState(false)
  const [manualStudent, setManualStudent] = useState(null)
  const [matchedMentors, setMatchedMentors] = useState([])
  const [manualLoading, setManualLoading] = useState(false)
  const [manualAssigningMentorId, setManualAssigningMentorId] = useState(null)
  const [selectedStudentIds, setSelectedStudentIds] = useState([])
  const [selectedRegisteredStudentIds, setSelectedRegisteredStudentIds] = useState([])
  const [invitingRegisteredStudents, setInvitingRegisteredStudents] = useState(false)
  const [syncingAicteProfile, setSyncingAicteProfile] = useState(false)
  const [syncingAicteStudentId, setSyncingAicteStudentId] = useState(null)
  const [bulkManualModalOpen, setBulkManualModalOpen] = useState(false)
  const [bulkManualRows, setBulkManualRows] = useState([])
  const [bulkManualLoading, setBulkManualLoading] = useState(false)
  const [bulkAssigning, setBulkAssigning] = useState(false)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editStudent, setEditStudent] = useState(null)
  const [editLoading, setEditLoading] = useState(false)
  const [studentActionLoadingId, setStudentActionLoadingId] = useState(null)
  const [summaryModal, setSummaryModal] = useState(null)
  const [stats, setStats] = useState({
    totalStudents: 0,
    assignedStudents: 0,
    unassignedStudents: 0,
    registeredStudents: 0,
    totalMentors: 0,
    activeMentors: 0
  })

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    setStudentPage(1)
  }, [selectedInstitution, studentSearch, studentSourceFilter, studentPageSize])

  const loadData = async () => {
    setStudentsLoading(true)
    try {
      const [studentsRes, mentorsRes, instRes] = await Promise.all([
        adminAPI.getStudents(),
        adminAPI.getMentors(),
        adminAPI.getInstitutions()
      ])

      const studentsList = studentsRes.data?.data?.users || []
      const mentorsList = mentorsRes.data?.data?.users || []
      const instList = instRes.data?.data || []
      let registeredStudentsList = []

      try {
        const pinwellStudentsRes = await adminAPI.getPinwellStudents()
        const pinwellStudents = pinwellStudentsRes.data?.data?.students || []
        registeredStudentsList = Array.isArray(pinwellStudents) ? pinwellStudents : []
      } catch (pinwellErr) {
        console.error('Failed to fetch registered PinWell students:', pinwellErr.response?.data || pinwellErr.message)
      }

      console.log(`✅ Loaded ${studentsList.length} students, ${mentorsList.length} mentors, ${instList.length} institutions`)

      // Fetch wells count for each student
      console.log('🔍 Fetching wells to count per student...')
      try {
        // Fetch all wells in batches (max 100 per request)
        let allWells = []
        let page = 1
        let hasMore = true

        while (hasMore && page <= 100) { // Safety limit: max 100 pages
          const wellsRes = await wellsAPI.getWells({ limit: 100, page })
          console.log(`📦 Fetched page ${page}`)

          const pageWells = wellsRes.data?.data?.data || wellsRes.data?.data || []
          allWells = [...allWells, ...pageWells]

          // Check if there are more pages
          const pagination = wellsRes.data?.data?.pagination || wellsRes.data?.pagination
          hasMore = pagination && pagination.page < pagination.pages
          page++

          if (!hasMore) break
        }

        console.log(`✅ Fetched ${allWells.length} total wells from ${page - 1} pages`)

        if (allWells.length > 0) {
          console.log('📝 Sample well:', allWells[0])
        }

        // Count wells per student
        const wellsCountMap = {}
        allWells.forEach(well => {
          const studentId = well.studentId?._id || well.studentId
          if (studentId) {
            const id = String(studentId)
            wellsCountMap[id] = (wellsCountMap[id] || 0) + 1
          }
        })

        console.log('📊 Wells count map:', wellsCountMap)

        // Add wells count to students
        studentsList.forEach(student => {
          const count = wellsCountMap[String(student._id)] || 0
          student.wellsSubmitted = count
          if (count > 0) {
            console.log(`✅ Student ${student.name} has ${count} wells`)
          }
        })

        console.log(`✅ Added wells count to ${studentsList.length} students`)
      } catch (wellsErr) {
        console.error('❌ Failed to fetch wells count:', wellsErr)
        console.error('Error details:', wellsErr.response?.data)
      }

      const mergedStudentsList = mergeStudentsWithRegistered(studentsList, registeredStudentsList)

      setStudents(mergedStudentsList)
      setMentors(mentorsList)
      setInstitutions(instList)

      setSelectedStudentIds((prev) => {
        const availableIds = new Set(mergedStudentsList.filter((student) => !student.isPortalOnly).map((student) => String(student._id)))
        return prev.filter((id) => availableIds.has(String(id)))
      })
      setSelectedRegisteredStudentIds((prev) => {
        const availableIds = new Set(mergedStudentsList.filter((student) => student.isPortalOnly).map((student) => String(student._id)))
        return prev.filter((id) => availableIds.has(String(id)))
      })

      computeStats(mergedStudentsList, mentorsList, selectedInstitution)
    } catch (err) {
      console.error('loadData error:', err.response?.data || err.message)
      toast.error('Failed to load data: ' + (err.response?.data?.message || err.message))
    } finally {
      setStudentsLoading(false)
    }
  }

  const computeStats = (studentsList, mentorsList, instFilter) => {
    const filtStudents = instFilter === 'all'
      ? studentsList
      : studentsList.filter(s => s.institutionId === instFilter)
    const filtMentors = instFilter === 'all'
      ? mentorsList
      : mentorsList.filter(m => m.institutionId === instFilter)

    const assignableStudents = filtStudents.filter(s => !s.isPortalOnly)
    const assigned = assignableStudents.filter(s => s.mentorId).length
    const activeMent = filtMentors.filter(m => m.isActive).length
    setStats({
      totalStudents: assignableStudents.length,
      assignedStudents: assigned,
      unassignedStudents: assignableStudents.length - assigned,
      registeredStudents: filtStudents.filter(s => s.isRegisteredStudent || s.isPortalOnly).length,
      totalMentors: filtMentors.length,
      activeMentors: activeMent
    })
  }

  // When institution filter changes, recompute stats
  const handleInstitutionChange = (instId) => {
    setSelectedInstitution(instId)
    computeStats(students, mentors, instId)
    setAssignmentResult(null)
    setSelectedStudentIds([])
  }

  const handleAssignStudents = async () => {
    if (stats.unassignedStudents === 0) {
      toast.error('No unassigned students found for this institution')
      return
    }
    if (stats.activeMentors === 0) {
      toast.error('No active mentors found for this institution')
      return
    }

    const instLabel = selectedInstitution === 'all' ? 'all institutions' : selectedInstitution
    if (!window.confirm(
      `Assign ${stats.unassignedStudents} unassigned students to ${stats.activeMentors} mentors in ${instLabel}?\n\nStudents will only be assigned to mentors from the same institution.`
    )) return

    setAssigning(true)
    setAssignmentResult(null)

    try {
      // Pass institutionId (null means "all institutions")
      const institutionId = selectedInstitution === 'all' ? null : selectedInstitution
      const result = await adminAPI.createBunches(institutionId)

      if (result.data.success) {
        const data = result.data.data
        setAssignmentResult(data)
        toast.success(`Successfully assigned ${data.assigned} students!`)
        loadData()
      }
    } catch (error) {
      console.error('Assignment error:', error)
      const msg = error.response?.data?.message || error.message || 'Error assigning students'
      toast.error(msg)
    } finally {
      setAssigning(false)
    }
  }

  const closeManualModal = () => {
    setManualModalOpen(false)
    setManualStudent(null)
    setMatchedMentors([])
    setManualLoading(false)
    setManualAssigningMentorId(null)
  }

  const handleOpenManualAssign = async (student) => {
    setManualModalOpen(true)
    setManualStudent(student)
    setMatchedMentors([])
    setManualLoading(true)

    try {
      const result = await adminAPI.getMatchedMentorsForStudent(student._id)
      const data = result.data?.data || {}
      setManualStudent(data.student || student)
      setMatchedMentors(Array.isArray(data.mentors) ? data.mentors : [])
    } catch (error) {
      toast.error(error.response?.data?.error || error.response?.data?.message || 'Failed to load matched mentors')
      closeManualModal()
    } finally {
      setManualLoading(false)
    }
  }

  const handleManualAssign = async (mentor) => {
    if (!manualStudent?._id) return

    const actionText = mentor.isCurrentMentor ? 'keep current assignment' : `assign ${manualStudent.name} to ${mentor.name}`
    if (!window.confirm(`Confirm ${actionText}?`)) return

    setManualAssigningMentorId(mentor._id)
    try {
      const response = await adminAPI.assignStudentToMentor(manualStudent._id, mentor._id)
      toast.success(response.data?.message || 'Student assigned successfully')
      closeManualModal()
      setAssignmentResult(null)
      await loadData()
    } catch (error) {
      toast.error(error.response?.data?.error || error.response?.data?.message || 'Manual assignment failed')
    } finally {
      setManualAssigningMentorId(null)
    }
  }

  const handleManualUnassign = async () => {
    if (!manualStudent?._id || !manualStudent?.mentorId) return

    if (!window.confirm(`Unassign ${manualStudent.name} from the current mentor?`)) return

    setManualAssigningMentorId('unassign')
    try {
      const response = await adminAPI.unassignStudent(manualStudent._id)
      toast.success(response.data?.message || 'Student unassigned successfully')
      closeManualModal()
      setAssignmentResult(null)
      await loadData()
    } catch (error) {
      toast.error(error.response?.data?.error || error.response?.data?.message || 'Unassign failed')
    } finally {
      setManualAssigningMentorId(null)
    }
  }

  const handleOpenEdit = (student) => {
    setEditStudent({
      _id: student._id,
      name: student.name || '',
      email: student.email || '',
      phone: student.phone || '',
      institutionId: normalizeInstitutionId(student.institutionId),
      institutionName: student.institutionName || '',
      city: student.city || student.aicteProfile?.student_city || '',
      state: student.state || student.aicteProfile?.student_state || '',
      isActive: student.isActive !== false,
      deletionInfo: student.deletionInfo || { isDeleted: false }
    })
    setEditModalOpen(true)
  }

  const closeEditModal = () => {
    setEditModalOpen(false)
    setEditStudent(null)
    setEditLoading(false)
  }

  const handleSaveEdit = async () => {
    if (!editStudent?._id) return

    if (!editStudent.name?.trim()) {
      toast.error('Name is required')
      return
    }

    if (!editStudent.email?.trim()) {
      toast.error('Email is required')
      return
    }

    if ((editStudent.city || '').trim().length > 100) {
      toast.error('City cannot exceed 100 characters')
      return
    }

    if ((editStudent.state || '').trim().length > 100) {
      toast.error('State cannot exceed 100 characters')
      return
    }

    setEditLoading(true)
    try {
      const response = await adminAPI.updateStudent(editStudent._id, {
        name: editStudent.name.trim(),
        email: editStudent.email.trim(),
        phone: editStudent.phone?.trim() || '',
        institutionId: normalizeInstitutionId(editStudent.institutionId),
        institutionName: editStudent.institutionName?.trim() || '',
        city: editStudent.city?.trim() || '',
        state: editStudent.state?.trim().toUpperCase() || '',
        isActive: editStudent.isActive
      })
      toast.success(response.data?.message || 'Student updated successfully')
      closeEditModal()
      await loadData()
    } catch (error) {
      toast.error(error.response?.data?.error || error.response?.data?.message || 'Failed to update student')
    } finally {
      setEditLoading(false)
    }
  }

  const applyUpdatedStudent = (updatedStudent) => {
    const nextStudents = students.map(student => (
      student._id === updatedStudent._id ? { ...student, ...updatedStudent } : student
    ))

    setStudents(nextStudents)
    setSelectedStudentIds(prev => prev.filter(id => id !== String(updatedStudent._id)))
    setEditStudent(prev => (
      prev?._id === updatedStudent._id ? { ...prev, ...updatedStudent } : prev
    ))
    computeStats(nextStudents, mentors, selectedInstitution)
  }

  const handleDisableStudent = async () => {
    if (!editStudent?._id || editLoading) return

    const confirmed = window.confirm(
      `Disable student "${editStudent.name}"?\n\nThis will deactivate the student and remove their current mentor assignment. You can enable it later from this same edit window.`
    )
    if (!confirmed) return

    setEditLoading(true)
    try {
      const response = await adminAPI.disableStudent(editStudent._id, 'Disabled from Student Management')
      toast.success(response.data?.message || 'Student disabled successfully')
      const updatedStudent = response.data?.data?.student
      if (updatedStudent) {
        applyUpdatedStudent(updatedStudent)
      } else {
        await loadData()
      }
    } catch (error) {
      toast.error(error.response?.data?.error || error.response?.data?.message || 'Failed to disable student')
    } finally {
      setEditLoading(false)
    }
  }

  const handleToggleStudentStatus = async (student) => {
    if (!student?._id || studentActionLoadingId) return

    const isActive = student.isActive !== false
    const action = isActive ? 'Disable' : 'Enable'
    const confirmed = window.confirm(
      isActive
        ? `Disable student "${student.name}"?\n\nThis will deactivate the student and remove their current mentor assignment. You can enable it later from this same list.`
        : `Enable student "${student.name}" and reactivate this student?`
    )
    if (!confirmed) return

    setStudentActionLoadingId(String(student._id))
    try {
      const response = isActive
        ? await adminAPI.disableStudent(student._id, 'Disabled from Student Management list')
        : await adminAPI.enableStudent(student._id)
      toast.success(response.data?.message || `Student ${isActive ? 'disabled' : 'enabled'} successfully`)
      const updatedStudent = response.data?.data?.student
      if (updatedStudent) {
        applyUpdatedStudent(updatedStudent)
      } else {
        await loadData()
      }
    } catch (error) {
      toast.error(error.response?.data?.error || error.response?.data?.message || `Failed to ${action.toLowerCase()} student`)
    } finally {
      setStudentActionLoadingId(null)
    }
  }

  const handleEnableStudent = async () => {
    if (!editStudent?._id || editLoading) return

    const confirmed = window.confirm(`Enable "${editStudent.name}" and reactivate this student?`)
    if (!confirmed) return

    setEditLoading(true)
    try {
      const response = await adminAPI.enableStudent(editStudent._id)
      toast.success(response.data?.message || 'Student enabled successfully')
      const updatedStudent = response.data?.data?.student
      if (updatedStudent) {
        applyUpdatedStudent(updatedStudent)
      } else {
        await loadData()
      }
    } catch (error) {
      toast.error(error.response?.data?.error || error.response?.data?.message || 'Failed to enable student')
    } finally {
      setEditLoading(false)
    }
  }

  const closeBulkManualModal = () => {
    setBulkManualModalOpen(false)
    setBulkManualRows([])
    setBulkManualLoading(false)
    setBulkAssigning(false)
  }

  const handleViewDetails = (student) => {
    // Navigate to dedicated student wells detail page
    navigate(`/admin/student-wells?studentId=${student._id}&studentName=${encodeURIComponent(student.name)}`)
  }

  const toggleStudentSelection = (studentId) => {
    const normalizedId = String(studentId)
    setSelectedStudentIds((prev) => (
      prev.includes(normalizedId)
        ? prev.filter((id) => id !== normalizedId)
        : [...prev, normalizedId]
    ))
  }

  const toggleRegisteredStudentSelection = (studentId) => {
    const normalizedId = String(studentId)
    setSelectedRegisteredStudentIds((prev) => (
      prev.includes(normalizedId)
        ? prev.filter((id) => id !== normalizedId)
        : [...prev, normalizedId]
    ))
  }

  const toggleSelectAllVisibleStudents = (visibleStudents) => {
    const selectableIds = visibleStudents
      .filter((student) => student.isActive)
      .map((student) => String(student._id))

    if (selectableIds.length === 0) return

    const allSelected = selectableIds.every((id) => selectedStudentIds.includes(id))

    if (allSelected) {
      setSelectedStudentIds((prev) => prev.filter((id) => !selectableIds.includes(id)))
      return
    }

    setSelectedStudentIds((prev) => {
      const merged = new Set([...prev, ...selectableIds])
      return [...merged]
    })
  }

  const toggleSelectAllVisibleRegisteredStudents = (visibleStudents) => {
    const selectableIds = visibleStudents
      .filter((student) => student.isPortalOnly)
      .map((student) => String(student._id))

    if (selectableIds.length === 0) return

    const allSelected = selectableIds.every((id) => selectedRegisteredStudentIds.includes(id))

    if (allSelected) {
      setSelectedRegisteredStudentIds((prev) => prev.filter((id) => !selectableIds.includes(id)))
      return
    }

    setSelectedRegisteredStudentIds((prev) => {
      const merged = new Set([...prev, ...selectableIds])
      return [...merged]
    })
  }

  const inviteSelectedRegisteredStudents = async () => {
    const selectedRows = students.filter((student) => (
      student.isPortalOnly && selectedRegisteredStudentIds.includes(String(student._id))
    ))

    if (selectedRows.length === 0) {
      toast.error('Select at least one registered-only student')
      return
    }

    if (!window.confirm(`Create local accounts and send invitation emails to ${selectedRows.length} registered student(s)?`)) return

    setInvitingRegisteredStudents(true)
    try {
      const response = await adminAPI.invitePinwellUsers('student', selectedRows)
      const data = response.data?.data || {}
      toast.success(`Invitations sent: ${data.invited || 0}. Created: ${data.created || 0}. Skipped: ${data.skipped || 0}.`)
      setSelectedRegisteredStudentIds([])
      await loadData()
    } catch (error) {
      toast.error(error.response?.data?.message || error.response?.data?.error || 'Failed to send student invitations')
    } finally {
      setInvitingRegisteredStudents(false)
    }
  }

  const applySyncedStudentUpdate = (studentId, updatedStudent) => {
    if (!updatedStudent) return
    setStudents((prev) => prev.map((student) => (
      String(student._id) === String(studentId)
        ? { ...student, ...updatedStudent, wellsSubmitted: student.wellsSubmitted }
        : student
    )))
  }

  const syncSingleStudentAicteProfile = async (student) => {
    if (!student || student.isPortalOnly) return

    const studentId = String(student._id)
    const studentUid = getStudentUid(student)
    if (!studentUid) {
      toast.error(`${student.name || 'Student'} has no UID to sync from AICTE`)
      return
    }

    setSyncingAicteStudentId(studentId)
    try {
      const response = await adminAPI.syncStudentAicteProfile(studentId)
      const updatedStudent = response.data?.data?.student
      applySyncedStudentUpdate(studentId, updatedStudent)
      toast.success(`Synced AICTE profile for ${student.name}`)
    } catch (error) {
      toast.error(error.response?.data?.message || error.response?.data?.error || 'Failed to sync student from AICTE')
    } finally {
      setSyncingAicteStudentId(null)
    }
  }

  const syncSelectedStudentsAicteProfile = async () => {
    const syncableIds = selectedStudentIds.filter((studentId) => {
      const student = students.find((item) => String(item._id) === String(studentId))
      return student && !student.isPortalOnly && student.isActive !== false
    })

    if (syncableIds.length === 0) {
      toast.error('Select at least one active local student to sync')
      return
    }

    const missingUidCount = syncableIds.filter((studentId) => {
      const student = students.find((item) => String(item._id) === String(studentId))
      return !getStudentUid(student)
    }).length

    const confirmMessage = missingUidCount > 0
      ? `Sync ${syncableIds.length} selected student(s) from AICTE? ${missingUidCount} selected student(s) have no UID and may fail.`
      : `Sync ${syncableIds.length} selected student(s) from AICTE portal?`

    if (!window.confirm(confirmMessage)) return

    setSyncingAicteProfile(true)
    try {
      const response = await adminAPI.syncStudentsAicteProfileBulk(syncableIds)
      const data = response.data?.data || {}
      const results = Array.isArray(data.results) ? data.results : []

      results.filter((row) => row.success).forEach((row) => {
        if (row.student) {
          applySyncedStudentUpdate(row.studentId, row.student)
        }
      })

      if ((data.failed || 0) > 0) {
        toast.error(`Synced ${data.successful || 0} student(s). ${data.failed || 0} failed.`)
      } else {
        toast.success(`Synced ${data.successful || 0} student(s) from AICTE`)
      }

      await loadData()
    } catch (error) {
      toast.error(error.response?.data?.message || error.response?.data?.error || 'Failed to sync selected students')
    } finally {
      setSyncingAicteProfile(false)
    }
  }

  const openBulkManualAssign = async () => {
    if (selectedStudentIds.length === 0) {
      toast.error('Select at least one active student')
      return
    }

    setBulkManualModalOpen(true)
    setBulkManualLoading(true)
    setBulkManualRows([])

    try {
      const response = await adminAPI.getMatchedMentorsForStudents(selectedStudentIds)
      const payload = response.data?.data || {}
      const rows = Array.isArray(payload.students)
        ? payload.students.map((entry) => {
          const student = entry.student || {}
          const currentMentorId = student.mentorId ? String(student.mentorId) : ''
          return {
            studentId: String(student._id || entry.studentId || ''),
            studentName: student.name || 'Unknown Student',
            institutionId: student.institutionId || '—',
            institutionName: student.institutionName || '',
            mentors: Array.isArray(entry.mentors) ? entry.mentors : [],
            currentMentorId,
            selectedMentorId: currentMentorId,
          }
        })
        : []

      setBulkManualRows(rows)

      if (rows.length === 0) {
        toast.error('No matched mentors available for selected students')
      }
    } catch (error) {
      toast.error(error.response?.data?.error || error.response?.data?.message || 'Failed to load matched mentors')
      closeBulkManualModal()
    } finally {
      setBulkManualLoading(false)
    }
  }

  const handleBulkMentorChange = (studentId, mentorId) => {
    setBulkManualRows((prev) => prev.map((row) => (
      row.studentId === String(studentId)
        ? { ...row, selectedMentorId: String(mentorId || '') }
        : row
    )))
  }

  const submitBulkManualAssign = async () => {
    const assignments = bulkManualRows
      .filter((row) => row.selectedMentorId && row.selectedMentorId !== row.currentMentorId)
      .map((row) => ({
        studentId: row.studentId,
        mentorId: row.selectedMentorId,
      }))

    if (assignments.length === 0) {
      toast.error('Select at least one new mentor assignment')
      return
    }

    setBulkAssigning(true)

    try {
      const response = await adminAPI.assignStudentsToMentorsBulk(assignments)
      const result = response.data?.data || {}
      toast.success(`Manual assignment completed: ${result.totalSuccessful || 0} successful, ${result.totalFailed || 0} failed`)
      closeBulkManualModal()
      setSelectedStudentIds([])
      setAssignmentResult(null)
      await loadData()
    } catch (error) {
      toast.error(error.response?.data?.error || error.response?.data?.message || 'Bulk manual assignment failed')
    } finally {
      setBulkAssigning(false)
    }
  }

  if (user.role !== 'admin' && user.role !== 'superadmin') {
    return (
      <div className="text-center py-12">
        <AlertCircle className="mx-auto h-12 w-12 text-red-400" />
        <h3 className="mt-2 text-sm font-medium text-gray-900">Access Denied</h3>
        <p className="mt-1 text-sm text-gray-500">You do not have permission to access this page</p>
      </div>
    )
  }

  // Filtered students/mentors for the table
  const filteredStudents = (() => {
    let list = selectedInstitution === 'all' ? students : students.filter(s => s.institutionId === selectedInstitution)
    if (studentSourceFilter === 'login') {
      list = list.filter(s => !s.isPortalOnly)
    } else if (studentSourceFilter === 'registered') {
      list = list.filter(s => s.isRegisteredStudent || s.isPortalOnly)
    }
    if (studentSearch.trim()) {
      const q = studentSearch.toLowerCase()
      list = list.filter(s =>
        s.name?.toLowerCase().includes(q) ||
        s.email?.toLowerCase().includes(q) ||
        s.pinwellUid?.toLowerCase().includes(q) ||
        s.institutionId?.toLowerCase().includes(q) ||
        s.city?.toLowerCase().includes(q) ||
        s.state?.toLowerCase().includes(q) ||
        s.aicteProfile?.student_city?.toLowerCase().includes(q) ||
        s.aicteProfile?.student_state?.toLowerCase().includes(q)
      )
    }
    return list
  })()
  const studentTotalPages = Math.max(1, Math.ceil(filteredStudents.length / studentPageSize))
  const safeStudentPage = Math.min(studentPage, studentTotalPages)
  const studentPageStart = filteredStudents.length === 0 ? 0 : (safeStudentPage - 1) * studentPageSize + 1
  const studentPageEnd = Math.min(safeStudentPage * studentPageSize, filteredStudents.length)
  const paginatedStudents = filteredStudents.slice(studentPageStart - 1, studentPageEnd)

  const mentorMap = Object.fromEntries(mentors.map((mentor) => [String(mentor._id), mentor]))
  const scopedStudents = selectedInstitution === 'all'
    ? students
    : students.filter(s => s.institutionId === selectedInstitution)
  const scopedMentors = selectedInstitution === 'all'
    ? mentors
    : mentors.filter(m => m.institutionId === selectedInstitution)
  const getMentorAssignedCount = (mentor) => {
    if (Array.isArray(mentor.assignedStudents)) return mentor.assignedStudents.length
    if (Number.isFinite(Number(mentor.studentsAssigned))) return Number(mentor.studentsAssigned)
    return scopedStudents.filter((student) => String(student.mentorId || '') === String(mentor._id || '')).length
  }
  const getSummaryRows = (type) => {
    if (type === 'assigned') return scopedStudents.filter((student) => !student.isPortalOnly && student.mentorId)
    if (type === 'unassigned') return scopedStudents.filter((student) => !student.isPortalOnly && !student.mentorId)
    if (type === 'registered') return scopedStudents.filter((student) => student.isRegisteredStudent || student.isPortalOnly)
    if (type === 'activeMentors') return scopedMentors.filter((mentor) => mentor.isActive)
    return scopedStudents.filter((student) => !student.isPortalOnly)
  }
  const getSummaryMeta = (type) => {
    const meta = {
      totalStudents: {
        title: 'Total Students',
        description: 'Students who have logged in and exist in the current institution filter.',
        fileName: 'total-students',
        kind: 'students',
      },
      assigned: {
        title: 'Assigned Students',
        description: 'Students already mapped to mentors.',
        fileName: 'assigned-students',
        kind: 'students',
      },
      unassigned: {
        title: 'Unassigned Students',
        description: 'Students still waiting for mentor assignment.',
        fileName: 'unassigned-students',
        kind: 'students',
      },
      registered: {
        title: 'Registered Students',
        description: 'Students registered on the National Internship Portal with PinWell status = 1.',
        fileName: 'registered-students',
        kind: 'students',
      },
      activeMentors: {
        title: 'Active Mentors',
        description: 'Active mentors available in the current institution filter.',
        fileName: 'active-mentors',
        kind: 'mentors',
      },
    }
    return meta[type] || meta.totalStudents
  }
  const formatStudentForExport = (student) => ({
    Name: student.name || '',
    Email: student.email || '',
    Phone: student.phone || '',
    'Institution Name': student.institutionName || '',
    'Institution ID': student.institutionId || '',
    'Joined Date': formatJoinedDate(student.createdAt),
    'Assigned Mentor': getAssignedMentorName(student, mentorMap) || 'Unassigned',
    'Wells Submitted': student.wellsSubmitted || 0,
    Source: student.isPortalOnly ? 'Registered only' : 'Login',
    Status: student.isPortalOnly ? 'Registered only' : (student.isActive ? 'Active' : 'Inactive'),
  })
  const formatMentorForExport = (mentor) => ({
    Name: mentor.name || '',
    Email: mentor.email || '',
    Phone: mentor.phone || '',
    'Institution Name': mentor.institutionName || '',
    'Institution ID': mentor.institutionId || '',
    'Assigned Students': getMentorAssignedCount(mentor),
    Status: mentor.isActive ? 'Active' : 'Inactive',
  })
  const downloadSummaryExcel = (type) => {
    const meta = getSummaryMeta(type)
    const rows = getSummaryRows(type)
    if (rows.length === 0) {
      toast.error('No records available to download')
      return
    }

    const exportRows = meta.kind === 'mentors'
      ? rows.map(formatMentorForExport)
      : rows.map(formatStudentForExport)
    const worksheet = XLSX.utils.json_to_sheet(exportRows)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, meta.title.slice(0, 31))
    const scope = selectedInstitution === 'all' ? 'all-institutions' : String(selectedInstitution).replace(/[^a-z0-9_-]/gi, '-')
    XLSX.writeFile(workbook, `${meta.fileName}-${scope}.xlsx`)
  }
  const selectableVisibleIds = paginatedStudents
    .filter((student) => student.isActive && !student.isPortalOnly)
    .map((student) => String(student._id))
  const allVisibleSelected = selectableVisibleIds.length > 0
    && selectableVisibleIds.every((id) => selectedStudentIds.includes(id))
  const selectableRegisteredVisibleIds = paginatedStudents
    .filter((student) => student.isPortalOnly)
    .map((student) => String(student._id))
  const allRegisteredVisibleSelected = selectableRegisteredVisibleIds.length > 0
    && selectableRegisteredVisibleIds.every((id) => selectedRegisteredStudentIds.includes(id))

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Student-Mentor Assignment</h1>
        <p className="mt-1 text-sm text-gray-500">
          Assign students to mentors from the <strong>same institution</strong>. Max 10 students per mentor.
        </p>
      </div>

      {/* Institution Filter */}
      <Card>
        <div className="p-4 flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-gray-500" />
            <span className="text-sm font-medium text-gray-700">Filter by Institution:</span>
          </div>
          <select
            value={selectedInstitution}
            onChange={e => handleInstitutionChange(e.target.value)}
            className="text-sm border border-gray-300 rounded-md px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Institutions</option>
            {institutions.map(inst => (
              <option key={inst.institutionId} value={inst.institutionId}>
                {inst.institutionName || inst.institutionId?.replace(/^AICTE-/i, '') || inst.institutionId} — {inst.students} students, {inst.mentors} mentors
              </option>
            ))}
          </select>
          <Button variant="outline" size="sm" onClick={loadData} disabled={studentsLoading}>
            {studentsLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <><RefreshCw className="h-4 w-4 mr-1" />Refresh</>}
          </Button>
        </div>
      </Card>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card className="transition-all hover:-translate-y-0.5 hover:shadow-md">
          <button
            type="button"
            onClick={() => setSummaryModal('totalStudents')}
            className="w-full p-5 flex items-center text-left focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-inset rounded-lg"
          >
            <Users className="h-8 w-8 text-blue-600 flex-shrink-0" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-500">Total Students</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.totalStudents}</p>
              <p className="mt-1 text-xs font-medium text-blue-600">View list</p>
            </div>
          </button>
        </Card>
        <Card className="transition-all hover:-translate-y-0.5 hover:shadow-md">
          <button
            type="button"
            onClick={() => setSummaryModal('assigned')}
            className="w-full p-5 flex items-center text-left focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-inset rounded-lg"
          >
            <UserCheck className="h-8 w-8 text-green-600 flex-shrink-0" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-500">Assigned</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.assignedStudents}</p>
              <p className="mt-1 text-xs font-medium text-green-600">View list</p>
            </div>
          </button>
        </Card>
        <Card className="transition-all hover:-translate-y-0.5 hover:shadow-md">
          <button
            type="button"
            onClick={() => setSummaryModal('unassigned')}
            className="w-full p-5 flex items-center text-left focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:ring-inset rounded-lg"
          >
            <UserX className="h-8 w-8 text-yellow-600 flex-shrink-0" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-500">Unassigned</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.unassignedStudents}</p>
              <p className="mt-1 text-xs font-medium text-yellow-700">View list</p>
            </div>
          </button>
        </Card>
        <Card className="transition-all hover:-translate-y-0.5 hover:shadow-md">
          <button
            type="button"
            onClick={() => setSummaryModal('registered')}
            className="w-full p-5 flex items-center text-left focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:ring-inset rounded-lg"
          >
            <GraduationCap className="h-8 w-8 text-cyan-600 flex-shrink-0" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-500">Registered</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.registeredStudents}</p>
              <p className="mt-1 text-xs font-medium text-cyan-700">View list</p>
            </div>
          </button>
        </Card>
        <Card className="transition-all hover:-translate-y-0.5 hover:shadow-md">
          <button
            type="button"
            onClick={() => setSummaryModal('activeMentors')}
            className="w-full p-5 flex items-center text-left focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-inset rounded-lg"
          >
            <Users className="h-8 w-8 text-purple-600 flex-shrink-0" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-500">Active Mentors</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.activeMentors}/{stats.totalMentors}</p>
              <p className="mt-1 text-xs font-medium text-purple-600">View list</p>
            </div>
          </button>
        </Card>
      </div>

      {/* Assignment Action */}
      <Card>
        <div className="p-6">
          <h2 className="text-lg font-medium text-gray-900 mb-4">Assign Students to Mentors</h2>
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
            <div className="flex items-start gap-3">
              <Building2 className="h-5 w-5 text-blue-600 mt-0.5 flex-shrink-0" />
              <div className="text-sm text-blue-800">
                <p className="font-medium mb-1">Institution-Based Assignment</p>
                <p className="text-xs text-blue-700">
                  Each mentor will only receive students from their <strong>same institution</strong>.
                  Students are distributed randomly among active mentors (max 10 per mentor).
                  {selectedInstitution !== 'all' && (
                    <span className="font-semibold"> Currently scoped to: {selectedInstitution}</span>
                  )}
                </p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              onClick={handleAssignStudents}
              disabled={assigning || stats.unassignedStudents === 0 || stats.activeMentors === 0}
            >
              {assigning ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Assigning...</>
              ) : (
                <><Shuffle className="mr-2 h-4 w-4" />
                  Assign {stats.unassignedStudents} Unassigned Students
                  {selectedInstitution !== 'all' && ` (${selectedInstitution})`}
                </>
              )}
            </Button>
            {stats.unassignedStudents === 0 && stats.totalStudents > 0 && (
              <span className="flex items-center text-sm text-green-600 font-medium">
                <CheckCircle className="h-4 w-4 mr-1" /> All students assigned
              </span>
            )}
          </div>
        </div>
      </Card>

      {/* Assignment Result */}
      {assignmentResult && (
        <Card className="bg-green-50 border-green-200">
          <div className="p-6">
            <div className="flex items-center mb-4">
              <CheckCircle className="h-6 w-6 text-green-600 mr-2" />
              <h2 className="text-lg font-medium text-green-900">Assignment Completed Successfully</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              <div className="bg-white rounded-lg p-4">
                <p className="text-sm font-medium text-gray-500">Students Assigned</p>
                <p className="text-2xl font-bold text-green-600">{assignmentResult.assigned}</p>
              </div>
              <div className="bg-white rounded-lg p-4">
                <p className="text-sm font-medium text-gray-500">Mentors Involved</p>
                <p className="text-2xl font-bold text-blue-600">{assignmentResult.mentorCount || stats.activeMentors}</p>
              </div>
              <div className="bg-white rounded-lg p-4">
                <p className="text-sm font-medium text-gray-500">Avg Students/Mentor</p>
                <p className="text-2xl font-bold text-purple-600">
                  {assignmentResult.mentorCount
                    ? (assignmentResult.assigned / assignmentResult.mentorCount).toFixed(1)
                    : '—'}
                </p>
              </div>
            </div>
            {assignmentResult.assignments?.length > 0 && (
              <div className="bg-white rounded-lg p-4">
                <h3 className="text-sm font-medium text-gray-900 mb-2">
                  Assignment Details (first {Math.min(10, assignmentResult.assignments.length)}):
                </h3>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {assignmentResult.assignments.slice(0, 10).map((a, i) => (
                    <div key={i} className="flex items-center text-sm border-b pb-1.5">
                      <span className="font-medium text-gray-700 flex-1">{a.studentName}</span>
                      <span className="text-gray-400 mx-2">→</span>
                      <span className="text-gray-700">{a.mentorName}</span>
                    </div>
                  ))}
                  {assignmentResult.assignments.length > 10 && (
                    <p className="text-xs text-gray-500 pt-1">
                      +{assignmentResult.assignments.length - 10} more...
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Students Table */}
      <Card>
        <div className="p-6">
          <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
            <h2 className="text-lg font-medium text-gray-900">
              Students
              <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                {filteredStudents.length}
              </span>
            </h2>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => toggleSelectAllVisibleStudents(paginatedStudents)}
                disabled={selectableVisibleIds.length === 0}
              >
                {allVisibleSelected ? 'Clear Selection' : 'Select All'}
              </Button>
              <Button
                size="sm"
                onClick={openBulkManualAssign}
                disabled={selectedStudentIds.length === 0}
              >
                Manual Assign ({selectedStudentIds.length})
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={syncSelectedStudentsAicteProfile}
                disabled={selectedStudentIds.length === 0 || syncingAicteProfile}
                title="Fetch contact, state, and district from AICTE using student UID"
              >
                {syncingAicteProfile ? (
                  <><Loader2 className="h-4 w-4 animate-spin mr-1" />Syncing...</>
                ) : (
                  <><DownloadCloud className="h-4 w-4 mr-1" />Sync AICTE Data ({selectedStudentIds.length})</>
                )}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => toggleSelectAllVisibleRegisteredStudents(paginatedStudents)}
                disabled={selectableRegisteredVisibleIds.length === 0 || invitingRegisteredStudents}
              >
                {allRegisteredVisibleSelected ? 'Clear Registered' : 'Select Registered'}
              </Button>
              <Button
                size="sm"
                onClick={inviteSelectedRegisteredStudents}
                disabled={selectedRegisteredStudentIds.length === 0 || invitingRegisteredStudents}
                className="bg-cyan-600 hover:bg-cyan-700"
              >
                {invitingRegisteredStudents ? (
                  <><Loader2 className="h-4 w-4 animate-spin mr-1" />Sending...</>
                ) : (
                  <>Invite Registered ({selectedRegisteredStudentIds.length})</>
                )}
              </Button>
            </div>
          </div>

          <div className="mb-4 grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search by name, email, UID or institution ID..."
                value={studentSearch}
                onChange={e => setStudentSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <select
              value={studentSourceFilter}
              onChange={e => {
                setStudentSourceFilter(e.target.value)
                setSelectedStudentIds([])
              }}
              className="text-sm border border-gray-300 rounded-md px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Students</option>
              <option value="login">Login Students</option>
              <option value="registered">Registered Students</option>
            </select>
          </div>
          <div className="mb-4 flex flex-col gap-3 rounded-lg border border-gray-200 bg-gray-50 px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-gray-600">
              Showing <span className="font-semibold text-gray-900">{studentPageStart}</span> to{' '}
              <span className="font-semibold text-gray-900">{studentPageEnd}</span> of{' '}
              <span className="font-semibold text-gray-900">{filteredStudents.length}</span> students
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={studentPageSize}
                onChange={e => setStudentPageSize(Number(e.target.value))}
                className="text-sm border border-gray-300 rounded-md bg-white px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
              </select>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setStudentPage(Math.max(1, safeStudentPage - 1))}
                disabled={safeStudentPage <= 1}
              >
                Previous
              </Button>
              <span className="min-w-24 text-center text-sm font-medium text-gray-700">
                Page {safeStudentPage} / {studentTotalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setStudentPage(Math.min(studentTotalPages, safeStudentPage + 1))}
                disabled={safeStudentPage >= studentTotalPages}
              >
                Next
              </Button>
            </div>
          </div>

          {studentsLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="text-center py-12 border-2 border-dashed border-gray-200 rounded-lg">
              <GraduationCap className="mx-auto h-12 w-12 text-gray-300" />
              <h3 className="mt-2 text-sm font-medium text-gray-900">No students found</h3>
              <p className="mt-1 text-sm text-gray-500">Students appear here after they log in / register</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Select</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Student</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Email</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Institute Name</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Institution ID</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">City / District</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">State</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Contact</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Joined</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Assigned Mentor</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Wells</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Action</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {paginatedStudents.map(student => {
                    const mentorName = getAssignedMentorName(student, mentorMap)
                    const studentId = String(student._id)
                    const isSelected = selectedStudentIds.includes(studentId)
                    const isPortalOnly = Boolean(student.isPortalOnly)
                    const isRegisteredSelected = selectedRegisteredStudentIds.includes(studentId)
                    return (
                      <tr key={student._id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <input
                            type="checkbox"
                            checked={isPortalOnly ? isRegisteredSelected : isSelected}
                            disabled={isPortalOnly ? invitingRegisteredStudents : !student.isActive}
                            onChange={() => isPortalOnly ? toggleRegisteredStudentSelection(studentId) : toggleStudentSelection(studentId)}
                            className={`h-4 w-4 rounded border-gray-300 focus:ring-blue-500 ${isPortalOnly ? 'text-cyan-600' : 'text-blue-600'}`}
                            title={isPortalOnly ? 'Select registered student for invitation' : 'Select student'}
                          />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 font-semibold text-sm">
                              {student.name?.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-gray-900">{student.name}</span>
                                {(student.isRegisteredStudent || isPortalOnly) && (
                                  <span className="inline-flex items-center rounded-full bg-cyan-50 px-2 py-0.5 text-[11px] font-semibold text-cyan-700">
                                    Registered
                                  </span>
                                )}
                              </div>
                              {student.pinwellUid && (
                                <p className="text-xs text-gray-400">UID: {student.pinwellUid}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">{student.email}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                          {student.institutionName || '—'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                          {student.institutionId?.replace(/^AICTE[-_]?/i, '') || '—'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                          {student.city || student.aicteProfile?.student_city || '-'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                          {student.state || student.aicteProfile?.student_state || '-'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                          {getStudentContact(student) || '—'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                          {formatJoinedDate(student.createdAt)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {isPortalOnly ? (
                            <div className="flex items-center gap-1 text-sm text-cyan-700">
                              <GraduationCap className="h-4 w-4" />
                              Registered only
                            </div>
                          ) : mentorName ? (
                            <div className="text-sm text-green-700">
                              <div className="flex items-center gap-1 font-medium">
                                <UserCheck className="h-4 w-4" />
                                {mentorName}
                              </div>
                              {(student.mentorEmail || mentorMap[String(student.mentorId)]?.email) && (
                                <div className="mt-0.5 pl-5 text-xs text-green-600">
                                  {student.mentorEmail || mentorMap[String(student.mentorId)]?.email}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center gap-1 text-sm text-yellow-600">
                              <UserX className="h-4 w-4" />
                              Unassigned
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-center text-sm text-gray-700">
                          {isPortalOnly ? '—' : `${student.wellsSubmitted || 0} / 5`}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`px-2 py-0.5 inline-flex text-xs leading-5 font-semibold rounded-full ${isPortalOnly ? 'bg-cyan-100 text-cyan-800' : student.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>
                            {isPortalOnly ? 'Registered only' : student.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            {isPortalOnly ? (
                              <span className="text-xs font-medium text-gray-400">No local actions</span>
                            ) : (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleViewDetails(student)}
                                  title="View Details"
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleOpenEdit(student)}
                                  title="Edit Student"
                                >
                                  <Edit className="h-4 w-4" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleToggleStudentStatus(student)}
                                  disabled={studentActionLoadingId === studentId}
                                  title={student.isActive === false ? 'Enable Student' : 'Disable Student'}
                                  className={student.isActive === false ? 'border-green-300 text-green-700 hover:bg-green-50' : 'border-amber-300 text-amber-700 hover:bg-amber-50'}
                                >
                                  {studentActionLoadingId === studentId ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : student.isActive === false ? (
                                    <ToggleLeft className="h-4 w-4" />
                                  ) : (
                                    <ToggleRight className="h-4 w-4" />
                                  )}
                                  <span className="ml-1">{student.isActive === false ? 'Enable' : 'Disable'}</span>
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => syncSingleStudentAicteProfile(student)}
                                  disabled={!getStudentUid(student) || syncingAicteStudentId === studentId || syncingAicteProfile}
                                  title={getStudentUid(student) ? 'Sync contact, state, and district from AICTE' : 'Student UID required for AICTE sync'}
                                >
                                  {syncingAicteStudentId === studentId ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <DownloadCloud className="h-4 w-4" />
                                  )}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleOpenManualAssign(student)}
                                  disabled={!student.isActive}
                                  title="Manual Assign"
                                >
                                  Manual Assign
                                </Button>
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

      {/* Info */}
      <Card className="bg-blue-50">
        <div className="p-5">
          <h3 className="text-sm font-medium text-blue-900 mb-2">Assignment Rules:</h3>
          <ul className="list-disc list-inside space-y-1 text-xs text-blue-700">
            <li>Mentors are only assigned students from <strong>the same institution</strong></li>
            <li>Students are distributed randomly among active mentors based on available capacity</li>
            <li>Maximum <strong>10 students per mentor</strong></li>
            <li>Inactive mentors are excluded from assignment</li>
            <li>Already-assigned students are not reassigned (existing assignments preserved)</li>
          </ul>
        </div>
      </Card>

      {summaryModal && (() => {
        const meta = getSummaryMeta(summaryModal)
        const rows = getSummaryRows(summaryModal)
        const isMentorList = meta.kind === 'mentors'

        return (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <div className="w-full max-w-6xl max-h-[88vh] overflow-hidden bg-white rounded-xl shadow-xl">
              <div className="px-5 py-4 border-b border-gray-200 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-base font-semibold text-gray-900">{meta.title}</h3>
                  <p className="text-sm text-gray-500 mt-0.5">
                    {meta.description} <span className="font-medium text-gray-700">{rows.length}</span> records
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => downloadSummaryExcel(summaryModal)}
                    disabled={rows.length === 0}
                  >
                    <Download className="h-4 w-4 mr-1" />
                    Download Excel
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setSummaryModal(null)}>
                    <X className="h-4 w-4 mr-1" />
                    Close
                  </Button>
                </div>
              </div>

              <div className="p-5 overflow-auto max-h-[70vh]">
                {rows.length === 0 ? (
                  <div className="py-12 text-center border-2 border-dashed border-gray-200 rounded-lg">
                    <Users className="mx-auto h-10 w-10 text-gray-300" />
                    <p className="mt-2 text-sm font-medium text-gray-900">No records found</p>
                    <p className="mt-1 text-sm text-gray-500">Try changing the institution filter.</p>
                  </div>
                ) : (
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50 sticky top-0 z-10">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          {isMentorList ? 'Mentor' : 'Student'}
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Email</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Institution</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Institution ID</th>
                        {!isMentorList ? (
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Joined</th>
                        ) : null}
                        {isMentorList ? (
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Assigned Students</th>
                        ) : (
                          <>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Assigned Mentor</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Wells</th>
                          </>
                        )}
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {rows.map((item) => {
                        const id = String(item._id || item.email || item.name)
                        const assignedMentor = getAssignedMentorName(item, mentorMap) || 'Unassigned'
                        return (
                          <tr key={id} className="hover:bg-gray-50">
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 font-semibold text-sm">
                                  {item.name?.charAt(0)?.toUpperCase() || '?'}
                                </div>
                                <span className="text-sm font-medium text-gray-900">{item.name || 'Unknown'}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">{item.email || '—'}</td>
                            <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">{item.institutionName || '—'}</td>
                            <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                              {item.institutionId?.replace(/^AICTE[-_]?/i, '') || '—'}
                            </td>
                            {!isMentorList ? (
                              <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                                {formatJoinedDate(item.createdAt)}
                              </td>
                            ) : null}
                            {isMentorList ? (
                              <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">
                                {getMentorAssignedCount(item)}
                              </td>
                            ) : (
                              <>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <span className={`inline-flex items-center gap-1 text-sm ${item.mentorId ? 'text-green-700' : 'text-yellow-700'}`}>
                                    {item.mentorId ? <UserCheck className="h-4 w-4" /> : <UserX className="h-4 w-4" />}
                                    {assignedMentor}
                                  </span>
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap text-center text-sm text-gray-700">
                                  {item.wellsSubmitted || 0} / 5
                                </td>
                              </>
                            )}
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className={`px-2 py-0.5 inline-flex text-xs leading-5 font-semibold rounded-full ${item.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>
                                {item.isActive ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )
      })()}

      {bulkManualModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-4xl bg-white rounded-xl shadow-xl">
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-gray-900">Bulk Manual Mentor Assignment</h3>
                <p className="text-sm text-gray-500 mt-0.5">
                  Selected students: <span className="font-medium text-gray-700">{selectedStudentIds.length}</span>
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={closeBulkManualModal} disabled={bulkAssigning}>Close</Button>
            </div>

            <div className="p-5">
              {bulkManualLoading ? (
                <div className="py-10 flex items-center justify-center text-gray-500">
                  <Loader2 className="h-5 w-5 animate-spin mr-2" />
                  Loading matched mentors...
                </div>
              ) : bulkManualRows.length === 0 ? (
                <div className="py-8 text-sm text-gray-500 text-center">
                  No students available for manual assignment.
                </div>
              ) : (
                <>
                  <div className="space-y-3 max-h-[440px] overflow-y-auto pr-1">
                    {bulkManualRows.map((row) => (
                      <div key={row.studentId} className="border border-gray-200 rounded-lg p-3 grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
                        <div>
                          <p className="text-sm font-semibold text-gray-900">{row.studentName}</p>
                          <p className="text-xs text-gray-500 mt-0.5">
                            Institution: {row.institutionName || row.institutionId?.replace(/^AICTE-/i, '') || '—'}
                          </p>
                          {row.mentors.length === 0 && (
                            <p className="text-xs text-red-600 mt-1">
                              No mentors found for this institution
                            </p>
                          )}
                        </div>
                        <div className="md:col-span-2">
                          <select
                            value={row.selectedMentorId}
                            onChange={(event) => handleBulkMentorChange(row.studentId, event.target.value)}
                            className="w-full text-sm border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            disabled={bulkAssigning || row.mentors.length === 0}
                          >
                            <option value="">Select mentor</option>
                            {row.mentors.map((mentor) => (
                              <option
                                key={mentor._id}
                                value={mentor._id}
                                disabled={!mentor.canAssign && !mentor.isCurrentMentor}
                              >
                                {mentor.name} ({mentor.assignedCount}/10)
                                {mentor.isCurrentMentor ? ' - Current' : ''}
                                {!mentor.canAssign && !mentor.isCurrentMentor ? ' - Full' : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 flex items-center justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={closeBulkManualModal} disabled={bulkAssigning}>Cancel</Button>
                    <Button size="sm" onClick={submitBulkManualAssign} disabled={bulkAssigning}>
                      {bulkAssigning ? (
                        <><Loader2 className="h-4 w-4 animate-spin mr-1" />Assigning...</>
                      ) : 'Assign Selected Students'}
                    </Button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {manualModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl bg-white rounded-xl shadow-xl">
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-gray-900">Manual Mentor Assignment</h3>
                <p className="text-sm text-gray-500 mt-0.5">
                  Student: <span className="font-medium text-gray-700">{manualStudent?.name || '—'}</span>
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={closeManualModal}>Close</Button>
            </div>

            <div className="p-5">
              {manualLoading ? (
                <div className="py-10 flex items-center justify-center text-gray-500">
                  <Loader2 className="h-5 w-5 animate-spin mr-2" />
                  Loading matched mentors...
                </div>
              ) : (
                <>
                  {manualStudent?.mentorId && (
                    <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm font-semibold text-amber-900">Unassign current mentor</p>
                        <p className="text-xs text-amber-700 mt-0.5">
                          This will set the student status to Unassigned in the database.
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-amber-300 text-amber-800 hover:bg-amber-100"
                        onClick={handleManualUnassign}
                        disabled={manualAssigningMentorId === 'unassign'}
                      >
                        {manualAssigningMentorId === 'unassign' ? (
                          <><Loader2 className="h-4 w-4 animate-spin mr-1" />Unassigning...</>
                        ) : (
                          <><UserX className="h-4 w-4 mr-1" />Unassign Student</>
                        )}
                      </Button>
                    </div>
                  )}

                  {matchedMentors.length === 0 ? (
                    <div className="py-8 text-sm text-gray-500 text-center">
                      No active mentors found in this student's institution.
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[420px] overflow-y-auto">
                      {matchedMentors.map((mentor) => (
                        <div key={mentor._id} className="border border-gray-200 rounded-lg p-3 flex items-center justify-between gap-4">
                          <div>
                            <p className="text-sm font-semibold text-gray-900">{mentor.name}</p>
                            <p className="text-xs text-gray-500">{mentor.email}</p>
                            <p className="text-xs text-gray-600 mt-1">
                              Assigned: {mentor.assignedCount} / 10 | Available: {mentor.availableSlots}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {mentor.isCurrentMentor && (
                              <span className="text-xs px-2 py-1 rounded-full bg-green-100 text-green-700 font-medium">
                                Current
                              </span>
                            )}
                            <Button
                              size="sm"
                              onClick={() => handleManualAssign(mentor)}
                              disabled={!mentor.canAssign || manualAssigningMentorId === mentor._id}
                            >
                              {manualAssigningMentorId === mentor._id ? (
                                <><Loader2 className="h-4 w-4 animate-spin mr-1" />Saving...</>
                              ) : mentor.isCurrentMentor ? 'Keep Assigned' : 'Assign'}
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {editModalOpen && editStudent && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white rounded-xl shadow-xl">
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-gray-900">Edit Student</h3>
              <Button variant="outline" size="sm" onClick={closeEditModal} disabled={editLoading}>Close</Button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Name *</label>
                <input
                  type="text"
                  value={editStudent.name}
                  onChange={(e) => setEditStudent({ ...editStudent, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={editLoading}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email *</label>
                <input
                  type="email"
                  value={editStudent.email}
                  onChange={(e) => setEditStudent({ ...editStudent, email: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={editLoading}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                <input
                  type="text"
                  value={editStudent.phone}
                  onChange={(e) => setEditStudent({ ...editStudent, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={editLoading}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Institution ID</label>
                <input
                  type="text"
                  value={normalizeInstitutionId(editStudent.institutionId)}
                  onChange={(e) => setEditStudent({ ...editStudent, institutionId: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={editLoading}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Institution Name</label>
                <input
                  type="text"
                  value={editStudent.institutionName}
                  onChange={(e) => setEditStudent({ ...editStudent, institutionName: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={editLoading}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
                  <input
                    type="text"
                    value={editStudent.city || ''}
                    onChange={(e) => setEditStudent({ ...editStudent, city: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Enter city"
                    disabled={editLoading}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">State</label>
                  <input
                    type="text"
                    value={editStudent.state || ''}
                    onChange={(e) => setEditStudent({ ...editStudent, state: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Enter state"
                    disabled={editLoading}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="editStudentActive"
                  checked={editStudent.isActive}
                  onChange={(e) => setEditStudent({ ...editStudent, isActive: e.target.checked })}
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                  disabled={editLoading}
                />
                <label htmlFor="editStudentActive" className="text-sm font-medium text-gray-700">
                  Active
                </label>
              </div>

              <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">Student account actions</p>
                    <p className="mt-1 text-xs text-gray-500">
                      Disable is reversible. Enable reactivates the student and keeps them unassigned.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleEnableStudent}
                      disabled={editLoading || (editStudent.isActive && !editStudent.deletionInfo?.isDeleted)}
                      className="border-green-300 text-green-700 hover:bg-green-50"
                    >
                      <UserCheck className="h-4 w-4 mr-1" />
                      Enable Student
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleDisableStudent}
                      disabled={editLoading || editStudent.deletionInfo?.isDeleted}
                      className="border-amber-300 text-amber-700 hover:bg-amber-50"
                    >
                      <UserX className="h-4 w-4 mr-1" />
                      Disable Student
                    </Button>
                  </div>
                </div>
                {editStudent.deletionInfo?.isDeleted && (
                  <p className="mt-3 text-xs font-medium text-red-700">
                    This student is currently disabled/inactive.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-gray-200">
                <Button variant="outline" size="sm" onClick={closeEditModal} disabled={editLoading}>
                  Cancel
                </Button>
                <Button size="sm" onClick={handleSaveEdit} disabled={editLoading}>
                  {editLoading ? (
                    <><Loader2 className="h-4 w-4 animate-spin mr-1" />Saving...</>
                  ) : 'Save Changes'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
