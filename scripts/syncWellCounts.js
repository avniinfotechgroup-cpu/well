/**
 * Sync Well Counts Script
 * 
 * This script synchronizes the wellsSubmitted count in User collection
 * with the actual number of wells in the Well collection.
 * 
 * Use this when:
 * - Wells are manually deleted from database
 * - Data inconsistency is detected
 * - After bulk operations
 * 
 * Usage: node scripts/syncWellCounts.js
 */

require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Well = require('../models/Well');

async function syncWellCounts() {
  try {
    console.log('🔄 Starting well count synchronization...\n');

    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Get all students
    const students = await User.find({ role: 'student' });
    console.log(`📊 Found ${students.length} students\n`);

    let updatedCount = 0;
    let mismatchCount = 0;

    for (const student of students) {
      // Count actual wells in database
      const actualWellCount = await Well.countDocuments({ studentId: student._id });
      const storedCount = student.wellsSubmitted || 0;

      if (actualWellCount !== storedCount) {
        mismatchCount++;
        console.log(`⚠️  Mismatch found for ${student.name} (${student.email})`);
        console.log(`   Stored count: ${storedCount}`);
        console.log(`   Actual count: ${actualWellCount}`);
        console.log(`   Difference: ${actualWellCount - storedCount}\n`);

        // Update the count
        await User.findByIdAndUpdate(student._id, {
          wellsSubmitted: actualWellCount
        });

        updatedCount++;
        console.log(`✅ Updated ${student.name}'s count to ${actualWellCount}\n`);
      }
    }

    console.log('\n📈 Synchronization Summary:');
    console.log(`   Total students: ${students.length}`);
    console.log(`   Mismatches found: ${mismatchCount}`);
    console.log(`   Records updated: ${updatedCount}`);
    console.log(`   Already in sync: ${students.length - mismatchCount}`);

    if (mismatchCount === 0) {
      console.log('\n✨ All well counts are already synchronized!');
    } else {
      console.log('\n✅ Well count synchronization completed successfully!');
    }

  } catch (error) {
    console.error('❌ Error during synchronization:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from MongoDB');
    process.exit(0);
  }
}

// Run the sync
syncWellCounts();
