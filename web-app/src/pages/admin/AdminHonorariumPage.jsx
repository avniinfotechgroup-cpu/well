import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { dashboardAPI, adminAPI, honorariumAPI } from '../../services/api'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import {
  IndianRupee, Users, Clock, CheckCircle, RefreshCw,
  ArrowLeft, AlertCircle, Search, GraduationCap,
  UserCheck, Play, Eye, X, Loader2
} from 'lucide-react'
import toast from 'react-hot-toast'

const ROLE_COPY = {
  student: {
    title: 'Student Payment Status',
    subtitle: 'Select one or more students, then proceed pending honorarium to paid/processed',
    earningLabel: 'Number of Approved Wells',
    personLabel: 'Student',
    empty: 'No students found.',
    roleKey: 'student',
  },
  mentor: {
    title: 'Mentor Payment Status',
    subtitle: 'Mentor honorarium becomes pending only when all 10 assigned students have verified wells',
    earningLabel: 'Mentor Batches',
    personLabel: 'Mentor',
    empty: 'No mentors found.',
    roleKey: 'mentor',
  },
}

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'no_earnings', label: 'No earnings yet' },
  { id: 'earning_started', label: 'Earning started' },
  { id: 'pending', label: 'Pending payment' },
  { id: 'processed', label: 'Paid / processed' },
]

function getEarnedAmount(row) {
  return Number(row.eligibleHonorariumAmount ?? row.totalHonorariumEarned ?? 0)
}

function getPendingAmount(row) {
  return Math.max(0, Number(row.pendingHonorariumAmount || 0))
}

function getSettledHonorariumAmount(row) {
  const earned = getEarnedAmount(row)
  const pending = getPendingAmount(row)
  if (earned > 0) {
    return Math.max(0, earned - pending)
  }

  const settled = Number(row.settledHonorariumAmount)
  if (Number.isFinite(settled) && settled > 0) return settled

  return Math.max(
    Number(row.processedHonorariumAmount || 0),
    Number(row.paidHonorariumAmount || 0)
  )
}

function canProceedRow(row) {
  return getPendingAmount(row) > 0
}

function paymentStatusFor(row) {
  const earned = getEarnedAmount(row)
  const pending = getPendingAmount(row)
  const settled = getSettledHonorariumAmount(row)
  const paid = Number(row.paidHonorariumAmount || 0)

  if (earned <= 0) {
    return { key: 'no_earnings', label: 'No earnings yet', tone: 'slate' }
  }
  if (pending > 0) {
    return { key: 'pending', label: 'Pending payment', tone: 'amber' }
  }
  if (settled > 0) {
    return { key: 'processed', label: 'Paid / processed', tone: paid > 0 ? 'paid' : 'processed' }
  }
  return { key: 'pending', label: 'Pending payment', tone: 'amber' }
}

function formatEligibleSubtitle(eligibleCount, totalCount) {
  return `${eligibleCount} of ${totalCount} eligible for honorarium`
}

function buildRoleSummary(rows, role, financialFallback = {}) {
  const earningRows = rows.filter((row) => getEarnedAmount(row) > 0)
  const totalAmount = rows.reduce((sum, row) => sum + getEarnedAmount(row), 0)
  const pendingAmount = rows.reduce((sum, row) => sum + getPendingAmount(row), 0)
  const processedAmount = Math.max(0, totalAmount - pendingAmount)
  const earningCount = rows.reduce((sum, row) => (
    sum + Number(role === 'student'
      ? row.payableWellsCount ?? row.honorariumTransactionsCount ?? 0
      : row.eligibleMentorBatches ?? row.honorariumBatchesCount ?? 0)
  ), 0)

  return {
    totalAmount: totalAmount || Number(financialFallback.amount || 0),
    pendingAmount,
    processedAmount,
    earningCount: earningCount || Number(role === 'student'
      ? financialFallback.count || 0
      : financialFallback.batches || financialFallback.count || 0),
    noEarningsCount: rows.length - earningRows.length,
  }
}

function StatusBadge({ status }) {
  const map = {
    pending: 'bg-amber-50 text-amber-800 border-amber-200',
    processed: 'bg-blue-50 text-blue-800 border-blue-200',
    paid: 'bg-green-50 text-green-800 border-green-200',
    no_earnings: 'bg-gray-50 text-gray-600 border-gray-200',
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    slate: 'bg-gray-50 text-gray-600 border-gray-200',
  }
  const className = map[status?.tone] || map[status?.key] || map.pending
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${className}`}>
      {status?.label || 'Pending payment'}
    </span>
  )
}

export default function AdminHonorariumPage() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [students, setStudents] = useState([])
  const [mentors, setMentors] = useState([])
  const [financial, setFinancial] = useState(null)
  const [progressStats, setProgressStats] = useState({ approved: 0, total: 0 })
  const [search, setSearch] = useState('')
  const [activeRole, setActiveRole] = useState('student')
  const [paymentFilter, setPaymentFilter] = useState('all')
  const [selectedUserIds, setSelectedUserIds] = useState([])
  const [viewMentorStudents, setViewMentorStudents] = useState(null)

  const loadData = async () => {
    try {
      setLoading(true)
      const [analyticsRes, studentsRes, mentorsRes] = await Promise.allSettled([
        dashboardAPI.getAdminAnalytics(),
        adminAPI.getStudents(),
        adminAPI.getMentors(),
      ])

      if (analyticsRes.status === 'fulfilled') {
        const raw = analyticsRes.value.data?.data?.analytics
        setFinancial(raw?.financial)
        setProgressStats({
          approved: Number(raw?.progress?.approved || 0),
          total: Number(raw?.progress?.total || 0),
        })
      }
      if (studentsRes.status === 'fulfilled') {
        setStudents(studentsRes.value.data?.data?.users || [])
      }
      if (mentorsRes.status === 'fulfilled') {
        setMentors(mentorsRes.value.data?.data?.users || [])
      }
    } catch {
      toast.error('Failed to load honorarium data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadData() }, [])

  useEffect(() => {
    setSelectedUserIds([])
  }, [activeRole])

  const activeRows = activeRole === 'student' ? students : mentors
  const copy = ROLE_COPY[activeRole]
  const studentFinancial = financial?.students || {}
  const mentorFinancial = financial?.mentors || {}
  const studentSummary = useMemo(
    () => buildRoleSummary(students, 'student', studentFinancial),
    [students, studentFinancial]
  )
  const mentorSummary = useMemo(
    () => buildRoleSummary(mentors, 'mentor', mentorFinancial),
    [mentors, mentorFinancial]
  )
  const eligibleStudentsCount = useMemo(
    () => students.filter((row) => getEarnedAmount(row) > 0).length,
    [students]
  )
  const eligibleMentorsCount = useMemo(
    () => mentors.filter((row) => (
      Number(row.eligibleMentorBatches ?? 0) > 0 || getEarnedAmount(row) > 0
    )).length,
    [mentors]
  )
  const roleSummary = activeRole === 'student' ? studentSummary : mentorSummary
  const totalApprovedWells = progressStats.approved
  const payableApprovedWells = studentSummary.earningCount

  const filteredRows = useMemo(() => activeRows.filter((row) => {
    const q = search.trim().toLowerCase()
    const status = paymentStatusFor(row)
    const earned = getEarnedAmount(row)

    const matchesSearch = !q || (
      row.name?.toLowerCase().includes(q) ||
      row.email?.toLowerCase().includes(q) ||
      row.institutionId?.toLowerCase?.().includes(q) ||
      row.institutionName?.toLowerCase?.().includes(q)
    )

    const matchesFilter =
      paymentFilter === 'all' ||
      (paymentFilter === 'no_earnings' && earned <= 0) ||
      (paymentFilter === 'earning_started' && earned > 0) ||
      (paymentFilter === 'pending' && status.key === 'pending') ||
      (paymentFilter === 'processed' && status.key === 'processed')

    return matchesSearch && matchesFilter
  }), [activeRows, paymentFilter, search])

  const selectableRows = useMemo(
    () => filteredRows.filter((row) => canProceedRow(row)),
    [filteredRows]
  )

  const selectedRows = useMemo(
    () => filteredRows.filter((row) => selectedUserIds.includes(String(row._id))),
    [filteredRows, selectedUserIds]
  )

  const selectedPendingTotal = useMemo(
    () => selectedRows.reduce((sum, row) => sum + getPendingAmount(row), 0),
    [selectedRows]
  )

  const allSelectableSelected = selectableRows.length > 0
    && selectableRows.every((row) => selectedUserIds.includes(String(row._id)))

  const toggleUserSelection = (userId) => {
    const id = String(userId)
    setSelectedUserIds((prev) => (
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    ))
  }

  const toggleSelectAllVisible = () => {
    if (allSelectableSelected) {
      const visibleIds = new Set(selectableRows.map((row) => String(row._id)))
      setSelectedUserIds((prev) => prev.filter((id) => !visibleIds.has(id)))
      return
    }

    const merged = new Set([
      ...selectedUserIds,
      ...selectableRows.map((row) => String(row._id)),
    ])
    setSelectedUserIds([...merged])
  }

  const proceedUsers = async (userIds) => {
    const ids = [...new Set(userIds.map((id) => String(id)).filter(Boolean))]
    if (!ids.length) {
      toast.error('Select at least one user with pending honorarium')
      return
    }

    const rows = activeRows.filter((row) => ids.includes(String(row._id)))
    const pendingTotal = rows.reduce((sum, row) => sum + getPendingAmount(row), 0)
    const label = activeRole === 'student' ? 'student(s)' : 'mentor(s)'

    if (pendingTotal <= 0) {
      toast.error('Selected user(s) have no pending honorarium to proceed')
      return
    }

    const confirmed = window.confirm(
      `Proceed pending honorarium for ${ids.length} ${label}?\n\nPending amount: ₹${pendingTotal.toLocaleString('en-IN')}`
    )
    if (!confirmed) return

    try {
      setProcessing(true)
      const response = await honorariumAPI.processSelected({
        userIds: ids,
        userRole: copy.roleKey,
      })
      const result = response?.data?.data || {}
      const processed = Number(result.processed || 0)
      const amount = Number(result.totalAmount || 0)

      if (!processed) {
        toast.error(response?.data?.message || 'No pending honorarium records found')
      } else {
        toast.success(`Proceed completed for ₹${amount.toLocaleString('en-IN')} (${processed} record(s))`)
      }

      setSelectedUserIds((prev) => prev.filter((id) => !ids.includes(id)))
      await loadData()
    } catch (err) {
      toast.error(err.response?.data?.message || err.response?.data?.error || 'Proceed failed')
    } finally {
      setProcessing(false)
    }
  }

  const handleProceedSelected = () => proceedUsers(selectedUserIds)

  const handleProceedOne = (row) => proceedUsers([row._id])

  const openStudentWells = (student) => {
    navigate(`/admin/student-wells?studentId=${student._id}&studentName=${encodeURIComponent(student.name || 'Student')}`)
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader navigate={navigate} onRefresh={loadData} />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white rounded-xl border p-6 animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-1/2 mb-4" />
              <div className="h-8 bg-gray-200 rounded w-1/3" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[1480px] space-y-8">
      <PageHeader navigate={navigate} onRefresh={loadData} />

      <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <RoleToggleCard
            active={activeRole === 'student'}
            icon={<GraduationCap className="h-5 w-5" />}
            title="Students"
            subtitle={formatEligibleSubtitle(eligibleStudentsCount, students.length)}
            amount={studentSummary.totalAmount}
            onClick={() => {
              setActiveRole('student')
              setPaymentFilter('all')
            }}
          />
          <RoleToggleCard
            active={activeRole === 'mentor'}
            icon={<UserCheck className="h-5 w-5" />}
            title="Mentors"
            subtitle={formatEligibleSubtitle(eligibleMentorsCount, mentors.length)}
            amount={mentorSummary.totalAmount}
            onClick={() => {
              setActiveRole('mentor')
              setPaymentFilter('all')
            }}
          />
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <SummaryCard
          icon={<IndianRupee className="h-5 w-5 text-green-600" />}
          bg="bg-green-50" border="border-green-200"
          label="Total Allocated"
          value={`₹${roleSummary.totalAmount.toLocaleString('en-IN')}`}
        />
        <SummaryCard
          icon={<Clock className="h-5 w-5 text-amber-600" />}
          bg="bg-amber-50" border="border-amber-200"
          label="Pending Payment"
          value={`₹${roleSummary.pendingAmount.toLocaleString('en-IN')}`}
        />
        <SummaryCard
          icon={<CheckCircle className="h-5 w-5 text-blue-600" />}
          bg="bg-blue-50" border="border-blue-200"
          label="Paid / Processed"
          value={`₹${roleSummary.processedAmount.toLocaleString('en-IN')}`}
        />
        <SummaryCard
          icon={<Users className="h-5 w-5 text-purple-600" />}
          bg="bg-purple-50" border="border-purple-200"
          label={copy.earningLabel}
          value={activeRole === 'student' ? totalApprovedWells : roleSummary.earningCount}
          helper={activeRole === 'student' && payableApprovedWells !== totalApprovedWells
            ? `${payableApprovedWells} payable for registered students`
            : activeRole === 'student' && payableApprovedWells > 0
              ? `${payableApprovedWells} payable for honorarium`
              : ''}
        />
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <div className="flex items-start justify-between gap-5 flex-wrap p-5 border-b border-gray-100">
          <div>
            <h3 className="text-lg font-bold text-gray-900">{copy.title}</h3>
            <p className="text-sm text-gray-500 mt-1">{copy.subtitle}</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search by name, email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 pr-4 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 w-full sm:w-72"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 bg-gray-50/70 border-b border-gray-100">
          <div className="flex gap-2 overflow-x-auto">
            {FILTERS.map((filter) => (
              <button
                key={filter.id}
                type="button"
                onClick={() => setPaymentFilter(filter.id)}
                className={`whitespace-nowrap rounded-lg border px-3 py-2 text-sm font-semibold transition-colors ${
                  paymentFilter === filter.id
                    ? 'border-primary-600 bg-primary-50 text-primary-700'
                    : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleProceedSelected}
            disabled={processing || selectedUserIds.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {processing
              ? 'Proceeding...'
              : `Proceed Selected (${selectedUserIds.length})`}
            {selectedPendingTotal > 0 ? ` · ₹${selectedPendingTotal.toLocaleString('en-IN')}` : ''}
          </button>
        </div>

        {filteredRows.length === 0 ? (
          <Card className="m-5 p-10 text-center">
            <AlertCircle className="mx-auto h-10 w-10 text-gray-300 mb-3" />
            <p className="text-gray-500">{copy.empty}</p>
          </Card>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    <input
                      type="checkbox"
                      checked={allSelectableSelected}
                      disabled={selectableRows.length === 0 || processing}
                      onChange={toggleSelectAllVisible}
                      className="h-4 w-4 rounded border-gray-300 text-green-600 focus:ring-green-500"
                      title="Select all visible rows with pending honorarium"
                    />
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">#</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Payment Status</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">{copy.personLabel}</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Institution</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    {activeRole === 'student' ? 'Wells Approved' : 'Batches'}
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Allocated</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Pending</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Paid / Processed</th>
                  {activeRole === 'mentor' && (
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Next Batch</th>
                  )}
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredRows.map((row, idx) => {
                  const earned = getEarnedAmount(row)
                  const pending = getPendingAmount(row)
                  const settled = getSettledHonorariumAmount(row)
                  const approved = Number(row.approvedWellsCount ?? 0)
                  const batches = Number(row.eligibleMentorBatches ?? row.honorariumBatchesCount ?? 0)
                  const verifiedStudents = Math.min(
                    Number(row.verifiedStudentsCount ?? 0),
                    10
                  )
                  const studentsRemaining = Number(
                    row.studentsRemainingForBatch ?? Math.max(0, 10 - verifiedStudents)
                  )
                  const nextBatch = activeRole === 'student'
                    ? approved
                    : verifiedStudents
                  const status = paymentStatusFor(row)
                  const rowId = String(row._id)
                  const isSelected = selectedUserIds.includes(rowId)
                  const proceedable = canProceedRow(row)

                  return (
                    <tr key={row._id} className={`transition-colors ${isSelected ? 'bg-green-50/60' : 'hover:bg-gray-50'}`}>
                      <td className="px-5 py-4">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={!proceedable || processing}
                          onChange={() => toggleUserSelection(rowId)}
                          className="h-4 w-4 rounded border-gray-300 text-green-600 focus:ring-green-500 disabled:opacity-40"
                          title={proceedable ? 'Select for proceed' : 'No pending honorarium'}
                        />
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-500">{idx + 1}</td>
                      <td className="px-5 py-4">
                        <StatusBadge status={status} />
                      </td>
                      <td className="px-5 py-4">
                        <p className="text-sm font-semibold text-gray-900">{row.name}</p>
                        <p className="text-xs text-gray-500">{row.email}</p>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-600">
                        {row.institutionName || row.institutionId?.replace(/^AICTE-/i, '') || '—'}
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-700 font-medium">
                        {activeRole === 'student' ? approved : batches}
                      </td>
                      <td className="px-5 py-4 text-sm font-bold text-green-700">
                        {earned > 0 ? `₹${earned.toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td className="px-5 py-4 text-sm font-semibold text-amber-700">
                        {pending > 0 ? `₹${pending.toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td className="px-5 py-4 text-sm font-semibold text-blue-700">
                        {settled > 0 ? `₹${settled.toLocaleString('en-IN')}` : '—'}
                      </td>
                      {activeRole === 'mentor' && (
                        <td className="px-5 py-4">
                          <div className="min-w-40">
                            <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                              <span>{nextBatch}/10 verified students</span>
                              <span>{studentsRemaining} left</span>
                            </div>
                            <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                              <div
                                className="h-full bg-purple-500 rounded-full"
                                style={{ width: `${Math.min(100, (nextBatch / 10) * 100)}%` }}
                              />
                            </div>
                          </div>
                        </td>
                      )}
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap gap-2">
                          {activeRole === 'student' ? (
                            <button
                              type="button"
                              onClick={() => openStudentWells(row)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              View Wells
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setViewMentorStudents(row)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                            >
                              <Users className="h-3.5 w-3.5" />
                              View Students
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleProceedOne(row)}
                            disabled={!proceedable || processing}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-xs font-semibold text-green-700 hover:bg-green-100 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Play className="h-3.5 w-3.5" />
                            Proceed
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {viewMentorStudents && (
        <MentorStudentsModal
          mentor={viewMentorStudents}
          onClose={() => setViewMentorStudents(null)}
          onViewStudentWells={openStudentWells}
        />
      )}
    </div>
  )
}

function MentorStudentsModal({ mentor, onClose, onViewStudentWells }) {
  const [students, setStudents] = useState([])
  const [studentMeta, setStudentMeta] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    setLoading(true)
    setError(null)
    adminAPI.getMentorStudents(mentor._id)
      .then((response) => {
        setStudents(response.data?.data?.students || [])
        setStudentMeta(response.data?.data || null)
      })
      .catch((err) => {
        setError(err.response?.data?.message || 'Failed to load assigned students')
      })
      .finally(() => setLoading(false))
  }, [mentor._id])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="rounded-full bg-blue-100 p-2">
              <UserCheck className="h-4 w-4 text-blue-600" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-gray-900">Assigned Students — {mentor.name}</h2>
              <p className="text-xs text-gray-500">
                {mentor.institutionName || mentor.institutionId || 'No institution'}
                {' · '}
                {studentMeta?.assignedStudentsCount ?? students.length} assigned
                {' · '}
                {studentMeta?.approvedWellsTotal ?? students.reduce((total, student) => total + (Number(student.approvedWells) || 0), 0)} approved wells
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-primary-500" />
            </div>
          ) : error ? (
            <div className="py-10 text-center text-sm text-red-500">{error}</div>
          ) : students.length === 0 ? (
            <div className="py-12 text-center">
              <GraduationCap className="mx-auto mb-3 h-10 w-10 text-gray-200" />
              <p className="text-sm text-gray-500">No students assigned to this mentor</p>
            </div>
          ) : (
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-gray-500">
                  <th className="pb-2 pr-4 font-medium">#</th>
                  <th className="pb-2 pr-4 font-medium">Student</th>
                  <th className="pb-2 pr-4 font-medium">Institution</th>
                  <th className="pb-2 pr-4 text-center font-medium">Total Wells</th>
                  <th className="pb-2 pr-4 text-center font-medium">Approved</th>
                  <th className="pb-2 text-center font-medium">Status</th>
                  <th className="pb-2 pl-4 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student, index) => (
                  <tr key={student._id} className="border-b last:border-0 hover:bg-gray-50">
                    <td className="py-2.5 pr-4 text-xs font-bold text-gray-400">{index + 1}</td>
                    <td className="py-2.5 pr-4">
                      <p className="font-medium text-gray-800">{student.name}</p>
                      <p className="text-xs text-gray-500">{student.email}</p>
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-gray-600">
                      {student.institutionName || student.institutionId?.replace(/^AICTE-/i, '') || '—'}
                    </td>
                    <td className="py-2.5 pr-4 text-center">
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                        {student.totalWells ?? 0}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-center">
                      <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700">
                        {student.approvedWells ?? 0}
                      </span>
                    </td>
                    <td className="py-2.5 text-center">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${student.isActive !== false ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                        {student.isActive !== false ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-2.5 pl-4 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onViewStudentWells(student)}
                      >
                        <Eye className="mr-1.5 h-3.5 w-3.5" />
                        View Wells
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="border-t px-6 py-3 text-right">
          <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  )
}

function PageHeader({ navigate, onRefresh }) {
  return (
    <div className="flex items-center justify-between flex-wrap gap-4">
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate('/dashboard/admin')}
          className="p-2 rounded-lg text-gray-500 hover:bg-gray-100"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Honorarium Payments</h2>
          <p className="text-sm text-gray-500 mt-0.5">Proceed pending honorarium for selected students or mentors</p>
        </div>
      </div>
      <button
        onClick={onRefresh}
        className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
      >
        <RefreshCw className="h-4 w-4" />
        Refresh
      </button>
    </div>
  )
}

function RoleToggleCard({ active, icon, title, subtitle, amount, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-left rounded-xl border p-4 transition-all ${
        active
          ? 'border-primary-500 bg-primary-50 shadow-sm'
          : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={`rounded-lg p-2 ${active ? 'bg-white text-primary-700' : 'bg-gray-100 text-gray-600'}`}>
            {icon}
          </div>
          <div>
            <p className="text-sm font-bold text-gray-900">{title}</p>
            <p className="text-xs text-gray-500">{subtitle}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs font-semibold text-gray-500">Allocated</p>
          <p className="text-lg font-bold text-gray-900">₹{amount.toLocaleString('en-IN')}</p>
        </div>
      </div>
    </button>
  )
}

function SummaryCard({ icon, label, value, bg, border, helper = '' }) {
  return (
    <div className={`rounded-xl border p-5 ${bg} ${border}`}>
      <div className="flex items-center gap-2 mb-2">
        <div className="p-1.5 bg-white rounded-lg shadow-sm">{icon}</div>
        <p className="text-xs font-semibold text-gray-600">{label}</p>
      </div>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      {helper ? <p className="mt-1 text-xs text-gray-500">{helper}</p> : null}
    </div>
  )
}
