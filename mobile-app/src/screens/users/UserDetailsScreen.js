import React, { useState, useEffect } from 'react'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  Alert, ActivityIndicator,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { usersAPI } from '../../config/api'

const ROLE_COLORS = {
  student: '#3B82F6',
  mentor: '#8B5CF6',
  admin: '#EF4444',
  superadmin: '#F59E0B',
}

export default function UserDetailsScreen({ route, navigation }) {
  const { userId } = route.params
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [toggling, setToggling] = useState(false)

  useEffect(() => {
    loadUser()
  }, [userId])

  const loadUser = async () => {
    try {
      setLoading(true)
      const response = await usersAPI.getUser(userId)
      if (response.data.success) {
        setUser(response.data.data?.user || response.data.data)
      }
    } catch (error) {
      console.error('User load error:', error.message)
      Alert.alert('Error', 'Failed to load user details')
      navigation.goBack()
    } finally {
      setLoading(false)
    }
  }

  const handleToggleActive = async () => {
    const action = user.isActive !== false ? 'deactivate' : 'activate'
    Alert.alert(
      `${action.charAt(0).toUpperCase() + action.slice(1)} User`,
      `Are you sure you want to ${action} ${user.name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: action.charAt(0).toUpperCase() + action.slice(1),
          style: action === 'deactivate' ? 'destructive' : 'default',
          onPress: async () => {
            setToggling(true)
            try {
              let response
              if (user.isActive !== false) {
                response = await usersAPI.deactivateUser(userId)
              } else {
                response = await usersAPI.activateUser(userId)
              }
              setUser(prev => ({ ...prev, isActive: !prev.isActive }))
              Alert.alert('Success', response?.data?.message || `User ${action}d successfully`)
            } catch (error) {
              Alert.alert('Error', `Failed to ${action} user`)
            } finally {
              setToggling(false)
            }
          },
        },
      ]
    )
  }

  const InfoRow = ({ icon, label, value, color }) => (
    <View style={styles.infoRow}>
      <View style={styles.infoIconBox}>
        <Ionicons name={icon} size={16} color={color || '#6B7280'} />
      </View>
      <View style={styles.infoContent}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value || '—'}</Text>
      </View>
    </View>
  )

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ActivityIndicator size="large" color="#3B82F6" style={{ marginTop: 100 }} />
      </SafeAreaView>
    )
  }

  if (!user) return null

  const roleColor = ROLE_COLORS[user.role] || '#6B7280'
  const isActive = user.isActive !== false

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#374151" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>User Details</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Profile banner */}
        <View style={styles.profileBanner}>
          <View style={[styles.bigAvatar, { backgroundColor: roleColor + '20' }]}>
            <Text style={[styles.bigAvatarText, { color: roleColor }]}>
              {user.name?.[0]?.toUpperCase() || '?'}
            </Text>
          </View>
          <Text style={styles.userName}>{user.name}</Text>
          <Text style={styles.userEmail}>{user.email}</Text>
          <View style={styles.badgeRow}>
            <View style={[styles.roleBadge, { backgroundColor: roleColor + '20' }]}>
              <Text style={[styles.roleText, { color: roleColor }]}>{user.role}</Text>
            </View>
            <View style={[styles.statusBadge, { backgroundColor: isActive ? '#ECFDF5' : '#FEF2F2' }]}>
              <View style={[styles.statusDot, { backgroundColor: isActive ? '#10B981' : '#EF4444' }]} />
              <Text style={[styles.statusText, { color: isActive ? '#065F46' : '#991B1B' }]}>
                {isActive ? 'Active' : 'Inactive'}
              </Text>
            </View>
          </View>
        </View>

        {/* Details */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Personal Information</Text>
          <InfoRow icon="person-outline" label="Full Name" value={user.name} />
          <InfoRow icon="mail-outline" label="Email" value={user.email} />
          <InfoRow icon="call-outline" label="Phone" value={user.phone} />
          <InfoRow icon="school-outline" label="Institution" value={user.institution || user.institutionName} />
          <InfoRow icon="location-outline" label="Location" value={[user.district, user.state].filter(Boolean).join(', ')} />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Account Information</Text>
          <InfoRow icon="key-outline" label="Role" value={user.role} color={roleColor} />
          <InfoRow icon="calendar-outline" label="Joined" value={user.createdAt ? new Date(user.createdAt).toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' }) : null} />
          <InfoRow icon="time-outline" label="Last Updated" value={user.updatedAt ? new Date(user.updatedAt).toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' }) : null} />
          {user.mentorId && <InfoRow icon="person-outline" label="Mentor" value={user.mentorId?.name || user.mentorId} />}
        </View>

        {/* Stats */}
        {(user.wellsCount != null || user.approvedWells != null || user.studentsCount != null) && (
          <View style={styles.statsSection}>
            <Text style={styles.sectionTitle}>Stats</Text>
            <View style={styles.statsGrid}>
              {user.wellsCount != null && (
                <View style={styles.statBox}>
                  <Text style={styles.statNum}>{user.wellsCount}</Text>
                  <Text style={styles.statLabel}>Total Wells</Text>
                </View>
              )}
              {user.approvedWells != null && (
                <View style={styles.statBox}>
                  <Text style={[styles.statNum, { color: '#16A34A' }]}>{user.approvedWells}</Text>
                  <Text style={styles.statLabel}>Approved</Text>
                </View>
              )}
              {user.studentsCount != null && (
                <View style={styles.statBox}>
                  <Text style={[styles.statNum, { color: '#8B5CF6' }]}>{user.studentsCount}</Text>
                  <Text style={styles.statLabel}>Students</Text>
                </View>
              )}
            </View>
          </View>
        )}

        {/* Actions */}
        <View style={styles.actionsSection}>
          <TouchableOpacity
            style={[styles.toggleBtn, isActive ? styles.deactivateBtn : styles.activateBtn, toggling && { opacity: 0.6 }]}
            onPress={handleToggleActive}
            disabled={toggling}
          >
            {toggling ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <Ionicons name={isActive ? 'ban-outline' : 'checkmark-circle-outline'} size={18} color="#fff" />
                <Text style={styles.toggleBtnText}>
                  {isActive ? 'Deactivate User' : 'Activate User'}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        <View style={{ height: 32 }} />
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
  backBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#111827' },
  profileBanner: { alignItems: 'center', backgroundColor: '#fff', paddingVertical: 28, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  bigAvatar: { width: 80, height: 80, borderRadius: 40, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  bigAvatarText: { fontSize: 32, fontWeight: '800' },
  userName: { fontSize: 20, fontWeight: '700', color: '#111827', marginBottom: 4 },
  userEmail: { fontSize: 14, color: '#6B7280', marginBottom: 12 },
  badgeRow: { flexDirection: 'row', gap: 8 },
  roleBadge: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 },
  roleText: { fontSize: 12, fontWeight: '700', textTransform: 'capitalize' },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 12, fontWeight: '600' },
  section: { backgroundColor: '#fff', marginHorizontal: 16, marginTop: 16, borderRadius: 14, padding: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 2 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: '#6B7280', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F9FAFB' },
  infoIconBox: { width: 32, height: 32, borderRadius: 8, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center' },
  infoContent: { flex: 1 },
  infoLabel: { fontSize: 11, color: '#9CA3AF', marginBottom: 2 },
  infoValue: { fontSize: 14, color: '#111827', fontWeight: '500' },
  statsSection: { backgroundColor: '#fff', marginHorizontal: 16, marginTop: 16, borderRadius: 14, padding: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 2 },
  statsGrid: { flexDirection: 'row', justifyContent: 'space-around' },
  statBox: { alignItems: 'center' },
  statNum: { fontSize: 24, fontWeight: '800', color: '#1D4ED8' },
  statLabel: { fontSize: 11, color: '#9CA3AF', marginTop: 2 },
  actionsSection: { paddingHorizontal: 16, marginTop: 20 },
  toggleBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderRadius: 12, paddingVertical: 14 },
  deactivateBtn: { backgroundColor: '#EF4444' },
  activateBtn: { backgroundColor: '#16A34A' },
  toggleBtnText: { fontSize: 15, fontWeight: '700', color: '#fff' },
})
