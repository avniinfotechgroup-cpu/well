import React, { useState, useCallback } from 'react'
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, TextInput, Alert,
  Modal, ScrollView, Image, Linking, Platform,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'
import * as SecureStore from 'expo-secure-store'
import { wellsAPI, adminAPI, API_ORIGIN } from '../../config/api'
import { WELL_TYPE_OPTIONS, getWellTypeLabel } from '../../constants/wellTypes'
import Toast from 'react-native-toast-message'
import { resolveMediaUrl } from '../../utils/mediaUrl'

const PAGE_SIZE = 15

const OP_STATUSES      = ['functional', 'non-functional', 'partially-functional']
const PRIMARY_USAGES   = ['domestic', 'irrigation', 'industrial', 'commercial']
const OWNERSHIPS       = ['private', 'community', 'government']
const RISK_OPTIONS     = [
  'Pollution Nearby',
  'Encroachment Nearby',
  'Industrial Activity Nearby',
  'Waste Dump Around',
]

const getImgUrl = resolveMediaUrl

const getWellName = (well) => {
  if (well?.wellName) return well.wellName
  if (well?.fieldName) return well.fieldName
  if (well?.wellType) return `${String(well.wellType).replace(/_/g, ' ')} well`
  return `Well #${well?._id?.slice?.(-6)?.toUpperCase?.() || '—'}`
}

const openExportInBrowser = async (url) => {
  if (!url) return false

  // Some Android Chrome versions open about:blank with googlechrome://navigate.
  // Use Android intent URL first for Chrome, then fallback to normal browser URL.
  if (Platform.OS === 'android') {
    try {
      const scheme = String(url).startsWith('https://') ? 'https' : 'http'
      const withoutScheme = String(url).replace(/^https?:\/\//, '')
      const chromeIntentUrl = `intent://${withoutScheme}#Intent;scheme=${scheme};package=com.android.chrome;end`
      await Linking.openURL(chromeIntentUrl)
      return true
    } catch (_err) {
      // Fallback below
    }
  }

  try {
    await Linking.openURL(url)
    return true
  } catch (_err) {
    return false
  }
}

// ─── Reject Modal ─────────────────────────────────────────────────────────────
function RejectModal({ visible, well, onClose, onConfirm, busy }) {
  const [remarks, setRemarks] = useState('')
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={mStyles.overlay}>
        <View style={mStyles.sheet}>
          <Text style={mStyles.title}>Reject Well #{well?._id?.slice(-6).toUpperCase()}</Text>
          <Text style={mStyles.subtitle}>Provide a reason (optional)</Text>
          <TextInput
            style={mStyles.textArea}
            multiline numberOfLines={3}
            placeholder="Rejection reason..."
            value={remarks}
            onChangeText={setRemarks}
          />
          <View style={mStyles.row}>
            <TouchableOpacity style={[mStyles.btn, mStyles.btnOutline]} onPress={onClose} disabled={busy}>
              <Text style={mStyles.btnOutlineText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[mStyles.btn, mStyles.btnRed]} onPress={() => onConfirm(remarks)} disabled={busy}>
              {busy ? <ActivityIndicator color="#fff" size="small" /> :
                <Text style={mStyles.btnText}>{busy ? 'Rejecting…' : 'Reject'}</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  )
}

// ─── Export Modal ─────────────────────────────────────────────────────────────
function ExportModal({ visible, exporting, onClose, onExport }) {
  const [opts, setOpts] = useState({
    status: 'all',
    instituteName: '',
  })

  const set = (key, value) => setOpts((prev) => ({ ...prev, [key]: value }))

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={mStyles.overlay}>
        <View style={mStyles.sheet}>
          <Text style={mStyles.title}>Export Excel</Text>
          <Text style={mStyles.subtitle}>Filter rows by approval status and institute name</Text>

          <View style={eStyles.field}>
            <Text style={eStyles.label}>Approval Status</Text>
            <View style={eStyles.chips}>
              {['all', 'pending', 'approved', 'rejected'].map((status) => (
                <TouchableOpacity
                  key={status}
                  style={[eStyles.chip, opts.status === status && eStyles.chipActive]}
                  onPress={() => set('status', status)}
                >
                  <Text style={[eStyles.chipText, opts.status === status && eStyles.chipActiveText]}>{status}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={eStyles.field}>
            <Text style={eStyles.label}>Institute Name (optional)</Text>
            <TextInput
              style={eStyles.input}
              value={opts.instituteName}
              onChangeText={(v) => set('instituteName', v)}
              placeholder="Search by institute name or institute ID"
            />
          </View>

          <View style={mStyles.row}>
            <TouchableOpacity style={[mStyles.btn, mStyles.btnOutline]} onPress={onClose} disabled={exporting}>
              <Text style={mStyles.btnOutlineText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[mStyles.btn, mStyles.btnBlue]} onPress={() => onExport(opts)} disabled={exporting}>
              {exporting ? <ActivityIndicator color="#fff" size="small" /> : <Text style={mStyles.btnText}>Export</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  )
}

// ─── Edit Well Modal ───────────────────────────────────────────────────────────
function EditWellModal({ visible, well, onClose, onSaved }) {
  const [form, setForm] = useState({})
  const [saving, setSaving] = useState(false)

  React.useEffect(() => {
    if (well) {
      setForm({
        wellName: well.wellName || well.fieldName || '',
        address: well.address || '',
        images: Array.isArray(well.images) ? well.images : [],
        wellType: well.wellType || 'stepwell',
        operationalStatus: well.operationalStatus || 'functional',
        depth: String(well.depth ?? ''),
        waterLevel: String(well.waterLevel ?? ''),
        primaryUsage: well.primaryUsage || 'domestic',
        ownership: well.ownership || 'private',
        riskIndicators: well.riskIndicators || [],
        communityNotes: well.communityNotes || '',
      })
    }
  }, [well])

  const set = (key, val) => setForm(f => ({ ...f, [key]: val }))

  const toggleRisk = (r) => set('riskIndicators',
    form.riskIndicators?.includes(r)
      ? form.riskIndicators.filter(x => x !== r)
      : [...(form.riskIndicators || []), r])

  const removeImage = (index) => {
    set('images', (form.images || []).filter((_, i) => i !== index))
  }

  const handleSave = async () => {
    if (!(form.images || []).length) {
      Toast.show({ type: 'error', text1: 'At least one image is required' })
      return
    }

    setSaving(true)
    try {
      const depth = form.depth === '' ? undefined : parseFloat(form.depth)
      const waterLevel = form.waterLevel === '' ? undefined : parseFloat(form.waterLevel)

      await adminAPI.updateWell(well._id, {
        ...form,
        depth: Number.isFinite(depth) ? depth : undefined,
        waterLevel: Number.isFinite(waterLevel) ? waterLevel : undefined,
      })
      Toast.show({ type: 'success', text1: 'Well updated' })
      onSaved()
    } catch (err) {
      Toast.show({ type: 'error', text1: err.response?.data?.message || 'Failed to update well' })
    } finally {
      setSaving(false)
    }
  }

  const PickRow = ({ label, options, value, onChange }) => (
    <View style={eStyles.field}>
      <Text style={eStyles.label}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={eStyles.chips}>
          {options.map((option) => {
            const optionValue = typeof option === 'string' ? option : option.value
            const optionLabel = typeof option === 'string' ? option : option.label
            return (
            <TouchableOpacity key={optionValue} style={[eStyles.chip, value === optionValue && eStyles.chipActive]} onPress={() => onChange(optionValue)}>
              <Text style={[eStyles.chipText, value === optionValue && eStyles.chipActiveText]}>{optionLabel}</Text>
            </TouchableOpacity>
            )
          })}
        </View>
      </ScrollView>
    </View>
  )

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={mStyles.overlay}>
        <View style={mStyles.sheet}>
          <View style={eStyles.header}>
            <Text style={mStyles.title}>Edit Well #{well?._id?.slice(-6).toUpperCase()}</Text>
            <TouchableOpacity onPress={onClose} style={eStyles.closeBtn}>
              <Ionicons name="close" size={22} color="#6B7280" />
            </TouchableOpacity>
          </View>
          <ScrollView 
            showsVerticalScrollIndicator={true} 
            style={{ flex: 1, paddingHorizontal: 4 }}
            contentContainerStyle={{ paddingBottom: 20 }}
          >
            <View style={eStyles.field}>
              <Text style={eStyles.label}>Well Name</Text>
              <TextInput
                style={eStyles.input}
                value={form.wellName}
                onChangeText={(v) => set('wellName', v)}
                placeholder="Enter well name"
              />
            </View>

            <View style={eStyles.field}>
              <Text style={eStyles.label}>Location</Text>
              <TextInput
                style={[eStyles.input, { height: 64, textAlignVertical: 'top' }]}
                multiline
                value={form.address}
                onChangeText={(v) => set('address', v)}
                placeholder="Update location/address"
              />
            </View>

            <View style={eStyles.field}>
              <Text style={eStyles.label}>Uploaded Images ({(form.images || []).length}/3)</Text>
              {(form.images || []).length === 0 ? (
                <Text style={eStyles.helpText}>No images selected</Text>
              ) : (
                (form.images || []).map((img, index) => (
                  <View key={`${img}-${index}`} style={eStyles.imageRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Image source={{ uri: getImgUrl(img) }} style={eStyles.imagePreview} />
                      <Text style={eStyles.imageRowText}>Image {index + 1}</Text>
                    </View>
                    <TouchableOpacity onPress={() => removeImage(index)} style={eStyles.removeImageBtn}>
                      <Ionicons name="close" size={14} color="#fff" />
                    </TouchableOpacity>
                  </View>
                ))
              )}
              <Text style={eStyles.helpText}>Remove any incorrect image before saving.</Text>
            </View>

            <PickRow label="Well Type" options={WELL_TYPE_OPTIONS} value={form.wellType} onChange={v => set('wellType', v)} />
            <PickRow label="Operational Status" options={OP_STATUSES} value={form.operationalStatus} onChange={v => set('operationalStatus', v)} />
            <PickRow label="Primary Usage" options={PRIMARY_USAGES} value={form.primaryUsage} onChange={v => set('primaryUsage', v)} />
            <PickRow label="Ownership" options={OWNERSHIPS} value={form.ownership} onChange={v => set('ownership', v)} />

            <View style={eStyles.field}>
              <Text style={eStyles.label}>Risk Indicators</Text>
              <View style={eStyles.chips}>
                {RISK_OPTIONS.map(r => (
                  <TouchableOpacity key={r} style={[eStyles.chip, form.riskIndicators?.includes(r) && eStyles.chipRed]} onPress={() => toggleRisk(r)}>
                    <Text style={[eStyles.chipText, form.riskIndicators?.includes(r) && eStyles.chipRedText]}>{r}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={eStyles.row2}>
              <View style={[eStyles.field, { flex: 1, marginRight: 8 }]}>
                <Text style={eStyles.label}>Depth (m)</Text>
                <TextInput style={eStyles.input} keyboardType="decimal-pad" value={form.depth} onChangeText={v => set('depth', v)} />
              </View>
              <View style={[eStyles.field, { flex: 1 }]}>
                <Text style={eStyles.label}>Water Level (m)</Text>
                <TextInput style={eStyles.input} keyboardType="decimal-pad" value={form.waterLevel} onChangeText={v => set('waterLevel', v)} />
              </View>
            </View>

            <View style={eStyles.field}>
              <Text style={eStyles.label}>Community Notes</Text>
              <TextInput style={[eStyles.input, { height: 72, textAlignVertical: 'top' }]}
                multiline value={form.communityNotes} onChangeText={v => set('communityNotes', v)} placeholder="Optional notes..." />
            </View>
          </ScrollView>

          <View style={mStyles.row}>
            <TouchableOpacity style={[mStyles.btn, mStyles.btnOutline]} onPress={onClose} disabled={saving}>
              <Text style={mStyles.btnOutlineText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[mStyles.btn, mStyles.btnBlue]} onPress={handleSave} disabled={saving}>
              {saving ? <ActivityIndicator color="#fff" size="small" /> :
                <Text style={mStyles.btnText}>Save Changes</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  )
}

// ─── Main Screen ───────────────────────────────────────────────────────────────
export default function AdminAllWellsScreen({ navigation }) {
  const [students, setStudents]   = useState([])  // Changed from wells to students
  const [mentors, setMentors]     = useState([])
  const [expandedStudents, setExpandedStudents] = useState(new Set())  // Track expanded students
  const [totalCount, setTotal]    = useState(0)
  const [loading, setLoading]     = useState(true)
  const [refreshing, setRefresh]  = useState(false)
  const [loadingMore, setMore]    = useState(false)
  const [search, setSearch]       = useState('')
  const [searchInput, setInput]   = useState('')
  const [statusFilter, setStatusFilter] = useState('all')  // Filter by well status
  const [stateFilter, setStateFilter] = useState('all')
  const [stateOptions, setStateOptions] = useState([])
  const [page, setPage]           = useState(1)
  const [hasMore, setHasMore]     = useState(true)

  // Action state
  const [actionBusy, setActionBusy] = useState({})
  const [rejectWell, setRejectWell] = useState(null)
  const [editWell, setEditWell]     = useState(null)
  const [exportModal, setExportModal] = useState(false)
  const [exporting, setExporting]   = useState(false)

  useFocusEffect(
    useCallback(() => {
      fetchStudents(1, search, statusFilter, stateFilter, true)
    }, [])
  )

  const fetchStudents = async (pageNum, searchText, status, selectedState, reset = false) => {
    try {
      if (reset) setLoading(true)
      const [response, mentorsResponse] = await Promise.all([
        adminAPI.getStudentsWithWells({
          page: pageNum,
          limit: PAGE_SIZE,
          ...(searchText && { search: searchText }),
          ...(status && status !== 'all' && { status }),
          ...(selectedState && selectedState !== 'all' && { state: selectedState }),
        }),
        adminAPI.getMentors(),
      ])
      
      console.log('📊 [AdminAllWells] Full API Response:', JSON.stringify(response.data, null, 2))
      
      const payload = response.data
      // Backend returns: { data: { students: [...], pagination: {...} } }
      const list = payload.data?.students || []
      const total = payload.data?.pagination?.total ?? 0
      const nextStateOptions = payload.data?.stateOptions || []
      const mentorList =
        mentorsResponse.data?.data?.users ||
        mentorsResponse.data?.data?.mentors ||
        mentorsResponse.data?.data ||
        []
      
      console.log('📊 [AdminAllWells] Parsed - Students:', list.length, 'Total Count:', total)

      setTotal(total)
      setStateOptions(Array.isArray(nextStateOptions) ? nextStateOptions : [])
      setMentors(Array.isArray(mentorList) ? mentorList : [])
      setStudents(reset ? list : prev => [...prev, ...list])
      setPage(pageNum)
      setHasMore(list.length === PAGE_SIZE)
    } catch (err) {
      console.error('AdminAllWells fetch error:', err.message)
      Alert.alert('Error', 'Could not load students')
    } finally {
      setLoading(false)
      setRefresh(false)
      setMore(false)
    }
  }

  const setBusy = (id, val) => setActionBusy(prev => ({ ...prev, [id]: val }))

  const getAssignedMentorName = (student) => {
    if (student.mentorName) return student.mentorName
    if (student.assignedMentorName) return student.assignedMentorName

    const rawMentor = student.mentorId || student.assignedMentor || student.mentor
    if (rawMentor && typeof rawMentor === 'object') {
      if (rawMentor.name) return rawMentor.name
      const nestedId = rawMentor._id || rawMentor.id
      const nestedMentor = mentors.find((item) => String(item._id || item.id) === String(nestedId))
      if (nestedMentor?.name) return nestedMentor.name
    } else if (rawMentor) {
      const mentor = mentors.find((item) => String(item._id || item.id) === String(rawMentor))
      if (mentor?.name) return mentor.name
    }

    const reverseAssignedMentor = mentors.find((mentor) =>
      Array.isArray(mentor.assignedStudents)
      && mentor.assignedStudents.some((assignedStudent) =>
        String(assignedStudent?._id || assignedStudent) === String(student._id)
      )
    )

    return reverseAssignedMentor?.name || null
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

  const handleApprove = (well, studentId) => {
    Alert.alert('Approve Well', `Approve well #${well._id?.slice(-6).toUpperCase()}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Approve', onPress: async () => {
          setBusy(well._id, 'approving')
          try {
            await adminAPI.updateWellStatus(well._id, 'approved', '')
            Toast.show({ type: 'success', text1: 'Well approved' })
            // Update the well in the student's wells array
            setStudents(students => students.map(s => 
              s._id === studentId 
                ? { ...s, wells: s.wells.map(w => w._id === well._id ? { ...w, mentorApprovalStatus: 'approved' } : w) }
                : s
            ))
          } catch (err) {
            Toast.show({ type: 'error', text1: err.response?.data?.message || 'Failed to approve' })
          } finally {
            setBusy(well._id, null)
          }
        }
      }
    ])
  }

  const handleRejectConfirm = async (remarks) => {
    const well = rejectWell
    const studentId = well.studentId
    setBusy(well._id, 'rejecting')
    try {
      await adminAPI.updateWellStatus(well._id, 'rejected', remarks)
      Toast.show({ type: 'success', text1: 'Well rejected' })
      // Update the well in the student's wells array
      setStudents(students => students.map(s => 
        s._id === studentId 
          ? { ...s, wells: s.wells.map(w => w._id === well._id ? { ...w, mentorApprovalStatus: 'rejected' } : w) }
          : s
      ))
      setRejectWell(null)
    } catch (err) {
      Toast.show({ type: 'error', text1: err.response?.data?.message || 'Failed to reject' })
    } finally {
      setBusy(well._id, null)
    }
  }

  const handleExport = async (opts = {}) => {
    try {
      setExporting(true)
      setExportModal(false)

      const params = {}
      if (opts.status && opts.status !== 'all') params.status = opts.status
      if (stateFilter && stateFilter !== 'all') params.state = stateFilter
      if (opts.instituteName?.trim()) params.instituteName = opts.instituteName.trim()
      const token = await SecureStore.getItemAsync('authToken')

      if (!token) {
        throw new Error('Session expired. Please login again.')
      }

      const exportUrl = adminAPI.getWellsExportUrl({ ...params, token })

      const opened = await openExportInBrowser(exportUrl)
      if (!opened) {
        throw new Error('Unable to open browser for export download')
      }

      Toast.show({ type: 'success', text1: 'Browser opened. Download will start automatically.' })
    } catch (err) {
      Toast.show({ type: 'error', text1: err?.message || 'Export failed' })
    } finally {
      setExporting(false)
    }
  }

  const onRefresh = () => {
    setRefresh(true)
    fetchStudents(1, search, statusFilter, stateFilter, true)
  }

  const onSearch = () => {
    const q = searchInput.trim()
    setSearch(q)
    fetchStudents(1, q, statusFilter, stateFilter, true)
  }

  const clearSearch = () => {
    setInput('')
    setSearch('')
    fetchStudents(1, '', statusFilter, stateFilter, true)
  }

  const onStatusFilterChange = (newStatus) => {
    setStatusFilter(newStatus)
    fetchStudents(1, search, newStatus, stateFilter, true)
  }

  const onStateFilterChange = (newState) => {
    setStateFilter(newState)
    fetchStudents(1, search, statusFilter, newState, true)
  }

  const loadMore = () => {
    if (!hasMore || loadingMore || loading) return
    setMore(true)
    fetchStudents(page + 1, search, statusFilter, stateFilter)
  }

  const renderItem = ({ item: student }) => {
    const isExpanded = expandedStudents.has(student._id)
    const totalWells = student.wellCount || 0
    const approvedCount = student.wells?.filter(w => w.mentorApprovalStatus === 'approved').length || 0
    const pendingCount = student.wells?.filter(w => w.mentorApprovalStatus === 'pending').length || 0
    const rejectedCount = student.wells?.filter(w => w.mentorApprovalStatus === 'rejected').length || 0
    const mentorName = getAssignedMentorName(student)

    return (
      <View style={styles.studentCard}>
        {/* Student Header - Always Visible */}
        <TouchableOpacity
          style={styles.studentHeader}
          onPress={() => toggleStudent(student._id)}
          activeOpacity={0.7}
        >
          {/* Avatar */}
          <View style={styles.studentAvatar}>
            <Text style={styles.studentAvatarText}>
              {student.name?.charAt(0).toUpperCase() || 'S'}
            </Text>
          </View>

          {/* Student Info */}
          <View style={styles.studentInfo}>
            <View style={styles.studentNameRow}>
              <Text style={styles.studentName}>{student.name}</Text>
              <Ionicons 
                name={isExpanded ? 'chevron-down' : 'chevron-forward'} 
                size={20} 
                color="#9CA3AF" 
              />
            </View>
            <Text style={styles.studentEmail}>{student.email}</Text>
            {(student.institutionName || student.institutionId) && (
              <Text style={styles.studentInstitution}>
                <Ionicons name="business-outline" size={11} color="#6B7280" /> {student.institutionName || student.institutionId?.replace(/^AICTE-/i, '')}
              </Text>
            )}
            <View style={[styles.studentMentorRow, !mentorName && styles.studentMentorRowUnassigned]}>
              <Ionicons
                name={mentorName ? 'person-outline' : 'person-remove-outline'}
                size={12}
                color={mentorName ? '#047857' : '#B45309'}
              />
              <Text style={[styles.studentMentor, !mentorName && styles.studentMentorUnassigned]}>
                Mentor: {mentorName || 'Unassigned'}
              </Text>
            </View>

            {/* Well Count Badges */}
            <View style={styles.badgesRow}>
              <View style={[styles.badge, styles.badgeTotal]}>
                <Text style={[styles.badgeText, { color: '#1D4ED8' }]}>
                  {totalWells} Total
                </Text>
              </View>
              {approvedCount > 0 && (
                <View style={[styles.badge, styles.badgeApproved]}>
                  <Ionicons name="checkmark-circle" size={12} color="#059669" />
                  <Text style={[styles.badgeText, { color: '#059669' }]}>
                    {approvedCount} Approved
                  </Text>
                </View>
              )}
              {pendingCount > 0 && (
                <View style={[styles.badge, styles.badgePending]}>
                  <Ionicons name="time" size={12} color="#D97706" />
                  <Text style={[styles.badgeText, { color: '#D97706' }]}>
                    {pendingCount} Pending
                  </Text>
                </View>
              )}
              {rejectedCount > 0 && (
                <View style={[styles.badge, styles.badgeRejected]}>
                  <Ionicons name="close-circle" size={12} color="#DC2626" />
                  <Text style={[styles.badgeText, { color: '#DC2626' }]}>
                    {rejectedCount} Rejected
                  </Text>
                </View>
              )}
            </View>
          </View>
        </TouchableOpacity>

        {/* Expanded Wells List */}
        {isExpanded && student.wells && student.wells.length > 0 && (
          <View style={styles.wellsContainer}>
            {student.wells.map((well) => {
              const wellId = well._id?.slice(-6).toUpperCase()
              const wellName = getWellName(well)
              const location = well.address || `${well.district || ''}${well.district && well.state ? ', ' : ''}${well.state || ''}` || 'Unknown'
              const dateStr = well.createdAt ? new Date(well.createdAt).toLocaleDateString('en-IN') : '—'
              const wellType = getWellTypeLabel(well.wellType)
              const approvalStatus = well.mentorApprovalStatus || 'pending'
              const busy = actionBusy[well._id]

              const badgeColor = approvalStatus === 'approved' ? '#10B981' : approvalStatus === 'rejected' ? '#EF4444' : '#F59E0B'

              return (
                <View key={well._id} style={styles.wellSubCard}>
                  {/* Well Header */}
                  <View style={styles.wellSubHeader}>
                    {well.images?.[0] ? (
                      <Image 
                        source={{ uri: getImgUrl(well.images[0]) }} 
                        style={styles.wellThumbnail}
                        defaultSource={require('../../../assets/icon.png')}
                      />
                    ) : (
                      <View style={[styles.wellThumbnail, { backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center' }]}>
                        <Ionicons name="water-outline" size={24} color="#3B82F6" />
                      </View>
                    )}

                    <View style={styles.wellSubInfo}>
                      <View style={styles.wellSubIdRow}>
                        <Text style={styles.wellSubId}>Well #{wellId}</Text>
                        <View style={[styles.wellStatusBadge, { backgroundColor: badgeColor }]}>
                          <Ionicons 
                            name={approvalStatus === 'approved' ? 'checkmark' : approvalStatus === 'rejected' ? 'close' : 'time'} 
                            size={10} 
                            color="#fff" 
                          />
                          <Text style={styles.wellStatusText}>{approvalStatus}</Text>
                        </View>
                      </View>
                      {wellType && (
                        <View style={styles.wellTypePill}>
                          <Text style={styles.wellTypePillText}>{wellType}</Text>
                        </View>
                      )}
                      <Text style={styles.wellSubMeta} numberOfLines={1}>
                        <Ionicons name="location-outline" size={11} color="#6B7280" /> {location}
                      </Text>
                      <Text style={styles.wellSubMeta}>
                        <Ionicons name="calendar-outline" size={11} color="#6B7280" /> {dateStr}
                      </Text>
                      {(well.depth || well.waterLevel) && (
                        <Text style={styles.wellSubMeta}>
                          Depth: {well.depth ?? '—'}m · Water: {well.waterLevel ?? '—'}m
                        </Text>
                      )}
                    </View>
                  </View>

                  {/* Well Actions */}
                  <View style={styles.wellActions}>
                    <TouchableOpacity
                      style={[styles.wellActionBtn, styles.wellActionView]}
                      onPress={() => navigation.navigate('WellDetails', { wellId: well._id })}
                    >
                      <Ionicons name="eye-outline" size={14} color="#fff" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.wellActionBtn, styles.wellActionApprove]}
                      onPress={() => handleApprove(well, student._id)}
                      disabled={!!busy || approvalStatus === 'approved'}
                    >
                      {busy === 'approving' ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <Ionicons name="checkmark" size={14} color="#fff" />
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.wellActionBtn, styles.wellActionReject]}
                      onPress={() => setRejectWell({ ...well, studentId: student._id })}
                      disabled={!!busy || approvalStatus === 'rejected'}
                    >
                      {busy === 'rejecting' ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <Ionicons name="close" size={14} color="#fff" />
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.wellActionBtn, styles.wellActionEdit]}
                      onPress={() => setEditWell(well)}
                      disabled={!!busy}
                    >
                      <Ionicons name="pencil" size={14} color="#fff" />
                    </TouchableOpacity>
                  </View>
                </View>
              )
            })}
          </View>
        )}
      </View>
    )
  }

  const ListHeader = () => (
    <View style={styles.listHeader}>
      {/* Summary card */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryIconWrap}>
          <Ionicons name="people" size={28} color="#3B82F6" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.summaryValue}>{totalCount}</Text>
          <Text style={styles.summaryLabel}>Students with Wells</Text>
        </View>
        <TouchableOpacity
          style={[styles.exportBtn, exporting && { opacity: 0.6 }]}
          onPress={() => setExportModal(true)}
          disabled={exporting}
        >
          {exporting ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <Ionicons name="download-outline" size={14} color="#fff" />
              <Text style={styles.exportBtnText}>Export</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Search bar */}
      <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={16} color="#9CA3AF" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by student name, email, institution..."
          placeholderTextColor="#9CA3AF"
          value={searchInput}
          onChangeText={setInput}
          onSubmitEditing={onSearch}
          returnKeyType="search"
        />
        {searchInput.length > 0 && (
          <TouchableOpacity onPress={clearSearch} style={styles.clearBtn}>
            <Ionicons name="close-circle" size={16} color="#9CA3AF" />
          </TouchableOpacity>
        )}
        <TouchableOpacity onPress={onSearch} style={styles.searchBtn}>
          <Text style={styles.searchBtnText}>Search</Text>
        </TouchableOpacity>
      </View>

      {/* Status Filter */}
      <View style={styles.filterRow}>
        <Text style={styles.filterLabel}>Filter by Status:</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.filterChips}>
            {['all', 'pending', 'approved', 'rejected'].map((status) => (
              <TouchableOpacity
                key={status}
                style={[styles.filterChip, statusFilter === status && styles.filterChipActive]}
                onPress={() => onStatusFilterChange(status)}
              >
                <Text style={[styles.filterChipText, statusFilter === status && styles.filterChipActiveText]}>
                  {status.charAt(0).toUpperCase() + status.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      </View>

      {/* State Filter */}
      <View style={styles.filterRow}>
        <Text style={styles.filterLabel}>Filter by State:</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.filterChips}>
            {['all', ...stateOptions].map((state) => (
              <TouchableOpacity
                key={state}
                style={[styles.filterChip, stateFilter === state && styles.filterChipActive]}
                onPress={() => onStateFilterChange(state)}
              >
                <Text style={[styles.filterChipText, stateFilter === state && styles.filterChipActiveText]}>
                  {state === 'all' ? 'All States' : state}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      </View>
    </View>
  )

  const ListEmpty = () => (
    !loading ? (
      <View style={styles.empty}>
        <Ionicons name="people-outline" size={56} color="#D1D5DB" />
        <Text style={styles.emptyTitle}>No students found</Text>
        <Text style={styles.emptySubtitle}>
          {search ? `No results for "${search}"` : 'No students with wells in the system yet.'}
        </Text>
      </View>
    ) : null
  )

  const ListFooter = () =>
    loadingMore ? <ActivityIndicator color="#3B82F6" style={{ padding: 16 }} /> : null

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <RejectModal
        visible={!!rejectWell}
        well={rejectWell}
        onClose={() => setRejectWell(null)}
        onConfirm={handleRejectConfirm}
        busy={!!(rejectWell && actionBusy[rejectWell._id])}
      />
      <EditWellModal
        visible={!!editWell}
        well={editWell}
        onClose={() => setEditWell(null)}
        onSaved={() => { 
          setEditWell(null)
          // Refresh students list to show updated well data
          fetchStudents(1, search, statusFilter, stateFilter, true)
        }}
      />
      <ExportModal
        visible={exportModal}
        exporting={exporting}
        onClose={() => setExportModal(false)}
        onExport={handleExport}
      />

      {loading && students.length === 0 ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={styles.loaderText}>Loading students…</Text>
        </View>
      ) : (
        <FlatList
          data={students}
          renderItem={renderItem}
          keyExtractor={item => item._id}
          ListHeaderComponent={<ListHeader />}
          ListEmptyComponent={<ListEmpty />}
          ListFooterComponent={<ListFooter />}
          onEndReached={loadMore}
          onEndReachedThreshold={0.3}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  )
}

// ─── Modal styles ───────────────────────────────────────────────────────────────
const mStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#fff', 
    borderTopLeftRadius: 20, 
    borderTopRightRadius: 20,
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 16,
    maxHeight: '90%',
    flex: 1,
  },
  title: { fontSize: 17, fontWeight: '700', color: '#111827' },
  subtitle: { fontSize: 13, color: '#6B7280', marginBottom: 12 },
  textArea: {
    borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10,
    padding: 10, fontSize: 14, color: '#111827', minHeight: 80,
    textAlignVertical: 'top', marginBottom: 16,
  },
  row: { 
    flexDirection: 'row', 
    gap: 10, 
    paddingTop: 16, 
    borderTopWidth: 1, 
    borderTopColor: '#E5E7EB', 
    marginTop: 8,
    marginHorizontal: -4,
  },
  btn: { flex: 1, paddingVertical: 14, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  btnOutline: { borderWidth: 1, borderColor: '#D1D5DB' },
  btnOutlineText: { color: '#374151', fontWeight: '600', fontSize: 15 },
  btnRed: { backgroundColor: '#EF4444' },
  btnBlue: { backgroundColor: '#3B82F6' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
})

// ─── Edit modal styles ──────────────────────────────────────────────────────────
const eStyles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  closeBtn: { padding: 4 },
  field: { marginBottom: 14 },
  label: { fontSize: 12, fontWeight: '600', color: '#6B7280', marginBottom: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20,
    backgroundColor: '#F3F4F6', borderWidth: 1, borderColor: '#E5E7EB',
  },
  chipActive: { backgroundColor: '#EEF2FF', borderColor: '#6366F1' },
  chipRed: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' },
  chipText: { fontSize: 12, color: '#6B7280' },
  chipActiveText: { color: '#4F46E5', fontWeight: '600' },
  chipRedText: { color: '#EF4444', fontWeight: '600' },
  row2: { flexDirection: 'row' },
  input: {
    borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 8, fontSize: 14, color: '#111827',
  },
  helpText: { fontSize: 11, color: '#9CA3AF', marginTop: 6 },
  imageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    marginBottom: 6,
    backgroundColor: '#F9FAFB',
  },
  imageRowText: { fontSize: 12, color: '#374151', fontWeight: '600' },
  imagePreview: { width: 28, height: 28, borderRadius: 6, resizeMode: 'cover', backgroundColor: '#E5E7EB' },
  removeImageBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
})

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  loaderWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  loaderText: { fontSize: 14, color: '#6B7280' },
  listContent: { paddingBottom: 24 },

  // List header
  listHeader: { padding: 16, gap: 12 },

  summaryCard: {
    flexDirection: 'row', alignItems: 'center', gap: 16,
    backgroundColor: '#fff', borderRadius: 14, padding: 16,
    borderTopWidth: 4, borderTopColor: '#3B82F6',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 4, elevation: 3,
  },
  summaryIconWrap: {
    width: 52, height: 52, borderRadius: 26,
    backgroundColor: '#EFF6FF', justifyContent: 'center', alignItems: 'center',
  },
  summaryValue: { fontSize: 28, fontWeight: '800', color: '#111827' },
  summaryLabel: { fontSize: 13, color: '#6B7280', marginTop: 2 },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#2563EB',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  exportBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },

  searchWrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB',
    paddingHorizontal: 12, height: 44,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04, shadowRadius: 3, elevation: 2,
  },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, fontSize: 14, color: '#111827' },
  clearBtn: { padding: 4 },
  searchBtn: {
    marginLeft: 8, backgroundColor: '#3B82F6', borderRadius: 8,
    paddingHorizontal: 12, paddingVertical: 6,
  },
  searchBtnText: { fontSize: 13, color: '#fff', fontWeight: '600' },

  // Filter row
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  filterLabel: { fontSize: 13, fontWeight: '600', color: '#374151' },
  filterChips: { flexDirection: 'row', gap: 8 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  filterChipActive: {
    backgroundColor: '#EEF2FF',
    borderColor: '#6366F1',
  },
  filterChipText: { fontSize: 12, color: '#6B7280', fontWeight: '600' },
  filterChipActiveText: { color: '#4F46E5' },

  // Student Card
  studentCard: {
    marginHorizontal: 16,
    marginBottom: 12,
    backgroundColor: '#fff',
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 3,
    overflow: 'hidden',
  },

  studentHeader: {
    padding: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },

  studentAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#3B82F6',
    alignItems: 'center',
    justifyContent: 'center',
  },

  studentAvatarText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
  },

  studentInfo: {
    flex: 1,
  },

  studentNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },

  studentName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    flex: 1,
  },

  studentEmail: {
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 4,
  },

  studentInstitution: {
    fontSize: 11,
    color: '#6B7280',
    marginBottom: 8,
  },

  studentMentorRow: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  studentMentorRowUnassigned: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  studentMentor: {
    fontSize: 11,
    color: '#047857',
    fontWeight: '700',
  },
  studentMentorUnassigned: {
    color: '#B45309',
  },

  // Well Count Badges
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },

  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },

  badgeTotal: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },

  badgeApproved: {
    backgroundColor: '#D1FAE5',
    borderColor: '#6EE7B7',
  },

  badgePending: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FCD34D',
  },

  badgeRejected: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
  },

  badgeText: {
    fontSize: 11,
    fontWeight: '600',
  },

  // Expanded Wells Container
  wellsContainer: {
    backgroundColor: '#F9FAFB',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    padding: 12,
    gap: 10,
  },

  // Well Sub-Card
  wellSubCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },

  wellSubHeader: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 8,
  },

  wellThumbnail: {
    width: 64,
    height: 64,
    borderRadius: 8,
  },

  wellSubInfo: {
    flex: 1,
  },

  wellSubIdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },

  wellSubId: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },

  wellStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },

  wellStatusText: {
    fontSize: 10,
    color: '#fff',
    fontWeight: '600',
  },

  wellTypePill: {
    alignSelf: 'flex-start',
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    marginBottom: 4,
  },

  wellTypePillText: {
    fontSize: 10,
    color: '#4F46E5',
    fontWeight: '600',
    textTransform: 'capitalize',
  },

  wellSubMeta: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 2,
  },

  // Well Actions
  wellActions: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },

  wellActionBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },

  wellActionView: {
    backgroundColor: '#2563EB',
  },

  wellActionApprove: {
    backgroundColor: '#10B981',
  },

  wellActionReject: {
    backgroundColor: '#EF4444',
  },

  wellActionEdit: {
    backgroundColor: '#6366F1',
  },

  // Empty state
  empty: { alignItems: 'center', paddingVertical: 60, paddingHorizontal: 32 },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: '#374151', marginTop: 16 },
  emptySubtitle: { fontSize: 13, color: '#9CA3AF', textAlign: 'center', marginTop: 6, lineHeight: 20 },
})
