const Joi = require('joi');
const { 
  USER_ROLES, 
  WELL_TYPES, 
  OPERATIONAL_STATUS, 
  PRIMARY_USAGE, 
  OWNERSHIP,
  WATER_QUALITY,
  RISK_INDICATORS,
  INDIA_BOUNDARIES
} = require('./constants');

// Validation schemas
const schemas = {
  // User login — email + password only
  userLogin: Joi.object({
    email: Joi.string().email().required(),
    portal: Joi.string().valid('student', 'mentor', 'admin').optional(),
    password: Joi.string().min(3).required()
  }),

  userRegistration: Joi.object({
    name: Joi.string().min(2).max(100).required(),
    email: Joi.string().email().required(),
    password: Joi.string().min(3).required(),
    role: Joi.string().valid(...Object.values(USER_ROLES)).required(),
    institutionId: Joi.string().required()
  }),

  // Well submission
  wellSubmission: Joi.object({
    wellName: Joi.string().max(150).allow('').optional(),
    latitude: Joi.number().min(-90).max(90).required(),
    longitude: Joi.number().min(-180).max(180).required(),
    address: Joi.string().min(10).max(500).required(),
    state: Joi.string().min(2).max(100).required(),
    district: Joi.string().min(2).max(100).required(),
    urbanArea: Joi.string().max(100).allow(''),
    pincode: Joi.string().pattern(/^[1-9][0-9]{5}$/).allow('').default('110001'),
    operationalStatus: Joi.string().valid(...Object.values(OPERATIONAL_STATUS)).required(),
    depth: Joi.number().positive().max(1000).optional().allow(null, ''),
    waterLevel: Joi.number().positive().max(1000).optional().allow(null, ''),
    wellType: Joi.string().valid(...Object.values(WELL_TYPES)).required(),
    primaryUsage: Joi.string().valid(...Object.values(PRIMARY_USAGE)).required(),
    ownership: Joi.string().valid(...Object.values(OWNERSHIP)).required(),
    waterQuality: Joi.string().valid(...Object.values(WATER_QUALITY)).optional().default('unknown'),
    lastMaintenance: Joi.date().max('now').optional().allow(null, '').default(() => new Date()),
    riskIndicators: Joi.array().items(Joi.string()).max(8).default([]),
    communityNotes: Joi.string().max(1000).allow('').default(''),
    images: Joi.array().items(Joi.string()).min(1).max(3).required(),
    imageHashes: Joi.array().items(
      Joi.string().pattern(/^[a-fA-F0-9]{64}$/)
    ).max(3).optional().default([]),
    // Per-image EXIF GPS metadata — saved verbatim to DB
    imageGeoTags: Joi.array().items(
      Joi.object({
        lat:       Joi.number().min(-90).max(90).required(),
        lng:       Joi.number().min(-180).max(180).required(),
        timestamp: Joi.string().allow('').optional(),
        index:     Joi.number().integer().optional(),
        source:    Joi.string().valid('exif', 'device').optional(),
      })
    ).optional().default([]),
    aiVerification: Joi.object({
      verified: Joi.boolean().required(),
      status: Joi.string().valid('approved', 'rejected', 'pending').required(),
      confidence: Joi.number().min(0).max(100).required(),
      estimatedDepth: Joi.number().positive().max(1000).optional().allow(null),
      waterLevelMeters: Joi.number().min(0).max(1000).optional().allow(null),
      confidenceDepth: Joi.number().min(0).max(100).optional().allow(null),
      confidenceWater: Joi.number().min(0).max(100).optional().allow(null),
      remarks: Joi.string().max(500).allow('').optional(),
      model: Joi.string().max(200).allow('').optional(),
      verificationDate: Joi.date().optional(),
      imagesAnalysed: Joi.number().integer().min(1).max(3).optional(),
    }).required()
  }),

  // Well approval/rejection
  wellApproval: Joi.object({
    approved: Joi.boolean().required(),
    remarks: Joi.when('approved', {
      is: false,
      then: Joi.string().min(10).max(500).required(),
      otherwise: Joi.string().max(500).allow('')
    })
  }),

  // Pagination
  pagination: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(10),
    sortBy: Joi.string().default('createdAt'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
    status: Joi.string().valid('pending', 'approved', 'rejected').optional(),
    search: Joi.string().optional()
  })
};

// Validation middleware factory
const validate = (schema) => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true
    });

    if (error) {
      const errorMessage = error.details.map(detail => detail.message).join(', ');
      return res.status(400).json({
        success: false,
        error: 'Validation error',
        details: errorMessage
      });
    }

    req.validatedData = value;
    next();
  };
};

// Query validation middleware
const validateQuery = (schema) => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.query, {
      abortEarly: false,
      stripUnknown: true
    });

    if (error) {
      const errorMessage = error.details.map(detail => detail.message).join(', ');
      return res.status(400).json({
        success: false,
        error: 'Query validation error',
        details: errorMessage
      });
    }

    req.validatedQuery = value;
    next();
  };
};

// Custom validation functions
const isValidCoordinates = (latitude, longitude) => {
  return (
    latitude >= INDIA_BOUNDARIES.MIN_LATITUDE &&
    latitude <= INDIA_BOUNDARIES.MAX_LATITUDE &&
    longitude >= INDIA_BOUNDARIES.MIN_LONGITUDE &&
    longitude <= INDIA_BOUNDARIES.MAX_LONGITUDE
  );
};

const isValidPincode = (pincode) => {
  return /^[1-9][0-9]{5}$/.test(pincode);
};

module.exports = {
  schemas,
  validate,
  validateQuery,
  isValidCoordinates,
  isValidPincode
};