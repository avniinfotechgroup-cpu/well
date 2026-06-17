const storageService = require('../services/storageService');
const mediaProcessingService = require('../services/mediaProcessingService');
const mediaValidationService = require('../services/mediaValidationService');
const duplicateImageService = require('../services/duplicateImageService');
const { successResponse, errorResponse } = require('../utils/response');
const { auth } = require('../middleware/auth');
const { requireStudent } = require('../middleware/rbac');
const path = require('path');
const fs = require('fs').promises;
const fsSync = require('fs');
const MediaFile = require('../models/MediaFile');
const Well = require('../models/Well');


class MediaController {
  constructor() {
    // Bind all methods so `this` is preserved when used as Express route handlers
    this.uploadMedia = this.uploadMedia.bind(this);
    this.uploadProcessedFiles = this.uploadProcessedFiles.bind(this);
    this.serveMedia = this.serveMedia.bind(this);
    this.getProviderInfo = this.getProviderInfo.bind(this);
    this.healthCheck = this.healthCheck.bind(this);
  }

  normalizeStoragePath(value) {
    if (!value) return '';
    let normalized = String(value).trim();

    try {
      if (/^https?:\/\//i.test(normalized)) {
        const parsed = new URL(normalized);
        normalized = parsed.pathname;
      }
    } catch (_error) {
      // Keep original value if URL parsing fails.
    }

    normalized = normalized.replace(/\\/g, '/');
    normalized = normalized.replace(/^\/+/, '');
    normalized = normalized.replace(/^uploads\//i, '');

    return normalized;
  }

  buildStoragePathCandidates(fileId) {
    const raw = decodeURIComponent(String(fileId || '').trim()).replace(/\\/g, '/').replace(/^\/+/, '');
    const normalized = this.normalizeStoragePath(raw);
    const fileName = path.basename(normalized || raw);

    const candidates = new Set();
    if (normalized) candidates.add(normalized);
    if (raw && raw !== normalized) candidates.add(raw);
    if (normalized && !normalized.startsWith('uploads/')) candidates.add(`uploads/${normalized}`);

    return {
      candidates: Array.from(candidates),
      fileName,
      normalized,
    };
  }

  async findMediaFileRecord(fileId) {
    const { candidates, fileName } = this.buildStoragePathCandidates(fileId);

    const or = [];
    candidates.forEach((candidate) => {
      or.push({ storagePath: candidate.replace(/^uploads\//, '') });
      or.push({ storagePath: candidate });
      or.push({ fileUrl: candidate });
      or.push({ fileUrl: `/${candidate}` });
    });
    if (fileName) {
      or.push({ fileName });
    }

    if (or.length === 0) return null;
    return MediaFile.findOne({ $or: or }).lean();
  }

  async canAccessViaWell(user, wellId) {
    if (!wellId) return false;

    const well = await Well.findById(wellId).select('studentId mentorId').lean();
    if (!well) return false;

    const userId = String(user._id);
    if (user.role === 'student') return String(well.studentId) === userId;
    if (user.role === 'mentor') return String(well.mentorId) === userId;
    return false;
  }

  async saveMediaMetadata(fileUrl, uploadContext) {
    const storagePath = this.normalizeStoragePath(fileUrl);
    if (!storagePath) return null;

    const fileName = path.basename(storagePath);
    const payload = {
      fileUrl,
      storagePath,
      fileName,
      originalName: uploadContext.originalName || '',
      mimeType: uploadContext.mimeType || '',
      size: Number(uploadContext.size || 0),
      ownerUserId: uploadContext.ownerUserId,
      uploaderRole: uploadContext.uploaderRole,
      wellId: uploadContext.wellId || null,
    };

    return MediaFile.findOneAndUpdate(
      { storagePath },
      { $set: payload },
      { new: true, upsert: true, runValidators: true }
    );
  }

  /**
   * Upload media files for well submission
   * POST /api/media/upload
   *
   * Implements strict 4-step sequential validation:
   *   STEP 1 → Media Type Validation
   *   STEP 2 → Well Identification (skipped here – done by analyzeImages endpoint)
   *   STEP 3 → Geo-Tag Validation  (EXIF GPS or browser/mobile form-body GPS)
   *   STEP 4 → Processing + storage
   */
  async uploadMedia(req, res) {
    try {
      const startTime = Date.now();
      const files = req.files;
      const { wellId, latitude, longitude } = req.body;

      if (!files || Object.keys(files).length === 0) {
        return res.status(400).json({
          status:  'rejected',
          reason:  'No files uploaded.',
          success: false,
        });
      }

      console.log(`[TIMER] uploadMedia: Request received with ${Object.keys(files).length} file group(s)`);

      // ═══════════════════════════════════════════════════════════════════
      // STEP 1 — Media Type Validation (all image files)
      // ═══════════════════════════════════════════════════════════════════
      const imageFiles = files.images || [];
      const videoFile  = files.reel   ? files.reel[0] : null;
      let imageHashes = [];

      if (videoFile) {
        return res.status(422).json({
          status: 'rejected',
          reason: 'Reel upload has been disabled. Upload image files only.',
          success: false,
        });
      }

      for (let i = 0; i < imageFiles.length; i++) {
        const typeCheck = mediaValidationService.validateMediaType(imageFiles[i]);
        if (!typeCheck.valid) {
          console.log(`[uploadMedia] STEP 1 FAIL image ${i + 1}: ${typeCheck.reason}`);
          return res.status(422).json({
            status:  'rejected',
            reason:  typeCheck.reason,
            success: false,
          });
        }
      }

      // Duplicate check (geotag/location primary, image-hash secondary).
      if (imageFiles.length > 0) {
        const duplicateCheck = await duplicateImageService.checkUploadedFiles(imageFiles, {
          latitude: parseFloat(latitude),
          longitude: parseFloat(longitude),
          radiusMeters: 12,
        });
        imageHashes = duplicateCheck.imageHashes || [];

        if (duplicateCheck.isDuplicate) {
          console.log(`[uploadMedia] DUPLICATE FAIL: ${duplicateCheck.reason}`);
          return res.status(422).json({
            status:  'rejected',
            reason:  duplicateCheck.reason,
            success: false,
          });
        }
      }

      // ═══════════════════════════════════════════════════════════════════
      // STEP 3 — Geo-Tag Validation (EXIF GPS or form-body GPS)
      // ═══════════════════════════════════════════════════════════════════
      if (imageFiles.length > 0) {
        const geoCheck = await mediaValidationService.validateImageFiles(imageFiles, latitude, longitude);
        if (!geoCheck.valid) {
          console.log(`[uploadMedia] STEP 3 FAIL: ${geoCheck.reason}`);
          return res.status(422).json({
            status:  'rejected',
            reason:  geoCheck.reason,
            success: false,
          });
        }
      }

      console.log('[uploadMedia] STEP 1 ✅  STEP 3 ✅ – proceeding to process + store');

      // Validate well location if provided (for distance cross-check)
      let wellLocation = null;
      if (latitude && longitude) {
        wellLocation = {
          latitude:  parseFloat(latitude),
          longitude: parseFloat(longitude),
        };
      }

      // ═══════════════════════════════════════════════════════════════════
      // STEP 4 — Process and upload to storage
      // ═══════════════════════════════════════════════════════════════════
      const validationStartTime = Date.now();
      const validationResult = await mediaProcessingService.validateWellMedia(files, wellLocation);
      const validationTime = Date.now() - validationStartTime;
      console.log(`[TIMER] Deep validation completed in ${validationTime}ms`);

      if (!validationResult.success) {
        // Map the internal error to a structured rejection
        const reason = validationResult.errors && validationResult.errors.length > 0
          ? validationResult.errors[0]
          : 'Media validation failed.';

        return res.status(422).json({
          status:  'rejected',
          reason,
          errors:  validationResult.errors,
          warnings: validationResult.warnings,
          success: false,
        });
      }

      // Upload processed files to storage
      const uploadStartTime = Date.now();
      const uploadResults = await this.uploadProcessedFiles(
        validationResult.processedImages,
        req.user,
        wellId
      );
      const uploadTime = Date.now() - uploadStartTime;
      console.log(`[TIMER] File upload completed in ${uploadTime}ms`);

      const processingTime = Date.now() - startTime;
      console.log(`✅ Media upload completed in ${processingTime}ms – Images: ${validationResult.processedImages.length}`);

      return successResponse(
        res,
        {
          status:          'approved',
          imageUrls:       uploadResults.imageUrls,
          imageHashes,
          processingTimeMs: processingTime,
          compressionStats: validationResult.compressionStats,
          warnings:         validationResult.warnings,
        },
        'Media uploaded successfully',
        201
      );

    } catch (error) {
      console.error('Media upload error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Upload processed files to storage
   * @param {Array} processedImages - Processed image data
   * @param {String} userId - User ID
   * @param {String} wellId - Well ID
   * @returns {Object} Upload results
   */
  async uploadProcessedFiles(processedImages, user, wellId) {
    try {
      const folder = `wells/${wellId || 'temp'}`;
      const metadata = {
        userId: user._id,
        wellId: wellId || 'temp',
        uploadedAt: new Date().toISOString()
      };

      // Upload images IN PARALLEL for speed
      console.log(`[TIMER] Starting parallel upload of ${processedImages.length} images...`);
      const imageUploadPromises = processedImages.map(async (imageData, index) => {
        const imageUploadStartTime = Date.now();
        
        // Support both fast-path (direct buffer) and slow-path (compressedBuffer) formats
        const buffer = imageData.compressedBuffer || imageData.buffer;
        const format = imageData.format || 'jpeg';
        
        const file = {
          buffer,
          mimetype: `image/${format}`,
          originalname: `well-image-${index + 1}.${format}`
        };

        const uploadMetadata = {
          ...metadata,
          imageIndex: index + 1,
          originalSize: imageData.originalSize || imageData.size || buffer.length,
          compressedSize: imageData.compressedSize || imageData.size || buffer.length
        };

        // Add GPS data if available from EXIF
        if (imageData.exifData?.gps) {
          uploadMetadata.gpsData = JSON.stringify(imageData.exifData.gps);
        }

        const result = await storageService.uploadFile(file, `${folder}/images`, uploadMetadata);
        await this.saveMediaMetadata(result, {
          ownerUserId: user._id,
          uploaderRole: user.role,
          wellId: wellId || null,
          originalName: file.originalname,
          mimeType: file.mimetype,
          size: file.buffer?.length || 0,
        });
        const imageUploadTime = Date.now() - imageUploadStartTime;
        console.log(`[TIMER] Image ${index + 1} uploaded in ${imageUploadTime}ms`);
        return result;
      });

      const imageUrls = await Promise.all(imageUploadPromises);
      console.log(`[TIMER] All ${processedImages.length} images uploaded`);

      return {
        imageUrls,
      };

    } catch (error) {
      console.error('File upload error:', error);
      throw error;
    }
  }

  /**
   * Serve media file with authentication
   * GET /api/media/:fileId
   */
  async serveMedia(req, res) {
    try {
      const { fileId } = req.params;
      const user = req.user;
      const mediaRecord = await this.findMediaFileRecord(fileId);

      // Validate file access permissions
      const hasAccess = await this.validateFileAccess(fileId, user, mediaRecord);
      if (!hasAccess) {
        return errorResponse(res, 'Access denied to this file', 403);
      }

      // For local storage, serve file directly
      if (storageService.storageProvider === 'LOCAL') {
        return this.serveLocalFile(req, res, mediaRecord);
      }

      // For cloud storage, generate signed URL or proxy the file
      const fileUrl = await this.getSecureFileUrl(mediaRecord, user);
      
      if (fileUrl) {
        // Redirect to signed URL for cloud storage
        return res.redirect(fileUrl);
      } else {
        return errorResponse(res, 'File not found', 404);
      }

    } catch (error) {
      console.error('Media serving error:', error);
      return errorResponse(res, 'Failed to serve media file', 500);
    }
  }

  /**
   * Serve local file with proper headers
   * @param {Object} req - Request object
   * @param {Object} res - Response object
   * @param {String} fileId - File identifier
   */
  async serveLocalFile(req, res, mediaRecord) {
    try {
      if (!mediaRecord || !mediaRecord.storagePath) {
        return errorResponse(res, 'File not found', 404);
      }

      const uploadsRoot = path.resolve(process.cwd(), 'uploads');
      const candidatePath = path.resolve(uploadsRoot, mediaRecord.storagePath);

      // Prevent path traversal
      if (!candidatePath.startsWith(uploadsRoot)) {
        return errorResponse(res, 'Invalid file path', 400);
      }

      const filePath = candidatePath;

      // Check if file exists
      try {
        await fs.access(filePath);
      } catch (error) {
        return errorResponse(res, 'File not found', 404);
      }

      // Get file stats
      const stats = await fs.stat(filePath);
      const fileExtension = path.extname(filePath).toLowerCase();

      // Set appropriate content type
      const contentType = this.getContentType(fileExtension);
      
      // Set headers
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Length', stats.size);
      res.setHeader('Cache-Control', 'private, max-age=3600'); // 1 hour cache
      res.setHeader('X-Content-Type-Options', 'nosniff');

      // Stream file
      const fileStream = require('fs').createReadStream(filePath);
      fileStream.pipe(res);

    } catch (error) {
      console.error('Local file serving error:', error);
      return errorResponse(res, 'Failed to serve file', 500);
    }
  }

  /**
   * Get secure file URL for cloud storage
   * @param {String} fileId - File identifier
   * @param {Object} user - User object
   * @returns {String} Secure URL
   */
  async getSecureFileUrl(mediaRecord, user) {
    try {
      if (!mediaRecord?.fileUrl) return null;
      return mediaRecord.fileUrl;
    } catch (error) {
      console.error('Secure URL generation error:', error);
      return null;
    }
  }

  /**
   * Validate file access permissions
   * @param {String} fileId - File identifier
   * @param {Object} user - User object
   * @returns {Boolean} Has access
   */
  async validateFileAccess(fileId, user, mediaRecord = null) {
    try {
      if (!user || !user._id) return false;

      const record = mediaRecord || await this.findMediaFileRecord(fileId);
      if (!record) {
        // Deny by default when metadata is missing.
        return false;
      }

      if (user.role === 'admin' || user.role === 'superadmin') {
        return true;
      }

      if (String(record.ownerUserId) === String(user._id)) {
        return true;
      }

      if (record.wellId) {
        return this.canAccessViaWell(user, record.wellId);
      }

      return false;
    } catch (error) {
      console.error('File access validation error:', error);
      return false;
    }
  }

  /**
   * Get content type from file extension
   * @param {String} extension - File extension
   * @returns {String} Content type
   */
  getContentType(extension) {
    const contentTypes = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.mp4': 'video/mp4',
      '.mpeg': 'video/mpeg',
      '.mov': 'video/quicktime'
    };

    return contentTypes[extension] || 'application/octet-stream';
  }

  /**
   * Delete media files
   * DELETE /api/media/:fileId
   */
  async deleteMedia(req, res) {
    try {
      const { fileId } = req.params;
      const user = req.user;
      const mediaRecord = await this.findMediaFileRecord(fileId);

      // Validate delete permissions (only file owner or admin)
      const canDelete = await this.validateDeletePermission(fileId, user, mediaRecord);
      if (!canDelete) {
        return errorResponse(res, 'Access denied to delete this file', 403);
      }

      // Delete file from storage
      const deleted = await storageService.deleteFile(mediaRecord?.fileUrl || fileId);

      if (deleted) {
        if (mediaRecord?._id) {
          await MediaFile.findByIdAndDelete(mediaRecord._id).catch(() => {});
        }
        return successResponse(res, null, 'File deleted successfully');
      } else {
        return errorResponse(res, 'Failed to delete file', 500);
      }

    } catch (error) {
      console.error('Media deletion error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Validate delete permission
   * @param {String} fileId - File identifier
   * @param {Object} user - User object
   * @returns {Boolean} Can delete
   */
  async validateDeletePermission(fileId, user, mediaRecord = null) {
    try {
      if (!user || !user._id) return false;

      const record = mediaRecord || await this.findMediaFileRecord(fileId);
      if (!record) return false;

      if (user.role === 'admin' || user.role === 'superadmin') return true;

      return String(record.ownerUserId) === String(user._id);
    } catch (error) {
      console.error('Delete permission validation error:', error);
      return false;
    }
  }

  /**
   * Get media metadata
   * GET /api/media/:fileId/metadata
   */
  async getMediaMetadata(req, res) {
    try {
      const { fileId } = req.params;
      const user = req.user;
      const mediaRecord = await this.findMediaFileRecord(fileId);

      // Validate access
      const hasAccess = await this.validateFileAccess(fileId, user, mediaRecord);
      if (!hasAccess) {
        return errorResponse(res, 'Access denied to this file', 403);
      }

      // Get metadata from storage service
      const metadata = await storageService.getFileMetadata(mediaRecord?.fileUrl || fileId);

      if (metadata) {
        return successResponse(
          res,
          {
            metadata,
            ownership: {
              ownerUserId: mediaRecord?.ownerUserId || null,
              uploaderRole: mediaRecord?.uploaderRole || null,
              wellId: mediaRecord?.wellId || null,
            },
          },
          'Metadata retrieved successfully'
        );
      } else {
        return errorResponse(res, 'File not found or metadata unavailable', 404);
      }

    } catch (error) {
      console.error('Metadata retrieval error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get storage provider information
   * GET /api/media/provider-info
   */
  async getProviderInfo(req, res) {
    try {
      const providerInfo = storageService.getProviderInfo();
      
      return successResponse(
        res,
        {
          provider: providerInfo.provider,
          region: providerInfo.region,
          initialized: providerInfo.initialized
        },
        'Provider information retrieved successfully'
      );

    } catch (error) {
      console.error('Provider info error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Health check for media service
   * GET /api/media/health
   */
  async healthCheck(req, res) {
    try {
      const providerInfo = storageService.getProviderInfo();
      
      return successResponse(
        res,
        {
          status: 'healthy',
          storageProvider: providerInfo.provider,
          timestamp: new Date().toISOString()
        },
        'Media service is healthy'
      );

    } catch (error) {
      console.error('Media health check error:', error);
      return errorResponse(res, 'Media service unhealthy', 500);
    }
  }
}

module.exports = new MediaController();