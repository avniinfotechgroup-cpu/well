import React, { useState, useCallback } from 'react'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  RefreshControl, Alert, ActivityIndicator, Modal, FlatList,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'
import { dashboardAPI, adminAPI, wellsAPI } from '../../config/api'

// ─── Report card definitions ──────────────────────────────────────────────────
const REPORT_CARDS = [
  {
    id:          'students',
    title:       'Student Report',
    description: 'View all students with assignment and wells submission status.',
    icon:        'people-outline',
    color:       '#2563EB',
    bg:          '#EFF6FF',
  },
  {
    id:          'mentors',
    title:       'Mentor Report',
    description: 'View all mentors with their assigned students and activity.',
    icon:        'person-circle-outline',
    color:       '#059669',
    bg:          '#ECFDF5',
  },
  {
    id:          'wells',
    title:       'Wells Report',
    description: 'View all wells with status, submission details, and location.',
    icon:        'water-outline',
    color:       '#7C3AED',
    bg:          '#F5F3FF',
  },
  {
    id:          'assignments',
    title:       'Assignment Report',
    description: 'View student-mentor assignment details and unassigned students.',
    icon:        'shuffle-outline',
    color:       '#D97706',
    bg:          '#FFFBEB',
  },
  {
    id:          'institutions',
    title:       'Institution Summary',
    description: 'View institution-wise breakdown of students, mentors, and wells.',
    icon:        'school-outline',
    color:       '#4F46E5',
    bg:          '#EEF2FF',
  },
]

export default function HonorariumReportsScreen({ navigation }) {
  const [loading, setLoading]               = useState(false)
  const [refreshing, setRefreshing]         = useState(false)
  const [summary, setSummary]               = useState(null)
  const [institutions, setInstitutions]     = useState([])
  const [selectedInstitution, setSelectedInstitution] = useState('all')
  const [pickerVisible, setPickerVisible]   = useState(false)
  const [reportLoading, setReportLoading]   = useState(false)
  const [reportModalVisible, setReportModalVisible] = useState(false)
  const [activeReport, setActiveReport]     = useState(null)
  const [reportData, setReportData]         = useState([])

  useFocusEffect(useCallback(() => { loadSummary() }, []))

  const loadSummary = async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const [analyticsRes, studentsRes, mentorsRes, instRes] = await Promise.allSettled([
        dashboardAPI.getAdminAnalytics(),
        adminAPI.getStudents(),
        adminAPI.getMentors(),
        adminAPI.getInstitutions(),
      ])

      const analytics =
        analyticsRes.status === 'fulfilled'
          ? analyticsRes.value.data?.data?.analytics
          : null

      const students =
        studentsRes.status === 'fulfilled'
          ? studentsRes.value.data?.data?.users || []
          : []

      const mentors =
        mentorsRes.status === 'fulfilled'
          ? mentorsRes.value.data?.data?.users || []
          : []

      const instList =
        instRes.status === 'fulfilled'
          ? instRes.value.data?.data?.institutions || instRes.value.data?.data || []
          : []

      setSummary({
        totalStudents:  students.length,
        activeMentors:  mentors.filter(m => m.isActive).length,
        totalMentors:   mentors.length,
        totalWells:     analytics?.progress?.total    || analytics?.totalWells  || 0,
        pendingWells:   analytics?.progress?.pending  || analytics?.pendingWells || 0,
        students,
        mentors,
      })
      setInstitutions(Array.isArray(instList) ? instList : [])
    } catch (err) {
      Alert.alert('Error', 'Failed to load summary: ' + (err.message || ''))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  const handleViewReport = async (card) => {
    setActiveReport(card)
    setReportData([])
    setReportModalVisible(true)
    setReportLoading(true)

    try {
      const instFilter = selectedInstitution === 'all' ? null : selectedInstitution

      if (card.id === 'students') {
        const res  = await adminAPI.getStudents()
        let rows   = res.data?.data?.users || []
        if (instFilter) rows = rows.filter(s => s.institutionId === instFilter)
        setReportData(rows.map(s => ({
          primary:   s.name,
          secondary: s.email,
          meta:      `${s.institutionName || s.institutionId?.replace(/^AICTE-/i, '') || '—'} • ${s.mentorId ? 'Assigned' : 'Unassigned'} • ${s.wellsSubmitted || 0}/5 wells`,
          badge:     s.isActive ? 'Active' : 'Inactive',
          badgeColor: s.isActive ? '#059669' : '#6B7280',
        })))
      } else if (card.id === 'mentors') {
        const res  = await adminAPI.getMentors()
        let rows   = res.data?.data?.users || []
        if (instFilter) rows = rows.filter(m => m.institutionId === instFilter)
        setReportData(rows.map(m => ({
          primary:   m.name,
          secondary: m.email,
          meta:      `${m.institutionName || m.institutionId?.replace(/^AICTE-/i, '') || '—'} • ${m.students?.length || 0} students assigned`,
          badge:     m.isActive ? 'Active' : 'Inactive',
          badgeColor: m.isActive ? '#059669' : '#6B7280',
        })))
      } else if (card.id === 'wells') {
        // Use searchWells so admin sees ALL wells (not just mentor-approved)
        const res = await wellsAPI.searchWells({ limit: 200 })
        const payload = res.data?.data
        let rows = Array.isArray(payload)
          ? payload
          : payload?.wells || res.data?.wells || []

        if (instFilter) {
          rows = rows.filter(w => {
            const wellInstitution = w.institutionId || w.studentId?.institutionId || w.student?.institutionId
            return wellInstitution === instFilter
          })
        }

        setReportData(rows.map(w => {
          const status = w.mentorApprovalStatus || w.status || 'Pending'
          const institution = w.institutionId || w.studentId?.institutionId || w.student?.institutionId || '—'
          return {
            primary: w.studentName || w.studentId?.name || w.student?.name || 'Unknown Student',
            secondary: `${w.fieldName || w.location || w.address || '—'}`,
            meta: `${status} • ${w.wellType || '—'} • ${institution}`,
            badge: status,
            badgeColor:
              status === 'approved' ? '#059669' :
              status === 'rejected' ? '#DC2626' : '#D97706',
          }
        }))
      } else if (card.id === 'assignments') {
        const res  = await adminAPI.getStudents()
        let rows   = res.data?.data?.users || []
        if (instFilter) rows = rows.filter(s => s.institutionId === instFilter)
        const mentorList = summary?.mentors || []
        const mentorMap  = Object.fromEntries(mentorList.map(m => [String(m._id), m.name]))
        setReportData(rows.map(s => ({
          primary:   s.name,
          secondary: s.email,
          meta:      `Institution: ${s.institutionName || s.institutionId?.replace(/^AICTE-/i, '') || '—'}`,
          badge:     s.mentorId ? (mentorMap[String(s.mentorId)] || 'Assigned') : 'Unassigned',
          badgeColor: s.mentorId ? '#2563EB' : '#D97706',
        })))
      } else if (card.id === 'institutions') {
        const res  = await adminAPI.getInstitutions()
        const rows = res.data?.data || []
        setReportData(rows.map(inst => ({
          primary:   inst.institutionId || '—',
          secondary: inst.state && inst.state !== '—' ? inst.state : 'State not set',
          meta:      `${inst.students || 0} students • ${inst.mentors || 0} mentors • ${inst.wells || 0} wells`,
          badge:     `${inst.wells || 0} wells`,
          badgeColor: '#4F46E5',
        })))
      }
    } catch (err) {
      Alert.alert('Error', 'Failed to load report: ' + (err.response?.data?.message || err.message))
      setReportModalVisible(false)
    } finally {
      setReportLoading(false)
    }
  }

  const selectedInstLabel =
    selectedInstitution === 'all'
      ? 'All Institutions'
      : selectedInstitution

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* ─── Institution Picker Modal ─── */}
      <Modal visible={pickerVisible} transparent animationType="slide">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setPickerVisible(false)}
        >
          <View style={styles.pickerSheet}>
            <Text style={styles.pickerTitle}>Filter by Institution</Text>
            <TouchableOpacity
              style={styles.pickerOption}
              onPress={() => { setSelectedInstitution('all'); setPickerVisible(false) }}
            >
              <Text style={[styles.pickerOptionText, selectedInstitution === 'all' && styles.pickerOptionSelected]}>
                All Institutions
              </Text>
              {selectedInstitution === 'all' && <Ionicons name="checkmark" size={18} color="#2563EB" />}
            </TouchableOpacity>
            {institutions.map(inst => (
              <TouchableOpacity
                key={inst.institutionId}
                style={styles.pickerOption}
                onPress={() => { setSelectedInstitution(inst.institutionId); setPickerVisible(false) }}
              >
                <Text style={[
                  styles.pickerOptionText,
                  selectedInstitution === inst.institutionId && styles.pickerOptionSelected,
                ]}>
                  {inst.institutionId} — {inst.students || 0} students, {inst.mentors || 0} mentors
                </Text>
                {selectedInstitution === inst.institutionId && <Ionicons name="checkmark" size={18} color="#2563EB" />}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ─── Report Data Modal ─── */}
      <Modal visible={reportModalVisible} animationType="slide">
        <SafeAreaView style={{ flex: 1, backgroundColor: '#F8FAFC' }}>
          <View style={styles.reportModalHeader}>
            <View style={[styles.reportModalIcon, { backgroundColor: activeReport?.bg || '#F3F4F6' }]}>
              <Ionicons name={activeReport?.icon || 'document-outline'} size={20} color={activeReport?.color || '#374151'} />
            </View>
            <Text style={styles.reportModalTitle}>{activeReport?.title}</Text>
            <TouchableOpacity onPress={() => setReportModalVisible(false)} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color="#374151" />
            </TouchableOpacity>
          </View>

          {reportLoading ? (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
              <ActivityIndicator size="large" color="#2563EB" />
              <Text style={{ marginTop: 12, fontSize: 14, color: '#6B7280' }}>Loading report data...</Text>
            </View>
          ) : reportData.length === 0 ? (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
              <Ionicons name="document-outline" size={52} color="#D1D5DB" />
              <Text style={{ marginTop: 10, fontSize: 14, color: '#9CA3AF' }}>No data available</Text>
            </View>
          ) : (
            <FlatList
              data={reportData}
              keyExtractor={(_, i) => String(i)}
              contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 10 }}
              renderItem={({ item }) => (
                <View style={styles.reportRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.reportRowPrimary}>{item.primary}</Text>
                    <Text style={styles.reportRowSecondary}>{item.secondary}</Text>
                    <Text style={styles.reportRowMeta}>{item.meta}</Text>
                  </View>
                  <View style={[styles.reportBadge, { backgroundColor: item.badgeColor + '22' }]}>
                    <Text style={[styles.reportBadgeText, { color: item.badgeColor }]}>{item.badge}</Text>
                  </View>
                </View>
              )}
              ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: '#F3F4F6' }} />}
            />
          )}

          <View style={styles.reportModalFooter}>
            <Text style={styles.reportModalFooterNote}>
              {reportData.length} records  •  Scoped to: {selectedInstLabel}
            </Text>
            <TouchableOpacity onPress={() => setReportModalVisible(false)} style={styles.closeModalBtn}>
              <Text style={styles.closeModalBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>

      {/* ─── Main scroll ─── */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); loadSummary(true) }}
          />
        }
      >
        {/* Page Header */}
        <View style={styles.pageHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.pageTitle}>Reports</Text>
            <Text style={styles.pageSubtitle}>
              View and export comprehensive reports. Downloads available on the web app.
            </Text>
          </View>
          <TouchableOpacity
            style={styles.refreshBtn}
            onPress={() => { setRefreshing(true); loadSummary(true) }}
            disabled={loading}
          >
            {loading
              ? <ActivityIndicator size="small" color="#374151" />
              : <><Ionicons name="refresh-outline" size={14} color="#374151" /><Text style={styles.refreshBtnText}>Refresh</Text></>
            }
          </TouchableOpacity>
        </View>

        {/* Summary Stats */}
        {loading && !summary ? (
          <ActivityIndicator size="large" color="#2563EB" style={{ marginTop: 40 }} />
        ) : summary ? (
          <View style={styles.statsGrid}>
            {[
              { label: 'Total Students',  value: summary.totalStudents,  icon: 'people-outline',        color: '#2563EB', bg: '#EFF6FF' },
              { label: 'Active Mentors',  value: summary.activeMentors,  icon: 'person-circle-outline', color: '#059669', bg: '#ECFDF5' },
              { label: 'Total Wells',     value: summary.totalWells,     icon: 'water-outline',         color: '#7C3AED', bg: '#F5F3FF' },
              { label: 'Pending Wells',   value: summary.pendingWells,   icon: 'time-outline',          color: '#D97706', bg: '#FFFBEB' },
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
        ) : null}

        {/* Institution Filter */}
        <View style={styles.card}>
          <View style={styles.filterRow}>
            <Ionicons name="filter-outline" size={16} color="#6B7280" />
            <Text style={styles.filterLabel}>Scope reports to:</Text>
            <TouchableOpacity style={styles.filterPicker} onPress={() => setPickerVisible(true)} activeOpacity={0.75}>
              <Text style={styles.filterPickerText} numberOfLines={1}>{selectedInstLabel}</Text>
              <Ionicons name="chevron-down" size={14} color="#6B7280" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Report Cards */}
        <View style={styles.reportCardsSection}>
          <Text style={styles.sectionTitle}>Available Reports</Text>
          <View style={styles.reportCardsGrid}>
            {REPORT_CARDS.map(card => (
              <View key={card.id} style={styles.reportCard}>
                <View style={[styles.reportCardIcon, { backgroundColor: card.bg }]}>
                  <Ionicons name={card.icon} size={26} color={card.color} />
                </View>
                <Text style={styles.reportCardTitle}>{card.title}</Text>
                <Text style={styles.reportCardDesc}>{card.description}</Text>
                <TouchableOpacity
                  style={[styles.viewReportBtn, { backgroundColor: card.color }]}
                  onPress={() => handleViewReport(card)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="eye-outline" size={14} color="#fff" />
                  <Text style={styles.viewReportBtnText}>View Report</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        </View>

        {/* About Reports */}
        <View style={[styles.card, styles.aboutCard]}>
          <Text style={styles.aboutTitle}>About Reports</Text>
          {[
            'Reports are scoped to the selected institution (or all institutions).',
            'Use the "Scope reports to" filter above to narrow down data.',
            'Excel/CSV downloads are available on the web application.',
            'Data is fetched in real-time when you tap View Report.',
          ].map((line, i) => (
            <View key={i} style={styles.aboutRow}>
              <Text style={styles.aboutBullet}>•</Text>
              <Text style={styles.aboutText}>{line}</Text>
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

  // Picker Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  pickerSheet: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 36 },
  pickerTitle: { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 14 },
  pickerOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  pickerOptionText: { fontSize: 14, color: '#374151', flex: 1 },
  pickerOptionSelected: { color: '#2563EB', fontWeight: '700' },

  // Report Modal
  reportModalHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 16, paddingVertical: 14,
    backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
  },
  reportModalIcon: { width: 36, height: 36, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  reportModalTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: '#111827' },
  closeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center' },
  reportRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 12, gap: 10 },
  reportRowPrimary: { fontSize: 14, fontWeight: '700', color: '#111827' },
  reportRowSecondary: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  reportRowMeta: { fontSize: 11, color: '#9CA3AF', marginTop: 2 },
  reportBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20, alignSelf: 'flex-start', marginTop: 2 },
  reportBadgeText: { fontSize: 11, fontWeight: '700' },
  reportModalFooter: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12,
    backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#E5E7EB',
  },
  reportModalFooterNote: { fontSize: 12, color: '#9CA3AF' },
  closeModalBtn: { paddingHorizontal: 16, paddingVertical: 8, backgroundColor: '#2563EB', borderRadius: 8 },
  closeModalBtnText: { fontSize: 13, fontWeight: '700', color: '#fff' },

  // Page header
  pageHeader: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 4 },
  pageTitle: { fontSize: 22, fontWeight: '800', color: '#111827' },
  pageSubtitle: { fontSize: 12, color: '#6B7280', marginTop: 3, lineHeight: 17 },
  refreshBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4,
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

  // Filter
  card: {
    marginHorizontal: 16, marginTop: 14, backgroundColor: '#fff', borderRadius: 16,
    padding: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 4, elevation: 3,
  },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  filterLabel: { fontSize: 13, fontWeight: '600', color: '#4B5563' },
  filterPicker: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8,
    borderWidth: 1, borderColor: '#D1D5DB', backgroundColor: '#F9FAFB',
  },
  filterPickerText: { fontSize: 13, color: '#374151', flex: 1 },

  // Report cards grid
  reportCardsSection: { paddingHorizontal: 16, marginTop: 14 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#111827', marginBottom: 12 },
  reportCardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  reportCard: {
    width: '47%', backgroundColor: '#fff', borderRadius: 14, padding: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06,
    shadowRadius: 4, elevation: 3,
  },
  reportCardIcon: {
    width: 48, height: 48, borderRadius: 12,
    justifyContent: 'center', alignItems: 'center', marginBottom: 10,
  },
  reportCardTitle: { fontSize: 13, fontWeight: '700', color: '#111827', marginBottom: 6 },
  reportCardDesc: { fontSize: 11, color: '#6B7280', lineHeight: 16, marginBottom: 12, flex: 1 },
  viewReportBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4,
    borderRadius: 8, paddingVertical: 8,
  },
  viewReportBtnText: { fontSize: 12, fontWeight: '700', color: '#fff' },

  // About
  aboutCard: { backgroundColor: '#EFF6FF' },
  aboutTitle: { fontSize: 13, fontWeight: '700', color: '#1E40AF', marginBottom: 10 },
  aboutRow: { flexDirection: 'row', gap: 6, marginBottom: 5 },
  aboutBullet: { fontSize: 13, color: '#3B82F6', lineHeight: 20 },
  aboutText: { flex: 1, fontSize: 12, color: '#1D4ED8', lineHeight: 20 },
})
