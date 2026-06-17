import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '../../hooks/useAuth'
import { useAPI } from '../../hooks/useAPI'
import { dashboardAPI, wellsAPI } from '../../services/api'
import { LoadingSpinner } from '../../components/ui/LoadingSpinner'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import {
  BarChart3, CheckCircle, Clock, AlertCircle, TrendingUp, Users,
  MapPin, Award, DollarSign, Activity, Zap, Target, RefreshCw
} from 'lucide-react'
import { Link } from 'react-router-dom'

export default function OverallAnalysis() {
  const { user } = useAuth()
  const { loading, execute } = useAPI()
  
  const [dashboardData, setDashboardData] = useState(null)
  const [analysisData, setAnalysisData] = useState({
    totalWells: 0,
    approved: 0,
    pending: 0,
    rejected: 0,
    approvalRate: 0,
    totalStudents: 0,
    activeStudents: 0,
    totalEarned: 0,
    batches: 0,
    avgReviewTime: 0,
  })

  useEffect(() => {
    loadAnalysis()
  }, [])

  const loadAnalysis = async () => {
    const result = await execute(() => dashboardAPI.getMentorDashboard(user._id))
    console.log('🔍 OverallAnalysis - API Response:', result)
    if (result.success) {
      // Backend returns { success, data: { success, message, data: { dashboard } } }
      const data = result.data?.data?.dashboard
      console.log('🔍 OverallAnalysis - Dashboard data:', data)
      setDashboardData(data)
      
      const wells = data?.wells || {}
      const students = data?.students || {}
      const honorarium = data?.honorarium || {}
      const workload = data?.workload || {}
      
      console.log('🔍 OverallAnalysis - Parsed:', { wells, students, honorarium, workload })
      
      setAnalysisData({
        totalWells: (wells.approved || 0) + (wells.pending || 0) + (wells.rejected || 0),
        approved: wells.approved || 0,
        pending: wells.pending || 0,
        rejected: wells.rejected || 0,
        approvalRate: workload.approvalRate || 0,
        totalStudents: students.total || 0,
        activeStudents: students.active || 0,
        totalEarned: honorarium.totalEarned || 0,
        batches: honorarium.batchCount || 0,
        avgReviewTime: workload.avgReviewTime || 0,
      })
    }
  }

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 }
    }
  }

  const cardVariants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0, transition: { duration: 0.3 } }
  }

  if (loading && !dashboardData) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="md:flex md:items-center md:justify-between"
      >
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <BarChart3 className="h-7 w-7 text-primary-600" />
            Overall Analysis
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Comprehensive review statistics and performance metrics
          </p>
        </div>
        <div className="flex gap-2 mt-4 md:mt-0">
          <Button variant="outline" onClick={loadAnalysis} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Link to="/wells/review">
            <Button>
              <Clock className="mr-2 h-4 w-4" />
              Review Wells ({analysisData.pending})
            </Button>
          </Link>
        </div>
      </motion.div>

      <motion.div variants={containerVariants} initial="hidden" animate="show" className="space-y-6">
        {/* Main Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Approved Wells */}
          <motion.div variants={cardVariants}>
            <Card className="bg-gradient-to-br from-green-50 to-white border-green-200">
              <div className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <CheckCircle className="h-12 w-12 text-green-600" />
                  <div className="text-right">
                    <p className="text-4xl font-bold text-green-700">{analysisData.approved}</p>
                  </div>
                </div>
                <h3 className="text-lg font-semibold text-green-900">Approved Wells</h3>
                <p className="text-sm text-green-600 mt-1">Ready for admin review</p>
                <div className="mt-4 pt-4 border-t border-green-200">
                  <div className="flex justify-between text-sm">
                    <span className="text-green-700">Admin Approved</span>
                    <span className="font-semibold text-green-900">-</span>
                  </div>
                </div>
              </div>
            </Card>
          </motion.div>

          {/* Pending Reviews */}
          <motion.div variants={cardVariants}>
            <Card className="bg-gradient-to-br from-yellow-50 to-white border-yellow-200">
              <div className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <Clock className="h-12 w-12 text-yellow-600" />
                  <div className="text-right">
                    <p className="text-4xl font-bold text-yellow-700">{analysisData.pending}</p>
                  </div>
                </div>
                <h3 className="text-lg font-semibold text-yellow-900">Pending Reviews</h3>
                <p className="text-sm text-yellow-600 mt-1">Awaiting your action</p>
                <div className="mt-4 pt-4 border-t border-yellow-200">
                  <div className="flex justify-between text-sm">
                    <span className="text-yellow-700">Avg Review Time</span>
                    <span className="font-semibold text-yellow-900">
                      {analysisData.avgReviewTime > 0 ? `${analysisData.avgReviewTime}h` : 'N/A'}
                    </span>
                  </div>
                </div>
              </div>
            </Card>
          </motion.div>

          {/* Rejected Wells */}
          <motion.div variants={cardVariants}>
            <Card className="bg-gradient-to-br from-red-50 to-white border-red-200">
              <div className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <AlertCircle className="h-12 w-12 text-red-600" />
                  <div className="text-right">
                    <p className="text-4xl font-bold text-red-700">{analysisData.rejected}</p>
                  </div>
                </div>
                <h3 className="text-lg font-semibold text-red-900">Rejected Wells</h3>
                <p className="text-sm text-red-600 mt-1">Need resubmission</p>
                <div className="mt-4 pt-4 border-t border-red-200">
                  <div className="flex justify-between text-sm">
                    <span className="text-red-700">Rejection Rate</span>
                    <span className="font-semibold text-red-900">
                      {analysisData.totalWells > 0 
                        ? `${((analysisData.rejected / analysisData.totalWells) * 100).toFixed(0)}%` 
                        : '0%'}
                    </span>
                  </div>
                </div>
              </div>
            </Card>
          </motion.div>
        </div>

        {/* Performance Metrics */}
        <motion.div variants={cardVariants}>
          <Card>
            <div className="p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-5 flex items-center gap-2">
                <Target className="h-5 w-5 text-primary-600" />
                Performance Metrics
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                <div className="text-center p-4 bg-blue-50 rounded-lg">
                  <Activity className="h-8 w-8 text-blue-600 mx-auto mb-2" />
                  <p className="text-3xl font-bold text-blue-700">{analysisData.totalWells}</p>
                  <p className="text-sm text-blue-600 mt-1">Total Wells</p>
                </div>
                <div className="text-center p-4 bg-green-50 rounded-lg">
                  <TrendingUp className="h-8 w-8 text-green-600 mx-auto mb-2" />
                  <p className="text-3xl font-bold text-green-700">{analysisData.approvalRate.toFixed(0)}%</p>
                  <p className="text-sm text-green-600 mt-1">Approval Rate</p>
                </div>
                <div className="text-center p-4 bg-purple-50 rounded-lg">
                  <Users className="h-8 w-8 text-purple-600 mx-auto mb-2" />
                  <p className="text-3xl font-bold text-purple-700">{analysisData.activeStudents}/{analysisData.totalStudents}</p>
                  <p className="text-sm text-purple-600 mt-1">Active Students</p>
                </div>
                <div className="text-center p-4 bg-indigo-50 rounded-lg">
                  <Zap className="h-8 w-8 text-indigo-600 mx-auto mb-2" />
                  <p className="text-3xl font-bold text-indigo-700">
                    {analysisData.totalWells > 0 
                      ? ((analysisData.approved / analysisData.totalWells) * 100).toFixed(0)
                      : '0'}%
                  </p>
                  <p className="text-sm text-indigo-600 mt-1">Efficiency</p>
                </div>
              </div>
            </div>
          </Card>
        </motion.div>

        {/* Student Statistics */}
        <div className="grid grid-cols-1 gap-6">
          <motion.div variants={cardVariants}>
            <Card>
              <div className="p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <Users className="h-5 w-5 text-blue-600" />
                  Student Statistics
                </h3>
                <div className="space-y-4">
                  <div className="flex justify-between items-center p-3 bg-blue-50 rounded-lg">
                    <span className="text-sm text-gray-600">Total Students</span>
                    <span className="text-2xl font-bold text-blue-700">{analysisData.totalStudents}</span>
                  </div>
                  <div className="flex justify-between items-center p-3 bg-green-50 rounded-lg">
                    <span className="text-sm text-gray-600">Active Students</span>
                    <span className="text-2xl font-bold text-green-700">{analysisData.activeStudents}</span>
                  </div>
                  <div className="flex justify-between items-center p-3 bg-purple-50 rounded-lg">
                    <span className="text-sm text-gray-600">Capacity</span>
                    <span className="text-2xl font-bold text-purple-700">
                      {Math.round((analysisData.totalStudents / 10) * 100)}%
                    </span>
                  </div>
                  <div className="mt-4 p-3 bg-gray-50 rounded-lg border border-gray-200">
                    <p className="text-xs text-gray-600">
                      {analysisData.totalStudents < 10 
                        ? `You can mentor ${10 - analysisData.totalStudents} more students`
                        : 'Your student capacity is full'}
                    </p>
                  </div>
                </div>
              </div>
            </Card>
          </motion.div>
        </div>

        {/* Quick Actions */}
        <motion.div variants={cardVariants}>
          <Card>
            <div className="p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <Award className="h-5 w-5 text-primary-600" />
                Quick Actions
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Link to="/wells/review" className="block">
                  <Button className="w-full" variant="outline">
                    <Clock className="mr-2 h-4 w-4" />
                    Review Pending Wells ({analysisData.pending})
                  </Button>
                </Link>
                <Link to="/wells/review?status=approved" className="block">
                  <Button className="w-full" variant="outline">
                    <CheckCircle className="mr-2 h-4 w-4 text-green-600" />
                    View Approved ({analysisData.approved})
                  </Button>
                </Link>
                <Link to="/wells/review?status=rejected" className="block">
                  <Button className="w-full" variant="outline">
                    <AlertCircle className="mr-2 h-4 w-4 text-red-600" />
                    View Rejected ({analysisData.rejected})
                  </Button>
                </Link>
              </div>
            </div>
          </Card>
        </motion.div>
      </motion.div>
    </div>
  )
}
