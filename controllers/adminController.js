const excelProcessingService = require('../services/excelProcessingService');
const assignmentService = require('../services/assignmentService');
const honorariumService = require('../services/honorariumService');
const emailService = require('../services/emailService');
const User = require('../models/User');
const Well = require('../models/Well');
const mongoose = require('mongoose');
const AuditLog = require('../models/AuditLog');
const Notification = require('../models/Notification');
const { successResponse, errorResponse } = require('../utils/response');
const { USER_ROLES, APPROVAL_STATUS, BUSINESS_RULES } = require('../utils/constants');
const { institutionIdVariants, normalizeInstitutionId } = require('../utils/institutionId');
const {
  buildApprovedWellsCountPipeline,
  buildStudentIdLookupMatch,
  mapApprovedWellsCounts,
} = require('../utils/wellQueries');
const {
  resolveStudentContact,
  resolveStudentCity,
  resolveStudentState,
} = require('../utils/userProfileFields');
const { getPinwellStudents } = require('../services/pinwellStudentService');
const { pickMentorForStudentRecord, resolveMentorsByIds } = require('../utils/orphanUserRemap');
const dataIntegrityService = require('../services/dataIntegrityService');
const {
  INDIAN_STATES_AND_UTS,
  buildMongoStateMatch,
  buildUserStateFilter,
  canonicalizeState,
  getDisplayStateName,
  getStandardStateOptions,
  normalizeStateName,
  stateRegexQuery,
} = require('../utils/indianStates');
const {
  fetchStudentByUid,
  resolveStudentUid,
  buildUserUpdatesFromProfile,
} = require('../services/aicteStudentByUidService');
const xlsx = require('xlsx');
const crypto = require('crypto');

const generateTemporaryPassword = () => {
  const length = 12;
  const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%&*';
  const randomBytes = crypto.randomBytes(length);
  let password = '';

  for (let i = 0; i < length; i += 1) {
    password += charset[randomBytes[i] % charset.length];
  }

  return password;
};

const DEFAULT_REPORT_STATES = INDIAN_STATES_AND_UTS;

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const hasValue = (value) => String(value ?? '').trim().length > 0;
const displayValue = (value, fallback = 'Not available') => {
  const text = String(value ?? '').trim();
  return text || fallback;
};
const displayDateTime = (value) => {
  if (!value) return 'Not available';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not available';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).replace(',', '');
};
const reportSortValue = (value) => String(value ?? '').trim().toUpperCase();
const compareReportValues = (a, b) => reportSortValue(a).localeCompare(reportSortValue(b), 'en-IN');
const sortReportRows = (rows, columns) => rows.sort((a, b) => {
  for (const column of columns) {
    const diff = compareReportValues(a[column], b[column]);
    if (diff) return diff;
  }
  return 0;
});
const fullNameParts = (name = '') => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] || '',
    lastName: parts.length > 1 ? parts.slice(1).join(' ') : ''
  };
};
const studentCityValue = (student) => displayValue(resolveStudentCity(student));
const studentStateValue = (student) => displayValue(resolveStudentState(student));
const mentorCityValue = (mentor) => displayValue(mentor?.city);
const mentorStateValue = (mentor) => displayValue(mentor?.state);
const userPhoneValue = (user) => displayValue(resolveStudentContact(user));
const compactInstitutionId = (user) => displayValue(user?.pid || user?.institutionId);
const getUserId = (value) => {
  if (!value) return '';
  if (value._id) return String(value._id);
  return String(value);
};
const normalizeInviteEmail = (value) => String(value || '').trim().toLowerCase();
const isValidInviteEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());
const buildInstitutionIdFromInvite = (institutionName, fallback = 'PINWELL') => {
  const normalized = String(institutionName || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  if (!normalized) return fallback;
  const hash = crypto.createHash('sha1').update(normalized).digest('hex').slice(0, 8).toUpperCase();
  return `INST-${hash}`;
};
const isValidIndianPhone = (value) => /^[6-9]\d{9}$/.test(String(value || '').trim());
const normalizePortalInviteRecord = (record = {}, role) => {
  const email = normalizeInviteEmail(record.email || record.student_email || record.mentor_email || record.teacher_email);
  const firstName = record.student_first_name || record.firstName || '';
  const middleName = record.student_middle_name || record.middleName || '';
  const lastName = record.student_last_name || record.lastName || '';
  const builtName = [firstName, middleName, lastName].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  const name = String(record.name || builtName || (role === USER_ROLES.MENTOR ? 'Registered Mentor' : 'Registered Student')).trim();
  const institutionName = String(record.institutionName || record.institute_name || record.institution_name || '').trim();
  const rawInstitutionId = record.inst_pid || record.institutionId || record.institute_id || record.pid || record.institution_id;
  const institutionId = normalizeInstitutionId(rawInstitutionId || buildInstitutionIdFromInvite(institutionName));
  const city = String(record.city || record.student_city || record.institute_location || record.aicteProfile?.student_city || '').trim();
  const state = String(record.state || record.student_state || record.aicteProfile?.student_state || '').trim().toUpperCase();
  const phone = String(record.phone || record.profile?.phone || record.student_contact || record.mentor_contact || '').trim();

  return {
    name,
    email,
    institutionId,
    institutionName,
    pid: normalizeInstitutionId(record.inst_pid || record.pid || institutionId),
    city,
    state,
    phone,
    pinwellUid: String(record.pinwellUid || record.uid || record.student_uid || record.mentor_uid || '').trim(),
    pinwellStatus: String(record.pinwellStatus || record.pinwell_status || '').trim(),
    raw: record,
  };
};

const buildUserFilter = ({ role, state, institutionId }) => {
  const query = { role };
  const normalizedState = normalizeStateName(state);

  if (institutionId && institutionId !== 'all') {
    query.$or = [
      { institutionId },
      { pid: institutionId }
    ];
  }

  if (normalizedState) {
    const stateMatch = buildUserStateFilter(role, normalizedState);

    if (query.$or) {
      query.$and = [{ $or: query.$or }, stateMatch];
      delete query.$or;
    } else {
      Object.assign(query, stateMatch);
    }
  }

  return query;
};

const extractWellLinkedUserIds = (wells = []) => {
  const studentIds = new Set();
  const mentorIds = new Set();

  wells.forEach((well) => {
    if (well.studentId) studentIds.add(String(well.studentId));
    if (well.mentorId) mentorIds.add(String(well.mentorId));
  });

  return {
    studentIds: Array.from(studentIds),
    mentorIds: Array.from(mentorIds),
  };
};

const toValidObjectIds = (ids = []) => ids
  .filter((id) => mongoose.Types.ObjectId.isValid(String(id)))
  .map((id) => new mongoose.Types.ObjectId(String(id)));

const expandStateUserFilter = (profileFilter, linkedIds = []) => {
  const objectIds = toValidObjectIds(linkedIds);
  if (!objectIds.length) return profileFilter;

  return {
    role: profileFilter.role,
    $or: [
      profileFilter,
      { _id: { $in: objectIds } },
    ],
  };
};

const applyWorksheetFormatting = (ws, rows, defaultWidth = 18) => {
  const headers = rows.length ? Object.keys(rows[0]) : [];
  ws['!cols'] = headers.map((header) => ({
    wch: Math.min(45, Math.max(defaultWidth, header.length + 2, ...rows.map((row) => String(row[header] ?? '').length + 2)))
  }));

  if (headers.length) {
    ws['!autofilter'] = {
      ref: xlsx.utils.encode_range({
        s: { r: 0, c: 0 },
        e: { r: Math.max(rows.length, 1), c: headers.length - 1 }
      })
    };
    ws['!freeze'] = { xSplit: 0, ySplit: 1 };
    headers.forEach((_, index) => {
      const cellRef = xlsx.utils.encode_cell({ r: 0, c: index });
      if (ws[cellRef]) {
        ws[cellRef].s = {
          font: { bold: true, color: { rgb: 'FFFFFF' } },
          fill: { fgColor: { rgb: '1D4ED8' } },
          alignment: { horizontal: 'center' }
        };
      }
    });
  }
};

const appendJsonSheet = (wb, sheetName, rows, headers = null) => {
  const sheetHeaders = headers || Object.keys(rows[0] || {});
  const ws = rows.length
    ? xlsx.utils.json_to_sheet(rows, { header: sheetHeaders })
    : xlsx.utils.aoa_to_sheet([sheetHeaders]);
  const formattingRows = rows.length
    ? rows
    : [Object.fromEntries(sheetHeaders.map((header) => [header, '']))];
  applyWorksheetFormatting(ws, formattingRows);
  xlsx.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
};

class AdminController {
  /**
   * Preview teacher Excel file without creating accounts
   * POST /api/admin/teachers/preview
   */
  async previewTeachers(req, res) {
    try {
      if (!req.file) {
        return errorResponse(res, 'Excel file is required', 400);
      }

      console.log(`📥 [PREVIEW] Starting Excel preview: ${req.file.originalname}`);

      const validation = excelProcessingService.validateExcelStructure(req.file.buffer);
      if (!validation.valid) {
        return errorResponse(res, validation.error, 400);
      }

      const preview = await excelProcessingService.previewTeacherExcel(req.file.buffer);

      return successResponse(
        res,
        preview,
        `Preview ready: ${preview.validTeachers.length} valid mentors found`
      );
    } catch (error) {
      console.error('❌ [PREVIEW] Preview teachers error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Upload teacher Excel file
   * POST /api/admin/teachers/upload
   */
  async uploadTeachers(req, res) {
    try {
      if (!req.file) {
        return errorResponse(res, 'Excel file is required', 400);
      }

      console.log(`📥 [UPLOAD] Starting Excel upload: ${req.file.originalname}`);
      console.log(`📥 [UPLOAD] File size: ${(req.file.size / 1024).toFixed(2)} KB`);

      // Validate Excel structure
      console.log(`⏱️  [UPLOAD] Validating Excel structure...`);
      const validation = excelProcessingService.validateExcelStructure(req.file.buffer);
      
      if (!validation.valid) {
        console.error(`❌ [UPLOAD] Validation failed:`, validation.error);
        return errorResponse(res, validation.error, 400);
      }

      console.log(`✅ [UPLOAD] Excel validation passed: ${validation.rowCount} rows`);

      // Process Excel file (optimized batch processing)
      console.log(`⏱️  [UPLOAD] Starting Excel processing...`);
      const processStartTime = Date.now();
      
      const result = await excelProcessingService.processTeacherExcel(req.file.buffer);
      
      const processingTimeMs = Date.now() - processStartTime;
      console.log(`⏱️  [UPLOAD] Excel processing completed in ${processingTimeMs}ms`);
      console.log(`📊 [UPLOAD] Results: ${result.successful.length} created, ${result.failed.length} failed`);

      // Create audit log (don't wait for it)
      AuditLog.createLog({
        userId: req.user._id,
        action: 'teacher_uploaded',
        resource: 'user',
        metadata: {
          total: result.total,
          successful: result.successful.length,
          failed: result.failed.length,
          processingTimeMs
        }
      }).catch(err => console.error('Failed to create audit log:', err));

      // Send notifications to created teachers async (don't block response)
      const failedEmails = result.successful.filter(t => !t.emailSent);
      if (failedEmails.length > 0) {
        console.warn(`⚠️  [UPLOAD] ${failedEmails.length} credential emails failed`);
        
        // Create in-app notifications (async, don't wait)
        Promise.all(
          failedEmails.map(teacher =>
            Notification.createNotification({
              userId: teacher.teacherId,
              type: 'account_created',
              title: 'Welcome to MoHUA Well Documentation System',
              message: `Your teacher account has been created. Email: ${teacher.email}, Temporary Password: ${teacher.password}. Please change your password after first login.`,
              priority: 'high',
              data: {
                email: teacher.email,
                temporaryPassword: teacher.password
              }
            }).catch(err => console.error(`Failed to notify ${teacher.email}:`, err))
          )
        );
      }

      console.log(`✅ [UPLOAD] Sending response...`);
      
      return successResponse(
        res,
        {
          created: result.successful.length,
          skipped: result.failed.length,
          total: result.total,
          results: result.successful,
          errors: result.failed.map(f => ({ 
            row: f.row, 
            message: f.error 
          }))
        },
        `Successfully created ${result.successful.length} teacher accounts`,
        201
      );

    } catch (error) {
      console.error('❌ [UPLOAD] Upload teachers error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Onboard selected teachers from parsed Excel rows
   * POST /api/admin/teachers/onboard
   * Body: { teachers: [{ name, email, institutionId, phone, city, state, rowIndex }] }
   */
  async onboardSelectedTeachers(req, res) {
    try {
      const { teachers } = req.body || {};

      if (!Array.isArray(teachers) || teachers.length === 0) {
        return errorResponse(res, 'At least one teacher must be selected for onboarding', 400);
      }

      if (teachers.length > 2000) {
        return errorResponse(res, 'Too many selected teachers in one request (max 2000)', 400);
      }

      console.log(`📥 [ONBOARD] Starting selected onboarding for ${teachers.length} teachers`);
      const processStartTime = Date.now();

      const result = await excelProcessingService.processTeacherRows(teachers);

      const processingTimeMs = Date.now() - processStartTime;
      console.log(`⏱️  [ONBOARD] Selected onboarding completed in ${processingTimeMs}ms`);
      console.log(`📊 [ONBOARD] Results: ${result.successful.length} created, ${result.failed.length} failed`);

      AuditLog.createLog({
        userId: req.user._id,
        action: 'teacher_onboard_selected',
        resource: 'user',
        metadata: {
          selected: teachers.length,
          successful: result.successful.length,
          failed: result.failed.length,
          processingTimeMs
        }
      }).catch(err => console.error('Failed to create audit log:', err));

      return successResponse(
        res,
        {
          created: result.successful.length,
          skipped: result.failed.length,
          total: teachers.length,
          results: result.successful,
          errors: result.failed.map(f => ({
            row: f.row,
            message: f.error
          }))
        },
        `Successfully onboarded ${result.successful.length} selected teachers`,
        201
      );

    } catch (error) {
      console.error('❌ [ONBOARD] Onboard selected teachers error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Reset temporary passwords for selected mentors and resend credentials email
   * POST /api/admin/teachers/reset-passwords
   * Body: { mentorIds: [] }
   */
  async resetMentorPasswords(req, res) {
    try {
      const { mentorIds } = req.body || {};

      if (!Array.isArray(mentorIds) || mentorIds.length === 0) {
        return errorResponse(res, 'mentorIds array is required', 400);
      }

      if (mentorIds.length > 200) {
        return errorResponse(res, 'Too many mentors selected in one request (max 200)', 400);
      }

      const uniqueMentorIds = [...new Set(
        mentorIds
          .map((id) => String(id || '').trim())
          .filter(Boolean)
      )];

      const validMentorIds = uniqueMentorIds.filter((id) => /^[a-fA-F0-9]{24}$/.test(id));
      const invalidMentorIds = uniqueMentorIds.filter((id) => !/^[a-fA-F0-9]{24}$/.test(id));

      if (validMentorIds.length === 0) {
        return errorResponse(res, 'No valid mentor IDs provided', 400);
      }

      const mentors = await User.find({
        _id: { $in: validMentorIds },
        role: USER_ROLES.MENTOR,
      }).select('name email institutionId mustChangePassword');

      const mentorIdSet = new Set(mentors.map((mentor) => String(mentor._id)));
      const notFoundMentorIds = validMentorIds.filter((id) => !mentorIdSet.has(id));

      const results = [];
      let passwordsReset = 0;
      let emailsSent = 0;

      for (const mentor of mentors) {
        try {
          const temporaryPassword = generateTemporaryPassword();

          mentor.password = temporaryPassword;
          mentor.mustChangePassword = true;
          await mentor.save();

          passwordsReset += 1;

          try {
            await emailService.sendMentorPasswordResetByAdmin({
              name: mentor.name,
              email: mentor.email,
              password: temporaryPassword,
              institutionId: mentor.institutionId,
            });

            emailsSent += 1;
            results.push({
              mentorId: mentor._id,
              name: mentor.name,
              email: mentor.email,
              status: 'email_sent',
            });
          } catch (emailError) {
            results.push({
              mentorId: mentor._id,
              name: mentor.name,
              email: mentor.email,
              status: 'email_failed',
              temporaryPassword,
              error: emailError.message,
            });
          }
        } catch (resetError) {
          results.push({
            mentorId: mentor._id,
            name: mentor.name,
            email: mentor.email,
            status: 'reset_failed',
            error: resetError.message,
          });
        }
      }

      for (const invalidId of invalidMentorIds) {
        results.push({
          mentorId: invalidId,
          status: 'invalid_id',
          error: 'Invalid mentor ID format',
        });
      }

      for (const missingId of notFoundMentorIds) {
        results.push({
          mentorId: missingId,
          status: 'not_found',
          error: 'Mentor not found or user is not a mentor',
        });
      }

      const totalFailed = results.filter((item) => item.status !== 'email_sent').length;

      await AuditLog.createLog({
        userId: req.user._id,
        action: 'mentor_password_reset_bulk',
        resource: 'user',
        metadata: {
          requested: uniqueMentorIds.length,
          validIds: validMentorIds.length,
          invalidIds: invalidMentorIds.length,
          processed: mentors.length,
          passwordsReset,
          emailsSent,
          failed: totalFailed,
        },
      }).catch(() => {});

      return successResponse(
        res,
        {
          requested: uniqueMentorIds.length,
          processed: mentors.length,
          passwordsReset,
          emailsSent,
          failed: totalFailed,
          results,
        },
        `Password reset completed for ${passwordsReset} mentors. Credentials email sent to ${emailsSent} mentors.`
      );
    } catch (error) {
      console.error('Reset mentor passwords error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Invite selected PinWell portal users and create local accounts
   * POST /api/admin/pinwell-invitations
   * Body: { role: 'student'|'mentor', users: [] }
   */
  async invitePinwellUsers(req, res) {
    try {
      const { role, users } = req.body || {};
      const normalizedRole = String(role || '').trim().toLowerCase();

      if (![USER_ROLES.STUDENT, USER_ROLES.MENTOR].includes(normalizedRole)) {
        return errorResponse(res, 'role must be student or mentor', 400);
      }

      if (!Array.isArray(users) || users.length === 0) {
        return errorResponse(res, 'At least one registered user must be selected', 400);
      }

      if (users.length > 500) {
        return errorResponse(res, 'Too many users selected in one request (max 500)', 400);
      }

      const seenEmails = new Set();
      const rows = [];
      const results = [];

      users.forEach((record, index) => {
        const normalized = normalizePortalInviteRecord(record, normalizedRole);
        if (!isValidInviteEmail(normalized.email)) {
          results.push({
            index,
            email: normalized.email || '',
            status: 'invalid',
            error: 'Invalid or missing email',
          });
          return;
        }
        if (seenEmails.has(normalized.email)) {
          results.push({
            index,
            email: normalized.email,
            status: 'duplicate_request',
            error: 'Duplicate email in selected rows',
          });
          return;
        }
        seenEmails.add(normalized.email);
        rows.push({ index, ...normalized });
      });

      const existingUsers = await User.find({
        email: { $in: rows.map((row) => row.email) },
      }).select('+password name email role institutionId institutionName pid city state profile pinwellUid pinwellStatus portalInvitation mustChangePassword isActive');

      const existingByEmail = new Map(existingUsers.map((user) => [normalizeInviteEmail(user.email), user]));

      let created = 0;
      let invited = 0;
      let skipped = 0;
      let failed = 0;

      for (const row of rows) {
        const existing = existingByEmail.get(row.email);
        const canRetryExistingInvite = existing
          && existing.role === normalizedRole
          && existing.portalInvitation?.source === 'pinwell'
          && !existing.portalInvitation?.sentAt;

        if (existing && existing.portalInvitation?.sentAt) {
          skipped += 1;
          results.push({
            index: row.index,
            userId: existing._id,
            name: existing.name,
            email: existing.email,
            status: 'already_invited',
          });
          continue;
        }

        if (existing && !canRetryExistingInvite) {
          skipped += 1;
          results.push({
            index: row.index,
            userId: existing._id,
            name: existing.name,
            email: existing.email,
            status: 'already_exists',
            error: 'User already exists in local DB',
          });
          continue;
        }

        const temporaryPassword = generateTemporaryPassword();
        const user = existing || new User({
          name: row.name,
          email: row.email,
          role: normalizedRole,
          institutionId: row.institutionId,
          institutionName: row.institutionName,
          pid: row.pid,
          city: row.city,
          state: row.state,
          isActive: true,
          mustChangePassword: true,
          pinwellUid: row.pinwellUid,
          pinwellStatus: row.pinwellStatus,
          portalInvitation: {
            source: 'pinwell',
            status: 'pending',
          },
        });

        user.name = row.name || user.name;
        user.institutionId = row.institutionId || user.institutionId;
        user.institutionName = row.institutionName || user.institutionName || '';
        user.pid = row.pid || user.pid || row.institutionId;
        user.city = row.city || user.city || '';
        user.state = row.state || user.state || '';
        user.isActive = true;
        user.mustChangePassword = true;
        user.pinwellUid = row.pinwellUid || user.pinwellUid;
        user.pinwellStatus = row.pinwellStatus || user.pinwellStatus;
        user.password = temporaryPassword;
        user.portalInvitation = {
          source: 'pinwell',
          sentAt: null,
          status: 'pending',
          messageId: '',
          lastError: '',
        };

        if (isValidIndianPhone(row.phone)) {
          user.profile = user.profile || {};
          user.profile.phone = row.phone;
        }

        if (normalizedRole === USER_ROLES.STUDENT) {
          user.assignmentStatus = 'unassigned';
          user.mentorId = null;
          user.aicteProfile = {
            ...(user.aicteProfile?.toObject ? user.aicteProfile.toObject() : user.aicteProfile || {}),
            student_uid: row.pinwellUid || user.aicteProfile?.student_uid || '',
            student_email: row.email,
            student_contact: row.phone || row.raw.student_contact || user.aicteProfile?.student_contact || '',
            institute_id: row.institutionId,
            institute_location: row.city,
            student_city: row.city,
            student_state: row.state,
            student_first_name: row.raw.student_first_name || user.aicteProfile?.student_first_name || '',
            student_middle_name: row.raw.student_middle_name || user.aicteProfile?.student_middle_name || '',
            student_last_name: row.raw.student_last_name || user.aicteProfile?.student_last_name || '',
            student_highest_degree: row.raw.student_highest_degree || user.aicteProfile?.student_highest_degree || '',
            student_course: row.raw.student_course || user.aicteProfile?.student_course || '',
            student_stream: row.raw.student_stream || user.aicteProfile?.student_stream || '',
          };
        }

        const wasNew = user.isNew;
        try {
          await user.save();
          if (wasNew) created += 1;
        } catch (saveError) {
          failed += 1;
          results.push({
            index: row.index,
            userId: user._id,
            name: user.name,
            email: user.email,
            status: 'save_failed',
            error: saveError.message,
          });
          continue;
        }

        try {
          let emailResult;
          if (normalizedRole === USER_ROLES.MENTOR) {
            emailResult = await emailService.sendTeacherCredentials({
              name: user.name,
              email: user.email,
              password: temporaryPassword,
              institutionId: user.institutionId,
            });
          } else {
            emailResult = await emailService.sendStudentCredentials({
              name: user.name,
              email: user.email,
              password: temporaryPassword,
              institutionId: user.institutionId,
            });
          }

          user.portalInvitation = {
            source: 'pinwell',
            sentAt: new Date(),
            status: 'email_sent',
            messageId: emailResult?.messageId || '',
            lastError: '',
          };
          await user.save();
          invited += 1;

          results.push({
            index: row.index,
            userId: user._id,
            name: user.name,
            email: user.email,
            password: temporaryPassword,
            status: 'email_sent',
            created: wasNew,
          });
        } catch (emailError) {
          failed += 1;
          try {
            user.portalInvitation = {
              source: 'pinwell',
              sentAt: null,
              status: 'email_failed',
              messageId: '',
              lastError: emailError.message,
            };
            await user.save();
          } catch {
            // Preserve the original email failure in the result.
          }

          results.push({
            index: row.index,
            userId: user._id,
            name: user.name,
            email: user.email,
            status: 'email_failed',
            error: emailError.message,
          });
        }
      }

      await AuditLog.createLog({
        userId: req.user._id,
        action: 'pinwell_invitation_bulk',
        resource: 'user',
        metadata: {
          role: normalizedRole,
          requested: users.length,
          validRows: rows.length,
          created,
          invited,
          skipped,
          failed,
        },
      }).catch(() => {});

      return successResponse(
        res,
        {
          requested: users.length,
          validRows: rows.length,
          created,
          invited,
          skipped,
          failed,
          results,
        },
        `Invitation completed: ${invited} email(s) sent, ${created} account(s) created, ${skipped} skipped.`
      );
    } catch (error) {
      console.error('PinWell invitation error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Update mentor details
   * PUT /api/admin/teachers/:id
   */
  async updateMentor(req, res) {
    try {
      const { id } = req.params;
      const { name, email, phone, institutionId, institutionName, pid, isActive, city, state } = req.body;
      const nextPid = pid !== undefined ? pid : institutionId;
      const nextCity = city !== undefined ? String(city || '').trim() : undefined;
      const nextState = state !== undefined ? String(state || '').trim().toUpperCase() : undefined;

      console.log(`📝 [UPDATE MENTOR] ID: ${id}, Body:`, { name, email, phone, institutionId, institutionName, city, state, isActive });

      // Validate mentor exists
      const mentor = await User.findOne({ _id: id, role: USER_ROLES.MENTOR });
      if (!mentor) {
        return errorResponse(res, 'Mentor not found', 404);
      }

      console.log(`📝 [UPDATE MENTOR] Found mentor:`, { 
        currentName: mentor.name, 
        currentEmail: mentor.email,
        currentInstitutionId: mentor.institutionId,
        currentInstitutionName: mentor.institutionName,
        currentPid: mentor.pid
      });

      // Check if email is being changed and if it's already taken
      if (email && email !== mentor.email) {
        const existingUser = await User.findOne({ email, _id: { $ne: id } });
        if (existingUser) {
          return errorResponse(res, 'Email already in use by another user', 400);
        }
      }

      if (nextCity !== undefined && nextCity.length > 100) {
        return errorResponse(res, 'City cannot exceed 100 characters', 400);
      }

      if (nextState !== undefined && nextState.length > 100) {
        return errorResponse(res, 'State cannot exceed 100 characters', 400);
      }

      // Update fields
      if (name) mentor.name = name;
      if (email) mentor.email = email;
      if (phone !== undefined) mentor.phone = phone;
      if (institutionId !== undefined) mentor.institutionId = institutionId;
      if (nextPid !== undefined) mentor.pid = nextPid;
      if (institutionName !== undefined) mentor.institutionName = institutionName;
      if (nextCity !== undefined) mentor.city = nextCity;
      if (nextState !== undefined) mentor.state = nextState;
      if (isActive !== undefined) mentor.isActive = isActive;

      await mentor.save();

      console.log(`✅ [UPDATE MENTOR] Saved successfully:`, {
        name: mentor.name,
        email: mentor.email,
        institutionId: mentor.institutionId,
        institutionName: mentor.institutionName,
        pid: mentor.pid,
        city: mentor.city,
        state: mentor.state,
        isActive: mentor.isActive
      });

      // Log the update
      await AuditLog.createLog({
        userId: req.user._id,
        action: 'mentor_updated',
        resource: 'user',
        resourceId: mentor._id,
        metadata: {
          mentorId: mentor._id,
          mentorName: mentor.name,
          mentorEmail: mentor.email,
          changes: { name, email, phone, institutionId, institutionName, pid: nextPid, city: nextCity, state: nextState, isActive },
        },
      }).catch(() => {});

      return successResponse(
        res,
        { mentor },
        'Mentor updated successfully'
      );
    } catch (error) {
      console.error('❌ [UPDATE MENTOR] Error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Create random bunches and assign teachers
   * POST /api/admin/assignments/create-bunches
   * Body: { institutionId } — if omitted or null, assigns across ALL institutions
   */
  async createBunches(req, res) {
    try {
      const { institutionId } = req.body;

      // If no institutionId, run assignment for EVERY institution
      if (!institutionId) {
        const institutions = await User.distinct('institutionId', { isActive: true });
        if (!institutions.length) {
          return errorResponse(res, 'No active institutions found', 400);
        }

        let totalAssigned = 0;
        let totalMentorCount = 0;
        const allAssignments = [];
        const errors = [];

        for (const instId of institutions) {
          try {
            const result = await assignmentService.createRandomBunches(instId);
            totalAssigned += result.totalStudents;
            totalMentorCount += result.totalMentors;
            allAssignments.push(...result.assignments);
          } catch (instErr) {
            // Skip institutions with no students/mentors (not an error)
            if (!instErr.message.includes('No students') && !instErr.message.includes('No mentors')) {
              errors.push({ institutionId: instId, error: instErr.message });
            }
          }
        }

        await AuditLog.createLog({
          userId: req.user._id,
          action: 'bunch_assigned',
          resource: 'assignment',
          metadata: { institutionId: 'all', totalAssigned, totalMentorCount }
        }).catch(() => {});

        return successResponse(res, {
          assigned: totalAssigned,
          mentorCount: totalMentorCount,
          assignments: allAssignments.map(a => ({
            studentName: a.students?.[0]?.studentName || '',
            mentorName: a.mentorName
          })),
          errors
        }, `Successfully assigned students across ${institutions.length} institutions`, 201);
      }

      const result = await assignmentService.createRandomBunches(institutionId);

      // Create audit log
      await AuditLog.createLog({
        userId: req.user._id,
        action: 'bunch_assigned',
        resource: 'assignment',
        metadata: {
          institutionId,
          bunchesCreated: result.bunchesCreated,
          totalStudents: result.totalStudents,
          totalMentors: result.totalMentors
        }
      });

      // Notify mentors about their assignments
      for (const assignment of result.assignments) {
        await Notification.createNotification({
          userId: assignment.mentorId,
          type: 'student_assigned',
          title: 'Students Assigned',
          message: `You have been assigned ${assignment.students.length} students in Bunch #${assignment.bunchNumber}`,
          priority: 'high',
          data: {
            bunchNumber: assignment.bunchNumber,
            studentCount: assignment.students.length,
            students: assignment.students
          }
        });
      }

      return successResponse(
        res,
        result,
        `Successfully created ${result.bunchesCreated} bunches`,
        201
      );

    } catch (error) {
      console.error('Create bunches error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get matched mentors for a student (same institution, active mentors)
   * GET /api/admin/assignments/student/:studentId/matched-mentors
   */
  async getMatchedMentorsForStudent(req, res) {
    try {
      const { studentId } = req.params;
      const result = await assignmentService.getMatchedMentorsForStudent(studentId);
      return successResponse(res, result, 'Matched mentors retrieved');
    } catch (error) {
      console.error('Get matched mentors error:', error);
      return errorResponse(res, error.message, 400);
    }
  }

  /**
   * Get matched mentors for multiple selected students.
   * POST /api/admin/assignments/students/matched-mentors
   * Body: { studentIds: [] }
   */
  async getMatchedMentorsForStudents(req, res) {
    try {
      const { studentIds } = req.body || {};

      if (!Array.isArray(studentIds) || studentIds.length === 0) {
        return errorResponse(res, 'studentIds array is required', 400);
      }

      if (studentIds.length > 500) {
        return errorResponse(res, 'Too many students selected in one request (max 500)', 400);
      }

      const result = await assignmentService.getMatchedMentorsForStudents(studentIds);
      return successResponse(res, result, 'Matched mentors retrieved for selected students');
    } catch (error) {
      console.error('Get matched mentors (bulk) error:', error);
      return errorResponse(res, error.message, 400);
    }
  }

  /**
   * Get matched students for a mentor (same institution/PID).
   * GET /api/admin/assignments/mentor/:mentorId/matched-students
   */
  async getMatchedStudentsForMentor(req, res) {
    try {
      const { mentorId } = req.params;
      const result = await assignmentService.getMatchedStudentsForMentor(mentorId);
      return successResponse(res, result, 'Matched students retrieved');
    } catch (error) {
      console.error('Get matched students for mentor error:', error);
      const status = error.message === 'Mentor not found' ? 404 : 400;
      return errorResponse(res, error.message, status);
    }
  }

  /**
   * Manually assign/reassign a student to a mentor
   * POST /api/admin/assignments/student/:studentId/assign
   * Body: { mentorId }
   */
  async assignStudentToMentor(req, res) {
    try {
      const { studentId } = req.params;
      const { mentorId } = req.body || {};

      if (!mentorId) {
        return errorResponse(res, 'mentorId is required', 400);
      }

      const assignment = await assignmentService.assignStudentToMentorManually(studentId, mentorId);

      if (!assignment.changed) {
        return successResponse(res, assignment, 'Student is already assigned to this mentor');
      }

      await AuditLog.createLog({
        userId: req.user._id,
        action: 'bunch_assigned',
        resource: 'assignment',
        metadata: {
          mode: 'manual',
          studentId: assignment.studentId,
          mentorId: assignment.mentorId,
          previousMentorId: assignment.previousMentorId,
        },
      }).catch(() => {});

      const notificationTasks = [
        Notification.createNotification({
          userId: assignment.mentorId,
          type: 'student_assigned',
          title: 'Student Assigned',
          message: `${assignment.student.name} has been assigned to you by admin.`,
          priority: 'high',
          data: {
            mode: 'manual',
            studentId: assignment.studentId,
            studentName: assignment.student.name,
          },
        }),
        Notification.createNotification({
          userId: assignment.studentId,
          type: 'system_announcement',
          title: 'Mentor Assigned',
          message: `You have been assigned to mentor ${assignment.mentor.name}.`,
          priority: 'normal',
          data: {
            mode: 'manual',
            mentorId: assignment.mentorId,
            mentorName: assignment.mentor.name,
          },
        }),
      ];

      if (assignment.previousMentorId) {
        notificationTasks.push(
          Notification.createNotification({
            userId: assignment.previousMentorId,
            type: 'system_announcement',
            title: 'Student Reassigned',
            message: `${assignment.student.name} has been reassigned to another mentor by admin.`,
            priority: 'normal',
            data: {
              mode: 'manual',
              studentId: assignment.studentId,
              studentName: assignment.student.name,
            },
          })
        );
      }

      await Promise.allSettled(notificationTasks);

      return successResponse(res, assignment, 'Student assigned successfully');
    } catch (error) {
      console.error('Manual student assignment error:', error);
      return errorResponse(res, error.message, 400);
    }
  }

  /**
   * Remove a student assignment from a mentor.
   * DELETE /api/admin/assignments/mentor/:mentorId/student/:studentId
   */
  async unassignStudentFromMentor(req, res) {
    try {
      const { mentorId, studentId } = req.params;

      if (!mentorId || !studentId) {
        return errorResponse(res, 'mentorId and studentId are required', 400);
      }

      const assignment = await assignmentService.unassignStudentFromMentor(mentorId, studentId);

      if (!assignment.changed) {
        return successResponse(res, assignment, 'Student was already unassigned from this mentor');
      }

      await AuditLog.createLog({
        userId: req.user._id,
        action: 'student_unassigned',
        resource: 'assignment',
        resourceId: studentId,
        metadata: {
          studentId,
          mentorId,
        },
      }).catch(() => {});

      await Notification.createNotification({
        userId: studentId,
        type: 'student_unassigned',
        title: 'Mentor Assignment Removed',
        message: `Your mentor assignment with ${assignment.mentor.name} has been removed by admin.`,
        data: {
          mentorId,
          mentorName: assignment.mentor.name,
        },
      }).catch((error) => console.error('Notification error:', error));

      return successResponse(res, assignment, 'Student removed from mentor successfully');
    } catch (error) {
      console.error('Unassign student from mentor error:', error);
      return errorResponse(res, error.message, 400);
    }
  }

  /**
   * Remove the current mentor assignment from a student.
   * DELETE /api/admin/assignments/student/:studentId/unassign
   */
  async unassignStudent(req, res) {
    try {
      const { studentId } = req.params;

      if (!studentId) {
        return errorResponse(res, 'studentId is required', 400);
      }

      const assignment = await assignmentService.unassignStudent(studentId);

      if (!assignment.changed) {
        return successResponse(res, assignment, 'Student is already unassigned');
      }

      await AuditLog.createLog({
        userId: req.user._id,
        action: 'student_unassigned',
        resource: 'assignment',
        resourceId: studentId,
        metadata: {
          studentId,
          mentorId: assignment.mentorId,
          mode: 'manual',
        },
      }).catch(() => {});

      await Notification.createNotification({
        userId: studentId,
        type: 'student_unassigned',
        title: 'Mentor Assignment Removed',
        message: assignment.mentor?.name
          ? `Your mentor assignment with ${assignment.mentor.name} has been removed by admin.`
          : 'Your mentor assignment has been removed by admin.',
        data: {
          mentorId: assignment.mentorId,
          mentorName: assignment.mentor?.name || '',
        },
      }).catch((error) => console.error('Notification error:', error));

      return successResponse(res, assignment, 'Student unassigned successfully');
    } catch (error) {
      console.error('Unassign student error:', error);
      return errorResponse(res, error.message, 400);
    }
  }

  /**
   * Manually assign/reassign multiple students to mentors.
   * POST /api/admin/assignments/students/assign-bulk
   * Body: { assignments: [{ studentId, mentorId }] }
   */
  async assignStudentsToMentorsBulk(req, res) {
    try {
      const { assignments } = req.body || {};

      if (!Array.isArray(assignments) || assignments.length === 0) {
        return errorResponse(res, 'assignments array is required', 400);
      }

      if (assignments.length > 500) {
        return errorResponse(res, 'Too many assignments in one request (max 500)', 400);
      }

      const result = await assignmentService.assignStudentsToMentorsBulk(assignments);

      await AuditLog.createLog({
        userId: req.user._id,
        action: 'bunch_assigned',
        resource: 'assignment',
        metadata: {
          mode: 'manual_bulk',
          requested: result.totalRequested,
          successful: result.totalSuccessful,
          failed: result.totalFailed,
        },
      }).catch(() => {});

      return successResponse(
        res,
        result,
        `Manual assignment completed: ${result.totalSuccessful} successful, ${result.totalFailed} failed`
      );
    } catch (error) {
      console.error('Manual bulk student assignment error:', error);
      return errorResponse(res, error.message, 400);
    }
  }

  /**
   * Get assignment statistics
   * GET /api/admin/assignments/stats/:institutionId
   */
  async getAssignmentStats(req, res) {
    try {
      const { institutionId } = req.params;
      const stats = await assignmentService.getAssignmentStats(institutionId);

      return successResponse(res, stats, 'Assignment statistics retrieved');

    } catch (error) {
      console.error('Get assignment stats error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get all institutions
   * GET /api/admin/institutions
   */
  async getInstitutions(req, res) {
    try {
      const institutions = await User.distinct('institutionId', { institutionId: { $exists: true, $ne: '' } });
      const normalizedInstitutions = [...new Set(institutions.map(normalizeInstitutionId).filter(Boolean))];

      const institutionStats = await Promise.all(
        normalizedInstitutions.map(async (institutionId) => {
          const institutionFilters = institutionIdVariants(institutionId);
          const [students, mentors, wellsCount, stateRecord] = await Promise.all([
            User.countDocuments({
              institutionId: { $in: institutionFilters },
              role: USER_ROLES.STUDENT,
              isActive: true
            }),
            User.countDocuments({
              institutionId: { $in: institutionFilters },
              role: USER_ROLES.MENTOR,
              isActive: true
            }),
            Well.countDocuments({ institutionId: { $in: institutionFilters } }),
            User.findOne({ institutionId: { $in: institutionFilters }, state: { $exists: true, $ne: null } }, { state: 1 })
              .lean(),
          ]);

          return {
            institutionId,
            students,
            mentors,
            wells: wellsCount,
            state: stateRecord?.state || '—',
          };
        })
      );

      return successResponse(res, institutionStats, 'Institutions retrieved');

    } catch (error) {
      console.error('Get institutions error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get audit logs
   * GET /api/admin/audit-logs
   */
  async getAuditLogs(req, res) {
    try {
      const { page = 1, limit = 50, action, userId } = req.query;

      const query = {};
      if (action) query.action = action;
      if (userId) query.userId = userId;

      const logs = await AuditLog.find(query)
        .populate('userId', 'name email role')
        .sort({ timestamp: -1 })
        .skip((page - 1) * limit)
        .limit(parseInt(limit));

      const total = await AuditLog.countDocuments(query);

      return successResponse(
        res,
        {
          logs,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total,
            pages: Math.ceil(total / limit)
          }
        },
        'Audit logs retrieved'
      );

    } catch (error) {
      console.error('Get audit logs error:', error);
      return errorResponse(res, error.message, 500);
    }
  }
  /**
   * Get students assigned to a specific mentor
   * GET /api/admin/mentor/:id/students
   */
  async getMentorStudents(req, res) {
    try {
      const { id } = req.params;
      const mentor = await User.findById(id).select('name email institutionId institutionName assignedStudents').lean();
      if (!mentor) return errorResponse(res, 'Mentor not found', 404);
      const rawAssignedStudentIds = Array.isArray(mentor.assignedStudents)
        ? mentor.assignedStudents.map((studentId) => String(studentId)).filter(Boolean)
        : [];

      const rawAssignedStudentIdSet = new Set(rawAssignedStudentIds);

      const students = await User.find({
        role: USER_ROLES.STUDENT,
        $or: [
          { mentorId: id },
          ...(rawAssignedStudentIds.length ? [{ _id: { $in: rawAssignedStudentIds } }] : []),
        ],
      })
        .select('-password')
        .sort({ createdAt: -1 })
        .lean();

      const assignedStudents = students.filter((student) => {
        const studentId = String(student._id);
        return rawAssignedStudentIdSet.has(studentId) || String(student.mentorId || '') === String(id);
      });

      const studentIds = assignedStudents.map((student) => String(student._id));
      const [totalWellRows, approvedWellRows] = studentIds.length
        ? await Promise.all([
          Well.aggregate([
            { $addFields: { studentIdKey: { $toString: '$studentId' } } },
            { $match: { studentIdKey: { $in: studentIds } } },
            { $group: { _id: '$studentIdKey', totalWells: { $sum: 1 } } },
          ]),
          Well.aggregate(buildApprovedWellsCountPipeline(studentIds)),
        ])
        : [[], []];
      const totalWellCounts = new Map(
        totalWellRows.map((row) => [String(row._id), Number(row.totalWells) || 0])
      );
      const approvedWellCounts = mapApprovedWellsCounts(approvedWellRows);

      const enriched = assignedStudents.map((student) => ({
        ...student,
        totalWells: totalWellCounts.get(String(student._id)) || 0,
        approvedWells: approvedWellCounts.get(String(student._id)) || 0,
        isAssignedToMentor: true,
        assignmentStatus: 'assigned',
      }));

      const returnedStudentIds = new Set(enriched.map((student) => String(student._id)));
      const assignedStudentsCount = enriched.length;
      const missingAssignedStudentsCount = rawAssignedStudentIds.filter((studentId) => !returnedStudentIds.has(studentId)).length;
      const approvedWellsTotal = enriched.reduce((total, student) => total + (Number(student.approvedWells) || 0), 0);
      const totalWellsTotal = enriched.reduce((total, student) => total + (Number(student.totalWells) || 0), 0);

      return successResponse(res, {
        mentor,
        students: enriched,
        total: enriched.length,
        assignedStudentsCount,
        missingAssignedStudentsCount,
        approvedWellsTotal,
        totalWellsTotal,
      }, 'Students retrieved');
    } catch (error) {
      console.error('getMentorStudents error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Admin approve or reject a well
   * PUT /api/admin/wells/:id/status
   * Body: { status: 'approved'|'rejected', remarks }
   */
  async updateWellStatus(req, res) {
    try {
      const { id } = req.params;
      const { status, remarks } = req.body;

      if (!['approved', 'rejected'].includes(status)) {
        return errorResponse(res, "Status must be 'approved' or 'rejected'", 400);
      }

      const well = await Well.findById(id).populate('studentId', '_id');
      if (!well) return errorResponse(res, 'Well not found', 404);

      well.mentorApprovalStatus = status;
      well.mentorRemarks = remarks || (status === 'rejected' ? 'Rejected by admin' : well.mentorRemarks);
      if (status === 'approved') {
        well.approvalDate = new Date();
        well.approvedBy = req.user._id;
      } else if (status === 'rejected') {
        well.rejectionDate = new Date();
        well.rejectedBy = req.user._id;
      }
      await well.save();

      if (status === 'approved' && well.studentId) {
        honorariumService.createStudentHonorarium(id, well.studentId._id, req.user._id)
          .catch(e => console.error('Honorarium creation failed:', e.message));
      }

      await AuditLog.createLog({
        userId: req.user._id,
        action: status === 'approved' ? 'well_approved' : 'well_rejected',
        resource: 'well',
        resourceId: id,
        metadata: { remarks }
      }).catch(() => {});

      return successResponse(res, { well }, `Well ${status} successfully`);
    } catch (error) {
      console.error('updateWellStatus error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Admin edit well details
   * PUT /api/admin/wells/:id
   * Body: editable fields
   */
  async updateWell(req, res) {
    try {
      const { id } = req.params;
      
      console.log(`📝 [UPDATE WELL] ID: ${id}`);
      console.log(`📝 [UPDATE WELL] Request body:`, JSON.stringify(req.body, null, 2));
      
      const allowed = [
        'wellName',
        'address', 'state', 'district', 'urbanArea', 'pincode',
        'operationalStatus', 'depth', 'waterLevel', 'wellType',
        'primaryUsage', 'ownership', 'riskIndicators', 'communityNotes', 'images',
        'lastMaintenance'
      ];
      
      const update = {};
      for (const key of allowed) {
        const value = req.body[key];
        
        // Skip undefined and null
        if (value === undefined || value === null) continue;
        
        // Skip empty strings for string fields (except communityNotes which can be empty)
        if (typeof value === 'string' && value.trim() === '' && key !== 'communityNotes') {
          console.warn(`⚠️  [UPDATE WELL] Skipping empty string for ${key}`);
          continue;
        }
        
        // For depth and waterLevel, validate they are valid numbers
        if (key === 'depth' || key === 'waterLevel') {
          const num = parseFloat(value);
          if (isNaN(num)) {
            console.warn(`⚠️  [UPDATE WELL] Skipping invalid ${key}: ${value}`);
            continue;
          }
          update[key] = num;
          continue;
        }
        
        update[key] = value;
      }

      console.log(`📝 [UPDATE WELL] Filtered update object:`, JSON.stringify(update, null, 2));

      // Validate depth and waterLevel relationship if both are present
      if (update.depth !== undefined && update.waterLevel !== undefined) {
        if (update.waterLevel > update.depth) {
          console.error(`❌ [UPDATE WELL] Water level (${update.waterLevel}) > depth (${update.depth})`);
          return errorResponse(res, 'Water level cannot be greater than well depth', 400);
        }
      }

      // If only waterLevel is being updated, check against existing depth
      if (update.waterLevel !== undefined && update.depth === undefined) {
        const existingWell = await Well.findById(id).select('depth').lean();
        if (existingWell && existingWell.depth && update.waterLevel > existingWell.depth) {
          console.error(`❌ [UPDATE WELL] Water level (${update.waterLevel}) > existing depth (${existingWell.depth})`);
          return errorResponse(res, `Water level cannot be greater than well depth (${existingWell.depth}m)`, 400);
        }
      }

      // If only depth is being updated, check against existing waterLevel
      if (update.depth !== undefined && update.waterLevel === undefined) {
        const existingWell = await Well.findById(id).select('waterLevel').lean();
        if (existingWell && existingWell.waterLevel && update.depth < existingWell.waterLevel) {
          console.error(`❌ [UPDATE WELL] New depth (${update.depth}) < existing water level (${existingWell.waterLevel})`);
          return errorResponse(res, `Well depth cannot be less than current water level (${existingWell.waterLevel}m)`, 400);
        }
      }

      if (update.images !== undefined) {
        if (!Array.isArray(update.images) || update.images.length < 1 || update.images.length > 3) {
          console.error(`❌ [UPDATE WELL] Invalid images array`);
          return errorResponse(res, 'Images must be an array with 1 to 3 entries', 400);
        }
        if (!update.images.every((img) => typeof img === 'string' && img.trim().length > 0)) {
          console.error(`❌ [UPDATE WELL] Invalid image entries`);
          return errorResponse(res, 'Each image entry must be a non-empty string', 400);
        }
      }

      if (Object.keys(update).length === 0) {
        console.warn(`⚠️  [UPDATE WELL] No valid fields to update`);
        return errorResponse(res, 'No valid fields to update', 400);
      }

      const well = await Well.findByIdAndUpdate(
        id, 
        { $set: update }, 
        { 
          new: true, 
          runValidators: true,
          context: 'query'
        }
      )
        .populate('studentId', 'name email')
        .populate('mentorId', 'name email institutionId');
      
      if (!well) {
        console.error(`❌ [UPDATE WELL] Well not found: ${id}`);
        return errorResponse(res, 'Well not found', 404);
      }

      console.log(`✅ [UPDATE WELL] Successfully updated well: ${id}`);

      await AuditLog.createLog({
        userId: req.user._id,
        action: 'well_updated',
        resource: 'well',
        resourceId: id,
        metadata: { updatedFields: Object.keys(update) }
      }).catch(() => {});

      return successResponse(res, { well }, 'Well updated successfully');
    } catch (error) {
      console.error('❌ [UPDATE WELL] Error:', error);
      console.error('❌ [UPDATE WELL] Error name:', error.name);
      
      // Handle Mongoose validation errors
      if (error.name === 'ValidationError') {
        const messages = Object.values(error.errors).map(err => err.message);
        console.error('❌ [UPDATE WELL] Validation errors:', messages);
        return errorResponse(res, `Validation failed: ${messages.join(', ')}`, 400);
      }
      
      // Handle cast errors (invalid ObjectId, etc.)
      if (error.name === 'CastError') {
        console.error('❌ [UPDATE WELL] Cast error:', error.path, error.value);
        return errorResponse(res, `Invalid ${error.path}: ${error.value}`, 400);
      }
      
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Export all wells as Excel (with Mentor Institute Name column)
   * GET /api/admin/wells/export
   */
  async exportWellsExcel(req, res) {
    try {
      const { status, instituteName, state } = req.query;
      const query = {};

      if (status && status !== 'all') query.mentorApprovalStatus = status;
      if (state && state !== 'all') {
        query.state = { $regex: `^${escapeRegex(String(state).trim())}$`, $options: 'i' };
      }

      if (instituteName && String(instituteName).trim()) {
        const escapedInstituteName = String(instituteName)
          .trim()
          .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const instituteRegex = new RegExp(escapedInstituteName, 'i');

        const [mentors, students] = await Promise.all([
          User.find(
            {
              role: USER_ROLES.MENTOR,
              $or: [
                { institutionName: { $regex: instituteRegex } },
                { institutionId: { $regex: instituteRegex } },
              ],
            },
            '_id'
          ).lean(),
          User.find(
            {
              role: USER_ROLES.STUDENT,
              $or: [
                { institutionName: { $regex: instituteRegex } },
                { institutionId: { $regex: instituteRegex } },
              ],
            },
            '_id'
          ).lean(),
        ]);

        query.$or = [
          { mentorId: { $in: mentors.map((mentor) => mentor._id) } },
          { studentId: { $in: students.map((student) => student._id) } },
        ];
      }

      const wells = await Well.find(query)
        .populate('studentId', 'name email phone institutionId pid institutionName')
        .populate('mentorId', 'name email institutionId pid institutionName')
        .sort({ createdAt: -1 })
        .lean();

      const rows = wells.map(w => {
        const mentorInstituteName = w.mentorId?.institutionName || w.mentorId?.institutionId || '';
        // Remove "AICTE" prefix from PID if present
        const studentPID = (w.studentId?.pid || w.studentId?.institutionId || '').replace(/^AICTE[-_]?/i, '');
        const mentorPID = (w.mentorId?.pid || w.mentorId?.institutionId || '').replace(/^AICTE[-_]?/i, '');

        return {
          'Well ID': w._id?.toString() || '',
          'Well Name': w.wellName || '',
          'Well Type': w.wellType || '',
          'State': w.state || '',
          'District': w.district || '',
          'Address': w.address || '',
          'Pincode': w.pincode || '',
          'Depth (m)': w.depth ?? '',
          'Water Level (m)': w.waterLevel ?? '',
          'Water Quality': w.waterQuality || 'unknown',
          'Operational Status': w.operationalStatus || '',
          'Primary Usage': w.primaryUsage || '',
          'Ownership': w.ownership || '',
          'Risk Indicators': (w.riskIndicators || []).join(', '),
          // BUG FIX: field is mentorApprovalStatus, not approvalStatus
          'Approval Status': w.mentorApprovalStatus || 'pending',
          'Student Name': w.studentId?.name || '',
          'Student Email': w.studentId?.email || '',
          'Student PID': studentPID,
          'Student Institute Name': w.studentId?.institutionName || '',
          'Mentor Name': w.mentorId?.name || '',
          'Mentor Email': w.mentorId?.email || '',
          'Mentor PID': mentorPID,
          'Mentor Institute Name': mentorInstituteName,
          'Submitted Date': w.createdAt ? new Date(w.createdAt).toLocaleDateString('en-IN') : '',
          // BUG FIX: field is approvalDate, not approvedAt
          'Approved Date': w.approvalDate ? new Date(w.approvalDate).toLocaleDateString('en-IN') : '',
          'Rejection Date': w.rejectionDate ? new Date(w.rejectionDate).toLocaleDateString('en-IN') : '',
          'Mentor Remarks': w.mentorRemarks || ''
        };
      });
      sortReportRows(rows, ['State', 'District', 'Student Name', 'Submitted Date']);

      const wb = xlsx.utils.book_new();
      const ws = xlsx.utils.json_to_sheet(rows);
      ws['!cols'] = [
        { wch: 28 }, { wch: 12 }, { wch: 18 }, { wch: 16 }, { wch: 40 }, { wch: 10 },
        { wch: 10 }, { wch: 14 }, { wch: 22 }, { wch: 16 }, { wch: 14 }, { wch: 24 },
        { wch: 16 }, { wch: 22 }, { wch: 30 }, { wch: 22 }, { wch: 30 }, { wch: 32 },
        { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 30 }
      ];
      xlsx.utils.book_append_sheet(wb, ws, 'Wells');

      const buf = xlsx.write(wb, { bookType: 'xlsx', type: 'buffer' });
      const filename = `wells_export_${new Date().toISOString().split('T')[0]}.xlsx`;
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Length', buf.length);
      return res.status(200).send(buf);
    } catch (error) {
      console.error('exportWellsExcel error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get final state report data
   * GET /api/admin/final-report?state=GUJARAT
   */
  async getFinalReport(req, res) {
    try {
      const requestedState = String(req.query.state || '').trim();
      const requestedInstitution = String(req.query.institutionId || '').trim();
      const appliedInstitution = requestedInstitution && requestedInstitution !== 'all' ? requestedInstitution : '';
      const isAllOver = !requestedState || ['all', 'all-over', 'all over', 'overall', '__all__'].includes(requestedState.toLowerCase());

      const states = ['ALL OVER', ...DEFAULT_REPORT_STATES];

      const selectedState = isAllOver ? '' : normalizeStateName(requestedState);
      let wellQuery = {};
      if (selectedState) {
        const stateMatch = buildMongoStateMatch('state', selectedState);
        if (stateMatch) wellQuery = stateMatch;
      }
      const baseStudentQuery = buildUserFilter({
        role: USER_ROLES.STUDENT,
        state: selectedState,
        institutionId: appliedInstitution
      });
      const baseMentorQuery = buildUserFilter({
        role: USER_ROLES.MENTOR,
        state: selectedState,
        institutionId: appliedInstitution
      });

      if (appliedInstitution) {
        const [institutionStudents, institutionMentors] = await Promise.all([
          User.find(buildUserFilter({ role: USER_ROLES.STUDENT, institutionId: appliedInstitution })).select('_id').lean(),
          User.find(buildUserFilter({ role: USER_ROLES.MENTOR, institutionId: appliedInstitution })).select('_id').lean()
        ]);
        wellQuery.$or = [
          { studentId: { $in: institutionStudents.map((student) => student._id) } },
          { mentorId: { $in: institutionMentors.map((mentor) => mentor._id) } }
        ];
      }

      const wells = await Well.find(wellQuery).select('state district pincode mentorApprovalStatus studentId mentorId').lean();
      const { studentIds: linkedStudentIds, mentorIds: linkedMentorIds } = extractWellLinkedUserIds(wells);
      const studentQuery = selectedState
        ? expandStateUserFilter(baseStudentQuery, linkedStudentIds)
        : baseStudentQuery;
      const mentorQuery = selectedState
        ? expandStateUserFilter(baseMentorQuery, linkedMentorIds)
        : baseMentorQuery;

      const withStudentCondition = (condition) => {
        if (studentQuery.$or) {
          const { $or, ...rest } = studentQuery;
          return { ...rest, $and: [{ $or }, condition] };
        }

        if (studentQuery.$and) {
          return { ...studentQuery, $and: [...studentQuery.$and, condition] };
        }

        return { ...studentQuery, ...condition };
      };

      const [
        totalStudent,
        totalMentor,
        totalOnboardedMentor,
        totalAssignedStudents,
        totalUnassignedStudents
      ] = await Promise.all([
        User.countDocuments(studentQuery),
        User.countDocuments(mentorQuery),
        User.countDocuments({ ...mentorQuery, isActive: true }),
        User.countDocuments(withStudentCondition({ mentorId: { $ne: null } })),
        User.countDocuments(withStudentCondition({
          $or: [
            { mentorId: null },
            { mentorId: { $exists: false } }
          ]
        }))
      ]);

      const mentorIds = new Set();
      const studentIds = new Set();
      const rowMap = new Map();

      wells.forEach((well) => {
        if (well.mentorId) mentorIds.add(String(well.mentorId));
        if (well.studentId) studentIds.add(String(well.studentId));

        const district = String(well.district || 'UNKNOWN').trim().toUpperCase();
        const pincode = String(well.pincode || 'NA').trim();
        const key = `${district}__${pincode}`;

        if (!rowMap.has(key)) {
          rowMap.set(key, {
            district,
            pincode,
            totalGigCreated: 0,
            gigAppliedByStudent: 0,
            pendingGig: 0,
            approvedGig: 0,
            rejectedGig: 0,
            studentIds: new Set()
          });
        }

        const row = rowMap.get(key);
        row.totalGigCreated += 1;
        row.gigAppliedByStudent += well.studentId ? 1 : 0;
        if (well.studentId) row.studentIds.add(String(well.studentId));

        if (well.mentorApprovalStatus === 'approved') row.approvedGig += 1;
        else if (well.mentorApprovalStatus === 'rejected') row.rejectedGig += 1;
        else row.pendingGig += 1;
      });

      const rows = Array.from(rowMap.values())
        .sort((a, b) => a.district.localeCompare(b.district) || a.pincode.localeCompare(b.pincode))
        .map((row) => ({
          district: row.district,
          pincode: row.pincode,
          district_label: `${row.district} (${row.pincode})`,
          total_gig_created: row.totalGigCreated,
          total_gig_connections: row.totalGigCreated * 5,
          gig_applied_by_student: row.gigAppliedByStudent,
          gig_applied_connections: row.gigAppliedByStudent * 5,
          pending_gig: row.pendingGig,
          pending_connections: row.pendingGig * 5,
          approved_gig: row.approvedGig,
          rejected_gig: row.rejectedGig,
          no_of_students: row.studentIds.size
        }));

      const totalWell = wells.length;
      const totalCreated = totalWell;
      const approvedCount = wells.filter((well) => well.mentorApprovalStatus === 'approved').length;
      const rejectedCount = wells.filter((well) => well.mentorApprovalStatus === 'rejected').length;
      const pendingCount = wells.filter((well) => !well.mentorApprovalStatus || well.mentorApprovalStatus === 'pending').length;

      return successResponse(
        res,
        {
          states,
          state_name: selectedState || 'ALL OVER',
          state_value: selectedState || '__ALL__',
          totalUser: totalStudent + totalMentor,
          totalWell,
          totalStudent,
          totalMentor,
          totalOnboardedMentor,
          totalUploadedWells: totalCreated,
          totalPendingWells: pendingCount,
          totalApprovedWells: approvedCount,
          totalRejectedWells: rejectedCount,
          totalAssignedStudents,
          totalUnassignedStudents,
          total_onboard_mentor: totalOnboardedMentor,
          no_of_connection: totalCreated * 5,
          no_of_created: totalCreated,
          no_notaccepted_gig: rejectedCount,
          no_of_gig: totalCreated,
          no_of_conn: totalCreated * 5,
          no_of_mentor: mentorIds.size,
          no_of_mentors: totalOnboardedMentor,
          no_of_students: totalStudent,
          in_process_gig: pendingCount,
          no_accepted_gig: approvedCount,
          gig_approved_by_mentor: approvedCount,
          conn_sent_for_correction: rejectedCount,
          pending_gig: pendingCount,
          in_final_submittion_status: 0,
          rows
        },
        'Final report retrieved successfully'
      );
    } catch (error) {
      console.error('getFinalReport error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Export complete multi-sheet final report workbook
   * GET /api/admin/final-report/export?state=GUJARAT&institutionId=...
   */
  async exportFinalReportExcel(req, res) {
    try {
      const requestedState = String(req.query.state || '').trim();
      const institutionId = String(req.query.institutionId || '').trim();
      const isAllOver = !requestedState || ['all', 'all-over', 'all over', 'overall', '__all__'].includes(requestedState.toLowerCase());
      const selectedState = isAllOver ? '' : normalizeStateName(requestedState);
      const appliedInstitution = institutionId && institutionId !== 'all' ? institutionId : '';

      const baseStudentQuery = buildUserFilter({
        role: USER_ROLES.STUDENT,
        state: selectedState,
        institutionId: appliedInstitution
      });
      const baseMentorQuery = buildUserFilter({
        role: USER_ROLES.MENTOR,
        state: selectedState,
        institutionId: appliedInstitution
      });

      const wellQuery = {};

      if (selectedState) {
        wellQuery.state = stateRegexQuery(selectedState);
      }

      if (appliedInstitution) {
        const [institutionStudents, institutionMentors] = await Promise.all([
          User.find(buildUserFilter({ role: USER_ROLES.STUDENT, institutionId: appliedInstitution })).select('_id').lean(),
          User.find(buildUserFilter({ role: USER_ROLES.MENTOR, institutionId: appliedInstitution })).select('_id').lean()
        ]);
        wellQuery.$or = [
          { studentId: { $in: institutionStudents.map((student) => student._id) } },
          { mentorId: { $in: institutionMentors.map((mentor) => mentor._id) } }
        ];
      }

      const wells = await Well.find(wellQuery).sort({ createdAt: -1 }).lean();
      const { studentIds: linkedStudentIds, mentorIds: linkedMentorIds } = extractWellLinkedUserIds(wells);
      const studentQuery = selectedState
        ? expandStateUserFilter(baseStudentQuery, linkedStudentIds)
        : baseStudentQuery;
      const mentorQuery = selectedState
        ? expandStateUserFilter(baseMentorQuery, linkedMentorIds)
        : baseMentorQuery;

      const [students, mentors] = await Promise.all([
        User.find(studentQuery).select('-password').sort({ name: 1 }).lean(),
        User.find(mentorQuery).select('-password').sort({ name: 1 }).lean()
      ]);

      const studentIdsForFilter = students.map((student) => student._id);
      const mentorIdsForFilter = mentors.map((mentor) => mentor._id);

      const relatedUserIds = new Set([
        ...students.map((student) => String(student._id)),
        ...mentors.map((mentor) => String(mentor._id))
      ]);
      wells.forEach((well) => {
        if (well.studentId) relatedUserIds.add(String(well.studentId));
        if (well.mentorId) relatedUserIds.add(String(well.mentorId));
      });

      const relatedUsers = relatedUserIds.size
        ? await User.find({ _id: { $in: Array.from(relatedUserIds) } }).select('-password').lean()
        : [];
      const userMap = new Map(relatedUsers.map((user) => [String(user._id), user]));
      const studentMap = new Map(students.map((student) => [String(student._id), student]));
      const mentorMap = new Map(mentors.map((mentor) => [String(mentor._id), mentor]));

      const wellsByStudent = new Map();
      const wellsByMentor = new Map();
      wells.forEach((well) => {
        const studentId = getUserId(well.studentId);
        const mentorId = getUserId(well.mentorId);
        if (studentId) {
          if (!wellsByStudent.has(studentId)) wellsByStudent.set(studentId, []);
          wellsByStudent.get(studentId).push(well);
        }
        if (mentorId) {
          if (!wellsByMentor.has(mentorId)) wellsByMentor.set(mentorId, []);
          wellsByMentor.get(mentorId).push(well);
        }
      });

      const assignedStudents = students.filter((student) => Boolean(student.mentorId));
      const approvedWells = wells.filter((well) => well.mentorApprovalStatus === APPROVAL_STATUS.APPROVED);
      const pendingWells = wells.filter((well) => !well.mentorApprovalStatus || well.mentorApprovalStatus === APPROVAL_STATUS.PENDING);

      const summaryRows = [
        { Field: 'Report Name', Value: 'Final Report' },
        { Field: 'Generated At', Value: displayDateTime(new Date()) },
        { Field: 'Generated By Admin', Value: displayValue(req.user?.name || req.user?.email) },
        { Field: 'Applied State Filter', Value: selectedState || 'All States' },
        { Field: 'Applied Institution Filter', Value: appliedInstitution || 'All Institutions' },
        { Field: 'Total Wells', Value: wells.length },
        { Field: 'Total Students', Value: students.length },
        { Field: 'Total Mentors', Value: mentors.length },
        { Field: 'Total On-boarded Mentors', Value: mentors.filter((mentor) => mentor.isActive !== false).length },
        { Field: 'Total Assigned Students', Value: assignedStudents.length },
        { Field: 'Total Unassigned Students', Value: students.length - assignedStudents.length },
        { Field: 'Total Well Uploads/Submissions', Value: wells.length },
        { Field: 'Total Approved Wells/Submissions', Value: approvedWells.length },
        { Field: 'Total Pending Wells/Submissions', Value: pendingWells.length }
      ];

      const studentRows = students.map((student) => {
        const mentor = student.mentorId ? userMap.get(String(student.mentorId)) : null;
        const studentWells = wellsByStudent.get(String(student._id)) || [];
        const parts = fullNameParts(student.name);
        return {
          'Student ID': String(student._id),
          'Student Name': displayValue(student.name),
          'First Name': displayValue(student.aicteProfile?.student_first_name || parts.firstName),
          'Last Name': displayValue(student.aicteProfile?.student_last_name || parts.lastName),
          Email: displayValue(student.email),
          'Contact Number': userPhoneValue(student),
          'Institution ID': compactInstitutionId(student),
          'Institution Name': displayValue(student.institutionName),
          Course: displayValue(student.aicteProfile?.student_course),
          'Stream / Branch': displayValue(student.aicteProfile?.student_stream),
          'Year of Study': displayValue(student.aicteProfile?.student_year),
          City: studentCityValue(student),
          State: studentStateValue(student),
          'Assigned Mentor Name': mentor ? displayValue(mentor.name) : 'Not assigned',
          'Assigned Mentor Email': mentor ? displayValue(mentor.email) : 'Not assigned',
          'Assigned Mentor ID': mentor ? String(mentor._id) : 'Not assigned',
          'Total Wells Uploaded': studentWells.length,
          'Total Approved Wells': studentWells.filter((well) => well.mentorApprovalStatus === APPROVAL_STATUS.APPROVED).length,
          'Total Pending Wells': studentWells.filter((well) => !well.mentorApprovalStatus || well.mentorApprovalStatus === APPROVAL_STATUS.PENDING).length,
          'Created At': displayDateTime(student.createdAt),
          'Updated At': displayDateTime(student.updatedAt),
          Status: student.isActive === false ? 'Inactive' : 'Active'
        };
      });
      sortReportRows(studentRows, ['State', 'Student Name']);

      const mentorRows = mentors.map((mentor) => {
        const mentorWells = wellsByMentor.get(String(mentor._id)) || [];
        const parts = fullNameParts(mentor.name);
        const assignedStudentCount = Array.isArray(mentor.assignedStudents) ? mentor.assignedStudents.length : 0;
        return {
          'Mentor ID': String(mentor._id),
          'Mentor Name': displayValue(mentor.name),
          'First Name': displayValue(parts.firstName),
          'Last Name': displayValue(parts.lastName),
          Email: displayValue(mentor.email),
          'Contact Number': userPhoneValue(mentor),
          'Institution ID': compactInstitutionId(mentor),
          'Institution Name': displayValue(mentor.institutionName),
          City: mentorCityValue(mentor),
          State: mentorStateValue(mentor),
          Capacity: BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR,
          'Assigned Student Count': assignedStudentCount,
          'On-boarded Status': mentor.isActive === false ? 'Not onboarded' : 'On-boarded',
          'Active Status': mentor.isActive === false ? 'Inactive' : 'Active',
          'Total Students Assigned': assignedStudentCount,
          'Total Wells Submitted by Assigned Students': mentorWells.length,
          'Created At': displayDateTime(mentor.createdAt),
          'Updated At': displayDateTime(mentor.updatedAt)
        };
      });
      sortReportRows(mentorRows, ['State', 'Mentor Name']);

      const wellRows = wells.map((well) => {
        const student = userMap.get(getUserId(well.studentId));
        const mentor = userMap.get(getUserId(well.mentorId));
        return {
          'Well ID / Connection ID': String(well._id),
          'Well Name / Title': displayValue(well.wellName),
          'Well Type': displayValue(well.wellType),
          'Well Status': displayValue(well.operationalStatus),
          'Approval Status': displayValue(well.mentorApprovalStatus || APPROVAL_STATUS.PENDING),
          'Risk Indicator': displayValue((well.riskIndicators || []).join(', ')),
          State: displayValue(well.state),
          District: displayValue(well.district),
          'City / Village / Location': displayValue(well.urbanArea || well.address),
          Pincode: displayValue(well.pincode),
          Latitude: well.latitude ?? well.geoLocation?.coordinates?.[1] ?? 'Not available',
          Longitude: well.longitude ?? well.geoLocation?.coordinates?.[0] ?? 'Not available',
          'Depth (m)': well.depth ?? 'Not available',
          'Water Level (m)': well.waterLevel ?? 'Not available',
          'Water Quality': displayValue(well.waterQuality),
          'Primary Usage': displayValue(well.primaryUsage),
          Ownership: displayValue(well.ownership),
          'Uploaded By Student Name': student ? displayValue(student.name) : 'Not assigned',
          'Uploaded By Student Email': student ? displayValue(student.email) : 'Not assigned',
          'Uploaded By Student ID': student ? String(student._id) : 'Not assigned',
          'Assigned Mentor Name': mentor ? displayValue(mentor.name) : 'Not assigned',
          'Assigned Mentor Email': mentor ? displayValue(mentor.email) : 'Not assigned',
          'Assigned Mentor ID': mentor ? String(mentor._id) : 'Not assigned',
          'Institution Name': displayValue(student?.institutionName || mentor?.institutionName),
          'Created At / Uploaded At': displayDateTime(well.createdAt),
          'Updated At': displayDateTime(well.updatedAt),
          'Approved At': displayDateTime(well.approvalDate),
          'Remarks / Notes': displayValue(well.mentorRemarks || well.communityNotes)
        };
      });
      sortReportRows(wellRows, ['State', 'District', 'Uploaded By Student Name', 'Created At / Uploaded At']);

      const studentUploadRows = wells
        .map((well) => {
          const student = userMap.get(getUserId(well.studentId));
          const mentor = userMap.get(getUserId(well.mentorId));
          return {
            'Student Name': student ? displayValue(student.name) : 'Not assigned',
            'Student Email': student ? displayValue(student.email) : 'Not assigned',
            'Student City': student ? studentCityValue(student) : 'Not available',
            'Student State': student ? studentStateValue(student) : 'Not available',
            'Student Institution': student ? displayValue(student.institutionName || student.institutionId) : 'Not available',
            'Well ID': String(well._id),
            'Well Name / Type': displayValue(well.wellName || well.wellType),
            'Well State': displayValue(well.state),
            'Well District': displayValue(well.district),
            'Well City / Area': displayValue(well.urbanArea),
            'Well Address': displayValue(well.address),
            'Well Pincode': displayValue(well.pincode),
            'Well Latitude': well.latitude ?? well.geoLocation?.coordinates?.[1] ?? 'Not available',
            'Well Longitude': well.longitude ?? well.geoLocation?.coordinates?.[0] ?? 'Not available',
            'Well Location': displayValue(
              [
                well.urbanArea,
                well.district,
                well.state,
                well.pincode
              ].filter(hasValue).join(', ')
            ),
            'Well Status': displayValue(well.operationalStatus),
            'Uploaded Date': displayDateTime(well.createdAt),
            'Approved/Pending Status': displayValue(well.mentorApprovalStatus || APPROVAL_STATUS.PENDING),
            'Assigned Mentor Name': mentor ? displayValue(mentor.name) : 'Not assigned',
            'Assigned Mentor Email': mentor ? displayValue(mentor.email) : 'Not assigned',
            'Mentor City': mentor ? mentorCityValue(mentor) : 'Not available',
            'Mentor State': mentor ? mentorStateValue(mentor) : 'Not available'
          };
        })
        .sort((a, b) => (
          compareReportValues(a['Student State'], b['Student State'])
          || compareReportValues(a['Well State'], b['Well State'])
          || compareReportValues(a['Student Name'], b['Student Name'])
          || compareReportValues(a['Uploaded Date'], b['Uploaded Date'])
        ));

      const mentorMappingRows = students
        .filter((student) => student.mentorId)
        .map((student) => {
          const mentor = userMap.get(String(student.mentorId));
          const studentWells = wellsByStudent.get(String(student._id)) || [];
          return {
            'Mentor Name': mentor ? displayValue(mentor.name) : 'Not assigned',
            'Mentor Email': mentor ? displayValue(mentor.email) : 'Not assigned',
            'Mentor City': mentor ? mentorCityValue(mentor) : 'Not available',
            'Mentor State': mentor ? mentorStateValue(mentor) : 'Not available',
            'Mentor Institution': mentor ? displayValue(mentor.institutionName || mentor.institutionId) : 'Not available',
            'Mentor Capacity': BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR,
            'Mentor On-boarded Status': mentor ? (mentor.isActive === false ? 'Not onboarded' : 'On-boarded') : 'Not assigned',
            'Student Name': displayValue(student.name),
            'Student Email': displayValue(student.email),
            'Student City': studentCityValue(student),
            'Student State': studentStateValue(student),
            'Student Institution': displayValue(student.institutionName || student.institutionId),
            'Student Course': displayValue(student.aicteProfile?.student_course),
            'Student Branch': displayValue(student.aicteProfile?.student_stream),
            'Assignment Date': displayDateTime(student.updatedAt),
            'Total Wells Uploaded by Student': studentWells.length
          };
        })
        .sort((a, b) => (
          compareReportValues(a['Student State'], b['Student State'])
          || compareReportValues(a['Mentor State'], b['Mentor State'])
          || compareReportValues(a['Student Name'], b['Student Name'])
          || compareReportValues(a['Mentor Name'], b['Mentor Name'])
        ));

      const institutionMap = new Map();
      const ensureInstitution = (user) => {
        const key = displayValue(user?.institutionId || user?.pid, 'Unknown Institution');
        if (!institutionMap.has(key)) {
          institutionMap.set(key, {
            institutionId: key,
            institutionName: displayValue(user?.institutionName || key),
            state: user?.role === USER_ROLES.STUDENT ? studentStateValue(user) : mentorStateValue(user),
            city: user?.role === USER_ROLES.STUDENT ? studentCityValue(user) : mentorCityValue(user),
            studentIds: new Set(),
            mentorIds: new Set(),
            onboardedMentors: new Set(),
            assignedStudents: new Set(),
            wellIds: new Set()
          });
        }
        return institutionMap.get(key);
      };

      students.forEach((student) => {
        const item = ensureInstitution(student);
        item.studentIds.add(String(student._id));
        if (student.mentorId) item.assignedStudents.add(String(student._id));
      });
      mentors.forEach((mentor) => {
        const item = ensureInstitution(mentor);
        item.mentorIds.add(String(mentor._id));
        if (mentor.isActive !== false) item.onboardedMentors.add(String(mentor._id));
      });
      wells.forEach((well) => {
        const student = userMap.get(getUserId(well.studentId));
        const mentor = userMap.get(getUserId(well.mentorId));
        const user = student || mentor;
        if (!user) return;
        ensureInstitution(user).wellIds.add(String(well._id));
      });

      const institutionRows = Array.from(institutionMap.values())
        .map((item) => ({
          'Institution ID': item.institutionId,
          'Institution Name': item.institutionName,
          'Institution State': item.state,
          'Institution City/District': item.city,
          'Total Students': item.studentIds.size,
          'Total Mentors': item.mentorIds.size,
          'Total On-boarded Mentors': item.onboardedMentors.size,
          'Total Wells': item.wellIds.size,
          'Total Assigned Students': item.assignedStudents.size,
          'Total Unassigned Students': item.studentIds.size - item.assignedStudents.size
        }))
        .sort((a, b) => (
          compareReportValues(a['Institution State'], b['Institution State'])
          || compareReportValues(a['Institution Name'], b['Institution Name'])
        ));

      const stateDistrictMap = new Map();
      wells.forEach((well) => {
        const state = normalizeStateName(well.state) || 'UNKNOWN';
        const district = normalizeStateName(well.district) || 'UNKNOWN';
        const key = `${state}__${district}`;
        if (!stateDistrictMap.has(key)) {
          stateDistrictMap.set(key, {
            state,
            district,
            wellIds: new Set(),
            studentIds: new Set(),
            mentorIds: new Set(),
            approved: 0,
            pending: 0
          });
        }
        const item = stateDistrictMap.get(key);
        item.wellIds.add(String(well._id));
        if (well.studentId) item.studentIds.add(getUserId(well.studentId));
        if (well.mentorId) item.mentorIds.add(getUserId(well.mentorId));
        if (well.mentorApprovalStatus === APPROVAL_STATUS.APPROVED) item.approved += 1;
        if (!well.mentorApprovalStatus || well.mentorApprovalStatus === APPROVAL_STATUS.PENDING) item.pending += 1;
      });

      const stateRows = Array.from(stateDistrictMap.values())
        .map((item) => ({
          State: item.state,
          District: item.district,
          'Total Wells': item.wellIds.size,
          'Total Students': item.studentIds.size,
          'Total Mentors': item.mentorIds.size,
          'Total On-boarded Mentors': Array.from(item.mentorIds).filter((id) => userMap.get(id)?.isActive !== false).length,
          'Total Student Uploads': item.wellIds.size,
          'Total Approved Wells': item.approved,
          'Total Pending Wells': item.pending
        }))
        .sort((a, b) => a.State.localeCompare(b.State) || a.District.localeCompare(b.District));

      const summaryHeaders = ['Field', 'Value'];
      const studentHeaders = [
        'Student ID', 'Student Name', 'First Name', 'Last Name', 'Email', 'Contact Number',
        'Institution ID', 'Institution Name', 'Course', 'Stream / Branch', 'Year of Study',
        'City', 'State', 'Assigned Mentor Name', 'Assigned Mentor Email', 'Assigned Mentor ID',
        'Total Wells Uploaded', 'Total Approved Wells', 'Total Pending Wells',
        'Created At', 'Updated At', 'Status'
      ];
      const mentorHeaders = [
        'Mentor ID', 'Mentor Name', 'First Name', 'Last Name', 'Email', 'Contact Number',
        'Institution ID', 'Institution Name', 'City', 'State', 'Capacity',
        'Assigned Student Count', 'On-boarded Status', 'Active Status',
        'Total Students Assigned', 'Total Wells Submitted by Assigned Students',
        'Created At', 'Updated At'
      ];
      const wellHeaders = [
        'Well ID / Connection ID', 'Well Name / Title', 'Well Type', 'Well Status',
        'Approval Status', 'Risk Indicator', 'State', 'District', 'City / Village / Location',
        'Pincode', 'Latitude', 'Longitude', 'Depth (m)', 'Water Level (m)', 'Water Quality',
        'Primary Usage', 'Ownership', 'Uploaded By Student Name', 'Uploaded By Student Email',
        'Uploaded By Student ID', 'Assigned Mentor Name', 'Assigned Mentor Email',
        'Assigned Mentor ID', 'Institution Name', 'Created At / Uploaded At', 'Updated At',
        'Approved At', 'Remarks / Notes'
      ];
      const uploadHeaders = [
        'Student Name', 'Student Email', 'Student City', 'Student State', 'Student Institution',
        'Well ID', 'Well Name / Type', 'Well State', 'Well District', 'Well City / Area',
        'Well Address', 'Well Pincode', 'Well Latitude', 'Well Longitude', 'Well Location',
        'Well Status', 'Uploaded Date', 'Approved/Pending Status', 'Assigned Mentor Name',
        'Assigned Mentor Email', 'Mentor City', 'Mentor State'
      ];
      const mappingHeaders = [
        'Mentor Name', 'Mentor Email', 'Mentor City', 'Mentor State', 'Mentor Institution',
        'Mentor Capacity', 'Mentor On-boarded Status', 'Student Name', 'Student Email',
        'Student City', 'Student State', 'Student Institution', 'Student Course',
        'Student Branch', 'Assignment Date', 'Total Wells Uploaded by Student'
      ];
      const institutionHeaders = [
        'Institution ID', 'Institution Name', 'Institution State', 'Institution City/District',
        'Total Students', 'Total Mentors', 'Total On-boarded Mentors', 'Total Wells',
        'Total Assigned Students', 'Total Unassigned Students'
      ];
      const stateHeaders = [
        'State', 'District', 'Total Wells', 'Total Students', 'Total Mentors',
        'Total On-boarded Mentors', 'Total Student Uploads', 'Total Approved Wells',
        'Total Pending Wells'
      ];

      const wb = xlsx.utils.book_new();
      wb.Props = {
        Title: 'Final Report',
        Subject: 'The Pin Well / Well Management System',
        Author: req.user?.name || 'Admin',
        CreatedDate: new Date()
      };

      appendJsonSheet(wb, 'Summary', summaryRows, summaryHeaders);
      appendJsonSheet(wb, 'Students', studentRows, studentHeaders);
      appendJsonSheet(wb, 'Mentors', mentorRows, mentorHeaders);
      appendJsonSheet(wb, 'Wells', wellRows, wellHeaders);
      appendJsonSheet(wb, 'Student Uploads', studentUploadRows, uploadHeaders);
      appendJsonSheet(wb, 'Mentor Mapping', mentorMappingRows, mappingHeaders);
      appendJsonSheet(wb, 'Institution Summary', institutionRows, institutionHeaders);
      appendJsonSheet(wb, 'State Summary', stateRows, stateHeaders);

      const buf = xlsx.write(wb, { bookType: 'xlsx', type: 'buffer', cellStyles: true });
      const dateStamp = new Date().toISOString().split('T')[0];
      const fileState = selectedState || 'all-states';
      const filename = `final-report-${fileState.toLowerCase().replace(/\s+/g, '-')}-${dateStamp}.xlsx`;

      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Length', buf.length);
      return res.status(200).send(buf);
    } catch (error) {
      console.error('exportFinalReportExcel error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Get mentor details for a final report district row
   * GET /api/admin/final-report/mentor-details?state=GUJARAT&district=RAJKOT&pincode=360001
   */
  async getFinalReportMentorDetails(req, res) {
    try {
      const { state, district, pincode } = req.query;

      if (!state || !district) {
        return errorResponse(res, 'state and district are required', 400);
      }

      const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const query = {
        state: { $regex: `^${escapeRegex(state)}$`, $options: 'i' },
        district: { $regex: `^${escapeRegex(district)}$`, $options: 'i' }
      };
      if (pincode) query.pincode = String(pincode);

      const wells = await Well.find(query)
        .select('mentorId studentId mentorApprovalStatus createdAt')
        .populate('mentorId', 'name email phone profile institutionId pid institutionName isActive assignedStudents')
        .populate('studentId', 'name email')
        .lean();

      const mentorMap = new Map();

      wells.forEach((well) => {
        const mentor = well.mentorId;
        if (!mentor?._id) return;

        const id = String(mentor._id);
        if (!mentorMap.has(id)) {
          mentorMap.set(id, {
            _id: id,
            name: mentor.name || '',
            email: mentor.email || '',
            phone: mentor.phone || mentor.profile?.phone || '',
            institutionId: mentor.pid || mentor.institutionId || '',
            institutionName: mentor.institutionName || '',
            isActive: mentor.isActive !== false,
            assignedStudents: Array.isArray(mentor.assignedStudents) ? mentor.assignedStudents.length : 0,
            totalGig: 0,
            approvedGig: 0,
            pendingGig: 0,
            rejectedGig: 0,
            students: new Set()
          });
        }

        const item = mentorMap.get(id);
        item.totalGig += 1;
        if (well.studentId?._id) item.students.add(String(well.studentId._id));

        if (well.mentorApprovalStatus === 'approved') item.approvedGig += 1;
        else if (well.mentorApprovalStatus === 'rejected') item.rejectedGig += 1;
        else item.pendingGig += 1;
      });

      const mentors = Array.from(mentorMap.values()).map((mentor) => ({
        ...mentor,
        students: mentor.students.size
      })).sort((a, b) => a.name.localeCompare(b.name));

      return successResponse(
        res,
        {
          state: String(state).toUpperCase(),
          district: String(district).toUpperCase(),
          pincode: pincode || '',
          mentors,
          total: mentors.length
        },
        'Mentor details retrieved successfully'
      );
    } catch (error) {
      console.error('getFinalReportMentorDetails error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Download Excel template for bulk teacher upload
   * GET /api/admin/teachers/template
   */
  downloadTeachersTemplate(req, res) {
    try {
      // Build a workbook with header row + 3 example rows
      const wb = xlsx.utils.book_new();
      const data = [
        ['Name', 'Phone Number', 'Institute Name', 'Institute PID', 'City', 'State', 'Email'],
        ['Dr. Rajesh Kumar', '9876543210', 'Indian Institute of Technology Delhi', 'IIT-DELHI-001', 'Jaipur', 'RAJASTHAN', 'rajesh.kumar@iitd.ac.in'],
        ['Prof. Priya Sharma', '9123456789', 'National Institute of Technology Trichy', 'NIT-TRICHY-002', 'Ahmedabad', 'GUJARAT', 'priya.sharma@nitt.edu'],
        ['Dr. Amit Patel', '9988776655', 'Birla Institute of Technology Mesra', 'BIT-MESRA-003', 'Ranchi', 'JHARKHAND', 'amit.patel@bitmesra.ac.in'],
      ];
      const ws = xlsx.utils.aoa_to_sheet(data);

      // Column widths
      ws['!cols'] = [
        { wch: 25 }, // Name
        { wch: 15 }, // Phone Number
        { wch: 50 }, // Institute Name
        { wch: 20 }, // Institute PID
        { wch: 18 }, // City
        { wch: 18 }, // State
        { wch: 35 }, // Email
      ];

      xlsx.utils.book_append_sheet(wb, ws, 'Teachers');

      const instructions = [
        ['Instruction', 'Details'],
        ['Required columns', 'Name, Phone Number, Institute Name, Institute PID, Email'],
        ['Profile/location columns', 'City and State are saved in the mentor profile and used by reports.'],
        ['State format', 'Use consistent state names such as GUJARAT, RAJASTHAN, DELHI. Uploaded state values are trimmed and stored uppercase.'],
        ['Backward compatibility', 'Older files without City/State are accepted; blank values are saved as empty profile fields.']
      ];
      const instructionSheet = xlsx.utils.aoa_to_sheet(instructions);
      instructionSheet['!cols'] = [{ wch: 26 }, { wch: 100 }];
      xlsx.utils.book_append_sheet(wb, instructionSheet, 'Instructions');

      const buf = xlsx.write(wb, { bookType: 'xlsx', type: 'buffer' });

      res.setHeader('Content-Disposition', 'attachment; filename="teacher_upload_template.xlsx"');
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Length', buf.length);
      return res.status(200).send(buf);
    } catch (error) {
      console.error('Download template error:', error);
      return errorResponse(res, error.message, 500);
    }
  }
  /**
   * Get students with their wells grouped
   * GET /api/admin/students-with-wells
   */
  async getStudentsWithWells(req, res) {
    try {
      const { page = 1, limit = 20, search, status, state, studentId } = req.query;
      const studentObjectId = studentId && mongoose.Types.ObjectId.isValid(studentId)
        ? new mongoose.Types.ObjectId(studentId)
        : null;

      console.log(`📊 [STUDENTS WITH WELLS] Fetching grouped data - page: ${page}, limit: ${limit}, search: ${search}, status: ${status}, studentId: ${studentId || 'all'}`);

      // Build match query for wells
      const wellMatch = {};
      if (status && status !== 'all') {
        wellMatch.mentorApprovalStatus = status;
      }
      if (state && state !== 'all') {
        const stateMatch = buildMongoStateMatch('state', state);
        if (stateMatch) Object.assign(wellMatch, stateMatch);
      }

      console.log('📊 [STUDENTS WITH WELLS] Well match filter:', JSON.stringify(wellMatch));

      // Aggregate to get students with their wells
      const pipeline = [
        // Match active students
        {
          $match: {
            role: USER_ROLES.STUDENT,
            ...(studentObjectId ? { _id: studentObjectId } : { isActive: true }),
          },
        },
        // Lookup wells for each student
        {
          $lookup: {
            from: 'wells',
            let: { studentId: '$_id' },
            pipeline: [
              {
                $match: {
                  ...buildStudentIdLookupMatch('$$studentId'),
                  ...wellMatch,
                },
              },
              {
                $sort: { createdAt: -1 },
              },
              {
                $project: {
                  _id: 1,
                  wellName: 1,
                  wellType: 1,
                  address: 1,
                  district: 1,
                  state: 1,
                  latitude: 1,
                  longitude: 1,
                  geoLocation: 1,
                  depth: 1,
                  waterLevel: 1,
                  operationalStatus: 1,
                  mentorApprovalStatus: 1,
                  images: 1,
                  createdAt: 1,
                  approvalDate: 1,
                  rejectionDate: 1,
                  mentorId: 1,
                },
              },
            ],
            as: 'wells',
          },
        },
        // Only include students who have wells unless a specific student is requested
        ...(studentObjectId ? [] : [{
          $match: {
            'wells.0': { $exists: true },
          },
        }]),
        {
          $lookup: {
            from: 'users',
            let: { studentId: '$_id', directMentorId: '$mentorId' },
            pipeline: [
              {
                $match: {
                  role: USER_ROLES.MENTOR,
                  $expr: {
                    $or: [
                      { $eq: [{ $toString: '$_id' }, { $toString: '$$directMentorId' }] },
                      {
                        $in: [
                          { $toString: '$$studentId' },
                          {
                            $map: {
                              input: { $ifNull: ['$assignedStudents', []] },
                              as: 'assignedStudentId',
                              in: { $toString: '$$assignedStudentId' },
                            },
                          },
                        ],
                      },
                    ],
                  },
                },
              },
              {
                $addFields: {
                  directAssignmentPriority: {
                    $cond: [{ $eq: ['$_id', '$$directMentorId'] }, 0, 1],
                  },
                },
              },
              { $sort: { directAssignmentPriority: 1, createdAt: -1 } },
              { $limit: 1 },
              { $project: { _id: 1, name: 1, email: 1 } },
            ],
            as: 'mentorDetails',
          },
        },
        // Add well count
        {
          $addFields: {
            wellCount: { $size: '$wells' },
            latestWellDate: { $max: '$wells.createdAt' },
            mentorName: { $arrayElemAt: ['$mentorDetails.name', 0] },
            resolvedMentorId: { $arrayElemAt: ['$mentorDetails._id', 0] },
          },
        },
        // Sort by latest well date
        {
          $sort: { latestWellDate: -1 },
        },
      ];

      // Add search filter if provided
      if (search && search.trim()) {
        const searchRegex = new RegExp(search.trim(), 'i');
        pipeline.unshift({
          $match: {
            $or: [
              { name: searchRegex },
              { email: searchRegex },
              { institutionId: searchRegex },
              { institutionName: searchRegex },
            ],
          },
        });
      }

      // Get total count
      const countPipeline = [...pipeline, { $count: 'total' }];
      const countResult = await User.aggregate(countPipeline);
      const total = countResult[0]?.total || 0;

      // Add pagination
      const skip = (parseInt(page) - 1) * parseInt(limit);
      pipeline.push({ $skip: skip });
      pipeline.push({ $limit: parseInt(limit) });

      // Project final fields
      pipeline.push({
        $project: {
          _id: 1,
          name: 1,
          email: 1,
          institutionId: 1,
          institutionName: 1,
          mentorId: { $ifNull: ['$mentorId', '$resolvedMentorId'] },
          mentorName: 1,
          phone: {
            $ifNull: [
              '$aicteProfile.student_contact',
              { $ifNull: ['$profile.phone', '$phone'] },
            ],
          },
          student_contact: {
            $ifNull: [
              '$aicteProfile.student_contact',
              '$profile.phone',
            ],
          },
          profile: 1,
          aicteProfile: 1,
          city: {
            $ifNull: [
              '$city',
              '$aicteProfile.student_city',
              '$aicteProfile.institute_location',
            ],
          },
          state: { $ifNull: ['$state', '$aicteProfile.student_state'] },
          createdAt: 1,
          wellCount: 1,
          latestWellDate: 1,
          wells: 1,
        },
      });

      const studentsRaw = await User.aggregate(pipeline);
      const mentorIdCandidates = new Set();
      studentsRaw.forEach((student) => {
        if (student.mentorId) mentorIdCandidates.add(String(student.mentorId));
        if (student.resolvedMentorId) mentorIdCandidates.add(String(student.resolvedMentorId));
        (student.wells || []).forEach((well) => {
          if (well.mentorId) mentorIdCandidates.add(String(well.mentorId));
        });
      });
      const mentorMap = await resolveMentorsByIds([...mentorIdCandidates], { role: USER_ROLES.MENTOR });
      let pinwellByEmail = null;

      try {
        const pinwellPayload = await getPinwellStudents();
        pinwellByEmail = new Map(
          (pinwellPayload.students || []).map((row) => [
            String(row.student_email || '').trim().toLowerCase(),
            row,
          ])
        );
      } catch (pinwellError) {
        console.warn('[STUDENTS WITH WELLS] PinWell contact enrichment skipped:', pinwellError.message);
      }

      const students = studentsRaw.map((student) => {
        const pinwellStudent = pinwellByEmail?.get(String(student.email || '').trim().toLowerCase());
        const merged = pinwellStudent
          ? {
            ...student,
            aicteProfile: {
              ...(student.aicteProfile || {}),
              student_contact: student.aicteProfile?.student_contact || pinwellStudent.student_contact || '',
              student_city: student.aicteProfile?.student_city || pinwellStudent.student_city || '',
              student_state: student.aicteProfile?.student_state || pinwellStudent.student_state || '',
              institute_location: student.aicteProfile?.institute_location || pinwellStudent.institute_location || '',
            },
            city: student.city || pinwellStudent.student_city || pinwellStudent.institute_location || '',
            state: student.state || pinwellStudent.student_state || '',
          }
          : student;

        const phone = resolveStudentContact(merged);
        const mentorInfo = pickMentorForStudentRecord(merged, mentorMap);
        return {
          ...merged,
          phone,
          student_contact: phone,
          city: resolveStudentCity(merged),
          state: resolveStudentState(merged),
          mentorId: mentorInfo.mentorId || merged.mentorId || merged.resolvedMentorId || null,
          mentorName: mentorInfo.mentorName || merged.mentorName || '',
          mentorEmail: mentorInfo.mentorEmail || '',
        };
      });
      const stateOptions = getStandardStateOptions();

      console.log(`✅ [STUDENTS WITH WELLS] Found ${students.length} students with wells (Total in DB: ${total})`);
      console.log(`📊 [STUDENTS WITH WELLS] Response structure:`, JSON.stringify({
        studentsCount: students.length,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / parseInt(limit)),
        }
      }, null, 2));

      return successResponse(
        res,
        {
          students,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total,
            pages: Math.ceil(total / parseInt(limit)),
          },
          stateOptions,
        },
        'Students with wells retrieved successfully'
      );
    } catch (error) {
      console.error('❌ [STUDENTS WITH WELLS] Error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  /**
   * Data integrity diagnostics for duplicate mentor assignments and orphan well links.
   * GET /api/admin/data-integrity
   */
  async getDataIntegrityReport(req, res) {
    try {
      const report = await dataIntegrityService.getReport();
      return successResponse(res, report, 'Data integrity report retrieved successfully');
    } catch (error) {
      console.error('getDataIntegrityReport error:', error);
      return errorResponse(res, error.message, 500);
    }
  }

  applyAicteProfileToStudent(student, profile) {
    const updates = buildUserUpdatesFromProfile(profile);
    student.aicteProfile = {
      ...(student.aicteProfile?.toObject?.() || student.aicteProfile || {}),
      ...updates.aicteProfile,
    };

    if (updates.state) student.state = updates.state;
    if (updates.city) student.city = updates.city;
    if (updates.pinwellUid) student.pinwellUid = updates.pinwellUid;
    if (updates.profile?.phone) {
      student.profile = student.profile || {};
      student.profile.phone = updates.profile.phone;
    }

    return {
      student_contact: updates.aicteProfile.student_contact || student.aicteProfile?.student_contact || '',
      state_name: updates.aicteProfile.student_state || student.state || '',
      district_name: updates.aicteProfile.student_city || student.city || '',
    };
  }

  /**
   * Sync one student contact/state/district from AICTE student UID API.
   * POST /api/admin/students/:id/sync-aicte-profile
   */
  async syncStudentAicteProfile(req, res) {
    try {
      const { id } = req.params;
      const student = await User.findOne({ _id: id, role: USER_ROLES.STUDENT });
      if (!student) return errorResponse(res, 'Student not found', 404);

      const studentUid = resolveStudentUid(student);
      if (!studentUid) {
        return errorResponse(res, 'Student UID not found. Set pinwellUid or aicteProfile.student_uid first.', 400);
      }

      const profile = await fetchStudentByUid(studentUid);
      const syncedFields = this.applyAicteProfileToStudent(student, profile);
      await student.save();

      const updatedStudent = student.toObject();
      delete updatedStudent.password;

      return successResponse(res, {
        student: updatedStudent,
        studentUid,
        syncedFields,
        source: profile,
      }, 'Student profile synced from AICTE');
    } catch (error) {
      console.error('syncStudentAicteProfile error:', error);
      return errorResponse(res, error.message, 502);
    }
  }

  /**
   * Sync selected students from AICTE student UID API.
   * POST /api/admin/students/sync-aicte-profile-bulk
   */
  async syncStudentsAicteProfileBulk(req, res) {
    try {
      const studentIds = Array.isArray(req.body?.studentIds)
        ? [...new Set(req.body.studentIds.map((id) => String(id)).filter(Boolean))]
        : [];

      if (!studentIds.length) {
        return errorResponse(res, 'studentIds array is required', 400);
      }

      const students = await User.find({
        _id: { $in: studentIds },
        role: USER_ROLES.STUDENT,
      });

      const studentById = new Map(students.map((student) => [String(student._id), student]));
      const results = [];

      for (const studentId of studentIds) {
        const student = studentById.get(studentId);
        if (!student) {
          results.push({
            studentId,
            success: false,
            error: 'Student not found',
          });
          continue;
        }

        const studentUid = resolveStudentUid(student);
        if (!studentUid) {
          results.push({
            studentId,
            studentName: student.name,
            success: false,
            error: 'Student UID not found',
          });
          continue;
        }

        try {
          const profile = await fetchStudentByUid(studentUid);
          const syncedFields = this.applyAicteProfileToStudent(student, profile);
          await student.save();

          const updatedStudent = student.toObject();
          delete updatedStudent.password;

          results.push({
            studentId,
            studentName: student.name,
            studentUid,
            success: true,
            syncedFields,
            student: updatedStudent,
          });
        } catch (syncError) {
          results.push({
            studentId,
            studentName: student.name,
            studentUid,
            success: false,
            error: syncError.message,
          });
        }
      }

      const successful = results.filter((row) => row.success).length;
      const failed = results.length - successful;

      return successResponse(res, {
        total: results.length,
        successful,
        failed,
        results,
      }, `Synced ${successful} student(s). ${failed} failed.`);
    } catch (error) {
      console.error('syncStudentsAicteProfileBulk error:', error);
      return errorResponse(res, error.message, 502);
    }
  }

  /**
   * Active students grouped by total well submission count.
   * GET /api/admin/students/submission-progress
   */
  async getActiveStudentsSubmissionProgress(req, res) {
    try {
      const {
        submissionCount,
        search,
        page = 1,
        limit = 50,
      } = req.query;

      const pageNumber = Math.max(1, parseInt(page, 10) || 1);
      const pageSize = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
      const skip = (pageNumber - 1) * pageSize;

      const studentMatch = {
        role: USER_ROLES.STUDENT,
        isActive: { $ne: false },
      };

      if (search && String(search).trim()) {
        const searchRegex = new RegExp(String(search).trim(), 'i');
        studentMatch.$or = [
          { name: searchRegex },
          { email: searchRegex },
          { institutionId: searchRegex },
          { institutionName: searchRegex },
        ];
      }

      const pipeline = [
        { $match: studentMatch },
        {
          $lookup: {
            from: 'wells',
            let: { studentId: '$_id' },
            pipeline: [
              { $match: buildStudentIdLookupMatch('$$studentId') },
              { $project: { mentorApprovalStatus: 1 } },
            ],
            as: 'wells',
          },
        },
        {
          $lookup: {
            from: 'users',
            localField: 'mentorId',
            foreignField: '_id',
            as: 'mentorDetails',
          },
        },
        {
          $addFields: {
            totalWells: { $size: '$wells' },
            approvedWells: {
              $size: {
                $filter: {
                  input: '$wells',
                  as: 'well',
                  cond: { $eq: ['$$well.mentorApprovalStatus', APPROVAL_STATUS.APPROVED] },
                },
              },
            },
            pendingWells: {
              $size: {
                $filter: {
                  input: '$wells',
                  as: 'well',
                  cond: { $eq: ['$$well.mentorApprovalStatus', APPROVAL_STATUS.PENDING] },
                },
              },
            },
            rejectedWells: {
              $size: {
                $filter: {
                  input: '$wells',
                  as: 'well',
                  cond: { $eq: ['$$well.mentorApprovalStatus', APPROVAL_STATUS.REJECTED] },
                },
              },
            },
            mentorName: { $arrayElemAt: ['$mentorDetails.name', 0] },
            mentorEmail: { $arrayElemAt: ['$mentorDetails.email', 0] },
          },
        },
        {
          $project: {
            wells: 0,
            mentorDetails: 0,
          },
        },
      ];

      const parsedSubmissionCount = submissionCount === undefined || submissionCount === null || submissionCount === ''
        ? null
        : Number(submissionCount);

      const facetPipeline = [
        ...pipeline,
        {
          $facet: {
            summaryRows: [
              {
                $group: {
                  _id: '$totalWells',
                  count: { $sum: 1 },
                },
              },
            ],
            filteredCount: [
              ...(parsedSubmissionCount === null || Number.isNaN(parsedSubmissionCount)
                ? []
                : [{ $match: { totalWells: parsedSubmissionCount } }]),
              { $count: 'total' },
            ],
            students: [
              ...(parsedSubmissionCount === null || Number.isNaN(parsedSubmissionCount)
                ? []
                : [{ $match: { totalWells: parsedSubmissionCount } }]),
              { $sort: { totalWells: -1, name: 1 } },
              { $skip: skip },
              { $limit: pageSize },
              {
                $project: {
                  _id: 1,
                  name: 1,
                  email: 1,
                  institutionId: 1,
                  institutionName: 1,
                  mentorId: 1,
                  mentorName: 1,
                  mentorEmail: 1,
                  city: 1,
                  state: 1,
                  totalWells: 1,
                  approvedWells: 1,
                  pendingWells: 1,
                  rejectedWells: 1,
                  createdAt: 1,
                },
              },
            ],
          },
        },
      ];

      const [facetResult] = await User.aggregate(facetPipeline);
      const summaryRows = facetResult?.summaryRows || [];
      const bySubmissionCount = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      let totalActiveStudents = 0;

      summaryRows.forEach((row) => {
        const bucket = Math.min(BUSINESS_RULES.MAX_WELLS_PER_STUDENT, Math.max(0, Number(row._id) || 0));
        bySubmissionCount[bucket] = (bySubmissionCount[bucket] || 0) + (Number(row.count) || 0);
        totalActiveStudents += Number(row.count) || 0;
      });

      const filteredTotal = parsedSubmissionCount === null || Number.isNaN(parsedSubmissionCount)
        ? totalActiveStudents
        : (facetResult?.filteredCount?.[0]?.total || 0);

      return successResponse(res, {
        summary: {
          totalActiveStudents,
          maxWellsPerStudent: BUSINESS_RULES.MAX_WELLS_PER_STUDENT,
          bySubmissionCount,
        },
        students: facetResult?.students || [],
        pagination: {
          page: pageNumber,
          limit: pageSize,
          total: filteredTotal,
          pages: Math.max(1, Math.ceil(filteredTotal / pageSize)),
        },
        filters: {
          submissionCount: parsedSubmissionCount,
          search: search ? String(search).trim() : '',
        },
      }, 'Active student submission progress fetched');
    } catch (error) {
      console.error('getActiveStudentsSubmissionProgress error:', error);
      return errorResponse(res, error.message, 500);
    }
  }
}

module.exports = new AdminController();
