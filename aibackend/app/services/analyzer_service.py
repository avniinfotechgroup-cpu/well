import asyncio
import json
import subprocess
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import UploadFile

from app.config.settings import settings


class AnalyzerService:
    async def analyze(
        self,
        images: List[UploadFile],
        latitude: Optional[float],
        longitude: Optional[float],
    ) -> Dict[str, Any]:
        if settings.use_mock:
            return self._mock_result(images)

        if not settings.analyzer_script_path.exists():
            raise RuntimeError(
                f"Analyzer script not found at {settings.analyzer_script_path}"
            )

        with tempfile.TemporaryDirectory(prefix="well-ai-") as tmp_dir:
            image_paths = await self._store_temp_images(images, Path(tmp_dir))
            result = await asyncio.to_thread(self._run_script, image_paths)
            return self._normalize_result(result, len(images), latitude, longitude)

    async def _store_temp_images(
        self,
        images: List[UploadFile],
        target_dir: Path,
    ) -> List[Path]:
        paths: List[Path] = []

        for idx, image in enumerate(images, start=1):
            ext = Path(image.filename or f"image-{idx}.jpg").suffix or ".jpg"
            file_path = target_dir / f"input-{idx}{ext}"
            content = await image.read()
            file_path.write_bytes(content)
            paths.append(file_path)

        return paths

    def _run_script(self, image_paths: List[Path]) -> Dict[str, Any]:
        command = [
            settings.python_executable,
            str(settings.analyzer_script_path),
            *[str(p) for p in image_paths],
        ]

        process = subprocess.run(
            command,
            capture_output=True,
            text=True,
            timeout=settings.analyzer_timeout_sec,
            check=False,
        )

        if process.returncode != 0:
            message = process.stderr.strip() or process.stdout.strip() or "unknown error"
            raise RuntimeError(f"Analyzer process failed: {message}")

        stdout = process.stdout.strip()
        if not stdout:
            raise RuntimeError("Analyzer process returned empty output")

        try:
            return json.loads(stdout)
        except json.JSONDecodeError as exc:
            raise RuntimeError(f"Analyzer returned non-JSON output: {stdout[:300]}") from exc

    def _normalize_result(
        self,
        raw: Dict[str, Any],
        image_count: int,
        latitude: Optional[float],
        longitude: Optional[float],
    ) -> Dict[str, Any]:
        timestamp = datetime.now(timezone.utc).isoformat()

        rejected = (
            raw.get("status") == "rejected"
            or raw.get("error") == "no_well_detected"
            or raw.get("success") is False
        )

        if rejected:
            confidence_raw = raw.get("confidence", 100)
            confidence = (
                confidence_raw / 100.0
                if isinstance(confidence_raw, (int, float)) and confidence_raw > 1
                else float(confidence_raw)
            )
            return {
                "success": True,
                "is_well": False,
                "confidence": max(0.0, min(1.0, confidence)),
                "reason": raw.get("reason") or raw.get("message") or "Not a well image",
                "images_analyzed": image_count,
                "model": "well-analyzer-python",
                "source": "aibackend",
                "timestamp": timestamp,
            }

        overall_accuracy = raw.get("overall_accuracy", 85)
        if isinstance(overall_accuracy, (int, float)):
            confidence = overall_accuracy / 100.0 if overall_accuracy > 1 else float(overall_accuracy)
        else:
            confidence = 0.85

        return {
            "success": True,
            "is_well": True,
            "confidence": max(0.0, min(1.0, confidence)),
            "reason": raw.get("accuracy_note") or "Well detected",
            "estimated_depth_meters": raw.get("depth"),
            "water_level_meters": raw.get("water_level"),
            "water_level": self._categorize_water_level(raw.get("water_level"), raw.get("depth")),
            "depth_range": raw.get("depth_range"),
            "water_level_range": raw.get("water_level_range"),
            "confidence_depth": self._to_ratio(raw.get("confidence_depth")),
            "confidence_water": self._to_ratio(raw.get("confidence_water_level")),
            "images_analyzed": int(raw.get("images_analysed", image_count)),
            "well_type": raw.get("well_type", "unknown"),
            "remarks": raw.get("accuracy_note") or "Well verified by python analyzer",
            "model": raw.get("decision_model") or "well-analyzer-python",
            "source": "aibackend",
            "timestamp": timestamp,
        }

    def _mock_result(self, images: List[UploadFile]) -> Dict[str, Any]:
        timestamp = datetime.now(timezone.utc).isoformat()

        if not images:
            return {
                "success": True,
                "is_well": False,
                "confidence": 0.2,
                "reason": "No images provided",
                "images_analyzed": 0,
                "model": "mock-detector-v1",
                "source": "aibackend",
                "timestamp": timestamp,
            }

        filename_hint = (images[0].filename or "").lower()
        is_well = "well" in filename_hint or "bore" in filename_hint

        return {
            "success": True,
            "is_well": is_well,
            "confidence": 0.88 if is_well else 0.24,
            "reason": "Mock model prediction",
            "estimated_depth_meters": 24.5 if is_well else None,
            "water_level_meters": 9.2 if is_well else None,
            "water_level": "medium" if is_well else None,
            "depth_range": [22.0, 27.0] if is_well else None,
            "water_level_range": [8.0, 10.0] if is_well else None,
            "confidence_depth": 0.83 if is_well else None,
            "confidence_water": 0.79 if is_well else None,
            "images_analyzed": len(images),
            "well_type": "bore" if is_well else None,
            "remarks": "Mock response. Set AI_BACKEND_USE_MOCK=false for real inference.",
            "model": "mock-detector-v1",
            "source": "aibackend",
            "timestamp": timestamp,
        }

    def _to_ratio(self, value: Any) -> Optional[float]:
        if not isinstance(value, (int, float)):
            return None
        return value / 100.0 if value > 1 else float(value)

    def _categorize_water_level(self, water_level: Any, depth: Any) -> Optional[str]:
        if not isinstance(water_level, (int, float)) or not isinstance(depth, (int, float)):
            return None
        if depth <= 0:
            return None

        percentage = (water_level / depth) * 100
        if percentage < 30:
            return "low"
        if percentage < 70:
            return "medium"
        return "high"


analyzer_service = AnalyzerService()
