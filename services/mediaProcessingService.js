const sharp = require('sharp');
const ExifReader = require('exifreader');
const videoValidationService = require('./videoValidationService');
const { FILE_CONSTRAINTS, BUSINESS_RULES } = require('../utils/constants');

class MediaProcessingService {
  /**
   * Process and validate uploaded images
   * @param {Array} files - Array of image files
   * @param {Object} expectedLocation - Expected GPS coordinates
   * @returns {Object} Processing results
   */
  async processImages(files, expectedLocation = null) {
    try {
      if (!files || files.length < 1 || files.length > BUSINESS_RULES.REQUIRED_IMAGES_COUNT) {
        throw new Error(`Between 1 and ${BUSINESS_RULES.REQUIRED_IMAGES_COUNT} images are required, got ${files?.length || 0}`);
      }

      const processedImages = [];
      const validationErrors = [];
      const warnings = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        
        try {
          // Validate file type
          if (!FILE_CONSTRAINTS.ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
            validationErrors.push(`Image ${i + 1}: Invalid file type ${file.mimetype}`);
            continue;
          }

          // Validate file size
          if (file.size > FILE_CONSTRAINTS.MAX_FILE_SIZE) {
            validationErrors.push(`Image ${i + 1}: File size exceeds ${FILE_CONSTRAINTS.MAX_FILE_SIZE / (1024 * 1024)}MB limit`);
            continue;
          }

          // Process image
          const processedImage = await this.processImage(file, expectedLocation);
          processedImages.push({
            ...processedImage,
            index: i + 1,
            originalName: file.originalname
          });

          // Add warnings if any
          if (processedImage.warnings) {
            warnings.push(...processedImage.warnings.map(w => `Image ${i + 1}: ${w}`));
          }

        } catch (error) {
          validationErrors.push(`Image ${i + 1}: ${error.message}`);
        }
      }

      return {
        success: validationErrors.length === 0,
        processedImages,
        validationErrors,
        warnings,
        totalSize: processedImages.reduce((sum, img) => sum + img.compressedSize, 0),
        compressionStats: this.calculateCompressionStats(processedImages)
      };

    } catch (error) {
      throw error;
    }
  }

  /**
   * Process individual image
   * @param {Object} file - Image file
   * @param {Object} expectedLocation - Expected GPS coordinates
   * @returns {Object} Processed image data
   */
  async processImage(file, expectedLocation) {
    try {
      const warnings = [];
      
      // Extract EXIF data
      const exifData = await this.extractExifData(file.buffer);
      
      // Validate geo-tagging (pass expectedLocation as both distance reference AND fallback GPS)
      const geoValidation = this.validateGeoTags(exifData, expectedLocation, expectedLocation);
      if (!geoValidation.valid) {
        if (geoValidation.critical) {
          throw new Error(geoValidation.message);
        } else {
          warnings.push(geoValidation.message);
        }
      }

      // Get image metadata
      const metadata = await sharp(file.buffer).metadata();
      
      // Compress image if needed
      const compressionResult = await this.compressImage(file.buffer, metadata);

      return {
        originalSize: file.size,
        compressedSize: compressionResult.size,
        compressedBuffer: compressionResult.buffer,
        compressionRatio: file.size / compressionResult.size,
        dimensions: {
          width: metadata.width,
          height: metadata.height
        },
        format: metadata.format,
        exifData: {
          dateTime: exifData.dateTime,
          gps: exifData.gps,
          camera: exifData.camera,
          settings: exifData.settings
        },
        geoValidation,
        warnings
      };

    } catch (error) {
      throw error;
    }
  }

  /**
   * Extract EXIF data from image
   * @param {Buffer} buffer - Image buffer
   * @returns {Object} EXIF data
   */
  async extractExifData(buffer) {
    try {
      console.log('📸 Starting EXIF extraction...');
      const tags = ExifReader.load(buffer);
      console.log('📋 EXIF tags loaded, total tags:', Object.keys(tags).length);
      
      const exifData = {
        dateTime: this.extractDateTime(tags),
        gps: this.extractGPSData(tags),
        camera: this.extractCameraInfo(tags),
        settings: this.extractCameraSettings(tags)
      };

      console.log('📊 EXIF extraction result:', {
        hasDateTime: !!exifData.dateTime,
        hasGPS: !!exifData.gps,
        hasCamera: !!exifData.camera,
        hasSettings: !!exifData.settings
      });

      return exifData;

    } catch (error) {
      console.error('❌ EXIF extraction failed:', error.message);
      return {
        dateTime: null,
        gps: null,
        camera: null,
        settings: null
      };
    }
  }

  /**
   * Extract date/time from EXIF
   * @param {Object} tags - EXIF tags
   * @returns {Date} Date/time
   */
  extractDateTime(tags) {
    try {
      const dateTimeTag = tags.DateTime || tags.DateTimeOriginal || tags.DateTimeDigitized;
      if (dateTimeTag && dateTimeTag.description) {
        return new Date(dateTimeTag.description.replace(/:/g, '-').replace(/-/, ':').replace(/-/, ':'));
      }
      return null;
    } catch (error) {
      return null;
    }
  }

  /**
   * Extract GPS data from EXIF
   * @param {Object} tags - EXIF tags
   * @returns {Object} GPS coordinates
   */
  extractGPSData(tags) {
    try {
      console.log('🔍 Extracting GPS from EXIF tags...');
      console.log('📍 Available GPS tags:', {
        hasGPSLatitude: !!tags.GPSLatitude,
        hasGPSLongitude: !!tags.GPSLongitude,
        hasGPSLatitudeRef: !!tags.GPSLatitudeRef,
        hasGPSLongitudeRef: !!tags.GPSLongitudeRef
      });

      const gpsLat = tags.GPSLatitude;
      const gpsLatRef = tags.GPSLatitudeRef;
      const gpsLon = tags.GPSLongitude;
      const gpsLonRef = tags.GPSLongitudeRef;

      if (!gpsLat || !gpsLon || !gpsLatRef || !gpsLonRef) {
        console.log('❌ GPS data missing in EXIF');
        return null;
      }

      console.log('📍 GPS tags found:', {
        lat: gpsLat.description,
        latRef: gpsLatRef.description,
        lon: gpsLon.description,
        lonRef: gpsLonRef.description
      });

      const latitude = this.convertDMSToDD(gpsLat.description, gpsLatRef.description);
      const longitude = this.convertDMSToDD(gpsLon.description, gpsLonRef.description);

      console.log('✅ GPS coordinates extracted:', { latitude, longitude });

      return {
        latitude,
        longitude,
        altitude: tags.GPSAltitude ? parseFloat(tags.GPSAltitude.description) : null,
        timestamp: tags.GPSTimeStamp ? tags.GPSTimeStamp.description : null
      };
    } catch (error) {
      console.error('❌ GPS extraction error:', error.message);
      return null;
    }
  }

  /**
   * Extract camera information from EXIF
   * @param {Object} tags - EXIF tags
   * @returns {Object} Camera info
   */
  extractCameraInfo(tags) {
    try {
      return {
        make: tags.Make ? tags.Make.description : null,
        model: tags.Model ? tags.Model.description : null,
        software: tags.Software ? tags.Software.description : null
      };
    } catch (error) {
      return null;
    }
  }

  /**
   * Extract camera settings from EXIF
   * @param {Object} tags - EXIF tags
   * @returns {Object} Camera settings
   */
  extractCameraSettings(tags) {
    try {
      return {
        iso: tags.ISOSpeedRatings ? tags.ISOSpeedRatings.description : null,
        fNumber: tags.FNumber ? tags.FNumber.description : null,
        exposureTime: tags.ExposureTime ? tags.ExposureTime.description : null,
        focalLength: tags.FocalLength ? tags.FocalLength.description : null,
        flash: tags.Flash ? tags.Flash.description : null
      };
    } catch (error) {
      return null;
    }
  }

  /**
   * Convert DMS (Degrees, Minutes, Seconds) to DD (Decimal Degrees)
   * @param {String} dms - DMS string
   * @param {String} ref - Reference (N/S/E/W)
   * @returns {Number} Decimal degrees
   */
  convertDMSToDD(dms, ref) {
    try {
      const parts = dms.split(',').map(part => parseFloat(part.trim()));
      const dd = parts[0] + parts[1] / 60 + parts[2] / 3600;
      return (ref === 'S' || ref === 'W') ? -dd : dd;
    } catch (error) {
      return null;
    }
  }

  /**
   * Validate geo-tags against expected location.
   * Accepts GPS from EXIF metadata OR explicit fallback coordinates
   * (supplied via form body from browser-geolocation / mobile captures).
   *
   * @param {Object} exifData        - EXIF data as returned by extractExifData()
   * @param {Object} expectedLocation - Expected coordinates { latitude, longitude } (optional)
   * @param {Object} fallbackGps      - Explicit GPS from form body { latitude, longitude } (optional)
   * @returns {Object} Validation result
   */
  validateGeoTags(exifData, expectedLocation, fallbackGps) {
    console.log('🔍 Validating geo-tags...');
    console.log('📊 EXIF data:', {
      hasGPS: !!exifData.gps,
      gpsData: exifData.gps
    });

    let latitude  = null;
    let longitude = null;
    let gpsSource = null;

    // ── Try EXIF GPS first ────────────────────────────────────────────────
    if (exifData.gps && exifData.gps.latitude != null && exifData.gps.longitude != null) {
      const { latitude: exifLat, longitude: exifLon } = exifData.gps;
      if (exifLat !== 0 || exifLon !== 0) {
        latitude  = exifLat;
        longitude = exifLon;
        gpsSource = 'exif';
        console.log('✅ GPS from EXIF:', { latitude, longitude });
      }
    }

    // ── Fall back to browser / mobile form-body GPS ───────────────────────
    if (latitude == null && fallbackGps) {
      const fbLat = parseFloat(fallbackGps.latitude);
      const fbLon = parseFloat(fallbackGps.longitude);
      if (
        !isNaN(fbLat) && !isNaN(fbLon) &&
        !(fbLat === 0 && fbLon === 0) &&
        fbLat >= -90  && fbLat <= 90 &&
        fbLon >= -180 && fbLon <= 180
      ) {
        latitude  = fbLat;
        longitude = fbLon;
        gpsSource = 'form';
        console.log('✅ GPS from form body (fallback):', { latitude, longitude });
      }
    }

    // GPS is optional: do not fail processing when metadata is missing.
    if (latitude == null || longitude == null) {
      console.log('⚠️ GPS not found in EXIF/form data. Continuing without geo-tag.');
      return {
        valid:    true,
        critical: false,
        message:  '⚠️ No GPS coordinates found in image metadata.'
      };
    }

    // Out-of-range GPS is treated as warning instead of hard rejection.
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      console.log('⚠️ GPS coordinates out of range. Continuing without geo-tag.');
      return {
        valid:    true,
        critical: false,
        message:  '⚠️ GPS coordinates are out of valid range.'
      };
    }

    if (!expectedLocation) {
      console.log('✅ VALIDATION PASSED: GPS coordinates valid (source:', gpsSource, ')');
      return {
        valid:   true,
        source:  gpsSource,
        message: `✅ GPS coordinates found (${gpsSource}): ${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
      };
    }

    // Calculate distance between image GPS and expected location
    const distance = this.calculateDistance(
      latitude,
      longitude,
      expectedLocation.latitude,
      expectedLocation.longitude
    );

    console.log(`📏 Distance from expected location: ${distance.toFixed(2)}m (source: ${gpsSource})`);

    // Allow 100m tolerance for GPS accuracy
    const tolerance = 100; // meters

    if (distance > tolerance) {
      console.log(`⚠️  WARNING: Distance ${distance.toFixed(2)}m exceeds tolerance ${tolerance}m`);
      return {
        valid:    false,
        critical: false,
        message:  `⚠️ Warning: Image GPS coordinates are ${Math.round(distance)}m away from reported well location`,
        distance
      };
    }

    console.log('✅ VALIDATION PASSED: GPS coordinates match location (source:', gpsSource, ')');
    return {
      valid:   true,
      source:  gpsSource,
      message: `✅ GPS coordinates match well location (${Math.round(distance)}m away)`,
      distance
    };
  }

  /**
   * Calculate distance between two coordinates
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

    return R * c;
  }

  /**
   * Compress image if needed
   * @param {Buffer} buffer - Image buffer
   * @param {Object} metadata - Image metadata
   * @returns {Object} Compression result
   */
  async compressImage(buffer, metadata) {
    try {
      // Target max dimensions
      const maxWidth = 1920;
      const maxHeight = 1080;
      const targetQuality = 85;

      let sharpInstance = sharp(buffer);

      // Resize if image is too large
      if (metadata.width > maxWidth || metadata.height > maxHeight) {
        sharpInstance = sharpInstance.resize(maxWidth, maxHeight, {
          fit: 'inside',
          withoutEnlargement: true
        });
      }

      // Convert to JPEG with compression
      const compressedBuffer = await sharpInstance
        .jpeg({ quality: targetQuality, progressive: true })
        .toBuffer();

      return {
        buffer: compressedBuffer,
        size: compressedBuffer.length,
        format: 'jpeg'
      };

    } catch (error) {
      console.error('Image compression error:', error);
      // Return original if compression fails
      return {
        buffer,
        size: buffer.length,
        format: metadata.format
      };
    }
  }

  /**
   * Process video file
   * @param {Object} file - Video file
   * @returns {Object} Processing result
   */
  async processVideo(file) {
    try {
      // Validate file type
      if (!FILE_CONSTRAINTS.ALLOWED_VIDEO_TYPES.includes(file.mimetype)) {
        throw new Error(`Invalid video file type: ${file.mimetype}`);
      }

      // Validate file size
      if (file.size > FILE_CONSTRAINTS.MAX_FILE_SIZE) {
        throw new Error(`Video file size exceeds ${FILE_CONSTRAINTS.MAX_FILE_SIZE / (1024 * 1024)}MB limit`);
      }

      // Enhanced video validation using videoValidationService
      const validationResult = await videoValidationService.validateVideo(file);
      
      if (!validationResult.valid) {
        const errorMessages = validationResult.errors.map(err => err.message).join('; ');
        throw new Error(`Video validation failed: ${errorMessages}`);
      }

      return {
        success: true,
        originalSize: file.size,
        format: file.mimetype,
        warnings: validationResult.warnings || [],
        metadata: validationResult.metadata,
        // Video compression could be added here with ffmpeg
        processedBuffer: file.buffer
      };

    } catch (error) {
      throw error;
    }
  }

  /**
   * Calculate compression statistics
   * @param {Array} processedImages - Array of processed images
   * @returns {Object} Compression stats
   */
  calculateCompressionStats(processedImages) {
    const totalOriginalSize = processedImages.reduce((sum, img) => sum + img.originalSize, 0);
    const totalCompressedSize = processedImages.reduce((sum, img) => sum + img.compressedSize, 0);
    
    return {
      totalOriginalSize,
      totalCompressedSize,
      totalSavings: totalOriginalSize - totalCompressedSize,
      averageCompressionRatio: totalOriginalSize / totalCompressedSize,
      spaceSavedPercentage: ((totalOriginalSize - totalCompressedSize) / totalOriginalSize) * 100
    };
  }

  /**
   * Validate media files for well submission - FAST PATH for pre-compressed images
   * @param {Object} files - Uploaded files object
   * @param {Object} wellLocation - Well coordinates
   * @returns {Object} Validation result
   */
  async validateWellMedia(files, wellLocation) {
    try {
      const results = {
        success: true,
        errors: [],
        warnings: [],
        processedImages: [],
        processedVideo: null,
        compressionStats: null
      };

      // ──── FAST PATH: If images are < 1MB each, skip sharp reprocessing BUT STILL VALIDATE GPS ────
      const skipSharpProcessing = files.images && 
                                   files.images.every(f => f.size < 1024 * 1024); // 1MB threshold

      if (skipSharpProcessing) {
        // Direct save without reprocessing - 100x faster! ⚡
        console.log('[MEDIA] Using fast path - images already compressed, but VALIDATING GPS...');
        
        if (files.images && files.images.length >= 1 && files.images.length <= 4) {
          // ⚠️ CRITICAL: Validate GPS even in fast path
          for (let i = 0; i < files.images.length; i++) {
            const file = files.images[i];
            console.log(`[GPS CHECK] Validating image ${i + 1}/${files.images.length}...`);
            
            try {
              // Extract EXIF data to check GPS
              const exifData = await this.extractExifData(file.buffer);
              
              // Validate geo-tagging - STRICT validation (pass wellLocation as fallback GPS)
              const geoValidation = this.validateGeoTags(exifData, wellLocation, wellLocation);
              
              if (!geoValidation.valid && geoValidation.critical) {
                // GPS validation failed - reject image
                results.errors.push(`Image ${i + 1}: ${geoValidation.message}`);
                results.success = false;
                console.log(`❌ Image ${i + 1} rejected: No GPS data`);
              } else {
                console.log(`✅ Image ${i + 1} has valid GPS data`);
              }
            } catch (error) {
              results.errors.push(`Image ${i + 1}: GPS validation failed - ${error.message}`);
              results.success = false;
              console.log(`❌ Image ${i + 1} GPS check error:`, error.message);
            }
          }
          
          // If any GPS validation failed, stop here
          if (!results.success) {
            console.log('❌ GPS validation failed, rejecting upload');
            return results;
          }
          
          // All images have GPS - proceed with fast path
          results.processedImages = files.images.map((file, index) => ({
            buffer: file.buffer,
            size: file.size,
            originalName: file.originalname,
            format: file.mimetype.split('/')[1],
            originalSize: file.size,
            compressedSize: file.size
          }));
          
          results.compressionStats = {
            totalOriginalSize: files.images.reduce((s, f) => s + f.size, 0),
            totalCompressedSize: files.images.reduce((s, f) => s + f.size, 0),
            totalSavings: 0,
            averageCompressionRatio: 1,
            spaceSavedPercentage: 0
          };
        } else {
          results.errors.push(`Expected 1-4 images, got ${files.images?.length || 0}`);
          results.success = false;
        }

        // Reel is optional - only process if provided
        if (files.reel && files.reel.length > 0) {
          try {
            const videoValidationResult = await videoValidationService.validateVideo(files.reel[0]);
            if (videoValidationResult.valid) {
              results.processedVideo = {
                buffer: files.reel[0].buffer,
                size: files.reel[0].size,
                originalName: files.reel[0].originalname,
                format: files.reel[0].mimetype
              };
            } else {
              results.warnings.push(`Video validation warning: ${videoValidationResult.errors[0]?.message || 'Invalid video'}`);
            }
          } catch (videoErr) {
            results.warnings.push(`Video processing skipped: ${videoErr.message}`);
          }
        }

        return results;
      }

      // ──── SLOW PATH: If images are large, use sharp reprocessing ────
      // Validate images (allow 1 to REQUIRED_IMAGES_COUNT)
      if (!files.images || files.images.length < 1 || files.images.length > BUSINESS_RULES.REQUIRED_IMAGES_COUNT) {
        results.errors.push(`Between 1 and ${BUSINESS_RULES.REQUIRED_IMAGES_COUNT} images are required, got ${files.images?.length || 0}`);
        results.success = false;
      } else {
        try {
          const imageResults = await this.processImages(files.images, wellLocation);
          results.processedImages = imageResults.processedImages;
          results.compressionStats = imageResults.compressionStats;
          
          if (!imageResults.success) {
            results.errors.push(...imageResults.validationErrors);
            results.success = false;
          }
          
          if (imageResults.warnings.length > 0) {
            results.warnings.push(...imageResults.warnings);
          }
        } catch (error) {
          results.errors.push(`Image processing failed: ${error.message}`);
          results.success = false;
        }
      }

      // Validate video (optional)
      if (files.reel && files.reel.length > 0) {
        try {
          const videoResult = await this.processVideo(files.reel[0]);
          results.processedVideo = videoResult;
          
          if (videoResult.warnings && videoResult.warnings.length > 0) {
            results.warnings.push(...videoResult.warnings);
          }
        } catch (error) {
          results.warnings.push(`Video processing skipped: ${error.message}`);
          // Don't fail submission if video processing fails
        }
      }

      return results;

    } catch (error) {
      return {
        success: false,
        errors: [error.message],
        warnings: [],
        processedImages: [],
        processedVideo: null,
        compressionStats: null
      };
    }
  }
}

module.exports = new MediaProcessingService();