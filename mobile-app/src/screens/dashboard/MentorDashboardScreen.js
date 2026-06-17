import React, { useState, useCallback } from 'react'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert, Image, Modal,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'
import { useAuth } from '../../contexts/AuthContext'
import { dashboardAPI, wellsAPI, API_ORIGIN } from '../../config/api'
import StudentWellsModal from '../../components/StudentWellsModal'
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

const STUDENT_STATUS_META = {
  no_submission: { label: 'No submissions', bg: '#F3F4F6', text: '#4B5563' },
  pending_review: { label: 'Pending review', bg: '#FFFBEB', text: '#92400E' },
  reviewed: { label: 'Reviewed', bg: '#ECFDF5', text: '#065F46' },
  in_progress: { label: 'In progress', bg: '#EFF6FF', text: '#1D4ED8' },
}

const WELL_STATUS_META = {
  pending: { label: 'Pending', bg: '#FFFBEB', text: '#92400E' },
  approved: { label: 'Approved', bg: '#ECFDF5', text: '#065F46' },
  rejected: { label: 'Rejected', bg: '#FEF2F2', text: '#991B1B' },
}

const COLOR_MAP = {
  blue:   { bg: '#EFF6FF', text: '#1D4ED8', icon: '#3B82F6' },
  green:  { bg: '#ECFDF5', text: '#065F46', icon: '#10B981' },
  yellow: { bg: '#FFFBEB', text: '#92400E', icon: '#F59E0B' },
  purple: { bg: '#F5F3FF', text: '#4C1D95', icon: '#8B5CF6' },
  red:    { bg: '#FEF2F2', text: '#991B1B', icon: '#EF4444' },
}

const getImgUrl = resolveMediaUrl

const getWellName = (well) => {
  if (well?.wellName?.trim()) return well.wellName.trim()
  if (well?.fieldName?.trim()) return well.fieldName.trim()
  if (well?.wellType) return `${String(well.wellType).replace(/_/g, ' ')} well`
  return `Well #${String(well?._id || '').slice(-6).toUpperCase()}`
}

const getLocationLabel = (well) => {
  if (well?.address?.trim()) return well.address.trim()
  const district = well?.district?.trim()
  const state = well?.state?.trim()
  if (district && state) return `${district}, ${state}`
  return district || state || 'Location not provided'
}

const getStudentStatusMeta = (status) => STUDENT_STATUS_META[status] || STUDENT_STATUS_META.no_submission
const getWellStatusMeta = (status) => WELL_STATUS_META[status] || WELL_STATUS_META.pending

function StatCard({ title, value, iconName, color, subtitle }) {
  const c = COLOR_MAP[color] || COLOR_MAP.blue
  return (
    <View style={[styles.statCard, { borderTopColor: c.icon, borderTopWidth: 3 }]}>
      <View style={styles.statCardRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.statCardTitle}>{title}</Text>
          <Text style={[styles.statCardValue, { color: c.icon }]}>{value}</Text>
        </View>
        <View style={[styles.statIconBg, { backgroundColor: c.bg }]}>
          <Ionicons name={iconName} size={24} color={c.icon} />
        </View>
      </View>
      {subtitle ? <Text style={styles.statCardSubtitle}>{subtitle}</Text> : null}
    </View>
  )
}

export default function MentorDashboardScreen({ navigation }) {
  const { user } = useAuth()
  const [dashboardData, setDashboardData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [brokenImages, setBrokenImages] = useState({})
  const [selectedStudent, setSelectedStudent] = useState(null)
  const [studentWells, setStudentWells] = useState([])
  const [loadingWells, setLoadingWells] = useState(false)

  useFocusEffect(
    useCallback(() => {
      loadDashboard()
    }, [])
  )

  const loadDashboard = async () => {
    try {
      setLoading(true)
      // Backend uses req.user._id for mentor role — mentorId param not needed
      // but sent for admin compatibility (ignored when role=mentor)
      const response = await dashboardAPI.getMentorDashboard()
      if (response.data.success) {
        const data = response.data?.data?.dashboard || {}
        setDashboardData(data)
      }
    } catch (error) {
      console.error('Mentor dashboard error:', error.message)
      Alert.alert('Error', 'Failed to load dashboard')
    } finally {
      setLoading(false)
    }
  }

  const onRefresh = async () => {
    setRefreshing(true)
    await loadDashboard()
    setRefreshing(false)
  }

  const handleViewWells = async (student) => {
    setSelectedStudent(student)
    setLoadingWells(true)
    setStudentWells([])
    
    try {
      const response = await wellsAPI.getStudentWells(student.id, { limit: 100 })
      if (response.data.success) {
        setStudentWells(response.data.data || [])
      }
    } catch (error) {
      console.error('Failed to load student wells:', error)
      Alert.alert('Error', 'Failed to load wells')
    } finally {
      setLoadingWells(false)
    }
  }

  const closeWellsModal = () => {
    setSelectedStudent(null)
    setStudentWells([])
  }

  const markImageBroken = (rawPath) => {
    if (!rawPath) return
    setBrokenImages((prev) => ({ ...prev, [rawPath]: true }))
  }

  const d = dashboardData
  const stats = {
    totalStudents:  Number(d?.students?.total)               || 0,
    capacity:       Number(d?.students?.capacity)            || 10,
    pendingWells:   Number(d?.wells?.pending)                || 0,
    approvedWells:  Number(d?.wells?.approved)               || 0,
    rejectedWells:  Number(d?.wells?.rejected)               || 0,
    totalEarned:    Number(d?.honorarium?.totalEarned)       || 0,
    batchCount:     Number(d?.honorarium?.batchCount)        || 0,
    approvalRate:   Number(d?.workload?.approvalRate)        || 0,
    // BUG FIX: backend returns count (0-9), so convert to percent for bar width
    nextBatchCount: Number(d?.honorarium?.nextBatchProgress) || 0,
  }
  // percent for progress bar (0–100)
  const nextBatchBarPct = Math.min(100, (stats.nextBatchCount / 10) * 100)
  const wellsUntilNextBatch = 10 - (stats.approvedWells % 10 || 10)

  return (
    <>
      <StudentWellsModal
        visible={!!selectedStudent}
        student={selectedStudent}
        wells={studentWells}
        loading={loadingWells}
        onClose={closeWellsModal}
        onViewDetails={(wellId) => navigation.navigate('Review', { 
          screen: 'WellDetails', 
          params: { wellId } 
        })}
        API_ORIGIN={API_ORIGIN}
      />
      
      <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header ── */}
        <View style={styles.header}>
          <View>
            <Text style={styles.headerTitle}>Mentor Dashboard</Text>
            <Text style={styles.headerSubtitle}>Manage students & review wells</Text>
          </View>
          <View style={styles.headerButtons}>
            <TouchableOpacity
              style={styles.bankDetailsBtn}
              onPress={() => navigation.navigate('BankDetails')}
            >
              <Ionicons name="card-outline" size={16} color="#3B82F6" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.reviewBtn}
              onPress={() => navigation.navigate('Review')}
            >
              <Ionicons name="time-outline" size={16} color="#fff" />
              <Text style={styles.reviewBtnText}>
                Review{stats.pendingWells > 0 ? ` (${stats.pendingWells})` : ''}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {loading && !dashboardData ? (
          <ActivityIndicator size="large" color="#3B82F6" style={{ marginTop: 60 }} />
        ) : (
          <>
            {/* ── 4 Stat Cards ── */}
            <View style={styles.statsGrid}>
              <StatCard title="Students"       value={stats.totalStudents}  iconName="people-outline"           color="blue"   subtitle={`Capacity: ${stats.capacity}`} />
              <StatCard title="Pending Reviews" value={stats.pendingWells}  iconName="time-outline"             color="yellow" subtitle="Awaiting your action" />
              <StatCard title="Completed Reviews" value={stats.approvedWells} iconName="checkmark-circle-outline" color="green"  subtitle={`${stats.approvalRate.toFixed(0)}% approval rate`} />
              <StatCard title="Earnings"        value={`₹${stats.totalEarned.toLocaleString('en-IN')}`} iconName="wallet-outline" color="purple" subtitle={`${stats.batchCount} batches`} />
            </View>

            {/* ── Assigned Students ── */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons name="school-outline" size={18} color="#2563EB" />
                <Text style={[styles.sectionTitle, { marginLeft: 6 }]}>Assigned Students</Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{d?.assignedStudents?.length || 0}</Text>
                </View>
              </View>

              {(!d?.assignedStudents || d.assignedStudents.length === 0) ? (
                <View style={styles.emptyState}>
                  <Ionicons name="person-remove-outline" size={48} color="#D1D5DB" />
                  <Text style={styles.emptyTitle}>No students assigned yet</Text>
                  <Text style={styles.emptySubtitle}>Admin will assign students from your institution</Text>
                </View>
              ) : (
                d.assignedStudents.map((student, idx) => {
                  const totalWells = Number(student?.totalWells) || 0
                  const approvedWells = Number(student?.approvedWells) || 0
                  const pendingWells = Number(student?.pendingWells) || 0
                  const pct = Math.min(100, (totalWells / 5) * 100)
                  const statusMeta = getStudentStatusMeta(student?.submissionStatus)
                  
                  // Traffic light system: Red (1-2), Yellow (3-4), Green (5)
                  const getStatusColors = () => {
                    if (totalWells >= 5) {
                      return {
                        cardBg: '#ECFDF5',
                        avatarBg: '#A7F3D0',
                        avatarText: '#065F46',
                        nameText: '#065F46',
                        progressFill: '#10B981',
                        wellCountText: '#065F46',
                        showCheck: true
                      }
                    } else if (totalWells >= 3) {
                      return {
                        cardBg: '#FFFBEB',
                        avatarBg: '#FDE68A',
                        avatarText: '#92400E',
                        nameText: '#92400E',
                        progressFill: '#F59E0B',
                        wellCountText: '#92400E',
                        showCheck: false
                      }
                    } else if (totalWells >= 1) {
                      return {
                        cardBg: '#FEF2F2',
                        avatarBg: '#FECACA',
                        avatarText: '#991B1B',
                        nameText: '#991B1B',
                        progressFill: '#EF4444',
                        wellCountText: '#991B1B',
                        showCheck: false
                      }
                    } else {
                      return {
                        cardBg: '#fff',
                        avatarBg: '#E5E7EB',
                        avatarText: '#4B5563',
                        nameText: '#111827',
                        progressFill: '#9CA3AF',
                        wellCountText: '#4B5563',
                        showCheck: false
                      }
                    }
                  }
                  
                  const colors = getStatusColors()
                  
                  return (
                    <View key={student.id || idx} style={[styles.studentCard, { backgroundColor: colors.cardBg }]}>
                      <View style={[styles.studentAvatar, { backgroundColor: colors.avatarBg }]}>
                        <Text style={[styles.studentAvatarText, { color: colors.avatarText }]}>
                          {(student.name?.charAt(0) || 'S').toUpperCase()}
                        </Text>
                      </View>
                      <View style={styles.studentInfo}>
                        <View style={styles.studentTopRow}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={[styles.studentName, { color: colors.nameText, fontWeight: '600' }]}>{student.name}</Text>
                            {colors.showCheck && (
                              <Ionicons name="checkmark-circle" size={16} color="#10B981" />
                            )}
                          </View>
                          <View style={[styles.studentStatusPill, { backgroundColor: statusMeta.bg }]}>
                            <Text style={[styles.studentStatusText, { color: statusMeta.text }]}>{statusMeta.label}</Text>
                          </View>
                        </View>
                        <Text style={styles.studentEmail}>{student.email}</Text>
                        <Text style={styles.studentInstitute}>
                          Institute: {student.institutionName || student.institutionId?.replace(/^AICTE-/i, '') || user?.institutionName || user?.institutionId?.replace(/^AICTE-/i, '') || 'Not specified'}
                        </Text>
                        <View style={styles.studentProgressBg}>
                          <View style={[styles.studentProgressFill, { backgroundColor: colors.progressFill, width: `${pct}%` }]} />
                        </View>
                        <View style={styles.studentWellRow}>
                          <Text style={[styles.studentWellCount, { color: colors.wellCountText, fontWeight: '700' }]}>{totalWells}/5 wells</Text>
                          <Text style={styles.studentApproved}>
                            {approvedWells} approved · {pendingWells} pending
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={styles.viewWellsBtn}
                          onPress={() => handleViewWells(student)}
                        >
                          <Ionicons name="eye-outline" size={16} color="#2563EB" />
                          <Text style={styles.viewWellsBtnText}>View Wells ({totalWells})</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )
                })
              )}
            </View>

            {/* ── Student Submitted Wells (Read-Only) ── */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons name="albums-outline" size={18} color="#2563EB" />
                <Text style={[styles.sectionTitle, { marginLeft: 6 }]}>Student Submitted Wells</Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{d?.recentSubmittedWells?.length || 0}</Text>
                </View>
              </View>

              {(!d?.recentSubmittedWells || d.recentSubmittedWells.length === 0) ? (
                <View style={styles.emptyState}>
                  <Ionicons name="document-text-outline" size={48} color="#D1D5DB" />
                  <Text style={styles.emptyTitle}>No submitted wells yet</Text>
                  <Text style={styles.emptySubtitle}>Submitted wells from assigned students will appear here</Text>
                </View>
              ) : (
                d.recentSubmittedWells.slice(0, 8).map((well, idx) => {
                  const rawImg = well.images?.[0]
                  const imgUrl = getImgUrl(rawImg)
                  const hasValidImage = !!imgUrl && !brokenImages[rawImg]
                  const statusMeta = getWellStatusMeta(well.mentorApprovalStatus)

                  return (
                    <View key={well._id || idx} style={styles.submittedWellCard}>
                      <View style={styles.submittedWellTop}>
                        {hasValidImage ? (
                          <Image
                            source={{ uri: imgUrl }}
                            style={styles.submittedWellThumb}
                            resizeMode="cover"
                            onError={() => markImageBroken(rawImg)}
                          />
                        ) : (
                          <View style={[styles.submittedWellThumb, styles.submittedWellThumbPlaceholder]}>
                            <Ionicons name="image-outline" size={18} color="#9CA3AF" />
                          </View>
                        )}

                        <View style={styles.submittedWellInfo}>
                          <View style={styles.submittedWellMetaRow}>
                            <Text style={styles.submittedWellStudent} numberOfLines={1}>
                              {well.studentId?.name || 'Student'}
                            </Text>
                            <View style={[styles.statusBadgeSmall, { backgroundColor: statusMeta.bg }]}>
                              <Text style={[styles.statusBadgeSmallText, { color: statusMeta.text }]}>
                                {statusMeta.label}
                              </Text>
                            </View>
                          </View>
                          <Text style={styles.submittedWellName} numberOfLines={1}>{getWellName(well)}</Text>
                          <Text style={styles.submittedWellLocation} numberOfLines={1}>{getLocationLabel(well)}</Text>
                          <Text style={styles.submittedWellDate}>
                            Submitted: {well.createdAt ? new Date(well.createdAt).toLocaleDateString('en-IN') : '—'}
                          </Text>
                        </View>
                      </View>

                      {Array.isArray(well.riskIndicators) && well.riskIndicators.length > 0 ? (
                        <View style={styles.riskTagsRow}>
                          {well.riskIndicators.slice(0, 3).map((risk, riskIdx) => (
                            <View key={`${well._id || idx}-${riskIdx}`} style={styles.riskTagSmall}>
                              <Text style={styles.riskTagSmallText}>{RISK_LABELS[risk] || risk}</Text>
                            </View>
                          ))}
                        </View>
                      ) : null}

                      <TouchableOpacity
                        style={styles.readOnlyBtn}
                        onPress={() =>
                          navigation.navigate('Review', {
                            screen: 'WellDetails',
                            params: { wellId: well._id, readOnly: true },
                          })
                        }
                      >
                        <Ionicons name="eye-outline" size={16} color="#2563EB" />
                        <Text style={styles.readOnlyBtnText}>View Details (Read Only)</Text>
                      </TouchableOpacity>
                    </View>
                  )
                })
              )}
            </View>

            {/* ── Next Honorarium Batch ── */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons name="trending-up-outline" size={18} color="#8B5CF6" />
                <Text style={[styles.sectionTitle, { marginLeft: 6 }]}>Next Honorarium Batch</Text>
              </View>
              <View style={styles.progressLabelRow}>
                <Text style={styles.progressLabelLeft}>Approved wells in batch</Text>
                <Text style={styles.progressLabelRight}>{stats.approvedWells % 10}/10</Text>
              </View>
              <View style={styles.progressBarBg}>
                {/* FIXED: use nextBatchBarPct (0–100) not raw count */}
                <View style={[styles.progressBarFillPurple, { width: `${nextBatchBarPct}%` }]} />
              </View>
              <Text style={styles.progressHint}>
                {stats.approvedWells % 10 === 0
                  ? '🎉 Complete! Ready for next batch.'
                  : `Approve ${wellsUntilNextBatch} more well${wellsUntilNextBatch !== 1 ? 's' : ''} to earn next batch`}
              </Text>
              <View style={styles.honorariumRow}>
                <View style={styles.honorariumCard}>
                  <Text style={styles.honorariumLabel}>Total Earned</Text>
                  <Text style={styles.honorariumValue}>₹{stats.totalEarned.toLocaleString('en-IN')}</Text>
                </View>
                <View style={styles.honorariumCard}>
                  <Text style={styles.honorariumLabel}>Batches</Text>
                  <Text style={styles.honorariumValue}>{stats.batchCount}</Text>
                </View>
              </View>
            </View>

            {/* ── Pending Reviews (top 5) ── */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons name="time-outline" size={18} color="#F59E0B" />
                <Text style={[styles.sectionTitle, { marginLeft: 6 }]}>Pending Reviews</Text>
                  <TouchableOpacity style={styles.reviewSmallBtn}
                  onPress={() => navigation.navigate('Review')}
                >
                  <Text style={styles.viewAllText}>View all</Text>
                </TouchableOpacity>
              </View>

              {(!d?.pendingWells || d.pendingWells.length === 0) ? (
                <View style={styles.emptyState}>
                  <Ionicons name="checkmark-circle-outline" size={48} color="#BBF7D0" />
                  <Text style={styles.emptyTitle}>No pending reviews!</Text>
                  <Text style={styles.emptySubtitle}>All caught up 🎉</Text>
                </View>
              ) : (
                d.pendingWells.slice(0, 5).map((well, idx) => (
                  <View key={well._id || idx} style={styles.pendingWellCard}>
                    {well.images?.[0] && !brokenImages[well.images[0]] ? (
                      <Image
                        source={{ uri: getImgUrl(well.images[0]) }}
                        style={styles.pendingWellThumb}
                        resizeMode="cover"
                        onError={() => markImageBroken(well.images[0])}
                      />
                    ) : (
                      <View style={styles.pendingWellIcon}>
                        <Ionicons name="time-outline" size={18} color="#F59E0B" />
                      </View>
                    )}
                    <View style={styles.pendingWellInfo}>
                      <Text style={styles.pendingWellAddress} numberOfLines={1}>
                        {well.address || 'Unknown location'}
                      </Text>
                      <Text style={styles.pendingWellStudent}>
                        {well.studentId?.name || 'Student'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.reviewSmallBtn}
                    onPress={() => navigation.navigate('Review', { screen: 'WellDetails', params: { wellId: well._id } })}
                    >
                      <Text style={styles.reviewSmallBtnText}>Review</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </View>

            {/* ── Student Progress ── */}
            {(d?.studentDetails?.length || 0) > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Ionicons name="bar-chart-outline" size={18} color="#2563EB" />
                  <Text style={[styles.sectionTitle, { marginLeft: 6 }]}>Student Progress</Text>
                </View>
                {d.studentDetails.slice(0, 6).map((student, idx) => {
                  const pct = Math.min(100, ((student.totalWells || 0) / 5) * 100)
                  return (
                    <View key={student.studentId || idx} style={styles.progressRow}>
                      <View style={styles.progressRowTop}>
                        <Text style={styles.progressStudentName}>{student.studentName || 'Student'}</Text>
                        <Text style={styles.progressStudentStats}>
                          {student.totalWells || 0}/5 · {student.approvedWells || 0} approved
                        </Text>
                      </View>
                      <View style={styles.progressBarBg}>
                        <View style={[styles.progressBarFillBlue, { width: `${pct}%` }]} />
                      </View>
                    </View>
                  )
                })}
              </View>
            )}

            {/* ── Overall Analysis ── */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons name="analytics-outline" size={18} color="#2563EB" />
                <Text style={[styles.sectionTitle, { marginLeft: 6 }]}>Overall Analysis</Text>
              </View>

              {/* Status cards row */}
              <View style={styles.analysisCardRow}>
                <View style={[styles.analysisCard, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}>
                  <Ionicons name="checkmark-circle-outline" size={28} color="#10B981" />
                  <Text style={[styles.analysisCardValue, { color: '#065F46' }]}>{stats.approvedWells}</Text>
                  <Text style={[styles.analysisCardLabel, { color: '#065F46' }]}>Approved</Text>
                  <Text style={styles.analysisCardHint}>Ready for admin</Text>
                </View>
                <View style={[styles.analysisCard, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
                  <Ionicons name="time-outline" size={28} color="#F59E0B" />
                  <Text style={[styles.analysisCardValue, { color: '#92400E' }]}>{stats.pendingWells}</Text>
                  <Text style={[styles.analysisCardLabel, { color: '#92400E' }]}>Pending</Text>
                  <Text style={styles.analysisCardHint}>Awaiting review</Text>
                </View>
                <View style={[styles.analysisCard, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}>
                  <Ionicons name="close-circle-outline" size={28} color="#EF4444" />
                  <Text style={[styles.analysisCardValue, { color: '#991B1B' }]}>{stats.rejectedWells}</Text>
                  <Text style={[styles.analysisCardLabel, { color: '#991B1B' }]}>Rejected</Text>
                  <Text style={styles.analysisCardHint}>Need resubmission</Text>
                </View>
              </View>

              {/* Summary stats grid */}
              <View style={styles.summaryGrid}>
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>Total Reviewed</Text>
                  <Text style={styles.summaryValue}>{stats.approvedWells + stats.rejectedWells}</Text>
                </View>
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>Approval Rate</Text>
                  <Text style={[styles.summaryValue, { color: '#10B981' }]}>{stats.approvalRate.toFixed(0)}%</Text>
                </View>
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>Active Students</Text>
                  <Text style={[styles.summaryValue, { color: '#3B82F6' }]}>{stats.totalStudents}</Text>
                </View>
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>Capacity Used</Text>
                  <Text style={[styles.summaryValue, { color: '#8B5CF6' }]}>
                    {stats.capacity > 0 ? Math.round((stats.totalStudents / stats.capacity) * 100) : 0}%
                  </Text>
                </View>
              </View>

              {/* Action button */}
              <TouchableOpacity
                style={styles.fullReviewBtn}
                onPress={() => navigation.navigate('Review')}
              >
                <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
                <Text style={styles.fullReviewBtnText}>View All Wells for Review</Text>
              </TouchableOpacity>
            </View>

            {/* ── Quick Actions ── */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Quick Actions</Text>
              <View style={styles.actionsRow}>

                <TouchableOpacity
                  style={styles.actionCard}
                  onPress={() => navigation.navigate('Review')}
                  activeOpacity={0.75}
                >
                  <View style={[styles.actionIconWrap, { backgroundColor: '#EFF6FF' }]}>
                    <Ionicons name="shield-checkmark-outline" size={26} color="#2563EB" />
                  </View>
                  <Text style={styles.actionLabel}>Review{`\n`}Wells</Text>
                  {stats.pendingWells > 0 && (
                    <View style={styles.actionBadge}>
                      <Text style={styles.actionBadgeText}>{stats.pendingWells}</Text>
                    </View>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionCard}
                  onPress={() => navigation.navigate('OverallAnalysis')}
                  activeOpacity={0.75}
                >
                  <View style={[styles.actionIconWrap, { backgroundColor: '#F5F3FF' }]}>
                    <Ionicons name="analytics-outline" size={26} color="#7C3AED" />
                  </View>
                  <Text style={styles.actionLabel}>Overall{`\n`}Analysis</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionCard}
                  onPress={() => navigation.navigate('Profile')}
                  activeOpacity={0.75}
                >
                  <View style={[styles.actionIconWrap, { backgroundColor: '#F0FDF4' }]}>
                    <Ionicons name="person-circle-outline" size={26} color="#16A34A" />
                  </View>
                  <Text style={styles.actionLabel}>My{`\n`}Profile</Text>
                </TouchableOpacity>

              </View>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
    </>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },

  // Header
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 16, backgroundColor: '#fff',
    borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
  },
  headerTitle: { fontSize: 22, fontWeight: 'bold', color: '#111827' },
  headerSubtitle: { fontSize: 13, color: '#6B7280', marginTop: 2 },
  headerButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  bankDetailsBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  reviewBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#2563EB', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10,
  },
  reviewBtnText: { color: '#fff', fontSize: 13, fontWeight: '600' },

  // Stat Cards
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', padding: 12, gap: 12 },
  statCard: {
    flex: 1, minWidth: '45%', backgroundColor: '#fff', borderRadius: 12,
    padding: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07, shadowRadius: 4, elevation: 3,
  },
  statCardRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  statCardTitle: { fontSize: 12, color: '#6B7280', marginBottom: 4 },
  statCardValue: { fontSize: 24, fontWeight: 'bold', color: '#111827' },
  statIconBg: { width: 44, height: 44, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  statCardSubtitle: { fontSize: 11, color: '#9CA3AF', marginTop: 8 },

  // Sections
  section: {
    marginHorizontal: 16, marginBottom: 16, backgroundColor: '#fff', borderRadius: 16,
    padding: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 3, elevation: 2,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#111827', flex: 1 },
  badge: { backgroundColor: '#DBEAFE', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 2 },
  badgeText: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },
  viewAllBtn: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: '#E5E7EB' },
  viewAllText: { fontSize: 12, fontWeight: '600', color: '#6B7280' },

  // Empty state
  emptyState: { alignItems: 'center', paddingVertical: 28 },
  emptyTitle: { fontSize: 15, fontWeight: '600', color: '#374151', marginTop: 10 },
  emptySubtitle: { fontSize: 13, color: '#9CA3AF', marginTop: 4, textAlign: 'center' },

  // Student cards
  studentCard: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  studentCardComplete: { backgroundColor: '#ECFDF5', borderBottomColor: '#A7F3D0' },
  studentAvatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#DBEAFE', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  studentAvatarComplete: { backgroundColor: '#D1FAE5' },
  studentAvatarText: { fontSize: 16, fontWeight: 'bold', color: '#1D4ED8' },
  studentAvatarTextComplete: { color: '#065F46' },
  studentInfo: { flex: 1 },
  studentTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  studentName: { fontSize: 14, fontWeight: '600', color: '#111827' },
  studentNameComplete: { color: '#065F46', fontWeight: '700' },
  studentEmail: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  studentInstitute: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  studentStatusPill: { borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2 },
  studentStatusText: { fontSize: 10, fontWeight: '700' },
  studentProgressBg: { height: 5, backgroundColor: '#E5E7EB', borderRadius: 3, marginTop: 6, overflow: 'hidden' },
  studentProgressFill: { height: '100%', backgroundColor: '#3B82F6', borderRadius: 3 },
  studentProgressFillComplete: { backgroundColor: '#10B981' },
  studentWellRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 3 },
  studentWellCount: { fontSize: 11, color: '#9CA3AF' },
  studentWellCountComplete: { color: '#065F46', fontWeight: '700' },
  studentApproved: { fontSize: 11, color: '#10B981', fontWeight: '600' },
  viewWellsBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    marginTop: 8, paddingVertical: 6, paddingHorizontal: 12,
    backgroundColor: '#EFF6FF', borderRadius: 8, borderWidth: 1, borderColor: '#BFDBFE',
  },
  viewWellsBtnText: { fontSize: 12, fontWeight: '600', color: '#2563EB' },

  // Submitted wells (read-only)
  submittedWellCard: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
    backgroundColor: '#FFFFFF',
  },
  submittedWellTop: { flexDirection: 'row' },
  submittedWellThumb: { width: 58, height: 58, borderRadius: 10, marginRight: 10 },
  submittedWellThumbPlaceholder: { backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center' },
  submittedWellInfo: { flex: 1 },
  submittedWellMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  submittedWellStudent: { fontSize: 12, fontWeight: '600', color: '#111827', flex: 1, marginRight: 6 },
  submittedWellName: { fontSize: 14, fontWeight: '700', color: '#111827', marginTop: 2 },
  submittedWellLocation: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  submittedWellDate: { fontSize: 11, color: '#9CA3AF', marginTop: 2 },
  statusBadgeSmall: { borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
  statusBadgeSmallText: { fontSize: 10, fontWeight: '700' },
  riskTagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  riskTagSmall: { backgroundColor: '#FEF2F2', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  riskTagSmallText: { fontSize: 10, color: '#991B1B', fontWeight: '600' },
  readOnlyBtn: {
    marginTop: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  readOnlyBtnText: { fontSize: 12, color: '#2563EB', fontWeight: '700' },

  // Progress bars
  progressBarBg: { height: 10, backgroundColor: '#E5E7EB', borderRadius: 5, overflow: 'hidden', marginVertical: 8 },
  progressBarFillPurple: { height: '100%', backgroundColor: '#8B5CF6', borderRadius: 5 },
  progressBarFillBlue: { height: '100%', backgroundColor: '#3B82F6', borderRadius: 5 },
  progressLabelRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 },
  progressLabelLeft: { fontSize: 13, color: '#6B7280' },
  progressLabelRight: { fontSize: 13, fontWeight: '700', color: '#111827' },
  progressHint: { fontSize: 12, color: '#6B7280', marginBottom: 12 },
  honorariumRow: { flexDirection: 'row', gap: 12, marginTop: 4, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#F3F4F6' },
  honorariumCard: { flex: 1 },
  honorariumLabel: { fontSize: 11, color: '#9CA3AF' },
  honorariumValue: { fontSize: 20, fontWeight: 'bold', color: '#111827', marginTop: 2 },

  // Pending wells in dashboard
  pendingWellCard: {
    flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 10,
    backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', marginBottom: 8,
  },
  pendingWellThumb: { width: 44, height: 44, borderRadius: 8, marginRight: 10 },
  pendingWellIcon: { marginRight: 10 },
  pendingWellInfo: { flex: 1 },
  pendingWellAddress: { fontSize: 13, fontWeight: '600', color: '#111827' },
  pendingWellStudent: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  reviewSmallBtn: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8,
    borderWidth: 1, borderColor: '#BFDBFE', backgroundColor: '#EFF6FF',
  },
  reviewSmallBtnText: { fontSize: 12, fontWeight: '600', color: '#2563EB' },

  // Student progress rows
  progressRow: { marginBottom: 14 },
  progressRowTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  progressStudentName: { fontSize: 13, fontWeight: '600', color: '#374151' },
  progressStudentStats: { fontSize: 12, color: '#9CA3AF' },

  // Overall Analysis
  analysisCardRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  analysisCard: {
    flex: 1, alignItems: 'center', padding: 12, borderRadius: 12,
    borderWidth: 1,
  },
  analysisCardValue: { fontSize: 26, fontWeight: 'bold', marginTop: 4 },
  analysisCardLabel: { fontSize: 12, fontWeight: '700', marginTop: 2 },
  analysisCardHint: { fontSize: 10, color: '#9CA3AF', marginTop: 2, textAlign: 'center' },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 0, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#F3F4F6', marginBottom: 14 },
  summaryItem: { width: '50%', paddingVertical: 6, paddingHorizontal: 4 },
  summaryLabel: { fontSize: 11, color: '#9CA3AF' },
  summaryValue: { fontSize: 20, fontWeight: 'bold', color: '#111827', marginTop: 2 },
  fullReviewBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: '#2563EB', borderRadius: 12, paddingVertical: 12,
  },
  fullReviewBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },

  // Quick Actions
  actionsRow: {
    flexDirection: 'row', gap: 10, marginTop: 14,
  },
  actionCard: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#FAFAFA', borderRadius: 14, paddingVertical: 16, paddingHorizontal: 4,
    borderWidth: 1, borderColor: '#EBEBEB',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04, shadowRadius: 3, elevation: 2,
    position: 'relative',
  },
  actionIconWrap: {
    width: 52, height: 52, borderRadius: 14,
    justifyContent: 'center', alignItems: 'center', marginBottom: 10,
  },
  actionLabel: {
    fontSize: 12, fontWeight: '700', color: '#374151',
    textAlign: 'center', lineHeight: 16,
  },
  actionBadge: {
    position: 'absolute', top: 10, right: 10,
    backgroundColor: '#EF4444', borderRadius: 10,
    minWidth: 20, height: 20, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4,
  },
  actionBadgeText: { fontSize: 10, fontWeight: '800', color: '#fff' },
})
