import React, { useState, useEffect, useCallback } from 'react'
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  Alert,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'

import { useAuth } from '../../contexts/AuthContext'
import { wellsAPI } from '../../config/api'

export default function WellsListScreen({ navigation }) {
  const { user } = useAuth()
  const [wells, setWells] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  useFocusEffect(
    useCallback(() => {
      loadWells()
    }, [])
  )

  const loadWells = async () => {
    try {
      setLoading(true)
      console.log('🔍 Loading wells...')
      const response = await wellsAPI.getWells()
      
      // paginatedResponse shape: { success, data: [...], pagination: {...} }
      // so response.data.data IS the wells array directly
      const wellsArray = Array.isArray(response.data.data)
        ? response.data.data
        : (response.data.data?.wells || [])

      console.log('🔍 Wells response:', {
        success: response.data.success,
        wellsCount: wellsArray.length,
        totalCount: response.data.pagination?.totalItems || 0
      })
      
      if (response.data.success) {
        setWells(wellsArray)
      }
    } catch (error) {
      console.error('❌ Error loading wells:', error.message)
      console.error('❌ Error status:', error.response?.status)
      console.error('❌ Error data:', error.response?.data)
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

  const getStatusColor = (status) => {
    switch (status) {
      case 'approved': return '#10B981'
      case 'rejected': return '#EF4444'
      case 'pending': return '#F59E0B'
      default: return '#6B7280'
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

  const renderWellItem = ({ item }) => (
    <TouchableOpacity
      style={styles.wellCard}
      onPress={() => {
        if (!item._id) {
          console.error('❌ Well item missing _id:', item);
          Alert.alert('Error', 'This well is missing an ID and cannot be viewed.');
          return;
        }
        console.log('➡️ Navigating to WellDetails with wellId:', item._id);
        navigation.navigate('WellDetails', { wellId: item._id });
      }}
    >
      <View style={styles.wellHeader}>
        <View style={styles.wellInfo}>
          <Text style={styles.wellTitle}>{item.wellType || 'Well'}</Text>
          <Text style={styles.wellLocation}>{item.address}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.mentorApprovalStatus) }]}>
          <Ionicons 
            name={getStatusIcon(item.mentorApprovalStatus)} 
            size={16} 
            color="#fff" 
          />
          <Text style={styles.statusText}>{item.mentorApprovalStatus}</Text>
        </View>
      </View>
      
      <View style={styles.wellDetails}>
        <View style={styles.detailItem}>
          <Ionicons name="calendar" size={16} color="#6B7280" />
          <Text style={styles.detailText}>
            {new Date(item.createdAt).toLocaleDateString()}
          </Text>
        </View>

        {/* State / District from DB */}
        {(item.state || item.district) && (
          <View style={styles.detailItem}>
            <Ionicons name="map" size={16} color="#6B7280" />
            <Text style={styles.detailText}>
              {[item.state, item.district].filter(Boolean).join(', ')}
            </Text>
          </View>
        )}
        
        <View style={styles.detailItem}>
          <Ionicons name="location" size={16} color="#6B7280" />
          <Text style={styles.detailText}>
            {item.latitude != null ? Number(item.latitude).toFixed(4) : '—'},
            {' '}{item.longitude != null ? Number(item.longitude).toFixed(4) : '—'}
          </Text>
        </View>
      </View>
      
      {item.mentorRemarks && (
        <View style={styles.remarksContainer}>
          <Text style={styles.remarksLabel}>Mentor Remarks:</Text>
          <Text style={styles.remarksText}>{item.mentorRemarks}</Text>
        </View>
      )}
    </TouchableOpacity>
  )

  const EmptyState = () => (
    <View style={styles.emptyState}>
      <Ionicons name="location-outline" size={64} color="#D1D5DB" />
      <Text style={styles.emptyTitle}>No Wells Documented</Text>
      <Text style={styles.emptySubtitle}>
        Start documenting wells to help improve water access in your community
      </Text>
      <TouchableOpacity
        style={styles.addButton}
        onPress={() => navigation.navigate('WellForm')}
      >
        <Text style={styles.addButtonText}>Document First Well</Text>
      </TouchableOpacity>
    </View>
  )

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>My Wells</Text>
        <TouchableOpacity
          style={styles.addIconButton}
          onPress={() => navigation.navigate('WellForm')}
        >
          <Ionicons name="add" size={24} color="#3B82F6" />
        </TouchableOpacity>
      </View>

      <FlatList
        data={wells}
        renderItem={renderWellItem}
        keyExtractor={(item) => item._id}
        contentContainerStyle={wells.length === 0 ? styles.emptyContainer : styles.listContainer}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={!loading ? EmptyState : null}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1F2937',
  },
  addIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EBF4FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContainer: {
    padding: 20,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  wellCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  wellHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  wellInfo: {
    flex: 1,
    marginRight: 12,
  },
  wellTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 4,
  },
  wellLocation: {
    fontSize: 14,
    color: '#6B7280',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
    textTransform: 'capitalize',
  },
  wellDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  detailText: {
    fontSize: 12,
    color: '#6B7280',
    marginLeft: 4,
  },
  remarksContainer: {
    marginTop: 8,
    padding: 12,
    backgroundColor: '#F9FAFB',
    borderRadius: 8,
  },
  remarksLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 4,
  },
  remarksText: {
    fontSize: 12,
    color: '#6B7280',
    lineHeight: 16,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#374151',
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  addButton: {
    backgroundColor: '#3B82F6',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  addButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
})