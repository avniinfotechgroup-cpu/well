module.exports = {
  apps: [
    {
      name: 'mohua-wells-api',
      script: 'server.js',
      instances: 'max', // Use all available CPU cores
      exec_mode: 'cluster',
      env: {
        NODE_ENV: 'development',
        PORT: 5000
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 5000
      },
      // Logging
      log_file: './logs/combined.log',
      out_file: './logs/out.log',
      error_file: './logs/error.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      
      // Process management
      max_memory_restart: '1G',
      restart_delay: 4000,
      max_restarts: 10,
      min_uptime: '10s',
      
      // Monitoring
      monitoring: false,
      
      // Advanced features
      watch: false,
      ignore_watch: ['node_modules', 'logs', 'uploads'],
      
      // Environment variables
      env_file: '.env',
      
      // Graceful shutdown
      kill_timeout: 5000,
      listen_timeout: 3000,
      
      // Health check
      health_check_grace_period: 3000,
      
      // Auto restart on file changes (development only)
      watch_options: {
        followSymlinks: false,
        usePolling: false
      }
    },
    {
      name: 'well-ai-backend',
      script: 'server.js',
      cwd: './aibackend',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'development',
        AI_BACKEND_HOST: '127.0.0.1',
        AI_BACKEND_PORT: 8000
      },
      env_production: {
        NODE_ENV: 'production',
        AI_BACKEND_HOST: '127.0.0.1',
        AI_BACKEND_PORT: 8000
      },
      log_file: './logs/ai-backend-combined.log',
      out_file: './logs/ai-backend-out.log',
      error_file: './logs/ai-backend-error.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      max_memory_restart: '512M',
      restart_delay: 4000,
      max_restarts: 10,
      min_uptime: '10s',
      watch: false,
      env_file: '../.env'
    }
  ],
  
  deploy: {
    production: {
      user: 'deploy',
      host: ['your-production-server.com'],
      ref: 'origin/main',
      repo: 'git@github.com:your-org/mohua-wells-api.git',
      path: '/var/www/mohua-wells-api',
      'post-deploy': 'npm install && npm --prefix aibackend install && npm run build && pm2 reload ecosystem.config.js --env production',
      'pre-setup': 'apt update && apt install git -y'
    },
    
    staging: {
      user: 'deploy',
      host: ['your-staging-server.com'],
      ref: 'origin/develop',
      repo: 'git@github.com:your-org/mohua-wells-api.git',
      path: '/var/www/mohua-wells-api-staging',
      'post-deploy': 'npm install && npm run build && pm2 reload ecosystem.config.js --env staging'
    }
  }
}