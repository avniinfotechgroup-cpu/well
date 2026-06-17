const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  action: {
    type: String,
    required: true,
    enum: [
      'well_created',
      'well_updated',
      'well_deleted',
      'well_approved',
      'well_rejected',
      'user_created',
      'user_updated',
      'user_deleted',
      'login_success',
      'login_failed',
      'password_changed',
      'honorarium_created',
      'teacher_uploaded',
      'teacher_onboard_selected',
      'mentor_updated',
      'mentor_password_reset_bulk',
      'bunch_assigned',
      'account_locked',
      'other'
    ]
  },
  resource: {
    type: String,
    required: true // 'well', 'user', 'honorarium', etc.
  },
  resourceId: {
    type: mongoose.Schema.Types.ObjectId
  },
  changes: {
    type: mongoose.Schema.Types.Mixed // Before/after values
  },
  metadata: {
    ipAddress: String,
    userAgent: String,
    statusCode: Number,
    errorMessage: String,
    deletedEmail: String,
    deletedName: String,
    deletedRole: String,
    reason: String,
    performedBy: String
  },
  timestamp: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Indexes for efficient querying
auditLogSchema.index({ userId: 1, timestamp: -1 });
auditLogSchema.index({ action: 1, timestamp: -1 });
auditLogSchema.index({ resource: 1, resourceId: 1 });
auditLogSchema.index({ timestamp: -1 });
auditLogSchema.index({ action: 1, 'metadata.deletedEmail': 1, createdAt: -1 });

// Static method to create audit log
auditLogSchema.statics.createLog = async function(data) {
  try {
    const log = new this(data);
    await log.save();
    return log;
  } catch (error) {
    console.error('Failed to create audit log:', error);
    // Don't throw error - audit logging should not break functionality
  }
};

const AuditLog = mongoose.model('AuditLog', auditLogSchema);

module.exports = AuditLog;
