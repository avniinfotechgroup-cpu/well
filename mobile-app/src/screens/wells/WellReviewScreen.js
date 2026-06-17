import React, { useState, useCallback } from 'react'
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  RefreshControl, Alert, TextInput, ActivityIndicator, Image,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'
import { wellsAPI } from '../../config/api'
import { resolveMediaUrl } from '../../utils/mediaUrl'

const getImgUrl = resolveMediaUrl

const getWellName = (well) => {
  if (well?.wellName?.trim()) return well.wellName.trim()
  if (well?.fieldName?.trim()) return well.fieldName.trim()
  if (well?.wellType) return `${String(well.wellType).replace(/_/g, ' ')} well`
  return `Well #${well?._id?.slice(-6)?.toUpperCase() || 'N/A'}`
}

const FILTER_TABS = [
  { value: 'pending', label: 'Pending', icon: 'time', color: '#F59E0B' },
  { value: 'approved', label: 'Approved', icon: 'checkmark-circle', color: '#10B981' },
  { value: 'rejected', label: 'Rejected', icon: 'close-circle', color: '#EF4444' },
  { value: 'all', label: 'All', icon: 'list', color: '#6B7280' },
]

export default function WellReviewScreen({ navigation }) {
  const [wells, setWells] = useState([])
  const [filter, setFilter] = useState('pending')
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [submitting, setSubmitting] = useState({})
  const [quickRemarks, setQuickRemarks] = useState({})
  const [brokenImages, setBrokenImages] = useState({})

  useFocusEffect(
    useCallback(() => {
      loadWells()
    }, [filter])
  )

  const loadWells = async () => {
    try {
      setLoading(true)
      const params = filter !== 'all' ? { status: filter } : {}
      const response = await wellsAPI.getWells(params)
      if (response.data.success) {
        const payload = response.data.data
        setWells(payload?.wells || payload || [])
      }
    } catch (error) {
      console.error('Well review load error:', error.message)
      Alert.alert('Error', 'Failed to load wells')
    } finally {
      setLoading(false)
    }
  }

  const onRefresh = async () => {
    setRefreshing(true)
    await loadWells()
    setRefreshing(false)
  }

  const markImageBroken = (rawPath) => {
    if (!rawPath) return
    setBrokenImages((prev) => ({ ...prev, [rawPath]: true }))
  }

  const handleApprove = async (wellId) => {
    setSubmitting(prev => ({ ...prev, [wellId]: 'approving' }))
    try {
      await wellsAPI.approveWell(wellId, quickRemarks[wellId] || '')
      setWells(prev => prev.filter(w => w._id !== wellId))
      Alert.alert('✅ Approved', 'Well has been approved successfully')
    } catch (error) {
      Alert.alert('Error', 'Failed to approve well')
    } finally {
      setSubmitting(prev => { const s = { ...prev }; delete s[wellId]; return s })
    }
  }

  const handleReject = async (wellId) => {
    if (!quickRemarks[wellId]?.trim()) {
      Alert.alert('Required', 'Please enter a rejection reason first')
      return
    }
    setSubmitting(prev => ({ ...prev, [wellId]: 'rejecting' }))
    try {
      await wellsAPI.rejectWell(wellId, quickRemarks[wellId])
      setWells(prev => prev.filter(w => w._id !== wellId))
      Alert.alert('Rejected', 'Well has been rejected')
    } catch (error) {
      Alert.alert('Error', 'Failed to reject well')
    } finally {
      setSubmitting(prev => { const s = { ...prev }; delete s[wellId]; return s })
    }
  }

  const renderWell = ({ item }) => {
    const isPending = item.mentorApprovalStatus === 'pending'
    const isSubmitting = submitting[item._id]

    return (
      <View style={styles.wellCard}>
        {/* Top row */}
        <View style={styles.wellTopRow}>
          {item.images?.[0] && !brokenImages[item.images[0]] ? (
            <Image
              source={{ uri: getImgUrl(item.images[0]) }}
              style={styles.wellThumb}
              onError={() => markImageBroken(item.images[0])}
            />
          ) : (
            <View style={[styles.wellThumb, styles.wellThumbPlaceholder]}>
              <Ionicons name="location-outline" size={24} color="#9CA3AF" />
            </View>
          )}
          <View style={styles.wellInfo}>
            <View style={styles.wellTitleRow}>
              <Text style={styles.wellId}>{getWellName(item)}</Text>
              <View style={[styles.statusBadge, {
                backgroundColor:
                  item.mentorApprovalStatus === 'approved' ? '#ECFDF5' :
                  item.mentorApprovalStatus === 'rejected' ? '#FEF2F2' : '#FFFBEB',
              }]}>
                <Text style={[styles.statusText, {
                  color:
                    item.mentorApprovalStatus === 'approved' ? '#065F46' :
                    item.mentorApprovalStatus === 'rejected' ? '#991B1B' : '#92400E',
                }]}>
                  {item.mentorApprovalStatus || 'pending'}
                </Text>
              </View>
            </View>
            <Text style={styles.wellSubId}>ID: #{item._id?.slice(-6).toUpperCase()}</Text>
            <Text style={styles.wellLocation} numberOfLines={1}>
              <Ionicons name="location-outline" size={12} color="#9CA3AF" />{' '}
              {item.address || item.district || 'Unknown location'}
            </Text>
            <Text style={styles.wellMeta}>Type: {item.wellType?.replace(/_/g, ' ') || '—'}</Text>
            {!!item.riskIndicators?.length && (
              <Text style={styles.wellMeta} numberOfLines={1}>Risk: {item.riskIndicators.join(', ')}</Text>
            )}
            {item.studentId?.name && (
              <Text style={styles.wellMeta}>Student: {item.studentId.name}</Text>
            )}
            <Text style={styles.wellDate}>
              {item.createdAt ? new Date(item.createdAt).toLocaleDateString('en-IN') : '—'}
            </Text>
          </View>
        </View>

        {/* View button */}
        <TouchableOpacity
          style={styles.viewBtn}
          onPress={() => navigation.navigate('WellDetails', { wellId: item._id })}
        >
          <Ionicons name="eye-outline" size={16} color="#3B82F6" />
          <Text style={styles.viewBtnText}>View Details</Text>
        </TouchableOpacity>

        {/* Quick Review section for pending wells */}
        {isPending && (
          <View style={styles.reviewSection}>
            <TextInput
              style={styles.remarksInput}
              placeholder="Remarks (required for rejection)..."
              placeholderTextColor="#9CA3AF"
              value={quickRemarks[item._id] || ''}
              onChangeText={(text) => setQuickRemarks(prev => ({ ...prev, [item._id]: text }))}
              multiline
            />
            <View style={styles.reviewActions}>
              <TouchableOpacity
                style={[styles.rejectBtn, isSubmitting && styles.btnDisabled]}
                onPress={() => handleReject(item._id)}
                disabled={!!isSubmitting}
              >
                {isSubmitting === 'rejecting' ? (
                  <ActivityIndicator size="small" color="#EF4444" />
                ) : (
                  <>
                    <Ionicons name="close-circle-outline" size={16} color="#EF4444" />
                    <Text style={styles.rejectBtnText}>Reject</Text>
                  </>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.approveBtn, isSubmitting && styles.btnDisabled]}
                onPress={() => handleApprove(item._id)}
                disabled={!!isSubmitting}
              >
                {isSubmitting === 'approving' ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle-outline" size={16} color="#fff" />
                    <Text style={styles.approveBtnText}>Approve</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Well Review</Text>
        <TouchableOpacity style={styles.refreshBtn} onPress={onRefresh}>
          <Ionicons name="refresh-outline" size={20} color="#3B82F6" />
        </TouchableOpacity>
      </View>

      {/* Filter Tabs */}
      <View style={styles.filterRow}>
        {FILTER_TABS.map((tab) => (
          <TouchableOpacity
            key={tab.value}
            style={[styles.filterTab, filter === tab.value && styles.filterTabActive]}
            onPress={() => setFilter(tab.value)}
          >
            <Ionicons
              name={tab.icon}
              size={14}
              color={filter === tab.value ? '#fff' : tab.color}
            />
            <Text style={[styles.filterTabText, filter === tab.value && styles.filterTabTextActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading && wells.length === 0 ? (
        <ActivityIndicator size="large" color="#3B82F6" style={{ marginTop: 60 }} />
      ) : (
        <FlatList
          data={wells}
          renderItem={renderWell}
          keyExtractor={(item) => item._id}
          contentContainerStyle={styles.listContainer}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons name="checkmark-circle-outline" size={64} color="#D1D5DB" />
              <Text style={styles.emptyTitle}>No {filter} wells</Text>
              <Text style={styles.emptySubtitle}>
                {filter === 'pending' ? 'All caught up! No wells pending review.' : `No ${filter} wells found.`}
              </Text>
            </View>
          }
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 14, backgroundColor: '#fff',
    borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
  },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#111827' },
  refreshBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#EFF6FF', justifyContent: 'center', alignItems: 'center' },
  filterRow: { flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 10, gap: 8, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  filterTab: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, backgroundColor: '#F3F4F6' },
  filterTabActive: { backgroundColor: '#2563EB' },
  filterTabText: { fontSize: 12, fontWeight: '600', color: '#6B7280' },
  filterTabTextActive: { color: '#fff' },
  listContainer: { padding: 16 },
  wellCard: {
    backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 4, elevation: 3,
  },
  wellTopRow: { flexDirection: 'row', gap: 12 },
  wellThumb: { width: 72, height: 72, borderRadius: 10, resizeMode: 'cover' },
  wellThumbPlaceholder: { backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center' },
  wellInfo: { flex: 1 },
  wellTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  wellId: { fontSize: 14, fontWeight: '700', color: '#111827' },
  wellSubId: { fontSize: 11, color: '#9CA3AF', marginBottom: 2 },
  statusBadge: { borderRadius: 20, paddingHorizontal: 8, paddingVertical: 2 },
  statusText: { fontSize: 11, fontWeight: '600', textTransform: 'capitalize' },
  wellLocation: { fontSize: 12, color: '#6B7280', marginBottom: 3 },
  wellMeta: { fontSize: 12, color: '#6B7280', marginBottom: 1 },
  wellDate: { fontSize: 11, color: '#9CA3AF', marginTop: 2 },
  viewBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4,
    marginTop: 10, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
  },
  viewBtnText: { fontSize: 13, fontWeight: '600', color: '#3B82F6' },
  reviewSection: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#F3F4F6' },
  remarksInput: {
    borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 8, padding: 10,
    fontSize: 13, color: '#111827', minHeight: 40, marginBottom: 10,
  },
  reviewActions: { flexDirection: 'row', gap: 10 },
  rejectBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    borderWidth: 1, borderColor: '#FCA5A5', borderRadius: 8, paddingVertical: 9,
    backgroundColor: '#FEF2F2',
  },
  rejectBtnText: { fontSize: 13, fontWeight: '600', color: '#EF4444' },
  approveBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: '#16A34A', borderRadius: 8, paddingVertical: 9,
  },
  approveBtnText: { fontSize: 13, fontWeight: '600', color: '#fff' },
  btnDisabled: { opacity: 0.6 },
  emptyState: { alignItems: 'center', paddingTop: 80 },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: '#374151', marginTop: 12 },
  emptySubtitle: { fontSize: 13, color: '#9CA3AF', marginTop: 4, textAlign: 'center', paddingHorizontal: 32 },
})
