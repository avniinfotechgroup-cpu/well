const fs = require('fs').promises;
const path = require('path');
const { spawn } = require('child_process');

class AnalyzerService {
  constructor() {
    this.tmpDir = path.join(__dirname, '..', 'tmp');
    this.baseDir = path.join(__dirname, '..');
    this.timeoutMs = parseInt(
      process.env.AI_ANALYZER_TIMEOUT_MS ||
        process.env.WELL_ANALYZER_TIMEOUT_MS ||
        '210000',
      10
    );
    this.scriptPath = this.resolveScriptPath(process.env.AI_ANALYZER_SCRIPT_PATH);
    this.pythonExecutableRaw =
      process.env.AI_ANALYZER_PYTHON ||
      process.env.PYTHON_EXECUTABLE ||
      process.env.PYTHON_PATH ||
      'python';
  }

  resolveScriptPath(scriptPathEnv) {
    if (!scriptPathEnv) {
      return path.join(this.baseDir, 'well_analyzer.py');
    }

    if (path.isAbsolute(scriptPathEnv)) {
      return scriptPathEnv;
    }

    return path.resolve(this.baseDir, scriptPathEnv);
  }

  parseCommand(commandString) {
    const parts = String(commandString)
      .match(/(?:[^\s"]+|"[^"]*")+/g)
      ?.map((part) => part.replace(/^"|"$/g, '')) || ['python'];

    return {
      command: parts[0],
      baseArgs: parts.slice(1)
    };
  }

  async analyze(files, metadata = {}) {
    const tempFiles = [];
    try {
      await fs.mkdir(this.tmpDir, { recursive: true });

      for (const file of files) {
        const extension = path.extname(file.originalname || '') || '.jpg';
        const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${extension}`;
        const tempPath = path.join(this.tmpDir, fileName);
        await fs.writeFile(tempPath, file.buffer);
        tempFiles.push(tempPath);
      }

      const raw = await this.runAnalyzerScript(tempFiles);
      return this.normalizeResponse(raw, files.length, metadata);
    } finally {
      await Promise.all(
        tempFiles.map(async (filePath) => {
          try {
            await fs.unlink(filePath);
          } catch {
            // Ignore cleanup failures.
          }
        })
      );
    }
  }

  runAnalyzerScript(imagePaths) {
    return new Promise((resolve, reject) => {
      const { command, baseArgs } = this.parseCommand(this.pythonExecutableRaw);
      const args = [...baseArgs, this.scriptPath, ...imagePaths];
      console.log('[AIBACKEND] Analyzer start', {
        python: command,
        pythonArgs: baseArgs,
        script: this.scriptPath,
        images: imagePaths.length
      });
      const proc = spawn(command, args);

      let stdout = '';
      let stderr = '';

      const timer = setTimeout(() => {
        proc.kill();
        const timeoutError = new Error('Analyzer timeout');
        timeoutError.statusCode = 504;
        reject(timeoutError);
      }, this.timeoutMs);

      proc.stdout.on('data', (chunk) => {
        stdout += chunk.toString();
      });

      proc.stderr.on('data', (chunk) => {
        stderr += chunk.toString();
      });

      proc.on('error', (error) => {
        clearTimeout(timer);
        reject(new Error(`Failed to start analyzer process: ${error.message}`));
      });

      proc.on('close', (code) => {
        clearTimeout(timer);

        if (stderr && stderr.trim()) {
          // well_analyzer.py writes model/debug information to stderr.
          const stderrText = stderr.trim();
          const MAX_STDERR_LOG_CHARS = 8000;
          const safeStderr = stderrText.length > MAX_STDERR_LOG_CHARS
            ? `${stderrText.slice(0, MAX_STDERR_LOG_CHARS)}\n...[truncated ${stderrText.length - MAX_STDERR_LOG_CHARS} chars]`
            : stderrText;
          console.log('[AIBACKEND] Analyzer stderr:', safeStderr);
        }

        if (code !== 0) {
          reject(new Error(`Analyzer process failed: ${stderr || `exit code ${code}`}`));
          return;
        }

        try {
          const parsed = JSON.parse(stdout);
          console.log('[AIBACKEND] Analyzer result summary', {
            decision_source: parsed?.decision_source || null,
            decision_model: parsed?.decision_model || null,
            overall_accuracy: parsed?.overall_accuracy || null,
            error: parsed?.error || null,
            status: parsed?.status || null
          });
          resolve(parsed);
        } catch (error) {
          reject(new Error(`Invalid analyzer JSON output: ${stdout.slice(0, 300)}`));
        }
      });
    });
  }

  normalizeResponse(raw, imagesAnalyzed, metadata = {}) {
    const timestamp = new Date().toISOString();
    const perImageAnalysis = Array.isArray(raw?.per_image_analysis) ? raw.per_image_analysis : [];

    const isRejected =
      raw?.error === 'no_well_detected' ||
      raw?.status === 'rejected' ||
      raw?.success === false;

    if (isRejected) {
      return {
        success: true,
        is_well: false,
        confidence: this.toRatio(raw?.confidence, 1),
        reason: raw?.reason || raw?.message || 'This is not a well. ❌',
        images_analyzed: imagesAnalyzed,
        rejected_images: this.toNumber(raw?.rejected_images),
        accepted_images: this.toNumber(raw?.accepted_images),
        rejected_summary: Array.isArray(raw?.rejected_summary) ? raw.rejected_summary : [],
        per_image_analysis: perImageAnalysis,
        model: raw?.decision_model || 'well-analyzer-python',
        source: 'aibackend-node',
        timestamp
      };
    }

    return {
      success: true,
      is_well: true,
      confidence: this.toRatio(raw?.overall_accuracy, 0.85),
      reason: raw?.accuracy_note || 'Well detected',
      estimated_depth_meters: this.toNumber(raw?.depth),
      water_level_meters: this.toNumber(raw?.water_level),
      water_level: this.categorizeWaterLevel(this.toNumber(raw?.water_level), this.toNumber(raw?.depth)),
      depth_range: Array.isArray(raw?.depth_range) ? raw.depth_range : null,
      water_level_range: Array.isArray(raw?.water_level_range) ? raw.water_level_range : null,
      confidence_depth: this.toRatio(raw?.confidence_depth, null),
      confidence_water: this.toRatio(raw?.confidence_water_level, null),
      images_analyzed: this.toNumber(raw?.images_analysed) || imagesAnalyzed,
      per_image_analysis: perImageAnalysis,
      well_type: raw?.well_type || 'unknown',
      remarks: raw?.accuracy_note || null,
      model: raw?.decision_model || 'well-analyzer-python',
      source: 'aibackend-node',
      timestamp,
      geolocation: {
        latitude: metadata.latitude ?? null,
        longitude: metadata.longitude ?? null
      }
    };
  }

  toNumber(value) {
    if (typeof value === 'number' && !Number.isNaN(value)) {
      return value;
    }
    return null;
  }

  toRatio(value, fallback) {
    if (typeof value !== 'number' || Number.isNaN(value)) {
      return fallback;
    }
    if (value > 1) return Math.max(0, Math.min(1, value / 100));
    return Math.max(0, Math.min(1, value));
  }

  categorizeWaterLevel(waterLevel, depth) {
    if (typeof waterLevel !== 'number' || typeof depth !== 'number' || depth <= 0) {
      return null;
    }
    const percentage = (waterLevel / depth) * 100;
    if (percentage < 30) return 'low';
    if (percentage < 70) return 'medium';
    return 'high';
  }
}

module.exports = new AnalyzerService();
