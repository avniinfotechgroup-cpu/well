const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { APPROVAL_STATUS, USER_ROLES, BUSINESS_RULES } = require('../utils/constants');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    minlength: [2, 'Name must be at least 2 characters'],
    maxlength: [100, 'Name cannot exceed 100 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [
      /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
      'Please provide a valid email address'
    ]
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [3, 'Password must be at least 3 characters'],
    select: false // Don't include password in queries by default
  },
  role: {
    type: String,
    enum: {
      values: Object.values(USER_ROLES),
      message: 'Role must be one of: student, mentor, admin, superadmin'
    },
    required: [true, 'User role is required']
  },
  institutionId: {
    type: String,
    required: [true, 'Institution ID is required'],
    trim: true
  },
  institutionName: {
    type: String,
    trim: true,
    maxlength: [250, 'Institution name cannot exceed 250 characters'],
    default: ''
  },
  city: {
    type: String,
    trim: true,
    default: ''
  },
  state: {
    type: String,
    trim: true,
    default: ''
  },
  pid: {
    type: String,
    trim: true,
    sparse: true,
    maxlength: [50, 'PID cannot exceed 50 characters']
  },
  wellsSubmitted: {
    type: Number,
    default: 0,
    min: [0, 'Wells submitted cannot be negative']
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastLogin: {
    type: Date
  },
  // AICTE Integration fields
  internshipId: {
    type: String,
    sparse: true,
    unique: true
  },
  aicteVerified: {
    type: Boolean,
    default: false
  },
  verificationDate: {
    type: Date
  },
  pinwellUid: {
    type: String,
    trim: true,
    sparse: true
  },
  pinwellStatus: {
    type: String,
    trim: true
  },
  portalInvitation: {
    source: { type: String, trim: true, default: '' },
    sentAt: { type: Date, default: null },
    status: { type: String, trim: true, default: '' },
    messageId: { type: String, trim: true, default: '' },
    lastError: { type: String, trim: true, default: '' }
  },
  // AICTE Student Profile (populated from AICTE API on login)
  aicteProfile: {
    student_uid: { type: String, trim: true },
    student_first_name: { type: String, trim: true },
    student_middle_name: { type: String, trim: true },
    student_last_name: { type: String, trim: true },
    student_email: { type: String, trim: true, lowercase: true },
    student_contact: { type: String, trim: true },
    student_course: { type: String, trim: true },
    student_stream: { type: String, trim: true },
    student_year: { type: String, trim: true },
    student_city: { type: String, trim: true },
    student_state: { type: String, trim: true },
    institute_id: { type: String, trim: true },
    institute_location: { type: String, trim: true },
    student_highest_degree: { type: String, trim: true }
  },
  // Force password change on first login (set for bulk-created mentor accounts)
  mustChangePassword: {
    type: Boolean,
    default: false
  },
  // One-time password reset token state
  passwordResetTokenHash: {
    type: String,
    select: false,
    default: null
  },
  passwordResetExpiresAt: {
    type: Date,
    select: false,
    default: null
  },
  // Additional fields for mentors
  assignedStudents: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  // For students: which mentor they are assigned to
  mentorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  assignmentStatus: {
    type: String,
    enum: ['assigned', 'unassigned'],
    default: 'unassigned'
  },
  // Profile information
  profile: {
    phone: {
      type: String,
      match: [/^[6-9]\d{9}$/, 'Please provide a valid Indian mobile number']
    },
    address: {
      type: String,
      maxlength: [500, 'Address cannot exceed 500 characters']
    },
    qualification: {
      type: String,
      maxlength: [200, 'Qualification cannot exceed 200 characters']
    }
  },

  // Honorarium tracking
  totalHonorariumEarned: {
    type: Number,
    default: 0,
    min: 0
  },
  approvedWellsCount: {
    type: Number,
    default: 0,
    min: 0
  },
  honorariumBatchesCount: {
    type: Number,
    default: 0,
    min: 0
  },

  // Bank Details (for students - honorarium payment)
  bankDetails: {
    accountHolderName: { type: String, trim: true },
    fatherName: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true }, // Email for bank communication
    accountNumber: { type: String, trim: true },
    ifscCode: { type: String, trim: true, uppercase: true },
    bankName: { type: String, trim: true },
    branchName: { type: String, trim: true },
    passbookImage: { type: String, trim: true }, // File path
    idCardImage: { type: String, trim: true }, // File path
    isVerified: { type: Boolean, default: false },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },
    submittedAt: { type: Date }
  },

  deletionInfo: {
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    deleteReason: { type: String, trim: true, maxlength: 500, default: '' },
    previousMentorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },

  // Metadata
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for efficient queries
// email already has unique: true in schema definition
userSchema.index({ role: 1 });
userSchema.index({ institutionId: 1 });
userSchema.index({ isActive: 1 });
userSchema.index({ createdAt: -1 });
userSchema.index({ pinwellUid: 1, role: 1 }, { sparse: true });

// Virtual for assigned students count (for mentors)
userSchema.virtual('assignedStudentsCount').get(function() {
  return this.assignedStudents ? this.assignedStudents.length : 0;
});

// Pre-save middleware to hash password
userSchema.pre('save', async function(next) {
  // Only hash the password if it has been modified (or is new)
  if (!this.isModified('password')) return next();

  try {
    // Hash password with cost of 12
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Pre-save middleware to update updatedAt
userSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Instance method to check password
userSchema.methods.matchPassword = async function(enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// Instance method to get public profile (without sensitive data)
userSchema.methods.getPublicProfile = function() {
  const userObject = this.toObject();
  delete userObject.password;
  delete userObject.__v;
  return userObject;
};

// Static method to find users by role
userSchema.statics.findByRole = function(role) {
  return this.find({ role, isActive: true });
};

// Static method to find mentors with available capacity
userSchema.statics.findAvailableMentors = function() {
  return this.aggregate([
    { $match: { role: USER_ROLES.MENTOR, isActive: true } },
    {
      $addFields: {
        assignedStudentsCount: { $size: { $ifNull: ['$assignedStudents', []] } }
      }
    },
    { $match: { assignedStudentsCount: { $lt: BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR } } },
    { $sort: { assignedStudentsCount: 1 } } // Sort by least assigned first
  ]);
};

// Static method to validate business rules
userSchema.statics.validateBusinessRules = async function(userId, action) {
  const user = await this.findById(userId);
  if (!user) {
    throw new Error('User not found');
  }

  switch (action) {
    case 'submit_well':
      if (user.role !== USER_ROLES.STUDENT) {
        throw new Error('Only students can submit wells');
      }
      {
        const Well = mongoose.model('Well');
        const activeWellCount = await Well.countDocuments({
          studentId: user._id,
          mentorApprovalStatus: {
            $in: [APPROVAL_STATUS.PENDING, APPROVAL_STATUS.APPROVED],
          },
        });

        if (activeWellCount >= BUSINESS_RULES.MAX_WELLS_PER_STUDENT) {
          throw new Error('Student has reached maximum well submission limit');
        }
      }
      break;
    
    case 'assign_student':
      if (user.role !== USER_ROLES.MENTOR) {
        throw new Error('Only mentors can be assigned students');
      }
      if (user.assignedStudents.length >= BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR) {
        throw new Error('Mentor has reached maximum student assignment limit');
      }
      break;
  }

  return true;
};

// Middleware to prevent deletion of users with associated data
userSchema.pre('remove', async function(next) {
  try {
    // Check if user has submitted wells
    const Well = mongoose.model('Well');
    const wellCount = await Well.countDocuments({ studentId: this._id });
    
    if (wellCount > 0) {
      throw new Error('Cannot delete user with associated well records');
    }

    next();
  } catch (error) {
    next(error);
  }
});

const User = mongoose.model('User', userSchema);

module.exports = User;
