const GST_SETTINGS_STORAGE_KEY = 'tradelogix_gst_api_settings_v1';
const API_URL = import.meta.env.PUBLIC_API_URL || (typeof window !== 'undefined' && window.__PUBLIC_API_URL__) || 'http://localhost:6543';

export const DEFAULT_GST_API_SETTINGS = {
  enabled: true,
  clientId: '',
  secretKey: '',
  apiEndpoint: 'https://www.gstinapi.in/v1/gstin',
  apiVersion: '1.0',
  environment: 'production', // 'sandbox' | 'production'
};

export function normalizeGstSettings(data) {
  if (!data || typeof data !== 'object') return { ...DEFAULT_GST_API_SETTINGS };
  const raw = data.data && typeof data.data === 'object' ? data.data : data;
  return {
    enabled: raw.enabled !== undefined ? Boolean(raw.enabled) : true,
    clientId: raw.clientId ?? '',
    secretKey: raw.secretKey ?? '',
    apiEndpoint: raw.apiEndpoint ?? 'https://www.gstinapi.in/v1/gstin',
    apiVersion: raw.apiVersion ?? '1.0',
    environment: raw.environment ?? 'production',
  };
}

export function getGstApiSettings() {
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(GST_SETTINGS_STORAGE_KEY);
      if (saved) {
        return normalizeGstSettings(JSON.parse(saved));
      }
    } catch (e) {
      console.error('Failed to read GST API settings from localStorage', e);
    }
  }
  return { ...DEFAULT_GST_API_SETTINGS };
}

export function saveGstApiSettings(newSettings) {
  const merged = normalizeGstSettings(newSettings);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(GST_SETTINGS_STORAGE_KEY, JSON.stringify(merged));
      window.dispatchEvent(new CustomEvent('tradelogix_gst_api_settings_updated', { detail: merged }));
    } catch (e) {
      console.error('Failed to save GST API settings to localStorage', e);
    }
  }
  return merged;
}

/**
 * Fetch Admin GST API Settings
 */
export async function fetchAdminGstApiSettingsApi(token) {
  try {
    const endpoints = [
      `${API_URL}/api/logix-portal/settings/gst-api`,
      `${API_URL}/logix-portal/settings/gst-api`,
      `${API_URL}/api/settings/gst-api`,
    ];
    for (const url of endpoints) {
      try {
        const res = await fetch(url, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const data = await res.json();
          if (data) {
            return saveGstApiSettings(data);
          }
        }
      } catch (err) { }
    }
  } catch (e) {
    console.warn('GST API settings fetch fallback to local cache', e);
  }
  return getGstApiSettings();
}

/**
 * Update Admin GST API Settings
 */
export async function updateGstApiSettingsApi(token, settingsPayload) {
  const saved = saveGstApiSettings(settingsPayload);
  try {
    const endpoints = [
      `${API_URL}/api/logix-portal/settings/gst-api`,
      `${API_URL}/logix-portal/settings/gst-api`,
      `${API_URL}/api/settings/gst-api`,
    ];
    for (const url of endpoints) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(saved),
        });
        if (res.ok) {
          const data = await res.json();
          if (data) {
            return saveGstApiSettings(data);
          }
        }
      } catch (err) { }
    }
  } catch (e) {
    console.warn('Failed to sync GST API settings to remote, saved locally', e);
  }
  return saved;
}

/**
 * Test GST API Connection / Lookup GSTIN
 */
export async function testGstApiConnection(token, { clientId, secretKey, apiEndpoint, gstin }) {
  const cleanGst = (gstin || '06AAAFCI1307N1ZM').trim().toUpperCase();
  const endpoint = (apiEndpoint || 'https://www.gstinapi.in/v1/gstin').trim();
  const consent = undefined;
  const endpoints = [
    `${API_URL}/api/logix-portal/settings/gst-api/test`,
    `${API_URL}/logix-portal/settings/gst-api/test`,
    `${API_URL}/api/settings/gst-api/test`,
  ];

  let lastError = 'Failed to connect to GST verification service';

  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ clientId, secretKey, apiEndpoint: endpoint, gstin: cleanGst, consent: consent }),
      });

      const resData = await res.json().catch(() => null);
      if (res.ok && resData) {
        return resData;
      }
      if (resData?.message) {
        lastError = resData.message;
      }
    } catch (err) {
      lastError = err.message || lastError;
    }
  }

  // Fallback to public auth verification endpoint if admin test endpoint is unreachable
  try {
    const authRes = await fetch(`${API_URL}/auth/gst/verify/${cleanGst}`);
    const authData = await authRes.json().catch(() => null);
    if (authRes.ok && (authData?.valid || authData?.success)) {
      const payload = authData.data || authData;
      return {
        success: true,
        message: 'GSTIN successfully verified via backend proxy',
        data: payload,
      };
    }
    if (authData?.message) {
      lastError = authData.message;
    }
  } catch (err) { }

  return {
    success: false,
    message: lastError,
  };
}
