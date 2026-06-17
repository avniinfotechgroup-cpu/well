const axios = require('axios');
const { validateIndianCoordinates } = require('../middleware/security');

class GeocodingService {
  constructor() {
    this.nominatimBaseUrl = 'https://nominatim.openstreetmap.org';
    this.requestDelay = 1000; // 1 second delay between requests (Nominatim policy)
    this.lastRequestTime = 0;
  }

  /**
   * Reverse geocode coordinates to get address
   * @param {Number} latitude - Latitude
   * @param {Number} longitude - Longitude
   * @returns {Object} Address information
   */
  async reverseGeocode(latitude, longitude) {
    try {
      // Validate coordinates first
      if (!validateIndianCoordinates(latitude, longitude)) {
        throw new Error('Coordinates are outside Indian boundaries');
      }

      // Respect rate limiting
      await this.respectRateLimit();

      const response = await axios.get(`${this.nominatimBaseUrl}/reverse`, {
        params: {
          lat: latitude,
          lon: longitude,
          format: 'json',
          addressdetails: 1,
          zoom: 18,
          'accept-language': 'en'
        },
        headers: {
          'User-Agent': 'MoHUA-Well-Documentation/1.0.0'
        },
        timeout: 10000
      });

      if (!response.data || response.data.error) {
        throw new Error('No address found for the given coordinates');
      }

      const addressData = response.data.address || {};
      
      // Extract relevant address components
      const address = this.formatAddress(response.data, addressData);
      
      return {
        success: true,
        address,
        raw: response.data
      };

    } catch (error) {
      console.error('Reverse geocoding error:', error);
      
      // Return fallback response
      return {
        success: false,
        error: error.message,
        address: {
          formatted: 'Address not available',
          state: '',
          district: '',
          subDistrict: '',
          village: '',
          pincode: '',
          country: 'India'
        }
      };
    }
  }

  /**
   * Forward geocode address to get coordinates
   * @param {String} address - Address string
   * @param {String} state - State name (optional)
   * @param {String} district - District name (optional)
   * @returns {Object} Coordinate information
   */
  async forwardGeocode(address, state = '', district = '') {
    try {
      await this.respectRateLimit();

      // Build search query
      let searchQuery = address;
      if (district) searchQuery += `, ${district}`;
      if (state) searchQuery += `, ${state}`;
      searchQuery += ', India';

      const response = await axios.get(`${this.nominatimBaseUrl}/search`, {
        params: {
          q: searchQuery,
          format: 'json',
          addressdetails: 1,
          limit: 5,
          countrycodes: 'in', // Restrict to India
          'accept-language': 'en'
        },
        headers: {
          'User-Agent': 'MoHUA-Well-Documentation/1.0.0'
        },
        timeout: 10000
      });

      if (!response.data || response.data.length === 0) {
        throw new Error('No coordinates found for the given address');
      }

      const results = response.data.map(item => {
        const lat = parseFloat(item.lat);
        const lon = parseFloat(item.lon);
        
        return {
          latitude: lat,
          longitude: lon,
          formatted: item.display_name,
          confidence: this.calculateConfidence(item),
          address: this.formatAddress(item, item.address || {}),
          boundingBox: item.boundingbox,
          isValid: validateIndianCoordinates(lat, lon)
        };
      }).filter(result => result.isValid); // Only return valid Indian coordinates

      return {
        success: true,
        results,
        count: results.length
      };

    } catch (error) {
      console.error('Forward geocoding error:', error);
      
      return {
        success: false,
        error: error.message,
        results: [],
        count: 0
      };
    }
  }

  /**
   * Get administrative boundaries for coordinates
   * @param {Number} latitude - Latitude
   * @param {Number} longitude - Longitude
   * @returns {Object} Administrative boundary information
   */
  async getAdministrativeBoundaries(latitude, longitude) {
    try {
      if (!validateIndianCoordinates(latitude, longitude)) {
        throw new Error('Coordinates are outside Indian boundaries');
      }

      const reverseResult = await this.reverseGeocode(latitude, longitude);
      
      if (!reverseResult.success) {
        throw new Error('Failed to get administrative boundaries');
      }

      const address = reverseResult.address;
      
      return {
        success: true,
        boundaries: {
          country: 'India',
          state: address.state,
          district: address.district,
          subDistrict: address.subDistrict,
          village: address.village,
          pincode: address.pincode,
          coordinates: {
            latitude,
            longitude
          }
        }
      };

    } catch (error) {
      console.error('Administrative boundaries error:', error);
      
      return {
        success: false,
        error: error.message,
        boundaries: null
      };
    }
  }

  /**
   * Validate and normalize address components
   * @param {Object} addressData - Address data from geocoding
   * @returns {Object} Normalized address
   */
  formatAddress(geoData, addressData) {
    const address = {
      formatted: geoData.display_name || 'Address not available',
      houseNumber: addressData.house_number || '',
      road: addressData.road || addressData.street || '',
      village: addressData.village || addressData.hamlet || addressData.suburb || '',
      subDistrict: addressData.county || addressData.state_district || '',
      district: addressData.state_district || addressData.district || '',
      state: addressData.state || '',
      pincode: addressData.postcode || '',
      country: addressData.country || 'India'
    };

    // Clean up district/sub-district confusion
    if (address.district === address.subDistrict) {
      address.subDistrict = '';
    }

    // Build a clean formatted address
    const parts = [
      address.houseNumber,
      address.road,
      address.village,
      address.subDistrict,
      address.district,
      address.state,
      address.pincode
    ].filter(part => part && part.trim());

    address.clean = parts.join(', ');

    return address;
  }

  /**
   * Calculate confidence score for geocoding result
   * @param {Object} result - Geocoding result
   * @returns {Number} Confidence score (0-1)
   */
  calculateConfidence(result) {
    let confidence = 0.5; // Base confidence

    // Higher confidence for more specific place types
    const placeType = result.type || result.class || '';
    const category = result.category || result.class || '';

    if (placeType.includes('house') || placeType.includes('building')) {
      confidence += 0.3;
    } else if (placeType.includes('road') || placeType.includes('street')) {
      confidence += 0.2;
    } else if (placeType.includes('village') || placeType.includes('town')) {
      confidence += 0.15;
    }

    // Boost confidence if we have detailed address components
    const address = result.address || {};
    if (address.postcode) confidence += 0.1;
    if (address.state_district || address.district) confidence += 0.1;
    if (address.state) confidence += 0.05;

    return Math.min(confidence, 1.0);
  }

  /**
   * Respect rate limiting for Nominatim API
   */
  async respectRateLimit() {
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequestTime;
    
    if (timeSinceLastRequest < this.requestDelay) {
      const waitTime = this.requestDelay - timeSinceLastRequest;
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
    
    this.lastRequestTime = Date.now();
  }

  /**
   * Batch geocode multiple addresses
   * @param {Array} addresses - Array of address strings
   * @returns {Array} Array of geocoding results
   */
  async batchGeocode(addresses) {
    try {
      const results = [];
      
      for (const address of addresses) {
        try {
          const result = await this.forwardGeocode(address);
          results.push({
            input: address,
            ...result
          });
        } catch (error) {
          results.push({
            input: address,
            success: false,
            error: error.message,
            results: [],
            count: 0
          });
        }
      }

      return {
        success: true,
        results,
        processed: results.length
      };

    } catch (error) {
      console.error('Batch geocoding error:', error);
      throw error;
    }
  }

  /**
   * Get nearby places of interest
   * @param {Number} latitude - Latitude
   * @param {Number} longitude - Longitude
   * @param {Number} radius - Search radius in meters
   * @returns {Object} Nearby places
   */
  async getNearbyPlaces(latitude, longitude, radius = 1000) {
    try {
      if (!validateIndianCoordinates(latitude, longitude)) {
        throw new Error('Coordinates are outside Indian boundaries');
      }

      await this.respectRateLimit();

      // Convert radius to approximate degree bounds
      const latDelta = radius / 111000; // Approximate meters per degree latitude
      const lonDelta = radius / (111000 * Math.cos(latitude * Math.PI / 180));

      const response = await axios.get(`${this.nominatimBaseUrl}/search`, {
        params: {
          format: 'json',
          addressdetails: 1,
          limit: 20,
          bounded: 1,
          viewbox: `${longitude - lonDelta},${latitude + latDelta},${longitude + lonDelta},${latitude - latDelta}`,
          'accept-language': 'en'
        },
        headers: {
          'User-Agent': 'MoHUA-Well-Documentation/1.0.0'
        },
        timeout: 10000
      });

      const places = (response.data || []).map(place => ({
        name: place.display_name,
        type: place.type,
        category: place.category,
        latitude: parseFloat(place.lat),
        longitude: parseFloat(place.lon),
        distance: this.calculateDistance(
          latitude, longitude,
          parseFloat(place.lat), parseFloat(place.lon)
        )
      })).filter(place => place.distance <= radius);

      return {
        success: true,
        places: places.sort((a, b) => a.distance - b.distance),
        count: places.length
      };

    } catch (error) {
      console.error('Nearby places error:', error);
      
      return {
        success: false,
        error: error.message,
        places: [],
        count: 0
      };
    }
  }

  /**
   * Calculate distance between two coordinates using Haversine formula
   * @param {Number} lat1 - First latitude
   * @param {Number} lon1 - First longitude
   * @param {Number} lat2 - Second latitude
   * @param {Number} lon2 - Second longitude
   * @returns {Number} Distance in meters
   */
  calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371e3; // Earth's radius in meters
    const φ1 = lat1 * Math.PI / 180;
    const φ2 = lat2 * Math.PI / 180;
    const Δφ = (lat2 - lat1) * Math.PI / 180;
    const Δλ = (lon2 - lon1) * Math.PI / 180;

    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
              Math.cos(φ1) * Math.cos(φ2) *
              Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return Math.round(R * c);
  }
}

module.exports = new GeocodingService();