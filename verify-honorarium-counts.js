/**
 * Verification script to check honorarium counts
 * This will verify if the admin dashboard shows correct totals
 */

require('dotenv').config();
const mongoose = require('mongoose');
const Honorarium = require('./models/Honorarium');
const Well = require('./models/Well');
const User = require('./models/User');

async function verifyHonorariumCounts() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Get all students with approved wells
    const students = await User.find({ role: 'student' })
      .select('name email')
      .lean();

    console.log(`📊 Total Students: ${students.length}\n`);

    // Get approved wells count per student
    const approvedWellsByStudent = await Well.aggregate([
      {
        $match: {
          mentorApprovalStatus: 'approved'
        }
      },
      {
        $group: {
          _id: '$studentId',
          approvedCount: { $sum: 1 }
        }
      }
    ]);

    console.log(`📊 Students with Approved Wells: ${approvedWellsByStudent.length}\n`);

    // Get honorarium records per student
    const honorariumByStudent = await Honorarium.aggregate([
      {
        $match: {
          userRole: 'student'
        }
      },
      {
        $group: {
          _id: '$userId',
          totalAmount: { $sum: '$amount' },
          recordCount: { $sum: 1 },
          pendingAmount: {
            $sum: { $cond: [{ $eq: ['$status', 'pending'] }, '$amount', 0] }
          },
          processedAmount: {
            $sum: { $cond: [{ $eq: ['$status', 'processed'] }, '$amount', 0] }
          },
          paidAmount: {
            $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$amount', 0] }
          }
        }
      }
    ]);

    console.log(`📊 Students with Honorarium Records: ${honorariumByStudent.length}\n`);

    // Create maps for easy lookup
    const approvedWellsMap = new Map(
      approvedWellsByStudent.map(item => [String(item._id), item.approvedCount])
    );
    const honorariumMap = new Map(
      honorariumByStudent.map(item => [String(item._id), item])
    );

    // Calculate totals
    let totalApprovedWells = 0;
    let totalHonorariumAmount = 0;
    let totalPendingAmount = 0;
    let totalProcessedAmount = 0;
    let totalPaidAmount = 0;
    let totalHonorariumRecords = 0;
    let studentsWithEarnings = 0;

    const discrepancies = [];

    // Check each student
    for (const student of students) {
      const studentId = String(student._id);
      const approvedCount = approvedWellsMap.get(studentId) || 0;
      const honorarium = honorariumMap.get(studentId);

      if (approvedCount > 0) {
        totalApprovedWells += approvedCount;
        const expectedAmount = approvedCount * 200; // ₹200 per well

        if (honorarium) {
          studentsWithEarnings++;
          totalHonorariumAmount += honorarium.totalAmount;
          totalPendingAmount += honorarium.pendingAmount;
          totalProcessedAmount += honorarium.processedAmount;
          totalPaidAmount += honorarium.paidAmount;
          totalHonorariumRecords += honorarium.recordCount;

          // Check if honorarium matches approved wells
          if (honorarium.totalAmount !== expectedAmount) {
            discrepancies.push({
              studentName: student.name,
              studentEmail: student.email,
              approvedWells: approvedCount,
              expectedAmount,
              actualAmount: honorarium.totalAmount,
              honorariumRecords: honorarium.recordCount,
              difference: honorarium.totalAmount - expectedAmount
            });
          }
        } else {
          // Student has approved wells but no honorarium records
          discrepancies.push({
            studentName: student.name,
            studentEmail: student.email,
            approvedWells: approvedCount,
            expectedAmount,
            actualAmount: 0,
            honorariumRecords: 0,
            difference: -expectedAmount,
            issue: 'Missing honorarium records'
          });
        }
      }
    }

    // Print summary
    console.log('═══════════════════════════════════════════════');
    console.log('📊 HONORARIUM VERIFICATION SUMMARY');
    console.log('═══════════════════════════════════════════════\n');

    console.log('✅ APPROVED WELLS:');
    console.log(`   Total Approved Wells: ${totalApprovedWells}`);
    console.log(`   Expected Total Amount: ₹${(totalApprovedWells * 200).toLocaleString('en-IN')}\n`);

    console.log('💰 HONORARIUM RECORDS:');
    console.log(`   Students with Earnings: ${studentsWithEarnings}`);
    console.log(`   Total Honorarium Records: ${totalHonorariumRecords}`);
    console.log(`   Total Amount: ₹${totalHonorariumAmount.toLocaleString('en-IN')}`);
    console.log(`   Pending: ₹${totalPendingAmount.toLocaleString('en-IN')}`);
    console.log(`   Processed: ₹${totalProcessedAmount.toLocaleString('en-IN')}`);
    console.log(`   Paid: ₹${totalPaidAmount.toLocaleString('en-IN')}\n`);

    // Check if totals match
    const expectedTotal = totalApprovedWells * 200;
    if (totalHonorariumAmount === expectedTotal) {
      console.log('✅ VERIFICATION PASSED: Honorarium amounts match approved wells!\n');
    } else {
      console.log('❌ VERIFICATION FAILED: Discrepancy found!');
      console.log(`   Difference: ₹${(totalHonorariumAmount - expectedTotal).toLocaleString('en-IN')}\n`);
    }

    // Show discrepancies
    if (discrepancies.length > 0) {
      console.log('⚠️  DISCREPANCIES FOUND:\n');
      discrepancies.forEach((disc, index) => {
        console.log(`${index + 1}. ${disc.studentName} (${disc.studentEmail})`);
        console.log(`   Approved Wells: ${disc.approvedWells}`);
        console.log(`   Expected: ₹${disc.expectedAmount.toLocaleString('en-IN')}`);
        console.log(`   Actual: ₹${disc.actualAmount.toLocaleString('en-IN')}`);
        console.log(`   Difference: ₹${disc.difference.toLocaleString('en-IN')}`);
        if (disc.issue) {
          console.log(`   Issue: ${disc.issue}`);
        }
        console.log('');
      });
    } else {
      console.log('✅ No discrepancies found!\n');
    }

    console.log('═══════════════════════════════════════════════\n');

    // Summary for your question
    console.log('📋 ANSWER TO YOUR QUESTION:');
    console.log('═══════════════════════════════════════════════');
    if (totalHonorariumAmount === expectedTotal && discrepancies.length === 0) {
      console.log('✅ YES, the admin honorarium counts are FIXED and CORRECT!');
      console.log(`   Total Allocated: ₹${totalHonorariumAmount.toLocaleString('en-IN')}`);
      console.log(`   Students Earning: ${studentsWithEarnings}`);
    } else {
      console.log('❌ NO, there are still issues with the counts:');
      console.log(`   Current Total: ₹${totalHonorariumAmount.toLocaleString('en-IN')}`);
      console.log(`   Expected Total: ₹${expectedTotal.toLocaleString('en-IN')}`);
      console.log(`   Discrepancies: ${discrepancies.length} students`);
    }
    console.log('═══════════════════════════════════════════════\n');

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await mongoose.connection.close();
    console.log('✅ Database connection closed');
  }
}

// Run verification
verifyHonorariumCounts();
