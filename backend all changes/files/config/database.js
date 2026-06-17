const mongoose = require('mongoose');
let mongoMemoryServer;
try {
  const { MongoMemoryServer } = require('mongodb-memory-server');
  mongoMemoryServer = MongoMemoryServer;
} catch (e) {
  // mongodb-memory-server may not be installed in some environments
  mongoMemoryServer = null;
}

const connectDB = async () => {
  try {
    const mongoURI = process.env.NODE_ENV === 'test' 
      ? process.env.MONGODB_TEST_URI 
      : process.env.MONGODB_URI;

    let finalUri = mongoURI;
    if (!finalUri) {
      if (mongoMemoryServer) {
        const ms = await mongoMemoryServer.create();
        finalUri = ms.getUri();
        // store instance so we can stop it on shutdown
        global.__MONGO_MEM_SERVER = ms;
        console.log('⚡ Using in-memory MongoDB for local development');
      } else {
        throw new Error('MONGODB_URI is not set and mongodb-memory-server is not available');
      }
    }

    const conn = await mongoose.connect(finalUri, {
      // defaults are sufficient for mongoose 6+
    });

    console.log(`📦 MongoDB Connected: ${conn.connection.host}`);
    console.log(`🗄️  Database: ${conn.connection.name}`);

    // Ensure models are loaded to create indexes
    require('../models');
    
    // Create geospatial index for wells collection
    // This will be created when the Well model is first used
    console.log('🗺️  Geospatial indexing configured with Well model');
    console.log('📊 Database models loaded: User, Well, Honorarium');

  } catch (error) {
    console.error('❌ MongoDB connection error:', error.message);
    
    throw error;
  }
};

// Handle connection events
mongoose.connection.on('connected', () => {
  console.log('✅ Mongoose connected to MongoDB');
});

mongoose.connection.on('error', (err) => {
  console.error('❌ Mongoose connection error:', err);
});

mongoose.connection.on('disconnected', () => {
  console.log('⚠️  Mongoose disconnected from MongoDB');
});

// Graceful shutdown
process.on('SIGINT', async () => {
  try {
    await mongoose.connection.close();
    if (global.__MONGO_MEM_SERVER) {
      try {
        await global.__MONGO_MEM_SERVER.stop();
        console.log('🧹 In-memory MongoDB stopped');
      } catch (e) {
        console.error('Error stopping in-memory MongoDB', e);
      }
    }
    console.log('🔒 MongoDB connection closed through app termination');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error closing MongoDB connection:', error);
    process.exit(1);
  }
});

module.exports = connectDB;
