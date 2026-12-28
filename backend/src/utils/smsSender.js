import logger from './logger.js';
import dotenv from 'dotenv';

// Ensure .env variables are loaded dynamically
dotenv.config();

/**
 * Sends SMS / ODP via Fast2SMS, Textbelt Free SMS, CallMeBot WhatsApp, or Twilio
 * @param {string} phone - Target Indian 10-digit mobile number
 * @param {string} otp - 6-digit OTP
 */
export default async function sendSMS({ phone, otp }) {
  dotenv.config();

  const dispatchResults = [];
  const cleanPhone = phone.replace(/[^0-9]/g, '').slice(-10);
  const apiKey = process.env.FAST2SMS_API_KEY;

  // 1. 2Factor.in API (Dedicated Indian OTP API with free trial)
  const twoFactorKey = process.env.TWOFACTOR_API_KEY;
  if (twoFactorKey) {
    try {
      logger.info(`[2FACTOR INITIATING] Dispatching OTP to +91${cleanPhone}`);
      const twoFactorUrl = `https://2factor.in/v1/${encodeURIComponent(twoFactorKey)}/SMS/+91${cleanPhone}/${otp}/OTP1`;
      const res = await fetch(twoFactorUrl);
      const tfData = await res.json();
      console.log(`📱 [2FACTOR API RESPONSE] Target: +91${cleanPhone} | Response: ${JSON.stringify(tfData)}`);
      dispatchResults.push({ gateway: '2Factor', success: tfData?.Status === 'Success', data: tfData });
      if (tfData?.Status === 'Success') return { success: true, gateway: '2Factor', data: tfData };
    } catch (err) {
      logger.error(`[2FACTOR ERROR] ${err.message}`);
    }
  }

  // 2. Fast2SMS API Integration (India SMS Gateway)
  if (apiKey) {
    try {
      logger.info(`[FAST2SMS INITIATING] Dispatching OTP to +91 ${cleanPhone}`);

      // POST request with Authorization Header
      let response = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          'authorization': apiKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          route: 'otp',
          variables_values: String(otp),
          numbers: cleanPhone
        })
      });
      let data = await response.json();

      // Fallback to GET OTP route if POST requires variables setup
      if (!data?.return) {
        const otpUrl = `https://www.fast2sms.com/dev/bulkV2?authorization=${encodeURIComponent(apiKey)}&route=otp&variables_values=${otp}&flash=0&numbers=${cleanPhone}`;
        response = await fetch(otpUrl, { method: 'GET', headers: { 'authorization': apiKey } });
        data = await response.json();
      }

      // Fallback to Quick SMS route if DLT approval is pending
      if (!data?.return) {
        const quickUrl = `https://www.fast2sms.com/dev/bulkV2?authorization=${encodeURIComponent(apiKey)}&route=q&message=${encodeURIComponent(`Smart E-Bag ODP Code: ${otp}`)}&language=english&flash=0&numbers=${cleanPhone}`;
        response = await fetch(quickUrl, { method: 'GET', headers: { 'authorization': apiKey } });
        data = await response.json();
      }

      console.log(`\n========================================`);
      console.log(`📱 [FAST2SMS DISPATCH RESULT]`);
      console.log(`Target: +91 ${cleanPhone} | Success: ${data?.return}`);
      console.log(`Response: ${JSON.stringify(data)}`);
      console.log(`========================================\n`);

      dispatchResults.push({ gateway: 'Fast2SMS', success: data?.return, data });
      if (data?.return) return { success: true, gateway: 'Fast2SMS', data };
    } catch (err) {
      logger.error(`[FAST2SMS ERROR] ${err.message}`);
    }
  }

  // 2. Textbelt Free Global SMS API (No key required for 1 free SMS/day per IP)
  try {
    logger.info(`[TEXTBELT INITIATING] Sending free SMS to +91${cleanPhone}`);
    const textbeltRes = await fetch('https://textbelt.com/text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: `+91${cleanPhone}`,
        message: `Your Smart E-Bag Security ODP Code is: ${otp}`,
        key: process.env.TEXTBELT_API_KEY || 'textbelt' // 'textbelt' = free daily quota
      })
    });
    const tbData = await textbeltRes.json();
    console.log(`📱 [TEXTBELT API RESPONSE] Success: ${tbData?.success} | Quota Remaining: ${tbData?.quotaRemaining} | Response: ${JSON.stringify(tbData)}`);
    dispatchResults.push({ gateway: 'Textbelt', success: tbData?.success, data: tbData });
    if (tbData?.success) return { success: true, gateway: 'Textbelt', data: tbData };
  } catch (err) {
    logger.error(`[TEXTBELT ERROR] ${err.message}`);
  }

  // 3. Twilio SMS Integration Fallback
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
    try {
      const twilio = (await import('twilio')).default;
      const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
      const message = await client.messages.create({
        body: `Smart E-Bag Verification Code: ${otp}. Valid for 10 minutes. Do not share.`,
        from: process.env.TWILIO_PHONE_NUMBER,
        to: `+91${cleanPhone}`
      });
      logger.info(`[TWILIO SUCCESS] Sent OTP to +91${cleanPhone} | SID: ${message.sid}`);
      return { success: true, gateway: 'Twilio', data: { sid: message.sid } };
    } catch (err) {
      logger.error(`[TWILIO ERROR] ${err.message}`);
    }
  }

  logger.warn(`[SMS NOT DELIVERED] No gateway accepted the OTP for +91 ${cleanPhone}`);
  return { success: false, results: dispatchResults };
}


