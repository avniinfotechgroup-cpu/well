import { useState, useEffect } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useAPI } from '../../hooks/useAPI'
import { dashboardAPI } from '../../services/api'
import { LoadingSpinner } from '../../components/ui/LoadingSpinner'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { 
  BarChart3, 
  TrendingUp, 
  Globe, 
  Target, 
  Download,
  RefreshCw,
  AlertCircle,
  MapPin,
  Users,
  UserCheck,
  GraduationCap,
  DollarSign
} from 'lucide-react'

export default function Analytics() {
  const { user } = useAuth()
  const [analyticsData, setAnalyticsData] = useState(null)
  const [selectedView, setSelectedView] = useState('overview')
  const [timeRange, setTimeRange] = useState('30d')
  const { loading, error, execute } = useAPI()

  useEffect(() => {
    loadAnalytics()
  }, [selectedView, timeRange])

  const loadAnalytics = async () => {
    const result = await execute(() => dashboardAPI.getAdminAnalytics({ timeRange }))
    if (result.success) {
      setAnalyticsData(result.data.data)
    }
  }

  if (loading && !analyticsData) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (error && !analyticsData) {
    return (
      <div className="text-center py-12">
        <AlertCircle className="mx-auto h-12 w-12 text-red-400" />
        <h3 className="mt-2 text-sm font-medium text-gray-900">Error loading analytics</h3>
        <p className="mt-1 text-sm text-gray-500">{error}</p>
        <Button onClick={loadAnalytics} className="mt-4">
          Try Again
        </Button>
      </div>
    )
  }

  const stats = analyticsData || {
    totalWells: 0,
    targetWells: 10000,
    totalStudents: 0,
    activeStudents: 0,
    totalMentors: 0,
    activeMentors: 0,
    totalHonorarium: 0,
    monthlyGrowth: 0,
    geographicDistribution: [],
    wellTypeDistribution: [],
    timelineData: [],
    performanceMetrics: {}
  }

  const progressPercentage = (stats.totalWells / stats.targetWells) * 100
  const usersData = stats.users || stats.analytics?.users || {}
  const totalStudents = stats.totalStudents ?? usersData.students?.total ?? 0
  const activeStudents = stats.activeStudents ?? usersData.students?.active ?? 0
  const totalMentors = stats.totalMentors ?? usersData.mentors?.total ?? 0
  const activeMentors = stats.activeMentors ?? usersData.mentors?.active ?? 0

  const views = [
    { key: 'overview', label: 'Overview', icon: BarChart3 },
    { key: 'geographic', label: 'Geographic', icon: Globe },
    { key: 'performance', label: 'Performance', icon: TrendingUp },
    { key: 'financial', label: 'Financial', icon: DollarSign }
  ]

  const timeRanges = [
    { key: '7d', label: 'Last 7 days' },
    { key: '30d', label: 'Last 30 days' },
    { key: '90d', label: 'Last 90 days' },
    { key: '1y', label: 'Last year' }
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="md:flex md:items-center md:justify-between">
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-bold leading-7 text-gray-900 sm:truncate sm:text-3xl sm:tracking-tight">
            Analytics Dashboard
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Comprehensive system analytics and performance metrics
          </p>
        </div>
        <div className="mt-4 flex space-x-3 md:ml-4 md:mt-0">
          <select
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value)}
            className="block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm rounded-md"
          >
            {timeRanges.map((range) => (
              <option key={range.key} value={range.key}>
                {range.label}
              </option>
            ))}
          </select>
          <Button onClick={loadAnalytics} variant="outline">
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
          <Button variant="outline">
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>
        </div>
      </div>

      {/* View Tabs */}
      <div className="border-b border-gray-200">
        <nav className="-mb-px flex space-x-8">
          {views.map((view) => (
            <button
              key={view.key}
              onClick={() => setSelectedView(view.key)}
              className={`whitespace-nowrap py-2 px-1 border-b-2 font-medium text-sm flex items-center ${
                selectedView === view.key
                  ? 'border-primary-500 text-primary-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <view.icon className="mr-2 h-4 w-4" />
              {view.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Overview Tab */}
      {selectedView === 'overview' && (
        <div className="space-y-6">
          {/* Key Metrics */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="overflow-hidden">
              <div className="p-5">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <div className="inline-flex items-center justify-center p-3 bg-blue-50 rounded-md">
                      <MapPin className="h-6 w-6 text-blue-600" />
                    </div>
                  </div>
                  <div className="ml-5 w-0 flex-1">
                    <dl>
                      <dt className="text-sm font-medium text-gray-500 truncate">
                        Total Wells
                      </dt>
                      <dd className="text-lg font-medium text-gray-900">
                        {stats.totalWells.toLocaleString()}
                      </dd>
                    </dl>
                  </div>
                </div>
                <div className="mt-3">
                  <p className="text-sm text-gray-500">
                    {progressPercentage.toFixed(1)}% of 10,000 target
                  </p>
                </div>
              </div>
            </Card>

            <Card className="overflow-hidden">
              <div className="p-5">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <div className="inline-flex items-center justify-center p-3 bg-green-50 rounded-md">
                      <GraduationCap className="h-6 w-6 text-green-600" />
                    </div>
                  </div>
                  <div className="ml-5 w-0 flex-1">
                    <dl>
                      <dt className="text-sm font-medium text-gray-500 truncate">
                        Active Students
                      </dt>
                      <dd className="text-lg font-medium text-gray-900">
                        {activeStudents}
                      </dd>
                    </dl>
                  </div>
                </div>
                <div className="mt-3">
                  <p className="text-sm text-gray-500">
                    {totalStudents} total students
                  </p>
                </div>
              </div>
            </Card>

            <Card className="overflow-hidden">
              <div className="p-5">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <div className="inline-flex items-center justify-center p-3 bg-blue-50 rounded-md">
                      <UserCheck className="h-6 w-6 text-blue-600" />
                    </div>
                  </div>
                  <div className="ml-5 w-0 flex-1">
                    <dl>
                      <dt className="text-sm font-medium text-gray-500 truncate">
                        Active Mentors
                      </dt>
                      <dd className="text-lg font-medium text-gray-900">
                        {activeMentors}
                      </dd>
                    </dl>
                  </div>
                </div>
                <div className="mt-3">
                  <p className="text-sm text-gray-500">
                    {totalMentors} total mentors
                  </p>
                </div>
              </div>
            </Card>

            <Card className="overflow-hidden">
              <div className="p-5">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <div className="inline-flex items-center justify-center p-3 bg-purple-50 rounded-md">
                      <DollarSign className="h-6 w-6 text-purple-600" />
                    </div>
                  </div>
                  <div className="ml-5 w-0 flex-1">
                    <dl>
                      <dt className="text-sm font-medium text-gray-500 truncate">
                        Total Honorarium
                      </dt>
                      <dd className="text-lg font-medium text-gray-900">
                        ₹{stats.totalHonorarium.toLocaleString()}
                      </dd>
                    </dl>
                  </div>
                </div>
                <div className="mt-3">
                  <p className="text-sm text-gray-500">
                    Paid to participants
                  </p>
                </div>
              </div>
            </Card>

            <Card className="overflow-hidden">
              <div className="p-5">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <div className="inline-flex items-center justify-center p-3 bg-yellow-50 rounded-md">
                      <TrendingUp className="h-6 w-6 text-yellow-600" />
                    </div>
                  </div>
                  <div className="ml-5 w-0 flex-1">
                    <dl>
                      <dt className="text-sm font-medium text-gray-500 truncate">
                        Monthly Growth
                      </dt>
                      <dd className="text-lg font-medium text-gray-900">
                        +{stats.monthlyGrowth}%
                      </dd>
                    </dl>
                  </div>
                </div>
                <div className="mt-3">
                  <p className="text-sm text-gray-500">
                    Compared to last month
                  </p>
                </div>
              </div>
            </Card>
          </div>

          {/* Progress Chart */}
          <Card>
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-medium text-gray-900">
                  Progress Toward Target
                </h3>
                <div className="flex items-center space-x-2">
                  <Target className="h-5 w-5 text-primary-600" />
                  <span className="text-sm font-medium text-gray-900">
                    {progressPercentage.toFixed(1)}% Complete
                  </span>
                </div>
              </div>
              
              <div className="space-y-4">
                <div className="bg-gray-200 rounded-full h-4">
                  <div 
                    className="bg-primary-600 h-4 rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(progressPercentage, 100)}%` }}
                  />
                </div>
                
                <div className="flex justify-between text-sm text-gray-600">
                  <span>0 wells</span>
                  <span className="font-medium">
                    {(stats.targetWells - stats.totalWells).toLocaleString()} remaining
                  </span>
                  <span>10,000 wells</span>
                </div>
              </div>
            </div>
          </Card>

          {/* Timeline Chart Placeholder */}
          <Card>
            <div className="p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">
                Submission Timeline ({timeRange})
              </h3>
              <div className="bg-gray-50 rounded-lg h-64 flex items-center justify-center">
                <div className="text-center">
                  <BarChart3 className="mx-auto h-12 w-12 text-gray-400" />
                  <p className="mt-2 text-sm text-gray-500">
                    Timeline chart will be implemented with Recharts
                  </p>
                  <p className="text-xs text-gray-400">
                    Showing daily/weekly submission trends
                  </p>
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Geographic Tab */}
      {selectedView === 'geographic' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* State-wise Distribution */}
            <Card>
              <div className="p-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">
                  State-wise Distribution
                </h3>
                <div className="space-y-3">
                  {[
                    { state: 'Maharashtra', wells: 2450, percentage: 24.5 },
                    { state: 'Uttar Pradesh', wells: 1890, percentage: 18.9 },
                    { state: 'Karnataka', wells: 1234, percentage: 12.3 },
                    { state: 'Tamil Nadu', wells: 987, percentage: 9.8 },
                    { state: 'Gujarat', wells: 756, percentage: 7.5 }
                  ].map((item, index) => (
                    <div key={index} className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <Globe className="h-4 w-4 text-blue-500" />
                        <span className="text-sm font-medium text-gray-900">{item.state}</span>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-medium text-gray-900">{item.wells} wells</div>
                        <div className="w-20 bg-gray-200 rounded-full h-1.5">
                          <div 
                            className="bg-blue-600 h-1.5 rounded-full" 
                            style={{ width: `${item.percentage * 4}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            {/* Heatmap Placeholder */}
            <Card>
              <div className="p-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">
                  Geographic Heatmap
                </h3>
                <div className="bg-gray-50 rounded-lg h-64 flex items-center justify-center">
                  <div className="text-center">
                    <MapPin className="mx-auto h-12 w-12 text-gray-400" />
                    <p className="mt-2 text-sm text-gray-500">
                      Interactive map will be implemented
                    </p>
                    <p className="text-xs text-gray-400">
                      Showing well density across India
                    </p>
                  </div>
                </div>
              </div>
            </Card>
          </div>

          {/* Well Type Distribution */}
          <Card>
            <div className="p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">
                Well Type Distribution
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                {[
                  { type: 'Tube Well', count: 3456, color: 'bg-blue-500' },
                  { type: 'Open Well', count: 2134, color: 'bg-green-500' },
                  { type: 'Bore Well', count: 1876, color: 'bg-purple-500' },
                  { type: 'Hand Pump', count: 1234, color: 'bg-yellow-500' }
                ].map((item, index) => (
                  <div key={index} className="text-center">
                    <div className={`w-16 h-16 ${item.color} rounded-full mx-auto mb-2 flex items-center justify-center`}>
                      <span className="text-white font-bold text-lg">{item.count.toString().slice(0, 1)}K</span>
                    </div>
                    <h4 className="text-sm font-medium text-gray-900">{item.type}</h4>
                    <p className="text-xs text-gray-500">{item.count} wells</p>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Performance Tab */}
      {selectedView === 'performance' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Mentor Performance */}
            <Card>
              <div className="p-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">
                  Top Performing Mentors
                </h3>
                <div className="space-y-3">
                  {[
                    { name: 'Dr. Rajesh Kumar', approved: 145, students: 10, avgTime: '2.3 days' },
                    { name: 'Prof. Priya Sharma', approved: 132, students: 9, avgTime: '1.8 days' },
                    { name: 'Dr. Amit Patel', approved: 128, students: 10, avgTime: '2.1 days' }
                  ].map((mentor, index) => (
                    <div key={index} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                      <div>
                        <h4 className="text-sm font-medium text-gray-900">{mentor.name}</h4>
                        <p className="text-xs text-gray-500">{mentor.students} students • Avg: {mentor.avgTime}</p>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-medium text-green-600">{mentor.approved} approved</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            {/* System Performance */}
            <Card>
              <div className="p-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">
                  System Performance
                </h3>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Average Review Time</span>
                    <span className="text-sm font-medium text-gray-900">2.1 days</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Approval Rate</span>
                    <span className="text-sm font-medium text-green-600">87.3%</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">API Response Time</span>
                    <span className="text-sm font-medium text-gray-900">125ms</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">System Uptime</span>
                    <span className="text-sm font-medium text-green-600">99.8%</span>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* Financial Tab */}
      {selectedView === 'financial' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card>
              <div className="p-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">
                  Student Honorarium
                </h3>
                <div className="text-center">
                  <div className="text-3xl font-bold text-green-600">₹{(stats.totalWells * 200).toLocaleString()}</div>
                  <p className="text-sm text-gray-500">Total paid to students</p>
                  <p className="text-xs text-gray-400 mt-1">₹200 per approved well</p>
                </div>
              </div>
            </Card>

            <Card>
              <div className="p-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">
                  Mentor Honorarium
                </h3>
                <div className="text-center">
                  <div className="text-3xl font-bold text-blue-600">₹{Math.floor(stats.totalWells / 10) * 2000}</div>
                  <p className="text-sm text-gray-500">Total paid to mentors</p>
                  <p className="text-xs text-gray-400 mt-1">₹2000 per 10 approved wells</p>
                </div>
              </div>
            </Card>

            <Card>
              <div className="p-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">
                  Total Program Cost
                </h3>
                <div className="text-center">
                  <div className="text-3xl font-bold text-purple-600">₹{stats.totalHonorarium.toLocaleString()}</div>
                  <p className="text-sm text-gray-500">Combined honorarium</p>
                  <p className="text-xs text-gray-400 mt-1">Students + Mentors</p>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}
