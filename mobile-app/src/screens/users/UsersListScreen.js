import React, { useState, useCallback } from 'react'
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  TextInput, RefreshControl, Alert, ActivityIndicator,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'
import { usersAPI } from '../../config/api'

const ROLE_TABS = [
  { value: 'all', label: 'All' },
  { value: 'student', label: 'Students' },
  { value: 'mentor', label: 'Mentors' },
  { value: 'admin', label: 'Admins' },
]

const ROLE_COLORS = {
  student: '#3B82F6',
  mentor: '#8B5CF6',
  admin: '#EF4444',
  superadmin: '#F59E0B',
}

export default function UsersListScreen({ navigation }) {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [togglingId, setTogglingId] = useState(null)

  useFocusEffect(
    useCallback(() => { loadUsers() }, [roleFilter])
  )

  const loadUsers = async () => {
    try {
      setLoading(true)
      const params = {}
      if (roleFilter !== 'all') params.role = roleFilter
      if (search) params.search = search
      const response = await usersAPI.getUsers(params)
      if (response.data.success) {
        const d = response.data.data
        setUsers(d?.users || d || [])
      }
    } catch (error) {
      console.error('Users load error:', error.message)
      Alert.alert('Error', 'Failed to load users')
    } finally {
      setLoading(false)
    }
  }

  const onRefresh = async () => {
    setRefreshing(true)
    await loadUsers()
    setRefreshing(false)
  }

  const handleToggleActive = async (userId, isActive) => {
    setTogglingId(userId)
    try {
      let response
      if (isActive) {
        response = await usersAPI.deactivateUser(userId)
      } else {
        response = await usersAPI.activateUser(userId)
      }
      setUsers(prev => prev.map(u => u._id === userId ? { ...u, isActive: !u.isActive } : u))
      Alert.alert('Success', response?.data?.message || 'User status updated successfully')
    } catch (error) {
      Alert.alert('Error', 'Failed to update user status')
    } finally {
      setTogglingId(null)
    }
  }

  const filteredUsers = users.filter(u =>
    !search ||
    u.name?.toLowerCase().includes(search.toLowerCase()) ||
    u.email?.toLowerCase().includes(search.toLowerCase())
  )

  const renderUser = ({ item }) => {
    const roleColor = ROLE_COLORS[item.role] || '#6B7280'
    const isToggling = togglingId === item._id

    return (
      <TouchableOpacity
        style={styles.userCard}
        onPress={() => navigation.navigate('UserDetails', { userId: item._id })}
        activeOpacity={0.8}
      >
        <View style={[styles.avatar, { backgroundColor: roleColor + '20' }]}>
          <Text style={[styles.avatarText, { color: roleColor }]}>
            {item.name?.[0]?.toUpperCase() || '?'}
          </Text>
        </View>
        <View style={styles.userInfo}>
          <Text style={styles.userName}>{item.name || '—'}</Text>
          <Text style={styles.userEmail}>{item.email}</Text>
          <View style={styles.metaRow}>
            <View style={[styles.roleBadge, { backgroundColor: roleColor + '20' }]}>
              <Text style={[styles.roleText, { color: roleColor }]}>{item.role}</Text>
            </View>
            {item.institution && (
              <Text style={styles.instText} numberOfLines={1}>{item.institution}</Text>
            )}
          </View>
        </View>
        <View style={styles.cardActions}>
          <TouchableOpacity
            style={[styles.toggleBtn, item.isActive !== false ? styles.toggleActive : styles.toggleInactive]}
            onPress={(e) => { e.stopPropagation(); handleToggleActive(item._id, item.isActive !== false) }}
            disabled={isToggling}
          >
            {isToggling ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons
                name={item.isActive !== false ? 'checkmark' : 'close'}
                size={14}
                color="#fff"
              />
            )}
          </TouchableOpacity>
          <Ionicons name="chevron-forward" size={16} color="#D1D5DB" />
        </View>
      </TouchableOpacity>
    )
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Users</Text>
        <TouchableOpacity style={styles.refreshBtn} onPress={onRefresh}>
          <Ionicons name="refresh-outline" size={20} color="#3B82F6" />
        </TouchableOpacity>
      </View>

      {/* Search */}
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={18} color="#9CA3AF" />
        <TextInput
          style={styles.searchInput}
          placeholder="Search users..."
          placeholderTextColor="#9CA3AF"
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
          onSubmitEditing={loadUsers}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => { setSearch(''); loadUsers() }}>
            <Ionicons name="close-circle" size={18} color="#9CA3AF" />
          </TouchableOpacity>
        )}
      </View>

      {/* Role filter */}
      <View style={styles.roleRow}>
        {ROLE_TABS.map(tab => (
          <TouchableOpacity
            key={tab.value}
            style={[styles.roleTab, roleFilter === tab.value && styles.roleTabActive]}
            onPress={() => setRoleFilter(tab.value)}
          >
            <Text style={[styles.roleTabText, roleFilter === tab.value && styles.roleTabTextActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading && users.length === 0 ? (
        <ActivityIndicator size="large" color="#3B82F6" style={{ marginTop: 60 }} />
      ) : (
        <FlatList
          data={filteredUsers}
          renderItem={renderUser}
          keyExtractor={(item) => item._id}
          contentContainerStyle={styles.listContainer}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="people-outline" size={56} color="#D1D5DB" />
              <Text style={styles.emptyText}>No users found</Text>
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
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 14, backgroundColor: '#fff',
    borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
  },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#111827' },
  refreshBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#EFF6FF', justifyContent: 'center', alignItems: 'center' },
  searchBox: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    margin: 16, marginBottom: 8, paddingHorizontal: 14, paddingVertical: 10,
    backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB',
  },
  searchInput: { flex: 1, fontSize: 14, color: '#111827' },
  roleRow: { flexDirection: 'row', paddingHorizontal: 16, gap: 8, marginBottom: 8 },
  roleTab: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: '#F3F4F6' },
  roleTabActive: { backgroundColor: '#2563EB' },
  roleTabText: { fontSize: 12, fontWeight: '600', color: '#6B7280' },
  roleTabTextActive: { color: '#fff' },
  listContainer: { paddingHorizontal: 16, paddingVertical: 4 },
  userCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 8,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 3, elevation: 2,
  },
  avatar: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontSize: 18, fontWeight: '800' },
  userInfo: { flex: 1 },
  userName: { fontSize: 14, fontWeight: '700', color: '#111827' },
  userEmail: { fontSize: 12, color: '#6B7280', marginTop: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  roleBadge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  roleText: { fontSize: 10, fontWeight: '700', textTransform: 'capitalize' },
  instText: { fontSize: 10, color: '#9CA3AF', flex: 1 },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  toggleBtn: { width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  toggleActive: { backgroundColor: '#10B981' },
  toggleInactive: { backgroundColor: '#EF4444' },
  empty: { alignItems: 'center', paddingTop: 60 },
  emptyText: { fontSize: 15, color: '#9CA3AF', marginTop: 10 },
})
