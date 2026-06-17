const mongoose = require('mongoose');
let mongoMemoryServer;
try {
  const { MongoMemoryServer } = require('mongodb-memory-server');
  mongoMemoryServer = MongoMemoryServer;
} catch (e) {
  // mongodb-memory-server may not be installed in some environments
  mongoMemoryServer = null;
}

const buildConnectionOptions = () => ({
  maxPoolSize: parseInt(process.env.MONGODB_POOL_SIZE || '10', 10),
  serverSelectionTimeoutMS: parseInt(process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS || '15000', 10),
  connectTimeoutMS: parseInt(process.env.MONGODB_CONNECT_TIMEOUT_MS || '15000', 10),
  socketTimeoutMS: parseInt(process.env.MONGODB_SOCKET_TIMEOUT_MS || '45000', 10),
  heartbeatFrequencyMS: parseInt(process.env.MONGODB_HEARTBEAT_MS || '10000', 10),
});

const maskMongoUri = (uri = '') => {
  const value = String(uri);
  return value.replace(/\/\/([^@/]+)@/, '//***@');
};

const connectDB = async () => {
  try {
    mongoose.set('bufferCommands', false);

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

    console.log(`🔌 Connecting to MongoDB: ${maskMongoUri(finalUri)}`);

    let conn;
    try {
      conn = await mongoose.connect(finalUri, buildConnectionOptions());
    } catch (error) {
      const isLocalMongo = /localhost|127\.0\.0\.1/i.test(String(mongoURI || ''));
      const canUseMemoryServer = process.env.NODE_ENV === 'development' && mongoMemoryServer && isLocalMongo;

      if (!canUseMemoryServer) {
        throw error;
      }

      console.warn('⚠️  Local MongoDB unavailable; using in-memory MongoDB for development');
      const ms = await mongoMemoryServer.create();
      global.__MONGO_MEM_SERVER = ms;
      finalUri = ms.getUri();
      conn = await mongoose.connect(finalUri, buildConnectionOptions());
    }

    console.log(`📦 MongoDB Connected: ${conn.connection.host}`);
    console.log(`🗄️  Database: ${conn.connection.name}`);

    require('../models');

    console.log('🗺️  Geospatial indexing configured with Well model');
    console.log('📊 Database models loaded: User, Well, Honorarium');

    await require('./seedDevUsers')();

    return conn;
  } catch (error) {
    console.error('❌ MongoDB connection error:', error.message);

    throw error;
  }
};

const disconnectDB = async () => {
  if (mongoose.connection.readyState === 0) return;

  await mongoose.connection.close();

  if (global.__MONGO_MEM_SERVER) {
    try {
      await global.__MONGO_MEM_SERVER.stop();
      global.__MONGO_MEM_SERVER = null;
      console.log('🧹 In-memory MongoDB stopped');
    } catch (e) {
      console.error('Error stopping in-memory MongoDB', e);
    }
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

module.exports = connectDB;
module.exports.disconnectDB = disconnectDB;
