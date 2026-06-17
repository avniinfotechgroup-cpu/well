/**
 * Script to auto-approve all existing bank details
 * This updates all users who have submitted bank details but are not yet verified
 */

const mongoose = require('mongoose');
require('dotenv').config();

const User = require('../models/User');

async function autoApproveBankDetails() {
  try {
    console.log('🔄 Connecting to database...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to database');

    // Find all users who have bank details but are not verified
    const usersWithUnverifiedBankDetails = await User.find({
      'bankDetails.accountNumber': { $exists: true, $ne: null },
      'bankDetails.isVerified': { $ne: true }
    });

    console.log(`\n📊 Found ${usersWithUnverifiedBankDetails.length} users with unverified bank details`);

    if (usersWithUnverifiedBankDetails.length === 0) {
      console.log('✅ No unverified bank details found. All done!');
      process.exit(0);
    }

    console.log('\n🔄 Auto-approving bank details...\n');

    let successCount = 0;
    let errorCount = 0;

    for (const user of usersWithUnverifiedBankDetails) {
      try {
        user.bankDetails.isVerified = true;
        user.bankDetails.verifiedAt = new Date();
        await user.save();
        
        console.log(`✅ ${user.name} (${user.email}) - ${user.role} - APPROVED`);
        successCount++;
      } catch (error) {
        console.error(`❌ ${user.name} (${user.email}) - ERROR: ${error.message}`);
        errorCount++;
      }
    }

    console.log('\n' + '='.repeat(60));
    console.log('📊 SUMMARY:');
    console.log('='.repeat(60));
    console.log(`✅ Successfully approved: ${successCount}`);
    console.log(`❌ Errors: ${errorCount}`);
    console.log(`📊 Total processed: ${usersWithUnverifiedBankDetails.length}`);
    console.log('='.repeat(60));

    console.log('\n✅ Migration completed successfully!');
    process.exit(0);

  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

// Run the migration
autoApproveBankDetails();
