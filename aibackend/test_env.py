#!/usr/bin/env python3
"""Quick test to verify environment variables are loading correctly"""

import os
import sys

print("=" * 60)
print("ENVIRONMENT VARIABLE TEST")
print("=" * 60)

# Test NVIDIA configuration
print(f"\nNVIDIA_MODEL: {os.getenv('NVIDIA_MODEL', 'NOT SET')}")
print(f"NVIDIA_FALLBACK_MODELS: {os.getenv('NVIDIA_FALLBACK_MODELS', 'NOT SET')}")
print(f"NVIDIA_TIMEOUT_SEC: {os.getenv('NVIDIA_TIMEOUT_SEC', 'NOT SET')}")
print(f"NVIDIA_CONNECT_TIMEOUT_SEC: {os.getenv('NVIDIA_CONNECT_TIMEOUT_SEC', 'NOT SET')}")
print(f"NVIDIA_RETRY_COUNT: {os.getenv('NVIDIA_RETRY_COUNT', 'NOT SET')}")
print(f"NVIDIA_TOTAL_BUDGET_SEC: {os.getenv('NVIDIA_TOTAL_BUDGET_SEC', 'NOT SET')}")
print(f"USE_NVIDIA_MODEL_FALLBACK: {os.getenv('USE_NVIDIA_MODEL_FALLBACK', 'NOT SET')}")

# Parse and apply limits (same as well_analyzer.py)
NVIDIA_TIMEOUT_SEC = int(os.getenv("NVIDIA_TIMEOUT_SEC", "35"))
NVIDIA_CONNECT_TIMEOUT_SEC = int(os.getenv("NVIDIA_CONNECT_TIMEOUT_SEC", "10"))

print(f"\n--- After Parsing ---")
print(f"Parsed NVIDIA_TIMEOUT_SEC: {NVIDIA_TIMEOUT_SEC}")
print(f"Parsed NVIDIA_CONNECT_TIMEOUT_SEC: {NVIDIA_CONNECT_TIMEOUT_SEC}")

# Apply hardcoded limits
NVIDIA_CONNECT_TIMEOUT_SEC = max(3, min(NVIDIA_CONNECT_TIMEOUT_SEC, 15))
NVIDIA_TIMEOUT_SEC = max(6, min(NVIDIA_TIMEOUT_SEC, 40))

print(f"\n--- After Hardcoded Limits ---")
print(f"Final NVIDIA_CONNECT_TIMEOUT_SEC: {NVIDIA_CONNECT_TIMEOUT_SEC} (max 15)")
print(f"Final NVIDIA_TIMEOUT_SEC: {NVIDIA_TIMEOUT_SEC} (max 40)")

# Check fallback models
NVIDIA_FALLBACK_MODELS = [
    m.strip() for m in os.getenv(
        "NVIDIA_FALLBACK_MODELS",
        "meta/llama-3.2-90b-vision-instruct"
    ).split(",") if m.strip()
]

print(f"\n--- Fallback Models ---")
for i, model in enumerate(NVIDIA_FALLBACK_MODELS, 1):
    print(f"{i}. {model}")

print("\n" + "=" * 60)
print("TEST COMPLETE")
print("=" * 60)

# Expected output if .env is loaded correctly:
print("\n✅ EXPECTED VALUES:")
print("  NVIDIA_TIMEOUT_SEC: 35 (from .env)")
print("  Final NVIDIA_TIMEOUT_SEC: 35 (capped at 40)")
print("  Fallback Models: ['meta/llama-3.2-90b-vision-instruct']")
print("\n❌ IF YOU SEE:")
print("  NVIDIA_TIMEOUT_SEC: NOT SET")
print("  Final NVIDIA_TIMEOUT_SEC: 35 (default)")
print("  Then .env file is NOT being loaded!")
