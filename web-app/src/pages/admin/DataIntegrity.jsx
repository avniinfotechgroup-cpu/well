import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  AlertTriangle,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  UserX,
  Users,
} from 'lucide-react'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { adminAPI } from '../../services/api'

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-IN')
}

function StatusBadge({ status }) {
  const normalized = String(status || 'pending').toLowerCase()
  const classes = normalized === 'approved'
    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
    : normalized === 'rejected'
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : 'bg-amber-50 text-amber-700 border-amber-200'

  return (
    <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium capitalize ${classes}`}>
      {normalized}
    </span>
  )
}

export default function DataIntegrity() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const [activeTab, setActiveTab] = useState('duplicate-assignments')
  const [search, setSearch] = useState('')
  const [orphanFilter, setOrphanFilter] = useState('all')
  const [summary, setSummary] = useState({
    duplicateAssignmentCount: 0,
    orphanWellStudentCount: 0,
    orphanWellStudentMissingUserCount: 0,
    orphanWellStudentWrongRoleCount: 0,
    orphanWellStudentApprovedCount: 0,
  })
  const [duplicateAssignments, setDuplicateAssignments] = useState([])
  const [orphanWellStudents, setOrphanWellStudents] = useState([])
  const [removingKey, setRemovingKey] = useState('')

  const loadReport = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true)
    else setLoading(true)

    setError(null)
    try {
      const response = await adminAPI.getDataIntegrityReport()
      const data = response.data?.data || {}
      setSummary(data.summary || {})
      setDuplicateAssignments(Array.isArray(data.duplicateMentorAssignments) ? data.duplicateMentorAssignments : [])
      setOrphanWellStudents(Array.isArray(data.orphanWellStudents) ? data.orphanWellStudents : [])
    } catch (err) {
      const message = err.response?.data?.message || err.response?.data?.error || 'Failed to load data integrity report'
      setError(message)
      if (!silent) toast.error(message)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadReport()
  }, [loadReport])

  const searchQuery = search.trim().toLowerCase()
  const includesQuery = (value) => String(value ?? '').toLowerCase().includes(searchQuery)

  const filteredDuplicates = useMemo(() => {
    if (!searchQuery) return duplicateAssignments

    return duplicateAssignments.filter((row) => (
      includesQuery(row.student?.name)
      || includesQuery(row.student?.email)
      || includesQuery(row.student?.institutionName)
      || (row.mentors || []).some((mentor) => includesQuery(mentor.name) || includesQuery(mentor.email))
    ))
  }, [duplicateAssignments, searchQuery])

  const filteredOrphanWells = useMemo(() => {
    let rows = orphanWellStudents

    if (orphanFilter === 'missing_user') {
      rows = rows.filter((well) => well.issueType === 'missing_user')
    } else if (orphanFilter === 'wrong_role') {
      rows = rows.filter((well) => well.issueType === 'wrong_role')
    }

    if (!searchQuery) return rows

    return rows.filter((well) => (
      includesQuery(well.wellName)
      || includesQuery(well.address)
      || includesQuery(well.state)
      || includesQuery(well.district)
      || includesQuery(well.staleStudentId)
      || includesQuery(well.issue)
      || includesQuery(well.linkedUser?.name)
      || includesQuery(well.linkedUser?.email)
      || includesQuery(well.linkedUser?.role)
      || includesQuery(well.suggestedStudent?.name)
      || includesQuery(well.suggestedStudent?.email)
      || includesQuery(well.mentor?.name)
    ))
  }, [orphanWellStudents, orphanFilter, searchQuery])

  const handleRemoveFromMentor = async (mentorId, student) => {
    const key = `${mentorId}:${student._id}`
    if (removingKey) return

    const confirmed = window.confirm(
      `Remove "${student.name}" from this mentor's assigned list?`
    )
    if (!confirmed) return

    setRemovingKey(key)
    try {
      const response = await adminAPI.unassignStudentFromMentor(mentorId, student._id)
      toast.success(response?.data?.message || 'Student removed from mentor')
      await loadReport({ silent: true })
    } catch (err) {
      toast.error(err.response?.data?.message || err.response?.data?.error || 'Failed to remove student from mentor')
    } finally {
      setRemovingKey('')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Data Integrity</h1>
          <p className="mt-1 text-sm text-gray-600">
            Find students assigned to multiple mentors and wells whose studentId is missing from the users table.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => loadReport({ silent: true })}
          disabled={loading || refreshing}
        >
          {refreshing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center gap-3">
            <div className="rounded-full bg-amber-100 p-2"><Users className="h-5 w-5 text-amber-700" /></div>
            <div>
              <p className="text-xs uppercase tracking-wide text-gray-500">Duplicate Assignments</p>
              <p className="text-2xl font-bold text-gray-900">{summary.duplicateAssignmentCount || 0}</p>
            </div>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-3">
            <div className="rounded-full bg-rose-100 p-2"><ShieldAlert className="h-5 w-5 text-rose-700" /></div>
            <div>
              <p className="text-xs uppercase tracking-wide text-gray-500">Missing Student In Users</p>
              <p className="text-2xl font-bold text-gray-900">{summary.orphanWellStudentMissingUserCount ?? summary.orphanWellStudentCount ?? 0}</p>
              <p className="mt-1 text-xs text-gray-500">
                {summary.orphanWellStudentWrongRoleCount ? `${summary.orphanWellStudentWrongRoleCount} wrong-role link(s)` : 'Wells with studentId not in users table'}
              </p>
            </div>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-3">
            <div className="rounded-full bg-orange-100 p-2"><AlertTriangle className="h-5 w-5 text-orange-700" /></div>
            <div>
              <p className="text-xs uppercase tracking-wide text-gray-500">Orphan Approved Wells</p>
              <p className="text-2xl font-bold text-gray-900">{summary.orphanWellStudentApprovedCount || 0}</p>
            </div>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-gray-200 px-4 py-4 sm:px-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('duplicate-assignments')}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  activeTab === 'duplicate-assignments'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Multiple Mentor Assignments ({duplicateAssignments.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('orphan-wells')}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  activeTab === 'orphan-wells'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Orphan Wells ({orphanWellStudents.length})
              </button>
            </div>

            <div className="relative w-full lg:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search student, mentor, well, or stale ID..."
                className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20 text-gray-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            Loading integrity report...
          </div>
        ) : error ? (
          <div className="px-6 py-10 text-center text-sm text-red-600">{error}</div>
        ) : activeTab === 'duplicate-assignments' ? (
          <div className="overflow-x-auto">
            {filteredDuplicates.length === 0 ? (
              <div className="px-6 py-14 text-center text-sm text-gray-500">
                No students assigned to multiple mentors.
              </div>
            ) : (
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">Student</th>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">Primary mentor</th>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">Also listed under</th>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">Issue</th>
                    <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wide text-gray-500">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {filteredDuplicates.map((row) => (
                    <tr key={row.student._id} className="align-top hover:bg-gray-50">
                      <td className="px-4 py-4">
                        <div className="font-medium text-gray-900">{row.student.name}</div>
                        <div className="text-xs text-gray-500">{row.student.email}</div>
                        <div className="mt-1 text-xs text-gray-400">{row.student.institutionName || '—'}</div>
                      </td>
                      <td className="px-4 py-4">
                        {row.primaryMentor ? (
                          <>
                            <div className="font-medium text-gray-900">{row.primaryMentor.name}</div>
                            <div className="text-xs text-gray-500">{row.primaryMentor.email}</div>
                          </>
                        ) : (
                          <span className="text-gray-400">Not set</span>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <div className="space-y-2">
                          {(row.extraMentors || []).map((mentor) => (
                            <div key={mentor._id} className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2">
                              <div className="font-medium text-amber-900">{mentor.name}</div>
                              <div className="text-xs text-amber-800">{mentor.email}</div>
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-xs text-gray-600">{row.issue}</td>
                      <td className="px-4 py-4">
                        <div className="flex flex-col items-end gap-2">
                          {(row.extraMentors || []).map((mentor) => {
                            const actionKey = `${mentor._id}:${row.student._id}`
                            return (
                              <Button
                                key={actionKey}
                                size="sm"
                                variant="outline"
                                disabled={removingKey === actionKey}
                                onClick={() => handleRemoveFromMentor(mentor._id, row.student)}
                              >
                                {removingKey === actionKey ? (
                                  <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                                ) : (
                                  <UserX className="mr-1 h-4 w-4" />
                                )}
                                Remove from {mentor.name.split(' ')[0]}
                              </Button>
                            )
                          })}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div className="border-b border-gray-200 px-4 py-3 sm:px-6">
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'all', label: `All (${orphanWellStudents.length})` },
                  { id: 'missing_user', label: `Not in users table (${summary.orphanWellStudentMissingUserCount ?? 0})` },
                  { id: 'wrong_role', label: `Wrong user role (${summary.orphanWellStudentWrongRoleCount ?? 0})` },
                ].map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setOrphanFilter(option.id)}
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      orphanFilter === option.id
                        ? 'bg-rose-600 text-white'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            {filteredOrphanWells.length === 0 ? (
              <div className="px-6 py-14 text-center text-sm text-gray-500">
                No wells found where the linked studentId is missing from the users table.
              </div>
            ) : (
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">Well</th>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">Well student ID</th>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">Issue</th>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">Suggested student</th>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">Mentor</th>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">Status</th>
                    <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wide text-gray-500">Open</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {filteredOrphanWells.map((well) => (
                    <tr key={well._id} className="align-top hover:bg-gray-50">
                      <td className="px-4 py-4">
                        <div className="font-medium text-gray-900">{well.wellName || 'Untitled well'}</div>
                        <div className="text-xs text-gray-500">{well.address || '—'}</div>
                        <div className="mt-1 text-xs text-gray-400">
                          {[well.district, well.state, well.pincode].filter(Boolean).join(', ') || '—'}
                        </div>
                        <div className="mt-1 text-xs text-gray-400">Submitted: {formatDate(well.createdAt)}</div>
                      </td>
                      <td className="px-4 py-4">
                        <div className="font-mono text-xs text-rose-700 break-all">{well.staleStudentId}</div>
                        {well.linkedUser && (
                          <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-xs text-amber-800">
                            Found user: {well.linkedUser.name || well.linkedUser.email || well.linkedUser._id}
                            {well.linkedUser.role ? ` (${well.linkedUser.role})` : ''}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-4 text-xs text-gray-600">{well.issue}</td>
                      <td className="px-4 py-4">
                        {well.suggestedStudent ? (
                          <>
                            <div className="font-medium text-emerald-700">{well.suggestedStudent.name}</div>
                            <div className="text-xs text-gray-500">{well.suggestedStudent.email}</div>
                            <div className="mt-1 font-mono text-[11px] text-gray-400">{well.suggestedStudent._id}</div>
                          </>
                        ) : (
                          <span className="text-xs text-gray-400">No current student match found</span>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        {well.mentor ? (
                          <>
                            <div className="font-medium text-gray-900">{well.mentor.name}</div>
                            <div className="text-xs text-gray-500">{well.mentor.email || '—'}</div>
                          </>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <StatusBadge status={well.mentorApprovalStatus} />
                      </td>
                      <td className="px-4 py-4 text-right">
                        <Link
                          to={`/wells/${well._id}`}
                          className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:text-indigo-800"
                        >
                          View
                          <ExternalLink className="h-4 w-4" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </Card>
    </div>
  )
}
