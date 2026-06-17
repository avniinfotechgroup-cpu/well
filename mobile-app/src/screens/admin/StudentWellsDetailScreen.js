import React, { useState, useEffect } from 'react'
import {
  View, Text, ScrollView, StyleSheet, ActivityIndicator,
  TouchableOpacity, Image, RefreshControl, Alert
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { adminAPI, wellsAPI } from '../../config/api'
import { resolveMediaUrl } from '../../utils/mediaUrl'

const getImgUrl = resolveMediaUrl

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

export default function StudentWellsDetailScreen({ route, navigation }) {
  const { studentId, studentName } = route.params || {}
  
  const [student, setStudent] = useState(null)
  const [wells, setWells] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    if (studentId) {
      loadStudentWells()
    }
  }, [studentId])

  const loadStudentWells = async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      console.log('🔍 Loading wells for student:', studentId)
      
      // Fetch all wells in batches
      let allWells = []
      let page = 1
      let hasMore = true
      
      while (hasMore && page <= 100) {
        const wellsRes = await wellsAPI.getWells({ limit: 100, page })
        const pageWells = wellsRes.data?.data?.data || wellsRes.data?.data || []
        allWells = [...allWells, ...pageWells]
        
        const pagination = wellsRes.data?.data?.pagination || wellsRes.data?.pagination
        hasMore = pagination && pagination.page < pagination.pages
        page++
        
        if (!hasMore) break
      }
      
      console.log(`✅ Total wells fetched: ${allWells.length}`)
      
      // Filter by studentId
      const studentWells = allWells.filter(well => {
        const wellStudentId = well.studentId?._id || well.studentId
        return String(wellStudentId) === String(studentId)
      })
      
      console.log(`✅ Filtered wells for student ${studentId}:`, studentWells.length)
      setWells(studentWells)

      // Get student info
      if (studentWells.length > 0 && studentWells[0].studentId) {
        setStudent(studentWells[0].studentId)
      } else {
        // Fetch from admin API
        try {
          const studentRes = await adminAPI.getStudents()
          const allStudents = studentRes.data?.data?.users || []
          const foundStudent = allStudents.find(s => String(s._id) === String(studentId))
          if (foundStudent) {
            setStudent(foundStudent)
          }
        } catch (err) {
          console.error('❌ Failed to fetch student info:', err)
        }
      }
    } catch (error) {
      console.error('❌ Error loading student wells:', error)
      Alert.alert('Error', 'Failed to load student wells: ' + (error.response?.data?.message || error.message))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  const getStatusConfig = (status) => {
    switch (status) {
      case 'approved':
        return { icon: 'checkmark-circle', color: '#059669', bg: '#ECFDF5', label: 'Approved' }
      case 'rejected':
        return { icon: 'close-circle', color: '#DC2626', bg: '#FEF2F2', label: 'Rejected' }
      default:
        return { icon: 'time', color: '#D97706', bg: '#FFFBEB', label: 'Pending' }
    }
  }

  const approvedCount = wells.filter(w => w.mentorApprovalStatus === 'approved').length
  const pendingCount = wells.filter(w => w.mentorApprovalStatus === 'pending').length
  const rejectedCount = wells.filter(w => w.mentorApprovalStatus === 'rejected').length

  const renderWellCard = (well, idx) => {
    const status = getStatusConfig(well.mentorApprovalStatus || 'pending')
    
    return (
      <TouchableOpacity
        key={well._id}
        style={[styles.wellCard, { borderColor: status.color }]}
        onPress={() => navigation.navigate('WellDetails', { wellId: well._id })}
        activeOpacity={0.7}
      >
        {/* Image */}
        <View style={styles.wellImageContainer}>
          {well.images?.[0] ? (
            <Image 
              source={{ uri: getImgUrl(well.images[0]) }} 
              style={styles.wellImage}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.wellImagePlaceholder}>
              <Ionicons name="image-outline" size={40} color="#9CA3AF" />
            </View>
          )}
          
          {/* Status Badge */}
          <View style={[styles.statusBadge, { backgroundColor: status.bg }]}>
            <Ionicons name={status.icon} size={14} color={status.color} />
            <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
          </View>

          {/* Well Number */}
          <View style={styles.wellNumberBadge}>
            <Text style={styles.wellNumberText}>Well #{idx + 1}</Text>
          </View>
        </View>

        {/* Content */}
        <View style={styles.wellContent}>
          <View style={styles.wellLocationRow}>
            <Ionicons name="location-outline" size={16} color="#6B7280" />
            <Text style={styles.wellLocation} numberOfLines={2}>
              {well.address || 'Location not specified'}
            </Text>
          </View>

          <View style={styles.wellStatsGrid}>
            <View style={styles.wellStatBox}>
              <Text style={styles.wellStatLabel}>Type</Text>
              <Text style={styles.wellStatValue}>{well.wellType || '—'}</Text>
            </View>
            <View style={styles.wellStatBox}>
              <Text style={styles.wellStatLabel}>Status</Text>
              <Text style={styles.wellStatValue}>{well.operationalStatus || '—'}</Text>
            </View>
            <View style={styles.wellStatBox}>
              <Ionicons name="resize-outline" size={12} color="#6B7280" />
              <Text style={styles.wellStatLabel}>Depth</Text>
              <Text style={styles.wellStatValue}>{well.depth || '—'}m</Text>
            </View>
            <View style={styles.wellStatBox}>
              <Ionicons name="water-outline" size={12} color="#3B82F6" />
              <Text style={styles.wellStatLabel}>Water</Text>
              <Text style={styles.wellStatValue}>{well.waterLevel || '—'}m</Text>
            </View>
          </View>

          {/* Risk Indicators */}
          {well.riskIndicators && well.riskIndicators.length > 0 && (
            <View style={styles.riskContainer}>
              {well.riskIndicators.slice(0, 2).map((risk, riskIdx) => (
                <View key={riskIdx} style={styles.riskBadge}>
                  <Ionicons name="warning-outline" size={10} color="#DC2626" />
                  <Text style={styles.riskText}>{RISK_LABELS[risk] || risk}</Text>
                </View>
              ))}
              {well.riskIndicators.length > 2 && (
                <View style={styles.riskMoreBadge}>
                  <Text style={styles.riskMoreText}>+{well.riskIndicators.length - 2} more</Text>
                </View>
              )}
            </View>
          )}

          {/* Metadata */}
          <View style={styles.wellMetaRow}>
            <View style={styles.wellMetaItem}>
              <Ionicons name="images-outline" size={12} color="#6B7280" />
              <Text style={styles.wellMetaText}>{well.images?.length || 0} images</Text>
            </View>
            <View style={styles.wellMetaItem}>
              <Ionicons name="calendar-outline" size={12} color="#6B7280" />
              <Text style={styles.wellMetaText}>
                {new Date(well.createdAt).toLocaleDateString('en-IN')}
              </Text>
            </View>
          </View>
        </View>
      </TouchableOpacity>
    )
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadStudentWells(true) }} />
        }
      >
        {/* Student Info Card */}
        {student && (
          <View style={styles.studentCard}>
            <View style={styles.studentAvatar}>
              <Text style={styles.studentAvatarText}>{student.name?.charAt(0).toUpperCase()}</Text>
            </View>
            <View style={styles.studentInfo}>
              <Text style={styles.studentName}>{student.name}</Text>
              <View style={styles.studentMetaRow}>
                <Ionicons name="mail-outline" size={14} color="#6B7280" />
                <Text style={styles.studentMeta}>{student.email}</Text>
              </View>
              <View style={styles.studentMetaRow}>
                <Ionicons name="business-outline" size={14} color="#6B7280" />
                <Text style={styles.studentMeta}>
                  {student.institutionName || student.institutionId || '—'}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* Stats Cards */}
        <View style={styles.statsGrid}>
          <View style={[styles.statCard, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
            <Ionicons name="location" size={24} color="#3B82F6" />
            <Text style={[styles.statValue, { color: '#1E40AF' }]}>{wells.length}</Text>
            <Text style={styles.statLabel}>Total Wells</Text>
          </View>

          <View style={[styles.statCard, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}>
            <Ionicons name="checkmark-circle" size={24} color="#059669" />
            <Text style={[styles.statValue, { color: '#065F46' }]}>{approvedCount}</Text>
            <Text style={styles.statLabel}>Approved</Text>
          </View>

          <View style={[styles.statCard, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
            <Ionicons name="time" size={24} color="#D97706" />
            <Text style={[styles.statValue, { color: '#92400E' }]}>{pendingCount}</Text>
            <Text style={styles.statLabel}>Pending</Text>
          </View>

          <View style={[styles.statCard, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}>
            <Ionicons name="close-circle" size={24} color="#DC2626" />
            <Text style={[styles.statValue, { color: '#991B1B' }]}>{rejectedCount}</Text>
            <Text style={styles.statLabel}>Rejected</Text>
          </View>
        </View>

        {/* Wells List */}
        <View style={styles.wellsSection}>
          <Text style={styles.sectionTitle}>Well Submissions</Text>
          
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#3B82F6" />
            </View>
          ) : wells.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="location-outline" size={64} color="#D1D5DB" />
              <Text style={styles.emptyTitle}>No wells submitted yet</Text>
              <Text style={styles.emptyText}>This student hasn't uploaded any wells</Text>
            </View>
          ) : (
            <View style={styles.wellsGrid}>
              {wells.map((well, idx) => renderWellCard(well, idx))}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  studentCard: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    margin: 16,
    padding: 16,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  studentAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#3B82F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  studentAvatarText: {
    fontSize: 28,
    fontWeight: '700',
    color: '#fff',
  },
  studentInfo: {
    flex: 1,
    marginLeft: 16,
    justifyContent: 'center',
  },
  studentName: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  studentMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  studentMeta: {
    fontSize: 13,
    color: '#6B7280',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    gap: 12,
  },
  statCard: {
    flex: 1,
    minWidth: '45%',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 32,
    fontWeight: '700',
    marginTop: 8,
  },
  statLabel: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
  },
  wellsSection: {
    padding: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 16,
  },
  loadingContainer: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  emptyContainer: {
    paddingVertical: 48,
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#E5E7EB',
    borderStyle: 'dashed',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginTop: 16,
  },
  emptyText: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 4,
  },
  wellsGrid: {
    gap: 16,
  },
  wellCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 2,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  wellImageContainer: {
    height: 200,
    backgroundColor: '#F3F4F6',
    position: 'relative',
  },
  wellImage: {
    width: '100%',
    height: '100%',
  },
  wellImagePlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  wellNumberBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },
  wellNumberText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#111827',
  },
  wellContent: {
    padding: 16,
  },
  wellLocationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginBottom: 12,
  },
  wellLocation: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  wellStatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  wellStatBox: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#F9FAFB',
    padding: 10,
    borderRadius: 8,
  },
  wellStatLabel: {
    fontSize: 11,
    color: '#6B7280',
    marginBottom: 2,
  },
  wellStatValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
    textTransform: 'capitalize',
  },
  riskContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  riskBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  riskText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#DC2626',
  },
  riskMoreBadge: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  riskMoreText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#6B7280',
  },
  wellMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  wellMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  wellMetaText: {
    fontSize: 11,
    color: '#6B7280',
  },
})
