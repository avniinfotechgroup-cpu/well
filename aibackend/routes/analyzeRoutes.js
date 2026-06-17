const express = require('express');
const multer = require('multer');
const analyzeController = require('../controllers/analyzeController');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE || '10485760', 10),
    files: 3
  }
});

router.get('/analyze', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Use POST /analyze with multipart/form-data and images field',
    expected: {
      method: 'POST',
      fields: ['images', 'latitude(optional)', 'longitude(optional)']
    }
  });
});

router.post('/analyze', upload.array('images', 3), analyzeController.analyze);

module.exports = router;
