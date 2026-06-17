const http = require('http');
const express = require('express');

const router = express.Router();

const AI_HOST = process.env.AI_BACKEND_HOST || '127.0.0.1';
const AI_PORT = parseInt(process.env.AI_BACKEND_PORT || '8000', 10);

/**
 * Proxy /api/ai/* → private AI backend (default http://127.0.0.1:8000/*).
 * Live URL example:
 *   https://internship.aicte-india.org/well-management/api/ai/health
 *   https://internship.aicte-india.org/well-management/api/ai/analyze
 */
router.use((req, res) => {
  const targetPath = req.url || '/';

  const proxyReq = http.request(
    {
      hostname: AI_HOST,
      port: AI_PORT,
      path: targetPath,
      method: req.method,
      headers: {
        ...req.headers,
        host: `${AI_HOST}:${AI_PORT}`,
      },
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(res);
    }
  );

  proxyReq.on('error', (error) => {
    if (res.headersSent) return;

    res.status(502).json({
      success: false,
      status: 'rejected',
      error: 'AI backend unavailable',
      reason: `AI backend unavailable: ${error.message}`,
    });
  });

  req.pipe(proxyReq);
});

module.exports = router;
