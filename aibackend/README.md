# AI Backend (Private Service)

This service is a private AI backend for image analysis. It receives images from the main backend, runs well detection logic, and returns structured JSON.

Runtime: Node.js (Express)
Analyzer engine: `aibackend/well_analyzer.py`

## Endpoints

- `GET /health`
- `POST /analyze` (multipart/form-data)

## Request (POST /analyze)

Form fields:
- `images`: 1 to 3 image files
- `latitude` (optional)
- `longitude` (optional)

Headers:
- `x-api-key`: required only when `AI_BACKEND_API_KEY` is configured

## Response shape

```json
{
  "success": true,
  "is_well": true,
  "confidence": 0.92,
  "estimated_depth_meters": 24.5,
  "water_level_meters": 9.2,
  "images_analyzed": 3,
  "model": "well-analyzer-python",
  "source": "aibackend-node",
  "timestamp": "2026-04-07T12:00:00Z"
}
```

## Live URL (via main API proxy)

When the main API is deployed, the AI backend is also exposed at:

- `GET  {API_BASE_URL}/ai/health`
- `POST {API_BASE_URL}/ai/analyze`

Example (production):

- `https://internship.aicte-india.org/well-management/api/ai/health`
- `https://internship.aicte-india.org/well-management/api/ai/analyze`

Set in main `.env`:

```env
AI_BACKEND_PUBLIC_URL=https://internship.aicte-india.org/well-management/api/ai
AI_BACKEND_URLS=http://127.0.0.1:8000,https://internship.aicte-india.org/well-management/api/ai
```

The main backend proxies `/api/ai/*` to the private service on port 8000.

## Run locally

```bash
cd aibackend
npm install
copy .env.example .env
npm run dev
```

## Notes

- This service loads env only from `aibackend/.env`.
- For inference, keep `AI_ANALYZER_SCRIPT_PATH=./well_analyzer.py`.
- Set `AI_ANALYZER_PYTHON` to your interpreter path when needed (for example, `c:/Users/PrathamSharma/well/.venv-1/Scripts/python.exe`).
- Main backend should call this service via `AI_BACKEND_URLS`.
