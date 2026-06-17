import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useAPI } from '../../hooks/useAPI'
import { wellsAPI, mediaAPI } from '../../services/api'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { LoadingSpinner } from '../../components/ui/LoadingSpinner'
import { 
  MapPin, 
  Camera, 
  AlertTriangle, 
  CheckCircle,
  Upload,
  X,
  Loader2,
  Zap
} from 'lucide-react'
import toast from 'react-hot-toast'

export default function CreateWell({ onSuccess }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { loading, execute } = useAPI()
  
  const [formData, setFormData] = useState({
    geoLocation: { type: 'Point', coordinates: [0, 0] },
    address: '',
    state: '',
    district: '',
    pincode: '',
    operationalStatus: 'functional',
    depth: '',
    waterLevel: '',
    wellType: 'stepwell',
    primaryUsage: 'domestic',
    ownership: 'private',
    waterQuality: 'unknown',
    lastMaintenance: '',
    riskIndicators: [],
    communityNotes: ''
  })

  const [images, setImages] = useState([null, null, null])
  const [imagePreviews, setImagePreviews] = useState([null, null, null])
  const [imageGeoTags, setImageGeoTags] = useState([null, null, null])
  const [uploading, setUploading] = useState(false)
  const [gettingLocation, setGettingLocation] = useState(false)
  const [wellsRemaining, setWellsRemaining] = useState(5)
  const [mediaUploading, setMediaUploading] = useState(false)
  const [mediaProgress, setMediaProgress] = useState('')

  // ─── AI Image Analysis state ──────────────────────────────────────
  const [aiAnalysisLoading, setAiAnalysisLoading] = useState(false)
  const [aiAnalysisDone, setAiAnalysisDone] = useState(false)
  const [aiAccuracy, setAiAccuracy] = useState(null)
  const [aiWellType, setAiWellType] = useState(null)
  const [analyzedImageUrls, setAnalyzedImageUrls] = useState([])  // reuse at submit
  const [analyzedImageHashes, setAnalyzedImageHashes] = useState([])
  const aiDebounceRef = useRef(null)

  // ─── Location ref (always up-to-date, usable inside async closures) ─────
  const locationRef = useRef({ latitude: 0, longitude: 0 })

  // Keep locationRef in sync with form state
  useEffect(() => {
    locationRef.current = {
      latitude:  formData.geoLocation.coordinates[1],
      longitude: formData.geoLocation.coordinates[0],
    }
  }, [formData.geoLocation.coordinates])

  /**
   * Promise-based geolocation helper.
   * Captures browser GPS, updates formData + locationRef, reverse-geocodes.
   * Returns { latitude, longitude } on success.
   * Throws an Error on denial or if API is unavailable.
   */
  const captureGeolocation = () => new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported by your browser.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords
        locationRef.current = { latitude, longitude }
        setFormData(prev => ({
          ...prev,
          geoLocation: { type: 'Point', coordinates: [longitude, latitude] },
        }))
        // Best-effort reverse geocode
        try {
          const resp = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
          )
          const data = await resp.json()
          if (data.address) {
            setFormData(prev => ({
              ...prev,
              address:  data.display_name || '',
              state:    data.address.state || '',
              district: data.address.county || data.address.state_district || '',
              pincode:  data.address.postcode || '',
            }))
          }
        } catch { /* geocode failure is non-fatal */ }
        resolve({ latitude, longitude })
      },
      (err) => reject(err)
    )
  })

  // Compress image using canvas (client-side) - MUCH FASTER than server processing
  const compressImage = async (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.readAsDataURL(file)
      reader.onload = (event) => {
        const img = new Image()
        img.src = event.target.result
        img.onload = () => {
          const canvas = document.createElement('canvas')
          let width = img.width
          let height = img.height
          
          // Resize if too large (max 1920px width)
          if (width > 1920) {
            height = (height * 1920) / width
            width = 1920
          }
          
          canvas.width = width
          canvas.height = height
          const ctx = canvas.getContext('2d')
          ctx.drawImage(img, 0, 0, width, height)
          
          // Compress to JPEG at 75% quality for even faster processing
          canvas.toBlob(
            (blob) => {
              const compressedFile = new File([blob], file.name, {
                type: 'image/jpeg',
                lastModified: Date.now()
              })
              const originalMB = (file.size / 1024 / 1024).toFixed(2)
              const compressedMB = (compressedFile.size / 1024 / 1024).toFixed(2)
              console.log(`✅ Compressed ${file.name}: ${originalMB}MB → ${compressedMB}MB`)
              resolve(compressedFile)
            },
            'image/jpeg',
            0.75
          )
        }
        img.onerror = () => reject(new Error('Failed to load image'))
      }
      reader.onerror = () => reject(new Error('Failed to read file'))
    })
  }

  // ─── AI Image Analysis ───────────────────────────────────────────────────
  // Called when all 3 image slots are filled (debounced 800 ms).
  // Sends the raw selected files directly to the backend analyze endpoint,
  // which saves them to a temp folder, runs the Python script, and returns
  // depth + water level estimates. The returned image URLs are stored so
  // the final form submit can skip a second upload.
  const triggerAIAnalysis = useCallback(async (currentImages, currentGeoTags = imageGeoTags) => {
    const validFiles = currentImages.filter(Boolean)
    if (validFiles.length !== 3) return

    setAiAnalysisLoading(true)
    setAiAnalysisDone(false)
    setAnalyzedImageUrls([])
    setAnalyzedImageHashes([])

    try {
      const fd = new FormData()
      for (const file of validFiles) {
        fd.append('images', file)
      }

      // ── STEP 3 (Web): Prefer image EXIF GPS, fallback to captured device GPS ─
      const firstExifTag = (currentGeoTags || []).find((tag) => tag?.hasGPS)
      const lat = firstExifTag?.latitude ?? locationRef.current.latitude ?? formData.geoLocation.coordinates[1]
      const lng = firstExifTag?.longitude ?? locationRef.current.longitude ?? formData.geoLocation.coordinates[0]
      if (lat && lng) {
        fd.append('latitude',  String(lat))
        fd.append('longitude', String(lng))
      }

      console.log('🤖 Starting AI analysis on 3 image(s)…')
      const response = await wellsAPI.analyzeImages(fd)
      const data = response.data?.data

      if (!data) throw new Error('Empty response from analyser')

      // Handle backend structured rejection (Steps 1-3 failures)
      if (data.status === 'rejected') {
        // Remove all analyzed images from UI
        setImages(currentImages.map(() => null))
        setImagePreviews(currentImages.map(() => null))
        setImageGeoTags(currentImages.map(() => null))

        const detailedLines = Array.isArray(data.perImageAnalysis)
          ? data.perImageAnalysis
              .filter((item) => item && item.is_well === false)
              .slice(0, 3)
              .map((item) => {
                const idx = item.index ?? '?'
                const obj = item.detected_object || 'unknown object'
                return `Image ${idx}: ${obj}`
              })
          : []
        
        // Show specific error message
        const errorMsg = data.reason === 'Upload a valid well image only.' 
          ? '❌ This is not a well image. Please upload a clear photo of the well opening from above.'
          : data.reason || 'Image rejected by validation.'

        const fullErrorMsg = detailedLines.length
          ? `${errorMsg}\n${detailedLines.join('\n')}`
          : errorMsg
        
        toast.error(fullErrorMsg, { duration: 7000 })
        console.log(`❌ Image rejected: ${data.reason}`)
        return
      }

      // Auto-fill depth + water level
      setFormData(prev => ({
        ...prev,
        depth:      data.depth      != null ? String(data.depth)      : prev.depth,
        waterLevel: data.waterLevel != null ? String(data.waterLevel) : prev.waterLevel,
      }))

      setAiAccuracy(data.overallAccuracy)
      setAiWellType(data.wellType)
      setAnalyzedImageUrls(data.imageUrls || [])
      setAnalyzedImageHashes(data.imageHashes || [])
      setAiAnalysisDone(true)

      toast.success(
        `AI estimated → Depth: ${data.depth} m | Water Level: ${data.waterLevel} m` +
        (data.overallAccuracy ? ` (${data.overallAccuracy}% confidence)` : ''),
        { duration: 5000, icon: '🤖' }
      )
      console.log(`✅ AI analysis done:`, data)
    } catch (error) {
      console.error('🤖 AI analysis failed:', error.message)
      // Check for 422 validation rejection (non-well image)
      if (error.response?.status === 422) {
        // Remove all analyzed images
        setImages(currentImages.map(() => null))
        setImagePreviews(currentImages.map(() => null))
        setImageGeoTags(currentImages.map(() => null))
      }
      
      // Prefer structured rejection reason, then server message, then generic
      const serverMsg =
        error.response?.data?.reason   ||
        error.response?.data?.message  ||
        error.response?.data?.error    ||
        null

      const serverDetails = Array.isArray(error.response?.data?.perImageAnalysis)
        ? error.response.data.perImageAnalysis
            .filter((item) => item && item.is_well === false)
            .slice(0, 3)
            .map((item) => `Image ${item.index ?? '?'}: ${item.detected_object || 'unknown object'}`)
        : []
      
      const displayMsg = serverMsg?.includes('well') 
        ? `❌ ${serverMsg}`
        : serverMsg || 'Image analysis failed – you can enter depth & water level manually.'

      const finalMsg = serverDetails.length
        ? `${displayMsg}\n${serverDetails.join('\n')}`
        : displayMsg
      
      toast.error(finalMsg, { duration: 7000 })
    } finally {
      setAiAnalysisLoading(false)
    }
  }, [formData.geoLocation.coordinates, imageGeoTags])

  useEffect(() => {
    checkWellsLimit()
  }, [])

  const checkWellsLimit = async () => {
    try {
      console.log('👤 Checking wells limit for user:', user)
      const result = await execute(() => wellsAPI.getWells({ limit: 100, page: 1 }))
      console.log('📊 Wells limit check result:', result)
      if (result.success) {
        // Use pagination.totalItems (authoritative server count) rather than
        // the length of the returned array, which is capped to `limit`.
        const totalItems = result.data?.pagination?.totalItems
        const wells = result.data?.data || []
        const activeWells = Array.isArray(wells)
          ? wells.filter(well => String(well?.mentorApprovalStatus || well?.approvalStatus || '').toLowerCase() !== 'rejected')
          : []
        const submitted = Array.isArray(wells)
          ? activeWells.length
          : ((totalItems != null) ? totalItems : 0)
        const remaining = 5 - submitted
        console.log(`✅ Wells: ${submitted}/20, Remaining: ${remaining}`)
        setWellsRemaining(remaining)
        
        if (remaining <= 0) {
          toast.error('You have reached the maximum limit of 5 wells')
          navigate('/dashboard/student')
        }
      } else {
        console.error('❌ Failed to check wells limit:', result.error)
      }
    } catch (error) {
      console.error('❌ Error checking wells limit:', error)
    }
  }

  // Retry logic for media uploads with exponential backoff
  const uploadMediaWithRetry = async (mediaFormData, maxRetries = 3) => {
    let lastError = null
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      let uploadStartTime = Date.now() // Declare at loop level so it's accessible in catch
      
      try {
        setMediaProgress(`Uploading media (attempt ${attempt}/${maxRetries})...`)
        console.log(`📤 Upload attempt ${attempt}/${maxRetries} starting...`)
        
        // Log FormData contents before sending
        console.log(`📦 FormData contents:`)
        let fileCount = { images: 0 }
        for (let [key, value] of mediaFormData.entries()) {
          if (key === 'images') fileCount.images++
        }
        console.log(`   - Images: ${fileCount.images}`)
        console.log(`🚀 Sending POST /api/media/upload request...`)
        
        const response = await mediaAPI.uploadMedia(mediaFormData)
        
        const uploadTime = Date.now() - uploadStartTime
        console.log(`✅ Media upload succeeded in ${uploadTime}ms (attempt ${attempt})`)
        
        setMediaProgress('')
        return {
          imageUrls: response.data?.data?.imageUrls || [],
          imageHashes: response.data?.data?.imageHashes || [],
        }
      } catch (error) {
        const uploadTime = Date.now() - uploadStartTime
        console.warn(`❌ Upload attempt ${attempt} failed after ${uploadTime}ms:`, error.message)
        console.error(`📋 Full error details:`, {
          code: error.code,
          message: error.message,
          status: error.response?.status,
          data: error.response?.data
        })
        
        lastError = error
        // Retry on timeout or network errors, but not validation errors
        const isRetryable = error.code === 'ECONNABORTED' || error.code === 'ENOTFOUND' || error.code === 'ETIMEDOUT'
        
        if (isRetryable && attempt < maxRetries) {
          // Exponential backoff: 2s, 4s, 8s
          const waitTime = Math.pow(2, attempt) * 1000
          console.warn(`⏳ Retrying in ${waitTime/1000}s (${maxRetries - attempt} retries left)...`)
          setMediaProgress(`Retrying in ${waitTime/1000}s...`)
          await new Promise(r => setTimeout(r, waitTime))
        } else if (attempt < maxRetries) {
          // Non-retryable error but still have attempts left - try again with shorter delay
          const waitTime = 1000
          console.warn(`⏳ Retrying in ${waitTime/1000}s after error...`)
          setMediaProgress(`Retrying...`)
          await new Promise(r => setTimeout(r, waitTime))
        }
      }
    }
    
    setMediaProgress('')
    console.error(`❌ All ${maxRetries} upload attempts failed`)
    throw lastError
  }

  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser')
      return
    }

    setGettingLocation(true)
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords
        // Update ref immediately so handleImageChange sees it right away
        locationRef.current = { latitude, longitude }
        setFormData(prev => ({
          ...prev,
          geoLocation: {
            type: 'Point',
            coordinates: [longitude, latitude]
          }
        }))
        
        // Reverse geocode to get address
        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
          )
          const data = await response.json()
          
          if (data.address) {
            setFormData(prev => ({
              ...prev,
              address: data.display_name || '',
              state: data.address.state || '',
              district: data.address.county || data.address.state_district || '',
              pincode: data.address.postcode || ''
            }))
          }
        } catch (error) {
          console.error('Geocoding error:', error)
        }
        
        setGettingLocation(false)
        toast.success('Location captured successfully')
      },
      (error) => {
        setGettingLocation(false)
        toast.error('Error getting location: ' + error.message)
      }
    )
  }

  // ─── STEP 1+3 validation constants ─────────────────────────────────────
  const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png']

  /**
   * Zero-dependency JPEG EXIF GPS extractor.
   * Parses raw bytes directly via FileReader + ArrayBuffer / DataView.
   * No external library — avoids the notorious exif-js `n is not defined` bug.
   * Returns { latitude, longitude } when EXIF GPS tags are present, otherwise null.
   */
  const readImageExifGps = (file) => new Promise((resolve) => {
    const fr = new FileReader()
    fr.onload = (e) => {
      try {
        const buf  = e.target.result
        const view = new DataView(buf)

        // Must start with JPEG magic bytes FF D8
        if (view.getUint16(0) !== 0xFFD8) { resolve(null); return }

        let offset = 2
        while (offset < buf.byteLength - 3) {
          const marker = view.getUint16(offset)
          offset += 2

          if (marker === 0xFFE1) {              // APP1 segment
            const segEnd = offset + view.getUint16(offset)
            offset += 2

            // Must contain "Exif\0\0" header
            const hdr = String.fromCharCode(
              view.getUint8(offset),   view.getUint8(offset + 1),
              view.getUint8(offset + 2), view.getUint8(offset + 3),
              view.getUint8(offset + 4), view.getUint8(offset + 5)
            )
            if (hdr !== 'Exif\0\0') { offset = segEnd - 2; continue }

            const tiff = offset + 6   // TIFF header starts here

            // Determine byte order: 0x4949 = little-endian, 0x4D4D = big-endian
            const le  = view.getUint16(tiff) === 0x4949
            const u16 = (o) => view.getUint16(o, le)
            const u32 = (o) => view.getUint32(o, le)
            const rat = (o) => {
              const n = view.getUint32(o, le)
              const d = view.getUint32(o + 4, le)
              return d !== 0 ? n / d : 0
            }

            if (u16(tiff + 2) !== 42) { resolve(null); return }  // TIFF magic

            // Walk IFD0 to find GPS Info IFD (tag 0x8825)
            const ifd0 = tiff + u32(tiff + 4)
            const cnt0 = u16(ifd0)
            let gpsOff = null
            for (let i = 0; i < cnt0; i++) {
              const entry = ifd0 + 2 + i * 12
              if (u16(entry) === 0x8825) { gpsOff = tiff + u32(entry + 8); break }
            }
            if (!gpsOff) { resolve(null); return }

            // Walk GPS IFD - read the four GPS tags we need
            const gCnt = u16(gpsOff)
            let latRef = null, lat = null, lonRef = null, lon = null
            for (let i = 0; i < gCnt; i++) {
              const entry = gpsOff + 2 + i * 12
              const tag   = u16(entry)
              if (tag === 0x01) {       // GPSLatitudeRef
                latRef = String.fromCharCode(view.getUint8(entry + 8))
              } else if (tag === 0x02) { // GPSLatitude (3 unsigned rationals)
                const o = tiff + u32(entry + 8)
                lat = rat(o) + rat(o + 8) / 60 + rat(o + 16) / 3600
              } else if (tag === 0x03) { // GPSLongitudeRef
                lonRef = String.fromCharCode(view.getUint8(entry + 8))
              } else if (tag === 0x04) { // GPSLongitude (3 unsigned rationals)
                const o = tiff + u32(entry + 8)
                lon = rat(o) + rat(o + 8) / 60 + rat(o + 16) / 3600
              }
            }

            if (lat == null || lon == null) { resolve(null); return }

            const latitude  = latRef  === 'S' ? -lat : lat
            const longitude = lonRef === 'W' ? -lon : lon

            // Sanity-check the result
            if (
              isNaN(latitude)  || isNaN(longitude)    ||
              (latitude === 0  && longitude === 0)     ||
              latitude  < -90  || latitude  > 90       ||
              longitude < -180 || longitude > 180
            ) { resolve(null); return }

            resolve({ latitude, longitude })
            return
          }

          // Non-APP1 segment — skip or stop at Start-Of-Scan
          if ((marker & 0xFF00) !== 0xFF00 || marker === 0xFFDA) break
          offset += view.getUint16(offset)  // segLen includes the 2-byte length field itself
        }

        resolve(null)  // reached end without finding GPS
      } catch { resolve(null) }
    }
    fr.onerror = () => resolve(null)
    fr.readAsArrayBuffer(file)
  })

  const haversineMeters = (lat1, lng1, lat2, lng2) => {
    const toRad = (deg) => (deg * Math.PI) / 180
    const dLat = toRad(lat2 - lat1)
    const dLng = toRad(lng2 - lng1)
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2)
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    return 6371000 * c
  }

  const handleImageChange = async (index, event) => {
    const file = event.target.files[0]
    if (!file) return

    // ── STEP 1: Media Type Validation ────────────────────────────────────
    if (!ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) {
      toast.error('Unsupported file type.')
      event.target.value = ''
      return
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Image size must be less than 10MB')
      event.target.value = ''
      return
    }

    // ── STEP 3 (Web): EXIF GPS Metadata (mandatory) ──────────────────────
    const gpsToastId = toast.loading('Checking image GPS metadata…')
    const exifGps = await readImageExifGps(file)
    toast.dismiss(gpsToastId)

    if (!exifGps) {
      toast.error('Geo-tagged image required. Please upload a photo with EXIF GPS metadata.')
      event.target.value = ''
      return
    }

    if (exifGps) {
      // Auto-populate well location from EXIF GPS only when device GPS
      // has not been captured yet.
      const isFirstGps =
        locationRef.current.latitude  === 0 &&
        locationRef.current.longitude === 0

      if (isFirstGps) {
        locationRef.current = { latitude: exifGps.latitude, longitude: exifGps.longitude }
        setFormData(prev => ({
          ...prev,
          geoLocation: { type: 'Point', coordinates: [exifGps.longitude, exifGps.latitude] },
        }))
        // Reverse geocode in background (non-blocking)
        fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${exifGps.latitude}&lon=${exifGps.longitude}`)
          .then(r => r.json())
          .then(data => {
            if (data.address) {
              setFormData(prev => ({
                ...prev,
                address:  data.display_name || '',
                state:    data.address.state || '',
                district: data.address.county || data.address.state_district || '',
                pincode:  data.address.postcode || '',
              }))
            }
          })
          .catch(() => {})
      } else {
        const distanceM = haversineMeters(
          locationRef.current.latitude,
          locationRef.current.longitude,
          exifGps.latitude,
          exifGps.longitude
        )
        if (distanceM > 120) {
          toast(
            `Image EXIF GPS differs from captured location by ${Math.round(distanceM)} m.`,
            { icon: '⚠️', duration: 5000 }
          )
        }
      }

      toast.success(
        `GPS metadata detected: ${exifGps.latitude.toFixed(5)}°, ${exifGps.longitude.toFixed(5)}°`,
        { icon: '📍', duration: 3000 }
      )
    }

    const newImages = [...images]
    newImages[index] = file

    // Store EXIF GPS per image slot
    const newGeoTags = [...imageGeoTags]
    newGeoTags[index] = exifGps
      ? {
          hasGPS:    true,
          latitude:  exifGps.latitude,
          longitude: exifGps.longitude,
        }
      : {
          hasGPS: false,
        }

    const reader = new FileReader()
    reader.onloadend = () => {
      const newPreviews = [...imagePreviews]
      newPreviews[index] = reader.result
      setImagePreviews(newPreviews)
    }
    reader.readAsDataURL(file)

    setImages(newImages)
    setImageGeoTags(newGeoTags)

    // Debounce AI analysis: run only when all 3 image slots are filled.
    if (aiDebounceRef.current) clearTimeout(aiDebounceRef.current)
    const selectedCount = newImages.filter(Boolean).length
    if (selectedCount === 3) {
      aiDebounceRef.current = setTimeout(() => {
        triggerAIAnalysis(newImages, newGeoTags)
      }, 800)
    } else {
      setAiAnalysisDone(false)
      setAiAccuracy(null)
      setAiWellType(null)
      setAnalyzedImageUrls([])
      setAnalyzedImageHashes([])
      setFormData(prev => ({ ...prev, depth: '', waterLevel: '' }))
    }
  }

  const handleRemoveImage = (index) => {
    const newImages = [...images]
    newImages[index] = null
    setImages(newImages)

    const newPreviews = [...imagePreviews]
    newPreviews[index] = null
    setImagePreviews(newPreviews)

    const newGeoTags = [...imageGeoTags]
    newGeoTags[index] = null
    setImageGeoTags(newGeoTags)

    // Reset AI analysis whenever an image is removed so fields aren't stale
    setAiAnalysisDone(false)
    setAiAccuracy(null)
    setAiWellType(null)
    setAnalyzedImageUrls([])
    setAnalyzedImageHashes([])

    // Re-trigger only when exactly 3 images are present.
    if (aiDebounceRef.current) clearTimeout(aiDebounceRef.current)
    const selectedCount = newImages.filter(Boolean).length
    if (selectedCount === 3) {
      aiDebounceRef.current = setTimeout(() => {
        triggerAIAnalysis(newImages, newGeoTags)
      }, 800)
    } else {
      // Less than 3 images – clear auto-filled values.
      setFormData(prev => ({ ...prev, depth: '', waterLevel: '' }))
    }
  }

  const handleInputChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: value
    }))
  }

  const handleRiskIndicatorChange = (indicator) => {
    setFormData(prev => ({
      ...prev,
      riskIndicators: prev.riskIndicators.includes(indicator)
        ? prev.riskIndicators.filter(i => i !== indicator)
        : [...prev.riskIndicators, indicator]
    }))
  }

  const validateForm = () => {
    console.log('🔍 Validating form...')
    
    // Check exactly 3 images.
    const validImages = images.filter(img => img !== null)
    console.log(`📸 Valid images: ${validImages.length}/3`)
    if (validImages.length !== 3) {
      toast.error('Please upload exactly 3 images')
      console.error('❌ Validation failed: Exactly 3 images are required')
      return false
    }

    const missingGeoCount = images.reduce((count, img, idx) => {
      if (!img) return count
      return imageGeoTags[idx]?.hasGPS ? count : count + 1
    }, 0)
    if (missingGeoCount > 0) {
      toast.error('All uploaded images must be geo-tagged (EXIF GPS required)')
      console.error('❌ Validation failed: One or more images are missing EXIF GPS metadata')
      return false
    }

    // Check location
    console.log('📍 Location:', formData.geoLocation.coordinates)
    if (!formData.geoLocation.coordinates[0] || !formData.geoLocation.coordinates[1]) {
      toast.error('Please capture GPS location')
      console.error('❌ Validation failed: No GPS location')
      return false
    }

    // Check required fields
    console.log('📝 Address:', formData.address)
    console.log('📝 State:', formData.state)
    console.log('📝 District:', formData.district)
    if (!formData.address || !formData.state || !formData.district) {
      toast.error('Please fill all required fields (Address, State, District)')
      console.error('❌ Validation failed: Missing required fields')
      return false
    }

    console.log('📏 Depth:', formData.depth)
    console.log('💧 Water Level:', formData.waterLevel)
    if (!formData.depth || !formData.waterLevel) {
      toast.error('Please enter depth and water level')
      console.error('❌ Validation failed: Missing depth or water level')
      return false
    }

    console.log('✅ Form validation passed!')
    return true
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    console.log('📝 Form submission started...')

    if (!aiAnalysisDone) {
      toast.error('AI verification of your well images is still in progress. Please wait for the analysis to complete before submitting.')
      return
    }
    
    if (!validateForm()) {
      console.warn('❌ Form validation failed')
      return
    }
    
    console.log('✅ Form validation passed')
    setUploading(true)
    setMediaUploading(true)
    try {
      const normalizedGeoTags = imageGeoTags
        .map((tag, index) => {
          if (!tag || !tag.hasGPS) return null
          const lat = Number(tag.latitude)
          const lng = Number(tag.longitude)
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
          return {
            lat,
            lng,
            index: index + 1,
            source: 'exif',
          }
        })
        .filter(Boolean)

      // ─── 1. Media upload ──────────────────────────────────────────────────
      let imageUrls = []
      let imageHashes = []

      if (analyzedImageUrls.length > 0) {
        // Images were already saved to disk by the AI analyze endpoint.
        // Reuse those paths – no second upload needed.
        imageUrls = analyzedImageUrls
        imageHashes = analyzedImageHashes
        console.log(`♻️  Reusing ${imageUrls.length} already-uploaded image(s) from AI analysis`)
        setMediaUploading(false)
      } else {
        // Normal flow: compress images + upload everything together
        setMediaProgress('Compressing images...')
        const mediaFormData = new FormData()
        const validImages = images.filter(Boolean)

        console.log(`🎯 Ready to compress ${validImages.length} images`)
        console.log(`🚀 Starting parallel compression of ${validImages.length} images...`)
        const compressionStartTime = Date.now()

        const compressPromises = validImages.map((img, index) =>
          compressImage(img)
            .then(compressed => {
              setMediaProgress(`Compressing images... (${index + 1}/${validImages.length})`)
              return { success: true, file: compressed, index }
            })
            .catch(error => {
              console.warn(`❌ Error compressing image ${index + 1}:`, error)
              setMediaProgress(`Compressing images... (${index + 1}/${validImages.length}) ⚠️`)
              return { success: false, file: img, index }
            })
        )

        const compressionResults = await Promise.all(compressPromises)
        const compressionTimeMs = Date.now() - compressionStartTime
        console.log(`⚡ Parallel compression completed in ${compressionTimeMs}ms (${validImages.length} images)`)

        compressionResults.forEach(result => {
          mediaFormData.append('images', result.file)
        })

        // ── STEP 3 (Web): Prefer first image EXIF GPS, fallback to device GPS ─
        const firstExifTag = normalizedGeoTags[0]
        const uploadLat = firstExifTag?.lat ?? locationRef.current.latitude ?? formData.geoLocation.coordinates[1]
        const uploadLng = firstExifTag?.lng ?? locationRef.current.longitude ?? formData.geoLocation.coordinates[0]
        if (uploadLat && uploadLng) {
          mediaFormData.append('latitude',  String(uploadLat))
          mediaFormData.append('longitude', String(uploadLng))
        }

        const hasMediaToUpload = validImages.length > 0
        if (hasMediaToUpload) {
          try {
            console.log('📤 Starting media upload...')
            const mediaResult = await uploadMediaWithRetry(mediaFormData)
            imageUrls = mediaResult.imageUrls
            imageHashes = mediaResult.imageHashes || []
            setMediaUploading(false)
            console.log(`✅ Media uploaded: ${imageUrls.length} images`)
            toast.success('Media uploaded successfully!', { duration: 2 })
          } catch (mediaErr) {
            setMediaUploading(false)
            const errorMsg =
              mediaErr?.response?.data?.reason ||
              mediaErr?.response?.data?.message ||
              mediaErr?.response?.data?.error ||
              mediaErr.message ||
              'Media upload failed'
            console.error('❌ Media upload error after retries:', errorMsg)
            if (errorMsg.includes('timeout')) {
              toast.error('Media upload timed out. Check your internet connection and try again.', { duration: 5 })
              setUploading(false)
              return
            }
            toast.error(errorMsg, { duration: 5 })
            console.error('Media upload failed, aborting submission:', errorMsg)
            setUploading(false)
            return
          }
        } else {
          // No images to upload
          setMediaUploading(false)
        }
      } // end normal (non-AI) upload path
      setMediaProgress('')

      // ─── 2. Build flat payload matching backend Joi schema ────────────────

      const wellPayload = {
        latitude:  formData.geoLocation.coordinates[1],
        longitude: formData.geoLocation.coordinates[0],
        address:   formData.address,
        state:     formData.state,
        district:  formData.district,
        pincode:   formData.pincode || '110001',
        operationalStatus: formData.operationalStatus,
        depth:     parseFloat(formData.depth),
        waterLevel: parseFloat(formData.waterLevel),
        wellType:  formData.wellType,
        primaryUsage: formData.primaryUsage,
        ownership: formData.ownership,
        waterQuality: formData.waterQuality,
        lastMaintenance: formData.lastMaintenance || undefined,
        riskIndicators: formData.riskIndicators,
        communityNotes: formData.communityNotes || '',
        images:  imageUrls,
        imageHashes,
        imageGeoTags: normalizedGeoTags,
        aiVerification: {
          verified: aiAnalysisDone,
          status: aiAnalysisDone ? 'approved' : 'pending',
          confidence: Number(aiAccuracy ?? 0),
          estimatedDepth: Number(formData.depth),
          waterLevelMeters: Number(formData.waterLevel),
          confidenceDepth: Number(aiAccuracy ?? 0),
          confidenceWater: Number(aiAccuracy ?? 0),
          remarks: aiAnalysisDone
            ? 'Verified by pre-submit AI image analysis.'
            : 'AI analysis pending',
          model: 'private-ai-backend',
          verificationDate: new Date().toISOString(),
          imagesAnalysed: imageUrls.length || selectedImages.length,
        },
      }

      console.log('📋 Well payload prepared:', {
        hasImages: imageUrls.length > 0,
        imageCount: imageUrls.length,
        location: `${wellPayload.latitude}, ${wellPayload.longitude}`,
        depth: wellPayload.depth,
        waterLevel: wellPayload.waterLevel
      })

      // ─── 3. Submit well ───────────────────────────────────────────────────
      console.log('🔄 Submitting well to backend...')
      const result = await execute(() => wellsAPI.createWell(wellPayload))
      if (result.success) {
        console.log('✅ Well submitted successfully!')
        toast.success('Well submitted! Waiting for mentor approval.')
        // Call onSuccess callback if provided (for Dashboard usage)
        if (onSuccess) {
          onSuccess()
        } else {
          // Otherwise navigate to student dashboard
          navigate('/dashboard/student')
        }
      } else {
        console.error('❌ Well submission failed:', result.error)
        // Try to get more detail from axios error response
        toast.error(result.error || 'Failed to submit well')
      }
    } catch (error) {
      console.error('❌ Error submitting well:', error)
      setMediaUploading(false)
      toast.error(error.response?.data?.error || error.response?.data?.message || error.message || 'Error submitting well')
    } finally {
      setUploading(false)
      setMediaUploading(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Document New Well</h1>
        <p className="mt-1 text-sm text-gray-500">
          Submit accurate well information with photos. {wellsRemaining} wells remaining.
        </p>
      </div>

      {/* Remaining Wells Alert */}
      {wellsRemaining <= 2 && (
        <Card className="bg-yellow-50 border-yellow-200">
          <div className="p-4 flex items-center">
            <AlertTriangle className="h-5 w-5 text-yellow-600 mr-3" />
            <div>
              <p className="text-sm font-medium text-yellow-800">
                Only {wellsRemaining} wells remaining
              </p>
              <p className="text-xs text-yellow-700">
                You can submit a maximum of 5 wells per internship
              </p>
            </div>
          </div>
        </Card>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* GPS Location */}
        <Card>
          <div className="p-6">
            <h2 className="text-lg font-medium text-gray-900 mb-4">
              GPS Location
            </h2>
            <Button
              type="button"
              onClick={handleGetLocation}
              disabled={gettingLocation}
              variant="outline"
              className="w-full sm:w-auto"
            >
              {gettingLocation ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Getting Location...
                </>
              ) : (
                <>
                  <MapPin className="mr-2 h-4 w-4" />
                  Capture GPS Location
                </>
              )}
            </Button>

            {formData.geoLocation.coordinates[0] !== 0 && (
              <div className="mt-4 p-4 bg-green-50 rounded-lg">
                <div className="flex items-center">
                  <CheckCircle className="h-5 w-5 text-green-600 mr-2" />
                  <span className="text-sm font-medium text-green-800">
                    Device Location Captured
                  </span>
                </div>
                <p className="text-xs text-green-700 mt-1">
                  Lat: {formData.geoLocation.coordinates[1].toFixed(6)}, 
                  Lng: {formData.geoLocation.coordinates[0].toFixed(6)}
                </p>
              </div>
            )}
          </div>
        </Card>

        {/* Images Upload */}
        <Card>
          <div className="p-6">
            <h2 className="text-lg font-medium text-gray-900 mb-1">
              Well Images <span className="text-sm text-gray-500">(Exactly 3 required)</span>
            </h2>
            <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-amber-900">Geo-tagged images are required</p>
                  <p className="text-xs text-amber-700 mt-1">
                    Only images containing GPS metadata (EXIF) are accepted for well submission.
                  </p>
                </div>
              </div>
            </div>
            <p className="text-xs text-blue-600 mb-4 flex items-center gap-1">
              <Zap className="h-3 w-3" />
              Upload images — AI will automatically estimate Depth &amp; Water Level
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[0, 1, 2].map((index) => (
                <div key={index} className="relative">
                  {imagePreviews[index] ? (
                    <div className="relative">
                      <img
                        src={imagePreviews[index]}
                        alt={`Well ${index + 1}`}
                        className="w-full h-48 object-cover rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(index)}
                        className="absolute top-2 right-2 p-1 bg-red-500 text-white rounded-full hover:bg-red-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                      {/* GPS badge from EXIF */}
                      {imageGeoTags[index]?.hasGPS && (
                        <div className="absolute bottom-2 left-2 flex items-center gap-1 bg-green-600 text-white text-xs px-2 py-0.5 rounded-full">
                          <MapPin className="h-3 w-3" />
                          <span>EXIF {imageGeoTags[index].latitude.toFixed(4)}°, {imageGeoTags[index].longitude.toFixed(4)}°</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center w-full h-48 border-2 border-dashed border-gray-300 rounded-lg cursor-pointer hover:border-primary-500">
                      <Camera className="h-8 w-8 text-gray-400 mb-2" />
                      <span className="text-sm text-gray-500">Image {index + 1}</span>
                      <span className="text-xs text-gray-400 mt-1">Click to upload</span>
                      <span className="text-xs text-red-600 mt-1 flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        GPS required
                      </span>
                      <input
                        type="file"
                        className="hidden"
                        accept="image/*"
                        onChange={(e) => handleImageChange(index, e)}
                      />
                    </label>
                  )}
                </div>
              ))}
            </div>

            {/* AI analysis status banner */}
            {aiAnalysisLoading && (
              <div className="mt-4 flex items-center gap-2 text-blue-700 bg-blue-50 border border-blue-200 rounded-lg p-3">
                <Loader2 className="h-4 w-4 animate-spin flex-shrink-0" />
                <span className="text-sm font-medium">
                  Verifying well images… estimating depth and water level.
                </span>
              </div>
            )}
            {aiAnalysisDone && !aiAnalysisLoading && (
              <div className="mt-4 flex items-center gap-2 text-green-700 bg-green-50 border border-green-200 rounded-lg p-3">
                <CheckCircle className="h-4 w-4 flex-shrink-0" />
                <span className="text-sm font-medium">
                  AI estimated → Depth&nbsp;<strong>{formData.depth} m</strong>&nbsp;·&nbsp;Water Level&nbsp;<strong>{formData.waterLevel} m</strong>
                  {aiAccuracy != null && (
                    <span className="ml-2 text-xs text-green-600">
                      ({aiAccuracy}% confidence{aiWellType ? `, ${aiWellType} well` : ''})
                    </span>
                  )}
                </span>
              </div>
            )}
          </div>
        </Card>

        {/* Well Details */}
        <Card>
          <div className="p-6">
            <h2 className="text-lg font-medium text-gray-900 mb-4">
              Well Details
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Address *
                </label>
                <textarea
                  name="address"
                  value={formData.address}
                  onChange={handleInputChange}
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  State *
                </label>
                <input
                  type="text"
                  name="state"
                  value={formData.state}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  District *
                </label>
                <input
                  type="text"
                  name="district"
                  value={formData.district}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Pincode
                </label>
                <input
                  type="text"
                  name="pincode"
                  value={formData.pincode}
                  onChange={handleInputChange}
                  maxLength={6}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Depth (meters) *
                  {aiAnalysisDone && (
                    <span className="ml-2 inline-flex items-center gap-0.5 text-xs font-normal bg-green-100 text-green-700 px-1.5 py-0.5 rounded">
                      <Zap className="h-3 w-3" /> AI estimated
                    </span>
                  )}
                </label>
                {aiAnalysisLoading ? (
                  <div className="w-full px-3 py-2 border border-blue-200 bg-blue-50 rounded-md flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                    <span className="text-sm text-blue-600">Analysing…</span>
                  </div>
                ) : (
                  <input
                    type="number"
                    name="depth"
                    value={formData.depth}
                    onChange={handleInputChange}
                    min="0"
                    step="0.1"
                    readOnly={false}
                    className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                      aiAnalysisDone
                        ? 'bg-green-50 border-green-300 text-green-800'
                        : 'border-gray-300'
                    }`}
                    required
                  />
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Water Level (meters) *
                  {aiAnalysisDone && (
                    <span className="ml-2 inline-flex items-center gap-0.5 text-xs font-normal bg-green-100 text-green-700 px-1.5 py-0.5 rounded">
                      <Zap className="h-3 w-3" /> AI estimated
                    </span>
                  )}
                </label>
                {aiAnalysisLoading ? (
                  <div className="w-full px-3 py-2 border border-blue-200 bg-blue-50 rounded-md flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                    <span className="text-sm text-blue-600">Analysing…</span>
                  </div>
                ) : (
                  <input
                    type="number"
                    name="waterLevel"
                    value={formData.waterLevel}
                    onChange={handleInputChange}
                    min="0"
                    step="0.1"
                    readOnly={false}
                    className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                      aiAnalysisDone
                        ? 'bg-green-50 border-green-300 text-green-800'
                        : 'border-gray-300'
                    }`}
                    required
                  />
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Operational Status *
                </label>
                <select
                  name="operationalStatus"
                  value={formData.operationalStatus}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="functional">Functional</option>
                  <option value="partially-functional">Partially Functional</option>
                  <option value="non-functional">Non-Functional</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Well Type *
                </label>
                <select
                  name="wellType"
                  value={formData.wellType}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="stepwell">Stepwell</option>
                  <option value="dug">Dug Well</option>
                  <option value="ring-well">Ring Well</option>
                  <option value="open-well">Open Well</option>
                  <option value="artesian">Artesian Well</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Primary Usage *
                </label>
                <select
                  name="primaryUsage"
                  value={formData.primaryUsage}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="domestic">Domestic</option>
                  <option value="irrigation">Irrigation</option>
                  <option value="industrial">Industrial</option>
                  <option value="commercial">Commercial</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Ownership *
                </label>
                <select
                  name="ownership"
                  value={formData.ownership}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="private">Private</option>
                  <option value="community">Community</option>
                  <option value="government">Government</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Water Quality *
                </label>
                <select
                  name="waterQuality"
                  value={formData.waterQuality}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="good">Good</option>
                  <option value="average">Average</option>
                  <option value="poor">Poor</option>
                  <option value="unknown">Unknown</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Last Maintenance Date
                </label>
                <input
                  type="date"
                  name="lastMaintenance"
                  value={formData.lastMaintenance}
                  onChange={handleInputChange}
                  max={new Date().toISOString().split('T')[0]}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Risk Indicators
              </label>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {[
                  { value: 'Pollution Nearby',           label: 'Pollution Nearby' },
                  { value: 'Encroachment Nearby',        label: 'Encroachment Nearby' },
                  { value: 'Industrial Activity Nearby', label: 'Industrial Activity Nearby' },
                  { value: 'Waste Dump Around',          label: 'Waste Dump Around' },
                ].map(({ value, label }) => (
                  <label key={value} className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.riskIndicators.includes(value)}
                      onChange={() => handleRiskIndicatorChange(value)}
                      className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                    />
                    <span className="text-sm text-gray-700">{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Community Notes
              </label>
              <textarea
                name="communityNotes"
                value={formData.communityNotes}
                onChange={handleInputChange}
                rows={3}
                placeholder="Any additional information about the well, water quality, usage patterns, etc."
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>
          </div>
        </Card>

        {/* Submit Button */}
        {/* Media Upload Progress */}
        {mediaProgress && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-center">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600 mr-2" />
              <span className="text-sm font-medium text-blue-800">{mediaProgress}</span>
            </div>
            <div className="mt-2 w-full bg-blue-200 rounded-full h-2">
              <div className="bg-blue-600 h-2 rounded-full animate-pulse" style={{ width: '75%' }}></div>
            </div>
          </div>
        )}

        <div className="flex justify-end space-x-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate('/dashboard/student')}
            disabled={uploading || mediaUploading || aiAnalysisLoading}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={uploading || mediaUploading || aiAnalysisLoading}
            onClick={(e) => {
              if (uploading || mediaUploading || aiAnalysisLoading) {
                e.preventDefault()
              }
            }}
          >
            {aiAnalysisLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Analysing images…
              </>
            ) : uploading || mediaUploading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {mediaProgress ? mediaProgress.split('...')[0].trim() : 'Submitting...'}
              </>
            ) : (
              <>
                <Upload className="mr-2 h-4 w-4" />
                Submit Well
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  )
}
