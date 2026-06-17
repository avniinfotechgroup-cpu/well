const analyzerService = require('../services/analyzerService');

function verifyApiKey(req) {
  const expected = process.env.AI_BACKEND_API_KEY || '';
  if (!expected) return true;
  return req.headers['x-api-key'] === expected;
}

class AnalyzeController {
  async analyze(req, res) {
    try {
      if (!verifyApiKey(req)) {
        return res.status(401).json({
          success: false,
          error: 'Invalid API key'
        });
      }

      const files = req.files || [];
      if (!files.length) {
        return res.status(400).json({
          success: false,
          error: 'At least one image is required'
        });
      }

      const latitude = req.body.latitude ? parseFloat(req.body.latitude) : null;
      const longitude = req.body.longitude ? parseFloat(req.body.longitude) : null;

      const result = await analyzerService.analyze(files, { latitude, longitude });
      return res.status(200).json(result);
    } catch (error) {
      const statusCode = error.statusCode || 502;
      return res.status(statusCode).json({
        success: false,
        error: error.message || 'Analysis failed'
      });
    }
  }
}

module.exports = new AnalyzeController();
