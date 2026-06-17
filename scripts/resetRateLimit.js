#!/usr/bin/env node

/**
 * Script to temporarily disable rate limiting for development
 * Run this script when you hit rate limits during development
 */

const fs = require('fs');
const path = require('path');

const securityFilePath = path.join(__dirname, '../middleware/security.js');

console.log('🔧 Temporarily disabling auth rate limiting for development...');

try {
  // Read the security middleware file
  let securityContent = fs.readFileSync(securityFilePath, 'utf8');
  
  // Create a backup
  const backupPath = securityFilePath + '.backup';
  if (!fs.existsSync(backupPath)) {
    fs.writeFileSync(backupPath, securityContent);
    console.log('✅ Created backup at:', backupPath);
  }
  
  // Modify the auth rate limit to be more permissive for development
  const originalAuthConfig = `auth: rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10, // Limit each IP to 10 login attempts per windowMs`;
    
  const developmentAuthConfig = `auth: rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: process.env.NODE_ENV === 'development' ? 1000 : 10, // Higher limit for development`;
  
  if (securityContent.includes(originalAuthConfig)) {
    securityContent = securityContent.replace(originalAuthConfig, developmentAuthConfig);
    fs.writeFileSync(securityFilePath, securityContent);
    console.log('✅ Rate limiting updated for development');
    console.log('🔄 Please restart your server for changes to take effect');
    console.log('⚠️  Remember to run "npm run restore-rate-limit" before production deployment');
  } else {
    console.log('⚠️  Rate limiting configuration not found or already modified');
  }
  
} catch (error) {
  console.error('❌ Error modifying rate limiting:', error.message);
  process.exit(1);
}