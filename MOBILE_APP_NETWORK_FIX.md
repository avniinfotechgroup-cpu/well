# 🔧 Mobile App Network Error Fix

**Error:** `Network Error` when mobile app tries to connect to backend

**Current Setup:**
- Backend: Running on `0.0.0.0:5000` ✅
- Mobile App: Trying to connect to `http://192.168.110.141:5000/api` ❌

---

## 🎯 Problem

Mobile app cannot reach backend because:
1. **IP Address might have changed** (WiFi reconnect, DHCP)
2. **Windows Firewall blocking** incoming connections
3. **Mobile and PC not on same network**

---

## ✅ Solution 1: Find Current IP Address

### Step 1: Get Your PC's Current IP
```bash
# Windows PowerShell
ipconfig

# Look for "Wireless LAN adapter Wi-Fi" or "Ethernet adapter"
# Find: IPv4 Address . . . . . . . . . . : 192.168.X.X
```

### Step 2: Update Mobile App .env
```env
# mobile-app/.env
EXPO_PUBLIC_API_URL=http://YOUR_NEW_IP:5000/api

# Example:
# EXPO_PUBLIC_API_URL=http://192.168.1.100:5000/api
```

### Step 3: Restart Expo
```bash
cd mobile-app
# Press 'r' in Expo terminal to reload
# Or restart: npx expo start
```

---

## ✅ Solution 2: Allow Backend Through Windows Firewall

### Option A: Quick Fix (Temporary)
```powershell
# Run as Administrator
New-NetFirewallRule -DisplayName "Node Backend" -Direction Inbound -LocalPort 5000 -Protocol TCP -Action Allow
```

### Option B: Windows Firewall GUI
1. Open **Windows Defender Firewall**
2. Click **Advanced settings**
3. Click **Inbound Rules** → **New Rule**
4. Select **Port** → Next
5. Select **TCP** → Specific local ports: **5000** → Next
6. Select **Allow the connection** → Next
7. Check all profiles (Domain, Private, Public) → Next
8. Name: **Node Backend Port 5000** → Finish

---

## ✅ Solution 3: Test Backend Accessibility

### From PC (Should Work):
```bash
curl http://localhost:5000/api/health
# OR
curl http://127.0.0.1:5000/api/health
```

### From Mobile Browser (Test Network):
1. Open mobile browser (Chrome/Safari)
2. Go to: `http://YOUR_PC_IP:5000/api/health`
3. Should see: `{"status":"ok",...}`

**If mobile browser ALSO fails:**
- ❌ Firewall is blocking
- ❌ PC and mobile on different networks
- ❌ Backend not listening on 0.0.0.0

---

## ✅ Solution 4: Use Expo Tunnel (Alternative)

If local network doesn't work, use Expo tunnel:

### Step 1: Start Expo with Tunnel
```bash
cd mobile-app
npx expo start --tunnel
```

### Step 2: Update .env (Not needed for tunnel)
Tunnel automatically handles networking!

**Pros:**
- ✅ Works without firewall config
- ✅ Works on different networks
- ✅ Works with mobile data

**Cons:**
- ⏱️ Slower than local network
- 🌐 Requires internet connection

---

## 🔍 Debugging Steps

### 1. Check Backend is Running
```bash
# Should show backend listening on port 5000
netstat -ano | Select-String ":5000"
```

### 2. Check Your PC's IP Address
```bash
ipconfig
# Look for: IPv4 Address . . . . . . . . . . : 192.168.X.X
```

### 3. Test Backend from PC
```bash
curl http://localhost:5000/api/health
```

### 4. Test Backend from Mobile Browser
```
http://YOUR_PC_IP:5000/api/health
```

### 5. Check Mobile App Logs
```
Look for:
LOG  API Base URL: http://192.168.110.141:5000/api
```

### 6. Verify Same Network
- PC WiFi: Check network name
- Mobile WiFi: Should be SAME network name

---

## 📝 Current Configuration

### Backend (.env)
```env
PORT=5000
NODE_ENV=development
```

### Backend (server.js)
```javascript
app.listen(PORT, '0.0.0.0', () => {
  // Listening on ALL network interfaces ✅
})
```

### Mobile App (.env)
```env
EXPO_PUBLIC_API_URL=http://192.168.110.141:5000/api
```

---

## 🚀 Quick Fix Commands

### 1. Find Your IP
```powershell
(Get-NetIPAddress -AddressFamily IPv4 | Where-Object {$_.InterfaceAlias -like "*Wi-Fi*" -or $_.InterfaceAlias -like "*Ethernet*"}).IPAddress
```

### 2. Test Backend
```powershell
curl http://localhost:5000/api/health
```

### 3. Allow Firewall (Run as Admin)
```powershell
New-NetFirewallRule -DisplayName "Node Backend" -Direction Inbound -LocalPort 5000 -Protocol TCP -Action Allow
```

### 4. Update Mobile .env
```bash
# Replace with your actual IP
echo EXPO_PUBLIC_API_URL=http://YOUR_IP:5000/api > mobile-app/.env
```

### 5. Restart Mobile App
```bash
cd mobile-app
# Press 'r' in Expo terminal
```

---

## ✅ Expected Result

After fix:
```
LOG  API Base URL: http://192.168.X.X:5000/api
LOG  ✅ Login successful
```

---

## 🆘 Still Not Working?

### Try Expo Tunnel:
```bash
cd mobile-app
npx expo start --tunnel
```

### Or Use ngrok:
```bash
# Install ngrok: https://ngrok.com/download
ngrok http 5000

# Update mobile-app/.env with ngrok URL:
EXPO_PUBLIC_API_URL=https://xxxx-xx-xx-xx-xx.ngrok.io/api
```

---

**End of Guide**
