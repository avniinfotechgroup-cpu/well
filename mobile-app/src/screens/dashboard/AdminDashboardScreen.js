import React, { useState, useCallback, useMemo, useEffect } from 'react'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert, Image, Modal,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'
import { WebView } from 'react-native-webview'
import { useAuth } from '../../contexts/AuthContext'
import { dashboardAPI, wellsAPI, API_ORIGIN } from '../../config/api'

const MAP_INITIAL_REGION = {
  latitude: 22.9734,
  longitude: 78.6569,
  latitudeDelta: 22,
  longitudeDelta: 22,
}

const buildLeafletMapHtml = (points, initialRegion) => {
  const centerLat = Number(initialRegion?.latitude) || 22.9734
  const centerLng = Number(initialRegion?.longitude) || 78.6569
  const serializedPoints = JSON.stringify(points || [])

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no"
    />
    <link
      rel="stylesheet"
      href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
      integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
      crossorigin=""
    />
    <style>
      html, body, #map { height: 100%; margin: 0; padding: 0; }
      .leaflet-control-attribution { font-size: 10px; }
    </style>
  </head>
  <body>
    <div id="map"></div>
    <script
      src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
      integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo="
      crossorigin=""
    ></script>
    <script>
      const points = ${serializedPoints};
      const map = L.map('map', { zoomControl: false }).setView([${centerLat}, ${centerLng}], 4);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(map);

      const markers = [];
      points.forEach((point) => {
        if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return;
        const marker = L.marker([point.lat, point.lng]).addTo(map);
        if (point.title) {
          marker.bindPopup(point.title);
        }
        marker.on('click', () => {
          if (window.ReactNativeWebView && point.id) {
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'select', id: point.id }));
          }
        });
        markers.push(marker);
      });

      if (markers.length > 0) {
        const group = L.featureGroup(markers);
        map.fitBounds(group.getBounds().pad(0.2));
      }
    </script>
  </body>
</html>`
}

const parseCoordinateValue = (value) => {
  if (value === null || value === undefined || value === '') return NaN
  if (typeof value === 'number') return value
  return Number(String(value).trim())
}

const parseGeoCoordinatesObject = (geoCoordinates) => {
  if (!geoCoordinates || typeof geoCoordinates !== 'object') return null
  const lat = parseCoordinateValue(geoCoordinates.latitude ?? geoCoordinates.lat)
  const lng = parseCoordinateValue(geoCoordinates.longitude ?? geoCoordinates.lng ?? geoCoordinates.lon)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  return { latitude: lat, longitude: lng }
}

const parseWellCoordinates = (well) => {
  const directLat = parseCoordinateValue(well?.latitude ?? well?.lat)
  const directLng = parseCoordinateValue(well?.longitude ?? well?.lng ?? well?.lon)
  const geoLocationCoords = well?.geoLocation?.coordinates
  const locationCoords = well?.location?.coordinates
  const geoObjectCoords = parseGeoCoordinatesObject(well?.geoCoordinates)

  const lat = Number.isFinite(directLat)
    ? directLat
    : parseCoordinateValue(geoLocationCoords?.[1] ?? locationCoords?.[1] ?? geoObjectCoords?.latitude)

  const lng = Number.isFinite(directLng)
    ? directLng
    : parseCoordinateValue(geoLocationCoords?.[0] ?? locationCoords?.[0] ?? geoObjectCoords?.longitude)

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  return { latitude: lat, longitude: lng }
}

const resolveWellImageUrl = (image) => {
  if (!image) return ''

  const raw = typeof image === 'string'
    ? image
    : image?.url || image?.secure_url || image?.path || ''

  const normalized = String(raw || '').replace(/\\/g, '/').trim()
  if (!normalized) return ''

  if (
    normalized.startsWith('http://') ||
    normalized.startsWith('https://') ||
    normalized.startsWith('data:') ||
    normalized.startsWith('blob:')
  ) {
    return normalized
  }

  const noApiPrefix = normalized.replace(/^\/api\//, '/')
  if (noApiPrefix.startsWith('/')) return `${API_ORIGIN}${noApiPrefix}`
  if (noApiPrefix.startsWith('uploads/')) return `${API_ORIGIN}/${noApiPrefix}`
  return `${API_ORIGIN}/uploads/${noApiPrefix.replace(/^\/+/, '')}`
}

const getWellImages = (well) => {
  if (!Array.isArray(well?.images)) return []
  return well.images.map((img) => resolveWellImageUrl(img)).filter(Boolean)
}

const extractWellListFromResponse = (payload) => {
  if (!payload) return []
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload.data)) return payload.data
  if (Array.isArray(payload.wells)) return payload.wells
  if (Array.isArray(payload.results)) return payload.results
  if (Array.isArray(payload?.data?.wells)) return payload.data.wells
  if (Array.isArray(payload?.data?.data)) return payload.data.data
  if (Array.isArray(payload?.data?.results)) return payload.data.results
  return []
}

const getWellDescription = (well) => {
  const raw =
    well?.communityNotes ||
    well?.description ||
    well?.mentorRemarks ||
    well?.aiAnalysis?.ollamaVerification?.remarks ||
    ''
  const text = String(raw || '').trim()
  return text || 'No description available.'
}

const getWellName = (well) => {
  if (well?.wellName) return well.wellName
  if (well?.fieldName) return well.fieldName
  if (well?.wellType) return `${String(well.wellType).replace(/_/g, ' ')} well`
  return `Well #${well?._id?.slice?.(-6)?.toUpperCase?.() || 'UNKNOWN'}`
}

const formatMeters = (value) => {
  const num = Number(value)
  return Number.isFinite(num) ? `${num.toFixed(1)} m` : 'N/A'
}

const COLOR_MAP = {
  blue:   { bg: '#EFF6FF', icon: '#3B82F6', border: '#3B82F6' },
  green:  { bg: '#ECFDF5', icon: '#10B981', border: '#10B981' },
  yellow: { bg: '#FFFBEB', icon: '#F59E0B', border: '#F59E0B' },
  purple: { bg: '#F5F3FF', icon: '#8B5CF6', border: '#8B5CF6' },
  red:    { bg: '#FEF2F2', icon: '#EF4444', border: '#EF4444' },
  indigo: { bg: '#EEF2FF', icon: '#6366F1', border: '#6366F1' },
}

function StatCard({ title, value, iconName, color, subtitle, onPress }) {
  const c = COLOR_MAP[color] || COLOR_MAP.blue
  const Wrapper = onPress ? TouchableOpacity : View
  return (
    <Wrapper
      style={[styles.statCard, { borderTopColor: c.border }, onPress && styles.statCardPressable]}
      onPress={onPress}
      activeOpacity={0.75}
    >
      <View style={styles.statRow}>
        <View style={[styles.statIconBg, { backgroundColor: c.bg }]}>
          <Ionicons name={iconName} size={22} color={c.icon} />
        </View>
        <View style={styles.statText}>
          <Text style={styles.statTitle}>{title}</Text>
          <Text style={[styles.statValue, { color: c.icon }]}>{value}</Text>
        </View>
        {onPress && (
          <View style={styles.statArrow}>
            <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
          </View>
        )}
      </View>
      {subtitle ? <Text style={styles.statSubtitle}>{subtitle}</Text> : null}
      {onPress && (
        <View style={styles.viewAllBadge}>
          <Text style={styles.viewAllText}>{'View all ->'}</Text>
        </View>
      )}
    </Wrapper>
  )
}

export default function AdminDashboardScreen({ navigation }) {
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState('dashboard')
  const [dashboardData, setDashboardData] = useState(null)
  const [recentWellReports, setRecentWellReports] = useState([])
  const [allWells, setAllWells] = useState([])
  const [selectedWellId, setSelectedWellId] = useState('')
  const [selectedWell, setSelectedWell] = useState(null)
  const [imageModalVisible, setImageModalVisible] = useState(false)
  const [activeImageIndex, setActiveImageIndex] = useState(0)
  const [brokenImages, setBrokenImages] = useState({})
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  useFocusEffect(
    useCallback(() => {
      loadDashboard()
    }, [])
  )

  const loadDashboard = async () => {
    try {
      setLoading(true)
      const [dashboardRes, wellsRes] = await Promise.all([
        dashboardAPI.getAdminAnalytics(),
        wellsAPI.getWells({ page: 1, limit: 5 }),
      ])

      if (dashboardRes.data.success) {
        const raw = dashboardRes.data?.data?.analytics || {}
        setDashboardData({
          totalWells: raw.progress?.total || 0,
          targetWells: raw.progress?.target || 10000,
          totalMentors: raw.users?.mentors?.total || 0,
          totalStudents: raw.users?.students?.total || 0,
          pendingApprovals: raw.progress?.pending || 0,
          totalHonorarium: raw.financial?.total?.amount || 0,
          completionRate: raw.progress?.percentage || 0,
          monthlyGrowth: raw.performance?.monthlyGrowth || 0,
          stateDistribution: raw.geographic || [],
          recentActivity: raw.timeline || [],
        })
      }

      const wellsList = extractWellListFromResponse(wellsRes.data)
      setRecentWellReports(wellsList)

      let allWellsList = []
      try {
        const searchRes = await wellsAPI.searchWells({ page: 1, limit: 1000 })
        allWellsList = extractWellListFromResponse(searchRes.data)
      } catch (searchError) {
        console.log('Search wells fallback triggered:', searchError?.message)
      }

      if (!Array.isArray(allWellsList) || allWellsList.length === 0) {
        const wellsResFallback = await wellsAPI.getWells({ page: 1, limit: 1000 })
        allWellsList = extractWellListFromResponse(wellsResFallback.data)
      }

      setAllWells(Array.isArray(allWellsList) ? allWellsList : [])
    } catch (error) {
      console.error('Admin dashboard error:', error.message)
      Alert.alert('Error', 'Failed to load dashboard')
    } finally {
      setLoading(false)
    }
  }

  const onRefresh = async () => {
    setRefreshing(true)
    await loadDashboard()
    setRefreshing(false)
  }

  const d = dashboardData || {}
  const progressPct = Math.min(100, ((d.totalWells || 0) / (d.targetWells || 10000)) * 100)
  const mapWells = allWells.length > 0 ? allWells : recentWellReports

  const mapMarkers = useMemo(
    () =>
      mapWells
        .map((well) => ({ well, coords: parseWellCoordinates(well) }))
        .filter((row) => row.coords),
    [mapWells]
  )

  const mapInitialRegion = useMemo(() => {
    if (mapMarkers.length === 0) return MAP_INITIAL_REGION

    const latitudes = mapMarkers.map(({ coords }) => coords.latitude)
    const longitudes = mapMarkers.map(({ coords }) => coords.longitude)
    const minLat = Math.min(...latitudes)
    const maxLat = Math.max(...latitudes)
    const minLng = Math.min(...longitudes)
    const maxLng = Math.max(...longitudes)

    return {
      latitude: (minLat + maxLat) / 2,
      longitude: (minLng + maxLng) / 2,
      latitudeDelta: Math.max(2, (maxLat - minLat) * 1.8),
      longitudeDelta: Math.max(2, (maxLng - minLng) * 1.8),
    }
  }, [mapMarkers])

  const selectedWellImages = useMemo(() => getWellImages(selectedWell), [selectedWell])

  useEffect(() => {
    if (!selectedWellId) {
      setSelectedWell(null)
      return
    }

    const matched = mapMarkers.find(({ well }, index) => {
      const markerId = well._id || `marker-${index}`
      return markerId === selectedWellId
    })

    if (!matched) {
      setSelectedWell(null)
      setSelectedWellId('')
    }
  }, [mapMarkers, selectedWellId])

  const getWellStatusMeta = (status) => {
    if (status === 'approved') return { bg: '#ECFDF5', text: '#065F46' }
    if (status === 'rejected') return { bg: '#FEF2F2', text: '#991B1B' }
    return { bg: '#FFFBEB', text: '#92400E' }
  }

  const mapPoints = useMemo(
    () =>
      mapMarkers.map(({ well, coords }, index) => ({
        id: well._id || `marker-${index}`,
        lat: coords.latitude,
        lng: coords.longitude,
        title: getWellName(well),
      })),
    [mapMarkers]
  )

  const getWellStatusText = (well) => String(well?.mentorApprovalStatus || 'pending')

  const openImageViewer = (index) => {
    setActiveImageIndex(index)
    setImageModalVisible(true)
  }

  const closeImageViewer = () => {
    setImageModalVisible(false)
  }

  const markImageBroken = (uri) => {
    if (!uri) return
    setBrokenImages((prev) => ({ ...prev, [uri]: true }))
  }

  const handleMapMessage = useCallback((event) => {
    try {
      const payload = JSON.parse(event?.nativeEvent?.data || '{}')
      if (payload?.type === 'select' && payload?.id) {
        setSelectedWellId(payload.id)
      }
    } catch (_error) {
      // Ignore malformed messages from the map
    }
  }, [])

  // Completion progress: show approved/target, not percent
  const completionValue = `${(d.totalWells || 0).toLocaleString()} / ${(d.targetWells || 10000).toLocaleString()}`
  const completionHelper = `${Math.max(0, (d.targetWells || 10000) - (d.totalWells || 0)).toLocaleString()} wells remaining to meet target.`

  // Trend: show last 7 days submissions (no percent)
  const last7dSubmissions = d.recentActivity?.slice(-7).reduce((sum, row) => sum + Number(row.submissions || 0), 0) || 0
  const trendText = `${last7dSubmissions} submitted in last 7 days`

  const statCards = [
    { title: 'Total Wells', value: (d.totalWells || 0).toLocaleString(), iconName: 'location-outline', color: 'blue', subtitle: trendText, onPressNav: 'AllWells' },
    { title: 'Mentors', value: d.totalMentors || 0, iconName: 'person-circle-outline', color: 'green', subtitle: 'Registered mentors' },
    { title: 'Students', value: d.totalStudents || 0, iconName: 'people-outline', color: 'purple', subtitle: 'Enrolled students' },
    { title: 'Pending Approvals', value: d.pendingApprovals || 0, iconName: 'time-outline', color: 'yellow', subtitle: 'Awaiting review' },
    { title: 'Honorarium Paid', value: `INR ${(d.totalHonorarium || 0).toLocaleString('en-IN')}`, iconName: 'wallet-outline', color: 'green', subtitle: 'Total disbursed', onPressNav: 'Honorarium' },
    { title: 'Target Progress', value: completionValue, iconName: 'stats-chart-outline', color: 'blue', subtitle: completionHelper },
    { title: 'Monthly Growth', value: `${Number(d.monthlyGrowth || 0).toFixed(1)}%`, iconName: 'trending-up-outline', color: 'indigo', subtitle: 'This month' },
  ]

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.headerTitle}>Admin Analytics</Text>
            <Text style={styles.headerSubtitle}>System-wide overview & performance</Text>
          </View>
          <View style={styles.headerButtons}>
            <TouchableOpacity 
              style={styles.manageMentorsBtn} 
              onPress={() => navigation.navigate('Teachers')}
            >
              <Ionicons name="people-outline" size={16} color="#3B82F6" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.refreshBtn} onPress={onRefresh}>
              <Ionicons name="refresh-outline" size={20} color="#3B82F6" />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.tabSwitcher}>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'dashboard' && styles.tabButtonActive]}
            onPress={() => setActiveTab('dashboard')}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabButtonText, activeTab === 'dashboard' && styles.tabButtonTextActive]}>Dashboard</Text>
          </TouchableOpacity>
        </View>

        {loading && !dashboardData ? (
          <ActivityIndicator size="large" color="#3B82F6" style={{ marginTop: 60 }} />
        ) : (
          <>
            {activeTab === 'dashboard' && (
              <>
            {/* Stats Grid */}
            <View style={styles.statsGrid}>
              {statCards.map((card) => (
                <StatCard
                  key={card.title}
                  {...card}
                  onPress={card.onPressNav ? () => navigation.navigate(card.onPressNav) : undefined}
                />
              ))}
            </View>

            {/* National Progress */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>National Target Progress</Text>
              <View style={styles.progressRow}>
                <Text style={styles.progressLabel}>Wells documented</Text>
                <Text style={styles.progressCount}>
                  {(d.totalWells || 0).toLocaleString()} / {(d.targetWells || 10000).toLocaleString()}
                </Text>
              </View>
              <View style={styles.progressBarBg}>
                <View style={[styles.progressBarFill, { width: `${progressPct}%` }]}>
                  {progressPct > 10 && (
                    <Text style={styles.progressPctText}>{progressPct.toFixed(1)}%</Text>
                  )}
                </View>
              </View>
              <Text style={styles.progressNote}>
                {((d.targetWells || 10000) - (d.totalWells || 0)).toLocaleString()} wells remaining to meet target.
              </Text>
            </View>

            {/* Admin Actions */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons name="grid-outline" size={18} color="#EF4444" />
                <Text style={[styles.sectionTitle, { marginLeft: 8, marginBottom: 0 }]}>Quick Actions</Text>
              </View>

              {/* Single row: Teachers | Assignments | Bank Details | Student Reports */}
              <View style={styles.actionsRow}>
                {[
                  { label: 'Teachers',    icon: 'people-outline',       bg: '#EFF6FF', color: '#2563EB', screen: 'Teachers'    },
                  { label: 'Assignments', icon: 'shuffle-outline',       bg: '#ECFDF5', color: '#059669', screen: 'Assignments' },
                  { label: 'Bank Details', icon: 'card-outline',         bg: '#FEF3C7', color: '#D97706', screen: 'BankDetails' },
                  { label: 'Student Reports', icon: 'document-outline',  bg: '#EEF2FF', color: '#4F46E5', screen: 'AllWells'   },
                ].map(a => (
                  <TouchableOpacity
                    key={a.label}
                    style={styles.actionCard}
                    onPress={() => navigation.navigate(a.screen)}
                    activeOpacity={0.75}
                  >
                    <View style={[styles.actionIconWrap, { backgroundColor: a.bg }]}>
                      <Ionicons name={a.icon} size={22} color={a.color} />
                    </View>
                    <Text style={styles.actionLabel}>{a.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Student Well Reports */}
            <View style={styles.section}>
              <View style={styles.sectionHeaderBetween}>
                <View style={styles.sectionHeaderInline}>
                  <Ionicons name="document-text-outline" size={18} color="#4F46E5" />
                  <Text style={[styles.sectionTitle, { marginLeft: 6, marginBottom: 0 }]}>Student Well Reports</Text>
                </View>
                <TouchableOpacity onPress={() => navigation.navigate('AllWells')}>
                  <Text style={styles.linkText}>View all</Text>
                </TouchableOpacity>
              </View>

              {recentWellReports.length === 0 ? (
                <View style={styles.emptyReports}>
                  <Ionicons name="document-outline" size={34} color="#D1D5DB" />
                  <Text style={styles.emptyReportsText}>No student well reports found</Text>
                </View>
              ) : (
                recentWellReports.map((well) => {
                  const status = well.mentorApprovalStatus || 'pending'
                  const statusMeta = getWellStatusMeta(status)
                  const instituteName = well.studentId?.institutionName || well.studentId?.institutionId?.replace(/^AICTE-/i, '') || well.institutionId?.replace(/^AICTE-/i, '') || 'Unknown Institution'
                  return (
                    <TouchableOpacity
                      key={well._id}
                      style={styles.reportRow}
                      onPress={() => navigation.navigate('AllWells')}
                      activeOpacity={0.75}
                    >
                      <Text style={styles.reportPrimary}>{well.studentId?.name || 'Unknown Student'}</Text>
                      <Text style={styles.reportSecondary}>Institute: {instituteName}</Text>
                      <Text style={styles.reportSecondary}>Well Name: {getWellName(well)}</Text>
                      <Text style={styles.reportSecondary}>Location: {well.address || well.district || 'Unknown'}</Text>
                      <View style={styles.reportMetaRow}>
                        <Text style={styles.reportDate}>
                          Submitted: {well.createdAt ? new Date(well.createdAt).toLocaleDateString('en-IN') : 'Unknown'}
                        </Text>
                        <View style={[styles.reportStatus, { backgroundColor: statusMeta.bg }]}>
                          <Text style={[styles.reportStatusText, { color: statusMeta.text }]}>{status}</Text>
                        </View>
                      </View>
                    </TouchableOpacity>
                  )
                })
              )}
            </View>

            {/* Geographic Distribution */}
            {d.stateDistribution?.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeaderBetween}>
                  <Text style={styles.sectionTitle}>Top States by Wells</Text>
                  <TouchableOpacity onPress={() => navigation.navigate('Analytics')}>
                    <Text style={styles.viewAllLink}>View All →</Text>
                  </TouchableOpacity>
                </View>
                {d.stateDistribution.slice(0, 5).map((item, idx) => (
                  <View key={idx} style={styles.geoRow}>
                    <Text style={styles.geoRank}>{idx + 1}</Text>
                    <Text style={styles.geoState}>{item.state || item._id || 'Unknown'}</Text>
                    <Text style={styles.geoCount}>{item.count} wells</Text>
                  </View>
                ))}
                {d.stateDistribution.length > 5 && (
                  <TouchableOpacity 
                    style={styles.viewMoreBtn}
                    onPress={() => navigation.navigate('Analytics')}
                  >
                    <Text style={styles.viewMoreText}>
                      View all {d.stateDistribution.length} states
                    </Text>
                    <Ionicons name="arrow-forward" size={14} color="#2563EB" />
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* Recent Activity */}
            {d.recentActivity?.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Ionicons name="pulse-outline" size={18} color="#3B82F6" />
                  <Text style={[styles.sectionTitle, { marginLeft: 6, marginBottom: 0 }]}>Recent Activity</Text>
                </View>
                {d.recentActivity.slice(0, 6).map((item, idx) => (
                  <View key={idx} style={styles.activityRow}>
                    <View style={styles.activityDot} />
                    <View style={styles.activityInfo}>
                      <Text style={styles.activityDesc} numberOfLines={1}>
                        {item.description || item.action || `Activity ${idx + 1}`}
                      </Text>
                      {item.date ? (
                        <Text style={styles.activityDate}>
                          {new Date(item.date).toLocaleDateString('en-IN')}
                        </Text>
                      ) : null}
                    </View>
                    {item.count != null && (
                      <Text style={styles.activityCount}>{item.count}</Text>
                    )}
                  </View>
                ))}
              </View>
            )}
              </>
            )}

          </>
        )}
      </ScrollView>

      <Modal
        visible={imageModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeImageViewer}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity style={styles.modalCloseButton} onPress={closeImageViewer}>
            <Text style={styles.modalCloseText}>Close</Text>
          </TouchableOpacity>
          {selectedWellImages[activeImageIndex] ? (
            <Image
              source={{ uri: selectedWellImages[activeImageIndex] }}
              style={styles.modalImage}
              resizeMode="contain"
              onError={() => markImageBroken(selectedWellImages[activeImageIndex])}
            />
          ) : (
            <View style={styles.modalFallback}>
              <Ionicons name="image-outline" size={28} color="#9CA3AF" />
              <Text style={styles.modalFallbackText}>Unable to load image</Text>
            </View>
          )}
          <Text style={styles.modalCounter}>
            {selectedWellImages.length > 0 ? `${activeImageIndex + 1}/${selectedWellImages.length}` : '0/0'}
          </Text>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 16, backgroundColor: '#fff',
    borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
  },
  headerTitle: { fontSize: 22, fontWeight: 'bold', color: '#111827' },
  headerSubtitle: { fontSize: 13, color: '#6B7280', marginTop: 2 },
  headerButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  manageMentorsBtn: {
    width: 40, height: 40, borderRadius: 10, backgroundColor: '#EFF6FF',
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: '#BFDBFE',
  },
  refreshBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#EFF6FF', justifyContent: 'center', alignItems: 'center' },
  tabSwitcher: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    padding: 4,
  },
  tabButton: {
    flex: 1,
    borderRadius: 9,
    paddingVertical: 10,
    alignItems: 'center',
  },
  tabButtonActive: { backgroundColor: '#1D4ED8' },
  tabButtonText: { color: '#4B5563', fontWeight: '700' },
  tabButtonTextActive: { color: '#FFFFFF' },
  statsGrid: { padding: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: {
    flex: 1, minWidth: '45%', backgroundColor: '#fff', borderRadius: 12,
    padding: 14, borderTopWidth: 3,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 4, elevation: 3,
  },
  statCardPressable: {
    shadowOpacity: 0.12, elevation: 5,
  },
  statArrow: { marginLeft: 'auto' },
  viewAllBadge: {
    marginTop: 6, alignSelf: 'flex-start',
    backgroundColor: '#EFF6FF', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2,
  },
  viewAllText: { fontSize: 11, color: '#3B82F6', fontWeight: '600' },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  statIconBg: { width: 42, height: 42, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  statText: { flex: 1 },
  statTitle: { fontSize: 11, color: '#6B7280', marginBottom: 4 },
  statValue: { fontSize: 22, fontWeight: 'bold' },
  statSubtitle: { fontSize: 11, color: '#9CA3AF', marginTop: 6 },
  section: {
    margin: 16, backgroundColor: '#fff', borderRadius: 16, padding: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 2,
  },
  sectionHeaderBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionHeaderInline: { flexDirection: 'row', alignItems: 'center' },
  linkText: { fontSize: 12, color: '#2563EB', fontWeight: '600' },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 14 },
  pinnedText: { fontSize: 12, color: '#6B7280' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  // Admin Actions
  actionsRow: { flexDirection: 'row', gap: 10 },
  actionCard: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#FAFAFA', borderRadius: 14,
    paddingVertical: 16, paddingHorizontal: 6,
    borderWidth: 1, borderColor: '#EBEBEB',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04, shadowRadius: 3, elevation: 2,
  },
  actionIconWrap: {
    width: 42, height: 42, borderRadius: 12,
    justifyContent: 'center', alignItems: 'center', marginBottom: 8,
  },
  actionLabel: {
    fontSize: 11, fontWeight: '700', color: '#374151',
    textAlign: 'center', lineHeight: 15,
  },
  emptyReports: { alignItems: 'center', paddingVertical: 16 },
  emptyReportsText: { fontSize: 12, color: '#9CA3AF', marginTop: 8 },
  reportRow: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 10, padding: 10, marginBottom: 8, backgroundColor: '#FAFAFA' },
  reportPrimary: { fontSize: 13, fontWeight: '700', color: '#111827' },
  reportSecondary: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  reportMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  reportDate: { fontSize: 11, color: '#9CA3AF' },
  reportStatus: { borderRadius: 20, paddingHorizontal: 8, paddingVertical: 2 },
  reportStatusText: { fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },

  mapWrapper: {
    height: 360,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
    backgroundColor: '#F1F5F9',
  },
  wellDetailsCard: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    padding: 12,
    backgroundColor: '#FFFFFF',
  },
  wellDetailsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  wellDetailsTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    flex: 1,
    paddingRight: 10,
  },
  wellDetailsClose: {
    fontSize: 12,
    color: '#2563EB',
    fontWeight: '700',
  },
  wellDetailsMeta: {
    fontSize: 12,
    color: '#4B5563',
    marginBottom: 4,
  },
  wellImagesHeading: {
    marginTop: 10,
    marginBottom: 8,
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
  },
  noImagesBox: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  noImagesText: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  imagesRow: {
    gap: 10,
    paddingRight: 2,
  },
  imageTile: {
    width: 160,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#F9FAFB',
  },
  imageThumb: {
    width: '100%',
    height: 110,
    backgroundColor: '#E5E7EB',
  },
  imageFallback: {
    width: '100%',
    height: 110,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageActionText: {
    fontSize: 12,
    color: '#2563EB',
    fontWeight: '700',
    textAlign: 'center',
    paddingVertical: 9,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 28,
  },
  modalCloseButton: {
    alignSelf: 'flex-end',
    marginBottom: 10,
  },
  modalCloseText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  modalImage: {
    width: '100%',
    height: '80%',
  },
  modalFallback: {
    width: '100%',
    height: '70%',
    borderWidth: 1,
    borderColor: '#4B5563',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  modalFallbackText: {
    fontSize: 13,
    color: '#D1D5DB',
  },
  modalCounter: {
    marginTop: 10,
    fontSize: 13,
    color: '#D1D5DB',
    fontWeight: '600',
  },
  progressLabel: { fontSize: 13, color: '#6B7280' },
  progressCount: { fontSize: 13, fontWeight: '600', color: '#111827' },
  progressBarBg: { height: 12, backgroundColor: '#E5E7EB', borderRadius: 6, overflow: 'hidden', marginBottom: 8 },
  progressBarFill: {
    height: '100%', backgroundColor: '#3B82F6', borderRadius: 6,
    justifyContent: 'center', alignItems: 'flex-end', paddingRight: 6,
  },
  progressPctText: { fontSize: 9, color: '#fff', fontWeight: 'bold' },
  progressNote: { fontSize: 12, color: '#9CA3AF' },

  geoRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  geoRank: { width: 28, fontSize: 13, fontWeight: 'bold', color: '#9CA3AF' },
  geoState: { flex: 1, fontSize: 14, color: '#374151' },
  geoCount: { fontSize: 14, fontWeight: '600', color: '#3B82F6' },
  viewAllLink: { fontSize: 13, fontWeight: '600', color: '#2563EB' },
  viewMoreBtn: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'center', 
    gap: 6,
    marginTop: 12, 
    paddingVertical: 10,
    backgroundColor: '#EFF6FF',
    borderRadius: 8,
  },
  viewMoreText: { fontSize: 13, fontWeight: '600', color: '#2563EB' },
  activityRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  activityDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#3B82F6', marginRight: 10, flexShrink: 0 },
  activityInfo: { flex: 1 },
  activityDesc: { fontSize: 13, color: '#374151' },
  activityDate: { fontSize: 11, color: '#9CA3AF', marginTop: 2 },
  activityCount: { fontSize: 13, fontWeight: '600', color: '#6B7280', marginLeft: 8 },
})
