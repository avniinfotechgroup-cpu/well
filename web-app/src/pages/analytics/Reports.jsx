import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { dashboardAPI, adminAPI, wellsAPI } from '../../services/api'
import { useAuth } from '../../hooks/useAuth'
import {
  Download, RefreshCw, Loader2, Users, MapPin, BarChart3,
  TrendingUp, Building2, Clock, Filter, AlertCircle,
  Eye, FileText, ChevronDown, ChevronRight, X, Mail, Phone
} from 'lucide-react'
import toast from 'react-hot-toast'
import * as XLSX from 'xlsx'

export default function Reports() {
  const { user } = useAuth()
  const isMentor = user?.role === 'mentor'

  const [loading, setLoading] = useState(false)
  const [generating, setGenerating] = useState(null)
  const [summary, setSummary] = useState(null)
  const [institutions, setInstitutions] = useState([])
  const [selectedInstitution, setSelectedInstitution] = useState('all')

  // Well submissions viewer - grouped by student
  const [viewerStudents, setViewerStudents] = useState([])
  const [viewerLoading, setViewerLoading] = useState(false)
  const [viewerPage, setViewerPage] = useState(1)
  const [viewerTotal, setViewerTotal] = useState(0)
  const [expandedStudents, setExpandedStudents] = useState(new Set())
  const [selectedStudent, setSelectedStudent] = useState(null)
  const VIEWER_LIMIT = 10

  useEffect(() => {
    if (!isMentor) {
      loadSummary()
      loadInstitutions()
    }
    loadViewerWells(1)
  }, [])

  const loadSummary = async () => {
    setLoading(true)
    try {
      const [analyticsRes, studentsRes, mentorsRes] = await Promise.all([
        dashboardAPI.getAdminAnalytics(),
        adminAPI.getStudents(),
        adminAPI.getMentors()
      ])
      const analytics = analyticsRes.data?.data?.analytics || {}
      const students = studentsRes.data?.data?.users || []
      const mentors = mentorsRes.data?.data?.users || []
      setSummary({
        totalWells: analytics.progress?.total || 0,
        pendingWells: analytics.progress?.pending || 0,
        totalStudents: students.length,
        activeMentors: mentors.filter(m => m.isActive).length,
        students,
        mentors,
      })
    } catch (err) {
      console.error('Failed to load summary:', err)
      toast.error('Failed to load report data')
    } finally {
      setLoading(false)
    }
  }

  const loadInstitutions = async () => {
    try {
      const res = await adminAPI.getInstitutions()
      setInstitutions(res.data?.data || [])
    } catch (err) {
      console.error('Failed to load institutions:', err)
    }
  }

  const loadViewerWells = async (page = 1) => {
    setViewerLoading(true)
    try {
      const res = await adminAPI.getStudentsWithWells({ page, limit: VIEWER_LIMIT })
      const data = res.data?.data || {}
      const students = data.students || []
      const total = data.pagination?.totalItems || students.length
      setViewerStudents(students)
      setViewerPage(page)
      setViewerTotal(total)
    } catch (err) {
      console.error('Failed to load well submissions:', err)
      toast.error('Failed to load well submissions')
    } finally {
      setViewerLoading(false)
    }
  }

  const toggleStudent = (studentId) => {
    setExpandedStudents(prev => {
      const next = new Set(prev)
      if (next.has(studentId)) {
        next.delete(studentId)
      } else {
        next.add(studentId)
      }
      return next
    })
  }

  useEffect(() => {
    if (!selectedStudent) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setSelectedStudent(null)
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [selectedStudent])

  const exportToExcel = (rows, filename, sheetName = 'Data') => {
    if (!rows.length) { toast.error('No data to export'); return }
    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, sheetName)
    ws['!cols'] = Object.keys(rows[0]).map(key => ({
      wch: Math.max(key.length, ...rows.map(r => String(r[key] || '').length))
    }))
    XLSX.writeFile(wb, `${filename}_${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  const filterByInstitution = (list, field = 'institutionId') =>
    selectedInstitution === 'all' ? list : list.filter(x => x[field] === selectedInstitution)

  const locationValue = (value) => {
    const text = String(value || '').trim()
    return text || 'Not set'
  }

  const studentCity = (student) => locationValue(student.city || student.aicteProfile?.student_city)
  const studentState = (student) => locationValue(student.state || student.aicteProfile?.student_state)
  const sortText = (value) => String(value || '').trim().toUpperCase()
  const compareText = (a, b) => sortText(a).localeCompare(sortText(b), 'en-IN')
  const sortRowsByColumns = (rows, columns) => [...rows].sort((a, b) => {
    for (const column of columns) {
      const diff = compareText(a[column], b[column])
      if (diff) return diff
    }
    return 0
  })

  /* ── Report generators ── */

  const generateStudentReport = async () => {
    setGenerating('students')
    try {
      const res = await adminAPI.getStudents()
      const students = res.data?.data?.users || []
      const mentorMap = Object.fromEntries((summary?.mentors || []).map(m => [String(m._id), m]))
      const rows = sortRowsByColumns(filterByInstitution(students).map(s => ({
        'Name': s.name || '',
        'Email': s.email || '',
        'Institution ID': s.institutionId?.replace(/^AICTE[-_]?/i, '') || '',
        'City': studentCity(s),
        'State': studentState(s),
        'Assigned Mentor': s.mentorId ? (s.mentorName || mentorMap[String(s.mentorId)]?.name || 'Unknown mentor') : 'Unassigned',
        'Mentor Email': s.mentorId ? (s.mentorEmail || mentorMap[String(s.mentorId)]?.email || '') : '',
        'Wells Submitted': s.wellsSubmitted || 0,
        'Status': s.isActive ? 'Active' : 'Inactive',
        'Joined On': s.createdAt ? new Date(s.createdAt).toLocaleDateString('en-IN') : '',
      })), ['State', 'Name'])
      exportToExcel(rows, 'Student_Report', 'Students')
      toast.success(`Exported ${rows.length} students`)
    } catch (err) { toast.error('Failed to generate student report') }
    finally { setGenerating(null) }
  }

  const generateMentorReport = async () => {
    setGenerating('mentors')
    try {
      const res = await adminAPI.getMentors()
      const mentors = res.data?.data?.users || []
      const rows = sortRowsByColumns(filterByInstitution(mentors).map(m => ({
        'Name': m.name || '',
        'Email': m.email || '',
        'Institute PID': m.institutionId?.replace(/^AICTE[-_]?/i, '') || '',
        'Mentor Institute Name': m.institutionName || m.institutionId?.replace(/^AICTE[-_]?/i, '') || '',
        'Phone': m.profile?.phone || '',
        'City': locationValue(m.city),
        'State': locationValue(m.state),
        'Assigned Students': m.assignedStudents?.length || 0,
        'Max Capacity': 10,
        'Status': m.isActive ? 'Active' : 'Inactive',
        'Joined On': m.createdAt ? new Date(m.createdAt).toLocaleDateString('en-IN') : '',
      })), ['State', 'Name'])
      exportToExcel(rows, 'Mentor_Report', 'Mentors')
      toast.success(`Exported ${rows.length} mentors`)
    } catch (err) { toast.error('Failed to generate mentor report') }
    finally { setGenerating(null) }
  }

  const generateWellsReport = async () => {
    setGenerating('wells')
    try {
      // Use admin export API instead of wells API to avoid limit restriction
      const params = {};
      if (selectedInstitution && selectedInstitution !== 'all') {
        params.instituteName = selectedInstitution;
      }
      
      const resp = await adminAPI.exportWells(params);
      
      // Create download link for Excel file
      const url = window.URL.createObjectURL(new Blob([resp.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `wells_report_${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      
      toast.success('Wells report downloaded successfully');
    } catch (err) { 
      console.error('Wells report error:', err); 
      toast.error('Failed to generate wells report');
    }
    finally { setGenerating(null) }
  }

  const generateAssignmentReport = async () => {
    setGenerating('assignments')
    try {
      const [sr, mr] = await Promise.all([adminAPI.getStudents(), adminAPI.getMentors()])
      const students = sr.data?.data?.users || []
      const mentors = mr.data?.data?.users || []
      const mentorMap = Object.fromEntries(mentors.map(m => [String(m._id), m]))
      const rows = sortRowsByColumns(filterByInstitution(students).map(s => {
        const mentor = s.mentorId ? mentorMap[String(s.mentorId)] : null
        return {
          'Student Name': s.name || '',
          'Student Email': s.email || '',
          'Student State': studentState(s),
          'Institution ID': s.institutionId || '',
          'Assigned Mentor': mentor ? (mentor.name || 'Assigned') : 'Unassigned',
          'Mentor Email': mentor ? (mentor.email || '') : '',
          'Mentor State': mentor ? locationValue(mentor.state) : 'Not assigned',
          'Mentor Institution': mentor ? (mentor.institutionId || '') : '',
          'Same Institution': mentor
            ? (mentor.institutionId === s.institutionId ? 'Yes' : 'No')
            : 'N/A',
          'Wells Submitted': s.wellsSubmitted || 0,
        }
      }), ['Student State', 'Student Name'])
      exportToExcel(rows, 'Assignment_Report', 'Assignments')
      toast.success(`Exported ${rows.length} assignment records`)
    } catch (err) { toast.error('Failed to generate assignment report') }
    finally { setGenerating(null) }
  }

  const generateInstitutionReport = async () => {
    setGenerating('institutions')
    try {
      const res = await adminAPI.getInstitutions()
      const instList = res.data?.data || []
      const rows = sortRowsByColumns(instList.map(inst => ({
        'Institution ID': inst.institutionId || '',
        'State': locationValue(inst.state),
        'Total Students': inst.students || 0,
        'Total Mentors': inst.mentors || 0,
        'Capacity (Mentors × 10)': (inst.mentors || 0) * 10,
        'Coverage %': inst.mentors > 0 ? Math.min(100, Math.round((inst.students / (inst.mentors * 10)) * 100)) + '%' : '0%',
      })), ['State', 'Institution ID'])
      exportToExcel(rows, 'Institution_Summary', 'Institutions')
      toast.success(`Exported ${rows.length} institutions`)
    } catch (err) { toast.error('Failed to generate institution report') }
    finally { setGenerating(null) }
  }

  const reportCards = [
    { id: 'students',     title: 'Student Report',       desc: 'All students with mentor assignments, institution and submission counts.', icon: Users,      color: 'blue',   fn: generateStudentReport },
    { id: 'mentors',      title: 'Mentor Report',        desc: 'All mentors with assigned student counts, capacity and contact info.',     icon: TrendingUp, color: 'green',  fn: generateMentorReport },
    { id: 'wells',        title: 'Wells Report',         desc: 'All documented wells with location, type, status and student/mentor info.', icon: MapPin,    color: 'purple', fn: generateWellsReport },
    { id: 'assignments',  title: 'Assignment Report',    desc: 'Student-to-mentor assignments with institution matching validation.',       icon: Building2,  color: 'orange', fn: generateAssignmentReport },
    { id: 'institutions', title: 'Institution Summary',  desc: 'Per-institution breakdown of students, mentors, capacity and coverage.',  icon: BarChart3,  color: 'indigo', fn: generateInstitutionReport },
    { id: 'final',        title: 'Final Report',         desc: 'State-wise final dashboard with district, pincode, gig and student counts.', icon: FileText,   color: 'blue', link: '/reports/final' },
  ]

  const colorMap = {
    blue:   { bg: 'bg-blue-50',   icon: 'text-blue-600' },
    green:  { bg: 'bg-green-50',  icon: 'text-green-600' },
    purple: { bg: 'bg-purple-50', icon: 'text-purple-600' },
    orange: { bg: 'bg-orange-50', icon: 'text-orange-600' },
    indigo: { bg: 'bg-indigo-50', icon: 'text-indigo-600' },
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">
            {isMentor ? 'Well Submissions' : 'Reports'}
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            {isMentor
              ? 'View and review well submissions from your assigned students.'
              : 'Generate and download Excel reports for students, mentors, wells and assignments.'}
          </p>
        </div>
        <Button variant="outline" onClick={() => { if (!isMentor) loadSummary(); loadViewerWells(viewerPage) }} disabled={loading || viewerLoading} size="sm">
          {(loading || viewerLoading) ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <RefreshCw className="h-4 w-4 mr-2" />}
          Refresh
        </Button>
      </div>

      {/* Admin-only content */}
      {!isMentor && (<>
        {/* Summary Stats */}
        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="bg-white rounded-lg shadow p-4 animate-pulse">
                <div className="h-3 bg-gray-200 rounded w-1/2 mb-3" />
                <div className="h-7 bg-gray-200 rounded w-1/3" />
              </div>
            ))}
          </div>
        ) : summary && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Total Students', value: summary.totalStudents, icon: Users, bg: 'bg-blue-50', ic: 'text-blue-600' },
              { label: 'Active Mentors', value: summary.activeMentors, icon: TrendingUp, bg: 'bg-green-50', ic: 'text-green-600' },
              { label: 'Total Wells',    value: summary.totalWells,    icon: MapPin, bg: 'bg-purple-50', ic: 'text-purple-600' },
              { label: 'Pending Wells',  value: summary.pendingWells,  icon: Clock, bg: 'bg-yellow-50', ic: 'text-yellow-600' },
            ].map(s => (
              <Card key={s.label}>
                <div className="p-4 flex items-center gap-3">
                  <div className={`p-2 ${s.bg} rounded-lg`}>
                    <s.icon className={`h-5 w-5 ${s.ic}`} />
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">{s.label}</p>
                    <p className="text-xl font-bold text-gray-900">{s.value}</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* Filters */}
        <Card>
          <div className="p-4 flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-gray-500" />
              <span className="text-sm font-medium text-gray-700">Filter by Institution:</span>
            </div>
            <select
              value={selectedInstitution}
              onChange={e => setSelectedInstitution(e.target.value)}
              className="text-sm border border-gray-300 rounded-md px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="all">All Institutions</option>
              {institutions.map(inst => (
                <option key={inst.institutionId} value={inst.institutionId}>
                  {inst.institutionName || inst.institutionId?.replace(/^AICTE-/i, '') || inst.institutionId} (Students: {inst.students}, Mentors: {inst.mentors})
                </option>
              ))}
            </select>
            <p className="text-xs text-gray-400 ml-auto">Reports export as .xlsx. Apply filter before downloading.</p>
          </div>
        </Card>

        {/* Report Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {reportCards.map(r => {
            const c = colorMap[r.color]
            const isGen = generating === r.id
            return (
              <Card key={r.id} className="hover:shadow-md transition-shadow">
                <div className="p-6">
                  <div className="flex items-start gap-4">
                    <div className={`p-3 rounded-lg ${c.bg} flex-shrink-0`}>
                      <r.icon className={`h-6 w-6 ${c.icon}`} />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-sm font-semibold text-gray-900 mb-1">{r.title}</h3>
                      <p className="text-xs text-gray-500 mb-4">{r.desc}</p>
                      {r.link ? (
                        <Link to={selectedInstitution !== 'all' ? `${r.link}?institutionId=${encodeURIComponent(selectedInstitution)}` : r.link}>
                          <Button size="sm" className="w-full">
                            <FileText className="mr-2 h-3.5 w-3.5" />
                            Final Report
                          </Button>
                        </Link>
                      ) : (
                        <Button size="sm" onClick={r.fn} disabled={!!generating || loading} className="w-full">
                          {isGen ? (
                            <><Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />Generating...</>
                          ) : (
                            <><Download className="mr-2 h-3.5 w-3.5" />Download Excel</>
                          )}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>

        {/* Info */}
        <Card className="bg-blue-50 border-blue-200">
          <div className="p-4 flex items-start gap-3">
            <AlertCircle className="h-4 w-4 text-blue-600 mt-0.5 flex-shrink-0" />
            <div className="text-sm text-blue-800">
              <p className="font-medium mb-1">About Reports</p>
              <ul className="space-y-0.5 text-xs text-blue-700 list-disc list-inside">
                <li>All reports pull live data directly from the database.</li>
                <li>Use the Institution filter to scope exports to one institution.</li>
                <li>Assignment report validates whether student and mentor are from the same institution.</li>
                <li>Wells report includes GPS coordinates, type, status and risk indicators.</li>
              </ul>
            </div>
          </div>
        </Card>
      </>)}

      {/* Well Submissions Viewer (accessible to admin and mentor) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-gray-600" />
            <h3 className="text-lg font-semibold text-gray-900">
              {isMentor ? "Students' Well Submissions" : 'Well Submissions Viewer'}
            </h3>
          </div>
          {viewerTotal > 0 && (
            <span className="text-sm text-gray-500">{viewerTotal} total</span>
          )}
        </div>

        {viewerLoading ? (
          <div className="flex justify-center py-12 bg-white rounded-xl border">
            <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
          </div>
        ) : viewerStudents.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl border">
            <MapPin className="mx-auto h-10 w-10 text-gray-300 mb-3" />
            <p className="font-medium text-gray-600">No well submissions found</p>
            <p className="text-sm text-gray-400 mt-1">
              {isMentor ? 'No wells submitted by your students yet.' : 'No students with wells in the system yet.'}
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-3">
              {viewerStudents.map(student => {
                const isExpanded = expandedStudents.has(student._id)
                const wells = student.wells || []
                const approvedCount = wells.filter(w => w.mentorApprovalStatus === 'approved').length
                const pendingCount = wells.filter(w => w.mentorApprovalStatus === 'pending').length
                const rejectedCount = wells.filter(w => w.mentorApprovalStatus === 'rejected').length

                return (
                  <Card key={student._id} className="overflow-hidden">
                    {/* Student Header - Clickable */}
                    <div
                      onClick={() => toggleStudent(student._id)}
                      className="px-5 py-4 bg-gradient-to-r from-gray-50 to-white hover:from-gray-100 hover:to-gray-50 cursor-pointer transition-colors border-b"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4 flex-1">
                          {/* Expand Icon */}
                          <div className="flex-shrink-0">
                            {isExpanded ? (
                              <ChevronDown className="h-5 w-5 text-gray-600" />
                            ) : (
                              <ChevronRight className="h-5 w-5 text-gray-600" />
                            )}
                          </div>

                          {/* Student Info */}
                          <div className="flex-1">
                            <div className="flex items-center gap-3 mb-1">
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation()
                                  setSelectedStudent(student)
                                }}
                                className="font-semibold text-gray-900 underline decoration-blue-300 decoration-2 underline-offset-4 transition-colors hover:text-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 rounded"
                                aria-label={`View ${student.name}'s profile`}
                              >
                                {student.name}
                              </button>
                              <span className="text-xs text-gray-500">{student.email}</span>
                            </div>
                            <div className="flex items-center gap-4 text-xs text-gray-500">
                              <span className="flex items-center gap-1">
                                <Building2 className="h-3.5 w-3.5" />
                                {student.institutionName || student.institutionId?.replace(/^AICTE-/i, '') || 'N/A'}
                              </span>
                              <span className="flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5" />
                                {wells.length} {wells.length === 1 ? 'Well' : 'Wells'}
                              </span>
                            </div>
                          </div>

                          {/* Status Badges */}
                          <div className="flex items-center gap-2">
                            {approvedCount > 0 && (
                              <span className="inline-flex items-center text-xs px-2.5 py-1 rounded-full font-medium bg-green-50 text-green-700 border border-green-200">
                                ✓ {approvedCount} Approved
                              </span>
                            )}
                            {pendingCount > 0 && (
                              <span className="inline-flex items-center text-xs px-2.5 py-1 rounded-full font-medium bg-yellow-50 text-yellow-700 border border-yellow-200">
                                ⏱ {pendingCount} Pending
                              </span>
                            )}
                            {rejectedCount > 0 && (
                              <span className="inline-flex items-center text-xs px-2.5 py-1 rounded-full font-medium bg-red-50 text-red-700 border border-red-200">
                                ✕ {rejectedCount} Rejected
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Wells List - Expandable */}
                    {isExpanded && (
                      <div className="bg-white">
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="border-b bg-gray-50">
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Well ID</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Type</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Location</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Depth</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Status</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Submitted</th>
                                <th className="px-5 py-3"></th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {wells.map(well => {
                                const status = well.mentorApprovalStatus?.toLowerCase() || 'pending'
                                const badgeCls = status === 'approved'
                                  ? 'bg-green-50 text-green-700 border-green-200'
                                  : status === 'rejected'
                                    ? 'bg-red-50 text-red-700 border-red-200'
                                    : 'bg-yellow-50 text-yellow-700 border-yellow-200'
                                return (
                                  <tr key={well._id} className="hover:bg-gray-50 transition-colors">
                                    <td className="px-5 py-3 font-mono font-medium text-gray-700">
                                      #{well._id?.slice(-6).toUpperCase()}
                                    </td>
                                    <td className="px-5 py-3 text-gray-600 capitalize">
                                      {well.wellType || '—'}
                                    </td>
                                    <td className="px-5 py-3 text-gray-500 text-xs">
                                      {well.district ? `${well.district}, ${well.state}` : (well.address || '—')}
                                    </td>
                                    <td className="px-5 py-3 text-gray-600">
                                      {well.depth ? `${well.depth}m` : '—'}
                                    </td>
                                    <td className="px-5 py-3">
                                      <span className={`inline-flex items-center text-xs px-2 py-0.5 rounded-full font-medium border ${badgeCls}`}>
                                        {well.mentorApprovalStatus || 'pending'}
                                      </span>
                                    </td>
                                    <td className="px-5 py-3 text-gray-500 text-xs">
                                      {well.createdAt ? new Date(well.createdAt).toLocaleDateString('en-IN') : '—'}
                                    </td>
                                    <td className="px-5 py-3">
                                      <Link to={`/wells/${well._id}/review`}>
                                        <Button variant="outline" size="sm">
                                          <Eye className="h-3.5 w-3.5 mr-1" />
                                          View
                                        </Button>
                                      </Link>
                                    </td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </Card>
                )
              })}
            </div>

            {viewerTotal > VIEWER_LIMIT && (
              <div className="flex items-center justify-between bg-white rounded-xl border px-4 py-3">
                <p className="text-sm text-gray-600">
                  Page <span className="font-semibold">{viewerPage}</span> of{' '}
                  <span className="font-semibold">{Math.ceil(viewerTotal / VIEWER_LIMIT)}</span>
                  {' '}· <span className="font-semibold">{viewerTotal}</span> students with wells
                </p>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline"
                    onClick={() => loadViewerWells(viewerPage - 1)}
                    disabled={viewerPage <= 1 || viewerLoading}>
                    ← Prev
                  </Button>
                  <Button size="sm" variant="outline"
                    onClick={() => loadViewerWells(viewerPage + 1)}
                    disabled={viewerPage >= Math.ceil(viewerTotal / VIEWER_LIMIT) || viewerLoading}>
                    Next →
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {selectedStudent && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
          onMouseDown={() => setSelectedStudent(null)}
          role="presentation"
        >
          <div
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onMouseDown={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-profile-title"
          >
            <div className="relative bg-gradient-to-r from-blue-700 via-blue-600 to-cyan-500 px-6 py-6 text-white">
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="absolute right-4 top-4 rounded-full bg-white/15 p-2 transition hover:bg-white/25 focus:outline-none focus:ring-2 focus:ring-white"
                aria-label="Close student profile"
              >
                <X className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-4 pr-10">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-2xl font-bold ring-1 ring-white/30">
                  {selectedStudent.name?.charAt(0)?.toUpperCase() || 'S'}
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-100">Student Profile</p>
                  <h3 id="student-profile-title" className="mt-1 text-2xl font-bold">{selectedStudent.name || 'Student'}</h3>
                </div>
              </div>
            </div>

            <div className="grid gap-3 p-6 sm:grid-cols-2">
              {[
                { label: 'Full Name', value: selectedStudent.name, icon: Users },
                { label: 'Email', value: selectedStudent.email, icon: Mail },
                { label: 'Contact', value: selectedStudent.phone || selectedStudent.profile?.phone, icon: Phone },
                { label: 'State', value: selectedStudent.state || selectedStudent.aicteProfile?.student_state, icon: MapPin },
                { label: 'City', value: selectedStudent.city || selectedStudent.aicteProfile?.student_city, icon: MapPin },
                {
                  label: 'Institute',
                  value: selectedStudent.institutionName || selectedStudent.institutionId?.replace(/^AICTE[-_]?/i, ''),
                  icon: Building2,
                },
              ].map(({ label, value, icon: Icon }) => (
                <div key={label} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <Icon className="h-4 w-4 text-blue-600" />
                    {label}
                  </div>
                  <p className="mt-2 break-words text-sm font-semibold text-slate-900">
                    {String(value || '').trim() || 'Not available'}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
