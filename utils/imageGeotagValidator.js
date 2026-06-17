/**
 * Server-side Image Geo-tag Validator
 * Validates GPS coordinates in image EXIF data
 */

const ExifParser = require('exif-parser');
const fs = require('fs').promises;

/**
 * Extract GPS coordinates from image buffer
 * @param {Buffer} buffer - Image file buffer
 * @returns {Object} GPS data or null
 */
const extractGPSFromImage = (buffer) => {
  try {
    const parser = ExifParser.create(buffer);
    const result = parser.parse();
    
    if (result.tags && result.tags.GPSLatitude && result.tags.GPSLongitude) {
      return {
        hasGPS: true,
        latitude: result.tags.GPSLatitude,
        longitude: result.tags.GPSLongitude,
        altitude: result.tags.GPSAltitude || null,
        timestamp: result.tags.GPSDateStamp || null
      };
    }
    
    return {
      hasGPS: false,
      latitude: null,
      longitude: null
    };
  } catch (error) {
    console.error('EXIF parsing error:', error.message);
    return {
      hasGPS: false,
      latitude: null,
      longitude: null,
      error: error.message
    };
  }
};

/**
 * Validate if image file has GPS coordinates
 * @param {String} filePath - Path to image file
 * @returns {Promise<Object>} Validation result
 */
const validateImageGeoTag = async (filePath) => {
  try {
    const buffer = await fs.readFile(filePath);
    const gpsData = extractGPSFromImage(buffer);
    
    return {
      isValid: gpsData.hasGPS,
      gpsData,
      message: gpsData.hasGPS 
        ? `GPS coordinates found: ${gpsData.latitude.toFixed(6)}, ${gpsData.longitude.toFixed(6)}`
        : 'No GPS coordinates found in image. Please enable location services and take a new photo.'
    };
  } catch (error) {
    return {
      isValid: false,
      gpsData: { hasGPS: false },
      message: `Failed to read image: ${error.message}`
    };
  }
};

/**
 * Validate if image buffer has GPS coordinates
 * @param {Buffer} buffer - Image file buffer
 * @returns {Object} Validation result
 */
const validateImageBufferGeoTag = (buffer) => {
  const gpsData = extractGPSFromImage(buffer);
  
  return {
    isValid: gpsData.hasGPS,
    gpsData,
    message: gpsData.hasGPS 
      ? `GPS coordinates found: ${gpsData.latitude.toFixed(6)}, ${gpsData.longitude.toFixed(6)}`
      : 'No GPS coordinates found in image. Please enable location services and take a new photo.'
  };
};

/**
 * Validate multiple images for geo-tags
 * @param {Array<String>} filePaths - Array of image file paths
 * @returns {Promise<Object>} Validation results
 */
const validateMultipleImagesGeoTag = async (filePaths) => {
  const results = await Promise.all(
    filePaths.map(path => validateImageGeoTag(path))
  );
  
  const invalidImages = results.filter(r => !r.isValid);
  
  return {
    allValid: invalidImages.length === 0,
    validCount: results.filter(r => r.isValid).length,
    invalidCount: invalidImages.length,
    results,
    message: invalidImages.length === 0
      ? `All ${filePaths.length} images are geo-tagged`
      : `${invalidImages.length} out of ${filePaths.length} images are not geo-tagged`
  };
};

module.exports = {
  extractGPSFromImage,
  validateImageGeoTag,
  validateImageBufferGeoTag,
  validateMultipleImagesGeoTag
};
