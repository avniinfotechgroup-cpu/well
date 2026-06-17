const geocodingService = require('../services/geocodingService');
const { successResponse, errorResponse } = require('../utils/response');
const { validateIndianCoordinates } = require('../middleware/security');

class GeocodingController {
  /**
   * Reverse geocode coordinates to address
   * GET /api/geocoding/reverse
   */
  async reverseGeocode(req, res) {
    try {
      const { latitude, longitude } = req.query;

      if (!latitude || !longitude) {
        return errorResponse(res, 'Latitude and longitude are required', 400);
      }

      const lat = parseFloat(latitude);
      const lon = parseFloat(longitude);

      if (isNaN(lat) || isNaN(lon)) {
        return errorResponse(res, 'Invalid coordinate format', 400);
      }

      if (!validateIndianCoordinates(lat, lon)) {
        return errorResponse(res, 'Coordinates must be within Indian boundaries', 400);
      }

      const result = await geocodingService.reverseGeocode(lat, lon);

      return successResponse(
        res,
        result,
        result.success ? 'Address retrieved successfully' : 'Address lookup failed'
      );

    } catch (error) {
      console.error('Reverse geocoding error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Forward geocode address to coordinates
   * GET /api/geocoding/forward
   */
  async forwardGeocode(req, res) {
    try {
      const { address, state, district } = req.query;

      if (!address) {
        return errorResponse(res, 'Address is required', 400);
      }

      if (address.length < 3) {
        return errorResponse(res, 'Address must be at least 3 characters long', 400);
      }

      const result = await geocodingService.forwardGeocode(address, state, district);

      return successResponse(
        res,
        result,
        result.success ? 'Coordinates retrieved successfully' : 'Coordinate lookup failed'
      );

    } catch (error) {
      console.error('Forward geocoding error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get administrative boundaries for coordinates
   * GET /api/geocoding/boundaries
   */
  async getAdministrativeBoundaries(req, res) {
    try {
      const { latitude, longitude } = req.query;

      if (!latitude || !longitude) {
        return errorResponse(res, 'Latitude and longitude are required', 400);
      }

      const lat = parseFloat(latitude);
      const lon = parseFloat(longitude);

      if (isNaN(lat) || isNaN(lon)) {
        return errorResponse(res, 'Invalid coordinate format', 400);
      }

      const result = await geocodingService.getAdministrativeBoundaries(lat, lon);

      return successResponse(
        res,
        result,
        result.success ? 'Administrative boundaries retrieved successfully' : 'Boundary lookup failed'
      );

    } catch (error) {
      console.error('Administrative boundaries error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get nearby places of interest
   * GET /api/geocoding/nearby
   */
  async getNearbyPlaces(req, res) {
    try {
      const { latitude, longitude, radius = 1000 } = req.query;

      if (!latitude || !longitude) {
        return errorResponse(res, 'Latitude and longitude are required', 400);
      }

      const lat = parseFloat(latitude);
      const lon = parseFloat(longitude);
      const searchRadius = parseInt(radius);

      if (isNaN(lat) || isNaN(lon)) {
        return errorResponse(res, 'Invalid coordinate format', 400);
      }

      if (isNaN(searchRadius) || searchRadius < 100 || searchRadius > 10000) {
        return errorResponse(res, 'Radius must be between 100 and 10000 meters', 400);
      }

      const result = await geocodingService.getNearbyPlaces(lat, lon, searchRadius);

      return successResponse(
        res,
        result,
        result.success ? 'Nearby places retrieved successfully' : 'Nearby places lookup failed'
      );

    } catch (error) {
      console.error('Nearby places error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Batch geocode multiple addresses
   * POST /api/geocoding/batch
   */
  async batchGeocode(req, res) {
    try {
      const { addresses } = req.body;

      if (!addresses || !Array.isArray(addresses)) {
        return errorResponse(res, 'Addresses array is required', 400);
      }

      if (addresses.length === 0) {
        return errorResponse(res, 'At least one address is required', 400);
      }

      if (addresses.length > 10) {
        return errorResponse(res, 'Maximum 10 addresses allowed per batch', 400);
      }

      // Validate each address
      for (const address of addresses) {
        if (typeof address !== 'string' || address.length < 3) {
          return errorResponse(res, 'Each address must be a string with at least 3 characters', 400);
        }
      }

      const result = await geocodingService.batchGeocode(addresses);

      return successResponse(
        res,
        result,
        `Batch geocoding completed: ${result.processed} addresses processed`
      );

    } catch (error) {
      console.error('Batch geocoding error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Validate coordinates
   * POST /api/geocoding/validate
   */
  async validateCoordinates(req, res) {
    try {
      const { latitude, longitude } = req.body;

      if (latitude === undefined || longitude === undefined) {
        return errorResponse(res, 'Latitude and longitude are required', 400);
      }

      const lat = parseFloat(latitude);
      const lon = parseFloat(longitude);

      if (isNaN(lat) || isNaN(lon)) {
        return errorResponse(res, 'Invalid coordinate format', 400);
      }

      const isValid = validateIndianCoordinates(lat, lon);
      const result = {
        coordinates: { latitude: lat, longitude: lon },
        isValid,
        withinIndia: isValid,
        message: isValid 
          ? 'Coordinates are valid and within Indian boundaries'
          : 'Coordinates are outside Indian boundaries'
      };

      if (isValid) {
        // Get additional information about the location
        const reverseResult = await geocodingService.reverseGeocode(lat, lon);
        if (reverseResult.success) {
          result.address = reverseResult.address;
        }
      }

      return successResponse(
        res,
        result,
        result.message
      );

    } catch (error) {
      console.error('Coordinate validation error:', error);
      return errorResponse(res, error.message, 500);
    }
  }
}

module.exports = new GeocodingController();