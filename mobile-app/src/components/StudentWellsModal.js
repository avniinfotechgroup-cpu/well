import React from 'react'
import {
  View, Text, Modal, TouchableOpacity, ScrollView,
  StyleSheet, ActivityIndicator, Image
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { resolveMediaUrl } from '../utils/mediaUrl'

const getImgUrl = (img, API_ORIGIN) => {
  return resolveMediaUrl(img, API_ORIGIN)
}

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

export default function StudentWellsModal({ 
  visible, 
  student, 
  wells, 
  loading, 
  onClose, 
  onViewDetails,
  API_ORIGIN 
}) {
  if (!visible || !student) return null

  const getStatusColor = (status) => {
    switch (status) {
      case 'approved': return { bg: '#ECFDF5', text: '#065F46', border: '#A7F3D0' }
      case 'rejected': return { bg: '#FEF2F2', text: '#991B1B', border: '#FECACA' }
      default: return { bg: '#FFFBEB', text: '#92400E', border: '#FDE68A' }
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          {/* Header */}
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderLeft}>
              <View style={styles.studentAvatar}>
                <Text style={styles.studentAvatarText}>
                  {student.name?.charAt(0).toUpperCase()}
                </Text>
              </View>
              <View>
                <Text style={styles.modalTitle}>{student.name}'s Wells</Text>
                <Text style={styles.modalSubtitle}>{student.email}</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={24} color="#6B7280" />
            </TouchableOpacity>
          </View>

          {/* Content */}
          <ScrollView style={styles.modalContent} showsVerticalScrollIndicator={false}>
            {loading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#3B82F6" />
                <Text style={styles.loadingText}>Loading wells...</Text>
              </View>
            ) : wells.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Ionicons name="location-outline" size={64} color="#D1D5DB" />
                <Text style={styles.emptyTitle}>No wells submitted yet</Text>
                <Text style={styles.emptyText}>This student hasn't uploaded any wells</Text>
              </View>
            ) : (
              <View style={styles.wellsList}>
                {wells.map((well, idx) => {
                  const status = well.mentorApprovalStatus || 'pending'
                  const colors = getStatusColor(status)
                  
                  return (
                    <View key={well._id} style={styles.wellCard}>
                      <View style={styles.wellCardContent}>
                        {/* Thumbnail */}
                        {well.images?.[0] ? (
                          <Image 
                            source={{ uri: getImgUrl(well.images[0], API_ORIGIN) }} 
                            style={styles.wellThumbnail}
                            resizeMode="cover"
                          />
                        ) : (
                          <View style={styles.wellThumbnailPlaceholder}>
                            <Ionicons name="location" size={32} color="#3B82F6" />
                          </View>
                        )}

                        {/* Well Info */}
                        <View style={styles.wellInfo}>
                          <View style={styles.wellHeader}>
                            <Text style={styles.wellNumber}>Well #{idx + 1}</Text>
                            <View style={[styles.statusBadge, { backgroundColor: colors.bg, borderColor: colors.border }]}>
                              <Text style={[styles.statusText, { color: colors.text }]}>
                                {status}
                              </Text>
                            </View>
                          </View>

                          <View style={styles.wellLocation}>
                            <Ionicons name="location-outline" size={14} color="#6B7280" />
                            <Text style={styles.wellLocationText} numberOfLines={2}>
                              {well.address || 'Location not specified'}
                            </Text>
                          </View>

                          <View style={styles.wellStats}>
                            <View style={styles.wellStatBox}>
                              <Text style={styles.wellStatLabel}>Type</Text>
                              <Text style={styles.wellStatValue}>{well.wellType || '—'}</Text>
                            </View>
                            <View style={styles.wellStatBox}>
                              <Text style={styles.wellStatLabel}>Depth / Water</Text>
                              <Text style={styles.wellStatValue}>
                                {well.depth || '—'}m / {well.waterLevel || '—'}m
                              </Text>
                            </View>
                          </View>

                          {/* Risk Indicators */}
                          {well.riskIndicators && well.riskIndicators.length > 0 && (
                            <View style={styles.riskContainer}>
                              {well.riskIndicators.slice(0, 3).map((risk, riskIdx) => (
                                <View key={riskIdx} style={styles.riskBadge}>
                                  <Text style={styles.riskText}>
                                    {RISK_LABELS[risk] || risk}
                                  </Text>
                                </View>
                              ))}
                            </View>
                          )}

                          {/* Metadata */}
                          <View style={styles.wellMeta}>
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

                          {/* View Details Button */}
                          <TouchableOpacity 
                            style={styles.viewDetailsButton}
                            onPress={() => {
                              onClose()
                              onViewDetails(well._id)
                            }}
                          >
                            <Ionicons name="eye-outline" size={14} color="#3B82F6" />
                            <Text style={styles.viewDetailsText}>View Full Details</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  )
                })}
              </View>
            )}
          </ScrollView>

          {/* Footer */}
          <View style={styles.modalFooter}>
            <Text style={styles.footerText}>
              Total: <Text style={styles.footerBold}>{wells.length}</Text> wells
            </Text>
            <TouchableOpacity style={styles.closeFooterButton} onPress={onClose}>
              <Text style={styles.closeFooterButtonText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalContainer: {
    backgroundColor: '#fff',
    borderRadius: 16,
    width: '100%',
    maxHeight: '90%',
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    backgroundColor: '#F9FAFB',
  },
  modalHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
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
    fontSize: 20,
    fontWeight: '700',
    color: '#fff',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  modalSubtitle: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 2,
  },
  closeButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
  },
  modalContent: {
    maxHeight: 500,
  },
  loadingContainer: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#6B7280',
  },
  emptyContainer: {
    paddingVertical: 60,
    alignItems: 'center',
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
  wellsList: {
    padding: 16,
    gap: 16,
  },
  wellCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
  },
  wellCardContent: {
    flexDirection: 'row',
    padding: 12,
    gap: 12,
  },
  wellThumbnail: {
    width: 80,
    height: 80,
    borderRadius: 8,
  },
  wellThumbnailPlaceholder: {
    width: 80,
    height: 80,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  wellInfo: {
    flex: 1,
  },
  wellHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  wellNumber: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  wellLocation: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
    marginBottom: 8,
  },
  wellLocationText: {
    flex: 1,
    fontSize: 12,
    color: '#6B7280',
  },
  wellStats: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  wellStatBox: {
    flex: 1,
    backgroundColor: '#F9FAFB',
    padding: 8,
    borderRadius: 6,
  },
  wellStatLabel: {
    fontSize: 10,
    color: '#6B7280',
    marginBottom: 2,
  },
  wellStatValue: {
    fontSize: 11,
    fontWeight: '600',
    color: '#111827',
    textTransform: 'capitalize',
  },
  riskContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginBottom: 8,
  },
  riskBadge: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  riskText: {
    fontSize: 9,
    fontWeight: '600',
    color: '#DC2626',
  },
  wellMeta: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 8,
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
  viewDetailsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#EFF6FF',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  viewDetailsText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#3B82F6',
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    backgroundColor: '#F9FAFB',
  },
  footerText: {
    fontSize: 13,
    color: '#6B7280',
  },
  footerBold: {
    fontWeight: '700',
    color: '#111827',
  },
  closeFooterButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: '#fff',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  closeFooterButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
})
