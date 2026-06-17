const Well = require('../models/Well');
const { APPROVAL_STATUS, BUSINESS_RULES } = require('../utils/constants');

class DuplicateDetectionService {
  getActiveWellStatusFilter() {
    return {
      $in: [APPROVAL_STATUS.PENDING, APPROVAL_STATUS.APPROVED],
    };
  }

  /**
   * Find potential duplicate wells based on coordinates
   * @param {Number} latitude - Well latitude
   * @param {Number} longitude - Well longitude
   * @param {String} excludeWellId - Well ID to exclude from search
   * @param {Number} radiusMeters - Search radius in meters
   * @returns {Array} Array of potential duplicate wells
   */
  async findCoordinateDuplicates(latitude, longitude, excludeWellId = null, radiusMeters = BUSINESS_RULES.DUPLICATE_DETECTION_RADIUS) {
    try {
      const query = {
        mentorApprovalStatus: this.getActiveWellStatusFilter(),
        geoLocation: {
          $near: {
            $geometry: {
              type: 'Point',
              coordinates: [longitude, latitude]
            },
            $maxDistance: radiusMeters
          }
        }
      };

      if (excludeWellId) {
        query._id = { $ne: excludeWellId };
      }

      const duplicates = await Well.find(query)
        .populate('studentId', 'name email institutionId')
        .populate('mentorId', 'name email')
        .limit(10); // Limit to prevent excessive results

      return duplicates.map(well => ({
        ...well.toObject(),
        distance: this.calculateDistance(
          latitude, longitude,
          well.geoLocation.coordinates[1], well.geoLocation.coordinates[0]
        ),
        duplicateType: 'coordinate'
      }));

    } catch (error) {
      console.error('Coordinate duplicate detection error:', error);
      throw error;
    }
  }

  /**
   * Find potential duplicates based on address similarity
   * @param {String} address - Well address
   * @param {String} district - District name
   * @param {String} pincode - Pincode
   * @param {String} excludeWellId - Well ID to exclude
   * @returns {Array} Array of potential duplicate wells
   */
  async findAddressDuplicates(address, district, pincode, excludeWellId = null) {
    try {
      const query = {
        mentorApprovalStatus: this.getActiveWellStatusFilter(),
        $or: [
          // Exact pincode match with similar address
          {
            pincode: pincode,
            address: { $regex: this.createAddressSimilarityRegex(address) }
          },
          // Same district with very similar address
          {
            district: { $regex: new RegExp(district, 'i') },
            address: { $regex: this.createStrictAddressSimilarityRegex(address) }
          }
        ]
      };

      if (excludeWellId) {
        query._id = { $ne: excludeWellId };
      }

      const duplicates = await Well.find(query)
        .populate('studentId', 'name email institutionId')
        .populate('mentorId', 'name email')
        .limit(10);

      return duplicates.map(well => ({
        ...well.toObject(),
        similarity: this.calculateAddressSimilarity(address, well.address),
        duplicateType: 'address'
      }));

    } catch (error) {
      console.error('Address duplicate detection error:', error);
      throw error;
    }
  }

  /**
   * Comprehensive duplicate detection combining multiple methods
   * @param {Object} wellData - Well data to check
   * @param {String} excludeWellId - Well ID to exclude
   * @param {Object} aiAnalysis - Optional AI analysis results
   * @returns {Object} Comprehensive duplicate analysis
   */
  async findAllDuplicates(wellData, excludeWellId = null, aiAnalysis = null) {
    try {
      const { latitude, longitude, address, district, pincode } = wellData;

      // Run all duplicate detection methods in parallel
      const [coordinateDuplicates, addressDuplicates, aiDuplicates] = await Promise.all([
        this.findCoordinateDuplicates(latitude, longitude, excludeWellId),
        this.findAddressDuplicates(address, district, pincode, excludeWellId),
        aiAnalysis ? this.findAIDuplicates(aiAnalysis, excludeWellId) : Promise.resolve([])
      ]);

      // Combine and deduplicate results
      const allDuplicates = this.combineAndDeduplicateResults(
        coordinateDuplicates,
        addressDuplicates,
        aiDuplicates
      );

      // Calculate confidence scores with AI enhancement
      const duplicatesWithScores = allDuplicates.map(duplicate => ({
        ...duplicate,
        confidenceScore: this.calculateConfidenceScore(duplicate, wellData, aiAnalysis)
      }));

      // Sort by confidence score (highest first)
      duplicatesWithScores.sort((a, b) => b.confidenceScore - a.confidenceScore);

      return {
        totalFound: duplicatesWithScores.length,
        highConfidence: duplicatesWithScores.filter(d => d.confidenceScore > 0.8),
        mediumConfidence: duplicatesWithScores.filter(d => d.confidenceScore > 0.5 && d.confidenceScore <= 0.8),
        lowConfidence: duplicatesWithScores.filter(d => d.confidenceScore <= 0.5),
        allDuplicates: duplicatesWithScores,
        recommendation: this.generateRecommendation(duplicatesWithScores),
        aiEnhanced: aiAnalysis !== null
      };

    } catch (error) {
      console.error('Comprehensive duplicate detection error:', error);
      throw error;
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

  /**
   * Create regex for address similarity matching
   * @param {String} address - Address to match
   * @returns {RegExp} Regex pattern
   */
  createAddressSimilarityRegex(address) {
    // Extract key words from address (remove common words)
    const commonWords = ['road', 'street', 'lane', 'avenue', 'block', 'sector', 'near', 'opp', 'opposite'];
    const words = address.toLowerCase()
      .split(/\s+/)
      .filter(word => word.length > 2 && !commonWords.includes(word))
      .slice(0, 3); // Take first 3 significant words

    if (words.length === 0) return new RegExp('', 'i');

    // Create pattern that matches if at least 2 words are found
    return new RegExp(words.join('|'), 'i');
  }

  /**
   * Create strict regex for address similarity
   * @param {String} address - Address to match
   * @returns {RegExp} Regex pattern
   */
  createStrictAddressSimilarityRegex(address) {
    const words = address.toLowerCase()
      .split(/\s+/)
      .filter(word => word.length > 3)
      .slice(0, 2);

    if (words.length === 0) return new RegExp('', 'i');

    return new RegExp(words.join('.*'), 'i');
  }

  /**
   * Calculate address similarity score
   * @param {String} address1 - First address
   * @param {String} address2 - Second address
   * @returns {Number} Similarity score (0-1)
   */
  calculateAddressSimilarity(address1, address2) {
    const words1 = address1.toLowerCase().split(/\s+/).filter(w => w.length > 2);
    const words2 = address2.toLowerCase().split(/\s+/).filter(w => w.length > 2);

    let matches = 0;
    words1.forEach(word1 => {
      if (words2.some(word2 => word2.includes(word1) || word1.includes(word2))) {
        matches++;
      }
    });

    return matches / Math.max(words1.length, words2.length);
  }

  /**
   * Find potential duplicates using AI analysis results
   * @param {Object} aiAnalysis - AI analysis results
   * @param {String} excludeWellId - Well ID to exclude
   * @returns {Array} AI-detected duplicates
   */
  async findAIDuplicates(aiAnalysis, excludeWellId = null) {
    try {
      if (!aiAnalysis || !aiAnalysis.similarWells || aiAnalysis.similarWells.length === 0) {
        return [];
      }

      const similarWellIds = aiAnalysis.similarWells
        .filter(well => well.wellId !== excludeWellId)
        .map(well => well.wellId);

      if (similarWellIds.length === 0) {
        return [];
      }

      const duplicates = await Well.find({
        _id: { $in: similarWellIds },
        mentorApprovalStatus: this.getActiveWellStatusFilter(),
      })
      .populate('studentId', 'name email institutionId')
      .populate('mentorId', 'name email');

      return duplicates.map(well => {
        const aiSimilarity = aiAnalysis.similarWells.find(
          sw => sw.wellId === well._id.toString()
        );
        
        return {
          ...well.toObject(),
          aiSimilarity: aiSimilarity ? aiSimilarity.similarity : 0,
          aiDistance: aiSimilarity ? aiSimilarity.distance : null,
          aiFeatures: aiSimilarity ? aiSimilarity.features : [],
          duplicateType: 'ai'
        };
      });

    } catch (error) {
      console.error('AI duplicate detection error:', error);
      return [];
    }
  }

  /**
   * Combine and deduplicate results from different detection methods
   * @param {Array} coordinateDuplicates - Coordinate-based duplicates
   * @param {Array} addressDuplicates - Address-based duplicates
   * @param {Array} aiDuplicates - AI-based duplicates
   * @returns {Array} Combined unique duplicates
   */
  combineAndDeduplicateResults(coordinateDuplicates, addressDuplicates, aiDuplicates = []) {
    const duplicateMap = new Map();

    // Add coordinate duplicates
    coordinateDuplicates.forEach(duplicate => {
      duplicateMap.set(duplicate._id.toString(), {
        ...duplicate,
        detectionMethods: ['coordinate']
      });
    });

    // Add address duplicates, merging with existing entries
    addressDuplicates.forEach(duplicate => {
      const id = duplicate._id.toString();
      if (duplicateMap.has(id)) {
        const existing = duplicateMap.get(id);
        existing.detectionMethods.push('address');
        existing.similarity = duplicate.similarity;
      } else {
        duplicateMap.set(id, {
          ...duplicate,
          detectionMethods: ['address']
        });
      }
    });

    // Add AI duplicates, merging with existing entries
    aiDuplicates.forEach(duplicate => {
      const id = duplicate._id.toString();
      if (duplicateMap.has(id)) {
        const existing = duplicateMap.get(id);
        existing.detectionMethods.push('ai');
        existing.aiSimilarity = duplicate.aiSimilarity;
        existing.aiDistance = duplicate.aiDistance;
        existing.aiFeatures = duplicate.aiFeatures;
      } else {
        duplicateMap.set(id, {
          ...duplicate,
          detectionMethods: ['ai']
        });
      }
    });

    return Array.from(duplicateMap.values());
  }

  /**
   * Calculate confidence score for duplicate detection with AI enhancement
   * @param {Object} duplicate - Duplicate well data
   * @param {Object} originalWell - Original well data
   * @param {Object} aiAnalysis - AI analysis results
   * @returns {Number} Confidence score (0-1)
   */
  calculateConfidenceScore(duplicate, originalWell, aiAnalysis = null) {
    let score = 0;

    // Distance factor (closer = higher confidence)
    if (duplicate.distance !== undefined) {
      if (duplicate.distance <= 10) score += 0.4;
      else if (duplicate.distance <= 25) score += 0.25;
      else if (duplicate.distance <= 50) score += 0.15;
    }

    // Address similarity factor
    if (duplicate.similarity !== undefined) {
      score += duplicate.similarity * 0.25;
    }

    // AI similarity factor (most important if available)
    if (duplicate.aiSimilarity !== undefined) {
      score += duplicate.aiSimilarity * 0.4;
    }

    // Multiple detection methods factor
    if (duplicate.detectionMethods && duplicate.detectionMethods.length > 1) {
      const methodBonus = duplicate.detectionMethods.length === 3 ? 0.25 : 0.15;
      score += methodBonus;
    }

    // AI-specific enhancements
    if (aiAnalysis && duplicate.detectionMethods && duplicate.detectionMethods.includes('ai')) {
      // Boost confidence if AI detected this duplicate
      score += 0.1;
      
      // Additional boost for high AI duplication score
      if (aiAnalysis.duplicationScore > 0.7) {
        score += 0.1;
      }
    }

    // Same pincode factor
    if (duplicate.pincode === originalWell.pincode) {
      score += 0.08;
    }

    // Same well type factor
    if (duplicate.wellType === originalWell.wellType) {
      score += 0.04;
    }

    // Same operational status factor
    if (duplicate.operationalStatus === originalWell.operationalStatus) {
      score += 0.03;
    }

    // AI feature matching bonus
    if (duplicate.aiFeatures && duplicate.aiFeatures.length > 0) {
      const featureBonus = Math.min(duplicate.aiFeatures.length * 0.02, 0.08);
      score += featureBonus;
    }

    return Math.min(score, 1); // Cap at 1.0
  }

  /**
   * Generate recommendation based on duplicate analysis
   * @param {Array} duplicates - Array of duplicates with scores
   * @returns {Object} Recommendation
   */
  generateRecommendation(duplicates) {
    if (duplicates.length === 0) {
      return {
        action: 'approve',
        message: 'No duplicates found. Safe to proceed.',
        confidence: 'high'
      };
    }

    const highConfidenceDuplicates = duplicates.filter(d => d.confidenceScore > 0.8);

    if (highConfidenceDuplicates.length > 0) {
      return {
        action: 'review_required',
        message: `${highConfidenceDuplicates.length} high-confidence duplicate(s) found. Manual review required.`,
        confidence: 'high',
        duplicates: highConfidenceDuplicates.slice(0, 3) // Show top 3
      };
    }

    const mediumConfidenceDuplicates = duplicates.filter(d => d.confidenceScore > 0.5);

    if (mediumConfidenceDuplicates.length > 0) {
      return {
        action: 'flag_for_review',
        message: `${mediumConfidenceDuplicates.length} potential duplicate(s) found. Consider review.`,
        confidence: 'medium',
        duplicates: mediumConfidenceDuplicates.slice(0, 2)
      };
    }

    return {
      action: 'approve_with_caution',
      message: `${duplicates.length} low-confidence potential duplicate(s) found. Proceed with caution.`,
      confidence: 'low'
    };
  }

  /**
   * Get duplicate detection statistics
   * @param {Object} filters - Optional filters
   * @returns {Object} Statistics
   */
  async getDuplicateStatistics(filters = {}) {
    try {
      const matchStage = { ...filters };

      const stats = await Well.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: null,
            totalWells: { $sum: 1 },
            flaggedAsDuplicate: {
              $sum: { $cond: [{ $eq: ['$isDuplicate', true] }, 1, 0] }
            },
            withDuplicateScore: {
              $sum: { $cond: [{ $gt: ['$aiAnalysis.duplicationScore', 0] }, 1, 0] }
            },
            avgDuplicationScore: { $avg: '$aiAnalysis.duplicationScore' }
          }
        }
      ]);

      return stats[0] || {
        totalWells: 0,
        flaggedAsDuplicate: 0,
        withDuplicateScore: 0,
        avgDuplicationScore: 0
      };

    } catch (error) {
      console.error('Duplicate statistics error:', error);
      throw error;
    }
  }

  /**
   * Batch process duplicate detection for existing wells
   * @param {Number} batchSize - Number of wells to process at once
   * @returns {Object} Batch processing results
   */
  async batchProcessDuplicateDetection(batchSize = 100) {
    try {
      let processed = 0;
      let duplicatesFound = 0;
      let hasMore = true;
      let skip = 0;

      while (hasMore) {
        const wells = await Well.find({
          isDuplicate: { $ne: true },
          mentorApprovalStatus: this.getActiveWellStatusFilter(),
        })
          .skip(skip)
          .limit(batchSize)
          .select('_id geoLocation address district pincode');

        if (wells.length === 0) {
          hasMore = false;
          break;
        }

        for (const well of wells) {
          try {
            const duplicateAnalysis = await this.findAllDuplicates({
              latitude: well.geoLocation.coordinates[1],
              longitude: well.geoLocation.coordinates[0],
              address: well.address,
              district: well.district,
              pincode: well.pincode
            }, well._id);

            if (duplicateAnalysis.highConfidence.length > 0) {
              await Well.findByIdAndUpdate(well._id, {
                isDuplicate: true,
                duplicateOf: duplicateAnalysis.highConfidence[0]._id
              });
              duplicatesFound++;
            }

            processed++;
          } catch (error) {
            console.error(`Error processing well ${well._id}:`, error);
          }
        }

        skip += batchSize;
      }

      return {
        processed,
        duplicatesFound,
        message: `Processed ${processed} wells, found ${duplicatesFound} duplicates`
      };

    } catch (error) {
      console.error('Batch duplicate detection error:', error);
      throw error;
    }
  }
}

module.exports = new DuplicateDetectionService();
