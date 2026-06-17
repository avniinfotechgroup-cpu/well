const mongoose = require('mongoose');
require('dotenv').config();

const Well = require('../models/Well');
const User = require('../models/User');

async function checkWells() {
  try {
    // Connect to database
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');

    // Count total wells
    const totalWells = await Well.countDocuments();
    console.log(`Total wells in database: ${totalWells}`);

    // Count wells by status
    const pendingWells = await Well.countDocuments({ mentorApprovalStatus: 'pending' });
    const approvedWells = await Well.countDocuments({ mentorApprovalStatus: 'approved' });
    const rejectedWells = await Well.countDocuments({ mentorApprovalStatus: 'rejected' });

    console.log(`Pending wells: ${pendingWells}`);
    console.log(`Approved wells: ${approvedWells}`);
    console.log(`Rejected wells: ${rejectedWells}`);

    // Get sample wells
    const sampleWells = await Well.find()
      .populate('studentId', 'name email')
      .populate('mentorId', 'name email')
      .limit(5)
      .sort({ createdAt: -1 });

    console.log('\nSample wells:');
    sampleWells.forEach((well, index) => {
      console.log(`${index + 1}. Well ID: ${well._id}`);
      console.log(`   Student: ${well.studentId?.name || 'Unknown'}`);
      console.log(`   Mentor: ${well.mentorId?.name || 'Unknown'}`);
      console.log(`   Status: ${well.mentorApprovalStatus}`);
      console.log(`   Location: ${well.address}`);
      console.log(`   Created: ${well.createdAt}`);
      console.log('');
    });

    // Count users
    const totalUsers = await User.countDocuments();
    const students = await User.countDocuments({ role: 'student' });
    const mentors = await User.countDocuments({ role: 'mentor' });
    const admins = await User.countDocuments({ role: 'admin' });

    console.log(`Total users: ${totalUsers}`);
    console.log(`Students: ${students}`);
    console.log(`Mentors: ${mentors}`);
    console.log(`Admins: ${admins}`);

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await mongoose.connection.close();
    console.log('Database connection closed');
  }
}

checkWells();