import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import {
  getPaymentSettings,
  savePaymentSettings,
  updatePaymentSettingsApi,
  fetchAdminPaymentSettingsApi,
  DEFAULT_PAYMENT_SETTINGS,
} from '../../services/paymentSettingsService.js';
import { userStore } from '../../store/authStore.js';
import { useStore } from '@nanostores/react';
import {
  AlertCircle,
  Info,
  CreditCard,
  Building2,
  Truck,
  Sparkles,
  Key,
  CheckCircle2,
  Save,
  Eye,
  EyeOff,
  RotateCcw,
  Lock,
} from 'lucide-react';
import { confirmDialog } from '../../utils/dialogs.js';

const rupees = (amount) => `₹${Number(amount).toLocaleString('en-IN')}`;

export default function PaymentSettingsManager() {
  const user = useStore(userStore);
  const [settings, setSettings] = useState(() => getPaymentSettings());
  const [showSecret, setShowSecret] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const codMin = Number(settings?.codMinLimit ?? 0);
  const codMax = Number(settings?.codMaxLimit ?? 50000);
  const codLimitError = !(codMax > 0)
    ? 'The COD maximum order amount must be more than ₹0.'
    : codMin > codMax
    ? 'The COD minimum order amount cannot be more than the maximum.'
    : '';

  useEffect(() => {
    // Read local cache first for immediate render
    setSettings(getPaymentSettings());
    // Fetch live from database admin endpoint
    fetchAdminPaymentSettingsApi()
      .then((live) => {
        if (live) {
          setSettings(live);
        }
      })
      .catch((e) => {
        console.warn('Live settings fetch error', e);
      });
  }, [user]);

  const handleChange = (key, value) => {
    setSettings((prev) => ({ ...(prev || DEFAULT_PAYMENT_SETTINGS), [key]: value }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (codLimitError) {
      toast.error(codLimitError);
      return;
    }
    setIsSaving(true);

    try {
      const updated = await updatePaymentSettingsApi(settings);
      setSettings(updated);
      toast.success('Payment gateway settings & API keys successfully updated!');
    } catch (e) {
      // Don't claim success: nothing reached the server
      toast.error(e.message || 'Failed to save payment settings');
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = async () => {
    const ok = await confirmDialog({
      title: 'Reset Payment Settings?',
      text: 'Reset payment settings to the default values?',
      confirmButtonText: 'Yes, reset defaults',
      icon: 'warning',
    });
    if (ok) {
      const defaults = { ...DEFAULT_PAYMENT_SETTINGS };
      savePaymentSettings(defaults);
      setSettings(defaults);
      toast.success('Reset to default configurations.');
    }
  };

  const currentSettings = settings || DEFAULT_PAYMENT_SETTINGS;
  // null until the server has answered: then the HDFC controls stay off limits
  const hdfcProblems = currentSettings.hdfcSetupProblems;
  const hdfcReady = Array.isArray(hdfcProblems) && hdfcProblems.length === 0;

  return (
    <div className="max-w-5xl mx-auto space-y-5 animate-fadeIn">

      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleReset}
          className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset to defaults
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        {/* ================= 1. RAZORPAY GATEWAY ================= */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-brand-50 border border-brand-100 flex items-center justify-center text-brand-600">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  Razorpay (online payment)
                </h3>
                <p className="text-xs text-slate-500">
                  Cards (Visa, Mastercard, RuPay), UPI and NetBanking
                </p>
              </div>
            </div>

            {/* Toggle Switch */}
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(currentSettings.razorpayEnabled)}
                onChange={(e) => handleChange('razorpayEnabled', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-12 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
              <span className="ml-3 text-xs font-bold text-slate-700">
                {currentSettings.razorpayEnabled ? (
                  <span className="text-emerald-700">ENABLED</span>
                ) : (
                  <span className="text-slate-400">DISABLED</span>
                )}
              </span>
            </label>
          </div>

          {/* Razorpay API Key Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <label className="font-bold text-slate-700 flex items-center gap-1.5">
                <Key className="w-3.5 h-3.5 text-brand-600" />
                Razorpay Key ID *
              </label>
              <input
                type="text"
                value={currentSettings.razorpayKeyId || ''}
                onChange={(e) => handleChange('razorpayKeyId', e.target.value)}
                placeholder="rzp_test_..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-mono text-xs focus:bg-white focus:ring-2 focus:ring-brand-500 outline-none"
              />
              <p className="text-[11px] text-slate-400">Public Key ID used in checkout modal script</p>
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-slate-700 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-brand-600" />
                Razorpay Key Secret *
              </label>
              <div className="relative">
                <input
                  type={showSecret ? 'text' : 'password'}
                  value={currentSettings.razorpayKeySecret || ''}
                  onChange={(e) => handleChange('razorpayKeySecret', e.target.value)}
                  placeholder={currentSettings.razorpayKeySecretSet ? 'Saved — leave blank to keep the current secret' : 'Enter Razorpay key secret'}
                  className="w-full pl-4 pr-10 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-mono text-xs focus:bg-white focus:ring-2 focus:ring-brand-500 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret(!showSecret)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-slate-400">Used for HMAC SHA256 webhook & signature verification</p>
            </div>
          </div>
        </div>

        {/* ================= 1b. HDFC SMARTGATEWAY ================= */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-700">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">HDFC SmartGateway (online payment)</h3>
                <p className="text-xs text-slate-500">
                  A separate option at checkout. The customer pays on HDFC Bank's page
                </p>
              </div>
            </div>

            {/* Can always be switched off; switching on needs a finished setup */}
            <label className={`relative inline-flex items-center ${hdfcReady || currentSettings.hdfcEnabled ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
              <input
                type="checkbox"
                aria-label="HDFC SmartGateway"
                checked={Boolean(currentSettings.hdfcEnabled)}
                disabled={!hdfcReady && !currentSettings.hdfcEnabled}
                onChange={(e) => handleChange('hdfcEnabled', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-12 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
              <span className="ml-3 text-xs font-bold text-slate-700">
                {currentSettings.hdfcEnabled ? (
                  <span className="text-emerald-700">ENABLED</span>
                ) : (
                  <span className="text-slate-400">DISABLED</span>
                )}
              </span>
            </label>
          </div>

          {Array.isArray(hdfcProblems) && hdfcProblems.length > 0 && (
            <div className="flex items-start gap-2 p-3 rounded-xl border border-amber-200 bg-amber-50 text-xs text-slate-700">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
              <div className="space-y-1">
                <p className="font-semibold">Not set up on this server yet, so customers don't see it. In the backend's .env file:</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {hdfcProblems.map((problem) => <li key={problem}>{problem}</li>)}
                </ul>
              </div>
            </div>
          )}
          {hdfcReady && currentSettings.hdfcSandbox && (
            <p className="flex items-start gap-2 p-3 rounded-xl border border-amber-200 bg-amber-50 text-xs text-slate-700">
              <Info className="w-4 h-4 shrink-0 text-amber-600" />
              <span>
                <strong>Test mode.</strong> No real money moves. Only the numbers in HDFC_TEST_MOBILES can pay, and their orders are marked "do not ship".
              </span>
            </p>
          )}
        </div>

        {/* ================= 2. OFFLINE BANK TRANSFER (NEFT/RTGS) ================= */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  Bank transfer (NEFT / RTGS / IMPS)
                </h3>
                <p className="text-xs text-slate-500">
                  Shows your bank details at checkout and asks the customer for the UTR reference
                </p>
              </div>
            </div>

            {/* Toggle Switch */}
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(currentSettings.offlineTransferEnabled)}
                onChange={(e) => handleChange('offlineTransferEnabled', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-12 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
              <span className="ml-3 text-xs font-bold text-slate-700">
                {currentSettings.offlineTransferEnabled ? (
                  <span className="text-emerald-700">ENABLED</span>
                ) : (
                  <span className="text-slate-400">DISABLED</span>
                )}
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="font-bold text-slate-700">Beneficiary Legal Entity Name *</label>
              <input
                type="text"
                value={currentSettings.bankBeneficiaryName || ''}
                onChange={(e) => handleChange('bankBeneficiaryName', e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs focus:bg-white focus:ring-2 focus:ring-brand-500 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-slate-700">Account Type *</label>
              <input
                type="text"
                value={currentSettings.bankAccountType || ''}
                onChange={(e) => handleChange('bankAccountType', e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs focus:bg-white focus:ring-2 focus:ring-brand-500 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-slate-700">Account Number *</label>
              <input
                type="text"
                value={currentSettings.bankAccountNumber || ''}
                onChange={(e) => handleChange('bankAccountNumber', e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-mono text-xs focus:bg-white focus:ring-2 focus:ring-brand-500 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-slate-700">IFSC Code *</label>
              <input
                type="text"
                value={currentSettings.bankIfscCode || ''}
                onChange={(e) => handleChange('bankIfscCode', e.target.value.toUpperCase())}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-mono text-xs focus:bg-white focus:ring-2 focus:ring-brand-500 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-slate-700">Bank Name *</label>
              <input
                type="text"
                value={currentSettings.bankName || ''}
                onChange={(e) => handleChange('bankName', e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs focus:bg-white focus:ring-2 focus:ring-brand-500 outline-none"
              />
            </div>

            <div className="sm:col-span-2 md:col-span-3 space-y-1.5">
              <label className="font-bold text-slate-700">Branch Name & Location</label>
              <input
                type="text"
                value={currentSettings.bankBranch || ''}
                onChange={(e) => handleChange('bankBranch', e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs focus:bg-white focus:ring-2 focus:ring-brand-500 outline-none"
              />
            </div>
          </div>
        </div>

        {/* ================= 3. STANDARD CASH ON DELIVERY (COD) ================= */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-sky-600">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  Cash on Delivery (COD)
                </h3>
                <p className="text-xs text-slate-500">
                  Collect payment on delivery for orders within the limits below
                </p>
              </div>
            </div>

            {/* Toggle Switch */}
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(currentSettings.codEnabled)}
                onChange={(e) => handleChange('codEnabled', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-12 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
              <span className="ml-3 text-xs font-bold text-slate-700">
                {currentSettings.codEnabled ? (
                  <span className="text-emerald-700">ENABLED</span>
                ) : (
                  <span className="text-slate-400">DISABLED</span>
                )}
              </span>
            </label>
          </div>

          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { key: 'codMinLimit', label: 'Minimum order amount', value: codMin, hint: 'Enter 0 for no minimum.' },
                { key: 'codMaxLimit', label: 'Maximum order amount *', value: codMax, hint: 'COD and Partial COD are unavailable above this amount.' },
              ].map(({ key, label, value, hint }) => (
                <div key={key} className="space-y-1.5">
                  <label htmlFor={key} className="font-bold text-slate-700">{label}</label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold">₹</span>
                    <input
                      id={key}
                      type="number"
                      min="0"
                      value={value}
                      aria-invalid={Boolean(codLimitError)}
                      onChange={(e) => handleChange(key, Math.max(0, parseFloat(e.target.value) || 0))}
                      className={`w-full pl-8 pr-4 py-2.5 rounded-xl border bg-slate-50 text-slate-900 text-xs font-mono focus:bg-white focus:ring-2 outline-none ${
                        codLimitError ? 'border-rose-400 focus:ring-rose-500' : 'border-slate-300 focus:ring-brand-500'
                      }`}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400">{hint}</p>
                </div>
              ))}
            </div>

            {codLimitError ? (
              <p role="alert" className="flex items-start gap-2 p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{codLimitError}</span>
              </p>
            ) : (
              <p className="flex items-start gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-700">
                <Info className="w-4 h-4 shrink-0 text-brand-600" />
                <span>
                  COD and Partial COD are offered for orders{' '}
                  <strong className="text-slate-900">
                    {codMin > 0 ? `from ${rupees(codMin)} to ${rupees(codMax)}` : `up to ${rupees(codMax)}`}
                  </strong>
                  . Limits use the order total after discounts, before the COD fee.
                </span>
              </p>
            )}
          </div>
        </div>

        {/* ================= 4. CONDITIONAL PARTIAL COD ================= */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  Partial COD (deposit online, balance on delivery)
                </h3>
                <p className="text-xs text-slate-500">
                  The customer pays a deposit online and the rest on delivery
                </p>
              </div>
            </div>

            {/* Toggle Switch */}
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(currentSettings.partialCodEnabled)}
                onChange={(e) => handleChange('partialCodEnabled', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-12 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
              <span className="ml-3 text-xs font-bold text-slate-700">
                {currentSettings.partialCodEnabled ? (
                  <span className="text-emerald-700">ENABLED</span>
                ) : (
                  <span className="text-slate-400">DISABLED</span>
                )}
              </span>
            </label>
          </div>

          <div className="max-w-md space-y-1.5 text-xs">
            <label className="font-bold text-slate-700">Online Deposit Percentage (%) *</label>
            <div className="relative">
              <input
                type="number"
                min="5"
                max="50"
                value={currentSettings.partialCodPercentage ?? 10}
                onChange={(e) => handleChange('partialCodPercentage', parseFloat(e.target.value) || 10)}
                className="w-full pl-4 pr-8 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs font-mono focus:bg-white focus:ring-2 focus:ring-brand-500 outline-none"
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold">%</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Default is 10% online + 90% balance COD due on arrival. Uses the COD order limits above.
            </p>
          </div>

          <fieldset className="max-w-md space-y-2 text-xs">
            <legend className="font-bold text-slate-700 mb-2">Collect the deposit with</legend>
            <div className="grid grid-cols-2 gap-3">
              {[
                { value: 'Razorpay', label: 'Razorpay' },
                { value: 'HDFC', label: 'HDFC SmartGateway' },
              ].map(({ value, label }) => {
                const selected = (currentSettings.partialCodGateway || 'Razorpay') === value;
                const unavailable = value === 'HDFC' && !hdfcReady && !selected;
                return (
                  <label
                    key={value}
                    className={`flex items-center gap-2 p-3 rounded-xl border font-semibold ${
                      selected ? 'border-brand-600 bg-brand-50/40 text-slate-900' : 'border-slate-200 text-slate-600'
                    } ${unavailable ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
                  >
                    <input
                      type="radio"
                      name="partialCodGateway"
                      value={value}
                      checked={selected}
                      disabled={unavailable}
                      onChange={() => handleChange('partialCodGateway', value)}
                      className="text-brand-600 focus:ring-brand-500"
                    />
                    {label}
                  </label>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-400">
              Works even if HDFC is off above, as long as HDFC is set up. Orders from the mobile app always use Razorpay for now.
            </p>
          </fieldset>
        </div>

        {/* Card surcharge: separate "Pay by Card" option at checkout with a percentage fee */}
        <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 bg-white shadow-sm space-y-5">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <h3 className="font-bold text-sm text-slate-900">Card Payment Fee</h3>
              <p className="text-xs text-slate-500">
                Shows a separate "Credit / Debit Card" option at checkout, for Razorpay and for HDFC, that adds this fee to the order total.
                UPI, NetBanking and Wallets stay free. Confirm with Razorpay and HDFC Bank that a card surcharge is allowed for your accounts before enabling.
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(currentSettings.cardFeeEnabled)}
                onChange={(e) => handleChange('cardFeeEnabled', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-12 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
              <span className="ml-3 text-xs font-bold text-slate-700">
                {currentSettings.cardFeeEnabled ? (
                  <span className="text-emerald-700">ENABLED</span>
                ) : (
                  <span className="text-slate-400">DISABLED</span>
                )}
              </span>
            </label>
          </div>

          <div className="max-w-md space-y-1.5 text-xs">
            <label className="font-bold text-slate-700">Card Fee Percentage (%)</label>
            <div className="relative">
              <input
                type="number"
                min="0"
                max="10"
                step="0.1"
                value={currentSettings.cardFeePercentage ?? 2}
                onChange={(e) => handleChange('cardFeePercentage', Math.min(10, Math.max(0, parseFloat(e.target.value) || 0)))}
                className="w-full pl-4 pr-8 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs font-mono focus:bg-white focus:ring-2 focus:ring-brand-500 outline-none"
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold">%</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Charged on the order total after discounts and rounded to whole rupees (e.g. 2% of ₹58,990 = ₹1,180). Maximum 10%.
            </p>
          </div>
        </div>

        {/* COD surcharge: applies to Cash on Delivery and Partial COD orders */}
        <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 bg-white shadow-sm space-y-5">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <h3 className="font-bold text-sm text-slate-900">COD Handling Fee</h3>
              <p className="text-xs text-slate-500">
                Adds this fee to Cash on Delivery and Partial COD orders. For Partial COD the deposit and the balance
                are both calculated on the total including the fee.
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(currentSettings.codFeeEnabled)}
                onChange={(e) => handleChange('codFeeEnabled', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-12 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
              <span className="ml-3 text-xs font-bold text-slate-700">
                {currentSettings.codFeeEnabled ? (
                  <span className="text-emerald-700">ENABLED</span>
                ) : (
                  <span className="text-slate-400">DISABLED</span>
                )}
              </span>
            </label>
          </div>

          <div className="max-w-md space-y-1.5 text-xs">
            <label className="font-bold text-slate-700">COD Fee Percentage (%)</label>
            <div className="relative">
              <input
                type="number"
                min="0"
                max="10"
                step="0.1"
                value={currentSettings.codFeePercentage ?? 2}
                onChange={(e) => handleChange('codFeePercentage', Math.min(10, Math.max(0, parseFloat(e.target.value) || 0)))}
                className="w-full pl-4 pr-8 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs font-mono focus:bg-white focus:ring-2 focus:ring-brand-500 outline-none"
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold">%</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Charged on the order total after discounts and rounded to whole rupees. Maximum 10%.
            </p>
          </div>
        </div>

        {/* Submit Actions */}
        <div className="flex items-center justify-end gap-4 pt-4">
          <button
            type="submit"
            disabled={isSaving}
            className="px-6 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs shadow-sm transition-colors flex items-center gap-2 disabled:opacity-50"
          >
            {isSaving ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Saving…
              </>
            ) : (
              <>
                <Save className="w-4 h-4" /> Save changes
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
