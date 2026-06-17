# Live URL Audit Report - MoHUA Well Management System

**Generated:** May 8, 2026  
**Purpose:** Identify all live URLs in the project and ensure local development URLs are used

---

## ✅ PRESERVED URLs (DO NOT CHANGE)

These URLs are **intentionally kept as live URLs** as per your requirements:

### 1. AICTE Authentication API
- **URL:** `https://internship.aicte-india.org/api/loginAuth/loginapi.php`
- **Location:** `services/authService.js`, `.env`, `.env.example`
- **Purpose:** External AICTE login authentication
- **Status:** ✅ **KEEP AS IS** - External API dependency

### 2. NVIDIA AI API
- **URL:** `https://integrate.api.nvidia.com/v1/chat/completions`
- **Locations:** 
  - `aibackend/well_analyzer.py`
  - `.env`
  - `aibackend/.env`
  - `.env.example`
- **Purpose:** AI-powered well image analysis
- **Status:** ✅ **KEEP AS IS** - External AI service

### 3. OpenStreetMap Geocoding
- **URL:** `https://nominatim.openstreetmap.org/reverse`
- **Location:** `web-app/src/pages/wells/CreateWell.jsx`
- **Purpose:** Reverse geocoding for GPS coordinates
- **Status:** ✅ **KEEP AS IS** - External geocoding service

### 4. AICTE Portal Links (User-facing)
- **URLs:**
  - `https://internship.aicte-india.org/forgot_password2.php`
  - `https://internship.aicte-india.org/register_new.php`
- **Location:** `web-app/src/pages/auth/Login.jsx`
- **Purpose:** User registration and password reset on AICTE portal
- **Status:** ✅ **KEEP AS IS** - External user portal links

---

## ⚠️ PROBLEMATIC URLs (NEED TO BE CHANGED TO LOCAL)

### 1. **Web App Vite Proxy Configuration** ❌
**File:** `web-app/vite.config.js`

**Current (WRONG):**
```javascript
proxy: {
  '/api': {
    target: 'https://internship.aicte-india.org/well-management',
    changeOrigin: true,
    secure: true,
  },
  '/uploads': {
    target: 'https://internship.aicte-india.org/well-management',
    changeOrigin: true,
    secure: true,
  },
  '/health': {
    target: 'https://internship.aicte-india.org/well-management',
    changeOrigin: true,
    secure: true,
  }
}
```

**Should be (LOCAL):**
```javascript
proxy: {
  '/api': {
    target: 'http://localhost:5000',
    changeOrigin: true,
    secure: false,
  },
  '/uploads': {
    target: 'http://localhost:5000',
    changeOrigin: true,
    secure: false,
  },
  '/health': {
    target: 'http://localhost:5000',
    changeOrigin: true,
    secure: false,
  }
}
```

---

### 2. **Web App Fallback URLs** ⚠️
**Files:** Multiple React components

**Locations with hardcoded live URLs:**
- `web-app/src/pages/wells/WellReviewInterface.jsx` (line 238)
- `web-app/src/pages/wells/WellReview.jsx` (line 18)
- `web-app/src/pages/wells/WellDetails.jsx` (line 19)
- `web-app/src/pages/dashboard/StudentDashboard.jsx` (line 489)
- `web-app/src/pages/dashboard/MentorDashboard.jsx` (line 20)
- `web-app/src/pages/dashboard/AdminDashboard.jsx` (line 189)

**Current Pattern (WRONG):**
```javascript
const _apiUrl = import.meta.env.VITE_API_URL || 'https://internship.aicte-india.org/well-management/api'
```

**Should be (LOCAL):**
```javascript
const _apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
```

---

### 3. **Environment Files** ⚠️

#### `.env` (Backend)
**Current Issues:**
- ✅ `MONGODB_URI=mongodb://localhost:27017/mohua-wells` - **CORRECT**
- ✅ `AI_SERVICE_URL=http://localhost:8000` - **CORRECT**
- ❌ `WEB_APP_URL=https://internship.aicte-india.org/well-management/web/login` - **WRONG**
- ❌ `PASSWORD_RESET_WEB_URL=http://localhost:3000/well-management/web` - **PARTIALLY WRONG** (should be `http://localhost:3000`)
- ⚠️ `CORS_ORIGIN=http://localhost:5173,http://localhost:3000,https://YOUR_LIVE_DOMAIN_HERE` - **NEEDS CLEANUP**

**Recommended Changes:**
```env
WEB_APP_URL=http://localhost:3000
PASSWORD_RESET_WEB_URL=http://localhost:3000
CORS_ORIGIN=http://localhost:5173,http://localhost:3000
```

#### `web-app/.env` (Frontend)
- ✅ `VITE_API_URL=http://localhost:5000/api` - **CORRECT**

#### `web-app/.env.production` (Frontend Production)
- ❌ `VITE_API_URL=https://internship.aicte-india.org/well-management/api` - **WRONG FOR LOCAL DEV**
- **Note:** This file should only be used for production builds, not local development

#### `mobile-app/.env` (Mobile App)
- ✅ `EXPO_PUBLIC_API_URL=http://192.168.110.141:5000/api` - **CORRECT** (local network IP)

---

### 4. **Google Maps Tile Layer** ⚠️
**File:** `web-app/src/pages/dashboard/AdminDashboard.jsx` (line 421)

**Current:**
```javascript
<TileLayer
  url="https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}"
  subdomains={['mt0', 'mt1', 'mt2', 'mt3']}
  maxZoom={20}
/>
```

**Status:** ✅ **KEEP AS IS** - External map tile service (required for Leaflet maps)

---

### 5. **SVG Data URLs** ✅
**Files:** Multiple React components

**Pattern:**
```javascript
onError={(e) => { e.target.src = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22...' }}
```

**Status:** ✅ **KEEP AS IS** - These are inline SVG data URLs for placeholder images, not external URLs

---

## 📋 SUMMARY OF REQUIRED CHANGES

### Files That MUST Be Changed:

1. ✅ **`web-app/vite.config.js`** - Change proxy targets to `http://localhost:5000`
2. ✅ **`.env`** - Update `WEB_APP_URL` and `PASSWORD_RESET_WEB_URL` to localhost
3. ✅ **Web App React Components** (7 files) - Change fallback URLs from live to localhost:
   - `web-app/src/pages/wells/WellReviewInterface.jsx`
   - `web-app/src/pages/wells/WellReview.jsx`
   - `web-app/src/pages/wells/WellDetails.jsx`
   - `web-app/src/pages/dashboard/StudentDashboard.jsx`
   - `web-app/src/pages/dashboard/MentorDashboard.jsx`
   - `web-app/src/pages/dashboard/AdminDashboard.jsx`
   - `web-app/src/pages/admin/BankDetailsManagement.jsx.backup`

### Files That Are CORRECT (No Changes Needed):

1. ✅ `services/authService.js` - AICTE API URL preserved
2. ✅ `aibackend/well_analyzer.py` - NVIDIA API URL preserved
3. ✅ `web-app/src/pages/wells/CreateWell.jsx` - OpenStreetMap API preserved
4. ✅ `web-app/src/pages/auth/Login.jsx` - AICTE portal links preserved
5. ✅ `web-app/.env` - Already using localhost
6. ✅ `mobile-app/.env` - Already using local network IP
7. ✅ `aibackend/.env` - Already using localhost

---

## 🔧 RECOMMENDED ACTIONS

### Priority 1: Critical Changes (Development Won't Work Without These)
1. Fix `web-app/vite.config.js` proxy configuration
2. Update `.env` backend URLs

### Priority 2: Important Changes (Fallback URLs)
3. Update all React component fallback URLs

### Priority 3: Cleanup
4. Remove or update `.env.production` to avoid confusion
5. Clean up CORS_ORIGIN in `.env`

---

## 📝 NOTES

- **AICTE API Key:** `i0Meh01I1wJHiVsIcgkEuDy0` is preserved as requested
- **NVIDIA API Key:** Present in `.env` and `aibackend/.env` (should be kept secure)
- **External Services:** OpenStreetMap, Google Maps tiles, and AICTE portal links are intentionally external
- **Mobile App:** Already correctly configured for local network development
- **AI Backend:** Already correctly configured for localhost

---

## ✅ VERIFICATION CHECKLIST

After making changes, verify:
- [ ] Backend starts on `http://localhost:5000`
- [ ] Web app starts on `http://localhost:3000`
- [ ] Mobile app connects to backend via local network IP
- [ ] AI backend starts on `http://localhost:8000`
- [ ] AICTE login still works (external API)
- [ ] Image uploads work with local storage
- [ ] Maps display correctly (external tiles)
- [ ] Geocoding works (external OpenStreetMap)

---

**End of Report**
