const os = require('os');

/**
 * Get local IP address for mobile development
 */
function getLocalIP() {
  const interfaces = os.networkInterfaces();
  
  for (const name of Object.keys(interfaces)) {
    for (const interface of interfaces[name]) {
      // Skip over non-IPv4 and internal (i.e. 127.0.0.1) addresses
      if (interface.family === 'IPv4' && !interface.internal) {
        console.log(`🌐 Local IP Address: ${interface.address}`);
        console.log(`📱 Mobile API URL: http://${interface.address}:5001/api`);
        console.log(`🔗 Health Check: http://${interface.address}:5001/health`);
        return interface.address;
      }
    }
  }
  
  console.log('❌ No external IPv4 address found');
  return null;
}

if (require.main === module) {
  getLocalIP();
}

module.exports = getLocalIP;