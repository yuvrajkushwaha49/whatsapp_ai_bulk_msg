import axios from 'axios';
import logger from '../utils/logger.js';

export async function sendPlatformEmail({ to, subject, text, html, config = null }) {
  let cfg = config;
  if (!cfg) {
    try {
      const adminService = await import('../modules/admin/admin.service.js');
      cfg = await adminService.getRawEmailConfig();
    } catch (_) {
      cfg = {};
    }
  }

  const provider = cfg.provider || 'Brevo';
  const apiKey = (cfg.apiKey || process.env.BREVO_API_KEY || '').trim();
  const fromEmail = (cfg.fromEmail || process.env.SMTP_FROM_EMAIL || 'noreply@aiveexa.com').trim();
  const fromName = (cfg.fromName || process.env.SMTP_FROM_NAME || 'Aiwavo').trim();
  const smtpHost = (cfg.smtpHost || process.env.SMTP_HOST || (provider === 'Brevo' ? 'smtp-relay.brevo.com' : '')).trim();
  const smtpPort = parseInt(cfg.smtpPort || process.env.SMTP_PORT || '587', 10);
  const smtpUser = (cfg.smtpUsername || process.env.SMTP_USER || '').trim();
  const smtpPass = (cfg.smtpPassword || process.env.SMTP_PASS || '').trim();

  // 1. Brevo API Key (Recommended)
  if (provider === 'Brevo' && apiKey) {
    try {
      const resp = await axios.post(
        'https://api.brevo.com/v3/smtp/email',
        {
          sender: { name: fromName, email: fromEmail },
          to: [{ email: to }],
          subject,
          htmlContent: html || `<p>${text || ''}</p>`,
          textContent: text || ''
        },
        {
          headers: {
            'api-key': apiKey,
            'Content-Type': 'application/json',
            Accept: 'application/json'
          },
          timeout: 12000
        }
      );
      logger.info(`[EMAIL SERVICE] Sent email via Brevo API to ${to}: ${resp.data?.messageId || 'ok'}`);
      return {
        success: true,
        isDelivered: true,
        provider: 'Brevo API',
        messageId: resp.data?.messageId || null
      };
    } catch (err) {
      const apiErrMsg = err.response?.data?.message || err.message || 'Brevo API request failed';
      logger.error(`[EMAIL SERVICE] Brevo API failed: ${apiErrMsg}`);
      return {
        success: false,
        isDelivered: false,
        provider: 'Brevo API',
        error: apiErrMsg
      };
    }
  }

  // 2. Nodemailer SMTP (Brevo SMTP or Custom SMTP)
  if (smtpHost && smtpUser && smtpPass) {
    try {
      const nodemailerModule = await import('nodemailer');
      const nodemailer = nodemailerModule.default || nodemailerModule;
      const secure = process.env.SMTP_SECURE === 'true' || smtpPort === 465;

      const mailTransporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure,
        auth: { user: smtpUser, pass: smtpPass },
        tls: { rejectUnauthorized: false }
      });

      const fromHeader = fromName ? `"${fromName}" <${fromEmail}>` : fromEmail;
      const info = await mailTransporter.sendMail({
        from: fromHeader,
        to,
        subject,
        text,
        html
      });
      logger.info(`[EMAIL SERVICE] Sent email via SMTP (${smtpHost}) to ${to}: ${info.messageId}`);
      return {
        success: true,
        isDelivered: true,
        provider: `${provider} SMTP`,
        messageId: info.messageId
      };
    } catch (err) {
      logger.error(`[EMAIL SERVICE] SMTP failed: ${err.message}`);
      return {
        success: false,
        isDelivered: false,
        provider: `${provider} SMTP`,
        error: err.message
      };
    }
  }

  return {
    success: false,
    isDelivered: false,
    unconfigured: true,
    error: 'No Email API Key or SMTP credentials configured.'
  };
}

/**
 * Send Password Reset OTP Email
 */
export async function sendPasswordResetOtpEmail({ to, name = 'Valued User', otp, expiresInMinutes = 10 }) {
  const from = process.env.SMTP_FROM || '"CampaignFlow Security" <no-reply@campaignflow.io>';
  const subject = `Your Password Reset Code: ${otp} - CampaignFlow`;

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Password Reset OTP</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 0; color: #1e293b; }
        .wrapper { max-width: 580px; margin: 30px auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }
        .header { background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); padding: 28px 32px; text-align: center; color: #ffffff; }
        .header h1 { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.5px; }
        .header p { margin: 6px 0 0 0; font-size: 13px; color: #94a3b8; }
        .content { padding: 32px; }
        .greeting { font-size: 16px; font-weight: 600; margin-bottom: 12px; color: #0f172a; }
        .text { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 24px; }
        .otp-box { background: #f0fdf4; border: 2px dashed #22c55e; border-radius: 10px; padding: 20px; text-align: center; margin: 24px 0; }
        .otp-label { font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; color: #166534; margin-bottom: 8px; }
        .otp-code { font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #15803d; font-family: 'Courier New', Courier, monospace; margin: 0; }
        .timer-badge { display: inline-block; background: #fee2e2; color: #991b1b; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 600; margin-top: 12px; }
        .security-notice { background: #f8fafc; border-left: 4px solid #3b82f6; padding: 12px 16px; border-radius: 0 6px 6px 0; font-size: 13px; color: #64748b; line-height: 1.5; margin-top: 24px; }
        .footer { padding: 24px 32px; background: #f8fafc; border-top: 1px solid #f1f5f9; text-align: center; font-size: 12px; color: #94a3b8; }
      </style>
    </head>
    <body>
      <div class="wrapper">
        <div class="header">
          <h1>CampaignFlow</h1>
          <p>WhatsApp Marketing Automation Platform</p>
        </div>
        <div class="content">
          <div class="greeting">Hello ${name},</div>
          <p class="text">
            We received a request to reset your password for your <strong>CampaignFlow</strong> account (${to}). Please use the One-Time Password (OTP) below to verify your identity:
          </p>
          <div class="otp-box">
            <div class="otp-label">Verification OTP Code</div>
            <div class="otp-code">${otp}</div>
            <div class="timer-badge">Valid for ${expiresInMinutes} minutes</div>
          </div>
          <div class="security-notice">
            <strong>Security Notice:</strong> Never share this OTP with anyone, including CampaignFlow support staff. If you did not initiate this password reset request, you can safely ignore this email.
          </div>
        </div>
        <div class="footer">
          &copy; ${new Date().getFullYear()} CampaignFlow SaaS. All rights reserved.<br>
          This is an automated security transmission.
        </div>
      </div>
    </body>
    </html>
  `;

  const text = `Hello ${name},\n\nYour CampaignFlow password reset verification code is: ${otp}\n\nThis OTP is valid for ${expiresInMinutes} minutes.\nIf you did not request this, please ignore this email.\n\nCampaignFlow Security Team`;

  const result = await sendPlatformEmail({ to, subject, text, html });

  if (result.success) {
    return { success: true, messageId: result.messageId, isDelivered: true };
  }

  // Development / Local / Fallback Mode
  logOtpToConsole(to, otp, expiresInMinutes);
  return { success: true, isDelivered: false, simulated: true, error: result.error };
}

function logOtpToConsole(to, otp, expiresInMinutes) {
  console.log('\n======================================================');
  console.log(' [EMAIL SERVICE - MOCK/DEV OUTPUT]');
  console.log(` Target Email : ${to}`);
  console.log(` Verification OTP : ${otp}`);
  console.log(` Expiry : ${expiresInMinutes} minutes`);
  console.log('======================================================\n');
}

export default {
  sendPlatformEmail,
  sendPasswordResetOtpEmail
};
