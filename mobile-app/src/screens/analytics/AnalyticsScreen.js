import React, { useState, useCallback, useContext } from 'react'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'
import { dashboardAPI } from '../../config/api'
import { AuthContext } from '../../contexts/AuthContext'

const TIME_RANGES = [
  { value: '7d', label: '7 Days' },
  { value: '30d', label: '30 Days' },
  { value: '90d', label: '3 Months' },
  { value: '1y', label: '1 Year' },
]

const TABS = ['Overview', 'Geographic', 'Performance', 'Financial']

export default function AnalyticsScreen({ navigation }) {
  const { user } = useContext(AuthContext)
  const [analytics, setAnalytics] = useState(null)
  const [geographic, setGeographic] = useState([])
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [timeRange, setTimeRange] = useState('30d')
  const [activeTab, setActiveTab] = useState('Overview')

  useFocusEffect(
    useCallback(() => { loadAnalytics() }, [timeRange])
  )

  const loadAnalytics = async () => {
    try {
      setLoading(true)
      const [analyticsRes, geoRes] = await Promise.allSettled([
        dashboardAPI.getAdminAnalytics({ timeRange }),
        dashboardAPI.getGeographicDistribution({ timeRange }),
      ])
      if (analyticsRes.status === 'fulfilled' && analyticsRes.value.data.success) {
        setAnalytics(analyticsRes.value.data.data?.analytics || analyticsRes.value.data.data)
      }
      if (geoRes.status === 'fulfilled' && geoRes.value.data.success) {
        const gData = geoRes.value.data.data
        setGeographic(gData?.states || gData?.distribution || gData || [])
      }
    } catch (error) {
      console.error('Analytics load error:', error.message)
      Alert.alert('Error', 'Failed to load analytics')
    } finally {
      setLoading(false)
    }
  }

  const onRefresh = async () => {
    setRefreshing(true)
    await loadAnalytics()
    setRefreshing(false)
  }

  const StatCard = ({ label, value, icon, color, sub }) => (
    <View style={[styles.statCard, { borderLeftColor: color, borderLeftWidth: 4 }]}>
      <View style={[styles.statIconBox, { backgroundColor: color + '20' }]}>
        <Ionicons name={icon} size={22} color={color} />
      </View>
      <View style={styles.statCardInfo}>
        <Text style={styles.statCardValue}>{value ?? '—'}</Text>
        <Text style={styles.statCardLabel}>{label}</Text>
        {sub && <Text style={styles.statCardSub}>{sub}</Text>}
      </View>
    </View>
  )

  const renderOverview = () => (
    <View style={styles.tabContent}>
      <View style={styles.statsGrid}>
        <StatCard label="Total Wells" value={analytics?.totalWells} icon="water-outline" color="#3B82F6" />
        <StatCard label="Approved" value={analytics?.approvedWells} icon="checkmark-circle" color="#10B981" />
        <StatCard label="Pending" value={analytics?.pendingWells} icon="time-outline" color="#F59E0B" />
        <StatCard label="Rejected" value={analytics?.rejectedWells} icon="close-circle" color="#EF4444" />
        <StatCard label="Active Mentors" value={analytics?.activeMentors} icon="person-outline" color="#8B5CF6" />
        <StatCard label="Students" value={analytics?.totalStudents} icon="school-outline" color="#06B6D4" />
      </View>

      {analytics?.completionRate != null && (
        <View style={styles.progressCard}>
          <Text style={styles.progressLabel}>National Completion Rate</Text>
          <View style={styles.progressBarBg}>
            <View style={[styles.progressBarFill, { width: `${Math.min(analytics.completionRate, 100)}%` }]} />
          </View>
          <Text style={styles.progressPct}>{analytics.completionRate?.toFixed(1)}%</Text>
        </View>
      )}
    </View>
  )

  const renderGeographic = () => (
    <View style={styles.tabContent}>
      {geographic.length === 0 ? (
        <View style={styles.empty}><Text style={styles.emptyText}>No geographic data available</Text></View>
      ) : (
        <>
          <View style={styles.geoHeader}>
            <Text style={styles.geoHeaderText}>State-wise Well Distribution</Text>
            <Text style={styles.geoHeaderCount}>Total: {geographic.length} States</Text>
          </View>
          {geographic.map((state, idx) => {
            const maxWells = geographic[0]?.wells || geographic[0]?.count || 1
            const wells = state.wells || state.count || 0
            const pct = Math.round((wells / maxWells) * 100)
            return (
              <View key={state.state || state.name || idx} style={styles.geoRow}>
                <Text style={styles.geoRank}>#{idx + 1}</Text>
                <View style={styles.geoInfo}>
                  <View style={styles.geoNameRow}>
                    <Text style={styles.geoName}>{state.state || state.name || '—'}</Text>
                    <Text style={styles.geoCount}>{wells} wells</Text>
                  </View>
                  <View style={styles.geoBar}>
                    <View style={[styles.geoBarFill, { width: `${pct}%` }]} />
                  </View>
                  <Text style={styles.geoPercent}>{pct}% of total</Text>
                </View>
              </View>
            )
          })}
        </>
      )}
    </View>
  )

  const renderPerformance = () => (
    <View style={styles.tabContent}>
      {analytics?.performanceMetrics ? (
        <>
          <View style={styles.metricCard}>
            <Text style={styles.metricTitle}>Average Processing Time</Text>
            <Text style={styles.metricValue}>{analytics.performanceMetrics.avgProcessingTime || '—'} days</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={styles.metricTitle}>Approval Rate</Text>
            <Text style={styles.metricValue}>{analytics.performanceMetrics.approvalRate?.toFixed(1) || '—'}%</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={styles.metricTitle}>Daily Submissions (avg)</Text>
            <Text style={styles.metricValue}>{analytics.performanceMetrics.dailyAvg?.toFixed(1) || '—'}</Text>
          </View>
        </>
      ) : (
        <View style={styles.empty}><Text style={styles.emptyText}>Performance data not available</Text></View>
      )}
    </View>
  )

  const renderFinancial = () => (
    <View style={styles.tabContent}>
      {analytics?.financial || analytics?.honorarium ? (
        <>
          <View style={styles.metricCard}>
            <Text style={styles.metricTitle}>Total Honorarium Paid</Text>
            <Text style={styles.metricValue}>
              ₹{((analytics.financial?.totalPaid || analytics.honorarium?.totalPaid || 0) / 100).toFixed(0)}
            </Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={styles.metricTitle}>Pending Payments</Text>
            <Text style={styles.metricValue}>
              ₹{((analytics.financial?.pendingAmount || analytics.honorarium?.pendingAmount || 0) / 100).toFixed(0)}
            </Text>
          </View>
        </>
      ) : (
        <View style={styles.empty}><Text style={styles.emptyText}>Financial data not available</Text></View>
      )}
    </View>
  )

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Analytics</Text>
        <TouchableOpacity onPress={onRefresh} style={styles.refreshBtn}>
          <Ionicons name="refresh-outline" size={20} color="#3B82F6" />
        </TouchableOpacity>
      </View>

      {/* Time Range */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.timeRow} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
        {TIME_RANGES.map(tr => (
          <TouchableOpacity
            key={tr.value}
            style={[styles.timeChip, timeRange === tr.value && styles.timeChipActive]}
            onPress={() => setTimeRange(tr.value)}
          >
            <Text style={[styles.timeChipText, timeRange === tr.value && styles.timeChipTextActive]}>{tr.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabRow} contentContainerStyle={{ gap: 4, paddingHorizontal: 16 }}>
        {TABS.map(tab => (
          <TouchableOpacity
            key={tab}
            style={[styles.tabChip, activeTab === tab && styles.tabChipActive]}
            onPress={() => setActiveTab(tab)}
          >
            <Text style={[styles.tabChipText, activeTab === tab && styles.tabChipTextActive]}>{tab}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {loading && !analytics ? (
        <ActivityIndicator size="large" color="#3B82F6" style={{ marginTop: 60 }} />
      ) : (
        <ScrollView
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          showsVerticalScrollIndicator={false}
        >
          {activeTab === 'Overview' && renderOverview()}
          {activeTab === 'Geographic' && renderGeographic()}
          {activeTab === 'Performance' && renderPerformance()}
          {activeTab === 'Financial' && renderFinancial()}
          <View style={{ height: 32 }} />
        </ScrollView>
      )}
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
  refreshBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#EFF6FF', justifyContent: 'center', alignItems: 'center' },
  timeRow: { backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#F3F4F6', paddingVertical: 10 },
  timeChip: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, borderWidth: 1, borderColor: '#E5E7EB', backgroundColor: '#F9FAFB' },
  timeChipActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  timeChipText: { fontSize: 12, fontWeight: '600', color: '#6B7280' },
  timeChipTextActive: { color: '#fff' },
  tabRow: { backgroundColor: '#fff', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  tabChip: { paddingHorizontal: 16, paddingVertical: 7, borderRadius: 20, backgroundColor: '#F3F4F6' },
  tabChipActive: { backgroundColor: '#1D4ED8' },
  tabChipText: { fontSize: 13, fontWeight: '600', color: '#6B7280' },
  tabChipTextActive: { color: '#fff' },
  tabContent: { padding: 16 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: {
    width: '48%', flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: '#fff', borderRadius: 12, padding: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 3, elevation: 2,
  },
  statIconBox: { width: 40, height: 40, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  statCardInfo: {},
  statCardValue: { fontSize: 20, fontWeight: '800', color: '#111827' },
  statCardLabel: { fontSize: 11, color: '#6B7280', marginTop: 1 },
  statCardSub: { fontSize: 10, color: '#9CA3AF' },
  progressCard: {
    backgroundColor: '#fff', borderRadius: 12, padding: 16, marginTop: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 3, elevation: 2,
  },
  progressLabel: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 10 },
  progressBarBg: { height: 10, backgroundColor: '#E5E7EB', borderRadius: 5, marginBottom: 6 },
  progressBarFill: { height: '100%', backgroundColor: '#2563EB', borderRadius: 5 },
  progressPct: { fontSize: 14, fontWeight: '700', color: '#2563EB', textAlign: 'right' },
  geoHeader: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 2,
    borderBottomColor: '#E5E7EB',
  },
  geoHeaderText: { fontSize: 15, fontWeight: '700', color: '#111827' },
  geoHeaderCount: { fontSize: 12, fontWeight: '600', color: '#6B7280' },
  geoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  geoRank: { fontSize: 12, fontWeight: '700', color: '#9CA3AF', width: 28 },
  geoInfo: { flex: 1 },
  geoNameRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  geoName: { fontSize: 13, fontWeight: '600', color: '#374151' },
  geoCount: { fontSize: 13, fontWeight: '700', color: '#1D4ED8' },
  geoBar: { height: 6, backgroundColor: '#E5E7EB', borderRadius: 3, marginBottom: 2 },
  geoBarFill: { height: '100%', backgroundColor: '#3B82F6', borderRadius: 3 },
  geoPercent: { fontSize: 10, color: '#6B7280', textAlign: 'right' },
  metricCard: {
    backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 10,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 2,
  },
  metricTitle: { fontSize: 13, color: '#6B7280', marginBottom: 6 },
  metricValue: { fontSize: 26, fontWeight: '800', color: '#1D4ED8' },
  empty: { alignItems: 'center', paddingTop: 60 },
  emptyText: { fontSize: 14, color: '#9CA3AF' },
})
