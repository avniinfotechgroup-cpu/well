/**
 * Email Service
 * Handles all email sending operations using Nodemailer
 */

const nodemailer = require('nodemailer');
const { logger } = require('../utils/logger');

class EmailService {
  constructor() {
    this.transporter = null;
    this.initializeTransporter();
  }

  getWebAppBaseUrl() {
    const raw = process.env.WEB_APP_URL || 'https://internship.aicte-india.org/well-management/web';
    const trimmed = String(raw).trim().replace(/\/+$/, '');
    // Normalize common misconfiguration where WEB_APP_URL is set to a specific auth page.
    return trimmed.replace(/\/(login|mentor-login|admin-login|forgot-password|reset-password)$/i, '');
  }

  getPasswordResetBaseUrl() {
    const override = process.env.PASSWORD_RESET_WEB_URL;
    if (override && String(override).trim()) {
      return String(override)
        .trim()
        .replace(/\/+$/, '')
        .replace(/\/(login|mentor-login|admin-login|forgot-password|reset-password)$/i, '');
    }
    return this.getWebAppBaseUrl();
  }

  buildPasswordResetUrl(resetToken, role) {
    const roleQuery = role ? `&role=${encodeURIComponent(role)}` : '';
    return `${this.getPasswordResetBaseUrl()}/reset-password?token=${resetToken}${roleQuery}`;
  }

  buildWebUrl(pathname) {
    const base = this.getWebAppBaseUrl();
    const path = String(pathname || '').startsWith('/') ? pathname : `/${pathname}`;
    return `${base}${path}`;
  }

  /**
   * Initialize email transporter
   */
  initializeTransporter() {
    try {
      // Check if email is configured
      if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
        logger.warn('Email service not configured - emails will be logged only');
        this.transporter = null;
        return;
      }

      // Create transporter
      this.transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT) || 587,
        secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
        connectionTimeout: parseInt(process.env.SMTP_CONNECTION_TIMEOUT_MS || '10000', 10),
        greetingTimeout: parseInt(process.env.SMTP_GREETING_TIMEOUT_MS || '10000', 10),
        socketTimeout: parseInt(process.env.SMTP_SOCKET_TIMEOUT_MS || '15000', 10),
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASSWORD
        },
        tls: {
          rejectUnauthorized: process.env.NODE_ENV === 'production'
        }
      });

      logger.info('Email service initialized successfully', {
        host: process.env.SMTP_HOST,
        port: process.env.SMTP_PORT,
        user: process.env.SMTP_USER
      });

    } catch (error) {
      logger.error('Failed to initialize email service', { error: error.message });
      this.transporter = null;
    }
  }

  /**
   * Send email
   * @param {Object} options - Email options
   * @returns {Promise<Object>} Send result
   */
  async sendEmail(options) {
    try {
      const { to, subject, text, html, from } = options;

      // Validate required fields
      if (!to || !subject || (!text && !html)) {
        throw new Error('Missing required email fields (to, subject, text/html)');
      }

      // If transporter not configured, log and return success
      if (!this.transporter) {
        logger.info('Email not sent (service not configured)', {
          to,
          subject,
          textPreview: text ? text.substring(0, 100) : 'N/A'
        });
        return {
          success: true,
          messageId: 'local-dev-' + Date.now(),
          message: 'Email logged (SMTP not configured)'
        };
      }

      // Prepare email options
      const mailOptions = {
        from: from || process.env.SMTP_FROM || `"The Pin Well" <${process.env.SMTP_USER}>`,
        to,
        subject,
        text,
        html: html || text
      };

      // Send email
      const info = await this.transporter.sendMail(mailOptions);

      logger.info('Email sent successfully', {
        to,
        subject,
        messageId: info.messageId,
        response: info.response
      });

      return {
        success: true,
        messageId: info.messageId,
        message: 'Email sent successfully'
      };

    } catch (error) {
      logger.error('Failed to send email', {
        to: options.to,
        subject: options.subject,
        error: error.message
      });

      throw new Error(`Email sending failed: ${error.message}`);
    }
  }

  /**
   * Send teacher credentials email
   * @param {Object} teacherData - Teacher data
   * @returns {Promise<Object>} Send result
   */
  async sendTeacherCredentials(teacherData) {
    const { name, email, password, institutionId } = teacherData;

    const loginUrl = this.getWebAppBaseUrl();

    const subject = 'Welcome to MoHUA Well Documentation System - Your Account Credentials';

    const text = `
Dear ${name},

Welcome to the MoHUA Well Documentation Internship System!

Your teacher account has been successfully created. Below are your login credentials:

Email: ${email}
Temporary Password: ${password}
Institution ID: ${institutionId}

Login URL: ${loginUrl}/login

IMPORTANT SECURITY NOTICE:
- Please change your password immediately after your first login
- Do not share your credentials with anyone
- Your password is confidential and should be kept secure

Getting Started:
1. Visit the login page using the URL above
2. Enter your email and temporary password
3. Change your password when prompted
4. You can then view your assigned students and manage their well submissions

For any issues or questions, please contact the system administrator.

Best regards,
MoHUA Well Documentation Team
Ministry of Housing and Urban Affairs
Government of India
    `.trim();

    const html = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: #0066cc; color: white; padding: 20px; text-align: center; }
    .content { padding: 20px; background: #f9f9f9; }
    .credentials { background: white; padding: 15px; margin: 20px 0; border-left: 4px solid #0066cc; }
    .button { display: inline-block; padding: 12px 30px; background: #0066cc; color: white; text-decoration: none; border-radius: 5px; margin: 20px 0; }
    .warning { background: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 20px 0; }
    .footer { text-align: center; padding: 20px; font-size: 12px; color: #666; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Welcome to The Pin Well System</h1>
    </div>
    <div class="content">
      <h2>Dear ${name},</h2>
      <p>Your teacher account has been successfully created for the MoHUA Well Documentation Internship System.</p>
      
      <div class="credentials">
        <h3>Your Login Credentials:</h3>
        <p><strong>Email:</strong> ${email}</p>
        <p><strong>Temporary Password:</strong> <code style="background: #f0f0f0; padding: 5px 10px; font-size: 14px;">${password}</code></p>
        <p><strong>Institution ID:</strong> ${institutionId}</p>
      </div>

      <div style="text-align: center;">
        <a href="${loginUrl}/login" class="button">Login Now</a>
      </div>

      <div class="warning">
        <h4>⚠️ IMPORTANT SECURITY NOTICE</h4>
        <ul>
          <li>Please change your password immediately after your first login</li>
          <li>Do not share your credentials with anyone</li>
          <li>Your password is confidential and should be kept secure</li>
        </ul>
      </div>

      <h3>Getting Started:</h3>
      <ol>
        <li>Click the "Login Now" button above or visit: <a href="${loginUrl}/login">${loginUrl}/login</a></li>
        <li>Enter your email and temporary password</li>
        <li>Change your password when prompted</li>
        <li>View your assigned students and manage their well submissions</li>
      </ol>

      <p>For any issues or questions, please contact the system administrator.</p>
    </div>
    <div class="footer">
      <p><strong>MoHUA Well Documentation Team</strong></p>
      <p>Ministry of Housing and Urban Affairs, Government of India</p>
    </div>
  </div>
</body>
</html>
    `.trim();

    return this.sendEmail({
      to: email,
      subject,
      text,
      html
    });
  }

  /**
   * Send student invitation credentials email
   * @param {Object} studentData - Student data
   * @returns {Promise<Object>} Send result
   */
  async sendStudentCredentials(studentData) {
    const { name, email, password, institutionId } = studentData;
    const loginUrl = `${this.getWebAppBaseUrl()}/login`;
    const subject = 'Welcome to The Pin Well - Your Student Login Credentials';

    const text = `
Dear ${name},

You have been invited to The Pin Well / MoHUA Well Documentation System.

Your student account has been created. Please use the credentials below to log in:

Email: ${email}
Temporary Password: ${password}
Institution ID: ${institutionId || 'N/A'}

Login URL: ${loginUrl}

IMPORTANT:
- Please log in using this temporary password
- You will be required to change your password immediately
- Do not share this temporary password with anyone

Best regards,
MoHUA Well Documentation Team
    `.trim();

    const html = `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937;">
  <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background: #047857; color: #fff; padding: 18px; border-radius: 8px 8px 0 0;">
      <h2 style="margin: 0; font-size: 20px;">Welcome to The Pin Well</h2>
    </div>
    <div style="border: 1px solid #E5E7EB; border-top: 0; border-radius: 0 0 8px 8px; padding: 20px; background: #F9FAFB;">
      <p>Dear ${name},</p>
      <p>Your student account has been created for the MoHUA Well Documentation System.</p>
      <div style="background: #fff; border: 1px solid #BBF7D0; border-left: 4px solid #059669; border-radius: 6px; padding: 14px; margin: 16px 0;">
        <p style="margin: 0 0 8px;"><strong>Email:</strong> ${email}</p>
        <p style="margin: 0 0 8px;"><strong>Temporary Password:</strong> <code style="background: #ECFDF5; padding: 3px 8px; border-radius: 4px;">${password}</code></p>
        <p style="margin: 0;"><strong>Institution ID:</strong> ${institutionId || 'N/A'}</p>
      </div>
      <p style="text-align: center; margin: 24px 0;">
        <a href="${loginUrl}" style="display: inline-block; background: #047857; color: #fff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-weight: 600;">
          Open Student Login
        </a>
      </p>
      <ul>
        <li>Please change your password immediately after first login</li>
        <li>Do not share your credentials with anyone</li>
      </ul>
      <p style="margin-bottom: 0;">MoHUA Well Documentation Team</p>
    </div>
  </div>
</body>
</html>
    `.trim();

    return this.sendEmail({
      to: email,
      subject,
      text,
      html
    });
  }

  /**
   * Send admin-triggered mentor password reset email
   * @param {Object} mentorData - Mentor credential data
   * @returns {Promise<Object>} Send result
   */
  async sendMentorPasswordResetByAdmin(mentorData) {
    const { name, email, password, institutionId } = mentorData;

    const webBaseUrl = process.env.WEB_APP_URL || 'https://internship.aicte-india.org/well-management/web';
    const loginUrl = `${webBaseUrl}/mentor-login`;

    const subject = 'Your Mentor Password Has Been Reset - The Pin Well';

    const text = `
Dear ${name},

Your mentor account password has been reset by an administrator.

New Temporary Password: ${password}
Institution ID: ${institutionId || 'N/A'}

Login URL: ${loginUrl}

IMPORTANT:
- Please log in using this temporary password
- You will be required to change your password immediately
- Do not share this temporary password with anyone

If you did not expect this reset, please contact the system administrator.

Best regards,
MoHUA Well Documentation Team
    `.trim();

    const html = `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937;">
  <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background: #1D4ED8; color: #fff; padding: 18px; border-radius: 8px 8px 0 0;">
      <h2 style="margin: 0; font-size: 20px;">Password Reset Notification</h2>
    </div>
    <div style="border: 1px solid #E5E7EB; border-top: 0; border-radius: 0 0 8px 8px; padding: 20px; background: #F9FAFB;">
      <p>Dear ${name},</p>
      <p>Your mentor account password has been reset by an administrator.</p>

      <div style="background: #fff; border: 1px solid #DBEAFE; border-left: 4px solid #2563EB; border-radius: 6px; padding: 14px; margin: 16px 0;">
        <p style="margin: 0 0 8px;"><strong>Temporary Password:</strong> <code style="background: #EEF2FF; padding: 3px 8px; border-radius: 4px;">${password}</code></p>
        <p style="margin: 0;"><strong>Institution ID:</strong> ${institutionId || 'N/A'}</p>
      </div>

      <p style="text-align: center; margin: 24px 0;">
        <a href="${loginUrl}" style="display: inline-block; background: #1D4ED8; color: #fff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-weight: 600;">
          Open Mentor Login
        </a>
      </p>

      <p style="margin: 0;"><strong>Important:</strong></p>
      <ul style="margin-top: 8px;">
        <li>Please log in using this temporary password</li>
        <li>You will be required to change your password immediately</li>
        <li>Do not share this temporary password with anyone</li>
      </ul>

      <p style="margin-top: 16px;">If you did not expect this reset, please contact the system administrator.</p>
      <p style="margin-bottom: 0;">MoHUA Well Documentation Team</p>
    </div>
  </div>
</body>
</html>
    `.trim();

    return this.sendEmail({
      to: email,
      subject,
      text,
      html
    });
  }

  /**
   * Send password reset email
   * @param {Object} data - Reset data
   * @returns {Promise<Object>} Send result
   */
  async sendPasswordResetEmail(data) {
    const { email, name, resetToken, role } = data;
    const resetUrl = this.buildPasswordResetUrl(resetToken, role);

    const subject = 'Password Reset Request - The Pin Well System';

    const text = `
Dear ${name},

We received a request to reset your password for the MoHUA Well Documentation System.

Click the link below to reset your password (link expires in 1 hour):
${resetUrl}

If you did not initiate this request, no action is required and your account remains secure.

Best regards,
MoHUA Well Documentation Team
    `.trim();

    const html = `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; line-height: 1.6;">
  <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
    <h2>Password Reset Request</h2>
    <p>Dear ${name},</p>
    <p>We received a request to reset your password for the MoHUA Well Documentation System.</p>
    <p style="text-align: center; margin: 30px 0;">
      <a href="${resetUrl}" style="display: inline-block; padding: 12px 30px; background: #0066cc; color: white; text-decoration: none; border-radius: 5px;">
        Reset Password
      </a>
    </p>
    <p><small>Link expires in 1 hour</small></p>
    <p>If you did not initiate this request, no action is required and your account remains secure.</p>
    <hr style="margin: 30px 0; border: none; border-top: 1px solid #ddd;">
    <p style="font-size: 12px; color: #666; text-align: center;">MoHUA Well Documentation Team</p>
  </div>
</body>
</html>
    `.trim();

    return this.sendEmail({
      to: email,
      subject,
      text,
      html
    });
  }

  /**
   * Send well approval notification
   * @param {Object} data - Notification data
   * @returns {Promise<Object>} Send result
   */
  async sendWellApprovalEmail(data) {
    const { email, name, wellId, status, comments } = data;

    const subject = `Well Submission ${status === 'approved' ? 'Approved' : 'Rejected'} - The Pin Well`;

    const statusColor = status === 'approved' ? '#28a745' : '#dc3545';
    const statusText = status === 'approved' ? 'APPROVED ✓' : 'REJECTED ✗';

    const text = `
Dear ${name},

Your well submission (ID: ${wellId}) has been ${status}.

${comments ? `Mentor Comments: ${comments}` : ''}

Login to view details: ${process.env.WEB_APP_URL || 'https://internship.aicte-india.org/well-management/web'}/dashboard

Best regards,
MoHUA Well Documentation Team
    `.trim();

    const html = `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif;">
  <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background: ${statusColor}; color: white; padding: 20px; text-align: center; border-radius: 5px;">
      <h2 style="margin: 0;">${statusText}</h2>
    </div>
    <div style="padding: 20px; background: #f9f9f9; margin-top: 20px;">
      <p>Dear ${name},</p>
      <p>Your well submission (ID: <strong>${wellId}</strong>) has been <strong>${status}</strong>.</p>
      ${comments ? `<p><strong>Mentor Comments:</strong></p><p style="background: white; padding: 15px; border-left: 4px solid ${statusColor};">${comments}</p>` : ''}
      <p style="text-align: center; margin-top: 30px;">
        <a href="${process.env.WEB_APP_URL || 'https://internship.aicte-india.org/well-management/web'}/dashboard" style="display: inline-block; padding: 12px 30px; background: #0066cc; color: white; text-decoration: none; border-radius: 5px;">
          View Dashboard
        </a>
      </p>
    </div>
  </div>
</body>
</html>
    `.trim();

    return this.sendEmail({
      to: email,
      subject,
      text,
      html
    });
  }

  /**
   * Send mentor/teacher deactivation notification email
   * @param {Object} data - { name, email, reason }
   * @returns {Promise<Object>} Send result
   */
  async sendMentorDeactivationEmail(data) {
    const { name, email, reason } = data;
    const loginUrl = this.getWebAppBaseUrl();

    const subject = 'Account Deactivated – MoHUA Well Documentation System';

    const text = `
Dear ${name},

We are writing to inform you that your mentor account on the MoHUA Well Documentation System has been deactivated.

${reason ? `Reason: ${reason}` : ''}

If you believe this was done in error, please contact your institution administrator or reach out to system support.

Login URL (for reference): ${loginUrl}/mentor-login

Best regards,
MoHUA Well Documentation Team
Ministry of Housing and Urban Affairs
Government of India
    `.trim();

    const html = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: #DC2626; color: white; padding: 20px; text-align: center; border-radius: 5px 5px 0 0; }
    .content { padding: 20px; background: #f9f9f9; border: 1px solid #e5e7eb; border-top: none; }
    .notice { background: #FEF2F2; border-left: 4px solid #DC2626; padding: 15px; margin: 20px 0; border-radius: 0 5px 5px 0; }
    .footer { text-align: center; padding: 20px; font-size: 12px; color: #666; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1 style="margin:0;">Account Deactivated</h1>
    </div>
    <div class="content">
      <p>Dear <strong>${name}</strong>,</p>
      <p>Your mentor account on the <strong>MoHUA Well Documentation System</strong> has been deactivated.</p>
      ${reason ? `<div class="notice"><strong>Reason:</strong> ${reason}</div>` : ''}
      <p>If you believe this was done in error, please contact your institution administrator or system support.</p>
    </div>
    <div class="footer">
      <p><strong>MoHUA Well Documentation Team</strong></p>
      <p>Ministry of Housing and Urban Affairs, Government of India</p>
    </div>
  </div>
</body>
</html>
    `.trim();

    return this.sendEmail({ to: email, subject, text, html });
  }

  /**
   * Send mentor/teacher activation notification email
   * @param {Object} data - { name, email }
   * @returns {Promise<Object>} Send result
   */
  async sendMentorActivationEmail(data) {
    const { name, email } = data;
    const loginUrl = this.getWebAppBaseUrl();

    const subject = 'Account Reactivated - MoHUA Well Documentation System';

    const text = `
Dear ${name},

Your mentor account on the MoHUA Well Documentation System has been reactivated.

You can now sign in again using your registered email and password.

Login URL: ${loginUrl}/mentor-login

Best regards,
MoHUA Well Documentation Team
Ministry of Housing and Urban Affairs
Government of India
    `.trim();

    const html = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: #059669; color: white; padding: 20px; text-align: center; border-radius: 5px 5px 0 0; }
    .content { padding: 20px; background: #f9f9f9; border: 1px solid #e5e7eb; border-top: none; }
    .cta { margin-top: 20px; }
    .cta a { display: inline-block; padding: 10px 22px; background: #059669; color: #fff; text-decoration: none; border-radius: 5px; }
    .footer { text-align: center; padding: 20px; font-size: 12px; color: #666; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1 style="margin:0;">Account Reactivated</h1>
    </div>
    <div class="content">
      <p>Dear <strong>${name}</strong>,</p>
      <p>Your mentor account on the <strong>MoHUA Well Documentation System</strong> has been reactivated.</p>
      <p>You can now sign in again with your existing credentials.</p>
      <p class="cta"><a href="${loginUrl}/mentor-login">Open Mentor Login</a></p>
    </div>
    <div class="footer">
      <p><strong>MoHUA Well Documentation Team</strong></p>
      <p>Ministry of Housing and Urban Affairs, Government of India</p>
    </div>
  </div>
</body>
</html>
    `.trim();

    return this.sendEmail({ to: email, subject, text, html });
  }

  /**
   * Send mentor/teacher deletion notification email
   * @param {Object} data - { name, email, reason }
   * @returns {Promise<Object>} Send result
   */
  async sendMentorDeletionEmail(data) {
    const { name, email, reason } = data;

    const subject = 'Account Deleted - MoHUA Well Documentation System';

    const text = `
Dear ${name},

This is to inform you that your mentor account on the MoHUA Well Documentation System has been deleted by an administrator.

${reason ? `Reason: ${reason}` : ''}

If you believe this action is incorrect, please contact your institution administrator.

Best regards,
MoHUA Well Documentation Team
Ministry of Housing and Urban Affairs
Government of India
    `.trim();

    const html = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: #B91C1C; color: white; padding: 20px; text-align: center; border-radius: 5px 5px 0 0; }
    .content { padding: 20px; background: #f9f9f9; border: 1px solid #e5e7eb; border-top: none; }
    .notice { background: #FEF2F2; border-left: 4px solid #B91C1C; padding: 15px; margin: 20px 0; border-radius: 0 5px 5px 0; }
    .footer { text-align: center; padding: 20px; font-size: 12px; color: #666; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1 style="margin:0;">Account Deleted</h1>
    </div>
    <div class="content">
      <p>Dear <strong>${name}</strong>,</p>
      <p>Your mentor account on the <strong>MoHUA Well Documentation System</strong> has been deleted by an administrator.</p>
      ${reason ? `<div class="notice"><strong>Reason:</strong> ${reason}</div>` : ''}
      <p>If you believe this action is incorrect, please contact your institution administrator.</p>
    </div>
    <div class="footer">
      <p><strong>MoHUA Well Documentation Team</strong></p>
      <p>Ministry of Housing and Urban Affairs, Government of India</p>
    </div>
  </div>
</body>
</html>
    `.trim();

    return this.sendEmail({ to: email, subject, text, html });
  }

  /**
   * Test email configuration
   * @returns {Promise<Boolean>} Test result
   */
  async testConnection() {
    try {
      if (!this.transporter) {
        logger.warn('Email service not configured for testing');
        return false;
      }

      await this.transporter.verify();
      logger.info('Email configuration is valid');
      return true;
    } catch (error) {
      logger.error('Email configuration test failed', { error: error.message });
      return false;
    }
  }
}

// Singleton instance
const emailService = new EmailService();

module.exports = emailService;
