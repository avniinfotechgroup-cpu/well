/**
 * Media Validation Service
 *
 * Implements the mandatory 4-step sequential validation pipeline:
 *
 *   STEP 1 → Media Type Validation
 *   STEP 2 → Well Identification      (delegated to private AI backend)
 *   STEP 3 → Geo-Tag Validation       (OPTIONAL – EXIF GPS or browser GPS when available)
 *   STEP 4 → Processing               (only if steps 1-3 pass)
 *
 * Used identically by:
 *   • Web App  – images compressed by canvas (no EXIF) + browser GPS form-field
 *   • Mobile App – camera images with embedded EXIF GPS
 *
 * All rejection responses follow the structured format:
 *   { status: "rejected", reason: "<human-readable message for toast>" }
 */

const ExifReader = require('exifreader');

// ─── Allowed media types ───────────────────────────────────────────────────
const ALLOWED_IMAGE_MIMETYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
]);

const ALLOWED_VIDEO_MIMETYPES = new Set([
  'video/mp4',
  'video/quicktime', // .mov
]);

// Fallback extension → mimetype mapping (some browsers/clients send wrong mime)
const EXT_TO_ALLOWED = {
  '.jpg':  'image',
  '.jpeg': 'image',
  '.png':  'image',
  '.mp4':  'video',
  '.mov':  'video',
};

// ─── Toast messages (match spec exactly) ──────────────────────────────────
const TOAST = {
  NON_WELL_IMAGE:     'Upload a valid well image only.',
  NON_GEO_TAGGED:     'Please use geo-tagged images.',
  LOCATION_DENIED:    'Location permission is required.',
  UNSUPPORTED_FILE:   'Unsupported file type.',
};

class MediaValidationService {
  // ─────────────────────────────────────────────────────────────────────────
  // STEP 1 — Media Type Validation
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Validate a single uploaded file's media type.
   *
   * @param {Object} file  - multer file object (has .mimetype, .originalname)
   * @returns {{ valid: boolean, status?: string, reason?: string, mediaCategory?: 'image'|'video' }}
   */
  validateMediaType(file) {
    if (!file) {
      return {
        valid: false,
        status: 'rejected',
        reason: TOAST.UNSUPPORTED_FILE,
      };
    }

    const mimetype = (file.mimetype || '').toLowerCase();
    const filename = (file.originalname || '').toLowerCase();
    const ext      = filename.includes('.') ? '.' + filename.split('.').pop() : '';

    // Primary check: MIME type
    if (ALLOWED_IMAGE_MIMETYPES.has(mimetype)) {
      return { valid: true, mediaCategory: 'image' };
    }
    if (ALLOWED_VIDEO_MIMETYPES.has(mimetype)) {
      return { valid: true, mediaCategory: 'video' };
    }

    // Fallback: extension check (handles 'application/octet-stream' etc.)
    const extCategory = EXT_TO_ALLOWED[ext];
    if (extCategory) {
      console.warn(`[MediaValidation] MIME type '${mimetype}' not in allowed list but extension '${ext}' is valid – accepting.`);
      return { valid: true, mediaCategory: extCategory };
    }

    return {
      valid: false,
      status: 'rejected',
      reason: TOAST.UNSUPPORTED_FILE,
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // STEP 3 — Geo-Tag Validation
  // ─────────────────────────────────────────────────────────────────────────

  /**
  * Read GPS coordinates when available.
   *
   * GPS source precedence:
   *   1. EXIF metadata embedded in the file (preferred – original files from camera)
   *   2. Form-body lat/lng (canvas-compressed uploads strip EXIF; the web frontend
   *      extracts GPS from the original EXIF using exif-js before compression, then
  *      sends those coordinates as form fields.)
   *
   * @param {Object} file                          - multer file object (.buffer, .originalname)
   * @param {number|string|null} fallbackLatitude  - latitude from form body (EXIF-sourced by frontend)
   * @param {number|string|null} fallbackLongitude - longitude from form body (EXIF-sourced by frontend)
   */
  async validateGeoTag(file, fallbackLatitude, fallbackLongitude) {
    const mediaType = this.validateMediaType(file);

    // Videos have no EXIF; try form-body GPS, but do not reject if absent.
    if (mediaType.mediaCategory === 'video') {
      const fallback = this._validateFallbackGps(fallbackLatitude, fallbackLongitude);
      if (fallback.valid) {
        return { ...fallback, source: 'form' };
      }
      return { valid: true, source: 'none' };
    }

    // ── STEP 3 for images: EXIF GPS check first ───────────────────────────
    if (file.buffer) {
      try {
        const exifResult = await this._extractExifGps(file.buffer);
        if (exifResult.valid) {
          console.log(`[MediaValidation] ✅ GPS from EXIF metadata: ${exifResult.latitude}, ${exifResult.longitude}`);
          return { ...exifResult, source: 'exif' };
        }
        console.log('[MediaValidation] No EXIF GPS found in image buffer (may be canvas-compressed or GPS-stripped).');
      } catch (err) {
        console.warn('[MediaValidation] EXIF extraction error:', err.message);
      }
    }

    // ── Fallback: form-body GPS ────────────────────────────────────────────
    const fallback = this._validateFallbackGps(fallbackLatitude, fallbackLongitude);
    if (fallback.valid) {
      console.log(`[MediaValidation] ✅ GPS from form body: ${fallback.latitude}, ${fallback.longitude}`);
      return { ...fallback, source: 'exif-via-form' };
    }

    // GPS is optional; proceed even if neither EXIF nor form GPS is present.
    console.log('[MediaValidation] No GPS metadata found (EXIF/form). Continuing without geo-tag.');
    return { valid: true, source: 'none' };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Bulk validation helpers (for multi-file uploads)
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Run STEP 1 + STEP 3 on every image file in the upload.
   * Returns the first rejection found (fail-fast) or a success object.
   *
   * @param {Object[]} imageFiles   - multer file array (req.files['images'])
   * @param {string|number|null} latitude  - form-body latitude
   * @param {string|number|null} longitude - form-body longitude
   * @returns {Promise<{ valid: boolean, status?: string, reason?: string }>}
   */
  async validateImageFiles(imageFiles, latitude, longitude) {
    if (!imageFiles || imageFiles.length === 0) {
      return {
        valid:  false,
        status: 'rejected',
        reason: 'No image files provided.',
      };
    }

    for (let i = 0; i < imageFiles.length; i++) {
      const file = imageFiles[i];
      const label = `Image ${i + 1}`;

      // STEP 1 — type
      const typeCheck = this.validateMediaType(file);
      if (!typeCheck.valid) {
        console.log(`[MediaValidation] ${label}: STEP 1 FAIL – ${typeCheck.reason}`);
        return typeCheck; // { valid: false, status, reason }
      }

      // STEP 3 — geo-tag
      const geoCheck = await this.validateGeoTag(file, latitude, longitude);
      if (!geoCheck.valid) {
        console.log(`[MediaValidation] ${label}: STEP 3 FAIL – ${geoCheck.reason}`);
        return geoCheck;
      }

      console.log(`[MediaValidation] ${label}: STEP 1 ✅  STEP 3 ✅`);
    }

    return { valid: true };
  }

  /**
  * Run STEP 1 on a video file (STEP 3 is optional).
   *
   * @param {Object} videoFile - multer file object
   * @param {string|number|null} latitude
   * @param {string|number|null} longitude
   * @returns {Promise<{ valid: boolean, status?: string, reason?: string }>}
   */
  async validateVideoFile(videoFile, latitude, longitude) {
    if (!videoFile) return { valid: true }; // video is optional

    // STEP 1
    const typeCheck = this.validateMediaType(videoFile);
    if (!typeCheck.valid) {
      console.log(`[MediaValidation] Video: STEP 1 FAIL – ${typeCheck.reason}`);
      return typeCheck;
    }

    // STEP 3 – video has no EXIF; fallback GPS is optional.
    const geoCheck = this._validateFallbackGps(latitude, longitude);
    if (geoCheck.valid) {
      console.log(`[MediaValidation] Video: STEP 1 ✅  STEP 3 ✅`);
      return { valid: true };
    }

    console.log('[MediaValidation] Video: STEP 1 ✅  STEP 3 skipped (no GPS provided)');
    return { valid: true };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Static helpers
  // ─────────────────────────────────────────────────────────────────────────

  /** Get the canonical toast message for a given rejection type */
  static toastFor(type) {
    return TOAST[type] || 'Validation error.';
  }

  /** Returns true if the Python analyser result indicates a non-well image */
  static isNonWellRejection(analyserResult) {
    return (
      analyserResult &&
      analyserResult.error === 'no_well_detected'
    );
  }

  /** Build the structured rejection response for non-well images */
  static nonWellRejection() {
    return {
      status: 'rejected',
      reason: TOAST.NON_WELL_IMAGE,
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Private helpers
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Extract GPS coordinates from EXIF metadata buffer.
   * @private
   */
  async _extractExifGps(buffer) {
    try {
      const tags = ExifReader.load(buffer);

      const gpsLat    = tags.GPSLatitude;
      const gpsLatRef = tags.GPSLatitudeRef;
      const gpsLon    = tags.GPSLongitude;
      const gpsLonRef = tags.GPSLongitudeRef;

      if (!gpsLat || !gpsLon || !gpsLatRef || !gpsLonRef) {
        return { valid: false };
      }

      const latitude  = this._dmsToDecimal(gpsLat.description,  gpsLatRef.description);
      const longitude = this._dmsToDecimal(gpsLon.description, gpsLonRef.description);

      if (!this._isValidCoords(latitude, longitude)) {
        return { valid: false };
      }

      return { valid: true, latitude, longitude };
    } catch {
      return { valid: false };
    }
  }

  /**
   * Validate GPS coordinates supplied explicitly (from browser / mobile form body).
   * @private
   */
  _validateFallbackGps(latitude, longitude) {
    const lat = parseFloat(latitude);
    const lng = parseFloat(longitude);

    if (!this._isValidCoords(lat, lng)) {
      return {
        valid:  false,
        status: 'rejected',
        reason: TOAST.NON_GEO_TAGGED,
      };
    }

    return { valid: true, latitude: lat, longitude: lng };
  }

  /**
   * Check that numeric coordinates are valid (non-NaN, non-zero, in range).
   * @private
   */
  _isValidCoords(lat, lng) {
    if (typeof lat !== 'number' || typeof lng !== 'number') return false;
    if (isNaN(lat) || isNaN(lng)) return false;
    if (lat === 0 && lng === 0) return false; // default/unset sentinel
    if (lat < -90  || lat > 90)  return false;
    if (lng < -180 || lng > 180) return false;
    return true;
  }

  /**
   * Convert EXIF DMS string to decimal degrees.
   * @private
   */
  _dmsToDecimal(dms, ref) {
    try {
      const parts = dms.split(',').map(p => parseFloat(p.trim()));
      const dd = parts[0] + (parts[1] || 0) / 60 + (parts[2] || 0) / 3600;
      return (ref === 'S' || ref === 'W') ? -dd : dd;
    } catch {
      return NaN;
    }
  }
}

// Export singleton + TOAST constants for reuse
module.exports = new MediaValidationService();
module.exports.TOAST = TOAST;
