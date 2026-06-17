from typing import List, Optional

from pydantic import BaseModel, Field


class AnalysisResponse(BaseModel):
    success: bool = True
    is_well: bool
    confidence: float = Field(..., ge=0.0, le=1.0)
    reason: Optional[str] = None
    estimated_depth_meters: Optional[float] = None
    water_level_meters: Optional[float] = None
    water_level: Optional[str] = None
    depth_range: Optional[List[float]] = None
    water_level_range: Optional[List[float]] = None
    confidence_depth: Optional[float] = None
    confidence_water: Optional[float] = None
    images_analyzed: int
    well_type: Optional[str] = None
    remarks: Optional[str] = None
    model: str
    source: str
    timestamp: str
