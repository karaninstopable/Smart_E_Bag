import nodemailer from 'nodemailer';
import logger from './logger.js'; // Ensure this path matches your logger utility location

/**
 * Sends an email using the configured SMTP transporter
 * @param {Object} options - Email parameters containing { to, subject, html }
 */
/**
 * Sends a real email using SMTP or Ethereal test account.
 * @param {Object} options - Email parameters { to, subject, html }
 * @returns {Promise<Object>} Delivery info and live preview URL
 */
export default async function sendEmail({ to, subject, html }) {
  try {
    let transporter;
    
    if (process.env.SMTP_USER && process.env.SMTP_PASS) {
      transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: Number(process.env.SMTP_PORT) || 587,
        secure: false,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });
    } else {
      // Create real Ethereal SMTP test account on the fly
      const testAccount = await nodemailer.createTestAccount();
      transporter = nodemailer.createTransport({
        host: 'smtp.ethereal.email',
        port: 587,
        secure: false,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });
      logger.info(`[ETHEREAL SMTP CREATED] User: ${testAccount.user}`);
    }

    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM || '"Smart E-Bag Security" <auth@smartebag.com>',
      to,
      subject,
      html,
    });

    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      logger.info(`[LIVE EMAIL DELIVERED] Preview URL: ${previewUrl}`);
    } else {
      logger.info(`[SMTP SUCCESS] Message ID: ${info.messageId}`);
    }

    return { messageId: info.messageId, previewUrl };
  } catch (error) {
    logger.error(`Error sending email to ${to}: ${error.message}`);
    throw error;
  }
}


/**
 * Generates an HTML template for OTP verification emails
 * @param {string} name - The recipient's name
 * @param {string} otp - The One-Time Password to be displayed
 * @returns {string} The formatted HTML email template
 */
export function generateOTPEmailTemplate(name, otp) {
  return `
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 25px; border: 1px solid #eaeaea; border-radius: 8px; background-color: #ffffff;">
      <h2 style="color: #2c3e50; text-align: center; border-bottom: 2px solid #3498db; padding-bottom: 10px;">Verify Your Identity</h2>
      <p style="color: #34495e; font-size: 16px; line-height: 1.5;">Hello <strong>${name}</strong>,</p>
      <p style="color: #34495e; font-size: 16px; line-height: 1.5;">You recently requested to verify your account or perform a sensitive action. Please use the One-Time Password (OTP) below to proceed. This code is valid for a limited time.</p>
      
      <div style="background-color: #f8f9fa; border-radius: 6px; padding: 20px; text-align: center; margin: 25px 0; border: 1px dashed #ced4da;">
        <span style="font-size: 32px; font-weight: 700; letter-spacing: 6px; color: #e74c3c; font-family: monospace;">${otp}</span>
      </div>
      
      <p style="color: #7f8c8d; font-size: 14px; line-height: 1.5;">If you did not request this OTP, please ignore this email or contact support if you have concerns.</p>
      
      <div style="margin-top: 40px; padding-top: 15px; border-top: 1px solid #eaeaea; text-align: center;">
        <p style="color: #95a5a6; font-size: 13px; margin: 0;">Thank you,<br/><strong>The Smart E-Bag Team</strong></p>
      </div>
    </div>
  `;
}
