const axios = require('axios');
const { WELL_TYPES, OPERATIONAL_STATUS } = require('../utils/constants');

class AIAnalysisService {
  constructor() {
    this.aiServiceUrl = process.env.AI_SERVICE_URL || 'http://localhost:8000';
    this.apiKey = process.env.AI_SERVICE_API_KEY || 'development-ai-key';
    this.timeout = 30000; // 30 seconds timeout
    this.retryAttempts = 3;
    this.retryDelay = 1000; // 1 second
  }

  /**
   * Analyze well images and metadata
   * @param {Object} wellData - Well data including images
   * @returns {Object} AI analysis results
   */
  async analyzeWell(wellData) {
    try {
      const { wellId, imageUrls, metadata } = wellData;

      console.log(`🤖 Starting AI analysis for well ${wellId}`);

      // Generate mock analysis
      const analysisResult = await this.generateMockAnalysis({ wellId, images: imageUrls, metadata });

      // Validate and normalize results
      const normalizedResults = this.normalizeAnalysisResults(analysisResult);

      console.log(`🎯 AI analysis completed for well ${wellId}:`, {
        wellType: normalizedResults.wellTypePrediction,
        condition: normalizedResults.conditionPrediction,
        duplication: normalizedResults.duplicationScore
      });

      return normalizedResults;

    } catch (error) {
      console.error('❌ AI analysis failed:', error);
      throw error;
    }
  }



  /**
   * Call external AI service
   * @param {Object} request - Analysis request
   * @returns {Object} AI service response
   */
  async callExternalAIService(request) {
    const config = {
      method: 'POST',
      url: `${this.aiServiceUrl}/analyze-well`,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
        'X-Request-ID': `well-${request.wellId}-${Date.now()}`
      },
      data: request,
      timeout: this.timeout
    };

    let lastError;
    
    for (let attempt = 1; attempt <= this.retryAttempts; attempt++) {
      try {
        console.log(`🔄 AI service attempt ${attempt}/${this.retryAttempts} for well ${request.wellId}`);
        
        const response = await axios(config);
        
        if (response.status === 200 && response.data) {
          return response.data;
        } else {
          throw new Error(`Invalid response: ${response.status}`);
        }
        
      } catch (error) {
        lastError = error;
        console.warn(`⚠️ AI service attempt ${attempt} failed:`, error.message);
        
        if (attempt < this.retryAttempts) {
          await this.delay(this.retryDelay * attempt); // Exponential backoff
        }
      }
    }

    throw lastError;
  }

  /**
   * Generate mock AI analysis for development/fallback
   * @param {Object} request - Analysis request
   * @returns {Object} Mock analysis results
   */
  async generateMockAnalysis(request) {
    // Simulate processing delay
    await this.delay(1000 + Math.random() * 2000);

    const { metadata } = request;
    
    // Generate realistic mock predictions based on input data
    const wellTypePrediction = this.generateWellTypePrediction(metadata);
    const conditionPrediction = this.generateConditionPrediction(metadata);
    const duplicationScore = this.generateDuplicationScore(metadata);

    return {
      success: true,
      wellId: request.wellId,
      analysis: {
        wellType: wellTypePrediction,
        condition: conditionPrediction,
        duplication: duplicationScore,
        processingTime: Math.random() * 5000 + 1000, // 1-6 seconds
        modelVersion: 'mock-v1.0.0',
        confidence: {
          overall: Math.random() * 0.3 + 0.7, // 0.7-1.0
          wellType: wellTypePrediction.confidence,
          condition: conditionPrediction.confidence,
          duplication: duplicationScore.confidence
        }
      },
      metadata: {
        processedAt: new Date().toISOString(),
        imagesAnalyzed: request.images.length,
        features: [
          'well_structure_detection',
          'water_level_estimation',
          'condition_assessment',
          'duplicate_comparison'
        ]
      }
    };
  }

  /**
   * Generate well type prediction
   * @param {Object} metadata - Well metadata
   * @returns {Object} Well type prediction
   */
  generateWellTypePrediction(metadata) {
    const reportedType = metadata.reportedWellType;
    const depth = metadata.depth;

    // Logic based on depth and reported type
    let predictedType = reportedType;
    let confidence = 0.85;

    // Adjust prediction based on depth
    if (depth > 100) {
      predictedType = WELL_TYPES.BORE;
      confidence = depth > 200 ? 0.95 : 0.80;
    } else if (depth < 20) {
      predictedType = WELL_TYPES.DUG;
      confidence = 0.90;
    }

    // Add some randomness for realism
    confidence += (Math.random() - 0.5) * 0.1;
    confidence = Math.max(0.5, Math.min(1.0, confidence));

    return {
      type: predictedType,
      confidence: Math.round(confidence * 100) / 100,
      alternatives: this.generateAlternativeTypes(predictedType),
      reasoning: this.generateWellTypeReasoning(predictedType, depth)
    };
  }

  /**
   * Generate condition prediction
   * @param {Object} metadata - Well metadata
   * @returns {Object} Condition prediction
   */
  generateConditionPrediction(metadata) {
    const operationalStatus = metadata.operationalStatus;
    const waterLevel = metadata.waterLevel;
    const depth = metadata.depth;

    let score = 75; // Default good condition
    let confidence = 0.80;

    // Adjust based on operational status
    switch (operationalStatus) {
      case OPERATIONAL_STATUS.FUNCTIONAL:
        score = 80 + Math.random() * 15; // 80-95
        confidence = 0.85;
        break;
      case OPERATIONAL_STATUS.PARTIALLY_FUNCTIONAL:
        score = 50 + Math.random() * 25; // 50-75
        confidence = 0.75;
        break;
      case OPERATIONAL_STATUS.NON_FUNCTIONAL:
        score = 20 + Math.random() * 30; // 20-50
        confidence = 0.90;
        break;
    }

    // Adjust based on water level ratio
    const waterRatio = waterLevel / depth;
    if (waterRatio < 0.1) {
      score -= 20; // Low water level
    } else if (waterRatio > 0.8) {
      score += 10; // Good water level
    }

    // Ensure score is within bounds
    score = Math.max(0, Math.min(100, Math.round(score)));
    confidence = Math.max(0.5, Math.min(1.0, confidence));

    return {
      score,
      confidence: Math.round(confidence * 100) / 100,
      category: this.getConditionCategory(score),
      factors: this.generateConditionFactors(score, operationalStatus, waterRatio),
      recommendations: this.generateConditionRecommendations(score)
    };
  }

  /**
   * Generate duplication score
   * @param {Object} metadata - Well metadata
   * @returns {Object} Duplication prediction
   */
  generateDuplicationScore(metadata) {
    // Base duplication score (low probability)
    let score = Math.random() * 0.3; // 0-0.3 base score
    let confidence = 0.75;

    // This would typically involve comparing with existing wells
    // For mock, we'll generate realistic but random scores
    
    // Occasionally generate higher duplication scores for testing
    if (Math.random() < 0.1) { // 10% chance of potential duplicate
      score = 0.6 + Math.random() * 0.3; // 0.6-0.9
      confidence = 0.85;
    }

    score = Math.round(score * 100) / 100;
    confidence = Math.round(confidence * 100) / 100;

    return {
      score,
      confidence,
      risk: this.getDuplicationRisk(score),
      similarWells: this.generateSimilarWells(score),
      comparisonFeatures: [
        'location_proximity',
        'visual_similarity',
        'structural_features',
        'metadata_correlation'
      ]
    };
  }

  /**
   * Generate alternative well types
   * @param {String} primaryType - Primary predicted type
   * @returns {Array} Alternative types with confidence
   */
  generateAlternativeTypes(primaryType) {
    const allTypes = Object.values(WELL_TYPES);
    const alternatives = allTypes
      .filter(type => type !== primaryType)
      .map(type => ({
        type,
        confidence: Math.random() * 0.4 + 0.1 // 0.1-0.5
      }))
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, 2); // Top 2 alternatives

    return alternatives;
  }

  /**
   * Generate well type reasoning
   * @param {String} type - Predicted type
   * @param {Number} depth - Well depth
   * @returns {String} Reasoning text
   */
  generateWellTypeReasoning(type, depth) {
    const reasons = {
      [WELL_TYPES.BORE]: `Depth of ${depth}m suggests bore well construction with mechanical drilling`,
      [WELL_TYPES.DUG]: `Shallow depth of ${depth}m indicates manual excavation typical of dug wells`,
      [WELL_TYPES.TUBE]: `Moderate depth and structural features consistent with tube well design`,
      [WELL_TYPES.ARTESIAN]: `Geological indicators and water pressure suggest artesian well characteristics`
    };

    return reasons[type] || 'Classification based on structural analysis and depth measurements';
  }

  /**
   * Get condition category from score
   * @param {Number} score - Condition score
   * @returns {String} Category
   */
  getConditionCategory(score) {
    if (score >= 80) return 'excellent';
    if (score >= 60) return 'good';
    if (score >= 40) return 'fair';
    if (score >= 20) return 'poor';
    return 'critical';
  }

  /**
   * Generate condition factors
   * @param {Number} score - Condition score
   * @param {String} status - Operational status
   * @param {Number} waterRatio - Water level ratio
   * @returns {Array} Condition factors
   */
  generateConditionFactors(score, status, waterRatio) {
    const factors = [];

    if (status === OPERATIONAL_STATUS.FUNCTIONAL) {
      factors.push('Well is currently operational');
    } else if (status === OPERATIONAL_STATUS.NON_FUNCTIONAL) {
      factors.push('Well is not currently functional');
    }

    if (waterRatio < 0.2) {
      factors.push('Low water level detected');
    } else if (waterRatio > 0.6) {
      factors.push('Good water level maintained');
    }

    if (score > 80) {
      factors.push('Structural integrity appears sound');
    } else if (score < 40) {
      factors.push('Potential structural issues identified');
    }

    return factors;
  }

  /**
   * Generate condition recommendations
   * @param {Number} score - Condition score
   * @returns {Array} Recommendations
   */
  generateConditionRecommendations(score) {
    const recommendations = [];

    if (score < 40) {
      recommendations.push('Immediate inspection and maintenance required');
      recommendations.push('Consider water quality testing');
    } else if (score < 60) {
      recommendations.push('Schedule routine maintenance');
      recommendations.push('Monitor water levels regularly');
    } else if (score < 80) {
      recommendations.push('Continue regular monitoring');
    } else {
      recommendations.push('Well is in good condition');
      recommendations.push('Maintain current care practices');
    }

    return recommendations;
  }

  /**
   * Get duplication risk level
   * @param {Number} score - Duplication score
   * @returns {String} Risk level
   */
  getDuplicationRisk(score) {
    if (score >= 0.8) return 'high';
    if (score >= 0.5) return 'medium';
    if (score >= 0.3) return 'low';
    return 'minimal';
  }

  /**
   * Generate similar wells for duplication analysis
   * @param {Number} score - Duplication score
   * @returns {Array} Similar wells
   */
  generateSimilarWells(score) {
    if (score < 0.3) return [];

    const count = score > 0.7 ? 3 : score > 0.5 ? 2 : 1;
    const similarWells = [];

    for (let i = 0; i < count; i++) {
      similarWells.push({
        wellId: `mock-well-${Math.random().toString(36).substr(2, 9)}`,
        similarity: Math.max(0.5, score - Math.random() * 0.2),
        distance: Math.random() * 100 + 10, // 10-110 meters
        features: ['location', 'structure', 'depth']
      });
    }

    return similarWells.sort((a, b) => b.similarity - a.similarity);
  }

  /**
   * Normalize analysis results from external service
   * @param {Object} results - Raw analysis results
   * @returns {Object} Normalized results
   */
  normalizeAnalysisResults(results) {
    try {
      const analysis = results.analysis || results;

      return {
        wellTypePrediction: analysis.wellType?.type || analysis.wellTypePrediction,
        conditionPrediction: analysis.condition?.score || analysis.conditionPrediction,
        duplicationScore: analysis.duplication?.score || analysis.duplicationScore,
        confidence: {
          wellType: analysis.wellType?.confidence || analysis.confidence?.wellType || 0.8,
          condition: analysis.condition?.confidence || analysis.confidence?.condition || 0.8,
          duplication: analysis.duplication?.confidence || analysis.confidence?.duplication || 0.8,
          overall: analysis.confidence?.overall || 0.8
        },
        analysisDate: new Date(),
        modelVersion: analysis.modelVersion || 'unknown',
        processingTime: analysis.processingTime || 0,
        similarWells: analysis.duplication?.similarWells || [],
        recommendations: analysis.condition?.recommendations || [],
        factors: analysis.condition?.factors || []
      };

    } catch (error) {
      console.error('Error normalizing AI results:', error);
      throw new Error('Failed to normalize AI analysis results');
    }
  }

  /**
   * Batch analyze multiple wells
   * @param {Array} wellsData - Array of well data
   * @returns {Array} Analysis results
   */
  async batchAnalyzeWells(wellsData) {
    try {
      console.log(`🤖 Starting batch AI analysis for ${wellsData.length} wells`);

      const batchSize = 5; // Process 5 wells at a time
      const results = [];

      for (let i = 0; i < wellsData.length; i += batchSize) {
        const batch = wellsData.slice(i, i + batchSize);
        const batchPromises = batch.map(wellData => 
          this.analyzeWell(wellData).catch(error => ({
            wellId: wellData.wellId,
            error: error.message
          }))
        );

        const batchResults = await Promise.all(batchPromises);
        results.push(...batchResults);

        // Small delay between batches to avoid overwhelming the AI service
        if (i + batchSize < wellsData.length) {
          await this.delay(1000);
        }
      }

      console.log(`✅ Batch AI analysis completed: ${results.length} wells processed`);
      return results;

    } catch (error) {
      console.error('❌ Batch AI analysis failed:', error);
      throw error;
    }
  }

  /**
   * Get AI service health status
   * @returns {Object} Health status
   */
  async getServiceHealth() {
    try {
      const response = await axios.get(`${this.aiServiceUrl}/health`, {
        timeout: 5000,
        headers: {
          'Authorization': `Bearer ${this.apiKey}`
        }
      });

      return {
        status: 'healthy',
        serviceUrl: this.aiServiceUrl,
        responseTime: response.headers['x-response-time'] || 'unknown',
        version: response.data.version || 'unknown'
      };

    } catch (error) {
      return {
        status: 'unhealthy',
        serviceUrl: this.aiServiceUrl,
        error: error.message,
        fallbackMode: true
      };
    }
  }

  /**
   * Utility function for delays
   * @param {Number} ms - Milliseconds to delay
   * @returns {Promise} Delay promise
   */
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

module.exports = new AIAnalysisService();