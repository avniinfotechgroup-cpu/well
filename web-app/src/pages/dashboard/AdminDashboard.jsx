import { useState, useEffect, useMemo, useRef } from 'react'
import * as XLSX from 'xlsx'
import { useAuth } from '../../hooks/useAuth'
import { useAPI } from '../../hooks/useAPI'
import api, { adminAPI, dashboardAPI, wellsAPI } from '../../services/api'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import {
  Users, MapPin, Target, TrendingUp, IndianRupee,
  AlertCircle, RefreshCw, BarChart3, Globe, Clock,
  FileText, Shuffle, Upload, Home, ChevronRight, ChevronLeft,
  Building2, UserCheck, UserX, Bell, ShieldCheck, Download, Search, Filter,
  Activity, GraduationCap, X, LineChart as LineChartIcon, XCircle, Briefcase, Eye
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import toast from 'react-hot-toast'
import {
  canonicalizeState,
  getDisplayStateName as getCanonicalDisplayStateName,
  getStandardStateOptions,
  mergeRowsByCanonicalState,
  statesMatch,
} from '../../utils/indianStates'
import { MapContainer, CircleMarker, Marker, TileLayer } from 'react-leaflet'
import { divIcon } from 'leaflet'
import IndiaMap from '@react-map/india'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts'
import 'leaflet/dist/leaflet.css'
import { resolveMediaUrl } from '../../utils/mediaUrl'

const indiaCenter = [22.9734, 78.6569]
const MAP_DEFAULT_FILL = '#fb923c'
const INDIA_MAP_DEFAULT_STATE_COLOR = '#88a4bc'
const INDIA_MAP_HOVER_STATE_COLOR = '#3b729f'
const INDIA_MAP_DATA_COLORS = [
  '#2563eb',
  '#0d9488',
  '#7c3aed',
  '#ea580c',
  '#db2777',
  '#16a34a',
  '#0891b2',
  '#ca8a04',
  '#4f46e5',
  '#e11d48',
]

const INDIA_MAP_STATE_NAMES = [
  'Jammu and Kashmir',
  'West Bengal',
  'Uttarakhand',
  'Uttar Pradesh',
  'Tripura',
  'Tamil Nadu',
  'Telangana',
  'Sikkim',
  'Rajasthan',
  'Puducherry',
  'Punjab',
  'Odisha',
  'Nagaland',
  'Mizoram',
  'Madhya Pradesh',
  'Manipur',
  'Meghalaya',
  'Maharashtra',
  'Lakshadweep',
  'Kerala',
  'Karnataka',
  'Ladakh',
  'Jharkhand',
  'Haryana',
  'Himachal Pradesh',
  'Gujarat',
  'Goa',
  'Dadra and Nagar Haveli',
  'Delhi',
  'Daman and Diu',
  'Chhattisgarh',
  'Chandigarh',
  'Bihar',
  'Assam',
  'Arunachal Pradesh',
  'Andhra Pradesh',
  'Andaman and Nicobar Islands',
]

const INDIA_MAP_STATE_ALIASES = {
  'andaman and nicobar': 'andaman and nicobar islands',
  'dadra and nagar haveli and daman and diu': 'dadra and nagar haveli',
  'nct of delhi': 'delhi',
  'jammu & kashmir': 'jammu and kashmir',
  'orissa': 'odisha',
}

const INDIA_MAP_NAME_LOOKUP = INDIA_MAP_STATE_NAMES
  .reduce((acc, stateName) => {
    acc[normalizeStateName(stateName)] = stateName
    return acc
  }, {})

function resolveIndiaMapStateNames(rawName) {
  const normalized = normalizeStateName(rawName)
  if (!normalized) return []

  if (normalized === 'dadra and nagar haveli and daman and diu') {
    return ['Dadra and Nagar Haveli', 'Daman and Diu']
  }

  const alias = INDIA_MAP_STATE_ALIASES[normalized]
  const key = alias ? normalizeStateName(alias) : normalized
  const matched = INDIA_MAP_NAME_LOOKUP[key]
  return matched ? [matched] : []
}

function normalizeStateName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[()]/g, ' ')
    .replace(/\but\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function toDisplayStateName(value) {
  const raw = String(value || '').trim()
  if (!raw) return 'Unknown'
  return raw
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ')
}

function getWellStateName(well) {
  const rawState =
    well?.state ||
    well?.location?.state ||
    well?.geoLocation?.state ||
    well?.addressState ||
    ''

  const normalized = normalizeStateName(rawState)
  if (!normalized) return 'Unknown'
  return toDisplayStateName(normalized)
}

function getWellDistrictName(well) {
  const rawDistrict =
    well?.district ||
    well?.location?.district ||
    well?.geoLocation?.district ||
    well?.addressDistrict ||
    ''

  const value = String(rawDistrict || '').trim()
  return value ? toDisplayStateName(value) : 'Unknown'
}

function getWellApprovalStatus(well) {
  const value = String(
    well?.mentorApprovalStatus ||
    well?.approvalStatus ||
    ''
  ).toLowerCase()

  if (value === 'approved') return 'approved'
  if (value === 'rejected') return 'rejected'
  return 'pending'
}

function parseWellCoordinates(well) {
  const lat = Number(well?.latitude ?? well?.geoLocation?.coordinates?.[1])
  const lng = Number(well?.longitude ?? well?.geoLocation?.coordinates?.[0])

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  return [lat, lng]
}

const resolveWellImageUrl = resolveMediaUrl

function getWellThumb(well) {
  const image = Array.isArray(well?.images) ? well.images[0] : null
  const resolved = resolveWellImageUrl(image)
  return resolved || null
}

function getWellKey(well, index) {
  return well?._id || `well-${index}`
}

function extractWellListFromResponse(payload) {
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

function getWellDescription(well) {
  const raw = well?.communityNotes || ''

  const text = String(raw || '').trim()
  return text || 'No community notes available.'
}

function formatMeters(value) {
  const num = Number(value)
  return Number.isFinite(num) ? `${num.toFixed(1)} m` : 'N/A'
}

function createPinIcon(isActive) {
  return divIcon({
    className: 'well-pin-icon-wrapper',
    iconSize: [24, 32],
    iconAnchor: [12, 31],
    html: `
      <span class="well-pin-shell ${isActive ? 'well-pin-shell-active' : ''}">
        <span class="well-pin-pulse"></span>
        <span class="well-pin ${isActive ? 'well-pin-active' : ''}">
          <span class="well-pin-dot"></span>
        </span>
      </span>
    `,
  })
}

function WellMapCard({ wells, height = 'clamp(340px, 60vh, 560px)' }) {
  const [selectedWell, setSelectedWell] = useState(null)
  const [selectedWellId, setSelectedWellId] = useState('')
  const [selectedWellLoading, setSelectedWellLoading] = useState(false)
  const [hoveredWell, setHoveredWell] = useState(null)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [lightboxIndex, setLightboxIndex] = useState(0)
  const selectedWellRef = useRef(null)

  const wellsWithCoords = useMemo(() => {
    return (wells || [])
      .map((well) => ({ well, coords: parseWellCoordinates(well) }))
      .filter((row) => Array.isArray(row.coords))
  }, [wells])

  useEffect(() => {
    if (!selectedWell || !selectedWellRef.current) return
    selectedWellRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [selectedWell])

  const galleryImages = useMemo(() => {
    if (!Array.isArray(selectedWell?.images)) return []
    return selectedWell.images
      .map((img) => resolveWellImageUrl(img))
      .filter(Boolean)
  }, [selectedWell])

  useEffect(() => {
    if (!lightboxOpen) return

    const onKeyDown = (event) => {
      if (event.key === 'Escape') setLightboxOpen(false)
      if (event.key === 'ArrowLeft') {
        setLightboxIndex((prev) => (prev - 1 + galleryImages.length) % galleryImages.length)
      }
      if (event.key === 'ArrowRight') {
        setLightboxIndex((prev) => (prev + 1) % galleryImages.length)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightboxOpen, galleryImages.length])

  const openImageViewer = (index) => {
    setLightboxIndex(index)
    setLightboxOpen(true)
  }

  const showPrevImage = () => {
    setLightboxIndex((prev) => (prev - 1 + galleryImages.length) % galleryImages.length)
  }

  const showNextImage = () => {
    setLightboxIndex((prev) => (prev + 1) % galleryImages.length)
  }

  const handleMarkerSelect = async (well, markerId) => {
    setSelectedWellId(markerId)
    setSelectedWell(well)

    if (!well?._id) return

    try {
      setSelectedWellLoading(true)
      const res = await wellsAPI.getWell(well._id)
      const fullWell = res?.data?.data?.well
      if (fullWell?._id === well._id) {
        setSelectedWell(fullWell)
      }
    } catch {
      // Keep showing list payload when full detail fetch fails.
    } finally {
      setSelectedWellLoading(false)
    }
  }

  return (
    <Card>
      <div className="p-4">

        {wellsWithCoords.length === 0 ? (
          <div className="text-center py-10 border border-dashed border-gray-200 rounded-lg">
            <MapPin className="mx-auto h-10 w-10 text-gray-200" />
            <p className="mt-2 text-sm text-gray-500">No geotagged well locations available yet.</p>
          </div>
        ) : (
          <div className="relative z-0 rounded-xl overflow-hidden border border-gray-200">
              <style>{`
                .leaflet-container,
                .leaflet-pane,
                .leaflet-control {
                  z-index: 0 !important;
                }
                .well-pin-icon-wrapper {
                  background: transparent;
                  border: 0;
                  overflow: visible;
                }
                .well-pin-shell {
                  position: relative;
                  width: 24px;
                  height: 32px;
                  display: inline-flex;
                  align-items: center;
                  justify-content: center;
                  filter: drop-shadow(0 4px 6px rgba(15, 23, 42, 0.2));
                }
                .well-pin-pulse {
                  position: absolute;
                  bottom: 2px;
                  width: 14px;
                  height: 6px;
                  border-radius: 9999px;
                  background: rgba(71, 85, 105, 0.18);
                  transform: translateY(1px);
                }
                .well-pin {
                  position: relative;
                  width: 18px;
                  height: 24px;
                  background: linear-gradient(165deg, #8dd8de 0%, #5fc3cc 58%, #3ea8b3 100%);
                  border: 1.5px solid rgba(255, 255, 255, 0.98);
                  border-radius: 55% 55% 55% 0;
                  transform: rotate(-45deg);
                  display: inline-flex;
                  align-items: center;
                  justify-content: center;
                  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35);
                  transition: transform 0.18s ease, background 0.18s ease;
                }
                .well-pin-active {
                  background: linear-gradient(165deg, #a8d9b5 0%, #7ec28f 58%, #5aa56d 100%);
                  transform: rotate(-45deg) scale(1.08);
                }
                .well-pin-dot {
                  width: 6px;
                  height: 6px;
                  border-radius: 9999px;
                  background: #ffffff;
                  transform: rotate(45deg);
                  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.35);
                }
                .well-pin-shell-active .well-pin-pulse {
                  background: rgba(90, 165, 109, 0.35);
                  animation: well-pin-pulse 1.2s ease-out infinite;
                }
                @keyframes well-pin-pulse {
                  0% {
                    transform: scale(1) translateY(1px);
                    opacity: 0.85;
                  }
                  100% {
                    transform: scale(1.45) translateY(1px);
                    opacity: 0;
                  }
                }
              `}</style>
              <MapContainer
                center={indiaCenter}
                zoom={4}
                minZoom={4}
                maxZoom={12}
                scrollWheelZoom
                doubleClickZoom
                zoomAnimation={false}
                fadeAnimation={false}
                markerZoomAnimation={false}
                zoomControl
                attributionControl={false}
                style={{ height, background: '#dbeafe', zIndex: 0 }}
              >
                <TileLayer
                  url="https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}"
                  subdomains={['mt0', 'mt1', 'mt2', 'mt3']}
                  maxZoom={20}
                  detectRetina
                  attribution="Map data ? Google"
                />

                <CircleMarker
                  center={[10.7, 72.6]}
                  radius={4}
                  interactive={false}
                  pathOptions={{
                    color: '#ffffff',
                    weight: 1.2,
                    fillColor: MAP_DEFAULT_FILL,
                    fillOpacity: 0.95,
                  }}
                />

                {wellsWithCoords.map(({ well, coords }, idx) => {
                  const key = getWellKey(well, idx)
                  const isActive = selectedWellId === key
                  return (
                    <Marker
                      key={key}
                      position={coords}
                      icon={createPinIcon(isActive)}
                      eventHandlers={{
                        mouseover: () => setHoveredWell(well),
                        mouseout: () => setHoveredWell(null),
                        click: () => handleMarkerSelect(well, key)
                      }}
                    />
                  )
                })}
              </MapContainer>

              {hoveredWell && getWellThumb(hoveredWell) && (
                <div className="pointer-events-none absolute top-3 right-3 z-[400] rounded-lg border border-gray-200 bg-white/95 p-2 shadow-lg">
                  <img
                    src={getWellThumb(hoveredWell)}
                    alt="Well preview"
                    className="h-40 w-56 object-contain rounded-md bg-gray-50"
                  />
                </div>
              )}
            </div>
        )}

        {selectedWell && (
          <div ref={selectedWellRef} className="mt-4 rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex items-start justify-between gap-3 mb-3">
              <h4 className="text-sm font-semibold text-gray-900">Well Details</h4>
              <button type="button" onClick={() => setSelectedWell(null)} className="text-xs font-semibold text-primary-700 hover:text-primary-900">
                Close
              </button>
            </div>

            <div className="mb-4 grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] uppercase tracking-wide text-slate-500">Location</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">{selectedWell?.address || selectedWell?.district || selectedWell?.state || 'N/A'}</p>
              </div>
              <div className="rounded-lg border border-cyan-200 bg-cyan-50 p-3">
                <p className="text-[11px] uppercase tracking-wide text-cyan-700">Depth</p>
                <p className="mt-1 text-sm font-semibold text-cyan-900">{formatMeters(selectedWell?.depth)}</p>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                <p className="text-[11px] uppercase tracking-wide text-emerald-700">Water Level</p>
                <p className="mt-1 text-sm font-semibold text-emerald-900">{formatMeters(selectedWell?.waterLevel)}</p>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                <p className="text-[11px] uppercase tracking-wide text-amber-700">Description</p>
                <p className="mt-1 text-sm font-medium text-amber-900 line-clamp-3">
                  {selectedWellLoading ? 'Loading notes from database...' : getWellDescription(selectedWell)}
                </p>
              </div>
            </div>

            <h5 className="text-xs font-semibold text-gray-700 mb-2">Well Images</h5>

            {galleryImages.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {galleryImages.map((imgUrl, index) => (
                  <div key={`${selectedWell._id || 'well'}-${index}`} className="group rounded-xl border border-slate-200 overflow-hidden bg-slate-900/95 shadow-sm">
                    <div className="relative h-52 overflow-hidden">
                      <img
                        src={imgUrl}
                        alt={`Well image ${index + 1}`}
                        className="w-full h-full object-cover cursor-zoom-in transition-transform duration-300 group-hover:scale-105"
                        onClick={() => openImageViewer(index)}
                        onError={(e) => {
                          e.currentTarget.style.display = 'none'
                        }}
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/70 to-transparent" />
                    </div>
                    <button
                      type="button"
                      onClick={() => openImageViewer(index)}
                      className="w-full border-t border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-slate-800"
                    >
                      View full screen
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-md border border-dashed border-gray-200 bg-gray-50 p-4 text-xs text-gray-500 text-center">
                No images available for this well.
              </div>
            )}
          </div>
        )}

        <AnimatePresence>
          {lightboxOpen && galleryImages.length > 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[1200] bg-black/85 backdrop-blur-sm p-4 md:p-8"
              onClick={() => setLightboxOpen(false)}
            >
              <div className="relative mx-auto flex h-full w-full max-w-7xl flex-col" onClick={(event) => event.stopPropagation()}>
                <div className="mb-3 flex items-center justify-between text-white">
                  <p className="text-sm font-medium">Image {lightboxIndex + 1} of {galleryImages.length}</p>
                  <button type="button" onClick={() => setLightboxOpen(false)} className="rounded-md bg-white/10 px-3 py-1.5 text-sm font-semibold hover:bg-white/20">
                    Close
                  </button>
                </div>

                <div className="relative flex-1 rounded-xl border border-white/15 bg-black/50 min-h-[60vh]">
                  <img
                    src={galleryImages[lightboxIndex]}
                    alt={`Well image full ${lightboxIndex + 1}`}
                    className="h-full w-full rounded-xl object-contain"
                  />

                  {galleryImages.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={showPrevImage}
                        className="absolute left-4 top-1/2 -translate-y-1/2 rounded-full border border-white/40 bg-black/55 p-3 text-white hover:bg-black/75"
                        aria-label="Previous image"
                      >
                        <ChevronLeft className="h-6 w-6" />
                      </button>
                      <button
                        type="button"
                        onClick={showNextImage}
                        className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full border border-white/40 bg-black/55 p-3 text-white hover:bg-black/75"
                        aria-label="Next image"
                      >
                        <ChevronRight className="h-6 w-6" />
                      </button>
                    </>
                  )}
                </div>

                {galleryImages.length > 1 && (
                  <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                    {galleryImages.map((imageUrl, index) => (
                      <button
                        key={`thumb-${index}`}
                        type="button"
                        onClick={() => setLightboxIndex(index)}
                        className={`shrink-0 overflow-hidden rounded-md border ${lightboxIndex === index ? 'border-white' : 'border-white/25'}`}
                      >
                        <img src={imageUrl} alt={`Thumb ${index + 1}`} className="h-16 w-24 object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Card>
  )
}

function IndiaDistributionMap({ stateRows = [], selectedStateFilter = 'all', heightClass = 'h-[520px]', onStateSelect = null }) {
  const [selectedMapState, setSelectedMapState] = useState('')
  const [hoveredMapState, setHoveredMapState] = useState('')
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 })
  const mapWrapperRef = useRef(null)

  const stateMetrics = useMemo(() => {
    const map = new Map()

    stateRows.forEach((row) => {
      const targets = resolveIndiaMapStateNames(row.state)
      targets.forEach((stateName) => {
        map.set(stateName, {
          totalWells: Number(row.totalWells || 0),
          pendingWells: Number(row.pendingWells || 0),
          approvedWells: Number(row.approvedWells || 0),
        })
      })
    })

    return map
  }, [stateRows])

  const selectedTargets = useMemo(
    () => (
      selectedStateFilter === 'all'
        ? []
        : resolveIndiaMapStateNames(getCanonicalDisplayStateName(selectedStateFilter) || selectedStateFilter)
    ),
    [selectedStateFilter]
  )

  const cityColors = useMemo(() => {
    const rankedStates = [...stateMetrics.keys()].sort((a, b) => (
      (stateMetrics.get(b)?.totalWells || 0) - (stateMetrics.get(a)?.totalWells || 0)
    ))
    const colorByState = new Map(
      rankedStates.map((stateName, index) => [
        stateName,
        INDIA_MAP_DATA_COLORS[index % INDIA_MAP_DATA_COLORS.length],
      ])
    )

    return INDIA_MAP_STATE_NAMES.reduce((acc, stateName) => {
      const metrics = stateMetrics.get(stateName)
      const isSelected = selectedTargets.includes(stateName)
      acc[stateName] = isSelected
        ? '#172554'
        : metrics?.totalWells > 0
          ? colorByState.get(stateName)
          : INDIA_MAP_DEFAULT_STATE_COLOR
      return acc
    }, {})
  }, [selectedTargets, stateMetrics])

  const activeStateName = selectedMapState || selectedTargets[0] || ''
  const activeStateMetrics = activeStateName ? stateMetrics.get(activeStateName) : null
  const hoveredStateMetrics = hoveredMapState ? stateMetrics.get(hoveredMapState) : null

  const tooltipStyle = useMemo(() => {
    const wrapper = mapWrapperRef.current
    const wrapperWidth = wrapper?.clientWidth || 420
    const wrapperHeight = wrapper?.clientHeight || 420
    const tooltipWidth = 210
    const tooltipHeight = 132
    const gap = 12

    const preferredLeft = tooltipPos.x + gap + tooltipWidth > wrapperWidth
      ? tooltipPos.x - tooltipWidth - gap
      : tooltipPos.x + gap
    const preferredTop = tooltipPos.y - tooltipHeight / 2

    return {
      left: `${Math.max(8, Math.min(preferredLeft, wrapperWidth - tooltipWidth - 8))}px`,
      top: `${Math.max(8, Math.min(preferredTop, wrapperHeight - tooltipHeight - 8))}px`,
    }
  }, [tooltipPos.x, tooltipPos.y])

  useEffect(() => {
    const wrapper = mapWrapperRef.current
    if (!wrapper) return undefined

    const getStateFromPathId = (pathId = '') => {
      const matched = INDIA_MAP_STATE_NAMES.find((name) => pathId.startsWith(`${name}-`))
      return matched || ''
    }

    const handleMouseOver = (event) => {
      const path = event.target?.closest?.('path')
      if (!path) return
      setHoveredMapState(getStateFromPathId(path.id))
    }

    const handleMouseOut = (event) => {
      const path = event.target?.closest?.('path')
      if (!path) return
      const nextPath = event.relatedTarget?.closest?.('path')
      if (nextPath) return
      setHoveredMapState('')
    }

    const handleMouseMove = (event) => {
      const rect = wrapper.getBoundingClientRect()
      setTooltipPos({
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      })
    }

    wrapper.addEventListener('mouseover', handleMouseOver)
    wrapper.addEventListener('mouseout', handleMouseOut)
    wrapper.addEventListener('mousemove', handleMouseMove)

    return () => {
      wrapper.removeEventListener('mouseover', handleMouseOver)
      wrapper.removeEventListener('mouseout', handleMouseOut)
      wrapper.removeEventListener('mousemove', handleMouseMove)
    }
  }, [])

  return (
    <div className={`relative ${heightClass} rounded-lg border border-slate-200 bg-slate-50 p-2`}>
      <div className="h-full w-full rounded-md overflow-visible flex flex-col items-center justify-center bg-white">
        <div ref={mapWrapperRef} className="relative w-full flex items-center justify-center px-3 pt-2">
          <IndiaMap
            type="select-single"
            size={420}
            mapColor={INDIA_MAP_DEFAULT_STATE_COLOR}
            strokeColor="#d6deea"
            strokeWidth={1}
            hoverColor={INDIA_MAP_HOVER_STATE_COLOR}
            selectColor="#1d4ed8"
            hints={false}
            cityColors={cityColors}
            onSelect={(stateName) => {
              const nextState = stateName || ''
              setSelectedMapState(nextState)
              if (nextState && typeof onStateSelect === 'function') {
                onStateSelect(toDisplayStateName(nextState))
              }
            }}
            borderStyle="solid"
          />
          {hoveredMapState && (
            <div
              className="pointer-events-none absolute z-20 w-[210px] rounded-md border border-slate-200 bg-white/95 px-4 py-3 text-left shadow-lg"
              style={tooltipStyle}
            >
              <p className="text-sm font-semibold leading-tight text-slate-800">{hoveredMapState}</p>
              <p className="mt-2 text-sm font-semibold leading-tight text-slate-700">
                POSTED: {hoveredStateMetrics?.totalWells ?? 0}
              </p>
              <p className="text-sm font-semibold leading-tight text-slate-700">
                ONGOING: {hoveredStateMetrics?.pendingWells ?? 0}
              </p>
              <p className="text-sm font-semibold leading-tight text-slate-700">
                COMPLETED: {hoveredStateMetrics?.approvedWells ?? 0}
              </p>
            </div>
          )}
        </div>
        <div className="px-3 pb-3 text-center text-xs text-slate-600">
          {activeStateMetrics ? (
            <p>
              <span className="font-semibold text-slate-800">{activeStateName}</span>
              {` - Total: ${activeStateMetrics.totalWells} | Pending: ${activeStateMetrics.pendingWells} | Approved: ${activeStateMetrics.approvedWells}`}
            </p>
          ) : (
            <p>Click any state to view totals, pending review and approved wells.</p>
          )}
        </div>
      </div>
    </div>
  )
}

function SkeletonCard() {
  return (
    <div className="min-h-[268px] bg-white rounded-lg shadow p-5 overflow-hidden">
      <style>{`
        @keyframes shimmer {
          0% { background-position: -1000px 0; }
          100% { background-position: 1000px 0; }
        }
        .skeleton-shimmer {
          background: linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%);
          background-size: 1000px 100%;
          animation: shimmer 2s infinite;
          will-change: background-position;
        }
      `}</style>
      <div className="flex items-center">
        <div className="h-12 w-12 rounded-md skeleton-shimmer flex-shrink-0" />
        <div className="ml-5 flex-1 space-y-2">
          <div className="h-3 rounded skeleton-shimmer w-3/4" />
          <div className="h-5 rounded skeleton-shimmer w-1/2" />
        </div>
      </div>
      <div className="mt-3 h-3 rounded skeleton-shimmer w-2/3" />
    </div>
  )
}

const containerVariants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08 } }
}
const cardVariants = {
  hidden: { opacity: 0, y: 24 },
  show:   { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 260, damping: 22 } }
}

const COLOR_MAP = {
  blue:   { bg: 'bg-cyan-50 ring-1 ring-cyan-100',   icon: 'text-cyan-600' },
  green:  { bg: 'bg-teal-50 ring-1 ring-teal-100',   icon: 'text-teal-600' },
  yellow: { bg: 'bg-amber-50 ring-1 ring-amber-100', icon: 'text-amber-600' },
  purple: { bg: 'bg-sky-50 ring-1 ring-sky-100',     icon: 'text-sky-600' },
  red:    { bg: 'bg-rose-50 ring-1 ring-rose-100',   icon: 'text-rose-600' },
  indigo: { bg: 'bg-cyan-50 ring-1 ring-cyan-100',   icon: 'text-cyan-600' },
}

const CHART_COLORS = ['#0f766e', '#0ea5e9', '#f59e0b', '#ef4444', '#8b5cf6', '#22c55e', '#f97316']

function parseListResponse(payload, fallbackKeys = []) {
  if (!payload) return []
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload.data)) return payload.data
  if (Array.isArray(payload?.data?.data)) return payload.data.data

  for (const key of fallbackKeys) {
    if (Array.isArray(payload?.[key])) return payload[key]
    if (Array.isArray(payload?.data?.[key])) return payload.data[key]
    if (Array.isArray(payload?.data?.data?.[key])) return payload.data.data[key]
  }

  return []
}

function compactNumber(value) {
  return new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(value || 0))
}

function formatInr(value) {
  return `\u20B9${Number(value || 0).toLocaleString('en-IN')}`
}

function formatDateShort(dateValue) {
  if (!dateValue) return 'N/A'
  const date = new Date(dateValue)
  if (Number.isNaN(date.getTime())) return 'N/A'
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
}

function formatDateTime(dateValue) {
  if (!dateValue) return 'N/A'
  const date = new Date(dateValue)
  if (Number.isNaN(date.getTime())) return 'N/A'
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function normalizeInstitutionBucket(institution) {
  const state = String(institution?.state || '').trim()
  if (state && state !== '?') return 'indian'

  const id = String(institution?.institutionId || '').trim()
  if (/^[a-z0-9-]+$/i.test(id)) return 'indian'
  return 'foreign'
}

function downloadCsv(filename, rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    toast.error('No rows available for export')
    return
  }

  const headers = Object.keys(rows[0])
  const csv = [
    headers.join(','),
    ...rows.map((row) => headers.map((header) => {
      const value = row[header] ?? ''
      const escaped = String(value).replace(/"/g, '""')
      return `"${escaped}"`
    }).join(',')),
  ].join('\n')

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function downloadExcel(filename, rows, sheetName = 'Data') {
  if (!Array.isArray(rows) || rows.length === 0) {
    toast.error('No rows available for export')
    return
  }

  const worksheet = XLSX.utils.json_to_sheet(rows)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31))
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`)
}

function trendTone(value) {
  if (value > 0) return 'text-emerald-700 bg-emerald-50'
  if (value < 0) return 'text-rose-700 bg-rose-50'
  return 'text-cyan-700 bg-cyan-50'
}

function trendToneByKind(kind) {
  if (kind === 'positive') return trendTone(1)
  if (kind === 'negative') return trendTone(-1)
  return trendTone(0)
}

export default function AdminDashboard({
  defaultTab = 'dashboard',
  pageTitle = 'Admin Analytics',
  pageSubtitle = 'System-wide overview and performance metrics',
  showTabSwitcher = true,
  collectionsOnly = false,
  hidePageHeader = false,
}) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [dashboardData, setDashboardData] = useState(null)
  const [recentWells, setRecentWells] = useState([])
  const [allWells, setAllWells] = useState([])
  const [institutions, setInstitutions] = useState([])
  const [auditLogs, setAuditLogs] = useState([])
  const [notifications, setNotifications] = useState([])
  const [recentUsers, setRecentUsers] = useState([])
  const [registeredPinwellStudents, setRegisteredPinwellStudents] = useState([])
  const [registeredPinwellStudentCount, setRegisteredPinwellStudentCount] = useState(() => {
    const cachedCount = Number(window.localStorage.getItem('pinwellRegisteredStudentCount') || 0)
    return Number.isFinite(cachedCount) ? cachedCount : 0
  })
  const [registeredPinwellStudentsLoading, setRegisteredPinwellStudentsLoading] = useState(false)
  const [activeTab, setActiveTab] = useState(collectionsOnly ? 'collections' : defaultTab)
  const [institutionQuery, setInstitutionQuery] = useState('')
  const [institutionRegionFilter, setInstitutionRegionFilter] = useState('all')
  const [institutionSortBy, setInstitutionSortBy] = useState('wells')
  const [institutionSortDirection, setInstitutionSortDirection] = useState('desc')
  const [institutionPage, setInstitutionPage] = useState(1)
  const [institutionPageSize, setInstitutionPageSize] = useState(8)
  const [roleFilter, setRoleFilter] = useState('all')
  const [userSearch, setUserSearch] = useState('')
  const [activityWindow, setActivityWindow] = useState('30d')
  const [stateSearch, setStateSearch] = useState('')
  const [selectedStateFilter, setSelectedStateFilter] = useState('all')
  const [stateSnapshotView, setStateSnapshotView] = useState('national')
  const [stateWellsModalOpen, setStateWellsModalOpen] = useState(false)
  const [kpiModalType, setKpiModalType] = useState(null)
  const [kpiModalPage, setKpiModalPage] = useState(1)
  const [workingMentorsModalOpen, setWorkingMentorsModalOpen] = useState(false)
  const [workingMentorsModalPage, setWorkingMentorsModalPage] = useState(1)
  const [workingMentorsStateFilter, setWorkingMentorsStateFilter] = useState('all')
  const [selectedWorkingMentor, setSelectedWorkingMentor] = useState(null)
  const [workingMentorStudents, setWorkingMentorStudents] = useState([])
  const [workingMentorStudentsMeta, setWorkingMentorStudentsMeta] = useState(null)
  const [workingMentorStudentsLoading, setWorkingMentorStudentsLoading] = useState(false)
  const { loading, error, execute } = useAPI()

  useEffect(() => {
    if (collectionsOnly) {
      setActiveTab('collections')
    }
  }, [collectionsOnly])

  useEffect(() => { loadDashboard() }, [])

  useEffect(() => {
    setKpiModalPage(1)
  }, [kpiModalType])

  useEffect(() => {
    setWorkingMentorsModalPage(1)
  }, [workingMentorsModalOpen])

  useEffect(() => {
    setWorkingMentorsModalPage(1)
  }, [workingMentorsStateFilter])

  useEffect(() => {
    if (!workingMentorsModalOpen) {
      setWorkingMentorsStateFilter('all')
    }
  }, [workingMentorsModalOpen])

  useEffect(() => {
    const poll = setInterval(() => {
      loadDashboard({ silent: true })
    }, 60000)

    return () => clearInterval(poll)
  }, [])

  const loadDashboard = async ({ silent = false } = {}) => {
    adminAPI.getPinwellStudents({ summary: true })
      .then((response) => {
        const total = Number(response?.data?.data?.total || 0)
        setRegisteredPinwellStudentCount(total)
        window.localStorage.setItem('pinwellRegisteredStudentCount', String(total))
      })
      .catch(() => {})

    const result = await execute(() => dashboardAPI.getAdminAnalytics())
    if (result.success) {
      const raw = result.data?.data?.analytics || {}
      setDashboardData({
        totalWells:       raw.progress?.total       || 0,
        targetWells:      raw.progress?.target      || 10000,
        approvedWells:    raw.progress?.approved    || 0,
        rejectedWells:    raw.progress?.rejected    || 0,
        totalMentors:     raw.users?.mentors?.total || 0,
        activeMentors:    raw.users?.mentors?.active || 0,
        totalStudents:    raw.users?.students?.total || 0,
        activeStudents:   raw.users?.students?.active || 0,
        totalAdmins:      raw.users?.admins?.total || 0,
        activeAdmins:     raw.users?.admins?.active || 0,
        totalUsers:       raw.users?.total || 0,
        pendingApprovals: raw.progress?.pending     || 0,
        totalHonorarium:  raw.financial?.total?.amount || 0,
        financial:        raw.financial || {},
        completionRate:   raw.progress?.percentage  || 0,
        monthlyGrowth:    raw.performance?.monthlyGrowth || 0,
        stateDistribution: raw.geographic || { states: [], districts: [] },
        recentActivity:   raw.timeline || [],
        wellTypes:        raw.wellTypes || [],
        performance:      raw.performance || {
          approvalTime: { average: 0, minimum: 0, maximum: 0 },
          systemHealth: { totalMentors: 0, activeMentors: 0, avgApprovalRate: 0 },
          mentorPerformance: [],
        },
      })
    } else {
      if (!silent) toast.error('Failed to load dashboard')
    }

    try {
      const res = await wellsAPI.getWells({ page: 1, limit: 8 })
      const raw = res.data?.data || []
      setRecentWells(Array.isArray(raw) ? raw : (raw.wells || []))
    } catch { /* non-fatal */ }

    try {
      const res = await wellsAPI.searchWells({ page: 1, limit: 1000 })
      let wells = extractWellListFromResponse(res.data)

      if (!Array.isArray(wells) || wells.length === 0) {
        const fallbackRes = await wellsAPI.getWells({ page: 1, limit: 1000 })
        wells = extractWellListFromResponse(fallbackRes.data)
      }

      setAllWells(Array.isArray(wells) ? wells : [])
    } catch {
      // Non-fatal.
    }

    try {
      const institutionsRes = await adminAPI.getInstitutions()
      const list = parseListResponse(institutionsRes?.data, ['institutions'])
      setInstitutions(Array.isArray(list) ? list : [])
    } catch {
      // Non-fatal.
    }

    try {
      const logsRes = await adminAPI.getAuditLogs({ page: 1, limit: 10 })
      const logs = parseListResponse(logsRes?.data, ['logs'])
      setAuditLogs(Array.isArray(logs) ? logs : [])
    } catch {
      // Non-fatal.
    }

    try {
      const notificationsRes = await api.get('/notifications', { params: { page: 1, limit: 8 } })
      const notificationItems = parseListResponse(notificationsRes?.data, [])
      setNotifications(Array.isArray(notificationItems) ? notificationItems : [])
    } catch {
      // Non-fatal.
    }

    try {
      const [studentsRes, mentorsRes] = await Promise.all([
        adminAPI.getStudents(),
        adminAPI.getMentors(),
      ])
      const students = parseListResponse(studentsRes?.data, ['users'])
      const mentors = parseListResponse(mentorsRes?.data, ['users'])
      const combined = [...students, ...mentors].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
      setRecentUsers(combined.slice(0, 1200))
    } catch {
      // Non-fatal.
    }

  }

  const d = dashboardData || {}
  const showDashboardTab = !collectionsOnly && activeTab === 'dashboard'
  const showStateDistributionTab = !collectionsOnly && activeTab === 'state-distribution'

  const progressPct = Math.min(100, ((d.totalWells || 0) / (d.targetWells || 10000)) * 100)
  const mapWells = allWells.length > 0 ? allWells : recentWells

  const timelineByWindow = useMemo(() => {
    const days = activityWindow === '7d' ? 7 : activityWindow === '90d' ? 90 : 30
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - days)
    return (d.recentActivity || []).filter((row) => new Date(row.date) >= cutoff)
  }, [activityWindow, d.recentActivity])

  const weeklySnapshot = useMemo(() => {
    const timeline = d.recentActivity || []
    if (timeline.length === 0) {
      return { current: 0, previous: 0, growthPct: 0 }
    }
    const current = timeline.slice(-7).reduce((sum, row) => sum + Number(row.submissions || 0), 0)
    const previous = timeline.slice(-14, -7).reduce((sum, row) => sum + Number(row.submissions || 0), 0)
    if (previous <= 0) {
      return { current, previous, growthPct: current > 0 ? 100 : 0 }
    }
    return { current, previous, growthPct: ((current - previous) / previous) * 100 }
  }, [d.recentActivity])

  const onboardingByInstitution = useMemo(() => {
    const enriched = institutions.map((item) => {
      const students = Number(item.students || 0)
      const mentors = Number(item.mentors || 0)
      const wells = Number(item.wells || 0)
      const bucket = normalizeInstitutionBucket(item)
      return {
        ...item,
        students,
        mentors,
        wells,
        isOnboarded: students > 0 && mentors > 0,
        bucket,
      }
    })
    const onboarded = enriched.filter((item) => item.isOnboarded).length
    const notOnboarded = enriched.length - onboarded
    return { enriched, onboarded, notOnboarded }
  }, [institutions])

  const filteredInstitutions = useMemo(() => {
    const query = institutionQuery.trim().toLowerCase()
    const rows = onboardingByInstitution.enriched.filter((item) => {
      if (institutionRegionFilter !== 'all' && item.bucket !== institutionRegionFilter) return false
      if (!query) return true
      return String(item.institutionId || '').toLowerCase().includes(query) ||
        String(item.state || '').toLowerCase().includes(query)
    })

    const sorted = [...rows].sort((a, b) => {
      const dir = institutionSortDirection === 'asc' ? 1 : -1
      const left = a[institutionSortBy] ?? ''
      const right = b[institutionSortBy] ?? ''
      if (typeof left === 'number' && typeof right === 'number') return (left - right) * dir
      return String(left).localeCompare(String(right)) * dir
    })

    return sorted
  }, [
    institutionQuery,
    institutionRegionFilter,
    institutionSortBy,
    institutionSortDirection,
    onboardingByInstitution.enriched,
  ])

  const pagedInstitutions = useMemo(() => {
    const start = (institutionPage - 1) * institutionPageSize
    return filteredInstitutions.slice(start, start + institutionPageSize)
  }, [filteredInstitutions, institutionPage, institutionPageSize])

  const institutionPages = Math.max(1, Math.ceil(filteredInstitutions.length / institutionPageSize))

  const topInstitutionBars = useMemo(() => {
    return [...onboardingByInstitution.enriched]
      .sort((a, b) => b.wells - a.wells)
      .slice(0, 7)
      .map((item) => ({
        name: String(item.institutionId || 'Unknown').slice(0, 16),
        wells: item.wells,
        students: item.students,
        mentors: item.mentors,
      }))
  }, [onboardingByInstitution.enriched])

  const mentorLookup = useMemo(() => {
    return new Map(
      recentUsers
        .filter((entry) => entry.role === 'mentor')
        .map((mentor) => [String(mentor._id || ''), mentor])
    )
  }, [recentUsers])

  const studentLookup = useMemo(() => {
    return new Map(
      recentUsers
        .filter((entry) => entry.role === 'student')
        .map((student) => [String(student._id || ''), student])
    )
  }, [recentUsers])

  const getAssignedMentor = (student) => {
    if (!student || student.role !== 'student') return null
    const rawMentor = student.mentorId || student.assignedMentor || student.mentor
    if (!rawMentor) return null
    if (typeof rawMentor === 'object') return rawMentor
    return mentorLookup.get(String(rawMentor)) || null
  }

  const getWellStudentName = (well) => {
    const populatedStudent = well?.studentId
    if (populatedStudent && typeof populatedStudent === 'object') {
      return populatedStudent.name || 'Unknown student'
    }

    const studentId = String(populatedStudent || well?.student || '')
    if (studentId && studentLookup.has(studentId)) {
      return studentLookup.get(studentId).name || 'Unknown student'
    }

    return well?.studentName || 'Not available'
  }

  const getWellMentorName = (well) => {
    const populatedMentor = well?.mentorId
    if (populatedMentor && typeof populatedMentor === 'object') {
      return populatedMentor.name || 'Unknown mentor'
    }

    const mentorId = String(populatedMentor || '')
    if (mentorId && mentorLookup.has(mentorId)) {
      return mentorLookup.get(mentorId).name || 'Unknown mentor'
    }

    const studentRef = well?.studentId
    const studentId = typeof studentRef === 'object' ? String(studentRef._id || '') : String(studentRef || '')
    const student = studentId ? studentLookup.get(studentId) : null
    const assignedMentor = student ? getAssignedMentor(student) : null
    if (assignedMentor?.name) return assignedMentor.name

    return well?.mentorName || 'Not assigned'
  }

  const userActivityRows = useMemo(() => {
    const query = userSearch.trim().toLowerCase()
    return recentUsers.filter((entry) => {
      if (roleFilter !== 'all' && entry.role !== roleFilter) return false
      if (!query) return true
      const assignedMentor = getAssignedMentor(entry)
      return String(entry.name || '').toLowerCase().includes(query) ||
        String(entry.email || '').toLowerCase().includes(query) ||
        String(entry.institutionId || '').toLowerCase().includes(query) ||
        String(assignedMentor?.name || '').toLowerCase().includes(query) ||
        String(assignedMentor?.email || '').toLowerCase().includes(query)
    })
  }, [recentUsers, roleFilter, userSearch, mentorLookup])

  const usersChart = useMemo(() => {
    const roleMap = { student: 0, mentor: 0, admin: 0, superadmin: 0 }
    userActivityRows.forEach((entry) => {
      const role = String(entry.role || '').toLowerCase()
      if (Object.prototype.hasOwnProperty.call(roleMap, role)) roleMap[role] += 1
    })
    return [
      { role: 'Students', count: roleMap.student },
      { role: 'Mentors', count: roleMap.mentor },
      { role: 'Admins', count: roleMap.admin + roleMap.superadmin },
    ]
  }, [userActivityRows])

  const dashboardWells = allWells.length > 0 ? allWells : recentWells
  const activeStudentRows = recentUsers.filter((userItem) => userItem.role === 'student' && userItem.isActive !== false)
  const activeMentorRows = recentUsers.filter((userItem) => userItem.role === 'mentor' && userItem.isActive !== false)
  const workingMentorRows = useMemo(() => (
    recentUsers
      .filter((userItem) => userItem.role === 'mentor' && Number(userItem.assignedStudentsCount || 0) > 0)
      .map((mentor) => {
        const mentorId = String(mentor._id)
        const assignedIds = new Set(
          (mentor.assignedStudentIds || mentor.assignedStudents || []).map((id) => String(id))
        )
        const activeAssignedStudents = recentUsers.filter((userItem) => {
          if (userItem.role !== 'student' || userItem.isActive === false) return false
          if (assignedIds.has(String(userItem._id))) return true
          return String(userItem.mentorId || '') === mentorId
        }).length

        return {
          ...mentor,
          activeAssignedStudents,
        }
      })
      .sort((a, b) => {
        const byStudents = (b.activeAssignedStudents || 0) - (a.activeAssignedStudents || 0)
        if (byStudents !== 0) return byStudents
        return (b.approvedWellsCount || 0) - (a.approvedWellsCount || 0)
      })
  ), [recentUsers])
  const workingMentorStateOptions = useMemo(() => getStandardStateOptions(), [])
  const filteredWorkingMentorRows = useMemo(() => {
    if (workingMentorsStateFilter === 'all') return workingMentorRows
    if (workingMentorsStateFilter === 'unknown') {
      return workingMentorRows.filter((mentor) => !canonicalizeState(mentor.state))
    }
    return workingMentorRows.filter(
      (mentor) => statesMatch(mentor.state, workingMentorsStateFilter)
    )
  }, [workingMentorRows, workingMentorsStateFilter])
  const pendingApprovalRows = dashboardWells.filter((well) => getWellApprovalStatus(well) === 'pending')
  const approvedWellRows = dashboardWells.filter((well) => getWellApprovalStatus(well) === 'approved')

  const pinwellStudentListRow = (item) => {
    const fullName = [
      item.student_first_name,
      item.student_middle_name,
      item.student_last_name,
    ].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()

    return {
      UID: item.uid || 'N/A',
      Name: fullName || 'N/A',
      Email: item.student_email || 'N/A',
      'Contact Number': item.student_contact || 'N/A',
      'Account Status': item.account_status || 'N/A',
      'Institute ID': item.institute_id || 'N/A',
      'Institute Name': item.institute_name || 'N/A',
      'Institute Location': item.institute_location || 'N/A',
      'Student City': item.student_city || item.institute_location || 'N/A',
      'Student State': item.student_state || 'N/A',
      'Highest Degree': item.student_highest_degree || 'N/A',
      Course: item.student_course || 'N/A',
      Stream: item.student_stream || 'N/A',
      'College Status': item.student_college_status || 'N/A',
      'PinWell Status': item.pinwell_status || 'N/A',
    }
  }

  const userListRow = (item) => {
    const assignedMentor = getAssignedMentor(item)
    return {
      Name: item.name || '',
      Email: item.email || '',
      Phone: item.phone || '',
      Role: item.role || '',
      'Institution ID': item.institutionId || '',
      'Institution Name': item.institutionName || '',
      ...(item.role === 'student'
        ? {
            'Assigned Mentor': assignedMentor?.name || 'Not assigned',
            'Assigned Mentor Email': assignedMentor?.email || 'Not assigned',
            'Assigned Mentor Institution': assignedMentor?.institutionName || assignedMentor?.institutionId || 'Not assigned',
          }
        : {}),
      Status: item.isActive !== false ? 'Active' : 'Inactive',
      'Created At': formatDateTime(item.createdAt),
      'Last Login': formatDateTime(item.lastLogin),
    }
  }

  const wellListRow = (well) => ({
    'Well ID': well?.wellId || well?._id || '',
    State: getWellStateName(well),
    District: getWellDistrictName(well),
    Address: well?.address || '',
    Status: getWellApprovalStatus(well),
    'Well Type': well?.wellType || well?.type || '',
    'Submitted At': formatDateTime(well?.createdAt),
  })

  const summaryListRow = (label, value, detail = '') => ({
    Metric: label,
    Value: value,
    Detail: detail,
  })

  const getKpiModalMeta = (type) => {
    const financial = d.financial || {}
    const meta = {
      totalWells: {
        title: 'Total Wells',
        description: 'All loaded well submissions available in the dashboard.',
        rows: dashboardWells.map(wellListRow),
        fileName: 'total-wells',
      },
      activeStudents: {
        title: 'Active Students',
        description: 'Students marked active in the system.',
        rows: activeStudentRows.map(userListRow),
        fileName: 'active-students',
      },
      activeMentors: {
        title: 'Active Mentors',
        description: 'Mentors marked active in the system.',
        rows: activeMentorRows.map(userListRow),
        fileName: 'active-mentors',
      },
      pendingApprovals: {
        title: 'Pending Approvals',
        description: 'Well submissions currently pending mentor/admin review.',
        rows: pendingApprovalRows.map(wellListRow),
        fileName: 'pending-approvals',
      },
      honorariumPaid: {
        title: 'Honorarium Paid',
        description: 'Honorarium summary split by student and mentor payouts.',
        rows: [
          summaryListRow('Total Amount', formatInr(financial.total?.amount || 0), `${financial.total?.transactions || 0} transactions`),
          summaryListRow('Total Approved', formatInr(financial.total?.approved || 0), 'Approved honorarium amount'),
          summaryListRow('Total Pending', formatInr(financial.total?.pending || 0), 'Pending honorarium amount'),
          summaryListRow('Student Amount', formatInr(financial.students?.amount || 0), `${financial.students?.count || 0} student records`),
          summaryListRow('Mentor Amount', formatInr(financial.mentors?.amount || 0), `${financial.mentors?.batches || 0} mentor batches`),
        ],
        fileName: 'honorarium-summary',
      },
      targetProgress: {
        title: 'Target Progress',
        description: 'Approved wells counted against the national target.',
        rows: approvedWellRows.length > 0
          ? approvedWellRows.map(wellListRow)
          : [
              summaryListRow('Approved Wells', d.approvedWells || 0, `Target: ${(d.targetWells || 10000).toLocaleString('en-IN')}`),
              summaryListRow('Remaining', Math.max(0, (d.targetWells || 10000) - (d.approvedWells || 0)), 'Approved wells remaining'),
            ],
        fileName: 'target-progress',
      },
      mentorActivity: {
        title: 'Mentor Activity',
        description: 'Active and total mentor records used for mentor activity.',
        rows: recentUsers
          .filter((userItem) => userItem.role === 'mentor')
          .map(userListRow),
        fileName: 'mentor-activity',
      },
      registeredStudents: {
        title: 'No. of Registered Students',
        description: 'National Internship Portal students returned with PinWell status = 1.',
        rows: registeredPinwellStudents.map(pinwellStudentListRow),
        loading: registeredPinwellStudentsLoading,
        fileName: 'registered-pinwell-students',
      },
    }

    return meta[type] || meta.totalWells
  }

  const workingMentorListRow = (mentor) => ({
    Name: mentor.name || '',
    Email: mentor.email || '',
    State: mentor.state ? toDisplayStateName(mentor.state) : 'Unknown',
    'Institution ID': mentor.institutionId || '',
    'Institution Name': mentor.institutionName || '',
    'Active Assigned Students': mentor.activeAssignedStudents || 0,
    'Total Assigned Students': mentor.assignedStudentsCount || 0,
    'Approved Wells': mentor.approvedWellsCount || 0,
    Status: mentor.isActive !== false ? 'Active' : 'Inactive',
  })

  const openWorkingMentorStudents = async (mentor) => {
    setSelectedWorkingMentor(mentor)
    setWorkingMentorStudents([])
    setWorkingMentorStudentsMeta(null)
    setWorkingMentorStudentsLoading(true)
    try {
      const response = await adminAPI.getMentorStudents(mentor._id)
      setWorkingMentorStudents(response?.data?.data?.students || [])
      setWorkingMentorStudentsMeta(response?.data?.data || null)
    } catch {
      toast.error('Failed to load assigned students')
      setSelectedWorkingMentor(null)
    } finally {
      setWorkingMentorStudentsLoading(false)
    }
  }

  const downloadWorkingMentorsExcel = () => {
    const date = new Date().toISOString().slice(0, 10)
    const stateSuffix = workingMentorsStateFilter === 'all'
      ? 'all-states'
      : workingMentorsStateFilter.toLowerCase()
    downloadExcel(
      `working-mentors-${stateSuffix}-${date}.xlsx`,
      filteredWorkingMentorRows.map(workingMentorListRow),
      'Working Mentors'
    )
  }

  const openKpiModal = async (type) => {
    setKpiModalType(type)
    if (type !== 'registeredStudents' || registeredPinwellStudents.length > 0 || registeredPinwellStudentsLoading) return

    setRegisteredPinwellStudentsLoading(true)
    try {
      const response = await adminAPI.getPinwellStudents()
      const students = response?.data?.data?.students || []
      const list = Array.isArray(students) ? students : []
      setRegisteredPinwellStudents(list)
      const total = Number(response?.data?.data?.total || list.length)
      setRegisteredPinwellStudentCount(total)
      window.localStorage.setItem('pinwellRegisteredStudentCount', String(total))
    } catch {
      toast.error('Failed to load registered student details')
    } finally {
      setRegisteredPinwellStudentsLoading(false)
    }
  }

  const downloadKpiExcel = () => {
    if (!kpiModalType) return
    const meta = getKpiModalMeta(kpiModalType)
    const date = new Date().toISOString().slice(0, 10)
    downloadExcel(`${meta.fileName}-${date}.xlsx`, meta.rows, meta.title)
  }

  const kpiPrimaryCards = [
    {
      title: 'Total Wells',
      value: compactNumber(d.totalWells || 0),
      helper: `${(d.totalWells || 0).toLocaleString('en-IN')} submissions`,
      trend: `${weeklySnapshot.current.toLocaleString('en-IN')} submitted in last 7 days`,
      trendKind: 'neutral',
      icon: MapPin,
      color: 'blue',
      action: () => navigate('/admin/wells'),
      breakdown: [
        { label: 'Approved', value: d.approvedWells || 0, className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
        { label: 'Pending', value: d.pendingApprovals || 0, className: 'border-amber-200 bg-amber-50 text-amber-700' },
        { label: 'Rejected', value: d.rejectedWells || 0, className: 'border-rose-200 bg-rose-50 text-rose-700' },
      ],
    },
    {
      title: 'Active Students',
      value: compactNumber(d.activeStudents || 0),
      helper: `${(d.totalStudents || 0).toLocaleString('en-IN')} total students`,
      trend: `${(d.activeStudents || 0).toLocaleString('en-IN')} active`,
      trendKind: 'neutral',
      icon: GraduationCap,
      color: 'green',
      action: () => navigate('/admin/active-students'),
    },
    {
      title: 'Pending Approvals',
      value: d.pendingApprovals || 0,
      helper: `${d.approvedWells || 0} approved`,
      icon: Clock,
      color: 'yellow',
      action: () => navigate('/admin/wells?status=pending'),
    },
    {
      title: 'Rejected Wells',
      value: d.rejectedWells || 0,
      helper: `${d.totalWells || 0} total submissions`,
      trend: `${d.approvedWells || 0} approved`,
      trendKind: 'neutral',
      icon: XCircle,
      color: 'red',
      action: () => navigate('/admin/wells?status=rejected'),
    },
  ]

  const kpiSecondaryCards = [
    {
      title: 'Active Mentors',
      value: compactNumber(d.activeMentors || 0),
      helper: `${(d.totalMentors || 0).toLocaleString('en-IN')} total mentors`,
      trend: `${(d.activeMentors || 0).toLocaleString('en-IN')} active`,
      trendKind: 'neutral',
      icon: UserCheck,
      color: 'blue',
      action: () => navigate('/admin/teachers'),
    },
    {
      title: 'Working Mentors',
      value: compactNumber(workingMentorRows.length),
      helper: `${Math.max(0, (d.activeMentors || 0) - workingMentorRows.length).toLocaleString('en-IN')} active mentors without students`,
      trend: `${workingMentorRows.reduce((total, mentor) => total + (mentor.activeAssignedStudents || 0), 0).toLocaleString('en-IN')} assigned students`,
      trendKind: 'neutral',
      icon: Briefcase,
      color: 'indigo',
      action: () => setWorkingMentorsModalOpen(true),
    },
    {
      title: 'Honorarium Paid',
      value: formatInr(d.totalHonorarium || 0),
      helper: `${formatInr(d.financial?.total?.pending || 0)} pending`,
      trend: `${d.financial?.total?.transactions || 0} transactions`,
      trendKind: 'neutral',
      icon: IndianRupee,
      color: 'green',
      action: () => navigate('/admin/honorarium'),
    },
    {
      title: 'Target Progress',
      value: `${(d.approvedWells || 0).toLocaleString('en-IN')} / ${(d.targetWells || 10000).toLocaleString('en-IN')}`,
      helper: `${Math.max(0, (d.targetWells || 10000) - (d.approvedWells || 0)).toLocaleString('en-IN')} approved wells remaining`,
      trend: 'Approved wells against target',
      trendKind: 'neutral',
      icon: Target,
      color: 'purple',
      action: () => openKpiModal('targetProgress'),
    },
  ]

  const renderKpiCard = (card) => {
    const c = COLOR_MAP[card.color]
    return (
      <motion.div key={card.title} variants={cardVariants} className="h-full">
        <Card
          className={`group relative h-full min-h-[238px] overflow-hidden border border-cyan-100/80 bg-gradient-to-br from-white via-cyan-50/30 to-white shadow-sm shadow-cyan-950/5 transition-all ${card.action ? 'cursor-pointer hover:-translate-y-1 hover:border-cyan-300 hover:shadow-xl hover:shadow-cyan-950/10' : 'hover:shadow-md hover:shadow-cyan-950/5'}`}
          onClick={card.action}
          role={card.action ? 'button' : undefined}
          tabIndex={card.action ? 0 : undefined}
          onKeyDown={(event) => {
            if (!card.action) return
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              card.action()
            }
          }}
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-cyan-400 via-sky-400 to-teal-300" />
          <div className="flex min-h-[236px] flex-col p-5">
            <div className="flex items-start justify-between gap-3">
              <div className={`p-3 rounded-lg ${c.bg} flex-shrink-0`}>
                <card.icon className={`h-5 w-5 ${c.icon}`} />
              </div>
              {card.trend ? (
                <span className={`max-w-[72%] truncate rounded-full px-2.5 py-1 text-right text-[11px] font-semibold ${trendToneByKind(card.trendKind)}`}>
                  {card.trend}
                </span>
              ) : null}
            </div>
            <p className="mt-4 text-xs font-bold uppercase tracking-[0.14em] text-slate-500">{card.title}</p>
            <p className="mt-1 text-3xl font-black tracking-tight text-slate-950">{card.value}</p>
            {card.breakdown ? (
              <div className="mt-auto grid grid-cols-3 gap-2 pt-4">
                {card.breakdown.map((item) => (
                  <div key={item.label} className={`min-w-0 rounded-md border px-2 py-2.5 text-center ${item.className}`}>
                    <p className="text-base font-bold tabular-nums">{item.value.toLocaleString('en-IN')}</p>
                    <p className="mt-0.5 truncate text-[10px] font-semibold">{item.label}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-auto border-t border-cyan-100/80 pt-4">
                <p className="text-sm font-semibold text-slate-500">{card.helper}</p>
              </div>
            )}
          </div>
        </Card>
      </motion.div>
    )
  }

  const geoStates = d.stateDistribution?.states || []
  const mapBackendStateRow = (row) => {
    const totalWells = Number(row.totalWells || 0)
    const approvedWells = Number(row.approvedWells || 0)
    const rejectedWells = Number(row.rejectedWells || 0)
    const pendingWells = Number(
      row.pendingWells ?? Math.max(0, totalWells - approvedWells - rejectedWells)
    )

    return {
      state: getCanonicalDisplayStateName(row.state || 'Unknown') || toDisplayStateName(row.state || 'Unknown'),
      stateKey: canonicalizeState(row.state) || String(row.state || '').trim().toUpperCase(),
      totalWells,
      approvedWells,
      pendingWells,
      rejectedWells,
      approvalRate: totalWells > 0 ? (approvedWells / totalWells) * 100 : 0,
    }
  }

  const stateRows = useMemo(() => {
    if (geoStates.length > 0) {
      const mergedRows = mergeRowsByCanonicalState(geoStates.map(mapBackendStateRow))
      const totalAcrossStates = mergedRows.reduce((sum, row) => sum + Number(row.totalWells || 0), 0)
      return mergedRows.map((row) => ({
        ...row,
        share: totalAcrossStates > 0 ? (row.totalWells / totalAcrossStates) * 100 : 0,
      }))
    }

    if (allWells.length > 0) {
      const stateMap = new Map()

      allWells.forEach((well) => {
        const stateName = getWellStateName(well)
        const status = getWellApprovalStatus(well)
        const key = canonicalizeState(stateName) || normalizeStateName(stateName) || 'unknown'

        if (!stateMap.has(key)) {
          stateMap.set(key, {
            state: getCanonicalDisplayStateName(key) || stateName,
            stateKey: key,
            totalWells: 0,
            approvedWells: 0,
            pendingWells: 0,
            rejectedWells: 0,
          })
        }

        const row = stateMap.get(key)
        row.totalWells += 1
        if (status === 'approved') row.approvedWells += 1
        else if (status === 'rejected') row.rejectedWells += 1
        else row.pendingWells += 1
      })

      const totalAcrossStates = Array.from(stateMap.values()).reduce((sum, row) => sum + row.totalWells, 0)
      return Array.from(stateMap.values())
        .map((row) => ({
          ...row,
          approvalRate: row.totalWells > 0 ? (row.approvedWells / row.totalWells) * 100 : 0,
          share: totalAcrossStates > 0 ? (row.totalWells / totalAcrossStates) * 100 : 0,
        }))
        .sort((a, b) => b.totalWells - a.totalWells)
    }

    return []
  }, [allWells, geoStates])

  const filteredStateRows = useMemo(() => {
    const query = stateSearch.trim().toLowerCase()
    return stateRows.filter((row) => {
      if (selectedStateFilter !== 'all' && row.stateKey !== selectedStateFilter) return false
      if (!query) return true
      return String(row.state || '').toLowerCase().includes(query)
    })
  }, [stateRows, stateSearch, selectedStateFilter])

  const stateOptions = useMemo(() => ([
    { key: 'all', label: 'All State Data' },
    ...getStandardStateOptions(),
  ]), [])

  const stateSummary = useMemo(() => {
    const totals = filteredStateRows.reduce((acc, row) => {
      acc.total += row.totalWells
      acc.approved += row.approvedWells
      acc.pending += row.pendingWells
      acc.rejected += row.rejectedWells
      return acc
    }, { total: 0, approved: 0, pending: 0, rejected: 0 })

    const progressTotals = {
      total: Number(d.totalWells || 0),
      approved: Number(d.approvedWells || 0),
      pending: Number(d.pendingApprovals || 0),
      rejected: Number(d.rejectedWells || 0),
    }

    const summaryTotals = selectedStateFilter === 'all' && progressTotals.total > 0
      ? progressTotals
      : totals

    const topState = filteredStateRows[0] || null
    const top3Share = filteredStateRows.slice(0, 3).reduce((sum, row) => sum + row.share, 0)

    return {
      ...summaryTotals,
      statesCovered: filteredStateRows.length,
      topState,
      top3Share,
      weightedApprovalRate: summaryTotals.total > 0 ? (summaryTotals.approved / summaryTotals.total) * 100 : 0,
    }
  }, [filteredStateRows, selectedStateFilter, d.totalWells, d.approvedWells, d.pendingApprovals, d.rejectedWells])

  const stateRankRows = useMemo(() => {
    return [...filteredStateRows]
      .sort((a, b) => {
        if (b.approvedWells !== a.approvedWells) return b.approvedWells - a.approvedWells
        if (b.pendingWells !== a.pendingWells) return b.pendingWells - a.pendingWells
        if (b.totalWells !== a.totalWells) return b.totalWells - a.totalWells
        return String(a.state).localeCompare(String(b.state))
      })
      .map((row, index) => ({ ...row, rank: index + 1 }))
  }, [filteredStateRows])

  const stateEfficiencyRows = useMemo(() => {
    return [...filteredStateRows]
      .filter((row) => row.totalWells > 0)
      .sort((a, b) => {
        if (b.approvalRate !== a.approvalRate) return b.approvalRate - a.approvalRate
        if (b.totalWells !== a.totalWells) return b.totalWells - a.totalWells
        return String(a.state).localeCompare(String(b.state))
      })
      .slice(0, 12)
  }, [filteredStateRows])

  const districtRows = useMemo(() => {
    const backendDistricts = d.stateDistribution?.districts || []

    return backendDistricts
      .map((row) => {
        const totalWells = Number(row.totalWells || 0)
        const approvedWells = Number(row.approvedWells || 0)
        const rejectedWells = Number(row.rejectedWells || 0)
        const pendingWells = Number(
          row.pendingWells ?? Math.max(0, totalWells - approvedWells - rejectedWells)
        )

        return {
          state: toDisplayStateName(row.state || 'Unknown'),
          district: toDisplayStateName(row.district || 'Unknown'),
          totalWells,
          approvedWells,
          pendingWells,
          rejectedWells,
        }
      })
      .sort((a, b) => {
        if (b.approvedWells !== a.approvedWells) return b.approvedWells - a.approvedWells
        if (b.pendingWells !== a.pendingWells) return b.pendingWells - a.pendingWells
        if (b.totalWells !== a.totalWells) return b.totalWells - a.totalWells
        return String(a.district).localeCompare(String(b.district))
      })
  }, [d.stateDistribution?.districts])

  const filteredDistrictRows = useMemo(() => {
    const query = stateSearch.trim().toLowerCase()
    return districtRows.filter((row) => {
      if (selectedStateFilter !== 'all' && !statesMatch(row.state, selectedStateFilter)) return false
      if (!query) return true
      return String(row.state).toLowerCase().includes(query) || String(row.district).toLowerCase().includes(query)
    })
  }, [districtRows, selectedStateFilter, stateSearch])

  const sourceWellsForStateViews = allWells.length > 0 ? allWells : recentWells

  const wellsInSelectedState = useMemo(() => {
    return sourceWellsForStateViews.filter((well) => {
      if (selectedStateFilter === 'all') return true
      return statesMatch(getWellStateName(well), selectedStateFilter)
    })
  }, [sourceWellsForStateViews, selectedStateFilter])

  const filteredWellSites = useMemo(() => {
    const query = stateSearch.trim().toLowerCase()
    return wellsInSelectedState.filter((well) => {
      if (!query) return true
      return String(getWellStateName(well)).toLowerCase().includes(query) ||
        String(getWellDistrictName(well)).toLowerCase().includes(query) ||
        String(well?.address || '').toLowerCase().includes(query)
    })
  }, [wellsInSelectedState, stateSearch])

  const wellSitesByDistrict = useMemo(() => {
    const districtMap = new Map()

    filteredWellSites.forEach((well) => {
      const state = getWellStateName(well)
      const district = getWellDistrictName(well)
      const key = `${state}__${district}`
      const status = getWellApprovalStatus(well)

      if (!districtMap.has(key)) {
        districtMap.set(key, {
          state,
          district,
          total: 0,
          approved: 0,
          pending: 0,
          rejected: 0,
          latestAt: null,
        })
      }

      const row = districtMap.get(key)
      row.total += 1
      row[status] += 1

      const createdAt = well?.createdAt ? new Date(well.createdAt) : null
      if (createdAt && !Number.isNaN(createdAt.getTime())) {
        if (!row.latestAt || createdAt > row.latestAt) row.latestAt = createdAt
      }
    })

    return Array.from(districtMap.values()).sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total
      if (b.approved !== a.approved) return b.approved - a.approved
      return String(a.district).localeCompare(String(b.district))
    })
  }, [filteredWellSites])

  const stateReportsSeries = useMemo(() => {
    const now = new Date()
    const buckets = []
    for (let idx = 5; idx >= 0; idx -= 1) {
      const date = new Date(now.getFullYear(), now.getMonth() - idx, 1)
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
      buckets.push({
        key,
        label: date.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
        posted: 0,
        completed: 0,
        ongoing: 0,
      })
    }

    const bucketMap = new Map(buckets.map((row) => [row.key, row]))

    wellsInSelectedState.forEach((well) => {
      const date = well?.createdAt ? new Date(well.createdAt) : null
      if (!date || Number.isNaN(date.getTime())) return

      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
      const bucket = bucketMap.get(key)
      if (!bucket) return

      const status = getWellApprovalStatus(well)
      bucket.posted += 1
      if (status === 'approved') bucket.completed += 1
      if (status === 'pending') bucket.ongoing += 1
    })

    return buckets
  }, [wellsInSelectedState])

  const stateSnapshotTabs = useMemo(() => {
    return [
      {
        id: 'national',
        label: 'NATIONAL',
        hint: 'Country level snapshot',
        icon: Home,
        badge: stateSummary.statesCovered,
      },
      {
        id: 'state-ut',
        label: 'STATE / UT',
        hint: 'State-wise performance',
        icon: MapPin,
        badge: filteredStateRows.length,
      },
      {
        id: 'well-sites',
        label: 'WELL SITES',
        hint: 'District distribution',
        icon: Building2,
        badge: wellSitesByDistrict.length,
      },
      {
        id: 'reports',
        label: 'REPORTS',
        hint: 'Last 6 months trend',
        icon: BarChart3,
        badge: stateReportsSeries.length,
      },
    ]
  }, [filteredStateRows.length, stateReportsSeries.length, stateSummary.statesCovered, wellSitesByDistrict.length])

  const wellSitesSummary = useMemo(() => {
    const totals = wellSitesByDistrict.reduce((acc, row) => {
      acc.total += row.total
      acc.approved += row.approved
      acc.pending += row.pending
      acc.rejected += row.rejected
      return acc
    }, { total: 0, approved: 0, pending: 0, rejected: 0 })

    return {
      districts: wellSitesByDistrict.length,
      ...totals,
      approvalRate: totals.total > 0 ? (totals.approved / totals.total) * 100 : 0,
    }
  }, [wellSitesByDistrict])

  const activeNationalState = selectedStateFilter === 'all' ? '' : getCanonicalDisplayStateName(selectedStateFilter)

  const nationalStateWells = useMemo(() => {
    if (!activeNationalState) return []
    return sourceWellsForStateViews
      .filter((well) => getWellStateName(well) === activeNationalState)
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
  }, [activeNationalState, sourceWellsForStateViews])

  const nationalStateWellStats = useMemo(() => {
    return nationalStateWells.reduce((acc, well) => {
      acc.total += 1
      const status = getWellApprovalStatus(well)
      acc[status] += 1
      if (getWellThumb(well)) acc.withImages += 1
      return acc
    }, {
      total: 0,
      approved: 0,
      pending: 0,
      rejected: 0,
      withImages: 0,
    })
  }, [nationalStateWells])

  const nationalStatePreviewWells = useMemo(() => {
    if (nationalStateWells.length === 0) return []

    const withImages = nationalStateWells.filter((well) => Boolean(getWellThumb(well)))
    const preview = withImages.slice(0, 4)
    if (preview.length >= 4) return preview

    const used = new Set(preview.map((well) => String(well?._id || '')))
    const fallback = nationalStateWells
      .filter((well) => !used.has(String(well?._id || '')))
      .slice(0, 4 - preview.length)

    return [...preview, ...fallback]
  }, [nationalStateWells])

  const pieData = [
    { name: 'Onboarded', value: onboardingByInstitution.onboarded },
    { name: 'Not onboarded', value: onboardingByInstitution.notOnboarded },
  ]

  return (
    <div className="space-y-6">
      {!hidePageHeader && <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="md:flex md:items-center md:justify-between"
      >
        <div>
          <h2 className="text-2xl font-bold text-gray-900">{pageTitle}</h2>
          <p className="mt-1 text-sm text-gray-500">{pageSubtitle}</p>
          {showTabSwitcher && (
          <div className="mt-3 inline-flex max-w-full flex-wrap rounded-lg border border-gray-200 p-1 bg-white gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`px-3 py-1.5 text-sm rounded-md transition-colors ${activeTab === 'dashboard' ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('collections')}
              className={`px-3 py-1.5 text-sm rounded-md transition-colors ${activeTab === 'collections' ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
            >
              Well Collections
            </button>
          </div>
          )}
        </div>
        <div className="flex gap-2 mt-4 md:mt-0">
          <Button variant="outline" onClick={loadDashboard} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          {showDashboardTab && (
            <Button
              variant="outline"
              onClick={() => {
                const rows = userActivityRows.slice(0, 500).map((item) => ({
                  name: item.name || '',
                  email: item.email || '',
                  role: item.role || '',
                  institutionId: item.institutionId || '',
                  isActive: item.isActive ? 'Yes' : 'No',
                  createdAt: formatDateTime(item.createdAt),
                  lastLogin: formatDateTime(item.lastLogin),
                }))
                downloadCsv(`admin-user-insights-${new Date().toISOString().slice(0, 10)}.csv`, rows)
              }}
            >
              <Download className="h-4 w-4 mr-2" />
              Export Users
            </Button>
          )}
          {showStateDistributionTab && (
            <Button
              variant="outline"
              onClick={() => {
                if (stateSnapshotView === 'well-sites') {
                  const rows = wellSitesByDistrict.map((row) => ({
                    state: row.state,
                    district: row.district,
                    total: row.total,
                    approved: row.approved,
                    pending: row.pending,
                    rejected: row.rejected,
                    latestSubmission: row.latestAt ? formatDateTime(row.latestAt) : 'N/A',
                  }))
                  downloadCsv(`well-sites-report-${new Date().toISOString().slice(0, 10)}.csv`, rows)
                  return
                }

                if (stateSnapshotView === 'reports') {
                  const rows = stateReportsSeries.map((row) => ({
                    month: row.label,
                    posted: row.posted,
                    completed: row.completed,
                    ongoing: row.ongoing,
                  }))
                  downloadCsv(`state-reports-${new Date().toISOString().slice(0, 10)}.csv`, rows)
                  return
                }

                const rows = filteredStateRows.map((row) => ({
                  state: row.state,
                  totalWells: row.totalWells,
                  approvedWells: row.approvedWells,
                  pendingWells: row.pendingWells,
                  rejectedWells: row.rejectedWells,
                  approvalRate: `${row.approvalRate.toFixed(1)}%`,
                  share: `${row.share.toFixed(1)}%`,
                }))
                downloadCsv(`state-wise-distribution-${new Date().toISOString().slice(0, 10)}.csv`, rows)
              }}
            >
              <Download className="h-4 w-4 mr-2" />
              {stateSnapshotView === 'well-sites' ? 'Export Well Sites' : stateSnapshotView === 'reports' ? 'Export Reports' : 'Export States'}
            </Button>
          )}
          {!collectionsOnly && <Link to="/admin/teachers">
            <Button><Users className="mr-2 h-4 w-4" />Manage Mentors</Button>
          </Link>}
        </div>
      </motion.div>}

      <AnimatePresence mode="wait">
        {loading && !dashboardData ? (
          <motion.div key="skeleton" className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[...Array(6)].map((_, i) => <SkeletonCard key={i} />)}
          </motion.div>
        ) : showDashboardTab ? (
          <motion.div key="cards" variants={containerVariants} initial="hidden" animate="show" className="space-y-5">
            <div className="grid auto-rows-fr grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {kpiPrimaryCards.map(renderKpiCard)}
            </div>
            <div className="grid auto-rows-fr grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {kpiSecondaryCards.map(renderKpiCard)}
            </div>
          </motion.div>
        ) : showStateDistributionTab ? (
          <motion.div key="state-distribution" variants={containerVariants} initial="hidden" animate="show" className="space-y-6">
            <motion.div variants={cardVariants}>
              <div className="mx-auto max-w-5xl rounded-2xl border border-slate-200 bg-gradient-to-r from-slate-50 via-white to-slate-50 p-2 shadow-sm">
                <div className="flex gap-2 overflow-x-auto">
                  {stateSnapshotTabs.map((tab) => {
                    const isActive = stateSnapshotView === tab.id
                    const TabIcon = tab.icon

                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setStateSnapshotView(tab.id)}
                        className={`group relative min-w-[170px] flex-1 rounded-xl border px-3 py-3 text-left transition-all ${isActive
                          ? 'border-primary-500 bg-white shadow-md ring-1 ring-primary-100'
                          : 'border-transparent bg-white/70 hover:border-slate-200 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`rounded-lg p-2 ${isActive ? 'bg-primary-100 text-primary-700' : 'bg-slate-100 text-slate-500 group-hover:bg-slate-200'}`}>
                            <TabIcon className="h-4 w-4" />
                          </span>
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${isActive ? 'bg-primary-50 text-primary-700' : 'bg-slate-100 text-slate-600'}`}>
                            {tab.badge}
                          </span>
                        </div>
                        <p className={`mt-2 text-sm font-semibold tracking-wide ${isActive ? 'text-slate-900' : 'text-slate-700'}`}>{tab.label}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">{tab.hint}</p>
                        {isActive && <span className="absolute inset-x-4 bottom-1 h-0.5 rounded-full bg-primary-600" />}
                      </button>
                    )
                  })}
                </div>
              </div>
            </motion.div>

            <motion.div variants={cardVariants}>
              <Card className="border-slate-200">
                <div className="p-6 space-y-6">
                  <div className="mx-auto grid max-w-3xl grid-cols-1 gap-3 md:grid-cols-2">
                    <div>
                      <label className="block text-left text-sm font-semibold text-slate-700 mb-1.5">Select State Name</label>
                      <select
                        value={selectedStateFilter}
                        onChange={(event) => setSelectedStateFilter(event.target.value)}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                      >
                        {stateOptions.map((option) => (
                          <option key={option.key} value={option.key}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-left text-sm font-semibold text-slate-700 mb-1.5">Quick Search</label>
                      <div className="relative">
                        <Search className="h-4 w-4 text-slate-400 absolute left-2 top-2.5" />
                        <input
                          type="text"
                          value={stateSearch}
                          onChange={(event) => setStateSearch(event.target.value)}
                          placeholder="Search state / district"
                          className="w-full pl-8 pr-3 py-2 text-sm border border-slate-300 rounded-md"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
                      <p className="text-center text-2xl tracking-wide text-slate-800">APPROVED WELLS</p>
                      <p className="mt-1 text-center text-4xl font-bold text-emerald-700">{stateSummary.approved.toLocaleString('en-IN')}</p>
                    </div>
                    <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
                      <p className="text-center text-2xl tracking-wide text-slate-800">PENDING REVIEW</p>
                      <p className="mt-1 text-center text-4xl font-bold text-amber-600">{stateSummary.pending.toLocaleString('en-IN')}</p>
                    </div>
                    <div className="rounded-2xl border border-rose-200 bg-white p-5 shadow-sm">
                      <p className="text-center text-2xl tracking-wide text-slate-800">REJECTED WELLS</p>
                      <p className="mt-1 text-center text-4xl font-bold text-rose-600">{stateSummary.rejected.toLocaleString('en-IN')}</p>
                    </div>
                    <div className="rounded-2xl border border-sky-200 bg-white p-5 shadow-sm">
                      <p className="text-center text-2xl tracking-wide text-slate-800">TOTAL WELLS</p>
                      <p className="mt-1 text-center text-4xl font-bold text-sky-700">{stateSummary.total.toLocaleString('en-IN')}</p>
                    </div>
                  </div>
                </div>
              </Card>
            </motion.div>

            {stateSnapshotView === 'national' && (
              <>
              <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <motion.div variants={cardVariants} className="xl:col-span-4">
                  <Card className="h-full">
                    <div className="p-4">
                      <h4 className="text-2xl font-semibold text-slate-800 mb-4">States / UTs</h4>
                      <div className="max-h-[520px] overflow-auto rounded-lg border border-slate-200">
                        <table className="w-full text-sm">
                          <thead className="sticky top-0 bg-primary-700 text-white">
                            <tr>
                              <th className="px-3 py-2 text-left">State / UT</th>
                              <th className="px-2 py-2 text-right">Approved</th>
                              <th className="px-2 py-2 text-right">Pending</th>
                              <th className="px-2 py-2 text-right">Rejected</th>
                              <th className="px-2 py-2 text-right">Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {stateRankRows.map((row) => (
                              <tr
                                key={row.stateKey || row.state}
                                className={`border-t border-slate-100 hover:bg-slate-50 cursor-pointer ${selectedStateFilter === row.stateKey ? 'bg-blue-50/50' : ''}`}
                                onClick={() => setSelectedStateFilter(row.stateKey || 'all')}
                                title="Click to view selected state wells"
                              >
                                <td className="px-3 py-2">{row.state}</td>
                                <td className="px-2 py-2 text-right text-emerald-700">{row.approvedWells}</td>
                                <td className="px-2 py-2 text-right text-amber-700">{row.pendingWells}</td>
                                <td className="px-2 py-2 text-right text-rose-700">{row.rejectedWells || 0}</td>
                                <td className="px-2 py-2 text-right text-sky-700">{row.totalWells}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </Card>
                </motion.div>

                <motion.div variants={cardVariants} className="xl:col-span-4">
                  <div className="mx-auto w-full max-w-md">
                    <IndiaDistributionMap
                      stateRows={stateRankRows}
                      selectedStateFilter={selectedStateFilter}
                      heightClass="h-[540px]"
                      onStateSelect={(stateName) => setSelectedStateFilter(canonicalizeState(stateName) || stateName)}
                    />
                  </div>
                </motion.div>

                <motion.div variants={cardVariants} className="xl:col-span-4">
                  <Card className="h-full">
                    <div className="p-4">
                      <h4 className="text-2xl font-semibold text-slate-800 mb-4">National Insights</h4>
                      <div className="mb-4 grid grid-cols-2 gap-3">
                        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                          <p className="text-[11px] uppercase tracking-wide text-slate-500">States Covered</p>
                          <p className="mt-1 text-lg font-semibold text-slate-800">{stateSummary.statesCovered}</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                          <p className="text-[11px] uppercase tracking-wide text-slate-500">Approval Rate</p>
                          <p className="mt-1 text-lg font-semibold text-emerald-700">{stateSummary.weightedApprovalRate.toFixed(1)}%</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 col-span-2">
                          <p className="text-[11px] uppercase tracking-wide text-slate-500">Top State by Approved Wells</p>
                          {stateSummary.topState ? (
                            <p className="mt-1 text-sm font-semibold text-slate-800">
                              {stateSummary.topState.state}
                              <span className="ml-2 text-xs font-medium text-slate-600">
                                ({stateSummary.topState.approvedWells} approved / {stateSummary.topState.totalWells} total)
                              </span>
                            </p>
                          ) : (
                            <p className="mt-1 text-sm text-slate-500">No state data available.</p>
                          )}
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 col-span-2">
                          <p className="text-[11px] uppercase tracking-wide text-slate-500">Top 3 States Contribution</p>
                          <p className="mt-1 text-sm font-semibold text-sky-700">{stateSummary.top3Share.toFixed(1)}% of total wells</p>
                        </div>
                      </div>
                      <div className="max-h-[520px] overflow-auto rounded-lg border border-slate-200">
                        <table className="w-full text-sm">
                          <thead className="sticky top-0 bg-primary-700 text-white">
                            <tr>
                              <th className="px-3 py-2 text-left">State / UT</th>
                              <th className="px-2 py-2 text-right">Approval %</th>
                              <th className="px-2 py-2 text-right">Approved</th>
                              <th className="px-2 py-2 text-right">Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {stateEfficiencyRows.map((row) => (
                              <tr key={`eff-${row.state}`} className="border-t border-slate-100 hover:bg-slate-50">
                                <td className="px-3 py-2 font-medium text-slate-800">{row.state}</td>
                                <td className="px-2 py-2 text-right text-emerald-700">{row.approvalRate.toFixed(1)}%</td>
                                <td className="px-2 py-2 text-right text-emerald-700">{row.approvedWells}</td>
                                <td className="px-2 py-2 text-right text-sky-700">{row.totalWells}</td>
                              </tr>
                            ))}
                            {stateEfficiencyRows.length === 0 && (
                              <tr>
                                <td colSpan={4} className="px-3 py-8 text-center text-slate-500">No state rows for selected filters.</td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </Card>
                </motion.div>
              </motion.div>

              <motion.div variants={cardVariants}>
                <Card className="border-slate-200 shadow-lg">
                  <div className="p-6">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center">
                            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                            </svg>
                          </div>
                          <div>
                            <h4 className="text-xl font-bold text-slate-800">
                              {activeNationalState ? `${activeNationalState} - Wells Overview` : 'Selected State Wells'}
                            </h4>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {activeNationalState
                                ? `Total: ${nationalStateWellStats.total} | Pending: ${nationalStateWellStats.pending} | Approved: ${nationalStateWellStats.approved}`
                                : 'Select a state from map, table, or dropdown to view detailed well information'}
                            </p>
                          </div>
                        </div>
                      </div>
                      {activeNationalState && (
                        <Button 
                          variant="outline" 
                          onClick={() => setStateWellsModalOpen(true)}
                          className="bg-gradient-to-r from-blue-50 to-blue-100 border-blue-200 hover:from-blue-100 hover:to-blue-200 text-blue-700 font-semibold"
                        >
                          <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                          </svg>
                          View All Wells
                        </Button>
                      )}
                    </div>

                    {activeNationalState ? (
                      <>
                        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">
                          <div className="group relative overflow-hidden rounded-xl border-2 border-sky-200 bg-gradient-to-br from-sky-50 to-sky-100 px-4 py-3 transition-all hover:shadow-lg hover:-translate-y-1">
                            <div className="absolute top-0 right-0 w-20 h-20 bg-sky-200 rounded-full -mr-10 -mt-10 opacity-20"></div>
                            <p className="text-xs font-semibold text-sky-700 uppercase tracking-wide">Submitted</p>
                            <p className="text-2xl font-bold text-sky-800 mt-1">{nationalStateWellStats.total}</p>
                            <div className="mt-1 h-1 w-12 bg-sky-400 rounded-full"></div>
                          </div>
                          <div className="group relative overflow-hidden rounded-xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 to-emerald-100 px-4 py-3 transition-all hover:shadow-lg hover:-translate-y-1">
                            <div className="absolute top-0 right-0 w-20 h-20 bg-emerald-200 rounded-full -mr-10 -mt-10 opacity-20"></div>
                            <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">Approved</p>
                            <p className="text-2xl font-bold text-emerald-800 mt-1">{nationalStateWellStats.approved}</p>
                            <div className="mt-1 h-1 w-12 bg-emerald-400 rounded-full"></div>
                          </div>
                          <div className="group relative overflow-hidden rounded-xl border-2 border-amber-200 bg-gradient-to-br from-amber-50 to-amber-100 px-4 py-3 transition-all hover:shadow-lg hover:-translate-y-1">
                            <div className="absolute top-0 right-0 w-20 h-20 bg-amber-200 rounded-full -mr-10 -mt-10 opacity-20"></div>
                            <p className="text-xs font-semibold text-amber-700 uppercase tracking-wide">Pending</p>
                            <p className="text-2xl font-bold text-amber-800 mt-1">{nationalStateWellStats.pending}</p>
                            <div className="mt-1 h-1 w-12 bg-amber-400 rounded-full"></div>
                          </div>
                          <div className="group relative overflow-hidden rounded-xl border-2 border-rose-200 bg-gradient-to-br from-rose-50 to-rose-100 px-4 py-3 transition-all hover:shadow-lg hover:-translate-y-1">
                            <div className="absolute top-0 right-0 w-20 h-20 bg-rose-200 rounded-full -mr-10 -mt-10 opacity-20"></div>
                            <p className="text-xs font-semibold text-rose-700 uppercase tracking-wide">Rejected</p>
                            <p className="text-2xl font-bold text-rose-800 mt-1">{nationalStateWellStats.rejected}</p>
                            <div className="mt-1 h-1 w-12 bg-rose-400 rounded-full"></div>
                          </div>
                          <div className="group relative overflow-hidden rounded-xl border-2 border-violet-200 bg-gradient-to-br from-violet-50 to-violet-100 px-4 py-3 transition-all hover:shadow-lg hover:-translate-y-1">
                            <div className="absolute top-0 right-0 w-20 h-20 bg-violet-200 rounded-full -mr-10 -mt-10 opacity-20"></div>
                            <p className="text-xs font-semibold text-violet-700 uppercase tracking-wide">With Images</p>
                            <p className="text-2xl font-bold text-violet-800 mt-1">{nationalStateWellStats.withImages}</p>
                            <div className="mt-1 h-1 w-12 bg-violet-400 rounded-full"></div>
                          </div>
                        </div>

                        <div className="mt-6">
                          <div className="flex items-center justify-between mb-4">
                            <h5 className="text-sm font-semibold text-slate-700">Recent Wells Preview</h5>
                            <span className="text-xs text-slate-500">{nationalStatePreviewWells.length} wells shown</span>
                          </div>
                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                            {nationalStatePreviewWells.map((well, index) => {
                              const imageUrl = getWellThumb(well)
                              const status = getWellApprovalStatus(well)
                              return (
                                <div key={`${well?._id || 'preview'}-${index}`} className="group overflow-hidden rounded-xl border-2 border-slate-200 bg-white transition-all hover:shadow-xl hover:-translate-y-1 hover:border-blue-300">
                                  <div className="relative h-40 bg-gradient-to-br from-slate-100 to-slate-200">
                                    {imageUrl ? (
                                      <img src={encodeURI(imageUrl)} alt="Well preview" className="h-full w-full object-cover" loading="lazy" />
                                    ) : (
                                      <div className="h-full w-full flex flex-col items-center justify-center text-slate-400">
                                        <svg className="w-12 h-12 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                        </svg>
                                        <span className="text-xs">No image</span>
                                      </div>
                                    )}
                                    <div className="absolute top-2 right-2">
                                      <span className={`rounded-full px-3 py-1 text-xs font-bold shadow-lg ${status === 'approved' ? 'bg-emerald-500 text-white' : status === 'rejected' ? 'bg-rose-500 text-white' : 'bg-amber-500 text-white'}`}>
                                        {status}
                                      </span>
                                    </div>
                                  </div>
                                  <div className="p-3 bg-gradient-to-b from-white to-slate-50">
                                    <div className="flex items-start justify-between gap-2">
                                      <p className="text-sm font-bold text-slate-800 truncate flex-1">{well?.wellName || well?.wellId || well?._id || `Well ${index + 1}`}</p>
                                    </div>
                                    <p className="mt-1.5 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                                      {well?.address || `${getWellDistrictName(well)}, ${getWellStateName(well)}`}
                                    </p>
                                    <div className="mt-2 space-y-1.5 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2">
                                      <div className="flex items-center gap-2 text-xs text-slate-600">
                                        <GraduationCap className="h-3.5 w-3.5 flex-shrink-0 text-teal-600" />
                                        <span className="truncate">
                                          <span className="font-semibold text-slate-700">Student:</span>{' '}
                                          {getWellStudentName(well)}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-2 text-xs text-slate-600">
                                        <UserCheck className="h-3.5 w-3.5 flex-shrink-0 text-blue-600" />
                                        <span className="truncate">
                                          <span className="font-semibold text-slate-700">Mentor:</span>{' '}
                                          {getWellMentorName(well)}
                                        </span>
                                      </div>
                                    </div>
                                    <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                      </svg>
                                      <span className="truncate">{getWellDistrictName(well)}</span>
                                    </div>
                                  </div>
                                </div>
                              )
                            })}
                            {nationalStatePreviewWells.length === 0 && (
                              <div className="sm:col-span-2 xl:col-span-4 rounded-xl border-2 border-dashed border-slate-300 bg-gradient-to-br from-slate-50 to-slate-100 p-8 text-center">
                                <svg className="w-16 h-16 mx-auto text-slate-300 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
                                </svg>
                                <p className="text-sm font-semibold text-slate-600">No wells found</p>
                                <p className="text-xs text-slate-500 mt-1">No wells have been submitted for this state yet</p>
                              </div>
                            )}
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="mt-6 rounded-xl border-2 border-dashed border-slate-300 bg-gradient-to-br from-slate-50 to-slate-100 p-10 text-center">
                        <svg className="w-20 h-20 mx-auto text-slate-300 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                        </svg>
                        <p className="text-base font-semibold text-slate-700 mb-2">Select a State to View Wells</p>
                        <p className="text-sm text-slate-500 max-w-md mx-auto">
                          Click on a state in the map, select from the table below, or use the dropdown menu to view detailed well information and statistics
                        </p>
                      </div>
                    )}
                  </div>
                </Card>
              </motion.div>
              </>
            )}

            {stateSnapshotView === 'state-ut' && (
              <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <motion.div variants={cardVariants}>
                  <Card>
                    <div className="p-6">
                      <div className="mb-4 flex items-center justify-between gap-3">
                        <div>
                          <h4 className="text-xl font-semibold text-slate-800">State / UT Breakdown</h4>
                          <p className="text-xs text-slate-500 mt-1">Top states ranked by approvals with share and approval efficiency.</p>
                        </div>
                        <span className="rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-700">
                          Showing {Math.min(12, stateRankRows.length)}
                        </span>
                      </div>
                      <div className="space-y-3 max-h-[520px] overflow-auto pr-1">
                        {stateRankRows.slice(0, 12).map((row) => {
                          const approvalRate = row.totalWells > 0 ? (row.approvedWells / row.totalWells) * 100 : 0

                          return (
                            <div key={`state-ut-${row.state}`} className="rounded-xl border border-slate-200 bg-gradient-to-r from-white to-slate-50 p-4 shadow-sm transition-all hover:shadow-md hover:-translate-y-0.5">
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-slate-800 px-2 text-[11px] font-bold text-white">
                                      #{row.rank}
                                    </span>
                                    <p className="font-semibold text-slate-800 truncate">{row.state}</p>
                                  </div>
                                  <p className="mt-1 text-[11px] text-slate-500">Share of all wells: {row.share.toFixed(1)}%</p>
                                </div>
                                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                                  {approvalRate.toFixed(1)}% approved
                                </span>
                              </div>

                              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
                                <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, approvalRate)}%` }} />
                              </div>

                              <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                                <span className="rounded-md border border-emerald-100 bg-emerald-50 px-2 py-1 text-emerald-700">Approved: {row.approvedWells}</span>
                                <span className="rounded-md border border-amber-100 bg-amber-50 px-2 py-1 text-amber-700">Pending: {row.pendingWells}</span>
                                <span className="rounded-md border border-sky-100 bg-sky-50 px-2 py-1 text-sky-700">Total: {row.totalWells}</span>
                              </div>
                            </div>
                          )
                        })}
                        {stateRankRows.length === 0 && (
                          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
                            No state rows for selected filters.
                          </div>
                        )}
                      </div>
                    </div>
                  </Card>
                </motion.div>
                <motion.div variants={cardVariants}>
                  <Card>
                    <div className="p-6">
                      <h4 className="text-xl font-semibold text-slate-800 mb-4">Selected State Trend (Last 6 Months)</h4>
                      <div className="h-80">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={stateReportsSeries}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="label" />
                            <YAxis />
                            <Tooltip />
                            <Legend />
                            <Line type="monotone" dataKey="posted" stroke="#2563eb" strokeWidth={2} name="Total Wells" />
                            <Line type="monotone" dataKey="completed" stroke="#16a34a" strokeWidth={2} name="Approved Wells" />
                            <Line type="monotone" dataKey="ongoing" stroke="#f59e0b" strokeWidth={2} name="Pending Review" />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </Card>
                </motion.div>
              </motion.div>
            )}

            {stateSnapshotView === 'well-sites' && (
              <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <motion.div variants={cardVariants}>
                  <Card>
                    <div className="p-6">
                      <div className="mb-4 flex items-center justify-between gap-3">
                        <div>
                          <h4 className="text-xl font-semibold text-slate-800">Well Sites by District</h4>
                          <p className="mt-1 text-xs text-slate-500">District-level footprint and current review status.</p>
                        </div>
                        <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">
                          {wellSitesSummary.districts} districts
                        </span>
                      </div>

                      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                          <p className="text-[11px] text-slate-500">Total Sites</p>
                          <p className="text-sm font-semibold text-slate-800">{wellSitesSummary.total}</p>
                        </div>
                        <div className="rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-2">
                          <p className="text-[11px] text-emerald-600">Approved</p>
                          <p className="text-sm font-semibold text-emerald-700">{wellSitesSummary.approved}</p>
                        </div>
                        <div className="rounded-lg border border-amber-100 bg-amber-50 px-3 py-2">
                          <p className="text-[11px] text-amber-600">Pending</p>
                          <p className="text-sm font-semibold text-amber-700">{wellSitesSummary.pending}</p>
                        </div>
                        <div className="rounded-lg border border-rose-100 bg-rose-50 px-3 py-2">
                          <p className="text-[11px] text-rose-600">Approval Rate</p>
                          <p className="text-sm font-semibold text-rose-700">{wellSitesSummary.approvalRate.toFixed(1)}%</p>
                        </div>
                      </div>

                      <div className="max-h-[520px] overflow-auto rounded-lg border border-slate-200">
                        <table className="w-full text-sm">
                          <thead className="sticky top-0 bg-slate-900 text-slate-100">
                            <tr>
                              <th className="px-2 py-2 text-left w-10">#</th>
                              <th className="px-3 py-2 text-left">District</th>
                              <th className="px-2 py-2 text-right">Total</th>
                              <th className="px-2 py-2 text-right">Approved</th>
                              <th className="px-2 py-2 text-right">Pending</th>
                              <th className="px-2 py-2 text-right">Rejected</th>
                            </tr>
                          </thead>
                          <tbody>
                            {wellSitesByDistrict.map((row, index) => (
                              <tr key={`ws-${row.state}-${row.district}`} className="border-t border-slate-100 odd:bg-white even:bg-slate-50/60 hover:bg-sky-50/70">
                                <td className="px-2 py-2 text-center text-[11px] font-semibold text-slate-500">{index + 1}</td>
                                <td className="px-3 py-2">
                                  <p className="font-medium text-slate-800">{row.district}</p>
                                  <p className="text-[11px] text-slate-500">{row.state}</p>
                                </td>
                                <td className="px-2 py-2 text-right text-slate-700">{row.total}</td>
                                <td className="px-2 py-2 text-right text-emerald-700">{row.approved}</td>
                                <td className="px-2 py-2 text-right text-amber-700">{row.pending}</td>
                                <td className="px-2 py-2 text-right text-rose-700">{row.rejected}</td>
                              </tr>
                            ))}
                            {wellSitesByDistrict.length === 0 && (
                              <tr>
                                <td colSpan={6} className="px-3 py-8 text-center text-slate-500">No well sites found for selected filters.</td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </Card>
                </motion.div>
                <motion.div variants={cardVariants}>
                  <Card>
                    <div className="p-6">
                      <h4 className="text-xl font-semibold text-slate-800 mb-4">Recent Well Submissions</h4>
                      <div className="space-y-2 max-h-[520px] overflow-auto">
                        {filteredWellSites.slice(0, 120).map((well, idx) => (
                          <div key={`${well._id || 'well'}-${idx}`} className="rounded-lg border border-slate-200 p-3">
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-medium text-slate-800 truncate">{well.address || `${getWellDistrictName(well)}, ${getWellStateName(well)}`}</p>
                              <span className={`text-xs px-2 py-0.5 rounded-full ${getWellApprovalStatus(well) === 'approved' ? 'bg-emerald-100 text-emerald-700' : getWellApprovalStatus(well) === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'}`}>
                                {getWellApprovalStatus(well)}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-1">{getWellDistrictName(well)}, {getWellStateName(well)}</p>
                            <p className="text-[11px] text-slate-500 mt-1">{formatDateTime(well.createdAt)}</p>
                          </div>
                        ))}
                        {filteredWellSites.length === 0 && (
                          <p className="text-sm text-slate-500">No wells found for selected filters.</p>
                        )}
                      </div>
                    </div>
                  </Card>
                </motion.div>
              </motion.div>
            )}

            {stateSnapshotView === 'reports' && (
              <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 xl:grid-cols-5 gap-6">
                <motion.div variants={cardVariants} className="xl:col-span-3">
                  <Card>
                    <div className="p-6">
                      <h4 className="text-xl font-semibold text-slate-800 mb-4">Monthly Performance Report</h4>
                      <div className="h-80">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={stateReportsSeries}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="label" />
                            <YAxis />
                            <Tooltip />
                            <Legend />
                            <Area type="monotone" dataKey="posted" stroke="#2563eb" fill="#93c5fd" name="Total Wells" />
                            <Area type="monotone" dataKey="completed" stroke="#16a34a" fill="#86efac" name="Approved Wells" />
                            <Area type="monotone" dataKey="ongoing" stroke="#f59e0b" fill="#fde68a" name="Pending Review" />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </Card>
                </motion.div>
                <motion.div variants={cardVariants} className="xl:col-span-2">
                  <Card>
                    <div className="p-6">
                      <h4 className="text-xl font-semibold text-slate-800 mb-4">Report Summary</h4>
                      <div className="space-y-2">
                        {stateReportsSeries.map((row) => (
                          <div key={`rep-${row.key}`} className="rounded-lg border border-slate-200 p-3 text-sm">
                            <div className="flex items-center justify-between">
                              <p className="font-semibold text-slate-800">{row.label}</p>
                              <p className="text-xs text-slate-500">Total {row.posted}</p>
                            </div>
                            <p className="text-xs text-emerald-700 mt-1">Approved {row.completed} | Pending {row.ongoing}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </Card>
                </motion.div>
              </motion.div>
            )}

            <motion.div variants={cardVariants} className="text-xs text-slate-600 space-y-1">
              <p>* Performance ranking is ordered by approved, then pending, then total wells.</p>
              <p>* In case of tie, states are sorted alphabetically.</p>
            </motion.div>

            <AnimatePresence>
              {stateWellsModalOpen && activeNationalState && (
                <motion.div
                  className="fixed inset-0 z-50 bg-black/45 p-4 md:p-8"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  <motion.div
                    className="mx-auto h-full max-w-6xl overflow-hidden rounded-2xl bg-white shadow-2xl"
                    initial={{ y: 24, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: 24, opacity: 0 }}
                  >
                    <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                      <div>
                        <h4 className="text-xl font-semibold text-slate-900">{activeNationalState} - All Wells Details</h4>
                        <p className="text-xs text-slate-500">Student info hidden. Showing well-level and geo-tag details from DB.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStateWellsModalOpen(false)}
                        className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Close
                      </button>
                    </div>

                    <div className="h-[calc(100%-72px)] overflow-auto p-5 space-y-4">
                      {nationalStateWells.map((well, index) => {
                        const imageList = Array.isArray(well?.images)
                          ? well.images.map((img) => resolveWellImageUrl(img)).filter(Boolean)
                          : []
                        const coords = parseWellCoordinates(well)
                        const depthValue = Number(well?.wellDepth ?? well?.depth)
                        const waterLevelValue = Number(well?.waterLevel)

                        const detailFields = [
                          well?.address ? { label: 'Address', value: well.address } : null,
                          getWellDistrictName(well) !== 'Unknown' ? { label: 'District', value: getWellDistrictName(well) } : null,
                          getWellStateName(well) !== 'Unknown' ? { label: 'State', value: getWellStateName(well) } : null,
                          coords ? { label: 'Geo Tag', value: `${coords[0].toFixed(6)}, ${coords[1].toFixed(6)}` } : null,
                          (well?.wellType || well?.type) ? { label: 'Well Type', value: well?.wellType || well?.type } : null,
                          Number.isFinite(depthValue) ? { label: 'Depth', value: `${depthValue.toFixed(1)} m` } : null,
                          Number.isFinite(waterLevelValue) ? { label: 'Water Level', value: `${waterLevelValue.toFixed(1)} m` } : null,
                          well?.createdAt ? { label: 'Submitted', value: formatDateTime(well.createdAt) } : null,
                        ].filter(Boolean)

                        return (
                          <div key={`${well?._id || 'state-well'}-${index}`} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-sm font-semibold text-slate-800">{well?.wellId || well?._id || `Well ${index + 1}`}</p>
                              <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${getWellApprovalStatus(well) === 'approved' ? 'bg-emerald-100 text-emerald-700' : getWellApprovalStatus(well) === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'}`}>
                                {getWellApprovalStatus(well)}
                              </span>
                            </div>

                            <div className="mt-3 grid grid-cols-1 gap-2 text-xs md:grid-cols-2 xl:grid-cols-4">
                              {detailFields.map((field, fieldIndex) => (
                                <div key={`${well?._id || index}-field-${fieldIndex}`} className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5">
                                  <span className="text-slate-500">{field.label}:</span>{' '}
                                  <span className="font-medium text-slate-700">{field.value}</span>
                                </div>
                              ))}
                            </div>

                            {imageList.length > 0 && (
                              <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
                                {imageList.slice(0, 4).map((img, imgIndex) => (
                                  <a key={`${well?._id || index}-img-${imgIndex}`} href={img} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md border border-slate-200 bg-slate-100">
                                    <img
                                      src={encodeURI(img)}
                                      alt={`Well ${index + 1} image ${imgIndex + 1}`}
                                      className="h-44 w-full object-contain bg-slate-50"
                                      loading="lazy"
                                      onError={(event) => {
                                        event.currentTarget.style.display = 'none'
                                      }}
                                    />
                                  </a>
                                ))}
                              </div>
                            )}
                          </div>
                        )
                      })}

                      {nationalStateWells.length === 0 && (
                        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
                          No wells available for this state.
                        </div>
                      )}
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        ) : (
          <motion.div key="collections" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
            <WellMapCard
              title="India Well Collection Map"
              wells={mapWells}
              height="clamp(620px, 82vh, 900px)"
            />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {kpiModalType && (() => {
          const meta = getKpiModalMeta(kpiModalType)
          const headers = meta.rows.length > 0 ? Object.keys(meta.rows[0]) : []
          const modalPageSize = 60
          const modalTotalPages = Math.max(1, Math.ceil(meta.rows.length / modalPageSize))
          const safeModalPage = Math.min(Math.max(kpiModalPage, 1), modalTotalPages)
          const modalStartIndex = (safeModalPage - 1) * modalPageSize
          const visibleModalRows = meta.rows.slice(modalStartIndex, modalStartIndex + modalPageSize)
          const renderModalCell = (header, value) => {
            const text = value === undefined || value === null || value === '' ? 'N/A' : value
            const lower = String(text).toLowerCase()
            const headerLower = String(header).toLowerCase()

            if (headerLower === 'status') {
              const isActive = lower === 'active' || lower === 'approved'
              const isPending = lower === 'pending'
              const pillClass = isActive
                ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                : isPending
                  ? 'bg-amber-50 text-amber-700 ring-amber-200'
                  : 'bg-slate-100 text-slate-600 ring-slate-200'
              return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${pillClass}`}>{text}</span>
            }

            if (headerLower === 'role') {
              const pillClass = lower === 'student'
                ? 'bg-blue-50 text-blue-700 ring-blue-200'
                : lower === 'mentor'
                  ? 'bg-violet-50 text-violet-700 ring-violet-200'
                  : 'bg-slate-100 text-slate-700 ring-slate-200'
              return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold capitalize ring-1 ${pillClass}`}>{text}</span>
            }

            if (headerLower.includes('mentor') && lower === 'not assigned') {
              return <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500 ring-1 ring-slate-200">Not assigned</span>
            }

            return <span className="text-slate-700">{text}</span>
          }

          return (
            <motion.div
              className="fixed inset-0 z-50 bg-slate-950/45 p-3 backdrop-blur-sm md:p-8"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <motion.div
                className="mx-auto flex h-full max-w-7xl flex-col overflow-hidden rounded-[28px] border border-white/40 bg-white shadow-[0_28px_90px_rgba(15,23,42,0.32)]"
                initial={{ y: 28, opacity: 0, scale: 0.98 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                exit={{ y: 28, opacity: 0, scale: 0.98 }}
                transition={{ type: 'spring', stiffness: 260, damping: 28 }}
              >
                <div className="relative overflow-hidden bg-gradient-to-r from-blue-700 via-blue-600 to-cyan-500 px-5 py-5 text-white sm:px-7">
                  <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_20%_20%,white,transparent_28%),radial-gradient(circle_at_80%_0%,white,transparent_24%)]" />
                  <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-blue-50 ring-1 ring-white/25">
                        Admin list view
                        <span className="h-1 w-1 rounded-full bg-blue-100" />
                        {meta.rows.length} records
                      </div>
                      <h4 className="mt-3 text-2xl font-bold tracking-tight text-white">{meta.title}</h4>
                      <p className="mt-1 max-w-3xl text-sm text-blue-50/90">{meta.description}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={downloadKpiExcel}
                        disabled={meta.rows.length === 0}
                        className="border-white/30 bg-white/95 text-blue-700 shadow-sm hover:bg-white disabled:opacity-60"
                      >
                        <Download className="mr-2 h-4 w-4" />
                        Download Excel
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setKpiModalType(null)}
                        className="border-white/25 bg-white/10 text-white hover:bg-white/20"
                      >
                        <X className="mr-2 h-4 w-4" />
                        Close
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="flex-1 overflow-auto bg-slate-50/90 p-4 sm:p-6">
                  {meta.loading ? (
                    <div className="rounded-3xl border border-blue-100 bg-white p-12 text-center shadow-sm">
                      <RefreshCw className="mx-auto h-8 w-8 animate-spin text-blue-600" />
                      <p className="mt-4 text-sm font-semibold text-slate-700">Loading registered student details...</p>
                    </div>
                  ) : meta.rows.length === 0 ? (
                    <div className="rounded-3xl border border-dashed border-blue-200 bg-white p-10 text-center shadow-sm">
                      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-500">
                        <Users className="h-7 w-7" />
                      </div>
                      <p className="mt-4 text-base font-semibold text-slate-900">No records found</p>
                      <p className="mt-1 text-sm text-slate-500">Refresh the dashboard or check whether data exists for this metric.</p>
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm ring-1 ring-slate-100">
                      <div className="border-b border-slate-100 bg-white px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
                          <span className="rounded-full bg-blue-50 px-3 py-1 text-blue-700">Showing {meta.rows.length === 0 ? 0 : modalStartIndex + 1}-{Math.min(modalStartIndex + modalPageSize, meta.rows.length)} of {meta.rows.length}</span>
                          <span className="rounded-full bg-slate-100 px-3 py-1">60 per page</span>
                          <span className="rounded-full bg-slate-100 px-3 py-1">{headers.length} columns</span>
                          <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">Live DB data</span>
                        </div>
                      </div>
                      <div className="overflow-auto">
                        <table className="min-w-[1120px] w-full border-separate border-spacing-0 text-sm">
                          <thead className="sticky top-0 z-10 bg-white/95 backdrop-blur">
                            <tr>
                              <th className="border-b border-slate-200 px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">#</th>
                              {headers.map((header) => (
                                <th key={header} className="border-b border-slate-200 px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
                                  {header}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {visibleModalRows.map((row, index) => (
                              <tr key={`${meta.fileName}-${modalStartIndex + index}`} className="group transition-colors hover:bg-blue-50/60">
                                <td className="border-b border-slate-100 px-4 py-4 align-top text-xs font-bold text-slate-400">{modalStartIndex + index + 1}</td>
                                {headers.map((header) => (
                                  <td key={`${meta.fileName}-${index}-${header}`} className="max-w-[280px] border-b border-slate-100 px-4 py-4 align-top leading-6 text-slate-700">
                                    {renderModalCell(header, row[header])}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-white px-4 py-3 text-sm text-slate-600">
                        <span>Page {safeModalPage} of {modalTotalPages}</span>
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setKpiModalPage((page) => Math.max(1, page - 1))}
                            disabled={safeModalPage <= 1}
                            className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            Prev
                          </button>
                          <button
                            type="button"
                            onClick={() => setKpiModalPage((page) => Math.min(modalTotalPages, page + 1))}
                            disabled={safeModalPage >= modalTotalPages}
                            className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            Next
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )
        })()}
      </AnimatePresence>

      <AnimatePresence>
        {workingMentorsModalOpen && (() => {
          const modalPageSize = 60
          const modalTotalPages = Math.max(1, Math.ceil(filteredWorkingMentorRows.length / modalPageSize))
          const safeModalPage = Math.min(Math.max(workingMentorsModalPage, 1), modalTotalPages)
          const modalStartIndex = (safeModalPage - 1) * modalPageSize
          const visibleRows = filteredWorkingMentorRows.slice(modalStartIndex, modalStartIndex + modalPageSize)
          const totalAssignedStudents = filteredWorkingMentorRows.reduce(
            (total, mentor) => total + (mentor.activeAssignedStudents || 0),
            0
          )
          const totalApprovedWells = filteredWorkingMentorRows.reduce(
            (total, mentor) => total + (Number(mentor.approvedWellsCount) || 0),
            0
          )
          const unknownStateCount = workingMentorRows.filter((mentor) => !String(mentor.state || '').trim()).length
          const selectedStateLabel = workingMentorsStateFilter === 'all'
            ? 'All States'
            : workingMentorsStateFilter === 'unknown'
              ? 'Unknown State'
              : (workingMentorStateOptions.find((option) => option.key === workingMentorsStateFilter)?.label || workingMentorsStateFilter)

          return (
            <motion.div
              className="fixed inset-0 z-50 bg-slate-950/45 p-3 backdrop-blur-sm md:p-8"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <motion.div
                className="mx-auto flex h-full max-w-7xl flex-col overflow-hidden rounded-[28px] border border-white/40 bg-white shadow-[0_28px_90px_rgba(15,23,42,0.32)]"
                initial={{ y: 28, opacity: 0, scale: 0.98 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                exit={{ y: 28, opacity: 0, scale: 0.98 }}
                transition={{ type: 'spring', stiffness: 260, damping: 28 }}
              >
                <div className="relative overflow-hidden bg-gradient-to-r from-cyan-700 via-cyan-600 to-teal-500 px-5 py-5 text-white sm:px-7">
                  <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_20%_20%,white,transparent_28%),radial-gradient(circle_at_80%_0%,white,transparent_24%)]" />
                  <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-cyan-50 ring-1 ring-white/25">
                        Working mentors
                        <span className="h-1 w-1 rounded-full bg-cyan-100" />
                        {filteredWorkingMentorRows.length} mentors
                        {workingMentorsStateFilter !== 'all' ? ` ? ${selectedStateLabel}` : ''}
                      </div>
                      <h4 className="mt-3 text-2xl font-bold tracking-tight text-white">Working Mentors</h4>
                      <p className="mt-1 max-w-3xl text-sm text-cyan-50/90">
                        Mentors with at least one assigned student. Review active assignments, approved wells, and open each mentor&apos;s student list.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={downloadWorkingMentorsExcel}
                        disabled={filteredWorkingMentorRows.length === 0}
                        className="border-white/30 bg-white/95 text-cyan-700 shadow-sm hover:bg-white disabled:opacity-60"
                      >
                        <Download className="mr-2 h-4 w-4" />
                        Download Excel
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setWorkingMentorsModalOpen(false)}
                        className="border-white/25 bg-white/10 text-white hover:bg-white/20"
                      >
                        <X className="mr-2 h-4 w-4" />
                        Close
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 border-b border-slate-100 bg-slate-50/90 px-4 py-4 sm:grid-cols-3 sm:px-6">
                  <div className="rounded-2xl border border-cyan-100 bg-white px-4 py-3 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Working Mentors</p>
                    <p className="mt-1 text-2xl font-black text-slate-950">{filteredWorkingMentorRows.length.toLocaleString('en-IN')}</p>
                    {workingMentorsStateFilter !== 'all' ? (
                      <p className="mt-1 text-xs text-slate-500">{workingMentorRows.length.toLocaleString('en-IN')} total nationwide</p>
                    ) : null}
                  </div>
                  <div className="rounded-2xl border border-emerald-100 bg-white px-4 py-3 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Active Assigned Students</p>
                    <p className="mt-1 text-2xl font-black text-slate-950">{totalAssignedStudents.toLocaleString('en-IN')}</p>
                  </div>
                  <div className="rounded-2xl border border-sky-100 bg-white px-4 py-3 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Approved Wells</p>
                    <p className="mt-1 text-2xl font-black text-slate-950">{totalApprovedWells.toLocaleString('en-IN')}</p>
                  </div>
                </div>

                <div className="flex-1 overflow-auto bg-slate-50/90 p-4 sm:p-6">
                  {filteredWorkingMentorRows.length === 0 ? (
                    <div className="rounded-3xl border border-dashed border-cyan-200 bg-white p-10 text-center shadow-sm">
                      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-50 text-cyan-500">
                        <Briefcase className="h-7 w-7" />
                      </div>
                      <p className="mt-4 text-base font-semibold text-slate-900">
                        {workingMentorRows.length === 0 ? 'No working mentors yet' : 'No mentors found for this state'}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {workingMentorRows.length === 0
                          ? 'Assign students to mentors from Teacher Management to see them here.'
                          : 'Try another state filter or reset to All States.'}
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm ring-1 ring-slate-100">
                      <div className="border-b border-slate-100 bg-white px-4 py-3">
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
                            <span className="rounded-full bg-cyan-50 px-3 py-1 text-cyan-700">
                              Showing {modalStartIndex + 1}-{Math.min(modalStartIndex + modalPageSize, filteredWorkingMentorRows.length)} of {filteredWorkingMentorRows.length}
                            </span>
                            <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">Live DB data</span>
                            {workingMentorsStateFilter !== 'all' ? (
                              <span className="rounded-full bg-sky-50 px-3 py-1 text-sky-700">{selectedStateLabel}</span>
                            ) : null}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Filter className="hidden h-4 w-4 text-slate-400 sm:block" />
                            <select
                              value={workingMentorsStateFilter}
                              onChange={(event) => setWorkingMentorsStateFilter(event.target.value)}
                              className="min-w-[180px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-100"
                            >
                              <option value="all">All States</option>
                              {workingMentorStateOptions.map((option) => (
                                <option key={option.key} value={option.key}>{option.label}</option>
                              ))}
                              {unknownStateCount > 0 ? (
                                <option value="unknown">Unknown / No State ({unknownStateCount})</option>
                              ) : null}
                            </select>
                            {workingMentorsStateFilter !== 'all' ? (
                              <button
                                type="button"
                                onClick={() => setWorkingMentorsStateFilter('all')}
                                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                              >
                                Clear filter
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </div>
                      <div className="overflow-auto">
                        <table className="min-w-[980px] w-full border-separate border-spacing-0 text-sm">
                          <thead className="sticky top-0 z-10 bg-white/95 backdrop-blur">
                            <tr>
                              <th className="border-b border-slate-200 px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">#</th>
                              <th className="border-b border-slate-200 px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Mentor</th>
                              <th className="border-b border-slate-200 px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Institution</th>
                              <th className="border-b border-slate-200 px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">State</th>
                              <th className="border-b border-slate-200 px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Active Assigned Students</th>
                              <th className="border-b border-slate-200 px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Approved Wells</th>
                              <th className="border-b border-slate-200 px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Status</th>
                              <th className="border-b border-slate-200 px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {visibleRows.map((mentor, index) => (
                              <tr key={String(mentor._id)} className="group transition-colors hover:bg-cyan-50/60">
                                <td className="border-b border-slate-100 px-4 py-4 align-top text-xs font-bold text-slate-400">{modalStartIndex + index + 1}</td>
                                <td className="border-b border-slate-100 px-4 py-4 align-top">
                                  <p className="font-semibold text-slate-900">{mentor.name || 'N/A'}</p>
                                  <p className="mt-1 text-xs text-slate-500">{mentor.email || 'No email'}</p>
                                </td>
                                <td className="border-b border-slate-100 px-4 py-4 align-top text-slate-700">
                                  <p className="font-medium">{mentor.institutionName || 'N/A'}</p>
                                  <p className="mt-1 text-xs text-slate-500">{mentor.institutionId || 'No institution ID'}</p>
                                </td>
                                <td className="border-b border-slate-100 px-4 py-4 align-top text-slate-700">
                                  {mentor.state ? (
                                    <span className="inline-flex rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 ring-1 ring-sky-200">
                                      {toDisplayStateName(mentor.state)}
                                    </span>
                                  ) : (
                                    <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500 ring-1 ring-slate-200">
                                      Unknown
                                    </span>
                                  )}
                                </td>
                                <td className="border-b border-slate-100 px-4 py-4 align-top">
                                  <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                                    {(mentor.activeAssignedStudents || 0).toLocaleString('en-IN')}
                                  </span>
                                  <p className="mt-1 text-xs text-slate-500">
                                    {(mentor.assignedStudentsCount || 0).toLocaleString('en-IN')} total assigned
                                  </p>
                                </td>
                                <td className="border-b border-slate-100 px-4 py-4 align-top">
                                  <span className="inline-flex items-center rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 ring-1 ring-sky-200">
                                    {(Number(mentor.approvedWellsCount) || 0).toLocaleString('en-IN')}
                                  </span>
                                </td>
                                <td className="border-b border-slate-100 px-4 py-4 align-top">
                                  <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${mentor.isActive !== false ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-600 ring-slate-200'}`}>
                                    {mentor.isActive !== false ? 'Active' : 'Inactive'}
                                  </span>
                                </td>
                                <td className="border-b border-slate-100 px-4 py-4 align-top">
                                  <button
                                    type="button"
                                    onClick={() => openWorkingMentorStudents(mentor)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs font-semibold text-cyan-700 transition-colors hover:bg-cyan-100"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                    View Assigned Students
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-white px-4 py-3 text-sm text-slate-600">
                        <span>Page {safeModalPage} of {modalTotalPages}</span>
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setWorkingMentorsModalPage((page) => Math.max(1, page - 1))}
                            disabled={safeModalPage <= 1}
                            className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            Prev
                          </button>
                          <button
                            type="button"
                            onClick={() => setWorkingMentorsModalPage((page) => Math.min(modalTotalPages, page + 1))}
                            disabled={safeModalPage >= modalTotalPages}
                            className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            Next
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )
        })()}
      </AnimatePresence>

      <AnimatePresence>
        {selectedWorkingMentor && (
          <motion.div
            className="fixed inset-0 z-[60] bg-slate-950/50 p-3 backdrop-blur-sm md:p-8"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="mx-auto flex h-full max-w-5xl flex-col overflow-hidden rounded-[28px] border border-white/40 bg-white shadow-[0_28px_90px_rgba(15,23,42,0.32)]"
              initial={{ y: 24, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 24, opacity: 0, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 260, damping: 28 }}
            >
              <div className="relative overflow-hidden bg-gradient-to-r from-blue-700 via-blue-600 to-cyan-500 px-5 py-5 text-white sm:px-7">
                <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-blue-50 ring-1 ring-white/25">
                      Assigned students
                    </div>
                    <h4 className="mt-3 text-2xl font-bold tracking-tight text-white">{selectedWorkingMentor.name}</h4>
                    <p className="mt-1 text-sm text-blue-50/90">
                      {selectedWorkingMentor.institutionName || selectedWorkingMentor.institutionId || 'No institution'}
                      {' ? '}
                      {workingMentorStudentsMeta?.assignedStudentsCount ?? workingMentorStudents.length} assigned
                      {' ? '}
                      {workingMentorStudentsMeta?.approvedWellsTotal ?? workingMentorStudents.reduce((total, student) => total + (Number(student.approvedWells) || 0), 0)} approved wells
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedWorkingMentor(null)}
                    className="border-white/25 bg-white/10 text-white hover:bg-white/20"
                  >
                    <X className="mr-2 h-4 w-4" />
                    Close
                  </Button>
                </div>
              </div>

              <div className="flex-1 overflow-auto bg-slate-50/90 p-4 sm:p-6">
                {workingMentorStudentsLoading ? (
                  <div className="rounded-3xl border border-blue-100 bg-white p-12 text-center shadow-sm">
                    <RefreshCw className="mx-auto h-8 w-8 animate-spin text-blue-600" />
                    <p className="mt-4 text-sm font-semibold text-slate-700">Loading assigned students...</p>
                  </div>
                ) : workingMentorStudents.length === 0 ? (
                  <div className="rounded-3xl border border-dashed border-blue-200 bg-white p-10 text-center shadow-sm">
                    <GraduationCap className="mx-auto h-8 w-8 text-blue-500" />
                    <p className="mt-4 text-base font-semibold text-slate-900">No assigned students found</p>
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm ring-1 ring-slate-100">
                    <div className="overflow-auto">
                      <table className="min-w-[760px] w-full border-separate border-spacing-0 text-sm">
                        <thead className="sticky top-0 z-10 bg-white/95 backdrop-blur">
                          <tr>
                            <th className="border-b border-slate-200 px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">#</th>
                            <th className="border-b border-slate-200 px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Student</th>
                            <th className="border-b border-slate-200 px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Institution</th>
                            <th className="border-b border-slate-200 px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Approved Wells</th>
                            <th className="border-b border-slate-200 px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Total Wells</th>
                            <th className="border-b border-slate-200 px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {workingMentorStudents.map((student, index) => (
                            <tr key={String(student._id)} className="transition-colors hover:bg-blue-50/60">
                              <td className="border-b border-slate-100 px-4 py-4 align-top text-xs font-bold text-slate-400">{index + 1}</td>
                              <td className="border-b border-slate-100 px-4 py-4 align-top">
                                <p className="font-semibold text-slate-900">{student.name || 'N/A'}</p>
                                <p className="mt-1 text-xs text-slate-500">{student.email || 'No email'}</p>
                              </td>
                              <td className="border-b border-slate-100 px-4 py-4 align-top text-slate-700">
                                {student.institutionName || student.institutionId || 'N/A'}
                              </td>
                              <td className="border-b border-slate-100 px-4 py-4 align-top">
                                <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                                  {(Number(student.approvedWells) || 0).toLocaleString('en-IN')}
                                </span>
                              </td>
                              <td className="border-b border-slate-100 px-4 py-4 align-top">
                                {(Number(student.totalWells) || 0).toLocaleString('en-IN')}
                              </td>
                              <td className="border-b border-slate-100 px-4 py-4 align-top">
                                <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${student.isActive !== false ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-600 ring-slate-200'}`}>
                                  {student.isActive !== false ? 'Active' : 'Inactive'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {error && !dashboardData && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          className="rounded-md bg-red-50 border border-red-200 p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-500 flex-shrink-0" />
          <span className="text-sm text-red-700">{error}</span>
          <button onClick={loadDashboard} className="ml-auto text-sm font-medium text-red-600 hover:underline">Retry</button>
        </motion.div>
      )}

      {showDashboardTab && (
      <motion.div variants={containerVariants} initial="hidden" animate="show"
        className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <motion.div variants={cardVariants}>
          <Card>
            <div className="p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-5 flex items-center gap-2">
                <Target className="h-5 w-5 text-primary-600" />
                National Target Progress
              </h3>
              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-gray-600">Wells documented</span>
                  <span className="font-semibold">{(d.totalWells || 0).toLocaleString()} / {(d.targetWells || 10000).toLocaleString()}</span>
                </div>
                <div className="bg-gray-100 rounded-full h-4 overflow-hidden">
                  <motion.div
                    className="bg-gradient-to-r from-primary-500 to-primary-700 h-4 rounded-full flex items-center justify-end pr-2"
                    initial={{ width: 0 }}
                    animate={{ width: `${progressPct}%` }}
                    transition={{ duration: 1.2, delay: 0.3 }}
                  />
                </div>
                <p className="mt-3 text-sm text-gray-500">
                  {((d.targetWells || 10000) - (d.totalWells || 0)).toLocaleString()} wells remaining to meet target.
                </p>
              </div>
            </div>
          </Card>
        </motion.div>

        <motion.div variants={cardVariants}>
          <Card>
            <div className="p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-5 flex items-center gap-2">
                <Globe className="h-5 w-5 text-primary-600" />
                Quick Actions
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <Link to="/dashboard/admin"><Button variant="outline" className="w-full justify-start text-sm"><Home className="mr-2 h-4 w-4" />Dashboard</Button></Link>
                <Link to="/admin/teachers"><Button variant="outline" className="w-full justify-start text-sm"><Upload className="mr-2 h-4 w-4" />Mentor Management</Button></Link>
                <Link to="/admin/assignments"><Button variant="outline" className="w-full justify-start text-sm"><Shuffle className="mr-2 h-4 w-4" />Student Management</Button></Link>
                <Link to="/reports"><Button variant="outline" className="w-full justify-start text-sm"><FileText className="mr-2 h-4 w-4" />Reports</Button></Link>
              </div>
            </div>
          </Card>
        </motion.div>
      </motion.div>
      )}

      {showDashboardTab && (
          <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <motion.div variants={cardVariants} className="xl:col-span-2">
              <Card>
                <div className="p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                    <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                      <LineChartIcon className="h-5 w-5 text-primary-600" />
                      Wells Growth Trend
                    </h3>
                    <div className="inline-flex rounded-lg border border-slate-200 p-1">
                      {['7d', '30d', '90d'].map((windowKey) => (
                        <button
                          key={windowKey}
                          type="button"
                          onClick={() => setActivityWindow(windowKey)}
                          className={`px-3 py-1 text-xs rounded-md ${activityWindow === windowKey ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                        >
                          {windowKey}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={timelineByWindow}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="date" tickFormatter={formatDateShort} />
                        <YAxis />
                        <Tooltip labelFormatter={(value) => formatDateTime(value)} />
                        <Legend />
                        <Line type="monotone" dataKey="submissions" stroke="#0f766e" strokeWidth={2} dot={false} name="Submissions" />
                        <Line type="monotone" dataKey="approvals" stroke="#0ea5e9" strokeWidth={2} dot={false} name="Approvals" />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </Card>
            </motion.div>

            <motion.div variants={cardVariants}>
              <Card>
                <div className="p-6">
                  <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2 mb-4">
                    <Building2 className="h-5 w-5 text-primary-600" />
                    Onboarding Split
                  </h3>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={56} outerRadius={82} paddingAngle={2}>
                          {pieData.map((entry, index) => (
                            <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-emerald-50 text-emerald-700 p-2">Onboarded: {onboardingByInstitution.onboarded}</div>
                    <div className="rounded-lg bg-amber-50 text-amber-700 p-2">Pending: {onboardingByInstitution.notOnboarded}</div>
                  </div>
                </div>
              </Card>
            </motion.div>
          </motion.div>
        )}

        {showDashboardTab && (
          <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <motion.div variants={cardVariants} className="xl:col-span-2">
              <Card>
                <div className="p-6">
                  <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2 mb-4">
                    <BarChart3 className="h-5 w-5 text-primary-600" />
                    Top States by Well Submissions
                  </h3>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={geoStates.slice(0, 8)}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="state" tick={{ fontSize: 11 }} />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="totalWells" fill="#0ea5e9" name="Total wells" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="approvedWells" fill="#10b981" name="Approved wells" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </Card>
            </motion.div>

            <motion.div variants={cardVariants}>
              <Card>
                <div className="p-6">
                  <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2 mb-4">
                    <Activity className="h-5 w-5 text-primary-600" />
                    User Distribution
                  </h3>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={usersChart}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="role" />
                        <YAxis />
                        <Tooltip />
                        <Area type="monotone" dataKey="count" stroke="#8b5cf6" fill="#c4b5fd" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-3 space-y-2">
                    <div className="flex items-center justify-between text-xs rounded-md bg-blue-50 px-3 py-2 text-blue-700">
                      <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" /> Total Students</span>
                      <span className="font-semibold">{recentUsers.filter(u => u.role === 'student').length}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs rounded-md bg-purple-50 px-3 py-2 text-purple-700">
                      <span className="inline-flex items-center gap-1"><UserCheck className="h-3.5 w-3.5" /> Total Mentors</span>
                      <span className="font-semibold">{recentUsers.filter(u => u.role === 'mentor').length}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs rounded-md bg-amber-50 px-3 py-2 text-amber-700">
                      <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5" /> Total Admins</span>
                      <span className="font-semibold">{recentUsers.filter(u => u.role === 'admin' || u.role === 'superadmin').length}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs rounded-md bg-emerald-50 px-3 py-2 text-emerald-700 border border-emerald-200">
                      <span className="inline-flex items-center gap-1"><GraduationCap className="h-3.5 w-3.5" /> Active Students</span>
                      <span className="font-semibold">{recentUsers.filter(u => u.role === 'student' && u.isActive !== false).length}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs rounded-md bg-sky-50 px-3 py-2 text-sky-700 border border-sky-200">
                      <span className="inline-flex items-center gap-1"><UserCheck className="h-3.5 w-3.5" /> Active Mentors</span>
                      <span className="font-semibold">{recentUsers.filter(u => u.role === 'mentor' && u.isActive !== false).length}</span>
                    </div>
                  </div>
                </div>
              </Card>
            </motion.div>
          </motion.div>
        )}

        {showDashboardTab && (
          <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 xl:grid-cols-5 gap-6">
            <motion.div variants={cardVariants} className="xl:col-span-3">
              <Card>
                <div className="p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                      <Building2 className="h-5 w-5 text-primary-600" />
                      College Analytics
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search className="h-4 w-4 text-slate-400 absolute left-2 top-2.5" />
                        <input
                          type="text"
                          value={institutionQuery}
                          onChange={(event) => {
                            setInstitutionQuery(event.target.value)
                            setInstitutionPage(1)
                          }}
                          placeholder="Search institution/state"
                          className="pl-8 pr-3 py-2 text-sm border border-slate-200 rounded-md"
                        />
                      </div>
                      <select
                        value={institutionRegionFilter}
                        onChange={(event) => {
                          setInstitutionRegionFilter(event.target.value)
                          setInstitutionPage(1)
                        }}
                        className="px-2 py-2 text-sm border border-slate-200 rounded-md"
                      >
                        <option value="all">All regions</option>
                        <option value="indian">Indian</option>
                        <option value="foreign">Foreign</option>
                      </select>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          {[
                            { key: 'institutionId', label: 'Institution' },
                            { key: 'state', label: 'State' },
                            { key: 'students', label: 'Students' },
                            { key: 'mentors', label: 'Mentors' },
                            { key: 'wells', label: 'Wells' },
                          ].map((column) => (
                            <th key={column.key} className="px-3 py-2 text-left">
                              <button
                                type="button"
                                onClick={() => {
                                  if (institutionSortBy === column.key) {
                                    setInstitutionSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'))
                                  } else {
                                    setInstitutionSortBy(column.key)
                                    setInstitutionSortDirection('desc')
                                  }
                                }}
                                className="inline-flex items-center gap-1 font-semibold"
                              >
                                {column.label}
                                <Filter className="h-3.5 w-3.5" />
                              </button>
                            </th>
                          ))}
                          <th className="px-3 py-2 text-left">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedInstitutions.map((item) => (
                          <tr key={item.institutionId} className="border-t border-slate-100 hover:bg-slate-50">
                            <td className="px-3 py-2 font-medium text-slate-900">{item.institutionId || 'Unknown'}</td>
                            <td className="px-3 py-2 text-slate-600">{item.state || '?'}</td>
                            <td className="px-3 py-2">{item.students}</td>
                            <td className="px-3 py-2">{item.mentors}</td>
                            <td className="px-3 py-2">{item.wells}</td>
                            <td className="px-3 py-2">
                              <span className={`text-xs font-semibold px-2 py-1 rounded-full ${item.isOnboarded ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                {item.isOnboarded ? 'Onboarded' : 'Pending'}
                              </span>
                            </td>
                          </tr>
                        ))}
                        {pagedInstitutions.length === 0 && (
                          <tr>
                            <td colSpan={6} className="px-3 py-10 text-center text-slate-500">No institutions match the current filters.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                    <span>Showing {(institutionPage - 1) * institutionPageSize + 1} - {Math.min(institutionPage * institutionPageSize, filteredInstitutions.length)} of {filteredInstitutions.length}</span>
                    <div className="inline-flex items-center gap-2">
                      <select
                        value={institutionPageSize}
                        onChange={(event) => {
                          setInstitutionPageSize(Number(event.target.value))
                          setInstitutionPage(1)
                        }}
                        className="px-2 py-1 border border-slate-200 rounded-md"
                      >
                        {[8, 12, 20].map((size) => <option key={size} value={size}>{size}/page</option>)}
                      </select>
                      <button
                        type="button"
                        className="px-2 py-1 border rounded-md border-slate-200 disabled:opacity-40"
                        onClick={() => setInstitutionPage((prev) => Math.max(1, prev - 1))}
                        disabled={institutionPage <= 1}
                      >
                        Prev
                      </button>
                      <span>{institutionPage}/{institutionPages}</span>
                      <button
                        type="button"
                        className="px-2 py-1 border rounded-md border-slate-200 disabled:opacity-40"
                        onClick={() => setInstitutionPage((prev) => Math.min(institutionPages, prev + 1))}
                        disabled={institutionPage >= institutionPages}
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </div>
              </Card>
            </motion.div>

            <motion.div variants={cardVariants} className="xl:col-span-2">
              <Card>
                <div className="p-6">
                  <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2 mb-4">
                    <TrendingUp className="h-5 w-5 text-primary-600" />
                    Top Colleges Output
                  </h3>
                  <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={topInstitutionBars} layout="vertical" margin={{ left: 8, right: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis type="number" />
                        <YAxis dataKey="name" type="category" width={110} />
                        <Tooltip />
                        <Bar dataKey="wells" fill="#14b8a6" radius={[0, 8, 8, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </Card>
            </motion.div>
          </motion.div>
        )}

        {showDashboardTab && (
          <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 xl:grid-cols-5 gap-6">
            <motion.div variants={cardVariants} className="xl:col-span-3">
              <Card>
                <div className="p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                      <Users className="h-5 w-5 text-primary-600" />
                      User Insights
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search className="h-4 w-4 text-slate-400 absolute left-2 top-2.5" />
                        <input
                          type="text"
                          value={userSearch}
                          onChange={(event) => setUserSearch(event.target.value)}
                          placeholder="Search name, email, institution"
                          className="pl-8 pr-3 py-2 text-sm border border-slate-200 rounded-md"
                        />
                      </div>
                      <select
                        value={roleFilter}
                        onChange={(event) => setRoleFilter(event.target.value)}
                        className="px-2 py-2 text-sm border border-slate-200 rounded-md"
                      >
                        <option value="all">All roles</option>
                        <option value="student">Students</option>
                        <option value="mentor">Mentors</option>
                        <option value="admin">Admins</option>
                        <option value="superadmin">Superadmins</option>
                      </select>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 text-left">User</th>
                          <th className="px-3 py-2 text-left">Role</th>
                          <th className="px-3 py-2 text-left">Institution</th>
                          <th className="px-3 py-2 text-left">Assigned Mentor</th>
                          <th className="px-3 py-2 text-left">Last Login</th>
                          <th className="px-3 py-2 text-left">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {userActivityRows.slice(0, 12).map((entry) => (
                          <tr key={entry._id} className="border-t border-slate-100 hover:bg-slate-50">
                            <td className="px-3 py-2">
                              <p className="font-medium text-slate-900">{entry.name || 'Unknown'}</p>
                              <p className="text-xs text-slate-500">{entry.email || 'No email'}</p>
                            </td>
                            <td className="px-3 py-2 capitalize">{entry.role || 'N/A'}</td>
                            <td className="px-3 py-2 text-slate-600">{entry.institutionId || 'N/A'}</td>
                            <td className="px-3 py-2 text-slate-600">
                              {entry.role === 'student'
                                ? (getAssignedMentor(entry)?.name || 'Not assigned')
                                : '?'}
                            </td>
                            <td className="px-3 py-2 text-slate-600">{formatDateTime(entry.lastLogin)}</td>
                            <td className="px-3 py-2">
                              <span className={`text-xs font-semibold px-2 py-1 rounded-full ${entry.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                                {entry.isActive ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                          </tr>
                        ))}
                        {userActivityRows.length === 0 && (
                          <tr>
                            <td colSpan={6} className="px-3 py-10 text-center text-slate-500">No users match the current filters.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </Card>
            </motion.div>

            <motion.div variants={cardVariants} className="xl:col-span-2 space-y-6">
              <Card>
                <div className="p-6">
                  <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2 mb-4">
                    <Clock className="h-5 w-5 text-primary-600" />
                    Approval Performance
                  </h3>
                  <div className="space-y-3 text-sm">
                    <div className="rounded-lg border border-slate-200 p-3">
                      <p className="text-slate-500">Average approval time</p>
                      <p className="text-xl font-semibold text-slate-900">{Number(d.performance?.approvalTime?.average || 0).toFixed(1)} days</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg bg-slate-100 p-3">
                        <p className="text-slate-500 text-xs">Fastest</p>
                        <p className="font-semibold">{Number(d.performance?.approvalTime?.minimum || 0).toFixed(1)} d</p>
                      </div>
                      <div className="rounded-lg bg-slate-100 p-3">
                        <p className="text-slate-500 text-xs">Slowest</p>
                        <p className="font-semibold">{Number(d.performance?.approvalTime?.maximum || 0).toFixed(1)} d</p>
                      </div>
                    </div>
                  </div>
                </div>
              </Card>

              <Card>
                <div className="p-6">
                  <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2 mb-4">
                    <Bell className="h-5 w-5 text-primary-600" />
                    Recent Notifications
                  </h3>
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {notifications.length === 0 && (
                      <p className="text-sm text-slate-500">No notifications available.</p>
                    )}
                    {notifications.map((item) => (
                      <div key={item._id} className={`rounded-lg border px-3 py-2 ${item.read ? 'border-slate-200 bg-white' : 'border-blue-200 bg-blue-50'}`}>
                        <p className="text-sm font-medium text-slate-900">{item.title || 'Notification'}</p>
                        <p className="text-xs text-slate-600 mt-1 line-clamp-2">{item.message || 'No message available.'}</p>
                        <p className="text-[11px] text-slate-500 mt-1">{formatDateTime(item.createdAt)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            </motion.div>
          </motion.div>
        )}

        {showDashboardTab && ['admin', 'superadmin'].includes(user?.role) && (
          <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <motion.div variants={cardVariants}>
              <Card>
                <div className="p-6">
                  <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2 mb-4">
                    <ShieldCheck className="h-5 w-5 text-primary-600" />
                    Audit Logs
                  </h3>
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {auditLogs.length === 0 && (
                      <p className="text-sm text-slate-500">No audit logs available.</p>
                    )}
                    {auditLogs.map((item) => (
                      <div key={item._id} className="rounded-lg border border-slate-200 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.action || 'action'}</span>
                          <span className="text-[11px] text-slate-500">{formatDateTime(item.timestamp || item.createdAt)}</span>
                        </div>
                        <p className="mt-1 text-sm text-slate-700">{item.userId?.name || item.userId?.email || 'Unknown user'} ? {item.resource || 'resource'}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            </motion.div>

            <motion.div variants={cardVariants}>
              <Card>
                <div className="p-6">
                  <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2 mb-4">
                    <BarChart3 className="h-5 w-5 text-primary-600" />
                    Institution Capacity Snapshot
                  </h3>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={topInstitutionBars}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Area type="monotone" dataKey="students" stroke="#2563eb" fill="#93c5fd" />
                        <Area type="monotone" dataKey="mentors" stroke="#16a34a" fill="#86efac" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </Card>
            </motion.div>
          </motion.div>
      )}
    </div>
  )
}
