import apiClient from './apiClient.js';

// Customer login (mobile OTP)
export const sendPhoneOTP = (phone, email) => apiClient.post('/auth/send-phone-otp', { phone, email });
export const verifyPhoneOTP = (phone, otp) => apiClient.post('/auth/verify-phone-otp', { phone, otp });

// Shop owner login (email OTP)
export const sendEmailOTP = (email, role) => apiClient.post('/auth/send-email-otp', { email, role });
export const verifyEmailOTP = (email, otp) => apiClient.post('/auth/verify-email-otp', { email, otp });

/** DEV ONLY quick login (backend needs DEV_LOGIN=true). */
export const devLogin = (phone) => apiClient.post('/auth/dev-login', { phone });

export const logoutUser = () => apiClient.post('/auth/logout');
export const getMe = () => apiClient.get('/auth/me');
