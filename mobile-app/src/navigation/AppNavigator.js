import React from 'react'
import { NavigationContainer } from '@react-navigation/native'
import { createStackNavigator } from '@react-navigation/stack'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { Ionicons } from '@expo/vector-icons'

import { useAuth } from '../contexts/AuthContext'
import LoadingScreen from '../screens/LoadingScreen'
import CustomHeader from '../components/CustomHeader'

// ── Auth Screens ─────────────────────────────────────────────────────────────
import LoginScreen from '../screens/auth/LoginScreen'
import MentorLoginScreen from '../screens/auth/MentorLoginScreen'
import AdminLoginScreen from '../screens/auth/AdminLoginScreen'
import ForgotPasswordScreen from '../screens/auth/ForgotPasswordScreen'
import ResetPasswordScreen from '../screens/auth/ResetPasswordScreen'
import SetPasswordScreen from '../screens/auth/SetPasswordScreen'

// ── Dashboard Screens ─────────────────────────────────────────────────────────
import StudentDashboardScreen from '../screens/dashboard/DashboardScreen'
import MentorDashboardScreen from '../screens/dashboard/MentorDashboardScreen'
import AdminDashboardScreen from '../screens/dashboard/AdminDashboardScreen'

// ── Wells Screens ─────────────────────────────────────────────────────────────
import WellsListScreen from '../screens/wells/WellsListScreen'
import WellFormScreen from '../screens/wells/WellFormScreen'
import MediaCaptureScreen from '../screens/wells/MediaCaptureScreen'
import WellSubmissionScreen from '../screens/wells/WellSubmissionScreen'
import WellDetailsScreen from '../screens/wells/WellDetailsScreen'
import WellReviewScreen from '../screens/wells/WellReviewScreen'

// ── Admin Screens ─────────────────────────────────────────────────────────────
import TeacherManagementScreen from '../screens/admin/TeacherManagementScreen'
import StudentAssignmentScreen from '../screens/admin/StudentAssignmentScreen'
import AdminAllWellsScreen from '../screens/admin/AdminAllWellsScreen'
import BankDetailsManagementScreen from '../screens/admin/BankDetailsManagementScreen'
import StudentWellsDetailScreen from '../screens/admin/StudentWellsDetailScreen'

// ── Analytics Screens ─────────────────────────────────────────────────────────
import AnalyticsScreen from '../screens/analytics/AnalyticsScreen'
import OverallAnalysisScreen from '../screens/analytics/OverallAnalysisScreen'

// ── Honorarium Screens ────────────────────────────────────────────────────────
import HonorariumScreen from '../screens/honorarium/HonorariumScreen'
import HonorariumReportsScreen from '../screens/honorarium/HonorariumReportsScreen'

// ── User Screens ──────────────────────────────────────────────────────────────
import UsersListScreen from '../screens/users/UsersListScreen'
import UserDetailsScreen from '../screens/users/UserDetailsScreen'

// ── Profile ───────────────────────────────────────────────────────────────────
import ProfileScreen from '../screens/profile/ProfileScreen'

// ── Bank Details ──────────────────────────────────────────────────────────────
import BankDetailsScreen from '../screens/student/BankDetailsScreen'
import MentorBankDetailsScreen from '../screens/profile/MentorBankDetailsScreen'

const Stack = createStackNavigator()
const Tab = createBottomTabNavigator()
const linking = {
  prefixes: ['mohuawells://'],
  config: {
    screens: {
      Login: 'login',
      MentorLogin: 'mentor-login',
      AdminLogin: 'admin-login',
      ForgotPassword: 'forgot-password',
      ResetPassword: 'reset-password',
    },
  },
}

// ─────────────────────────────────────────────────────────────────────────────
//  Auth Stack
// ─────────────────────────────────────────────────────────────────────────────
function AuthNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="MentorLogin" component={MentorLoginScreen} />
      <Stack.Screen name="AdminLogin" component={AdminLoginScreen} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
    </Stack.Navigator>
  )
}

// First-login: force password creation
function SetPasswordNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="SetPassword" component={SetPasswordScreen} />
    </Stack.Navigator>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
//  Wells Stack (shared by all roles)
// ─────────────────────────────────────────────────────────────────────────────
function WellsStackNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        header: ({ navigation, route, options }) => (
          <CustomHeader
            title={options.title || route.name}
            showBack={route.name !== 'WellsList'}
            showLogout={route.name === 'WellsList'}
            navigation={navigation}
          />
        ),
      }}
    >
      <Stack.Screen name="WellsList" component={WellsListScreen} options={{ title: 'My Wells' }} />
      <Stack.Screen name="WellForm" component={WellFormScreen} options={{ title: 'Document Well' }} />
      <Stack.Screen name="MediaCapture" component={MediaCaptureScreen} options={{ title: 'Capture Media' }} />
      <Stack.Screen name="WellSubmission" component={WellSubmissionScreen} options={{ title: 'Review & Submit' }} />
      <Stack.Screen name="WellDetails" component={WellDetailsScreen} options={{ title: 'Well Details' }} />
      <Stack.Screen name="WellReview" component={WellReviewScreen} options={{ title: 'Review Wells' }} />
      <Stack.Screen name="TeacherManagement" component={TeacherManagementScreen} options={{ title: 'Teachers' }} />
      <Stack.Screen name="StudentAssignment" component={StudentAssignmentScreen} options={{ title: 'Assign Students' }} />
      <Stack.Screen name="Analytics" component={AnalyticsScreen} options={{ title: 'Analytics' }} />
      <Stack.Screen name="Honorarium" component={HonorariumScreen} options={{ title: 'Honorarium' }} />
      <Stack.Screen name="HonorariumReports" component={HonorariumReportsScreen} options={{ title: 'Honorarium Reports' }} />
      <Stack.Screen name="UsersList" component={UsersListScreen} options={{ title: 'Users' }} />
      <Stack.Screen name="UserDetails" component={UserDetailsScreen} options={{ title: 'User Details' }} />
    </Stack.Navigator>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
//  STUDENT Tab Navigator
// ─────────────────────────────────────────────────────────────────────────────
function StudentTabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          const icons = {
            Dashboard: focused ? 'home' : 'home-outline',
            BankDetails: focused ? 'card' : 'card-outline',
            Wells: focused ? 'location' : 'location-outline',
            Profile: focused ? 'person' : 'person-outline',
          }
          return <Ionicons name={icons[route.name] || 'ellipse'} size={size} color={color} />
        },
        tabBarActiveTintColor: '#3B82F6',
        tabBarInactiveTintColor: '#9CA3AF',
        header: ({ navigation, route, options }) => (
          <CustomHeader title={options.title || route.name} showLogout navigation={navigation} />
        ),
      })}
    >
      <Tab.Screen name="Dashboard" component={StudentDashboardScreen} options={{ title: 'Dashboard' }} />
      <Tab.Screen name="BankDetails" component={BankDetailsScreen} options={{ title: 'Bank Details' }} />
      <Tab.Screen name="Wells" component={WellsStackNavigator} options={{ headerShown: false, title: 'My Wells' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: 'Profile' }} />
    </Tab.Navigator>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
//  MENTOR Tab Navigator
// ─────────────────────────────────────────────────────────────────────────────
// Review stack so WellDetails is reachable from WellReviewScreen and MentorDashboard
function MentorReviewStackNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        header: ({ navigation, route, options }) => (
          <CustomHeader
            title={options.title || route.name}
            showBack={route.name !== 'WellReview'}
            showLogout={route.name === 'WellReview'}
            navigation={navigation}
          />
        ),
      }}
    >
      <Stack.Screen name="WellReview"   component={WellReviewScreen}   options={{ title: 'Review Wells' }} />
      <Stack.Screen name="WellDetails"  component={WellDetailsScreen}  options={{ title: 'Well Details' }} />
    </Stack.Navigator>
  )
}

function MentorTabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          const icons = {
            Dashboard:       focused ? 'home'              : 'home-outline',
            BankDetails:     focused ? 'card'              : 'card-outline',
            Review:          focused ? 'shield-checkmark'  : 'shield-checkmark-outline',
            OverallAnalysis: focused ? 'analytics'         : 'analytics-outline',
            Profile:         focused ? 'person'            : 'person-outline',
          }
          return <Ionicons name={icons[route.name] || 'ellipse'} size={size} color={color} />
        },
        tabBarActiveTintColor: '#8B5CF6',
        tabBarInactiveTintColor: '#9CA3AF',
        header: ({ navigation, route, options }) => (
          <CustomHeader title={options.title || route.name} showLogout navigation={navigation} />
        ),
      })}
    >
      <Tab.Screen name="Dashboard"       component={MentorDashboardScreen}        options={{ title: 'Dashboard' }} />
      <Tab.Screen name="BankDetails"     component={MentorBankDetailsScreen}      options={{ title: 'Bank Details' }} />
      <Tab.Screen name="Review"          component={MentorReviewStackNavigator}   options={{ headerShown: false, title: 'Review Wells' }} />
      <Tab.Screen name="OverallAnalysis" component={OverallAnalysisScreen}        options={{ title: 'Overall Analysis' }} />
      <Tab.Screen name="Profile"         component={ProfileScreen}                options={{ title: 'Profile' }} />
    </Tab.Navigator>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
//  ADMIN – Dashboard Stack (All Wells / Analytics / Users reachable via Quick Actions)
// ─────────────────────────────────────────────────────────────────────────────
function AdminDashboardStackNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        header: ({ navigation, route, options }) => (
          <CustomHeader
            title={options.title || route.name}
            showBack={route.name !== 'AdminHome'}
            showLogout={route.name === 'AdminHome'}
            navigation={navigation}
          />
        ),
      }}
    >
      <Stack.Screen name="AdminHome"   component={AdminDashboardScreen}  options={{ title: 'Dashboard' }} />
      <Stack.Screen name="AllWells"    component={AdminAllWellsScreen}   options={{ title: 'Student Well Reports' }} />
      <Stack.Screen name="BankDetails" component={BankDetailsManagementScreen} options={{ title: 'Bank Details' }} />
      <Stack.Screen name="Analytics"   component={AnalyticsScreen}       options={{ title: 'Analytics' }} />
      <Stack.Screen name="Honorarium"  component={HonorariumScreen}      options={{ title: 'Honorarium Payments' }} />
      <Stack.Screen name="UsersList"   component={UsersListScreen}       options={{ title: 'All Users' }} />
      <Stack.Screen name="UserDetails" component={UserDetailsScreen}     options={{ title: 'User Details' }} />
      <Stack.Screen name="WellDetails" component={WellDetailsScreen}     options={{ title: 'Well Details' }} />
    </Stack.Navigator>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
//  ADMIN – Teachers Stack
// ─────────────────────────────────────────────────────────────────────────────
function AdminTeachersStackNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        header: ({ navigation, route, options }) => (
          <CustomHeader
            title={options.title || route.name}
            showBack={route.name !== 'TeacherManagement'}
            showLogout={route.name === 'TeacherManagement'}
            navigation={navigation}
          />
        ),
      }}
    >
      <Stack.Screen name="TeacherManagement" component={TeacherManagementScreen} options={{ title: 'Teachers' }} />
      <Stack.Screen name="UserDetails"       component={UserDetailsScreen}       options={{ title: 'User Details' }} />
      <Stack.Screen name="WellDetails"       component={WellDetailsScreen}       options={{ title: 'Well Details' }} />
    </Stack.Navigator>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
//  ADMIN – Assignments Stack
// ─────────────────────────────────────────────────────────────────────────────
function AdminAssignmentsStackNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        header: ({ navigation, route, options }) => (
          <CustomHeader
            title={options.title || route.name}
            showBack={route.name !== 'StudentAssignment'}
            showLogout={route.name === 'StudentAssignment'}
            navigation={navigation}
          />
        ),
      }}
    >
      <Stack.Screen name="StudentAssignment" component={StudentAssignmentScreen} options={{ title: 'Assignments' }} />
      <Stack.Screen name="StudentWellsDetail" component={StudentWellsDetailScreen} options={{ title: 'Student Wells' }} />
      <Stack.Screen name="UserDetails"       component={UserDetailsScreen}       options={{ title: 'User Details' }} />
    </Stack.Navigator>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
//  ADMIN – Bank Details Stack
// ─────────────────────────────────────────────────────────────────────────────
function AdminBankDetailsStackNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        header: ({ navigation, route, options }) => (
          <CustomHeader
            title={options.title || route.name}
            showBack={route.name !== 'BankDetailsManagement'}
            showLogout={route.name === 'BankDetailsManagement'}
            navigation={navigation}
          />
        ),
      }}
    >
      <Stack.Screen name="BankDetailsManagement" component={BankDetailsManagementScreen} options={{ title: 'Bank Details' }} />
    </Stack.Navigator>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
//  ADMIN – Reports Stack (REMOVED - Not needed in mobile app)
// ─────────────────────────────────────────────────────────────────────────────
// function AdminReportsStackNavigator() {
//   return (
//     <Stack.Navigator
//       screenOptions={{
//         header: ({ navigation, route, options }) => (
//           <CustomHeader
//             title={options.title || route.name}
//             showBack={route.name !== 'HonorariumReports'}
//             showLogout={route.name === 'HonorariumReports'}
//             navigation={navigation}
//           />
//         ),
//       }}
//     >
//       <Stack.Screen name="HonorariumReports" component={HonorariumReportsScreen} options={{ title: 'Reports' }} />
//       <Stack.Screen name="UserDetails"       component={UserDetailsScreen}       options={{ title: 'User Details' }} />
//     </Stack.Navigator>
//   )
// }

// ─────────────────────────────────────────────────────────────────────────────
//  ADMIN Tab Navigator  –  Dashboard | Teachers | Assignments | Bank Details | Profile
// ─────────────────────────────────────────────────────────────────────────────
function AdminTabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          const icons = {
            Dashboard:   focused ? 'home'              : 'home-outline',
            Teachers:    focused ? 'people'            : 'people-outline',
            Assignments: focused ? 'shuffle'           : 'shuffle-outline',
            BankDetails: focused ? 'card'              : 'card-outline',
            Reports:     focused ? 'document-text'     : 'document-text-outline',
            Profile:     focused ? 'person'            : 'person-outline',
          }
          return <Ionicons name={icons[route.name] || 'ellipse'} size={size} color={color} />
        },
        tabBarActiveTintColor: '#EF4444',
        tabBarInactiveTintColor: '#9CA3AF',
        headerShown: false,
      })}
    >
      <Tab.Screen name="Dashboard"   component={AdminDashboardStackNavigator}   options={{ title: 'Dashboard' }} />
      <Tab.Screen name="Teachers"    component={AdminTeachersStackNavigator}    options={{ title: 'Teachers' }} />
      <Tab.Screen name="Assignments" component={AdminAssignmentsStackNavigator} options={{ title: 'Assignments' }} />
      <Tab.Screen name="BankDetails" component={AdminBankDetailsStackNavigator} options={{ title: 'Bank Details' }} />
      <Tab.Screen name="Profile"     component={ProfileScreen}                  options={{ title: 'Profile',
        header: ({ navigation, route, options }) => (
          <CustomHeader title="Profile" showLogout navigation={navigation} />
        ),
        headerShown: true,
      }} />
    </Tab.Navigator>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
//  Root App Navigator — role-based
// ─────────────────────────────────────────────────────────────────────────────
export default function AppNavigator() {
  const { isAuthenticated, loading, user } = useAuth()

  if (loading) return <LoadingScreen />

  // Force first-login password change for mentor accounts created via bulk upload
  if (isAuthenticated && user?.mustChangePassword) {
    return (
      <NavigationContainer linking={linking}>
        <SetPasswordNavigator />
      </NavigationContainer>
    )
  }

  const getMainNavigator = () => {
    const role = user?.role
    if (role === 'mentor') return <MentorTabNavigator />
    if (role === 'admin') return <AdminTabNavigator />
    return <StudentTabNavigator /> // default: student
  }

  return (
    <NavigationContainer linking={linking}>
      {isAuthenticated ? getMainNavigator() : <AuthNavigator />}
    </NavigationContainer>
  )
}
