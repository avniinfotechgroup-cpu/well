// User roles
const USER_ROLES = {
  STUDENT: 'student',
  MENTOR: 'mentor',
  ADMIN: 'admin',
  SUPERADMIN: 'superadmin'
};

// Well types
const WELL_TYPES = {
  STEPWELL: 'stepwell',
  BORE: 'bore',
  DUG: 'dug',
  TUBE: 'tube',
  ARTESIAN: 'artesian',
  OPEN_WELL: 'open-well',
  HAND_PUMP: 'hand-pump',
  SUBMERSIBLE: 'submersible',
  RING_WELL: 'ring-well'
};

// Operational status
const OPERATIONAL_STATUS = {
  FUNCTIONAL: 'functional',
  NON_FUNCTIONAL: 'non-functional',
  PARTIALLY_FUNCTIONAL: 'partially-functional'
};

// Primary usage
const PRIMARY_USAGE = {
  DOMESTIC: 'domestic',
  IRRIGATION: 'irrigation',
  INDUSTRIAL: 'industrial',
  COMMERCIAL: 'commercial'
};

// Ownership types
const OWNERSHIP = {
  PRIVATE: 'private',
  COMMUNITY: 'community',
  GOVERNMENT: 'government'
};

// Water quality
const WATER_QUALITY = {
  GOOD: 'good',
  AVERAGE: 'average',
  POOR: 'poor',
  UNKNOWN: 'unknown'
};

// Risk indicators
const RISK_INDICATORS = {
  POLLUTION: 'Pollution Nearby',
  ENCROACHMENT: 'Encroachment Nearby',
  INDUSTRIAL: 'Industrial Activity Nearby',
  WASTE: 'Waste Dump Around'
};

// Approval status
const APPROVAL_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected'
};

// Honorarium status
const HONORARIUM_STATUS = {
  PENDING: 'pending',
  PROCESSED: 'processed',
  PAID: 'paid'
};

// Business rules
const BUSINESS_RULES = {
  MAX_WELLS_PER_STUDENT: 5,
  MAX_STUDENTS_PER_MENTOR: 10,
  REQUIRED_IMAGES_COUNT: 3, // App collects 3 images per well
  DUPLICATE_DETECTION_RADIUS: 50, // meters
  STUDENT_HONORARIUM: 200, // INR
  MENTOR_HONORARIUM: 2000, // INR
  TARGET_WELLS: 10000
};

// File upload constraints
const FILE_CONSTRAINTS = {
  MAX_FILE_SIZE: 10 * 1024 * 1024, // 10MB
  MAX_FILES_PER_UPLOAD: 5,
  ALLOWED_IMAGE_TYPES: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
  ALLOWED_VIDEO_TYPES: ['video/mp4', 'video/mpeg', 'video/quicktime'],
  REEL_MAX_DURATION: 30 // seconds
};

// Indian geographical boundaries (approximate)
const INDIA_BOUNDARIES = {
  MIN_LATITUDE: 6.4627,
  MAX_LATITUDE: 35.5137,
  MIN_LONGITUDE: 68.1097,
  MAX_LONGITUDE: 97.4152
};

// API response messages
const MESSAGES = {
  SUCCESS: {
    LOGIN: 'Login successful',
    LOGOUT: 'Logout successful',
    WELL_CREATED: 'Well record created successfully',
    WELL_UPDATED: 'Well record updated successfully',
    WELL_APPROVED: 'Well approved successfully',
    WELL_REJECTED: 'Well rejected successfully',
    FILE_UPLOADED: 'Files uploaded successfully'
  },
  ERROR: {
    UNAUTHORIZED: 'Access denied. Please login.',
    FORBIDDEN: 'Access denied. Insufficient permissions.',
    INVALID_CREDENTIALS: 'Invalid email or password',
    USER_NOT_FOUND: 'User not found',
    WELL_NOT_FOUND: 'Well record not found',
    MAX_WELLS_EXCEEDED: `Cannot submit more than ${BUSINESS_RULES.MAX_WELLS_PER_STUDENT} wells`,
    MAX_STUDENTS_EXCEEDED: `Cannot assign more than ${BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR} students`,
    INVALID_COORDINATES: 'GPS coordinates must be within Indian boundaries',
    DUPLICATE_WELL: 'A well already exists within 50 meters of this location',
    INVALID_FILE_TYPE: 'Invalid file type',
    FILE_TOO_LARGE: 'File size exceeds maximum limit',
    MISSING_REQUIRED_FIELDS: 'Missing required fields',
    INVALID_APPROVAL_STATUS: 'Invalid approval status'
  }
};

module.exports = {
  USER_ROLES,
  WELL_TYPES,
  OPERATIONAL_STATUS,
  PRIMARY_USAGE,
  OWNERSHIP,
  WATER_QUALITY,
  RISK_INDICATORS,
  APPROVAL_STATUS,
  HONORARIUM_STATUS,
  BUSINESS_RULES,
  FILE_CONSTRAINTS,
  INDIA_BOUNDARIES,
  MESSAGES
};
