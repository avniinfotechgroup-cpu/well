# NVIDIA API Integration for Well Image Analysis

## Overview

This project uses NVIDIA's vision models to analyze water well images and determine:
1. **Is it a well?** - Validates if the image shows a real water well opening
2. **Depth estimation** - Estimates the well depth in meters
3. **Water level estimation** - Estimates the water level in meters

## Configuration

### Environment Variables

Add these to your `.env` file:

```bash
# NVIDIA API Configuration
NVIDIA_API_KEY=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
NVIDIA_INVOKE_URL=https://integrate.api.nvidia.com/v1/chat/completions
NVIDIA_MODEL=qwen/qwen3.5-122b-a10b

# Fallback Models (optional)
NVIDIA_FALLBACK_MODELS=meta/llama-3.2-90b-vision-instruct,microsoft/phi-3.5-vision-instruct
USE_NVIDIA_MODEL_FALLBACK=0

# Timeout Configuration
NVIDIA_TIMEOUT_SEC=35
NVIDIA_CONNECT_TIMEOUT_SEC=8
NVIDIA_RETRY_COUNT=1
NVIDIA_TOTAL_BUDGET_SEC=70

# Feature Flags
WELL_ANALYZER_USE_NVIDIA=1
WELL_ANALYZER_MODEL_ONLY=1
WELL_ANALYZER_USE_CV_FALLBACK=1
```

### Available Models

1. **qwen/qwen3.5-122b-a10b** (Primary - Currently configured)
   - High accuracy for image analysis
   - Good at detecting objects and estimating measurements

2. **meta/llama-3.2-90b-vision-instruct** (Fallback)
   - Meta's vision-language model
   - Excellent reasoning capabilities

3. **microsoft/phi-3.5-vision-instruct** (Fallback)
   - Microsoft's efficient vision model
   - Fast and accurate

## How It Works

### 1. Python Analyzer (`aibackend/well_analyzer.py`)

The main analysis script uses a **model-first approach**:

```python
# Step 1: Call NVIDIA API
nvidia_result = _nvidia_well_check(image_path)

# Step 2: If model unavailable, use CV fallback
if nvidia_result is None and USE_CV_FALLBACK_ON_MODEL_ERROR:
    # Use OpenCV-based computer vision analysis
    cv_analysis = _cv_fallback_analysis(image_path)
```

### 2. Request Format

The script sends images to NVIDIA API with this prompt:

```
You are validating field photos for water-well documentation. 
Task 1: decide if image is a real water well opening (top view/deep shaft). 
Reject cups, mugs, bowls, buckets, roads, cars, bikes, people, electronics, indoor items, unclear scenes. 
Task 2: if is_well=true, estimate depth and water level in meters. 
Return ONLY strict JSON with keys: 
is_well (boolean), confidence (0-100), detected_object (string), reason (short), 
depth_meters (number), water_level_meters (number), 
depth_range (array [min,max]), water_level_range (array [min,max]), 
confidence_depth (0-100), confidence_water_level (0-100), well_type (dug|bore|unknown).
```

### 3. Response Format

The API returns JSON like this:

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

## Testing

### Test with Node.js Script

```bash
# Test single image
node test-nvidia-api.js path/to/well_image.jpg

# Test multiple images
node test-nvidia-api.js image1.jpg image2.jpg image3.jpg
```

### Test with Python Script

```bash
# Test single image
python aibackend/well_analyzer.py path/to/well_image.jpg

# Test multiple images
python aibackend/well_analyzer.py image1.jpg image2.jpg image3.jpg
```

### Expected Output

```
[well_analyzer] 🚀 Starting analysis of 1 image(s)
[well_analyzer] 📸 Processing image 1/1: well_image.jpg
[well_analyzer] ✅ ACCEPTED 'well_image.jpg' — model well=true, depth=12.5m, water_level=4.2m
[well_analyzer] 🏁 Analysis complete: 1 accepted, 0 rejected

{
  "depth": 12.5,
  "water_level": 4.2,
  "depth_range": [10.0, 15.0],
  "water_level_range": [3.5, 5.0],
  "confidence_depth": 80.0,
  "confidence_water_level": 75.0,
  "overall_accuracy": 77.5,
  "well_type": "dug",
  "decision_source": "nvidia",
  "decision_model": "qwen/qwen3.5-122b-a10b",
  "images_analysed": 1
}
```

## Error Handling

### 1. Model Cooldown

If a model fails or times out, it's put in "cooldown" to avoid repeated failures:

```python
# Degraded model: 900 seconds cooldown
# Timeout: 180 seconds cooldown
_set_model_cooldown(model_name, cooldown_seconds, reason)
```

### 2. Automatic Fallback

The system automatically falls back in this order:

1. **Primary NVIDIA Model** (qwen/qwen3.5-122b-a10b)
2. **Fallback NVIDIA Models** (if enabled)
3. **OpenCV Computer Vision** (if enabled)

### 3. Rejection Handling

Images are rejected if:
- Not a well (detected as cup, bowl, road, etc.)
- Contains humans
- Too much sky visible
- Analysis service unavailable

## Integration with Backend

### FastAPI Service (`aibackend/app/services/analyzer_service.py`)

The FastAPI service wraps the Python analyzer:

```python
class AnalyzerService:
    async def analyze(
        self,
        images: List[UploadFile],
        latitude: Optional[float],
        longitude: Optional[float],
    ) -> Dict[str, Any]:
        # Store images temporarily
        image_paths = await self._store_temp_images(images, tmp_dir)
        
        # Run analyzer script
        result = await asyncio.to_thread(self._run_script, image_paths)
        
        # Normalize and return result
        return self._normalize_result(result, len(images), latitude, longitude)
```

### API Endpoint

```
POST /analyze
Content-Type: multipart/form-data

Parameters:
- images: List of image files (required)
- latitude: GPS latitude (optional)
- longitude: GPS longitude (optional)
```

## Performance Optimization

### 1. Image Preprocessing

Images are downscaled before sending to API:

```python
def _prepare_nvidia_image_base64(image_path, max_dim=1280, jpeg_quality=82):
    # Resize to max 1280px
    # Compress as JPEG at 82% quality
    # Convert to base64
```

### 2. Request Timeouts

```python
NVIDIA_CONNECT_TIMEOUT_SEC = 8   # Connection timeout
NVIDIA_TIMEOUT_SEC = 35          # Read timeout
NVIDIA_TOTAL_BUDGET_SEC = 70     # Total budget for all retries
```

### 3. Retry Strategy

```python
NVIDIA_RETRY_COUNT = 1           # Number of retries per model
```

## Cost Optimization

### Tips to Reduce API Costs

1. **Use CV Fallback**: Enable `WELL_ANALYZER_USE_CV_FALLBACK=1` to use free OpenCV analysis when model is unavailable

2. **Reduce Image Size**: Lower `max_dim` in `_prepare_nvidia_image_base64()` to reduce request size

3. **Batch Processing**: Process multiple images in one request when possible

4. **Cache Results**: Cache analysis results to avoid re-analyzing the same images

## Troubleshooting

### Issue: "Model unavailable"

**Solution**: Check if API key is valid and model is accessible

```bash
# Test API key
curl -H "Authorization: Bearer $NVIDIA_API_KEY" \
     https://integrate.api.nvidia.com/v1/models
```

### Issue: "Timeout errors"

**Solution**: Increase timeout values

```bash
NVIDIA_TIMEOUT_SEC=60
NVIDIA_TOTAL_BUDGET_SEC=120
```

### Issue: "All models in cooldown"

**Solution**: Wait for cooldown to expire or enable CV fallback

```bash
WELL_ANALYZER_USE_CV_FALLBACK=1
```

### Issue: "Image rejected as not a well"

**Solution**: Ensure image shows clear well opening from top view

- ✅ Good: Top-down view of circular well opening
- ❌ Bad: Side view, unclear angle, contains people/vehicles

## Security Best Practices

1. **Never commit API keys**: Keep `.env` in `.gitignore`
2. **Use environment variables**: Load keys from environment, not hardcoded
3. **Rotate keys regularly**: Generate new API keys periodically
4. **Monitor usage**: Track API calls to detect unusual activity

## API Key Management

### Getting a New API Key

1. Visit [NVIDIA API Catalog](https://build.nvidia.com/)
2. Sign in with NVIDIA account
3. Navigate to API Keys section
4. Generate new API key
5. Copy and add to `.env` file

### Key Format

```
nvapi-XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX
```

## Additional Resources

- [NVIDIA API Documentation](https://docs.api.nvidia.com/)
- [Vision Models Guide](https://build.nvidia.com/explore/vision)
- [Rate Limits & Pricing](https://build.nvidia.com/pricing)

## Support

For issues or questions:
1. Check logs in `aibackend/logs/`
2. Enable debug mode: `LOG_LEVEL=debug`
3. Test with `test-nvidia-api.js` script
4. Review error messages in stderr output

---

**Last Updated**: May 8, 2026
**Version**: 1.0.0
