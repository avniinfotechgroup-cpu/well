/**
 * Script to remove unique index on PID field
 * Run this on live database to fix the duplicate PID error
 * 
 * Usage: node scripts/removePidUniqueIndex.js
 */

require('dotenv').config();
const mongoose = require('mongoose');

async function removePidUniqueIndex() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const db = mongoose.connection.db;
    const usersCollection = db.collection('users');

    // Get all indexes
    console.log('\n📋 Current indexes on users collection:');
    const indexes = await usersCollection.indexes();
    indexes.forEach(index => {
      console.log(`  - ${index.name}:`, JSON.stringify(index.key), index.unique ? '(UNIQUE)' : '');
    });

    // Check if pid_1 index exists and is unique
    const pidIndex = indexes.find(idx => idx.name === 'pid_1');
    
    if (!pidIndex) {
      console.log('\n⚠️  No pid_1 index found. Nothing to do.');
      process.exit(0);
    }

    if (!pidIndex.unique) {
      console.log('\n✅ pid_1 index already exists but is NOT unique. No changes needed.');
      process.exit(0);
    }

    console.log('\n🔧 Found UNIQUE index on PID. Removing it...');
    
    // Drop the unique index
    await usersCollection.dropIndex('pid_1');
    console.log('✅ Dropped unique pid_1 index');

    // Create non-unique index (sparse to allow null/empty values)
    console.log('\n🔧 Creating non-unique sparse index on PID...');
    await usersCollection.createIndex({ pid: 1 }, { sparse: true });
    console.log('✅ Created non-unique sparse index on PID');

    // Verify
    console.log('\n📋 Updated indexes:');
    const updatedIndexes = await usersCollection.indexes();
    updatedIndexes.forEach(index => {
      console.log(`  - ${index.name}:`, JSON.stringify(index.key), index.unique ? '(UNIQUE)' : '');
    });

    console.log('\n✅ PID index fix completed successfully!');
    console.log('💡 Multiple teachers can now have the same PID (institution ID)');
    
    process.exit(0);

  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

removePidUniqueIndex();
