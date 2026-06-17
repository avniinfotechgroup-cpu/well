import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { dashboardAPI, wellsAPI } from '../../services/api'
import {
  Plus, RefreshCw, TrendingUp, Clock, CheckCircle, Award,
  BarChart3, Filter, Search, AlertCircle, Home, FileText,
  UserCheck, Mail, Phone, Building2, MapPin, CreditCard, DollarSign
} from 'lucide-react'
import toast from 'react-hot-toast'
import { LoadingSpinner } from '../../components/ui/LoadingSpinner'
import CreateWell from '../wells/CreateWell'
import { resolveMediaUrl } from '../../utils/mediaUrl'

export default function StudentDashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState('dashboard')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [stats, setStats] = useState({
    totalWells: 0,
    approvedWells: 0,
    pendingWells: 0,
    slotsLeft: 5,
    totalEarnings: 0,
    earningsPerApproval: 200
  })
  const [recentWells, setRecentWells] = useState([])
  const [allWells, setAllWells] = useState([])
  const [filteredWells, setFilteredWells] = useState([])
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedFilter, setSelectedFilter] = useState('all')
  const [mentor, setMentor] = useState(null)

  // Fetch dashboard stats and recent wells
  const fetchDashboardData = async () => {
    try {
      setLoading(true)

      const dashResponse = await Promise.race([
        dashboardAPI.getStudentDashboard(user._id),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Timeout')), 10000)
        )
      ])

      console.log('Dashboard API Response:', dashResponse.data)

      // Fix: Access the nested data structure correctly
      const dashboardData = dashResponse.data?.data?.dashboard || {}

      if (dashboardData && dashboardData.wells) {
        const wellsData = dashboardData.wells || {}
        const recentWellsData = dashboardData.recentWells || []

        console.log('Wells Data:', wellsData)
        console.log('Recent Wells:', recentWellsData)

        setRecentWells(recentWellsData.slice(0, 3))
        setAllWells(recentWellsData)
        setFilteredWells(recentWellsData)

        // Set assigned mentor info (null if not yet assigned)
        setMentor(dashboardData.student?.mentor || null)

        const approvedWells = wellsData.approved || 0;
        setStats({
          totalWells: wellsData.total || 0,
          approvedWells,
          pendingWells: wellsData.pending || 0,
          slotsLeft: wellsData.remaining || 0,
          // Earnings = approvedWells * 200. Never show positive earnings when 0 approved.
          totalEarnings: approvedWells > 0
            ? (dashboardData.honorarium?.totalEarned ?? approvedWells * 200)
            : 0,
          earningsPerApproval: 200,
          rejectedWells: wellsData.rejected || 0
        })
      } else {
        console.warn('No dashboard data found')
      }
    } catch (error) {
      console.error('Dashboard error:', error.message)
      toast.error('Failed to load dashboard data')
      setStats({
        totalWells: 0, approvedWells: 0, pendingWells: 0,
        slotsLeft: 5, totalEarnings: 0, earningsPerApproval: 200
      })
      setRecentWells([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!user?._id) return

    fetchDashboardData()

    // Auto-refresh every 30 s (same cadence as mobile app)
    const intervalId = setInterval(fetchDashboardData, 30000)

    // Immediately reload when the browser tab regains focus
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') fetchDashboardData()
    }
    document.addEventListener('visibilitychange', handleVisibility)

    // Reload when the window receives focus (switching back from another window)
    const handleFocus = () => fetchDashboardData()
    window.addEventListener('focus', handleFocus)

    return () => {
      clearInterval(intervalId)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('focus', handleFocus)
    }
  }, [user?._id])

  const handleRefresh = async () => {
    setRefreshing(true)
    await fetchDashboardData()
    setRefreshing(false)
    toast.success('Dashboard updated!')
  }

  const handleWellCreated = () => {
    setActiveTab('myWells')
    fetchDashboardData()
    toast.success('Well submitted successfully!')
  }

  // Filter and search wells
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

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-slate-100">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-slate-50 to-blue-100">
      {/* Premium Header */}
      <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-gray-200/50 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-600 to-blue-800 bg-clip-text text-transparent">
                Welcome, {user?.name?.split(' ')[0] || 'Student'}
              </h1>
              <p className="text-gray-600 mt-1 text-sm">Track progress, earn rewards, impact water documentation</p>
            </div>
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-all duration-200 disabled:opacity-60 shadow-md hover:shadow-lg active:scale-95"
            >
              <RefreshCw size={18} className={refreshing ? 'animate-spin' : ''} />
              {refreshing ? 'Updating...' : 'Refresh'}
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

        {/* Premium Stats Grid */}
        {activeTab === 'dashboard' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <PremiumStatCard
              icon={<TrendingUp size={24} />}
              title="Wells Submitted"
              value={stats.totalWells}
              subtitle={`${stats.slotsLeft} slots left`}
              color="blue"
              trend="+2 this month"
            />
            <PremiumStatCard
              icon={<CheckCircle size={24} />}
              title="Approved"
              value={stats.approvedWells}
              subtitle="Mentor approved"
              color="green"
              trend={`${stats.approvedWells > 0 ? Math.round((stats.approvedWells / stats.totalWells) * 100) : 0}% approval`}
            />
            <PremiumStatCard
              icon={<Clock size={24} />}
              title="Pending Review"
              value={stats.pendingWells}
              subtitle="Awaiting mentor"
              color="amber"
              trend="Avg 2-3 days review"
            />

          </div>
        )}

        {/* Premium Tab Navigation */}
        <div className="bg-white rounded-2xl border border-gray-200/60 shadow-lg overflow-hidden">
          <div className="flex border-b border-gray-200/50 overflow-x-auto bg-gradient-to-r from-gray-50 to-white">
            <TabNavItem
              icon={<Home size={20} />}
              label="Dashboard"
              isActive={activeTab === 'dashboard'}
              onClick={() => setActiveTab('dashboard')}
              badge={stats.totalWells}
            />
            <TabNavItem
              icon={<FileText size={20} />}
              label="My Wells"
              isActive={activeTab === 'myWells'}
              onClick={() => setActiveTab('myWells')}
              badge={stats.totalWells}
            />
            <TabNavItem
              icon={<CreditCard size={20} />}
              label="Bank Details"
              isActive={activeTab === 'bankDetails'}
              onClick={() => navigate('/bank-details')}
              badge={0}
            />
            <TabNavItem
              icon={<DollarSign size={20} />}
              label="Honorarium"
              isActive={activeTab === 'honorarium'}
              onClick={() => navigate('/honorarium')}
              badge={0}
            />
          </div>

          {/* Tab Content */}
          <div className="p-8">
            {/* Dashboard Tab */}
            {activeTab === 'dashboard' && (
              <DashboardTabContent
                recentWells={recentWells}
                stats={stats}
                mentor={mentor}
                onAddWell={() => navigate('/wells/new')}
                onViewAll={() => setActiveTab('myWells')}
              />
            )}

            {/* My Wells Tab */}
            {activeTab === 'myWells' && (
              <MyWellsTabContent
                wells={filteredWells}
                searchTerm={searchTerm}
                onSearchChange={setSearchTerm}
                selectedFilter={selectedFilter}
                onFilterChange={setSelectedFilter}
                onAddWell={() => navigate('/wells/new')}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

// Premium Stat Card Component
function PremiumStatCard({ icon, title, value, subtitle, color, trend }) {
  const colorClasses = {
    blue: { bg: 'bg-blue-50', border: 'border-blue-200', icon: 'text-blue-600' },
    green: { bg: 'bg-green-50', border: 'border-green-200', icon: 'text-green-600' },
    amber: { bg: 'bg-amber-50', border: 'border-amber-200', icon: 'text-amber-600' },
    purple: { bg: 'bg-purple-50', border: 'border-purple-200', icon: 'text-purple-600' }
  }[color]

  return (
    <div className={`${colorClasses.bg} border ${colorClasses.border} rounded-2xl p-6 hover:shadow-lg transition-all duration-300 group cursor-pointer`}>
      <div className="flex items-start justify-between mb-4">
        <div className={`p-3 ${colorClasses.bg} rounded-xl group-hover:scale-110 transition-transform`}>
          <div className={colorClasses.icon}>{icon}</div>
        </div>
      </div>
      <p className="text-sm font-semibold text-gray-600 uppercase tracking-wide">{title}</p>
      <p className="text-3xl font-bold text-gray-900 mt-2">{value}</p>
      <p className="text-sm text-gray-600 mt-2">{subtitle}</p>
      <p className="text-xs text-gray-500 mt-3 pt-3 border-t border-current/10">{trend}</p>
    </div>
  )
}

// Tab Navigation Item
function TabNavItem({ icon, label, isActive, onClick, badge }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-3 px-6 py-4 font-semibold transition-all duration-300 border-b-2 whitespace-nowrap ${isActive
          ? 'text-blue-600 border-blue-600 bg-blue-50/50'
          : 'text-gray-600 border-transparent hover:text-gray-900 hover:bg-gray-50/50'
        }`}
    >
      {icon}
      {label}
      {badge > 0 && (
        <span className="ml-2 px-2.5 py-0.5 bg-blue-600 text-white text-xs font-bold rounded-full">
          {badge}
        </span>
      )}
    </button>
  )
}

// Dashboard Tab Content
function DashboardTabContent({ recentWells, stats, mentor, onAddWell, onViewAll }) {
  return (
    <div className="space-y-8">

      {/* Assigned Mentor Card */}
      <div>
        <h3 className="text-xl font-bold text-gray-900 mb-4">Your Mentor</h3>
        {mentor ? (
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center gap-5">
            <div className="flex-shrink-0 h-14 w-14 rounded-full bg-blue-600 flex items-center justify-center text-white text-2xl font-bold shadow-md">
              {mentor.name?.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <UserCheck className="h-4 w-4 text-blue-600" />
                <span className="text-xs font-semibold text-blue-600 uppercase tracking-wide">Assigned Mentor</span>
              </div>
              <p className="text-lg font-bold text-gray-900">{mentor.name}</p>
              <div className="mt-2 flex flex-wrap gap-4">
                <span className="flex items-center gap-1.5 text-sm text-gray-600">
                  <Mail className="h-3.5 w-3.5 text-gray-400" />
                  {mentor.email}
                </span>
                {mentor.phone && (
                  <span className="flex items-center gap-1.5 text-sm text-gray-600">
                    <Phone className="h-3.5 w-3.5 text-gray-400" />
                    {mentor.phone}
                  </span>
                )}
              </div>
            </div>
            <div className="flex-shrink-0 px-3 py-1.5 bg-green-100 text-green-700 rounded-full text-xs font-semibold">
              ? Active
            </div>
          </div>
        ) : (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 flex items-center gap-4">
            <div className="h-12 w-12 rounded-full bg-amber-100 flex items-center justify-center">
              <UserCheck className="h-6 w-6 text-amber-500" />
            </div>
            <div>
              <p className="font-semibold text-amber-800">No mentor assigned yet</p>
              <p className="text-sm text-amber-600 mt-0.5">Your institution admin will assign a mentor shortly. You can start submitting wells in the meantime.</p>
            </div>
          </div>
        )}
      </div>

      {/* Quick Actions / Upload Documents Section */}
      <div>
        <h3 className="text-xl font-bold text-gray-900 mb-5">Upload Documents</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <ActionButton
            icon={<MapPin size={28} />}
            title="Document New Well"
            description="Add photos, location data, and well information"
            onClick={onAddWell}
            color="blue"
          />
          <ActionButton
            icon={<BarChart3 size={28} />}
            title="View All Wells"
            description="See complete submission history and status"
            onClick={onViewAll}
            color="green"
          />
        </div>
      </div>

      {/* Recent Wells Section */}
      <div>
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-xl font-bold text-gray-900">Recent Submissions</h3>
          <button onClick={onViewAll} className="text-blue-600 hover:text-blue-700 font-semibold text-sm">
            View All ?
          </button>
        </div>
        {recentWells.length > 0 ? (
          <div className="space-y-4">
            {recentWells.map((well) => (
              <PremiumWellCard key={well._id} well={well} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No wells submitted yet"
            description="Start by submitting your first well documentation to earn rewards"
            actionLabel="Add New Well"
            onAction={onAddWell}
          />
        )}
      </div>
    </div>
  )
}

// My Wells Tab Content
function MyWellsTabContent({ wells, searchTerm, onSearchChange, selectedFilter, onFilterChange, onAddWell }) {
  return (
    <div className="space-y-6">
      {/* Search and Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-4 top-3.5 text-gray-400" size={20} />
          <input
            type="text"
            placeholder="Search by location, state, district..."
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full pl-12 pr-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
        <div className="flex gap-2">
          <FilterButton
            label="All"
            value="all"
            isActive={selectedFilter === 'all'}
            onClick={() => onFilterChange('all')}
          />
          <FilterButton
            label="Pending"
            value="pending"
            isActive={selectedFilter === 'pending'}
            onClick={() => onFilterChange('pending')}
          />
          <FilterButton
            label="Approved"
            value="approved"
            isActive={selectedFilter === 'approved'}
            onClick={() => onFilterChange('approved')}
          />
        </div>
      </div>

      {/* Wells List */}
      {wells.length > 0 ? (
        <div className="space-y-4">
          {wells.map((well) => (
            <PremiumWellCard key={well._id} well={well} expanded={true} />
          ))}
        </div>
      ) : (
        <EmptyState
          title={searchTerm || selectedFilter !== 'all' ? 'No wells found' : 'No wells submitted yet'}
          description={searchTerm || selectedFilter !== 'all' ? 'Try adjusting your search or filters' : 'Start documenting wells to earn rewards'}
          actionLabel="Add New Well"
          onAction={onAddWell}
        />
      )}
    </div>
  )
}

// Filter Button
function FilterButton({ label, value, isActive, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 rounded-lg font-semibold transition-all ${isActive
          ? 'bg-blue-600 text-white shadow-md'
          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
        }`}
    >
      {label}
    </button>
  )
}

// Premium Well Card
function PremiumWellCard({ well, expanded = false }) {
  const navigate = useNavigate()
  const statusConfig = {
    approved: { color: 'bg-green-100 text-green-800', label: 'Approved ?', icon: '?' },
    pending: { color: 'bg-amber-100 text-amber-800', label: 'Pending Review', icon: '?' },
    rejected: { color: 'bg-red-100 text-red-800', label: 'Rejected', icon: '?' }
  }[well.mentorApprovalStatus] || { color: 'bg-gray-100 text-gray-800', label: 'Unknown', icon: '?' }

  const thumb = well.images?.[0]
  const thumbUrl = resolveMediaUrl(thumb)

  const normalizedAddress = String(well.address || '').trim()
  const sanitizedAddress = (normalizedAddress === '/' || normalizedAddress === ',') ? '' : normalizedAddress

  const locationParts = [well.district, well.state]
    .map((value) => String(value || '').trim())
    .filter(Boolean)

  const addressParts = sanitizedAddress
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)

  const coordinatesText = (
    Number.isFinite(Number(well.latitude)) && Number.isFinite(Number(well.longitude))
      ? `${Number(well.latitude).toFixed(4)}, ${Number(well.longitude).toFixed(4)}`
      : ''
  )

  const locationText = locationParts.length > 0
    ? locationParts.join(', ')
    : (addressParts.slice(0, 2).join(', ') || coordinatesText || 'Address pending')

  const addressText = sanitizedAddress || 'Not provided'

  return (
    <div
      className="border border-gray-200 rounded-xl overflow-hidden hover:shadow-lg hover:border-blue-300 transition-all duration-300 bg-gradient-to-br from-white to-gray-50 cursor-pointer"
      onClick={() => navigate(`/wells/${well._id}`)}
    >
      {thumbUrl && (
        <div className="w-full h-40 overflow-hidden bg-gray-100">
          <img
            src={thumbUrl}
            alt="Well"
            className="w-full h-full object-cover"
            onError={(e) => { e.currentTarget.style.display = 'none' }}
          />
        </div>
      )}
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-2 h-2 bg-blue-600 rounded-full"></div>
              <h4 className="font-bold text-gray-900">Well ID: {well._id?.slice(-6).toUpperCase()}</h4>
            </div>
            <p className="text-gray-600 text-sm mb-2">
              ?? {locationText}
            </p>
            {expanded && (
              <>
                <p className="text-gray-600 text-sm mb-1">
                  Address: {addressText.length > 60 ? `${addressText.substring(0, 60)}...` : addressText}
                </p>
                <p className="text-gray-500 text-xs">Type: {well.wellType} � Usage: {well.primaryUsage}</p>
              </>
            )}
            <p className="text-gray-500 text-xs mt-2">
              ?? {new Date(well.createdAt).toLocaleDateString('en-IN', {
                year: 'numeric',
                month: 'short',
                day: 'numeric'
              })}
            </p>
          </div>
          <span className={`px-4 py-2 rounded-lg text-sm font-bold whitespace-nowrap ${statusConfig.color}`}>
            {statusConfig.icon} {statusConfig.label}
          </span>
        </div>
      </div>
    </div>
  )
}

// Action Button
function ActionButton({ icon, title, description, onClick, color }) {
  const colorClasses = {
    blue: 'bg-blue-50 hover:bg-blue-100 border-blue-200 text-blue-600',
    green: 'bg-green-50 hover:bg-green-100 border-green-200 text-green-600',
    purple: 'bg-purple-50 hover:bg-purple-100 border-purple-200 text-purple-600'
  }[color]

  return (
    <button
      onClick={onClick}
      className={`p-6 rounded-xl border-2 text-left transition-all duration-300 ${colorClasses} hover:shadow-lg group`}
    >
      <div className="mb-4 group-hover:scale-110 transition-transform">{icon}</div>
      <h4 className="font-bold text-gray-900">{title}</h4>
      <p className="text-sm text-gray-600 mt-1">{description}</p>
    </button>
  )
}

// Honorarium Tab Content
function HonorariumTabContent({ stats }) {
  const earningsPercentage = (stats.approvedWells / 5) * 100

  return (
    <div className="space-y-8">
      {/* Earnings Overview */}
      <div className="bg-gradient-to-br from-purple-50 via-blue-50 to-purple-100 rounded-2xl border border-purple-200/50 p-8">
        <h3 className="text-2xl font-bold text-gray-900 mb-8">Earnings & Rewards</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
          <div className="text-center">
            <p className="text-gray-600 font-semibold mb-2">Total Approved</p>
            <p className="text-4xl font-bold text-purple-600">{stats.approvedWells}</p>
            <p className="text-sm text-gray-600 mt-2">of 5 wells</p>
          </div>
          <div className="text-center">
            <p className="text-gray-600 font-semibold mb-2">Per Approval</p>
            <p className="text-4xl font-bold text-blue-600">?{stats.earningsPerApproval}</p>
            <p className="text-sm text-gray-600 mt-2">per well</p>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-8">
          <div className="flex items-center justify-between mb-3">
            <p className="font-semibold text-gray-900">Approval Progress</p>
            <span className="text-sm font-bold text-blue-600">{earningsPercentage.toFixed(0)}%</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
            <div
              className="bg-gradient-to-r from-blue-600 to-purple-600 h-full rounded-full transition-all duration-500"
              style={{ width: `${earningsPercentage}%` }}
            ></div>
          </div>
        </div>
      </div>

      {/* How It Works */}
      <div className="bg-white rounded-2xl border border-gray-200 p-8">
        <h4 className="text-xl font-bold text-gray-900 mb-6">How Earnings Work</h4>
        <div className="space-y-4">
          <StepItem
            number="1"
            title="Submit Well Documentation"
            description="Add photos, location data, and well information"
          />
          <StepItem
            number="2"
            title="Mentor Reviews Submission"
            description="Your assigned mentor validates the documentation"
          />
          <StepItem
            number="3"
            title="Get Approved"
            description="Upon approval, ?200 is credited instantly"
          />
          <StepItem
            number="4"
            title="Earn & Withdraw"
            description="Track earnings and withdraw to your account"
          />
        </div>
      </div>

      {/* Tips Section */}
      <div className="bg-blue-50 border border-blue-200 rounded-2xl p-8">
        <h4 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
          <AlertCircle className="text-blue-600" size={24} />
          Tips to Maximize Earnings
        </h4>
        <ul className="space-y-3 text-gray-700">
          <li className="flex gap-3">
            <span className="text-blue-600 font-bold">�</span>
            <span>Take clear, well-lit photos of the well from multiple angles</span>
          </li>
          <li className="flex gap-3">
            <span className="text-blue-600 font-bold">�</span>
            <span>Provide accurate location using GPS coordinates</span>
          </li>
          <li className="flex gap-3">
            <span className="text-blue-600 font-bold">�</span>
            <span>Include detailed community notes about water quality and usage</span>
          </li>
          <li className="flex gap-3">
            <span className="text-blue-600 font-bold">�</span>
            <span>Complete all required fields for faster approval</span>
          </li>
        </ul>
      </div>
    </div>
  )
}

// Step Item
function StepItem({ number, title, description }) {
  return (
    <div className="flex gap-4">
      <div className="flex-shrink-0">
        <div className="flex items-center justify-center w-10 h-10 rounded-full bg-blue-600 text-white font-bold">
          {number}
        </div>
      </div>
      <div>
        <h5 className="font-bold text-gray-900">{title}</h5>
        <p className="text-gray-600 text-sm mt-1">{description}</p>
      </div>
    </div>
  )
}

// Empty State
function EmptyState({ title, description, actionLabel, onAction }) {
  return (
    <div className="text-center py-16">
      <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-6">
        <TrendingUp className="text-gray-400" size={40} />
      </div>
      <h3 className="text-xl font-bold text-gray-900 mb-2">{title}</h3>
      <p className="text-gray-600 mb-8">{description}</p>
      <button
        onClick={onAction}
        className="px-8 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-all duration-200 shadow-md hover:shadow-lg"
      >
        {actionLabel}
      </button>
    </div>
  )
}
