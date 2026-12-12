import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

/**
 * Quantity box the customer can type into. It sits between the existing − / + buttons.
 * The typed number is applied on Enter or when the box loses focus, kept between `min` and `max`
 * (the stock that can still be added), and Escape puts the previous value back.
 */
export default function QuantityInput({
  value,
  max,
  min = 1,
  onCommit,
  disabled = false,
  className = '',
  maxMessage,
  ariaLabel = 'Quantity',
}) {
  const [draft, setDraft] = useState(String(value));
  const [editing, setEditing] = useState(false);
  const cancelled = useRef(false);

  // Follow outside changes (− / + buttons, tier buttons, stock clamps) while the customer isn't typing
  useEffect(() => {
    if (!editing) setDraft(String(value));
  }, [value, editing]);

  const commit = () => {
    setEditing(false);
    if (cancelled.current) {
      cancelled.current = false;
      setDraft(String(value));
      return;
    }
    const typed = parseInt(draft, 10);
    if (!Number.isFinite(typed)) {
      setDraft(String(value)); // empty box: keep what was there
      return;
    }
    let next = Math.max(min, typed);
    const limit = Number(max);
    if (Number.isFinite(limit) && limit >= min && next > limit) {
      next = limit;
      toast.warning(maxMessage ? maxMessage(limit) : `Only ${limit} available in stock.`);
    }
    setDraft(String(next));
    if (next !== Number(value)) onCommit(next);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      aria-label={ariaLabel}
      disabled={disabled}
      value={draft}
      onFocus={(e) => {
        setEditing(true);
        e.target.select();
      }}
      onChange={(e) => setDraft(e.target.value.replace(/\D/g, '').slice(0, 6))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          cancelled.current = true;
          e.currentTarget.blur();
        }
      }}
      className={`bg-transparent text-center outline-none rounded-md focus:bg-white focus:ring-2 focus:ring-brand-500 disabled:cursor-not-allowed ${className}`}
    />
  );
}
