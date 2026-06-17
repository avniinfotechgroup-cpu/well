from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from app.schemas.analysis import AnalysisResponse
from app.services.analyzer_service import analyzer_service
from app.utils.security import verify_api_key

router = APIRouter(prefix="/analyze", tags=["analyze"])


@router.post("", response_model=AnalysisResponse)
async def analyze_images(
    images: List[UploadFile] = File(...),
    latitude: Optional[float] = Form(default=None),
    longitude: Optional[float] = Form(default=None),
    _: None = Depends(verify_api_key),
) -> AnalysisResponse:
    if not images:
        raise HTTPException(status_code=400, detail="At least one image is required")

    if len(images) > 3:
        raise HTTPException(status_code=400, detail="Maximum 3 images allowed")

    try:
        result = await analyzer_service.analyze(images, latitude, longitude)
        return AnalysisResponse(**result)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Analysis failed: {exc}") from exc
