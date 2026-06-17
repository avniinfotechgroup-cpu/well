const mongoose = require('mongoose');
require('dotenv').config();

async function testMongoConnection() {
  try {
    console.log('🧪 Testing MongoDB connection...\n');
    
    console.log('1️⃣ Connecting to MongoDB...');
    const conn = await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000
    });
    
    console.log('✅ MongoDB Connected:', conn.connection.host);
    console.log('   Database:', conn.connection.name);
    
    console.log('\n2️⃣ Testing query (count wells)...');
    const Well = require('../models/Well');
    
    const startTime = Date.now();
    const count = await Well.countDocuments().maxTimeMS(5000);
    const queryTime = Date.now() - startTime;
    
    console.log(`✅ Query completed in ${queryTime}ms`);
    console.log(`   Total wells: ${count}`);
    
    console.log('\n3️⃣ Testing specific student query...');
    const studentId =  '699dc9b8f8b8cef46f9bfbee'; // John Student
    const startTime2 = Date.now();
    const wells = await Well.find({ studentId }).maxTimeMS(5000);
    const query2Time = Date.now() - startTime2;
    
    console.log(`✅ Student query completed in ${query2Time}ms`);
    console.log(`   Wells found: ${wells.length}`);
    
    console.log('\n✅ ✅ ✅ MongoDB test passed! ✅ ✅ ✅\n');
    
    await mongoose.connection.close();
    process.exit(0);
    
  } catch (error) {
    console.error('\n❌ MongoDB test failed:');
    console.error('   Error:', error.message);
    console.error('   Stack:', error.stack);
    process.exit(1);
  }
}

testMongoConnection();
