const mongoose = require('mongoose');

const mediaFileSchema = new mongoose.Schema(
  {
    fileUrl: {
      type: String,
      required: true,
      trim: true,
      unique: true,
    },
    // Local-storage relative path (without leading /uploads), e.g. wells/temp/images/a.jpg
    storagePath: {
      type: String,
      required: true,
      trim: true,
      unique: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    originalName: {
      type: String,
      trim: true,
      default: '',
    },
    mimeType: {
      type: String,
      trim: true,
      default: '',
    },
    size: {
      type: Number,
      min: 0,
      default: 0,
    },
    ownerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    uploaderRole: {
      type: String,
      enum: ['student', 'mentor', 'admin', 'superadmin'],
      required: true,
    },
    wellId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Well',
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

mediaFileSchema.index({ ownerUserId: 1, createdAt: -1 });

module.exports = mongoose.model('MediaFile', mediaFileSchema);
