import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  ArrowLeft,
  CheckCircle,
  Clock,
  Eye,
  GraduationCap,
  Loader2,
  RefreshCw,
  Search,
  UserCheck,
  XCircle,
} from 'lucide-react'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { adminAPI } from '../../services/api'

const SUBMISSION_BUCKETS = [
  {
    key: '5',
    title: 'All 5 Wells',
    subtitle: 'Full submission quota completed',
    color: 'emerald',
  },
  {
    key: '4',
    title: '4 Wells',
    subtitle: 'One well remaining',
    color: 'sky',
  },
  {
    key: '3',
    title: '3 Wells',
    subtitle: 'Two wells remaining',
    color: 'blue',
  },
  {
    key: '2',
    title: '2 Wells',
    subtitle: 'Three wells remaining',
    color: 'violet',
  },
  {
    key: '1',
    title: '1 Well',
    subtitle: 'Started submission',
    color: 'amber',
  },
  {
    key: '0',
    title: 'Not Started',
    subtitle: 'No wells submitted yet',
    color: 'slate',
  },
]

const BUCKET_STYLES = {
  emerald: {
    card: 'border-emerald-200 bg-gradient-to-br from-emerald-50 to-white hover:border-emerald-300',
    badge: 'bg-emerald-100 text-emerald-700',
    active: 'ring-2 ring-emerald-400 border-emerald-400',
  },
  sky: {
    card: 'border-sky-200 bg-gradient-to-br from-sky-50 to-white hover:border-sky-300',
    badge: 'bg-sky-100 text-sky-700',
    active: 'ring-2 ring-sky-400 border-sky-400',
  },
  blue: {
    card: 'border-blue-200 bg-gradient-to-br from-blue-50 to-white hover:border-blue-300',
    badge: 'bg-blue-100 text-blue-700',
    active: 'ring-2 ring-blue-400 border-blue-400',
  },
  violet: {
    card: 'border-violet-200 bg-gradient-to-br from-violet-50 to-white hover:border-violet-300',
    badge: 'bg-violet-100 text-violet-700',
    active: 'ring-2 ring-violet-400 border-violet-400',
  },
  amber: {
    card: 'border-amber-200 bg-gradient-to-br from-amber-50 to-white hover:border-amber-300',
    badge: 'bg-amber-100 text-amber-700',
    active: 'ring-2 ring-amber-400 border-amber-400',
  },
  slate: {
    card: 'border-slate-200 bg-gradient-to-br from-slate-50 to-white hover:border-slate-300',
    badge: 'bg-slate-100 text-slate-700',
    active: 'ring-2 ring-slate-400 border-slate-400',
  },
}

function formatJoinedDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export default function ActiveStudentsProgress() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const [summary, setSummary] = useState({
    totalActiveStudents: 0,
    maxWellsPerStudent: 5,
    bySubmissionCount: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  })
  const [students, setStudents] = useState([])
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, pages: 1 })
  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '')

  const selectedBucket = searchParams.get('bucket')
  const currentPage = Math.max(1, Number(searchParams.get('page') || 1))
  const currentSearch = searchParams.get('search') || ''

  const loadProgress = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true)
    else setLoading(true)

    setError(null)
    try {
      const params = {
        page: currentPage,
        limit: 50,
      }
      if (selectedBucket !== null && selectedBucket !== '') {
        params.submissionCount = selectedBucket
      }
      if (currentSearch) params.search = currentSearch

      const response = await adminAPI.getActiveStudentsSubmissionProgress(params)
      const data = response.data?.data || {}
      setSummary(data.summary || {
        totalActiveStudents: 0,
        maxWellsPerStudent: 5,
        bySubmissionCount: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      })
      setStudents(Array.isArray(data.students) ? data.students : [])
      setPagination(data.pagination || { page: 1, limit: 50, total: 0, pages: 1 })
    } catch (err) {
      const message = err.response?.data?.message || err.response?.data?.error || 'Failed to load active student progress'
      setError(message)
      if (!silent) toast.error(message)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [currentPage, currentSearch, selectedBucket])

  useEffect(() => {
    loadProgress()
  }, [loadProgress])

  const activeBucketMeta = useMemo(
    () => SUBMISSION_BUCKETS.find((bucket) => bucket.key === selectedBucket) || null,
    [selectedBucket]
  )

  const updateParams = (updates) => {
    const next = new URLSearchParams(searchParams)
    Object.entries(updates).forEach(([key, value]) => {
      if (value === null || value === undefined || value === '') next.delete(key)
      else next.set(key, String(value))
    })
    setSearchParams(next)
  }

  const handleBucketSelect = (bucketKey) => {
    updateParams({
      bucket: selectedBucket === bucketKey ? null : bucketKey,
      page: 1,
    })
  }

  const handleSearchSubmit = (event) => {
    event.preventDefault()
    updateParams({ search: searchInput.trim(), page: 1 })
  }

  const openStudentWells = (student) => {
    navigate(`/admin/student-wells?studentId=${student._id}&studentName=${encodeURIComponent(student.name || 'Student')}`)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          <Button variant="ghost" onClick={() => navigate('/dashboard/admin')}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Dashboard
          </Button>
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700 ring-1 ring-teal-100">
              <GraduationCap className="h-3.5 w-3.5" />
              Active Students
            </div>
            <h1 className="mt-2 text-2xl font-bold text-slate-950">Student Well Submission Progress</h1>
            <p className="mt-1 text-sm text-slate-500">
              Track how many active students have submitted 5, 4, 3, 2, 1, or 0 wells and open full well details for any student.
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          onClick={() => loadProgress({ silent: true })}
          disabled={refreshing}
        >
          {refreshing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
          Refresh
        </Button>
      </div>

      <Card>
        <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
          <div className="rounded-2xl border border-teal-100 bg-teal-50/70 px-4 py-4">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-teal-700">Total Active Students</p>
            <p className="mt-2 text-3xl font-black text-teal-950">
              {(summary.totalActiveStudents || 0).toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 px-4 py-4">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-emerald-700">Completed All 5 Wells</p>
            <p className="mt-2 text-3xl font-black text-emerald-950">
              {(summary.bySubmissionCount?.[5] || 0).toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-600">Not Started</p>
            <p className="mt-2 text-3xl font-black text-slate-950">
              {(summary.bySubmissionCount?.[0] || 0).toLocaleString('en-IN')}
            </p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {SUBMISSION_BUCKETS.map((bucket) => {
          const styles = BUCKET_STYLES[bucket.color]
          const count = summary.bySubmissionCount?.[Number(bucket.key)] || 0
          const isActive = selectedBucket === bucket.key

          return (
            <button
              key={bucket.key}
              type="button"
              onClick={() => handleBucketSelect(bucket.key)}
              className={`rounded-2xl border p-5 text-left transition-all ${styles.card} ${isActive ? styles.active : 'hover:-translate-y-0.5 hover:shadow-md'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">{bucket.title}</p>
                  <p className="mt-2 text-3xl font-black text-slate-950">{count.toLocaleString('en-IN')}</p>
                  <p className="mt-1 text-sm text-slate-500">{bucket.subtitle}</p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${styles.badge}`}>
                  {summary.totalActiveStudents > 0
                    ? `${Math.round((count / summary.totalActiveStudents) * 100)}%`
                    : '0%'}
                </span>
              </div>
            </button>
          )
        })}
      </div>

      <Card>
        <div className="border-b border-slate-100 px-5 py-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                {activeBucketMeta ? `${activeBucketMeta.title} — Student List` : 'All Active Students'}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {activeBucketMeta
                  ? `Showing students with exactly ${activeBucketMeta.key} submitted well${activeBucketMeta.key === '1' ? '' : 's'}.`
                  : 'Select a card above to filter by submission count, or browse all active students below.'}
              </p>
            </div>

            <form onSubmit={handleSearchSubmit} className="flex w-full max-w-md items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Search name, email, institution..."
                  className="w-full rounded-lg border border-slate-200 py-2 pl-10 pr-3 text-sm focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-100"
                />
              </div>
              <Button type="submit" variant="outline">Search</Button>
            </form>
          </div>
        </div>

        <div className="p-5">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-teal-600" />
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-6 text-center text-sm text-rose-700">
              {error}
            </div>
          ) : students.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 px-4 py-12 text-center">
              <GraduationCap className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-800">No students found</p>
              <p className="mt-1 text-sm text-slate-500">Try another bucket or clear the search filter.</p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200">
              <div className="overflow-auto">
                <table className="min-w-[1080px] w-full text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-[0.12em] text-slate-500">#</th>
                      <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Student</th>
                      <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Institution</th>
                      <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Joined</th>
                      <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Mentor</th>
                      <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Submitted</th>
                      <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Approved</th>
                      <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Pending</th>
                      <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Rejected</th>
                      <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((student, index) => (
                      <tr key={student._id} className="border-t border-slate-100 hover:bg-teal-50/40">
                        <td className="px-4 py-4 text-xs font-bold text-slate-400">
                          {((pagination.page - 1) * pagination.limit) + index + 1}
                        </td>
                        <td className="px-4 py-4">
                          <p className="font-semibold text-slate-900">{student.name || 'N/A'}</p>
                          <p className="mt-1 text-xs text-slate-500">{student.email || 'No email'}</p>
                        </td>
                        <td className="px-4 py-4 text-slate-700">
                          <p>{student.institutionName || 'N/A'}</p>
                          <p className="mt-1 text-xs text-slate-500">{student.institutionId || '—'}</p>
                        </td>
                        <td className="px-4 py-4 text-slate-700">
                          {formatJoinedDate(student.createdAt)}
                        </td>
                        <td className="px-4 py-4 text-slate-700">
                          {student.mentorName ? (
                            <>
                              <p className="inline-flex items-center gap-1 font-medium">
                                <UserCheck className="h-3.5 w-3.5 text-teal-600" />
                                {student.mentorName}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">{student.mentorEmail || '—'}</p>
                            </>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500">Not assigned</span>
                          )}
                        </td>
                        <td className="px-4 py-4">
                          <span className="inline-flex rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700 ring-1 ring-teal-200">
                            {student.totalWells || 0} / {summary.maxWellsPerStudent || 5}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                            <CheckCircle className="h-3.5 w-3.5" />
                            {student.approvedWells || 0}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                            <Clock className="h-3.5 w-3.5" />
                            {student.pendingWells || 0}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
                            <XCircle className="h-3.5 w-3.5" />
                            {student.rejectedWells || 0}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex flex-wrap gap-2">
                            <Button size="sm" variant="outline" onClick={() => openStudentWells(student)}>
                              <Eye className="mr-1.5 h-3.5 w-3.5" />
                              View Wells
                            </Button>
                            <Link
                              to={`/admin/students?search=${encodeURIComponent(student.email || student.name || '')}`}
                              className="inline-flex items-center rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Profile
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
                <span>
                  Showing {students.length === 0 ? 0 : ((pagination.page - 1) * pagination.limit) + 1}
                  -
                  {((pagination.page - 1) * pagination.limit) + students.length} of {pagination.total || 0}
                </span>
                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => updateParams({ page: pagination.page - 1 })}
                    className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Prev
                  </button>
                  <span>Page {pagination.page} of {pagination.pages || 1}</span>
                  <button
                    type="button"
                    disabled={pagination.page >= (pagination.pages || 1)}
                    onClick={() => updateParams({ page: pagination.page + 1 })}
                    className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </Card>
    </div>
  )
}
