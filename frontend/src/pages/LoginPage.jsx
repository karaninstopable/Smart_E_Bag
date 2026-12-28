import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, useSearchParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { Mail, Loader2, ShoppingBag, Store, ArrowRight, CheckCircle2 } from 'lucide-react';

import { useAuth } from '../context/AuthContext.jsx';
import { sendPhoneOTP, sendEmailOTP, devLogin } from '../services/authService.js';

/**
 * LoginPage Component
 * Supports:
 * 1) Customer Mobile Phone + Direct OTP Login
 * 2) Admin / Inventory Manager Email + Direct OTP Login
 */
const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  // Where ProtectedRoute sent the user from (e.g. a scanned bag QR at /pair?t=...)
  const returnTo = location.state?.from ? `${location.state.from.pathname}${location.state.from.search || ''}` : null;
  const [searchParams] = useSearchParams();
  const { loginWithDevPhone, loginWithPhoneOTP, loginWithEmailOTP } = useAuth();
  
  // Active Tab: 'customer', 'admin', 'inventory'
  const initialRole = searchParams.get('role') === 'customer' || !searchParams.get('role') ? 'customer' : 'admin';
  const [activeTab, setActiveTab] = useState(initialRole);

  // Form States
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState(1); // 1: Enter Phone/Email, 2: Enter OTP
  const [sentOtpCode, setSentOtpCode] = useState(null);
  
  // UI states
  const [isLoading, setIsLoading] = useState(false);

  // Sync inputs on tab switch
  useEffect(() => {
    setStep(1);
    setOtp('');
    setSentOtpCode(null);
    if (activeTab === 'admin') {
      setEmail('');
    } else {
      setPhone('');
    }
  }, [activeTab]);

  const [emailPreviewUrl, setEmailPreviewUrl] = useState(null);

  /**
   * Step 1: Send ODP to Phone (Customer) or Email (Admin/Manager)
   */
  const handleSendOTP = async (e) => {
    if (e) e.preventDefault();
    setIsLoading(true);

    try {
      if (activeTab === 'customer') {
        if (!phone || phone.length < 10) {
          toast.error('Please enter a valid 10-digit mobile number');
          setIsLoading(false);
          return;
        }
        const res = await sendPhoneOTP(phone);
        const demoOtp = res?.data?.demoOtp;
        setSentOtpCode(null);
        setOtp(demoOtp || '');
        setStep(2);
        toast.success(demoOtp ? `Demo mode: OTP ${demoOtp} filled in` : `OTP sent by SMS to +91 ${phone}`, { duration: 5000 });
      } else {
        if (!email) {
          toast.error('Please enter your official email address');
          setIsLoading(false);
          return;
        }
        const res = await sendEmailOTP(email, 'admin');
        const pUrl = res?.data?.previewUrl || res?.previewUrl;
        const demoOtp = res?.data?.demoOtp;
        setEmailPreviewUrl(pUrl);
        setSentOtpCode(null);
        setOtp(demoOtp || '');
        setStep(2);
        toast.success(demoOtp ? `Demo mode: OTP ${demoOtp} filled in` : `OTP sent to ${email}`, { duration: 5000 });
      }

    } catch (error) {
      toast.error(error.message || 'Failed to send ODP. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };


  // DEV ONLY quick login (shown only in the Vite dev server, never in a production build)
  const handleDevLogin = async () => {
    if (!phone || phone.length < 10) {
      toast.error('Enter your 10-digit mobile number first');
      return;
    }
    setIsLoading(true);
    try {
      await loginWithDevPhone(phone);
      toast.success('Signed in (development login)');
      navigate(returnTo || '/scan');
    } catch (error) {
      toast.error(error.message || 'Development login is disabled');
    } finally {
      setIsLoading(false);
    }
  };

  const autoFillOtp = () => {
    if (sentOtpCode) {
      setOtp(sentOtpCode);
      toast.success(`Auto-filled live OTP: ${sentOtpCode}`);
    }
  };



  /**
   * Step 2: Verify OTP and Complete Login
   */
  const handleVerifyOTP = async (e) => {
    if (e) e.preventDefault();
    if (!otp || otp.length < 6) {
      toast.error('Please enter the complete 6-digit OTP');
      return;
    }

    setIsLoading(true);
    try {
      if (activeTab === 'customer') {
        await loginWithPhoneOTP(phone, otp);
        toast.success('Customer authentication successful!');
        navigate(returnTo || '/scan');
      } else {
        await loginWithEmailOTP(email, otp);
        toast.success('Welcome to your shop dashboard!');
        navigate('/inventory');
      }
    } catch (error) {
      toast.error(error.message || 'Invalid OTP code. Please check and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Quick Demo Fill Buttons
   */
  const fillDemo = (roleType) => {
    setActiveTab(roleType);
    setStep(1);
    if (roleType === 'customer') {
      setPhone('');
      toast.success('Enter your own mobile number');
    } else {
      setEmail('');
      toast.success('Shop owner login selected');
    }
  };

  const isCustomer = activeTab === 'customer';
  const tabBtn = (key, Icon, label) => (
    <button
      type="button"
      onClick={() => setActiveTab(key)}
      className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition-all ${
        activeTab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
      }`}
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );
  const inputCls =
    'block w-full rounded-xl border border-slate-300 bg-white py-3 text-slate-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100';

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="card p-5">
      {/* Who is signing in */}
      <div className="flex rounded-xl bg-slate-100 p-1">
        {tabBtn('customer', ShoppingBag, 'Customer')}
        {tabBtn('admin', Store, 'Shop owner')}
      </div>

      <div className="mt-5">
        <h2 className="text-xl font-semibold tracking-tight text-slate-900">
          {step === 1 ? (isCustomer ? 'Sign in' : 'Shop owner sign in') : 'Enter your code'}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          {step === 1
            ? isCustomer
              ? "Enter your mobile number and we'll send a 6-digit code."
              : 'Manage stock, sales and your live store.'
            : `We sent a 6-digit code to ${isCustomer ? `+91 ${phone}` : email}.`}
        </p>
      </div>

      {step === 1 ? (
        <form onSubmit={handleSendOTP} className="mt-5 space-y-4">
          {isCustomer ? (
            <div>
              <label className="label-xs mb-1.5 block">Mobile number</label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm font-medium text-slate-500">+91</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  className={`${inputCls} pl-12 pr-4 text-base font-medium tracking-wide`}
                  placeholder="98765 43210"
                  autoFocus
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="label-xs mb-1.5 block">Email address</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={`${inputCls} pl-10 pr-4 text-base`}
                  placeholder="owner@yourshop.com"
                  autoFocus
                />
              </div>
            </div>
          )}

          <button type="submit" disabled={isLoading} className="btn-primary w-full py-3.5">
            {isLoading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <>
                Send code
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>

          {import.meta.env.DEV && isCustomer && (
            <button
              type="button"
              onClick={handleDevLogin}
              disabled={isLoading}
              className="w-full text-center text-xs font-medium text-slate-400 underline-offset-2 hover:text-slate-600 hover:underline"
            >
              Skip the code (development only)
            </button>
          )}
        </form>
      ) : (
        <form onSubmit={handleVerifyOTP} className="mt-5 space-y-4">
          <div>
            <label className="label-xs mb-1.5 block">6-digit code</label>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              className={`${inputCls} px-4 text-center font-mono text-2xl font-semibold tracking-[0.5em]`}
              placeholder="------"
              autoFocus
            />
          </div>

          {emailPreviewUrl && (
            <a href={emailPreviewUrl} target="_blank" rel="noreferrer" className="block text-center text-xs font-medium text-brand-700 hover:underline">
              Open the test inbox
            </a>
          )}

          <button type="submit" disabled={isLoading} className="btn-primary w-full py-3.5">
            {isLoading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Verify and sign in
              </>
            )}
          </button>
          <button type="button" onClick={() => setStep(1)} className="w-full text-center text-sm font-medium text-slate-500 hover:text-slate-800">
            Use a different {isCustomer ? 'number' : 'email'}
          </button>
        </form>
      )}

      {isCustomer && step === 1 && (
        <p className="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
          New here? Your account is created automatically the first time you sign in.
        </p>
      )}
    </motion.div>
  );
};

export default LoginPage;
