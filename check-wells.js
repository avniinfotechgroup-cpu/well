// Quick script to check wells in database
const mongoose = require('mongoose');

async function checkWells() {
  try {
    await mongoose.connect('mongodb://localhost:27017/mohua-wells', {
      serverSelectionTimeoutMS: 5000
    });

    const Well = require('./models/Well');

    // Get state-wise counts
    const stateStats = await Well.aggregate([
      {
        $group: {
          _id: '$state',
          total: { $sum: 1 },
          pending: {
            $sum: { $cond: [{ $eq: ['$mentorApprovalStatus', 'pending'] }, 1, 0] }
          },
          approved: {
            $sum: { $cond: [{ $eq: ['$mentorApprovalStatus', 'approved'] }, 1, 0] }
          }
        }
      },
      { $sort: { total: -1 } }
    ]);

    console.log('\n=== State-wise Well Statistics ===\n');
    console.log('State'.padEnd(30), 'Total'.padStart(8), 'Pending'.padStart(8), 'Approved'.padStart(8));
    console.log('-'.repeat(58));

    stateStats.forEach(stat => {
      console.log(
        (stat._id || 'Unknown').padEnd(30),
        String(stat.total).padStart(8),
        String(stat.pending).padStart(8),
        String(stat.approved).padStart(8)
      );
    });

    const totals = stateStats.reduce((acc, s) => ({
      total: acc.total + s.total,
      pending: acc.pending + s.pending,
      approved: acc.approved + s.approved
    }), { total: 0, pending: 0, approved: 0 });

    console.log('-'.repeat(58));
    console.log('TOTAL'.padEnd(30), String(totals.total).padStart(8), String(totals.pending).padStart(8), String(totals.approved).padStart(8));

    // Sample wells
    const sample = await Well.find().limit(5).select('state district mentorApprovalStatus');
    console.log('\n=== Sample Wells ===\n');
    sample.forEach(w => {
      console.log(`State: ${w.state}, District: ${w.district}, Status: ${w.mentorApprovalStatus}`);
    });

  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await mongoose.disconnect();
  }
}

checkWells();