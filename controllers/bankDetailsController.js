const User = require('../models/User');
const { successResponse, errorResponse } = require('../utils/response');
const { USER_ROLES } = require('../utils/constants');
const path = require('path');
const fs = require('fs').promises;

class BankDetailsController {
  /**
   * Submit/Update bank details (Student only)
   * POST /api/bank-details
   */
  async submitBankDetails(req, res) {
    try {
      const userId = req.user._id;
      const {
        accountHolderName,
        fatherName,
        email,
        accountNumber,
        ifscCode,
        bankName,
        branchName
      } = req.body;

      // Validate required fields
      if (!accountHolderName || !fatherName || !email || !accountNumber || !ifscCode) {
        return errorResponse(res, 'All required fields must be provided', 400);
      }

      // Validate email format
      const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
      if (!emailRegex.test(email)) {
        return errorResponse(res, 'Please provide a valid email address', 400);
      }

      // Get uploaded files - normalize paths for cross-platform compatibility
      const passbookImage = req.files?.passbookImage?.[0]?.path 
        ? req.files.passbookImage[0].path.replace(/\\/g, '/').replace(/^.*uploads\//, 'uploads/')
        : null;
      const idCardImage = req.files?.idCardImage?.[0]?.path 
        ? req.files.idCardImage[0].path.replace(/\\/g, '/').replace(/^.*uploads\//, 'uploads/')
        : null;

      // Update user bank details
      const user = await User.findById(userId);
      if (!user) {
        return errorResponse(res, 'User not found', 404);
      }

      // If updating existing bank details, keep old images if new ones not provided
      const existingBankDetails = user.bankDetails || {};
      
      // For new submissions, both images are required
      if (!existingBankDetails.accountNumber) {
        if (!passbookImage || !idCardImage) {
          return errorResponse(res, 'Both passbook and ID card images are required', 400);
        }
      }

      user.bankDetails = {
        accountHolderName,
        fatherName,
        email: email.toLowerCase().trim(),
        accountNumber,
        ifscCode: ifscCode.toUpperCase(),
        bankName: bankName || '',
        branchName: branchName || '',
        passbookImage: passbookImage || existingBankDetails.passbookImage,
        idCardImage: idCardImage || existingBankDetails.idCardImage,
        isVerified: true, // Auto-approve bank details
        verifiedAt: new Date(), // Set verification timestamp
        submittedAt: existingBankDetails.submittedAt || new Date()
      };

      await user.save();

      return successResponse(res, {
        bankDetails: user.bankDetails
      }, 'Bank details submitted successfully');

    } catch (error) {
      console.error('Submit bank details error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get own bank details (Student/Mentor)
   * GET /api/bank-details
   */
  async getBankDetails(req, res) {
    try {
      const userId = req.user._id;

      const user = await User.findById(userId).select('bankDetails name email role');
      if (!user) {
        return errorResponse(res, 'User not found', 404);
      }

      return successResponse(res, {
        bankDetails: user.bankDetails || null,
        name: user.name,
        email: user.email,
        role: user.role
      }, 'Bank details retrieved successfully');

    } catch (error) {
      console.error('Get bank details error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Submit/Update bank details for Mentor
   * POST /api/bank-details/mentor
   */
  async submitMentorBankDetails(req, res) {
    try {
      const userId = req.user._id;
      const {
        accountHolderName,
        fatherName,
        email,
        accountNumber,
        ifscCode,
        bankName,
        branchName
      } = req.body;

      // Validate required fields
      if (!accountHolderName || !fatherName || !email || !accountNumber || !ifscCode) {
        return errorResponse(res, 'All required fields must be provided', 400);
      }

      // Validate email format
      const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
      if (!emailRegex.test(email)) {
        return errorResponse(res, 'Please provide a valid email address', 400);
      }

      // Get uploaded files - normalize paths for cross-platform compatibility
      const passbookImage = req.files?.passbookImage?.[0]?.path 
        ? req.files.passbookImage[0].path.replace(/\\/g, '/').replace(/^.*uploads\//, 'uploads/')
        : null;
      const idCardImage = req.files?.idCardImage?.[0]?.path 
        ? req.files.idCardImage[0].path.replace(/\\/g, '/').replace(/^.*uploads\//, 'uploads/')
        : null;

      // Update user bank details
      const user = await User.findById(userId);
      if (!user) {
        return errorResponse(res, 'User not found', 404);
      }

      // If updating existing bank details, keep old images if new ones not provided
      const existingBankDetails = user.bankDetails || {};
      
      // For new submissions, both images are required
      if (!existingBankDetails.accountNumber) {
        if (!passbookImage || !idCardImage) {
          return errorResponse(res, 'Both passbook and ID card images are required', 400);
        }
      }

      user.bankDetails = {
        accountHolderName,
        fatherName,
        email: email.toLowerCase().trim(),
        accountNumber,
        ifscCode: ifscCode.toUpperCase(),
        bankName: bankName || '',
        branchName: branchName || '',
        passbookImage: passbookImage || existingBankDetails.passbookImage,
        idCardImage: idCardImage || existingBankDetails.idCardImage,
        isVerified: true, // Auto-approve bank details
        verifiedAt: new Date(), // Set verification timestamp
        submittedAt: existingBankDetails.submittedAt || new Date()
      };

      await user.save();

      return successResponse(res, {
        bankDetails: user.bankDetails
      }, 'Bank details submitted successfully');

    } catch (error) {
      console.error('Submit mentor bank details error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get all students bank details (Admin only)
   * GET /api/admin/bank-details
   */
  async getAllBankDetails(req, res) {
    try {
      const { verified, institutionId } = req.query;

      const query = { role: USER_ROLES.STUDENT };
      
      if (institutionId) {
        query.institutionId = institutionId;
      }

      if (verified !== undefined) {
        query['bankDetails.isVerified'] = verified === 'true';
      }

      const students = await User.find(query)
        .select('name email institutionId institutionName bankDetails')
        .sort({ 'bankDetails.submittedAt': -1 })
        .lean();

      // Filter only students who have submitted bank details
      const studentsWithBankDetails = students.filter(s => s.bankDetails && s.bankDetails.accountNumber);

      // Get actual wells count from Wells collection
      const Well = require('../models/Well');
      for (const student of studentsWithBankDetails) {
        const wellsCount = await Well.countDocuments({ studentId: student._id });
        student.wellsSubmitted = wellsCount;
      }

      return successResponse(res, {
        students: studentsWithBankDetails,
        total: studentsWithBankDetails.length
      }, 'Bank details retrieved successfully');

    } catch (error) {
      console.error('Get all bank details error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Verify bank details (Admin only)
   * PUT /api/admin/bank-details/:userId/verify
   */
  async verifyBankDetails(req, res) {
    try {
      const { userId } = req.params;
      const { isVerified } = req.body;

      const user = await User.findById(userId);
      if (!user) {
        return errorResponse(res, 'User not found', 404);
      }

      if (!user.bankDetails || !user.bankDetails.accountNumber) {
        return errorResponse(res, 'No bank details found for this user', 400);
      }

      user.bankDetails.isVerified = isVerified;
      user.bankDetails.verifiedBy = req.user._id;
      user.bankDetails.verifiedAt = new Date();

      await user.save();

      return successResponse(res, {
        bankDetails: user.bankDetails
      }, `Bank details ${isVerified ? 'verified' : 'rejected'} successfully`);

    } catch (error) {
      console.error('Verify bank details error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Export bank details to Excel (Admin only)
   * GET /api/admin/bank-details/export
   */
  async exportBankDetails(req, res) {
    try {
      const { institutionId } = req.query;
      const xlsx = require('xlsx');

      const query = { 
        role: USER_ROLES.STUDENT,
        'bankDetails.accountNumber': { $exists: true, $ne: null }
      };
      
      if (institutionId) {
        query.institutionId = institutionId;
      }

      const students = await User.find(query)
        .select('name email institutionId institutionName bankDetails')
        .sort({ name: 1 })
        .lean();

      // Get actual wells count from Wells collection
      const Well = require('../models/Well');
      for (const student of students) {
        const wellsCount = await Well.countDocuments({ studentId: student._id });
        student.wellsSubmitted = wellsCount;
      }

      // Prepare data for Excel
      const excelData = students.map((student, index) => ({
        'S.No': index + 1,
        'Student Name': student.name || '',
        'Student Email': student.email || '',
        'Father Name': student.bankDetails?.fatherName || '',
        'Bank Email': student.bankDetails?.email || '',
        'Account Holder Name': student.bankDetails?.accountHolderName || '',
        'Account Number': student.bankDetails?.accountNumber || '',
        'IFSC Code': student.bankDetails?.ifscCode || '',
        'Bank Name': student.bankDetails?.bankName || '',
        'Branch Name': student.bankDetails?.branchName || '',
        'Institution ID': student.institutionId || '',
        'Institution Name': student.institutionName || '',
        'Wells Submitted': student.wellsSubmitted || 0,
        'Submitted Date': student.bankDetails?.submittedAt 
          ? new Date(student.bankDetails.submittedAt).toLocaleDateString('en-IN')
          : ''
      }));

      // Create workbook and worksheet
      const wb = xlsx.utils.book_new();
      const ws = xlsx.utils.json_to_sheet(excelData);

      // Set column widths
      ws['!cols'] = [
        { wch: 6 },  // S.No
        { wch: 25 }, // Student Name
        { wch: 30 }, // Student Email
        { wch: 25 }, // Father Name
        { wch: 30 }, // Bank Email
        { wch: 25 }, // Account Holder Name
        { wch: 20 }, // Account Number
        { wch: 15 }, // IFSC Code
        { wch: 25 }, // Bank Name
        { wch: 25 }, // Branch Name
        { wch: 20 }, // Institution ID
        { wch: 30 }, // Institution Name
        { wch: 15 }, // Wells Submitted
        { wch: 15 }  // Submitted Date
      ];

      xlsx.utils.book_append_sheet(wb, ws, 'Bank Details');

      // Generate buffer
      const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

      // Set headers for file download
      const filename = `bank-details-${Date.now()}.xlsx`;
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

      return res.send(buffer);

    } catch (error) {
      console.error('Export bank details error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get all mentors bank details (Admin only)
   * GET /api/admin/bank-details/mentors
   */
  async getAllMentorBankDetails(req, res) {
    try {
      const { verified, institutionId } = req.query;

      const query = { role: USER_ROLES.MENTOR };
      
      if (institutionId) {
        query.institutionId = institutionId;
      }

      if (verified !== undefined) {
        query['bankDetails.isVerified'] = verified === 'true';
      }

      const mentors = await User.find(query)
        .select('name email institutionId institutionName bankDetails assignedStudents')
        .populate('assignedStudents', 'name')
        .sort({ 'bankDetails.submittedAt': -1 })
        .lean();

      // Filter only mentors who have submitted bank details
      const mentorsWithBankDetails = mentors.filter(m => m.bankDetails && m.bankDetails.accountNumber);

      // Get actual wells reviewed count from Wells collection
      const Well = require('../models/Well');
      for (const mentor of mentorsWithBankDetails) {
        const reviewedWells = await Well.countDocuments({ 
          mentorId: mentor._id,
          mentorApprovalStatus: { $in: ['approved', 'rejected'] }
        });
        mentor.wellsReviewed = reviewedWells;
        mentor.studentsAssigned = mentor.assignedStudents?.length || 0;
      }

      return successResponse(res, {
        mentors: mentorsWithBankDetails,
        total: mentorsWithBankDetails.length
      }, 'Mentor bank details retrieved successfully');

    } catch (error) {
      console.error('Get all mentor bank details error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Export mentor bank details to Excel (Admin only)
   * GET /api/admin/bank-details/mentors/export
   */
  async exportMentorBankDetails(req, res) {
    try {
      const { institutionId } = req.query;
      const xlsx = require('xlsx');

      const query = { 
        role: USER_ROLES.MENTOR,
        'bankDetails.accountNumber': { $exists: true, $ne: null }
      };
      
      if (institutionId) {
        query.institutionId = institutionId;
      }

      const mentors = await User.find(query)
        .select('name email institutionId institutionName bankDetails assignedStudents')
        .populate('assignedStudents', 'name')
        .sort({ name: 1 })
        .lean();

      // Get actual wells reviewed count from Wells collection
      const Well = require('../models/Well');
      for (const mentor of mentors) {
        const reviewedWells = await Well.countDocuments({ 
          mentorId: mentor._id,
          mentorApprovalStatus: { $in: ['approved', 'rejected'] }
        });
        mentor.wellsReviewed = reviewedWells;
        mentor.studentsAssigned = mentor.assignedStudents?.length || 0;
      }

      // Prepare data for Excel
      const excelData = mentors.map((mentor, index) => ({
        'S.No': index + 1,
        'Mentor Name': mentor.name || '',
        'Mentor Email': mentor.email || '',
        'Father Name': mentor.bankDetails?.fatherName || '',
        'Bank Email': mentor.bankDetails?.email || '',
        'Account Holder Name': mentor.bankDetails?.accountHolderName || '',
        'Account Number': mentor.bankDetails?.accountNumber || '',
        'IFSC Code': mentor.bankDetails?.ifscCode || '',
        'Bank Name': mentor.bankDetails?.bankName || '',
        'Branch Name': mentor.bankDetails?.branchName || '',
        'Institution ID': mentor.institutionId || '',
        'Institution Name': mentor.institutionName || '',
        'Students Assigned': mentor.studentsAssigned || 0,
        'Wells Reviewed': mentor.wellsReviewed || 0,
        'Submitted Date': mentor.bankDetails?.submittedAt 
          ? new Date(mentor.bankDetails.submittedAt).toLocaleDateString('en-IN')
          : ''
      }));

      // Create workbook and worksheet
      const wb = xlsx.utils.book_new();
      const ws = xlsx.utils.json_to_sheet(excelData);

      // Set column widths
      ws['!cols'] = [
        { wch: 6 },  // S.No
        { wch: 25 }, // Mentor Name
        { wch: 30 }, // Mentor Email
        { wch: 25 }, // Father Name
        { wch: 30 }, // Bank Email
        { wch: 25 }, // Account Holder Name
        { wch: 20 }, // Account Number
        { wch: 15 }, // IFSC Code
        { wch: 25 }, // Bank Name
        { wch: 25 }, // Branch Name
        { wch: 20 }, // Institution ID
        { wch: 30 }, // Institution Name
        { wch: 18 }, // Students Assigned
        { wch: 15 }, // Wells Reviewed
        { wch: 15 }  // Submitted Date
      ];

      xlsx.utils.book_append_sheet(wb, ws, 'Mentor Bank Details');

      // Generate buffer
      const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

      // Set headers for file download
      const filename = `mentor-bank-details-${Date.now()}.xlsx`;
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

      return res.send(buffer);

    } catch (error) {
      console.error('Export mentor bank details error:', error);
      return errorResponse(res, error.message, 500);
    }
  }
}

module.exports = new BankDetailsController();
