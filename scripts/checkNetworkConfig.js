#!/usr/bin/env node

/**
 * Script to check network configuration and suggest correct API URLs
 */

const os = require('os');

console.log('🔍 Network Configuration Check\n');

// Get network interfaces
const interfaces = os.networkInterfaces();
const addresses = [];

Object.keys(interfaces).forEach(name => {
  interfaces[name].forEach(iface => {
    if (iface.family === 'IPv4' && !iface.internal) {
      addresses.push({
        name,
        address: iface.address,
        netmask: iface.netmask
      });
    }
  });
});

console.log('📡 Available Network Interfaces:');
addresses.forEach(addr => {
  console.log(`  ${addr.name}: ${addr.address}`);
});

console.log('\n🔧 Suggested API URLs for mobile app:');
addresses.forEach(addr => {
  console.log(`  http://${addr.address}:5001/api`);
});

console.log('\n📱 Current mobile app configuration:');
console.log('  http://192.168.110.96:5001/api');

console.log('\n✅ To fix the mobile app:');
console.log('1. Update mobile-app/src/config/api.js');
console.log('2. Replace the IP address with one from the list above');
console.log('3. Make sure your server is running on port 5001');
console.log('4. Ensure your mobile device is on the same network');

// Check if server is likely running
const serverPort = process.env.PORT || 5001;
console.log(`\n🚀 Expected server port: ${serverPort}`);
console.log('💡 Make sure your backend server is running with: npm run dev');