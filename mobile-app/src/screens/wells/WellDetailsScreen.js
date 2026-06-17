import React, { useState, useEffect } from 'react'
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  TouchableOpacity,
  Modal,
  TextInput,
  Image,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../../contexts/AuthContext'
import { wellsAPI, adminAPI } from '../../config/api'
import { resolveMediaUrl } from '../../utils/mediaUrl'

const RISK_LABELS = {
  // New values
  'Pollution Nearby':           'Pollution Nearby',
  'Encroachment Nearby':        'Encroachment Nearby',
  'Industrial Activity Nearby': 'Industrial Activity Nearby',
  'Waste Dump Around':          'Waste Dump Around',
  // Legacy fallbacks
  pollution:    'Pollution Nearby',
  encroachment: 'Encroachment Nearby',
  industrial:   'Industrial Activity Nearby',
  waste:        'Waste Dump Around',
}
const getImgUrl = resolveMediaUrl

export default function WellDetailsScreen({ route, navigation }) {
  const { wellId, readOnly = false } = route.params || {};
  if (!wellId) {
    console.error('❌ No wellId provided to WellDetailsScreen. route.params:', route.params);
    Alert.alert('Error', 'No well ID provided.');
    navigation.goBack && navigation.goBack();
    return null;
  }
  console.log('🟢 WellDetailsScreen loaded for wellId:', wellId);
  const { user } = useAuth();
  const [well, setWell] = useState(null)
  const [loading, setLoading] = useState(true)
  const [reviewModal, setReviewModal] = useState(false)
  const [selectedImage, setSelectedImage] = useState(null)
  const [reviewAction, setReviewAction] = useState(null) // 'approve' | 'reject'
  const [remarks, setRemarks] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [brokenImageUris, setBrokenImageUris] = useState({})

  const canReview = ['mentor', 'admin', 'superadmin'].includes(user?.role) && !readOnly
  const isPendingReview = well?.mentorApprovalStatus === 'pending'
  // Student owns this well and it's still pending → can delete
  useEffect(() => {
    loadWellDetails()
  }, [wellId])

  const loadWellDetails = async () => {
    try {
      setLoading(true)
      const response = await wellsAPI.getWell(wellId)
      
      if (response.data.success) {
        // backend returns { well } inside data
        const wellObj = response.data.data?.well || response.data.data?.data || response.data.data
        if (!wellObj) {
          Alert.alert('Error', 'Well not found')
          navigation.goBack()
          return
        }
        setWell(wellObj)
        setBrokenImageUris({})
        if (wellObj.images?.length) setSelectedImage(getImgUrl(wellObj.images[0]))
      } else {
        Alert.alert('Error', 'Failed to load well details')
        navigation.goBack()
      }
    } catch (error) {
      console.error('Error loading well details:', error)
      Alert.alert('Error', 'Failed to load well details')
      navigation.goBack()
    } finally {
      setLoading(false)
    }
  }

  const getStatusColor = (status) => {
    switch (status) {
      case 'approved': return '#10B981'
      case 'rejected': return '#EF4444'
      case 'pending': return '#F59E0B'
      default: return '#6B7280'
    }
  }

  const openReviewModal = (action) => {
    setReviewAction(action)
    setRemarks('')
    setReviewModal(true)
  }

  const submitReview = async () => {
    if (reviewAction === 'reject' && !remarks.trim()) {
      Alert.alert('Required', 'Please enter a rejection reason')
      return
    }
    setSubmitting(true)
    try {
      const isAdminReviewer = ['admin', 'superadmin'].includes(user?.role)

      if (isAdminReviewer) {
        const status = reviewAction === 'approve' ? 'approved' : 'rejected'
        await adminAPI.updateWellStatus(wellId, status, remarks)
      } else if (reviewAction === 'approve') {
        await wellsAPI.approveWell(wellId, remarks)
      } else {
        await wellsAPI.rejectWell(wellId, remarks)
      }

      if (reviewAction === 'approve') {
        Alert.alert('✅ Approved', 'Well has been approved successfully')
      } else {
        Alert.alert('Rejected', 'Well has been rejected')
      }

      setReviewModal(false)
      loadWellDetails()
    } catch (error) {
      const msg = error?.response?.data?.error || error?.response?.data?.message || error?.message
      Alert.alert('Error', msg || `Failed to ${reviewAction} well`)
    } finally {
      setSubmitting(false)
    }
  }

  const getStatusIcon = (status) => {
    switch (status) {
      case 'approved': return 'checkmark-circle'
      case 'rejected': return 'close-circle'
      case 'pending': return 'time'
      default: return 'help-circle'
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={styles.loadingText}>Loading well details...</Text>
        </View>
      </SafeAreaView>
    )
  }

  if (!well) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle" size={64} color="#EF4444" />
          <Text style={styles.errorText}>Well not found</Text>
        </View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {/* Status Header */}
        <View style={styles.statusHeader}>
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(well.mentorApprovalStatus) }]}>
            <Ionicons name={getStatusIcon(well.mentorApprovalStatus)} size={20} color="#fff" />
            <Text style={styles.statusText}>{well.mentorApprovalStatus.toUpperCase()}</Text>
          </View>
          <Text style={styles.submissionDate}>
            Submitted on {new Date(well.createdAt).toLocaleDateString()}
          </Text>
        </View>

        {/* Location Information */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="location" size={20} color="#3B82F6" />
            <Text style={styles.sectionTitle}>Location</Text>
          </View>
          
          <View style={styles.coordinatesCard}>
            <View style={styles.coordinateRow}>
              <Text style={styles.coordinateLabel}>Latitude:</Text>
              <Text style={styles.coordinateValue}>
                {well.latitude != null ? Number(well.latitude).toFixed(6) : 'N/A'}
              </Text>
            </View>
            <View style={styles.coordinateRow}>
              <Text style={styles.coordinateLabel}>Longitude:</Text>
              <Text style={styles.coordinateValue}>
                {well.longitude != null ? Number(well.longitude).toFixed(6) : 'N/A'}
              </Text>
            </View>
          </View>
          
          <View style={styles.addressCard}>
            <Text style={styles.addressText}>{well.address}</Text>
          </View>
        </View>

        {/* Well Information */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="information-circle" size={20} color="#3B82F6" />
            <Text style={styles.sectionTitle}>Well Information</Text>
          </View>
          
          <View style={styles.infoGrid}>
            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>Type</Text>
              <Text style={styles.infoValue}>{well.wellType || 'Not specified'}</Text>
            </View>
            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>Status</Text>
              <Text style={styles.infoValue}>{well.operationalStatus || 'Not specified'}</Text>
            </View>
            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>Depth</Text>
              <Text style={styles.infoValue}>
                {well.depth ? `${well.depth}m` : 'Not specified'}
              </Text>
            </View>
            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>Water Level</Text>
              <Text style={styles.infoValue}>
                {well.waterLevel ? `${well.waterLevel}m` : 'Not specified'}
              </Text>
            </View>
            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>Primary Usage</Text>
              <Text style={styles.infoValue}>{well.primaryUsage || 'Not specified'}</Text>
            </View>
            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>Ownership</Text>
              <Text style={styles.infoValue}>{well.ownership || 'Not specified'}</Text>
            </View>
            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>State</Text>
              <Text style={styles.infoValue}>{well.state || 'Not specified'}</Text>
            </View>
            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>District</Text>
              <Text style={styles.infoValue}>{well.district || 'Not specified'}</Text>
            </View>
          </View>
        </View>

        {/* Risk Indicators */}
        {well.riskIndicators && well.riskIndicators.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="warning" size={20} color="#EF4444" />
              <Text style={styles.sectionTitle}>Risk Indicators</Text>
            </View>
            
            <View style={styles.riskGrid}>
              {well.riskIndicators.map((indicator, index) => (
                <View key={index} style={styles.riskTag}>
                  <Text style={styles.riskText}>{RISK_LABELS[indicator] || indicator}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Image Gallery */}
        {well.images && well.images.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="images" size={20} color="#3B82F6" />
              <Text style={styles.sectionTitle}>Photos ({well.images.length})</Text>
            </View>
            {selectedImage && !brokenImageUris[selectedImage] ? (
              <Image
                source={{ uri: selectedImage }}
                style={styles.mainImage}
                resizeMode="cover"
                onError={() => setBrokenImageUris((prev) => ({ ...prev, [selectedImage]: true }))}
              />
            ) : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.thumbRow}>
              {well.images.map((img, i) => {
                const uri = getImgUrl(img)
                if (!uri || brokenImageUris[uri]) return null
                return (
                  <TouchableOpacity key={i} onPress={() => setSelectedImage(uri)}>
                    <Image
                      source={{ uri }}
                      style={[styles.thumbImage, selectedImage === uri && styles.thumbSelected]}
                      resizeMode="cover"
                      onError={() => setBrokenImageUris((prev) => ({ ...prev, [uri]: true }))}
                    />
                  </TouchableOpacity>
                )
              })}
            </ScrollView>
          </View>
        )}

        {/* Additional Information */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="document-text" size={20} color="#3B82F6" />
            <Text style={styles.sectionTitle}>Additional Information</Text>
          </View>
          
          {well.waterQuality && (
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Water Quality</Text>
              <Text style={styles.detailValue}>{well.waterQuality}</Text>
            </View>
          )}
          
          {well.accessibility && (
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Accessibility</Text>
              <Text style={styles.detailValue}>{well.accessibility}</Text>
            </View>
          )}
          
          {well.usage && (
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Current Usage</Text>
              <Text style={styles.detailValue}>{well.usage}</Text>
            </View>
          )}
          
          {well.communityNotes && (
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Community Notes</Text>
              <Text style={styles.detailValue}>{well.communityNotes}</Text>
            </View>
          )}
        </View>

        {/* Mentor Feedback */}
        {well.mentorRemarks && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="person" size={20} color="#10B981" />
              <Text style={styles.sectionTitle}>Mentor Feedback</Text>
            </View>
            
            <View style={styles.feedbackCard}>
              <Text style={styles.feedbackText}>{well.mentorRemarks}</Text>
              {well.reviewedAt && (
                <Text style={styles.feedbackDate}>
                  Reviewed on {new Date(well.reviewedAt).toLocaleDateString()}
                </Text>
              )}
            </View>
          </View>
        )}

        {/* Mentor Review Actions */}
        {canReview && isPendingReview && (
          <View style={styles.reviewActionsSection}>
            <View style={styles.sectionHeader}>
              <Ionicons name="shield-checkmark" size={20} color="#2563EB" />
              <Text style={styles.sectionTitle}>Review Well</Text>
            </View>
            <View style={styles.reviewButtonRow}>
              <TouchableOpacity
                style={styles.rejectActionBtn}
                onPress={() => openReviewModal('reject')}
              >
                <Ionicons name="close-circle-outline" size={18} color="#EF4444" />
                <Text style={styles.rejectActionBtnText}>Reject</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.approveActionBtn}
                onPress={() => openReviewModal('approve')}
              >
                <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
                <Text style={styles.approveActionBtnText}>Approve</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

      {/* Submission Details */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="time" size={20} color="#6B7280" />
            <Text style={styles.sectionTitle}>Submission Details</Text>
          </View>
          
          <View style={styles.submissionDetails}>
            <View style={styles.submissionItem}>
              <Text style={styles.submissionLabel}>Submitted</Text>
              <Text style={styles.submissionValue}>
                {new Date(well.createdAt).toLocaleString()}
              </Text>
            </View>
            
            {well.updatedAt !== well.createdAt && (
              <View style={styles.submissionItem}>
                <Text style={styles.submissionLabel}>Last Updated</Text>
                <Text style={styles.submissionValue}>
                  {new Date(well.updatedAt).toLocaleString()}
                </Text>
              </View>
            )}
            
            <View style={styles.submissionItem}>
              <Text style={styles.submissionLabel}>Well ID</Text>
              <Text style={styles.submissionValue}>{well._id}</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Review Modal */}
      <Modal visible={reviewModal} transparent animationType="slide" onRequestClose={() => setReviewModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>
              {reviewAction === 'approve' ? '✅ Approve Well' : '❌ Reject Well'}
            </Text>
            <Text style={styles.modalSubtitle}>
              {reviewAction === 'approve'
                ? 'You may optionally add remarks before approving.'
                : 'Please provide a reason for rejection (required).'}
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder={reviewAction === 'approve' ? 'Optional remarks...' : 'Rejection reason...'}
              placeholderTextColor="#9CA3AF"
              value={remarks}
              onChangeText={setRemarks}
              multiline
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setReviewModal(false)} disabled={submitting}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[reviewAction === 'approve' ? styles.modalApproveBtn : styles.modalRejectBtn, submitting && { opacity: 0.6 }]}
                onPress={submitReview}
                disabled={submitting}
              >
                {submitting
                  ? <ActivityIndicator size="small" color="#fff" />
                  : <Text style={styles.modalConfirmText}>{reviewAction === 'approve' ? 'Approve' : 'Reject'}</Text>
                }
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  scrollView: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 16,
    color: '#6B7280',
    marginTop: 16,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    fontSize: 18,
    color: '#EF4444',
    marginTop: 16,
  },
  statusHeader: {
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginBottom: 8,
  },
  statusText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 8,
  },
  submissionDate: {
    fontSize: 14,
    color: '#6B7280',
  },
  section: {
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginVertical: 8,
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F2937',
    marginLeft: 8,
  },
  coordinatesCard: {
    backgroundColor: '#F0F9FF',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#3B82F6',
  },
  coordinateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  coordinateLabel: {
    fontSize: 14,
    color: '#374151',
    fontWeight: '500',
  },
  coordinateValue: {
    fontSize: 14,
    color: '#1F2937',
    fontFamily: 'monospace',
  },
  addressCard: {
    backgroundColor: '#F9FAFB',
    borderRadius: 8,
    padding: 12,
  },
  addressText: {
    fontSize: 14,
    color: '#374151',
    lineHeight: 20,
  },
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  infoItem: {
    flex: 1,
    minWidth: '45%',
  },
  infoLabel: {
    fontSize: 12,
    color: '#6B7280',
    fontWeight: '500',
    marginBottom: 4,
  },
  infoValue: {
    fontSize: 16,
    color: '#1F2937',
    fontWeight: '600',
  },
  riskGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  riskTag: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  riskText: {
    fontSize: 12,
    color: '#DC2626',
    fontWeight: '500',
  },
  mainImage: {
    width: '100%',
    height: 220,
    borderRadius: 10,
    marginBottom: 10,
    backgroundColor: '#F3F4F6',
  },
  thumbRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  thumbImage: {
    width: 72,
    height: 60,
    borderRadius: 8,
    marginRight: 8,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: '#F3F4F6',
  },
  thumbSelected: {
    borderColor: '#3B82F6',
  },
  detailItem: {
    marginBottom: 16,
  },
  detailLabel: {
    fontSize: 14,
    color: '#6B7280',
    fontWeight: '500',
    marginBottom: 4,
  },
  detailValue: {
    fontSize: 14,
    color: '#1F2937',
    lineHeight: 20,
  },
  feedbackCard: {
    backgroundColor: '#ECFDF5',
    borderRadius: 8,
    padding: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#10B981',
  },
  feedbackText: {
    fontSize: 14,
    color: '#065F46',
    lineHeight: 20,
    marginBottom: 8,
  },
  feedbackDate: {
    fontSize: 12,
    color: '#047857',
    fontStyle: 'italic',
  },
  submissionDetails: {
    gap: 12,
  },
  submissionItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  submissionLabel: {
    fontSize: 14,
    color: '#6B7280',
    fontWeight: '500',
  },
  submissionValue: {
    fontSize: 14,
    color: '#1F2937',
    fontFamily: 'monospace',
  },
  reviewActionsSection: {
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 4,
    elevation: 3,
  },
  reviewButtonRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  rejectActionBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    borderWidth: 1.5, borderColor: '#FCA5A5', borderRadius: 10, paddingVertical: 12,
    backgroundColor: '#FEF2F2',
  },
  rejectActionBtnText: { fontSize: 14, fontWeight: '700', color: '#EF4444' },
  approveActionBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: '#16A34A', borderRadius: 10, paddingVertical: 12,
  },
  approveActionBtnText: { fontSize: 14, fontWeight: '700', color: '#fff' },
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end',
  },
  modalBox: {
    backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20,
    padding: 24, paddingBottom: 36,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#111827', marginBottom: 6 },
  modalSubtitle: { fontSize: 13, color: '#6B7280', marginBottom: 16 },
  modalInput: {
    borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 10, padding: 12,
    fontSize: 14, color: '#111827', minHeight: 80, textAlignVertical: 'top', marginBottom: 16,
  },
  modalActions: { flexDirection: 'row', gap: 12 },
  modalCancelBtn: {
    flex: 1, paddingVertical: 12, borderRadius: 10, borderWidth: 1,
    borderColor: '#E5E7EB', alignItems: 'center',
  },
  modalCancelText: { fontSize: 14, fontWeight: '600', color: '#6B7280' },
  modalApproveBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, backgroundColor: '#16A34A', alignItems: 'center' },
  modalRejectBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, backgroundColor: '#EF4444', alignItems: 'center' },
  modalConfirmText: { fontSize: 14, fontWeight: '700', color: '#fff' },
})
