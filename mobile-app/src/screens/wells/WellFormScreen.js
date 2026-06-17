import React, { useState, useEffect } from 'react'
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Dimensions,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import * as Location from 'expo-location'

import { useAuth } from '../../contexts/AuthContext'
import { wellsAPI, geocodingAPI } from '../../config/api'
import { WELL_TYPE_OPTIONS } from '../../constants/wellTypes'

const { width } = Dimensions.get('window')

const OPERATIONAL_STATUS_OPTIONS = [
  { value: 'functional',            label: 'Functional' },
  { value: 'non-functional',        label: 'Non-Functional' },
  { value: 'partially-functional',  label: 'Partially Functional' },
]

const PRIMARY_USAGE_OPTIONS = [
  { value: 'domestic',    label: 'Domestic' },
  { value: 'irrigation',  label: 'Irrigation' },
  { value: 'industrial',  label: 'Industrial' },
  { value: 'commercial',  label: 'Commercial' },
]

const OWNERSHIP_OPTIONS = [
  { value: 'private',    label: 'Private' },
  { value: 'community',  label: 'Community' },
  { value: 'government', label: 'Government' },
]

const WATER_QUALITY_OPTIONS = [
  { value: 'good',    label: 'Good' },
  { value: 'average', label: 'Average' },
  { value: 'poor',    label: 'Poor' },
  { value: 'unknown', label: 'Unknown' },
]

// Risk indicators — must match backend enum exactly
const RISK_INDICATOR_OPTIONS = [
  { value: 'Pollution Nearby',           label: '⚠ Pollution Nearby' },
  { value: 'Encroachment Nearby',        label: '🚧 Encroachment Nearby' },
  { value: 'Industrial Activity Nearby', label: '🏭 Industrial Activity Nearby' },
  { value: 'Waste Dump Around',          label: '🗑 Waste Dump Around' },
]

const normalizeText = (value, fallback = '') => {
  const normalized = String(value || '').trim()
  return normalized || fallback
}

const normalizePincode = (value, fallback = '110001') => {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 6)
  return /^[1-9]\d{5}$/.test(digits) ? digits : fallback
}

export default function WellFormScreen({ navigation }) {
  const { user } = useAuth()
  const [loading, setLoading] = useState(false)
  const [locationLoading, setLocationLoading] = useState(false)
  
  // Form state — all fields match backend wellSubmission schema
  const [formData, setFormData] = useState({
    wellType: 'stepwell',
    operationalStatus: '',
    primaryUsage: '',
    ownership: '',
    waterQuality: 'unknown',
    coordinates: { latitude: null, longitude: null, accuracy: null },
    address: '',
    state: '',
    district: '',
    pincode: '',
    riskIndicators: [],
    communityNotes: '',
  })

  useEffect(() => {
    getCurrentLocation()
  }, [])

  const getCurrentLocation = async () => {
    try {
      setLocationLoading(true)
      
      // Request permissions
      const { status } = await Location.requestForegroundPermissionsAsync()
      if (status !== 'granted') {
        Alert.alert(
          'Permission Required',
          'Location permission is required to document wells accurately.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Settings', onPress: () => Location.requestForegroundPermissionsAsync() }
          ]
        )
        return
      }

      // Get current position with high accuracy
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.BestForNavigation,
        timeout: 15000,
        maximumAge: 10000,
      })

      const { latitude, longitude, accuracy } = location.coords
      
      setFormData(prev => ({
        ...prev,
        coordinates: { latitude, longitude, accuracy }
      }))

      // Get address from coordinates
      await reverseGeocode(latitude, longitude)
      
    } catch (error) {
      console.error('Error getting location:', error)
      Alert.alert(
        'Location Error',
        'Unable to get your current location. Please ensure GPS is enabled and try again.'
      )
    } finally {
      setLocationLoading(false)
    }
  }

  const reverseGeocode = async (latitude, longitude) => {
    try {
      const response = await geocodingAPI.reverseGeocode(latitude, longitude)
      if (response.data.success && response.data.data) {
        // geocodingService returns: { address: { formatted, state, district, pincode, ... } }
        const addr = response.data.data.address
        const addressStr =
          typeof addr === 'string'
            ? addr
            : addr?.formatted || addr?.clean || addr?.formatted_address ||
              addr?.display_name || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
        setFormData(prev => ({
          ...prev,
          address:  addressStr,
          state:    normalizeText(addr?.state, prev.state),
          district: normalizeText(addr?.district, prev.district),
          pincode:  normalizePincode(addr?.pincode, prev.pincode || '110001'),
        }))
      }
    } catch (error) {
      console.error('Reverse geocoding error:', error)
      setFormData(prev => ({
        ...prev,
        address: prev.address || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
      }))
    }
  }

  const updateFormData = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  const toggleRiskIndicator = (indicator) => {
    setFormData(prev => ({
      ...prev,
      riskIndicators: prev.riskIndicators.includes(indicator)
        ? prev.riskIndicators.filter(item => item !== indicator)
        : [...prev.riskIndicators, indicator]
    }))
  }

  const validateForm = () => {
    const errors = []

    if (!formData.wellType) errors.push('Well type is required')
    if (!formData.operationalStatus) errors.push('Operational status is required')
    if (!formData.primaryUsage) errors.push('Primary usage is required')
    if (!formData.ownership) errors.push('Ownership is required')
    if (!formData.coordinates.latitude || !formData.coordinates.longitude)
      errors.push('GPS coordinates are required (tap refresh)')
    if (!String(formData.address || '').trim() || formData.address.length < 10)
      errors.push('Address must be at least 10 characters')
    if (String(formData.pincode || '').trim() && !/^[1-9]\d{5}$/.test(String(formData.pincode).replace(/\D/g, '').slice(0, 6)))
      errors.push('Pincode must be a valid 6-digit Indian pincode')
    if (errors.length > 0) {
      Alert.alert('Validation Error', errors.join('\n'))
      return false
    }
    return true
  }

  const proceedToMediaCapture = () => {
    if (!validateForm()) return

    // Build payload that exactly matches backend wellSubmission Joi schema
    const wellPayload = {
      latitude:          formData.coordinates.latitude,
      longitude:         formData.coordinates.longitude,
      address:           normalizeText(formData.address),
      state:             normalizeText(formData.state, 'Unknown'),
      district:          normalizeText(formData.district, 'Unknown'),
      pincode:           normalizePincode(formData.pincode),
      wellType:          formData.wellType,
      operationalStatus: formData.operationalStatus,
      primaryUsage:      formData.primaryUsage,
      ownership:         formData.ownership,
      waterQuality:      formData.waterQuality,
      riskIndicators:    formData.riskIndicators.slice(0, 4),
      communityNotes:    normalizeText(formData.communityNotes, ''),
    }

    navigation.navigate('MediaCapture', { wellData: wellPayload })
  }

  // options: [{ value, label }]
  const renderDropdown = (title, value, options, onSelect) => (
    <View style={styles.inputGroup}>
      <Text style={styles.label}>{title} *</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.optionsContainer}>
        {options.map((opt) => (
          <TouchableOpacity
            key={opt.value}
            style={[
              styles.optionButton,
              value === opt.value && styles.optionButtonSelected
            ]}
            onPress={() => onSelect(opt.value)}
          >
            <Text style={[
              styles.optionText,
              value === opt.value && styles.optionTextSelected
            ]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  )

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {/* GPS Location Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="location" size={20} color="#3B82F6" />
            <Text style={styles.sectionTitle}>GPS Location</Text>
            <TouchableOpacity
              style={styles.refreshButton}
              onPress={getCurrentLocation}
              disabled={locationLoading}
            >
              {locationLoading ? (
                <ActivityIndicator size="small" color="#3B82F6" />
              ) : (
                <Ionicons name="refresh" size={20} color="#3B82F6" />
              )}
            </TouchableOpacity>
          </View>
          
          {formData.coordinates.latitude ? (
            <View style={styles.coordinatesCard}>
              <View style={styles.coordinateRow}>
                <Text style={styles.coordinateLabel}>Latitude:</Text>
                <Text style={styles.coordinateValue}>
                  {formData.coordinates.latitude.toFixed(6)}
                </Text>
              </View>
              <View style={styles.coordinateRow}>
                <Text style={styles.coordinateLabel}>Longitude:</Text>
                <Text style={styles.coordinateValue}>
                  {formData.coordinates.longitude.toFixed(6)}
                </Text>
              </View>
              {formData.coordinates.accuracy && (
                <View style={styles.coordinateRow}>
                  <Text style={styles.coordinateLabel}>Accuracy:</Text>
                  <Text style={styles.coordinateValue}>
                    ±{Math.round(formData.coordinates.accuracy)}m
                  </Text>
                </View>
              )}
            </View>
          ) : (
            <View style={styles.noLocationCard}>
              <Ionicons name="location-outline" size={32} color="#9CA3AF" />
              <Text style={styles.noLocationText}>
                {locationLoading ? 'Getting location...' : 'No GPS location available'}
              </Text>
            </View>
          )}
        </View>

        {/* Well Information */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="information-circle" size={20} color="#3B82F6" />
            <Text style={styles.sectionTitle}>Well Information</Text>
          </View>
          
          {renderDropdown('Well Type', formData.wellType, WELL_TYPE_OPTIONS, (v) => updateFormData('wellType', v))}
          {renderDropdown('Operational Status', formData.operationalStatus, OPERATIONAL_STATUS_OPTIONS, (v) => updateFormData('operationalStatus', v))}
          {renderDropdown('Primary Usage', formData.primaryUsage, PRIMARY_USAGE_OPTIONS, (v) => updateFormData('primaryUsage', v))}
          {renderDropdown('Ownership', formData.ownership, OWNERSHIP_OPTIONS, (v) => updateFormData('ownership', v))}
          {renderDropdown('Water Quality', formData.waterQuality, WATER_QUALITY_OPTIONS, (v) => updateFormData('waterQuality', v))}

        </View>

        {/* Address */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="map" size={20} color="#3B82F6" />
            <Text style={styles.sectionTitle}>Address Details</Text>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Full Address *</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={formData.address}
              onChangeText={(value) => updateFormData('address', value)}
              placeholder="Auto-filled from GPS — edit if needed"
              multiline
              numberOfLines={3}
            />
          </View>

          <View style={styles.inputRow}>
            <View style={[styles.inputGroup, { flex: 1, marginRight: 8 }]}>
              <Text style={styles.label}>State</Text>
              <TextInput
                style={styles.input}
                value={formData.state}
                onChangeText={(v) => updateFormData('state', v)}
                placeholder="e.g., Rajasthan"
              />
            </View>
            <View style={[styles.inputGroup, { flex: 1, marginLeft: 8 }]}>
              <Text style={styles.label}>District</Text>
              <TextInput
                style={styles.input}
                value={formData.district}
                onChangeText={(v) => updateFormData('district', v)}
                placeholder="e.g., Jaipur"
              />
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Pincode</Text>
            <TextInput
              style={styles.input}
              value={formData.pincode}
              onChangeText={(v) => updateFormData('pincode', v)}
              placeholder="e.g., 110001"
              keyboardType="numeric"
              maxLength={6}
            />
          </View>
        </View>

        {/* Risk Indicators */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="warning" size={20} color="#EF4444" />
            <Text style={styles.sectionTitle}>Risk Indicators</Text>
          </View>
          <Text style={styles.sectionSubtitle}>
            Select any water quality or safety concerns observed
          </Text>
          
          <View style={styles.riskGrid}>
            {RISK_INDICATOR_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.value}
                style={[
                  styles.riskButton,
                  formData.riskIndicators.includes(opt.value) && styles.riskButtonSelected
                ]}
                onPress={() => toggleRiskIndicator(opt.value)}
              >
                <Text style={[
                  styles.riskText,
                  formData.riskIndicators.includes(opt.value) && styles.riskTextSelected
                ]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Additional Information */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="document-text" size={20} color="#3B82F6" />
            <Text style={styles.sectionTitle}>Additional Information</Text>
          </View>
          
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Community Notes</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={formData.communityNotes}
              onChangeText={(value) => updateFormData('communityNotes', value)}
              placeholder="Additional observations, community feedback, or important details about this well"
              multiline
              numberOfLines={4}
            />
          </View>
        </View>

        {/* Submit Button */}
        <View style={styles.submitSection}>
          <TouchableOpacity
            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
            onPress={proceedToMediaCapture}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="checkmark-circle" size={20} color="#fff" />
                <Text style={styles.submitButtonText}>Continue to Media Capture</Text>
              </>
            )}
          </TouchableOpacity>
          
          <Text style={styles.submitNote}>
            Next: Capture 3 photos of the well
          </Text>
        </View>
      </ScrollView>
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
    flex: 1,
  },
  sectionSubtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 16,
  },
  refreshButton: {
    padding: 4,
  },
  coordinatesCard: {
    backgroundColor: '#F0F9FF',
    borderRadius: 8,
    padding: 12,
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
  noLocationCard: {
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#F9FAFB',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderStyle: 'dashed',
  },
  noLocationText: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 8,
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputRow: {
    flexDirection: 'row',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: '#1F2937',
    backgroundColor: '#fff',
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  optionsContainer: {
    flexDirection: 'row',
  },
  optionButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#F3F4F6',
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  optionButtonSelected: {
    backgroundColor: '#3B82F6',
    borderColor: '#3B82F6',
  },
  optionText: {
    fontSize: 14,
    color: '#374151',
    fontWeight: '500',
  },
  optionTextSelected: {
    color: '#fff',
  },
  riskGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  riskButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    marginBottom: 8,
  },
  riskButtonSelected: {
    backgroundColor: '#EF4444',
    borderColor: '#EF4444',
  },
  riskText: {
    fontSize: 12,
    color: '#DC2626',
    fontWeight: '500',
  },
  riskTextSelected: {
    color: '#fff',
  },
  submitSection: {
    padding: 16,
    paddingBottom: 32,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#3B82F6',
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 24,
  },
  submitButtonDisabled: {
    backgroundColor: '#9CA3AF',
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  submitNote: {
    fontSize: 12,
    color: '#6B7280',
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 16,
  },
})
