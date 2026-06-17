const crypto = require('crypto');
const Well = require('../models/Well');
const { APPROVAL_STATUS, BUSINESS_RULES } = require('../utils/constants');

class DuplicateImageService {
  getActiveWellStatusFilter() {
    return {
      $in: [APPROVAL_STATUS.PENDING, APPROVAL_STATUS.APPROVED],
    };
  }

  normalizeCoordinate(value) {
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }

  calculateDistanceMeters(lat1, lon1, lat2, lon2) {
    const R = 6371e3;
    const phi1 = (lat1 * Math.PI) / 180;
    const phi2 = (lat2 * Math.PI) / 180;
    const dPhi = ((lat2 - lat1) * Math.PI) / 180;
    const dLambda = ((lon2 - lon1) * Math.PI) / 180;

    const a = (
      Math.sin(dPhi / 2) * Math.sin(dPhi / 2)
      + Math.cos(phi1) * Math.cos(phi2)
      * Math.sin(dLambda / 2) * Math.sin(dLambda / 2)
    );

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c);
  }

  hashBuffer(buffer) {
    if (!buffer || !Buffer.isBuffer(buffer)) return null;
    return crypto.createHash('sha256').update(buffer).digest('hex');
  }

  normalizeHashes(hashes = []) {
    if (!Array.isArray(hashes)) return [];
    return [...new Set(
      hashes
        .map((h) => String(h || '').trim().toLowerCase())
        .filter((h) => /^[a-f0-9]{64}$/.test(h))
    )];
  }

  buildHashesFromFiles(files = []) {
    if (!Array.isArray(files)) return [];
    return files
      .map((file) => this.hashBuffer(file?.buffer))
      .filter((hash) => typeof hash === 'string' && hash.length === 64);
  }

  findRequestDuplicates(hashes = []) {
    const counts = new Map();
    for (const hash of hashes) {
      counts.set(hash, (counts.get(hash) || 0) + 1);
    }
    return [...counts.entries()]
      .filter(([, count]) => count > 1)
      .map(([hash]) => hash);
  }

  async findExistingWellByHashes(hashes = [], { excludeWellId = null } = {}) {
    const normalized = this.normalizeHashes(hashes);
    if (normalized.length === 0) return null;

    const query = {
      imageHashes: { $in: normalized },
      mentorApprovalStatus: this.getActiveWellStatusFilter(),
    };
    if (excludeWellId) {
      query._id = { $ne: excludeWellId };
    }

    const existing = await Well.findOne(query)
      .select('_id imageHashes images address district pincode studentId createdAt')
      .populate('studentId', 'name email')
      .lean();

    if (!existing) return null;

    const matchedHashes = normalized.filter((hash) => (existing.imageHashes || []).includes(hash));
    return {
      ...existing,
      matchedHashes,
    };
  }

  async findExistingWellByCoordinates(latitude, longitude, {
    excludeWellId = null,
    radiusMeters = 12,
  } = {}) {
    const lat = this.normalizeCoordinate(latitude);
    const lng = this.normalizeCoordinate(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

    const effectiveRadius = Number.isFinite(Number(radiusMeters))
      ? Number(radiusMeters)
      : Math.min(BUSINESS_RULES.DUPLICATE_DETECTION_RADIUS || 50, 12);

    const query = {
      mentorApprovalStatus: this.getActiveWellStatusFilter(),
      geoLocation: {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [lng, lat],
          },
          $maxDistance: effectiveRadius,
        },
      },
    };

    if (excludeWellId) {
      query._id = { $ne: excludeWellId };
    }

    const existing = await Well.findOne(query)
      .select('_id address district pincode studentId createdAt geoLocation')
      .populate('studentId', 'name email')
      .lean();

    if (!existing || !Array.isArray(existing.geoLocation?.coordinates)) return null;

    const [existingLng, existingLat] = existing.geoLocation.coordinates;
    const distanceMeters = this.calculateDistanceMeters(lat, lng, existingLat, existingLng);

    return {
      ...existing,
      distanceMeters,
    };
  }

  async checkUploadedFiles(files = [], options = {}) {
    const rawHashes = this.buildHashesFromFiles(files);
    const imageHashes = this.normalizeHashes(rawHashes);

    const requestDuplicates = this.findRequestDuplicates(rawHashes);
    if (requestDuplicates.length > 0) {
      return {
        isDuplicate: true,
        imageHashes,
        reason: 'Same image uploaded multiple times. Upload different well photos only.',
        duplicateType: 'request',
        duplicateHashes: requestDuplicates,
      };
    }

    // Primary duplicate strategy: geotag/location proximity.
    // If a well already exists near the same coordinates, reject immediately.
    const coordinateDuplicate = await this.findExistingWellByCoordinates(
      options?.latitude,
      options?.longitude,
      options,
    );

    if (coordinateDuplicate) {
      return {
        isDuplicate: true,
        imageHashes,
        reason: 'A well already exists near this image location. Please upload a different well location.',
        duplicateType: 'coordinates',
        duplicateWell: {
          id: coordinateDuplicate._id,
          address: coordinateDuplicate.address,
          district: coordinateDuplicate.district,
          pincode: coordinateDuplicate.pincode,
          submittedBy: coordinateDuplicate.studentId?.name || null,
          submittedAt: coordinateDuplicate.createdAt,
          distanceMeters: coordinateDuplicate.distanceMeters,
        },
      };
    }

    // Secondary strategy: exact image hash match.
    if (imageHashes.length === 0) {
      return {
        isDuplicate: false,
        imageHashes,
      };
    }

    const existingWell = await this.findExistingWellByHashes(imageHashes, options);
    if (existingWell) {
      return {
        isDuplicate: true,
        imageHashes,
        reason: 'This image already exists in submitted well records. Please upload a new well photo.',
        duplicateType: 'database',
        duplicateWell: {
          id: existingWell._id,
          address: existingWell.address,
          district: existingWell.district,
          pincode: existingWell.pincode,
          submittedBy: existingWell.studentId?.name || null,
          submittedAt: existingWell.createdAt,
        },
        duplicateHashes: existingWell.matchedHashes || [],
      };
    }

    return {
      isDuplicate: false,
      imageHashes,
    };
  }
}

module.exports = new DuplicateImageService();
