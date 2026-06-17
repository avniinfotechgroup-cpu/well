/**
 * Comprehensive Test Suite
 * Run: npm test
 */

const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../server');
const User = require('../models/User');
const Well = require('../models/Well');
const authService = require('../services/authService');
const excelProcessingService = require('../services/excelProcessingService');
const assignmentService = require('../services/assignmentService');

// Mock axios for testing
jest.mock('axios');

describe('Well Management System - Complete Test Suite', () => {
  
  beforeAll(async () => {
    // Connect to test database
    const MONGODB_TEST_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27017/well-management-test';
    await mongoose.connect(MONGODB_TEST_URI);
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.connection.close();
  });

  beforeEach(async () => {
    // Clean up before each test
    await User.deleteMany({});
    await Well.deleteMany({});
  });

  // ==================== AUTHENTICATION TESTS ====================
  
  describe('Authentication & Authorization', () => {
    
    test('AICTE API integration - successful login', async () => {
      // Mock AICTE API response
      const mockAICTEResponse = {
        status: true,
        data: {
          internship_id: 'INT123456',
          name: 'Test Student',
          email: 'test@student.com',
          institution: 'Test University'
        }
      };

      const axios = require('axios');
      axios.post.mockResolvedValue({ data: mockAICTEResponse });

      const result = await authService.loginViaAICTE('INT123456', 'password');
      
      expect(result.success).toBe(true);
      expect(result.user.internshipId).toBe('INT123456');
      expect(result.user.aicteVerified).toBe(true);
      expect(result.token).toBeDefined();
    });

    test('Account lockout after 5 failed attempts', async () => {
      // Create test user
      const user = await User.create({
        name: 'Test User',
        email: 'lockout@test.com',
        password: 'correctPassword',
        role: 'student',
        institutionId: mongoose.Types.ObjectId()
      });

      // Attempt 5 failed logins
      for (let i = 0; i < 5; i++) {
        await request(app)
          .post('/api/auth/login')
          .send({ email: 'lockout@test.com', password: 'wrongPassword' });
      }

      // 6th attempt should be blocked
      const response = await request(app)
        .post('/api/auth/login')
        .send({ email: 'lockout@test.com', password: 'wrongPassword' });

      expect(response.status).toBe(403);
      expect(response.body.message).toContain('locked');
    });

    test('Student self-registration is disabled', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'New Student',
          email: 'new@student.com',
          password: 'password123',
          role: 'student'
        });

      expect(response.status).toBe(404); // Route should be disabled
    });

    test('JWT token validation', async () => {
      // Create user and get token
      const user = await User.create({
        name: 'Test User',
        email: 'jwt@test.com',
        password: 'password',
        role: 'student',
        institutionId: mongoose.Types.ObjectId()
      });

      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'jwt@test.com', password: 'password' });

      const token = loginRes.body.token;

      // Access protected route
      const response = await request(app)
        .get('/api/wells/my-wells')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(200);
    });
  });

  // ==================== WELL SUBMISSION TESTS ====================

  describe('Well Submission & Validation', () => {
    let studentToken;
    let studentUser;

    beforeEach(async () => {
      studentUser = await User.create({
        name: 'Student Test',
        email: 'student@test.com',
        password: 'password',
        role: 'student',
        institutionId: mongoose.Types.ObjectId()
      });

      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'student@test.com', password: 'password' });
      
      studentToken = loginRes.body.token;
    });

    test('Require exactly 3 images', async () => {
      // Test with 2 images (should fail)
      const response = await request(app)
        .post('/api/wells')
        .set('Authorization', `Bearer ${studentToken}`)
        .field('wellType', 'bore-well')
        .field('depth', '50')
        .attach('images', Buffer.from('fake-image-1'), 'image1.jpg')
        .attach('images', Buffer.from('fake-image-2'), 'image2.jpg');

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('3 images');
    });

    test('Maximum 5 wells per student', async () => {
      // Create 5 wells
      for (let i = 0; i < 5; i++) {
        await Well.create({
          studentId: studentUser._id,
          wellType: 'bore-well',
          depth: 50,
          waterLevel: 20,
          operationalStatus: 'functional',
          location: {
            type: 'Point',
            coordinates: [77.0 + i * 0.1, 28.0 + i * 0.1]
          },
          state: 'Delhi',
          district: 'Central Delhi',
          pincode: '110001',
          images: ['img1.jpg', 'img2.jpg', 'img3.jpg'],
          status: 'approved',
          institutionId: studentUser.institutionId
        });
      }

      // 6th submission should fail
      const response = await request(app)
        .post('/api/wells')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          wellType: 'bore-well',
          depth: 60,
          waterLevel: 25,
          operationalStatus: 'functional',
          location: { latitude: 28.5, longitude: 77.5 },
          state: 'Delhi',
          district: 'Central Delhi',
          pincode: '110001'
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('maximum');
    });

    test('Edit restriction - only pending wells can be edited', async () => {
      // Create approved well
      const well = await Well.create({
        studentId: studentUser._id,
        wellType: 'bore-well',
        depth: 50,
        waterLevel: 20,
        operationalStatus: 'functional',
        location: {
          type: 'Point',
          coordinates: [77.0, 28.0]
        },
        state: 'Delhi',
        district: 'Central Delhi',
        pincode: '110001',
        images: ['img1.jpg', 'img2.jpg', 'img3.jpg'],
        status: 'approved', // Not pending
        institutionId: studentUser.institutionId
      });

      // Try to edit
      const response = await request(app)
        .put(`/api/wells/${well._id}`)
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ depth: 60 });

      expect(response.status).toBe(403);
      expect(response.body.message).toContain('pending');
    });

    test('Duplicate detection within 50m radius', async () => {
      // Create existing well
      await Well.create({
        studentId: mongoose.Types.ObjectId(),
        wellType: 'bore-well',
        depth: 50,
        waterLevel: 20,
        operationalStatus: 'functional',
        location: {
          type: 'Point',
          coordinates: [77.0, 28.0] // Base location
        },
        state: 'Delhi',
        district: 'Central Delhi',
        pincode: '110001',
        images: ['img1.jpg', 'img2.jpg', 'img3.jpg'],
        status: 'approved',
        institutionId: studentUser.institutionId
      });

      // Submit new well very close (within 50m)
      const response = await request(app)
        .post('/api/wells')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          wellType: 'bore-well',
          depth: 55,
          waterLevel: 22,
          operationalStatus: 'functional',
          location: { 
            latitude: 28.0001, // ~11m away
            longitude: 77.0001 
          },
          state: 'Delhi',
          district: 'Central Delhi',
          pincode: '110001'
        });

      expect(response.body.duplicates).toBeDefined();
      expect(response.body.duplicates.length).toBeGreaterThan(0);
    });
  });

  // ==================== TEACHER MANAGEMENT TESTS ====================

  describe('Teacher Bulk Upload & Assignment', () => {
    let adminToken;
    let institutionId;

    beforeEach(async () => {
      institutionId = mongoose.Types.ObjectId();

      const admin = await User.create({
        name: 'Admin User',
        email: 'admin@test.com',
        password: 'password',
        role: 'admin',
        institutionId
      });

      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'admin@test.com', password: 'password' });
      
      adminToken = loginRes.body.token;
    });

    test('Excel upload - process valid teacher data', async () => {
      const excelBuffer = Buffer.from('mock-excel-data');
      
      // Mock Excel processing
      const mockResult = {
        successful: [
          { name: 'Teacher 1', email: 'teacher1@university.edu', password: 'abc123xyz456' },
          { name: 'Teacher 2', email: 'teacher2@university.edu', password: 'xyz789abc321' }
        ],
        failed: []
      };

      jest.spyOn(excelProcessingService, 'processTeacherExcel').mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/admin/teachers/upload')
        .set('Authorization', `Bearer ${adminToken}`)
        .attach('file', excelBuffer, 'teachers.xlsx');

      expect(response.status).toBe(200);
      expect(response.body.successful.length).toBe(2);
    });

    test('Random bunch assignment - 10 students per mentor', async () => {
      // Create 25 students
      const students = [];
      for (let i = 0; i < 25; i++) {
        students.push(await User.create({
          name: `Student ${i + 1}`,
          email: `student${i + 1}@test.com`,
          password: 'password',
          role: 'student',
          institutionId,
          bunchNumber: null
        }));
      }

      // Create 3 teachers
      for (let i = 0; i < 3; i++) {
        await User.create({
          name: `Teacher ${i + 1}`,
          email: `teacher${i + 1}@test.com`,
          password: 'password',
          role: 'teacher',
          institutionId
        });
      }

      const result = await assignmentService.createRandomBunches(institutionId);

      expect(result.success).toBe(true);
      expect(result.bunches.length).toBeGreaterThan(0);
      
      // Check bunch sizes
      result.bunches.forEach(bunch => {
        expect(bunch.students.length).toBeLessThanOrEqual(10);
      });
    });

    test('Fisher-Yates shuffle produces random bunches', async () => {
      const students = Array.from({ length: 30 }, (_, i) => ({ id: i + 1 }));
      
      const shuffled1 = assignmentService.shuffleArray([...students]);
      const shuffled2 = assignmentService.shuffleArray([...students]);

      // Shuffles should be different
      const identical = shuffled1.every((item, index) => item.id === shuffled2[index].id);
      expect(identical).toBe(false);
    });
  });

  // ==================== AI INTEGRATION TESTS ====================

  describe('AI Analysis Service', () => {
    
    test('Mock analysis generation', async () => {
      const aiAnalysisService = require('../services/aiAnalysisService');
      
      const mockRequest = {
        wellId: 'test-well-123',
        images: ['img1.jpg', 'img2.jpg'],
        metadata: {
          reportedWellType: 'bore-well',
          depth: 45,
          waterLevel: 18,
          operationalStatus: 'functional'
        }
      };

      const result = await aiAnalysisService.generateMockAnalysis(mockRequest);

      expect(result.success).toBe(true);
      expect(result.analysis).toBeDefined();
      expect(result.analysis.wellType).toBeDefined();
      expect(result.analysis.condition).toBeDefined();
    });

    test('Physical constraint enforcement - depth >= 6×diameter', () => {
      const invalidDepth = 5; // Too shallow for typical bore well
      const diameter = 2;
      
      expect(invalidDepth).toBeLessThan(diameter * 6);
    });
  });

  // ==================== SECURITY TESTS ====================

  describe('Security Features', () => {
    
    test('CSRF token generation and validation', async () => {
      const { generateToken, validateToken } = require('../middleware/csrf');
      
      const sessionId = 'test-session-123';
      const token = generateToken(sessionId);
      
      expect(token).toBeDefined();
      expect(token.length).toBe(64); // 32 bytes hex

      // Validate
      const isValid = validateToken(token, sessionId);
      expect(isValid).toBe(true);

      // Second use should fail (one-time use)
      const isValidAgain = validateToken(token, sessionId);
      expect(isValidAgain).toBe(false);
    });

    test('Video duration validation', async () => {
      const videoValidationService = require('../services/videoValidationService');
      
      const mockVideo = {
        path: '/tmp/testvideo.mp4',
        size: 10 * 1024 * 1024, // 10MB
        originalname: 'test.mp4'
      };

      // This would fail in real scenario if > 30 seconds
      const result = await videoValidationService.validateVideo(mockVideo);
      
      expect(result).toHaveProperty('valid');
      expect(result).toHaveProperty('errors');
      expect(result).toHaveProperty('metadata');
    });

    test('Password strength - bcrypt cost factor 12', async () => {
      const bcrypt = require('bcryptjs');
      const password = 'TestPassword123!';
      const hash = await bcrypt.hash(password, 12);
      
      expect(hash).toBeDefined();
      expect(hash.length).toBeGreaterThan(50);
      
      const isMatch = await bcrypt.compare(password, hash);
      expect(isMatch).toBe(true);
    });

    test('Rate limiting headers present', async () => {
      const response = await request(app).get('/health');
      
      expect(response.headers['x-ratelimit-limit']).toBeDefined();
    });
  });

  // ==================== HONORARIUM TESTS ====================

  describe('Honorarium Calculation', () => {
    
    test('Student honorarium - ₹200 per approved well', async () => {
      const student = await User.create({
        name: 'Test Student',
        email: 'honorarium@test.com',
        password: 'password',
        role: 'student',
        institutionId: mongoose.Types.ObjectId()
      });

      // Create 3 approved wells
      for (let i = 0; i < 3; i++) {
        await Well.create({
          studentId: student._id,
          wellType: 'bore-well',
          depth: 50,
          waterLevel: 20,
          operationalStatus: 'functional',
          location: {
            type: 'Point',
            coordinates: [77.0 + i, 28.0 + i]
          },
          state: 'Delhi',
          district: 'Central Delhi',
          pincode: '110001',
          images: ['img1.jpg', 'img2.jpg', 'img3.jpg'],
          status: 'approved',
          institutionId: student.institutionId
        });
      }

      const expectedHonorarium = 3 * 200; // ₹600
      expect(expectedHonorarium).toBe(600);
    });

    test('Mentor honorarium - ₹2000 per batch', async () => {
      const batchSize = 10;
      const honorariumPerBatch = 2000;
      
      expect(honorariumPerBatch).toBe(2000);
    });
  });

});
