import { atom } from 'nanostores';

const API_URL = import.meta.env.PUBLIC_API_URL || (typeof window !== 'undefined' && window.__PUBLIC_API_URL__) || 'http://localhost:6543';

const getInitialUser = () => {
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem('tradelogix_user');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Failed to load user state', e);
    }
  }
  // Default to guest state so the login page is shown
  return {
    isLoggedIn: false,
    id: null,
    name: 'Guest',
    email: '',
    role: 'guest',
    avatar: null,
  };
};

export const userStore = atom(getInitialUser());

let applyingOtherTabChange = false;

if (typeof window !== 'undefined') {
  userStore.subscribe((user) => {
    if (applyingOtherTabChange) return;
    try {
      if (user) {
        localStorage.setItem('tradelogix_user', JSON.stringify(user));
      } else {
        localStorage.removeItem('tradelogix_user');
      }
    } catch (e) {
      console.error('Failed to save user session', e);
    }
  });
}

// Set active session from authenticated response
export const setSession = (session) => {
  const userPayload = {
    isLoggedIn: true,
    id: session.userId,
    name: session.email ? session.email.split('@')[0].replace('.', ' ').toUpperCase() : 'B2B BUYER',
    email: session.email || '',
    role: session.role || 'Customer',
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    avatar: session.avatar || '',
  };
  userStore.set(userPayload);
  return userPayload;
};

// API Helpers
export const signInApi = async (email, password) => {
  const res = await fetch(`${API_URL}/auth/signin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Invalid email or password');
  }
  const json = await res.json();
  return json.data;
};

/** Number of digits in SMS OTP codes (must match OTP_LENGTH in backend otp.service.ts) */
export const OTP_LENGTH = 4;

export const sendOtpApi = async (mobileNumber) => {
  const res = await fetch(`${API_URL}/auth/otp/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobileNumber }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to send OTP');
  }
  const json = await res.json();
  return json.data;
};

export const verifyOtpApi = async (mobileNumber, code) => {
  const res = await fetch(`${API_URL}/auth/otp/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobileNumber, code }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const error = new Error(err.message || 'Failed to verify OTP');
    error.errorCode = err.errorCode;
    throw error;
  }
  const json = await res.json();
  return json.data;
};

export const verifyGstApi = async (gstin) => {
  const clean = (gstin || '').trim().toUpperCase();
  const res = await fetch(`${API_URL}/auth/gst/verify/${clean}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to verify GSTIN');
  }
  const json = await res.json();
  return json?.data || json;
};

export const registerB2bCustomerApi = async (formData) => {
  const res = await fetch(`${API_URL}/auth/b2b/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(formData),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const error = new Error(err.message || 'Failed to register customer');
    error.status = res.status;
    throw error;
  }
  const json = await res.json();
  return json.data;
};

/** Rejected applicant: send edited details for review again (same fields as registration) */
export const resubmitB2bApplicationApi = async (formData) => {
  const res = await fetch(`${API_URL}/auth/b2b/resubmit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(formData),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const error = new Error(err.message || 'Failed to resubmit your details');
    error.status = res.status;
    throw error;
  }
  const json = await res.json();
  return json.data;
};

export const loginUser = (email, password, role = 'customer') => {
  const newUser = {
    isLoggedIn: true,
    id: 'usr_cust_' + Math.floor(Math.random() * 1000),
    name: email.split('@')[0].replace('.', ' ').toUpperCase(),
    email,
    role,
    avatar: '',
  };
  userStore.set(newUser);
  return newUser;
};

/**
 * Ends this browser's session on the server too. keepalive lets the request finish even though the page
 * usually navigates away straight after logging out. It never blocks or fails the logout itself.
 */
const endServerSession = (refreshToken) => {
  if (!refreshToken || typeof fetch === 'undefined') return;
  try {
    fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // offline or blocked: the session still expires on its own after 7 days
  }
};

// Work that must run while the session is still valid, e.g. sending the last cart change (cartStore.js)
const beforeLogoutHandlers = new Set();
export const onBeforeLogout = (fn) => {
  beforeLogoutHandlers.add(fn);
  return () => beforeLogoutHandlers.delete(fn);
};

export const logoutUser = () => {
  beforeLogoutHandlers.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
  endServerSession(userStore.get()?.refreshToken);
  userStore.set({
    isLoggedIn: false,
    id: null,
    name: 'Guest',
    email: '',
    role: 'guest',
    avatar: null,
  });
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem('tradelogix_user');
      localStorage.removeItem('tradelogix_auth_token');
      // In-progress checkout (addresses) must not carry over to the next person signing in
      sessionStorage.removeItem('tradelogix_checkout_draft');
    } catch {}
  }
};

let refreshPromise = null;

// The session can't be renewed: clear it, and send admins to their login page. AdminLayout only checks
// the session on page load, so without this the portal stays open with every request failing.
const redirectToAdminLogin = () => {
  if (typeof window === 'undefined') return;
  const path = window.location.pathname;
  if (path.startsWith('/logix-portal') && !path.startsWith('/logix-portal/login')) {
    window.location.href = '/logix-portal/login';
  }
};

const isCustomerOnlyPath = (path) => ['/dashboard', '/checkout', '/orders'].some((p) => path === p || path.startsWith(`${p}/`));

// The session ended on the server (account deleted, signed out elsewhere): leave pages that need a
// login, and reload public ones so nothing signed-in, such as wholesale prices, stays on screen.
const endSession = () => {
  logoutUser();
  if (typeof window === 'undefined') return;
  const path = window.location.pathname;
  if (path.startsWith('/logix-portal')) {
    redirectToAdminLogin();
  } else if (isCustomerOnlyPath(path)) {
    window.location.href = '/login';
  } else if (!path.startsWith('/login')) {
    window.location.reload();
  }
};

const readStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem('tradelogix_user') || 'null');
  } catch {
    return null;
  }
};

// Keep this tab's session in step with the others: a refresh token works once, so a tab still holding
// the previous one would otherwise be refused and signed out.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== 'tradelogix_user' && event.key !== null) return;
    const next = getInitialUser();
    applyingOtherTabChange = true;
    userStore.set(next);
    applyingOtherTabChange = false;
    if (!next.isLoggedIn || (next.role || '').toLowerCase() !== 'admin') redirectToAdminLogin();
    if (!next.isLoggedIn && isCustomerOnlyPath(window.location.pathname)) window.location.href = '/login';
  });
}

// One tab renews at a time (the Web Locks API needs https or localhost; elsewhere the check after a
// refused refresh below covers the overlap)
const withRefreshLock = (task) =>
  typeof navigator !== 'undefined' && navigator.locks
    ? navigator.locks.request('tradelogix_token_refresh', task)
    : task();

export const refreshAccessToken = async () => {
  if (refreshPromise) {
    return refreshPromise;
  }

  // A newer token in storage than this one means another tab renewed the session: use its tokens
  const adoptNewerSession = (knownRefreshToken) => {
    const stored = readStoredUser();
    if (!stored?.isLoggedIn || !stored.accessToken || !stored.refreshToken) return null;
    if (stored.refreshToken === knownRefreshToken) return null;
    userStore.set(stored);
    return stored.accessToken;
  };

  const startingRefreshToken = userStore.get()?.refreshToken;

  refreshPromise = (async () => {
    try {
      return await withRefreshLock(async () => {
        const renewedElsewhere = adoptNewerSession(startingRefreshToken);
        if (renewedElsewhere) return renewedElsewhere;

        const currentUser = userStore.get() || (typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('tradelogix_user') || '{}') : {});
        const userId = currentUser.id || currentUser.userId;
        const refreshToken = currentUser.refreshToken;

        if (!refreshToken || !userId) {
          if (currentUser.isLoggedIn) endSession();
          throw new Error('No refresh token available');
        }

        const res = await fetch(`${API_URL}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId,
            refreshToken,
          }),
        });

        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            const renewedMeanwhile = adoptNewerSession(refreshToken);
            if (renewedMeanwhile) return renewedMeanwhile;
            endSession();
          }
          throw new Error('Session expired. Please log in again.');
        }

        const json = await res.json();
        const tokens = json.data || json;

        const updatedUser = {
          ...currentUser,
          id: userId,
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken || refreshToken,
        };
        userStore.set(updatedUser);
        if (typeof window !== 'undefined') {
          localStorage.setItem('tradelogix_user', JSON.stringify(updatedUser));
        }

        return tokens.accessToken;
      });
    } catch (e) {
      throw e;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
};

/**
 * Ensures a valid (non-expired) access token is returned.
 * If expired or expiring within 60s, automatically refreshes it using refreshToken.
 */
export const getValidAuthToken = async () => {
  const currentUser = userStore.get() || (typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('tradelogix_user') || '{}') : {});
  let token = currentUser?.accessToken;

  if (token) {
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      const exp = payload.exp * 1000;
      if (Date.now() > exp - 60000) {
        // Expired or expiring within 60 seconds
        token = await refreshAccessToken();
      }
    } catch {
      if (currentUser?.refreshToken) {
        token = await refreshAccessToken();
      }
    }
  } else if (currentUser?.refreshToken) {
    token = await refreshAccessToken();
  }

  return token || '';
};

/**
 * Universal authenticated fetch with automatic JWT refresh on 401
 */
export const fetchWithAuth = async (url, options = {}) => {
  const currentUser = userStore.get() || (typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('tradelogix_user') || '{}') : {});
  let token = currentUser?.accessToken;

  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res = await fetch(url, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    try {
      const newToken = await refreshAccessToken();
      if (newToken) {
        headers.set('Authorization', `Bearer ${newToken}`);
        res = await fetch(url, {
          ...options,
          headers,
        });
      }
    } catch (refreshErr) {
      console.warn('Auto token refresh failed:', refreshErr);
    }
  }

  return res;
};

export const getCustomersApi = async (token, params = {}) => {
  const query = new URLSearchParams(params).toString();
  const url = `${API_URL}/customers${query ? '?' + query : ''}`;
  const activeToken = token || userStore.get()?.accessToken;

  // no-store: skip the 30s browser cache, or customers just registered, deleted or moved to another
  // status wouldn't show correctly in these lists
  let res = await fetch(url, {
    method: 'GET',
    cache: 'no-store',
    headers: {
      'Authorization': `Bearer ${activeToken}`,
      'Content-Type': 'application/json'
    }
  });

  if (res.status === 401) {
    try {
      const newToken = await refreshAccessToken();
      res = await fetch(url, {
        method: 'GET',
        cache: 'no-store',
        headers: {
          'Authorization': `Bearer ${newToken}`,
          'Content-Type': 'application/json'
        }
      });
    } catch (err) {
      console.error('Auto refresh failed on getCustomersApi', err);
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to fetch B2B customers');
  }
  const json = await res.json();
  return json.data;
};

export const updateCustomerStatusApi = async (token, customerId, statusPayload) => {
  const url = `${API_URL}/customers/${customerId}/status`;
  const activeToken = token || userStore.get()?.accessToken;

  let res = await fetch(url, {
    method: 'PATCH',
    headers: {
      'Authorization': `Bearer ${activeToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(statusPayload)
  });

  if (res.status === 401) {
    try {
      const newToken = await refreshAccessToken();
      res = await fetch(url, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${newToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(statusPayload)
      });
    } catch (err) {
      console.error('Auto refresh failed on updateCustomerStatusApi', err);
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to update customer status');
  }
  const json = await res.json();
  return json.data;
};

export const deleteCustomerApi = async (token, customerId) => {
  const url = `${API_URL}/customers/${customerId}`;
  const activeToken = token || userStore.get()?.accessToken;

  let res = await fetch(url, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${activeToken}`,
      'Content-Type': 'application/json'
    }
  });

  if (res.status === 401) {
    try {
      const newToken = await refreshAccessToken();
      res = await fetch(url, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${newToken}`,
          'Content-Type': 'application/json'
        }
      });
    } catch (err) {
      console.error('Auto refresh failed on deleteCustomerApi', err);
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to delete customer');
  }
  const json = await res.json();
  return json.data;
};

export const getCustomerByIdApi = async (token, customerId) => {
  const url = `${API_URL}/customers/${customerId}`;
  const activeToken = token || userStore.get()?.accessToken;

  let res = await fetch(url, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${activeToken}`,
      'Content-Type': 'application/json'
    }
  });

  if (res.status === 401) {
    try {
      const newToken = await refreshAccessToken();
      res = await fetch(url, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${newToken}`,
          'Content-Type': 'application/json'
        }
      });
    } catch (err) {
      console.error('Auto refresh failed on getCustomerByIdApi', err);
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to fetch customer profile');
  }
  const json = await res.json();
  return json.data;
};



// Bridge for the global API fetch wrapper in BaseLayout.astro: lets it attach the current access
// token and refresh it (via the single, de-duplicated refresh flow above) when the API returns 401.
// An idle page sends no requests, so ask the server now and then whether this session is still active.
// A 401 goes through fetchWithAuth's refresh, and endSession runs if that is refused too.
const SESSION_CHECK_INTERVAL_MS = 60 * 1000;
const checkSessionStillActive = async () => {
  const user = userStore.get();
  if (!user?.isLoggedIn || !user.accessToken || document.visibilityState !== 'visible') return;
  try {
    await fetchWithAuth(`${API_URL}/auth/session`, { cache: 'no-store' });
  } catch {
    // Offline or server restarting: try again at the next check
  }
};

if (typeof window !== 'undefined') {
  setInterval(checkSessionStillActive, SESSION_CHECK_INTERVAL_MS);
  document.addEventListener('visibilitychange', checkSessionStillActive);
  window.__tradelogixAuth = {
    getToken: () => userStore.get()?.accessToken || null,
    refresh: () => refreshAccessToken(),
  };
}

/** Authenticated JSON request with one automatic token refresh on 401; returns the response `data` */
const authedJson = async (method, url, body, fallbackError) => {
  const send = (token) =>
    fetch(url, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

  let res = await send(userStore.get()?.accessToken);
  if (res.status === 401) {
    try {
      res = await send(await refreshAccessToken());
    } catch (err) {
      console.error(`Auto refresh failed on ${method} ${url}`, err);
    }
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = Array.isArray(json.message) ? json.message.join(', ') : json.message;
    throw new Error(msg || fallbackError);
  }
  return json.data ?? json;
};

/** Admin profile: change own password. Keeps this session signed in with the newly issued tokens. */
export const changeAdminPasswordApi = async (currentPassword, newPassword) => {
  const data = await authedJson('POST', `${API_URL}/auth/logix-portal/change-password`, { currentPassword, newPassword }, 'Failed to update password');
  if (data?.accessToken) {
    userStore.set({ ...userStore.get(), accessToken: data.accessToken, refreshToken: data.refreshToken });
  }
  return data;
};

/** Admin: edit a customer's business, contact and registered-address details */
export const updateCustomerDetailsApi = (customerId, details) =>
  authedJson('PATCH', `${API_URL}/logix-portal/customers/${customerId}/details`, details, 'Failed to update customer details');

/** Admin: add (no addressId) or edit an entry in a customer's address book */
export const saveCustomerAddressAdminApi = (customerId, address, addressId) =>
  addressId
    ? authedJson('PUT', `${API_URL}/logix-portal/customers/${customerId}/addresses/${addressId}`, address, 'Failed to save address')
    : authedJson('POST', `${API_URL}/logix-portal/customers/${customerId}/addresses`, address, 'Failed to save address');
