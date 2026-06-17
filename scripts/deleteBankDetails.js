/**
 * Delete ALL bank details from database
 * Run: node scripts/deleteBankDetails.js
 */

const mongoose = require('mongoose');
require('dotenv').config();

async function deleteBankDetails() {
  try {
    console.log('🔄 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected!\n');

    const db = mongoose.connection.db;
    const usersCollection = db.collection('users');

    // Count users with bank details before deletion
    const countBefore = await usersCollection.countDocuments({
      'bankDetails.accountNumber': { $exists: true, $ne: null }
    });

    console.log(`📊 Found ${countBefore} users with bank details`);
    console.log('🗑️  Deleting all bank details...\n');

    // Remove bankDetails field from ALL users
    const result = await usersCollection.updateMany(
      { 
        'bankDetails': { $exists: true }
      },
      { 
        $unset: { 
          'bankDetails': ''
        }
      }
    );

    console.log('✅ DONE!');
    console.log(`📊 Removed bank details from ${result.modifiedCount} users`);
    console.log(`📊 Matched ${result.matchedCount} users\n`);

    // Verify deletion
    const countAfter = await usersCollection.countDocuments({
      'bankDetails.accountNumber': { $exists: true, $ne: null }
    });

    console.log(`✅ Verification: ${countAfter} users with bank details remaining`);
    
    if (countAfter === 0) {
      console.log('✅ All bank details successfully deleted!\n');
    } else {
      console.log('⚠️  Some bank details still remain\n');
    }

    await mongoose.connection.close();
    console.log('✅ Database connection closed');
    process.exit(0);

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
    process.exit(1);
  }
}

deleteBankDetails();
