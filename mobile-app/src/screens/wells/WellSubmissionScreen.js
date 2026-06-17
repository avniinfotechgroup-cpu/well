import React, { useState, useEffect } from 'react'
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Image,
  TextInput,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'

import { useAuth } from '../../contexts/AuthContext'
import { wellsAPI, mediaAPI } from '../../config/api'
import { useNetworkStatus } from '../../hooks/useNetworkStatus'
import syncService from '../../services/syncService'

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

const normalizeText = (value, fallback = '') => {
  const normalized = String(value || '').trim()
  return normalized || fallback
}

const normalizePincode = (value, fallback = '110001') => {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 6)
  return /^[1-9]\d{5}$/.test(digits) ? digits : fallback
}

const normalizeNumber = (value, fallback) => {
  const numericValue = Number(value)
  return Number.isFinite(numericValue) && numericValue > 0 ? numericValue : fallback
}

const hasValidLatLng = (lat, lng) => (
  Number.isFinite(Number(lat))
  && Number.isFinite(Number(lng))
  && !(Number(lat) === 0 && Number(lng) === 0)
  && Number(lat) >= -90
  && Number(lat) <= 90
  && Number(lng) >= -180
  && Number(lng) <= 180
)

const MIME_BY_EXTENSION = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
}

const resolveImageMimeType = (image = {}) => {
  const directType = String(image?.type || image?.mimeType || '').toLowerCase()
  if (directType === 'image/jpeg' || directType === 'image/jpg') return 'image/jpeg'
  if (directType === 'image/png') return 'image/png'

  const ext = String(image?.uri || '').split('.').pop()?.toLowerCase()
  return MIME_BY_EXTENSION[ext] || 'image/jpeg'
}

const buildImageFileName = (image = {}, index = 0) => {
  const providedName = String(image?.fileName || '').trim()
  if (providedName) return providedName

  const extFromUri = String(image?.uri || '').split('.').pop()?.toLowerCase()
  const resolvedMime = resolveImageMimeType(image)
  const mimeExt = resolvedMime === 'image/png' ? 'png' : 'jpg'
  const safeExt = extFromUri && MIME_BY_EXTENSION[extFromUri] ? extFromUri : mimeExt
  return `well_image_${index + 1}.${safeExt}`
}

const normalizeImageGeoTags = (geoTags = []) => (
  geoTags
    .map((tag, index) => {
      const lat = Number(tag?.lat ?? tag?.latitude)
      const lng = Number(tag?.lng ?? tag?.longitude)

      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return null
      }

      return {
        lat,
        lng,
        timestamp: tag?.timestamp ? String(tag.timestamp) : '',
        index: Number.isInteger(tag?.index) ? tag.index : index + 1,
        source: tag?.source === 'exif' ? 'exif' : 'device',
      }
    })
    .filter(Boolean)
)

const deriveImageGeoTagsFromMedia = (images = []) => (
  images
    .map((image, index) => {
      const lat = Number(image?.location?.latitude)
      const lng = Number(image?.location?.longitude)

      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return null
      }

      return {
        lat,
        lng,
        timestamp: image?.timestamp ? String(image.timestamp) : '',
        index: Number.isInteger(image?.index) ? image.index : index + 1,
        source: image?.gpsSource === 'exif' ? 'exif' : 'device',
      }
    })
    .filter(Boolean)
)

const pickPreferredGeoTag = (geoTags = [], images = []) => {
  const normalizedGeo = normalizeImageGeoTags(geoTags)
  const normalizedFallback = deriveImageGeoTagsFromMedia(images)
  const combined = normalizedGeo.length > 0 ? normalizedGeo : normalizedFallback
  if (combined.length === 0) return null

  const exifTag = combined.find((tag) => tag?.source === 'exif')
  return exifTag || combined[0]
}

const pickRequestGeoTag = (geoTags = [], images = [], wellData = {}) => {
  const preferred = pickPreferredGeoTag(geoTags, images)
  const preferredLat = Number(preferred?.lat ?? preferred?.latitude)
  const preferredLng = Number(preferred?.lng ?? preferred?.longitude)

  if (hasValidLatLng(preferredLat, preferredLng)) {
    return {
      lat: preferredLat,
      lng: preferredLng,
      source: preferred?.source || 'image',
    }
  }

  const fallbackLat = Number(wellData?.latitude ?? wellData?.coordinates?.latitude)
  const fallbackLng = Number(wellData?.longitude ?? wellData?.coordinates?.longitude)

  if (!hasValidLatLng(fallbackLat, fallbackLng)) return null

  return {
    lat: fallbackLat,
    lng: fallbackLng,
    source: 'well-form',
  }
}

const buildSubmissionErrorMessage = (error) => {
  const reason = error.response?.data?.reason
  const details = error.response?.data?.details
  const message = error.response?.data?.message
  const fallbackError = error.response?.data?.error
  return reason || details || message || fallbackError || error.message || 'Submission failed'
}

const buildPerImageFailureLines = (items = []) => {
  if (!Array.isArray(items)) return []

  return items
    .filter((item) => item && item.is_well === false)
    .map((item, idx) => {
      const index = Number(item.index) || idx + 1
      const reason = String(item.reason || item.detected_object || 'Rejected by analyzer')
      return `Image ${index}: ${reason}`
    })
}

export default function WellSubmissionScreen({ navigation, route }) {
  const { wellData, media, imageGeoTags = [] } = route.params
  const { user } = useAuth()
  const { isOnline } = useNetworkStatus()
  const [loading, setLoading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)

  // ── AI Image Analysis ─────────────────────────────────────────────────────────────────────────────
  const [aiLoading, setAiLoading] = useState(false)
  const [aiDone, setAiDone] = useState(false)
  const [aiDepth, setAiDepth] = useState(null)
  const [aiWaterLevel, setAiWaterLevel] = useState(null)
  const [aiAccuracy, setAiAccuracy] = useState(null)
  const [aiConfidenceDepth, setAiConfidenceDepth] = useState(null)
  const [aiConfidenceWater, setAiConfidenceWater] = useState(null)
  const [aiModel, setAiModel] = useState('private-ai-backend')
  const [analyzedImageUrls, setAnalyzedImageUrls] = useState([])
  const [analyzedImageHashes, setAnalyzedImageHashes] = useState([])

  // Editable depth / water level — pre-filled by AI, overridable by student
  const [editableDepth, setEditableDepth] = useState('')
  const [editableWaterLevel, setEditableWaterLevel] = useState('')

  useEffect(() => {
    // Auto-analyse images as soon as the review screen mounts
    if (media?.images?.length > 0) {
      runAIAnalysis()
    }
  }, [])

  const runAIAnalysis = async () => {
    try {
      setAiLoading(true)
      setAiDone(false)
      setAnalyzedImageUrls([])
      setAnalyzedImageHashes([])
      setAiConfidenceDepth(null)
      setAiConfidenceWater(null)
      setAiModel('private-ai-backend')
      const fd = new FormData()

      // ── STEP 1: Only send supported image types ────────────────────────
      const ALLOWED_MIME = new Set(['image/jpeg', 'image/png'])
      const validImages = media.images.slice(0, 3).filter(img => {
        const mime = resolveImageMimeType(img)
        return ALLOWED_MIME.has(mime)
      })

      if (validImages.length === 0) {
        Alert.alert('Invalid Media', 'Only JPG, JPEG, or PNG images are supported.')
        return
      }

      validImages.forEach((img, i) => {
        fd.append('images', {
          uri:  img.uri,
          type: resolveImageMimeType(img),
          name: buildImageFileName(img, i),
        })
      })

      // ── STEP 3 (Mobile): Pass location from imageGeoTags or image.location ─
      const requestGeo = pickRequestGeoTag(imageGeoTags, media.images, wellData)
      if (requestGeo) {
        fd.append('latitude',  String(requestGeo.lat))
        fd.append('longitude', String(requestGeo.lng))
        console.log(`[WellSubmission] AI analysis GPS source: ${requestGeo.source}`)
      }

      console.log(`🤖 AI analysis: uploading ${validImages.length} image(s) with GPS…`)
      const response = await wellsAPI.analyzeImages(fd)
      const data = response.data?.data

      if (data) {
        // Handle structured backend rejection (Steps 1-3 failures)
        if (data.status === 'rejected') {
          const detailLines = buildPerImageFailureLines(data.perImageAnalysis)
          const details = detailLines.length > 0 ? `\n\n${detailLines.join('\n')}` : ''
          const displayMsg = data.reason?.includes('well') 
            ? data.reason 
            : (data.reason || 'Image validation failed.')
          
          Alert.alert(
            '❌ This is not a well image',
            `${displayMsg}${details}\n\nPlease upload a clear photo of the well opening from above.`,
            [{ text: 'Go Back', onPress: () => navigation.goBack() }]
          )
          return
        }

        setAiDepth(data.depth)
        setAiWaterLevel(data.waterLevel)
        setAiAccuracy(data.overallAccuracy)
        setAiConfidenceDepth(data.confidenceDepth)
        setAiConfidenceWater(data.confidenceWaterLevel)
        setAiModel(data.aiVerification?.model || data.aiVerification?.model_used || 'private-ai-backend')
        setAnalyzedImageUrls(data.imageUrls || [])
        setAnalyzedImageHashes(data.imageHashes || [])
        // Pre-fill editable fields with AI result
        setEditableDepth(String(data.depth ?? ''))
        setEditableWaterLevel(String(data.waterLevel ?? ''))
        setAiDone(true)
        console.log('✅ AI analysis done:', data)
      }
    } catch (err) {
      const rejectionReason =
        err.response?.data?.reason ||
        err.response?.data?.error ||
        err.response?.data?.message ||
        null

      if (rejectionReason) {
        const detailLines = buildPerImageFailureLines(err.response?.data?.perImageAnalysis)
        const details = detailLines.length > 0 ? `\n\n${detailLines.join('\n')}` : ''
        const lowerReason = rejectionReason.toLowerCase()
        const isWellRejection = lowerReason.includes('well') && !lowerReason.includes('service')
        const isServiceError = lowerReason.includes('ai analysis') || lowerReason.includes('ai backend')

        Alert.alert(
          isWellRejection ? '❌ This is not a well image' : (isServiceError ? 'Analysis Unavailable' : 'Image Rejected'),
          isWellRejection
            ? `${rejectionReason}${details}\n\nPlease upload a clear photo of the well opening.`
            : `${rejectionReason}${details}`,
          [{ text: isWellRejection ? 'Go Back' : 'OK', onPress: isWellRejection ? () => navigation.goBack() : undefined }]
        )
      } else {
        Alert.alert(
          'Analysis Failed',
          'Could not analyse images right now. Please check your connection and try again.',
          [{ text: 'OK' }]
        )
        console.warn('🤖 AI analysis skipped:', err.message)
      }
    } finally {
      setAiLoading(false)
    }
  }

  const submitWell = async () => {
    try {
      if (!aiDone) {
        Alert.alert(
          'Image Analysis Pending',
          'AI verification of your well images is still in progress. Please wait for the analysis to complete before submitting your documentation.',
          [{ text: 'OK' }]
        )
        return
      }

      setLoading(true)
      setUploadProgress(0)

      const depth = normalizeNumber(editableDepth, normalizeNumber(aiDepth, 18))
      const rawWaterLevel = normalizeNumber(editableWaterLevel, normalizeNumber(aiWaterLevel, 9))
      const waterLevel = Math.min(rawWaterLevel, depth)
      const baseAIVerification = {
        verified: true,
        status: 'approved',
        confidence: Number(aiAccuracy ?? 0),
        estimatedDepth: depth,
        waterLevelMeters: waterLevel,
        confidenceDepth: Number(aiConfidenceDepth ?? aiAccuracy ?? 0),
        confidenceWater: Number(aiConfidenceWater ?? aiAccuracy ?? 0),
        remarks: 'Verified by pre-submit AI image analysis.',
        model: String(aiModel || 'private-ai-backend'),
        verificationDate: new Date().toISOString(),
        imagesAnalysed: media.images.length,
      }

      const wellSubmissionData = {
        ...wellData,
        studentId: user.id,
        status: 'pending',
        submittedAt: new Date().toISOString(),
        aiVerification: baseAIVerification,
      }

      if (!isOnline) {
        // Save for offline submission
        await syncService.saveForOfflineSubmission(wellSubmissionData, media)
        
        Alert.alert(
          'Saved Offline 📱',
          'No internet connection detected. Your submission has been saved and will be uploaded automatically when connection is restored.',
          [
            {
              text: 'View My Wells',
              onPress: () => navigation.navigate('Wells', { screen: 'WellsList' })
            },
            {
              text: 'Back to Dashboard',
              onPress: () => navigation.navigate('Dashboard')
            }
          ]
        )
        return
      }

      // Online submission
      const uploadedMedia = await uploadMediaFiles()
      const normalizedGeoTags = normalizeImageGeoTags(imageGeoTags)
      const fallbackGeoTags = deriveImageGeoTagsFromMedia(media?.images || [])
      const finalGeoTags = normalizedGeoTags.length > 0 ? normalizedGeoTags : fallbackGeoTags

      // Prefer EXIF GPS from images over the form-captured device GPS
      const firstGeoTag = pickPreferredGeoTag(finalGeoTags, media?.images || [])
      const exifLat = Number(firstGeoTag?.lat)
      const exifLng = Number(firstGeoTag?.lng)

      const finalWellData = {
        ...wellSubmissionData,
        images: uploadedMedia.images,
        imageHashes: uploadedMedia.imageHashes || [],
        address: normalizeText(wellSubmissionData.address),
        state: normalizeText(wellSubmissionData.state, 'Unknown'),
        district: normalizeText(wellSubmissionData.district, 'Unknown'),
        pincode: normalizePincode(wellSubmissionData.pincode),
        // Use student-editable values (pre-filled by AI, overridable manually)
        depth,
        waterLevel,
        // Per-image geotag array for precise location traceability
        imageGeoTags: finalGeoTags,
        // Override well location with verified EXIF GPS from images
        ...(Number.isFinite(exifLat) && Number.isFinite(exifLng) ? {
          latitude:  exifLat,
          longitude: exifLng,
        } : {}),
        aiVerification: {
          ...baseAIVerification,
          imagesAnalysed: uploadedMedia.images.length || media.images.length,
        },
      }

      console.log('[WellSubmission] Payload summary:', {
        address: finalWellData.address,
        state: finalWellData.state,
        district: finalWellData.district,
        pincode: finalWellData.pincode,
        depth: finalWellData.depth,
        waterLevel: finalWellData.waterLevel,
        imageCount: finalWellData.images.length,
        imageGeoTagCount: finalWellData.imageGeoTags.length,
        latitude: finalWellData.latitude,
        longitude: finalWellData.longitude,
      })

      const response = await wellsAPI.createWell(finalWellData)
      
      if (response.data.success) {
        Alert.alert(
          '🎉 Submitted Successfully!',
          'Your well documentation has been submitted. Your mentor will review it within 24-48 hours.',
          [
            {
              text: 'View My Wells',
              onPress: () => navigation.navigate('Wells', { screen: 'WellsList' })
            },
            {
              text: 'Back to Dashboard',
              onPress: () => navigation.navigate('Dashboard')
            }
          ]
        )
      } else {
        throw new Error(response.data.error || response.data.message || 'Submission failed')
      }
    } catch (error) {
      console.error('Error submitting well:', error)
      const errMsg = buildSubmissionErrorMessage(error)

      // If online but submission failed, offer to save offline
      if (isOnline) {
        Alert.alert(
          'Submission Failed',
          `${errMsg}\n\nWould you like to save this for later?`,
          [
            {
              text: 'Save Offline',
              onPress: async () => {
                try {
                  await syncService.saveForOfflineSubmission({
                    ...wellData,
                    studentId: user.id,
                    status: 'pending',
                    submittedAt: new Date().toISOString()
                  }, media)
                  navigation.navigate('Dashboard')
                } catch (offlineError) {
                  Alert.alert('Error', 'Failed to save offline')
                }
              }
            },
            { text: 'Retry', onPress: submitWell },
            { text: 'Cancel', style: 'cancel' }
          ]
        )
      } else {
        Alert.alert('Error', errMsg)
      }
    } finally {
      setLoading(false)
      setUploadProgress(0)
    }
  }

  const uploadMediaFiles = async () => {
    try {
      // ── Reuse already-uploaded images from AI analysis step ─────────────────
      if (analyzedImageUrls.length > 0) {
        console.log(`♻️  Reusing ${analyzedImageUrls.length} image URLs from AI analysis`)
        setUploadProgress(100)
        return {
          images: analyzedImageUrls.filter(Boolean),
          imageHashes: analyzedImageHashes,
        }
      }

      // ── Normal upload: build a single FormData with all images ───────────────
      const formData = new FormData()

      media.images.forEach((image, i) => {
        formData.append('images', {
          uri:  image.uri,
          type: resolveImageMimeType(image),
          name: buildImageFileName(image, i),
        })
        setUploadProgress(Math.round(((i + 1) / media.images.length) * 70))
      })

      // ── STEP 3 (Mobile): Pass GPS to backend ────────────────────────
      const requestGeo = pickRequestGeoTag(imageGeoTags, media.images, wellData)
      if (requestGeo) {
        formData.append('latitude', String(requestGeo.lat))
        formData.append('longitude', String(requestGeo.lng))
        console.log(`[WellSubmission] Media upload GPS source: ${requestGeo.source}`)
      }

      setUploadProgress(80)
      const response = await mediaAPI.uploadMedia(formData)
      setUploadProgress(100)

      if (!response.data.success) {
        throw new Error(response.data.error || response.data.message || 'Media upload failed')
      }

      // Server returns: { success, data: { imageUrls: [...], imageHashes: [...] } }
      const { imageUrls = [], imageHashes = [] } = response.data.data || {}
      if (!Array.isArray(imageUrls) || imageUrls.length === 0) {
        throw new Error('Media upload succeeded but no image URLs were returned')
      }

      return {
        images: imageUrls.filter(Boolean),
        imageHashes,
      }
    } catch (error) {
      console.error('Error uploading media:', error)
      throw new Error(buildSubmissionErrorMessage(error) || 'Failed to upload media files')
    }
  }

  const goBackToEdit = () => {
    navigation.goBack()
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={goBackToEdit}>
            <Ionicons name="arrow-back" size={24} color="#1F2937" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Review & Submit</Text>
          <View style={styles.backButton} />
        </View>

        {/* AI Analysis Banner */}
        {aiLoading && (
          <View style={styles.aiBanner}>
            <ActivityIndicator size="small" color="#3B82F6" />
            <Text style={styles.aiBannerText}>
              Verifying well images… estimating depth and water level.
            </Text>
          </View>
        )}
        {aiDone && !aiLoading && (
          <View style={[styles.aiBanner, styles.aiBannerDone]}>
            <Ionicons name="checkmark-circle" size={18} color="#10B981" />
            <Text style={[styles.aiBannerText, styles.aiBannerDoneText]}>
              AI estimated → Depth: {aiDepth} m · Water Level: {aiWaterLevel} m
              {aiAccuracy != null ? `  (${aiAccuracy}% confidence)` : ''}
            </Text>
          </View>
        )}

        {/* Network Status */}
        {!isOnline && (
          <View style={styles.offlineNotice}>
            <Ionicons name="wifi-outline" size={20} color="#F59E0B" />
            <Text style={styles.offlineText}>
              No internet connection. Submission will be saved offline.
            </Text>
          </View>
        )}

        {/* Well Information Summary */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="information-circle" size={20} color="#3B82F6" />
            <Text style={styles.sectionTitle}>Well Information</Text>
          </View>
          
          <View style={styles.summaryGrid}>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Type</Text>
              <Text style={styles.summaryValue}>{wellData.wellType}</Text>
            </View>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Water Source</Text>
              <Text style={styles.summaryValue}>
                {wellData.waterSource || wellData.primaryUsage || '—'}
              </Text>
            </View>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Location</Text>
              <Text style={styles.summaryValue}>
                {(() => {
                  const lat = wellData.coordinates?.latitude ?? wellData.latitude ?? null
                  const lng = wellData.coordinates?.longitude ?? wellData.longitude ?? null
                  if (lat != null && lng != null)
                    return `${Number(lat).toFixed(6)}, ${Number(lng).toFixed(6)}`
                  return '—'
                })()}
              </Text>
            </View>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Address</Text>
              <Text style={styles.summaryValue}>{wellData.address}</Text>
            </View>
            {/* Editable depth — AI pre-fills, student can correct */}
            <View style={styles.summaryItemEditable}>
              <Text style={styles.summaryLabel}>Depth (m)</Text>
              <TextInput
                style={styles.editableInput}
                value={editableDepth}
                onChangeText={setEditableDepth}
                keyboardType="numeric"
                placeholder={aiDepth ? String(aiDepth) : 'e.g. 18'}
                placeholderTextColor="#9CA3AF"
              />
              {aiDone && <Text style={styles.aiHint}>AI: {aiDepth}m</Text>}
            </View>
            {/* Editable water level — AI pre-fills, student can correct */}
            <View style={styles.summaryItemEditable}>
              <Text style={styles.summaryLabel}>Water Level (m)</Text>
              <TextInput
                style={styles.editableInput}
                value={editableWaterLevel}
                onChangeText={setEditableWaterLevel}
                keyboardType="numeric"
                placeholder={aiWaterLevel ? String(aiWaterLevel) : 'e.g. 9'}
                placeholderTextColor="#9CA3AF"
              />
              {aiDone && <Text style={styles.aiHint}>AI: {aiWaterLevel}m</Text>}
            </View>
          </View>

          {wellData.riskIndicators && wellData.riskIndicators.length > 0 && (
            <View style={styles.riskSection}>
              <Text style={styles.riskTitle}>Risk Indicators</Text>
              <View style={styles.riskGrid}>
                {wellData.riskIndicators.map((risk, index) => (
                  <View key={index} style={styles.riskTag}>
                    <Text style={styles.riskText}>{RISK_LABELS[risk] || risk}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>
        {/* Media Summary */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="camera" size={20} color="#10B981" />
            <Text style={styles.sectionTitle}>Media Files</Text>
          </View>
          
          {/* Images Preview */}
          <Text style={styles.mediaSubtitle}>Photos ({media.images.length})</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imagesPreview}>
            {media.images.map((image, index) => {
              const geo = imageGeoTags[index] ||
                (image.location ? { lat: image.location.latitude, lng: image.location.longitude } : null)
              return (
                <View key={index} style={styles.imagePreviewContainer}>
                  <Image source={{ uri: image.uri }} style={styles.imagePreview} />
                  <View style={styles.imageIndex}>
                    <Text style={styles.imageIndexText}>{index + 1}</Text>
                  </View>
                  {/* GPS metadata badge */}
                  {geo ? (
                    <View style={styles.gpsBadge}>
                      <Ionicons name="location" size={10} color="#fff" />
                      <Text style={styles.gpsBadgeText}>
                        {geo.lat.toFixed(4)}°, {geo.lng.toFixed(4)}°
                      </Text>
                    </View>
                  ) : (
                    <View style={[styles.gpsBadge, styles.gpsBadgeMissing]}>
                      <Ionicons name="location-outline" size={10} color="#fff" />
                      <Text style={styles.gpsBadgeText}>No GPS</Text>
                    </View>
                  )}
                </View>
              )
            })}
          </ScrollView>

        </View>

          {/* Community Notes */}
        {wellData.communityNotes && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="document-text" size={20} color="#8B5CF6" />
              <Text style={styles.sectionTitle}>Community Notes</Text>
            </View>
            <Text style={styles.notesText}>{wellData.communityNotes}</Text>
          </View>
        )}

        {/* Submission Info */}
        <View style={styles.infoSection}>
          <View style={styles.infoCard}>
            <Ionicons name="time" size={20} color="#F59E0B" />
            <Text style={styles.infoText}>
              Your submission will be reviewed by your mentor within 24-48 hours.
            </Text>
          </View>
          
          <View style={styles.infoCard}>
            <Ionicons name="shield-checkmark" size={20} color="#10B981" />
            <Text style={styles.infoText}>
              All media files will be uploaded with GPS coordinates and timestamps for verification.
            </Text>
          </View>
          
          <View style={styles.infoCard}>
            <Ionicons name="cash" size={20} color="#3B82F6" />
            <Text style={styles.infoText}>
              Upon approval, ₹200 will be credited to your account as honorarium.
            </Text>
          </View>
        </View>

        {/* Upload Progress */}
        {loading && (
          <View style={styles.progressSection}>
            <Text style={styles.progressTitle}>Uploading...</Text>
            <View style={styles.progressBar}>
              <View style={[styles.progressFill, { width: `${uploadProgress}%` }]} />
            </View>
            <Text style={styles.progressText}>{Math.round(uploadProgress)}% complete</Text>
          </View>
        )}

        {/* Submit Button */}
        <View style={styles.submitSection}>
          <TouchableOpacity
            style={[styles.submitButton, (loading || aiLoading) && styles.submitButtonDisabled]}
            onPress={submitWell}
            disabled={loading || aiLoading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : aiLoading ? (
              <>
                <ActivityIndicator color="#fff" size="small" />
                <Text style={[styles.submitButtonText, { marginLeft: 8 }]}>Analysing images…</Text>
              </>
            ) : (
              <>
                <Ionicons name="cloud-upload" size={20} color="#fff" />
                <Text style={styles.submitButtonText}>
              {isOnline ? 'Submit Well Documentation' : 'Save for Later Upload'}
            </Text>
              </>
            )}
          </TouchableOpacity>
          
          <TouchableOpacity
            style={styles.editButton}
            onPress={goBackToEdit}
            disabled={loading}
          >
            <Ionicons name="pencil" size={16} color="#6B7280" />
            <Text style={styles.editButtonText}>Edit Information</Text>
          </TouchableOpacity>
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
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F9FAFB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F2937',
  },
  offlineNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
    marginHorizontal: 16,
    marginVertical: 8,
    borderRadius: 8,
    padding: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#F59E0B',
  },
  offlineText: {
    fontSize: 14,
    color: '#92400E',
    marginLeft: 8,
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
  },
  summaryGrid: {
    gap: 12,
  },
  summaryItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  summaryLabel: {
    fontSize: 14,
    color: '#6B7280',
    fontWeight: '500',
    flex: 1,
  },
  summaryValue: {
    fontSize: 14,
    color: '#1F2937',
    fontWeight: '600',
    flex: 2,
    textAlign: 'right',
  },
  // Editable row — depth / waterLevel
  summaryItemEditable: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    flexWrap: 'wrap',
    gap: 4,
  },
  editableInput: {
    flex: 2,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontSize: 14,
    color: '#1F2937',
    textAlign: 'right',
    backgroundColor: '#F9FAFB',
  },
  aiHint: {
    width: '100%',
    textAlign: 'right',
    fontSize: 11,
    color: '#6B7280',
    fontStyle: 'italic',
    marginTop: 2,
  },
  riskSection: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  riskTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#EF4444',
    marginBottom: 8,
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
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  riskText: {
    fontSize: 12,
    color: '#DC2626',
    fontWeight: '500',
  },
  mediaSubtitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 12,
  },
  imagesPreview: {
    marginBottom: 20,
  },
  imagePreviewContainer: {
    position: 'relative',
    marginRight: 12,
  },
  imagePreview: {
    width: 80,
    height: 60,
    borderRadius: 8,
  },
  imageIndex: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(59, 130, 246, 0.9)',
    borderRadius: 8,
    width: 16,
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageIndexText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '600',
  },
  gpsBadge: {
    position: 'absolute',
    bottom: 3,
    left: 3,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.92)',
    borderRadius: 6,
    paddingHorizontal: 4,
    paddingVertical: 2,
    gap: 2,
  },
  gpsBadgeMissing: {
    backgroundColor: 'rgba(239, 68, 68, 0.9)',
  },
  gpsBadgeText: {
    color: '#fff',
    fontSize: 8,
    fontWeight: '600',
  },
  videoPreview: {
    width: '100%',
    height: 150,
    borderRadius: 8,
    backgroundColor: '#000',
  },
  notesText: {
    fontSize: 14,
    color: '#374151',
    lineHeight: 20,
    backgroundColor: '#F9FAFB',
    padding: 12,
    borderRadius: 8,
  },
  infoSection: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#F0F9FF',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#3B82F6',
  },
  infoText: {
    fontSize: 14,
    color: '#1E40AF',
    marginLeft: 12,
    flex: 1,
    lineHeight: 20,
  },
  progressSection: {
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
  progressTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 12,
    textAlign: 'center',
  },
  progressBar: {
    height: 8,
    backgroundColor: '#E5E7EB',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#3B82F6',
    borderRadius: 4,
  },
  progressText: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
  },
  submitSection: {
    padding: 16,
    paddingBottom: 32,
  },
  // AI analysis banner
  aiBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    marginHorizontal: 16,
    marginTop: 8,
    padding: 12,
  },
  aiBannerText: {
    flex: 1,
    fontSize: 13,
    color: '#1D4ED8',
    fontWeight: '500',
    lineHeight: 18,
  },
  aiBannerDone: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  aiBannerDoneText: {
    color: '#065F46',
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10B981',
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 24,
    marginBottom: 12,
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
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  editButtonText: {
    color: '#6B7280',
    fontSize: 14,
    fontWeight: '500',
    marginLeft: 4,
  },
})
