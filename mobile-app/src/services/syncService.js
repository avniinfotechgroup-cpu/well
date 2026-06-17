import { wellsAPI, mediaAPI } from '../config/api'
import offlineStorage from './offlineStorage'
import Toast from 'react-native-toast-message'

const normalizeText = (value, fallback = '') => {
  const normalized = String(value || '').trim()
  return normalized || fallback
}

const normalizePincode = (value, fallback = '110001') => {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 6)
  return /^[1-9]\d{5}$/.test(digits) ? digits : fallback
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

const normalizeImageGeoTags = (images = []) => (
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

const normalizeProvidedGeoTags = (geoTags = []) => (
  geoTags
    .map((tag, index) => {
      const lat = Number(tag?.lat ?? tag?.latitude)
      const lng = Number(tag?.lng ?? tag?.longitude)
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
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

const pickPreferredGeoTag = (geoTags = [], images = []) => {
  const normalizedGeo = normalizeProvidedGeoTags(geoTags)
  const normalizedFallback = normalizeImageGeoTags(images)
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
    }
  }

  const fallbackLat = Number(wellData?.latitude ?? wellData?.coordinates?.latitude)
  const fallbackLng = Number(wellData?.longitude ?? wellData?.coordinates?.longitude)

  if (!hasValidLatLng(fallbackLat, fallbackLng)) return null

  return {
    lat: fallbackLat,
    lng: fallbackLng,
  }
}

class SyncService {
  constructor() {
    this.isSyncing = false
    this.syncCallbacks = []
  }

  // Add callback for sync status updates
  onSyncStatusChange(callback) {
    this.syncCallbacks.push(callback)
    return () => {
      this.syncCallbacks = this.syncCallbacks.filter(cb => cb !== callback)
    }
  }

  // Notify all callbacks of sync status change
  notifySyncStatus(status) {
    this.syncCallbacks.forEach(callback => callback(status))
  }

  // Sync all pending data when network becomes available
  async syncPendingData() {
    if (this.isSyncing) {
      console.log('Sync already in progress')
      return
    }

    try {
      this.isSyncing = true
      this.notifySyncStatus({ syncing: true, progress: 0 })

      const pendingWells = await offlineStorage.getPendingWells()
      const pendingCount = Object.keys(pendingWells).length

      if (pendingCount === 0) {
        this.notifySyncStatus({ syncing: false, progress: 100 })
        return
      }

      Toast.show({
        type: 'info',
        text1: 'Syncing Data',
        text2: `Uploading ${pendingCount} pending submissions...`
      })

      let syncedCount = 0
      const failedSyncs = []

      for (const [pendingId, pendingWell] of Object.entries(pendingWells)) {
        try {
          await this.syncSingleWell(pendingId, pendingWell)
          syncedCount++
          
          const progress = (syncedCount / pendingCount) * 100
          this.notifySyncStatus({ syncing: true, progress })
          
        } catch (error) {
          console.error(`Failed to sync well ${pendingId}:`, error)
          failedSyncs.push({ pendingId, error: error.message })
          
          // Increment retry count
          pendingWell.retryCount = (pendingWell.retryCount || 0) + 1
          if (pendingWell.retryCount >= 3) {
            // Remove after 3 failed attempts
            await offlineStorage.removePendingWell(pendingId)
          }
        }
      }

      // Show sync results
      if (syncedCount > 0) {
        Toast.show({
          type: 'success',
          text1: 'Sync Complete',
          text2: `Successfully uploaded ${syncedCount} wells`
        })
      }

      if (failedSyncs.length > 0) {
        Toast.show({
          type: 'error',
          text1: 'Sync Issues',
          text2: `${failedSyncs.length} submissions failed to sync`
        })
      }

      this.notifySyncStatus({ syncing: false, progress: 100 })

    } catch (error) {
      console.error('Sync error:', error)
      Toast.show({
        type: 'error',
        text1: 'Sync Failed',
        text2: 'Unable to sync pending data'
      })
      this.notifySyncStatus({ syncing: false, progress: 0 })
    } finally {
      this.isSyncing = false
    }
  }

  // Sync a single well submission
  async syncSingleWell(pendingId, pendingWell) {
    const { wellData, mediaData } = pendingWell

    // Step 1: Upload media files
    const uploadedMedia = await this.uploadMediaFiles(mediaData, wellData)
    const imageGeoTags = normalizeProvidedGeoTags(wellData?.imageGeoTags || [])
    const fallbackGeoTags = normalizeImageGeoTags(mediaData.images)
    const finalGeoTags = imageGeoTags.length > 0 ? imageGeoTags : fallbackGeoTags
    const firstGeoTag = finalGeoTags[0]
    
    // Step 2: Submit well data with media references
    const wellSubmissionData = {
      ...wellData,
      images: uploadedMedia.images,
      imageHashes: uploadedMedia.imageHashes || [],
      address: normalizeText(wellData.address),
      state: normalizeText(wellData.state, 'Unknown'),
      district: normalizeText(wellData.district, 'Unknown'),
      pincode: normalizePincode(wellData.pincode),
      imageGeoTags: finalGeoTags,
      ...(firstGeoTag ? {
        latitude: firstGeoTag.lat,
        longitude: firstGeoTag.lng,
      } : {}),
      ...(wellData?.aiVerification ? { aiVerification: wellData.aiVerification } : {}),
      submittedAt: new Date().toISOString(),
      syncedAt: new Date().toISOString()
    }

    const response = await wellsAPI.createWell(wellSubmissionData)
    
    if (response.data.success) {
      // Remove from pending after successful sync
      await offlineStorage.removePendingWell(pendingId)
      return response.data.data
    } else {
      throw new Error(response.data.message || 'Well submission failed')
    }
  }

  // Upload media files for a well
  async uploadMediaFiles(mediaData, wellData = {}) {
    const formData = new FormData()

    mediaData.images.forEach((image, index) => {
      formData.append('images', {
        uri: image.uri,
        type: resolveImageMimeType(image),
        name: buildImageFileName(image, index)
      })
    })

    const requestGeo = pickRequestGeoTag(wellData?.imageGeoTags || [], mediaData.images, wellData)
    if (requestGeo) {
      formData.append('latitude', String(requestGeo.lat))
      formData.append('longitude', String(requestGeo.lng))
    }

    const response = await mediaAPI.uploadMedia(formData)
    if (!response.data.success) {
      throw new Error(response.data.message || 'Media upload failed')
    }

    const { imageUrls = [], imageHashes = [] } = response.data.data || {}
    if (!Array.isArray(imageUrls) || imageUrls.length === 0) {
      throw new Error('Media upload succeeded but no image URLs were returned')
    }

    return {
      images: imageUrls,
      imageHashes,
    }
  }

  // Save well for offline submission
  async saveForOfflineSubmission(wellData, mediaData) {
    try {
      const pendingId = await offlineStorage.savePendingWell(wellData, mediaData)
      
      Toast.show({
        type: 'info',
        text1: 'Saved Offline',
        text2: 'Your submission will be uploaded when connection is restored'
      })

      return pendingId
    } catch (error) {
      console.error('Error saving for offline submission:', error)
      throw error
    }
  }

  // Get pending submissions count
  async getPendingCount() {
    try {
      const pending = await offlineStorage.getPendingWells()
      return Object.keys(pending).length
    } catch (error) {
      console.error('Error getting pending count:', error)
      return 0
    }
  }

  // Force sync (manual trigger)
  async forcSync() {
    if (this.isSyncing) {
      Toast.show({
        type: 'info',
        text1: 'Sync in Progress',
        text2: 'Please wait for current sync to complete'
      })
      return
    }

    await this.syncPendingData()
  }

  // Clear all pending data (use with caution)
  async clearPendingData() {
    try {
      await offlineStorage.clearAllData()
      Toast.show({
        type: 'success',
        text1: 'Data Cleared',
        text2: 'All offline data has been cleared'
      })
    } catch (error) {
      console.error('Error clearing pending data:', error)
      Toast.show({
        type: 'error',
        text1: 'Clear Failed',
        text2: 'Unable to clear offline data'
      })
    }
  }
}

export default new SyncService()