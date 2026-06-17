import React, { useState } from 'react'
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, Alert, ActivityIndicator,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../../contexts/AuthContext'

export default function ForgotPasswordScreen({ navigation, route }) {
  const role = route?.params?.role || 'student'
  const returnTo = route?.params?.returnTo || 'Login'
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [devResetToken, setDevResetToken] = useState('')
  const [error, setError] = useState('')
  const { forgotPassword } = useAuth()

  const validRole = role === 'student' || role === 'mentor'

  const validateEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)

  const handleSubmit = async () => {
    setError('')
    if (!validRole) {
      setError('Invalid reset link. Please open Forgot Password from the correct login portal.')
      return
    }
    if (!email.trim()) {
      setError('Please enter your email address')
      return
    }
    if (!validateEmail(email.trim())) {
      setError('Please enter a valid email address')
      return
    }
    setLoading(true)
    const result = await forgotPassword(email.trim(), role)
    setLoading(false)
    if (result.success) {
      setDevResetToken(result.resetToken || '')
      setSent(true)
    } else {
      setError(result.error || 'Failed to send reset link')
    }
  }

  if (sent) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.successContainer}>
          <View style={styles.successIcon}>
            <Ionicons name="mail-open" size={60} color="#3B82F6" />
          </View>
          <Text style={styles.successTitle}>Check Your Email</Text>
          <Text style={styles.successMessage}>
            We have sent a password reset link to:{'\n'}
            <Text style={styles.emailHighlight}>{email}</Text>
          </Text>
          {!!devResetToken && (
            <TouchableOpacity
              style={[styles.backBtn, { marginBottom: 12 }]}
              onPress={() => navigation.navigate('ResetPassword', { token: devResetToken, role, returnTo })}
            >
              <Text style={styles.backBtnText}>Reset Now (Development)</Text>
            </TouchableOpacity>
          )}
          <Text style={styles.successNote}>
            Didn't receive the email? Check your spam folder or try again.
          </Text>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.navigate(returnTo)}>
            <Text style={styles.backBtnText}>Back to Login</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.resendBtn} onPress={() => setSent(false)}>
            <Text style={styles.resendBtnText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    )
  }

  if (!validRole) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 }}>
          <Text style={{ fontSize: 22, fontWeight: 'bold', color: '#DC2626', marginBottom: 16, textAlign: 'center' }}>
            Invalid Forgot Password Link
          </Text>
          <Text style={{ fontSize: 15, color: '#6B7280', textAlign: 'center', marginBottom: 24 }}>
            Please open forgot password from Student or Mentor login page.
          </Text>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.navigate('Login')}>
            <Text style={styles.backBtnText}>Student Login</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.navigate('MentorLogin')}>
            <Text style={styles.backBtnText}>Mentor Login</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
          {/* Back button */}
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color="#374151" />
          </TouchableOpacity>

          {/* Icon */}
          <View style={styles.iconContainer}>
            <Ionicons name="lock-open-outline" size={64} color="#3B82F6" />
          </View>

          <Text style={styles.title}>Forgot Password?</Text>
          <Text style={styles.subtitle}>
            Enter your {role === 'mentor' ? 'mentor' : role === 'admin' ? 'admin' : 'student'} email address and we'll send you a link to reset your password.
          </Text>


          {/* Email Input */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Email Address <Text style={styles.required}>*</Text></Text>
            <View style={styles.inputWrapper}>
              <Ionicons name="mail-outline" size={20} color="#9CA3AF" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Enter your email"
                placeholderTextColor="#9CA3AF"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                returnKeyType="done"
                onSubmitEditing={handleSubmit}
              />
            </View>
          </View>

          {/* Error Message */}
          {!!error && (
            <View style={{ backgroundColor: '#FEE2E2', borderRadius: 8, padding: 12, marginBottom: 16 }}>
              <Text style={{ color: '#DC2626', fontSize: 14 }}>{error}</Text>
            </View>
          )}

          {/* Submit Button */}
          <TouchableOpacity
            style={[styles.submitBtn, (!email.trim() || loading) && styles.submitBtnDisabled]}
            onPress={handleSubmit}
            disabled={!email.trim() || loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.submitBtnText}>Send Reset Link</Text>
            )}
          </TouchableOpacity>

          {/* Back to login */}
          <TouchableOpacity style={styles.loginLink} onPress={() => navigation.navigate(returnTo)}>
            <Ionicons name="arrow-back" size={16} color="#3B82F6" />
            <Text style={styles.loginLinkText}> Back to Login</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  keyboardView: { flex: 1 },
  scrollContainer: { flexGrow: 1, padding: 24 },
  backButton: { width: 40, height: 40, justifyContent: 'center', marginBottom: 24 },
  iconContainer: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: '#EFF6FF', justifyContent: 'center', alignItems: 'center',
    alignSelf: 'center', marginBottom: 24,
  },
  title: { fontSize: 26, fontWeight: 'bold', color: '#111827', textAlign: 'center', marginBottom: 12 },
  subtitle: { fontSize: 14, color: '#6B7280', textAlign: 'center', lineHeight: 22, marginBottom: 32 },
  inputGroup: { marginBottom: 24 },
  label: { fontSize: 14, fontWeight: '600', color: '#374151', marginBottom: 8 },
  required: { color: '#EF4444' },
  inputWrapper: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB',
    paddingHorizontal: 14, shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 2, elevation: 1,
  },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, height: 48, fontSize: 15, color: '#111827' },
  submitBtn: {
    backgroundColor: '#2563EB', borderRadius: 12, height: 52,
    justifyContent: 'center', alignItems: 'center',
    shadowColor: '#2563EB', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 6,
  },
  submitBtnDisabled: { backgroundColor: '#93C5FD', shadowOpacity: 0 },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  loginLink: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 20 },
  loginLinkText: { color: '#3B82F6', fontSize: 14, fontWeight: '600' },
  successContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  successIcon: {
    width: 110, height: 110, borderRadius: 55,
    backgroundColor: '#EFF6FF', justifyContent: 'center', alignItems: 'center', marginBottom: 28,
  },
  successTitle: { fontSize: 24, fontWeight: 'bold', color: '#111827', marginBottom: 16 },
  successMessage: { fontSize: 15, color: '#6B7280', textAlign: 'center', lineHeight: 24, marginBottom: 12 },
  emailHighlight: { color: '#2563EB', fontWeight: '600' },
  successNote: { fontSize: 13, color: '#9CA3AF', textAlign: 'center', marginBottom: 32, lineHeight: 20 },
  backBtn: {
    backgroundColor: '#2563EB', borderRadius: 12, height: 52,
    width: '100%', justifyContent: 'center', alignItems: 'center', marginBottom: 12,
  },
  backBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  resendBtn: {
    borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, height: 52,
    width: '100%', justifyContent: 'center', alignItems: 'center',
  },
  resendBtnText: { color: '#374151', fontSize: 16, fontWeight: '600' },
})
