import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useAPI } from '../../hooks/useAPI'
import { usersAPI } from '../../services/api'
import { LoadingSpinner } from '../../components/ui/LoadingSpinner'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { 
  Users, 
  Plus, 
  Search, 
  Filter, 
  Eye, 
  Edit, 
  UserCheck, 
  UserX,
  AlertCircle,
  RefreshCw,
  Download,
  Mail,
  Phone,
  MapPin
} from 'lucide-react'
import toast from 'react-hot-toast'

export default function UsersList() {
  const { user } = useAuth()
  const [users, setUsers] = useState([])
  const [searchTerm, setSearchTerm] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0 })
  const { loading, error, execute } = useAPI()

  useEffect(() => {
    loadUsers()
  }, [roleFilter, statusFilter, pagination.page])

  const loadUsers = async () => {
    const params = {
      page: pagination.page,
      limit: pagination.limit,
      search: searchTerm,
      ...(roleFilter !== 'all' && { role: roleFilter }),
      ...(statusFilter !== 'all' && { status: statusFilter })
    }

    const result = await execute(() => usersAPI.getUsers(params))
    if (result.success) {
      setUsers(result.data.data.users || [])
      setPagination(prev => ({
        ...prev,
        total: result.data.data.total || 0
      }))
    }
  }

  const handleSearch = (e) => {
    e.preventDefault()
    loadUsers()
  }

  const handleActivateUser = async (userId) => {
    const result = await execute(() => usersAPI.activateUser(userId))
    if (result.success) {
      toast.success(result.data?.message || 'User activated successfully')
      loadUsers()
    }
  }

  const handleDeactivateUser = async (userId) => {
    const result = await execute(() => usersAPI.deactivateUser(userId))
    if (result.success) {
      toast.success(result.data?.message || 'User deactivated successfully')
      loadUsers()
    }
  }

  const getRoleColor = (role) => {
    switch (role) {
      case 'student': return 'text-blue-600 bg-blue-100'
      case 'mentor': return 'text-green-600 bg-green-100'
      case 'admin': return 'text-purple-600 bg-purple-100'
      case 'superadmin': return 'text-red-600 bg-red-100'
      default: return 'text-gray-600 bg-gray-100'
    }
  }

  const getStatusColor = (status) => {
    switch (status) {
      case 'active': return 'text-green-600 bg-green-100'
      case 'inactive': return 'text-red-600 bg-red-100'
      case 'pending': return 'text-yellow-600 bg-yellow-100'
      default: return 'text-gray-600 bg-gray-100'
    }
  }

  const canManageUsers = user.role === 'admin' || user.role === 'superadmin'

  const roleCounts = {
    all: users.length,
    student: users.filter(u => u.role === 'student').length,
    mentor: users.filter(u => u.role === 'mentor').length,
    admin: users.filter(u => u.role === 'admin').length
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="md:flex md:items-center md:justify-between">
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-bold leading-7 text-gray-900 sm:truncate sm:text-3xl sm:tracking-tight">
            Users Management
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Manage system users, roles, and permissions
          </p>
        </div>
        <div className="mt-4 flex space-x-3 md:ml-4 md:mt-0">
          <Button onClick={loadUsers} variant="outline">
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
          {canManageUsers && (
            <>
              <Button variant="outline">
                <Download className="mr-2 h-4 w-4" />
                Export
              </Button>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Add User
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Filters and Search */}
      <Card className="p-6">
        <div className="space-y-4">
          {/* Role Filter Tabs */}
          <div className="border-b border-gray-200">
            <nav className="-mb-px flex space-x-8">
              {[
                { key: 'all', label: 'All Users', count: roleCounts.all },
                { key: 'student', label: 'Students', count: roleCounts.student },
                { key: 'mentor', label: 'Mentors', count: roleCounts.mentor },
                { key: 'admin', label: 'Admins', count: roleCounts.admin }
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setRoleFilter(tab.key)}
                  className={`whitespace-nowrap py-2 px-1 border-b-2 font-medium text-sm ${
                    roleFilter === tab.key
                      ? 'border-primary-500 text-primary-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  {tab.label}
                  <span className="ml-2 bg-gray-100 text-gray-900 py-0.5 px-2.5 rounded-full text-xs">
                    {tab.count}
                  </span>
                </button>
              ))}
            </nav>
          </div>

          {/* Search and Status Filter */}
          <div className="flex space-x-4">
            <form onSubmit={handleSearch} className="flex-1 flex space-x-4">
              <div className="flex-1 relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Search className="h-5 w-5 text-gray-400" />
                </div>
                <input
                  type="text"
                  placeholder="Search by name, email, or institution..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md leading-5 bg-white placeholder-gray-500 focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                />
              </div>
              <Button type="submit" disabled={loading}>
                <Search className="mr-2 h-4 w-4" />
                Search
              </Button>
            </form>
            
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="block w-40 pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm rounded-md"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="pending">Pending</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Users List */}
      {loading && users.length === 0 ? (
        <div className="flex items-center justify-center h-64">
          <LoadingSpinner size="lg" />
        </div>
      ) : error && users.length === 0 ? (
        <Card className="p-6">
          <div className="text-center py-12">
            <AlertCircle className="mx-auto h-12 w-12 text-red-400" />
            <h3 className="mt-2 text-sm font-medium text-gray-900">Error loading users</h3>
            <p className="mt-1 text-sm text-gray-500">{error}</p>
            <Button onClick={loadUsers} className="mt-4">
              Try Again
            </Button>
          </div>
        </Card>
      ) : users.length === 0 ? (
        <Card className="p-6">
          <div className="text-center py-12">
            <Users className="mx-auto h-12 w-12 text-gray-400" />
            <h3 className="mt-2 text-sm font-medium text-gray-900">No users found</h3>
            <p className="mt-1 text-sm text-gray-500">
              {roleFilter === 'all' 
                ? 'No users have been registered yet.'
                : `No users with role "${roleFilter}" found.`
              }
            </p>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {users.map((userData) => (
            <Card key={userData._id} className="overflow-hidden">
              <div className="p-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-4">
                    <div className="flex-shrink-0">
                      <div className="h-12 w-12 bg-primary-100 rounded-full flex items-center justify-center">
                        <span className="text-lg font-medium text-primary-600">
                          {userData.name?.charAt(0)?.toUpperCase() || 'U'}
                        </span>
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center space-x-2">
                        <h3 className="text-lg font-medium text-gray-900">
                          {userData.name}
                        </h3>
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${getRoleColor(userData.role)}`}>
                          {userData.role}
                        </span>
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${getStatusColor(userData.status)}`}>
                          {userData.status}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center space-x-4 text-sm text-gray-500">
                        <div className="flex items-center space-x-1">
                          <Mail className="h-4 w-4" />
                          <span>{userData.email}</span>
                        </div>
                        {userData.phone && (
                          <div className="flex items-center space-x-1">
                            <Phone className="h-4 w-4" />
                            <span>{userData.phone}</span>
                          </div>
                        )}
                      </div>
                      {userData.institution && (
                        <div className="mt-1 text-sm text-gray-500">
                          {userData.institution}
                        </div>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    <Link to={`/users/${userData._id}`}>
                      <Button variant="outline" size="sm">
                        <Eye className="mr-2 h-4 w-4" />
                        View
                      </Button>
                    </Link>
                    
                    {canManageUsers && (
                      <>
                        <Button variant="outline" size="sm">
                          <Edit className="mr-2 h-4 w-4" />
                          Edit
                        </Button>
                        
                        {userData.status === 'active' ? (
                          <Button 
                            onClick={() => handleDeactivateUser(userData._id)}
                            variant="outline" 
                            size="sm"
                            className="border-red-300 text-red-700 hover:bg-red-50"
                            disabled={loading}
                          >
                            <UserX className="mr-2 h-4 w-4" />
                            Deactivate
                          </Button>
                        ) : (
                          <Button 
                            onClick={() => handleActivateUser(userData._id)}
                            variant="outline" 
                            size="sm"
                            className="border-green-300 text-green-700 hover:bg-green-50"
                            disabled={loading}
                          >
                            <UserCheck className="mr-2 h-4 w-4" />
                            Activate
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Additional User Info */}
                <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                  <div>
                    <span className="font-medium text-gray-700">Joined:</span>
                    <span className="ml-2 text-gray-600">{new Date(userData.createdAt).toLocaleDateString()}</span>
                  </div>
                  <div>
                    <span className="font-medium text-gray-700">Last Active:</span>
                    <span className="ml-2 text-gray-600">
                      {userData.lastLoginAt ? new Date(userData.lastLoginAt).toLocaleDateString() : 'Never'}
                    </span>
                  </div>
                  {userData.role === 'student' && (
                    <div>
                      <span className="font-medium text-gray-700">Wells Submitted:</span>
                      <span className="ml-2 text-gray-600">{userData.wellsCount || 0}</span>
                    </div>
                  )}
                  {userData.role === 'mentor' && (
                    <div>
                      <span className="font-medium text-gray-700">Students:</span>
                      <span className="ml-2 text-gray-600">{userData.studentsCount || 0}</span>
                    </div>
                  )}
                </div>

                {/* Location Info */}
                {(userData.state || userData.district) && (
                  <div className="mt-3 flex items-center space-x-2 text-sm text-gray-500">
                    <MapPin className="h-4 w-4" />
                    <span>
                      {[userData.district, userData.state].filter(Boolean).join(', ')}
                    </span>
                  </div>
                )}
              </div>
            </Card>
          ))}

          {/* Pagination */}
          {pagination.total > pagination.limit && (
            <div className="flex items-center justify-between border-t border-gray-200 bg-white px-4 py-3 sm:px-6">
              <div className="flex flex-1 justify-between sm:hidden">
                <Button
                  onClick={() => setPagination(prev => ({ ...prev, page: Math.max(1, prev.page - 1) }))}
                  disabled={pagination.page === 1}
                  variant="outline"
                >
                  Previous
                </Button>
                <Button
                  onClick={() => setPagination(prev => ({ ...prev, page: prev.page + 1 }))}
                  disabled={pagination.page * pagination.limit >= pagination.total}
                  variant="outline"
                >
                  Next
                </Button>
              </div>
              <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm text-gray-700">
                    Showing{' '}
                    <span className="font-medium">{(pagination.page - 1) * pagination.limit + 1}</span>
                    {' '}to{' '}
                    <span className="font-medium">
                      {Math.min(pagination.page * pagination.limit, pagination.total)}
                    </span>
                    {' '}of{' '}
                    <span className="font-medium">{pagination.total}</span>
                    {' '}results
                  </p>
                </div>
                <div>
                  <nav className="isolate inline-flex -space-x-px rounded-md shadow-sm">
                    <Button
                      onClick={() => setPagination(prev => ({ ...prev, page: Math.max(1, prev.page - 1) }))}
                      disabled={pagination.page === 1}
                      variant="outline"
                      className="rounded-r-none"
                    >
                      Previous
                    </Button>
                    <Button
                      onClick={() => setPagination(prev => ({ ...prev, page: prev.page + 1 }))}
                      disabled={pagination.page * pagination.limit >= pagination.total}
                      variant="outline"
                      className="rounded-l-none"
                    >
                      Next
                    </Button>
                  </nav>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}