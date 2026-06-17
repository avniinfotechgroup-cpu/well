from datetime import datetime, timezone

from fastapi import FastAPI

from app.api.routes.analyze import router as analyze_router
from app.config.settings import settings

app = FastAPI(title="Well AI Backend", version="1.0.0")


@app.get("/health")
async def health() -> dict:
    return {
        "status": "ok",
        "service": "aibackend",
        "mock_mode": settings.use_mock,
        "analyzer_script": str(settings.analyzer_script_path),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


app.include_router(analyze_router)
