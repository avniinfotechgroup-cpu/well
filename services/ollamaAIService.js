const axios = require('axios');
const fs = require('fs').promises;
const path = require('path');

/**
 * OLLAMA AI SERVICE - WELL VERIFICATION SYSTEM
 * 
 * This service uses Ollama's vision-capable models (LLaVA) to:
 * 1. Verify if uploaded image is actually a WELL
 * 2. Reject fake/invalid uploads (cups, bowls, humans, etc.)
 * 3. Estimate well depth and water level
 * 
 * STRICT VERIFICATION RULES:
 * - If unsure → REJECT
 * - Accuracy > approval rate
 * - No hallucinations
 */
class OllamaAIService {
  constructor() {
    this.ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
    this.model = process.env.OLLAMA_MODEL || 'LLaVA:latest';
    this.timeout = parseInt(process.env.OLLAMA_TIMEOUT_MS || '300000'); // 5 minutes for image analysis
    this.minConfidence = parseFloat(process.env.MIN_CONFIDENCE || '70');
    this.strictMode = process.env.STRICT_MODE !== 'false'; // Default: true
  }

  /**
   * Check if Ollama service is available
   * @returns {Promise<boolean>}
   */
  async isAvailable() {
    try {
      const response = await axios.get(`${this.ollamaUrl}/api/tags`, {
        timeout: 5000
      });
      
      // Check if our model is available (case-insensitive match)
      const models = response.data.models || [];
      const modelLower = this.model.toLowerCase();
      const hasModel = models.some(m => m.name.toLowerCase().includes(modelLower.split(':')[0]));
      
      if (!hasModel) {
        console.warn(`⚠️ Ollama: Model '${this.model}' not found. Available models:`, 
          models.map(m => m.name).join(', '));
        console.warn(`⚠️ Attempting to use model anyway...`);
      }
      
      return response.status === 200;
    } catch (error) {
      console.error('❌ Ollama service unavailable:', error.message);
      return false;
    }
  }

  /**
   * MAIN VERIFICATION FUNCTION
   * Analyze well images with STRICT verification
   * 
   * @param {Array<string>} imagePaths - Array of image file paths
   * @param {Object} metadata - Additional metadata (geolocation, etc.)
   * @returns {Promise<Object>} Verification result
   */
  async verifyWellImages(imagePaths, metadata = {}) {
    try {
      console.log(`🤖 Ollama: Starting STRICT verification for ${imagePaths.length} image(s)`);

      if (!imagePaths || imagePaths.length === 0) {
        return this.createRejectionResponse('NO_IMAGES', 'No images provided for analysis');
      }

      // Check service availability
      const available = await this.isAvailable();
      if (!available) {
        console.warn('⚠️ Ollama unavailable - using fallback rejection');
        return this.createRejectionResponse('SERVICE_UNAVAILABLE', 
          'AI verification service is temporarily unavailable');
      }

      // Analyze each image
      const results = [];
      for (let i = 0; i < imagePaths.length; i++) {
        const imagePath = imagePaths[i];
        console.log(`🔍 Analyzing image ${i + 1}/${imagePaths.length}: ${path.basename(imagePath)}`);
        
        try {
          const result = await this.analyzeSingleImage(imagePath);
          results.push(result);
        } catch (error) {
          console.error(`❌ Failed to analyze ${imagePath}:`, error.message);
          results.push({
            status: 'rejected',
            type: 'not_well',
            confidence: 0,
            reason: 'Image analysis failed',
            detected_object: 'unknown'
          });
        }
      }

      // Aggregate results with STRICT logic
      return this.aggregateResults(results, metadata);

    } catch (error) {
      console.error('❌ Ollama verification failed:', error);
      return this.createRejectionResponse('ANALYSIS_ERROR', error.message);
    }
  }

  /**
   * Analyze single image with Ollama
   * @param {string} imagePath - Path to image file
   * @returns {Promise<Object>} Analysis result
   */
  async analyzeSingleImage(imagePath) {
    try {
      // Read and encode image
      const imageBuffer = await fs.readFile(imagePath);
      const base64Image = imageBuffer.toString('base64');

      // STEP 1: Image Quality Check
      const qualityCheck = await this.checkImageQuality(base64Image);
      if (!qualityCheck.valid) {
        return {
          status: 'rejected',
          type: 'not_well',
          confidence: 100,
          reason: qualityCheck.reason,
          detected_object: 'poor_quality_image'
        };
      }

      // STEP 2: Well Verification (STRICT)
      const verificationResult = await this.performWellVerification(base64Image);
      
      if (verificationResult.status === 'rejected') {
        return verificationResult;
      }

      // STEP 3: Depth & Water Level Estimation (only if verified as well)
      const measurements = await this.estimateMeasurements(base64Image);

      return {
        ...verificationResult,
        ...measurements
      };

    } catch (error) {
      console.error('❌ Single image analysis failed:', error);
      throw error;
    }
  }

  /**
   * STEP 1: Check image quality before analysis
   * @param {string} base64Image - Base64 encoded image
   * @returns {Promise<Object>} Quality check result
   */
  async checkImageQuality(base64Image) {
    const prompt = `Analyze this image quality. Is it:
- Clear and in focus?
- Well-lit (not too dark)?
- Not cropped or incomplete?
- High enough resolution?

Respond with ONLY a JSON object:
{
  "quality": "good" or "poor",
  "reason": "brief reason if poor"
}`;

    try {
      const response = await this.callOllama(prompt, base64Image, 0.0);
      const result = this.parseJSON(response);
      
      if (result.quality === 'poor') {
        return {
          valid: false,
          reason: result.reason || 'Image quality is too poor for analysis'
        };
      }
      
      return { valid: true };
    } catch (error) {
      console.warn('⚠️ Quality check failed, proceeding with caution');
      return { valid: true }; // Don't block on quality check failure
    }
  }

  /**
   * STEP 2: STRICT Well Verification
   * This is the CORE verification logic
   * 
   * @param {string} base64Image - Base64 encoded image
   * @returns {Promise<Object>} Verification result
   */
  async performWellVerification(base64Image) {
    const prompt = `You are a STRICT well verification AI. Your job is to determine if this image shows an ACTUAL WELL.

A WELL must have ALL of these characteristics:
1. Ground-embedded structure (not a container)
2. Circular or cylindrical opening
3. Visible depth (deep hole or water visible)
4. Outdoor rural/field context (preferred)
5. Concrete, stone, or brick boundary

REJECT if image shows:
- Cup, bowl, glass, plate, or any container
- Human face, selfie, or person
- Indoor objects or furniture
- Table, floor, or indoor surface
- Unclear or ambiguous structure
- Any object that is NOT a well

CRITICAL RULES:
- If you have ANY doubt → classify as NOT_WELL
- Be EXTREMELY strict
- Accuracy is more important than approval rate
- No false positives allowed

Respond with ONLY this JSON format:
{
  "is_well": true or false,
  "confidence": 0-100,
  "detected_object": "well" or "cup" or "bowl" or "human" or "indoor_object" or "unclear",
  "reasoning": "brief explanation of your decision",
  "key_features": ["feature1", "feature2", "feature3"]
}`;

    try {
      const response = await this.callOllama(prompt, base64Image, 0.0);
      const result = this.parseJSON(response);

      console.log(`🔍 Verification result:`, {
        is_well: result.is_well,
        confidence: result.confidence,
        detected: result.detected_object
      });

      // STRICT confidence check
      if (result.confidence < this.minConfidence) {
        return {
          status: 'rejected',
          type: 'not_well',
          confidence: result.confidence,
          reason: `Low confidence (${result.confidence}%) - unclear if this is a well`,
          detected_object: result.detected_object || 'uncertain'
        };
      }

      // Check if it's a well
      if (!result.is_well) {
        return {
          status: 'rejected',
          type: 'not_well',
          confidence: result.confidence,
          reason: result.reasoning || 'This is not a well',
          detected_object: result.detected_object || 'unknown'
        };
      }

      // APPROVED as well
      return {
        status: 'approved',
        type: 'well',
        confidence: result.confidence,
        remarks: result.reasoning,
        key_features: result.key_features || []
      };

    } catch (error) {
      console.error('❌ Well verification failed:', error);
      // On error, REJECT (strict mode)
      return {
        status: 'rejected',
        type: 'not_well',
        confidence: 0,
        reason: 'Verification failed - unable to confirm this is a well',
        detected_object: 'analysis_error'
      };
    }
  }

  /**
   * STEP 3: Estimate depth and water level
   * Only called if image is verified as a well
   * 
   * @param {string} base64Image - Base64 encoded image
   * @returns {Promise<Object>} Measurement estimates
   */
  async estimateMeasurements(base64Image) {
    const prompt = `You are analyzing a CONFIRMED well image. Estimate:

1. DEPTH: How deep is the well?
   - Look at: inner wall visibility, shadow gradient, perspective
   - Typical ranges: 5-50 meters for dug wells, 50-300 meters for bore wells

2. WATER LEVEL: How much water is visible?
   - Look at: water surface, reflection, darkness
   - Categories: low (0-30%), medium (30-70%), high (70-100%)

Be realistic and conservative. If uncertain, provide a range.

Respond with ONLY this JSON format:
{
  "estimated_depth_meters": number or null,
  "depth_range": {"min": number, "max": number} or null,
  "water_level": "low" or "medium" or "high" or "unknown",
  "water_level_percentage": 0-100 or null,
  "confidence_depth": 0-100,
  "confidence_water": 0-100,
  "notes": "brief explanation"
}`;

    try {
      const response = await this.callOllama(prompt, base64Image, 0.1);
      const result = this.parseJSON(response);

      return {
        estimated_depth_meters: result.estimated_depth_meters,
        depth_range: result.depth_range,
        water_level: result.water_level || 'unknown',
        water_level_percentage: result.water_level_percentage,
        confidence_depth: result.confidence_depth || 50,
        confidence_water: result.confidence_water || 50,
        measurement_notes: result.notes
      };

    } catch (error) {
      console.warn('⚠️ Measurement estimation failed:', error.message);
      return {
        estimated_depth_meters: null,
        depth_range: null,
        water_level: 'unknown',
        water_level_percentage: null,
        confidence_depth: 0,
        confidence_water: 0,
        measurement_notes: 'Unable to estimate measurements'
      };
    }
  }

  /**
   * Call Ollama API with image
   * @param {string} prompt - Text prompt
   * @param {string} base64Image - Base64 encoded image
   * @param {number} temperature - Temperature for generation (0.0 = deterministic)
   * @returns {Promise<string>} Response text
   */
  async callOllama(prompt, base64Image, temperature = 0.0) {
    try {
      const response = await axios.post(
        `${this.ollamaUrl}/api/generate`,
        {
          model: this.model,
          prompt: prompt,
          images: [base64Image],
          stream: false,
          options: {
            temperature: temperature,
            num_predict: 500 // Limit response length
          }
        },
        {
          timeout: this.timeout,
          headers: {
            'Content-Type': 'application/json'
          }
        }
      );

      return response.data.response;
    } catch (error) {
      if (error.code === 'ECONNREFUSED') {
        throw new Error('Ollama service is not running. Please start Ollama.');
      }
      throw error;
    }
  }

  /**
   * Parse JSON from Ollama response
   * Handles cases where response includes extra text
   * 
   * @param {string} text - Response text
   * @returns {Object} Parsed JSON
   */
  parseJSON(text) {
    try {
      // Try direct parse first
      return JSON.parse(text);
    } catch (e) {
      // Extract JSON from text
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      throw new Error('No valid JSON found in response');
    }
  }

  /**
   * Aggregate results from multiple images
   * Uses STRICT logic - if ANY image is rejected, reject all
   * 
   * @param {Array<Object>} results - Array of individual results
   * @param {Object} metadata - Additional metadata
   * @returns {Object} Aggregated result
   */
  aggregateResults(results, metadata) {
    // STRICT MODE: If ANY image is rejected, reject all
    const rejectedResults = results.filter(r => r.status === 'rejected');
    
    if (rejectedResults.length > 0) {
      const firstRejection = rejectedResults[0];
      return {
        success: false,
        status: 'rejected',
        type: 'not_well',
        confidence: firstRejection.confidence,
        reason: firstRejection.reason,
        detected_object: firstRejection.detected_object,
        images_analyzed: results.length,
        rejected_count: rejectedResults.length,
        timestamp: new Date().toISOString()
      };
    }

    // All images approved - aggregate measurements
    const approvedResults = results.filter(r => r.status === 'approved');
    
    if (approvedResults.length === 0) {
      return this.createRejectionResponse('NO_VALID_IMAGES', 
        'No valid well images found');
    }

    // Calculate average measurements
    const depths = approvedResults
      .map(r => r.estimated_depth_meters)
      .filter(d => d !== null && d > 0);
    
    const avgDepth = depths.length > 0 
      ? depths.reduce((a, b) => a + b, 0) / depths.length 
      : null;

    // Determine water level (most common)
    const waterLevels = approvedResults
      .map(r => r.water_level)
      .filter(w => w && w !== 'unknown');
    
    const waterLevel = waterLevels.length > 0 
      ? this.getMostCommon(waterLevels) 
      : 'unknown';

    // Calculate overall confidence
    const confidences = approvedResults.map(r => r.confidence);
    const avgConfidence = confidences.reduce((a, b) => a + b, 0) / confidences.length;

    return {
      success: true,
      status: 'approved',
      type: 'well',
      confidence: Math.round(avgConfidence),
      estimated_depth_meters: avgDepth ? Math.round(avgDepth * 10) / 10 : null,
      water_level: waterLevel,
      images_analyzed: results.length,
      approved_count: approvedResults.length,
      remarks: `Well verified with ${avgConfidence.toFixed(1)}% confidence`,
      metadata: {
        geolocation: metadata.geolocation || null,
        analysis_timestamp: new Date().toISOString(),
        model_used: this.model,
        strict_mode: this.strictMode
      }
    };
  }

  /**
   * Create standardized rejection response
   * @param {string} code - Rejection code
   * @param {string} reason - Human-readable reason
   * @returns {Object} Rejection response
   */
  createRejectionResponse(code, reason) {
    return {
      success: false,
      status: 'rejected',
      type: 'not_well',
      confidence: 100,
      reason: reason,
      detected_object: code.toLowerCase(),
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Get most common element in array
   * @param {Array} arr - Array of elements
   * @returns {*} Most common element
   */
  getMostCommon(arr) {
    const counts = {};
    arr.forEach(item => {
      counts[item] = (counts[item] || 0) + 1;
    });
    return Object.keys(counts).reduce((a, b) => 
      counts[a] > counts[b] ? a : b
    );
  }

  /**
   * Get service health status
   * @returns {Promise<Object>} Health status
   */
  async getHealthStatus() {
    try {
      const available = await this.isAvailable();
      
      if (!available) {
        return {
          status: 'unhealthy',
          service: 'ollama',
          url: this.ollamaUrl,
          model: this.model,
          error: 'Service not available'
        };
      }

      return {
        status: 'healthy',
        service: 'ollama',
        url: this.ollamaUrl,
        model: this.model,
        strict_mode: this.strictMode,
        min_confidence: this.minConfidence
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        service: 'ollama',
        error: error.message
      };
    }
  }
}

module.exports = new OllamaAIService();
