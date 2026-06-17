# 🔧 AI Backend Restart Instructions - CRITICAL

**Issue:** AI backend still using old configuration (12s timeout, dead model)  
**Cause:** Python process not restarted after code changes

---

## 🚨 Current Problem

**Logs show:**
```
Read timed out. (read timeout=12)  ❌ Still 12 seconds!
model 'microsoft/phi-3.5-vision-instruct' ... 410  ❌ Dead model still being called!
```

**This means:**
- AI backend Python process is still running with OLD code
- Environment variables not reloaded
- Code changes not applied

---

## ✅ SOLUTION: Complete Restart

### Step 1: Stop AI Backend
```bash
# In AI backend terminal:
Press Ctrl+C

# Wait for process to stop completely
# You should see: "Process terminated" or similar
```

### Step 2: Verify Process Stopped
```bash
# Optional: Check no Python processes running
Get-Process | Where-Object {$_.ProcessName -like "*python*"}

# If you see Python processes, kill them:
Stop-Process -Name python -Force
```

### Step 3: Restart AI Backend
```bash
cd aibackend
npm run dev

# Wait for:
# [AIBACKEND] running on http://127.0.0.1:8000
```

### Step 4: Test Environment Loading
```bash
# In aibackend directory:
python test_env.py

# Expected output:
# NVIDIA_TIMEOUT_SEC: 35 (from .env)
# Final NVIDIA_TIMEOUT_SEC: 35 (capped at 40)
# Fallback Models: ['meta/llama-3.2-90b-vision-instruct']
```

---

## 🧪 Verify Fix

### Test 1: Check Logs on Startup
```
[AIBACKEND] running on http://127.0.0.1:8000  ✅
```

### Test 2: Upload Images
Upload 3 well images and check logs:

**Expected (GOOD):**
```
[well_analyzer] NVIDIA mode: enabled=True, model=qwen/qwen3.5-122b-a10b
[well_analyzer] 🚀 Starting analysis of 3 image(s)
[well_analyzer] 📸 Processing image 1/3: image1.jpg
[well_analyzer] ✅ model succeeded (or timeout after 35s, not 12s!)
```

**If you still see:**
```
Read timed out. (read timeout=12)  ❌ OLD CODE STILL RUNNING!
```

**Then:**
1. AI backend not restarted properly
2. Wrong Python executable being used
3. .env file not in correct location

---

## 🔍 Troubleshooting

### Problem 1: Still Shows 12s Timeout

**Cause:** Old Python process still running

**Solution:**
```bash
# Kill all Python processes
Stop-Process -Name python -Force

# Restart AI backend
cd aibackend
npm run dev
```

---

### Problem 2: Dead Model Still Being Called

**Cause:** Environment variable not loaded

**Solution:**
```bash
# Verify .env file exists
ls aibackend/.env

# Check content
cat aibackend/.env | grep NVIDIA_FALLBACK_MODELS

# Should show:
# NVIDIA_FALLBACK_MODELS=meta/llama-3.2-90b-vision-instruct

# If shows phi-3.5, update it:
# Edit aibackend/.env and remove microsoft/phi-3.5-vision-instruct
```

---

### Problem 3: Environment Not Loading

**Cause:** .env file not being read by Python

**Solution:**
```bash
# Test environment loading
cd aibackend
python test_env.py

# If shows "NOT SET", then .env not loading
# Check if dotenv is installed:
pip list | grep python-dotenv

# If not installed:
pip install python-dotenv
```

---

## 📝 Expected Behavior After Fix

### Startup Logs:
```
[AIBACKEND] running on http://127.0.0.1:8000
```

### Image Analysis Logs:
```
[well_analyzer] NVIDIA mode: enabled=True, model=qwen/qwen3.5-122b-a10b, api_key_set=True
[well_analyzer] 🚀 Starting analysis of 3 image(s)
[well_analyzer] 📸 Processing image 1/3: image1.jpg

# If primary model degraded:
[well_analyzer] model error body (400): DEGRADED function cannot be invoked
[well_analyzer] cooling down model 'qwen/qwen3.5-122b-a10b' for 900s
[well_analyzer] switching to fallback model

# Fallback model should work with 35s timeout:
[well_analyzer] ✅ model 'meta/llama-3.2-90b-vision-instruct' succeeded
[well_analyzer] ✅ ACCEPTING 'image1.jpg' – This is a well. ✅
```

### Success Indicators:
- ✅ No "read timeout=12" errors
- ✅ No "microsoft/phi-3.5-vision-instruct" calls
- ✅ Fallback model succeeds (or times out after 35s, not 12s)
- ✅ Images accepted (not all rejected)

---

## 🎯 Quick Checklist

- [ ] Stop AI backend (Ctrl+C)
- [ ] Verify Python processes stopped
- [ ] Restart AI backend (`npm run dev`)
- [ ] Test environment loading (`python test_env.py`)
- [ ] Upload test images
- [ ] Check logs for 35s timeout (not 12s)
- [ ] Verify no phi-3.5 model calls
- [ ] Confirm images accepted

---

## 🔄 If Still Not Working

### Nuclear Option: Clean Restart

```bash
# 1. Stop AI backend
Ctrl+C

# 2. Kill all Python processes
Stop-Process -Name python -Force

# 3. Kill all Node processes (if needed)
Stop-Process -Name node -Force

# 4. Clear any cache
cd aibackend
rm -rf __pycache__
rm -rf *.pyc

# 5. Restart AI backend
npm run dev

# 6. Test
python test_env.py
```

---

## 📊 Configuration Summary

### Current Configuration (Should Be):
```env
# aibackend/.env
NVIDIA_TIMEOUT_SEC=35                    ✅
NVIDIA_CONNECT_TIMEOUT_SEC=10            ✅
NVIDIA_RETRY_COUNT=2                     ✅
NVIDIA_TOTAL_BUDGET_SEC=90               ✅
NVIDIA_FALLBACK_MODELS=meta/llama-3.2-90b-vision-instruct  ✅
USE_NVIDIA_MODEL_FALLBACK=1              ✅
```

### Python Script Limits:
```python
# aibackend/well_analyzer.py
NVIDIA_CONNECT_TIMEOUT_SEC = max(3, min(NVIDIA_CONNECT_TIMEOUT_SEC, 15))  # Max 15s
NVIDIA_TIMEOUT_SEC = max(6, min(NVIDIA_TIMEOUT_SEC, 40))                  # Max 40s
NVIDIA_TOTAL_BUDGET_SEC = max(20, min(NVIDIA_TOTAL_BUDGET_SEC, 100))     # Max 100s
```

### Effective Timeouts:
```
Connect: 10s (from .env, capped at 15s max)
Read:    35s (from .env, capped at 40s max)
Total:   90s (from .env, capped at 100s max)
```

---

## ✅ Success Criteria

**You'll know it's fixed when:**
1. ✅ Logs show "read timeout=35" (not 12)
2. ✅ No phi-3.5 model calls
3. ✅ Fallback model succeeds
4. ✅ Images accepted (not all rejected)

---

## 🆘 Still Having Issues?

### Check These:
1. **AI backend terminal** - Is it actually restarted?
2. **Python version** - Using correct Python?
3. **.env file** - In correct location (aibackend/.env)?
4. **Environment loading** - Run `python test_env.py`
5. **Process conflicts** - Multiple Python processes running?

### Get Help:
```bash
# Show current configuration
cd aibackend
python test_env.py

# Show running processes
Get-Process | Where-Object {$_.ProcessName -like "*python*" -or $_.ProcessName -like "*node*"}

# Show .env content
cat .env | grep NVIDIA
```

---

**CRITICAL: You MUST restart AI backend for changes to take effect!**

```bash
cd aibackend
# Press Ctrl+C
npm run dev
```

---

**End of Instructions**
