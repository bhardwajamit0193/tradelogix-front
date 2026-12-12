// India-only phone helpers. Numbers are stored as country code + 10 digits ("919876543210"),
// matching the backend's canonical format (backend/src/common/phone.ts).

export const INDIA_COUNTRY_CODE = '91';

/** The 10-digit national number from any input ("+91 98765 43210", "09876543210", "919876543210") */
export function toIndianDigits(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length > 10 && (digits.startsWith(INDIA_COUNTRY_CODE) || digits.startsWith('0'))) {
    return digits.slice(-10);
  }
  return digits.slice(0, 10);
}

/** Stored format: "91" + 10 digits, or '' when empty */
export function toStoredIndianPhone(value) {
  const digits = toIndianDigits(value);
  return digits ? `${INDIA_COUNTRY_CODE}${digits}` : '';
}

/** Valid Indian mobile: exactly 10 digits starting with 6-9 */
export function isValidIndianMobile(value) {
  return /^[6-9]\d{9}$/.test(toIndianDigits(value));
}

/** Display format: "+91 98765 43210" (falls back to the raw value if it isn't a 10-digit number) */
export function formatIndianPhone(value) {
  const digits = toIndianDigits(value);
  if (digits.length !== 10) return value ? String(value) : '';
  return `+${INDIA_COUNTRY_CODE} ${digits.slice(0, 5)} ${digits.slice(5)}`;
}
