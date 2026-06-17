const mongoose = require('mongoose');
require('dotenv').config();

const User = require('../models/User');
const Well = require('../models/Well');
const { INDIA_BOUNDARIES } = require('../utils/constants');

const STATUS_OPTIONS = ['functional', 'non-functional', 'partially-functional'];
const WELL_TYPES = ['stepwell', 'bore', 'dug', 'tube', 'artesian'];
const PRIMARY_USAGE = ['domestic', 'irrigation', 'industrial', 'commercial'];
const OWNERSHIP = ['private', 'community', 'government'];
const RISK_OPTIONS = [
  'Pollution Nearby',
  'Encroachment Nearby',
  'Industrial Activity Nearby',
  'Waste Dump Around',
];

const INDIA_LOCATIONS = [
  { state: 'Andhra Pradesh', district: 'Visakhapatnam', lat: 17.6868, lng: 83.2185, pincode: '530001' },
  { state: 'Arunachal Pradesh', district: 'Itanagar', lat: 27.0844, lng: 93.6053, pincode: '791111' },
  { state: 'Assam', district: 'Guwahati', lat: 26.1445, lng: 91.7362, pincode: '781001' },
  { state: 'Bihar', district: 'Patna', lat: 25.5941, lng: 85.1376, pincode: '800001' },
  { state: 'Chhattisgarh', district: 'Raipur', lat: 21.2514, lng: 81.6296, pincode: '492001' },
  { state: 'Goa', district: 'Panaji', lat: 15.4909, lng: 73.8278, pincode: '403001' },
  { state: 'Gujarat', district: 'Ahmedabad', lat: 23.0225, lng: 72.5714, pincode: '380001' },
  { state: 'Haryana', district: 'Gurugram', lat: 28.4595, lng: 77.0266, pincode: '122001' },
  { state: 'Himachal Pradesh', district: 'Shimla', lat: 31.1048, lng: 77.1734, pincode: '171001' },
  { state: 'Jharkhand', district: 'Ranchi', lat: 23.3441, lng: 85.3096, pincode: '834001' },
  { state: 'Karnataka', district: 'Bengaluru', lat: 12.9716, lng: 77.5946, pincode: '560001' },
  { state: 'Kerala', district: 'Thiruvananthapuram', lat: 8.5241, lng: 76.9366, pincode: '695001' },
  { state: 'Madhya Pradesh', district: 'Bhopal', lat: 23.2599, lng: 77.4126, pincode: '462001' },
  { state: 'Maharashtra', district: 'Mumbai', lat: 19.0760, lng: 72.8777, pincode: '400001' },
  { state: 'Manipur', district: 'Imphal', lat: 24.8170, lng: 93.9368, pincode: '795001' },
  { state: 'Meghalaya', district: 'Shillong', lat: 25.5788, lng: 91.8933, pincode: '793001' },
  { state: 'Mizoram', district: 'Aizawl', lat: 23.7271, lng: 92.7176, pincode: '796001' },
  { state: 'Nagaland', district: 'Kohima', lat: 25.6751, lng: 94.1086, pincode: '797001' },
  { state: 'Odisha', district: 'Bhubaneswar', lat: 20.2961, lng: 85.8245, pincode: '751001' },
  { state: 'Punjab', district: 'Ludhiana', lat: 30.9010, lng: 75.8573, pincode: '141001' },
  { state: 'Rajasthan', district: 'Jaipur', lat: 26.9124, lng: 75.7873, pincode: '302001' },
  { state: 'Sikkim', district: 'Gangtok', lat: 27.3389, lng: 88.6065, pincode: '737101' },
  { state: 'Tamil Nadu', district: 'Chennai', lat: 13.0827, lng: 80.2707, pincode: '600001' },
  { state: 'Telangana', district: 'Hyderabad', lat: 17.3850, lng: 78.4867, pincode: '500001' },
  { state: 'Tripura', district: 'Agartala', lat: 23.8315, lng: 91.2868, pincode: '799001' },
  { state: 'Uttar Pradesh', district: 'Lucknow', lat: 26.8467, lng: 80.9462, pincode: '226001' },
  { state: 'Uttarakhand', district: 'Dehradun', lat: 30.3165, lng: 78.0322, pincode: '248001' },
  { state: 'West Bengal', district: 'Kolkata', lat: 22.5726, lng: 88.3639, pincode: '700001' },
  { state: 'Andaman and Nicobar Islands', district: 'Port Blair', lat: 11.6234, lng: 92.7265, pincode: '744101' },
  { state: 'Chandigarh', district: 'Chandigarh', lat: 30.7333, lng: 76.7794, pincode: '160001' },
  { state: 'Dadra and Nagar Haveli and Daman and Diu', district: 'Daman', lat: 20.3974, lng: 72.8328, pincode: '396210' },
  { state: 'Delhi', district: 'New Delhi', lat: 28.6139, lng: 77.2090, pincode: '110001' },
  { state: 'Jammu and Kashmir', district: 'Srinagar', lat: 34.0837, lng: 74.7973, pincode: '190001' },
  { state: 'Ladakh', district: 'Leh', lat: 34.1526, lng: 77.5770, pincode: '194101' },
  { state: 'Lakshadweep', district: 'Kavaratti', lat: 10.5667, lng: 72.6417, pincode: '682555' },
  { state: 'Puducherry', district: 'Puducherry', lat: 11.9416, lng: 79.8083, pincode: '605001' },
];

function pick(arr, idx) {
  return arr[idx % arr.length];
}

function imageSet(seed) {
  return [
    `https://picsum.photos/seed/${seed}-1/1200/900`,
    `https://picsum.photos/seed/${seed}-2/1200/900`,
    `https://picsum.photos/seed/${seed}-3/1200/900`,
  ];
}

function randomRisk(idx) {
  if (idx % 4 === 0) return [];
  if (idx % 4 === 1) return [RISK_OPTIONS[0]];
  if (idx % 4 === 2) return [RISK_OPTIONS[1]];
  return [RISK_OPTIONS[2], RISK_OPTIONS[3]];
}

function isWithinIndia(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return (
    lat >= INDIA_BOUNDARIES.MIN_LATITUDE &&
    lat <= INDIA_BOUNDARIES.MAX_LATITUDE &&
    lng >= INDIA_BOUNDARIES.MIN_LONGITUDE &&
    lng <= INDIA_BOUNDARIES.MAX_LONGITUDE
  );
}

function getApprovalStatus(idx) {
  if (idx % 5 === 0) return 'rejected';
  if (idx % 3 === 0) return 'pending';
  return 'approved';
}

async function seedIndiaWellsFromStudents() {
  let inserted = [];

  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');

    const students = await User.find({ role: 'student', isActive: true }).select('_id name mentorId');
    const mentors = await User.find({ role: 'mentor', isActive: true }).select('_id');

    if (!students.length) {
      throw new Error('No active students found. Create/import students first.');
    }

    if (!mentors.length) {
      throw new Error('No active mentors found. Create at least one mentor first.');
    }

    // Clear previous generated India seed rows only
    const deleteResult = await Well.deleteMany({ wellName: { $regex: /^AUTO-INDIA-/ } });
    console.log(`Removed ${deleteResult.deletedCount} previously generated AUTO-INDIA wells`);

    const validLocations = INDIA_LOCATIONS.filter((loc) =>
      isWithinIndia(Number(loc.lat), Number(loc.lng)) &&
      String(loc.state || '').trim() &&
      String(loc.district || '').trim() &&
      /^[1-9][0-9]{5}$/.test(String(loc.pincode || ''))
    );

    const droppedLocations = INDIA_LOCATIONS.length - validLocations.length;
    if (droppedLocations > 0) {
      console.log(`Skipped ${droppedLocations} invalid or out-of-India locations`);
    }

    const now = Date.now();
    const docs = validLocations.map((loc, idx) => {
      const student = students[idx % students.length];
      const mentor = student.mentorId || mentors[idx % mentors.length]._id;
      const depth = 30 + (idx % 10) * 8;
      const waterLevel = Math.max(5, depth - (8 + (idx % 6) * 4));
      const status = getApprovalStatus(idx);
      const createdAt = new Date(now - (idx + 1) * 24 * 60 * 60 * 1000);

      const doc = {
        studentId: student._id,
        mentorId: mentor,
        geoLocation: {
          type: 'Point',
          coordinates: [loc.lng, loc.lat],
        },
        latitude: loc.lat,
        longitude: loc.lng,
        wellName: `AUTO-INDIA-${String(idx + 1).padStart(2, '0')}`,
        address: `${loc.district}, ${loc.state}, India`,
        state: loc.state,
        district: loc.district,
        urbanArea: loc.district,
        pincode: loc.pincode,
        operationalStatus: pick(STATUS_OPTIONS, idx),
        depth,
        waterLevel,
        wellType: pick(WELL_TYPES, idx),
        primaryUsage: pick(PRIMARY_USAGE, idx),
        ownership: pick(OWNERSHIP, idx),
        lastMaintenance: new Date(now - (idx + 5) * 24 * 60 * 60 * 1000),
        riskIndicators: randomRisk(idx),
        images: imageSet(`${loc.state.toLowerCase().replace(/\s+/g, '-')}-${idx + 1}`),
        communityNotes: `Auto-seeded sample well for ${loc.state} using existing student records.`,
        mentorApprovalStatus: status,
        createdAt,
        updatedAt: createdAt,
      };

      if (status === 'approved') {
        doc.approvalDate = new Date(createdAt.getTime() + 6 * 60 * 60 * 1000);
        doc.approvedBy = mentor;
      }

      if (status === 'rejected') {
        doc.rejectionDate = new Date(createdAt.getTime() + 5 * 60 * 60 * 1000);
        doc.rejectedBy = mentor;
        doc.mentorRemarks = 'Sample rejected entry added for dataset variety.';
      }

      return doc;
    });

    inserted = await Well.insertMany(docs, { ordered: false });
    console.log(`Inserted ${inserted.length} wells across ${validLocations.length} India-valid states/UT entries`);

    const impactedStudentIds = [...new Set(inserted.map((w) => String(w.studentId)))];

    for (const studentId of impactedStudentIds) {
      const count = await Well.countDocuments({ studentId });
      await User.findByIdAndUpdate(studentId, { wellsSubmitted: count });
    }

    console.log(`Updated wellsSubmitted for ${impactedStudentIds.length} students`);

    const byState = await Well.aggregate([
      { $match: { wellName: { $regex: /^AUTO-INDIA-/ } } },
      { $group: { _id: '$state', count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);

    console.log('\nAUTO-INDIA state coverage:');
    byState.forEach((row) => console.log(`- ${row._id}: ${row.count}`));

    console.log('\nDone. India-wide seed wells are ready.');
  } catch (error) {
    console.error('Seeding failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
}

seedIndiaWellsFromStudents();
