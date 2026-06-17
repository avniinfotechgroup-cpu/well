# Design Document: MoHUA Well Documentation System

## Overview

The MoHUA Well Documentation System is a full-stack application built using the MERN stack (MongoDB, Express.js, React, Node.js) with React Native for mobile functionality. The system enables students to document wells across India using GPS-enabled mobile devices, while faculty mentors review submissions through a web interface, and administrators monitor progress through comprehensive analytics dashboards.

The architecture follows a microservices-inspired approach with clear separation between authentication, data management, media handling, and AI analysis services. The system is designed to handle 10,000+ well submissions with real-time geospatial queries and automated duplicate detection.

## Architecture

### System Architecture Diagram

```mermaid
graph TB
    subgraph "Client Applications"
        MA[Mobile App<br/>React Native]
        WA[Web App<br/>React.js]
    end
    
    subgraph "API Gateway & Load Balancer"
        LB[Load Balancer]
        AG[API Gateway]
    end
    
    subgraph "Backend Services"
        AS[Auth Service<br/>JWT + Role Management]
        WS[Well Service<br/>CRUD + Geospatial]
        MS[Media Service<br/>Upload + Storage]
        AIS[AI Service<br/>Analysis + ML]
        NS[Notification Service<br/>Email + Push]
    end
    
    subgraph "Data Layer"
        DB[(MongoDB<br/>2dsphere Index)]
        CS[Cloud Storage<br/>S3/Azure]
        CACHE[(Redis Cache)]
    end
    
    subgraph "External Services"
        EXT[Internship API]
        GEO[Geocoding API]
        AI[AI/ML Platform]
    end
    
    MA --> LB
    WA --> LB
    LB --> AG
    AG --> AS
    AG --> WS
    AG --> MS
    AG --> AIS
    AG --> NS
    
    AS --> DB
    AS --> EXT
    WS --> DB
    WS --> CACHE
    MS --> CS
    AIS --> AI
    NS --> DB
    
    WS --> GEO
    AIS --> CS
```

### Technology Stack

**Backend:**
- Node.js with Express.js framework
- MongoDB with Mongoose ODM
- JWT for authentication
- Multer for file upload handling
- Sharp for image compression
- Redis for caching and session management

**Web Frontend:**
- React.js with Vite build tool
- TailwindCSS for styling
- Axios for HTTP requests
- React Router for navigation
- Recharts for analytics visualization
- React Hook Form for form management

**Mobile Frontend:**
- React Native with Expo framework
- Expo Location for GPS functionality
- Expo ImagePicker and Camera for media capture
- Expo SecureStore for token storage
- React Hook Form for form validation

## Components and Interfaces

### Authentication Service

**Purpose:** Handles user authentication, authorization, and role management.

**Key Components:**
- `AuthController`: Manages login/logout endpoints
- `JWTMiddleware`: Validates tokens and extracts user context
- `RoleMiddleware`: Enforces role-based access control
- `PasswordService`: Handles password hashing and validation

**Interfaces:**
```typescript
interface AuthRequest {
  email: string;
  password: string;
}

interface AuthResponse {
  token: string;
  user: {
    id: string;
    email: string;
    role: UserRole;
    institutionId: string;
  };
  internshipData: ExternalInternshipData;
}

interface JWTPayload {
  userId: string;
  role: UserRole;
  institutionId: string;
  iat: number;
  exp: number;
}
```

### Well Management Service

**Purpose:** Handles CRUD operations for well records with geospatial capabilities.

**Key Components:**
- `WellController`: REST API endpoints for well operations
- `GeospatialService`: Handles location-based queries and duplicate detection
- `ValidationService`: Validates well data and enforces business rules
- `DuplicateDetector`: Combines coordinate and AI-based duplicate detection

**Interfaces:**
```typescript
interface WellRecord {
  _id: ObjectId;
  studentId: ObjectId;
  mentorId: ObjectId;
  location: {
    type: "Point";
    coordinates: [number, number]; // [longitude, latitude]
  };
  address: string;
  state: string;
  district: string;
  urbanArea: string;
  pincode: string;
  operationalStatus: OperationalStatus;
  depth: number;
  waterLevel: number;
  wellType: WellType;
  primaryUsage: Usage;
  ownership: Ownership;
  lastMaintenance: Date;
  riskIndicators: RiskIndicator[];
  images: string[]; // Array of 4 image URLs
  reelUrl: string;
  aiAnalysis: {
    wellTypePrediction: string;
    conditionPrediction: number;
    duplicationScore: number;
  };
  mentorApprovalStatus: ApprovalStatus;
  mentorRemarks?: string;
  createdAt: Date;
}

interface GeospatialQuery {
  center: [number, number];
  radius: number;
  maxResults?: number;
}
```

### Media Management Service

**Purpose:** Handles file uploads, storage, and retrieval with validation and compression.

**Key Components:**
- `MediaController`: File upload endpoints
- `StorageAdapter`: Abstraction layer for S3/Azure storage
- `ImageProcessor`: Handles compression and validation
- `GeoTagValidator`: Ensures images contain proper location metadata

**Interfaces:**
```typescript
interface MediaUploadRequest {
  files: File[];
  wellId: string;
  location: {
    latitude: number;
    longitude: number;
  };
}

interface MediaUploadResponse {
  imageUrls: string[];
  reelUrl?: string;
  compressionStats: {
    originalSize: number;
    compressedSize: number;
    compressionRatio: number;
  };
}

interface StorageConfig {
  provider: 'S3' | 'Azure';
  bucket: string;
  region: string;
  credentials: {
    accessKey: string;
    secretKey: string;
  };
}
```

### AI Analysis Service

**Purpose:** Provides machine learning capabilities for well classification and duplicate detection.

**Key Components:**
- `AIController`: Endpoints for triggering analysis
- `WellClassifier`: Predicts well type and condition from images
- `DuplicationAnalyzer`: Calculates similarity scores between wells
- `ModelManager`: Handles ML model loading and versioning

**Interfaces:**
```typescript
interface AIAnalysisRequest {
  wellId: string;
  imageUrls: string[];
  metadata: {
    location: [number, number];
    reportedWellType: string;
    depth: number;
  };
}

interface AIAnalysisResponse {
  wellTypePrediction: {
    type: string;
    confidence: number;
  };
  conditionPrediction: {
    score: number; // 0-100
    factors: string[];
  };
  duplicationScore: {
    score: number; // 0-1
    similarWells: string[];
  };
}
```

## Data Models

### User Model
```typescript
interface User {
  _id: ObjectId;
  name: string;
  email: string;
  password: string; // bcrypt hashed
  role: 'student' | 'mentor' | 'admin' | 'superadmin';
  institutionId: string;
  wellsSubmitted: number;
  createdAt: Date;
  lastLogin?: Date;
  isActive: boolean;
}
```

### Well Model
```typescript
interface Well {
  _id: ObjectId;
  studentId: ObjectId;
  mentorId: ObjectId;
  
  // Location data
  geoLocation: {
    type: "Point";
    coordinates: [number, number];
  };
  address: string;
  state: string;
  district: string;
  urbanArea: string;
  pincode: string;
  
  // Well characteristics
  operationalStatus: 'functional' | 'non-functional' | 'partially-functional';
  depth: number; // in meters
  waterLevel: number; // in meters
  wellType: 'bore' | 'dug' | 'tube' | 'artesian';
  primaryUsage: 'domestic' | 'irrigation' | 'industrial' | 'commercial';
  ownership: 'private' | 'community' | 'government';
  lastMaintenance: Date;
  
  // Risk assessment
  riskIndicators: ('pollution' | 'encroachment' | 'industrial' | 'waste')[];
  
  // Media
  images: string[]; // Array of exactly 4 URLs
  reelUrl: string;
  
  // AI Analysis
  aiAnalysis: {
    wellTypePrediction: string;
    conditionPrediction: number;
    duplicationScore: number;
    analysisDate: Date;
  };
  
  // Approval workflow
  mentorApprovalStatus: 'pending' | 'approved' | 'rejected';
  mentorRemarks?: string;
  approvalDate?: Date;
  
  // Community notes
  communityNotes: string;
  
  // Metadata
  createdAt: Date;
  updatedAt: Date;
}

// MongoDB Index
db.wells.createIndex({ "geoLocation": "2dsphere" });
db.wells.createIndex({ "studentId": 1, "createdAt": -1 });
db.wells.createIndex({ "mentorId": 1, "mentorApprovalStatus": 1 });
```

### Honorarium Model
```typescript
interface Honorarium {
  _id: ObjectId;
  userId: ObjectId;
  userRole: 'student' | 'mentor';
  amount: number;
  wellId?: ObjectId; // For student payments
  batchId?: string; // For mentor payments (10 students)
  status: 'pending' | 'processed' | 'paid';
  generatedAt: Date;
  processedAt?: Date;
}
```

Now I need to use the prework tool to analyze the acceptance criteria before writing the correctness properties section.

<function_calls>
<invoke name="prework">
<parameter name="featureName">mohua-well-documentation

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

After analyzing the acceptance criteria, I've identified several key properties that can be combined for comprehensive testing while eliminating redundancy:

### Property Reflection

Many of the individual acceptance criteria can be consolidated into broader properties that provide more comprehensive validation:

- Authentication properties (1.1-1.6) can be combined into comprehensive authentication and authorization properties
- Dashboard calculation properties (2.1, 3.1, 4.1) can be unified into a general dashboard accuracy property
- Media validation properties (2.7, 2.8, 6.2) can be combined into comprehensive media validation
- Duplicate detection properties (4.4, 5.4, 7.4) can be unified into a single comprehensive duplicate detection property
- Geographic validation properties (5.2, 5.3) can be combined into coordinate validation
- Security properties (9.1-9.6) can be consolidated into comprehensive security validation

### Core Properties

**Property 1: Authentication and Authorization Integrity**
*For any* valid user credentials and role combination, authentication should return a properly formatted JWT token with correct role information, and all subsequent requests with that token should be authorized according to the user's role permissions.
**Validates: Requirements 1.1, 1.4, 1.5, 9.1, 9.2**

**Property 2: Business Rule Enforcement**
*For any* student or mentor, the system should enforce maximum limits (5 wells per student, 10 students per mentor) and prevent violations of these constraints.
**Validates: Requirements 2.2, 3.2**

**Property 3: Well Submission Workflow Integrity**
*For any* well submission, all mandatory fields must be validated, data must be saved with pending status, and AI analysis must be automatically triggered.
**Validates: Requirements 2.5, 2.9, 7.1**

**Property 4: Media Upload Validation**
*For any* media upload, the system should require exactly 4 geo-tagged images and 1 reel, validate file sizes under 10MB, apply compression, and ensure geo-tags match reported location.
**Validates: Requirements 2.7, 2.8, 6.2, 6.3**

**Property 5: Geospatial Data Integrity**
*For any* location data, coordinates should be stored in GeoJSON Point format, validated to fall within Indian boundaries, and indexed for efficient geospatial queries.
**Validates: Requirements 5.1, 5.2, 5.3**

**Property 6: Duplicate Detection Accuracy**
*For any* pair of wells, the system should detect duplicates using both coordinate proximity (50-meter radius) and AI similarity analysis, combining both methods for comprehensive detection.
**Validates: Requirements 4.4, 5.4, 7.4**

**Property 7: Approval Workflow Consistency**
*For any* well approval or rejection, the system should update status correctly, require remarks for rejections, mark approved wells as honorarium-eligible, and send appropriate notifications.
**Validates: Requirements 3.4, 3.5, 3.6**

**Property 8: Honorarium Calculation Accuracy**
*For any* approved well, students should receive ₹200, and mentors should receive ₹2000 when they have 10 students with approved wells, with all calculations properly tracked and audited.
**Validates: Requirements 8.1, 8.2, 8.5**

**Property 9: Dashboard and Analytics Accuracy**
*For any* user dashboard or admin analytics view, all displayed metrics should accurately reflect the current database state, including progress calculations, geographic distributions, and financial summaries.
**Validates: Requirements 2.1, 3.1, 4.1, 4.2, 4.5**

**Property 10: Security and Input Validation**
*For any* user input or file upload, the system should validate, sanitize, and secure all data to prevent injection attacks, enforce file type restrictions, and protect against malicious content.
**Validates: Requirements 9.3, 9.4, 9.5, 9.6**

**Property 11: AI Analysis Integration**
*For any* well submission, the AI service should return predictions for well type, condition score, and duplication probability with confidence scores, and results should be stored correctly for mentor review.
**Validates: Requirements 7.2, 7.3, 7.5**

**Property 12: Data Export and Reporting**
*For any* export request, the system should generate accurate CSV/Excel files that match database content and provide comprehensive honorarium reports by institution, student, and mentor.
**Validates: Requirements 4.6, 8.3, 8.4**

## Error Handling

### Error Categories and Responses

**Authentication Errors:**
- Invalid credentials: Return 401 with clear error message
- Expired tokens: Return 401 and trigger re-authentication flow
- Insufficient permissions: Return 403 with role requirement details

**Validation Errors:**
- Missing required fields: Return 400 with field-specific error messages
- Invalid data formats: Return 400 with format requirements
- Business rule violations: Return 422 with constraint explanation

**Geospatial Errors:**
- Invalid coordinates: Return 400 with valid range requirements
- Geocoding failures: Fallback to manual address entry with warning
- Duplicate detection: Return 409 with similar well details

**Media Upload Errors:**
- File size exceeded: Return 413 with compression suggestion
- Invalid file types: Return 415 with supported format list
- Missing geo-tags: Return 422 with re-capture requirement

**External Service Errors:**
- Internship API failures: Cache last known data, retry with exponential backoff
- AI service unavailable: Queue analysis for later processing
- Storage service errors: Retry upload with different endpoint

**Database Errors:**
- Connection failures: Implement circuit breaker pattern
- Query timeouts: Optimize queries and add appropriate indexes
- Constraint violations: Return meaningful error messages

### Error Recovery Strategies

**Graceful Degradation:**
- AI analysis failures don't block well submission
- Geocoding failures allow manual address entry
- Media compression failures allow original file storage

**Retry Mechanisms:**
- Exponential backoff for external API calls
- Queue-based retry for AI analysis
- Circuit breaker for database connections

**User Experience:**
- Clear, actionable error messages
- Progress indicators for long-running operations
- Offline capability for mobile app with sync when online

## Testing Strategy

### Dual Testing Approach

The system requires both unit testing and property-based testing to ensure comprehensive coverage:

**Unit Tests:** Verify specific examples, edge cases, and error conditions
**Property Tests:** Verify universal properties across all inputs

Together, these approaches provide comprehensive coverage where unit tests catch concrete bugs and property tests verify general correctness.

### Property-Based Testing Configuration

**Framework Selection:**
- **Backend (Node.js):** fast-check library for property-based testing
- **Frontend (React):** @fast-check/jest for component property testing
- **Mobile (React Native):** fast-check with Jest for business logic testing

**Test Configuration:**
- Minimum 100 iterations per property test (due to randomization)
- Each property test must reference its design document property
- Tag format: **Feature: mohua-well-documentation, Property {number}: {property_text}**

### Testing Implementation Strategy

**Authentication Testing:**
- Unit tests: Specific login scenarios, token validation edge cases
- Property tests: Authentication integrity across all valid credential combinations

**Geospatial Testing:**
- Unit tests: Specific coordinate validation, boundary edge cases
- Property tests: GeoJSON format compliance, coordinate validation across all inputs

**Media Upload Testing:**
- Unit tests: File size limits, specific compression scenarios
- Property tests: Media validation across all file types and sizes

**Business Logic Testing:**
- Unit tests: Specific honorarium calculations, approval workflows
- Property tests: Business rule enforcement across all user combinations

**AI Integration Testing:**
- Unit tests: Specific AI response handling, error scenarios
- Property tests: AI analysis workflow across all well submissions

**Database Testing:**
- Unit tests: Specific query scenarios, index usage
- Property tests: Data integrity across all CRUD operations

### Test Data Management

**Property Test Generators:**
- Smart generators that constrain to valid input spaces
- Realistic data generation for coordinates within India
- Valid file generation for media upload testing
- User role and permission combination generators

**Test Environment:**
- Isolated test database with geospatial indexes
- Mock external services (Internship API, AI service)
- Configurable storage backends for testing
- Automated test data cleanup and reset

### Performance and Load Testing

**Geospatial Query Performance:**
- Test query performance with 10,000+ well records
- Validate 2dsphere index effectiveness
- Monitor query execution times under load

**Media Upload Performance:**
- Test concurrent file uploads
- Validate compression performance
- Monitor storage service response times

**API Performance:**
- Load testing for authentication endpoints
- Stress testing for well submission workflows
- Performance monitoring for dashboard analytics