const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

/**
 * WELL ANALYZER SERVICE - Python-based Computer Vision Analysis
 * 
 * This service uses the well_analyzer.py script for:
 * 1. Verify if uploaded image is actually a WELL (not cup/bowl/etc)
 * 2. Estimate well depth using multi-cue analysis
 * 3. Estimate water level using color/texture detection
 * 
 * Advantages over Ollama:
 * - Faster processing (no LLM overhead)
 * - More accurate depth/water level estimation
 * - Better rejection of fake objects (cups, bowls)
 * - Deterministic results
 */
class WellAnalyzerService {
  constructor() {
    this.pythonPath = this.resolvePythonPath();
    this.scriptPath = path.join(__dirname, '..', 'well_analyzer.py');

    // Analyzer timeout must be larger than model timeout * retries inside well_analyzer.py,
    // otherwise Node kills Python before the model flow can finish.
    const nvidiaTimeoutSec = parseInt(process.env.NVIDIA_TIMEOUT_SEC || '60', 10);
    const nvidiaRetries = parseInt(process.env.NVIDIA_RETRY_COUNT || '3', 10);
    const estimatedModelRuntimeMs = Math.max(1, nvidiaTimeoutSec) * Math.max(1, nvidiaRetries) * 1000;
    const recommendedTimeoutMs = estimatedModelRuntimeMs + 30000; // add buffer for image I/O + processing

    this.timeout = parseInt(
      process.env.WELL_ANALYZER_TIMEOUT_MS || String(recommendedTimeoutMs),
      10
    );
  }

  /**
   * Resolve Python executable in this order:
   * 1) PYTHON_PATH env override
   * 2) Local virtualenvs in project root
   * 3) System python from PATH
   */
  resolvePythonPath() {
    if (process.env.PYTHON_PATH) {
      return process.env.PYTHON_PATH;
    }

    const root = path.join(__dirname, '..');
    const candidates = process.platform === 'win32'
      ? [
          path.join(root, '.venv-1', 'Scripts', 'python.exe'),
          path.join(root, '.venv', 'Scripts', 'python.exe'),
          path.join(root, 'venv', 'Scripts', 'python.exe')
        ]
      : [
          path.join(root, '.venv-1', 'bin', 'python'),
          path.join(root, '.venv', 'bin', 'python'),
          path.join(root, 'venv', 'bin', 'python')
        ];

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }

    return 'python';
  }

  /**
   * Check if Python and required dependencies are available
   * @returns {Promise<boolean>}
   */
  async isAvailable() {
    return new Promise((resolve) => {
      const proc = spawn(this.pythonPath, ['--version']);
      
      proc.on('error', () => {
        console.error('❌ Python not found. Please install Python 3.x');
        resolve(false);
      });
      
      proc.on('close', (code) => {
        resolve(code === 0);
      });
    });
  }

  /**
   * MAIN VERIFICATION FUNCTION
   * Analyze well images using Python CV script
   * 
   * @param {Array<string>} imagePaths - Array of image file paths
   * @param {Object} metadata - Additional metadata (geolocation, etc.)
   * @returns {Promise<Object>} Verification result
   */
  async verifyWellImages(imagePaths, metadata = {}) {
    try {
      console.log(`🐍 WellAnalyzer: Starting Python CV analysis for ${imagePaths.length} image(s)`);

      if (!imagePaths || imagePaths.length === 0) {
        return this.createRejectionResponse('NO_IMAGES', 'No images provided for analysis');
      }

      // Check service availability
      const available = await this.isAvailable();
      if (!available) {
        console.warn('⚠️ Python unavailable - cannot run well analyzer');
        return this.createRejectionResponse('SERVICE_UNAVAILABLE', 
          'Well analysis service is temporarily unavailable');
      }

      // Run Python script
      const result = await this.runPythonScript(imagePaths);

      // Handle errors from Python script
      if (result.error) {
        console.log(`❌ Python script error: ${result.error}`);
        
        // Check if it's a "no well detected" error
        if (result.error === 'no_well_detected') {
          return {
            success: false,
            status: 'rejected',
            type: 'not_well',
            confidence: 100,
            reason: result.message || 'The uploaded image does not appear to show a well',
            detected_object: 'not_well',
            images_analyzed: imagePaths.length,
            timestamp: new Date().toISOString()
          };
        }
        
        return this.createRejectionResponse('ANALYSIS_ERROR', result.message || result.error);
      }

      // Success - format the response
      console.log(`✅ Python analysis complete: depth=${result.depth}m, water_level=${result.water_level}m`);
      
      return {
        success: true,
        status: 'approved',
        type: 'well',
        confidence: Math.round(result.overall_accuracy || 85),
        estimated_depth_meters: result.depth,
        depth_range: result.depth_range ? {
          min: result.depth_range[0],
          max: result.depth_range[1]
        } : null,
        water_level: this.categorizeWaterLevel(result.water_level, result.depth),
        water_level_meters: result.water_level,
        water_level_range: result.water_level_range ? {
          min: result.water_level_range[0],
          max: result.water_level_range[1]
        } : null,
        confidence_depth: Math.round(result.confidence_depth || 80),
        confidence_water: Math.round(result.confidence_water_level || 70),
        images_analyzed: result.images_analysed || imagePaths.length,
        approved_count: result.images_analysed || imagePaths.length,
        remarks: result.accuracy_note || 'Well verified using computer vision analysis',
        well_type: result.well_type || 'unknown',
        metadata: {
          geolocation: metadata.geolocation || null,
          analysis_timestamp: new Date().toISOString(),
          model_used: result.decision_source === 'nvidia'
            ? (result.decision_model || 'nvidia-vision-model')
            : 'python-cv-analyzer',
          estimator_version: result.estimator_version || 'v3.0',
          per_image_details: result.per_image || []
        }
      };

    } catch (error) {
      console.error('❌ Well analyzer failed:', error);
      return this.createRejectionResponse('ANALYSIS_ERROR', error.message);
    }
  }

  /**
   * Run the Python well_analyzer.py script
   * @param {Array<string>} imagePaths - Array of image file paths
   * @returns {Promise<Object>} Parsed JSON result from Python
   */
  runPythonScript(imagePaths) {
    return new Promise((resolve, reject) => {
      const args = [this.scriptPath, ...imagePaths];
      const proc = spawn(this.pythonPath, args);

      let stdout = '';
      let stderr = '';

      proc.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      proc.stderr.on('data', (data) => {
        stderr += data.toString();
        // Log Python script output for debugging
        console.log(`[Python] ${data.toString().trim()}`);
      });

      // Set timeout
      const timer = setTimeout(() => {
        proc.kill();
        reject(new Error('Python script timeout'));
      }, this.timeout);

      proc.on('error', (error) => {
        clearTimeout(timer);
        reject(new Error(`Failed to start Python: ${error.message}`));
      });

      proc.on('close', (code) => {
        clearTimeout(timer);

        if (code !== 0) {
          reject(new Error(`Python script exited with code ${code}: ${stderr}`));
          return;
        }

        try {
          const result = JSON.parse(stdout);
          resolve(result);
        } catch (error) {
          reject(new Error(`Failed to parse Python output: ${error.message}\nOutput: ${stdout}`));
        }
      });
    });
  }

  /**
   * Categorize water level as low/medium/high
   * @param {number} waterLevelMeters - Water level in meters
   * @param {number} depthMeters - Total depth in meters
   * @returns {string} Category: low, medium, high, or unknown
   */
  categorizeWaterLevel(waterLevelMeters, depthMeters) {
    if (!waterLevelMeters || waterLevelMeters <= 0) {
      return 'low';
    }
    
    if (!depthMeters || depthMeters <= 0) {
      return 'unknown';
    }

    const percentage = (waterLevelMeters / depthMeters) * 100;

    if (percentage < 30) return 'low';
    if (percentage < 70) return 'medium';
    return 'high';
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
   * Get service health status
   * @returns {Promise<Object>} Health status
   */
  async getHealthStatus() {
    try {
      const available = await this.isAvailable();
      
      if (!available) {
        return {
          status: 'unhealthy',
          service: 'well-analyzer-python',
          python_path: this.pythonPath,
          script_path: this.scriptPath,
          error: 'Python not available'
        };
      }

      return {
        status: 'healthy',
        service: 'well-analyzer-python',
        python_path: this.pythonPath,
        script_path: this.scriptPath,
        timeout_ms: this.timeout
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        service: 'well-analyzer-python',
        error: error.message
      };
    }
  }
}

module.exports = new WellAnalyzerService();
