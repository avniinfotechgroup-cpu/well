const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const fs = require('fs');

require('dotenv').config({ path: path.join(__dirname, '.env'), override: false });
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), override: false });

const analyzeRoutes = require('./routes/analyzeRoutes');

const app = express();

const tmpDir = path.join(__dirname, 'tmp');
if (!fs.existsSync(tmpDir)) {
  fs.mkdirSync(tmpDir, { recursive: true });
}

app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors());
app.use(express.json({ limit: '10mb' }));

app.use((req, res, next) => {
  if (req.path === '/analyze') {
    console.log(`[AIBACKEND] ${new Date().toISOString()} ${req.method} ${req.path}`);
  }
  next();
});

app.get('/', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'aibackend-node',
    endpoints: {
      health: '/health',
      analyze: '/analyze'
    }
  });
});

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'aibackend-node',
    timestamp: new Date().toISOString(),
    analyzerScript: process.env.AI_ANALYZER_SCRIPT_PATH || path.join(__dirname, 'well_analyzer.py')
  });
});

app.use('/', analyzeRoutes);

app.use((err, req, res, next) => {
  console.error('[AIBACKEND] Unhandled error:', err);
  res.status(err.statusCode || 500).json({
    success: false,
    error: err.message || 'Internal server error'
  });
});

const PORT = parseInt(process.env.AI_BACKEND_PORT || '8000', 10);
const HOST = process.env.AI_BACKEND_HOST || '127.0.0.1';

app.listen(PORT, HOST, () => {
  console.log(`[AIBACKEND] running on http://${HOST}:${PORT}`);
});
