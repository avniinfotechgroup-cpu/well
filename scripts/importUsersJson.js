require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const User = require('../models/User');

const JSON_PATH = process.argv[2];
const MODE = (process.argv[3] || 'skip').toLowerCase(); // skip | upsert | replace

const parseExtendedJson = (value) => {
  if (value == null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(parseExtendedJson);
  if (Object.keys(value).length === 1 && value.$oid) return new mongoose.Types.ObjectId(value.$oid);
  if (Object.keys(value).length === 1 && value.$date) return new Date(value.$date);
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, parseExtendedJson(item)]));
};

const sanitizeUser = (doc) => {
  const parsed = parseExtendedJson(doc);
  delete parsed.__v;
  if (parsed.email) parsed.email = String(parsed.email).trim().toLowerCase();
  return parsed;
};

(async () => {
  if (!JSON_PATH) {
    console.error('Usage: node scripts/importUsersJson.js <path-to-users.json> [skip|upsert|replace]');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/mohua-wells');

  const resolvedPath = path.resolve(process.cwd(), JSON_PATH);
  const raw = JSON.parse(fs.readFileSync(resolvedPath, 'utf8'));
  const users = (Array.isArray(raw) ? raw : raw.docs || []).map(sanitizeUser);

  if (MODE === 'replace') {
    await User.deleteMany({});
    console.log('Deleted all existing users before import.');
  }

  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;

  for (const user of users) {
    if (!user.email) {
      skipped += 1;
      continue;
    }

    try {
      if (MODE === 'upsert') {
        const result = await User.updateOne(
          { email: user.email },
          { $set: user },
          { upsert: true, runValidators: false }
        );
        if (result.upsertedCount) inserted += 1;
        else if (result.modifiedCount) updated += 1;
        else skipped += 1;
        continue;
      }

      const exists = await User.exists({ email: user.email });
      if (exists) {
        skipped += 1;
        continue;
      }

      await User.create(user);
      inserted += 1;
    } catch (error) {
      failed += 1;
      if (failed <= 5) {
        console.error(`Failed for ${user.email}: ${error.message}`);
      }
    }
  }

  console.log(`Import finished (${MODE})`);
  console.log(`Inserted: ${inserted}`);
  console.log(`Updated: ${updated}`);
  console.log(`Skipped: ${skipped}`);
  console.log(`Failed: ${failed}`);

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
