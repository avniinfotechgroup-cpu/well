#!/usr/bin/env node

/**
 * Script to restore original rate limiting configuration
 * Run this before deploying to production
 */

const fs = require('fs');
const path = require('path');

const securityFilePath = path.join(__dirname, '../middleware/security.js');
const backupPath = securityFilePath + '.backup';

console.log('🔧 Restoring original rate limiting configuration...');

try {
  if (fs.existsSync(backupPath)) {
    const backupContent = fs.readFileSync(backupPath, 'utf8');
    fs.writeFileSync(securityFilePath, backupContent);
    fs.unlinkSync(backupPath); // Remove backup file
    console.log('✅ Original rate limiting configuration restored');
    console.log('🔄 Please restart your server for changes to take effect');
  } else {
    console.log('⚠️  No backup file found. Rate limiting may already be at original settings.');
  }
  
} catch (error) {
  console.error('❌ Error restoring rate limiting:', error.message);
  process.exit(1);
}