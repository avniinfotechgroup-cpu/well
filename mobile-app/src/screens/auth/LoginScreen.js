import React, { useState, useEffect } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
  ActivityIndicator,
  Linking,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Location from 'expo-location'
import { useAuth } from '../../contexts/AuthContext'
import api, { authAPI } from '../../config/api'
import CustomHeader from '../../components/CustomHeader'

const REMEMBER_EMAIL_KEY = 'rememberedEmail:student'

export default function LoginScreen({ navigation }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [location, setLocation] = useState(null)
  const [locationPermission, setLocationPermission] = useState(null)
  const { login, loading } = useAuth()

  useEffect(() => {
    requestLocationPermission()
    loadRememberedEmail()
  }, [])

  const loadRememberedEmail = async () => {
    try {
      const rememberedEmail = await AsyncStorage.getItem(REMEMBER_EMAIL_KEY)
      if (rememberedEmail) {
        setEmail(rememberedEmail)
        setRememberMe(true)
      }
    } catch (error) {
      console.error('Failed to load remembered student email:', error)
    }
  }

  const requestLocationPermission = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync()
      setLocationPermission(status === 'granted')
      
      if (status === 'granted') {
        const currentLocation = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        })
        setLocation(currentLocation)
      } else {
        Alert.alert(
          'Location Permission Required',
          'This app needs location access to capture GPS coordinates for well documentation. Please enable location permissions in your device settings.',
          [{ text: 'OK' }]
        )
      }
    } catch (error) {
      console.error('Error requesting location permission:', error)
    }
  }

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Error', 'Please enter both email and password')
      return
    }

    if (!validateEmail(email)) {
      Alert.alert('Error', 'Please enter a valid email address')
      return
    }

    if (!locationPermission) {
      Alert.alert(
        'Location Required',
        'Location access is required for well documentation. Please enable location permissions.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Enable', onPress: requestLocationPermission }
        ]
      )
      return
    }

    const normalizedEmail = email.trim().toLowerCase()
    const result = await login(
      { email: normalizedEmail, password, portal: 'student' },
      ['student'],
      { rememberMe }
    )
    
    if (!result.success) {
      Alert.alert('Login Failed', result.error)
    } else if (rememberMe) {
      await AsyncStorage.setItem(REMEMBER_EMAIL_KEY, normalizedEmail)
    } else {
      await AsyncStorage.removeItem(REMEMBER_EMAIL_KEY)
    }
  }

  const toggleRememberMe = async () => {
    const nextValue = !rememberMe
    setRememberMe(nextValue)

    if (!nextValue) {
      await AsyncStorage.removeItem(REMEMBER_EMAIL_KEY)
    }
  }

  const validateEmail = (email) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    return emailRegex.test(email)
  }

  const isFormValid = email.trim() && password.trim() && validateEmail(email)

  return (
    <View style={styles.container}>
      {/* Custom Header with Logos */}
      <CustomHeader 
        title="Well Documentation System"
        showBack={false}
        showLogout={false}
      />
      
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView contentContainerStyle={styles.scrollContainer}>
          {/* App Branding */}
          <View style={styles.brandingContainer}>
            <View style={styles.logoContainer}>
              <Ionicons name="water" size={60} color="#3B82F6" />
            </View>
            <Text style={styles.appTitle}>The Pin Well</Text>
          </View>

          {/* Location Status */}
          <View style={styles.locationStatus}>
            <Ionicons 
              name={locationPermission ? "location" : "location-outline"} 
              size={20} 
              color={locationPermission ? "#10B981" : "#EF4444"} 
            />
            <Text style={[
              styles.locationText,
              { color: locationPermission ? "#10B981" : "#EF4444" }
            ]}>
              {locationPermission 
                ? location 
                  ? `Location: ${location.coords.latitude.toFixed(4)}, ${location.coords.longitude.toFixed(4)}`
                  : 'Getting location...'
                : 'Location access required'
              }
            </Text>
          </View>

          {/* Login Form */}
          <View style={styles.form}>
            <View style={styles.inputContainer}>
              <Ionicons
                name="mail-outline"
                size={20} color="#666" style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder="Email Address"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!loading}
              />
            </View>

            <View style={styles.inputContainer}>
              <Ionicons name="lock-closed-outline" size={20} color="#666" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!loading}
              />
              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                style={styles.eyeIcon}
              >
                <Ionicons 
                  name={showPassword ? "eye-outline" : "eye-off-outline"} 
                  size={20} 
                  color="#666" 
                />
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.rememberRow} onPress={toggleRememberMe} activeOpacity={0.85}>
              <View style={[styles.rememberCheckbox, rememberMe && styles.rememberCheckboxActive]}>
                {rememberMe ? <Ionicons name="checkmark" size={14} color="#fff" /> : null}
              </View>
              <View style={styles.rememberCopy}>
                <Text style={styles.rememberTitle}>Remember me</Text>
                <Text style={styles.rememberSubtitle}>Keep this device signed in</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.loginButton,
                (!isFormValid || loading) && styles.loginButtonDisabled
              ]}
              onPress={handleLogin}
              disabled={!isFormValid || loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.loginButtonText}>Login</Text>
              )}
            </TouchableOpacity>

            {/* Forgot Password */}
            <TouchableOpacity
              style={styles.forgotPassword}
              onPress={() => navigation.navigate('ForgotPassword', { role: 'student', returnTo: 'Login' })}
            >
              <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
            </TouchableOpacity>

            {/* Register on AICTE Portal */}
            <TouchableOpacity
              style={styles.registerButton}
              onPress={() => Linking.openURL('https://internship.aicte-india.org/register_new.php')}
            >
              <Ionicons name="person-add-outline" size={16} color="#fff" />
              <Text style={styles.registerButtonText}>Register</Text>
            </TouchableOpacity>
          </View>

          {/* Role Links */}
          <View style={styles.roleLinks}>
            <TouchableOpacity onPress={() => navigation.navigate('MentorLogin')} style={styles.roleLinkItem}>
              <Text style={styles.roleLinkText}>Login as Mentor →</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => navigation.navigate('AdminLogin')} style={[styles.roleLinkItem, styles.roleLinkItemAdmin]}>
              <Text style={[styles.roleLinkText, { color: '#DC2626' }]}>Login as Admin →</Text>
            </TouchableOpacity>
          </View>

          {/* Footer */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>
              Ministry of Housing and Urban Affairs
            </Text>
            <Text style={styles.footerSubtext}>
              Anuvadini Foundation AICTE
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  keyboardView: {
    flex: 1,
  },
  scrollContainer: {
    flexGrow: 1,
    padding: 20,
  },
  brandingContainer: {
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 20,
  },
  logoContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#EBF4FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 15,
  },
  appTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1F2937',
  },
  locationStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 8,
    marginBottom: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  locationText: {
    marginLeft: 8,
    fontSize: 12,
    fontWeight: '500',
  },
  form: {
    marginBottom: 30,
  },
  modeToggle: {
    flexDirection: 'row',
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    padding: 4,
    marginBottom: 16,
    gap: 4,
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 7,
  },
  modeBtnActive: {
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  modeBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6B7280',
  },
  modeBtnTextActive: {
    color: '#2563EB',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 4,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 16,
    color: '#1F2937',
  },
  eyeIcon: {
    padding: 4,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 6,
  },
  rememberCheckbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: '#60A5FA',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    marginRight: 12,
  },
  rememberCheckboxActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  rememberCopy: {
    flex: 1,
  },
  rememberTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E3A8A',
  },
  rememberSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  loginButton: {
    backgroundColor: '#3B82F6',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  loginButtonDisabled: {
    backgroundColor: '#9CA3AF',
    shadowOpacity: 0,
    elevation: 0,
  },
  loginButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  registerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10B981',
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 12,
    gap: 8,
  },
  registerButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  forgotPassword: {
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 2,
  },
  forgotPasswordText: {
    fontSize: 14,
    color: '#3B82F6',
    fontWeight: '500',
  },
  roleLinks: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  roleLinkItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#7C3AED',
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 8,
  },
  roleLinkItemAdmin: {
    borderColor: '#DC2626',
  },
  roleLinkText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#7C3AED',
  },
  footer: {
    alignItems: 'center',
    marginTop: 'auto',
    paddingTop: 20,
  },
  footerText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#4B5563',
    textAlign: 'center',
  },
  footerSubtext: {
    fontSize: 12,
    color: '#9CA3AF',
    textAlign: 'center',
    marginTop: 4,
  },
})
