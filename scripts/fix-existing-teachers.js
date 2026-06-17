/**
 * Script to fix existing teachers with unhashed passwords
 * Run this ONCE to fix teachers created before the password hashing fix
 */

require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const bcrypt = require('bcryptjs');

async function fixExistingTeachers() {
  try {
    // Connect to database
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Find all mentors
    const mentors = await User.find({ role: 'mentor' }).select('+password');
    console.log(`📊 Found ${mentors.length} mentors`);

    let fixedCount = 0;
    let alreadyHashedCount = 0;

    for (const mentor of mentors) {
      // Check if password is already hashed (bcrypt hashes start with $2a$ or $2b$)
      if (mentor.password.startsWith('$2a$') || mentor.password.startsWith('$2b$')) {
        alreadyHashedCount++;
        console.log(`✅ ${mentor.email} - Password already hashed`);
        continue;
      }

      // Password is plain text, need to hash it
      console.log(`🔧 Fixing ${mentor.email} - Hashing plain text password`);
      
      const plainPassword = mentor.password;
      const salt = await bcrypt.genSalt(12);
      const hashedPassword = await bcrypt.hash(plainPassword, salt);

      // Update directly without triggering pre-save hooks
      await User.updateOne(
        { _id: mentor._id },
        { $set: { password: hashedPassword } }
      );

      fixedCount++;
      console.log(`✅ Fixed ${mentor.email}`);
    }

    console.log('\n📊 Summary:');
    console.log(`   Total mentors: ${mentors.length}`);
    console.log(`   Already hashed: ${alreadyHashedCount}`);
    console.log(`   Fixed: ${fixedCount}`);

    await mongoose.disconnect();
    console.log('\n✅ Done! Database connection closed.');

  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

// Run the script
fixExistingTeachers();
