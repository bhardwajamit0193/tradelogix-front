import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { toast } from 'sonner';
import { OTP_LENGTH, sendOtpApi, verifyOtpApi, verifyGstApi, registerB2bCustomerApi, resubmitB2bApplicationApi, setSession, logoutUser } from '../../store/authStore.js';
import PhoneInputField from './PhoneInputField.jsx';
import { formatIndianPhone, isValidIndianMobile } from '../../utils/phone.js';
import { lookupPincode, INDIAN_STATES } from '../../services/pincodeService.js';
import { ArrowRight, Smartphone, Lock, CheckCircle, ChevronLeft, Building2, User2, AlertCircle, Info, Clock } from 'lucide-react';
import { getPlatformName } from '../../utils/brand.js';

// Registration draft persisted per-tab so a refresh after OTP verification resumes onboarding.
// sessionStorage (not localStorage) keeps business details scoped to the tab and cleared on close.
const REGISTRATION_DRAFT_KEY = 'tradelogix_registration_draft';
const REGISTRATION_STEPS = ['buyer_type', 'gst_form', 'nongst_form'];

// Runs before paint on the client (no flash of the mobile step); falls back to useEffect during SSR
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const isRegistrationTokenValid = (token) => {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    // 30s buffer so we never restore a token that expires mid-submit
    return typeof payload.exp === 'number' && payload.exp * 1000 > Date.now() + 30 * 1000;
  } catch {
    return false;
  }
};

const loadRegistrationDraft = () => {
  try {
    const draft = JSON.parse(sessionStorage.getItem(REGISTRATION_DRAFT_KEY) || 'null');
    if (!draft) return null;
    if (!REGISTRATION_STEPS.includes(draft.step) || !isRegistrationTokenValid(draft.registrationToken)) {
      sessionStorage.removeItem(REGISTRATION_DRAFT_KEY);
      return { expired: true };
    }
    return draft;
  } catch {
    return null;
  }
};

// Accounts refused for a decision already taken, so "under review" would be untrue. Any other status
// (normally Pending Approval) uses the review notice.
const CLOSED_ACCOUNT_NOTICES = {
  Rejected: { title: 'Account Rejected', message: 'Your account application was rejected.' },
  Suspended: { title: 'Account Suspended', message: 'Your account has been suspended. Please contact support for help.' },
  Blocked: { title: 'Account Blocked', message: 'Your account has been blocked. Please contact support for help.' },
};

const clearRegistrationDraft = () => {
  try {
    sessionStorage.removeItem(REGISTRATION_DRAFT_KEY);
  } catch {
    // storage unavailable (private mode / blocked) - nothing to clear
  }
};

export default function UserAuthForm() {
  const [step, setStep] = useState('mobile'); // 'mobile', 'otp', 'buyer_type', 'gst_form', 'nongst_form', 'pending_approval', 'success'
  const [mobileNumber, setMobileNumber] = useState('');
  const [code, setCode] = useState('');
  const [buyerType, setBuyerType] = useState('GST'); // 'GST', 'NON_GST'

  // 15-Minute OTP Expiration Countdown
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(15 * 60);

  useEffect(() => {
    let interval = null;
    if (step === 'otp' && otpSecondsLeft > 0) {
      interval = setInterval(() => {
        setOtpSecondsLeft((prev) => Math.max(0, prev - 1));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [step, otpSecondsLeft]);

  const formatOtpTime = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  // If user is already logged in, redirect them away from the login screen
  useEffect(() => {
    try {
      const saved = localStorage.getItem('tradelogix_user');
      if (saved) {
        const user = JSON.parse(saved);
        if (user && user.isLoggedIn) {
          const params = new URLSearchParams(window.location.search);
          const redirectUrl = params.get('redirect') || (user.role && user.role.toLowerCase() === 'admin' ? '/logix-portal' : '/');
          window.location.replace(redirectUrl);
        }
      }
    } catch (e) {
      console.error(e);
    }
  }, []);
  
  // Registration Form Fields
  const [gstin, setGstin] = useState('');
  const [firmName, setFirmName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [address, setAddress] = useState('');
  const [country, setCountry] = useState('India');
  const [state, setState] = useState('Maharashtra');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [pincodeMsg, setPincodeMsg] = useState(null);
  const [businessConstitution, setBusinessConstitution] = useState('');
  const [email, setEmail] = useState('');

  const handlePincodeChange = async (val) => {
    const clean = String(val || '').replace(/\D/g, '').slice(0, 6);
    setPincode(clean);
    setCountry('India');
    if (clean.length === 6) {
      setPincodeLoading(true);
      setPincodeMsg(null);
      try {
        const res = await lookupPincode(clean);
        setPincodeLoading(false);
        if (res && res.success) {
          if (res.city) setCity(res.city);
          if (res.state) setState(res.state);
          setCountry('India');
          setPincodeMsg({ success: true, text: `${res.city}, ${res.state}` });
        } else {
          setPincodeMsg({ success: false, text: res?.message || 'PIN code not found' });
        }
      } catch (e) {
        setPincodeLoading(false);
        setPincodeMsg({ success: false, text: 'PIN lookup unavailable' });
      }
    } else {
      setPincodeMsg(null);
    }
  };
  
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [otpCodeToShow, setOtpCodeToShow] = useState(null);
  const [gstVerified, setGstVerified] = useState(false);
  const [pendingStatusMsg, setPendingStatusMsg] = useState('');
  const [closedAccountNotice, setClosedAccountNotice] = useState(null);
  const [termsAccepted, setTermsAccepted] = useState(true);
  const [registrationToken, setRegistrationToken] = useState(null);
  const [draftRestored, setDraftRestored] = useState(false);
  // Rejected applicant: { attemptsLeft, maxAttempts, details } from OTP verification
  const [resubmission, setResubmission] = useState(null);
  // True while a rejected applicant edits their details (the forms then resubmit instead of register)
  const [isResubmitting, setIsResubmitting] = useState(false);
  // GSTIN already on the rejected application: verified when it was registered, and the GSTIN lookup
  // would report it as "already registered" because it counts this very account
  const [resubmitOriginalGstin, setResubmitOriginalGstin] = useState('');
  // The GSTIN the business details were verified for; editing it away needs a new verification
  const verifiedGstinRef = useRef('');

  // Resume an in-progress registration after a page refresh
  useIsomorphicLayoutEffect(() => {
    const draft = loadRegistrationDraft();
    if (draft?.expired) {
      // Inline (not a toast): the Toaster island may not be hydrated yet on first paint
      setError('Your verification session expired. Please verify your mobile number again.');
    } else if (draft) {
      setMobileNumber(draft.mobileNumber || '');
      setRegistrationToken(draft.registrationToken);
      setBuyerType(draft.buyerType || 'GST');
      setGstin(draft.gstin || '');
      setGstVerified(Boolean(draft.gstVerified));
      setFirmName(draft.firmName || '');
      setOwnerName(draft.ownerName || '');
      setAddress(draft.address || '');
      setCountry(draft.country || 'India');
      setState(draft.state || 'Maharashtra');
      setCity(draft.city || '');
      setPincode(draft.pincode || '');
      setBusinessConstitution(draft.businessConstitution || '');
      setEmail(draft.email || '');
      setTermsAccepted(draft.termsAccepted ?? true);
      setIsResubmitting(Boolean(draft.isResubmitting));
      setResubmitOriginalGstin(draft.resubmitOriginalGstin || '');
      verifiedGstinRef.current = draft.gstVerified ? (draft.gstin || '') : '';
      setStep(draft.step);
    }
    setDraftRestored(true);
  }, []);

  // Persist registration progress (never the OTP itself) while the user is onboarding
  useEffect(() => {
    if (!draftRestored || !registrationToken || !REGISTRATION_STEPS.includes(step)) return;
    try {
      sessionStorage.setItem(REGISTRATION_DRAFT_KEY, JSON.stringify({
        step, mobileNumber, registrationToken, buyerType, gstin, gstVerified,
        firmName, ownerName, address, country, state, city, pincode,
        businessConstitution, email, termsAccepted, isResubmitting, resubmitOriginalGstin,
      }));
    } catch {
      // storage unavailable - registration still works, it just won't survive a refresh
    }
  }, [draftRestored, step, mobileNumber, registrationToken, buyerType, gstin, gstVerified,
    firmName, ownerName, address, country, state, city, pincode, businessConstitution, email, termsAccepted, isResubmitting,
    resubmitOriginalGstin]);

  // Opens the registration form filled with the rejected application, for editing
  const startResubmission = () => {
    const d = resubmission?.details || {};
    const isGst = d.buyerType === 'GST';
    const savedGstin = String(d.gstin || '').toUpperCase();
    setBuyerType(isGst ? 'GST' : 'NON_GST');
    setGstin(savedGstin);
    setGstVerified(isGst && Boolean(savedGstin));
    setResubmitOriginalGstin(savedGstin);
    verifiedGstinRef.current = isGst ? savedGstin : '';
    setFirmName(d.firmName || '');
    setOwnerName(d.ownerName || '');
    setEmail(d.email || '');
    setAddress(d.address || '');
    setCity(d.city || '');
    setState(d.state || 'Maharashtra');
    setPincode(d.pincode || '');
    setBusinessConstitution(d.businessConstitution || '');
    setCountry('India');
    setError(null);
    setIsResubmitting(true);
    setStep(isGst ? 'gst_form' : 'nongst_form');
  };

  const resetToMobileStep = () => {
    clearRegistrationDraft();
    setIsResubmitting(false);
    setResubmitOriginalGstin('');
    verifiedGstinRef.current = '';
    setResubmission(null);
    setRegistrationToken(null);
    setCode('');
    setStep('mobile');
  };

  // OTP Sending Handlers
  const handleSendOtp = async (e) => {
    e.preventDefault();
    // Clear any previous session so old customer data never leaks
    logoutUser();
    clearRegistrationDraft();
    setRegistrationToken(null);

    // Normalize phone number for API (+91 and exactly 10 digits)
    const cleanPhone = (mobileNumber || '').replace(/\D/g, '');
    if (!isValidIndianMobile(cleanPhone)) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const data = await sendOtpApi(cleanPhone);
      setOtpSecondsLeft(data.expiresInSeconds ?? 15 * 60);
      setStep('otp');
      if (data.resent === false) {
        // Server kept the still-valid code (no new SMS); resume its countdown
        toast.info('An OTP was already sent to this number. Please enter that code.');
      } else {
        setOtpCodeToShow(data.otpCode); // only present in OTP_DEV_MODE
        setCode('');
        toast.info('OTP verification code sent (valid for 15 minutes)');
      }
    } catch (err) {
      const msg = err.message || 'Failed to send OTP. Please try again.';
      setError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  // OTP Verification Handlers
  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!code || code.length !== OTP_LENGTH) return;
    setIsLoading(true);
    setError(null);
    try {
      const cleanPhone = (mobileNumber || '').replace(/\D/g, '');
      const data = await verifyOtpApi(cleanPhone, code);
      if (data.isRegistered) {
        if (data.isApproved) {
          // Logged in! Save session and redirect
          setSession(data);
          toast.success('Signed in successfully');
          const params = new URLSearchParams(window.location.search);
          const redirectUrl = params.get('redirect') || (data.role && data.role.toLowerCase() === 'admin' ? '/logix-portal' : '/');
          window.location.replace(redirectUrl);
        } else {
          // Account exists but is not approved
          const notice = CLOSED_ACCOUNT_NOTICES[data.status] || null;
          const msg = `Your account status is "${data.status}". Access to wholesale pricing is granted only after admin approval.`;
          setClosedAccountNotice(notice);
          setPendingStatusMsg(msg);
          setResubmission(data.resubmission || null);
          setRegistrationToken(data.registrationToken || null);
          toast.warning(notice ? notice.title : 'Account pending admin approval');
          setStep('pending_approval');
        }
      } else {
        // New user! Go to selection
        setRegistrationToken(data.registrationToken);
        setCode('');
        toast.info('Mobile verified. Complete your registration.');
        setStep('buyer_type');
      }
    } catch (err) {
      const msg = err.message || 'Invalid OTP code.';
      setError(msg);
      toast.error(msg);
      if (err.errorCode === 'OTP_EXPIRED') {
        // Code is dead (expired or too many wrong attempts): show "Resend OTP Code" now
        setCode('');
        setOtpSecondsLeft(0);
      }
    } finally {
      setIsLoading(false);
    }
  };

  // GST Verification Handler
  const handleVerifyGstin = async () => {
    if (!gstin || gstin.length !== 15) {
      setError('Please enter a valid 15-digit GSTIN.');
      toast.error('Please enter a valid 15-digit GSTIN.');
      return;
    }
    // Their own GSTIN, already verified on the application: the lookup would wrongly call it taken
    if (isResubmitting && resubmitOriginalGstin && gstin === resubmitOriginalGstin) {
      verifiedGstinRef.current = gstin;
      setGstVerified(true);
      setError(null);
      toast.success('This GSTIN is already verified on your application.');
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const data = await verifyGstApi(gstin);
      if (data.valid) {
        verifiedGstinRef.current = gstin;
        setGstVerified(true);
        setFirmName(data.tradeName || data.businessName || data.legalName || '');
        setOwnerName(data.ownerName || data.legalName || '');
        if (data.email) setEmail(data.email);
        setBusinessConstitution(data.constitutionOfBusiness || 'Proprietorship');
        const fullAddr = (data.fullAddress || data.address || data.principalPlace || (data.pradr?.addr?.bno ? `${data.pradr.addr.bno}, ${data.pradr.addr.st || ''}, ${data.pradr.addr.loc || ''}` : '')).trim();
        setAddress(fullAddr);

        // Extract 6-digit postal pincode
        const pinMatch = fullAddr.match(/\b\d{6}\b/);
        const pin = String(data.pincode || data.pradr?.addr?.pncd || (pinMatch ? pinMatch[0] : '')).replace(/\D/g, '').slice(0, 6);
        if (pin) {
          setPincode(pin);
        }

        // Set initial city and state from API if available and not a placeholder
        if (data.city && data.city !== 'Commercial City') {
          setCity(data.city);
        }
        if (data.state) {
          setState(data.state);
        }

        // Trigger postal lookup for pincode validation, auto-filling City & State and showing badge
        if (pin && pin.length === 6) {
          await handlePincodeChange(pin);
        }
        toast.success('GSTIN verified successfully');
      } else {
        const msg = 'Invalid GSTIN. Could not verify with tax registry.';
        setError(msg);
        toast.error(msg);
      }
    } catch (err) {
      const msg = err.message || 'GSTIN verification failed. Please enter details manually.';
      setError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  // Onboarding Registration Handlers
  const handleRegister = async (e) => {
    e.preventDefault();
    // GST form submitted before the GSTIN lookup ran: verify instead of showing a pincode error
    if (buyerType === 'GST' && !gstVerified) {
      if (!isLoading) await handleVerifyGstin();
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test((email || '').trim())) {
      const msg = 'Please enter a valid email address.';
      setError(msg);
      toast.error(msg);
      return;
    }
    if (!city || !state) {
      const msg = 'Please enter a valid 6-digit Indian PIN code to auto-detect City and State.';
      setError(msg);
      toast.error(msg);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const cleanPhone = (mobileNumber || '').replace(/\D/g, '');
      const payload = {
        mobileNumber: cleanPhone,
        registrationToken,
        buyerType: buyerType === 'GST' ? 'GST' : 'NON_GST',
        email,
        ownerName,
        firmName,
        address,
        country,
        city,
        state,
        pincode,
        businessConstitution: buyerType === 'GST' ? businessConstitution : 'N/A',
        gstin: buyerType === 'GST' ? gstin : null,
      };
      
      if (isResubmitting) {
        await resubmitB2bApplicationApi(payload);
      } else {
        await registerB2bCustomerApi(payload);
      }
      logoutUser();
      clearRegistrationDraft();
      setRegistrationToken(null);
      toast.success(isResubmitting ? 'Details resubmitted. Pending approval.' : 'Registration submitted successfully! Pending approval.');
      setStep('success');
    } catch (err) {
      const msg = err.message || 'Failed to complete registration.';
      toast.error(msg);
      if (err.status === 401) {
        // Verification proof expired or invalid: re-verify the same number (form details are kept)
        resetToMobileStep();
        setError(null);
      } else {
        setError(msg);
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Step 1: Mobile number input
  if (step === 'mobile') {
    return (
      <div className="space-y-6 animate-fadeIn">
        <div className="text-center space-y-1.5 mb-2">
          <h2 className="text-slate-900 font-extrabold text-2xl sm:text-3xl font-display tracking-tight"> Customer Sign In</h2>
          <p className="text-xs sm:text-sm text-slate-500 font-normal">Sign in or register your account via Mobile OTP</p>
        </div>

        <form onSubmit={handleSendOtp} className="space-y-5">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl flex items-start gap-2 text-[11px] font-medium leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          
          <div className="space-y-1.5">
            <label className="text-slate-500 font-bold uppercase tracking-wider text-[10px] flex items-center">
              Mobile Number <span className="text-rose-500 ml-0.5">*</span>
            </label>
            <PhoneInputField
              value={mobileNumber}
              placeholder="98765 43210"
              onChange={(phone) => setMobileNumber(phone)}
              inputClass="!w-full !h-12 !text-sm !bg-white !rounded-xl !border-slate-300 focus:!border-brand-500 font-bold !text-slate-900 shadow-sm"
              buttonClass="!bg-white !border-slate-300 !rounded-l-xl"
              containerClass="!w-full shadow-sm"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading || !isValidIndianMobile(mobileNumber) || !termsAccepted}
            className="w-full py-3.5 rounded-xl gradient-brand text-white font-display font-bold text-xs shadow-md hover:scale-[1.02] active:scale-[0.99] transition-all flex items-center justify-center gap-2 mt-4 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <>
                Get OTP <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          <div className="flex items-start gap-2.5 pt-2 text-[11px] text-slate-500 font-medium leading-relaxed">
            <input
              type="checkbox"
              id="terms_accept"
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 border-slate-300 mt-0.5 cursor-pointer accent-brand-600"
            />
            <label htmlFor="terms_accept" className="cursor-pointer select-none text-[11px] text-slate-500">
              By continuing, you agree to our{' '}
              <a href="/terms-of-sale" className="underline font-bold text-slate-800 hover:text-brand-600 transition-colors">
                Terms of Service
              </a>{' '}
              &{' '}
              <a href="/privacy-policy" className="underline font-bold text-slate-800 hover:text-brand-600 transition-colors">
                Privacy Policy
              </a>
            </label>
          </div>
        </form>
      </div>
    );
  }

  // Step 2: OTP Verification
  if (step === 'otp') {
    return (
      <div className="space-y-6 animate-fadeIn">
        <button 
          onClick={() => setStep('mobile')}
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-slate-700 transition-colors"
        >
          <ChevronLeft className="w-4 h-4" /> Change Mobile Number
        </button>

        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-brand-50 border border-brand-100 flex items-center justify-center mx-auto text-brand-600 shadow-sm">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold font-display text-slate-900">Verify OTP</h2>
          <p className="text-xs text-slate-500">
            Enter {OTP_LENGTH}-digit code sent to <span className="font-semibold text-slate-800 font-mono">{formatIndianPhone(mobileNumber)}</span>
          </p>
        </div>

        {/* 15-Minute Expiry Countdown Badge */}
        <div className="flex items-center justify-center gap-2 py-2 px-3.5 bg-slate-50 border border-slate-200 rounded-2xl w-fit mx-auto text-xs font-mono">
          <Clock className="w-4 h-4 text-brand-600 shrink-0" />
          {otpSecondsLeft > 0 ? (
            <span className="text-slate-700">
              Valid for: <strong className="text-brand-700 font-bold">{formatOtpTime(otpSecondsLeft)}</strong>
            </span>
          ) : (
            <span className="text-rose-600 font-bold">Code Expired (15 min limit)</span>
          )}
        </div>

        {otpCodeToShow && (
          <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-center text-xs font-mono">
            <strong>Development Mock OTP:</strong> <span className="text-base font-bold text-amber-900 tracking-widest">{otpCodeToShow}</span>
          </div>
        )}

        {otpSecondsLeft <= 0 && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-start gap-2 text-xs font-medium">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>This OTP code has expired. Please click <strong>Resend OTP Code</strong> below to receive a fresh verification code.</span>
          </div>
        )}

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl flex items-start gap-2 text-[11px] font-medium leading-relaxed">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <div>
            <input
              type="text"
              required
              maxLength={OTP_LENGTH}
              disabled={otpSecondsLeft <= 0}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder={"0".repeat(OTP_LENGTH)}
              className="w-full text-center text-2xl font-bold tracking-[0.5em] font-mono py-3 rounded-xl border border-slate-300 bg-white text-slate-900 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 focus:outline-none transition-all shadow-sm disabled:bg-slate-100 disabled:opacity-60"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading || code.length !== OTP_LENGTH || otpSecondsLeft <= 0}
            className="w-full py-3.5 rounded-xl gradient-brand text-white font-display font-bold text-xs shadow-md hover:scale-[1.02] active:scale-[0.99] transition-all flex items-center justify-center gap-2 mt-2 disabled:opacity-50 cursor-pointer"
          >
            {isLoading ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            ) : (
              'VERIFY & CONTINUE'
            )}
          </button>
        </form>

        <div className="space-y-2 text-center">
          {/* Resend is only offered once the current code has expired */}
          {otpSecondsLeft <= 0 ? (
            <button
              type="button"
              disabled={isLoading}
              onClick={handleSendOtp}
              className="text-xs text-brand-600 hover:text-brand-700 font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              Resend OTP Code
            </button>
          ) : (
            <p className="text-xs text-slate-400">
              You can request a new code once this one expires.
            </p>
          )}
          <p className="text-[10px] text-slate-400 leading-relaxed max-w-xs mx-auto">
            OTP is strictly valid for 15 minutes. For privacy and security, expired codes are permanently deleted after 16 minutes.
          </p>
        </div>
      </div>
    );
  }

  // Step 3: Select Buyer Type (GST vs Non-GST) - Per Doc Section 4
  if (step === 'buyer_type') {
    return (
      <div className="space-y-6 animate-fadeIn">
        <div className="text-center space-y-1.5">
          <h2 className="text-xl font-bold font-display text-slate-900">Are you a GST Registered Buyer?</h2>
          <p className="text-xs text-slate-500">Select your  account category to complete registration</p>
        </div>

        <div className="grid grid-cols-1 gap-3.5">
          <button
            type="button"
            onClick={() => {
              setBuyerType('GST');
              setStep('gst_form');
            }}
            className="p-5 rounded-2xl border-2 border-slate-200 hover:border-brand-500 hover:bg-brand-50/20 text-left transition-all group flex items-start gap-4 shadow-sm"
          >
            <div className="p-3 bg-brand-50 border border-brand-100 rounded-xl text-brand-600 group-hover:scale-105 transition-transform shrink-0">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <div className="font-bold text-slate-900 text-sm group-hover:text-brand-600 flex items-center gap-2">
                Yes – GST Buyer
                <span className="text-[10px] bg-brand-100 text-brand-700 px-2 py-0.5 rounded-full font-semibold">Auto-Fill & ITC</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                Automated validation via GSTIN API. Auto-fills legal business name and registered address.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setBuyerType('NON_GST');
              setStep('nongst_form');
            }}
            className="p-5 rounded-2xl border-2 border-slate-200 hover:border-brand-500 hover:bg-brand-50/20 text-left transition-all group flex items-start gap-4 shadow-sm"
          >
            <div className="p-3 bg-slate-100 border border-slate-200 rounded-xl text-slate-600 group-hover:scale-105 transition-transform shrink-0">
              <User2 className="w-6 h-6" />
            </div>
            <div>
              <div className="font-bold text-slate-900 text-sm group-hover:text-brand-600">
                No – Non-GST Buyer
              </div>
              <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                For small retailers, local contractors, and businesses operating under the GST exemption threshold.
              </p>
            </div>
          </button>
        </div>
      </div>
    );
  }

  // Step 4a: GST Form (Per Doc Section 5 & 6)
  if (step === 'gst_form') {
    return (
      <div className="space-y-5 animate-fadeIn">
        <button 
          onClick={() => setStep('buyer_type')}
          className="flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-slate-700 transition-colors"
        >
          <ChevronLeft className="w-4 h-4" /> Change Buyer Type
        </button>

        <div className="space-y-1">
          <h2 className="text-lg font-bold font-display text-slate-900">{isResubmitting ? 'Update Your Details' : 'GST Buyer Registration'}</h2>
          <p className="text-xs text-slate-500">
            {isResubmitting ? 'Correct your details, then resubmit them for review.' : 'Enter your 15-digit GSTIN for instant verification & auto-fill'}
          </p>
        </div>

        <form onSubmit={handleRegister} className="space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl flex items-start gap-2 text-[11px] font-medium leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-slate-500 font-bold uppercase tracking-wider text-[9px]">GSTIN</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={gstin}
                onChange={(e) => {
                  const value = e.target.value.toUpperCase().slice(0, 15);
                  setGstin(value);
                  // Business details belong to the verified GSTIN: a different one must be verified first
                  setGstVerified(Boolean(value) && value === verifiedGstinRef.current);
                }}
                onKeyDown={(e) => {
                  // Enter here means "Verify", not "submit the registration form"
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (!isLoading && gstin.length === 15) handleVerifyGstin();
                  }
                }}
                placeholder="e.g. 27AAAAA1111A1Z1"
                className="flex-1 px-3.5 h-11 rounded-xl border border-slate-200 bg-white text-slate-900 uppercase font-mono tracking-wider text-xs focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 focus:outline-none transition-all shadow-sm font-semibold"
              />
              <button
                type="button"
                disabled={isLoading || gstin.length !== 15}
                onClick={handleVerifyGstin}
                className="px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold transition-all text-xs disabled:opacity-50 shrink-0 shadow-sm flex items-center justify-center min-w-[90px]"
              >
                {isLoading ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                ) : 'Verify'}
              </button>
            </div>
          </div>

          {gstVerified && (
            <div className="space-y-3.5 pt-3.5 border-t border-slate-100 animate-fadeIn">
              <div className="p-3 bg-emerald-50 border border-emerald-100 text-emerald-800 rounded-xl flex items-start gap-2.5 leading-normal">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">GSTIN Lookup Successful</div>
                  <div className="text-[10px] text-emerald-600 font-medium">Business details retrieved from tax registry.</div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-slate-500 font-bold uppercase tracking-wider text-[9px]">Business / Trade Name *</label>
                <input
                  type="text"
                  value={firmName}
                  onChange={(e) => setFirmName(e.target.value)}
                  required
                  placeholder="Business / Trade Name"
                  className="w-full px-3.5 h-11 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 focus:outline-none transition-all shadow-sm font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-slate-500 font-bold uppercase tracking-wider text-[9px]">Owner / Proprietor Name *</label>
                  <input
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    required
                    placeholder="Owner / Proprietor Name"
                    className="w-full px-3.5 h-11 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 focus:outline-none transition-all shadow-sm font-semibold"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-slate-500 font-bold uppercase tracking-wider text-[9px]">Email Address *</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="email@example.com"
                    className="w-full px-3.5 h-11 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 focus:outline-none transition-all shadow-sm font-medium"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-slate-500 font-bold uppercase tracking-wider text-[9px]">Full Address</label>
                <textarea
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  required
                  placeholder="Flat/House, Street, Area, City, State..."
                  className="w-full p-3.5 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 focus:outline-none transition-all shadow-sm min-h-[50px] resize-none"
                />
              </div>

              {/* Postal PIN Code with Autofill */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-slate-500 font-bold uppercase tracking-wider text-[9px]">Pincode *</label>
                  {pincodeLoading && (
                    <span className="text-[10px] text-brand-600 flex items-center gap-1 font-medium">
                      <span className="w-2.5 h-2.5 border-2 border-brand-600 border-t-transparent rounded-full animate-spin"></span>
                      Looking up...
                    </span>
                  )}
                  {pincodeMsg && (
                    <span className={`text-[10px] font-medium ${pincodeMsg.success ? 'text-emerald-600 font-semibold' : 'text-amber-600'}`}>
                      {pincodeMsg.success ? `✓ ${pincodeMsg.text}` : pincodeMsg.text}
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={pincode}
                  onChange={(e) => handlePincodeChange(e.target.value)}
                  required
                  placeholder="e.g. 400059"
                  maxLength={6}
                  className="w-full px-3 h-11 rounded-xl border border-slate-200 bg-white text-slate-900 font-mono text-center text-xs focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 focus:outline-none transition-all shadow-sm font-semibold tracking-wider"
                />
              </div>

              {/* City, State & Country (Autofilled & Disabled) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="text-slate-500 font-bold uppercase tracking-wider text-[9px] flex items-center justify-between">
                    <span>City / District *</span>
                    <span className="text-[8px] text-slate-400 font-normal lowercase">auto-filled</span>
                  </label>
                  <input
                    type="text"
                    value={city}
                    readOnly
                    disabled
                    placeholder="Auto-filled from PIN"
                    className="w-full px-3 h-11 rounded-xl border border-slate-200 bg-slate-100 text-slate-700 text-xs cursor-not-allowed outline-none shadow-sm font-medium"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-500 font-bold uppercase tracking-wider text-[9px] flex items-center justify-between">
                    <span>State *</span>
                    <span className="text-[8px] text-slate-400 font-normal lowercase">auto-filled</span>
                  </label>
                  <input
                    type="text"
                    value={state}
                    readOnly
                    disabled
                    placeholder="Auto-filled from PIN"
                    className="w-full px-3 h-11 rounded-xl border border-slate-200 bg-slate-100 text-slate-700 text-xs cursor-not-allowed outline-none shadow-sm font-medium"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-500 font-bold uppercase tracking-wider text-[9px]">Country</label>
                  <div className="w-full px-3 h-11 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-xs flex items-center gap-1.5 font-medium select-none">
                    <span>🇮🇳</span>
                    <span>India</span>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 rounded-xl gradient-brand text-white font-display font-bold text-xs shadow-md hover:scale-[1.02] active:scale-[0.99] transition-all flex items-center justify-center gap-2 mt-4 disabled:opacity-50"
              >
                {isLoading ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <>
                    {isResubmitting ? 'Resubmit for Review' : 'Complete Registration'} <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          )}
        </form>
      </div>
    );
  }

  // Step 4b: Non-GST Form (Per Doc Section 7)
  if (step === 'nongst_form') {
    return (
      <div className="space-y-5 animate-fadeIn">
        <button 
          onClick={() => setStep('buyer_type')}
          className="flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-slate-700 transition-colors"
        >
          <ChevronLeft className="w-4 h-4" /> Change Buyer Type
        </button>

        <div className="space-y-1">
          <h2 className="text-lg font-bold font-display text-slate-900">{isResubmitting ? 'Update Your Details' : 'Non-GST Buyer Registration'}</h2>
          <p className="text-xs text-slate-500">
            {isResubmitting ? 'Correct your details, then resubmit them for review.' : `Provide business and owner details to request ${getPlatformName()} approval`}
          </p>
        </div>

        <form onSubmit={handleRegister} className="space-y-3.5">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl flex items-start gap-2 text-[11px] font-medium leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-slate-500 font-bold uppercase tracking-wider text-[9px]">Business / Trade Name *</label>
            <input
              type="text"
              value={firmName}
              onChange={(e) => setFirmName(e.target.value)}
              required
              placeholder="e.g. Ramesh Hardware & Tools"
              className="w-full px-3.5 h-11 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 focus:outline-none transition-all shadow-sm font-semibold"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-slate-500 font-bold uppercase tracking-wider text-[9px]">Owner / Proprietor Name *</label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                required
                placeholder="Full Name"
                className="w-full px-3.5 h-11 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 focus:outline-none transition-all shadow-sm font-semibold"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-slate-500 font-bold uppercase tracking-wider text-[9px]">Email Address *</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="email@example.com"
                className="w-full px-3.5 h-11 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 focus:outline-none transition-all shadow-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-slate-500 font-bold uppercase tracking-wider text-[9px]">Full Address</label>
            <textarea
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
              placeholder="Flat/House, Street, Area name..."
              className="w-full p-3.5 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 focus:outline-none transition-all shadow-sm min-h-[50px] resize-none"
            />
          </div>

          {/* Postal PIN Code with Autofill */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-slate-500 font-bold uppercase tracking-wider text-[9px]">Pincode *</label>
              {pincodeLoading && (
                <span className="text-[10px] text-brand-600 flex items-center gap-1 font-medium">
                  <span className="w-2.5 h-2.5 border-2 border-brand-600 border-t-transparent rounded-full animate-spin"></span>
                  Looking up...
                </span>
              )}
              {pincodeMsg && (
                <span className={`text-[10px] font-medium ${pincodeMsg.success ? 'text-emerald-600 font-semibold' : 'text-amber-600'}`}>
                  {pincodeMsg.success ? `✓ ${pincodeMsg.text}` : pincodeMsg.text}
                </span>
              )}
            </div>
            <input
              type="text"
              value={pincode}
              onChange={(e) => handlePincodeChange(e.target.value)}
              required
              placeholder="e.g. 400059"
              maxLength={6}
              className="w-full px-3 h-11 rounded-xl border border-slate-200 bg-white text-slate-900 font-mono text-center text-xs focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 focus:outline-none transition-all shadow-sm font-semibold tracking-wider"
            />
          </div>

          {/* City, State & Country (Autofilled & Disabled) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="text-slate-500 font-bold uppercase tracking-wider text-[9px] flex items-center justify-between">
                <span>City / District *</span>
                <span className="text-[8px] text-slate-400 font-normal lowercase">auto-filled</span>
              </label>
              <input
                type="text"
                value={city}
                readOnly
                disabled
                placeholder="Auto-filled from PIN"
                className="w-full px-3 h-11 rounded-xl border border-slate-200 bg-slate-100 text-slate-700 text-xs cursor-not-allowed outline-none shadow-sm font-medium"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-500 font-bold uppercase tracking-wider text-[9px] flex items-center justify-between">
                <span>State *</span>
                <span className="text-[8px] text-slate-400 font-normal lowercase">auto-filled</span>
              </label>
              <input
                type="text"
                value={state}
                readOnly
                disabled
                placeholder="Auto-filled from PIN"
                className="w-full px-3 h-11 rounded-xl border border-slate-200 bg-slate-100 text-slate-700 text-xs cursor-not-allowed outline-none shadow-sm font-medium"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-500 font-bold uppercase tracking-wider text-[9px]">Country</label>
              <div className="w-full px-3 h-11 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-xs flex items-center gap-1.5 font-medium select-none">
                <span>🇮🇳</span>
                <span>India</span>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3.5 rounded-xl gradient-brand text-white font-display font-bold text-xs shadow-md hover:scale-[1.02] active:scale-[0.99] transition-all flex items-center justify-center gap-2 mt-4 disabled:opacity-50"
          >
            {isLoading ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <>
                {isResubmitting ? 'Resubmit for Review' : 'Register & Submit'} <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    );
  }

  // Step 5: Pending Approval Notice (Per Doc Section 8)
  if (step === 'pending_approval') {
    return (
      <div className="space-y-6 text-center animate-fadeIn">
        <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-100 flex items-center justify-center mx-auto text-amber-600 shadow-sm">
          <Info className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-bold font-display text-slate-900">{closedAccountNotice?.title || 'Account Under Review'}</h2>
          <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
            {closedAccountNotice?.message || pendingStatusMsg || 'Your customer account has been submitted and is currently pending administrator approval.'}
          </p>
        </div>
        {resubmission?.rejectionReason && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-100 text-left">
            <div className="text-[10px] font-bold uppercase tracking-wider text-rose-700">Reason</div>
            <p className="mt-1 text-xs text-slate-700 leading-relaxed whitespace-pre-line break-words">{resubmission.rejectionReason}</p>
          </div>
        )}
        {resubmission && (
          resubmission.attemptsLeft > 0 && registrationToken ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={startResubmission}
                className="w-full py-3.5 rounded-xl gradient-brand text-white font-display font-bold text-xs shadow-md hover:opacity-95 transition-all flex items-center justify-center gap-2"
              >
                Edit and resubmit details <ArrowRight className="w-4 h-4" />
              </button>
              <p className="text-[11px] text-slate-500">
                {resubmission.attemptsLeft} of {resubmission.maxAttempts} resubmissions left. Your account goes back to pending review.
              </p>
            </div>
          ) : (
            <p className="p-3 rounded-xl bg-rose-50 border border-rose-100 text-[11px] text-rose-700 font-medium">
              You have used all {resubmission.maxAttempts} resubmissions. Please contact support.
            </p>
          )
        )}
        {!closedAccountNotice && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-left space-y-2 text-xs">
            <div className="font-bold text-slate-800 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
              Approval & Pricing Access:
            </div>
            <p className="text-slate-500 text-[11px] leading-relaxed">
              {getPlatformName()} verifies business credentials to assign your customer price group and warehouse depot. Once approved, you will gain full access to wholesale slab pricing and purchase orders.
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            logoutUser();
            resetToMobileStep();
          }}
          className="w-full py-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors"
        >
          Sign in with another mobile number
        </button>
      </div>
    );
  }

  // Step 6: Registration Success
  if (step === 'success') {
    return (
      <div className="space-y-6 text-center animate-fadeIn">
        <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center mx-auto text-emerald-600">
          <CheckCircle className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-bold font-display text-slate-900">{isResubmitting ? 'Details Resubmitted' : 'Registration Received!'}</h2>
          <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
            {isResubmitting
              ? 'Your updated details are pending review again. We will email you once your account is reviewed.'
              : <>Thank you for applying for a {getPlatformName()}  account. Your submission is under review.</>}
          </p>
        </div>
        <a
          href="/"
          className="inline-flex w-full py-3.5 rounded-xl gradient-brand text-white font-display font-bold text-xs shadow-md hover:scale-[1.02] active:scale-[0.99] items-center justify-center gap-2 transition-all"
        >
          Return to Storefront
        </a>
      </div>
    );
  }

  return null;
}
