import React, { useState, useCallback, useEffect } from 'react'
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  TextInput, RefreshControl, ActivityIndicator, ScrollView, Alert, Linking, Modal,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'
import * as DocumentPicker from 'expo-document-picker'
import { adminAPI, usersAPI } from '../../config/api'

// ─────────────────────────────────────────────────────────────────────────────
//  Teacher Management Screen  —  matches web app TeacherManagement.jsx
// ─────────────────────────────────────────────────────────────────────────────

export default function TeacherManagementScreen({ navigation }) {

  // ── All mentors from DB (Section 3) ────────────────────────────────────────
  const [allMentors, setAllMentors]             = useState([])
  const [mentorsLoading, setMentorsLoading]     = useState(false)
  const [mentorsRefreshing, setMentorsRefreshing] = useState(false)
  const [mentorsError, setMentorsError]         = useState(null)
  const [mentorSearch, setMentorSearch]         = useState('')

  // ── Session teachers (Section 2) – populated after upload ─────────────────
  const [sessionTeachers, setSessionTeachers]   = useState([])

  // ── Upload result (Section 1) ──────────────────────────────────────────────
  const [uploadResult, setUploadResult]         = useState(null)
  const [uploadLoading, setUploadLoading]       = useState(false)
  const [onboardingLoading, setOnboardingLoading] = useState(false)
  const [templateLoading, setTemplateLoading]   = useState(false)
  const [actionLoading, setActionLoading]       = useState(null)  // mentor._id being acted on
  const [selectedMentorIds, setSelectedMentorIds] = useState([])
  const [resettingPasswords, setResettingPasswords] = useState(false)

  // ── Preview + selection before onboarding (Section 1.5) ───────────────────
  const [previewTeachers, setPreviewTeachers]   = useState([])
  const [previewErrors, setPreviewErrors]       = useState([])
  const [selectedTeacherEmails, setSelectedTeacherEmails] = useState([])

  // ── Assigned students modal (mentor profile view) ───────────────────────
  const [studentsModalMentor, setStudentsModalMentor] = useState(null)
  const [mentorStudents, setMentorStudents]           = useState([])
  const [mentorStudentsLoading, setMentorStudentsLoading] = useState(false)
  const [mentorStudentsError, setMentorStudentsError] = useState(null)
  const [mentorStudentsMeta, setMentorStudentsMeta] = useState(null)
  const [reassignStudent, setReassignStudent] = useState(null)
  const [matchedMentors, setMatchedMentors] = useState([])
  const [targetMentorId, setTargetMentorId] = useState('')
  const [reassignLoading, setReassignLoading] = useState(false)

  // ── Edit mentor modal ────────────────────────────────────────────────────
  const [editMentorModal, setEditMentorModal] = useState(null)
  const [editFormData, setEditFormData] = useState({})
  const [editLoading, setEditLoading] = useState(false)

  // ─────────────────────────────────────────────────────────────────────────
  useFocusEffect(
    useCallback(() => { fetchAllMentors() }, [])
  )

  const fetchAllMentors = async (silent = false) => {
    if (!silent) setMentorsLoading(true)
    setMentorsError(null)
    try {
      const result = await adminAPI.getMentors()
      // Web app uses result.data?.data?.users  (array of mentor objects)
      const list = result.data?.data?.users || result.data?.data?.mentors || []
      setAllMentors(Array.isArray(list) ? list : [])
    } catch (err) {
      const msg = err.response?.data?.message || err.message
      setMentorsError(`Failed to load teachers: ${msg}`)
    } finally {
      setMentorsLoading(false)
      setMentorsRefreshing(false)
    }
  }

  useEffect(() => {
    setSelectedMentorIds(prev => prev.filter(id => allMentors.some(mentor => mentor._id === id)))
  }, [allMentors])

  const onRefresh = () => {
    setMentorsRefreshing(true)
    fetchAllMentors(true)
  }

  // ─── Handle Excel file pick & upload ──────────────────────────────────────
  const handlePickAndUpload = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-excel',
          'text/csv',
          '*/*',
        ],
        copyToCacheDirectory: true,
      })
      if (result.canceled) return

      const file = result.assets[0]
      setUploadLoading(true)
      setUploadResult(null)
      const formData = new FormData()
      formData.append('file', {
        uri: file.uri,
        type: file.mimeType || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        name: file.name || 'teachers.xlsx',
      })

      const resp = await adminAPI.previewTeachersExcel(formData)
      const data = resp.data?.data
      if (resp.data?.success) {
        const validTeachers = Array.isArray(data.validTeachers) ? data.validTeachers : []
        const validationErrors = Array.isArray(data.errors) ? data.errors : []

        setPreviewTeachers(validTeachers)
        setPreviewErrors(validationErrors)
        setSelectedTeacherEmails(validTeachers.map(t => String(t.email || '').toLowerCase()))

        Alert.alert(
          'Preview Ready',
          `Valid mentors: ${validTeachers.length}\nValidation errors: ${validationErrors.length}\nNow select mentors to onboard.`
        )
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.response?.data?.error || err.message
      Alert.alert('Upload Failed', msg || 'An unknown error occurred')
    } finally {
      setUploadLoading(false)
    }
  }

  const handleTogglePreviewSelection = (email) => {
    setSelectedTeacherEmails(prev =>
      prev.includes(email) ? prev.filter(item => item !== email) : [...prev, email]
    )
  }

  const handleToggleSelectAll = () => {
    if (selectedTeacherEmails.length === previewTeachers.length) {
      setSelectedTeacherEmails([])
      return
    }
    setSelectedTeacherEmails(previewTeachers.map(t => String(t.email || '').toLowerCase()))
  }

  const handleOnboardSelected = async (onboardAll = false) => {
    const selectedEmails = onboardAll
      ? previewTeachers.map(t => String(t.email || '').toLowerCase())
      : selectedTeacherEmails

    const selectedTeachers = previewTeachers.filter(t => selectedEmails.includes(String(t.email || '').toLowerCase()))

    if (selectedTeachers.length === 0) {
      Alert.alert('No Selection', 'Please select at least one mentor to onboard.')
      return
    }

    setOnboardingLoading(true)
    try {
      const resp = await adminAPI.onboardSelectedTeachers(selectedTeachers)
      const data = resp.data?.data

      if (resp.data?.success) {
        setUploadResult({
          created: data.created,
          skipped: data.skipped,
          total: data.total,
          errors: data.errors || [],
        })

        const createdRows = Array.isArray(data.results) ? data.results : []
        setSessionTeachers(prev => {
          const normalized = createdRows.map(t => ({ ...t, _id: t.teacherId || t._id || t.email }))
          const existing = new Set(prev.map(t => String(t.email || '').toLowerCase()))
          const fresh = normalized.filter(t => !existing.has(String(t.email || '').toLowerCase()))
          return [...fresh, ...prev]
        })

        const attemptedEmailSet = new Set(selectedTeachers.map(t => String(t.email || '').toLowerCase()))
        const remainingPreview = previewTeachers.filter(t => !attemptedEmailSet.has(String(t.email || '').toLowerCase()))
        setPreviewTeachers(remainingPreview)
        setSelectedTeacherEmails(prev => prev.filter(email => !attemptedEmailSet.has(email)))

        fetchAllMentors(true)

        Alert.alert(
          '✅ Onboarding Complete',
          `Created: ${data.created}  |  Skipped: ${data.skipped}  |  Total selected: ${data.total}`
        )
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.response?.data?.error || err.message
      Alert.alert('Onboarding Failed', msg || 'An unknown error occurred')
    } finally {
      setOnboardingLoading(false)
    }
  }

  // ─── Handle template view/open ────────────────────────────────────────────
  const handleViewTemplate = async () => {
    try {
      setTemplateLoading(true)
      const templateUrl = adminAPI.getTeachersTemplateUrl()
      const canOpen = await Linking.canOpenURL(templateUrl)
      if (!canOpen) {
        throw new Error('Template URL cannot be opened on this device')
      }
      await Linking.openURL(templateUrl)
    } catch (err) {
      Alert.alert('Error', 'Unable to open Excel template. Please try again.')
    } finally {
      setTemplateLoading(false)
    }
  }

  // ─── Toggle mentor active status ──────────────────────────────────────────
  const handleToggleActive = (mentor) => {
    const action = mentor.isActive ? 'Deactivate' : 'Activate'
    Alert.alert(
      `${action} Teacher`,
      `${action} "${mentor.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: action,
          style: mentor.isActive ? 'destructive' : 'default',
          onPress: async () => {
            setActionLoading(mentor._id)
            try {
              let response
              if (mentor.isActive) {
                response = await usersAPI.deactivateUser(mentor._id)
              } else {
                response = await usersAPI.activateUser(mentor._id)
              }
              setAllMentors(prev => prev.map(m =>
                m._id === mentor._id ? { ...m, isActive: !m.isActive } : m
              ))
              Alert.alert('Success', response?.data?.message || `${action}d successfully`)
            } catch (err) {
              Alert.alert('Error', err.response?.data?.message || `Failed to ${action.toLowerCase()} teacher`)
            } finally {
              setActionLoading(null)
            }
          }
        }
      ]
    )
  }

  // ─── Delete mentor ────────────────────────────────────────────────────────
  const handleToggleMentorSelection = (mentorId) => {
    setSelectedMentorIds(prev =>
      prev.includes(mentorId)
        ? prev.filter(id => id !== mentorId)
        : [...prev, mentorId]
    )
  }

  const handleToggleSelectAllMentors = () => {
    if (filteredMentors.length === 0) {
      return
    }

    const visibleIds = filteredMentors.map(mentor => mentor._id)
    const allVisibleSelected = visibleIds.every(id => selectedMentorIds.includes(id))

    if (allVisibleSelected) {
      const visibleIdSet = new Set(visibleIds)
      setSelectedMentorIds(prev => prev.filter(id => !visibleIdSet.has(id)))
      return
    }

    setSelectedMentorIds(prev => Array.from(new Set([...prev, ...visibleIds])))
  }

  const handleResetSelectedPasswords = () => {
    if (selectedMentorCount === 0) {
      Alert.alert('No Selection', 'Please select at least one mentor.')
      return
    }

    Alert.alert(
      'Resend Mentor Passwords',
      `Reset password and email new credentials to ${selectedMentorCount} selected mentor(s)?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Resend',
          onPress: async () => {
            setResettingPasswords(true)
            try {
              const response = await adminAPI.resetMentorPasswords(selectedMentorIds)
              const data = response.data?.data || {}
              const emailsSent = data.emailsSent || 0
              const failed = data.failed || 0

              const failedRows = Array.isArray(data.results)
                ? data.results.filter(result => result.status !== 'email_sent')
                : []

              const failedPreview = failedRows
                .slice(0, 3)
                .map(item => item.email || item.mentorId)
                .filter(Boolean)
                .join(', ')

              const successIdSet = new Set(
                (data.results || [])
                  .filter(result => result.status === 'email_sent')
                  .map(result => String(result.mentorId))
              )

              setSelectedMentorIds(prev => prev.filter(id => !successIdSet.has(id)))
              fetchAllMentors(true)

              if (failed > 0) {
                Alert.alert(
                  'Partial Success',
                  `Credentials sent to ${emailsSent} mentor(s). ${failed} failed.${failedPreview ? `\nFailed: ${failedPreview}${failed > 3 ? '...' : ''}` : ''}`
                )
              } else {
                Alert.alert('Success', `Credentials sent to ${emailsSent} mentor(s).`)
              }
            } catch (err) {
              const msg = err.response?.data?.error || err.response?.data?.message || err.message
              Alert.alert('Reset Failed', msg || 'Failed to reset mentor passwords')
            } finally {
              setResettingPasswords(false)
            }
          }
        }
      ]
    )
  }

  const handleViewAssignedStudents = async (mentor) => {
    try {
      setStudentsModalMentor(mentor)
      setMentorStudents([])
      setMentorStudentsMeta(null)
      setMentorStudentsError(null)
      setReassignStudent(null)
      setMatchedMentors([])
      setTargetMentorId('')
      setMentorStudentsLoading(true)
      const res = await adminAPI.getMentorStudents(mentor._id)
      setMentorStudents(res.data?.data?.students || [])
      setMentorStudentsMeta(res.data?.data || null)
    } catch (err) {
      const msg = err.response?.data?.message || err.message
      setMentorStudentsError(msg || 'Failed to load assigned students')
    } finally {
      setMentorStudentsLoading(false)
    }
  }

  const closeStudentsModal = () => {
    setStudentsModalMentor(null)
    setMentorStudents([])
    setMentorStudentsMeta(null)
    setMentorStudentsError(null)
    setReassignStudent(null)
    setMatchedMentors([])
    setTargetMentorId('')
  }

  const handleOpenReassign = async (student) => {
    try {
      setReassignStudent(student)
      setMatchedMentors([])
      setTargetMentorId('')
      setReassignLoading(true)
      const res = await adminAPI.getMatchedMentorsForStudent(student._id)
      const mentors = res.data?.data?.mentors || []
      setMatchedMentors(mentors.filter(item => !item.isCurrentMentor && item.canAssign))
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to load available mentors')
      setReassignStudent(null)
    } finally {
      setReassignLoading(false)
    }
  }

  const handleReassignStudent = async () => {
    if (!reassignStudent || !targetMentorId || reassignLoading) return

    try {
      setReassignLoading(true)
      const response = await adminAPI.assignStudentToMentor(reassignStudent._id, targetMentorId)
      setMentorStudents(prev => prev.filter(item => item._id !== reassignStudent._id))
      fetchAllMentors(true)
      Alert.alert('Success', response?.data?.message || 'Student reassigned successfully')
      setReassignStudent(null)
      setMatchedMentors([])
      setTargetMentorId('')
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || err.response?.data?.error || 'Failed to reassign student')
    } finally {
      setReassignLoading(false)
    }
  }

  const handleOpenEditModal = (mentor) => {
    setEditMentorModal(mentor)
    setEditFormData({
      name: mentor.name || '',
      email: mentor.email || '',
      phone: mentor.profile?.phone || '',
      institutionId: mentor.institutionId || '',
      institutionName: mentor.institutionName || '',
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
      Alert.alert('Validation Error', 'Name is required')
      return
    }
    if (!editFormData.email?.trim()) {
      Alert.alert('Validation Error', 'Email is required')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editFormData.email)) {
      Alert.alert('Validation Error', 'Invalid email format')
      return
    }

    setEditLoading(true)
    try {
      const response = await adminAPI.updateMentor(editMentorModal._id, {
        name: editFormData.name.trim(),
        email: editFormData.email.trim(),
        phone: editFormData.phone?.trim() || null,
        institutionId: editFormData.institutionId?.trim() || '',
        institutionName: editFormData.institutionName?.trim() || '',
        isActive: editFormData.isActive
      })

      Alert.alert('Success', 'Mentor updated successfully')
      
      // Update mentor in list
      setAllMentors(prev => prev.map(m => 
        m._id === editMentorModal._id 
          ? { ...m, ...response.data.data.mentor }
          : m
      ))

      handleCloseEditModal()
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to update mentor'
      Alert.alert('Error', msg)
    } finally {
      setEditLoading(false)
    }
  }

  // Filtered list for search
  const filteredMentors = allMentors.filter(m => {
    if (!mentorSearch.trim()) return true
    const q = mentorSearch.toLowerCase()
    return (
      m.name?.toLowerCase().includes(q) ||
      m.email?.toLowerCase().includes(q) ||
      m.institutionId?.toLowerCase().includes(q)
    )
  })

  const selectedMentorCount = selectedMentorIds.length
  const selectedVisibleCount = filteredMentors.filter(mentor => selectedMentorIds.includes(mentor._id)).length
  const allVisibleMentorsSelected = filteredMentors.length > 0 && selectedVisibleCount === filteredMentors.length
  const mentorCapacityLimit = 10
  const activeMentors = allMentors.filter(mentor => mentor.isActive !== false)
  const getAssignedCount = mentor => Number(mentor.assignedStudentsCount ?? (Array.isArray(mentor.assignedStudents) ? mentor.assignedStudents.length : 0)) || 0
  const assignedMentors = activeMentors.filter(mentor => getAssignedCount(mentor) > 0).length
  const fullMentors = activeMentors.filter(mentor => getAssignedCount(mentor) === mentorCapacityLimit).length
  const overCapacityMentors = activeMentors.filter(mentor => getAssignedCount(mentor) > mentorCapacityLimit).length

  const selectedPreviewCount = selectedTeacherEmails.length
  const allPreviewSelected = previewTeachers.length > 0 && selectedPreviewCount === previewTeachers.length

  // ─────────────────────────────────────────────────────────────────────────
  //  Render one mentor card  (mirrors web table row)
  // ─────────────────────────────────────────────────────────────────────────
  const renderMentorCard = ({ item: mentor }) => (
    <View style={styles.mentorCard}>
      {/* Row 1 – Avatar + Name + Email + Status */}
      <View style={styles.mentorTopRow}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{mentor.name?.[0]?.toUpperCase() || 'T'}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.mentorName}>{mentor.name || '—'}</Text>
          <Text style={styles.mentorEmail}>{mentor.email}</Text>
        </View>
        <TouchableOpacity
          style={[styles.selectMentorBtn, selectedMentorIds.includes(mentor._id) && styles.selectMentorBtnChecked]}
          onPress={() => handleToggleMentorSelection(mentor._id)}
          disabled={resettingPasswords}
          activeOpacity={0.75}
        >
          {selectedMentorIds.includes(mentor._id)
            ? <Ionicons name="checkmark" size={14} color="#fff" />
            : <Ionicons name="square-outline" size={14} color="#4F46E5" />}
        </TouchableOpacity>
        <View style={[styles.statusBadge, mentor.isActive ? styles.statusActive : styles.statusInactive]}>
          <Ionicons
            name={mentor.isActive ? 'checkmark-circle' : 'close-circle'}
            size={12}
            color={mentor.isActive ? '#059669' : '#DC2626'}
          />
          <Text style={[styles.statusText, mentor.isActive ? styles.statusActiveText : styles.statusInactiveText]}>
            {mentor.isActive ? 'Active' : 'Inactive'}
          </Text>
        </View>
      </View>

      {/* Row 2 – Institution + Phone chips */}
      <View style={styles.metaRow}>
        {(mentor.institutionName || mentor.institutionId) ? (
          <View style={styles.metaChip}>
            <Ionicons name="business-outline" size={12} color="#6B7280" />
            <Text style={styles.metaChipText}>
              {mentor.institutionName || mentor.institutionId?.replace(/^AICTE-/i, '')}
            </Text>
          </View>
        ) : null}
        {mentor.profile?.phone ? (
          <View style={styles.metaChip}>
            <Ionicons name="call-outline" size={12} color="#6B7280" />
            <Text style={styles.metaChipText}>{mentor.profile.phone}</Text>
          </View>
        ) : null}
      </View>

      {/* Row 3 – Stats: Students | Approved Wells | Joined */}
      <View style={styles.mentorStatsRow}>
        <View style={styles.mentorStatItem}>
          <View style={[styles.studentsBadge, getAssignedCount(mentor) > mentorCapacityLimit && styles.studentsBadgeOver]}>
            <Text style={[styles.studentsBadgeText, getAssignedCount(mentor) > mentorCapacityLimit && styles.studentsBadgeTextOver]}>{getAssignedCount(mentor)}/10</Text>
          </View>
          <Text style={styles.mentorStatLabel}>
            {getAssignedCount(mentor) > mentorCapacityLimit
              ? `${getAssignedCount(mentor) - mentorCapacityLimit} Over`
              : getAssignedCount(mentor) >= mentorCapacityLimit
                ? 'Full Capacity'
                : `${mentorCapacityLimit - getAssignedCount(mentor)} Slots Left`}
          </Text>
        </View>
        <View style={styles.mentorStatItem}>
          <Text style={styles.mentorStatValue}>{mentor.approvedWellsCount ?? 0}</Text>
          <Text style={styles.mentorStatLabel}>Approved Wells</Text>
        </View>
        <View style={styles.mentorStatItem}>
          <Text style={styles.mentorStatValue}>
            {mentor.createdAt ? new Date(mentor.createdAt).toLocaleDateString('en-IN') : '—'}
          </Text>
          <Text style={styles.mentorStatLabel}>Joined</Text>
        </View>
      </View>

      {/* Row 4 – Action Buttons */}
      <View style={styles.actionRow}>
        <TouchableOpacity
          style={[styles.actionBtn, styles.actionBtnView]}
          onPress={() => handleViewAssignedStudents(mentor)}
          disabled={actionLoading === mentor._id || resettingPasswords}
          activeOpacity={0.75}
        >
          <Ionicons name="eye-outline" size={18} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionBtn, styles.actionBtnEdit]}
          onPress={() => handleOpenEditModal(mentor)}
          disabled={actionLoading === mentor._id || resettingPasswords || editLoading}
          activeOpacity={0.75}
        >
          <Ionicons name="pencil-outline" size={18} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionBtn, mentor.isActive ? styles.actionBtnDeactivate : styles.actionBtnActivate]}
          onPress={() => handleToggleActive(mentor)}
          disabled={actionLoading === mentor._id || resettingPasswords}
          activeOpacity={0.75}
        >
          {actionLoading === mentor._id ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Ionicons
              name={mentor.isActive ? 'pause-circle-outline' : 'play-circle-outline'}
              size={18}
              color="#fff"
            />
          )}
        </TouchableOpacity>
      </View>
    </View>
  )

  // ─────────────────────────────────────────────────────────────────────────
  //  Render one session teacher row (Section 2)
  // ─────────────────────────────────────────────────────────────────────────
  const renderSessionTeacher = ({ item: t }) => (
    <View style={styles.sessionRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.sessionName}>{t.name}</Text>
        <Text style={styles.sessionEmail}>{t.email}</Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        {(t.institutionName || t.institutionId) ? (
          <Text style={styles.sessionInst}>
            {t.institutionName || t.institutionId?.replace(/^AICTE-/i, '')}
          </Text>
        ) : null}
        {t.emailSent ? (
          <View style={styles.emailSentChip}>
            <Ionicons name="mail" size={11} color="#059669" />
            <Text style={styles.emailSentText}>Sent</Text>
          </View>
        ) : (
          <View style={styles.emailNotSentChip}>
            <Ionicons name="alert-circle" size={11} color="#D97706" />
            <Text style={styles.emailNotSentText}>Not sent</Text>
          </View>
        )}
      </View>
    </View>
  )

  const renderPreviewTeacher = ({ item: t }) => {
    const email = String(t.email || '').toLowerCase()
    const checked = selectedTeacherEmails.includes(email)

    return (
      <TouchableOpacity
        style={styles.previewRow}
        activeOpacity={0.75}
        onPress={() => !onboardingLoading && handleTogglePreviewSelection(email)}
        disabled={onboardingLoading}
      >
        <View style={[styles.previewCheckbox, checked && styles.previewCheckboxChecked]}>
          {checked ? <Ionicons name="checkmark" size={13} color="#fff" /> : null}
        </View>

        <View style={{ flex: 1 }}>
          <Text style={styles.previewName}>{t.name}</Text>
          <Text style={styles.previewEmail}>{t.email}</Text>
          <Text style={styles.previewMeta}>
            Phone: {t.phone || '—'} • PID: {t.pid || '—'}
          </Text>
          <Text style={styles.previewMeta}>
            Institute: {t.institutionName || t.institutionId?.replace(/^AICTE-/i, '') || '—'} • Row: {t.rowIndex || '—'}
          </Text>
        </View>
      </TouchableOpacity>
    )
  }

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Students Modal */}
      <Modal
        visible={!!studentsModalMentor}
        transparent
        animationType="slide"
        onRequestClose={closeStudentsModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Assigned Students</Text>
                <Text style={styles.modalSubtitle}>
                  {studentsModalMentor?.name || 'Mentor'} • {studentsModalMentor?.institutionName || studentsModalMentor?.institutionId?.replace(/^AICTE-/i, '') || 'No institute'}
                </Text>
              </View>
              <TouchableOpacity onPress={closeStudentsModal} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={20} color="#6B7280" />
              </TouchableOpacity>
            </View>

            {mentorStudentsLoading ? (
              <View style={styles.modalLoadingWrap}>
                <ActivityIndicator size="large" color="#4F46E5" />
              </View>
            ) : mentorStudentsError ? (
              <View style={styles.modalErrorWrap}>
                <Ionicons name="alert-circle-outline" size={18} color="#DC2626" />
                <Text style={styles.modalErrorText}>{mentorStudentsError}</Text>
              </View>
            ) : mentorStudents.length === 0 ? (
              <View style={styles.modalEmptyWrap}>
                <Ionicons name="school-outline" size={36} color="#D1D5DB" />
                <Text style={styles.modalEmptyText}>No students assigned yet</Text>
              </View>
            ) : (
              <>
              {reassignStudent && (
                <View style={styles.reassignPanel}>
                  <Text style={styles.reassignTitle}>Move {reassignStudent.name}</Text>
                  {reassignLoading && matchedMentors.length === 0 ? (
                    <ActivityIndicator size="small" color="#92400E" />
                  ) : matchedMentors.length === 0 ? (
                    <Text style={styles.reassignEmpty}>No mentor with available capacity found in this institution.</Text>
                  ) : (
                    matchedMentors.map(item => (
                      <TouchableOpacity
                        key={item._id}
                        style={[styles.reassignOption, targetMentorId === item._id && styles.reassignOptionActive]}
                        onPress={() => setTargetMentorId(item._id)}
                        disabled={reassignLoading}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={styles.reassignOptionName}>{item.name}</Text>
                          <Text style={styles.reassignOptionMeta}>{item.assignedCount}/10 students</Text>
                        </View>
                        {targetMentorId === item._id && <Ionicons name="checkmark-circle" size={18} color="#059669" />}
                      </TouchableOpacity>
                    ))
                  )}
                  <View style={styles.reassignActions}>
                    <TouchableOpacity style={styles.reassignCancelBtn} onPress={() => setReassignStudent(null)} disabled={reassignLoading}>
                      <Text style={styles.reassignCancelText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.reassignMoveBtn, (!targetMentorId || reassignLoading) && styles.previewActionDisabled]}
                      onPress={handleReassignStudent}
                      disabled={!targetMentorId || reassignLoading}
                    >
                      {reassignLoading ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="swap-horizontal-outline" size={14} color="#fff" />}
                      <Text style={styles.reassignMoveText}>Move</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
              <FlatList
                data={mentorStudents}
                keyExtractor={(item) => item._id}
                ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: '#F3F4F6' }} />}
                renderItem={({ item }) => (
                  <View style={styles.studentRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.studentName}>{item.name}</Text>
                      <Text style={styles.studentEmail}>{item.email}</Text>
                      <Text style={styles.studentInstitute}>
                        Institute: {item.institutionName || item.institutionId?.replace(/^AICTE-/i, '') || '—'}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 8 }}>
                      <View style={styles.studentWellsBadge}>
                        <Text style={styles.studentWellsValue}>{item.totalWells ?? 0}</Text>
                        <Text style={styles.studentWellsLabel}>wells</Text>
                      </View>
                      <TouchableOpacity style={styles.moveStudentBtn} onPress={() => handleOpenReassign(item)} disabled={reassignLoading}>
                        <Ionicons name="swap-horizontal-outline" size={13} color="#92400E" />
                        <Text style={styles.moveStudentText}>Move</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              />
              </>
            )}

            <TouchableOpacity style={styles.modalCloseAction} onPress={closeStudentsModal}>
              <Text style={styles.modalCloseActionText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Edit Mentor Modal */}
      <Modal
        visible={!!editMentorModal}
        transparent
        animationType="slide"
        onRequestClose={handleCloseEditModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Edit Mentor Details</Text>
                <Text style={styles.modalSubtitle}>{editMentorModal?.name || 'Mentor'}</Text>
              </View>
              <TouchableOpacity onPress={handleCloseEditModal} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={20} color="#6B7280" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 450 }}>
              <View style={{ padding: 16, gap: 14 }}>
                <View>
                  <Text style={styles.editLabel}>Name *</Text>
                  <TextInput
                    style={styles.editInput}
                    value={editFormData.name || ''}
                    onChangeText={(value) => handleEditFormChange('name', value)}
                    placeholder="Enter mentor name"
                    placeholderTextColor="#9CA3AF"
                  />
                </View>

                <View>
                  <Text style={styles.editLabel}>Email *</Text>
                  <TextInput
                    style={styles.editInput}
                    value={editFormData.email || ''}
                    onChangeText={(value) => handleEditFormChange('email', value)}
                    placeholder="Enter email address"
                    placeholderTextColor="#9CA3AF"
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </View>

                <View>
                  <Text style={styles.editLabel}>Phone</Text>
                  <TextInput
                    style={styles.editInput}
                    value={editFormData.phone || ''}
                    onChangeText={(value) => handleEditFormChange('phone', value)}
                    placeholder="Enter phone number"
                    placeholderTextColor="#9CA3AF"
                    keyboardType="phone-pad"
                  />
                </View>

                <View>
                  <Text style={styles.editLabel}>Institution ID</Text>
                  <TextInput
                    style={styles.editInput}
                    value={editFormData.institutionId || ''}
                    onChangeText={(value) => handleEditFormChange('institutionId', value)}
                    placeholder="Enter institution ID"
                    placeholderTextColor="#9CA3AF"
                  />
                </View>

                <View>
                  <Text style={styles.editLabel}>Institution Name</Text>
                  <TextInput
                    style={styles.editInput}
                    value={editFormData.institutionName || ''}
                    onChangeText={(value) => handleEditFormChange('institutionName', value)}
                    placeholder="Enter institution name"
                    placeholderTextColor="#9CA3AF"
                  />
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <TouchableOpacity
                    style={[styles.editCheckbox, (editFormData.isActive ?? true) && styles.editCheckboxChecked]}
                    onPress={() => handleEditFormChange('isActive', !(editFormData.isActive ?? true))}
                    activeOpacity={0.75}
                  >
                    {(editFormData.isActive ?? true) && <Ionicons name="checkmark" size={16} color="#fff" />}
                  </TouchableOpacity>
                  <Text style={styles.editLabel}>Active</Text>
                </View>
              </View>
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 10, padding: 16, borderTopWidth: 1, borderTopColor: '#F3F4F6' }}>
              <TouchableOpacity
                style={[styles.editModalBtn, styles.editModalBtnCancel]}
                onPress={handleCloseEditModal}
                disabled={editLoading}
                activeOpacity={0.75}
              >
                <Text style={styles.editModalBtnTextCancel}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.editModalBtn, styles.editModalBtnSave, editLoading && { opacity: 0.6 }]}
                onPress={handleSaveEditMentor}
                disabled={editLoading}
                activeOpacity={0.75}
              >
                {editLoading ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.editModalBtnTextSave}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={mentorsRefreshing} onRefresh={onRefresh} />}
      >
        {/* ── Page Header ──────────────────────────────────────────── */}
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>Mentor Management</Text>
          <Text style={styles.pageSubtitle}>Manage mentors and monitor the 10-student assignment limit</Text>
        </View>

        <View style={styles.capacityCard}>
          <View style={styles.capacityHeader}>
            <View style={styles.capacityIcon}>
              <Ionicons name="speedometer-outline" size={20} color="#0E7490" />
            </View>
            <Text style={styles.capacityTitle}>Mentor Overview</Text>
          </View>

          <View style={styles.capacityStatsGrid}>
            {[
              { label: 'Total Mentors', value: allMentors.length, color: '#111827', backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' },
              { label: 'Active Mentors', value: activeMentors.length, color: '#047857', backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
              { label: 'Assigned Mentors', value: assignedMentors, color: '#1D4ED8', backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' },
              { label: 'Full Mentors', value: fullMentors, color: '#92400E', backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
              { label: 'Over Capacity', value: overCapacityMentors, color: '#B91C1C', backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
            ].map(item => (
              <View
                key={item.label}
                style={[styles.capacityStat, { backgroundColor: item.backgroundColor, borderColor: item.borderColor }]}
              >
                <Text style={[styles.capacityStatValue, { color: item.color }]}>{item.value}</Text>
                <Text style={[styles.capacityStatLabel, { color: item.color }]}>{item.label}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* ═══════════════════════════════════════════════════════════
            Section 1 – Bulk Upload
        ═══════════════════════════════════════════════════════════ */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Bulk Upload and Select</Text>
            <TouchableOpacity
              style={styles.outlineBtn}
              activeOpacity={0.75}
              onPress={handleViewTemplate}
              disabled={templateLoading}
            >
              {templateLoading ? (
                <ActivityIndicator size="small" color="#374151" />
              ) : (
                <>
                  <Ionicons name="eye-outline" size={14} color="#374151" />
                  <Text style={styles.outlineBtnText}>View Excel</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.uploadBox, uploadLoading && styles.uploadBoxLoading]}
            onPress={handlePickAndUpload}
            disabled={uploadLoading || onboardingLoading}
            activeOpacity={0.75}
          >
            {uploadLoading ? (
              <>
                <ActivityIndicator size="large" color="#4F46E5" />
                <Text style={styles.uploadTitle}>Uploading & Reviewing…</Text>
                <Text style={styles.uploadSub}>Preparing mentors list for selection, please wait</Text>
              </>
            ) : (
              <>
                <Ionicons name="cloud-upload-outline" size={44} color="#4F46E5" />
                <Text style={styles.uploadTitle}>Tap to Upload Excel File</Text>
                <Text style={styles.uploadSub}>
                  Select an .xlsx or .xls file to preview mentor list first{'\n'}
                  Required: Name, Phone Number, Institute Name, Institution ID, PID, Email
                </Text>
              </>
            )}
          </TouchableOpacity>

          {previewTeachers.length > 0 && (
            <View style={styles.previewWrap}>
              <View style={styles.previewHeaderRow}>
                <View>
                  <Text style={styles.previewTitle}>Select Mentors To Onboard</Text>
                  <Text style={styles.previewSub}>{selectedPreviewCount} of {previewTeachers.length} selected</Text>
                </View>
                <TouchableOpacity style={styles.smallOutlineBtn} onPress={handleToggleSelectAll} disabled={onboardingLoading}>
                  <Text style={styles.smallOutlineBtnText}>{allPreviewSelected ? 'Clear All' : 'Select All'}</Text>
                </TouchableOpacity>
              </View>

              <FlatList
                data={previewTeachers}
                renderItem={renderPreviewTeacher}
                keyExtractor={(item) => `${item.email}-${item.rowIndex}`}
                scrollEnabled={false}
                ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: '#EEF2FF' }} />}
                style={styles.previewList}
              />

              <View style={styles.previewButtonsRow}>
                <TouchableOpacity
                  style={[styles.previewActionBtn, styles.previewActionPrimary, (onboardingLoading || selectedPreviewCount === 0) && styles.previewActionDisabled]}
                  onPress={() => handleOnboardSelected(false)}
                  disabled={onboardingLoading || selectedPreviewCount === 0}
                >
                  {onboardingLoading ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="checkmark-done-outline" size={14} color="#fff" />}
                  <Text style={styles.previewActionBtnText}>Onboard Selected ({selectedPreviewCount})</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.previewActionBtn, styles.previewActionSecondary, (onboardingLoading || previewTeachers.length === 0) && styles.previewActionDisabled]}
                  onPress={() => handleOnboardSelected(true)}
                  disabled={onboardingLoading || previewTeachers.length === 0}
                >
                  <Ionicons name="layers-outline" size={14} color="#374151" />
                  <Text style={styles.previewActionBtnTextSecondary}>Onboard All</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {previewErrors.length > 0 && (
            <View style={styles.errorBox}>
              <Text style={styles.errorBoxTitle}>Invalid Mentors ({previewErrors.length})</Text>
              <Text style={{ fontSize: 11, color: '#B91C1C', marginBottom: 8 }}>
                These rows have validation errors and will be skipped
              </Text>
              {previewErrors.slice(0, 10).map((e, i) => (
                <Text key={`${e.row || i}-${i}`} style={styles.errorBoxItem}>
                  • Row {e.row || '-'}: {e.name || '—'} ({e.email || '—'}) - {e.message || 'Invalid row'}
                </Text>
              ))}
              {previewErrors.length > 10 && (
                <Text style={{ fontSize: 11, color: '#B91C1C', marginTop: 4, fontWeight: '600' }}>
                  ...and {previewErrors.length - 10} more errors
                </Text>
              )}
              <View style={{ marginTop: 10, padding: 10, backgroundColor: '#FEF3C7', borderRadius: 8, borderWidth: 1, borderColor: '#FDE68A' }}>
                <Text style={{ fontSize: 11, color: '#92400E' }}>
                  <Text style={{ fontWeight: '700' }}>Note:</Text> You can still onboard the {previewTeachers.length} valid mentor(s). Fix the errors in these {previewErrors.length} row(s) and upload again to add them.
                </Text>
              </View>
            </View>
          )}

          {/* Upload result summary */}
          {uploadResult && (
            <View style={{ marginTop: 14 }}>
              <View style={styles.uploadResultRow}>
                {uploadResult.created > 0 && (
                  <View style={styles.resultChip}>
                    <Ionicons name="checkmark-circle" size={16} color="#059669" />
                    <View>
                      <Text style={styles.resultChipLabel}>Created</Text>
                      <Text style={[styles.resultChipNum, { color: '#059669' }]}>{uploadResult.created}</Text>
                    </View>
                  </View>
                )}
                {uploadResult.skipped > 0 && (
                  <View style={styles.resultChip}>
                    <Ionicons name="alert-circle" size={16} color="#D97706" />
                    <View>
                      <Text style={styles.resultChipLabel}>Skipped</Text>
                      <Text style={[styles.resultChipNum, { color: '#D97706' }]}>{uploadResult.skipped}</Text>
                    </View>
                  </View>
                )}
                {uploadResult.errors?.length > 0 && (
                  <View style={styles.resultChip}>
                    <Ionicons name="close-circle" size={16} color="#DC2626" />
                    <View>
                      <Text style={styles.resultChipLabel}>Errors</Text>
                      <Text style={[styles.resultChipNum, { color: '#DC2626' }]}>{uploadResult.errors.length}</Text>
                    </View>
                  </View>
                )}
              </View>
              {uploadResult.errors?.length > 0 && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorBoxTitle}>Upload Errors:</Text>
                  {uploadResult.errors.map((e, i) => (
                    <Text key={i} style={styles.errorBoxItem}>• {e.message || e}</Text>
                  ))}
                </View>
              )}
            </View>
          )}
        </View>

        {/* ═══════════════════════════════════════════════════════════
            Section 2 – Teachers Created This Session
        ═══════════════════════════════════════════════════════════ */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={styles.cardTitle}>Teachers Created This Session</Text>
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>{sessionTeachers.length}</Text>
              </View>
            </View>
          </View>

          {sessionTeachers.length === 0 ? (
            <View style={styles.emptyDashed}>
              <Ionicons name="people-outline" size={40} color="#D1D5DB" />
              <Text style={styles.emptyText}>
                Upload an Excel file above — created teachers will appear here instantly
              </Text>
            </View>
          ) : (
            <FlatList
              data={sessionTeachers}
              renderItem={renderSessionTeacher}
              keyExtractor={(item) => item._id || item.email}
              scrollEnabled={false}
              ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: '#F3F4F6' }} />}
            />
          )}
        </View>

        {/* ═══════════════════════════════════════════════════════════
            Section 3 – All Teachers (Mentors) from DB
        ═══════════════════════════════════════════════════════════ */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={styles.cardTitle}>Mentor Management</Text>
              <View style={[styles.countBadge, { backgroundColor: '#EEF2FF' }]}>
                <Text style={[styles.countBadgeText, { color: '#4F46E5' }]}>{allMentors.length}</Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.outlineBtn}
              onPress={() => { setMentorsRefreshing(true); fetchAllMentors(true) }}
              disabled={mentorsLoading}
              activeOpacity={0.75}
            >
              {mentorsLoading
                ? <ActivityIndicator size="small" color="#374151" />
                : <>
                    <Ionicons name="refresh-outline" size={14} color="#374151" />
                    <Text style={styles.outlineBtnText}>Refresh</Text>
                  </>
              }
            </TouchableOpacity>
          </View>

          {/* Search */}
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={16} color="#9CA3AF" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search by name, email or institution ID..."
              placeholderTextColor="#9CA3AF"
              value={mentorSearch}
              onChangeText={setMentorSearch}
            />
            {mentorSearch.length > 0 && (
              <TouchableOpacity onPress={() => setMentorSearch('')}>
                <Ionicons name="close-circle" size={16} color="#9CA3AF" />
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.bulkMentorActionsWrap}>
            <View style={styles.bulkMentorActionsRow}>
              <TouchableOpacity
                style={styles.smallOutlineBtn}
                onPress={handleToggleSelectAllMentors}
                disabled={resettingPasswords || filteredMentors.length === 0}
              >
                <Text style={styles.smallOutlineBtnText}>{allVisibleMentorsSelected ? 'Clear Visible' : 'Select Visible'}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.bulkResetBtn,
                  (resettingPasswords || selectedMentorCount === 0) && styles.previewActionDisabled,
                ]}
                onPress={handleResetSelectedPasswords}
                disabled={resettingPasswords || selectedMentorCount === 0}
              >
                {resettingPasswords
                  ? <ActivityIndicator size="small" color="#fff" />
                  : <Ionicons name="mail-outline" size={14} color="#fff" />}
                <Text style={styles.bulkResetBtnText}>Resend Passwords ({selectedMentorCount})</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.bulkMentorHint}>{selectedMentorCount} selected • {selectedVisibleCount} in current view</Text>
          </View>

          {/* Error */}
          {mentorsError && (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle-outline" size={16} color="#DC2626" />
              <Text style={styles.errorBannerText}>{mentorsError}</Text>
            </View>
          )}

          {/* List */}
          {mentorsLoading && allMentors.length === 0 ? (
            <View style={{ alignItems: 'center', paddingVertical: 40 }}>
              <ActivityIndicator size="large" color="#4F46E5" />
            </View>
          ) : filteredMentors.length === 0 ? (
            <View style={styles.emptyDashed}>
              <Ionicons name="people-outline" size={40} color="#D1D5DB" />
              <Text style={styles.emptyText}>
                {mentorSearch ? 'No teachers match your search' : 'No mentors found in the database'}
              </Text>
            </View>
          ) : (
            <FlatList
              data={filteredMentors}
              renderItem={renderMentorCard}
              keyExtractor={(item) => item._id}
              scrollEnabled={false}
            />
          )}
        </View>

        {/* ═══════════════════════════════════════════════════════════
            Section 4 – Instructions
        ═══════════════════════════════════════════════════════════ */}
        <View style={[styles.card, styles.instructionsCard]}>
          <Text style={styles.instructionsTitle}>Excel File Format Instructions:</Text>
          {[
            'Required columns (ALL mandatory): Name, Phone Number, Institute Name, Institution ID, PID, Email',
            'Phone Number: Must be 10 digits starting with 6-9 (Indian mobile format)',
            'Institution ID: 3-50 characters, alphanumeric',
            'PID (Personal ID): 3-50 characters, must be unique across all mentors',
            'Email: Must be valid format and unique',
            'All fields are mandatory - rows with missing fields will be rejected',
            'Duplicate emails or PIDs in the file will be rejected',
            'Random passwords will be generated and emailed to mentors',
            'Download the template above for correct format with sample data',
          ].map((line, i) => (
            <View key={i} style={styles.instructionRow}>
              <Text style={styles.instructionBullet}>•</Text>
              <Text style={styles.instructionText}>{line}</Text>
            </View>
          ))}
        </View>

        <View style={{ height: 30 }} />
      </ScrollView>
    </SafeAreaView>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },

  pageHeader: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 4 },
  pageTitle: { fontSize: 22, fontWeight: '800', color: '#111827' },
  pageSubtitle: { fontSize: 13, color: '#6B7280', marginTop: 3 },

  capacityCard: {
    marginHorizontal: 16, marginTop: 16, backgroundColor: '#fff', borderRadius: 12,
    padding: 16, borderWidth: 1, borderColor: '#E5E7EB',
  },
  capacityHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  capacityIcon: {
    width: 38, height: 38, borderRadius: 8, backgroundColor: '#ECFEFF',
    alignItems: 'center', justifyContent: 'center',
  },
  capacityTitle: { fontSize: 15, fontWeight: '800', color: '#111827' },
  capacityStatsGrid: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16,
  },
  capacityStat: {
    width: '48%', minHeight: 76, borderRadius: 8, borderWidth: 1,
    paddingHorizontal: 10, paddingVertical: 12, justifyContent: 'center',
  },
  capacityStatValue: { fontSize: 22, fontWeight: '900' },
  capacityStatLabel: { marginTop: 3, fontSize: 11, fontWeight: '700' },

  card: {
    marginHorizontal: 16, marginTop: 16, backgroundColor: '#fff', borderRadius: 16,
    padding: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 4, elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#111827' },

  outlineBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 12, paddingVertical: 7,
    borderRadius: 8, borderWidth: 1, borderColor: '#D1D5DB', backgroundColor: '#fff',
  },
  outlineBtnText: { fontSize: 12, fontWeight: '600', color: '#374151' },

  countBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 20, backgroundColor: '#DBEAFE' },
  countBadgeText: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },

  // Upload
  uploadBox: {
    borderWidth: 2, borderColor: '#C7D2FE', borderStyle: 'dashed',
    borderRadius: 12, paddingVertical: 28, alignItems: 'center',
    backgroundColor: '#F5F3FF',
  },
  uploadBoxLoading: {
    borderColor: '#4F46E5', backgroundColor: '#EEF2FF',
  },
  uploadTitle: { fontSize: 14, fontWeight: '700', color: '#4F46E5', marginTop: 10 },
  uploadSub: { fontSize: 12, color: '#6B7280', marginTop: 6, textAlign: 'center', lineHeight: 18, paddingHorizontal: 20 },

  // Preview + select before onboarding
  previewWrap: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: 12,
    backgroundColor: '#EEF2FF',
    padding: 10,
  },
  previewHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  previewTitle: { fontSize: 13, fontWeight: '700', color: '#312E81' },
  previewSub: { fontSize: 11, color: '#4F46E5', marginTop: 2 },
  smallOutlineBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#A5B4FC',
    backgroundColor: '#FFFFFF',
  },
  smallOutlineBtnText: { fontSize: 11, fontWeight: '700', color: '#3730A3' },
  previewList: {
    borderWidth: 1,
    borderColor: '#E0E7FF',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    maxHeight: 280,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  previewCheckbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#818CF8',
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewCheckboxChecked: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  previewName: { fontSize: 13, fontWeight: '700', color: '#111827' },
  previewEmail: { fontSize: 12, color: '#4B5563', marginTop: 2 },
  previewMeta: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  previewButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  previewActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    borderRadius: 8,
    flex: 1,
  },
  previewActionPrimary: { backgroundColor: '#4F46E5' },
  previewActionSecondary: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  previewActionDisabled: { opacity: 0.6 },
  previewActionBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  previewActionBtnTextSecondary: { color: '#374151', fontSize: 12, fontWeight: '700' },

  uploadResultRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  resultChip: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8,
    padding: 10, borderRadius: 10, backgroundColor: '#F9FAFB', borderWidth: 1, borderColor: '#E5E7EB',
  },
  resultChipLabel: { fontSize: 11, color: '#6B7280' },
  resultChipNum: { fontSize: 20, fontWeight: '800' },
  errorBox: { backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 8, padding: 12 },
  errorBoxTitle: { fontSize: 12, fontWeight: '700', color: '#991B1B', marginBottom: 6 },
  errorBoxItem: { fontSize: 12, color: '#B91C1C', lineHeight: 20 },

  // Search
  searchBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 12, paddingVertical: 10,
    backgroundColor: '#F9FAFB', borderRadius: 10, borderWidth: 1, borderColor: '#E5E7EB', marginBottom: 14,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#111827' },

  // Error banner
  errorBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA',
    borderRadius: 8, padding: 10, marginBottom: 12,
  },
  errorBannerText: { flex: 1, fontSize: 12, color: '#B91C1C' },

  // Empty dashed
  emptyDashed: {
    borderWidth: 2, borderColor: '#E5E7EB', borderStyle: 'dashed',
    borderRadius: 12, paddingVertical: 30, alignItems: 'center', paddingHorizontal: 20,
  },
  emptyText: { fontSize: 13, color: '#9CA3AF', marginTop: 8, textAlign: 'center', lineHeight: 18 },

  // Mentor card
  mentorCard: {
    borderRadius: 12, borderWidth: 1, borderColor: '#F3F4F6',
    padding: 14, marginBottom: 10, backgroundColor: '#FAFAFA',
  },
  mentorTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#EEF2FF', justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontSize: 18, fontWeight: '700', color: '#4F46E5' },
  mentorName: { fontSize: 14, fontWeight: '700', color: '#111827' },
  mentorEmail: { fontSize: 12, color: '#6B7280', marginTop: 1 },
  selectMentorBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#A5B4FC',
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  selectMentorBtnChecked: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 20 },
  statusActive: { backgroundColor: '#D1FAE5' },
  statusInactive: { backgroundColor: '#FEE2E2' },
  statusText: { fontSize: 11, fontWeight: '600' },
  statusActiveText: { color: '#059669' },
  statusInactiveText: { color: '#DC2626' },

  metaRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 10 },
  metaChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: '#F3F4F6',
  },
  metaChipText: { fontSize: 11, color: '#4B5563' },

  mentorStatsRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    borderTopWidth: 1, borderTopColor: '#F3F4F6', paddingTop: 10,
  },
  mentorStatItem: { alignItems: 'center', flex: 1 },
  studentsBadge: { paddingHorizontal: 10, paddingVertical: 2, borderRadius: 20, backgroundColor: '#DBEAFE', marginBottom: 4 },
  studentsBadgeOver: { backgroundColor: '#FEE2E2' },
  studentsBadgeText: { fontSize: 13, fontWeight: '700', color: '#1D4ED8' },
  studentsBadgeTextOver: { color: '#B91C1C' },
  mentorStatValue: { fontSize: 13, fontWeight: '700', color: '#111827', marginBottom: 4 },
  mentorStatLabel: { fontSize: 10, color: '#9CA3AF', textAlign: 'center' },

  // Action buttons (activate / deactivate)
  actionRow: {
    flexDirection: 'row', gap: 10, marginTop: 12,
    paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F3F4F6',
  },
  actionBtn: {
    flex: 1, 
    alignItems: 'center', 
    justifyContent: 'center',
    paddingVertical: 10, 
    borderRadius: 8,
    minHeight: 40,
  },
  actionBtnText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  actionBtnView: { backgroundColor: '#2563EB' },
  actionBtnEdit: { backgroundColor: '#6366F1' },
  actionBtnActivate: { backgroundColor: '#10B981' },
  actionBtnDeactivate: { backgroundColor: '#F59E0B' },

  bulkMentorActionsWrap: {
    marginBottom: 12,
  },
  bulkMentorActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  bulkResetBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#4F46E5',
    borderRadius: 8,
    paddingVertical: 10,
  },
  bulkResetBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  bulkMentorHint: {
    marginTop: 6,
    fontSize: 11,
    color: '#6B7280',
  },

  // Students modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalSheet: {
    maxHeight: '82%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 18,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  modalTitle: { fontSize: 16, fontWeight: '700', color: '#111827' },
  modalSubtitle: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  modalCloseBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center' },
  modalLoadingWrap: { paddingVertical: 50, alignItems: 'center' },
  modalErrorWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FEF2F2', borderRadius: 8, borderWidth: 1, borderColor: '#FECACA', padding: 10 },
  modalErrorText: { color: '#B91C1C', fontSize: 12, flex: 1 },
  modalEmptyWrap: { alignItems: 'center', paddingVertical: 40 },
  modalEmptyText: { fontSize: 13, color: '#9CA3AF', marginTop: 8 },
  studentRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  studentName: { fontSize: 13, fontWeight: '700', color: '#111827' },
  studentEmail: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  studentInstitute: { fontSize: 11, color: '#9CA3AF', marginTop: 2 },
  studentWellsBadge: { minWidth: 58, borderRadius: 10, backgroundColor: '#EEF2FF', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6 },
  studentWellsValue: { fontSize: 14, fontWeight: '800', color: '#4338CA' },
  studentWellsLabel: { fontSize: 10, color: '#6366F1' },
  moveStudentBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 8, backgroundColor: '#FEF3C7', paddingHorizontal: 8, paddingVertical: 5 },
  moveStudentText: { fontSize: 11, fontWeight: '700', color: '#92400E' },
  reassignPanel: { borderRadius: 12, borderWidth: 1, borderColor: '#FDE68A', backgroundColor: '#FFFBEB', padding: 12, marginBottom: 10 },
  reassignTitle: { fontSize: 13, fontWeight: '800', color: '#78350F', marginBottom: 8 },
  reassignEmpty: { fontSize: 12, color: '#92400E' },
  reassignOption: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, borderWidth: 1, borderColor: '#FDE68A', backgroundColor: '#fff', padding: 10, marginTop: 8 },
  reassignOptionActive: { borderColor: '#059669', backgroundColor: '#ECFDF5' },
  reassignOptionName: { fontSize: 13, fontWeight: '700', color: '#111827' },
  reassignOptionMeta: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  reassignActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  reassignCancelBtn: { flex: 1, borderRadius: 9, borderWidth: 1, borderColor: '#FCD34D', alignItems: 'center', paddingVertical: 9, backgroundColor: '#fff' },
  reassignCancelText: { fontSize: 12, fontWeight: '700', color: '#92400E' },
  reassignMoveBtn: { flex: 1, flexDirection: 'row', gap: 6, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingVertical: 9, backgroundColor: '#D97706' },
  reassignMoveText: { fontSize: 12, fontWeight: '800', color: '#fff' },
  modalCloseAction: { marginTop: 12, backgroundColor: '#2563EB', borderRadius: 10, alignItems: 'center', paddingVertical: 10 },
  modalCloseActionText: { color: '#fff', fontSize: 13, fontWeight: '700' },

  // Session teacher row
  sessionRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 4,
  },
  sessionName: { fontSize: 13, fontWeight: '600', color: '#111827' },
  sessionEmail: { fontSize: 12, color: '#6B7280', marginTop: 1 },
  sessionInst: { fontSize: 11, color: '#6B7280' },
  emailSentChip: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  emailSentText: { fontSize: 11, color: '#059669', fontWeight: '600' },
  emailNotSentChip: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  emailNotSentText: { fontSize: 11, color: '#D97706', fontWeight: '600' },

  // Instructions
  instructionsCard: { backgroundColor: '#EFF6FF' },
  instructionsTitle: { fontSize: 13, fontWeight: '700', color: '#1E40AF', marginBottom: 10 },
  instructionRow: { flexDirection: 'row', gap: 6, marginBottom: 5 },
  instructionBullet: { fontSize: 13, color: '#3B82F6', lineHeight: 20 },
  instructionText: { flex: 1, fontSize: 12, color: '#1D4ED8', lineHeight: 20 },

  // Edit modal styles
  editLabel: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 },
  editInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#111827',
    backgroundColor: '#fff',
  },
  editCheckbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#4F46E5',
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  editCheckboxChecked: {
    backgroundColor: '#4F46E5',
  },
  editModalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editModalBtnCancel: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  editModalBtnSave: {
    backgroundColor: '#4F46E5',
  },
  editModalBtnTextCancel: { fontSize: 14, fontWeight: '700', color: '#374151' },
  editModalBtnTextSave: { fontSize: 14, fontWeight: '700', color: '#fff' },
})
