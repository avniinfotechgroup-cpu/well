import React, { useState, useEffect } from 'react'
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  StyleSheet,
  Alert,
} from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { Ionicons } from '@expo/vector-icons'
import Toast from 'react-native-toast-message'
import { bankDetailsAPI } from '../../config/api'
import { useAuth } from '../../contexts/AuthContext'

export default function BankDetailsScreen() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [bankDetails, setBankDetails] = useState(null)
  const [formData, setFormData] = useState({
    accountHolderName: '',
    fatherName: '',
    email: '',
    accountNumber: '',
    ifscCode: '',
    bankName: '',
    branchName: '',
  })
  const [images, setImages] = useState({
    passbookImage: null,
    idCardImage: null,
  })

  useEffect(() => {
    loadBankDetails()
  }, [])

  const loadBankDetails = async () => {
    setLoading(true)
    try {
      const response = await bankDetailsAPI.getBankDetails()
      const details = response.data?.data?.bankDetails
      if (details && details.accountNumber) {
        setBankDetails(details)
        setFormData({
          accountHolderName: details.accountHolderName || '',
          fatherName: details.fatherName || '',
          email: details.email || '',
          accountNumber: details.accountNumber || '',
          ifscCode: details.ifscCode || '',
          bankName: details.bankName || '',
          branchName: details.branchName || '',
        })
      }
    } catch (error) {
      console.error('Load error:', error)
    } finally {
      setLoading(false)
    }
  }

  const pickImage = async (field) => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (status !== 'granted') {
      Alert.alert('Permission Required', 'Please grant camera roll permissions')
      return
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.8,
    })

    if (!result.canceled && result.assets[0]) {
      setImages((prev) => ({ ...prev, [field]: result.assets[0] }))
    }
  }

  const handleSubmit = async () => {
    if (
      !formData.accountHolderName ||
      !formData.fatherName ||
      !formData.email ||
      !formData.accountNumber ||
      !formData.ifscCode
    ) {
      Toast.show({ type: 'error', text1: 'Please fill all required fields' })
      return
    }

    // Validate email format
    const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/
    if (!emailRegex.test(formData.email)) {
      Toast.show({ type: 'error', text1: 'Please enter a valid email address' })
      return
    }

    if (!bankDetails && (!images.passbookImage || !images.idCardImage)) {
      Toast.show({ type: 'error', text1: 'Please upload both images' })
      return
    }

    setSubmitting(true)
    try {
      const formDataToSend = new FormData()
      formDataToSend.append('accountHolderName', formData.accountHolderName)
      formDataToSend.append('fatherName', formData.fatherName)
      formDataToSend.append('email', formData.email.toLowerCase().trim())
      formDataToSend.append('accountNumber', formData.accountNumber)
      formDataToSend.append('ifscCode', formData.ifscCode.toUpperCase())
      formDataToSend.append('bankName', formData.bankName)
      formDataToSend.append('branchName', formData.branchName)

      if (images.passbookImage) {
        formDataToSend.append('passbookImage', {
          uri: images.passbookImage.uri,
          type: 'image/jpeg',
          name: 'passbook.jpg',
        })
      }
      if (images.idCardImage) {
        formDataToSend.append('idCardImage', {
          uri: images.idCardImage.uri,
          type: 'image/jpeg',
          name: 'idcard.jpg',
        })
      }

      await bankDetailsAPI.submitMentorBankDetails(formDataToSend)
      Toast.show({ type: 'success', text1: 'Bank details submitted successfully' })
      loadBankDetails()
    } catch (error) {
      console.error('Submit error:', error)
      const message = error.response?.status === 403
        ? 'Access denied for this role. Please login again and retry.'
        : (error.response?.data?.error || 'Failed to submit')
      Toast.show({ type: 'error', text1: message })
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#3B82F6" />
      </View>
    )
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      <Text style={styles.title}>Bank Details</Text>
      <Text style={styles.subtitle}>Submit your bank account details for honorarium payment</Text>

      {bankDetails && (
        <View
          style={[
            styles.statusCard,
            bankDetails.isVerified ? styles.verifiedCard : styles.pendingCard,
          ]}
        >
          <Ionicons
            name={bankDetails.isVerified ? 'checkmark-circle' : 'time'}
            size={24}
            color={bankDetails.isVerified ? '#10B981' : '#F59E0B'}
          />
          <View style={styles.statusTextContainer}>
            <Text
              style={[
                styles.statusTitle,
                bankDetails.isVerified ? styles.verifiedText : styles.pendingText,
              ]}
            >
              {bankDetails.isVerified ? 'Bank Details Verified' : 'Pending Verification'}
            </Text>
            <Text
              style={[
                styles.statusSubtitle,
                bankDetails.isVerified ? styles.verifiedText : styles.pendingText,
              ]}
            >
              {bankDetails.isVerified
                ? 'Your bank details have been verified'
                : 'Your bank details are under review'}
            </Text>
          </View>
        </View>
      )}

      <View style={styles.form}>
        <View style={styles.inputGroup}>
          <Text style={styles.label}>
            Account Holder Name <Text style={styles.required}>*</Text>
          </Text>
          <TextInput
            style={styles.input}
            value={formData.accountHolderName}
            onChangeText={(text) => setFormData({ ...formData, accountHolderName: text })}
            placeholder="Enter account holder name"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>
            Father's Name <Text style={styles.required}>*</Text>
          </Text>
          <TextInput
            style={styles.input}
            value={formData.fatherName}
            onChangeText={(text) => setFormData({ ...formData, fatherName: text })}
            placeholder="Enter father's name"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>
            Email Address <Text style={styles.required}>*</Text>
          </Text>
          <TextInput
            style={styles.input}
            value={formData.email}
            onChangeText={(text) => setFormData({ ...formData, email: text })}
            placeholder="Enter email address"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>
            Account Number <Text style={styles.required}>*</Text>
          </Text>
          <TextInput
            style={styles.input}
            value={formData.accountNumber}
            onChangeText={(text) => setFormData({ ...formData, accountNumber: text })}
            placeholder="Enter account number"
            keyboardType="numeric"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>
            IFSC Code <Text style={styles.required}>*</Text>
          </Text>
          <TextInput
            style={styles.input}
            value={formData.ifscCode}
            onChangeText={(text) => setFormData({ ...formData, ifscCode: text.toUpperCase() })}
            placeholder="Enter IFSC code"
            autoCapitalize="characters"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Bank Name</Text>
          <TextInput
            style={styles.input}
            value={formData.bankName}
            onChangeText={(text) => setFormData({ ...formData, bankName: text })}
            placeholder="Enter bank name"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Branch Name</Text>
          <TextInput
            style={styles.input}
            value={formData.branchName}
            onChangeText={(text) => setFormData({ ...formData, branchName: text })}
            placeholder="Enter branch name"
          />
        </View>

        <View style={styles.imageSection}>
          <Text style={styles.label}>
            Passbook Image <Text style={styles.required}>*</Text>
          </Text>
          <TouchableOpacity
            style={styles.imagePicker}
            onPress={() => pickImage('passbookImage')}
          >
            {images.passbookImage ? (
              <Image source={{ uri: images.passbookImage.uri }} style={styles.imagePreview} />
            ) : bankDetails?.passbookImage ? (
              <View style={styles.uploadedIndicator}>
                <Ionicons name="document" size={40} color="#10B981" />
                <Text style={styles.uploadedText}>Uploaded</Text>
              </View>
            ) : (
              <View style={styles.uploadPlaceholder}>
                <Ionicons name="cloud-upload" size={40} color="#9CA3AF" />
                <Text style={styles.uploadText}>Tap to upload</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.imageSection}>
          <Text style={styles.label}>
            ID Card Image <Text style={styles.required}>*</Text>
          </Text>
          <TouchableOpacity style={styles.imagePicker} onPress={() => pickImage('idCardImage')}>
            {images.idCardImage ? (
              <Image source={{ uri: images.idCardImage.uri }} style={styles.imagePreview} />
            ) : bankDetails?.idCardImage ? (
              <View style={styles.uploadedIndicator}>
                <Ionicons name="document" size={40} color="#10B981" />
                <Text style={styles.uploadedText}>Uploaded</Text>
              </View>
            ) : (
              <View style={styles.uploadPlaceholder}>
                <Ionicons name="cloud-upload" size={40} color="#9CA3AF" />
                <Text style={styles.uploadText}>Tap to upload</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[styles.submitButton, submitting && styles.submitButtonDisabled]}
          onPress={handleSubmit}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#FFF" />
          ) : (
            <Text style={styles.submitButtonText}>
              {bankDetails ? 'Update' : 'Submit'} Bank Details
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  contentContainer: {
    padding: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 16,
  },
  statusCard: {
    flexDirection: 'row',
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
  },
  verifiedCard: {
    backgroundColor: '#D1FAE5',
  },
  pendingCard: {
    backgroundColor: '#FEF3C7',
  },
  statusTextContainer: {
    marginLeft: 12,
    flex: 1,
  },
  statusTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  statusSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  verifiedText: {
    color: '#065F46',
  },
  pendingText: {
    color: '#92400E',
  },
  form: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 16,
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
    marginBottom: 8,
  },
  required: {
    color: '#EF4444',
  },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    color: '#111827',
  },
  imageSection: {
    marginBottom: 16,
  },
  imagePicker: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#D1D5DB',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 150,
  },
  imagePreview: {
    width: '100%',
    height: 150,
    borderRadius: 8,
  },
  uploadPlaceholder: {
    alignItems: 'center',
  },
  uploadText: {
    marginTop: 8,
    fontSize: 14,
    color: '#6B7280',
  },
  uploadedIndicator: {
    alignItems: 'center',
  },
  uploadedText: {
    marginTop: 8,
    fontSize: 14,
    color: '#10B981',
    fontWeight: '500',
  },
  submitButton: {
    backgroundColor: '#3B82F6',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '600',
  },
})
