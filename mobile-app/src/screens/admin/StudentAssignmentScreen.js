import React, { useState, useEffect, useCallback } from 'react'
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  TextInput, RefreshControl, Alert, ActivityIndicator,
  ScrollView, Modal,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'
import { adminAPI } from '../../config/api'

const normalizeInstitutionId = (value) => String(value || '').trim().replace(/^AICTE[-_]?/i, '')

export default function StudentAssignmentScreen({ navigation }) {
  const [students, setStudents] = useState([])
  const [mentors, setMentors] = useState([])
  const [institutions, setInstitutions] = useState([])
  const [selectedInstitution, setSelectedInstitution] = useState('all')
  const [studentsLoading, setStudentsLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [assigning, setAssigning] = useState(false)
  const [assignmentResult, setAssignmentResult] = useState(null)
  const [studentSearch, setStudentSearch] = useState('')
  const [pickerVisible, setPickerVisible] = useState(false)
  const [manualModalVisible, setManualModalVisible] = useState(false)
  const [manualStudent, setManualStudent] = useState(null)
  const [matchedMentors, setMatchedMentors] = useState([])
  const [manualLoading, setManualLoading] = useState(false)
  const [manualAssigningMentorId, setManualAssigningMentorId] = useState(null)
  const [selectedStudentIds, setSelectedStudentIds] = useState([])
  const [bulkManualModalVisible, setBulkManualModalVisible] = useState(false)
  const [bulkManualRows, setBulkManualRows] = useState([])
  const [bulkManualLoading, setBulkManualLoading] = useState(false)
  const [bulkManualAssigning, setBulkManualAssigning] = useState(false)
  const [studentStatusLoadingId, setStudentStatusLoadingId] = useState(null)
  const [stats, setStats] = useState({
    totalStudents: 0, assignedStudents: 0, unassignedStudents: 0,
    totalMentors: 0, activeMentors: 0,
  })

  useFocusEffect(useCallback(() => { loadData() }, []))

  const loadData = async (silent = false) => {
    if (!silent) setStudentsLoading(true)
    try {
      const [studentsRes, mentorsRes, instRes] = await Promise.all([
        adminAPI.getStudents(),
        adminAPI.getMentors(),
        adminAPI.getInstitutions(),
      ])
      const studentsList = studentsRes.data?.data?.users || []
      const mentorsList = mentorsRes.data?.data?.users || []
      const instList = instRes.data?.data || []
      setStudents(Array.isArray(studentsList) ? studentsList : [])
      setMentors(Array.isArray(mentorsList) ? mentorsList : [])
      setInstitutions(Array.isArray(instList) ? instList : [])
      setSelectedStudentIds(prev => {
        const available = new Set((Array.isArray(studentsList) ? studentsList : []).map(s => String(s._id)))
        return prev.filter(id => available.has(String(id)))
      })
      computeStats(studentsList, mentorsList, selectedInstitution)
    } catch (err) {
      Alert.alert('Error', 'Failed to load data: ' + (err.response?.data?.message || err.message))
    } finally {
      setStudentsLoading(false)
      setRefreshing(false)
    }
  }

  const computeStats = (sl, ml, inst) => {
    const fs = inst === 'all' ? sl : sl.filter(s => s.institutionId === inst)
    const fm = inst === 'all' ? ml : ml.filter(m => m.institutionId === inst)
    setStats({
      totalStudents: fs.length,
      assignedStudents: fs.filter(s => s.mentorId).length,
      unassignedStudents: fs.filter(s => !s.mentorId).length,
      totalMentors: fm.length,
      activeMentors: fm.filter(m => m.isActive).length,
    })
  }

  const handleInstitutionChange = (instId) => {
    setSelectedInstitution(instId)
    computeStats(students, mentors, instId)
    setAssignmentResult(null)
    setSelectedStudentIds([])
    setPickerVisible(false)
  }

  const handleAssignStudents = async () => {
    if (stats.unassignedStudents === 0) {
      Alert.alert('No Action', 'No unassigned students found for this institution.')
      return
    }
    if (stats.activeMentors === 0) {
      Alert.alert('No Action', 'No active mentors found for this institution.')
      return
    }
    const instLabel = selectedInstitution === 'all' ? 'all institutions' : selectedInstitution
    Alert.alert(
      'Confirm Assignment',
      `Assign ${stats.unassignedStudents} unassigned students to ${stats.activeMentors} mentors in ${instLabel}?\n\nStudents will only be assigned to mentors from the same institution.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Assign',
          onPress: async () => {
            setAssigning(true)
            setAssignmentResult(null)
            try {
              const institutionId = selectedInstitution === 'all' ? null : selectedInstitution
              const result = await adminAPI.createBunches(institutionId)
              if (result.data.success) {
                const data = result.data.data
                setAssignmentResult(data)
                Alert.alert('✅ Success', `Successfully assigned ${data.assigned || data.bunchesCreated || 0} students!`)
                loadData(true)
              }
            } catch (error) {
              Alert.alert('Error', error.response?.data?.message || error.message || 'Error assigning students')
            } finally {
              setAssigning(false)
            }
          },
        },
      ]
    )
  }

  const closeManualAssignModal = () => {
    setManualModalVisible(false)
    setManualStudent(null)
    setMatchedMentors([])
    setManualLoading(false)
    setManualAssigningMentorId(null)
  }

  const handleOpenManualAssign = async (student) => {
    setManualModalVisible(true)
    setManualStudent(student)
    setMatchedMentors([])
    setManualLoading(true)

    try {
      const result = await adminAPI.getMatchedMentorsForStudent(student._id)
      const data = result.data?.data || {}
      setManualStudent(data.student || student)
      setMatchedMentors(Array.isArray(data.mentors) ? data.mentors : [])
    } catch (error) {
      Alert.alert('Error', error.response?.data?.error || error.response?.data?.message || 'Failed to load matched mentors')
      closeManualAssignModal()
    } finally {
      setManualLoading(false)
    }
  }

  const handleManualAssign = async (mentor) => {
    if (!manualStudent?._id) return

    const actionText = mentor.isCurrentMentor
      ? 'Keep current assignment?'
      : `Assign ${manualStudent.name} to ${mentor.name}?`

    Alert.alert('Confirm Manual Assignment', actionText, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: mentor.isCurrentMentor ? 'Keep' : 'Assign',
        onPress: async () => {
          setManualAssigningMentorId(mentor._id)
          try {
            const response = await adminAPI.assignStudentToMentor(manualStudent._id, mentor._id)
            Alert.alert('Success', response.data?.message || 'Student assigned successfully')
            closeManualAssignModal()
            setAssignmentResult(null)
            await loadData(true)
          } catch (error) {
            Alert.alert('Error', error.response?.data?.error || error.response?.data?.message || 'Manual assignment failed')
          } finally {
            setManualAssigningMentorId(null)
          }
        },
      },
    ])
  }

  const handleManualUnassign = async () => {
    if (!manualStudent?._id || !manualStudent?.mentorId) return

    Alert.alert(
      'Unassign Student',
      `Remove current mentor assignment for ${manualStudent.name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Unassign',
          style: 'destructive',
          onPress: async () => {
            setManualAssigningMentorId('unassign')
            try {
              const response = await adminAPI.unassignStudent(manualStudent._id)
              Alert.alert('Success', response.data?.message || 'Student unassigned successfully')
              closeManualAssignModal()
              setAssignmentResult(null)
              await loadData(true)
            } catch (error) {
              Alert.alert('Error', error.response?.data?.error || error.response?.data?.message || 'Unassign failed')
            } finally {
              setManualAssigningMentorId(null)
            }
          },
        },
      ]
    )
  }

  const toggleStudentSelection = (studentId) => {
    const normalizedId = String(studentId)
    setSelectedStudentIds(prev => (
      prev.includes(normalizedId)
        ? prev.filter(id => id !== normalizedId)
        : [...prev, normalizedId]
    ))
  }

  const toggleSelectAllVisibleStudents = () => {
    const selectableIds = filteredStudents
      .filter(student => student.isActive)
      .map(student => String(student._id))

    if (selectableIds.length === 0) return

    const allSelected = selectableIds.every(id => selectedStudentIds.includes(id))
    if (allSelected) {
      setSelectedStudentIds(prev => prev.filter(id => !selectableIds.includes(id)))
      return
    }

    setSelectedStudentIds(prev => [...new Set([...prev, ...selectableIds])])
  }

  const closeBulkManualModal = () => {
    setBulkManualModalVisible(false)
    setBulkManualRows([])
    setBulkManualLoading(false)
    setBulkManualAssigning(false)
  }

  const openBulkManualAssign = async () => {
    if (selectedStudentIds.length === 0) {
      Alert.alert('No Selection', 'Please select at least one active student.')
      return
    }

    setBulkManualModalVisible(true)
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
            mentors: Array.isArray(entry.mentors) ? entry.mentors : [],
            currentMentorId,
            selectedMentorId: currentMentorId,
          }
        })
        : []

      setBulkManualRows(rows)
      if (rows.length === 0) {
        Alert.alert('No Matches', 'No mentors found for the selected students.')
      }
    } catch (error) {
      Alert.alert('Error', error.response?.data?.error || error.response?.data?.message || 'Failed to load matched mentors')
      closeBulkManualModal()
    } finally {
      setBulkManualLoading(false)
    }
  }

  const handleBulkMentorChange = (studentId, mentorId) => {
    setBulkManualRows(prev => prev.map(row => (
      row.studentId === String(studentId)
        ? { ...row, selectedMentorId: String(mentorId || '') }
        : row
    )))
  }

  const submitBulkManualAssign = async () => {
    const assignments = bulkManualRows
      .filter(row => row.selectedMentorId && row.selectedMentorId !== row.currentMentorId)
      .map(row => ({ studentId: row.studentId, mentorId: row.selectedMentorId }))

    if (assignments.length === 0) {
      Alert.alert('No Changes', 'Select at least one new mentor assignment.')
      return
    }

    setBulkManualAssigning(true)
    try {
      const response = await adminAPI.assignStudentsToMentorsBulk(assignments)
      const result = response.data?.data || {}
      Alert.alert('Success', `Manual assignment completed: ${result.totalSuccessful || 0} successful, ${result.totalFailed || 0} failed`)
      closeBulkManualModal()
      setSelectedStudentIds([])
      setAssignmentResult(null)
      await loadData(true)
    } catch (error) {
      Alert.alert('Error', error.response?.data?.error || error.response?.data?.message || 'Bulk manual assignment failed')
    } finally {
      setBulkManualAssigning(false)
    }
  }

  const handleToggleStudentStatus = (student) => {
    if (!student?._id || studentStatusLoadingId) return

    const isActive = student.isActive !== false
    const action = isActive ? 'Disable' : 'Enable'
    const message = isActive
      ? `Disable "${student.name}"? This will deactivate the student and remove the current mentor assignment.`
      : `Enable "${student.name}" and reactivate this student?`

    Alert.alert(
      `${action} Student`,
      message,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: action,
          style: isActive ? 'destructive' : 'default',
          onPress: async () => {
            setStudentStatusLoadingId(String(student._id))
            try {
              const response = isActive
                ? await adminAPI.disableStudent(student._id, 'Disabled from mobile Student Management')
                : await adminAPI.enableStudent(student._id)

              const updatedStudent = response.data?.data?.student
              setStudents(prev => prev.map(item => (
                String(item._id) === String(student._id)
                  ? { ...item, ...(updatedStudent || {}), isActive: !isActive }
                  : item
              )))
              setSelectedStudentIds(prev => prev.filter(id => id !== String(student._id)))
              Alert.alert('Success', response.data?.message || `Student ${isActive ? 'disabled' : 'enabled'} successfully`)
              await loadData(true)
            } catch (error) {
              Alert.alert('Error', error.response?.data?.message || `Failed to ${action.toLowerCase()} student`)
            } finally {
              setStudentStatusLoadingId(null)
            }
          },
        },
      ]
    )
  }

  // Filtered students table
  const filteredStudents = (() => {
    let list = selectedInstitution === 'all' ? students : students.filter(s => s.institutionId === selectedInstitution)
    if (studentSearch.trim()) {
      const q = studentSearch.toLowerCase()
      list = list.filter(s =>
        s.name?.toLowerCase().includes(q) ||
        s.email?.toLowerCase().includes(q) ||
        s.institutionId?.toLowerCase().includes(q)
      )
    }
    return list
  })()

  const mentorMap = Object.fromEntries(mentors.map(m => [String(m._id), m.name]))
  const selectableVisibleIds = filteredStudents
    .filter(student => student.isActive)
    .map(student => String(student._id))
  const allVisibleSelected = selectableVisibleIds.length > 0
    && selectableVisibleIds.every(id => selectedStudentIds.includes(id))

  const selectedInstLabel = selectedInstitution === 'all'
    ? 'All Institutions'
    : selectedInstitution

  const renderStudentCard = ({ item: student }) => {
    const mentorName = student.mentorId ? (mentorMap[String(student.mentorId)] || 'Assigned') : null
    const studentId = String(student._id)
    const isSelected = selectedStudentIds.includes(studentId)
    const wellsCount = student.wellsSubmitted || 0
    let cardAccentColor = '#E5E7EB'
    let wellsTextColor = '#6B7280'

    if (wellsCount === 5) {
      cardAccentColor = '#10B981'
      wellsTextColor = '#065F46'
    } else if (wellsCount >= 3) {
      cardAccentColor = '#F59E0B'
      wellsTextColor = '#92400E'
    } else if (wellsCount >= 1) {
      cardAccentColor = '#EF4444'
      wellsTextColor = '#991B1B'
    }

    return (
      <View style={[styles.studentCard, !student.isActive && styles.studentCardInactive, { borderLeftColor: cardAccentColor }]}>
        <View style={styles.studentCardTop}>
          <View style={styles.studentIdentity}>
            <TouchableOpacity
              style={styles.selectCheckboxTouch}
              onPress={() => student.isActive && toggleStudentSelection(studentId)}
              disabled={!student.isActive}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isSelected, disabled: !student.isActive }}
            >
              <View style={[styles.selectCheckbox, isSelected && styles.selectCheckboxChecked, !student.isActive && styles.selectCheckboxDisabled]}>
                {isSelected ? <Ionicons name="checkmark" size={14} color="#fff" /> : null}
              </View>
            </TouchableOpacity>
            <View style={styles.studentAvatar}>
              <Text style={styles.studentAvatarText}>{student.name?.[0]?.toUpperCase() || 'S'}</Text>
            </View>
            <View style={styles.studentNameCol}>
              <Text style={styles.studentName} numberOfLines={1}>{student.name}</Text>
              <Text style={styles.studentEmail} numberOfLines={1}>{student.email}</Text>
            </View>
          </View>
          <View style={[styles.statusBadge, student.isActive ? styles.statusActive : styles.statusInactive]}>
            <View style={[styles.statusDot, student.isActive ? styles.statusDotActive : styles.statusDotInactive]} />
            <Text style={[styles.statusText, student.isActive ? styles.statusActiveText : styles.statusInactiveText]}>
              {student.isActive ? 'Active' : 'Inactive'}
            </Text>
          </View>
        </View>

        <View style={styles.studentInstitutionRow}>
          <Ionicons name="business-outline" size={15} color="#64748B" />
          <View style={styles.studentInstitutionText}>
            <Text style={styles.studentInstName} numberOfLines={2}>{student.institutionName || '-'}</Text>
            <Text style={styles.studentInstId} numberOfLines={1}>{student.institutionId?.replace(/^AICTE-/i, '') || '-'}</Text>
          </View>
        </View>

        <View style={styles.studentMetaRow}>
          <View style={styles.studentMetaItem}>
            <Text style={styles.studentMetaLabel}>Mentor</Text>
            {mentorName ? (
              <View style={styles.assignedChip}>
                <Ionicons name="person-circle-outline" size={14} color="#047857" />
                <Text style={styles.assignedText} numberOfLines={1}>{mentorName}</Text>
              </View>
            ) : (
              <View style={styles.unassignedChip}>
                <Ionicons name="person-remove-outline" size={14} color="#B45309" />
                <Text style={styles.unassignedText}>Unassigned</Text>
              </View>
            )}
          </View>
          <View style={styles.wellsSummary}>
            <Text style={styles.studentMetaLabel}>Wells</Text>
            <Text style={[styles.wellsText, { color: wellsTextColor }]}>{wellsCount}/5</Text>
          </View>
        </View>

        {!student.isActive && (
          <View style={styles.inactiveNotice}>
            <Ionicons name="information-circle-outline" size={15} color="#92400E" />
            <Text style={styles.inactiveNoticeText}>Enable this student to view wells or assign a mentor.</Text>
          </View>
        )}

        <View style={styles.studentActionRow}>
          <TouchableOpacity
            style={[styles.studentActionBtn, styles.viewDetailsBtn, !student.isActive && styles.studentActionBtnDisabled]}
            onPress={() => navigation.navigate('StudentWellsDetail', { studentId: student._id, studentName: student.name })}
            disabled={!student.isActive}
          >
            <Ionicons name="eye-outline" size={18} color={student.isActive ? '#2563EB' : '#9CA3AF'} />
            <Text style={[styles.studentActionBtnText, styles.viewDetailsBtnText, !student.isActive && styles.studentActionBtnTextDisabled]}>View</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.studentActionBtn, styles.manualAssignBtn, !student.isActive && styles.studentActionBtnDisabled]}
            onPress={() => handleOpenManualAssign(student)}
            disabled={!student.isActive}
          >
            <Ionicons name="person-add-outline" size={17} color={student.isActive ? '#1D4ED8' : '#9CA3AF'} />
            <Text style={[styles.studentActionBtnText, styles.manualAssignBtnText, !student.isActive && styles.studentActionBtnTextDisabled]}>Assign</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.studentActionBtn,
              styles.studentStatusActionBtn,
              student.isActive ? styles.studentDisableBtn : styles.studentEnableBtn,
              studentStatusLoadingId === studentId && styles.studentStatusActionBtnDisabled,
            ]}
            onPress={() => handleToggleStudentStatus(student)}
            disabled={studentStatusLoadingId === studentId}
          >
            {studentStatusLoadingId === studentId ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <Ionicons name={student.isActive ? 'pause-circle-outline' : 'play-circle-outline'} size={18} color="#fff" />
                <Text style={[styles.studentActionBtnText, styles.studentStatusActionBtnText]}>
                  {student.isActive ? 'Disable' : 'Enable'}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Institution Picker Modal */}
      <Modal visible={pickerVisible} transparent animationType="slide">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setPickerVisible(false)}>
          <View style={styles.pickerSheet}>
            <Text style={styles.pickerTitle}>Filter by Institution</Text>
            <TouchableOpacity style={styles.pickerOption} onPress={() => handleInstitutionChange('all')}>
              <Text style={[styles.pickerOptionText, selectedInstitution === 'all' && styles.pickerOptionSelected]}>All Institutions</Text>
              {selectedInstitution === 'all' && <Ionicons name="checkmark" size={18} color="#2563EB" />}
            </TouchableOpacity>
            {institutions.map(inst => (
              <TouchableOpacity key={inst.institutionId} style={styles.pickerOption} onPress={() => handleInstitutionChange(inst.institutionId)}>
                <Text style={[styles.pickerOptionText, selectedInstitution === inst.institutionId && styles.pickerOptionSelected]}>
                  {normalizeInstitutionId(inst.institutionId)} — {inst.students || 0} students, {inst.mentors || 0} mentors
                </Text>
                {selectedInstitution === inst.institutionId && <Ionicons name="checkmark" size={18} color="#2563EB" />}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal visible={manualModalVisible} transparent animationType="slide" onRequestClose={closeManualAssignModal}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={closeManualAssignModal}>
          <TouchableOpacity activeOpacity={1} style={styles.pickerSheet} onPress={() => { }}>
            <Text style={styles.pickerTitle}>Manual Mentor Assignment</Text>
            <Text style={styles.manualSubtitle}>
              Student: {manualStudent?.name || '—'}
            </Text>

            {manualLoading ? (
              <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                <ActivityIndicator size="small" color="#2563EB" />
                <Text style={styles.manualHint}>Loading matched mentors...</Text>
              </View>
            ) : (
              <>
                {manualStudent?.mentorId && (
                  <View style={styles.manualUnassignBox}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.manualUnassignTitle}>Unassign current mentor</Text>
                      <Text style={styles.manualUnassignText}>Student status will become Unassigned in DB.</Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.manualUnassignBtn, manualAssigningMentorId === 'unassign' && styles.manualAssignActionBtnDisabled]}
                      onPress={handleManualUnassign}
                      disabled={manualAssigningMentorId === 'unassign'}
                    >
                      {manualAssigningMentorId === 'unassign' ? (
                        <ActivityIndicator size="small" color="#92400E" />
                      ) : (
                        <Text style={styles.manualUnassignBtnText}>Unassign</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                )}

                {matchedMentors.length === 0 ? (
                  <Text style={styles.manualHint}>No active mentors found in this student's institution.</Text>
                ) : (
                  <ScrollView style={{ maxHeight: 360 }}>
                    {matchedMentors.map((mentor) => (
                      <View key={mentor._id} style={styles.manualMentorRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.manualMentorName}>{mentor.name}</Text>
                          <Text style={styles.manualMentorEmail}>{mentor.email}</Text>
                          <Text style={styles.manualMentorMeta}>
                            Assigned: {mentor.assignedCount} / 10 • Available: {mentor.availableSlots}
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={[
                            styles.manualAssignActionBtn,
                            (!mentor.canAssign || manualAssigningMentorId === mentor._id) && styles.manualAssignActionBtnDisabled,
                          ]}
                          onPress={() => handleManualAssign(mentor)}
                          disabled={!mentor.canAssign || manualAssigningMentorId === mentor._id}
                        >
                          {manualAssigningMentorId === mentor._id ? (
                            <ActivityIndicator size="small" color="#fff" />
                          ) : (
                            <Text style={styles.manualAssignActionBtnText}>{mentor.isCurrentMentor ? 'Current' : 'Assign'}</Text>
                          )}
                        </TouchableOpacity>
                      </View>
                    ))}
                  </ScrollView>
                )}
              </>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <Modal visible={bulkManualModalVisible} transparent animationType="slide" onRequestClose={closeBulkManualModal}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={closeBulkManualModal}>
          <TouchableOpacity activeOpacity={1} style={styles.pickerSheet} onPress={() => { }}>
            <Text style={styles.pickerTitle}>Bulk Manual Assignment</Text>
            <Text style={styles.manualSubtitle}>Selected students: {selectedStudentIds.length}</Text>

            {bulkManualLoading ? (
              <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                <ActivityIndicator size="small" color="#2563EB" />
                <Text style={styles.manualHint}>Loading matched mentors...</Text>
              </View>
            ) : bulkManualRows.length === 0 ? (
              <Text style={styles.manualHint}>No students available for manual assignment.</Text>
            ) : (
              <ScrollView style={{ maxHeight: 360 }}>
                {bulkManualRows.map((row) => {
                  const selectedLabel = row.mentors.find((mentor) => String(mentor._id) === String(row.selectedMentorId))?.name
                    || 'Select mentor'
                  return (
                    <View key={row.studentId} style={styles.bulkStudentRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.manualMentorName}>{row.studentName}</Text>
                        <Text style={styles.manualMentorMeta}>Institution: {normalizeInstitutionId(row.institutionId) || '—'}</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 8 }}>
                          {row.mentors.map((mentor) => {
                            const isSelected = String(row.selectedMentorId) === String(mentor._id)
                            const disabled = !mentor.canAssign && !mentor.isCurrentMentor
                            return (
                              <TouchableOpacity
                                key={mentor._id}
                                style={[
                                  styles.bulkMentorChip,
                                  isSelected && styles.bulkMentorChipSelected,
                                  disabled && styles.bulkMentorChipDisabled,
                                ]}
                                onPress={() => !disabled && handleBulkMentorChange(row.studentId, mentor._id)}
                                disabled={disabled || bulkManualAssigning}
                              >
                                <Text style={[
                                  styles.bulkMentorChipText,
                                  isSelected && styles.bulkMentorChipTextSelected,
                                  disabled && styles.bulkMentorChipTextDisabled,
                                ]}>
                                  {mentor.name}
                                  {mentor.isCurrentMentor ? ' (Current)' : ''}
                                  {disabled ? ' (Full)' : ''}
                                </Text>
                              </TouchableOpacity>
                            )
                          })}
                        </ScrollView>
                        <Text style={styles.manualHint}>Selected: {selectedLabel}</Text>
                      </View>
                    </View>
                  )
                })}

                <View style={styles.bulkFooterRow}>
                  <TouchableOpacity
                    style={[styles.bulkOutlineBtn, bulkManualAssigning && styles.bulkOutlineBtnDisabled]}
                    onPress={closeBulkManualModal}
                    disabled={bulkManualAssigning}
                  >
                    <Text style={[styles.bulkOutlineBtnText, bulkManualAssigning && styles.bulkOutlineBtnTextDisabled]}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.bulkPrimaryBtn, bulkManualAssigning && styles.bulkPrimaryBtnDisabled]}
                    onPress={submitBulkManualAssign}
                    disabled={bulkManualAssigning}
                  >
                    {bulkManualAssigning ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Text style={styles.bulkPrimaryBtnText}>Assign Selected</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </ScrollView>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(true) }} />}
      >
        {/* Page Header */}
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>Student-Mentor Assignment</Text>
          <Text style={styles.pageSubtitle}>
            Assign students to mentors from the same institution. Max 10 students per mentor.
          </Text>
        </View>

        {/* Institution Filter Row */}
        <View style={styles.card}>
          <View style={styles.filterRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              <Ionicons name="filter-outline" size={16} color="#6B7280" />
              <Text style={styles.filterLabel}>Filter:</Text>
              <TouchableOpacity style={styles.filterPicker} onPress={() => setPickerVisible(true)} activeOpacity={0.75}>
                <Text style={styles.filterPickerText} numberOfLines={1}>{selectedInstLabel}</Text>
                <Ionicons name="chevron-down" size={14} color="#6B7280" />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={styles.refreshBtn}
              onPress={() => { setRefreshing(true); loadData(true) }}
              disabled={studentsLoading}
            >
              {studentsLoading
                ? <ActivityIndicator size="small" color="#374151" />
                : <><Ionicons name="refresh-outline" size={14} color="#374151" /><Text style={styles.refreshBtnText}>Refresh</Text></>
              }
            </TouchableOpacity>
          </View>
        </View>

        {/* Stats Cards */}
        <View style={styles.statsGrid}>
          {[
            { label: 'Total Students', value: stats.totalStudents, icon: 'people-outline', color: '#2563EB', bg: '#EFF6FF' },
            { label: 'Assigned', value: stats.assignedStudents, icon: 'person-add-outline', color: '#059669', bg: '#ECFDF5' },
            { label: 'Unassigned', value: stats.unassignedStudents, icon: 'person-remove-outline', color: '#D97706', bg: '#FFFBEB' },
            { label: 'Active Mentors', value: `${stats.activeMentors}/${stats.totalMentors}`, icon: 'people-circle-outline', color: '#7C3AED', bg: '#F5F3FF' },
          ].map((s, i) => (
            <View key={i} style={styles.statCard}>
              <View style={[styles.statIconBg, { backgroundColor: s.bg }]}>
                <Ionicons name={s.icon} size={20} color={s.color} />
              </View>
              <Text style={[styles.statValue, { color: s.color }]}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>

        {/* Assign Section */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Assign Students to Mentors</Text>

          {/* Info box */}
          <View style={styles.infoBanner}>
            <Ionicons name="business-outline" size={18} color="#2563EB" style={{ marginTop: 1 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.infoBannerTitle}>Institution-Based Assignment</Text>
              <Text style={styles.infoBannerText}>
                Each mentor will only receive students from their{' '}
                <Text style={{ fontWeight: '700' }}>same institution</Text>.
                Students are distributed randomly among active mentors (max 10 per mentor).
                {selectedInstitution !== 'all' && (
                  <Text style={{ fontWeight: '700' }}> Currently scoped to: {selectedInstitution}</Text>
                )}
              </Text>
            </View>
          </View>

          {/* Assign button */}
          <TouchableOpacity
            style={[
              styles.assignBtn,
              (assigning || stats.unassignedStudents === 0 || stats.activeMentors === 0) && styles.assignBtnDisabled,
            ]}
            onPress={handleAssignStudents}
            disabled={assigning || stats.unassignedStudents === 0 || stats.activeMentors === 0}
            activeOpacity={0.8}
          >
            {assigning ? (
              <><ActivityIndicator size="small" color="#fff" /><Text style={styles.assignBtnText}>Assigning...</Text></>
            ) : (
              <>
                <Ionicons name="shuffle-outline" size={18} color={stats.unassignedStudents === 0 || stats.activeMentors === 0 ? '#9CA3AF' : '#fff'} />
                <Text style={[styles.assignBtnText, (stats.unassignedStudents === 0 || stats.activeMentors === 0) && { color: '#9CA3AF' }]}>
                  Assign {stats.unassignedStudents} Unassigned Students
                  {selectedInstitution !== 'all' ? ` (${selectedInstitution})` : ''}
                </Text>
              </>
            )}
          </TouchableOpacity>

          {stats.unassignedStudents === 0 && stats.totalStudents > 0 && (
            <View style={styles.allAssignedRow}>
              <Ionicons name="checkmark-circle" size={16} color="#059669" />
              <Text style={styles.allAssignedText}>All students assigned</Text>
            </View>
          )}
        </View>

        {/* Assignment Result */}
        {assignmentResult && (
          <View style={[styles.card, styles.resultCard]}>
            <View style={styles.resultHeader}>
              <Ionicons name="checkmark-circle" size={22} color="#059669" />
              <Text style={styles.resultTitle}>Assignment Completed Successfully</Text>
            </View>
            <View style={styles.resultGrid}>
              <View style={styles.resultItem}>
                <Text style={[styles.resultNum, { color: '#059669' }]}>
                  {assignmentResult.assigned || assignmentResult.bunchesCreated || 0}
                </Text>
                <Text style={styles.resultLabel}>Students Assigned</Text>
              </View>
              <View style={styles.resultItem}>
                <Text style={[styles.resultNum, { color: '#2563EB' }]}>
                  {assignmentResult.mentorCount || stats.activeMentors}
                </Text>
                <Text style={styles.resultLabel}>Mentors Involved</Text>
              </View>
              <View style={styles.resultItem}>
                <Text style={[styles.resultNum, { color: '#7C3AED' }]}>
                  {assignmentResult.mentorCount && assignmentResult.assigned
                    ? (assignmentResult.assigned / assignmentResult.mentorCount).toFixed(1)
                    : '—'}
                </Text>
                <Text style={styles.resultLabel}>Avg/Mentor</Text>
              </View>
            </View>
            {assignmentResult.assignments?.length > 0 && (
              <View style={styles.resultDetails}>
                <Text style={styles.resultDetailsTitle}>
                  Assignment Details (first {Math.min(10, assignmentResult.assignments.length)}):
                </Text>
                {assignmentResult.assignments.slice(0, 10).map((a, i) => (
                  <View key={i} style={styles.resultDetailRow}>
                    <Text style={styles.resultDetailStudent}>{a.studentName}</Text>
                    <Text style={styles.resultDetailArrow}>→</Text>
                    <Text style={styles.resultDetailMentor}>{a.mentorName}</Text>
                  </View>
                ))}
                {assignmentResult.assignments.length > 10 && (
                  <Text style={styles.resultMore}>+{assignmentResult.assignments.length - 10} more...</Text>
                )}
              </View>
            )}
          </View>
        )}

        {/* Students List */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={[styles.cardTitle, { marginBottom: 0 }]}>Students</Text>
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>{filteredStudents.length}</Text>
              </View>
            </View>
            <View style={styles.bulkActionsRow}>
              <TouchableOpacity
                style={[styles.bulkOutlineBtn, selectableVisibleIds.length === 0 && styles.bulkOutlineBtnDisabled]}
                onPress={toggleSelectAllVisibleStudents}
                disabled={selectableVisibleIds.length === 0}
              >
                <Text style={[styles.bulkOutlineBtnText, selectableVisibleIds.length === 0 && styles.bulkOutlineBtnTextDisabled]}>
                  {allVisibleSelected ? 'Clear' : 'Select All'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.bulkPrimaryBtn, selectedStudentIds.length === 0 && styles.bulkPrimaryBtnDisabled]}
                onPress={openBulkManualAssign}
                disabled={selectedStudentIds.length === 0}
              >
                <Text style={[styles.bulkPrimaryBtnText, selectedStudentIds.length === 0 && styles.bulkPrimaryBtnTextDisabled]}>
                  Manual Assign ({selectedStudentIds.length})
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={16} color="#9CA3AF" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search by name, email or institution ID..."
              placeholderTextColor="#9CA3AF"
              value={studentSearch}
              onChangeText={setStudentSearch}
            />
            {studentSearch.length > 0 && (
              <TouchableOpacity onPress={() => setStudentSearch('')}>
                <Ionicons name="close-circle" size={16} color="#9CA3AF" />
              </TouchableOpacity>
            )}
          </View>

          {studentsLoading && students.length === 0 ? (
            <View style={{ alignItems: 'center', paddingVertical: 40 }}>
              <ActivityIndicator size="large" color="#2563EB" />
            </View>
          ) : filteredStudents.length === 0 ? (
            <View style={styles.emptyDashed}>
              <Ionicons name="people-outline" size={40} color="#D1D5DB" />
              <Text style={styles.emptyText}>
                {studentSearch ? 'No students match your search' : 'No students found'}
              </Text>
            </View>
          ) : (
            <FlatList
              data={filteredStudents}
              renderItem={renderStudentCard}
              keyExtractor={item => item._id}
              scrollEnabled={false}
            />
          )}
        </View>

        {/* Assignment Rules */}
        <View style={[styles.card, styles.rulesCard]}>
          <Text style={styles.rulesTitle}>Assignment Rules:</Text>
          {[
            'Mentors are only assigned students from the same institution',
            'Students are distributed randomly among active mentors based on available capacity',
            'Maximum 10 students per mentor',
            'Inactive mentors are excluded from assignment',
            'Already-assigned students are not reassigned (existing assignments preserved)',
          ].map((rule, i) => (
            <View key={i} style={styles.ruleRow}>
              <Text style={styles.ruleBullet}>•</Text>
              <Text style={styles.ruleText}>{rule}</Text>
            </View>
          ))}
        </View>

        <View style={{ height: 30 }} />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },

  // Modal picker
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  pickerSheet: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 36 },
  pickerTitle: { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 14 },
  pickerOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  pickerOptionText: { fontSize: 14, color: '#374151', flex: 1 },
  pickerOptionSelected: { color: '#2563EB', fontWeight: '700' },

  pageHeader: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 4 },
  pageTitle: { fontSize: 22, fontWeight: '800', color: '#111827' },
  pageSubtitle: { fontSize: 13, color: '#6B7280', marginTop: 3, lineHeight: 18 },

  card: {
    marginHorizontal: 16, marginTop: 14, backgroundColor: '#fff', borderRadius: 16,
    padding: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 4, elevation: 3,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#111827', marginBottom: 12 },
  cardHeaderRow: { gap: 10, marginBottom: 12 },
  bulkActionsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bulkOutlineBtn: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bulkOutlineBtnDisabled: {
    backgroundColor: '#F3F4F6',
    borderColor: '#E5E7EB',
  },
  bulkOutlineBtnText: { fontSize: 11, fontWeight: '700', color: '#374151' },
  bulkOutlineBtnTextDisabled: { color: '#9CA3AF' },
  bulkPrimaryBtn: {
    flex: 1.35,
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bulkPrimaryBtnDisabled: {
    backgroundColor: '#9CA3AF',
  },
  bulkPrimaryBtnText: { fontSize: 11, fontWeight: '700', color: '#fff' },
  bulkPrimaryBtnTextDisabled: { color: '#E5E7EB' },

  // Filter row
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  filterLabel: { fontSize: 13, fontWeight: '600', color: '#4B5563' },
  filterPicker: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8,
    borderWidth: 1, borderColor: '#D1D5DB', backgroundColor: '#F9FAFB',
  },
  filterPickerText: { fontSize: 13, color: '#374151', flex: 1 },
  refreshBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 10, paddingVertical: 7,
    borderRadius: 8, borderWidth: 1, borderColor: '#D1D5DB', backgroundColor: '#fff',
  },
  refreshBtnText: { fontSize: 12, fontWeight: '600', color: '#374151' },

  // Stats
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, marginTop: 14, gap: 10 },
  statCard: {
    width: '47%', backgroundColor: '#fff', borderRadius: 12, padding: 14,
    alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06, shadowRadius: 3, elevation: 2,
  },
  statIconBg: { width: 40, height: 40, borderRadius: 10, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  statValue: { fontSize: 22, fontWeight: '800', marginBottom: 4 },
  statLabel: { fontSize: 11, color: '#6B7280', textAlign: 'center' },

  // Info banner
  infoBanner: {
    flexDirection: 'row', gap: 10, alignItems: 'flex-start',
    backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE',
    borderRadius: 10, padding: 12, marginBottom: 14,
  },
  infoBannerTitle: { fontSize: 13, fontWeight: '700', color: '#1E40AF', marginBottom: 4 },
  infoBannerText: { fontSize: 12, color: '#1D4ED8', lineHeight: 18 },

  // Assign button
  assignBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: '#2563EB', borderRadius: 10, paddingVertical: 14,
  },
  assignBtnDisabled: { backgroundColor: '#F3F4F6' },
  assignBtnText: { fontSize: 14, fontWeight: '700', color: '#fff' },
  allAssignedRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  allAssignedText: { fontSize: 13, color: '#059669', fontWeight: '600' },

  // Result card
  resultCard: { backgroundColor: '#F0FDF4', borderWidth: 1, borderColor: '#BBF7D0' },
  resultHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  resultTitle: { fontSize: 14, fontWeight: '700', color: '#065F46' },
  resultGrid: { flexDirection: 'row', marginBottom: 12 },
  resultItem: { flex: 1, alignItems: 'center', backgroundColor: '#fff', borderRadius: 10, padding: 12, marginHorizontal: 4 },
  resultNum: { fontSize: 22, fontWeight: '800', marginBottom: 4 },
  resultLabel: { fontSize: 11, color: '#6B7280', textAlign: 'center' },
  resultDetails: { backgroundColor: '#fff', borderRadius: 10, padding: 12 },
  resultDetailsTitle: { fontSize: 12, fontWeight: '700', color: '#111827', marginBottom: 8 },
  resultDetailRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  resultDetailStudent: { flex: 1, fontSize: 13, fontWeight: '600', color: '#374151' },
  resultDetailArrow: { fontSize: 13, color: '#9CA3AF', marginHorizontal: 8 },
  resultDetailMentor: { fontSize: 13, color: '#374151' },
  resultMore: { fontSize: 12, color: '#9CA3AF', marginTop: 6 },

  // Search
  searchBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 12, paddingVertical: 10,
    backgroundColor: '#F9FAFB', borderRadius: 10, borderWidth: 1, borderColor: '#E5E7EB', marginBottom: 14,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#111827' },
  countBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 20, backgroundColor: '#DBEAFE' },
  countBadgeText: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },

  // Empty
  emptyDashed: {
    borderWidth: 2, borderColor: '#E5E7EB', borderStyle: 'dashed',
    borderRadius: 12, paddingVertical: 30, alignItems: 'center', paddingHorizontal: 20,
  },
  emptyText: { fontSize: 13, color: '#9CA3AF', marginTop: 8, textAlign: 'center' },

  // Mobile student cards
  studentCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderLeftWidth: 4,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  studentCardInactive: { backgroundColor: '#F8FAFC' },
  studentCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  studentIdentity: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  selectCheckboxTouch: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginLeft: -8 },
  studentNameCol: {
    flex: 1,
    minWidth: 0,
  },
  selectCheckbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#93C5FD',
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectCheckboxChecked: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  selectCheckboxDisabled: {
    borderColor: '#E5E7EB',
    backgroundColor: '#F9FAFB',
  },
  studentAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#DBEAFE', justifyContent: 'center', alignItems: 'center' },
  studentAvatarText: { fontSize: 15, fontWeight: '700', color: '#1D4ED8' },
  studentName: { fontSize: 14, fontWeight: '700', color: '#111827' },
  studentEmail: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  studentInstitutionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  studentInstitutionText: { flex: 1, minWidth: 0 },
  studentInstName: { fontSize: 12, lineHeight: 16, color: '#334155', fontWeight: '600' },
  studentInstId: { fontSize: 10, color: '#64748B', marginTop: 2 },
  studentInst: { fontSize: 11, color: '#6B7280', fontWeight: '500' },
  studentMetaRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 12 },
  studentMetaItem: { flex: 1, minWidth: 0 },
  studentMetaLabel: { fontSize: 10, fontWeight: '700', color: '#64748B', marginBottom: 4, textTransform: 'uppercase' },
  assignedChip: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', maxWidth: '100%', backgroundColor: '#ECFDF5', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6 },
  assignedText: { flexShrink: 1, fontSize: 11, color: '#047857', fontWeight: '700' },
  unassignedChip: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', backgroundColor: '#FEF3C7', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6 },
  unassignedText: { fontSize: 11, color: '#B45309', fontWeight: '700' },
  wellsSummary: { minWidth: 58, alignItems: 'flex-end' },
  wellsText: { fontSize: 14, color: '#6B7280', fontWeight: '800' },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 20 },
  statusActive: { backgroundColor: '#D1FAE5' },
  statusInactive: { backgroundColor: '#F3F4F6' },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusDotActive: { backgroundColor: '#059669' },
  statusDotInactive: { backgroundColor: '#64748B' },
  statusText: { fontSize: 10, fontWeight: '700' },
  statusActiveText: { color: '#047857' },
  statusInactiveText: { color: '#475569' },
  inactiveNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 6,
    backgroundColor: '#FFFBEB',
  },
  inactiveNoticeText: { flex: 1, fontSize: 10, lineHeight: 14, color: '#92400E', fontWeight: '600' },
  studentActionRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  studentActionBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    flexDirection: 'row',
    gap: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    paddingHorizontal: 6,
  },
  studentActionBtnText: { fontSize: 11, fontWeight: '700' },
  studentActionBtnDisabled: { backgroundColor: '#F1F5F9', borderColor: '#E2E8F0' },
  studentActionBtnTextDisabled: { color: '#9CA3AF' },
  viewDetailsBtn: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  viewDetailsBtnText: { color: '#1D4ED8' },
  manualAssignBtn: {
    backgroundColor: '#DBEAFE',
    borderWidth: 1,
    borderColor: '#93C5FD',
  },
  manualAssignBtnText: {
    color: '#1D4ED8',
  },
  studentStatusActionBtn: {
    flex: 1.15,
  },
  studentStatusActionBtnText: {
    color: '#fff',
  },
  studentEnableBtn: {
    backgroundColor: '#10B981',
  },
  studentDisableBtn: {
    backgroundColor: '#F59E0B',
  },
  studentStatusActionBtnDisabled: {
    opacity: 0.65,
  },

  // Manual assignment modal
  manualSubtitle: { fontSize: 13, color: '#374151', marginBottom: 10 },
  manualHint: { fontSize: 12, color: '#6B7280', marginTop: 8 },
  manualMentorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  manualMentorName: { fontSize: 13, fontWeight: '700', color: '#111827' },
  manualMentorEmail: { fontSize: 11, color: '#6B7280', marginTop: 1 },
  manualMentorMeta: { fontSize: 11, color: '#4B5563', marginTop: 2 },
  manualUnassignBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#FCD34D',
    backgroundColor: '#FFFBEB',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  manualUnassignTitle: { fontSize: 13, fontWeight: '700', color: '#78350F' },
  manualUnassignText: { fontSize: 11, color: '#92400E', marginTop: 2 },
  manualUnassignBtn: {
    borderWidth: 1,
    borderColor: '#F59E0B',
    backgroundColor: '#FEF3C7',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    minWidth: 78,
    alignItems: 'center',
  },
  manualUnassignBtnText: { fontSize: 11, fontWeight: '700', color: '#92400E' },
  manualAssignActionBtn: {
    backgroundColor: '#2563EB',
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    minWidth: 70,
    alignItems: 'center',
  },
  manualAssignActionBtnDisabled: {
    backgroundColor: '#9CA3AF',
  },
  manualAssignActionBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#fff',
  },
  bulkStudentRow: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  bulkMentorChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#fff',
  },
  bulkMentorChipSelected: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  bulkMentorChipDisabled: {
    backgroundColor: '#F3F4F6',
    borderColor: '#E5E7EB',
  },
  bulkMentorChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#374151',
  },
  bulkMentorChipTextSelected: {
    color: '#fff',
  },
  bulkMentorChipTextDisabled: {
    color: '#9CA3AF',
  },
  bulkFooterRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 12,
    marginBottom: 8,
  },

  // Rules
  rulesCard: { backgroundColor: '#EFF6FF' },
  rulesTitle: { fontSize: 13, fontWeight: '700', color: '#1E40AF', marginBottom: 10 },
  ruleRow: { flexDirection: 'row', gap: 6, marginBottom: 5 },
  ruleBullet: { fontSize: 13, color: '#3B82F6', lineHeight: 20 },
  ruleText: { flex: 1, fontSize: 12, color: '#1D4ED8', lineHeight: 20 },
})
