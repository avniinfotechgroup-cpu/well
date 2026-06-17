/**
 * Video Validation Service
 * Validates video files for duration, format, and quality
 */

const path = require('path');
const fs = require('fs').promises;
const { getVideoDurationInSeconds } = require('get-video-duration');
const logger = require('../utils/logger');

class VideoValidationService {
  constructor() {
    this.MAX_DURATION_SECONDS = 30;
    this.MAX_FILE_SIZE_MB = 50;
    this.ALLOWED_FORMATS = ['mp4', 'mov', 'avi', 'webm'];
    this.MIN_RESOLUTION = { width: 640, height: 480 };
  }

  /**
   * Get video metadata using get-video-duration
   * @param {String} filePath - Path to video file
   * @returns {Object} Video metadata
   */
  async getVideoMetadata(filePath) {
    try {
      const stats = await fs.stat(filePath);
      const ext = path.extname(filePath).toLowerCase().replace('.', '');

      // Extract actual duration using get-video-duration
      let duration = null;
      try {
        duration = await getVideoDurationInSeconds(filePath);
        logger.info('Video duration extracted successfully', { 
          filePath: path.basename(filePath), 
          duration 
        });
      } catch (durationError) {
        logger.warn('Failed to extract video duration', {
          filePath: path.basename(filePath),
          error: durationError.message
        });
        // Fall back to estimation
        duration = this.estimateDuration(stats.size, ext);
        logger.warn('Using estimated duration (less accurate)', { duration });
      }

      const metadata = {
        size: stats.size,
        sizeInMB: (stats.size / (1024 * 1024)).toFixed(2),
        format: ext,
        path: filePath,
        duration: duration,
        durationFormatted: duration ? `${Math.floor(duration)}s` : 'unknown'
      };

      logger.info('Video metadata extracted', metadata);
      
      return metadata;

    } catch (error) {
      logger.error('Failed to get video metadata', { filePath, error: error.message });
      throw new Error(`Failed to read video file: ${error.message}`);
    }
  }

  /**
   * Estimate video duration from file size (rough approximation)
   * This is NOT accurate - use ffmpeg in production
   * @param {Number} fileSizeBytes - File size in bytes
   * @param {String} format - Video format
   * @returns {Number} Estimated duration in seconds
   */
  estimateDuration(fileSizeBytes, format = 'mp4') {
    // Rough estimates based on common bitrates
    const bitrates = {
      'mp4': 2000000,  // 2 Mbps
      'mov': 2500000,  // 2.5 Mbps
      'avi': 3000000,  // 3 Mbps
      'webm': 1500000  // 1.5 Mbps
    };

    const bitrate = bitrates[format] || 2000000;
    const durationSeconds = (fileSizeBytes * 8) / bitrate;

    return Math.round(durationSeconds);
  }

  /**
   * Validate video file
   * @param {Object} file - Multer file object or file path
   * @returns {Object} Validation result
   */
  async validateVideo(file) {
    const errors = [];
    const warnings = [];

    try {
      // Handle both file path and multer file object
      const filePath = file.path || file;
      const fileSize = file.size || (await fs.stat(filePath)).size;
      const fileName = file.originalname || path.basename(filePath);
      const ext = path.extname(fileName).toLowerCase().replace('.', '');

      logger.info('Validating video file', { fileName, size: fileSize });

      // 1. Check file format
      if (!this.ALLOWED_FORMATS.includes(ext)) {
        errors.push({
          field: 'format',
          message: `Invalid video format. Allowed: ${this.ALLOWED_FORMATS.join(', ')}`,
          value: ext
        });
      }

      // 2. Check file size
      const fileSizeMB = fileSize / (1024 * 1024);
      if (fileSizeMB > this.MAX_FILE_SIZE_MB) {
        errors.push({
          field: 'size',
          message: `Video file too large. Maximum: ${this.MAX_FILE_SIZE_MB}MB`,
          value: `${fileSizeMB.toFixed(2)}MB`
        });
      }

      // 3. Check if file exists and is readable
      try {
        await fs.access(filePath, fs.constants.R_OK);
      } catch (err) {
        errors.push({
          field: 'file',
          message: 'Video file not accessible or corrupted',
          value: filePath
        });
        
        return {
          valid: false,
          errors,
          warnings,
          metadata: null
        };
      }

      // 4. Get metadata with actual duration
      const metadata = await this.getVideoMetadata(filePath);

      // 5. Validate duration
      if (metadata.duration) {
        // Use actual extracted duration
        if (metadata.duration > this.MAX_DURATION_SECONDS) {
          errors.push({
            field: 'duration',
            message: `Video too long. Maximum: ${this.MAX_DURATION_SECONDS} seconds`,
            value: `${metadata.duration.toFixed(1)}s`
          });
        }
      } else {
        // Duration extraction failed, use estimation with warning
        const estimatedDuration = this.estimateDuration(fileSize, ext);
        metadata.estimatedDuration = estimatedDuration;

        warnings.push(
          'Could not extract exact duration. Using estimation (less accurate).'
        );

        if (estimatedDuration > this.MAX_DURATION_SECONDS) {
          warnings.push(
            `Estimated duration (~${estimatedDuration}s) may exceed limit. Manual review recommended.`
          );
        }
      }

      // 6. Additional warnings
      if (fileSizeMB < 0.5) {
        warnings.push('Video file seems very small. Check quality.');
      }

      if (ext === 'avi') {
        warnings.push('AVI format may have compatibility issues. Consider MP4.');
      }

      const isValid = errors.length === 0;

      logger.info('Video validation complete', {
        fileName,
        valid: isValid,
        errorCount: errors.length,
        warningCount: warnings.length
      });

      return {
        valid: isValid,
        errors,
        warnings,
        metadata: {
          ...metadata,
          fileName,
          actualDuration: metadata.duration,
          maxDuration: this.MAX_DURATION_SECONDS
        }
      };

    } catch (error) {
      logger.error('Video validation error', { error: error.message });
      return {
        valid: false,
        errors: [{
          field: 'validation',
          message: `Validation failed: ${error.message}`,
          value: null
        }],
        warnings,
        metadata: null
      };
    }
  }

  /**
   * Validate multiple video files
   * @param {Array} files - Array of video files
   * @returns {Object} Batch validation results
   */
  async validateMultipleVideos(files) {
    const results = [];
    const validFiles = [];
    const invalidFiles = [];

    for (const file of files) {
      const result = await this.validateVideo(file);
      results.push({
        file: file.originalname || path.basename(file),
        ...result
      });

      if (result.valid) {
        validFiles.push(file);
      } else {
        invalidFiles.push({
          file,
          errors: result.errors
        });
      }
    }

    return {
      totalFiles: files.length,
      validCount: validFiles.length,
      invalidCount: invalidFiles.length,
      results,
      validFiles,
      invalidFiles,
      allValid: invalidFiles.length === 0
    };
  }

  /**
   * Extract video thumbnail (stub - needs ffmpeg in production)
   * @param {String} videoPath - Path to video
   * @param {String} outputPath - Path for thumbnail
   * @returns {String} Thumbnail path
   */
  async extractThumbnail(videoPath, outputPath) {
    logger.warn('Thumbnail extraction requires ffmpeg - not implemented');
    throw new Error('Thumbnail extraction requires ffmpeg installation');
  }
}

module.exports = new VideoValidationService();
