import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import {
  User, Mail, Phone, Building2, GraduationCap,
  MapPin, BookOpen, Hash, CheckCircle, AlertTriangle,
  Edit3, Save, X
} from 'lucide-react'

const AICTE_FIELDS = [
  { key: 'student_uid', label: 'AICTE Student UID', icon: Hash },
  { key: 'student_first_name', label: 'First Name', icon: User },
  { key: 'student_last_name', label: 'Last Name', icon: User },
  { key: 'student_email', label: 'Student Email', icon: Mail },
  { key: 'student_contact', label: 'Contact Number', icon: Phone },
  { key: 'student_course', label: 'Course', icon: GraduationCap },
  { key: 'student_stream', label: 'Stream / Branch', icon: BookOpen },
  { key: 'student_year', label: 'Year of Study', icon: BookOpen },
  { key: 'student_city', label: 'City', icon: MapPin, editable: true, formKey: 'city' },
  { key: 'student_state', label: 'State', icon: MapPin, editable: true, formKey: 'state' },
]

const locationFromUser = (user) => {
  const aicte = user?.aicteProfile || {}
  return {
    city: user?.city || aicte.student_city || '',
    state: user?.state || aicte.student_state || '',
  }
}

const isEmpty = (val) => !val || String(val).trim() === ''

function displayValue(value) {
  return isEmpty(value) ? 'Not set' : value
}

function InfoRow({ icon: Icon, label, value }) {
  const empty = isEmpty(value)

  return (
    <div className="flex items-start gap-3 py-3 border-b border-gray-100 last:border-0">
      <Icon className="h-4 w-4 text-gray-400 mt-0.5 flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-xs text-gray-500 font-medium">{label}</p>
        <p className={`text-sm font-semibold truncate ${empty ? 'text-gray-400 italic' : 'text-gray-900'}`}>
          {displayValue(value)}
        </p>
      </div>
    </div>
  )
}

function LocationActions({ isEditing, isSaving, onEdit, onSave, onCancel }) {
  if (isEditing) {
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSaving}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <X className="h-3.5 w-3.5" />
          Cancel
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={isSaving}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-70"
        >
          <Save className="h-3.5 w-3.5" />
          {isSaving ? 'Saving...' : 'Save'}
        </button>
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={onEdit}
      className="inline-flex items-center gap-1.5 rounded-lg border border-primary-200 bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary-700 hover:bg-primary-100"
    >
      <Edit3 className="h-3.5 w-3.5" />
      Edit
    </button>
  )
}

function EditableLocationField({ icon: Icon, label, value, formValue, onChange, isEditing }) {
  const empty = isEmpty(value)

  return (
    <div className="py-3 border-b border-gray-100 last:border-0">
      <label className="flex items-center gap-1.5 text-xs text-gray-500 font-medium mb-1">
        <Icon className="h-3.5 w-3.5" />
        {label}
        {!isEditing && empty && (
          <span className="ml-1 inline-flex items-center gap-1 text-amber-500 text-xs">
            <AlertTriangle className="h-3 w-3" />
            Empty
          </span>
        )}
        {!isEditing && !empty && (
          <CheckCircle className="h-3 w-3 text-green-500 ml-1" />
        )}
      </label>

      {isEditing ? (
        <input
          type="text"
          value={formValue}
          onChange={(event) => onChange(event.target.value)}
          maxLength={100}
          placeholder={`Enter ${label.toLowerCase()}`}
          className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-900 outline-none transition focus:border-primary-500 focus:ring-2 focus:ring-primary-100"
        />
      ) : (
        <p className={`text-sm font-semibold ${empty ? 'text-gray-400 italic' : 'text-gray-900'}`}>
          {displayValue(value)}
        </p>
      )}
    </div>
  )
}

export default function Profile() {
  const { user, updateProfileLocation } = useAuth()
  const [isEditingLocation, setIsEditingLocation] = useState(false)
  const [isSavingLocation, setIsSavingLocation] = useState(false)
  const [locationForm, setLocationForm] = useState({ city: '', state: '' })

  const aicte = user?.aicteProfile || {}
  const location = useMemo(() => locationFromUser(user), [user])

  useEffect(() => {
    if (!isEditingLocation) {
      setLocationForm(location)
    }
  }, [isEditingLocation, location])

  const roleLabel = user?.role
    ? user.role.charAt(0).toUpperCase() + user.role.slice(1).toLowerCase()
    : 'User'

  const isStudent = user?.role === 'student'
  const isMentor = user?.role === 'mentor'
  const canEditLocation = isStudent || isMentor
  const hasEmptyFields = isStudent && AICTE_FIELDS.some(({ key }) => {
    const currentValue = key === 'student_city' ? location.city : key === 'student_state' ? location.state : aicte[key]
    return isEmpty(currentValue)
  })

  const startEditingLocation = () => {
    setLocationForm(location)
    setIsEditingLocation(true)
  }

  const cancelEditingLocation = () => {
    setLocationForm(location)
    setIsEditingLocation(false)
  }

  const saveLocation = async () => {
    if (!canEditLocation) return

    setIsSavingLocation(true)
    const result = await updateProfileLocation({
      city: locationForm.city,
      state: locationForm.state,
    })
    setIsSavingLocation(false)

    if (result.success) {
      setIsEditingLocation(false)
    }
  }

  const setLocationValue = (key, value) => {
    setLocationForm((current) => ({ ...current, [key]: value }))
  }

  return (
    <div className="max-w-3xl mx-auto space-y-8 pb-10">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">My Profile</h2>
          <p className="mt-1 text-sm text-gray-500">View your profile information</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-primary-600 to-blue-600 h-24" />
        <div className="px-6 pb-6">
          <div className="flex items-end gap-4 -mt-10 mb-4">
            <div className="h-20 w-20 rounded-full bg-white border-4 border-white shadow-md flex items-center justify-center">
              <span className="text-3xl font-bold text-primary-600">
                {user?.name?.charAt(0)?.toUpperCase() || 'U'}
              </span>
            </div>
            <div className="mb-1">
              <h3 className="text-xl font-bold text-gray-900">{user?.name}</h3>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 capitalize">
                {roleLabel}
              </span>
            </div>
          </div>
          <div>
            <InfoRow icon={Mail} label="Email Address" value={user?.email} />
            <InfoRow icon={Building2} label="Institution ID" value={user?.institutionId?.replace(/^AICTE-/i, '') || 'Not set'} />
            {user?.institutionName && (
              <InfoRow icon={Building2} label="Institution Name" value={user.institutionName} />
            )}
          </div>
        </div>
      </div>

      {isStudent && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-blue-600" />
              <h3 className="text-lg font-bold text-gray-900">AICTE Profile</h3>
            </div>
            <LocationActions
              isEditing={isEditingLocation}
              isSaving={isSavingLocation}
              onEdit={startEditingLocation}
              onSave={saveLocation}
              onCancel={cancelEditingLocation}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8">
            {AICTE_FIELDS.map(({ key, label, icon: Icon, editable, formKey }) => {
              const currentValue = key === 'student_city' ? location.city : key === 'student_state' ? location.state : aicte[key]

              if (editable) {
                return (
                  <EditableLocationField
                    key={key}
                    icon={Icon}
                    label={label}
                    value={currentValue}
                    formValue={locationForm[formKey]}
                    onChange={(value) => setLocationValue(formKey, value)}
                    isEditing={isEditingLocation}
                  />
                )
              }

              const empty = isEmpty(currentValue)
              return (
                <div key={key} className="py-3 border-b border-gray-100 last:border-0">
                  <label className="flex items-center gap-1.5 text-xs text-gray-500 font-medium mb-1">
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                    {empty && (
                      <span className="ml-1 inline-flex items-center gap-1 text-amber-500 text-xs">
                        <AlertTriangle className="h-3 w-3" />
                        Empty
                      </span>
                    )}
                    {!empty && (
                      <CheckCircle className="h-3 w-3 text-green-500 ml-1" />
                    )}
                  </label>
                  <p className={`text-sm font-semibold ${empty ? 'text-gray-400 italic' : 'text-gray-900'}`}>
                    {displayValue(currentValue)}
                  </p>
                </div>
              )
            })}
          </div>

          {!hasEmptyFields && (
            <div className="mt-5 flex items-center gap-2 p-3 bg-green-50 border border-green-200 rounded-lg">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <p className="text-sm text-green-700 font-medium">All profile information is complete!</p>
            </div>
          )}
        </div>
      )}

      {isMentor && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-blue-600" />
              <h3 className="text-lg font-bold text-gray-900">Location Details</h3>
            </div>
            <LocationActions
              isEditing={isEditingLocation}
              isSaving={isSavingLocation}
              onEdit={startEditingLocation}
              onSave={saveLocation}
              onCancel={cancelEditingLocation}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8">
            <EditableLocationField
              icon={MapPin}
              label="City"
              value={location.city}
              formValue={locationForm.city}
              onChange={(value) => setLocationValue('city', value)}
              isEditing={isEditingLocation}
            />
            <EditableLocationField
              icon={MapPin}
              label="State"
              value={location.state}
              formValue={locationForm.state}
              onChange={(value) => setLocationValue('state', value)}
              isEditing={isEditingLocation}
            />
          </div>
        </div>
      )}
    </div>
  )
}
