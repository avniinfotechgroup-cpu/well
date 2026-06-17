import React, { useState, useCallback } from 'react'
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  Alert,
  ActivityIndicator,
  TextInput,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'
import { honorariumAPI, adminAPI } from '../../config/api'
import { useAuth } from '../../contexts/AuthContext'

const STATUS_COLORS = {
  pending: { bg: '#FFFBEB', text: '#92400E', badge: '#F59E0B' },
  processed: { bg: '#ECFDF5', text: '#065F46', badge: '#10B981' },
  paid: { bg: '#EFF6FF', text: '#1D4ED8', badge: '#3B82F6' },
  no_earnings: { bg: '#F9FAFB', text: '#4B5563', badge: '#9CA3AF' },
}

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'no_earnings', label: 'No earnings yet' },
  { id: 'earning_started', label: 'Earning started' },
  { id: 'pending', label: 'Pending payment' },
]

const paymentStatusFor = (row = {}) => {
  const earned = Number(row.totalHonorariumEarned || 0)
  if (earned <= 0) return { key: 'no_earnings', label: 'No earnings yet', tone: STATUS_COLORS.no_earnings }
  return { key: 'pending', label: 'Pending payment', tone: STATUS_COLORS.pending }
}

const formatCurrency = (amount) => {
  const normalized = Number(amount)
  if (!Number.isFinite(normalized)) return '\u20B90'
  return `\u20B9${normalized.toLocaleString('en-IN')}`
}

function SummaryCard({ icon, bg, color, value, label }) {
  return (
    <View style={[styles.summaryCard, { backgroundColor: bg }]}>
      <Ionicons name={icon} size={22} color={color} />
      <Text style={styles.summaryValue}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  )
}

function RoleToggle({ active, title, subtitle, amount, icon, onPress }) {
  return (
    <TouchableOpacity
      activeOpacity={0.86}
      onPress={onPress}
      style={[styles.roleCard, active && styles.roleCardActive]}
    >
      <View style={[styles.roleIcon, active && styles.roleIconActive]}>
        <Ionicons name={icon} size={20} color={active ? '#2563EB' : '#4B5563'} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.roleTitle}>{title}</Text>
        <Text style={styles.roleSubtitle}>{subtitle}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={styles.roleAmountLabel}>Allocated</Text>
        <Text style={styles.roleAmount}>{formatCurrency(amount)}</Text>
      </View>
    </TouchableOpacity>
  )
}

export default function HonorariumScreen({ navigation }) {
  const { user } = useAuth()
  const [summary, setSummary] = useState(null)
  const [records, setRecords] = useState([])
  const [students, setStudents] = useState([])
  const [mentors, setMentors] = useState([])
  const [activeRole, setActiveRole] = useState('student')
  const [paymentFilter, setPaymentFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const isAdmin = ['admin', 'superadmin'].includes(user?.role)

  useFocusEffect(
    useCallback(() => { loadData() }, [])
  )

  const loadData = async () => {
    try {
      setLoading(true)
      if (isAdmin) {
        const [statsRes, studentsRes, mentorsRes] = await Promise.allSettled([
          honorariumAPI.getSystemStats(),
          adminAPI.getStudents(),
          adminAPI.getMentors(),
        ])

        if (statsRes.status === 'fulfilled' && statsRes.value.data.success) {
          const d = statsRes.value.data.data?.stats || statsRes.value.data.data || {}
          setSummary({
            totalPaid: d.total?.amount || 0,
            pendingAmount: d.total?.pending || 0,
            totalMentors: d.mentors?.transactions || 0,
          })
          setRecords(d.recentTransactions || [])
        }
        if (studentsRes.status === 'fulfilled') {
          setStudents(studentsRes.value.data?.data?.users || [])
        }
        if (mentorsRes.status === 'fulfilled') {
          setMentors(mentorsRes.value.data?.data?.users || [])
        }
      } else {
        const res = await honorariumAPI.getUserSummary(user._id)
        if (res.data.success) {
          const d = res.data.data
          setSummary(d?.summary || d)
          setRecords(d?.records || d?.honorariums || [])
        }
      }
    } catch (error) {
      console.error('Honorarium load error:', error.message)
      Alert.alert('Error', 'Failed to load honorarium data')
    } finally {
      setLoading(false)
    }
  }

  const onRefresh = async () => {
    setRefreshing(true)
    await loadData()
    setRefreshing(false)
  }

  const handleProcessPending = async () => {
    Alert.alert(
      'Process Pending Payments',
      'This marks every pending honorarium record as processed. Use it only when the payment batch has actually been processed by admin.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Process',
          onPress: async () => {
            try {
              await honorariumAPI.processPending()
              Alert.alert('Done', 'Pending records have been marked as processed')
              loadData()
            } catch (error) {
              Alert.alert('Error', 'Failed to process pending records')
            }
          },
        },
      ]
    )
  }

  const activeRows = activeRole === 'student' ? students : mentors
  const roleAmount = activeRows.reduce((sum, row) => sum + Number(row.totalHonorariumEarned || 0), 0)
  const earningCount = activeRows.filter(row => Number(row.totalHonorariumEarned || 0) > 0).length

  const filteredRows = activeRows.filter((row) => {
    const q = search.trim().toLowerCase()
    const earned = Number(row.totalHonorariumEarned || 0)
    const status = paymentStatusFor(row)
    const matchesSearch = !q || (
      String(row.name || '').toLowerCase().includes(q) ||
      String(row.email || '').toLowerCase().includes(q) ||
      String(row.institutionName || row.institutionId || '').toLowerCase().includes(q)
    )
    const matchesFilter =
      paymentFilter === 'all' ||
      (paymentFilter === 'no_earnings' && earned <= 0) ||
      (paymentFilter === 'earning_started' && earned > 0) ||
      (paymentFilter === 'pending' && status.key === 'pending')
    return matchesSearch && matchesFilter
  })

  const renderPaymentRow = (row, idx) => {
    const earned = Number(row.totalHonorariumEarned || 0)
    const approved = Number(row.approvedWellsCount || 0)
    const batches = Number(row.honorariumBatchesCount || 0)
    const status = paymentStatusFor(row)
    const nextBatch = approved % 10
    const progressPct = Math.min(100, (nextBatch / 10) * 100)

    return (
      <View key={row._id || idx} style={styles.paymentCard}>
        <View style={styles.paymentTopRow}>
          <View style={[styles.statusBadge, { backgroundColor: status.tone.bg }]}>
            <Text style={[styles.statusText, { color: status.tone.text }]}>{status.label}</Text>
          </View>
          <Text style={styles.paymentAmount}>{earned > 0 ? formatCurrency(earned) : '-'}</Text>
        </View>

        <Text style={styles.paymentName}>{row.name || 'User'}</Text>
        <Text style={styles.paymentEmail}>{row.email || ''}</Text>
        <Text style={styles.paymentInstitution}>
          {row.institutionName || String(row.institutionId || '').replace(/^AICTE-/i, '') || 'Institution not set'}
        </Text>

        <View style={styles.paymentMetaRow}>
          <View style={styles.metricPill}>
            <Text style={styles.metricLabel}>{activeRole === 'student' ? 'Wells approved' : 'Batches'}</Text>
            <Text style={styles.metricValue}>{activeRole === 'student' ? approved : batches}</Text>
          </View>
          {activeRole === 'mentor' ? (
            <View style={styles.metricPill}>
              <Text style={styles.metricLabel}>Next batch</Text>
              <Text style={styles.metricValue}>{nextBatch}/10</Text>
            </View>
          ) : null}
        </View>

        {activeRole === 'mentor' ? (
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
          </View>
        ) : null}
      </View>
    )
  }

  const renderRecord = (item, idx) => {
    const statusStyle = STATUS_COLORS[item.status] || STATUS_COLORS.pending
    return (
      <View key={item._id || idx} style={styles.record}>
        <View style={styles.recordLeft}>
          <View style={[styles.statusDot, { backgroundColor: statusStyle.badge }]} />
          <View>
            <Text style={styles.recordName}>{item.userId?.name || item.mentorName || item.studentName || 'User'}</Text>
            <Text style={styles.recordSub}>
              {item.wellsCount || item.wellCount || 0} wells - {new Date(item.createdAt || item.date).toLocaleDateString('en-IN')}
            </Text>
          </View>
        </View>
        <View style={styles.recordRight}>
          <Text style={styles.recordAmount}>{formatCurrency(item.amount || item.totalAmount)}</Text>
          <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg }]}>
            <Text style={[styles.statusText, { color: statusStyle.text }]}>{item.status}</Text>
          </View>
        </View>
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Honorarium</Text>
          <Text style={styles.headerSubtitle}>{isAdmin ? 'Student and mentor payment overview' : 'Your payment history'}</Text>
        </View>
        {isAdmin && (
          <TouchableOpacity style={styles.processBtn} onPress={handleProcessPending}>
            <Ionicons name="play-circle-outline" size={18} color="#fff" />
            <Text style={styles.processBtnText}>Process</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading && !summary ? (
        <ActivityIndicator size="large" color="#3B82F6" style={{ marginTop: 60 }} />
      ) : (
        <ScrollView
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          showsVerticalScrollIndicator={false}
        >
          {isAdmin ? (
            <>
              <View style={styles.roleToggleWrap}>
                <RoleToggle
                  active={activeRole === 'student'}
                  title="Students"
                  subtitle={`${students.length} accounts`}
                  amount={students.reduce((sum, row) => sum + Number(row.totalHonorariumEarned || 0), 0)}
                  icon="school-outline"
                  onPress={() => { setActiveRole('student'); setPaymentFilter('all') }}
                />
                <RoleToggle
                  active={activeRole === 'mentor'}
                  title="Mentors"
                  subtitle={`${mentors.length} accounts`}
                  amount={mentors.reduce((sum, row) => sum + Number(row.totalHonorariumEarned || 0), 0)}
                  icon="person-circle-outline"
                  onPress={() => { setActiveRole('mentor'); setPaymentFilter('all') }}
                />
              </View>

              <View style={styles.summaryGrid}>
                <SummaryCard icon="cash-outline" bg="#ECFDF5" color="#16A34A" value={formatCurrency(roleAmount)} label="Total Allocated" />
                <SummaryCard icon="time-outline" bg="#FFFBEB" color="#F59E0B" value={formatCurrency(roleAmount)} label="Pending" />
                <SummaryCard icon="checkmark-circle-outline" bg="#EFF6FF" color="#2563EB" value={formatCurrency(0)} label="Processed" />
                <SummaryCard icon="people-outline" bg="#F5F3FF" color="#7C3AED" value={earningCount} label={`${activeRole === 'student' ? 'Students' : 'Mentors'} earning`} />
              </View>

              <View style={styles.adminPanel}>
                <Text style={styles.sectionTitle}>{activeRole === 'student' ? 'Student Payment Status' : 'Mentor Payment Status'}</Text>
                <Text style={styles.panelSubtitle}>
                  {activeRole === 'student' ? 'Approved well honorarium and payment readiness' : 'Batch honorarium for mentor approvals'}
                </Text>

                <View style={styles.searchBox}>
                  <Ionicons name="search-outline" size={18} color="#9CA3AF" />
                  <TextInput
                    value={search}
                    onChangeText={setSearch}
                    placeholder="Search by name, email..."
                    placeholderTextColor="#9CA3AF"
                    style={styles.searchInput}
                  />
                </View>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                  {FILTERS.map((filter) => (
                    <TouchableOpacity
                      key={filter.id}
                      style={[styles.filterChip, paymentFilter === filter.id && styles.filterChipActive]}
                      onPress={() => setPaymentFilter(filter.id)}
                    >
                      <Text style={[styles.filterText, paymentFilter === filter.id && styles.filterTextActive]}>{filter.label}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                {filteredRows.length === 0 ? (
                  <View style={styles.empty}>
                    <Ionicons name="receipt-outline" size={48} color="#D1D5DB" />
                    <Text style={styles.emptyText}>No records found</Text>
                  </View>
                ) : (
                  filteredRows.map(renderPaymentRow)
                )}
              </View>
            </>
          ) : (
            <>
              <View style={styles.summaryGrid}>
                <SummaryCard icon="cash-outline" bg="#EFF6FF" color="#2563EB" value={formatCurrency(summary?.totalEarned)} label="Total Earned" />
                <SummaryCard icon="time-outline" bg="#FFFBEB" color="#F59E0B" value={formatCurrency(summary?.pendingAmount)} label="Pending" />
                <SummaryCard icon="water-outline" bg="#F0FDF4" color="#16A34A" value={summary?.approvedWells || summary?.totalWells || 0} label="Approved Wells" />
              </View>

              {summary?.ratePerWell ? (
                <View style={styles.rateCard}>
                  <Ionicons name="information-circle-outline" size={16} color="#2563EB" />
                  <Text style={styles.rateText}>Rate: {formatCurrency(summary.ratePerWell)} per approved well</Text>
                </View>
              ) : null}

              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Payment History</Text>
                  {isAdmin && (
                    <TouchableOpacity onPress={() => navigation.navigate('HonorariumReports')}>
                      <Text style={styles.seeAll}>Reports</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {records.length === 0 ? (
                  <View style={styles.empty}>
                    <Ionicons name="receipt-outline" size={48} color="#D1D5DB" />
                    <Text style={styles.emptyText}>No payment records yet</Text>
                  </View>
                ) : (
                  records.map(renderRecord)
                )}
              </View>
            </>
          )}
          <View style={{ height: 32 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#111827' },
  headerSubtitle: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  processBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#16A34A',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  processBtnText: { fontSize: 13, fontWeight: '700', color: '#fff' },
  roleToggleWrap: { gap: 10, paddingHorizontal: 16, paddingTop: 16 },
  roleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 14,
  },
  roleCardActive: { borderColor: '#3B82F6', backgroundColor: '#EFF6FF' },
  roleIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center' },
  roleIconActive: { backgroundColor: '#fff' },
  roleTitle: { fontSize: 15, fontWeight: '800', color: '#111827' },
  roleSubtitle: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  roleAmountLabel: { fontSize: 11, color: '#6B7280', fontWeight: '700' },
  roleAmount: { fontSize: 16, color: '#111827', fontWeight: '900', marginTop: 2 },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 16 },
  summaryCard: { width: '48%', borderRadius: 16, padding: 14, minHeight: 104, gap: 5 },
  summaryValue: { fontSize: 19, fontWeight: '900', color: '#111827' },
  summaryLabel: { fontSize: 11, color: '#6B7280' },
  adminPanel: { marginHorizontal: 16, backgroundColor: '#fff', borderRadius: 18, padding: 14, borderWidth: 1, borderColor: '#E5E7EB' },
  panelSubtitle: { fontSize: 12, color: '#6B7280', marginTop: 3, marginBottom: 12 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 12,
  },
  searchInput: { flex: 1, fontSize: 14, color: '#111827' },
  filterRow: { gap: 8, paddingBottom: 12 },
  filterChip: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8, backgroundColor: '#fff' },
  filterChipActive: { borderColor: '#2563EB', backgroundColor: '#EFF6FF' },
  filterText: { fontSize: 12, color: '#4B5563', fontWeight: '700' },
  filterTextActive: { color: '#1D4ED8' },
  paymentCard: { borderWidth: 1, borderColor: '#F3F4F6', borderRadius: 14, padding: 13, marginBottom: 10, backgroundColor: '#fff' },
  paymentTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  paymentAmount: { fontSize: 17, fontWeight: '900', color: '#15803D' },
  paymentName: { fontSize: 15, fontWeight: '800', color: '#111827' },
  paymentEmail: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  paymentInstitution: { fontSize: 12, color: '#374151', marginTop: 6 },
  paymentMetaRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  metricPill: { flex: 1, backgroundColor: '#F9FAFB', borderRadius: 12, padding: 10 },
  metricLabel: { fontSize: 10, color: '#6B7280', fontWeight: '700' },
  metricValue: { fontSize: 15, color: '#111827', fontWeight: '900', marginTop: 2 },
  progressTrack: { marginTop: 10, height: 7, borderRadius: 999, backgroundColor: '#F3F4F6', overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#8B5CF6', borderRadius: 999 },
  rateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
  rateText: { fontSize: 13, color: '#1D4ED8' },
  section: { paddingHorizontal: 16 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#111827' },
  seeAll: { fontSize: 13, color: '#2563EB', fontWeight: '600' },
  record: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  recordLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  recordName: { fontSize: 13, fontWeight: '600', color: '#111827' },
  recordSub: { fontSize: 11, color: '#9CA3AF', marginTop: 2 },
  recordRight: { alignItems: 'flex-end', gap: 4 },
  recordAmount: { fontSize: 15, fontWeight: '800', color: '#1D4ED8' },
  statusBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  statusText: { fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
  empty: { alignItems: 'center', paddingVertical: 32 },
  emptyText: { fontSize: 14, color: '#9CA3AF', marginTop: 8 },
})
