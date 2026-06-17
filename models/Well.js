const mongoose = require('mongoose');
const { 
  WELL_TYPES, 
  OPERATIONAL_STATUS, 
  PRIMARY_USAGE, 
  OWNERSHIP, 
  WATER_QUALITY,
  RISK_INDICATORS,
  APPROVAL_STATUS,
  INDIA_BOUNDARIES 
} = require('../utils/constants');

const aiAnalysisSchema = new mongoose.Schema({
  wellTypePrediction: {
    type: String,
    enum: Object.values(WELL_TYPES)
  },
  conditionPrediction: {
    type: Number,
    min: 0,
    max: 100
  },
  duplicationScore: {
    type: Number,
    min: 0,
    max: 1
  },
  confidence: {
    wellType: { type: Number, min: 0, max: 1 },
    condition: { type: Number, min: 0, max: 1 },
    duplication: { type: Number, min: 0, max: 1 },
    overall: { type: Number, min: 0, max: 1 }
  },
  analysisDate: {
    type: Date
  },
  modelVersion: {
    type: String
  },
  processingTime: {
    type: Number,
    min: 0
  },
  similarWells: [{
    wellId: { type: String },
    similarity: { type: Number, min: 0, max: 1 },
    distance: { type: Number, min: 0 },
    features: [String]
  }],
  recommendations: [String],
  factors: [String],
  status: {
    type: String,
    enum: ['pending', 'completed', 'failed']
  },
  error: String,
  
  // Ollama AI Verification (NEW)
  ollamaVerification: {
    verified: { type: Boolean, default: false },
    status: { 
      type: String, 
      enum: ['approved', 'rejected', 'pending'],
      default: 'pending'
    },
    confidence: { type: Number, min: 0, max: 100 },
    detectedObject: { type: String },
    reason: { type: String },
    estimatedDepth: { type: Number },
    waterLevel: { 
      type: String,
      enum: ['low', 'medium', 'high', 'unknown']
    },
    waterLevelPercentage: { type: Number, min: 0, max: 100 },
    confidenceDepth: { type: Number, min: 0, max: 100 },
    confidenceWater: { type: Number, min: 0, max: 100 },
    keyFeatures: [String],
    remarks: { type: String },
    model: { type: String, default: 'llava' },
    verificationDate: { type: Date },
    processingTimeMs: { type: Number }
  }
}, { _id: false, id: false });

const duplicateAnalysisSchema = new mongoose.Schema({
  aiEnhanced: { type: Boolean },
  totalFound: { type: Number },
  highConfidence: { type: Number },
  recommendation: {
    action: String,
    message: String,
    confidence: String
  },
  lastUpdated: { type: Date }
}, { _id: false, id: false });

const wellSchema = new mongoose.Schema({
  // User references
  studentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Student ID is required']
  },
  mentorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Mentor ID is required']
  },

  // Geospatial location (GeoJSON Point format)
  geoLocation: {
    type: {
      type: String,
      enum: ['Point'],
      required: true,
      default: 'Point'
    },
    coordinates: {
      type: [Number], // [longitude, latitude]
      required: [true, 'GPS coordinates are required'],
      validate: {
        validator: function(coords) {
          if (coords.length !== 2) return false;
          const [longitude, latitude] = coords;
          return (
            longitude >= INDIA_BOUNDARIES.MIN_LONGITUDE &&
            longitude <= INDIA_BOUNDARIES.MAX_LONGITUDE &&
            latitude >= INDIA_BOUNDARIES.MIN_LATITUDE &&
            latitude <= INDIA_BOUNDARIES.MAX_LATITUDE
          );
        },
        message: 'Coordinates must be within Indian geographical boundaries'
      }
    }
  },

  // Explicit coordinate fields for readability in DB/API
  latitude: {
    type: Number,
    min: -90,
    max: 90,
  },
  longitude: {
    type: Number,
    min: -180,
    max: 180,
  },

  // Address information
  wellName: {
    type: String,
    trim: true,
    maxlength: [150, 'Well name cannot exceed 150 characters'],
    default: ''
  },
  address: {
    type: String,
    required: [true, 'Address is required'],
    trim: true,
    minlength: [10, 'Address must be at least 10 characters'],
    maxlength: [500, 'Address cannot exceed 500 characters']
  },
  state: {
    type: String,
    required: [true, 'State is required'],
    trim: true,
    maxlength: [100, 'State name cannot exceed 100 characters']
  },
  district: {
    type: String,
    required: [true, 'District is required'],
    trim: true,
    maxlength: [100, 'District name cannot exceed 100 characters']
  },
  urbanArea: {
    type: String,
    trim: true,
    maxlength: [100, 'Urban area name cannot exceed 100 characters']
  },
  pincode: {
    type: String,
    required: [true, 'Pincode is required'],
    match: [/^[1-9][0-9]{5}$/, 'Please provide a valid Indian pincode']
  },

  // Well characteristics
  operationalStatus: {
    type: String,
    enum: {
      values: Object.values(OPERATIONAL_STATUS),
      message: 'Operational status must be one of: functional, non-functional, partially-functional'
    },
    required: [true, 'Operational status is required']
  },
  depth: {
    type: Number,
    required: false,
    min: [0.1, 'Well depth must be greater than 0'],
    max: [1000, 'Well depth cannot exceed 1000 meters']
  },
  waterLevel: {
    type: Number,
    required: false,
    min: [0, 'Water level cannot be negative'],
    max: [1000, 'Water level cannot exceed 1000 meters'],
    validate: {
      validator: function(value) {
        // Only validate if both depth and waterLevel are provided
        if (value && this.depth) {
          return value <= this.depth;
        }
        return true;
      },
      message: 'Water level cannot be greater than well depth'
    }
  },
  wellType: {
    type: String,
    enum: {
      values: ['stepwell', 'dug', 'ring-well', 'open-well', 'artesian'],
      message: 'Well type must be one of: stepwell, dug, ring-well, open-well, artesian'
    },
    required: [true, 'Well type is required']
  },
  primaryUsage: {
    type: String,
    enum: {
      values: Object.values(PRIMARY_USAGE),
      message: 'Primary usage must be one of: domestic, irrigation, industrial, commercial'
    },
    required: [true, 'Primary usage is required']
  },
  ownership: {
    type: String,
    enum: {
      values: Object.values(OWNERSHIP),
      message: 'Ownership must be one of: private, community, government'
    },
    required: [true, 'Ownership is required']
  },
  waterQuality: {
    type: String,
    enum: {
      values: Object.values(WATER_QUALITY),
      message: 'Water quality must be one of: good, average, poor, unknown'
    },
    default: 'unknown'
  },
  lastMaintenance: {
    type: Date,
    required: false,
    default: Date.now,
    validate: {
      validator: function(date) {
        return !date || date <= new Date();
      },
      message: 'Last maintenance date cannot be in the future'
    }
  },

  // Risk assessment
  riskIndicators: [{
    type: String,
    enum: {
      values: Object.values(RISK_INDICATORS),
      message: 'Risk indicator must be one of: Pollution Nearby, Encroachment Nearby, Industrial Activity Nearby, Waste Dump Around'
    }
  }],

  // Media files
  images: {
    type: [String],
    required: [true, 'Images are required'],
    validate: {
      validator: function(images) {
        return images && images.length >= 1 && images.length <= 3;
      },
      message: 'Between 1 and 3 images are required'
    }
  },

  imageHashes: {
    type: [String],
    default: [],
    validate: {
      validator: function(hashes) {
        return Array.isArray(hashes)
          && hashes.length <= 3
          && hashes.every((hash) => /^[a-f0-9]{64}$/i.test(String(hash || '')));
      },
      message: 'Image hashes must be a list of SHA-256 hex strings (max 3)'
    }
  },

  // Per-image geotag data captured at the moment each photo was taken
  imageGeoTags: [
    {
      lat: { type: Number },
      lng: { type: Number },
      timestamp: { type: String },
      index: { type: Number },
      source: { type: String, enum: ['exif', 'device'], default: 'device' }
    }
  ],

  // AI Analysis results
  aiAnalysis: {
    type: aiAnalysisSchema,
    default: undefined
  },

  // Duplicate detection results
  duplicateAnalysis: {
    type: duplicateAnalysisSchema,
    default: undefined
  },

  // Approval workflow
  mentorApprovalStatus: {
    type: String,
    enum: {
      values: Object.values(APPROVAL_STATUS),
      message: 'Approval status must be one of: pending, approved, rejected'
    },
    default: APPROVAL_STATUS.PENDING
  },
  mentorRemarks: {
    type: String,
    maxlength: [500, 'Remarks cannot exceed 500 characters'],
    required: function() {
      return this.mentorApprovalStatus === APPROVAL_STATUS.REJECTED;
    }
  },
  approvalDate: {
    type: Date
  },
  rejectionDate: {
    type: Date
  },
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  rejectedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },

  // Community interaction
  communityNotes: {
    type: String,
    required: [true, 'Community notes are required'],
    maxlength: [1000, 'Community notes cannot exceed 1000 characters']
  },

  // Duplicate detection flags
  isDuplicate: {
    type: Boolean,
    default: false
  },
  duplicateOf: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Well'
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

// Geospatial index for location-based queries
wellSchema.index({ geoLocation: '2dsphere' });

// Compound indexes for efficient queries
wellSchema.index({ studentId: 1, createdAt: -1 });
wellSchema.index({ mentorId: 1, mentorApprovalStatus: 1 });
wellSchema.index({ mentorApprovalStatus: 1, createdAt: -1 });
wellSchema.index({ state: 1, district: 1 });
wellSchema.index({ wellType: 1, operationalStatus: 1 });
wellSchema.index({ isDuplicate: 1 });
wellSchema.index({ imageHashes: 1 });
wellSchema.index({ 'aiAnalysis.duplicationScore': -1 });

// Text index for search functionality
wellSchema.index({
  address: 'text',
  state: 'text',
  district: 'text',
  urbanArea: 'text',
  communityNotes: 'text'
});

// Virtual helper to make GeoJSON coordinate order obvious in responses
wellSchema.virtual('geoCoordinates').get(function() {
  const lat = Number.isFinite(this.latitude)
    ? this.latitude
    : (this.geoLocation?.coordinates?.[1] ?? null);
  const lng = Number.isFinite(this.longitude)
    ? this.longitude
    : (this.geoLocation?.coordinates?.[0] ?? null);

  return {
    latitude: lat,
    longitude: lng,
    order: '[longitude, latitude]'
  };
});

// Virtual for approval status display
wellSchema.virtual('approvalStatusDisplay').get(function() {
  const statusMap = {
    [APPROVAL_STATUS.PENDING]: 'Pending Review',
    [APPROVAL_STATUS.APPROVED]: 'Approved',
    [APPROVAL_STATUS.REJECTED]: 'Rejected'
  };
  return statusMap[this.mentorApprovalStatus] || 'Unknown';
});

// Pre-save middleware to update timestamps
wellSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Keep explicit latitude/longitude synchronized with GeoJSON coordinates.
wellSchema.pre('validate', function(next) {
  const coords = this.geoLocation?.coordinates;

  if (Array.isArray(coords) && coords.length === 2) {
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);

    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      this.latitude = lat;
      this.longitude = lng;
    }
    return next();
  }

  if (Number.isFinite(this.latitude) && Number.isFinite(this.longitude)) {
    this.geoLocation = {
      type: 'Point',
      coordinates: [this.longitude, this.latitude]
    };
  }

  next();
});

// Pre-save middleware to set approval date
wellSchema.pre('save', function(next) {
  if (this.isModified('mentorApprovalStatus') && 
      this.mentorApprovalStatus !== APPROVAL_STATUS.PENDING) {
    this.approvalDate = new Date();
  }
  next();
});

// Static method to find wells within radius
wellSchema.statics.findWithinRadius = function(longitude, latitude, radiusInMeters = 50) {
  return this.find({
    geoLocation: {
      $near: {
        $geometry: {
          type: 'Point',
          coordinates: [longitude, latitude]
        },
        $maxDistance: radiusInMeters
      }
    }
  });
};

// Static method to find potential duplicates
wellSchema.statics.findPotentialDuplicates = function(longitude, latitude, excludeId = null) {
  const query = {
    geoLocation: {
      $near: {
        $geometry: {
          type: 'Point',
          coordinates: [longitude, latitude]
        },
        $maxDistance: 50 // 50 meters
      }
    }
  };

  if (excludeId) {
    query._id = { $ne: excludeId };
  }

  return this.find(query);
};

// Static method for geospatial aggregation queries
wellSchema.statics.getLocationStats = function() {
  return this.aggregate([
    {
      $group: {
        _id: {
          state: '$state',
          district: '$district'
        },
        count: { $sum: 1 },
        approvedCount: {
          $sum: {
            $cond: [{ $eq: ['$mentorApprovalStatus', APPROVAL_STATUS.APPROVED] }, 1, 0]
          }
        },
        pendingCount: {
          $sum: {
            $cond: [{ $eq: ['$mentorApprovalStatus', APPROVAL_STATUS.PENDING] }, 1, 0]
          }
        },
        avgDepth: { $avg: '$depth' },
        avgWaterLevel: { $avg: '$waterLevel' }
      }
    },
    {
      $sort: { count: -1 }
    }
  ]);
};

// Static method to get wells for heatmap
wellSchema.statics.getHeatmapData = function(filters = {}) {
  const matchStage = { ...filters };
  
  return this.aggregate([
    { $match: matchStage },
    {
      $project: {
        latitude: { $arrayElemAt: ['$geoLocation.coordinates', 1] },
        longitude: { $arrayElemAt: ['$geoLocation.coordinates', 0] },
        status: '$mentorApprovalStatus',
        wellType: 1,
        operationalStatus: 1
      }
    }
  ]);
};

// Instance method to check if well is eligible for honorarium
wellSchema.methods.isEligibleForHonorarium = function() {
  return this.mentorApprovalStatus === APPROVAL_STATUS.APPROVED;
};

// Instance method to calculate distance from another well
wellSchema.methods.distanceFrom = function(otherWell) {
  const [lon1, lat1] = this.geoLocation.coordinates;
  const [lon2, lat2] = otherWell.geoLocation.coordinates;
  
  const R = 6371e3; // Earth's radius in meters
  const φ1 = lat1 * Math.PI/180;
  const φ2 = lat2 * Math.PI/180;
  const Δφ = (lat2-lat1) * Math.PI/180;
  const Δλ = (lon2-lon1) * Math.PI/180;

  const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
          Math.cos(φ1) * Math.cos(φ2) *
          Math.sin(Δλ/2) * Math.sin(Δλ/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

  return R * c; // Distance in meters
};

// Middleware to update wellsSubmitted count when well is deleted
wellSchema.pre('deleteOne', { document: true, query: false }, async function(next) {
  try {
    const User = mongoose.model('User');
    await User.findByIdAndUpdate(this.studentId, {
      $inc: { wellsSubmitted: -1 }
    });
    next();
  } catch (error) {
    next(error);
  }
});

wellSchema.pre('findOneAndDelete', async function(next) {
  try {
    const well = await this.model.findOne(this.getQuery());
    if (well) {
      const User = mongoose.model('User');
      await User.findByIdAndUpdate(well.studentId, {
        $inc: { wellsSubmitted: -1 }
      });
    }
    next();
  } catch (error) {
    next(error);
  }
});

wellSchema.post('deleteMany', async function(result) {
  try {
    // Get all deleted wells to update their student counts
    // Note: This won't work for manual DB deletions, only through Mongoose
    console.log('⚠️ Wells deleted via deleteMany - student counts may need manual sync');
  } catch (error) {
    console.error('Error in deleteMany post hook:', error);
  }
});

const Well = mongoose.model('Well', wellSchema);

module.exports = Well;