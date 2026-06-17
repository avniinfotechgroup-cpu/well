// Jest setup file for global test configuration
require('dotenv').config({ path: '.env.test' })

// Set test environment variables
process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'test-jwt-secret-key-for-testing-only'
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27017/mohua_wells_test'
process.env.STORAGE_PROVIDER = 'LOCAL'
process.env.UPLOAD_PATH = './uploads/test'

// Increase timeout for integration tests
jest.setTimeout(30000)

// Mock external services for testing
jest.mock('../services/aiAnalysisService', () => ({
  analyzeWell: jest.fn().mockResolvedValue({
    wellType: 'Borewell',
    condition: 'Good',
    confidence: 0.85,
    duplicateScore: 0.1
  }),
  checkDuplicates: jest.fn().mockResolvedValue([])
}))

// Suppress console output during tests unless debugging
if (!process.env.DEBUG_TESTS) {
  global.console = {
    ...console,
    log: jest.fn(),
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn()
  }
}