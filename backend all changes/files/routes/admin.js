const express = require('express');
const multer = require('multer');
const adminController = require('../controllers/adminController');
const { auth } = require('../middleware/auth');
const { requireAdminOrSuperadmin } = require('../middleware/rbac');

const router = express.Router();

// Configure multer for Excel upload
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
      'application/vnd.ms-excel', // .xls
      'text/csv' // .csv
    ];
    
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only Excel (.xlsx, .xls) and CSV files are allowed'));
    }
  }
});

/**
 * @route   GET /api/admin/teachers/template
 * @desc    Download Excel template for bulk teacher upload
 * @access  Public (sample data only, no auth needed)
 */
router.get('/teachers/template', adminController.downloadTeachersTemplate.bind(adminController));

// All other admin routes require authentication and admin role
router.use(auth);
router.use(requireAdminOrSuperadmin);

/**
 * @route   POST /api/admin/teachers/preview
 * @desc    Upload teacher Excel file and preview valid rows for selection
 * @access  Admin/Superadmin
 */
router.post('/teachers/preview', upload.single('file'), adminController.previewTeachers.bind(adminController));

/**
 * @route   POST /api/admin/teachers/upload
 * @desc    Upload teacher Excel file and create accounts
 * @access  Admin/Superadmin
 */
router.post('/teachers/upload', upload.single('file'), adminController.uploadTeachers);

/**
 * @route   POST /api/admin/teachers/onboard
 * @desc    Onboard selected teachers from uploaded Excel preview
 * @access  Admin/Superadmin
 */
router.post('/teachers/onboard', adminController.onboardSelectedTeachers.bind(adminController));

/**
 * @route   POST /api/admin/teachers/reset-passwords
 * @desc    Reset temporary passwords for selected mentors and resend credentials emails
 * @access  Admin/Superadmin
 */
router.post('/teachers/reset-passwords', adminController.resetMentorPasswords.bind(adminController));

/**
 * @route   PUT /api/admin/teachers/:id
 * @desc    Edit mentor details (name, email, phone, institution, active status)
 * @access  Admin/Superadmin
 */
router.put('/teachers/:id', adminController.updateMentor.bind(adminController));

/**
 * @route   POST /api/admin/assignments/create-bunches
 * @desc    Create random bunches and assign teachers to students
 * @access  Admin/Superadmin
 */
router.post('/assignments/create-bunches', adminController.createBunches);

/**
 * @route   GET /api/admin/assignments/student/:studentId/matched-mentors
 * @desc    Get active mentors from same institution for a student
 * @access  Admin/Superadmin
 */
router.get('/assignments/student/:studentId/matched-mentors', adminController.getMatchedMentorsForStudent.bind(adminController));

/**
 * @route   POST /api/admin/assignments/students/matched-mentors
 * @desc    Get active mentors from same institution for selected students
 * @access  Admin/Superadmin
 */
router.post('/assignments/students/matched-mentors', adminController.getMatchedMentorsForStudents.bind(adminController));

/**
 * @route   POST /api/admin/assignments/student/:studentId/assign
 * @desc    Manually assign or reassign a student to a mentor
 * @access  Admin/Superadmin
 */
router.post('/assignments/student/:studentId/assign', adminController.assignStudentToMentor.bind(adminController));

/**
 * @route   DELETE /api/admin/assignments/student/:studentId/unassign
 * @desc    Remove the current mentor assignment from a student
 * @access  Admin/Superadmin
 */
router.delete('/assignments/student/:studentId/unassign', adminController.unassignStudent.bind(adminController));

/**
 * @route   DELETE /api/admin/assignments/mentor/:mentorId/student/:studentId
 * @desc    Remove a student from a mentor without deleting the student account
 * @access  Admin/Superadmin
 */
router.delete('/assignments/mentor/:mentorId/student/:studentId', adminController.unassignStudentFromMentor.bind(adminController));

/**
 * @route   POST /api/admin/assignments/students/assign-bulk
 * @desc    Manually assign or reassign selected students to mentors
 * @access  Admin/Superadmin
 */
router.post('/assignments/students/assign-bulk', adminController.assignStudentsToMentorsBulk.bind(adminController));

/**
 * @route   GET /api/admin/assignments/stats/:institutionId
 * @desc    Get assignment statistics for an institution
 * @access  Admin/Superadmin
 */
router.get('/assignments/stats/:institutionId', adminController.getAssignmentStats);

/**
 * @route   GET /api/admin/institutions
 * @desc    Get all institutions with statistics
 * @access  Admin/Superadmin
 */
router.get('/institutions', adminController.getInstitutions);

/**
 * @route   GET /api/admin/audit-logs
 * @desc    Get audit logs
 * @access  Admin/Superadmin
 */
router.get('/audit-logs', adminController.getAuditLogs);

/**
 * @route   GET /api/admin/mentors
 * @desc    Get all mentors (fast, no populate)
 * @access  Admin/Superadmin
 */
router.get('/mentors', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const User = require('../models/User');
    const mentors = await User.find({ role: 'mentor' })
      .select('-password')
      .sort({ createdAt: -1 })
      .lean();

    // Compute assigned student counts from students' mentorId field so counts
    // shown in the mentor list match the students returned by the "view" modal.
    const counts = await Promise.all(mentors.map((m) =>
      User.countDocuments({ mentorId: m._id, role: 'student' })
    ));

    const enriched = mentors.map((m, idx) => ({
      ...m,
      assignedStudentsCount: counts[idx],
      missingAssignedStudentsCount: Array.isArray(m.assignedStudents)
        ? Math.max(0, m.assignedStudents.length - counts[idx])
        : 0
    }));

    return res.json({
      success: true,
      data: { users: enriched, total: enriched.length }
    });
  } catch (err) {
    console.error('Get mentors error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * @route   GET /api/admin/students
 * @desc    Get all students (fast, no populate)
 * @access  Admin/Superadmin
 */
router.get('/students', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const User = require('../models/User');
    const students = await User.find({ role: 'student' })
      .select('-password')
      .sort({ createdAt: -1 })
      .lean();
    return res.json({
      success: true,
      data: { users: students, total: students.length }
    });
  } catch (err) {
    console.error('Get students error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * @route   GET /api/admin/pinwell-students
 * @desc    Get National Internship Portal students with active PinWell status
 * @access  Admin/Superadmin
 */
router.get('/pinwell-students', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const { getPinwellStudents } = require('../services/pinwellStudentService');
    const forceRefresh = String(req.query.refresh || '').toLowerCase() === 'true';
    const result = await getPinwellStudents({ forceRefresh });

    return res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    console.error('Get PinWell students error:', err);
    return res.status(502).json({
      success: false,
      message: 'Unable to fetch PinWell student details',
      error: err.message,
    });
  }
});

/**
 * @route   PUT /api/admin/students/:id
 * @desc    Update student details
 * @access  Admin/Superadmin
 */
router.put('/students/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, phone, institutionId, institutionName, isActive, city, state } = req.body;
    const User = require('../models/User');

    const student = await User.findOne({ _id: id, role: 'student' });
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }

    const nextCity = city !== undefined ? String(city || '').trim() : undefined;
    const nextState = state !== undefined ? String(state || '').trim().toUpperCase() : undefined;

    if (nextCity !== undefined && nextCity.length > 100) {
      return res.status(400).json({ success: false, message: 'City cannot exceed 100 characters' });
    }

    if (nextState !== undefined && nextState.length > 100) {
      return res.status(400).json({ success: false, message: 'State cannot exceed 100 characters' });
    }

    if (name) student.name = name;
    if (email) student.email = email;
    if (phone !== undefined) student.phone = phone;
    if (institutionId !== undefined) student.institutionId = institutionId;
    if (institutionName !== undefined) student.institutionName = institutionName;
    if (nextCity !== undefined) {
      student.city = nextCity;
      student.aicteProfile = student.aicteProfile || {};
      student.aicteProfile.student_city = nextCity;
    }
    if (nextState !== undefined) {
      student.state = nextState;
      student.aicteProfile = student.aicteProfile || {};
      student.aicteProfile.student_state = nextState;
    }
    if (isActive !== undefined) student.isActive = isActive;

    await student.save();

    const updatedStudent = student.toObject();
    delete updatedStudent.password;

    return res.json({
      success: true,
      message: 'Student updated successfully',
      data: { student: updatedStudent }
    });
  } catch (err) {
    console.error('Update student error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * @route   PUT /api/admin/students/:id/disable
 * @desc    Disable student account and remove active mentor assignment
 * @access  Admin/Superadmin
 */
const disableStudentHandler = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason = '' } = req.body || {};
    const User = require('../models/User');
    const AuditLog = require('../models/AuditLog');

    const student = await User.findOne({ _id: id, role: 'student' });
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }

    const previousMentorId = student.mentorId || student.deletionInfo?.previousMentorId || null;

    if (student.mentorId) {
      await User.findByIdAndUpdate(student.mentorId, {
        $pull: { assignedStudents: student._id }
      });
    }

    student.isActive = false;
    student.mentorId = null;
    student.assignmentStatus = 'unassigned';
    student.deletionInfo = {
      isDeleted: true,
      deletedAt: new Date(),
      deletedBy: req.user?._id || null,
      deleteReason: String(reason || '').trim(),
      previousMentorId
    };

    await student.save();

    AuditLog.createLog({
      userId: req.user?._id,
      action: 'student_disabled',
      resource: 'user',
      resourceId: student._id,
      metadata: {
        deletedEmail: student.email,
        deletedName: student.name,
        previousMentorId: previousMentorId ? String(previousMentorId) : null,
        reason: student.deletionInfo.deleteReason
      }
    }).catch((error) => console.error('Student delete audit log failed:', error.message));

    return res.json({
      success: true,
      message: 'Student disabled successfully',
      data: { student }
    });
  } catch (err) {
    console.error('Disable student error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

router.put('/students/:id/disable', disableStudentHandler);

/**
 * @route   PUT /api/admin/students/:id/enable
 * @desc    Enable student account and restore previous mentor assignment when possible
 * @access  Admin/Superadmin
 */
const enableStudentHandler = async (req, res) => {
  try {
    const { id } = req.params;
    const User = require('../models/User');
    const AuditLog = require('../models/AuditLog');
    const { BUSINESS_RULES } = require('../utils/constants');

    const student = await User.findOne({ _id: id, role: 'student' });
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }

    const previousMentorId = student.deletionInfo?.previousMentorId || null;
    let restoredMentor = false;

    student.isActive = true;
    student.deletionInfo = {
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      deleteReason: '',
      previousMentorId: null
    };

    if (previousMentorId) {
      const mentor = await User.findOne({ _id: previousMentorId, role: 'mentor', isActive: true });
      const assignedCount = Array.isArray(mentor?.assignedStudents) ? mentor.assignedStudents.length : 0;

      if (mentor && assignedCount < BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR) {
        student.mentorId = mentor._id;
        student.assignmentStatus = 'assigned';
        await User.findByIdAndUpdate(mentor._id, {
          $addToSet: { assignedStudents: student._id }
        });
        restoredMentor = true;
      }
    }

    if (!restoredMentor) {
      student.assignmentStatus = 'unassigned';
    }

    await student.save();

    AuditLog.createLog({
      userId: req.user?._id,
      action: 'student_enabled',
      resource: 'user',
      resourceId: student._id,
      metadata: {
        email: student.email,
        name: student.name,
        restoredMentor
      }
    }).catch((error) => console.error('Student undo audit log failed:', error.message));

    return res.json({
      success: true,
      message: restoredMentor
        ? 'Student enabled successfully with previous mentor assignment'
        : 'Student enabled successfully',
      data: { student, restoredMentor }
    });
  } catch (err) {
    console.error('Enable student error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

router.put('/students/:id/enable', enableStudentHandler);

/**
 * @route   GET /api/admin/mentor/:id/students
 * @desc    Get students assigned to a specific mentor
 * @access  Admin/Superadmin
 */
router.get('/mentor/:id/students', adminController.getMentorStudents.bind(adminController));

/**
 * @route   GET /api/admin/wells/export
 * @desc    Export all wells as Excel with Mentor Institute Name column
 * @access  Admin/Superadmin
 */
router.get('/wells/export', adminController.exportWellsExcel.bind(adminController));

/**
 * @route   GET /api/admin/final-report
 * @desc    Get final state-wise report with district/pincode breakdown
 * @access  Admin/Superadmin
 */
router.get('/final-report', adminController.getFinalReport.bind(adminController));

/**
 * @route   GET /api/admin/final-report/export
 * @desc    Export complete multi-sheet final report workbook
 * @access  Admin/Superadmin
 */
router.get('/final-report/export', adminController.exportFinalReportExcel.bind(adminController));

/**
 * @route   GET /api/admin/final-report/mentor-details
 * @desc    Get mentor details for final report district/pincode row
 * @access  Admin/Superadmin
 */
router.get('/final-report/mentor-details', adminController.getFinalReportMentorDetails.bind(adminController));

/**
 * @route   PUT /api/admin/wells/:id/status
 * @desc    Admin approve or reject a well
 * @access  Admin/Superadmin
 */
router.put('/wells/:id/status', adminController.updateWellStatus.bind(adminController));

/**
 * @route   PUT /api/admin/wells/:id
 * @desc    Admin edit well details
 * @access  Admin/Superadmin
 */
router.put('/wells/:id', adminController.updateWell.bind(adminController));

/**
 * @route   GET /api/admin/students-with-wells
 * @desc    Get all students with their wells grouped
 * @access  Admin/Superadmin
 */
router.get('/students-with-wells', adminController.getStudentsWithWells.bind(adminController));

/**
 * @route   GET /api/admin/institutions
 * @desc    Get distinct institution IDs with mentor names for institute-name→ID mapping
 * @access  Admin/Superadmin
 */
router.get('/institutions', async (req, res) => {
  try {
    const User = require('../models/User');
    const { search } = req.query;

    const query = { role: 'mentor', isActive: true };
    if (search) {
      query.$or = [
        { institutionId: { $regex: search, $options: 'i' } },
        { name: { $regex: search, $options: 'i' } }
      ];
    }

    const mentors = await User.find(query).select('institutionId name').lean();

    // Build unique institution list keyed by institutionId
    const map = {};
    for (const m of mentors) {
      if (!map[m.institutionId]) {
        map[m.institutionId] = { institutionId: m.institutionId, mentorName: m.name };
      }
    }
    const institutions = Object.values(map);

    return res.json({ success: true, data: { institutions, total: institutions.length } });
  } catch (err) {
    console.error('Get institutions error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
