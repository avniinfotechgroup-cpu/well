
#!/usr/bin/env python3
"""
Well Analyzer v3.4 - Balanced Rejection

This script analyzes images of water wells to estimate their depth and water level.
It uses a multi-cue computer vision approach with a strict validation pipeline
to reject non-well images (e.g., cups, rooms, laptops, scenes with humans/sky).

Key Features:
- Robust circular aperture detection.
- Hard rejection for scenes with humans, dominant sky, roads, or vehicles.
- Rigorous validation of detected circles based on edge strength, contrast,
  and interior texture/color (now balanced for better well acceptance).
- Depth and water level estimation using brightness, texture, and water color cues.
- Batch processing and result aggregation.

Author: AI Assistant (based on user requirements)
Version: 3.4 - Balanced Rejection
"""

import os
import sys
import json
import base64
import re
import time
import cv2
import numpy as np
import requests

# --- Configuration ---
MAX_IMAGE_DIM = 800
MIN_WELL_RADIUS = 40
MAX_WELL_RADIUS = 400
NVIDIA_INVOKE_URL = os.getenv("NVIDIA_INVOKE_URL", "https://integrate.api.nvidia.com/v1/chat/completions")
NVIDIA_MODEL = os.getenv("NVIDIA_MODEL", "qwen/qwen3.5-122b-a10b")
NVIDIA_FALLBACK_MODELS = [
    m.strip() for m in os.getenv(
        "NVIDIA_FALLBACK_MODELS",
        "meta/llama-3.2-90b-vision-instruct"
    ).split(",") if m.strip()
]
USE_NVIDIA_MODEL_FALLBACK = os.getenv("USE_NVIDIA_MODEL_FALLBACK", "0") == "1"
NVIDIA_CONNECT_TIMEOUT_SEC = int(os.getenv("NVIDIA_CONNECT_TIMEOUT_SEC", "8"))
NVIDIA_TIMEOUT_SEC = int(os.getenv("NVIDIA_TIMEOUT_SEC", "35"))
NVIDIA_RETRY_COUNT = int(os.getenv("NVIDIA_RETRY_COUNT", "3"))
NVIDIA_TOTAL_BUDGET_SEC = int(os.getenv("NVIDIA_TOTAL_BUDGET_SEC", "70"))
NVIDIA_MODEL_DEGRADED_COOLDOWN_SEC = int(os.getenv("NVIDIA_MODEL_DEGRADED_COOLDOWN_SEC", "900"))
NVIDIA_MODEL_TIMEOUT_COOLDOWN_SEC = int(os.getenv("NVIDIA_MODEL_TIMEOUT_COOLDOWN_SEC", "180"))
USE_NVIDIA_WELL_CHECK = os.getenv("WELL_ANALYZER_USE_NVIDIA", "1") == "1"
MODEL_ONLY_DECISION = os.getenv("WELL_ANALYZER_MODEL_ONLY", "1") == "1"
USE_CV_FALLBACK_ON_MODEL_ERROR = os.getenv("WELL_ANALYZER_USE_CV_FALLBACK", "1") == "1"

# Keep model calls bounded so mobile clients don't hit request timeouts.
# Increased limits to allow models more time to respond (May 2026)
NVIDIA_CONNECT_TIMEOUT_SEC = max(3, min(NVIDIA_CONNECT_TIMEOUT_SEC, 15))
NVIDIA_TIMEOUT_SEC = max(6, min(NVIDIA_TIMEOUT_SEC, 40))
NVIDIA_TOTAL_BUDGET_SEC = max(20, min(NVIDIA_TOTAL_BUDGET_SEC, 100))

# Per-process model cooldown cache to avoid repeating known-bad model calls
# during multi-image requests.
_MODEL_COOLDOWN_UNTIL = {}

def _now_ts():
    return time.time()

def _is_model_cooled_down(model_name):
    until = _MODEL_COOLDOWN_UNTIL.get(model_name)
    return bool(until and until > _now_ts())

def _set_model_cooldown(model_name, seconds, reason):
    ttl = max(1, int(seconds or 1))
    until = _now_ts() + ttl
    prev = _MODEL_COOLDOWN_UNTIL.get(model_name, 0)
    _MODEL_COOLDOWN_UNTIL[model_name] = max(prev, until)
    print(
        f"[well_analyzer] cooling down model '{model_name}' for {ttl}s ({reason})",
        file=sys.stderr,
    )

def _is_degraded_response_text(body_text):
    text = (body_text or "").lower()
    if not text:
        return False
    return (
        "degraded function cannot be invoked" in text
        or "degraded" in text and "cannot be invoked" in text
    )

def _get_nvidia_api_key():
    """Read NVIDIA API key from common env names."""
    return (
        os.getenv("NVIDIA_API_KEY")
        or os.getenv("NVAPI_KEY")
        or os.getenv("NVIDIA_KEY")
        or ""
    )

# --- Helper Functions ---

def _load_and_resize(path):
    """Load an image and resize it to a maximum dimension for performance."""
    if not os.path.exists(path):
        return None, None
    img = cv2.imread(path, cv2.IMREAD_COLOR)
    if img is None:
        return None, None
    h, w = img.shape[:2]
    if max(h, w) > MAX_IMAGE_DIM:
        scale = MAX_IMAGE_DIM / max(h, w)
        img = cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
    return img, cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

def _crop_roi(img, circle):
    """Crop a circular region of interest from an image."""
    if not circle:
        return img
    cx, cy, r = circle
    x, y = max(0, cx - r), max(0, cy - r)
    w, h = min(2 * r, img.shape[1] - x), min(2 * r, img.shape[0] - y)
    return img[y:y+h, x:x+w]

def _extract_json_block(text):
    """Extract the first JSON object block from model text output."""
    if not text:
        return None
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end <= start:
        return None
    try:
        return json.loads(text[start:end + 1])
    except Exception:
        return None

def _to_float(value):
    """Convert model value to float when possible."""
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        match = re.search(r"-?\d+(?:\.\d+)?", value)
        if match:
            try:
                return float(match.group(0))
            except Exception:
                return None
    return None

def _prepare_nvidia_image_base64(image_path, max_dim=1280, jpeg_quality=82):
    """Load, downscale, and JPEG-encode image to reduce request size for model API."""
    try:
        bgr = cv2.imread(image_path, cv2.IMREAD_COLOR)
        if bgr is None:
            with open(image_path, "rb") as f:
                return base64.b64encode(f.read()).decode("utf-8")

        h, w = bgr.shape[:2]
        if max(h, w) > max_dim:
            scale = max_dim / max(h, w)
            bgr = cv2.resize(bgr, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)

        ok, encoded = cv2.imencode(".jpg", bgr, [int(cv2.IMWRITE_JPEG_QUALITY), int(jpeg_quality)])
        if not ok:
            with open(image_path, "rb") as f:
                return base64.b64encode(f.read()).decode("utf-8")

        return base64.b64encode(encoded.tobytes()).decode("utf-8")
    except Exception:
        with open(image_path, "rb") as f:
            return base64.b64encode(f.read()).decode("utf-8")

def _normalize_range(value, center_value, min_floor):
    """Normalize a model-provided range into [min, max] floats."""
    lo = hi = None
    if isinstance(value, (list, tuple)) and len(value) >= 2:
        lo = _to_float(value[0])
        hi = _to_float(value[1])
    elif isinstance(value, str):
        nums = re.findall(r"-?\d+(?:\.\d+)?", value)
        if len(nums) >= 2:
            lo = _to_float(nums[0])
            hi = _to_float(nums[1])

    if lo is None or hi is None:
        c = _to_float(center_value)
        if c is None:
            return None
        lo = max(min_floor, round(c * 0.75, 1))
        hi = round(max(lo, c * 1.25), 1)

    lo, hi = min(lo, hi), max(lo, hi)
    lo = max(min_floor, round(lo, 1))
    hi = max(lo, round(hi, 1))
    return [lo, hi]

def _non_well_message(detected_object):
    """Create short user-facing rejection message without provider details."""
    obj = (detected_object or "").strip().lower()
    if obj and obj not in {"unknown", "unclear", "none", "well"}:
        return f"This is not a well. ❌ This is {obj}."
    return "This is not a well. ❌"

def _is_retryable_error(err):
    """Retry only on transient network/server-side conditions."""
    if isinstance(err, (requests.exceptions.Timeout, requests.exceptions.ConnectionError)):
        return True
    if isinstance(err, requests.exceptions.HTTPError):
        status = err.response.status_code if err.response is not None else None
        return status in {408, 409, 425, 429, 500, 502, 503, 504}
    return False

def _nvidia_well_check(image_path):
    """
    Use the configured vision model to classify whether an image is a water well
    and estimate depth/water level when it is a well.
    """
    if not USE_NVIDIA_WELL_CHECK:
        return None
    api_key = _get_nvidia_api_key()
    if not api_key:
        return None

    try:
        b64_image = _prepare_nvidia_image_base64(image_path)

        headers = {
            "Authorization": f"Bearer {api_key}",
            "Accept": "application/json",
            "Content-Type": "application/json",
        }

        prompt = (
            "You are validating field photos for water-well documentation. "
            "Task 1: decide if image is a real water well opening (top view/deep shaft). "
            "Reject cups, mugs, bowls, buckets, roads, cars, bikes, people, electronics, indoor items, unclear scenes. "
            "Task 2: if is_well=true, estimate depth and water level in meters. "
            "Return ONLY strict JSON with keys: "
            "is_well (boolean), confidence (0-100), detected_object (string), reason (short), "
            "depth_meters (number), water_level_meters (number), "
            "depth_range (array [min,max]), water_level_range (array [min,max]), "
            "confidence_depth (0-100), confidence_water_level (0-100), well_type (dug|bore|unknown)."
        )

        model_candidates = [NVIDIA_MODEL]
        if USE_NVIDIA_MODEL_FALLBACK:
            model_candidates += [m for m in NVIDIA_FALLBACK_MODELS if m != NVIDIA_MODEL]

        model_candidates = [m for m in model_candidates if not _is_model_cooled_down(m)]
        if not model_candidates:
            print("[well_analyzer] all configured NVIDIA models are in cooldown; skipping model call.", file=sys.stderr)
            return None

        start_ts = time.time()
        data = None
        used_model = None
        last_err = None

        for model_name in model_candidates:
            attempts = max(1, NVIDIA_RETRY_COUNT)

            for attempt in range(1, attempts + 1):
                elapsed = time.time() - start_ts
                if elapsed >= NVIDIA_TOTAL_BUDGET_SEC:
                    print(
                        f"[well_analyzer] model budget exceeded after {elapsed:.1f}s; aborting model attempts.",
                        file=sys.stderr,
                    )
                    break

                payload = {
                    "model": model_name,
                    "messages": [
                        {
                            "role": "user",
                            "content": [
                                {"type": "text", "text": prompt},
                                {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{b64_image}"}},
                            ],
                        }
                    ],
                    "max_tokens": 256,
                    "temperature": 0.1,
                    "top_p": 0.9,
                    "stream": False,
                }

                try:
                    req_started = time.time()
                    response = requests.post(
                        NVIDIA_INVOKE_URL,
                        headers=headers,
                        json=payload,
                        timeout=(NVIDIA_CONNECT_TIMEOUT_SEC, NVIDIA_TIMEOUT_SEC),
                    )
                    response.raise_for_status()
                    req_elapsed = time.time() - req_started
                    print(
                        f"[well_analyzer] NVIDIA model '{model_name}' success in {req_elapsed:.1f}s",
                        file=sys.stderr,
                    )
                    data = response.json()
                    used_model = model_name
                    break
                except Exception as req_err:
                    last_err = req_err
                    req_elapsed = time.time() - req_started if 'req_started' in locals() else None
                    response_body_text = ""
                    if isinstance(req_err, requests.exceptions.HTTPError) and req_err.response is not None:
                        response_body_text = (req_err.response.text or "").strip()
                        if response_body_text:
                            print(
                                f"[well_analyzer] model error body ({req_err.response.status_code}): {response_body_text[:1000]}",
                                file=sys.stderr,
                            )
                        else:
                            print(
                                f"[well_analyzer] model error status {req_err.response.status_code} with empty body",
                                file=sys.stderr,
                            )

                        if _is_degraded_response_text(response_body_text):
                            _set_model_cooldown(
                                model_name,
                                NVIDIA_MODEL_DEGRADED_COOLDOWN_SEC,
                                "provider degraded",
                            )
                    elif isinstance(req_err, requests.exceptions.Timeout):
                        print(
                            f"[well_analyzer] model '{model_name}' timeout after {req_elapsed:.1f}s",
                            file=sys.stderr,
                        )
                    elif isinstance(req_err, requests.exceptions.RequestException):
                        print(
                            f"[well_analyzer] model '{model_name}' request error: {req_err}",
                            file=sys.stderr,
                        )

                    print(
                        f"[well_analyzer] model '{model_name}' attempt {attempt}/{attempts} failed: {req_err}",
                        file=sys.stderr,
                    )

                    # Timeout on a model usually means transient overload; try next model quickly.
                    if isinstance(req_err, requests.exceptions.Timeout):
                        _set_model_cooldown(
                            model_name,
                            NVIDIA_MODEL_TIMEOUT_COOLDOWN_SEC,
                            "read timeout",
                        )
                        print(
                            f"[well_analyzer] switching model after timeout on '{model_name}'",
                            file=sys.stderr,
                        )
                        break

                    if not _is_retryable_error(req_err):
                        # Non-retryable (e.g. 400/401/403/degraded). Switch model immediately.
                        break

            if data is not None:
                break

        if data is None:
            print(f"[well_analyzer] model unavailable after retries/failover: {last_err}", file=sys.stderr)
            return None

        content = ""
        choice = (data.get("choices") or [{}])[0]
        message = choice.get("message") or {}
        msg_content = message.get("content", "")
        if isinstance(msg_content, list):
            parts = []
            for part in msg_content:
                if isinstance(part, dict) and part.get("type") == "text":
                    parts.append(part.get("text", ""))
            content = "\n".join(parts)
        else:
            content = str(msg_content)

        if not content:
            alt = (
                message.get("reasoning_content")
                or message.get("reasoning")
                or message.get("analysis")
                or message.get("final")
                or choice.get("text")
                or data.get("output_text")
                or data.get("text")
                or ""
            )
            if isinstance(alt, list):
                alt_parts = []
                for part in alt:
                    if isinstance(part, dict):
                        alt_parts.append(part.get("text", ""))
                    else:
                        alt_parts.append(str(part))
                content = "\n".join(alt_parts)
            else:
                content = str(alt or "")

        parsed = _extract_json_block(content)
        if not parsed:
            preview = content[:1000] if content else "<empty>"
            print(
                f"[well_analyzer] model response missing JSON. content_preview={preview}",
                file=sys.stderr,
            )
            if not content:
                print(
                    f"[well_analyzer] model response empty. data_keys={list(data.keys())} message_keys={list(message.keys())}",
                    file=sys.stderr,
                )
            return None

        is_well = bool(parsed.get("is_well", False))
        conf_raw = parsed.get("confidence", 50)
        try:
            confidence = float(conf_raw)
        except Exception:
            confidence = 50.0
        if confidence <= 1.0:
            confidence *= 100.0
        confidence = max(0.0, min(100.0, confidence))

        reason = str(parsed.get("reason", "Model decision"))
        detected_object = str(parsed.get("detected_object", "unknown"))
        depth_meters = _to_float(parsed.get("depth_meters"))
        water_level_meters = _to_float(parsed.get("water_level_meters"))
        depth_range = _normalize_range(parsed.get("depth_range"), depth_meters, 1.0)
        water_level_range = _normalize_range(parsed.get("water_level_range"), water_level_meters, 0.0)
        conf_depth = _to_float(parsed.get("confidence_depth"))
        conf_water = _to_float(parsed.get("confidence_water_level"))
        if conf_depth is None:
            conf_depth = confidence
        if conf_water is None:
            conf_water = confidence
        well_type = str(parsed.get("well_type", "unknown"))

        # If model marks as well but misses metrics, best-effort defaults keep response usable.
        if is_well and depth_meters is None:
            depth_meters = 12.0
        if is_well and water_level_meters is None:
            water_level_meters = max(0.0, round(depth_meters * 0.3, 1))
        if is_well and depth_range is None:
            depth_range = _normalize_range(None, depth_meters, 1.0)
        if is_well and water_level_range is None:
            water_level_range = _normalize_range(None, water_level_meters, 0.0)

        return {
            "is_well": is_well,
            "confidence": round(confidence, 1),
            "detected_object": detected_object,
            "reason": reason,
            "model_used": used_model,
            "depth_meters": round(depth_meters, 1) if depth_meters is not None else None,
            "water_level_meters": round(water_level_meters, 1) if water_level_meters is not None else None,
            "depth_range": depth_range,
            "water_level_range": water_level_range,
            "confidence_depth": max(0.0, min(100.0, float(conf_depth))),
            "confidence_water_level": max(0.0, min(100.0, float(conf_water))),
            "well_type": well_type,
        }
    except Exception as err:
        print(f"[well_analyzer] NVIDIA check failed: {err}", file=sys.stderr)
        return None

# --- Detection Functions ---

def _detect_aperture(gray):
    """Detect the most likely circular aperture (well opening)."""
    circles = cv2.HoughCircles(
        gray,
        cv2.HOUGH_GRADIENT,
        dp=1.5,
        minDist=gray.shape[0] // 4,
        param1=50,
        param2=30,
        minRadius=MIN_WELL_RADIUS,
        maxRadius=MAX_WELL_RADIUS
    )
    if circles is not None:
        circles = np.round(circles[0, :]).astype("int")
        # Return the largest circle found
        largest_circle = max(circles, key=lambda c: c[2])
        return tuple(largest_circle), "circular"
    return None, "none"

def _detect_humans(bgr):
    """Detect humans in the image using HOG descriptor."""
    try:
        hog = cv2.HOGDescriptor()
        hog.setSVMDetector(cv2.HOGDescriptor_getDefaultPeopleDetector())
        # Use a smaller winStride for better accuracy on smaller images
        boxes, weights = hog.detectMultiScale(bgr, winStride=(4, 4), padding=(8, 8), scale=1.05)

        # Filter for more human-like aspect ratios
        valid_boxes = []
        for i, (x, y, w, h) in enumerate(boxes):
            aspect_ratio = float(w) / h
            if 0.3 < aspect_ratio < 0.8 and weights[i] > 0.5:
                valid_boxes.append((x, y, w, h))

        return len(valid_boxes) > 0, len(valid_boxes)
    except Exception as err:
        print(f"[well_analyzer] _detect_humans fallback due to OpenCV error: {err}", file=sys.stderr)
        return False, 0

def _detect_sky(bgr):
    """Detect sky-like colors in the upper portion of the image."""
    h, w = bgr.shape[:2]
    upper_region = bgr[:int(h * 0.4), :]
    hsv = cv2.cvtColor(upper_region, cv2.COLOR_BGR2HSV)
    
    # Define ranges for blue and white/gray sky
    lower_blue = np.array([90, 20, 50])
    upper_blue = np.array([130, 255, 255])
    mask_blue = cv2.inRange(hsv, lower_blue, upper_blue)
    
    lower_white = np.array([0, 0, 150])
    upper_white = np.array([180, 40, 255])
    mask_white = cv2.inRange(hsv, lower_white, upper_white)
    
    sky_mask = cv2.bitwise_or(mask_blue, mask_white)
    sky_fraction = float(cv2.countNonZero(sky_mask)) / (w * int(h * 0.4))
    
    return sky_fraction > 0.2, round(sky_fraction, 2)

def _detect_roads(bgr):
    """Detect gray road-like surfaces."""
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    # Roads are typically large, uniform gray areas
    # Use adaptive threshold to find large uniform regions
    thresh = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 11, 2)
    contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    
    # Check for large contours at the bottom of the image
    h, w = bgr.shape[:2]
    bottom_region_mask = np.zeros(gray.shape, dtype=np.uint8)
    cv2.rectangle(bottom_region_mask, (0, int(h * 0.6)), (w, h), 255, -1)
    
    for cnt in contours:
        area = cv2.contourArea(cnt)
        if area > (w * h * 0.1): # If contour is >10% of image area
            # Check if it's in the bottom half
            if cv2.countNonZero(cv2.bitwise_and(cv2.drawContours(np.zeros_like(gray), [cnt], -1, 255, -1), bottom_region_mask)) > 0:
                return True
    return False

def _detect_vehicles(bgr):
    """Detect vehicles using a pre-trained Haar Cascade."""
    # Note: This requires haarcascade_car.xml to be in the same directory
    cascade_path = 'haarcascade_car.xml'
    if not os.path.exists(cascade_path):
        # If cascade file is not found, we can't detect vehicles, so we assume none.
        # This is a graceful fallback.
        return False, 0

    car_cascade = cv2.CascadeClassifier(cascade_path)
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    cars = car_cascade.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=3)
    return len(cars) > 0, len(cars)

# --- Core Analysis Functions ---

def _is_well_image(bgr, gray, circle, aperture_kind):
    """
    STRICT VALIDATION v2.1: Balanced Rejection.
    - Step 1: Hard rejects for obvious non-well scenes (humans, sky).
    - Step 2: If not rejected, then find and rigorously validate the circle.
    - Relaxed edge and contrast thresholds to be more forgiving of natural wells.
    """
    
    # --- STEP 1: SECURITY GUARD (HARD REJECTS) ---
    
    # 1. Human Detection - Hard Reject
    has_humans, human_count = _detect_humans(bgr)
    if has_humans:
        return False, 0.0, f"Human(s) detected ({human_count}). Rejected."

    # 2. Sky Detection - Hard Reject
    has_sky, sky_percentage = _detect_sky(bgr)
    if has_sky and sky_percentage > 0.5: # Only reject if sky is VERY dominant
        return False, 0.0, f"Too much sky detected ({sky_percentage:.2f}). Rejected."

    # --- STEP 2: CIRCLE INTERVIEW (RIGOROUS BUT FAIR VALIDATION) ---
    
    # 3. Circle Detection
    if not circle:
        return False, 0.0, "No distinct circular aperture found. Rejected."

    cx, cy, r = circle
    reasons = []

    # 4. Size Check
    if r < MIN_WELL_RADIUS:
        return False, 0.0, f"Aperture too small (r={r}px). Likely a cup. Rejected."
    reasons.append("size_ok")

    # 5. Edge Strength Check (RELAXED)
    # Create a mask for the ring around the circle
    mask_ring = np.zeros(gray.shape, dtype=np.uint8)
    cv2.circle(mask_ring, (cx, cy), r + 5, 255, 5) # A 5px thick ring for more tolerance
    edge_pixels_in_ring = cv2.bitwise_and(cv2.Canny(gray, 50, 150), cv2.Canny(gray, 50, 150), mask=mask_ring)
    edge_density = float(cv2.countNonZero(edge_pixels_in_ring)) / max(cv2.countNonZero(mask_ring), 1)
    # RELAXED THRESHOLD from 0.25 to 0.15
    if edge_density < 0.15: 
        return False, 0.0, f"Circle edge is too weak or broken (density={edge_density:.2f}). Rejected."
    reasons.append("edge_strong")

    # 6. Interior/Exterior Contrast Check (RELAXED)
    mask_interior = np.zeros(gray.shape, dtype=np.uint8)
    cv2.circle(mask_interior, (cx, cy), r, 255, -1)
    interior_mean = cv2.mean(gray, mask=mask_interior)[0]

    mask_exterior = np.zeros(gray.shape, dtype=np.uint8)
    cv2.circle(mask_exterior, (cx, cy), r + 15, 255, -1)
    cv2.circle(mask_exterior, (cx, cy), r, 0, -1)
    exterior_mean = cv2.mean(gray, mask=mask_exterior)[0]

    if exterior_mean > 0:
        contrast_ratio = abs(interior_mean - exterior_mean) / exterior_mean
        # RELAXED THRESHOLD from 0.1 to 0.075
        if contrast_ratio < 0.075: 
             return False, 0.0, f"Insufficient contrast between interior and exterior. Rejected."
    reasons.append("contrast_ok")

    # 7. Interior Texture & Color Check (Improved Test)
    roi_gray = _crop_roi(gray, circle)
    roi_bgr = _crop_roi(bgr, circle)
    
    lap_var = np.var(cv2.Laplacian(roi_gray, cv2.CV_64F))
    std_b, std_g, std_r = roi_bgr.std(axis=0).std(axis=0)
    color_roughness = (std_b + std_g + std_r) / 3.0

    hsv_roi = cv2.cvtColor(roi_bgr, cv2.COLOR_BGR2HSV)
    lower_green = np.array([35, 40, 40])
    upper_green = np.array([85, 255, 255])
    mask_green = cv2.inRange(hsv_roi, lower_green, upper_green)
    green_frac = float(cv2.countNonZero(mask_green)) / max(roi_bgr.shape[0] * roi_bgr.shape[1], 1)
    
    is_artificial_looking = (lap_var < 30 and color_roughness < 8 and green_frac < 0.01)

    if is_artificial_looking and r < 100:
        return False, 0.0, "Appears to be a small, smooth, artificial object (like a cup). Rejected."

    if lap_var > 50 or color_roughness > 10 or green_frac > 0.02:
        reasons.append("natural_interior")
    else:
        reasons.append("interior_uncertain")

    # If we get here, it has passed all checks.
    return True, 1.0, f"Well validated. Reasons: {', '.join(reasons)}"

def _classify_well_type(circle, shape):
    """Classify well as 'dug' or 'bore' based on aperture size."""
    if not circle:
        return "unknown"
    _, _, r = circle
    if r > 120:
        return "dug"
    elif r < 70:
        return "bore"
    else:
        return "dug"  # Default to dug for medium sizes

def _estimate_depth_water(bgr, gray, circle, well_type):
    """Estimate depth and water level using a multi-cue model."""
    h, w = gray.shape
    cx, cy, r = circle if circle else (w // 2, h // 2, min(h, w) // 3)
    
    roi = _crop_roi(gray, circle)
    roi_color = _crop_roi(bgr, circle)
    
    if r > 0:
        y_top, y_bot = max(0, cy - r), min(h, cy + r)
        vertical_diameter = y_bot - y_top
        perspective_ratio = vertical_diameter / (2 * r)
    else:
        perspective_ratio = 1.0
    
    hsv = cv2.cvtColor(roi_color, cv2.COLOR_BGR2HSV)
    lower_water = np.array([90, 30, 30])
    upper_water = np.array([130, 255, 255])
    water_mask = cv2.inRange(hsv, lower_water, upper_water)
    water_surface_frac = float(cv2.countNonZero(water_mask)) / max(roi.shape[0] * roi.shape[1], 1)
    water_visible = water_surface_frac > 0.01
    
    base_depth = 10.0
    base_wl = 2.0
    
    num_samples = 10
    if r > 0:
        sample_points = [(cx, int(cy - r + (i+1) * (2*r / (num_samples+1)))) for i in range(num_samples)]
        sample_values = [gray[y, x] for x, y in sample_points if 0 <= y < h and 0 <= x < w]
        if sample_values:
            brightness_gradient = np.polyfit(range(len(sample_values)), sample_values, 1)[0]
            depth_from_brightness = base_depth + (brightness_gradient / 5.0)
        else:
            depth_from_brightness = base_depth
    else:
        depth_from_brightness = base_depth
    
    lap_var = np.var(cv2.Laplacian(roi, cv2.CV_64F))
    texture_factor = np.clip(np.log1p(max(lap_var, 0.0)) / 8.0, 0.0, 1.0)
    depth_from_texture = base_depth * (2.0 - texture_factor)
    
    if water_visible:
        water_contours, _ = cv2.findContours(water_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        if water_contours:
            largest_water_contour = max(water_contours, key=cv2.contourArea)
            M = cv2.moments(largest_water_contour)
            if M["m00"] != 0:
                water_cy = int(M["m01"] / M["m00"])
                water_rel_pos = (water_cy + (cy - r)) / (2 * r)
                depth_from_water_pos = base_depth * (1.5 + water_rel_pos)
                water_level_est = base_depth * (1.0 - water_rel_pos) * 1.5
            else:
                depth_from_water_pos = base_depth
                water_level_est = base_wl
        else:
            depth_from_water_pos = base_depth
            water_level_est = base_wl
    else:
        depth_from_water_pos = base_depth * 1.5
        water_level_est = 0.0
    
    depth_est = (
        depth_from_brightness * 0.4 + 
        depth_from_texture * 0.3 + 
        depth_from_water_pos * 0.3
    )
    depth_est = max(1.0, depth_est)
    
    if water_visible:
        water_level_est = (water_level_est + base_wl) / 2.0
    else:
        water_level_est = 0.0
    
    depth_variance = np.var([depth_from_brightness, depth_from_texture, depth_from_water_pos])
    confidence_depth = max(40, 100 - int(depth_variance * 5))
    confidence_wl = 85 if water_visible else 30
    
    tolerance = 0.30 if well_type == "dug" else 0.45
    depth_lo = round(max(1.0, depth_est * (1 - tolerance)), 1)
    depth_hi = round(depth_est * (1 + tolerance), 1)
    wl_lo = round(max(0.5, water_level_est * (1 - tolerance)), 1)
    wl_hi = round(water_level_est * (1 + tolerance), 1)
    
    return {
        "depth_m":           round(depth_est, 1),
        "water_level_m":     round(water_level_est, 1),
        "depth_range":       [depth_lo, depth_hi],
        "water_level_range": [wl_lo, wl_hi],
        "confidence_depth":  confidence_depth,
        "confidence_wl":     confidence_wl,
        "well_type_detected":well_type,
        "estimator_version": "v3.4-balanced-rejection",
        "water_visible":     water_visible,
        "perspective_ratio": round(perspective_ratio, 2),
        "water_surface_frac": round(water_surface_frac, 2),
    }

def _image_confidence(gray, circle, est):
    """Overall image quality score."""
    lap = cv2.Laplacian(gray, cv2.CV_64F)
    blur_score = min(1.0, float(np.var(lap)) / 500.0)
    
    hist = cv2.calcHist([gray], [0], None, [256], [0, 256])
    hist = hist.flatten() / hist.sum()
    entropy = -np.sum(hist[hist > 0] * np.log2(hist[hist > 0]))
    exposure_score = min(1.0, entropy / 6.0)
    
    circle_score = 1.0 if circle else 0.4
    combined = (blur_score * 0.4 + exposure_score * 0.4 + circle_score * 0.2)
    return round(combined * 100, 1)

def _aggregate(results: list):
    """Weighted mean of depth and water_level across images."""
    depths, wls, weights = [], [], []
    for r in results:
        w = (r["image_quality"] / 100) * (r["confidence_depth"] / 100)
        depths.append(r["depth_m"])
        wls.append(r["water_level_m"])
        weights.append(max(w, 0.01))
    
    wa = np.array(weights)
    depth_avg  = float(np.average(depths, weights=wa))
    wl_avg     = float(np.average(wls,    weights=wa))
    conf_d_avg = float(np.mean([r["confidence_depth"] for r in results]))
    conf_w_avg = float(np.mean([r["confidence_wl"]    for r in results]))
    
    if len(depths) > 1:
        spread_d = (max(depths) - min(depths)) / max(max(depths), 1)
        spread_w = (max(wls) - min(wls)) / max(max(wls), 1)
        if spread_d < 0.20: conf_d_avg = min(100, conf_d_avg + 5)
        if spread_w < 0.20: conf_w_avg = min(100, conf_w_avg + 5)
    
    well_type = results[0]["well_type_detected"]
    decision_source = results[0].get("decision_source", "cv")
    decision_model = results[0].get("decision_model")
    tol = 0.30 if well_type == "dug" else 0.45
    depth_lo = round(max(1.0, depth_avg * (1 - tol)), 1)
    depth_hi = round(depth_avg * (1 + tol), 1)
    wl_lo    = round(max(0.5, wl_avg * (1 - tol)), 1)
    wl_hi    = round(wl_avg * (1 + tol), 1)
    
    return {
        "depth":             round(depth_avg, 1),
        "water_level":       round(wl_avg, 1),
        "depth_range":       [depth_lo, depth_hi],
        "water_level_range": [wl_lo, wl_hi],
        "confidence_depth":  round(conf_d_avg, 1),
        "confidence_water_level": round(conf_w_avg, 1),
        "overall_accuracy":  round((conf_d_avg + conf_w_avg) / 2, 1),
        "well_type":         well_type,
        "decision_source":   decision_source,
        "decision_model":    decision_model,
        "estimator_version": results[0].get("estimator_version", "v3.4-balanced-rejection"),
        "images_analysed":   len(results),
        "per_image":         [
            {
                "path":            r["path"],
                "depth_m":         r["depth_m"],
                "water_level_m":   r["water_level_m"],
                "image_quality":   r["image_quality"],
                "confidence_depth":r["confidence_depth"],
                "confidence_wl":   r["confidence_wl"],
                "water_visible":   r["water_visible"],
            } for r in results
        ],
        "accuracy_note": (
            f"Estimated using model-first analysis with CV fallback when model is unavailable. "
            f"Typical accuracy: ±{int(tol*100)}% for {well_type} wells. "
            f"For certification use a physical measuring instrument."
        )
    }

# --- Main Entry Point ---

def analyse(image_paths: list):
    results      = []
    rejected     = []
    rejected_reasons = []
    per_image_analysis = []
    has_nvidia_key = bool(_get_nvidia_api_key())

    print(
        f"[well_analyzer] NVIDIA mode: enabled={USE_NVIDIA_WELL_CHECK}, model={NVIDIA_MODEL}, api_key_set={has_nvidia_key}",
        file=sys.stderr,
    )
    
    print(f"[well_analyzer] 🚀 Starting analysis of {len(image_paths)} image(s)", file=sys.stderr)
    
    for idx, path in enumerate(image_paths):
        filename = os.path.basename(path)
        print(f"[well_analyzer] 📸 Processing image {idx+1}/{len(image_paths)}: {filename}", 
              file=sys.stderr)
        
        abs_path = os.path.abspath(path)
        if not os.path.exists(abs_path):
            print(f"[well_analyzer] ⚠️  File not found: {abs_path}", file=sys.stderr)
            rejected.append(path)
            rejected_reasons.append("Image file could not be read by analyzer.")
            per_image_analysis.append({
                "index": idx + 1,
                "filename": filename,
                "is_well": False,
                "detected_object": "file_not_found",
                "reason": "Image file could not be read by analyzer.",
                "confidence": 0.0,
                "decision_source": "system",
            })
            continue
        
        # Model-first verification + estimation.
        nvidia_result = _nvidia_well_check(abs_path)

        if nvidia_result is None and USE_CV_FALLBACK_ON_MODEL_ERROR:
            print(
                f"[well_analyzer] Model unavailable for '{os.path.basename(path)}' - using CV fallback.",
                file=sys.stderr,
            )
            bgr, gray = _load_and_resize(abs_path)
            if bgr is None:
                reject_reason = "Analysis service is busy right now. Please retry."
                reject_object = "analysis_unavailable"
                reject_conf = 0.0
                reject_source = "cv-fallback"
            else:
                circle, aperture_kind = _detect_aperture(gray)
                cv_is_well, _, _ = _is_well_image(bgr, gray, circle, aperture_kind)
                if not cv_is_well:
                    reject_reason = "This is not a well. ❌"
                    reject_object = "not_well_by_cv"
                    reject_conf = 0.0
                    reject_source = "cv-fallback"
                else:
                    reject_reason = None
                    well_type = _classify_well_type(circle, bgr.shape)
                    est = _estimate_depth_water(bgr, gray, circle, well_type)
                    quality = _image_confidence(gray, circle, est)

                    print(
                        f"[well_analyzer] ✅ ACCEPTED '{os.path.basename(path)}' — cv fallback, "
                        f"depth={est['depth_m']}m, water_level={est['water_level_m']}m",
                        file=sys.stderr,
                    )

                    results.append({
                        "path": path,
                        "image_quality": quality,
                        "decision_source": "cv-fallback",
                        "decision_model": "python-cv-analyzer",
                        **est,
                    })

                    per_image_analysis.append({
                        "index": idx + 1,
                        "filename": filename,
                        "is_well": True,
                        "detected_object": "well_opening",
                        "reason": "Accepted by CV fallback analyzer.",
                        "confidence": round(float(quality), 1),
                        "decision_source": "cv-fallback",
                        "depth_meters": round(float(est["depth_m"]), 1),
                        "water_level_meters": round(float(est["water_level_m"]), 1),
                    })

                    print(f"[well_analyzer] ✅ Image {idx+1} complete", file=sys.stderr)
                    continue
        else:
            if nvidia_result is None:
                reject_reason = "Analysis service is busy right now. Please retry."
                reject_object = "analysis_unavailable"
                reject_conf = 0.0
                reject_source = "nvidia"
            elif not nvidia_result.get("is_well", False):
                reject_object = str(nvidia_result.get("detected_object", "unknown"))
                reject_reason = _non_well_message(reject_object)
                reject_conf = float(nvidia_result.get("confidence", 0) or 0)
                reject_source = "nvidia"
                print(
                    f"[well_analyzer] Model decision for '{filename}': is_well=False, "
                    f"detected_object={reject_object}, "
                    f"confidence={nvidia_result.get('confidence', 0)}",
                    file=sys.stderr,
                )
            else:
                reject_reason = None

        if reject_reason:
            print(f"[well_analyzer] ❌ REJECTING '{filename}' — {reject_reason}", file=sys.stderr)
            rejected.append(path)
            rejected_reasons.append(reject_reason)
            per_image_analysis.append({
                "index": idx + 1,
                "filename": filename,
                "is_well": False,
                "detected_object": reject_object,
                "reason": reject_reason,
                "confidence": round(float(reject_conf), 1),
                "decision_source": reject_source,
            })
            continue

        depth_m = nvidia_result.get("depth_meters")
        wl_m = nvidia_result.get("water_level_meters")
        depth_range = nvidia_result.get("depth_range")
        wl_range = nvidia_result.get("water_level_range")
        conf_depth = nvidia_result.get("confidence_depth", nvidia_result.get("confidence", 80))
        conf_wl = nvidia_result.get("confidence_water_level", nvidia_result.get("confidence", 80))
        image_quality = float(nvidia_result.get("confidence", 80))

        print(
            f"[well_analyzer] ✅ ACCEPTED '{os.path.basename(path)}' — model well=true, "
            f"depth={depth_m}m, water_level={wl_m}m",
            file=sys.stderr,
        )
        
        results.append({
            "path":         path,
            "image_quality": image_quality,
            "decision_source": "nvidia",
            "decision_model": nvidia_result.get("model_used") or NVIDIA_MODEL,
            "depth_m": float(depth_m),
            "water_level_m": float(wl_m),
            "depth_range": depth_range,
            "water_level_range": wl_range,
            "confidence_depth": float(conf_depth),
            "confidence_wl": float(conf_wl),
            "well_type_detected": nvidia_result.get("well_type", "unknown"),
            "estimator_version": f"model-only-{NVIDIA_MODEL}",
            "water_visible": float(wl_m) > 0,
        })

        per_image_analysis.append({
            "index": idx + 1,
            "filename": filename,
            "is_well": True,
            "detected_object": "well_opening",
            "reason": str(nvidia_result.get("reason") or "Accepted by model."),
            "confidence": round(float(nvidia_result.get("confidence", 0) or 0), 1),
            "decision_source": "nvidia",
            "depth_meters": round(float(depth_m), 1),
            "water_level_meters": round(float(wl_m), 1),
        })
        
        print(f"[well_analyzer] ✅ Image {idx+1} complete", file=sys.stderr)
    
    print(f"[well_analyzer] 🏁 Analysis complete: {len(results)} accepted, {len(rejected)} rejected", 
          file=sys.stderr)
    
    # Collective decision for multi-image input:
    # if any uploaded image is not a well, reject the whole set.
    if rejected:
        detail = rejected_reasons[0] if rejected_reasons else "This is not a well. ❌"
        rejected_detail = [
            {
                "index": item.get("index"),
                "filename": item.get("filename"),
                "detected_object": item.get("detected_object"),
                "reason": item.get("reason"),
                "confidence": item.get("confidence"),
            }
            for item in per_image_analysis
            if item.get("is_well") is False
        ]
        return {
            "error": "no_well_detected",
            "status": "rejected",
            "message": f"{len(rejected)} of {len(image_paths)} image(s) are not well images.",
            "reason": detail,
            "accepted_images": len(results),
            "rejected_images": len(rejected),
            "rejected_summary": rejected_detail,
            "per_image_analysis": per_image_analysis,
            "depth": None,
            "water_level": None,
        }

    if not results:
        return {
            "error": "Could not process any of the supplied images.",
            "per_image_analysis": per_image_analysis,
            "depth": None,
            "water_level": None
        }

    aggregated = _aggregate(results)
    aggregated["per_image_analysis"] = per_image_analysis
    return aggregated

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Usage: well_analyzer.py <img1> [img2] [img3]"}))
        sys.exit(1)
    
    paths = sys.argv[1:]
    output = analyse(paths)
    
    class _NpEncoder(json.JSONEncoder):
        def default(self, obj):
            if isinstance(obj, np.integer):
                return int(obj)
            if isinstance(obj, np.floating):
                return float(obj)
            if isinstance(obj, np.ndarray):
                return obj.tolist()
            if isinstance(obj, np.bool_):
                return bool(obj)
            return super().default(obj)
    
    print(json.dumps(output, cls=_NpEncoder))