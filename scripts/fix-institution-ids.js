/**
 * Migration Script: Fix Institution IDs
 * 
 * Problem: Old students have institutionId set to student_uid instead of institute_id
 * Example: "AICTE-STU68809fdfc2c021753259999" should be "AICTE-1-7509401"
 * 
 * This script:
 * 1. Finds all students with incorrect institutionId (contains student_uid pattern)
 * 2. Updates them using aicteProfile.institute_id if available
 * 3. Logs all changes for verification
 */

require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

async function fixInstitutionIds() {
  try {
    console.log('🔄 Connecting to database...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to database\n');

    // Find all students with institutionId containing student_uid pattern (STU...)
    const studentsWithWrongId = await User.find({
      role: 'student',
      institutionId: { $regex: /^AICTE-STU/i }
    }).select('_id name email institutionId aicteProfile');

    console.log(`📊 Found ${studentsWithWrongId.length} students with incorrect institutionId\n`);

    if (studentsWithWrongId.length === 0) {
      console.log('✅ No students need fixing!');
      process.exit(0);
    }

    let fixedCount = 0;
    let skippedCount = 0;
    const changes = [];

    for (const student of studentsWithWrongId) {
      const oldInstitutionId = student.institutionId;
      const instituteId = student.aicteProfile?.institute_id;

      if (instituteId) {
        const newInstitutionId = `AICTE-${instituteId}`;
        
        // Update the student
        student.institutionId = newInstitutionId;
        await student.save();

        fixedCount++;
        changes.push({
          name: student.name,
          email: student.email,
          old: oldInstitutionId,
          new: newInstitutionId
        });

        console.log(`✅ Fixed: ${student.name} (${student.email})`);
        console.log(`   Old: ${oldInstitutionId}`);
        console.log(`   New: ${newInstitutionId}\n`);
      } else {
        skippedCount++;
        console.log(`⚠️  Skipped: ${student.name} (${student.email}) - No institute_id in aicteProfile`);
        console.log(`   Current: ${oldInstitutionId}\n`);
      }
    }

    console.log('\n' + '='.repeat(60));
    console.log('📊 MIGRATION SUMMARY');
    console.log('='.repeat(60));
    console.log(`Total students checked: ${studentsWithWrongId.length}`);
    console.log(`✅ Fixed: ${fixedCount}`);
    console.log(`⚠️  Skipped: ${skippedCount}`);
    console.log('='.repeat(60) + '\n');

    if (changes.length > 0) {
      console.log('📝 All changes:');
      console.table(changes);
    }

    console.log('\n✅ Migration completed successfully!');
    process.exit(0);

  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

// Run the migration
fixInstitutionIds();
