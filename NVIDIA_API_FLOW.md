# NVIDIA API Integration Flow Diagram

## 🔄 Complete Analysis Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                     USER UPLOADS WELL IMAGE(S)                  │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    FASTAPI BACKEND RECEIVES                     │
│                  POST /analyze (multipart/form-data)            │
│                                                                 │
│  Parameters:                                                    │
│  • images: List[UploadFile]                                    │
│  • latitude: Optional[float]                                   │
│  • longitude: Optional[float]                                  │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│              ANALYZER SERVICE (analyzer_service.py)             │
│                                                                 │
│  1. Store images in temporary directory                        │
│  2. Call Python well_analyzer.py script                        │
│  3. Parse and normalize results                                │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│              PYTHON ANALYZER (well_analyzer.py)                 │
│                                                                 │
│  FOR EACH IMAGE:                                               │
│  ┌──────────────────────────────────────────────────────────┐ │
│  │  1. Load and preprocess image                            │ │
│  │  2. Convert to base64                                    │ │
│  │  3. Call NVIDIA API                                      │ │
│  └──────────────────────────────────────────────────────────┘ │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    NVIDIA API DECISION TREE                     │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │  PRIMARY MODEL: qwen/qwen3.5-122b-a10b                  │  │
│  │  ├─ Success? → Return Result                            │  │
│  │  ├─ Timeout? → Cooldown (180s) → Try Fallback          │  │
│  │  └─ Degraded? → Cooldown (900s) → Try Fallback         │  │
│  └─────────────────────────┬───────────────────────────────┘  │
│                             │                                   │
│  ┌─────────────────────────▼───────────────────────────────┐  │
│  │  FALLBACK MODELS (if enabled)                           │  │
│  │  • meta/llama-3.2-90b-vision-instruct                   │  │
│  │  • microsoft/phi-3.5-vision-instruct                    │  │
│  │  ├─ Success? → Return Result                            │  │
│  │  └─ All Failed? → Try CV Fallback                       │  │
│  └─────────────────────────┬───────────────────────────────┘  │
│                             │                                   │
│  ┌─────────────────────────▼───────────────────────────────┐  │
│  │  CV FALLBACK (if enabled)                               │  │
│  │  • OpenCV circle detection                              │  │
│  │  • Human/sky/vehicle detection                          │  │
│  │  • Depth/water level estimation                         │  │
│  │  ├─ Success? → Return Result                            │  │
│  │  └─ Failed? → Return Error                              │  │
│  └─────────────────────────┬───────────────────────────────┘  │
└────────────────────────────┼────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                      RESULT PROCESSING                          │
│                                                                 │
│  IF ANY IMAGE REJECTED:                                        │
│  ├─ Return rejection response                                  │
│  └─ Include per-image analysis                                 │
│                                                                 │
│  IF ALL IMAGES ACCEPTED:                                       │
│  ├─ Aggregate depth estimates                                  │
│  ├─ Aggregate water level estimates                            │
│  ├─ Calculate weighted averages                                │
│  ├─ Compute confidence scores                                  │
│  └─ Return success response                                    │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                      RETURN TO CLIENT                           │
│                                                                 │
│  SUCCESS RESPONSE:                                             │
│  {                                                             │
│    "success": true,                                            │
│    "is_well": true,                                            │
│    "confidence": 0.85,                                         │
│    "estimated_depth_meters": 12.5,                             │
│    "water_level_meters": 4.2,                                  │
│    "depth_range": [10.0, 15.0],                                │
│    "water_level_range": [3.5, 5.0],                            │
│    "well_type": "dug",                                         │
│    "model": "qwen/qwen3.5-122b-a10b",                          │
│    "images_analyzed": 3                                        │
│  }                                                             │
│                                                                 │
│  REJECTION RESPONSE:                                           │
│  {                                                             │
│    "success": true,                                            │
│    "is_well": false,                                           │
│    "confidence": 0.95,                                         │
│    "reason": "This is not a well. ❌ This is cup.",            │
│    "images_analyzed": 1                                        │
│  }                                                             │
└─────────────────────────────────────────────────────────────────┘
```

## 🎯 NVIDIA API Request Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    NVIDIA API REQUEST                           │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 1: PREPARE IMAGE                                         │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  • Load image from disk                                  │  │
│  │  • Resize to max 1280px (reduce API cost)               │  │
│  │  • Compress as JPEG (82% quality)                        │  │
│  │  • Convert to base64 string                              │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 2: BUILD REQUEST PAYLOAD                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  {                                                       │  │
│  │    "model": "qwen/qwen3.5-122b-a10b",                   │  │
│  │    "messages": [{                                        │  │
│  │      "role": "user",                                     │  │
│  │      "content": [                                        │  │
│  │        {                                                 │  │
│  │          "type": "text",                                 │  │
│  │          "text": "Validation prompt..."                 │  │
│  │        },                                                │  │
│  │        {                                                 │  │
│  │          "type": "image_url",                            │  │
│  │          "image_url": {                                  │  │
│  │            "url": "data:image/jpeg;base64,..."          │  │
│  │          }                                               │  │
│  │        }                                                 │  │
│  │      ]                                                   │  │
│  │    }],                                                   │  │
│  │    "max_tokens": 256,                                    │  │
│  │    "temperature": 0.1,                                   │  │
│  │    "top_p": 0.9,                                         │  │
│  │    "stream": false                                       │  │
│  │  }                                                       │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 3: SEND HTTP REQUEST                                     │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  POST https://integrate.api.nvidia.com/v1/chat/...      │  │
│  │                                                          │  │
│  │  Headers:                                                │  │
│  │  • Authorization: Bearer nvapi-...                      │  │
│  │  • Content-Type: application/json                       │  │
│  │  • Accept: application/json                             │  │
│  │                                                          │  │
│  │  Timeouts:                                               │  │
│  │  • Connect: 8 seconds                                    │  │
│  │  • Read: 35 seconds                                      │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 4: HANDLE RESPONSE                                       │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  SUCCESS (200 OK):                                       │  │
│  │  {                                                       │  │
│  │    "choices": [{                                         │  │
│  │      "message": {                                        │  │
│  │        "content": "{\"is_well\": true, ...}"            │  │
│  │      }                                                   │  │
│  │    }]                                                    │  │
│  │  }                                                       │  │
│  │  → Extract JSON → Parse → Return Result                 │  │
│  │                                                          │  │
│  │  ERROR (4xx/5xx):                                        │  │
│  │  • 401: Invalid API key                                 │  │
│  │  • 429: Rate limit exceeded                             │  │
│  │  • 500: Server error → Retry                            │  │
│  │  • 503: Service unavailable → Try fallback              │  │
│  │  • Timeout: Connection timeout → Try fallback           │  │
│  └──────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

## 🔀 Decision Logic

```
┌─────────────────────────────────────────────────────────────────┐
│                    IMAGE VALIDATION LOGIC                       │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
                    ┌────────────────┐
                    │  Is API Key    │
                    │  Available?    │
                    └────┬───────┬───┘
                         │       │
                    YES  │       │  NO
                         │       │
                         ▼       ▼
              ┌──────────────┐  ┌──────────────┐
              │  Call NVIDIA │  │  Use CV      │
              │  API         │  │  Fallback    │
              └──────┬───────┘  └──────┬───────┘
                     │                 │
                     ▼                 │
          ┌──────────────────┐        │
          │  Model Response  │        │
          │  Received?       │        │
          └──────┬───────┬───┘        │
                 │       │            │
            YES  │       │  NO        │
                 │       │            │
                 ▼       ▼            │
      ┌──────────────┐  ┌──────────┐ │
      │  Parse JSON  │  │  CV      │◄┘
      │  Response    │  │  Fallback│
      └──────┬───────┘  └──────┬───┘
             │                 │
             ▼                 ▼
    ┌────────────────┐  ┌────────────────┐
    │  is_well=true? │  │  Circle Found? │
    └────┬───────┬───┘  └────┬───────┬───┘
         │       │           │       │
    YES  │       │  NO  YES  │       │  NO
         │       │           │       │
         ▼       ▼           ▼       ▼
    ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐
    │ ACCEPT  │ │ REJECT  │ │ ACCEPT  │ │ REJECT  │
    │ Extract │ │ Return  │ │ Estimate│ │ Return  │
    │ Metrics │ │ Reason  │ │ Metrics │ │ Error   │
    └─────────┘ └─────────┘ └─────────┘ └─────────┘
```

## 📊 Multi-Image Aggregation

```
┌─────────────────────────────────────────────────────────────────┐
│              MULTIPLE IMAGES PROCESSING                         │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
                    ┌────────────────┐
                    │  Image 1       │
                    │  ├─ Depth: 12m │
                    │  └─ Water: 4m  │
                    └────────┬───────┘
                             │
                    ┌────────▼───────┐
                    │  Image 2       │
                    │  ├─ Depth: 13m │
                    │  └─ Water: 5m  │
                    └────────┬───────┘
                             │
                    ┌────────▼───────┐
                    │  Image 3       │
                    │  ├─ Depth: 12m │
                    │  └─ Water: 4m  │
                    └────────┬───────┘
                             │
                             ▼
                    ┌────────────────┐
                    │  AGGREGATION   │
                    │                │
                    │  Weighted Avg: │
                    │  • Depth: 12.3m│
                    │  • Water: 4.3m │
                    │                │
                    │  Confidence:   │
                    │  • Depth: 85%  │
                    │  • Water: 80%  │
                    └────────┬───────┘
                             │
                             ▼
                    ┌────────────────┐
                    │  FINAL RESULT  │
                    │                │
                    │  {             │
                    │    depth: 12.3,│
                    │    water: 4.3, │
                    │    conf: 82.5  │
                    │  }             │
                    └────────────────┘
```

## 🛡️ Error Handling Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                      ERROR SCENARIOS                            │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
                    ┌────────────────┐
                    │  Error Type?   │
                    └────┬───────────┘
                         │
         ┌───────────────┼───────────────┬───────────────┐
         │               │               │               │
         ▼               ▼               ▼               ▼
    ┌─────────┐    ┌─────────┐    ┌─────────┐    ┌─────────┐
    │ Timeout │    │ 401/403 │    │ 429     │    │ 500/503 │
    │         │    │ Auth    │    │ Rate    │    │ Server  │
    │         │    │ Error   │    │ Limit   │    │ Error   │
    └────┬────┘    └────┬────┘    └────┬────┘    └────┬────┘
         │              │              │              │
         ▼              ▼              ▼              ▼
    ┌─────────┐    ┌─────────┐    ┌─────────┐    ┌─────────┐
    │ Cooldown│    │ Return  │    │ Wait &  │    │ Retry   │
    │ 180s    │    │ Error   │    │ Retry   │    │ Once    │
    │ Try     │    │ Message │    │         │    │         │
    │ Fallback│    │         │    │         │    │         │
    └────┬────┘    └─────────┘    └────┬────┘    └────┬────┘
         │                              │              │
         └──────────────┬───────────────┴──────────────┘
                        │
                        ▼
                ┌───────────────┐
                │  CV Fallback  │
                │  (if enabled) │
                └───────┬───────┘
                        │
                        ▼
                ┌───────────────┐
                │  Return Best  │
                │  Available    │
                │  Result       │
                └───────────────┘
```

## 🎨 Visual Summary

```
┌─────────────────────────────────────────────────────────────────┐
│                    NVIDIA API INTEGRATION                       │
│                                                                 │
│  📸 INPUT                                                       │
│  └─ Well Image(s)                                              │
│                                                                 │
│  🤖 PROCESSING                                                  │
│  ├─ NVIDIA Vision Model (Primary)                              │
│  ├─ Fallback Models (Optional)                                 │
│  └─ OpenCV Analysis (Fallback)                                 │
│                                                                 │
│  ✅ OUTPUT                                                      │
│  ├─ Is Well? (Yes/No)                                          │
│  ├─ Depth (meters)                                             │
│  ├─ Water Level (meters)                                       │
│  ├─ Confidence Scores                                          │
│  └─ Well Type (dug/bore)                                       │
│                                                                 │
│  🛡️ SAFETY                                                      │
│  ├─ Rejects non-well images                                    │
│  ├─ Detects humans/vehicles                                    │
│  ├─ Validates image quality                                    │
│  └─ Provides confidence scores                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

**This flow diagram shows the complete journey of a well image through the NVIDIA API integration system.**
