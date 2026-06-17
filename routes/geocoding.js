const express = require('express');
const geocodingController = require('../controllers/geocodingController');
const { validate, validateQuery } = require('../utils/validation');
const { auth } = require('../middleware/auth');
const { requireMentorOrAdmin, auditAccess } = require('../middleware/rbac');
const Joi = require('joi');

const router = express.Router();

// Validation schemas for geocoding routes
const geocodingSchemas = {
  reverseQuery: Joi.object({
    latitude: Joi.number().min(-90).max(90).required(),
    longitude: Joi.number().min(-180).max(180).required()
  }),

  forwardQuery: Joi.object({
    address: Joi.string().min(3).max(500).required(),
    state: Joi.string().max(100),
    district: Joi.string().max(100)
  }),

  boundariesQuery: Joi.object({
    latitude: Joi.number().min(-90).max(90).required(),
    longitude: Joi.number().min(-180).max(180).required()
  }),

  nearbyQuery: Joi.object({
    latitude: Joi.number().min(-90).max(90).required(),
    longitude: Joi.number().min(-180).max(180).required(),
    radius: Joi.number().min(100).max(10000).default(1000)
  }),

  batchGeocode: Joi.object({
    addresses: Joi.array().items(Joi.string().min(3).max(500)).min(1).max(10).required()
  }),

  validateCoordinates: Joi.object({
    latitude: Joi.number().min(-90).max(90).required(),
    longitude: Joi.number().min(-180).max(180).required()
  })
};

/**
 * @route   GET /api/geocoding/reverse
 * @desc    Reverse geocode coordinates to address
 * @access  Private
 */
router.get('/reverse', 
  auth,
  validateQuery(geocodingSchemas.reverseQuery),
  auditAccess('reverse_geocode'),
  geocodingController.reverseGeocode
);

/**
 * @route   GET /api/geocoding/forward
 * @desc    Forward geocode address to coordinates
 * @access  Private
 */
router.get('/forward', 
  auth,
  validateQuery(geocodingSchemas.forwardQuery),
  auditAccess('forward_geocode'),
  geocodingController.forwardGeocode
);

/**
 * @route   GET /api/geocoding/boundaries
 * @desc    Get administrative boundaries for coordinates
 * @access  Private
 */
router.get('/boundaries', 
  auth,
  validateQuery(geocodingSchemas.boundariesQuery),
  auditAccess('get_boundaries'),
  geocodingController.getAdministrativeBoundaries
);

/**
 * @route   GET /api/geocoding/nearby
 * @desc    Get nearby places of interest
 * @access  Private
 */
router.get('/nearby', 
  auth,
  validateQuery(geocodingSchemas.nearbyQuery),
  auditAccess('get_nearby_places'),
  geocodingController.getNearbyPlaces
);

/**
 * @route   POST /api/geocoding/batch
 * @desc    Batch geocode multiple addresses
 * @access  Private (Mentor, Admin, Superadmin)
 */
router.post('/batch', 
  auth,
  requireMentorOrAdmin,
  validate(geocodingSchemas.batchGeocode),
  auditAccess('batch_geocode'),
  geocodingController.batchGeocode
);

/**
 * @route   POST /api/geocoding/validate
 * @desc    Validate coordinates and get location info
 * @access  Private
 */
router.post('/validate', 
  auth,
  validate(geocodingSchemas.validateCoordinates),
  auditAccess('validate_coordinates'),
  geocodingController.validateCoordinates
);

module.exports = router;