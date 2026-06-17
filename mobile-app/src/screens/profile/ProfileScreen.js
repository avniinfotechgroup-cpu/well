import React, { useState, useEffect, useCallback } from 'react'
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  TextInput,
  Modal,
  Switch,
  Linking,
  ActivityIndicator,
  FlatList,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'

import { useAuth } from '../../contexts/AuthContext'
import { dashboardAPI, notificationsAPI } from '../../config/api'

// ─── Personal Information Modal ───────────────────────────────────────────────
function PersonalInfoModal({ visible, user, submittedWells, onClose }) {
  const cleanInstitutionId = user?.institutionId?.replace(/^AICTE-/i, '') || 'Not set';
  const institutionDisplay = user?.institutionName 
    ? `${user.institutionName}\nID: ${cleanInstitutionId}`
    : cleanInstitutionId;
  
  const fields = [
    { label: 'Full Name',       value: user?.name,                      icon: 'person' },
    { label: 'Email Address',   value: user?.email,                     icon: 'mail' },
    { label: 'Role',            value: user?.role?.toUpperCase(),        icon: 'shield' },
    { label: 'Institution',     value: institutionDisplay,              icon: 'business' },
    { label: 'Internship ID',   value: user?.internshipId,              icon: 'school' },
    { label: 'Phone',           value: user?.phone || 'Not provided',   icon: 'call' },
    { label: 'Wells Submitted', value: String(submittedWells ?? 0), icon: 'location' },
  ]
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.modalContainer} edges={['bottom']}>
        <View style={styles.modalHeader}>
          <TouchableOpacity style={styles.modalCloseButton} onPress={onClose}>
            <Ionicons name="close" size={24} color="#6B7280" />
          </TouchableOpacity>
          <Text style={styles.modalTitle}>Personal Information</Text>
          <View style={styles.modalCloseButton} />
        </View>
        <ScrollView style={styles.modalContent} showsVerticalScrollIndicator={false}>
          <View style={styles.piAvatarRow}>
            <View style={styles.piAvatar}>
              <Text style={styles.piAvatarText}>{user?.name?.charAt(0)?.toUpperCase()}</Text>
            </View>
            <View>
              <Text style={styles.piName}>{user?.name}</Text>
              <Text style={styles.piEmail}>{user?.email}</Text>
            </View>
          </View>
          {fields.map((f, i) =>
            f.value ? (
              <View key={i} style={styles.piField}>
                <View style={styles.piFieldIcon}>
                  <Ionicons name={f.icon} size={18} color="#3B82F6" />
                </View>
                <View style={styles.piFieldContent}>
                  <Text style={styles.piFieldLabel}>{f.label}</Text>
                  <Text style={styles.piFieldValue}>{f.value}</Text>
                </View>
              </View>
            ) : null
          )}
          <View style={styles.piNote}>
            <Ionicons name="information-circle-outline" size={16} color="#6B7280" />
            <Text style={styles.piNoteText}>
              To update your personal details, contact your program coordinator or mentor.
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  )
}

// ─── Notifications Modal ──────────────────────────────────────────────────────
function NotificationsModal({ visible, onClose }) {
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    if (visible) {
      loadNotifications()
    }
  }, [visible])

  const loadNotifications = async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const response = await notificationsAPI.getNotifications({ page: 1, limit: 50 })
      const data = response.data?.data || []
      setNotifications(Array.isArray(data) ? data : [])
    } catch (error) {
      console.error('Failed to load notifications:', error)
      Alert.alert('Error', 'Failed to load notifications')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  const handleMarkAsRead = async (id) => {
    try {
      await notificationsAPI.markAsRead(id)
      setNotifications(prev => prev.map(n => n._id === id ? { ...n, isRead: true } : n))
    } catch (error) {
      console.error('Failed to mark as read:', error)
    }
  }

  const handleMarkAllAsRead = async () => {
    try {
      await notificationsAPI.markAllAsRead()
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })))
      Alert.alert('Success', 'All notifications marked as read')
    } catch (error) {
      console.error('Failed to mark all as read:', error)
      Alert.alert('Error', 'Failed to mark all as read')
    }
  }

  const handleRefresh = () => {
    setRefreshing(true)
    loadNotifications(true)
  }

  const formatNotificationTime = (dateString) => {
    if (!dateString) return ''
    const date = new Date(dateString)
    const now = new Date()
    const diffMs = now - date
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    if (diffMins < 1) return 'Just now'
    if (diffMins < 60) return `${diffMins}m ago`
    if (diffHours < 24) return `${diffHours}h ago`
    if (diffDays < 7) return `${diffDays}d ago`
    return date.toLocaleDateString()
  }

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'well_approved': return 'checkmark-circle'
      case 'well_rejected': return 'close-circle'
      case 'well_submitted': return 'document-text'
      case 'honorarium_paid': return 'cash'
      case 'mentor_assigned': return 'person-add'
      default: return 'notifications'
    }
  }

  const getNotificationColor = (type) => {
    switch (type) {
      case 'well_approved': return '#10B981'
      case 'well_rejected': return '#EF4444'
      case 'well_submitted': return '#3B82F6'
      case 'honorarium_paid': return '#F59E0B'
      case 'mentor_assigned': return '#8B5CF6'
      default: return '#6B7280'
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.modalContainer}>
        <View style={styles.modalHeader}>
          <TouchableOpacity onPress={onClose} style={styles.modalCloseButton}>
            <Ionicons name="close" size={24} color="#6B7280" />
          </TouchableOpacity>
          <Text style={styles.modalTitle}>Notifications</Text>
          <TouchableOpacity onPress={handleMarkAllAsRead} style={styles.modalCloseButton}>
            <Ionicons name="checkmark-done" size={24} color="#3B82F6" />
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#3B82F6" />
            <Text style={styles.loadingText}>Loading notifications...</Text>
          </View>
        ) : notifications.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="notifications-off-outline" size={64} color="#D1D5DB" />
            <Text style={styles.emptyText}>No notifications yet</Text>
            <Text style={styles.emptySubtext}>You'll see updates about your wells here</Text>
          </View>
        ) : (
          <FlatList
            data={notifications}
            keyExtractor={(item) => item._id}
            refreshing={refreshing}
            onRefresh={handleRefresh}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.notificationItem, !item.isRead && styles.notificationUnread]}
                onPress={() => !item.isRead && handleMarkAsRead(item._id)}
              >
                <View style={[styles.notificationIcon, { backgroundColor: `${getNotificationColor(item.type)}20` }]}>
                  <Ionicons name={getNotificationIcon(item.type)} size={24} color={getNotificationColor(item.type)} />
                </View>
                <View style={styles.notificationContent}>
                  <Text style={styles.notificationTitle}>{item.title}</Text>
                  <Text style={styles.notificationMessage}>{item.message}</Text>
                  <Text style={styles.notificationTime}>{formatNotificationTime(item.createdAt)}</Text>
                </View>
                {!item.isRead && <View style={styles.unreadDot} />}
              </TouchableOpacity>
            )}
            contentContainerStyle={styles.notificationsList}
          />
        )}
      </SafeAreaView>
    </Modal>
  )
}

// ─── Help & Support Modal ─────────────────────────────────────────────────────
function HelpModal({ visible, onClose }) {
  const [openIndex, setOpenIndex] = useState(null)
  const faqs = [
    { q: 'How do I document a well?',      a: 'Go to "My Wells" → tap + → fill in details → capture 4 photos → optionally record a video → submit for review.' },
    { q: 'How many wells can I submit?',   a: 'Each student can submit up to 5 wells as part of the MoHUA internship program.' },
    { q: 'Why was my well rejected?',      a: 'Check mentor remarks on the well details screen. Common reasons: insufficient photos, wrong location, or missing info.' },
    { q: 'When will I get my honorarium?', a: 'Honorarium is processed after your mentor approves your wells. Payment goes to your registered bank account.' },
    { q: 'What if GPS is not working?',    a: 'Enable location services: Phone Settings → Apps → this app → Permissions → Location → Allow.' },
    { q: 'Can I edit a submitted well?',   a: 'Once submitted, wells cannot be edited. Contact your mentor if corrections are needed.' },
  ]
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.modalContainer} edges={['bottom']}>
        <View style={styles.modalHeader}>
          <TouchableOpacity style={styles.modalCloseButton} onPress={onClose}>
            <Ionicons name="close" size={24} color="#6B7280" />
          </TouchableOpacity>
          <Text style={styles.modalTitle}>Help & Support</Text>
          <View style={styles.modalCloseButton} />
        </View>
        <ScrollView style={styles.modalContent} showsVerticalScrollIndicator={false}>
          <Text style={styles.sectionLabel}>CONTACT US</Text>
          <View style={styles.contactGrid}>
            <TouchableOpacity style={styles.contactCard} onPress={() => Linking.openURL('mailto:support@mohua.gov.in')}>
              <View style={[styles.contactIcon, { backgroundColor: '#EBF4FF' }]}>
                <Ionicons name="mail" size={24} color="#3B82F6" />
              </View>
              <Text style={styles.contactLabel}>Email Support</Text>
              <Text style={styles.contactSub}>support@mohua.gov.in</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.contactCard} onPress={() => Linking.openURL('tel:+911800112600')}>
              <View style={[styles.contactIcon, { backgroundColor: '#ECFDF5' }]}>
                <Ionicons name="call" size={24} color="#10B981" />
              </View>
              <Text style={styles.contactLabel}>Helpline</Text>
              <Text style={styles.contactSub}>1800-11-2600</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.sectionLabel}>FREQUENTLY ASKED QUESTIONS</Text>
          {faqs.map((item, i) => (
            <TouchableOpacity key={i} style={styles.faqItem} onPress={() => setOpenIndex(openIndex === i ? null : i)} activeOpacity={0.8}>
              <View style={styles.faqHeader}>
                <Text style={styles.faqQuestion}>{item.q}</Text>
                <Ionicons name={openIndex === i ? 'chevron-up' : 'chevron-down'} size={18} color="#6B7280" />
              </View>
              {openIndex === i && <Text style={styles.faqAnswer}>{item.a}</Text>}
            </TouchableOpacity>
          ))}
          <View style={styles.noteBox}>
            <Ionicons name="people" size={16} color="#6B7280" />
            <Text style={styles.noteBoxText}>For urgent issues, contact your assigned mentor or institution coordinator directly.</Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  )
}

// ─── Main ProfileScreen ───────────────────────────────────────────────────────
export default function ProfileScreen() {
  const { user, logout } = useAuth()
  const [modal, setModal] = useState(null) // null | 'info' | 'notif' | 'help'
  const [studentStats, setStudentStats] = useState(null)

  const submittedWells = user?.role === 'student'
    ? Number(studentStats?.total ?? user?.wellsSubmitted ?? 0)
    : Number(user?.wellsSubmitted ?? 0)
  const remainingWells = user?.role === 'student'
    ? Math.max(0, Number(studentStats?.remaining ?? (5 - submittedWells)))
    : Math.max(0, 5 - submittedWells)

  const loadStudentStats = useCallback(async () => {
    if (user?.role !== 'student') return
    try {
      const response = await dashboardAPI.getStudentDashboard()
      const wells = response.data?.data?.dashboard?.wells
      if (wells) {
        setStudentStats({
          total: Number(wells.total) || 0,
          remaining: Number(wells.remaining) || 0,
        })
      }
    } catch (error) {
      console.error('Failed to load profile well stats:', error?.message || error)
    }
  }, [user?.role])

  useFocusEffect(
    useCallback(() => {
      loadStudentStats()
    }, [loadStudentStats])
  )

  const handleLogout = () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Logout', style: 'destructive', onPress: logout },
      ]
    )
  }

  const menuItems = [
    { icon: 'person-outline',           color: '#3B82F6', title: 'Personal Information', subtitle: 'View your profile details',          onPress: () => setModal('info') },
    { icon: 'notifications-outline',    color: '#F59E0B', title: 'Notifications',        subtitle: 'Manage notification preferences',     onPress: () => setModal('notif') },
    { icon: 'help-circle-outline',      color: '#10B981', title: 'Help & Support',       subtitle: 'FAQ and contact support',             onPress: () => setModal('help') },
  ]

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {/* Profile Header */}
        <View style={styles.profileHeader}>
          <View style={styles.avatarContainer}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{user?.name?.charAt(0)?.toUpperCase()}</Text>
            </View>
          </View>
          <Text style={styles.userName}>{user?.name}</Text>
          <Text style={styles.userEmail}>{user?.email}</Text>
          <Text style={styles.userRole}>{user?.role?.toUpperCase()}</Text>
          {user?.internshipId && (
            <View style={styles.internshipBadge}>
              <Ionicons name="school" size={16} color="#3B82F6" />
              <Text style={styles.internshipText}>ID: {user.internshipId}</Text>
            </View>
          )}
          {/* Stats — only shown for students who submit wells */}
          {user?.role === 'student' && (
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{submittedWells}</Text>
              <Text style={styles.statLabel}>Submitted</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{remainingWells}</Text>
              <Text style={styles.statLabel}>Remaining</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{user?.institutionId ? '✓' : '—'}</Text>
              <Text style={styles.statLabel}>Institution</Text>
            </View>
          </View>
          )}
          {/* For admin / mentor just show Institution badge */}
          {user?.role !== 'student' && (
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{user?.institutionId ? '✓' : '—'}</Text>
              <Text style={styles.statLabel}>Institution</Text>
            </View>
          </View>
          )}
        </View>

        {/* Menu */}
        <View style={styles.menuSection}>
          {menuItems.map((item, index) => (
            <TouchableOpacity
              key={index}
              style={[styles.menuItem, index === menuItems.length - 1 && styles.menuItemLast]}
              onPress={item.onPress}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIcon, { backgroundColor: item.color + '18' }]}>
                <Ionicons name={item.icon} size={22} color={item.color} />
              </View>
              <View style={styles.menuContent}>
                <Text style={styles.menuTitle}>{item.title}</Text>
                <Text style={styles.menuSubtitle}>{item.subtitle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#D1D5DB" />
            </TouchableOpacity>
          ))}
        </View>

        {/* Logout */}
        <View style={styles.logoutSection}>
          <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
            <Ionicons name="log-out-outline" size={20} color="#EF4444" />
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.appInfo}>
          <Text style={styles.appInfoText}>MoHUA Well Documentation System</Text>
          <Text style={styles.versionText}>Version 1.0.0</Text>
        </View>
      </ScrollView>

      {/* All Modals */}
      <PersonalInfoModal visible={modal === 'info'}     user={user} submittedWells={submittedWells} onClose={() => setModal(null)} />
      <NotificationsModal  visible={modal === 'notif'}  onClose={() => setModal(null)} />
      <HelpModal           visible={modal === 'help'}   onClose={() => setModal(null)} />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  // Container
  container:  { flex: 1, backgroundColor: '#f8fafc' },
  scrollView: { flex: 1 },

  // Profile Header
  profileHeader: { 
    backgroundColor: '#fff', 
    alignItems: 'center', 
    paddingTop: 32,
    paddingBottom: 28, 
    paddingHorizontal: 20, 
    borderBottomWidth: 1, 
    borderBottomColor: '#E5E7EB' 
  },
  avatarContainer: { marginBottom: 16 },
  avatar: { 
    width: 88, 
    height: 88, 
    borderRadius: 44, 
    backgroundColor: '#3B82F6', 
    justifyContent: 'center', 
    alignItems: 'center', 
    shadowColor: '#3B82F6', 
    shadowOffset: { width: 0, height: 4 }, 
    shadowOpacity: 0.3, 
    shadowRadius: 8, 
    elevation: 6 
  },
  avatarText: { color: '#fff', fontSize: 36, fontWeight: 'bold' },
  userName:   { 
    fontSize: 24, 
    fontWeight: 'bold', 
    color: '#1F2937', 
    marginBottom: 6,
    textAlign: 'center',
    paddingHorizontal: 20
  },
  userEmail:  { 
    fontSize: 15, 
    color: '#6B7280', 
    marginBottom: 10,
    textAlign: 'center'
  },
  userRole:   { 
    fontSize: 11, 
    color: '#3B82F6', 
    fontWeight: '700', 
    backgroundColor: '#EBF4FF', 
    paddingHorizontal: 14, 
    paddingVertical: 5, 
    borderRadius: 12, 
    marginBottom: 14, 
    letterSpacing: 1 
  },
  internshipBadge: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#F0F9FF', 
    paddingHorizontal: 14, 
    paddingVertical: 7, 
    borderRadius: 16, 
    borderWidth: 1, 
    borderColor: '#BFDBFE', 
    marginBottom: 18 
  },
  internshipText: { 
    fontSize: 13, 
    color: '#3B82F6', 
    fontWeight: '600', 
    marginLeft: 6 
  },
  statsRow:    { flexDirection: 'row', marginTop: 4 },
  statDivider: { width: 1, backgroundColor: '#E5E7EB', marginHorizontal: 20 },
  statItem:    { alignItems: 'center' },
  statValue:   { fontSize: 20, fontWeight: 'bold', color: '#1F2937' },
  statLabel:   { fontSize: 11, color: '#9CA3AF', marginTop: 2 },

  // Menu
  menuSection: { backgroundColor: '#fff', marginTop: 16, marginHorizontal: 16, borderRadius: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 3 },
  menuItem:    { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  menuItemLast:{ borderBottomWidth: 0 },
  menuIcon:    { width: 40, height: 40, borderRadius: 10, justifyContent: 'center', alignItems: 'center', marginRight: 14 },
  menuContent: { flex: 1 },
  menuTitle:   { fontSize: 15, fontWeight: '600', color: '#1F2937', marginBottom: 2 },
  menuSubtitle:{ fontSize: 13, color: '#9CA3AF' },

  // Logout
  logoutSection: { paddingHorizontal: 16, paddingVertical: 20 },
  logoutButton:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', borderRadius: 12, paddingVertical: 14, borderWidth: 1.5, borderColor: '#FECACA', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 3 },
  logoutText:    { fontSize: 16, fontWeight: '600', color: '#EF4444', marginLeft: 8 },

  // App Info
  appInfo:     { alignItems: 'center', paddingVertical: 20, paddingBottom: 40 },
  appInfoText: { fontSize: 13, color: '#9CA3AF', marginBottom: 4 },
  versionText: { fontSize: 12, color: '#C4C4C4' },

  // Modal shared
  modalContainer: { flex: 1, backgroundColor: '#fff' },
  modalHeader:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  modalCloseButton: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
  modalTitle:     { fontSize: 18, fontWeight: '700', color: '#1F2937' },
  modalContent:   { flex: 1, padding: 20 },
  sectionLabel:   { fontSize: 11, fontWeight: '700', color: '#9CA3AF', letterSpacing: 1, marginBottom: 12, marginTop: 4 },

  // Personal Info
  piAvatarRow:    { flexDirection: 'row', alignItems: 'center', marginBottom: 24, gap: 16 },
  piAvatar:       { width: 56, height: 56, borderRadius: 28, backgroundColor: '#3B82F6', justifyContent: 'center', alignItems: 'center' },
  piAvatarText:   { color: '#fff', fontSize: 24, fontWeight: 'bold' },
  piName:         { fontSize: 18, fontWeight: '700', color: '#1F2937' },
  piEmail:        { fontSize: 14, color: '#6B7280', marginTop: 2 },
  piField:        { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F9FAFB', borderRadius: 10, padding: 14, marginBottom: 10 },
  piFieldIcon:    { width: 36, height: 36, borderRadius: 18, backgroundColor: '#EBF4FF', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  piFieldContent: { flex: 1 },
  piFieldLabel:   { fontSize: 11, color: '#9CA3AF', fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  piFieldValue:   { fontSize: 15, color: '#1F2937', fontWeight: '500', marginTop: 2 },
  piNote:         { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: '#F9FAFB', borderRadius: 10, padding: 14, marginTop: 8 },
  piNoteText:     { flex: 1, fontSize: 13, color: '#6B7280', lineHeight: 18 },

  // Change Password
  inputGroup:     { marginBottom: 16 },
  inputLabel:     { fontSize: 14, fontWeight: '600', color: '#374151', marginBottom: 8 },
  input:          { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: '#1F2937', backgroundColor: '#fff' },
  passwordRow:    { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, backgroundColor: '#fff' },
  passwordInput:  { flex: 1, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: '#1F2937' },
  eyeBtn:         { padding: 12 },
  strengthBar:    { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 8, marginBottom: 8 },
  strengthText:   { fontSize: 13, fontWeight: '500' },
  saveButton:     { backgroundColor: '#3B82F6', borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginTop: 8 },
  saveButtonDisabled: { backgroundColor: '#93C5FD' },
  saveButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  // Notifications
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  loadingText: { marginTop: 12, fontSize: 14, color: '#6B7280' },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  emptyText: { marginTop: 16, fontSize: 16, fontWeight: '600', color: '#374151' },
  emptySubtext: { marginTop: 8, fontSize: 14, color: '#6B7280', textAlign: 'center' },
  notificationsList: { padding: 16 },
  notificationItem: { flexDirection: 'row', alignItems: 'flex-start', padding: 16, backgroundColor: '#fff', borderRadius: 12, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2, elevation: 2 },
  notificationUnread: { backgroundColor: '#EFF6FF', borderLeftWidth: 3, borderLeftColor: '#3B82F6' },
  notificationIcon: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  notificationContent: { flex: 1 },
  notificationTitle: { fontSize: 14, fontWeight: '600', color: '#111827', marginBottom: 4 },
  notificationMessage: { fontSize: 13, color: '#6B7280', marginBottom: 6, lineHeight: 18 },
  notificationTime: { fontSize: 11, color: '#9CA3AF' },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#3B82F6', marginLeft: 8 },
  notifContent: { flex: 1 },
  notifTitle:   { fontSize: 15, fontWeight: '600', color: '#1F2937' },
  notifSub:     { fontSize: 13, color: '#9CA3AF', marginTop: 2 },

  // Help
  contactGrid:  { flexDirection: 'row', gap: 12, marginBottom: 24 },
  contactCard:  { flex: 1, backgroundColor: '#F9FAFB', borderRadius: 12, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: '#E5E7EB' },
  contactIcon:  { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  contactLabel: { fontSize: 13, fontWeight: '700', color: '#1F2937', marginBottom: 4 },
  contactSub:   { fontSize: 11, color: '#6B7280', textAlign: 'center' },
  faqItem:      { backgroundColor: '#F9FAFB', borderRadius: 10, padding: 16, marginBottom: 8, borderWidth: 1, borderColor: '#E5E7EB' },
  faqHeader:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  faqQuestion:  { flex: 1, fontSize: 14, fontWeight: '600', color: '#1F2937', paddingRight: 8 },
  faqAnswer:    { fontSize: 14, color: '#6B7280', lineHeight: 20, marginTop: 10 },
  noteBox:      { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: '#F0F9FF', borderRadius: 10, padding: 14, marginTop: 16 },
  noteBoxText:  { flex: 1, fontSize: 13, color: '#6B7280', lineHeight: 18 },

})
