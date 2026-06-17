import React, { useState, useRef, useEffect } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Image,
  ScrollView,
  Dimensions,
  Platform,
  PermissionsAndroid,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { CameraView, Camera } from 'expo-camera'
import * as ImagePicker from 'expo-image-picker'
import * as Location from 'expo-location'

const { width, height } = Dimensions.get('window')

const MIME_BY_EXTENSION = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
}

const hasValidLatLng = (latitude, longitude) => (
  Number.isFinite(latitude)
  && Number.isFinite(longitude)
  && !(latitude === 0 && longitude === 0)
  && latitude >= -90
  && latitude <= 90
  && longitude >= -180
  && longitude <= 180
)

const getValueByCandidateKeys = (obj, candidates) => {
  if (!obj || typeof obj !== 'object') return undefined

  const keys = Object.keys(obj)
  for (const candidate of candidates) {
    if (Object.prototype.hasOwnProperty.call(obj, candidate)) {
      return obj[candidate]
    }

    const match = keys.find(
      (key) => String(key).toLowerCase() === String(candidate).toLowerCase()
    )
    if (match !== undefined) {
      return obj[match]
    }
  }

  return undefined
}

const resolveExifGpsContainer = (exif) => {
  if (!exif || typeof exif !== 'object') return exif

  const directGps = getValueByCandidateKeys(exif, ['{GPS}', 'GPS', 'gps', 'GPSInfo', 'gpsInfo'])
  if (directGps && typeof directGps === 'object') {
    return directGps
  }

  const nestedGpsKey = Object.keys(exif).find((key) => {
    const lower = String(key).toLowerCase()
    return lower.includes('gps') && exif[key] && typeof exif[key] === 'object'
  })

  if (nestedGpsKey) return exif[nestedGpsKey]
  return exif
}

const parseExifFraction = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN

  if (value && typeof value === 'object') {
    const numerator = Number(value.numerator ?? value.num)
    const denominator = Number(value.denominator ?? value.den ?? 1)
    if (Number.isFinite(numerator) && Number.isFinite(denominator) && denominator !== 0) {
      return numerator / denominator
    }
  }

  const text = String(value || '').trim()
  if (!text) return NaN

  if (text.includes('/')) {
    const [rawNum, rawDen] = text.split('/')
    const num = Number(rawNum)
    const den = Number(rawDen)
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
      return num / den
    }
  }

  const parsed = Number(text)
  return Number.isFinite(parsed) ? parsed : NaN
}

const parseExifCoordinate = (rawValue) => {
  if (rawValue === null || rawValue === undefined) return NaN

  if (Array.isArray(rawValue)) {
    if (rawValue.length === 3) {
      const deg = parseExifFraction(rawValue[0])
      const min = parseExifFraction(rawValue[1])
      const sec = parseExifFraction(rawValue[2])
      if ([deg, min, sec].every(Number.isFinite)) {
        return deg + (min / 60) + (sec / 3600)
      }
    }

    const first = parseExifFraction(rawValue[0])
    return Number.isFinite(first) ? first : NaN
  }

  if (typeof rawValue === 'string') {
    const cleaned = rawValue
      .replace(/deg|°|'/gi, ' ')
      .replace(/\"/g, ' ')
      .replace(/[\[\]()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()

    if (cleaned.includes(',')) {
      const parts = cleaned.split(',').map((part) => parseExifFraction(part.trim()))
      if (parts.length === 3 && parts.every(Number.isFinite)) {
        return parts[0] + (parts[1] / 60) + (parts[2] / 3600)
      }
    }

    const partsBySpace = cleaned.split(' ').map((part) => parseExifFraction(part.trim()))
    if (partsBySpace.length >= 3) {
      const [deg, min, sec] = partsBySpace
      if ([deg, min, sec].every(Number.isFinite)) {
        return deg + (min / 60) + (sec / 3600)
      }
    }

    const direct = parseExifFraction(cleaned)
    if (Number.isFinite(direct)) return direct
  }

  return parseExifFraction(rawValue)
}

const extractAssetLevelGps = (asset) => {
  if (!asset || typeof asset !== 'object') return null

  const lat = Number(
    asset?.location?.latitude
    ?? asset?.latitude
    ?? asset?.lat
  )

  const lng = Number(
    asset?.location?.longitude
    ?? asset?.longitude
    ?? asset?.lng
    ?? asset?.lon
  )

  if (!hasValidLatLng(lat, lng)) return null
  return { latitude: lat, longitude: lng }
}

export default function MediaCaptureScreen({ navigation, route }) {
  const { wellData } = route.params || {}
  const [hasPermission, setHasPermission] = useState(null)
  const [facing, setFacing] = useState('back')
  const [images, setImages] = useState([])
  const [currentLocation, setCurrentLocation] = useState(null)
  const [showCamera, setShowCamera] = useState(false)
  // Whether media-location permission is available for reading EXIF GPS from gallery
  const [mediaLocationPermissionDenied, setMediaLocationPermissionDenied] = useState(false)
  
  const cameraRef = useRef(null)

  useEffect(() => {
    requestPermissions()
    getCurrentLocation()
  }, [])

  const ensureAndroidMediaLocationPermission = async () => {
    if (Platform.OS !== 'android') return true

    const permission = PermissionsAndroid?.PERMISSIONS?.ACCESS_MEDIA_LOCATION
    if (!permission) return true

    try {
      const alreadyGranted = await PermissionsAndroid.check(permission)
      if (alreadyGranted) {
        setMediaLocationPermissionDenied(false)
        return true
      }

      const result = await PermissionsAndroid.request(permission)
      const granted = result === PermissionsAndroid.RESULTS.GRANTED
      setMediaLocationPermissionDenied(!granted)
      return granted
    } catch (error) {
      console.warn('[MediaCapture] ACCESS_MEDIA_LOCATION permission error:', error)
      setMediaLocationPermissionDenied(true)
      return false
    }
  }

  const requestPermissions = async () => {
    // Location permission is optional for media capture.
    const { status: locationStatus } = await Location.requestForegroundPermissionsAsync()
    if (locationStatus !== 'granted') {
    } else {
      // Fetch location immediately after permission granted
      try {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
        setCurrentLocation(loc.coords)
      } catch (err) {
        console.error('Location fetch error after permission grant:', err)
      }
    }

    // Camera + media library
    const { status: cameraStatus }       = await Camera.requestCameraPermissionsAsync()
    const { status: mediaLibraryStatus } = await ImagePicker.requestMediaLibraryPermissionsAsync()

    // Optional permission on Android 10+ to read GPS metadata from gallery EXIF.
    await ensureAndroidMediaLocationPermission()

    const allGranted =
      cameraStatus === 'granted' &&
      mediaLibraryStatus === 'granted'

    setHasPermission(allGranted)

    if (!allGranted) {
      Alert.alert(
        'Permissions Required',
        'Camera, microphone, and media library permissions are required to capture well documentation.',
        [{ text: 'OK' }]
      )
    }
  }

  const getCurrentLocation = async () => {
    try {
      // Check permission first before attempting to fetch
      const { status } = await Location.getForegroundPermissionsAsync()
      if (status !== 'granted') return
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      })
      setCurrentLocation(location.coords)
    } catch (error) {
      console.error('Error getting location:', error)
    }
  }

  /**
   * Extract GPS coordinates from Expo's EXIF data object.
   * Handles iOS format ({ "{GPS}": {...} }) and Android flat format.
   * Returns { latitude, longitude } or null if no valid GPS data.
   */
  const extractExpoExifGps = (exif) => {
    if (!exif) return null
    try {
      // iOS uses '{GPS}' key; Android providers can return GPS in multiple shapes.
      const g = resolveExifGpsContainer(exif)

      const latRaw = getValueByCandidateKeys(g, [
        'Latitude',
        'GPSLatitude',
        'latitude',
        'gpsLatitude',
        'lat',
        '2',
        2,
      ])
      const lonRaw = getValueByCandidateKeys(g, [
        'Longitude',
        'GPSLongitude',
        'longitude',
        'gpsLongitude',
        'lng',
        'lon',
        '4',
        4,
      ])
      const latRefRaw = getValueByCandidateKeys(g, [
        'LatitudeRef',
        'GPSLatitudeRef',
        'latitudeRef',
        'gpsLatitudeRef',
        '1',
        1,
      ])
      const lonRefRaw = getValueByCandidateKeys(g, [
        'LongitudeRef',
        'GPSLongitudeRef',
        'longitudeRef',
        'gpsLongitudeRef',
        '3',
        3,
      ])

      const lat = parseExifCoordinate(latRaw)
      const lon = parseExifCoordinate(lonRaw)
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        return null
      }

      const hasLatRef = latRefRaw !== undefined && latRefRaw !== null && String(latRefRaw).trim() !== ''
      const hasLonRef = lonRefRaw !== undefined && lonRefRaw !== null && String(lonRefRaw).trim() !== ''

      const latitude = hasLatRef
        ? (String(latRefRaw).toUpperCase() === 'S' ? -Math.abs(lat) : Math.abs(lat))
        : lat
      const longitude = hasLonRef
        ? (String(lonRefRaw).toUpperCase() === 'W' ? -Math.abs(lon) : Math.abs(lon))
        : lon

      if (!hasValidLatLng(latitude, longitude)) return null

      return { latitude, longitude }
    } catch {
      return null
    }
  }

  const resolveImageMimeType = (candidateType, uri = '') => {
    const normalizedType = String(candidateType || '').toLowerCase()
    if (normalizedType === 'image/jpeg' || normalizedType === 'image/jpg') return 'image/jpeg'
    if (normalizedType === 'image/png') return 'image/png'

    const ext = String(uri).split('.').pop()?.toLowerCase()
    return MIME_BY_EXTENSION[ext] || 'image/jpeg'
  }

  const buildImageFileName = (providedName, uri, index, mimeType) => {
    if (providedName && String(providedName).trim()) {
      return String(providedName).trim()
    }

    const extFromUri = String(uri || '').split('.').pop()?.toLowerCase()
    const mimeExt = mimeType === 'image/png' ? 'png' : 'jpg'
    const safeExt = extFromUri && MIME_BY_EXTENSION[extFromUri] ? extFromUri : mimeExt
    return `well_image_${index + 1}.${safeExt}`
  }

  const takePicture = async () => {
    // Hard cap — never allow more than 3 photos
    if (images.length >= 3) {
      setShowCamera(false)
      return
    }

    if (cameraRef.current) {
      try {
        // Refresh location right before each shot for precise geotagging
        let shotLocation = currentLocation
        try {
          const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
          shotLocation = loc.coords
          setCurrentLocation(loc.coords)
        } catch (_) {}

        const photo = await cameraRef.current.takePictureAsync({
          quality: 0.8,
          exif: true,
          base64: false,
        })

        const exifGps = extractExpoExifGps(photo.exif)
        const chosenLocation = exifGps || shotLocation
        const gpsSource = exifGps ? 'exif' : 'device'
        const mimeType = resolveImageMimeType(photo.type, photo.uri)
        const fileName = buildImageFileName(photo.fileName, photo.uri, images.length, mimeType)

        const photoWithLocation = {
          ...photo,
          location: chosenLocation,
          timestamp: new Date().toISOString(),
          index: images.length + 1,
          gpsSource,
          type: mimeType,
          mimeType,
          fileName,
        }

        setImages(prev => {
          const updated = [...prev, photoWithLocation]
          if (updated.length >= 3) {
            setShowCamera(false)
          }
          return updated
        })
      } catch (error) {
        console.error('Error taking picture:', error)
        Alert.alert('Error', 'Failed to take picture')
      }
    }
  }

  const pickImageFromLibrary = async () => {
    // Hard cap — never allow more than 3 photos
    if (images.length >= 3) {
      Alert.alert('Limit Reached', 'You have already captured 3 photos.');
      return;
    }

    const mediaLocationGranted = await ensureAndroidMediaLocationPermission()
    if (!mediaLocationGranted) {
      console.warn('[MediaCapture] Media-location permission denied. Continuing without EXIF GPS access.')
    }

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        aspect: [4, 3],
        quality: 1,
        exif: true,
        ...(Platform.OS === 'android' ? { legacy: true } : {}),
      });

      if (!result.canceled && result.assets[0]) {
        // ── STEP 1: Media Type Validation (library pick) ─────────────────
        const asset = result.assets[0];
        const mimeType = resolveImageMimeType(asset.mimeType || asset.type, asset.uri);
        const allowedImageTypes = ['image/jpeg', 'image/png'];
        const uri = asset.uri || '';
        const ext = uri.split('.').pop().toLowerCase();
        const allowedExts = ['jpg', 'jpeg', 'png'];

        if (
          !allowedImageTypes.some(t => mimeType.includes(t.split('/')[1])) &&
          !allowedExts.includes(ext)
        ) {
          Alert.alert('Invalid File', 'Unsupported file type. Please upload image or video.');
          return;
        }

        // ── STEP 3 (Mobile): GPS/Geotag Check ──────────────────────────
        // Library uploads must carry EXIF GPS metadata.
        // Device-location fallback allows non-geotagged unrelated images to slip through.
        let gpsLocation = null
        let gpsSource = 'exif'
        const exifGps = extractExpoExifGps(asset.exif) || extractAssetLevelGps(asset)

        if (exifGps) {
          gpsLocation = exifGps
          console.log(`[MediaCapture] Library image EXIF GPS: ${exifGps.latitude}, ${exifGps.longitude}`)
        } else {
          const exifKeys = asset?.exif && typeof asset.exif === 'object' ? Object.keys(asset.exif).slice(0, 30) : []
          console.log('[MediaCapture] Library EXIF GPS not found', {
            fileName: asset?.fileName,
            assetId: asset?.assetId,
            hasExif: Boolean(asset?.exif),
            exifKeys,
            mediaLocationPermissionDenied,
          })

          // Some Android pickers hide EXIF in JS even for geo-tagged files.
          // Let backend do final EXIF validation on upload to avoid false negatives.
          gpsSource = 'pending-exif'
        }

        const fileName = buildImageFileName(asset.fileName, asset.uri, images.length, mimeType)

        const imageWithLocation = {
          uri:          asset.uri,
          location:     gpsLocation,
          timestamp:    new Date().toISOString(),
          index:        images.length + 1,
          fromLibrary:  true,
          pendingExifValidation: !gpsLocation,
          gpsSource,
          type:         mimeType,
          mimeType,
          fileName,
        };
        setImages(prev => [...prev, imageWithLocation]);

        if (!gpsLocation) {
          Alert.alert(
            'Geo-tag Verification Pending',
            'Photo selected. Geo-tag will be verified during upload. If GPS metadata is missing, submission will be rejected.'
          )
        }
      }
    } catch (error) {
      console.error('Error picking image:', error);
      Alert.alert('Error', 'Failed to pick image');
    }
  };

  const removeImage = (index) => {
    setImages(prev => prev.filter((_, i) => i !== index))
  }

  const proceedToSubmission = () => {
    if (images.length < 3) {
      Alert.alert('Incomplete', 'Please capture all 3 required photos before proceeding.');
      return;
    }
    // Build imageGeoTags array for DB storage
    const imageGeoTags = images
      .map((img, index) => {
        const latitude = Number(img?.location?.latitude)
        const longitude = Number(img?.location?.longitude)
        if (!hasValidLatLng(latitude, longitude)) return null

        return {
          lat:       latitude,
          lng:       longitude,
          timestamp: img.timestamp,
          index:     Number.isInteger(img?.index) ? img.index : index + 1,
          source:    img.gpsSource === 'exif' ? 'exif' : 'device',
        }
      })
      .filter(Boolean)

    navigation.navigate('WellSubmission', {
      wellData,
      media: { images },
      imageGeoTags,
    });
  };

  if (hasPermission === null) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.centerContent}>
          <Text>Requesting permissions...</Text>
        </View>
      </SafeAreaView>
    )
  }

  if (hasPermission === false) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.centerContent}>
          <Ionicons name="camera-outline" size={64} color="#9CA3AF" />
          <Text style={styles.noPermissionText}>Camera permission is required</Text>
          <TouchableOpacity style={styles.retryButton} onPress={requestPermissions}>
            <Text style={styles.retryButtonText}>Grant Permissions</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    )
  }

  if (showCamera) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <CameraView
          ref={cameraRef}
          style={styles.camera}
          facing={facing}
          mode={'picture'}
        >
          <View style={styles.cameraOverlay}>
            {/* Header */}
            <View style={styles.cameraHeader}>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setShowCamera(false)}
              >
                <Ionicons name="close" size={24} color="#fff" />
              </TouchableOpacity>
              
              <Text style={styles.cameraTitle}>
                {`Photo ${images.length + 1} of 3`}
              </Text>
              
              <TouchableOpacity
                style={styles.flipButton}
                onPress={() => setFacing(f => f === 'back' ? 'front' : 'back')}
              >
                <Ionicons name="camera-reverse" size={24} color="#fff" />
              </TouchableOpacity>
            </View>

            {/* Bottom Controls */}
            <View style={styles.cameraControls}>
              <TouchableOpacity style={styles.captureButton} onPress={takePicture}>
                <View style={styles.captureButtonInner} />
              </TouchableOpacity>
            </View>
          </View>
        </CameraView>
      </SafeAreaView>
    )
  }
  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Ionicons name="arrow-back" size={24} color="#1F2937" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Capture Media</Text>
          <View style={styles.backButton} />
        </View>

        {/* Progress Indicator */}
        <View style={styles.progressSection}>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${(images.length / 3) * 100}%` }]} />
          </View>
          <Text style={styles.progressText}>
            {images.length} of 3 photos captured
          </Text>
        </View>

        {/* Images Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="images" size={20} color="#3B82F6" />
            <Text style={styles.sectionTitle}>Photos ({images.length}/3)</Text>
          </View>
          <Text style={styles.sectionSubtitle}>
            Capture 3 clear photos of the well from different angles
          </Text>

          <View style={styles.imagesGrid}>
            {[...Array(3)].map((_, index) => (
              <View key={index} style={styles.imageSlot}>
                {images[index] ? (
                  <View style={styles.imageContainer}>
                    <Image source={{ uri: images[index].uri }} style={styles.capturedImage} />
                    <TouchableOpacity
                      style={styles.removeButton}
                      onPress={() => removeImage(index)}
                    >
                      <Ionicons name="close-circle" size={20} color="#EF4444" />
                    </TouchableOpacity>
                    <View style={styles.imageNumber}>
                      <Text style={styles.imageNumberText}>{index + 1}</Text>
                    </View>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.emptyImageSlot}
                    onPress={() => setShowCamera(true)}
                  >
                    <Ionicons name="camera" size={32} color="#9CA3AF" />
                    <Text style={styles.emptySlotText}>Photo {index + 1}</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </View>

          {images.length < 3 && (
            <TouchableOpacity style={styles.libraryButton} onPress={pickImageFromLibrary}>
              <Ionicons name="library" size={16} color="#6B7280" />
              <Text style={styles.libraryButtonText}>Choose from Library</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Instructions */}
        <View style={styles.instructionsSection}>
          <Text style={styles.instructionsTitle}>📸 Photo Guidelines</Text>
          <Text style={styles.instructionText}>• Take photos from 3 different angles</Text>
          <Text style={styles.instructionText}>• Ensure good lighting and clear visibility</Text>
          <Text style={styles.instructionText}>• Include well structure and surrounding area</Text>
          <Text style={styles.instructionText}>• GPS metadata is optional and will be used when available</Text>
        </View>

        {/* Submit Button */}
        <View style={styles.submitSection}>
          <TouchableOpacity
            style={[
              styles.submitButton,
              images.length < 3 && styles.submitButtonDisabled
            ]}
            onPress={proceedToSubmission}
            disabled={images.length < 3}
          >
            <Ionicons name="checkmark-circle" size={20} color="#fff" />
            <Text style={styles.submitButtonText}>
              Continue to Submission
            </Text>
          </TouchableOpacity>
          
          <Text style={styles.submitNote}>
            All media will be uploaded with timestamps (GPS used when available)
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
  centerContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  noPermissionText: {
    fontSize: 16,
    color: '#6B7280',
    textAlign: 'center',
    marginTop: 16,
    marginBottom: 24,
  },
  retryButton: {
    backgroundColor: '#3B82F6',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  camera: {
    flex: 1,
  },
  cameraOverlay: {
    flex: 1,
    backgroundColor: 'transparent',
    justifyContent: 'space-between',
  },
  cameraHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 50,
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cameraTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  flipButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cameraControls: {
    alignItems: 'center',
    paddingBottom: 50,
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: '#3B82F6',
  },
  captureButtonInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#3B82F6',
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
  progressSection: {
    padding: 20,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  progressBar: {
    height: 6,
    backgroundColor: '#E5E7EB',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#3B82F6',
    borderRadius: 3,
  },
  progressText: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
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
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F2937',
    marginLeft: 8,
  },
  sectionSubtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 16,
  },
  imagesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 16,
  },
  imageSlot: {
    width: (width - 76) / 2,
    aspectRatio: 4/3,
  },
  imageContainer: {
    flex: 1,
    position: 'relative',
  },
  capturedImage: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
  },
  removeButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: '#fff',
    borderRadius: 10,
  },
  imageNumber: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(59, 130, 246, 0.9)',
    borderRadius: 12,
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageNumberText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  emptyImageSlot: {
    flex: 1,
    borderWidth: 2,
    borderColor: '#D1D5DB',
    borderStyle: 'dashed',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
  },
  emptySlotText: {
    fontSize: 12,
    color: '#9CA3AF',
    marginTop: 4,
  },
  libraryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    backgroundColor: '#F9FAFB',
  },
  libraryButtonText: {
    fontSize: 14,
    color: '#6B7280',
    marginLeft: 8,
  },
  instructionsSection: {
    backgroundColor: '#FFFBEB',
    marginHorizontal: 16,
    marginVertical: 8,
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#F59E0B',
  },
  instructionsTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#92400E',
    marginBottom: 8,
    marginTop: 8,
  },
  instructionText: {
    fontSize: 14,
    color: '#92400E',
    marginBottom: 4,
    lineHeight: 20,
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