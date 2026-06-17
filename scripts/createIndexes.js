/**
 * Database Index Creation Script
 * Creates optimized indexes for production performance
 * Run: node scripts/createIndexes.js
 */

const mongoose = require('mongoose');
const logger = require('../utils/logger');
require('dotenv').config();

// Import models
const User = require('../models/User');
const Well = require('../models/Well');
const Honorarium = require('../models/Honorarium');
const AuditLog = require('../models/AuditLog');
const Notification = require('../models/Notification');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/well-management';

/**
 * Index definitions for each collection
 */
const indexes = {
  users: [
    { fields: { internshipId: 1 }, options: { unique: true, sparse: true } },
    { fields: { email: 1 }, options: { unique: true } },
    { fields: { institutionId: 1, role: 1 }, options: {} },
    { fields: { aicteVerified: 1 }, options: {} },
    { fields: { createdAt: -1 }, options: {} },
    { fields: { 'location.coordinates': '2dsphere' }, options: {} }
  ],
  wells: [
    { fields: { studentId: 1, status: 1 }, options: {} },
    { fields: { 'location.coordinates': '2dsphere' }, options: {} },
    { fields: { state: 1, district: 1 }, options: {} },
    { fields: { pincode: 1 }, options: {} },
    { fields: { wellType: 1, operationalStatus: 1 }, options: {} },
    { fields: { createdAt: -1 }, options: {} },
    { fields: { approvedAt: 1 }, options: { sparse: true } },
    { fields: { assignedMentorId: 1 }, options: { sparse: true } },
    { fields: { institutionId: 1 }, options: {} }
  ],
  honorariums: [
    { fields: { userId: 1, role: 1 }, options: {} },
    { fields: { status: 1 }, options: {} },
    { fields: { createdAt: -1 }, options: {} },
    { fields: { approvedAt: 1 }, options: { sparse: true } },
    { fields: { institutionId: 1 }, options: {} }
  ],
  auditlogs: [
    { fields: { userId: 1, timestamp: -1 }, options: {} },
    { fields: { action: 1, timestamp: -1 }, options: {} },
    { fields: { resourceType: 1, resourceId: 1 }, options: {} },
    { fields: { timestamp: -1 }, options: { expireAfterSeconds: 7776000 } } // 90 days
  ],
  notifications: [
    { fields: { userId: 1, isRead: 1, createdAt: -1 }, options: {} },
    { fields: { userId: 1, type: 1 }, options: {} },
    { fields: { createdAt: -1 }, options: { expireAfterSeconds: 7776000 } } // 90 days
  ]
};

/**
 * Create indexes for a model
 */
async function createIndexesForModel(model, modelIndexes, collectionName) {
  console.log(`\n📊 Creating indexes for ${collectionName}...`);
  
  let created = 0;
  let skipped = 0;
  let failed = 0;

  for (const indexDef of modelIndexes) {
    try {
      const indexName = Object.keys(indexDef.fields).join('_');
      console.log(`  Creating index: ${indexName}`);
      
      await model.collection.createIndex(indexDef.fields, indexDef.options);
      created++;
      console.log(`  ✅ Index created: ${indexName}`);
    } catch (error) {
      if (error.code === 85 || error.message.includes('already exists')) {
        skipped++;
        console.log(`  ⏭️  Index already exists, skipped`);
      } else {
        failed++;
        console.error(`  ❌ Failed to create index:`, error.message);
      }
    }
  }

  console.log(`\n  Summary: ${created} created, ${skipped} skipped, ${failed} failed`);
  return { created, skipped, failed };
}

/**
 * List existing indexes for a collection
 */
async function listExistingIndexes(model, collectionName) {
  console.log(`\n🔍 Existing indexes for ${collectionName}:`);
  const indexes = await model.collection.getIndexes();
  
  Object.entries(indexes).forEach(([name, def]) => {
    console.log(`  - ${name}:`, JSON.stringify(def.key));
  });
}

/**
 * Drop all indexes except _id (use with caution!)
 */
async function dropAllIndexes(model, collectionName) {
  console.log(`\n🗑️  Dropping all indexes for ${collectionName} (except _id)...`);
  try {
    await model.collection.dropIndexes();
    console.log(`  ✅ All indexes dropped`);
  } catch (error) {
    console.error(`  ❌ Failed to drop indexes:`, error.message);
  }
}

/**
 * Main execution
 */
async function main() {
  try {
    console.log('🚀 Starting index creation process...');
    console.log(`📍 MongoDB URI: ${MONGODB_URI.replace(/\/\/.*@/, '//***:***@')}`);

    // Connect to MongoDB
    await mongoose.connect(MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    console.log('✅ Connected to MongoDB');

    // Get command line arguments
    const args = process.argv.slice(2);
    const dropFirst = args.includes('--drop');
    const listOnly = args.includes('--list');

    const models = {
      users: User,
      wells: Well,
      honorariums: Honorarium,
      auditlogs: AuditLog,
      notifications: Notification
    };

    let totalStats = { created: 0, skipped: 0, failed: 0 };

    for (const [collectionName, model] of Object.entries(models)) {
      // List existing indexes
      if (listOnly) {
        await listExistingIndexes(model, collectionName);
        continue;
      }

      // Drop indexes if requested
      if (dropFirst) {
        await dropAllIndexes(model, collectionName);
      }

      // Create indexes
      const stats = await createIndexesForModel(
        model, 
        indexes[collectionName], 
        collectionName
      );

      totalStats.created += stats.created;
      totalStats.skipped += stats.skipped;
      totalStats.failed += stats.failed;
    }

    if (!listOnly) {
      console.log('\n' + '='.repeat(60));
      console.log('📊 TOTAL STATISTICS');
      console.log('='.repeat(60));
      console.log(`✅ Created: ${totalStats.created}`);
      console.log(`⏭️  Skipped: ${totalStats.skipped}`);
      console.log(`❌ Failed: ${totalStats.failed}`);
      console.log('='.repeat(60));

      if (totalStats.failed > 0) {
        console.log('\n⚠️  Some indexes failed to create. Check logs above.');
        process.exit(1);
      }
    }

    console.log('\n🎉 Index creation process completed successfully!');
    
  } catch (error) {
    console.error('❌ Fatal error:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('👋 Disconnected from MongoDB');
    process.exit(0);
  }
}

// Run the script
if (require.main === module) {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║         DATABASE INDEX CREATION SCRIPT                     ║
║         Well Management System                             ║
╚════════════════════════════════════════════════════════════╝

Usage:
  node scripts/createIndexes.js           - Create indexes
  node scripts/createIndexes.js --list    - List existing indexes
  node scripts/createIndexes.js --drop    - Drop and recreate all indexes

⚠️  WARNING: --drop will remove all existing indexes!
  `);

  main().catch((error) => {
    console.error('❌ Unhandled error:', error);
    process.exit(1);
  });
}

module.exports = { createIndexesForModel, indexes };
