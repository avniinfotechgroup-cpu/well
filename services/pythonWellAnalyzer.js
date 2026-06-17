/**
 * Python Well Analyzer Service
 * Fast OpenCV-based well image analysis (alternative to slow Ollama)
 * Uses well_analyzer.py for computer vision-based depth/water level estimation
 */

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs').promises;

class PythonWellAnalyzer {
  constructor() {
    this.scriptPath = path.join(__dirname, '..', 'well_analyzer.py');
    // Windows pe 'python' use karo, Linux/Mac pe 'python3'
    this.pythonCommand = process.env.PYTHON_COMMAND || (process.platform === 'win32' ? 'python' : 'python3');
    this.timeout = parseInt(process.env.PYTHON_ANALYZER_TIMEOUT) || 30000; // 30s default
  }

  /**
   * Check if Python script and dependencies are available
   */
  async isAvailable() {
    try {
      // Check if script exists
      await fs.access(this.scriptPath);
      
      // Quick test run
      const result = await this.testPython();
      return result.success;
    } catch (error) {
      console.error('❌ Python analyzer not available:', error.message);
      return false;
    }
  }

  /**
   * Test Python environment
   */
  async testPython() {
    return new Promise((resolve) => {
      const pythonProc = spawn(this.pythonCommand, ['--version']);
      
      let output = '';
      pythonProc.stdout.on('data', (data) => output += data.toString());
      pythonProc.stderr.on('data', (data) => output += data.toString());
      
      pythonProc.on('close', (code) => {
        resolve({
          success: code === 0,
          version: output.trim()
        });
      });

      setTimeout(() => {
        pythonProc.kill();
        resolve({ success: false, error: 'timeout' });
      }, 5000);
    });
  }

  /**
   * Analyze well images using Python script
   * @param {Array<String>} imagePaths - Array of image file paths
   * @returns {Promise<Object>} Analysis results
   */
  async analyzeWellImages(imagePaths) {
    const startTime = Date.now();

    try {
      console.log(`🐍 Starting Python analysis for ${imagePaths.length} image(s)`);

      // Validate image paths
      for (const imgPath of imagePaths) {
        try {
          await fs.access(imgPath);
        } catch (error) {
          throw new Error(`Image not found: ${imgPath}`);
        }
      }

      // Call Python script
      const result = await this.executePythonScript(imagePaths);
      
      const processingTime = Date.now() - startTime;
      console.log(`✅ Python analysis completed in ${processingTime}ms`);

      // Transform Python output to match expected format
      return this.transformResults(result, processingTime);

    } catch (error) {
      console.error('❌ Python analysis failed:', error);
      throw error;
    }
  }

  /**
   * Execute Python script with image paths
   */
  async executePythonScript(imagePaths) {
    return new Promise((resolve, reject) => {
      const args = [this.scriptPath, ...imagePaths];
      const pythonProcess = spawn(this.pythonCommand, args);

      let stdout = '';
      let stderr = '';

      pythonProcess.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      pythonProcess.stderr.on('data', (data) => {
        stderr += data.toString();
        // Log Python script progress
        const lines = data.toString().split('\n');
        lines.forEach(line => {
          if (line.trim()) console.log(`  [Python] ${line.trim()}`);
        });
      });

      pythonProcess.on('close', (code) => {
        if (code !== 0) {
          reject(new Error(`Python script exited with code ${code}\nStderr: ${stderr}`));
          return;
        }

        try {
          const result = JSON.parse(stdout);
          resolve(result);
        } catch (error) {
          reject(new Error(`Failed to parse Python output: ${error.message}\nOutput: ${stdout}`));
        }
      });

      pythonProcess.on('error', (error) => {
        reject(new Error(`Failed to start Python process: ${error.message}`));
      });

      // Timeout handling
      const timeoutId = setTimeout(() => {
        pythonProcess.kill();
        reject(new Error(`Python script timeout after ${this.timeout}ms`));
      }, this.timeout);

      pythonProcess.on('close', () => clearTimeout(timeoutId));
    });
  }

  /**
   * Transform Python results to match application format
   */
  transformResults(pythonResult, processingTime) {
    // Handle error responses
    if (pythonResult.error) {
      return {
        success: false,
        error: pythonResult.error,
        message: pythonResult.message,
        depth: null,
        waterLevel: null,
        processingTime
      };
    }

    // Transform successful results
    return {
      success: true,
      
      // Primary measurements
      depth: pythonResult.depth,
      waterLevel: pythonResult.water_level,
      
      // Ranges
      depthRange: pythonResult.depth_range,
      waterLevelRange: pythonResult.water_level_range,
      
      // Confidence scores
      confidenceDepth: pythonResult.confidence_depth,
      confidenceWaterLevel: pythonResult.confidence_water_level,
      overallAccuracy: pythonResult.overall_accuracy,
      
      // Well classification
      wellType: pythonResult.well_type,
      
      // Metadata
      imagesAnalyzed: pythonResult.images_analysed,
      estimatorVersion: pythonResult.estimator_version,
      processingTime,
      
      // Per-image details
      perImageResults: pythonResult.per_image?.map(img => ({
        path: img.path,
        depth: img.depth_m,
        waterLevel: img.water_level_m,
        imageQuality: img.image_quality,
        confidenceDepth: img.confidence_depth,
        confidenceWaterLevel: img.confidence_wl,
        waterVisible: img.water_visible
      })) || [],
      
      // Notes
      accuracyNote: pythonResult.accuracy_note,
      
      // Method identifier
      analysisMethod: 'python_opencv',
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Get health status
   */
  async getHealthStatus() {
    const available = await this.isAvailable();
    const pythonTest = await this.testPython();
    
    return {
      available,
      pythonVersion: pythonTest.version,
      scriptPath: this.scriptPath,
      timeout: this.timeout,
      method: 'OpenCV Computer Vision'
    };
  }
}

module.exports = new PythonWellAnalyzer();
