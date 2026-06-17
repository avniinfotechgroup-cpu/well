import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './hooks/useAuth'
import { AuthProvider } from './contexts/AuthContext'
import { LoadingSpinner } from './components/ui/LoadingSpinner'
import ErrorBoundary from './components/ErrorBoundary'
import { ApiErrorBoundary } from './components/ApiErrorBoundary'

// Layout Components
import Layout from './components/layout/Layout'
import AuthLayout from './components/layout/AuthLayout'

// Auth Components

import React, { Suspense, lazy } from 'react';

const Login = lazy(() => import('./pages/auth/Login'));
const MentorLogin = lazy(() => import('./pages/auth/MentorLogin'));
const AdminLogin = lazy(() => import('./pages/auth/AdminLogin'));
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/auth/ResetPassword'));
const SetPassword = lazy(() => import('./pages/auth/SetPassword'));
const StudentDashboard = lazy(() => import('./pages/dashboard/StudentDashboard'));
const MentorDashboard = lazy(() => import('./pages/dashboard/MentorDashboard'));
const AdminDashboard = lazy(() => import('./pages/dashboard/AdminDashboard'));
const WellsList = lazy(() => import('./pages/wells/WellsList'));
const WellDetails = lazy(() => import('./pages/wells/WellDetails'));
const WellReview = lazy(() => import('./pages/wells/WellReview'));
const WellReviewInterface = lazy(() => import('./pages/wells/WellReviewInterface'));
const CreateWell = lazy(() => import('./pages/wells/CreateWell'));
const TeacherManagement = lazy(() => import('./pages/admin/TeacherManagement'));
const StudentAssignment = lazy(() => import('./pages/admin/StudentAssignment'));
const StudentWellsDetail = lazy(() => import('./pages/admin/StudentWellsDetail'));
const ActiveStudentsProgress = lazy(() => import('./pages/admin/ActiveStudentsProgress'));
const BankDetailsManagement = lazy(() => import('./pages/admin/BankDetailsManagement'));
const WellsConnections = lazy(() => import('./pages/admin/WellsConnections'));
const StateWiseDistribution = lazy(() => import('./pages/admin/StateWiseDistribution'));
const DataIntegrity = lazy(() => import('./pages/admin/DataIntegrity'));
const AdminAllWells = lazy(() => import('./pages/admin/AdminAllWells'));
const AdminHonorariumPage = lazy(() => import('./pages/admin/AdminHonorariumPage'));
const Analytics = lazy(() => import('./pages/analytics/Analytics'));
const Reports = lazy(() => import('./pages/analytics/Reports'));
const FinalReport = lazy(() => import('./pages/analytics/FinalReport'));
const OverallAnalysis = lazy(() => import('./pages/analytics/OverallAnalysis'));
const UsersList = lazy(() => import('./pages/users/UsersList'));
const UserDetails = lazy(() => import('./pages/users/UserDetails'));
const HonorariumDashboard = lazy(() => import('./pages/honorarium/HonorariumDashboard'));
const HonorariumReports = lazy(() => import('./pages/honorarium/HonorariumReports'));
const BankDetails = lazy(() => import('./pages/student/BankDetails'));
const MentorBankDetails = lazy(() => import('./pages/settings/MentorBankDetails'));
const Settings = lazy(() => import('./pages/settings/Settings'));
const Profile = lazy(() => import('./pages/settings/Profile'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const NotFound = lazy(() => import('./pages/errors/NotFound'));
const Unauthorized = lazy(() => import('./pages/errors/Unauthorized'));
const InternshipLanding = lazy(() => import('./pages/public/InternshipLanding'));

// Protected Route Component
function ProtectedRoute({ children, allowedRoles = [] }) {
  const { user, loading } = useAuth()

  if (loading) {
    return <LoadingSpinner />
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  // Force password change on first login
  if (user.mustChangePassword) {
    return <Navigate to="/set-password" replace />
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />
  }

  return children
}

// Role-based Dashboard Redirect
function DashboardRedirect() {
  const { user } = useAuth()

  if (!user) {
    return <Navigate to="/login" replace />
  }

  switch (user.role) {
    case 'student':
      return <Navigate to="/dashboard/student" replace />
    case 'mentor':
      return <Navigate to="/dashboard/mentor" replace />
    case 'admin':
    case 'superadmin':
      return <Navigate to="/dashboard/admin" replace />
    default:
      return <Navigate to="/login" replace />
  }
}

function AppRoutes() {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><LoadingSpinner size="lg" /></div>}>
      <Routes>
      {/* Public Landing Page */}
      <Route path="/" element={<InternshipLanding />} />
      
      {/* Public Routes */}
      <Route path="/login" element={
        user ? <DashboardRedirect /> : (
          <AuthLayout>
            <Login />
          </AuthLayout>
        )
      } />

      <Route path="/mentor-login" element={
        user ? <DashboardRedirect /> : (
          <AuthLayout>
            <MentorLogin />
          </AuthLayout>
        )
      } />

      <Route path="/admin-login" element={
        user ? <DashboardRedirect /> : (
          <AuthLayout>
            <AdminLogin />
          </AuthLayout>
        )
      } />

      {/* Legacy alias */}
      <Route path="/admin/login" element={<Navigate to="/admin-login" replace />} />
      
      <Route path="/forgot-password" element={
        <AuthLayout>
          <ForgotPassword />
        </AuthLayout>
      } />
      
      <Route path="/reset-password" element={
        <AuthLayout>
          <ResetPassword />
        </AuthLayout>
      } />

      {/* First-login password setup – accessible to any logged-in user */}
      <Route path="/set-password" element={
        user ? <SetPassword /> : <Navigate to="/login" replace />
      } />

      {/* Protected Routes - All under Layout */}
      <Route element={
        <ProtectedRoute>
          <Layout />
        </ProtectedRoute>
      }>
        {/* Dashboard Routes */}
        <Route path="/dashboard" element={<DashboardRedirect />} />
        <Route path="/app" element={<DashboardRedirect />} />
        <Route path="/app/dashboard" element={<DashboardRedirect />} />

        {/* Role-specific dashboard routes */}
        <Route path="/dashboard/student" element={
          <ProtectedRoute allowedRoles={['student']}>
            <StudentDashboard />
          </ProtectedRoute>
        } />
        
        <Route path="/dashboard/mentor" element={
          <ProtectedRoute allowedRoles={['mentor']}>
            <MentorDashboard />
          </ProtectedRoute>
        } />
        
        <Route path="/dashboard/admin" element={
          <ProtectedRoute allowedRoles={['admin', 'superadmin']}>
            <AdminDashboard />
          </ProtectedRoute>
        } />

        {/* Wells Management */}
        <Route path="/wells" element={<WellsList />} />
        <Route path="/wells/new" element={
          <ProtectedRoute allowedRoles={['student']}>
            <CreateWell />
          </ProtectedRoute>
        } />
        <Route path="/wells/review" element={
          <ProtectedRoute allowedRoles={['mentor', 'admin', 'superadmin']}>
            <WellReview />
          </ProtectedRoute>
        } />
        <Route path="/wells/:id" element={<WellDetails />} />
        <Route path="/wells/:id/review" element={
          <ProtectedRoute allowedRoles={['mentor', 'admin', 'superadmin']}>
            <WellReviewInterface />
          </ProtectedRoute>
        } />

        {/* Admin Pages */}
        <Route path="/admin/wells" element={
          <ProtectedRoute allowedRoles={['admin', 'superadmin']}>
            <AdminAllWells />
          </ProtectedRoute>
        } />
        <Route path="/admin/teachers" element={
          <ProtectedRoute allowedRoles={['admin', 'superadmin']}>
            <TeacherManagement />
          </ProtectedRoute>
        } />
        
        <Route path="/admin/assignments" element={
          <ProtectedRoute allowedRoles={['admin', 'superadmin']}>
            <StudentAssignment />
          </ProtectedRoute>
        } />
        
        <Route path="/admin/students" element={
          <ProtectedRoute allowedRoles={['admin', 'superadmin']}>
            <StudentAssignment />
          </ProtectedRoute>
        } />

        <Route path="/admin/student-wells" element={
          <ProtectedRoute allowedRoles={['admin', 'superadmin']}>
            <StudentWellsDetail />
          </ProtectedRoute>
        } />

        <Route path="/admin/active-students" element={
          <ProtectedRoute allowedRoles={['admin', 'superadmin']}>
            <ActiveStudentsProgress />
          </ProtectedRoute>
        } />

        <Route path="/admin/bank-details" element={
          <ProtectedRoute allowedRoles={['admin', 'superadmin']}>
            <BankDetailsManagement />
          </ProtectedRoute>
        } />

        <Route path="/admin/wells-connections" element={
          <ProtectedRoute allowedRoles={['admin', 'superadmin']}>
            <WellsConnections />
          </ProtectedRoute>
        } />

        <Route path="/admin/state-wise-distribution" element={
          <ProtectedRoute allowedRoles={['admin', 'superadmin']}>
            <StateWiseDistribution />
          </ProtectedRoute>
        } />

        <Route path="/admin/data-integrity" element={
          <ProtectedRoute allowedRoles={['admin', 'superadmin']}>
            <DataIntegrity />
          </ProtectedRoute>
        } />

        <Route path="/admin/honorarium" element={
          <ProtectedRoute allowedRoles={['admin', 'superadmin']}>
            <AdminHonorariumPage />
          </ProtectedRoute>
        } />

        {/* Analytics */}
        <Route path="/analytics" element={
          <ProtectedRoute allowedRoles={['mentor', 'admin', 'superadmin']}>
            <Analytics />
          </ProtectedRoute>
        } />
        
        <Route path="/analysis" element={
          <ProtectedRoute allowedRoles={['mentor', 'admin', 'superadmin']}>
            <OverallAnalysis />
          </ProtectedRoute>
        } />
        
        <Route path="/reports" element={
          <ProtectedRoute allowedRoles={['admin', 'superadmin', 'mentor']}>
            <Reports />
          </ProtectedRoute>
        } />

        <Route path="/reports/final" element={
          <ProtectedRoute allowedRoles={['admin', 'superadmin']}>
            <FinalReport />
          </ProtectedRoute>
        } />

        {/* User Management */}
        <Route path="/users" element={
          <ProtectedRoute allowedRoles={['admin', 'superadmin']}>
            <UsersList />
          </ProtectedRoute>
        } />
        
        <Route path="/users/:id" element={
          <ProtectedRoute allowedRoles={['admin', 'superadmin']}>
            <UserDetails />
          </ProtectedRoute>
        } />

        {/* Honorarium */}
        <Route path="/honorarium" element={<HonorariumDashboard />} />
        <Route path="/honorarium/reports" element={
          <ProtectedRoute allowedRoles={['admin', 'superadmin']}>
            <HonorariumReports />
          </ProtectedRoute>
        } />

        {/* Bank Details */}
        <Route path="/bank-details" element={
          <ProtectedRoute allowedRoles={['student']}>
            <BankDetails />
          </ProtectedRoute>
        } />

        <Route path="/mentor/bank-details" element={
          <ProtectedRoute allowedRoles={['mentor']}>
            <MentorBankDetails />
          </ProtectedRoute>
        } />

        {/* Settings */}
        <Route path="/settings" element={<Settings />} />
        <Route path="/profile" element={<Profile />} />

        {/* Notifications */}
        <Route path="/notifications" element={<NotificationsPage />} />
      </Route>

      {/* Error Routes */}
      <Route path="/unauthorized" element={<Unauthorized />} />
      <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  )
}

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ApiErrorBoundary>
          <AppRoutes />
        </ApiErrorBoundary>
      </AuthProvider>
    </ErrorBoundary>
  )
}

export default App
