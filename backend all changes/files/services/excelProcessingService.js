const xlsx = require('xlsx');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { USER_ROLES } = require('../utils/constants');
const crypto = require('crypto');
const emailService = require('./emailService');
const { logger } = require('../utils/logger');

class ExcelProcessingService {
  normalizeInstituteText(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  generateInstitutionIdFromName(instituteName) {
    const normalized = this.normalizeInstituteText(instituteName);
    if (!normalized) return '';
    const hash = crypto
      .createHash('sha1')
      .update(normalized)
      .digest('hex')
      .slice(0, 8)
      .toUpperCase();
    return `INST-${hash}`;
  }

  normalizeTeacherRow(row, rowIndex) {
    // Helper to safely convert to string, handling numbers and empty values
    const safeString = (value) => {
      if (value === null || value === undefined || value === '') return '';
      return String(value).trim();
    };

    // Debug: Log the raw row data
    console.log('🔍 [DEBUG] Raw Excel Row:', row);
    console.log('🔍 [DEBUG] Phone fields:', {
      'Phone Number': row['Phone Number'],
      'Phone': row.Phone,
      'phone': row.phone,
      'Mobile': row.Mobile,
      'mobile': row.mobile
    });

    const normalized = {
      name: safeString(row.Name || row.name || row['Teacher Name'] || row.teacher_name || row.NAME),
      phone: safeString(row['Phone Number'] || row.Phone || row.phone || row.Mobile || row.mobile),
      institutionName: safeString(
        row['Institute Name'] ||
        row['Institution Name'] ||
        row.instituteName ||
        row.institutionName ||
        row['Institute'] ||
        row['INSTITUTE NAME']
      ),
      institutionId: safeString(
        row['Institute PID'] ||
        row['Institution ID'] ||
        row['InstitutionId'] ||
        row['Institute ID'] ||
        row.institutionId ||
        row.INSTITUTION_ID ||
        row.PID ||
        row.pid
      ),
      pid: safeString(
        row['Institute PID'] ||
        row.PID ||
        row.pid ||
        row['Personal ID'] ||
        row.personalId ||
        row['Institution ID'] ||
        row['Institute ID']
      ),
      city: safeString(row.City || row.city || row.CITY || row['Mentor City'] || row.mentorCity),
      state: safeString(row.State || row.state || row.STATE || row['Mentor State'] || row.mentorState).toUpperCase(),
      email: safeString(row.Email || row.email || row.EMAIL).toLowerCase(),
      rowIndex,
    };

    console.log('✅ [DEBUG] Normalized data:', normalized);
    return normalized;
  }

  validateAndPrepareRows(rows = []) {
    const results = {
      total: rows.length,
      validTeachers: [],
      failed: [],
    };

    const seenEmails = new Set();

    rows.forEach((row, index) => {
      const rowIndex = Number.isInteger(row?.rowIndex) ? row.rowIndex : index + 2;
      const teacherData = this.normalizeTeacherRow(row, rowIndex);

      // Check all required fields are present (ALL MANDATORY)
      const missingFields = [];
      if (!teacherData.name) missingFields.push('Name');
      if (!teacherData.phone) missingFields.push('Phone Number');
      if (!teacherData.institutionName) missingFields.push('Institute Name');
      if (!teacherData.institutionId) missingFields.push('Institute PID');
      if (!teacherData.pid) missingFields.push('Institute PID');
      if (!teacherData.email) missingFields.push('Email');

      if (missingFields.length > 0) {
        results.failed.push({
          row: rowIndex,
          data: row,
          error: `Missing required fields: ${missingFields.join(', ')}`
        });
        return;
      }

      // Validate name length (2-100 characters)
      if (teacherData.name.length < 2 || teacherData.name.length > 100) {
        results.failed.push({
          row: rowIndex,
          data: row,
          error: 'Name must be between 2 and 100 characters'
        });
        return;
      }

      // Validate phone number (10 digits, Indian format)
      const phoneRegex = /^[6-9]\d{9}$/;
      if (!phoneRegex.test(teacherData.phone)) {
        results.failed.push({
          row: rowIndex,
          data: row,
          error: 'Invalid phone number format (must be 10 digits starting with 6-9)'
        });
        return;
      }

      // Validate institution ID format (alphanumeric, 3-50 characters)
      if (teacherData.institutionId.length < 3 || teacherData.institutionId.length > 50) {
        results.failed.push({
          row: rowIndex,
          data: row,
          error: 'Institute PID must be between 3 and 50 characters'
        });
        return;
      }

      // Validate PID format (alphanumeric, 3-50 characters) - MANDATORY
      if (teacherData.pid.length < 3 || teacherData.pid.length > 50) {
        results.failed.push({
          row: rowIndex,
          data: row,
          error: 'Institute PID must be between 3 and 50 characters'
        });
        return;
      }

      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(teacherData.email)) {
        results.failed.push({
          row: rowIndex,
          data: row,
          error: 'Invalid email format'
        });
        return;
      }

      if (teacherData.city.length > 100) {
        results.failed.push({
          row: rowIndex,
          data: row,
          error: 'City cannot exceed 100 characters'
        });
        return;
      }

      if (teacherData.state.length > 100) {
        results.failed.push({
          row: rowIndex,
          data: row,
          error: 'State cannot exceed 100 characters'
        });
        return;
      }

      // Check for duplicate email in current file
      if (seenEmails.has(teacherData.email)) {
        results.failed.push({
          row: rowIndex,
          data: row,
          error: 'Duplicate email found in uploaded file'
        });
        return;
      }

      seenEmails.add(teacherData.email);
      results.validTeachers.push(teacherData);
    });

    return results;
  }

  async processTeacherRows(rows = []) {
    const preparation = this.validateAndPrepareRows(rows);
    const { total, validTeachers } = preparation;

    const results = {
      total,
      successful: [],
      failed: preparation.failed,
      errors: []
    };

    if (validTeachers.length === 0) {
      return results;
    }

    logger.info(`Validated ${validTeachers.length}/${total} teachers`);

    const emails = validTeachers.map(t => t.email);
    const existingUsers = await User.find(
      { email: { $in: emails } },
      'email'
    ).lean();

    const existingEmails = new Set(existingUsers.map(u => u.email));
    logger.info(`Found ${existingEmails.size} existing teachers`);

    const teachersToCreate = validTeachers.filter(t => {
      if (existingEmails.has(t.email)) {
        results.failed.push({
          row: t.rowIndex,
          data: t,
          error: 'Teacher with this email already exists'
        });
        return false;
      }
      return true;
    });

    if (teachersToCreate.length === 0) {
      logger.warn('No new teachers to create - all already exist');
      return results;
    }

    logger.info(`Creating ${teachersToCreate.length} new teachers...`);

    const teacherDocsRaw = teachersToCreate.map(t => ({
      name: t.name,
      email: t.email,
      plainPassword: this.generatePassword(),
      role: USER_ROLES.MENTOR,
      institutionId: t.institutionId,
      institutionName: t.institutionName || '',
      pid: t.pid,
      city: t.city || '',
      state: t.state || '',
      isActive: true,
      mustChangePassword: true,
      profile: {
        phone: t.phone
      }
    }));

    const teacherDocs = await Promise.all(
      teacherDocsRaw.map(async t => {
        const hashedPassword = await bcrypt.hash(t.plainPassword, 10);
        return { ...t, password: hashedPassword };
      })
    );

    const plainPasswords = teacherDocsRaw.map(t => t.plainPassword);
    const insertDocs = teacherDocs.map(({ plainPassword, ...rest }) => rest);

    const createdTeachers = await User.insertMany(insertDocs, { ordered: false });
    logger.info(`Created ${createdTeachers.length} teachers in database`);

    logger.info(`Sending credentials emails to ${createdTeachers.length} teachers...`);

    const emailPromises = createdTeachers.map(async (teacher, index) => {
      const originalData = teachersToCreate[index];

      try {
        await emailService.sendTeacherCredentials({
          name: teacher.name,
          email: teacher.email,
          password: plainPasswords[index],
          institutionId: teacher.institutionId
        });

        return {
          success: true,
          row: originalData.rowIndex,
          name: teacher.name,
          email: teacher.email,
          phone: teacher.profile?.phone || '',
          institutionId: teacher.institutionId,
          institutionName: teacher.institutionName || originalData.institutionName || '',
          pid: teacher.pid,
          city: teacher.city || '',
          state: teacher.state || '',
          password: plainPasswords[index],
          teacherId: teacher._id,
          emailSent: true
        };
      } catch (emailErr) {
        logger.error('Email send failed', {
          email: teacher.email,
          error: emailErr.message
        });

        return {
          success: true,
          row: originalData.rowIndex,
          name: teacher.name,
          email: teacher.email,
          phone: teacher.profile?.phone || '',
          institutionId: teacher.institutionId,
          institutionName: teacher.institutionName || originalData.institutionName || '',
          pid: teacher.pid,
          city: teacher.city || '',
          state: teacher.state || '',
          password: plainPasswords[index],
          teacherId: teacher._id,
          emailSent: false,
          emailError: emailErr.message
        };
      }
    });

    const emailResults = await Promise.allSettled(emailPromises);

    emailResults.forEach(result => {
      if (result.status === 'fulfilled') {
        results.successful.push(result.value);
      }
    });

    const emailsSent = results.successful.filter(t => t.emailSent).length;
    logger.info(`Sent ${emailsSent}/${createdTeachers.length} credential emails`);

    return results;
  }

  async previewTeacherExcel(fileBuffer) {
    try {
      const workbook = xlsx.read(fileBuffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];

      const rows = xlsx.utils.sheet_to_json(worksheet);
      
      // Debug: Log first row to see exact column names
      if (rows.length > 0) {
        console.log('📋 [DEBUG] Excel Column Names:', Object.keys(rows[0]));
        console.log('📋 [DEBUG] First Row Data:', rows[0]);
      }

      const preparation = this.validateAndPrepareRows(rows);

      return {
        total: rows.length,
        validTeachers: preparation.validTeachers,
        errors: preparation.failed.map(f => ({ row: f.row, message: f.error })),
      };
    } catch (error) {
      logger.error('Excel preview failed:', error);
      throw new Error(`Excel preview failed: ${error.message}`);
    }
  }

  /**
   * Process teacher Excel file (OPTIMIZED for speed)
   * @param {Buffer} fileBuffer - Excel file buffer
   * @returns {Object} Processing result
   */
  async processTeacherExcel(fileBuffer) {
    try {
      const workbook = xlsx.read(fileBuffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const rows = xlsx.utils.sheet_to_json(worksheet);

      logger.info(`Processing ${rows.length} teachers from Excel...`);
      return await this.processTeacherRows(rows);

    } catch (error) {
      logger.error('Excel processing failed:', error);
      throw new Error(`Excel processing failed: ${error.message}`);
    }
  }

  /**
   * Generate random password
   * @returns {String} Random password
   */
  generatePassword() {
    const length = 12;
    const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%&*';
    let password = '';
    
    const randomBytes = crypto.randomBytes(length);
    for (let i = 0; i < length; i++) {
      password += charset[randomBytes[i] % charset.length];
    }
    
    return password;
  }

  /**
   * Validate Excel structure
   * @param {Buffer} fileBuffer - Excel file buffer
   * @returns {Object} Validation result
   */
  validateExcelStructure(fileBuffer) {
    try {
      const workbook = xlsx.read(fileBuffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const data = xlsx.utils.sheet_to_json(worksheet, { header: 1 });
      
      if (data.length === 0) {
        return { valid: false, error: 'Excel file is empty' };
      }

      const headers = data[0].map(h => h.toLowerCase());
      const requiredChecks = [
        {
          key: 'Name',
          present: headers.some(h => h === 'name' || h.includes('teacher name'))
        },
        {
          key: 'Phone Number',
          present: headers.some(h => h.includes('phone'))
        },
        {
          key: 'Institute Name',
          present: headers.some(h => h.includes('institute name') || h.includes('institution name'))
        },
        {
          key: 'Institute PID',
          present: headers.some(h => h.includes('institute pid') || h.includes('institution id') || h.includes('institute id') || h === 'pid')
        },
        {
          key: 'Email',
          present: headers.some(h => h.includes('email'))
        }
      ];

      const missingFields = requiredChecks.filter(f => !f.present).map(f => f.key);

      if (missingFields.length > 0) {
        return {
          valid: false,
          error: `Missing required columns: ${missingFields.join(', ')}`
        };
      }

      return { valid: true, rowCount: data.length - 1 };

    } catch (error) {
      return { valid: false, error: error.message };
    }
  }
}

module.exports = new ExcelProcessingService();
