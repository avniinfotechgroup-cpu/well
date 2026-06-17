const express = require('express');
const { auth } = require('../middleware/auth');
const profileController = require('../controllers/profileController');

const router = express.Router();

/**
 * @route   PATCH /api/v1/profile/location
 * @desc    Update logged-in student/mentor city and state only
 * @access  Private
 */
router.patch('/location', auth, profileController.updateLocation);

module.exports = router;
