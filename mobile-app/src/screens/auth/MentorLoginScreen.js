import React, { useEffect, useState } from 'react'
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
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useAuth } from '../../contexts/AuthContext'
import CustomHeader from '../../components/CustomHeader'

const REMEMBER_EMAIL_KEY = 'rememberedEmail:mentor'

export default function MentorLoginScreen({ navigation }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const { login, loading } = useAuth()

  useEffect(() => {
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
      console.error('Failed to load remembered mentor email:', error)
    }
  }

  const validateEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)
  const isFormValid = email.trim() && password.trim() && validateEmail(email)

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Error', 'Please enter both email and password')
      return
    }
    const normalizedEmail = email.trim().toLowerCase()
    const result = await login({ email: normalizedEmail, password, portal: 'mentor' }, ['mentor'], { rememberMe })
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

  return (
    <View style={styles.container}>
      <CustomHeader title="Mentor Portal" showBack={false} showLogout={false} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.keyboardView}>
        <ScrollView contentContainerStyle={styles.scrollContainer}>

          {/* Branding */}
          <View style={styles.brandingContainer}>
            <View style={[styles.logoContainer, { backgroundColor: '#F3E8FF' }]}>
              <Ionicons name="people" size={60} color="#7C3AED" />
            </View>
            <Text style={styles.appTitle}>Mentor Portal</Text>
            <Text style={styles.appSubtitle}>The Pin Well Documentation System</Text>
          </View>

          {/* Form */}
          <View style={styles.form}>
            <Text style={styles.formTitle}>Mentor Sign In</Text>
            <Text style={styles.formSubtitle}>For registered mentors only</Text>

            <View style={styles.inputContainer}>
              <Ionicons name="mail-outline" size={20} color="#7C3AED" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Mentor Email Address"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!loading}
              />
            </View>

            <View style={styles.inputContainer}>
              <Ionicons name="lock-closed-outline" size={20} color="#7C3AED" style={styles.inputIcon} />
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
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeIcon}>
                <Ionicons name={showPassword ? 'eye-outline' : 'eye-off-outline'} size={20} color="#9CA3AF" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.rememberRow} onPress={toggleRememberMe} activeOpacity={0.85}>
              <View style={[styles.rememberCheckbox, rememberMe && styles.rememberCheckboxActive]}>
                {rememberMe ? <Ionicons name="checkmark" size={14} color="#fff" /> : null}
              </View>
              <View style={styles.rememberCopy}>
                <Text style={styles.rememberTitle}>Remember me</Text>
                <Text style={styles.rememberSubtitle}>Keep mentor login on this device</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.loginButton, (!isFormValid || loading) && styles.loginButtonDisabled]}
              onPress={handleLogin}
              disabled={!isFormValid || loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.loginButtonText}>Sign in as Mentor</Text>
              )}
            </TouchableOpacity>

            {/* Forgot Password */}
            <TouchableOpacity
              style={styles.forgotPassword}
              onPress={() => navigation.navigate('ForgotPassword', { role: 'mentor', returnTo: 'MentorLogin' })}
            >
              <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
            </TouchableOpacity>
          </View>

          {/* Role Links */}
          <View style={styles.roleLinks}>
            <TouchableOpacity onPress={() => navigation.navigate('Login')} style={[styles.roleLinkItem, { borderColor: '#3B82F6' }]}>
              <Text style={[styles.roleLinkText, { color: '#3B82F6' }]}>← Student Login</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => navigation.navigate('AdminLogin')} style={[styles.roleLinkItem, { borderColor: '#DC2626' }]}>
              <Text style={[styles.roleLinkText, { color: '#DC2626' }]}>Login as Admin →</Text>
            </TouchableOpacity>
          </View>

          {/* Footer */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>Ministry of Housing and Urban Affairs</Text>
            <Text style={styles.footerSubtext}>Anuvadini Foundation AICTE</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  keyboardView: { flex: 1 },
  scrollContainer: { flexGrow: 1, padding: 20 },
  brandingContainer: { alignItems: 'center', marginTop: 20, marginBottom: 28 },
  logoContainer: { width: 100, height: 100, borderRadius: 50, justifyContent: 'center', alignItems: 'center', marginBottom: 15 },
  appTitle: { fontSize: 24, fontWeight: 'bold', color: '#1F2937' },
  appSubtitle: { fontSize: 13, color: '#6B7280', marginTop: 4, textAlign: 'center' },
  form: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 4,
  },
  formTitle: { fontSize: 20, fontWeight: 'bold', color: '#1F2937', marginBottom: 4 },
  formSubtitle: { fontSize: 13, color: '#6B7280', marginBottom: 20 },
  inputContainer: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#F9FAFB',
    borderRadius: 12, paddingHorizontal: 16, paddingVertical: 4, marginBottom: 16,
    borderWidth: 1, borderColor: '#E5E7EB',
  },
  inputIcon: { marginRight: 12 },
  input: { flex: 1, fontSize: 15, color: '#1F2937', paddingVertical: 12 },
  eyeIcon: { padding: 4 },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F3FF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DDD6FE',
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 6,
  },
  rememberCheckbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: '#8B5CF6',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    marginRight: 12,
  },
  rememberCheckboxActive: {
    backgroundColor: '#7C3AED',
    borderColor: '#7C3AED',
  },
  rememberCopy: { flex: 1 },
  rememberTitle: { fontSize: 14, fontWeight: '600', color: '#5B21B6' },
  rememberSubtitle: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  loginButton: {
    backgroundColor: '#7C3AED', borderRadius: 12, paddingVertical: 14,
    alignItems: 'center', marginTop: 4,
    shadowColor: '#7C3AED', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 8, elevation: 6,
  },
  loginButtonDisabled: { backgroundColor: '#C4B5FD', shadowOpacity: 0 },
  loginButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  forgotPassword: { alignItems: 'center', marginTop: 12 },
  forgotPasswordText: { fontSize: 14, color: '#7C3AED', fontWeight: '500' },
  roleLinks: { flexDirection: 'row', gap: 12, marginBottom: 24 },
  roleLinkItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#6B7280',
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 8,
  },
  roleLinkText: { fontSize: 14, fontWeight: '600', color: '#6B7280' },
  footer: { alignItems: 'center', marginTop: 8, marginBottom: 20 },
  footerText: { fontSize: 12, color: '#9CA3AF', textAlign: 'center' },
  footerSubtext: { fontSize: 11, color: '#D1D5DB', marginTop: 2 },
})
