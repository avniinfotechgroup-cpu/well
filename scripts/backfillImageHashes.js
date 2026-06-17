#!/usr/bin/env node

require('dotenv').config();

const path = require('path');
const crypto = require('crypto');
const fs = require('fs').promises;
const axios = require('axios');
const mongoose = require('mongoose');

const connectDB = require('../config/database');
const Well = require('../models/Well');

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function uniqueHashes(hashes = []) {
  return [...new Set(hashes.filter((h) => /^[a-f0-9]{64}$/i.test(String(h || ''))))];
}

async function loadImageBuffer(imagePathOrUrl) {
  const value = String(imagePathOrUrl || '').trim();
  if (!value) return null;

  if (value.startsWith('http://') || value.startsWith('https://')) {
    const response = await axios.get(value, {
      responseType: 'arraybuffer',
      timeout: 15000,
    });
    return Buffer.from(response.data);
  }

  const relativePath = value.startsWith('/') ? value.slice(1) : value;
  const localPath = path.join(process.cwd(), relativePath);
  return fs.readFile(localPath);
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');

  await connectDB();

  const query = {
    images: { $exists: true, $ne: [] },
    $or: [
      { imageHashes: { $exists: false } },
      { imageHashes: { $size: 0 } },
    ],
  };

  const wells = await Well.find(query).select('_id images imageHashes').lean();
  console.log(`[backfillImageHashes] Wells to process: ${wells.length}${dryRun ? ' (dry-run)' : ''}`);

  let updated = 0;
  let skipped = 0;
  let failed = 0;

  for (const well of wells) {
    try {
      const hashes = [];

      for (const imageRef of well.images || []) {
        try {
          const buffer = await loadImageBuffer(imageRef);
          hashes.push(sha256(buffer));
        } catch (innerError) {
          console.warn(`[backfillImageHashes] Could not hash image ${imageRef} for well ${well._id}: ${innerError.message}`);
        }
      }

      const normalized = uniqueHashes(hashes).slice(0, 3);
      if (normalized.length === 0) {
        skipped++;
        continue;
      }

      if (!dryRun) {
        await Well.updateOne({ _id: well._id }, { $set: { imageHashes: normalized } });
      }

      updated++;
      console.log(`[backfillImageHashes] ${well._id} -> ${normalized.length} hash(es)`);
    } catch (error) {
      failed++;
      console.error(`[backfillImageHashes] Failed for well ${well._id}: ${error.message}`);
    }
  }

  console.log(`[backfillImageHashes] Done. updated=${updated}, skipped=${skipped}, failed=${failed}`);

  await mongoose.connection.close();
}

main().catch(async (error) => {
  console.error('[backfillImageHashes] Fatal error:', error);
  try { await mongoose.connection.close(); } catch (_) { /* ignore */ }
  process.exit(1);
});
