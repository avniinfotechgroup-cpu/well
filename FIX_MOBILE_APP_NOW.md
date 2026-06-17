# 🔥 URGENT FIX - Mobile App Still Using Old IP

## 🚨 Problem

**App log shows:**
```
LOG  API Base URL: http://192.168.110.141:5000/api  ❌ OLD IP (cached)
```

**But .env file has:**
```
EXPO_PUBLIC_API_URL=http://192.168.110.144:5000/api  ✅ NEW IP
```

**Root Cause:** Expo Metro bundler has cached the old environment variable!

---

## ✅ SOLUTION - Clear Expo Cache

### Step 1: Stop Expo Completely
```bash
# Press Ctrl+C in Expo terminal
# OR close the terminal window
```

### Step 2: Clear Expo Cache
```bash
cd mobile-app

# Clear all caches
npx expo start --clear
```

### Step 3: If Still Not Working - Nuclear Option
```bash
cd mobile-app

# Delete all cache folders
rm -rf .expo
rm -rf node_modules/.cache
rm -rf dist

# Restart with clear
npx expo start --clear
```

### Step 4: Reload App on Phone
- Shake phone
- Press "Reload"
- OR close app completely and reopen

---

## 🔍 Verify Fix

After reload, you should see:
```
LOG  API Base URL: http://192.168.110.144:5000/api  ✅ NEW IP
LOG  ✅ Login successful
```

---

## 🎯 Alternative: Hardcode IP (Quick Test)

If cache clear doesn't work, temporarily hardcode the IP:

### Edit: `mobile-app/src/config/api.js`

**Find line ~38:**
```javascript
const FALLBACK_API_URL = 'http://localhost:5000/api'
```

**Change to:**
```javascript
const FALLBACK_API_URL = 'http://192.168.110.144:5000/api'
```

**Then restart Expo:**
```bash
npx expo start --clear
```

---

## 🧪 Test Backend First

Before testing mobile app, verify backend is accessible:

### From PC:
```bash
curl http://192.168.110.144:5000/api/health
```

### From Mobile Browser:
Open Chrome/Safari on phone and go to:
```
http://192.168.110.144:5000/api/health
```

**Should see:** `{"status":"ok",...}`

**If mobile browser FAILS:**
- ❌ Firewall is blocking
- ❌ PC and phone on different WiFi networks
- ❌ Backend not accessible on network

---

## 🔥 Firewall Fix (If Mobile Browser Also Fails)

### Run as Administrator:
```powershell
# Allow port 5000 through firewall
New-NetFirewallRule -DisplayName "Node Backend 5000" -Direction Inbound -LocalPort 5000 -Protocol TCP -Action Allow

# Verify rule was created
Get-NetFirewallRule -DisplayName "Node Backend 5000"
```

---

## 🌐 Last Resort: Use Expo Tunnel

If nothing works, use tunnel mode (bypasses all network issues):

```bash
cd mobile-app

# Stop current Expo (Ctrl+C)

# Start with tunnel
npx expo start --tunnel

# Wait for tunnel URL to appear
# App will automatically use tunnel
```

**Tunnel Benefits:**
- ✅ No IP address needed
- ✅ No firewall issues
- ✅ Works on any network
- ✅ Works with mobile data

**Tunnel Drawbacks:**
- ⏱️ Slower (goes through internet)
- 🌐 Requires internet connection

---

## 📋 Complete Fix Checklist

- [ ] Stop Expo (Ctrl+C)
- [ ] Run: `npx expo start --clear`
- [ ] Reload app on phone (shake → reload)
- [ ] Check logs for new IP (144)
- [ ] Test login
- [ ] If fails: Test backend from mobile browser
- [ ] If browser fails: Add firewall rule
- [ ] If still fails: Use tunnel mode

---

## 🎯 Expected Success Logs

```
LOG  API Base URL: http://192.168.110.144:5000/api  ✅
LOG  Login attempt with: rumi@yopmail.com
LOG  ✅ Login successful for rumi@yopmail.com (student)
```

---

**IMPORTANT:** The key is `--clear` flag to clear Expo cache!

```bash
npx expo start --clear
```

---

**End of Fix Guide**
