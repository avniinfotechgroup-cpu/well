import { useState, useRef, useEffect } from 'react'
import IndiaMap from '@react-map/india'
import { publicAPI } from '../../services/api'

const INDIA_MAP_DEFAULT_STATE_COLOR = '#88a4bc'
const INDIA_MAP_HOVER_STATE_COLOR = '#3b729f'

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

function normalizeStateName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[()]/g, ' ')
    .replace(/\but\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function resolveIndiaMapStateNames(rawName) {
  const normalized = normalizeStateName(rawName)
  if (!normalized) return []

  if (normalized === 'dadra and nagar haveli and daman and diu') {
    return ['Dadra and Nagar Haveli', 'Daman and Diu']
  }

  const INDIA_MAP_STATE_ALIASES = {
    'andaman and nicobar': 'andaman and nicobar islands',
    'dadra and nagar haveli and daman and diu': 'dadra and nagar haveli',
    'nct of delhi': 'delhi',
    'jammu & kashmir': 'jammu and kashmir',
    'orissa': 'odisha',
  }

  const alias = INDIA_MAP_STATE_ALIASES[normalized]
  const key = alias ? normalizeStateName(alias) : normalized
  const matched = INDIA_MAP_STATE_NAMES.find(state =>
    normalizeStateName(state) === key
  )
  return matched ? [matched] : []
}

export default function HeroIndiaMap({ height = 320, onStateClick = null }) {
  const [selectedState, setSelectedState] = useState('')
  const [hoveredState, setHoveredState] = useState('')
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 })
  const [stateData, setStateData] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const mapWrapperRef = useRef(null)

  // Fetch real data from API
  useEffect(() => {
    const fetchStateData = async () => {
      try {
        setLoading(true)
        const response = await publicAPI.getStateStats()
        if (response.data?.success && response.data?.data) {
          setStateData(response.data.data)
        }
      } catch (err) {
        console.error('Failed to fetch state stats:', err)
        setError('Failed to load data')
      } finally {
        setLoading(false)
      }
    }

    fetchStateData()
  }, [])

  // Build state metrics map from real data
  const stateMetrics = new Map()
  stateData.forEach((row) => {
    const targets = resolveIndiaMapStateNames(row.state)
    targets.forEach((stateName) => {
      stateMetrics.set(stateName, {
        totalWells: Number(row.totalWells || 0),
        pendingWells: Number(row.pendingWells || 0),
        approvedWells: Number(row.approvedWells || 0),
      })
    })
  })

  const maxPosted = Math.max(1, ...stateData.map((row) => Number(row.totalWells || 0)))

  const cityColors = INDIA_MAP_STATE_NAMES.reduce((acc, stateName) => {
    const metrics = stateMetrics.get(stateName)
    const getStateColor = (posted) => {
      const ratio = Math.max(0, Math.min(1, Number(posted || 0) / maxPosted))
      if (ratio > 0.82) return '#1e3a8a'
      if (ratio > 0.62) return '#2563eb'
      if (ratio > 0.42) return '#60a5fa'
      if (ratio > 0.22) return '#93c5fd'
      return INDIA_MAP_DEFAULT_STATE_COLOR
    }
    acc[stateName] = getStateColor(metrics?.totalWells || 0)
    return acc
  }, {})

  const activeStateMetrics = selectedState ? stateMetrics.get(selectedState) : null
  const hoveredStateMetrics = hoveredState ? stateMetrics.get(hoveredState) : null

  const tooltipStyle = {
    left: `${Math.max(8, Math.min(tooltipPos.x + 12, 420 - 210 - 8))}px`,
    top: `${Math.max(8, Math.min(tooltipPos.y - 66, 320 - 132 - 8))}px`,
  }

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
      setHoveredState(getStateFromPathId(path.id))
    }

    const handleMouseOut = (event) => {
      const path = event.target?.closest?.('path')
      if (!path) return
      const nextPath = event.relatedTarget?.closest?.('path')
      if (nextPath) return
      setHoveredState('')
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
    <div className={`relative h-[${height}px] rounded-lg border border-slate-200 bg-slate-50 p-2`}>
      <div className="h-full w-full rounded-md overflow-visible flex flex-col items-center justify-center bg-white">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/80 z-10">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" />
          </div>
        )}
        <div ref={mapWrapperRef} className="relative w-full flex items-center justify-center px-3 pt-2">
          <IndiaMap
            type="select-single"
            size={Math.min(height * 1.3, 420)}
            mapColor={INDIA_MAP_DEFAULT_STATE_COLOR}
            strokeColor="#d6deea"
            strokeWidth={1}
            hoverColor={INDIA_MAP_HOVER_STATE_COLOR}
            selectColor="#1d4ed8"
            hints={false}
            cityColors={cityColors}
            onSelect={(stateName) => {
              const nextState = stateName || ''
              setSelectedState(nextState)
              if (nextState && typeof onStateClick === 'function') {
                onStateClick(nextState)
              }
            }}
            borderStyle="solid"
          />
          {hoveredState && (
            <div
              className="pointer-events-none absolute z-20 w-[210px] rounded-md border border-slate-200 bg-white/95 px-4 py-3 text-left shadow-lg"
              style={tooltipStyle}
            >
              <p className="text-sm font-semibold leading-tight text-slate-800">{hoveredState}</p>
              <p className="mt-2 text-sm font-semibold leading-tight text-slate-700">
                POSTED: {hoveredStateMetrics?.totalWells ?? 0}
              </p>
              <p className="text-sm font-semibold leading-tight text-amber-600">
                ONGOING: {hoveredStateMetrics?.pendingWells ?? 0}
              </p>
              <p className="text-sm font-semibold leading-tight text-emerald-600">
                COMPLETED: {hoveredStateMetrics?.approvedWells ?? 0}
              </p>
            </div>
          )}
        </div>
        <div className="px-3 pb-3 text-center text-xs text-slate-600">
          {activeStateMetrics ? (
            <p>
              <span className="font-semibold text-slate-800">{selectedState}</span>
              {` - Total: ${activeStateMetrics.totalWells} | Pending: ${activeStateMetrics.pendingWells} | Approved: ${activeStateMetrics.approvedWells}`}
            </p>
          ) : (
            <p>Hover over a state to see well counts</p>
          )}
        </div>
      </div>
    </div>
  )
}