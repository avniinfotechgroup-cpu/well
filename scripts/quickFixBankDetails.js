/**
 * Quick fix: Auto-approve ALL bank details in database
 * Run: node scripts/quickFixBankDetails.js
 */

const mongoose = require('mongoose');
require('dotenv').config();

async function quickFix() {
  try {
    console.log('🔄 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected!\n');

    const db = mongoose.connection.db;
    const usersCollection = db.collection('users');

    // Update ALL users who have bank details
    const result = await usersCollection.updateMany(
      { 
        'bankDetails.accountNumber': { $exists: true, $ne: null }
      },
      { 
        $set: { 
          'bankDetails.isVerified': true,
          'bankDetails.verifiedAt': new Date()
        }
      }
    );

    console.log('✅ DONE!');
    console.log(`📊 Updated ${result.modifiedCount} users`);
    console.log(`📊 Matched ${result.matchedCount} users with bank details\n`);

    await mongoose.connection.close();
    console.log('✅ Database connection closed');
    process.exit(0);

  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

quickFix();
