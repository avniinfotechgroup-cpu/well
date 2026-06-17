import React, { useState, useCallback } from 'react'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'
import { useAuth } from '../../contexts/AuthContext'
import { dashboardAPI } from '../../config/api'

export default function OverallAnalysisScreen({ navigation }) {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  useFocusEffect(
    useCallback(() => { loadData() }, [])
  )

  const loadData = async () => {
    try {
      setLoading(true)
      const res = await dashboardAPI.getMentorDashboard()
      if (res.data.success) {
        const dashboard = res.data?.data?.dashboard || {}
        const wells = dashboard?.wells || {}
        const students = dashboard?.students || {}
        const honorarium = dashboard?.honorarium || {}
        const workload = dashboard?.workload || {}
        setData({
          totalWells: (wells.approved || 0) + (wells.pending || 0) + (wells.rejected || 0),
          approved:   wells.approved  || 0,
          pending:    wells.pending   || 0,
          rejected:   wells.rejected  || 0,
          approvalRate:    workload.approvalRate    || 0,
          totalStudents:   students.total           || 0,
          capacity:        students.capacity        || 10,
          totalEarned:     honorarium.totalEarned   || 0,
          batches:         honorarium.batchCount    || 0,
          // next batch progress: count → percent
          nextBatchCount:  honorarium.nextBatchProgress || 0,
          assignedStudents: dashboard.assignedStudents || [],
          studentDetails:   dashboard.studentDetails   || [],
          pendingWellsList: dashboard.pendingWells      || [],
        })
      }
    } catch (err) {
      console.error('OverallAnalysis error:', err.message)
      Alert.alert('Error', 'Failed to load analysis data')
    } finally {
      setLoading(false)
    }
  }

  const onRefresh = async () => {
    setRefreshing(true)
    await loadData()
    setRefreshing(false)
  }

  if (loading && !data) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.header}>
          <Ionicons name="analytics-outline" size={22} color="#2563EB" />
          <Text style={styles.headerTitle}>Overall Analysis</Text>
        </View>
        <ActivityIndicator size="large" color="#2563EB" style={{ marginTop: 80 }} />
      </SafeAreaView>
    )
  }

  const nextBatchBarPct = Math.min(100, ((data?.nextBatchCount || 0) / 10) * 100)

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="analytics-outline" size={22} color="#2563EB" />
          <Text style={styles.headerTitle}>Overall Analysis</Text>
        </View>
        <TouchableOpacity style={styles.refreshBtn} onPress={onRefresh}>
          <Ionicons name="refresh-outline" size={20} color="#2563EB" />
        </TouchableOpacity>
      </View>

      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Wells Status Cards ── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Wells Overview</Text>
          <View style={styles.statusRow}>
            <View style={[styles.statusCard, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}>
              <Ionicons name="checkmark-circle-outline" size={30} color="#10B981" />
              <Text style={[styles.statusValue, { color: '#065F46' }]}>{data?.approved}</Text>
              <Text style={[styles.statusLabel, { color: '#065F46' }]}>Approved</Text>
              <Text style={styles.statusHint}>Ready for admin</Text>
            </View>
            <View style={[styles.statusCard, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
              <Ionicons name="time-outline" size={30} color="#F59E0B" />
              <Text style={[styles.statusValue, { color: '#92400E' }]}>{data?.pending}</Text>
              <Text style={[styles.statusLabel, { color: '#92400E' }]}>Pending</Text>
              <Text style={styles.statusHint}>Awaiting review</Text>
            </View>
            <View style={[styles.statusCard, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}>
              <Ionicons name="close-circle-outline" size={30} color="#EF4444" />
              <Text style={[styles.statusValue, { color: '#991B1B' }]}>{data?.rejected}</Text>
              <Text style={[styles.statusLabel, { color: '#991B1B' }]}>Rejected</Text>
              <Text style={styles.statusHint}>Need resubmission</Text>
            </View>
          </View>
        </View>

        {/* ── Summary Stats ── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Summary</Text>
          <View style={styles.summaryGrid}>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Total Reviewed</Text>
              <Text style={styles.summaryValue}>{(data?.approved || 0) + (data?.rejected || 0)}</Text>
            </View>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Approval Rate</Text>
              <Text style={[styles.summaryValue, { color: '#10B981' }]}>
                {(data?.approvalRate || 0).toFixed(0)}%
              </Text>
            </View>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Active Students</Text>
              <Text style={[styles.summaryValue, { color: '#3B82F6' }]}>{data?.totalStudents}</Text>
            </View>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Capacity Used</Text>
              <Text style={[styles.summaryValue, { color: '#8B5CF6' }]}>
                {Math.round(((data?.totalStudents || 0) / (data?.capacity || 10)) * 100)}%
              </Text>
            </View>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Total Earned</Text>
              <Text style={[styles.summaryValue, { color: '#2563EB' }]}>
                ₹{(data?.totalEarned || 0).toLocaleString('en-IN')}
              </Text>
            </View>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Batches Done</Text>
              <Text style={[styles.summaryValue, { color: '#F59E0B' }]}>{data?.batches}</Text>
            </View>
          </View>
        </View>

        {/* ── Next Honorarium Batch ── */}
        <View style={styles.section}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Ionicons name="trending-up-outline" size={18} color="#8B5CF6" />
            <Text style={styles.sectionTitle}>Next Honorarium Batch</Text>
          </View>
          <View style={styles.progressLabelRow}>
            <Text style={styles.progressLabelLeft}>Approved in current batch</Text>
            <Text style={styles.progressLabelRight}>{(data?.approved || 0) % 10}/10</Text>
          </View>
          <View style={styles.progressBarBg}>
            <View style={[styles.progressBarFill, { width: `${nextBatchBarPct}%` }]} />
          </View>
          <Text style={styles.progressHint}>
            {(data?.approved || 0) % 10 === 0
              ? '🎉 Complete! Ready for next batch.'
              : `Approve ${10 - ((data?.approved || 0) % 10)} more well(s) to earn next batch`}
          </Text>
        </View>

        {/* ── Student Progress ── */}
        {(data?.studentDetails?.length || 0) > 0 && (
          <View style={styles.section}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Ionicons name="bar-chart-outline" size={18} color="#2563EB" />
              <Text style={styles.sectionTitle}>Student Progress</Text>
            </View>
            {data.studentDetails.map((student, idx) => {
              const pct = Math.min(100, ((student.totalWells || 0) / 5) * 100)
              return (
                <View key={student.studentId || idx} style={styles.progressRow}>
                  <View style={styles.progressRowTop}>
                    <Text style={styles.progressStudentName}>{student.studentName || 'Student'}</Text>
                    <Text style={styles.progressStudentStats}>
                      {student.totalWells || 0}/5 · {student.approvedWells || 0} ✓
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

        {/* ── Pending Reviews Quick List ── */}
        {(data?.pendingWellsList?.length || 0) > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="time-outline" size={18} color="#F59E0B" />
                <Text style={styles.sectionTitle}>Pending Reviews</Text>
              </View>
              <TouchableOpacity
                style={styles.viewAllBtn}
                onPress={() => navigation.navigate('Review')}
              >
                <Text style={styles.viewAllText}>View all</Text>
              </TouchableOpacity>
            </View>
            {data.pendingWellsList.slice(0, 5).map((well, idx) => (
              <View key={well._id || idx} style={styles.pendingCard}>
                <View style={styles.pendingIcon}>
                  <Ionicons name="time-outline" size={18} color="#F59E0B" />
                </View>
                <View style={styles.pendingInfo}>
                  <Text style={styles.pendingAddress} numberOfLines={1}>
                    {well.address || 'Unknown location'}
                  </Text>
                  <Text style={styles.pendingStudent}>{well.studentId?.name || 'Student'}</Text>
                </View>
                <TouchableOpacity
                  style={styles.reviewBtn}
                  onPress={() => navigation.navigate('Review', { screen: 'WellDetails', params: { wellId: well._id } })}
                >
                  <Text style={styles.reviewBtnText}>Review</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {/* ── Action Button ── */}
        <View style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
          <TouchableOpacity
            style={styles.fullReviewBtn}
            onPress={() => navigation.navigate('Review')}
          >
            <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
            <Text style={styles.fullReviewBtnText}>View All Wells for Review</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 14, backgroundColor: '#fff',
    borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
  },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#111827' },
  refreshBtn: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: '#EFF6FF', justifyContent: 'center', alignItems: 'center',
  },
  section: {
    marginHorizontal: 16, marginTop: 16, backgroundColor: '#fff',
    borderRadius: 16, padding: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 3, elevation: 2,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#111827' },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  viewAllBtn: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: '#E5E7EB' },
  viewAllText: { fontSize: 12, fontWeight: '600', color: '#6B7280' },

  // Status cards
  statusRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  statusCard: { flex: 1, alignItems: 'center', padding: 12, borderRadius: 12, borderWidth: 1 },
  statusValue: { fontSize: 26, fontWeight: 'bold', marginTop: 4 },
  statusLabel: { fontSize: 12, fontWeight: '700', marginTop: 2 },
  statusHint: { fontSize: 10, color: '#9CA3AF', marginTop: 2, textAlign: 'center' },

  // Summary grid
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  summaryItem: { width: '50%', paddingVertical: 8, paddingHorizontal: 4 },
  summaryLabel: { fontSize: 11, color: '#9CA3AF' },
  summaryValue: { fontSize: 22, fontWeight: 'bold', color: '#111827', marginTop: 2 },

  // Progress bars
  progressBarBg: { height: 10, backgroundColor: '#E5E7EB', borderRadius: 5, overflow: 'hidden', marginVertical: 8 },
  progressBarFill: { height: '100%', backgroundColor: '#8B5CF6', borderRadius: 5 },
  progressBarFillBlue: { height: '100%', backgroundColor: '#3B82F6', borderRadius: 5 },
  progressLabelRow: { flexDirection: 'row', justifyContent: 'space-between' },
  progressLabelLeft: { fontSize: 13, color: '#6B7280' },
  progressLabelRight: { fontSize: 13, fontWeight: '700', color: '#111827' },
  progressHint: { fontSize: 12, color: '#6B7280' },

  // Student progress
  progressRow: { marginBottom: 14 },
  progressRowTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  progressStudentName: { fontSize: 13, fontWeight: '600', color: '#374151' },
  progressStudentStats: { fontSize: 12, color: '#9CA3AF' },

  // Pending cards
  pendingCard: {
    flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 10,
    backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', marginBottom: 8,
  },
  pendingIcon: { marginRight: 10 },
  pendingInfo: { flex: 1 },
  pendingAddress: { fontSize: 13, fontWeight: '600', color: '#111827' },
  pendingStudent: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  reviewBtn: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8,
    borderWidth: 1, borderColor: '#BFDBFE', backgroundColor: '#EFF6FF',
  },
  reviewBtnText: { fontSize: 12, fontWeight: '600', color: '#2563EB' },

  // Bottom action
  fullReviewBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: '#2563EB', borderRadius: 12, paddingVertical: 14,
  },
  fullReviewBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
})
