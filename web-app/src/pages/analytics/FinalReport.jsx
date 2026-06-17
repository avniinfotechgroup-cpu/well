import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Download, FileSpreadsheet, Loader2, RefreshCw, ArrowLeft } from 'lucide-react'
import toast from 'react-hot-toast'
import { adminAPI } from '../../services/api'
import { getDisplayStateName } from '../../utils/indianStates'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'

const metricCards = [
  { key: 'totalUser', label: 'Total Users', tone: 'bg-slate-100 border-slate-400' },
  { key: 'totalStudent', label: 'Total Student', tone: 'bg-orange-100 border-orange-400' },
  { key: 'totalMentor', label: 'Total Mentor', tone: 'bg-green-100 border-green-400' },
  { key: 'totalOnboardedMentor', label: 'Total On-boarded Mentor', tone: 'bg-pink-100 border-pink-400' },
  { key: 'totalWell', label: 'Total Wells', tone: 'bg-blue-100 border-blue-400' },
  { key: 'totalUploadedWells', label: 'Uploaded Wells', tone: 'bg-indigo-100 border-indigo-400' },
  { key: 'totalPendingWells', label: 'Pending Wells', tone: 'bg-yellow-100 border-yellow-400' },
  { key: 'totalApprovedWells', label: 'Approved Wells', tone: 'bg-emerald-100 border-emerald-400' },
  { key: 'totalRejectedWells', label: 'Rejected Wells', tone: 'bg-red-100 border-red-400' },
  { key: 'totalAssignedStudents', label: 'Assigned Students', tone: 'bg-cyan-100 border-cyan-400' },
  { key: 'totalUnassignedStudents', label: 'Unassigned Students', tone: 'bg-purple-100 border-purple-400' }
]

const formatNumber = (value) => Number(value || 0).toLocaleString('en-IN')

export default function FinalReport() {
  const [loading, setLoading] = useState(true)
  const [downloading, setDownloading] = useState(false)
  const [report, setReport] = useState(null)
  const [selectedState, setSelectedState] = useState('__ALL__')
  const [searchParams] = useSearchParams()
  const institutionId = searchParams.get('institutionId') || ''

  const states = report?.states || []

  useEffect(() => {
    loadReport()
  }, [])

  const loadReport = async (state = selectedState) => {
    setLoading(true)
    try {
      const params = {}
      if (state && state !== '__ALL__') params.state = state
      if (institutionId && institutionId !== 'all') params.institutionId = institutionId
      const res = await adminAPI.getFinalReport(params)
      const data = res.data?.data || {}
      setReport(data)
      setSelectedState(data.state_value || state || '__ALL__')
    } catch (error) {
      console.error('Failed to load final report:', error)
      toast.error(error.response?.data?.message || 'Failed to load final report')
    } finally {
      setLoading(false)
    }
  }

  const downloadExcel = async () => {
    setDownloading(true)
    try {
      const params = {}
      if (selectedState && selectedState !== '__ALL__') params.state = selectedState
      if (institutionId && institutionId !== 'all') params.institutionId = institutionId

      const response = await adminAPI.exportFinalReport(params)
      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      })
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      const stateSlug = (selectedState && selectedState !== '__ALL__' ? selectedState : 'all-over').toLowerCase().replace(/\s+/g, '-')
      link.href = url
      link.download = `final-report-${stateSlug}-${new Date().toISOString().slice(0, 10)}.xlsx`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      toast.success('Final report downloaded')
    } catch (error) {
      console.error('Failed to download final report:', error)
      toast.error(error.response?.data?.message || 'Failed to download final report')
    } finally {
      setDownloading(false)
    }
  }

  const handleStateChange = (event) => {
    const nextState = event.target.value
    setSelectedState(nextState)
    loadReport(nextState)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/reports" className="inline-flex items-center text-sm font-medium text-blue-700 hover:text-blue-800">
            <ArrowLeft className="h-4 w-4 mr-1" />
            Reports
          </Link>
          <h2 className="mt-2 text-2xl font-bold text-gray-900">Final Report</h2>
          <p className="mt-1 text-sm text-gray-500">State-wise final gig, mentor, student and connection report.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => loadReport()} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <RefreshCw className="h-4 w-4 mr-2" />}
            Refresh
          </Button>
          <Button size="sm" onClick={downloadExcel} disabled={loading || downloading || !report}>
            {downloading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Download className="h-4 w-4 mr-2" />}
            Download .xlsx
          </Button>
        </div>
      </div>

      <Card>
        <div className="p-4 flex flex-wrap items-center gap-3">
          <FileSpreadsheet className="h-5 w-5 text-blue-700" />
          <label className="text-sm font-semibold text-gray-800" htmlFor="final-report-state">Select State</label>
          <select
            id="final-report-state"
            value={selectedState}
            onChange={handleStateChange}
            disabled={loading || !states.length}
            className="min-w-[280px] flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {states.length === 0 ? (
              <option value="">No states found</option>
            ) : states.map(state => (
              <option key={state} value={state === 'ALL OVER' ? '__ALL__' : state}>
                {state === 'ALL OVER' ? 'All Over' : getDisplayStateName(state)}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-gray-500">
          <Loader2 className="h-6 w-6 animate-spin mr-2" />
          Loading final report...
        </div>
      ) : (
        <>
          <div className="text-center">
            <span className="inline-flex rounded-lg border border-blue-200 bg-white px-5 py-2 text-xl font-bold text-gray-900 shadow-sm">
              {report?.state_name === 'ALL OVER' ? 'All Over' : (report?.state_name || 'STATE')}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {metricCards.map(card => (
              <div key={card.key} className={`rounded-md border p-4 text-center ${card.tone}`}>
                <p className="text-xs font-bold text-blue-800">{card.label}</p>
                <p className="mt-3 text-2xl font-bold text-black">{formatNumber(report?.[card.key])}</p>
              </div>
            ))}
          </div>

        </>
      )}
    </div>
  )
}
