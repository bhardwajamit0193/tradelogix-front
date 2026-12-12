import { fetchWithAuth } from '../store/authStore.js';

const SETTINGS_STORAGE_KEY = 'tradelogix_payment_settings_v1';
const API_URL = import.meta.env.PUBLIC_API_URL || (typeof window !== 'undefined' && window.__PUBLIC_API_URL__) || 'http://localhost:6543';

export const DEFAULT_PAYMENT_SETTINGS = {
  razorpayEnabled: true,
  razorpayKeyId: '',
  razorpayKeySecret: '',
  offlineTransferEnabled: true,
  bankBeneficiaryName: '',
  bankAccountNumber: '',
  bankIfscCode: '',
  bankName: '',
  bankBranch: '',
  bankAccountType: '',
  codEnabled: false,
  codMinLimit: 0,
  codMaxLimit: 50000,
  partialCodEnabled: true,
  partialCodPercentage: 10,
  cardFeeEnabled: false,
  cardFeePercentage: 2,
  codFeeEnabled: false,
  codFeePercentage: 2,
  hdfcEnabled: false,
  partialCodGateway: 'Razorpay',
};

export function normalizeSettings(data) {
  if (!data || typeof data !== 'object') return { ...DEFAULT_PAYMENT_SETTINGS };
  const raw = data.data && typeof data.data === 'object' ? data.data : data;
  return {
    razorpayEnabled: raw.razorpayEnabled !== undefined ? Boolean(raw.razorpayEnabled) : true,
    razorpayKeyId: raw.razorpayKeyId ?? '',
    // The server never returns the secret; the form only shows whether one is saved
    razorpayKeySecret: '',
    razorpayKeySecretSet: Boolean(raw.razorpayKeySecretSet),
    offlineTransferEnabled: raw.offlineTransferEnabled !== undefined ? Boolean(raw.offlineTransferEnabled) : true,
    bankBeneficiaryName: raw.bankBeneficiaryName ?? '',
    bankAccountNumber: raw.bankAccountNumber ?? '',
    bankIfscCode: raw.bankIfscCode ?? '',
    bankName: raw.bankName ?? '',
    bankBranch: raw.bankBranch ?? '',
    bankAccountType: raw.bankAccountType ?? '',
    codEnabled: raw.codEnabled !== undefined ? Boolean(raw.codEnabled) : false,
    codMinLimit: parseFloat(raw.codMinLimit) || 0,
    codMaxLimit: parseFloat(raw.codMaxLimit) || 50000,
    partialCodEnabled: raw.partialCodEnabled !== undefined ? Boolean(raw.partialCodEnabled) : true,
    partialCodPercentage: parseFloat(raw.partialCodPercentage) || 10,
    cardFeeEnabled: raw.cardFeeEnabled === true,
    cardFeePercentage: raw.cardFeePercentage !== undefined && raw.cardFeePercentage !== null ? parseFloat(raw.cardFeePercentage) || 0 : 2,
    codFeeEnabled: raw.codFeeEnabled === true,
    codFeePercentage: raw.codFeePercentage !== undefined && raw.codFeePercentage !== null ? parseFloat(raw.codFeePercentage) || 0 : 2,
    hdfcEnabled: raw.hdfcEnabled === true,
    partialCodGateway: raw.partialCodGateway === 'HDFC' ? 'HDFC' : 'Razorpay',
    // Read-only, from the server: test mode, and (admin only) what is still missing in its setup
    hdfcSandbox: raw.hdfcSandbox === true,
    hdfcSetupProblems: Array.isArray(raw.hdfcSetupProblems) ? raw.hdfcSetupProblems : null,
  };
}

export function getPaymentSettings() {
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (saved) {
        return normalizeSettings(JSON.parse(saved));
      }
    } catch (e) {
      console.error('Failed to read payment settings', e);
    }
  }
  return { ...DEFAULT_PAYMENT_SETTINGS };
}

export function savePaymentSettings(newSettings) {
  const merged = normalizeSettings(newSettings);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ ...merged, razorpayKeySecret: '' }));
      window.dispatchEvent(new CustomEvent('tradelogix_payment_settings_updated', { detail: merged }));
    } catch (e) {
      console.error('Failed to save payment settings', e);
    }
  }
  return merged;
}

/**
 * Public Storefront Payment Options (Checkout Page)
 * Uses public endpoint which never returns the secret key.
 */
export async function fetchPaymentSettingsApi() {
  try {
    const endpoints = [
      `${API_URL}/api/payment-options`,
      `${API_URL}/api/settings/payments`,
      `${API_URL}/settings/payments`,
      `/api/settings/payments`,
    ];
    for (const url of endpoints) {
      try {
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          if (data) {
            return savePaymentSettings(data);
          }
        }
      } catch (err) {}
    }
  } catch (e) {
    console.warn('Storefront payment options fetch fallback to local cache', e);
  }
  return getPaymentSettings();
}

/**
 * Admin Payment Settings (Admin Settings Dashboard)
 */
export async function fetchAdminPaymentSettingsApi() {
  const res = await fetchWithAuth(`${API_URL}/api/logix-portal/settings/payments`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Failed to load payment settings');
  }
  return savePaymentSettings(data);
}

export async function updatePaymentSettingsApi(settingsPayload) {
  const payload = { ...settingsPayload };
  delete payload.razorpayKeySecretSet;
  delete payload.hdfcSandbox;
  delete payload.hdfcSetupProblems;
  // Blank secret = keep the saved one (the server only overwrites it when a new value is sent)
  if (!payload.razorpayKeySecret) delete payload.razorpayKeySecret;

  const res = await fetchWithAuth(`${API_URL}/api/logix-portal/settings/payments`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Failed to save payment settings');
  }
  return savePaymentSettings(data);
}
