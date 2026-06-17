import { useState, useEffect } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { honorariumAPI } from '../../services/api'
import { Card } from '../../components/ui/Card'
import {
  IndianRupee, TrendingUp, Clock, CheckCircle,
  RefreshCw, AlertCircle, FileText
} from 'lucide-react'
import toast from 'react-hot-toast'

function StatusBadge({ status }) {
  const map = {
    pending:   'bg-amber-100 text-amber-800',
    processed: 'bg-blue-100 text-blue-800',
    paid:      'bg-green-100 text-green-800',
  }
  const cls = map[status?.toLowerCase()] || 'bg-gray-100 text-gray-700'
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${cls}`}>
      {status || 'Unknown'}
    </span>
  )
}

export default function HonorariumDashboard() {
  const { user } = useAuth()
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]   = useState(null)

  const fetchSummary = async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await honorariumAPI.getSummary()
      setSummary(res.data?.summary || res.data?.data?.summary || null)
    } catch (err) {
      console.error('Honorarium fetch error:', err)
      setError('Failed to load honorarium data.')
      toast.error('Could not load honorarium data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchSummary() }, [])

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader onRefresh={fetchSummary} refreshing={false} />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map(i => (
            <div key={i} className="bg-white rounded-xl border border-gray-200 p-6 animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-1/2 mb-4" />
              <div className="h-8 bg-gray-200 rounded w-1/3" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader onRefresh={fetchSummary} refreshing={false} />
        <Card className="p-10 text-center">
          <AlertCircle className="mx-auto h-12 w-12 text-red-400 mb-3" />
          <p className="text-gray-700 font-medium">{error}</p>
          <button
            onClick={fetchSummary}
            className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700"
          >
            Retry
          </button>
        </Card>
      </div>
    )
  }

  const total     = summary?.totalAmount     ?? 0
  const pending   = summary?.pendingAmount   ?? 0
  const approved  = summary?.approvedAmount  ?? 0
  const txCount   = summary?.totalTransactions ?? 0
  const txList    = summary?.transactions    ?? []

  return (
    <div className="space-y-8">
      <PageHeader onRefresh={fetchSummary} refreshing={loading} />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <SummaryCard
          icon={<IndianRupee className="h-6 w-6 text-green-600" />}
          label="Total Earned"
          value={`₹${total.toLocaleString('en-IN')}`}
          sub="All-time honorarium"
          bg="bg-green-50"
          border="border-green-200"
        />
        <SummaryCard
          icon={<Clock className="h-6 w-6 text-amber-600" />}
          label="Pending Payment"
          value={`₹${pending.toLocaleString('en-IN')}`}
          sub="Awaiting disbursement"
          bg="bg-amber-50"
          border="border-amber-200"
        />
        <SummaryCard
          icon={<CheckCircle className="h-6 w-6 text-blue-600" />}
          label="Paid / Processed"
          value={`₹${approved.toLocaleString('en-IN')}`}
          sub={`${txCount} transaction${txCount !== 1 ? 's' : ''} total`}
          bg="bg-blue-50"
          border="border-blue-200"
        />
      </div>

      {/* How it works banner */}
      <div className="bg-gradient-to-r from-purple-50 to-blue-50 border border-purple-200 rounded-xl p-5 flex items-start gap-4">
        <TrendingUp className="h-6 w-6 text-purple-600 flex-shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold text-gray-900">Earn ₹200 per approved well</p>
          <p className="text-sm text-gray-600 mt-1">
            Each well you submit that gets approved by your mentor earns you ₹200. You can submit up
            to 5 wells for a maximum of ₹1,000.
          </p>
        </div>
      </div>

      {/* Transaction History */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <FileText className="h-5 w-5 text-gray-500" />
          <h3 className="text-lg font-bold text-gray-900">Payment History</h3>
        </div>

        {txList.length === 0 ? (
          <Card className="p-10 text-center">
            <IndianRupee className="mx-auto h-12 w-12 text-gray-300 mb-3" />
            <p className="text-gray-500 font-medium">No transactions yet</p>
            <p className="text-sm text-gray-400 mt-1">
              Once your wells are approved, your honorarium will appear here.
            </p>
          </Card>
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <table className="min-w-full divide-y divide-gray-100">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Well</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Description</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Amount</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {txList.map((tx) => (
                  <tr key={tx.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 text-sm font-mono text-gray-700">
                      {tx.wellId ? String(tx.wellId).slice(-6).toUpperCase() : '—'}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600 max-w-xs truncate">
                      {tx.wellAddress || tx.description || '—'}
                    </td>
                    <td className="px-6 py-4 text-sm font-bold text-green-700">
                      ₹{(tx.amount || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="px-6 py-4">
                      <StatusBadge status={tx.status} />
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {tx.createdAt
                        ? new Date(tx.createdAt).toLocaleDateString('en-IN', {
                            year: 'numeric', month: 'short', day: 'numeric'
                          })
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

function PageHeader({ onRefresh, refreshing }) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Honorarium</h2>
        <p className="mt-1 text-sm text-gray-500">Your earnings and payment history</p>
      </div>
      <button
        onClick={onRefresh}
        disabled={refreshing}
        className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
      >
        <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
        Refresh
      </button>
    </div>
  )
}

function SummaryCard({ icon, label, value, sub, bg, border }) {
  return (
    <div className={`rounded-xl border p-6 ${bg} ${border}`}>
      <div className="flex items-center gap-3 mb-3">
        <div className="p-2 bg-white rounded-lg shadow-sm">{icon}</div>
        <p className="text-sm font-semibold text-gray-700">{label}</p>
      </div>
      <p className="text-3xl font-bold text-gray-900">{value}</p>
      <p className="text-xs text-gray-500 mt-1">{sub}</p>
    </div>
  )
}