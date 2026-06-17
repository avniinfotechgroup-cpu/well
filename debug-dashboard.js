require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');
const Well = require('./models/Well');

async function debugMentorDashboard() {
  try {
    const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mohua-wells';
    console.log('🔗 Connecting to:', mongoURI);
    await mongoose.connect(mongoURI);
    console.log('✅ Connected to DB');
    
    // Find a mentor
    const mentor = await User.findOne({ role: 'mentor' }).populate('assignedStudents');
    console.log('\n👨‍🏫 Mentor found:', mentor?.name);
    console.log('   ID:', mentor?._id);
    console.log('   Role:', mentor?.role);
    console.log('   Assigned students:', mentor?.assignedStudents?.length);
    
    if (!mentor) {
      console.log('❌ No mentor found!');
      return;
    }
    
    // Get wells for this mentor
    console.log('\n📊 Well statistics for this mentor:');
    const wellStats = await Well.aggregate([
      { $match: { mentorId: mentor._id } },
      {
        $group: {
          _id: '$mentorApprovalStatus',
          count: { $sum: 1 }
        }
      }
    ]);
    console.log('   By status:', wellStats);
    
    // Get total wells
    const totalWells = await Well.countDocuments({ mentorId: mentor._id });
    console.log('   Total wells:', totalWells);
    
    // Test the dashboard service function
    console.log('\n🔍 Testing dashboardService.getMentorDashboard():');
    const dashboardService = require('./services/dashboardService');
    
    const dashboard = await dashboardService.getMentorDashboard(mentor._id.toString());
    console.log('\n✅ Dashboard returned successfully!');
    console.log('   Wells data:', dashboard.wells);
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error('Stack:', error.stack);
  } finally {
    await mongoose.disconnect();
  }
}

debugMentorDashboard();
