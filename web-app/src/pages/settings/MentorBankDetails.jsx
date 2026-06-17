import { useState, useEffect } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { bankDetailsAPI } from '../../services/api'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Upload, CheckCircle, Loader2, FileText, CreditCard } from 'lucide-react'
import toast from 'react-hot-toast'

export default function MentorBankDetails() {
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
    branchName: ''
  })
  const [files, setFiles] = useState({
    passbookImage: null,
    idCardImage: null
  })
  const [previews, setPreviews] = useState({
    passbookImage: null,
    idCardImage: null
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
          branchName: details.branchName || ''
        })
      }
    } catch (error) {
      console.error('Load bank details error:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
  }

  const handleFileChange = (e, fieldName) => {
    const file = e.target.files[0]
    if (!file) return

    if (file.size > 5 * 1024 * 1024) {
      toast.error('File size must be less than 5MB')
      return
    }

    setFiles(prev => ({ ...prev, [fieldName]: file }))
    
    const reader = new FileReader()
    reader.onloadend = () => {
      setPreviews(prev => ({ ...prev, [fieldName]: reader.result }))
    }
    reader.readAsDataURL(file)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!formData.accountHolderName || !formData.fatherName || !formData.email || !formData.accountNumber || !formData.ifscCode) {
      toast.error('Please fill all required fields')
      return
    }

    // Validate email format
    const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/
    if (!emailRegex.test(formData.email)) {
      toast.error('Please enter a valid email address')
      return
    }

    if (!bankDetails && (!files.passbookImage || !files.idCardImage)) {
      toast.error('Please upload both passbook and ID card images')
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
      
      if (files.passbookImage) {
        formDataToSend.append('passbookImage', files.passbookImage)
      }
      if (files.idCardImage) {
        formDataToSend.append('idCardImage', files.idCardImage)
      }

      await bankDetailsAPI.submitMentorBankDetails(formDataToSend)
      toast.success('Bank details submitted successfully')
      loadBankDetails()
    } catch (error) {
      console.error('Submit error:', error)
      toast.error(error.response?.data?.error || 'Failed to submit bank details')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Bank Details</h1>
        <p className="mt-1 text-sm text-gray-500">
          Submit your bank account details for honorarium payment
        </p>
      </div>

      {bankDetails && (
        <Card className="bg-blue-50 border-blue-200">
          <div className="p-4 flex items-start gap-3">
            <CheckCircle className="h-5 w-5 text-blue-600 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-blue-900">
                Bank Details Submitted
              </p>
              <p className="text-xs mt-1 text-blue-700">
                Your bank details have been submitted successfully. You can update them below if needed.
              </p>
            </div>
          </div>
        </Card>
      )}

      <Card>
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Account Holder Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                name="accountHolderName"
                value={formData.accountHolderName}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Father's Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                name="fatherName"
                value={formData.fatherName}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Email Address <span className="text-red-500">*</span>
              </label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="your.email@example.com"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Account Number <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                name="accountNumber"
                value={formData.accountNumber}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                IFSC Code <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                name="ifscCode"
                value={formData.ifscCode}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 uppercase"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Bank Name
              </label>
              <input
                type="text"
                name="bankName"
                value={formData.bankName}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Branch Name
              </label>
              <input
                type="text"
                name="branchName"
                value={formData.branchName}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Passbook Image <span className="text-red-500">*</span>
              </label>
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 min-h-[200px] flex items-center justify-center">
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => handleFileChange(e, 'passbookImage')}
                  className="hidden"
                  id="passbook-upload"
                />
                <label htmlFor="passbook-upload" className="cursor-pointer w-full">
                  {previews.passbookImage ? (
                    <img src={previews.passbookImage} alt="Passbook" className="w-full h-48 object-contain" />
                  ) : bankDetails?.passbookImage ? (
                    <div className="flex flex-col items-center">
                      <img 
                        src={`${import.meta.env.VITE_API_URL?.replace('/api', '') || ''}/${bankDetails.passbookImage}`}
                        alt="Passbook"
                        className="w-full h-48 object-contain mb-2"
                        onError={(e) => {
                          e.target.style.display = 'none'
                          e.target.nextSibling.style.display = 'flex'
                        }}
                      />
                      <div style={{ display: 'none' }} className="flex items-center gap-2 text-green-600">
                        <FileText className="h-8 w-8" />
                        <span className="text-sm">Uploaded - Click to change</span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center">
                      <Upload className="h-8 w-8 text-gray-400 mb-2" />
                      <span className="text-sm text-gray-600">Click to upload</span>
                    </div>
                  )}
                </label>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                ID Card Image <span className="text-red-500">*</span>
              </label>
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 min-h-[200px] flex items-center justify-center">
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => handleFileChange(e, 'idCardImage')}
                  className="hidden"
                  id="idcard-upload"
                />
                <label htmlFor="idcard-upload" className="cursor-pointer w-full">
                  {previews.idCardImage ? (
                    <img src={previews.idCardImage} alt="ID Card" className="w-full h-48 object-contain" />
                  ) : bankDetails?.idCardImage ? (
                    <div className="flex flex-col items-center">
                      <img 
                        src={`${import.meta.env.VITE_API_URL?.replace('/api', '') || ''}/${bankDetails.idCardImage}`}
                        alt="ID Card"
                        className="w-full h-48 object-contain mb-2"
                        onError={(e) => {
                          e.target.style.display = 'none'
                          e.target.nextSibling.style.display = 'flex'
                        }}
                      />
                      <div style={{ display: 'none' }} className="flex items-center gap-2 text-green-600">
                        <FileText className="h-8 w-8" />
                        <span className="text-sm">Uploaded - Click to change</span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center">
                      <Upload className="h-8 w-8 text-gray-400 mb-2" />
                      <span className="text-sm text-gray-600">Click to upload</span>
                    </div>
                  )}
                </label>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <><Loader2 className="h-4 w-4 animate-spin mr-2" />Submitting...</>
              ) : (
                <><CreditCard className="h-4 w-4 mr-2" />{bankDetails ? 'Update' : 'Submit'} Bank Details</>
              )}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
