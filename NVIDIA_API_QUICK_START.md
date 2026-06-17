# NVIDIA API Quick Start Guide

## 🚀 Quick Setup (5 minutes)

### Step 1: Add API Key to .env

```bash
# Open .env file and add:
NVIDIA_API_KEY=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
```

### Step 2: Verify Configuration

```bash
# Check if Python is available
python --version

# Check if required packages are installed
pip install opencv-python numpy requests
```

### Step 3: Test the Integration

```bash
# Test with Node.js (if you have a test image)
node test-nvidia-api.js path/to/your/well_image.jpg

# OR test with Python
python aibackend/well_analyzer.py path/to/your/well_image.jpg
```

## 📝 Example Usage

### Node.js Example

```javascript
const axios = require('axios');
const fs = require('fs');

async function analyzeWell(imagePath) {
  const imageBase64 = fs.readFileSync(imagePath).toString('base64');
  
  const response = await axios.post(
    'https://integrate.api.nvidia.com/v1/chat/completions',
    {
      model: 'qwen/qwen3.5-122b-a10b',
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: 'Is this a water well? Estimate depth and water level.' },
          { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${imageBase64}` }}
        ]
      }],
      max_tokens: 512,
      temperature: 0.1
    },
    {
      headers: {
        'Authorization': 'Bearer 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',
        'Content-Type': 'application/json'
      }
    }
  );
  
  return response.data;
}
```

### Python Example

```python
import os
import base64
import requests

def analyze_well(image_path):
    # Read and encode image
    with open(image_path, 'rb') as f:
        image_base64 = base64.b64encode(f.read()).decode('utf-8')
    
    # Prepare request
    headers = {
        'Authorization': f'Bearer {os.getenv("NVIDIA_API_KEY")}',
        'Content-Type': 'application/json'
    }
    
    payload = {
        'model': 'qwen/qwen3.5-122b-a10b',
        'messages': [{
            'role': 'user',
            'content': [
                {'type': 'text', 'text': 'Is this a water well? Estimate depth and water level.'},
                {'type': 'image_url', 'image_url': {'url': f'data:image/jpeg;base64,{image_base64}'}}
            ]
        }],
        'max_tokens': 512,
        'temperature': 0.1
    }
    
    # Send request
    response = requests.post(
        'https://integrate.api.nvidia.com/v1/chat/completions',
        headers=headers,
        json=payload,
        timeout=35
    )
    
    return response.json()
```

## 🎯 Common Use Cases

### 1. Single Image Analysis

```bash
# Analyze one well image
python aibackend/well_analyzer.py well_photo.jpg
```

**Output:**
```json
{
  "is_well": true,
  "depth": 12.5,
  "water_level": 4.2,
  "confidence": 85,
  "well_type": "dug"
}
```

### 2. Batch Analysis (Multiple Images)

```bash
# Analyze multiple images of the same well
python aibackend/well_analyzer.py photo1.jpg photo2.jpg photo3.jpg
```

**Output:**
```json
{
  "depth": 12.3,
  "water_level": 4.1,
  "overall_accuracy": 88.5,
  "images_analysed": 3,
  "per_image": [...]
}
```

### 3. API Integration

```bash
# Start the FastAPI backend
cd aibackend
python -m uvicorn app.main:app --reload --port 8000

# Send request
curl -X POST http://localhost:8000/analyze \
  -F "images=@well_photo.jpg" \
  -F "latitude=28.6139" \
  -F "longitude=77.2090"
```

## ⚙️ Configuration Options

### Basic Configuration

```bash
# Enable NVIDIA API
WELL_ANALYZER_USE_NVIDIA=1

# Use model-only decision (no CV fallback)
WELL_ANALYZER_MODEL_ONLY=1

# Primary model
NVIDIA_MODEL=qwen/qwen3.5-122b-a10b
```

### Advanced Configuration

```bash
# Enable fallback models
USE_NVIDIA_MODEL_FALLBACK=1
NVIDIA_FALLBACK_MODELS=meta/llama-3.2-90b-vision-instruct,microsoft/phi-3.5-vision-instruct

# Enable CV fallback when model fails
WELL_ANALYZER_USE_CV_FALLBACK=1

# Timeout settings
NVIDIA_TIMEOUT_SEC=35
NVIDIA_CONNECT_TIMEOUT_SEC=8
NVIDIA_RETRY_COUNT=1
```

## 🔍 Understanding Results

### Well Detected (Success)

```json
{
  "is_well": true,
  "confidence": 85,
  "detected_object": "well_opening",
  "reason": "Clear circular well opening with visible depth",
  "depth_meters": 12.5,
  "water_level_meters": 4.2,
  "depth_range": [10.0, 15.0],
  "water_level_range": [3.5, 5.0],
  "confidence_depth": 80,
  "confidence_water_level": 75,
  "well_type": "dug"
}
```

### Not a Well (Rejection)

```json
{
  "is_well": false,
  "confidence": 95,
  "detected_object": "cup",
  "reason": "This is not a well. ❌ This is cup.",
  "depth_meters": null,
  "water_level_meters": null
}
```

### Analysis Unavailable (Error)

```json
{
  "error": "no_well_detected",
  "status": "rejected",
  "message": "Analysis service is busy right now. Please retry.",
  "reason": "Analysis service is busy right now. Please retry."
}
```

## 🐛 Troubleshooting

### Problem: "NVIDIA API key not set"

**Solution:**
```bash
# Check if key is in .env
grep NVIDIA_API_KEY .env

# If missing, add it:
echo "NVIDIA_API_KEY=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" >> .env
```

### Problem: "Model unavailable"

**Solution:**
```bash
# Enable CV fallback
WELL_ANALYZER_USE_CV_FALLBACK=1

# OR wait for model cooldown to expire (3-15 minutes)
```

### Problem: "Timeout errors"

**Solution:**
```bash
# Increase timeout
NVIDIA_TIMEOUT_SEC=60
NVIDIA_TOTAL_BUDGET_SEC=120
```

### Problem: "Image rejected incorrectly"

**Solution:**
- Ensure image shows clear top-down view of well
- Remove people, vehicles, or other objects from frame
- Improve lighting and image quality
- Try multiple angles of the same well

## 📊 Performance Tips

### 1. Optimize Image Size

```python
# Images are automatically resized to 1280px max dimension
# To reduce further, modify in well_analyzer.py:
def _prepare_nvidia_image_base64(image_path, max_dim=800, jpeg_quality=75):
```

### 2. Batch Processing

```bash
# Process multiple images together for better accuracy
python aibackend/well_analyzer.py img1.jpg img2.jpg img3.jpg
```

### 3. Use Caching

```javascript
// Cache results to avoid re-analyzing same images
const cache = new Map();

async function analyzeWithCache(imagePath) {
  const hash = await getImageHash(imagePath);
  if (cache.has(hash)) {
    return cache.get(hash);
  }
  const result = await analyzeWell(imagePath);
  cache.set(hash, result);
  return result;
}
```

## 🔐 Security Checklist

- [ ] API key stored in `.env` file
- [ ] `.env` file in `.gitignore`
- [ ] API key not committed to git
- [ ] Environment variables used (not hardcoded)
- [ ] API usage monitored
- [ ] Rate limiting enabled

## 📚 Next Steps

1. **Read Full Documentation**: See `NVIDIA_API_INTEGRATION.md`
2. **Test with Real Images**: Use `test-nvidia-api.js`
3. **Integrate with Your App**: Use the FastAPI service
4. **Monitor Usage**: Track API calls and costs
5. **Optimize Performance**: Adjust timeouts and image sizes

## 🆘 Getting Help

1. Check logs: `aibackend/logs/error.log`
2. Enable debug mode: `LOG_LEVEL=debug`
3. Test API directly: `node test-nvidia-api.js`
4. Review error messages in console

---

**Ready to start?** Run this command:

```bash
node test-nvidia-api.js path/to/your/well_image.jpg
```

Good luck! 🎉
