const express = require('express');
const router = express.Router();
const bankDetailsController = require('../controllers/bankDetailsController');
const { auth } = require('../middleware/auth');
const { requireStudent, requireAdminOrSuperadmin, requireMentor } = require('../middleware/rbac');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../uploads/bank-documents');
    // Create directory if it doesn't exist
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, `${req.user._id}-${uniqueSuffix}${path.extname(file.originalname)}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|pdf/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (extname && mimetype) {
      return cb(null, true);
    } else {
      cb(new Error('Only images (JPEG, PNG) and PDF files are allowed'));
    }
  }
});

/**
 * @route   POST /api/bank-details
 * @desc    Submit/Update bank details
 * @access  Student
 */
router.post('/',
  auth,
  requireStudent,
  upload.fields([
    { name: 'passbookImage', maxCount: 1 },
    { name: 'idCardImage', maxCount: 1 }
  ]),
  bankDetailsController.submitBankDetails
);

/**
 * @route   GET /api/bank-details
 * @desc    Get own bank details
 * @access  Student/Mentor
 */
router.get('/',
  auth,
  bankDetailsController.getBankDetails
);

/**
 * @route   POST /api/bank-details/mentor
 * @desc    Submit/Update mentor bank details
 * @access  Mentor
 */
router.post('/mentor',
  auth,
  requireMentor,
  upload.fields([
    { name: 'passbookImage', maxCount: 1 },
    { name: 'idCardImage', maxCount: 1 }
  ]),
  bankDetailsController.submitMentorBankDetails
);

/**
 * @route   GET /api/admin/bank-details
 * @desc    Get all students bank details
 * @access  Admin/Superadmin
 */
router.get('/admin/all',
  auth,
  requireAdminOrSuperadmin,
  bankDetailsController.getAllBankDetails
);

/**
 * @route   PUT /api/admin/bank-details/:userId/verify
 * @desc    Verify bank details
 * @access  Admin/Superadmin
 */
router.put('/admin/:userId/verify',
  auth,
  requireAdminOrSuperadmin,
  bankDetailsController.verifyBankDetails
);

/**
 * @route   GET /api/admin/bank-details/export
 * @desc    Export bank details to Excel
 * @access  Admin/Superadmin
 */
router.get('/admin/export',
  auth,
  requireAdminOrSuperadmin,
  bankDetailsController.exportBankDetails
);

/**
 * @route   GET /api/admin/bank-details/mentors
 * @desc    Get all mentors bank details
 * @access  Admin/Superadmin
 */
router.get('/admin/mentors',
  auth,
  requireAdminOrSuperadmin,
  bankDetailsController.getAllMentorBankDetails
);

/**
 * @route   GET /api/admin/bank-details/mentors/export
 * @desc    Export mentor bank details to Excel
 * @access  Admin/Superadmin
 */
router.get('/admin/mentors/export',
  auth,
  requireAdminOrSuperadmin,
  bankDetailsController.exportMentorBankDetails
);

module.exports = router;
