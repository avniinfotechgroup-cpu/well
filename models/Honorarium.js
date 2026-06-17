const mongoose = require('mongoose');
const { USER_ROLES, HONORARIUM_STATUS, BUSINESS_RULES } = require('../utils/constants');

const honorariumSchema = new mongoose.Schema({
  // User reference
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User ID is required']
  },
  userRole: {
    type: String,
    enum: {
      values: [USER_ROLES.STUDENT, USER_ROLES.MENTOR],
      message: 'User role must be either student or mentor'
    },
    required: [true, 'User role is required']
  },

  // Payment details
  amount: {
    type: Number,
    required: [true, 'Amount is required'],
    min: [0, 'Amount cannot be negative'],
    validate: {
      validator: function(amount) {
        if (this.userRole === USER_ROLES.STUDENT) {
          return amount === BUSINESS_RULES.STUDENT_HONORARIUM;
        } else if (this.userRole === USER_ROLES.MENTOR) {
          return amount === BUSINESS_RULES.MENTOR_HONORARIUM;
        }
        return false;
      },
      message: function(props) {
        const expectedAmount = props.instance.userRole === USER_ROLES.STUDENT 
          ? BUSINESS_RULES.STUDENT_HONORARIUM 
          : BUSINESS_RULES.MENTOR_HONORARIUM;
        return `Amount must be ${expectedAmount} for ${props.instance.userRole}`;
      }
    }
  },

  // Reference to the well (for student payments)
  wellId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Well',
    required: function() {
      return this.userRole === USER_ROLES.STUDENT;
    }
  },

  // Batch information (for mentor payments)
  batchId: {
    type: String,
    required: function() {
      return this.userRole === USER_ROLES.MENTOR;
    },
    validate: {
      validator: function(batchId) {
        if (this.userRole === USER_ROLES.MENTOR) {
          return batchId && batchId.length > 0;
        }
        return true;
      },
      message: 'Batch ID is required for mentor payments'
    }
  },

  // Students included in mentor batch payment
  batchStudents: [{
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    wellId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Well'
    },
    approvalDate: Date
  }],

  // Payment status
  status: {
    type: String,
    enum: {
      values: Object.values(HONORARIUM_STATUS),
      message: 'Status must be one of: pending, processed, paid'
    },
    default: HONORARIUM_STATUS.PENDING
  },

  // Institution information
  institutionId: {
    type: String,
    required: [true, 'Institution ID is required']
  },
  institutionName: {
    type: String,
    required: [true, 'Institution name is required']
  },

  // Payment processing information
  paymentReference: {
    type: String,
    unique: true,
    sparse: true // Allow null values but ensure uniqueness when present
  },
  bankDetails: {
    accountNumber: String,
    ifscCode: String,
    bankName: String,
    accountHolderName: String
  },

  // Audit trail
  generatedAt: {
    type: Date,
    default: Date.now,
    required: true
  },
  processedAt: {
    type: Date
  },
  paidAt: {
    type: Date
  },
  processedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },

  // Additional metadata
  fiscalYear: {
    type: String,
    required: true,
    default: function() {
      const now = new Date();
      const year = now.getFullYear();
      const month = now.getMonth();
      // Indian fiscal year: April to March
      if (month >= 3) { // April onwards
        return `${year}-${year + 1}`;
      } else { // January to March
        return `${year - 1}-${year}`;
      }
    }
  },
  quarter: {
    type: String,
    enum: ['Q1', 'Q2', 'Q3', 'Q4'],
    required: true,
    default: function() {
      const month = new Date().getMonth();
      if (month >= 3 && month <= 5) return 'Q1'; // Apr-Jun
      if (month >= 6 && month <= 8) return 'Q2'; // Jul-Sep
      if (month >= 9 && month <= 11) return 'Q3'; // Oct-Dec
      return 'Q4'; // Jan-Mar
    }
  },

  // Notes and remarks
  description: {
    type: String,
    trim: true,
    maxlength: [1000, 'Description cannot exceed 1000 characters'],
    default: ''
  },
  transactionType: {
    type: String,
    enum: ['credit', 'debit'],
    default: 'credit'
  },
  batchDetails: {
    wellIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Well'
    }],
    studentCount: {
      type: Number,
      min: 0
    },
    batchDate: {
      type: Date
    },
    batchNumber: {
      type: Number,
      min: 1
    }
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  remarks: {
    type: String,
    maxlength: [500, 'Remarks cannot exceed 500 characters']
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
honorariumSchema.index({ userId: 1, status: 1 });
honorariumSchema.index({ userRole: 1, status: 1 });
honorariumSchema.index({ institutionId: 1, fiscalYear: 1 });
honorariumSchema.index({ wellId: 1 }, { sparse: true });
honorariumSchema.index({ batchId: 1 }, { sparse: true });
// paymentReference already has unique: true and sparse: true in schema definition
honorariumSchema.index({ generatedAt: -1 });
honorariumSchema.index({ status: 1, generatedAt: -1 });

// Compound index for reporting
honorariumSchema.index({ 
  fiscalYear: 1, 
  quarter: 1, 
  userRole: 1, 
  status: 1 
});

// Virtual for payment reference generation
honorariumSchema.virtual('generatedPaymentReference').get(function() {
  if (this.paymentReference) return this.paymentReference;
  if (!this.generatedAt) return null;

  const date = this.generatedAt.toISOString().slice(0, 10).replace(/-/g, '');
  const role = (this.userRole || 'UNK').toUpperCase().slice(0, 3);
  const id = this._id.toString().slice(-6).toUpperCase();

  return `MOHUA-${date}-${role}-${id}`;
});

// Virtual for days pending
honorariumSchema.virtual('daysPending').get(function() {
  if (this.status === HONORARIUM_STATUS.PAID) return 0;
  if (!this.generatedAt) return 0;
  
  const now = new Date();
  const generated = this.generatedAt;
  const diffTime = Math.abs(now - generated);
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});

// Pre-save middleware to update timestamps
honorariumSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  
  // Set processed/paid dates based on status changes
  if (this.isModified('status')) {
    if (this.status === HONORARIUM_STATUS.PROCESSED && !this.processedAt) {
      this.processedAt = new Date();
    } else if (this.status === HONORARIUM_STATUS.PAID && !this.paidAt) {
      this.paidAt = new Date();
    }
  }
  
  next();
});

// Pre-save middleware to generate payment reference
honorariumSchema.pre('save', function(next) {
  if (!this.paymentReference && this.status !== HONORARIUM_STATUS.PENDING) {
    this.paymentReference = this.generatedPaymentReference;
  }
  next();
});

// Static method to create student honorarium
honorariumSchema.statics.createStudentHonorarium = async function(studentId, wellId) {
  try {
    // Get student and well information
    const User = mongoose.model('User');
    const Well = mongoose.model('Well');
    
    const student = await User.findById(studentId);
    const well = await Well.findById(wellId);
    
    if (!student || !well) {
      throw new Error('Student or well not found');
    }
    
    if (student.role !== USER_ROLES.STUDENT) {
      throw new Error('User is not a student');
    }
    
    // Check if honorarium already exists for this well
    const existingHonorarium = await this.findOne({ wellId });
    if (existingHonorarium) {
      throw new Error('Honorarium already exists for this well');
    }
    
    const honorarium = new this({
      userId: studentId,
      userRole: USER_ROLES.STUDENT,
      amount: BUSINESS_RULES.STUDENT_HONORARIUM,
      wellId: wellId,
      institutionId: student.institutionId,
      institutionName: student.institutionName || 'Unknown Institution'
    });
    
    return await honorarium.save();
  } catch (error) {
    throw error;
  }
};

// Static method to create mentor honorarium batch
honorariumSchema.statics.createMentorHonorarium = async function(mentorId, studentWells) {
  try {
    const User = mongoose.model('User');
    const mentor = await User.findById(mentorId);
    
    if (!mentor || mentor.role !== USER_ROLES.MENTOR) {
      throw new Error('Invalid mentor');
    }
    
    if (studentWells.length !== 10) {
      throw new Error('Mentor honorarium requires exactly 10 approved student wells');
    }
    
    const batchId = `BATCH-${Date.now()}-${mentorId.toString().slice(-6)}`;
    
    const honorarium = new this({
      userId: mentorId,
      userRole: USER_ROLES.MENTOR,
      amount: BUSINESS_RULES.MENTOR_HONORARIUM,
      batchId: batchId,
      batchStudents: studentWells.map(sw => ({
        studentId: sw.studentId,
        wellId: sw.wellId,
        approvalDate: sw.approvalDate
      })),
      institutionId: mentor.institutionId,
      institutionName: mentor.institutionName || 'Unknown Institution'
    });
    
    return await honorarium.save();
  } catch (error) {
    throw error;
  }
};

// Static method for financial reporting
honorariumSchema.statics.getFinancialSummary = function(filters = {}) {
  const matchStage = { ...filters };
  
  return this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: {
          fiscalYear: '$fiscalYear',
          quarter: '$quarter',
          userRole: '$userRole',
          status: '$status'
        },
        count: { $sum: 1 },
        totalAmount: { $sum: '$amount' },
        avgAmount: { $avg: '$amount' }
      }
    },
    {
      $group: {
        _id: {
          fiscalYear: '$_id.fiscalYear',
          quarter: '$_id.quarter'
        },
        breakdown: {
          $push: {
            userRole: '$_id.userRole',
            status: '$_id.status',
            count: '$count',
            totalAmount: '$totalAmount',
            avgAmount: '$avgAmount'
          }
        },
        totalCount: { $sum: '$count' },
        grandTotal: { $sum: '$totalAmount' }
      }
    },
    { $sort: { '_id.fiscalYear': -1, '_id.quarter': -1 } }
  ]);
};

// Static method to get institution-wise summary
honorariumSchema.statics.getInstitutionSummary = function(fiscalYear = null) {
  const matchStage = fiscalYear ? { fiscalYear } : {};
  
  return this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: '$institutionId',
        institutionName: { $first: '$institutionName' },
        studentPayments: {
          $sum: {
            $cond: [{ $eq: ['$userRole', USER_ROLES.STUDENT] }, '$amount', 0]
          }
        },
        mentorPayments: {
          $sum: {
            $cond: [{ $eq: ['$userRole', USER_ROLES.MENTOR] }, '$amount', 0]
          }
        },
        totalPayments: { $sum: '$amount' },
        studentCount: {
          $sum: {
            $cond: [{ $eq: ['$userRole', USER_ROLES.STUDENT] }, 1, 0]
          }
        },
        mentorCount: {
          $sum: {
            $cond: [{ $eq: ['$userRole', USER_ROLES.MENTOR] }, 1, 0]
          }
        },
        pendingAmount: {
          $sum: {
            $cond: [{ $eq: ['$status', HONORARIUM_STATUS.PENDING] }, '$amount', 0]
          }
        },
        paidAmount: {
          $sum: {
            $cond: [{ $eq: ['$status', HONORARIUM_STATUS.PAID] }, '$amount', 0]
          }
        }
      }
    },
    { $sort: { totalPayments: -1 } }
  ]);
};

// Instance method to mark as processed
honorariumSchema.methods.markAsProcessed = function(processedBy) {
  this.status = HONORARIUM_STATUS.PROCESSED;
  this.processedBy = processedBy;
  this.processedAt = new Date();
  return this.save();
};

// Instance method to mark as paid
honorariumSchema.methods.markAsPaid = function() {
  this.status = HONORARIUM_STATUS.PAID;
  this.paidAt = new Date();
  return this.save();
};

const Honorarium = mongoose.model('Honorarium', honorariumSchema);

module.exports = Honorarium;
