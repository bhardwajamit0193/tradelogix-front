import React, { useEffect, useState } from 'react';
import { toIndianDigits, isValidIndianMobile } from '../../utils/phone.js';

/** Value reported to the parent: "91" + 10 digits once complete, otherwise the bare partial digits */
const toEmitted = (digits) => (digits.length === 10 ? `91${digits}` : digits);

/** Strip classes this component owns (border, rounding, shadow, ring, background) from caller classes */
const stripOwned = (cls) => cls.replace(/(?:^|\s)(?:[\w-]+:)*!?(?:border|rounded|shadow|ring|bg)(?:-\S*)?/g, ' ');
const pickBackground = (cls) => (cls.match(/(?:^|\s)(!?bg-\S+)/) || [])[1] || 'bg-white';

/**
 * India-only phone input: fixed +91 prefix and a strict 10-digit mobile number.
 * `value` / `onChange` use the stored format "91XXXXXXXXXX"; while incomplete the parent
 * receives the bare digits typed so far, which never pass isValidIndianMobile.
 */
export default function PhoneInputField({
  value = '',
  onChange,
  disabled = false,
  required = false,
  inputClass = '',
  containerClass = '',
  placeholder = '98765 43210',
  id,
  name,
  autoFocus = false,
}) {
  const [digits, setDigits] = useState(() => toIndianDigits(value));
  const [touched, setTouched] = useState(false);

  // Follow external value changes (form reset, profile load) without fighting the user's typing
  useEffect(() => {
    if ((value || '') !== toEmitted(digits)) setDigits(toIndianDigits(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const update = (next) => {
    setDigits(next);
    onChange?.(toEmitted(next));
  };

  // Typing keeps the first 10 digits; pasting also strips a +91 / 0 prefix
  const handleChange = (e) => update(e.target.value.replace(/\D/g, '').slice(0, 10));
  const handlePaste = (e) => {
    e.preventDefault();
    update(toIndianDigits(e.clipboardData.getData('text')));
  };

  const showError = touched && digits.length > 0 && !isValidIndianMobile(digits);
  const callerInput = inputClass || 'h-11 text-xs font-medium';

  return (
    <div className={containerClass || 'w-full'}>
      <div
        className={`flex w-full items-stretch overflow-hidden rounded-xl border transition-all ${pickBackground(callerInput)} ${
          showError
            ? 'border-rose-400 focus-within:ring-4 focus-within:ring-rose-500/10'
            : 'border-slate-300 focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/10'
        } ${disabled ? 'opacity-60' : ''}`}
      >
        <span className="inline-flex items-center px-3 border-r border-slate-200 bg-slate-50 text-xs font-bold text-slate-600 select-none">
          +91
        </span>
        <input
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          id={id}
          name={name}
          value={digits}
          onChange={handleChange}
          onPaste={handlePaste}
          onBlur={() => setTouched(true)}
          disabled={disabled}
          required={required}
          autoFocus={autoFocus}
          placeholder={placeholder}
          pattern="[6-9][0-9]{9}"
          title="Enter a 10-digit Indian mobile number"
          aria-invalid={showError || undefined}
          className={`${stripOwned(callerInput)} w-full min-w-0 flex-1 bg-transparent border-0 px-3 outline-none focus:outline-none focus:ring-0`}
        />
      </div>
      {showError && (
        <p className="mt-1 text-[11px] font-medium text-rose-600">Enter a valid 10-digit mobile number starting with 6-9.</p>
      )}
    </div>
  );
}
