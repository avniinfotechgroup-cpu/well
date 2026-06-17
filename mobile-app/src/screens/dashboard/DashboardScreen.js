import React, { useState, useCallback, useRef, useEffect } from 'react'
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  Alert,
  Dimensions,
  TextInput,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'

import { useAuth } from '../../contexts/AuthContext'
import { dashboardAPI } from '../../config/api'

const { width } = Dimensions.get('window')
const SHOW_DOCUMENT_NEW_WELL = true // ✅ ENABLED

export default function DashboardScreen({ navigation }) {
  const { user } = useAuth()
  const [dashboardData, setDashboardData] = useState(null)
  const [refreshing, setRefreshing] = useState(false)
  const isPolling = useRef(false)
  
  // ✅ NEW: Tab navigation state
  const [activeTab, setActiveTab] = useState('dashboard')
  
  // ✅ NEW: Search & Filter state
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedFilter, setSelectedFilter] = useState('all')
  const [filteredWells, setFilteredWells] = useState([])
  const [allWells, setAllWells] = useState([])
  const [mentor, setMentor] = useState(null)

  // Reload whenever screen comes into focus
  useFocusEffect(
    useCallback(() => {
      isPolling.current = false
      loadDashboard()
      // Poll every 30 s so approvals / earnings update in real-time
      const interval = setInterval(() => {
        isPolling.current = true
        loadDashboard()
      }, 30000)
      return () => clearInterval(interval)
    }, [])
  )

  const loadDashboard = async () => {
    try {
      const response = await dashboardAPI.getStudentDashboard()
      if (response.data.success) {
        const dashboard = response.data.data.dashboard
        setDashboardData(dashboard)
        
        // ✅ NEW: Set mentor and wells data
        setMentor(dashboard.student?.mentor || null)
        const recentWellsData = dashboard.recentWells || []
        setAllWells(recentWellsData)
        setFilteredWells(recentWellsData)
      }
    } catch (error) {
      // Don't spam alerts on background polls
      if (!isPolling.current) {
        Alert.alert('Error', 'Failed to load dashboard data')
      }
    } finally {
      // Loading handled by refreshing state
    }
  }

  const onRefresh = async () => {
    setRefreshing(true)
    await loadDashboard()
    setRefreshing(false)
  }

  // ✅ NEW: Filter wells based on search and filter
  useEffect(() => {
    let filtered = allWells
    if (selectedFilter !== 'all') {
      filtered = filtered.filter(w => w.mentorApprovalStatus === selectedFilter)
    }
    if (searchTerm) {
      filtered = filtered.filter(w => 
        w.address?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        w.state?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        w.district?.toLowerCase().includes(searchTerm.toLowerCase())
      )
    }
    setFilteredWells(filtered)
  }, [selectedFilter, searchTerm, allWells])

  const stats = dashboardData ? (() => {
    const totalWells = Number(dashboardData.wells?.total) || 0;
    const approvedWells = Number(dashboardData.wells?.approved) || 0;
    const pendingWells = Number(dashboardData.wells?.pending) || 0;
    const rejectedWells = Number(dashboardData.wells?.rejected) || 0;
    const remainingWells = Number(dashboardData.wells?.remaining ?? 20);
    // Earnings = approvedWells × ₹200. Never show positive earnings if 0 approved.
    const totalEarnings = approvedWells > 0
      ? (Number(dashboardData.honorarium?.totalEarned) || approvedWells * 200)
      : 0;
    return { totalWells, approvedWells, pendingWells, rejectedWells, remainingWells, totalEarnings };
  })() : {
    totalWells: 0,
    approvedWells: 0,
    pendingWells: 0,
    rejectedWells: 0,
    remainingWells: 20,
    totalEarnings: 0
  };

  const progressPercentage = dashboardData
    ? Math.max(0, Math.min(100,
        dashboardData.progress?.submissionProgress ?? ((20 - stats.remainingWells) / 20) * 100
      ))
    : 0

  const statusCards = [
    {
      title: 'Wells Submitted',
      value: stats.totalWells,
      icon: 'location',
      color: '#3B82F6',
      bgColor: '#EBF4FF',
      subtitle: `${stats.remainingWells} remaining`
    },
    {
      title: 'Approved',
      value: stats.approvedWells,
      icon: 'checkmark-circle',
      color: '#10B981',
      bgColor: '#ECFDF5',
      subtitle: 'Wells approved'
    },
    {
      title: 'Pending Review',
      value: stats.pendingWells,
      icon: 'time',
      color: '#F59E0B',
      bgColor: '#FFFBEB',
      subtitle: 'Awaiting approval'
    }
  ]

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* ✅ NEW: Tab Navigation */}
      <View style={styles.tabNavigation}>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'dashboard' && styles.tabButtonActive]}
          onPress={() => setActiveTab('dashboard')}
        >
          <Ionicons name="home" size={20} color={activeTab === 'dashboard' ? '#3B82F6' : '#6B7280'} />
          <Text style={[styles.tabButtonText, activeTab === 'dashboard' && styles.tabButtonTextActive]}>
            Dashboard
          </Text>
          {stats.totalWells > 0 && (
            <View style={styles.tabBadge}>
              <Text style={styles.tabBadgeText}>{stats.totalWells}</Text>
            </View>
          )}
        </TouchableOpacity>
        
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'myWells' && styles.tabButtonActive]}
          onPress={() => setActiveTab('myWells')}
        >
          <Ionicons name="list" size={20} color={activeTab === 'myWells' ? '#3B82F6' : '#6B7280'} />
          <Text style={[styles.tabButtonText, activeTab === 'myWells' && styles.tabButtonTextActive]}>
            My Wells
          </Text>
          {stats.totalWells > 0 && (
            <View style={styles.tabBadge}>
              <Text style={styles.tabBadgeText}>{stats.totalWells}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* User Section — compact header */}
        <View style={styles.userSection}>
          <View>
            <Text style={styles.userName}>{user?.name}</Text>
          </View>
          <View style={styles.profileIcon}>
            <Text style={styles.profileInitial}>
              {user?.name?.charAt(0)?.toUpperCase()}
            </Text>
          </View>
        </View>

        {/* Progress Card */}
        {activeTab === 'dashboard' && (
          <View style={styles.progressCard}>
            <View style={styles.progressHeader}>
              <Text style={styles.progressTitle}>Upload Documents</Text>
              <Text style={styles.progressPercentage}>{Math.round(progressPercentage)}%</Text>
            </View>
            
            <View style={styles.progressBarContainer}>
              <View style={styles.progressBarBg}>
                <View 
                  style={[
                    styles.progressBarFill,
                    { width: `${progressPercentage}%` }
                  ]}
                />
              </View>
            </View>
            
            <Text style={styles.progressText}>
              {stats.totalWells} of 5 wells documented
            </Text>
          </View>
        )}

        {/* ✅ NEW: Assigned Mentor Section */}
        {activeTab === 'dashboard' && (
          <View style={styles.mentorSection}>
            <Text style={styles.sectionTitle}>Your Mentor</Text>
            {mentor ? (
              <View style={styles.mentorCard}>
                <View style={styles.mentorAvatar}>
                  <Text style={styles.mentorAvatarText}>
                    {mentor.name?.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.mentorInfo}>
                  <View style={styles.mentorBadge}>
                    <Ionicons name="checkmark-circle" size={14} color="#10B981" />
                    <Text style={styles.mentorBadgeText}>Assigned Mentor</Text>
                  </View>
                  <Text style={styles.mentorName}>{mentor.name}</Text>
                  <View style={styles.mentorContact}>
                    <Ionicons name="mail" size={14} color="#6B7280" />
                    <Text style={styles.mentorContactText}>{mentor.email}</Text>
                  </View>
                  {mentor.phone && (
                    <View style={styles.mentorContact}>
                      <Ionicons name="call" size={14} color="#6B7280" />
                      <Text style={styles.mentorContactText}>{mentor.phone}</Text>
                    </View>
                  )}
                </View>
                <View style={styles.mentorStatusBadge}>
                  <Text style={styles.mentorStatusText}>✓ Active</Text>
                </View>
              </View>
            ) : (
              <View style={styles.mentorCardEmpty}>
                <Ionicons name="person-add" size={32} color="#F59E0B" />
                <Text style={styles.mentorEmptyTitle}>No mentor assigned yet</Text>
                <Text style={styles.mentorEmptySubtitle}>
                  Your institution admin will assign a mentor shortly
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Stats Grid */}
        {activeTab === 'dashboard' && (
          <View style={styles.statsGrid}>
            {statusCards.map((card, index) => (
              <TouchableOpacity
                key={index}
                style={[styles.statCard, { backgroundColor: card.bgColor }]}
                onPress={() => {
                  if (card.title === 'Wells Submitted' && stats.totalWells > 0) {
                    setActiveTab('myWells')
                  } else if (card.title === 'Approved' && stats.approvedWells > 0) {
                    setActiveTab('myWells')
                    setSelectedFilter('approved')
                  } else if (card.title === 'Pending Review' && stats.pendingWells > 0) {
                    setActiveTab('myWells')
                    setSelectedFilter('pending')
                  }
                }}
              >
                <View style={styles.statHeader}>
                  <Ionicons name={card.icon} size={24} color={card.color} />
                  <Text style={styles.statValue}>{card.value}</Text>
                </View>
                <Text style={styles.statTitle}>{card.title}</Text>
                <Text style={styles.statSubtitle}>{card.subtitle}</Text>
                {(card.title === 'Wells Submitted' || card.title === 'Approved' || card.title === 'Pending Review') && 
                 (stats.totalWells > 0) && (
                  <View style={styles.tapIndicator}>
                    <Ionicons name="chevron-forward" size={16} color={card.color} />
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Quick Actions */}
        {activeTab === 'dashboard' && (
          <View style={styles.quickActions}>
            <Text style={styles.sectionTitle}>Upload Documents</Text>

            {SHOW_DOCUMENT_NEW_WELL && (
              <TouchableOpacity
                style={[styles.actionCard, { borderColor: '#BFDBFE', backgroundColor: '#EFF6FF' }]}
                onPress={() => navigation.navigate('Wells', { screen: 'WellForm' })}
              >
                <View style={[styles.actionIcon, { backgroundColor: '#DBEAFE' }]}>
                  <Ionicons name="add-circle" size={24} color="#2563EB" />
                </View>
                <View style={styles.actionContent}>
                  <Text style={styles.actionTitle}>Document New Well</Text>
                  <Text style={styles.actionSubtitle}>
                    Add photos, GPS location, and well information
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#9CA3AF" />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.actionCard}
              onPress={() => setActiveTab('myWells')}
            >
              <View style={styles.actionIcon}>
                <Ionicons name="list" size={24} color="#3B82F6" />
              </View>
              <View style={styles.actionContent}>
                <Text style={styles.actionTitle}>View My Wells</Text>
                <Text style={styles.actionSubtitle}>
                  See all your submitted wells and their status
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#9CA3AF" />
            </TouchableOpacity>
          </View>
        )}

        {/* ✅ NEW: My Wells Tab Content */}
        {activeTab === 'myWells' && (
          <View style={styles.myWellsTab}>
            {/* Search Bar */}
            <View style={styles.searchContainer}>
              <Ionicons name="search" size={20} color="#9CA3AF" style={styles.searchIcon} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search by location, state, district..."
                placeholderTextColor="#9CA3AF"
                value={searchTerm}
                onChangeText={setSearchTerm}
              />
              {searchTerm.length > 0 && (
                <TouchableOpacity onPress={() => setSearchTerm('')}>
                  <Ionicons name="close-circle" size={20} color="#9CA3AF" />
                </TouchableOpacity>
              )}
            </View>

            {/* Filter Buttons */}
            <View style={styles.filterContainer}>
              <TouchableOpacity
                style={[styles.filterButton, selectedFilter === 'all' && styles.filterButtonActive]}
                onPress={() => setSelectedFilter('all')}
              >
                <Text style={[styles.filterButtonText, selectedFilter === 'all' && styles.filterButtonTextActive]}>
                  All
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.filterButton, selectedFilter === 'pending' && styles.filterButtonActive]}
                onPress={() => setSelectedFilter('pending')}
              >
                <Text style={[styles.filterButtonText, selectedFilter === 'pending' && styles.filterButtonTextActive]}>
                  Pending
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.filterButton, selectedFilter === 'approved' && styles.filterButtonActive]}
                onPress={() => setSelectedFilter('approved')}
              >
                <Text style={[styles.filterButtonText, selectedFilter === 'approved' && styles.filterButtonTextActive]}>
                  Approved
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.filterButton, selectedFilter === 'rejected' && styles.filterButtonActive]}
                onPress={() => setSelectedFilter('rejected')}
              >
                <Text style={[styles.filterButtonText, selectedFilter === 'rejected' && styles.filterButtonTextActive]}>
                  Rejected
                </Text>
              </TouchableOpacity>
            </View>

            {/* Wells List */}
            {filteredWells.length > 0 ? (
              filteredWells.map((well, index) => (
                <WellCard key={well._id || index} well={well} navigation={navigation} />
              ))
            ) : (
              <View style={styles.emptyWells}>
                <Ionicons name="document-text-outline" size={64} color="#D1D5DB" />
                <Text style={styles.emptyWellsTitle}>
                  {searchTerm || selectedFilter !== 'all' ? 'No wells found' : 'No wells submitted yet'}
                </Text>
                <Text style={styles.emptyWellsSubtitle}>
                  {searchTerm || selectedFilter !== 'all' 
                    ? 'Try adjusting your search or filters' 
                    : 'Start documenting wells to earn rewards'}
                </Text>
                {!searchTerm && selectedFilter === 'all' && (
                  <TouchableOpacity
                    style={styles.emptyWellsButton}
                    onPress={() => navigation.navigate('Wells', { screen: 'WellForm' })}
                  >
                    <Text style={styles.emptyWellsButtonText}>Add New Well</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>
        )}

        {/* Recent Activity */}
        {activeTab === 'dashboard' && dashboardData?.recentWells && dashboardData.recentWells.length > 0 && (
          <View style={styles.recentActivity}>
            <Text style={styles.sectionTitle}>Recent Activity</Text>
            
            <View style={styles.activityCard}>
              {dashboardData.recentWells.slice(0, 3).map((well, index) => {
                const getActivityIcon = (status) => {
                  switch (status) {
                    case 'approved': return { name: 'checkmark-circle', color: '#10B981', bg: '#ECFDF5' }
                    case 'rejected': return { name: 'close-circle', color: '#EF4444', bg: '#FEF2F2' }
                    default: return { name: 'time', color: '#F59E0B', bg: '#FFFBEB' }
                  }
                }
                
                const getActivityTitle = (status) => {
                  switch (status) {
                    case 'approved': return 'Well approved'
                    case 'rejected': return 'Well rejected'
                    default: return 'Well submitted for review'
                  }
                }
                
                const icon = getActivityIcon(well.mentorApprovalStatus)
                
                return (
                  <View key={index} style={styles.activityItem}>
                    <View style={[styles.activityIcon, { backgroundColor: icon.bg }]}>
                      <Ionicons name={icon.name} size={16} color={icon.color} />
                    </View>
                    <View style={styles.activityContent}>
                      <Text style={styles.activityTitle}>{getActivityTitle(well.mentorApprovalStatus)}</Text>
                      <Text style={styles.activityTime}>
                        {new Date(well.createdAt).toLocaleDateString()}
                      </Text>
                    </View>
                  </View>
                )
              })}
            </View>
          </View>
        )}

        {/* Tips Section */}
        {activeTab === 'dashboard' && (
          <View style={styles.tipsSection}>
            <Text style={styles.sectionTitle}>Documentation Tips</Text>
            
            <View style={styles.tipCard}>
              <Ionicons name="bulb" size={20} color="#F59E0B" />
              <Text style={styles.tipText}>
                Take clear photos in good lighting and ensure GPS coordinates are accurate for better approval chances.
              </Text>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

// ✅ NEW: Well Card Component
function WellCard({ well, navigation }) {
  const statusConfig = {
    approved: { color: '#10B981', bg: '#ECFDF5', label: 'Approved ✓' },
    pending: { color: '#F59E0B', bg: '#FFFBEB', label: 'Pending Review' },
    rejected: { color: '#EF4444', bg: '#FEF2F2', label: 'Rejected' }
  }[well.mentorApprovalStatus] || { color: '#6B7280', bg: '#F3F4F6', label: 'Unknown' }

  return (
    <TouchableOpacity
      style={styles.wellCard}
      onPress={() => navigation.navigate('Wells', { screen: 'WellDetails', params: { wellId: well._id } })}
    >
      <View style={styles.wellCardHeader}>
        <View style={styles.wellCardDot} />
        <Text style={styles.wellCardId}>Well #{well._id?.slice(-6).toUpperCase()}</Text>
        <View style={[styles.wellCardStatus, { backgroundColor: statusConfig.bg }]}>
          <Text style={[styles.wellCardStatusText, { color: statusConfig.color }]}>
            {statusConfig.label}
          </Text>
        </View>
      </View>
      <Text style={styles.wellCardLocation}>
        📍 {well.district || well.state || 'Location not specified'}
      </Text>
      <Text style={styles.wellCardAddress} numberOfLines={1}>
        {well.address || 'Address not provided'}
      </Text>
      <Text style={styles.wellCardDate}>
        📅 {new Date(well.createdAt).toLocaleDateString('en-IN', { 
          year: 'numeric', 
          month: 'short', 
          day: 'numeric' 
        })}
      </Text>
    </TouchableOpacity>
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
  // ✅ NEW: Tab Navigation
  tabNavigation: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    gap: 6,
  },
  tabButtonActive: {
    borderBottomColor: '#3B82F6',
    backgroundColor: '#EFF6FF',
  },
  tabButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6B7280',
  },
  tabButtonTextActive: {
    color: '#3B82F6',
  },
  tabBadge: {
    backgroundColor: '#3B82F6',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    minWidth: 20,
    alignItems: 'center',
  },
  tabBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: 'bold',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 4,
  },
  userSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 4,
  },
  greeting: {
    fontSize: 14,
    color: '#6B7280',
  },
  userName: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#1F2937',
    marginTop: 0,
  },
  profileIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#3B82F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileInitial: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  progressCard: {
    backgroundColor: '#fff',
    marginHorizontal: 20,
    marginTop: 8,
    marginBottom: 24,
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  progressTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F2937',
  },
  progressPercentage: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#3B82F6',
  },
  progressBarContainer: {
    marginBottom: 12,
  },
  progressBarBg: {
    height: 8,
    backgroundColor: '#E5E7EB',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#3B82F6',
    borderRadius: 4,
  },
  progressText: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 16,
  },
  documentButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#3B82F6',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  documentButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 20,
    gap: 12,
  },
  statCard: {
    width: (width - 52) / 2,
    borderRadius: 16,
    padding: 16,
  },
  statHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  statValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1F2937',
  },
  statTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#4B5563',
    marginBottom: 4,
  },
  statSubtitle: {
    fontSize: 12,
    color: '#6B7280',
  },
  quickActions: {
    padding: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 16,
  },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  actionCardPrimary: {
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    backgroundColor: '#F0F7FF',
  },
  actionIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#EBF4FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  actionContent: {
    flex: 1,
  },
  actionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 4,
  },
  actionSubtitle: {
    fontSize: 14,
    color: '#6B7280',
  },
  recentActivity: {
    padding: 20,
    paddingTop: 0,
  },
  activityCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  activityIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  activityContent: {
    flex: 1,
  },
  activityTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: '#1F2937',
  },
  activityTime: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  tipsSection: {
    padding: 20,
    paddingTop: 0,
    paddingBottom: 40,
  },
  tipCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFFBEB',
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#F59E0B',
  },
  tipText: {
    flex: 1,
    fontSize: 14,
    color: '#92400E',
    marginLeft: 12,
    lineHeight: 20,
  },
  tapIndicator: {
    position: 'absolute',
    top: 8,
    right: 8,
    opacity: 0.7,
  },
  // ✅ NEW: Mentor Section Styles
  mentorSection: {
    padding: 20,
    paddingTop: 0,
  },
  mentorCard: {
    flexDirection: 'row',
    backgroundColor: '#EFF6FF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'flex-start',
  },
  mentorAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#3B82F6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  mentorAvatarText: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
  },
  mentorInfo: {
    flex: 1,
  },
  mentorBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 4,
  },
  mentorBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#10B981',
    textTransform: 'uppercase',
  },
  mentorName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1F2937',
    marginBottom: 6,
  },
  mentorContact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  mentorContactText: {
    fontSize: 13,
    color: '#6B7280',
  },
  mentorStatusBadge: {
    backgroundColor: '#ECFDF5',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  mentorStatusText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#10B981',
  },
  mentorCardEmpty: {
    backgroundColor: '#FFFBEB',
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
  },
  mentorEmptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#92400E',
    marginTop: 12,
  },
  mentorEmptySubtitle: {
    fontSize: 13,
    color: '#D97706',
    marginTop: 4,
    textAlign: 'center',
  },
  // ✅ NEW: My Wells Tab Styles
  myWellsTab: {
    padding: 20,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#1F2937',
  },
  filterContainer: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  filterButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
  },
  filterButtonActive: {
    backgroundColor: '#3B82F6',
  },
  filterButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6B7280',
  },
  filterButtonTextActive: {
    color: '#fff',
  },
  wellCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  wellCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  wellCardDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#3B82F6',
    marginRight: 8,
  },
  wellCardId: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1F2937',
    flex: 1,
  },
  wellCardStatus: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  wellCardStatusText: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  wellCardLocation: {
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 4,
  },
  wellCardAddress: {
    fontSize: 12,
    color: '#9CA3AF',
    marginBottom: 4,
  },
  wellCardDate: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  emptyWells: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyWellsTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1F2937',
    marginTop: 16,
  },
  emptyWellsSubtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 8,
    textAlign: 'center',
  },
  emptyWellsButton: {
    marginTop: 24,
    backgroundColor: '#3B82F6',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  emptyWellsButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
})