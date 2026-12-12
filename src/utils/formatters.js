// Centralized currency formatting utility for TradeLogix

export const CURRENCY_SYMBOL = '₹';

/**
 * Formats a numerical price or string into a formatted currency string (e.g., ₹299.99)
 * @param {number|string} amount
 * @returns {string} Formatted currency string
 */
export function formatPrice(amount) {
  const num = typeof amount === 'number' ? amount : parseFloat(amount) || 0;
  return `${CURRENCY_SYMBOL}${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * Formats large sales figures into k notation with currency (e.g., ₹18.2k)
 * @param {number} amount
 * @returns {string} Formatted compact currency string
 */
export function formatCompactPrice(amount) {
  const num = typeof amount === 'number' ? amount : parseFloat(amount) || 0;
  if (num >= 1000) {
    return `${CURRENCY_SYMBOL}${(num / 1000).toFixed(1)}k`;
  }
  return `${CURRENCY_SYMBOL}${num.toFixed(2)}`;
}

/**
 * When an order was placed, in India time: "12/12/26, 3:37 PM" (dd/mm/yy, 12-hour clock).
 * Uses createdAt; the server's `date` field is UTC, so it is only a fallback.
 */
export function formatOrderDate(order) {
  const raw = order?.createdAt;
  const d = raw ? new Date(raw) : null;
  if (!d || Number.isNaN(d.getTime())) return order?.date || 'Recent';
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
      .formatToParts(d)
      .map(({ type, value }) => [type, value]),
  );
  return `${p.day}/${p.month}/${p.year}, ${p.hour}:${p.minute} ${String(p.dayPeriod).toUpperCase()}`;
}
