const axios = require('axios');
const FormData = require('form-data');

class AIGatewayService {
  constructor() {
    const configuredTimeout = parseInt(
      process.env.AI_BACKEND_TIMEOUT_MS ||
        process.env.WELL_ANALYZER_TIMEOUT_MS ||
        '120000',
      10
    );
    const analyzerBudget = parseInt(process.env.WELL_ANALYZER_TIMEOUT_MS || '0', 10);
    this.timeoutMs = analyzerBudget > configuredTimeout ? analyzerBudget : configuredTimeout;
    this.retryAttempts = parseInt(process.env.AI_BACKEND_RETRY_ATTEMPTS || '1', 10);
    this.analyzePath = process.env.AI_BACKEND_ANALYZE_PATH || '/analyze';
    this.apiKey = process.env.AI_BACKEND_API_KEY || process.env.AI_SERVICE_API_KEY || '';
    this.backendUrls = this.parseBackendUrls();
  }

  parseBackendUrls() {
    const urls = [];

    const csv = process.env.AI_BACKEND_URLS || process.env.AI_SERVICE_URL;
    if (csv) {
      urls.push(
        ...csv
          .split(',')
          .map((url) => url.trim())
          .filter(Boolean)
      );
    }

    const publicUrl = this.resolvePublicAiBackendUrl();
    if (publicUrl) {
      urls.push(publicUrl);
    }

    if (urls.length === 0) {
      urls.push('http://127.0.0.1:8000');
    }

    return [...new Set(urls.map((url) => url.replace(/\/+$/, '')))];
  }

  resolvePublicAiBackendUrl() {
    const explicit = String(process.env.AI_BACKEND_PUBLIC_URL || '').trim();
    if (explicit) {
      return explicit.replace(/\/+$/, '');
    }

    const apiBase = String(process.env.API_BASE_URL || '').trim().replace(/\/+$/, '');
    if (!apiBase || /localhost|127\.0\.0\.1/i.test(apiBase)) {
      return '';
    }

    return `${apiBase}/ai`;
  }

  async checkHealth() {
    for (const baseUrl of this.parseBackendUrls()) {
      try {
        const response = await axios.get(`${baseUrl}/health`, { timeout: 3000 });
        if (response.status >= 200 && response.status < 300) {
          return { ok: true, url: baseUrl };
        }
      } catch {
        // try next candidate
      }
    }

    return { ok: false, url: null };
  }

  async analyzeWellImages(files, metadata = {}) {
    if (!Array.isArray(files) || files.length === 0) {
      throw new Error('No image files available for AI forwarding');
    }

    const candidateUrls = this.parseBackendUrls();
    let lastError = null;

    for (const baseUrl of candidateUrls) {
      const targetUrl = `${baseUrl}${this.analyzePath}`;

      for (let attempt = 1; attempt <= this.retryAttempts; attempt++) {
        try {
          const form = new FormData();
          files.forEach((file) => {
            form.append('images', file.buffer, {
              filename: file.originalname || `image-${Date.now()}.jpg`,
              contentType: file.mimetype || 'image/jpeg'
            });
          });

          if (metadata.latitude !== undefined && metadata.latitude !== null) {
            form.append('latitude', String(metadata.latitude));
          }
          if (metadata.longitude !== undefined && metadata.longitude !== null) {
            form.append('longitude', String(metadata.longitude));
          }

          const headers = {
            ...form.getHeaders(),
            'x-request-id': `well-analyze-${Date.now()}-${attempt}`
          };

          if (this.apiKey) {
            headers['x-api-key'] = this.apiKey;
          }

          const response = await axios.post(targetUrl, form, {
            headers,
            timeout: this.timeoutMs,
            maxBodyLength: Infinity,
            maxContentLength: Infinity,
            validateStatus: (status) => status >= 200 && status < 500
          });

          if (response.status >= 400) {
            throw new Error(
              response.data?.error ||
                response.data?.message ||
                `AI backend returned HTTP ${response.status}`
            );
          }

          return this.validateAndNormalize(response.data, targetUrl);
        } catch (error) {
          lastError = error;
          const message = error.response?.data?.error || error.message;
          console.warn(
            `[AIGateway] Request failed (${targetUrl}) attempt ${attempt}/${this.retryAttempts}: ${message}`
          );

          if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
            break;
          }
        }
      }
    }

    const gatewayError = new Error(this.buildGatewayErrorMessage(lastError));
    gatewayError.statusCode = lastError?.code === 'ECONNABORTED' ? 504 : 502;
    throw gatewayError;
  }

  buildGatewayErrorMessage(error) {
    if (!error) {
      return 'AI analysis service is unavailable. Please try again later.';
    }

    if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
      return 'AI analysis service is not running. Please contact your administrator.';
    }

    if (error.code === 'ECONNABORTED') {
      return 'AI analysis timed out. The service may be busy — please try again in a moment.';
    }

    return `AI backend unavailable: ${error.message || 'all configured targets failed'}`;
  }

  validateAndNormalize(payload, sourceUrl) {
    if (!payload || typeof payload !== 'object') {
      const invalidPayloadError = new Error('AI backend returned an empty or invalid payload');
      invalidPayloadError.statusCode = 502;
      throw invalidPayloadError;
    }

    if (typeof payload.is_well !== 'boolean') {
      const invalidFieldError = new Error('AI backend payload missing boolean field "is_well"');
      invalidFieldError.statusCode = 502;
      throw invalidFieldError;
    }

    if (typeof payload.confidence !== 'number' || Number.isNaN(payload.confidence)) {
      const invalidFieldError = new Error('AI backend payload missing numeric field "confidence"');
      invalidFieldError.statusCode = 502;
      throw invalidFieldError;
    }

    const confidencePct = payload.confidence <= 1
      ? Math.round(payload.confidence * 100)
      : Math.round(payload.confidence);

    return {
      ...payload,
      confidence: Math.max(0, Math.min(100, confidencePct)),
      source: payload.source || sourceUrl
    };
  }
}

module.exports = new AIGatewayService();