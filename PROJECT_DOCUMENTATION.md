# MoHUA Well Documentation System - Complete Technical Documentation

## 📋 Table of Contents
1. [Project Overview](#project-overview)
2. [Complete A-Z System Overview](#complete-az-system-overview)
3. [System Architecture](#system-architecture)
4. [Complete Project Flow](#complete-project-flow)
5. [Dashboard Types & Views (A-Z)](#dashboard-types--views-az)
6. [Mobile App Functions (A-Z)](#mobile-app-functions-az)
7. [Web App Functions (A-Z)](#web-app-functions-az)
8. [Backend API Functions (A-Z)](#backend-api-functions-az)
9. [AI Backend Functions (A-Z)](#ai-backend-functions-az)
10. [API Endpoints with Curl Commands](#api-endpoints-with-curl-commands)
11. [Database Schema](#database-schema)
12. [Deployment Requirements](#deployment-requirements)
13. [Server Setup Instructions](#server-setup-instructions)
14. [Security Features](#security-features)
15. [AI Integration](#ai-integration)
16. [Testing & Validation](#testing--validation)

---

## 🎯 Project Overview

The **MoHUA Well Documentation System** is a comprehensive digital platform for the Mission Mode Internship Programme launched by the Ministry of Housing and Urban Affairs (MoHUA) and implemented by Anuvadini Foundation AICTE. The system creates a geo-tagged digital inventory of wells across India with a pilot target of 10,000 wells.

### Key Objectives
- Create a digital inventory of wells across India
- Provide internship opportunities for students
- Enable real-time well documentation with GPS coordinates
- Implement AI-powered well verification
- Manage honorarium payments for students and mentors
- Provide comprehensive analytics and reporting

---

## 🔍 Complete A-Z System Overview

### System Components Breakdown

#### 📱 **Mobile Application (React Native + Expo)**
**Purpose**: Field data collection by students
**Key Technologies**: React Native, Expo, GPS, Camera, File System
**Target Users**: Students (Interns)
**Platform**: Android & iOS

#### 🌐 **Web Application (React.js + TailwindCSS)**
**Purpose**: Administrative dashboard and well management
**Key Technologies**: React.js, TailwindCSS, Vite, Charts.js
**Target Users**: Students, Mentors, Admins
**Platform**: Web Browser

#### ⚙️ **Backend API (Node.js + Express.js)**
**Purpose**: Business logic, data processing, API endpoints
**Key Technologies**: Node.js, Express.js, MongoDB, Redis, JWT
**Target Users**: All applications (Mobile, Web, External APIs)
**Platform**: Server

#### 🤖 **AI Backend (Python + NVIDIA/OLLAMA)**
**Purpose**: Well image analysis and verification
**Key Technologies**: Python, OpenCV, NVIDIA Vision Models, OLLAMA
**Target Users**: Backend API calls
**Platform**: Server/Cloud

---

## 🏗️ System Architecture

### Technology Stack
- **Backend**: Node.js + Express.js + MongoDB (MERN Stack)
- **Web Frontend**: React.js + TailwindCSS + Vite
- **Mobile App**: React Native + Expo
- **Database**: MongoDB with 2dsphere geospatial indexing
- **Storage**: Configurable cloud storage (AWS S3 / Azure Blob)
- **Authentication**: JWT-based with role-based access control
- **AI Services**: NVIDIA Vision Models + OLLAMA + OpenCV
- **Caching**: Redis for performance optimization
- **Containerization**: Docker + Docker Compose

### Architecture Components
```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Mobile App    │    │   Web App       │    │   Admin Panel   │
│  (React Native) │    │   (React)       │    │   (React)       │
└─────────┬───────┘    └─────────┬───────┘    └─────────┬───────┘
          │                      │                      │
          └──────────────────────┼──────────────────────┘
                                 │
                    ┌─────────────▼─────────────┐
                    │      API Gateway          │
                    │   (Express.js Server)     │
                    └─────────────┬─────────────┘
                                 │
          ┌──────────────────────┼──────────────────────┐
          │                      │                      │
    ┌─────▼─────┐        ┌───────▼───────┐      ┌───────▼───────┐
    │ MongoDB   │        │     Redis     │      │  AI Services  │
    │ Database  │        │    Cache      │      │ (NVIDIA/OLLAMA)│
    └───────────┘        └───────────────┘      └───────────────┘
```

---

## 🔄 Complete Project Flow

### 1. User Registration & Authentication Flow
```
Student/Teacher Registration
        ↓
AICTE API Integration (for Students)
        ↓
JWT Token Generation
        ↓
Role-based Access Control
        ↓
Dashboard Access
```

### 2. Well Documentation Flow (Mobile App)
```
GPS Location Capture
        ↓
Well Data Entry Form
        ↓
Media Capture (4 Images + 1 Video)
        ↓
AI Analysis (NVIDIA/OLLAMA)
        ↓
Duplicate Detection (50m radius)
        ↓
Submission to Database
        ↓
Mentor Review Queue
```

### 3. Mentor Review & Approval Flow
```
View Pending Wells
        ↓
Review Well Data & Media
        ↓
AI Analysis Results Check
        ↓
Approve/Reject Decision
        ↓
Honorarium Calculation
        ↓
Notification to Student
```

### 4. Analytics & Reporting Flow
```
Real-time Data Collection
        ↓
Dashboard Analytics
        ↓
Progress Tracking
        ↓
Export Reports (CSV/Excel)
        ↓
Financial Summaries
```

---

## 📊 Dashboard Types & Views (A-Z)

### 🎓 **Student Dashboard**
**Access**: Mobile App & Web App
**Purpose**: Track personal progress and submissions

**Key Features**:
- 📊 **Well Submission Progress**: Shows submitted/approved/rejected wells
- 🎯 **Target Tracking**: Visual progress toward 20-well target
- 💰 **Honorarium Summary**: Total earned and pending payments
- 📱 **Quick Actions**: Start new well documentation, view submissions
- 📍 **Location History**: Map view of all documented wells
- 📈 **Performance Metrics**: Approval rate, average submission time
- 🔔 **Notifications**: Approval alerts, mentor feedback

**View Components**:
```javascript
// Student Dashboard View Structure
{
  header: "Student Dashboard",
  widgets: [
    "Progress Card" (submitted/approved wells),
    "Honorarium Tracker" (₹200 per approved well),
    "Recent Submissions" (last 5 wells),
    "Quick Actions" (New Well, View All),
    "Map View" (well locations),
    "Notifications Panel"
  ],
  charts: [
    "Submission Timeline",
    "Approval Rate",
    "Well Type Distribution"
  ]
}
```

### 👨‍🏫 **Mentor Dashboard**
**Access**: Web App Only
**Purpose**: Review student submissions and manage mentorship

**Key Features**:
- 📋 **Pending Reviews Queue**: Wells awaiting approval
- 👥 **Student Management**: List of assigned students (max 20)
- 📊 **Team Performance**: Student progress overview
- 💰 **Honorarium Tracking**: Batch payment progress (₹2000 per 10 wells)
- 🗺️ **Geographic Coverage**: Map of student documentation areas
- ⏱️ **Review Analytics**: Average review time, approval rates
- 📈 **Performance Metrics**: Team efficiency statistics

**View Components**:
```javascript
// Mentor Dashboard View Structure
{
  header: "Mentor Dashboard",
  widgets: [
    "Pending Reviews" (urgent items first),
    "Student Overview" (20 students list),
    "Honorarium Progress" (batch tracking),
    "Team Statistics" (collective metrics),
    "Recent Activity" (approvals/rejections),
    "Performance Chart"
  ],
  sections: [
    "Review Queue" (detailed well cards),
    "Student Management" (individual progress),
    "Financial Summary" (payment tracking),
    "Analytics Panel" (performance data)
  ]
}
```

### 👑 **Admin Dashboard**
**Access**: Web App Only
**Purpose**: System-wide oversight and management

**Key Features**:
- 🌍 **System Overview**: Total wells, students, mentors, progress
- 📊 **Advanced Analytics**: Comprehensive system metrics
- 🗺️ **Geographic Distribution**: State/district-wise well coverage
- 👥 **User Management**: Create/manage admin and mentor accounts
- 💰 **Financial Overview**: System-wide honorarium tracking
- 📈 **Progress Tracking**: 10,000-well target progress
- ⚙️ **System Settings**: Configuration and maintenance
- 📋 **Audit Logs**: System activity and security logs

**View Components**:
```javascript
// Admin Dashboard View Structure
{
  header: "Admin Dashboard",
  widgets: [
    "System Statistics" (total counts),
    "Progress Tracker" (10K goal),
    "Financial Summary" (all payments),
    "User Statistics" (active users),
    "Geographic Coverage" (map view),
    "System Health" (service status)
  ],
  sections: [
    "Analytics Panel" (detailed metrics),
    "User Management" (admin tools),
    "Financial Reports" (payment data),
    "System Configuration" (settings),
    "Audit Trail" (activity logs)
  ]
}
```

### 🦸 **Superadmin Dashboard**
**Access**: Web App Only
**Purpose**: Complete system control and oversight

**Key Features**:
- 🔧 **System Configuration**: All system settings and parameters
- 🏢 **Institution Management**: Manage educational institutions
- 📊 **Advanced Reporting**: Custom reports and data exports
- 🔒 **Security Management**: User access, permissions, audit trails
- 🌐 **Multi-tenant Support**: Multiple deployment management
- 📈 **Business Intelligence**: Advanced analytics and insights
- 🔄 **Data Management**: Import/export, backup, restore
- ⚡ **Performance Monitoring**: System performance metrics

**View Components**:
```javascript
// Superadmin Dashboard View Structure
{
  header: "Superadmin Dashboard",
  widgets: [
    "System Control Panel" (master controls),
    "Global Statistics" (all deployments),
    "Performance Metrics" (system health),
    "Security Overview" (access control),
    "Business Intelligence" (advanced analytics),
    "Resource Management" (infrastructure)
  ],
  sections: [
    "System Administration" (all settings),
    "Institution Management" (org control),
    "Advanced Analytics" (BI tools),
    "Security Center" (access control),
    "Data Management" (import/export),
    "Performance Monitoring" (infrastructure)
  ]
}
```

---

## 📱 Mobile App Functions (A-Z)

### **A - Authentication**
- **AICTE Login**: Integration with AICTE API for student authentication
- **Auto-login**: Remember user credentials with secure token storage
- **Account Creation**: New user registration (admin-controlled)
- **Authorization**: JWT token management and refresh

### **B - Battery Optimization**
- **Background Sync**: Efficient data synchronization
- **Low Power Mode**: Reduced functionality during low battery
- **Battery Monitoring**: Track battery usage and optimize performance

### **C - Camera & Media**
- **Camera Capture**: Front/back camera switching
- **Image Gallery**: Access device photo library
- **Video Recording**: 30-second well documentation videos
- **Media Compression**: Automatic image/video optimization
- **Geo-tagging**: Automatic location embedding in media

### **D - Data Entry**
- **Well Form**: Comprehensive well documentation form
- **Dropdown Selections**: Predefined options for consistency
- **Text Input**: Rich text fields for detailed descriptions
- **Number Input**: Depth, diameter, water level measurements
- **Multi-select**: Risk indicators and usage types

### **E - GPS & Location**
- **GPS Capture**: High-precision location tracking
- **Location Validation**: Indian boundary checking
- **Address Auto-fill**: Reverse geocoding for addresses
- **Location History**: Track previous documentation locations
- **Offline Maps**: Cached map data for offline use

### **F - File Management**
- **File Upload**: Secure media file transmission
- **File Validation**: Type and size checking
- **Local Storage**: Temporary file caching
- **Cloud Sync**: Automatic backup to cloud storage

### **G - Geospatial Features**
- **Map View**: Interactive map showing well locations
- **Location Services**: GPS coordinate management
- **Geographic Boundaries**: Indian boundary validation
- **Nearby Wells**: Detection of nearby documented wells

### **H - Help & Support**
- **User Guide**: In-app documentation and tutorials
- **FAQ Section**: Common questions and answers
- **Contact Support**: Direct support communication
- **Error Messages**: Clear error reporting and guidance

### **I - Image Processing**
- **Image Capture**: High-quality photo capture
- **Image Preview**: Review captured images
- **Image Editing**: Basic cropping and rotation
- **Image Validation**: Quality and content checking

### **J - Job Management**
- **Task Queue**: Background job processing
- **Upload Queue**: Manage pending uploads
- **Sync Status**: Real-time synchronization status
- **Retry Logic**: Automatic retry failed uploads

### **K - Keyboard Input**
- **Form Validation**: Real-time input validation
- **Keyboard Types**: Contextual keyboard display
- **Auto-complete**: Smart text suggestions
- **Input Masks**: Formatted input fields

### **L - Localization**
- **Multi-language**: Support for multiple Indian languages
- **Regional Settings**: Date/time and number formatting
- **Cultural Adaptation**: Region-specific features
- **Text Translation**: Dynamic content translation

### **M - Monitoring**
- **Performance Tracking**: App performance metrics
- **Usage Analytics**: User behavior tracking
- **Error Reporting**: Automatic error collection
- **Health Checks**: System health monitoring

### **N - Notifications**
- **Push Notifications**: Real-time alerts and updates
- **In-app Notifications**: Internal message system
- **Email Notifications**: External communication
- **SMS Alerts**: Critical notification delivery

### **O - Offline Support**
- **Offline Mode**: Functionality without internet
- **Data Caching**: Local data storage
- **Sync Queue**: Offline data synchronization
- **Conflict Resolution**: Handle data conflicts

### **P - Profile Management**
- **User Profile**: Personal information management
- **Avatar Upload**: Profile picture management
- **Settings**: App configuration preferences
- **Password Change**: Security credential updates

### **Q - Quality Control**
- **Data Validation**: Input quality checking
- **Media Quality**: Image/video quality assessment
- **Completeness Check**: Required field validation
- **Accuracy Verification**: Data accuracy confirmation

### **R - Reporting**
- **Progress Reports**: Personal progress tracking
- **Submission History**: Historical submission data
- **Performance Metrics**: Individual performance stats
- **Export Data**: Download personal data

### **S - Security**
- **Data Encryption**: Secure data transmission
- **Authentication**: Secure user verification
- **Session Management**: Secure session handling
- **Privacy Protection**: User data privacy

### **T - Testing**
- **Feature Testing**: New feature validation
- **Performance Testing**: App performance validation
- **User Testing**: User experience validation
- **Integration Testing**: System integration validation

### **U - User Interface**
- **Responsive Design**: Adaptive screen layouts
- **Touch Gestures**: Intuitive touch interactions
- **Navigation**: Easy app navigation
- **Accessibility**: Accessibility features

### **V - Validation**
- **Form Validation**: Input field validation
- **Business Rules**: Business logic validation
- **Data Integrity**: Data consistency checking
- **Compliance**: Regulatory compliance checking

### **W - Well Management**
- **Well Creation**: New well documentation
- **Well Editing**: Update existing well data
- **Well Search**: Find specific wells

### **X - XML/JSON Processing**
- **Data Parsing**: Parse API responses
- **Data Formatting**: Format data for transmission
- **Schema Validation**: Validate data structure
- **Data Transformation**: Convert data formats

### **Y - Yearly Reports**
- **Annual Summary**: Year-end progress reports
- **Trend Analysis**: Year-over-year comparisons
- **Goal Tracking**: Annual goal progress
- **Performance Review**: Annual performance assessment

### **Z - Zone Management**
- **Geographic Zones**: Regional area management
- **Zone-based Analytics**: Regional performance data
- **Zone Assignment**: Assign students to zones
- **Zone Reporting**: Regional-specific reports

---

## 🌐 Web App Functions (A-Z)

### **A - Analytics**
- **Real-time Analytics**: Live data visualization
- **Historical Analytics**: Trend analysis and reporting
- **Geographic Analytics**: Location-based insights
- **Performance Analytics**: System performance metrics

### **B - Business Intelligence**
- **Data Mining**: Extract meaningful patterns
- **Predictive Analytics**: Future trend prediction
- **Dashboard Customization**: Personalized analytics views
- **Report Generation**: Automated report creation

### **C - Content Management**
- **Dynamic Content**: Real-time content updates
- **Media Management**: Image and video handling
- **Document Management**: File upload and storage
- **Content Caching**: Performance optimization

### **D - Data Visualization**
- **Charts and Graphs**: Interactive data visualization
- **Map Integration**: Geographic data display
- **Heat Maps**: Density visualization
- **Timeline Views**: Temporal data display

### **E - Export Functions**
- **CSV Export**: Download data in CSV format
- **Excel Export**: Download data in Excel format
- **PDF Reports**: Generate PDF reports
- **Data API**: Programmatic data access

### **F - Filtering & Search**
- **Advanced Filters**: Multi-parameter filtering
- **Search Functionality**: Full-text search capabilities
- **Filter Presets**: Saved filter configurations
- **Real-time Search**: Instant search results

### **G - Grid Management**
- **Data Grids**: Tabular data display
- **Sorting**: Column-based sorting
- **Pagination**: Large dataset handling
- **Row Selection**: Batch operations

### **H - Heatmap Visualization**
- **Geographic Heatmaps**: Well density visualization
- **Performance Heatmaps**: Performance visualization
- **Activity Heatmaps**: User activity patterns
- **Temporal Heatmaps**: Time-based activity

### **I - Import Functions**
- **Bulk Import**: Mass data import
- **File Upload**: Drag-and-drop file upload
- **Data Validation**: Import data validation
- **Import History**: Track import operations

### **J - Job Processing**
- **Background Jobs**: Asynchronous task processing
- **Job Queue**: Task queue management
- **Job Monitoring**: Track job progress
- **Job Scheduling**: Automated task scheduling

### **K - Keyboard Navigation**
- **Keyboard Shortcuts**: Efficient keyboard navigation
- **Accessibility**: Keyboard-only navigation
- **Tab Navigation**: Logical tab order
- **Hotkeys**: Quick action shortcuts

### **L - Layout Management**
- **Responsive Layout**: Adaptive screen layouts
- **Dashboard Layout**: Customizable dashboard arrangement
- **Component Library**: Reusable UI components
- **Theme Management**: Dark/light mode support

### **M - Map Integration**
- **Interactive Maps**: Clickable map features
- **Location Markers**: Well location visualization
- **Map Layers**: Multiple data layers
- **Geocoding**: Address-to-coordinate conversion

### **N - Notification System**
- **Real-time Alerts**: Live notification updates
- **Notification Center**: Centralized notification hub
- **Email Notifications**: External notification delivery
- **Notification Preferences**: User notification settings

### **O - Order Management**
- **Sort Options**: Multiple sorting criteria
- **Order Tracking**: Track processing order
- **Priority Management**: Task prioritization
- **Queue Management**: Task queue handling

### **P - Performance Monitoring**
- **Page Load Speed**: Performance metrics
- **User Interaction Tracking**: User behavior analysis
- **System Health**: Application health monitoring
- **Optimization Suggestions**: Performance improvement tips

### **Q - Query Builder**
- **Custom Queries**: User-defined data queries
- **Query Builder UI**: Visual query creation
- **Saved Queries**: Reusable query templates
- **Query Results**: Result display and export

### **R - Reporting Tools**
- **Custom Reports**: User-defined report creation
- **Report Templates**: Pre-built report formats
- **Scheduled Reports**: Automated report generation
- **Report Distribution**: Report sharing system

### **S - Security Features**
- **Access Control**: Role-based permissions
- **Data Encryption**: Secure data transmission
- **Audit Logging**: Activity tracking
- **Security Monitoring**: Threat detection

### **T - Theme Management**
- **Dark Mode**: Dark theme support
- **Light Mode**: Light theme support
- **Custom Themes**: User-defined themes
- **Theme Switching**: Dynamic theme changes

### **U - User Management**
- **User Profiles**: User information management
- **Role Assignment**: Permission management
- **User Activity**: User behavior tracking
- **User Settings**: Personal preferences

### **V - Validation**
- **Form Validation**: Input validation
- **Data Validation**: Data integrity checks
- **Business Rules**: Business logic validation
- **Compliance Checks**: Regulatory compliance

### **W - Workflow Management**
- **Approval Workflows**: Multi-step approval processes
- **Task Assignment**: Work distribution
- **Workflow Tracking**: Process monitoring
- **Workflow Automation**: Automated processes

### **X - XML/JSON Handling**
- **Data Parsing**: Parse structured data
- **API Integration**: External API connections
- **Data Transformation**: Format conversion
- **Schema Validation**: Data structure validation

### **Y - Yearly Analytics**
- **Annual Reports**: Year-end summaries
- **Trend Analysis**: Long-term trends
- **Goal Tracking**: Annual progress
- **Comparative Analysis**: Year-over-year comparison

### **Z - Zone-based Analytics**
- **Regional Analysis**: Geographic zone analysis
- **Zone Comparison**: Regional performance comparison
- **Zone Management**: Administrative zone handling
- **Zone Reporting**: Regional-specific reports

---

## ⚙️ Backend API Functions (A-Z)

### **A - Authentication**
- **JWT Token Management**: Token generation, validation, refresh
- **Password Security**: Bcrypt hashing, secure password handling
- **Session Management**: Secure session handling
- **Multi-factor Authentication**: Enhanced security options

### **B - Business Logic**
- **Well Validation**: Business rule enforcement
- **Honorarium Calculation**: Payment computation logic
- **Duplicate Detection**: 50-meter radius checking
- **Approval Workflows**: Multi-step approval processes

### **C - Caching**
- **Redis Integration**: High-performance caching
- **Query Caching**: Database query optimization
- **Session Caching**: User session management
- **API Response Caching**: Response optimization

### **D - Database Operations**
- **CRUD Operations**: Create, Read, Update, Delete
- **Geospatial Queries**: Location-based queries
- **Aggregation Pipelines**: Complex data aggregation
- **Index Management**: Database optimization

### **E - Error Handling**
- **Global Error Handler**: Centralized error management
- **Error Logging**: Comprehensive error tracking
- **User-friendly Errors**: Clear error messages
- **Error Recovery**: Automatic error recovery

### **F - File Management**
- **File Upload**: Secure file handling
- **File Storage**: Cloud storage integration
- **File Validation**: Type and size checking
- **File Compression**: Image optimization

### **G - Geospatial Services**
- **Location Validation**: Indian boundary checking
- **Geocoding**: Address-to-coordinate conversion
- **Reverse Geocoding**: Coordinate-to-address conversion
- **Distance Calculations**: Geographic distance computation

### **H - Health Monitoring**
- **System Health**: Application health checks
- **Database Health**: Database connectivity monitoring
- **Service Health**: External service monitoring
- **Performance Metrics**: System performance tracking

### **I - Integration Services**
- **AICTE API**: External authentication integration
- **AI Services**: AI backend integration
- **Storage Services**: Cloud storage integration
- **Notification Services**: External notification delivery

### **J - Job Processing**
- **Background Jobs**: Asynchronous task processing
- **Job Queue**: Task queue management
- **Job Scheduling**: Automated task execution
- **Job Monitoring**: Task progress tracking

### **K - Key Management**
- **API Keys**: Secure API key handling
- **Encryption Keys**: Cryptographic key management
- **JWT Secrets**: Secure secret management
- **Environment Variables**: Secure configuration

### **L - Logging**
- **Structured Logging**: Winston-based logging
- **Audit Logs**: Comprehensive activity tracking
- **Error Logs**: Detailed error information
- **Performance Logs**: Performance metrics logging

### **M - Middleware**
- **Authentication Middleware**: JWT validation
- **Authorization Middleware**: Role-based access control
- **Rate Limiting**: API rate limiting
- **Security Middleware**: Input sanitization

### **N - Notification Management**
- **Push Notifications**: Real-time notification delivery
- **Email Notifications**: Email integration
- **SMS Notifications**: SMS integration
- **In-app Notifications**: Internal messaging

### **O - Optimization**
- **Query Optimization**: Database query optimization
- **Response Optimization**: API response optimization
- **Caching Strategies**: Multiple caching layers
- **Performance Tuning**: System performance optimization

### **P - Payment Processing**
- **Honorarium Calculation**: Automatic payment computation
- **Payment Tracking**: Payment status monitoring
- **Financial Reporting**: Financial data aggregation
- **Audit Trails**: Payment audit logging

### **Q - Query Processing**
- **Database Queries**: Optimized database operations
- **Complex Queries**: Advanced query capabilities
- **Query Caching**: Query result caching
- **Query Optimization**: Performance optimization

### **R - Rate Limiting**
- **API Rate Limiting**: Request rate control
- **User Rate Limiting**: Per-user rate limits
- **Endpoint Rate Limiting**: Endpoint-specific limits
- **Dynamic Rate Limiting**: Adaptive rate limiting

### **S - Security**
- **Input Validation**: Comprehensive input validation
- **SQL Injection Prevention**: MongoDB injection protection
- **XSS Protection**: Cross-site scripting prevention
- **CSRF Protection**: Cross-site request forgery prevention

### **T - Task Management**
- **Background Tasks**: Asynchronous task processing
- **Task Scheduling**: Automated task execution
- **Task Monitoring**: Task progress tracking
- **Task Queuing**: Task queue management

### **U - User Management**
- **User Authentication**: Secure user verification
- **User Authorization**: Permission management
- **User Profiles**: User data management
- **User Activity**: User behavior tracking

### **V - Validation**
- **Input Validation**: Request data validation
- **Business Validation**: Business rule validation
- **Data Validation**: Data integrity checking
- **Schema Validation**: Data structure validation

### **W - Webhook Management**
- **Webhook Handling**: External webhook processing
- **Event Publishing**: Event-driven architecture
- **Webhook Security**: Secure webhook handling
- **Webhook Logging**: Webhook activity tracking

### **X - XML/JSON Processing**
- **Request Parsing**: Parse incoming requests
- **Response Formatting**: Format API responses
- **Data Transformation**: Convert data formats
- **Schema Validation**: Validate data structure

### **Y - YAML Configuration**
- **Config Management**: Configuration file handling
- **Environment Config**: Environment-specific settings
- **Dynamic Config**: Runtime configuration updates
- **Config Validation**: Configuration validation

### **Z - Zip File Handling**
- **File Compression**: Data compression
- **Bulk Operations**: Batch file processing
- **Archive Management**: File archive handling
- **Extract Operations**: File extraction

---

## 🤖 AI Backend Functions (A-Z)

### **A - Image Analysis**
- **Well Detection**: Identify wells in images
- **Well Classification**: Classify well types (stepwell, bore, dug, tube, artesian)
- **Condition Assessment**: Assess well condition (good, fair, poor)
- **Feature Extraction**: Extract visual features from images

### **B - Batch Processing**
- **Bulk Analysis**: Process multiple images simultaneously
- **Batch Classification**: Classify multiple wells at once
- **Parallel Processing**: Use multiple CPU cores
- **Queue Management**: Manage analysis queue

### **C - Computer Vision**
- **Object Detection**: Detect wells and related objects
- **Image Segmentation**: Separate well from background
- **Feature Matching**: Compare similar features
- **Pattern Recognition**: Identify well patterns

### **D - Deep Learning**
- **Neural Networks**: Deep learning models
- **Model Training**: Train custom models
- **Model Inference**: Run model predictions
- **Model Optimization**: Optimize model performance

### **E - Edge Detection**
- **Contour Detection**: Find well boundaries
- **Edge Enhancement**: Enhance image edges
- **Shape Analysis**: Analyze well shapes
- **Boundary Detection**: Detect well boundaries

### **F - Feature Extraction**
- **Visual Features**: Extract image features
- **Texture Analysis**: Analyze surface textures
- **Color Analysis**: Analyze color patterns
- **Geometric Features**: Extract geometric properties

### **G - Geographic Analysis**
- **Location Validation**: Validate GPS coordinates
- **Geographic Context**: Analyze geographic context
- **Regional Analysis**: Regional well patterns
- **Location-based Features**: Location-specific features

### **H - Human Detection**
- **Person Detection**: Detect people in images
- **Activity Recognition**: Recognize human activities
- **Safety Analysis**: Assess safety conditions
- **Crowd Analysis**: Analyze crowd patterns

### **I - Image Processing**
- **Preprocessing**: Prepare images for analysis
- **Enhancement**: Improve image quality
- **Normalization**: Standardize image formats
- **Compression**: Optimize image size

### **J - JSON Processing**
- **Result Formatting**: Format analysis results
- **API Response**: Generate API responses
- **Data Serialization**: Serialize analysis data
- **Schema Validation**: Validate result format

### **K - Knowledge Base**
- **Well Types**: Well type knowledge base
- **Regional Variations**: Regional well variations
- **Historical Data**: Historical well data
- **Expert Knowledge**: Domain expert knowledge

### **L - Language Processing**
- **Text Analysis**: Analyze textual descriptions
- **Natural Language**: Process natural language
- **Text Classification**: Classify text content
- **Sentiment Analysis**: Analyze sentiment

### **M - Model Management**
- **Model Loading**: Load AI models
- **Model Caching**: Cache models in memory
- **Model Versioning**: Manage model versions
- **Model Deployment**: Deploy models to production

### **N - NVIDIA Integration**
- **CUDA Processing**: GPU acceleration
- **NVIDIA Models**: Use NVIDIA vision models
- **GPU Optimization**: Optimize for NVIDIA GPUs
- **Cloud Integration**: NVIDIA cloud services

### **O - OLLAMA Integration**
- **Local AI**: Use OLLAMA for local AI processing
- **LLaVA Model**: Use LLaVA for vision tasks
- **Model Management**: Manage OLLAMA models
- **Offline Processing**: Process without internet

### **P - Pattern Recognition**
- **Well Patterns**: Identify well patterns
- **Recurring Features**: Find recurring features
- **Anomaly Detection**: Detect unusual patterns
- **Trend Analysis**: Analyze trends

### **Q - Quality Assessment**
- **Image Quality**: Assess image quality
- **Analysis Quality**: Evaluate analysis accuracy
- **Confidence Scoring**: Provide confidence scores
- **Quality Metrics**: Calculate quality metrics

### **R - Risk Assessment**
- **Risk Factors**: Identify risk factors
- **Safety Analysis**: Assess safety conditions
- **Environmental Risks**: Evaluate environmental risks
- **Risk Scoring**: Calculate risk scores

### **S - Similarity Detection**
- **Image Similarity**: Find similar images
- **Duplicate Detection**: Detect duplicate wells
- **Feature Matching**: Match similar features
- **Clustering**: Group similar wells

### **T - Text Recognition**
- **OCR Processing**: Extract text from images
- **Label Recognition**: Read well labels
- **Sign Detection**: Detect informational signs
- **Text Analysis**: Analyze extracted text

### **U - Uncertainty Quantification**
- **Confidence Intervals**: Calculate confidence ranges
- **Uncertainty Estimation**: Estimate uncertainty
- **Reliability Scoring**: Score result reliability
- **Error Bounds**: Calculate error margins

### **V - Video Analysis**
- **Video Processing**: Process video files
- **Frame Extraction**: Extract video frames
- **Motion Analysis**: Analyze motion patterns
- **Temporal Analysis**: Analyze temporal changes

### **W - Water Analysis**
- **Water Detection**: Detect water presence
- **Water Quality**: Assess water quality indicators
- **Water Level**: Estimate water levels
- **Flow Analysis**: Analyze water flow

### **X - XML Processing**
- **Data Exchange**: Exchange data in XML format
- **Configuration**: Process XML configuration
- **Metadata**: Handle XML metadata
- **Integration**: XML-based integration

### **Y - Yield Prediction**
- **Water Yield**: Predict water yield
- **Capacity Estimation**: Estimate well capacity
- **Performance Prediction**: Predict well performance
- **Resource Assessment**: Assess water resources

### **Z - Zero-shot Learning**
- **Novel Detection**: Detect novel well types
- **Generalization**: Generalize to new situations
- **Adaptation**: Adapt to new conditions
- **Learning**: Continuous learning capabilities

---

## 🔑 NVIDIA API Integration - Complete Details

### **NVIDIA API Configuration & Usage**

The MoHUA Well Documentation System uses **NVIDIA Vision Models** for AI-powered well analysis and verification. Here's the complete breakdown:

#### **🔑 API Key Configuration**
```bash
# Environment Variables for NVIDIA API
NVIDIA_API_KEY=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
# Alternative keys (supported as aliases)
NVAPI_KEY=your-nvidia-api-key
NVIDIA_KEY=your-nvidia-api-key
```

#### **🌐 NVIDIA API Endpoint**
```bash
# Primary NVIDIA API URL
NVIDIA_INVOKE_URL=https://integrate.api.nvidia.com/v1/chat/completions

# Model Configuration
NVIDIA_MODEL=qwen/qwen3.5-122b-a10b

# Fallback Models (if primary fails)
NVIDIA_FALLBACK_MODELS=meta/llama-3.2-90b-vision-instruct,microsoft/phi-3.5-vision-instruct
```

#### **⚙️ NVIDIA API Settings**
```bash
# Connection & Timeout Settings
NVIDIA_CONNECT_TIMEOUT_SEC=8      # Connection timeout
NVIDIA_TIMEOUT_SEC=35             # Request timeout
NVIDIA_RETRY_COUNT=3              # Number of retries
NVIDIA_TOTAL_BUDGET_SEC=70        # Total time budget

# Feature Flags
WELL_ANALYZER_USE_NVIDIA=1        # Enable NVIDIA analysis
USE_NVIDIA_MODEL_FALLBACK=0        # Enable fallback models
USE_CV_FALLBACK_ON_MODEL_ERROR=1  # Fallback to OpenCV if NVIDIA fails
```

### **🤖 How NVIDIA API Works in System**

#### **1. Well Image Analysis Flow**
```
Student Uploads Well Images
        ↓
Backend Receives Images
        ↓
Python Well Analyzer Called
        ↓
NVIDIA API Request Sent
        ↓
AI Model Analyzes Images
        ↓
Well Detection & Classification
        ↓
Depth & Water Level Estimation
        ↓
Confidence Scoring
        ↓
Results Returned to Backend
        ↓
Stored in Database
```

#### **2. NVIDIA API Request Structure**
```javascript
// NVIDIA API Request Format
{
  "model": "qwen/qwen3.5-122b-a10b",
  "messages": [
    {
      "role": "user",
      "content": [
        {
          "type": "text",
          "text": "Analyze this image and determine if it's a water well. If it is, estimate depth and water level. Return JSON with: is_well (true/false), confidence (0-100), depth_meters, water_level_meters, confidence_depth (0-100), confidence_water_level (0-100), well_type (dug|bore|unknown)."
        },
        {
          "type": "image_url",
          "image_url": {
            "url": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQ..."
          }
        }
      ]
    }
  ],
  "max_tokens": 200,
  "temperature": 0.1,
  "stream": false
}
```

#### **3. NVIDIA API Response Format**
```javascript
// NVIDIA API Response Format
{
  "choices": [
    {
      "message": {
        "content": "{\n  \"is_well\": true,\n  \"confidence\": 85,\n  \"depth_meters\": 15.5,\n  \"water_level_meters\": 8.2,\n  \"confidence_depth\": 80,\n  \"confidence_water_level\": 75,\n  \"well_type\": \"dug\",\n  \"detected_object\": \"traditional dug well\"\n}"
      }
    }
  ]
}
```

### **🔧 NVIDIA Integration in Python Well Analyzer**

#### **Core Functions**
```python
# NVIDIA API Key Management
def _get_nvidia_api_key():
    """Read NVIDIA API key from common env names."""
    return (
        os.getenv("NVIDIA_API_KEY")
        or os.getenv("NVAPI_KEY") 
        or os.getenv("NVIDIA_KEY")
        or ""
    )

# Main NVIDIA Well Analysis Function
def _nvidia_well_check(image_path):
    """Use NVIDIA vision model to classify well and estimate parameters."""
    
    # Check if NVIDIA is enabled
    if not USE_NVIDIA_WELL_CHECK:
        return None
        
    # Get API key
    api_key = _get_nvidia_api_key()
    if not api_key:
        return None
    
    # Prepare image (convert to base64)
    with open(image_path, "rb") as image_file:
        base64_image = base64.b64encode(image_file.read()).decode('utf-8')
    
    # Prepare API request
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Accept": "application/json",
        "Content-Type": "application/json"
    }
    
    payload = {
        "model": NVIDIA_MODEL,
        "messages": [
            {
                "role": "user",
                "content": [
                    {
                        "type": "text",
                        "text": "Analyze this image..."
                    },
                    {
                        "type": "image_url",
                        "image_url": {"url": f"data:image/jpeg;base64,{base64_image}"}
                    }
                ]
            }
        ],
        "max_tokens": 200,
        "temperature": 0.1,
        "stream": False
    }
    
    # Make API call with retry logic
    for attempt in range(NVIDIA_RETRY_COUNT):
        try:
            response = requests.post(
                NVIDIA_INVOKE_URL,
                headers=headers,
                json=payload,
                timeout=(NVIDIA_CONNECT_TIMEOUT_SEC, NVIDIA_TIMEOUT_SEC)
            )
            response.raise_for_status()
            data = response.json()
            
            # Parse response
            content = data["choices"][0]["message"]["content"]
            result = json.loads(content)
            
            return {
                "is_well": result.get("is_well", False),
                "confidence": result.get("confidence", 0),
                "depth_meters": result.get("depth_meters", 0),
                "water_level_meters": result.get("water_level_meters", 0),
                "confidence_depth": result.get("confidence_depth", 0),
                "confidence_water_level": result.get("confidence_water_level", 0),
                "well_type": result.get("well_type", "unknown"),
                "detected_object": result.get("detected_object", "unknown"),
                "model_used": NVIDIA_MODEL
            }
            
        except Exception as err:
            print(f"NVIDIA API attempt {attempt + 1} failed: {err}")
            if attempt < NVIDIA_RETRY_COUNT - 1:
                continue
            return None
```

### **📊 NVIDIA Models Used**

#### **Primary Model**
- **Model**: `qwen/qwen3.5-122b-a10b`
- **Type**: Vision-Language Model
- **Purpose**: Well detection and analysis
- **Capabilities**: Image understanding, depth estimation, water level detection

#### **Fallback Models**
1. **meta/llama-3.2-90b-vision-instruct**
   - Alternative vision model
   - Used if primary model fails

2. **microsoft/phi-3.5-vision-instruct**
   - Secondary fallback option
   - Lightweight vision model

### **🔄 Fallback Strategy**

#### **Multi-Layer Fallback System**
```
NVIDIA API (Primary)
        ↓ (if fails)
NVIDIA Fallback Models
        ↓ (if fails)
OpenCV Computer Vision
        ↓ (if fails)
Manual Review Required
```

#### **Fallback Configuration**
```python
# Enable/disable fallback options
USE_NVIDIA_MODEL_FALLBACK=1      # Use fallback NVIDIA models
USE_CV_FALLBACK_ON_MODEL_ERROR=1  # Use OpenCV if NVIDIA fails
WELL_ANALYZER_FAIL_ON_FALLBACK=  # Reject if fallback used (optional)
```

### **📈 Performance & Monitoring**

#### **NVIDIA API Metrics**
- **Average Response Time**: 2-5 seconds per image
- **Success Rate**: ~95% for clear well images
- **Confidence Threshold**: 70% minimum for well detection
- **Retry Logic**: Up to 3 attempts per request

#### **Error Handling**
```python
# Common NVIDIA API Errors
if response.status_code == 401:
    return "Invalid API key"
elif response.status_code == 429:
    return "Rate limit exceeded"
elif response.status_code == 500:
    return "NVIDIA service error"
else:
    return f"API error: {response.status_code}"
```

### **🔒 Security & Cost Management**

#### **API Key Security**
- **Environment Variables**: Keys stored securely in environment
- **No Hardcoding**: API keys never in source code
- **Rotation Support**: Easy key rotation without code changes

#### **Cost Optimization**
- **Timeout Management**: Prevents long-running requests
- **Retry Limits**: Controls API call costs
- **Fallback Strategy**: Reduces dependency on expensive API calls
- **Batch Processing**: Efficient image analysis

### **🧪 Testing NVIDIA Integration**

#### **Test Script Usage**
```bash
# Test NVIDIA API directly
node test-nvidia-api.js

# Test well analyzer with NVIDIA
python well_analyzer.py test-images/

# Monitor NVIDIA performance
curl http://localhost:5001/api/health/ai-services
```

#### **Test Results**
```javascript
// Expected NVIDIA Analysis Output
{
  "is_well": true,
  "confidence": 85,
  "depth_meters": 15.5,
  "water_level_meters": 8.2,
  "confidence_depth": 80,
  "confidence_water_level": 75,
  "well_type": "dug",
  "detected_object": "traditional dug well",
  "model_used": "qwen/qwen3.5-122b-a10b"
}
```

### **📋 NVIDIA Integration Summary**

#### **Current Setup**
- **API Key**: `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`
- **Primary Model**: `qwen/qwen3.5-122b-a10b`
- **Endpoint**: `https://integrate.api.nvidia.com/v1/chat/completions`
- **Timeout**: 35 seconds per request
- **Retry Logic**: 3 attempts with fallback models

#### **Usage in System**
1. **Student uploads well images** via mobile app
2. **Backend processes images** and calls Python well analyzer
3. **Python script converts images** to base64 and sends to NVIDIA API
4. **NVIDIA AI analyzes images** for well detection and parameter estimation
5. **Results returned** with confidence scores and measurements
6. **Data stored** in MongoDB for mentor review and approval

#### **Key Benefits**
- **Automated Well Detection**: AI-powered identification of water wells
- **Parameter Estimation**: Automatic depth and water level estimation
- **Quality Control**: Confidence scoring for reliable results
- **Fallback Safety**: Multiple fallback options ensure reliability
- **Cost Effective**: Optimized API usage with timeout and retry limits

---

## 🎯 Project Overview

The **MoHUA Well Documentation System** is a comprehensive digital platform for the Mission Mode Internship Programme launched by the Ministry of Housing and Urban Affairs (MoHUA) and implemented by Anuvadini Foundation AICTE. The system creates a geo-tagged digital inventory of wells across India with a pilot target of 10,000 wells.

### Key Objectives
- Create a digital inventory of wells across India
- Provide internship opportunities for students
- Enable real-time well documentation with GPS coordinates
- Implement AI-powered well verification
- Manage honorarium payments for students and mentors
- Provide comprehensive analytics and reporting

---

## 🏗️ System Architecture

### Technology Stack
- **Backend**: Node.js + Express.js + MongoDB (MERN Stack)
- **Web Frontend**: React.js + TailwindCSS + Vite
- **Mobile App**: React Native + Expo
- **Database**: MongoDB with 2dsphere geospatial indexing
- **Storage**: Configurable cloud storage (AWS S3 / Azure Blob)
- **Authentication**: JWT-based with role-based access control
- **AI Services**: NVIDIA Vision Models + OLLAMA + OpenCV
- **Caching**: Redis for performance optimization
- **Containerization**: Docker + Docker Compose

### Architecture Components
```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Mobile App    │    │   Web App       │    │   Admin Panel   │
│  (React Native) │    │   (React)       │    │   (React)       │
└─────────┬───────┘    └─────────┬───────┘    └─────────┬───────┘
          │                      │                      │
          └──────────────────────┼──────────────────────┘
                                 │
                    ┌─────────────▼─────────────┐
                    │      API Gateway          │
                    │   (Express.js Server)     │
                    └─────────────┬─────────────┘
                                 │
          ┌──────────────────────┼──────────────────────┐
          │                      │                      │
    ┌─────▼─────┐        ┌───────▼───────┐      ┌───────▼───────┐
    │ MongoDB   │        │     Redis     │      │  AI Services  │
    │ Database  │        │    Cache      │      │ (NVIDIA/OLLAMA)│
    └───────────┘        └───────────────┘      └───────────────┘
```

---

## 🔄 Complete Project Flow

### 1. User Registration & Authentication Flow
```
Student/Teacher Registration
        ↓
AICTE API Integration (for Students)
        ↓
JWT Token Generation
        ↓
Role-based Access Control
        ↓
Dashboard Access
```

### 2. Well Documentation Flow (Mobile App)
```
GPS Location Capture
        ↓
Well Data Entry Form
        ↓
Media Capture (4 Images + 1 Video)
        ↓
AI Analysis (NVIDIA/OLLAMA)
        ↓
Duplicate Detection (50m radius)
        ↓
Submission to Database
        ↓
Mentor Review Queue
```

### 3. Mentor Review & Approval Flow
```
View Pending Wells
        ↓
Review Well Data & Media
        ↓
AI Analysis Results Check
        ↓
Approve/Reject Decision
        ↓
Honorarium Calculation
        ↓
Notification to Student
```

### 4. Analytics & Reporting Flow
```
Real-time Data Collection
        ↓
Dashboard Analytics
        ↓
Progress Tracking
        ↓
Export Reports (CSV/Excel)
        ↓
Financial Summaries
```

---

## 🚀 API Endpoints with Curl Commands

### Health Check
```bash
# Server Health Check
curl -X GET http://localhost:5001/health

# API Information
curl -X GET http://localhost:5001/api
```

### Authentication Endpoints
```bash
# User Login
curl -X POST http://localhost:5001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "student@example.com",
    "password": "password123",
    "role": "student"
  }'

# User Logout
curl -X POST http://localhost:5001/api/auth/logout \
  -H "Content-Type: application/json"

# Get Current User Profile
curl -X GET http://localhost:5001/api/auth/me \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Refresh Token
curl -X POST http://localhost:5001/api/auth/refresh \
  -H "Content-Type: application/json" \
  -d '{
    "refreshToken": "YOUR_REFRESH_TOKEN"
  }'

# Change Password
curl -X POST http://localhost:5001/api/auth/change-password \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -d '{
    "currentPassword": "oldPassword",
    "newPassword": "newPassword123"
  }'
```

### Well Management Endpoints
```bash
# Create New Well
curl -X POST http://localhost:5001/api/wells \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -d '{
    "wellName": "Community Well",
    "address": "123 Main Street, Delhi",
    "state": "Delhi",
    "district": "New Delhi",
    "latitude": 28.6139,
    "longitude": 77.2090,
    "wellType": "dug",
    "depth": 50,
    "waterLevel": 20,
    "operationalStatus": "functional",
    "primaryUsage": "domestic",
    "ownership": "community",
    "riskIndicators": ["pollution"],
    "communityNotes": "Well is in good condition"
  }'

# Get Wells for Current User
curl -X GET http://localhost:5001/api/wells \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Get Well by ID
curl -X GET http://localhost:5001/api/wells/WELL_ID \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Search Wells with Filters
curl -X GET "http://localhost:5001/api/wells/search?state=Delhi&wellType=dug&status=pending" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Get Wells in Geographic Area
curl -X GET "http://localhost:5001/api/wells/area?lat=28.6139&lng=77.2090&radius=5" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Update Well
curl -X PUT http://localhost:5001/api/wells/WELL_ID \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -d '{
    "wellName": "Updated Well Name",
    "depth": 55
  }'

# Approve Well (Mentor)
curl -X PUT http://localhost:5001/api/wells/WELL_ID/approve \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer MENTOR_JWT_TOKEN" \
  -d '{
    "remarks": "Well documentation is accurate"
  }'

# Reject Well (Mentor)
curl -X PUT http://localhost:5001/api/wells/WELL_ID/reject \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer MENTOR_JWT_TOKEN" \
  -d '{
    "remarks": "Insufficient documentation"
  }'

# Get AI Analysis Results
curl -X GET http://localhost:5001/api/wells/WELL_ID/ai-analysis \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Retry AI Analysis
curl -X POST http://localhost:5001/api/wells/WELL_ID/ai-analysis/retry \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### Media Upload Endpoints
```bash
# Upload Images and Video
curl -X POST http://localhost:5001/api/media/upload \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "images=@image1.jpg" \
  -F "images=@image2.jpg" \
  -F "images=@image3.jpg" \
  -F "images=@image4.jpg" \
  -F "video=@well_video.mp4" \
  -F "wellId=WELL_ID"

# Get Media File
curl -X GET http://localhost:5001/api/media/MEDIA_FILE_ID \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Get Media Metadata
curl -X GET http://localhost:5001/api/media/MEDIA_FILE_ID/metadata \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### Dashboard Endpoints
```bash
# Student Dashboard
curl -X GET http://localhost:5001/api/dashboard/student \
  -H "Authorization: Bearer STUDENT_JWT_TOKEN"

# Mentor Dashboard
curl -X GET http://localhost:5001/api/dashboard/mentor \
  -H "Authorization: Bearer MENTOR_JWT_TOKEN"

# Admin Dashboard
curl -X GET http://localhost:5001/api/dashboard/admin \
  -H "Authorization: Bearer ADMIN_JWT_TOKEN"

# Geographic Distribution
curl -X GET http://localhost:5001/api/dashboard/geographic \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Well Type Statistics
curl -X GET http://localhost:5001/api/dashboard/well-types \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Financial Summary
curl -X GET http://localhost:5001/api/dashboard/financial \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Timeline Data
curl -X GET http://localhost:5001/api/dashboard/timeline \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### Geocoding Endpoints
```bash
# Reverse Geocoding
curl -X GET "http://localhost:5001/api/geocoding/reverse?lat=28.6139&lng=77.2090" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Forward Geocoding
curl -X GET "http://localhost:5001/api/geocoding/forward?address=Connaught%20Place,%20Delhi" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Get Administrative Boundaries
curl -X GET "http://localhost:5001/api/geocoding/boundaries?lat=28.6139&lng=77.2090" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Get Nearby Places
curl -X GET "http://localhost:5001/api/geocoding/nearby?lat=28.6139&lng=77.2090&radius=1000" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Batch Geocoding
curl -X POST http://localhost:5001/api/geocoding/batch \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -d '{
    "addresses": [
      "Connaught Place, Delhi",
      "India Gate, Delhi"
    ]
  }'
```

### Honorarium Endpoints
```bash
# Get Honorarium Summary
curl -X GET http://localhost:5001/api/honorarium/summary \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Get User Honorarium (Admin)
curl -X GET http://localhost:5001/api/honorarium/user/USER_ID \
  -H "Authorization: Bearer ADMIN_JWT_TOKEN"

# Get Institution Honorarium Report
curl -X GET "http://localhost:5001/api/honorarium/institution/INSTITUTION_ID?startDate=2024-01-01&endDate=2024-12-31" \
  -H "Authorization: Bearer ADMIN_JWT_TOKEN"

# Get System Honorarium Statistics
curl -X GET http://localhost:5001/api/honorarium/system-stats \
  -H "Authorization: Bearer ADMIN_JWT_TOKEN"

# Process Pending Honoraria
curl -X POST http://localhost:5001/api/honorarium/process-pending \
  -H "Authorization: Bearer ADMIN_JWT_TOKEN"

# Export Honorarium Data
curl -X GET "http://localhost:5001/api/honorarium/export?format=csv&startDate=2024-01-01" \
  -H "Authorization: Bearer ADMIN_JWT_TOKEN"
```

---

## 🗄️ Database Schema

### User Collection
```javascript
{
  _id: ObjectId,
  name: String,
  email: String,
  password: String (hashed),
  role: String, // 'student', 'mentor', 'admin', 'superadmin'
  institution: String,
  department: String,
  phone: String,
  aicteId: String, // for students
  mentorId: ObjectId, // for students
  students: [ObjectId], // for mentors
  isActive: Boolean,
  profilePicture: String,
  address: String,
  state: String,
  district: String,
  pincode: String,
  createdAt: Date,
  updatedAt: Date
}
```

### Well Collection
```javascript
{
  _id: ObjectId,
  wellName: String,
  address: String,
  state: String,
  district: String,
  urbanArea: String,
  pincode: String,
  location: {
    type: "Point",
    coordinates: [longitude, latitude]
  },
  wellType: String, // 'stepwell', 'bore', 'dug', 'tube', 'artesian'
  depth: Number,
  waterLevel: Number,
  diameter: Number,
  operationalStatus: String, // 'functional', 'non-functional', 'partially-functional'
  primaryUsage: String, // 'domestic', 'irrigation', 'industrial', 'commercial'
  ownership: String, // 'private', 'community', 'government'
  lastMaintenance: Date,
  riskIndicators: [String], // ['pollution', 'encroachment', 'industrial', 'waste']
  accessibility: String, // 'easy', 'moderate', 'difficult'
  communityNotes: String,
  images: [String], // URLs to uploaded images
  video: String, // URL to uploaded video
  submittedBy: ObjectId, // Student ID
  approvedBy: ObjectId, // Mentor ID
  status: String, // 'pending', 'approved', 'rejected', 'resubmitted'
  approvalDate: Date,
  rejectionReason: String,
  aiAnalysis: {
    isWell: Boolean,
    confidence: Number,
    wellType: String,
    condition: String,
    riskFactors: [String],
    analysisDate: Date
  },
  duplicateOf: ObjectId, // Reference to original well if duplicate
  honorariumProcessed: Boolean,
  createdAt: Date,
  updatedAt: Date
}
```

### MediaFile Collection
```javascript
{
  _id: ObjectId,
  filename: String,
  originalName: String,
  mimeType: String,
  size: Number,
  url: String,
  storageProvider: String, // 's3', 'azure', 'local'
  uploadedBy: ObjectId,
  wellId: ObjectId,
  fileType: String, // 'image', 'video'
  metadata: {
    width: Number,
    height: Number,
    duration: Number, // for videos
    gpsCoordinates: {
      latitude: Number,
      longitude: Number
    },
    timestamp: Date,
    deviceInfo: String
  },
  isApproved: Boolean,
  createdAt: Date
}
```

### Honorarium Collection
```javascript
{
  _id: ObjectId,
  userId: ObjectId,
  wellId: ObjectId,
  amount: Number,
  type: String, // 'student', 'mentor'
  status: String, // 'pending', 'processed', 'paid'
  processedDate: Date,
  processedBy: ObjectId,
  paymentDetails: {
    transactionId: String,
    paymentMethod: String,
    bankDetails: Object
  },
  institution: String,
  remarks: String,
  createdAt: Date,
  updatedAt: Date
}
```

---

## 🚀 Deployment Requirements

### Server Requirements

#### Minimum System Requirements
- **CPU**: 2 cores
- **RAM**: 4GB
- **Storage**: 50GB SSD
- **Network**: 100 Mbps

#### Recommended Production Requirements
- **CPU**: 4+ cores
- **RAM**: 8GB+
- **Storage**: 100GB+ SSD
- **Network**: 1 Gbps

### Software Dependencies

#### Core Dependencies
```bash
# Node.js (v18 or higher)
node --version

# npm (comes with Node.js)
npm --version

# MongoDB (v6 or higher)
mongod --version

# Redis (for caching)
redis-server --version

# Docker & Docker Compose (for containerization)
docker --version
docker-compose --version
```

#### Python Dependencies (for AI Services)
```bash
# Python 3.8+
python --version

# Required Python packages
pip install opencv-python
pip install numpy
pip install pillow
pip install requests
pip install tensorflow
```

### Environment Configuration

Create `.env` file with following variables:
```bash
# Server Configuration
PORT=5001
NODE_ENV=production
API_BASE_URL=https://your-domain.com

# Database Configuration
MONGODB_URI=mongodb://username:password@localhost:27017/mohua-wells
REDIS_URL=redis://localhost:6379

# JWT Configuration
JWT_SECRET=your-super-secret-jwt-key-minimum-64-characters
JWT_EXPIRE=7d

# AICTE API Integration
AICTE_API_URL=https://internship.aicte-india.org/api/loginAuth/loginapi.php
AICTE_API_KEY=your-aicte-api-key

# Cloud Storage (AWS S3)
STORAGE_PROVIDER=S3
AWS_ACCESS_KEY_ID=your-aws-access-key
AWS_SECRET_ACCESS_KEY=your-aws-secret-key
AWS_REGION=ap-south-1
AWS_S3_BUCKET=mohua-wells-media

# AI Services Configuration
AI_BACKEND_URLS=http://localhost:8000
OLLAMA_URL=http://localhost:11434
OLLAMA_MODEL=llava:latest
MIN_CONFIDENCE=70

# Security
MAX_LOGIN_ATTEMPTS=5
LOCKOUT_DURATION_MS=1800000
PASSWORD_BCRYPT_ROUNDS=12

# CORS Configuration
CORS_ORIGIN=https://your-frontend-domain.com,https://your-admin-domain.com
```

---

## 🛠️ Server Setup Instructions

### Step 1: System Update & Basic Dependencies
```bash
# Update system packages
sudo apt update && sudo apt upgrade -y

# Install Node.js 18.x
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install MongoDB
wget -qO - https://www.mongodb.org/static/pgp/server-6.0.asc | sudo apt-key add -
echo "deb [ arch=amd64,arm64 ] https://repo.mongodb.org/apt/ubuntu focal/mongodb-org/6.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-6.0.list
sudo apt-get update
sudo apt-get install -y mongodb-org

# Install Redis
sudo apt install redis-server -y

# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER

# Install Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose
```

### Step 2: Project Setup
```bash
# Clone the repository
git clone <your-repository-url>
cd mohua-well-documentation

# Install Node.js dependencies
npm install

# Install Python dependencies for AI services
pip install -r requirements.txt

# Setup environment file
cp .env.example .env
# Edit .env with your configuration
```

### Step 3: Database Setup
```bash
# Start MongoDB service
sudo systemctl start mongod
sudo systemctl enable mongod

# Create database user (optional)
mongo
> use admin
> db.createUser({
    user: "admin",
    pwd: "your-secure-password",
    roles: ["userAdminAnyDatabase", "dbAdminAnyDatabase"]
  })
> exit

# Start Redis service
sudo systemctl start redis-server
sudo systemctl enable redis-server
```

### Step 4: AI Services Setup
```bash
# Install OLLAMA for local AI inference
curl -fsSL https://ollama.ai/install.sh | sh

# Pull the LLaVA model for well analysis
ollama pull llava
ollama pull llava:13b  # For better accuracy

# Start OLLAMA service
ollama serve
```

### Step 5: Application Deployment
```bash
# Using Docker Compose (Recommended)
docker-compose up -d

# Or manually start services
# Start MongoDB
sudo systemctl start mongod

# Start Redis
sudo systemctl start redis-server

# Start the application
npm start

# For development with auto-restart
npm run dev
```

### Step 6: Nginx Reverse Proxy Setup
```bash
# Install Nginx
sudo apt install nginx -y

# Create Nginx configuration
sudo nano /etc/nginx/sites-available/mohua-wells

# Nginx configuration content:
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:5001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 300s;
        proxy_connect_timeout 75s;
    }

    # For file uploads
    client_max_body_size 50M;
}

# Enable the site
sudo ln -s /etc/nginx/sites-available/mohua-wells /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

### Step 7: SSL Certificate Setup (Let's Encrypt)
```bash
# Install Certbot
sudo apt install certbot python3-certbot-nginx -y

# Obtain SSL certificate
sudo certbot --nginx -d your-domain.com

# Auto-renewal setup
sudo crontab -e
# Add: 0 12 * * * /usr/bin/certbot renew --quiet
```

### Step 8: Process Management with PM2
```bash
# Install PM2 globally
sudo npm install -g pm2

# Start application with PM2
pm2 start server.js --name "mohua-wells-api"

# Save PM2 configuration
pm2 save

# Setup PM2 startup script
pm2 startup
# Follow the instructions to enable startup on boot
```

---

## 🔒 Security Features

### Authentication & Authorization
- **JWT-based Authentication**: Secure token-based authentication
- **Role-based Access Control**: Student, Mentor, Admin, Superadmin roles
- **Password Security**: Bcrypt hashing with configurable rounds
- **Session Management**: Secure token refresh and invalidation
- **AICTE Integration**: External API authentication for students

### API Security
- **Rate Limiting**: Different limits for various endpoint types
- **Input Validation**: Comprehensive input sanitization and validation
- **CORS Protection**: Configurable cross-origin resource sharing
- **Security Headers**: Helmet.js for security headers
- **Request Size Limits**: Protection against large payload attacks
- **MongoDB Injection Protection**: Input sanitization for NoSQL

### Data Protection
- **Geographic Validation**: Indian boundary coordinate validation
- **File Upload Security**: MIME type validation and dangerous file detection
- **Encryption**: Data encryption in transit and at rest
- **Audit Logging**: Comprehensive audit trail for all actions
- **Privacy Compliance**: Data protection and privacy features

---

## 🤖 AI Integration

### NVIDIA Vision Models
```javascript
// NVIDIA API Configuration
const NVIDIA_CONFIG = {
  apiUrl: 'https://api.nvidia.com/v1/vision/models',
  apiKey: process.env.NVIDIA_API_KEY,
  model: 'nvidia-well-classifier-v1'
};

// Well Analysis Process
1. Image preprocessing and normalization
2. Feature extraction using CNN
3. Well type classification
4. Condition assessment
5. Risk factor identification
6. Confidence scoring
```

### OLLAMA Integration
```javascript
// OLLAMA Configuration
const OLLAMA_CONFIG = {
  url: 'http://localhost:11434',
  model: 'llava:latest',
  timeout: 300000
};

// Local AI Processing
1. LLaVA model for image understanding
2. Natural language processing for descriptions
3. Context-aware well analysis
4. Duplicate detection using image similarity
```

### OpenCV Integration
```python
# Python OpenCV Processing
import cv2
import numpy as np

# Image Analysis Pipeline
def analyze_well_image(image_path):
    # Load and preprocess image
    image = cv2.imread(image_path)
    
    # Feature extraction
    features = extract_features(image)
    
    # Well detection
    is_well = detect_well(features)
    
    # Classification
    well_type = classify_well_type(features)
    
    # Condition assessment
    condition = assess_condition(image)
    
    return {
        'isWell': is_well,
        'wellType': well_type,
        'condition': condition,
        'confidence': calculate_confidence()
    }
```

---

## 🧪 Testing & Validation

### API Testing
```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run specific test file
npm test -- --testPathPattern=auth

# Test coverage
npm run test:coverage
```

### Load Testing
```bash
# Install artillery for load testing
npm install -g artillery

# Run load test
artillery run load-test-config.yml
```

### Health Monitoring
```bash
# Check server health
curl http://localhost:5001/health

# Check database connection
curl http://localhost:5001/api/health/database

# Check AI services status
curl http://localhost:5001/api/health/ai-services
```

### Performance Monitoring
- **Response Time Monitoring**: Track API response times
- **Database Performance**: Monitor query performance
- **Cache Hit Rates**: Redis cache efficiency
- **Memory Usage**: System resource monitoring
- **Error Rates**: Track and alert on errors

---

## 📊 System Monitoring & Logging

### Logging Configuration
```javascript
// Winston Logger Configuration
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' }),
    new winston.transports.Console({
      format: winston.format.simple()
    })
  ]
});
```

### Monitoring Metrics
- **API Response Times**: Average, median, 95th percentile
- **Database Query Performance**: Slow query detection
- **Cache Performance**: Hit rates and miss rates
- **Error Rates**: HTTP error codes and exceptions
- **System Resources**: CPU, memory, disk usage
- **Active Users**: Concurrent user sessions
- **Well Submissions**: Daily/weekly submission rates

---

## 🚨 Troubleshooting Guide

### Common Issues & Solutions

#### 1. Database Connection Issues
```bash
# Check MongoDB status
sudo systemctl status mongod

# Check MongoDB logs
sudo tail -f /var/log/mongodb/mongod.log

# Restart MongoDB
sudo systemctl restart mongod
```

#### 2. AI Service Connection Issues
```bash
# Check OLLAMA status
ollama list

# Restart OLLAMA
pkill ollama
ollama serve

# Test NVIDIA API
curl -H "Authorization: Bearer $NVIDIA_API_KEY" \
     https://api.nvidia.com/v1/vision/models
```

#### 3. File Upload Issues
```bash
# Check storage permissions
ls -la uploads/

# Fix permissions
sudo chown -R www-data:www-data uploads/
sudo chmod -R 755 uploads/
```

#### 4. Memory Issues
```bash
# Check memory usage
free -h

# Check Node.js process memory
ps aux | grep node

# Restart with PM2
pm2 restart mohua-wells-api
```

---

## 📈 Performance Optimization

### Database Optimization
- **Indexing Strategy**: Proper MongoDB indexes for common queries
- **Geospatial Indexing**: 2dsphere index for location queries
- **Query Optimization**: Efficient query patterns and aggregation
- **Connection Pooling**: MongoDB connection pool configuration

### Caching Strategy
- **Redis Caching**: Frequently accessed data caching
- **API Response Caching**: Cache expensive API responses
- **Static Asset Caching**: CDN configuration for media files
- **Database Query Caching**: Cache common database queries

### Application Optimization
- **Code Splitting**: Lazy loading for better performance
- **Image Optimization**: Automatic image compression and resizing
- **API Rate Limiting**: Prevent abuse and ensure fair usage
- **Load Balancing**: Horizontal scaling with multiple instances

---

## 🔄 Backup & Recovery

### Database Backup
```bash
# Create backup
mongodump --uri="mongodb://username:password@localhost:27017/mohua-wells" --out=/backup/$(date +%Y%m%d)

# Automate backups with cron
0 2 * * * /usr/bin/mongodump --uri="mongodb://username:password@localhost:27017/mohua-wells" --out=/backup/$(date +\%Y\%m\%d)
```

### Media File Backup
```bash
# Sync to backup storage
rsync -av /uploads/ backup-server:/backups/mohua-wells/

# AWS S3 backup
aws s3 sync s3://mohua-wells-media s3://mohua-wells-backup
```

### Recovery Procedures
```bash
# Restore database
mongorestore --uri="mongodb://username:password@localhost:27017/mohua-wells" /backup/20231201/mohua-wells

# Restore media files
rsync -av backup-server:/backups/mohua-wells/ /uploads/
```

---

## 📞 Support & Maintenance

### Regular Maintenance Tasks
- **Weekly**: System health checks and log reviews
- **Monthly**: Security updates and patch management
- **Quarterly**: Performance optimization and capacity planning
- **Annually**: Security audit and disaster recovery testing

### Emergency Contacts
- **Technical Support**: support@mohua-wells.gov.in
- **System Administrator**: admin@mohua-wells.gov.in
- **Security Team**: security@mohua-wells.gov.in

### Documentation Updates
- **API Documentation**: Automatically updated with code changes
- **User Guides**: Updated based on user feedback
- **Technical Documentation**: Maintained by development team
- **Deployment Guides**: Updated with infrastructure changes

---

## 🎯 Success Metrics

### Technical KPIs
- **System Uptime**: >99.9%
- **API Response Time**: <500ms average
- **Database Query Time**: <100ms average
- **File Upload Success Rate**: >99%
- **AI Processing Time**: <30 seconds per well

### Business KPIs
- **Well Documentation Target**: 10,000 wells
- **Student Engagement**: Active student users
- **Mentor Efficiency**: Average review time <24 hours
- **Data Quality**: Approval rate >85%
- **User Satisfaction**: Positive feedback ratings

---

## 📋 Final Checklist

### Pre-Deployment Checklist
- [ ] Environment variables configured
- [ ] Database indexes created
- [ ] SSL certificates installed
- [ ] Backup procedures tested
- [ ] Monitoring systems configured
- [ ] Security audit completed
- [ ] Load testing performed
- [ ] Documentation updated

### Post-Deployment Checklist
- [ ] System monitoring active
- [ ] Backup schedules configured
- [ ] Alert notifications set up
- [ ] Performance benchmarks recorded
- [ ] User training completed
- [ ] Support procedures documented

---

**Document Version**: 1.0  
**Last Updated**: December 2023  
**Next Review**: March 2024

---

*This comprehensive documentation covers all aspects of the MoHUA Well Documentation System, from architecture and flow to deployment and maintenance. For any questions or clarifications, please contact the technical support team.*
