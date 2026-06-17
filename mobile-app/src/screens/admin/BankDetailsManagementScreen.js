import React, { useState, useEffect } from 'react'
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Modal,
  Image,
  RefreshControl,
  Linking,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import Toast from 'react-native-toast-message'
import { bankDetailsAPI, API_ORIGIN } from '../../config/api'
import { useAuth } from '../../contexts/AuthContext'

const getDocumentUrl = (docPath) => {
  const raw = String(docPath || '').trim()
  if (!raw) return null
  if (/^https?:\/\//i.test(raw)) return raw

  const normalized = raw.replace(/\\/g, '/').replace(/^\/+/, '')
  const noApiPrefix = normalized.replace(/^api\//i, '')

  if (noApiPrefix.startsWith('uploads/')) return `${API_ORIGIN}/${noApiPrefix}`
  return `${API_ORIGIN}/uploads/${noApiPrefix}`
}

const isPdfDocument = (docPath) => /\.pdf($|\?)/i.test(String(docPath || ''))

export default function BankDetailsManagementScreen() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [students, setStudents] = useState([])
  const [mentors, setMentors] = useState([])
  const [activeTab, setActiveTab] = useState('students')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedItem, setSelectedItem] = useState(null)
  const [modalVisible, setModalVisible] = useState(false)

  useEffect(() => {
    loadData()
  }, [activeTab])

  const loadData = async () => {
    setLoading(true)
    try {
      if (activeTab === 'students') {
        const response = await bankDetailsAPI.getAllBankDetails()
        setStudents(response.data?.data?.students || [])
      } else {
        const response = await bankDetailsAPI.getAllMentorBankDetails()
        setMentors(response.data?.data?.mentors || [])
      }
    } catch (error) {
      console.error('Load error:', error)
      Toast.show({ type: 'error', text1: 'Failed to load bank details' })
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  const onRefresh = () => {
    setRefreshing(true)
    loadData()
  }

  const handleViewDetails = (item) => {
    setSelectedItem(item)
    setModalVisible(true)
  }

  const openDocument = async (docPath) => {
    const url = getDocumentUrl(docPath)
    if (!url) {
      Toast.show({ type: 'error', text1: 'Invalid document URL' })
      return
    }

    try {
      const supported = await Linking.canOpenURL(url)
      if (!supported) {
        Toast.show({ type: 'error', text1: 'Unable to open document' })
        return
      }
      await Linking.openURL(url)
    } catch (_error) {
      Toast.show({ type: 'error', text1: 'Failed to open document' })
    }
  }

  const renderDocument = (docPath, iconName) => {
    if (!docPath) {
      return (
        <View style={styles.documentPlaceholder}>
          <Ionicons name={iconName} size={48} color="#9CA3AF" />
          <Text style={styles.placeholderText}>No image</Text>
        </View>
      )
    }

    const url = getDocumentUrl(docPath)
    if (!url) {
      return (
        <View style={styles.documentPlaceholder}>
          <Ionicons name={iconName} size={48} color="#9CA3AF" />
          <Text style={styles.placeholderText}>Invalid URL</Text>
        </View>
      )
    }

    if (isPdfDocument(docPath)) {
      return (
        <TouchableOpacity style={styles.documentPlaceholder} onPress={() => openDocument(docPath)}>
          <Ionicons name="document-text-outline" size={48} color="#EF4444" />
          <Text style={styles.placeholderText}>PDF document</Text>
          <Text style={styles.openDocText}>Tap to open</Text>
        </TouchableOpacity>
      )
    }

    return (
      <Image
        source={{ uri: encodeURI(url) }}
        style={styles.documentImage}
        resizeMode="contain"
      />
    )
  }

  const filteredData = activeTab === 'students'
    ? students.filter(s =>
        s.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.bankDetails?.accountNumber?.includes(searchTerm)
      )
    : mentors.filter(m =>
        m.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        m.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        m.bankDetails?.accountNumber?.includes(searchTerm)
      )

  if (user.role !== 'admin' && user.role !== 'superadmin') {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Access Denied</Text>
      </View>
    )
  }

  return (
    <View style={styles.container}>
      {/* Tabs */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'students' && styles.activeTab]}
          onPress={() => setActiveTab('students')}
        >
          <Text style={[styles.tabText, activeTab === 'students' && styles.activeTabText]}>
            Students {students.length > 0 && `(${students.length})`}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'mentors' && styles.activeTab]}
          onPress={() => setActiveTab('mentors')}
        >
          <Text style={[styles.tabText, activeTab === 'mentors' && styles.activeTabText]}>
            Mentors {mentors.length > 0 && `(${mentors.length})`}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Search */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color="#9CA3AF" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name, email, account..."
          value={searchTerm}
          onChangeText={setSearchTerm}
        />
      </View>

      {loading && !refreshing ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#8B5CF6" />
        </View>
      ) : (
        <ScrollView
          style={styles.listContainer}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {filteredData.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="card-outline" size={64} color="#D1D5DB" />
              <Text style={styles.emptyText}>No bank details found</Text>
            </View>
          ) : (
            filteredData.map((item) => (
              <TouchableOpacity
                key={item._id}
                style={styles.card}
                onPress={() => handleViewDetails(item)}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{item.name?.charAt(0).toUpperCase()}</Text>
                  </View>
                  <View style={styles.cardInfo}>
                    <Text style={styles.cardName}>{item.name}</Text>
                    <Text style={styles.cardEmail}>{item.email}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color="#9CA3AF" />
                </View>
                <View style={styles.cardDetails}>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Account:</Text>
                    <Text style={styles.detailValue}>{item.bankDetails?.accountNumber || '—'}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>IFSC:</Text>
                    <Text style={styles.detailValue}>{item.bankDetails?.ifscCode || '—'}</Text>
                  </View>
                  {activeTab === 'students' && (
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Wells:</Text>
                      <Text style={styles.detailValue}>{item.wellsSubmitted || 0} / 5</Text>
                    </View>
                  )}
                  {activeTab === 'mentors' && (
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Students:</Text>
                      <Text style={styles.detailValue}>{item.studentsAssigned || 0}</Text>
                    </View>
                  )}
                </View>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      )}

      {/* View Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderContent}>
                <View style={styles.modalIcon}>
                  <Ionicons name="card" size={32} color="#FFFFFF" />
                </View>
                <View>
                  <Text style={styles.modalTitle}>Bank Account Details</Text>
                  <Text style={styles.modalSubtitle}>{selectedItem?.name}</Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={28} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {/* Personal Info */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Personal Information</Text>
                <View style={styles.infoGrid}>
                  <View style={[styles.infoCard, { backgroundColor: '#EFF6FF' }]}>
                    <Text style={[styles.infoLabel, { color: '#3B82F6' }]}>Name</Text>
                    <Text style={styles.infoValue}>{selectedItem?.name || '—'}</Text>
                  </View>
                  <View style={[styles.infoCard, { backgroundColor: '#F3E8FF' }]}>
                    <Text style={[styles.infoLabel, { color: '#9333EA' }]}>Email</Text>
                    <Text style={styles.infoValue}>{selectedItem?.email || '—'}</Text>
                  </View>
                  <View style={[styles.infoCard, { backgroundColor: '#DCFCE7' }]}>
                    <Text style={[styles.infoLabel, { color: '#16A34A' }]}>Account Holder</Text>
                    <Text style={styles.infoValue}>{selectedItem?.bankDetails?.accountHolderName || '—'}</Text>
                  </View>
                  <View style={[styles.infoCard, { backgroundColor: '#FED7AA' }]}>
                    <Text style={[styles.infoLabel, { color: '#EA580C' }]}>Father's Name</Text>
                    <Text style={styles.infoValue}>{selectedItem?.bankDetails?.fatherName || '—'}</Text>
                  </View>
                  <View style={[styles.infoCard, { backgroundColor: '#E0E7FF' }]}>
                    <Text style={[styles.infoLabel, { color: '#4F46E5' }]}>Bank Email</Text>
                    <Text style={styles.infoValue}>{selectedItem?.bankDetails?.email || '—'}</Text>
                  </View>
                </View>
              </View>

              {/* Bank Details */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Bank Account Details</Text>
                <View style={styles.infoGrid}>
                  <View style={[styles.infoCard, { backgroundColor: '#D1FAE5' }]}>
                    <Text style={[styles.infoLabel, { color: '#059669' }]}>Account Number</Text>
                    <Text style={[styles.infoValue, { fontFamily: 'monospace', fontSize: 16, fontWeight: 'bold' }]}>
                      {selectedItem?.bankDetails?.accountNumber || '—'}
                    </Text>
                  </View>
                  <View style={[styles.infoCard, { backgroundColor: '#DBEAFE' }]}>
                    <Text style={[styles.infoLabel, { color: '#0284C7' }]}>IFSC Code</Text>
                    <Text style={[styles.infoValue, { fontFamily: 'monospace', fontSize: 16, fontWeight: 'bold' }]}>
                      {selectedItem?.bankDetails?.ifscCode || '—'}
                    </Text>
                  </View>
                  <View style={[styles.infoCard, { backgroundColor: '#F3F4F6' }]}>
                    <Text style={[styles.infoLabel, { color: '#6B7280' }]}>Bank Name</Text>
                    <Text style={styles.infoValue}>{selectedItem?.bankDetails?.bankName || '—'}</Text>
                  </View>
                  <View style={[styles.infoCard, { backgroundColor: '#F3F4F6' }]}>
                    <Text style={[styles.infoLabel, { color: '#6B7280' }]}>Branch Name</Text>
                    <Text style={styles.infoValue}>{selectedItem?.bankDetails?.branchName || '—'}</Text>
                  </View>
                </View>
              </View>

              {/* Documents */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Uploaded Documents</Text>
                <View style={styles.documentsGrid}>
                  <View style={styles.documentCard}>
                    <Text style={styles.documentLabel}>Passbook Image</Text>
                    {renderDocument(selectedItem?.bankDetails?.passbookImage, 'document-outline')}
                  </View>
                  <View style={styles.documentCard}>
                    <Text style={styles.documentLabel}>ID Card Image</Text>
                    {renderDocument(selectedItem?.bankDetails?.idCardImage, 'card-outline')}
                  </View>
                </View>
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.closeButtonText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  tab: {
    flex: 1,
    paddingVertical: 16,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  activeTab: {
    borderBottomColor: '#8B5CF6',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#6B7280',
  },
  activeTabText: {
    color: '#8B5CF6',
    fontWeight: '600',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    margin: 16,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 14,
    color: '#111827',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContainer: {
    flex: 1,
    paddingHorizontal: 16,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
  },
  emptyText: {
    marginTop: 16,
    fontSize: 14,
    color: '#6B7280',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#8B5CF6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: 'bold',
  },
  cardInfo: {
    flex: 1,
  },
  cardName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 4,
  },
  cardEmail: {
    fontSize: 13,
    color: '#6B7280',
  },
  cardDetails: {
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 12,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  detailLabel: {
    fontSize: 13,
    color: '#6B7280',
  },
  detailValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
  },
  errorText: {
    textAlign: 'center',
    marginTop: 32,
    fontSize: 16,
    color: '#EF4444',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#8B5CF6',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  modalHeaderContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  modalIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#E9D5FF',
    marginTop: 4,
  },
  modalBody: {
    padding: 20,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 12,
  },
  infoGrid: {
    gap: 12,
  },
  infoCard: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  infoLabel: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '500',
    color: '#111827',
  },
  documentsGrid: {
    gap: 12,
  },
  documentCard: {
    marginBottom: 12,
  },
  documentLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
  },
  documentImage: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#E5E7EB',
    backgroundColor: '#F9FAFB',
  },
  documentPlaceholder: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#E5E7EB',
    borderStyle: 'dashed',
    backgroundColor: '#F9FAFB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderText: {
    marginTop: 8,
    fontSize: 13,
    color: '#9CA3AF',
  },
  openDocText: {
    marginTop: 6,
    fontSize: 12,
    color: '#3B82F6',
    fontWeight: '600',
  },
  modalFooter: {
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  closeButton: {
    backgroundColor: '#F3F4F6',
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  closeButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
  },
})
