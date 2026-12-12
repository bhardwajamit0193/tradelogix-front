import { fetchWithAuth } from '../store/authStore.js';

const STORAGE_KEY = 'tradelogix_orders_master_v2';
// localStorage: the order whose HDFC page was opened from this browser, so only its payment empties the cart
export const HDFC_CHECKOUT_KEY = 'tradelogix_hdfc_checkout';
const API_URL = import.meta.env.PUBLIC_API_URL || (typeof window !== 'undefined' && window.__PUBLIC_API_URL__) || 'http://localhost:6543';

const getStoredToken = () => {
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem('tradelogix_user');
      if (saved) {
        const u = JSON.parse(saved);
        return u.accessToken;
      }
    } catch (e) {}
  }
  return null;
};

const loadOrdersFromStorage = () => {
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.error('Failed to load orders from storage', e);
    }
  }
  return [];
};

const saveOrdersToStorage = (orders) => {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
    } catch (e) {
      console.error('Failed to save orders to storage', e);
    }
  }
};

let ordersState = loadOrdersFromStorage();

export function getOrders() {
  ordersState = loadOrdersFromStorage();
  return ordersState;
}

export function getOrderById(orderId) {
  const allOrders = getOrders();
  return allOrders.find((ord) => ord.id === orderId || ord.id === `TLX-${orderId}` || ord.id.replace('TLX-', '') === orderId);
}

export async function fetchOrderByIdApi(orderId, explicitToken) {
  if (!orderId) return null;
  const token = explicitToken || getStoredToken();
  const cleanId = String(orderId).trim();

  // Shared endpoint first: it serves customers their own orders and admins any order (by token role)
  const endpoints = [
    `${API_URL}/api/orders/${encodeURIComponent(cleanId)}`,
    `${API_URL}/orders/${encodeURIComponent(cleanId)}`,
    `${API_URL}/api/logix-portal/orders/${encodeURIComponent(cleanId)}`,
  ];

  for (const url of endpoints) {
    try {
      const res = await fetchWithAuth(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.id) {
          data.total = parseFloat(data.totalAmount || data.total || 0);
          data.subtotal = parseFloat(data.subtotal || 0);
          data.taxAmount = parseFloat(data.taxAmount || 0);
          return data;
        }
      }
    } catch (e) {}
  }

  // Fallback: fetch all orders and search by ID
  try {
    const all = await fetchOrdersApi(token);
    const possible = [
      cleanId,
      cleanId.replace('TLX-', ''),
      cleanId.replace('TLX-ORD-', ''),
      `TLX-${cleanId}`,
      `TLX-ORD-${cleanId}`,
    ];
    const found = all.find((o) => possible.some((p) => o.id === p || o.id.replace('TLX-ORD-', '') === p.replace('TLX-ORD-', '')));
    if (found) {
      found.total = parseFloat(found.totalAmount || found.total || 0);
      found.subtotal = parseFloat(found.subtotal || 0);
      found.taxAmount = parseFloat(found.taxAmount || 0);
      return found;
    }
  } catch (err) {}

  return getOrderById(cleanId);
}

export async function fetchOrdersApi(explicitToken) {
  const token = explicitToken || getStoredToken();
  // Shared endpoint first: customers get their own orders, admins get all orders (by token role)
  const endpoints = [
    `${API_URL}/api/orders`,
    `${API_URL}/orders`,
    `${API_URL}/api/logix-portal/orders`,
  ];

  for (const url of endpoints) {
    try {
      const res = await fetchWithAuth(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        const rawList = Array.isArray(data) ? data : (data.data || []);
        const list = rawList.map((ord) => ({
          ...ord,
          total: parseFloat(ord.totalAmount || ord.total || 0),
          subtotal: parseFloat(ord.subtotal || 0),
          taxAmount: parseFloat(ord.taxAmount || 0),
        }));
        saveOrdersToStorage(list);
        ordersState = list;
        return list;
      }
    } catch (e) {}
  }
  return getOrders();
}

export async function createOrder({
  customerName,
  customerEmail,
  customerMobile,
  companyName,
  gstin,
  shippingAddress,
  billingAddress,
  isBillingSameAsShipping = false,
  orderRemarks = '',
  paymentMethod = 'COD',
  paymentStatus = 'Pending',
  payWithCard = false,
  offlineUtrNumber = '',
  partialOnlineAmount = 0,
  partialCodAmount = 0,
  razorpayPaymentId = null,
  razorpayOrderId = null,
  couponCode = null,
  discountAmount = 0,
  items = [],
  subtotal = 0,
  taxAmount = 0,
  shippingCharge = 0,
  total = 0,
  token = null,
}) {
  const authToken = token || getStoredToken();
  const currentOrders = getOrders();
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const localOrderId = `TLX-ORD-${randomSuffix}`;

  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const localOrder = {
    id: localOrderId,
    customerName: customerName || shippingAddress?.name || 'Customer',
    customerEmail: customerEmail || shippingAddress?.email || '',
    customerMobile: customerMobile || shippingAddress?.phone || '',
    companyName: companyName || '',
    gstin: gstin || '',
    date: dateStr,
    createdAt: now.toISOString(),
    subtotal: subtotal || (total ? total * 0.847 : 0),
    taxAmount: taxAmount || (total ? total * 0.153 : 0),
    shippingCharge: shippingCharge || 0,
    total: total,
    couponCode: couponCode || null,
    discountAmount: parseFloat(discountAmount) || 0,
    status: paymentMethod === 'Razorpay' && paymentStatus === 'Paid' ? 'Processing' : 'Pending',
    fulfillmentStatus: paymentMethod === 'Razorpay' && paymentStatus === 'Paid' ? 'Processing' : 'Pending',
    paymentMethod,
    paymentStatus,
    razorpayOrderId,
    razorpayPaymentId,
    offlineUtrNumber: offlineUtrNumber || null,
    isOfflineVerified: false,
    offlineVerifiedAt: null,
    partialOnlineAmount: partialOnlineAmount || 0,
    partialCodAmount: partialCodAmount || 0,
    isPartialBalanceCollected: false,
    partialBalanceCollectedAt: null,
    orderRemarks: orderRemarks || null,
    shippingAddress: shippingAddress || null,
    billingAddress: isBillingSameAsShipping ? shippingAddress : billingAddress,
    isBillingSameAsShipping,
    itemsCount: items.reduce((acc, i) => acc + (i.quantity || i.qty || 1), 0),
    items: items.map((i, idx) => ({
      id: i.id || `item-gen-${idx}`,
      name: i.name || i.title || 'Product Item',
      sku: i.sku || `SKU-${idx + 1}`,
      qty: i.quantity || i.qty || 1,
      price: i.price || 0,
    })),
  };

  // Attempt to save to PostgreSQL database
  try {
    const payload = {
      paymentMethod,
      // "Credit / Debit Card" option: the server adds the card fee and the Razorpay popup offers cards only
      ...(payWithCard ? { payWithCard: true } : {}),
      shippingAddress: localOrder.shippingAddress,
      billingAddress: localOrder.billingAddress,
      isBillingSameAsShipping: localOrder.isBillingSameAsShipping,
      orderRemarks: localOrder.orderRemarks,
      offlineUtrNumber: localOrder.offlineUtrNumber,
      partialOnlineAmount: localOrder.partialOnlineAmount,
      partialCodAmount: localOrder.partialCodAmount,
      couponCode: localOrder.couponCode,
      discountAmount: localOrder.discountAmount,
      items: items.map((it) => ({
        productId: it.id,
        quantity: it.quantity || it.qty || 1,
        unitPrice: it.price || 0,
      })),
    };

    const res = await fetchWithAuth(`${API_URL}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify(payload),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      // Server rejected the order (e.g. out of stock): surface it instead of faking a local order
      throw new Error(json.message || 'Could not place your order. Please try again.');
    }
    const dbOrder = json.data || json; // responses are wrapped as { success, data }
    const finalOrder = {
      ...localOrder,
      id: dbOrder.id || localOrder.id,
      total: parseFloat(dbOrder.totalAmount) || localOrder.total,
      subtotal: parseFloat(dbOrder.subtotal) || localOrder.subtotal,
      taxAmount: parseFloat(dbOrder.taxAmount) || localOrder.taxAmount,
      couponCode: dbOrder.couponCode || localOrder.couponCode,
      discountAmount: parseFloat(dbOrder.discountAmount) || localOrder.discountAmount,
      // "Pay by Card" surcharge; also tells the Razorpay popup to offer cards only
      paymentFee: parseFloat(dbOrder.paymentFee) || 0,
      status: dbOrder.status || localOrder.status,
      fulfillmentStatus: dbOrder.fulfillmentStatus || localOrder.fulfillmentStatus,
      paymentStatus: dbOrder.paymentStatus || localOrder.paymentStatus,
      razorpayOrderId: dbOrder.razorpayOrderId || null,
      razorpayPaymentId: null,
      // Online payments: details for opening Razorpay Checkout against the server-created order
      razorpayCheckout: dbOrder.razorpayCheckout || null,
      // HDFC payments: { paymentUrl, expiresAt } of the bank page to open
      hdfcCheckout: dbOrder.hdfcCheckout || null,
    };

    // Online checkouts are not orders until paid (the server keeps them pending): cache only real orders
    if (!dbOrder.pendingPayment) {
      const updated = [finalOrder, ...currentOrders.filter((o) => o.id !== finalOrder.id)];
      ordersState = updated;
      saveOrdersToStorage(updated);
    }
    return finalOrder;
  } catch (e) {
    if (e instanceof TypeError) {
      // Network failure: the order was not saved anywhere, so don't pretend it was
      throw new Error('Could not reach the server. Please check your connection and try again.');
    }
    throw e;
  }
}

/** Confirms a Razorpay payment server-side (signature verification). Returns the updated order. */
export async function verifyRazorpayPaymentApi({ orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature }) {
  const res = await fetchWithAuth(`${API_URL}/api/orders/payment-verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json.message || 'Payment verification failed');
  }
  const order = json.data || json;
  cachePaidOrder(order);
  return order;
}

/** The order is created on payment, so it may not be cached yet */
function cachePaidOrder(order) {
  if (!order?.id) return;
  const current = getOrders();
  const next = current.some((o) => o.id === order.id)
    ? current.map((o) => (o.id === order.id ? { ...o, ...order } : o))
    : [order, ...current];
  ordersState = next;
  saveOrdersToStorage(next);
}

/**
 * Asks the server (which asks HDFC) how a payment stands: { state: 'paid' | 'pending' | 'failed' | 'not_paid', order }.
 * A thrown error carries the HTTP status, so the page can tell "try again" from "not yours".
 */
export async function checkHdfcPaymentApi(orderId) {
  const res = await fetchWithAuth(`${API_URL}/api/orders/${encodeURIComponent(orderId)}/hdfc-status`, { method: 'POST' });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.message || 'Could not check the payment');
    err.status = res.status;
    throw err;
  }
  const result = json.data || json;
  if (result.state === 'paid') cachePaidOrder(result.order);
  return result;
}

export async function updateOrderStatus(orderId, newStatus, extraData = {}) {
  const token = getStoredToken();
  const currentOrders = getOrders();
  const updated = currentOrders.map((ord) =>
    ord.id === orderId
      ? {
          ...ord,
          status: newStatus,
          fulfillmentStatus: newStatus,
          ...extraData,
          updatedAt: new Date().toISOString(),
        }
      : ord
  );
  ordersState = updated;
  saveOrdersToStorage(updated);

  let res;
  try {
    res = await fetchWithAuth(`${API_URL}/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ status: newStatus, ...extraData }),
    });
  } catch (e) {
    // Network failure: keep the optimistic local update (offline-first behaviour)
    console.warn('Status API update failed', e);
    return updated;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Server rejected the change (e.g. order already cancelled): roll back and surface the reason
    ordersState = currentOrders;
    saveOrdersToStorage(currentOrders);
    throw new Error(data.message || 'Failed to update order status');
  }
  return updated.map((o) => (o.id === orderId ? { ...o, ...(data.data || data) } : o));
}

const replaceOrderInStore = (order) => {
  if (!order?.id) return;
  const next = getOrders().map((o) => (o.id === order.id ? { ...o, ...order } : o));
  ordersState = next;
  saveOrdersToStorage(next);
};

const postAdminOrderAction = async (url, method, body, fallbackError) => {
  const res = await fetchWithAuth(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || fallbackError);
  }
  const order = data.data || data;
  replaceOrderInStore(order);
  return order;
};

/**
 * Cancel an order (admin).
 * cancellationType: 'PAYMENT_FAILED' (no refund) | 'CUSTOMER_REQUEST' (refund of the paid amount)
 * Returns the updated order.
 */
export async function cancelOrderApi(orderId, { cancellationType, cancelReason, refundAmount, restock = true }) {
  return postAdminOrderAction(
    `${API_URL}/api/logix-portal/orders/${encodeURIComponent(orderId)}/cancel`,
    'POST',
    {
      cancellationType,
      cancelReason,
      restock,
      ...(refundAmount !== undefined && refundAmount !== '' ? { refundAmount: Number(refundAmount) } : {}),
    },
    'Failed to cancel order',
  );
}

/** Record a completed manual refund (admin). Returns the updated order. */
export async function processRefundApi(orderId, { refundAmount, refundMethod, refundReference, refundNotes }) {
  return postAdminOrderAction(
    `${API_URL}/api/logix-portal/orders/${encodeURIComponent(orderId)}/refund`,
    'PATCH',
    { refundAmount: Number(refundAmount), refundMethod, refundReference, refundNotes },
    'Failed to record refund',
  );
}

/**
 * Optimistic admin update: apply locally, call the API, roll back and throw if the server rejects it.
 * Network failures keep the local change (offline-first, matching the rest of this module).
 */
async function applyAdminOrderUpdate(orderId, patchFn, path, body, errorMessage) {
  const previous = getOrders();
  const now = new Date().toISOString();
  const updated = previous.map((ord) => (ord.id === orderId ? { ...ord, ...patchFn(ord), updatedAt: now } : ord));
  ordersState = updated;
  saveOrdersToStorage(updated);

  let res;
  try {
    res = await fetchWithAuth(`${API_URL}${path}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (e) {
    console.warn(errorMessage, e);
    return updated;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    ordersState = previous;
    saveOrdersToStorage(previous);
    throw new Error(data.message || errorMessage);
  }
  return updated.map((o) => (o.id === orderId ? { ...o, ...(data.data || data) } : o));
}

export async function updateOrderUtr(orderId, offlineUtrNumber = '') {
  return applyAdminOrderUpdate(
    orderId,
    () => ({ offlineUtrNumber }),
    `/orders/${orderId}/utr`,
    { offlineUtrNumber },
    'Failed to update Bank UTR number',
  );
}

export async function verifyOfflinePayment(orderId, adminNotes = '', offlineUtrNumber = '') {
  return applyAdminOrderUpdate(
    orderId,
    (ord) => ({
      paymentStatus: 'Paid (Verified NEFT)',
      isOfflineVerified: true,
      offlineVerifiedAt: new Date().toISOString(),
      status: ord.status === 'Pending' ? 'Processing' : ord.status,
      fulfillmentStatus: ord.fulfillmentStatus === 'Pending' ? 'Processing' : ord.fulfillmentStatus,
      adminNotes: adminNotes || ord.adminNotes,
      offlineUtrNumber: offlineUtrNumber || ord.offlineUtrNumber,
    }),
    `/orders/${orderId}/verify-offline`,
    { adminNotes, offlineUtrNumber },
    'Failed to verify offline payment',
  );
}

export async function collectPartialBalance(orderId, notes = '') {
  return applyAdminOrderUpdate(
    orderId,
    (ord) => ({
      paymentStatus: 'Fully Paid (COD Cleared)',
      isPartialBalanceCollected: true,
      partialBalanceCollectedAt: new Date().toISOString(),
      adminNotes: notes || ord.adminNotes,
    }),
    `/orders/${orderId}/collect-partial-balance`,
    { notes },
    'Failed to record COD balance collection',
  );
}

export async function uploadOrderInvoicePdfApi(orderId, file, explicitToken) {
  const token = explicitToken || getStoredToken();
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetchWithAuth(`${API_URL}/orders/${orderId}/invoice-upload`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to upload invoice PDF');
  }
  const data = await res.json();
  return data.data || data;
}

export async function updateOrderInvoicePdfApi(orderId, invoicePdfUrl, invoiceNumber, explicitToken) {
  const token = explicitToken || getStoredToken();
  const res = await fetchWithAuth(`${API_URL}/orders/${orderId}/invoice-pdf`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ invoicePdfUrl, invoiceNumber }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to update invoice details');
  }
  const data = await res.json();
  return data.data || data;
}
