import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { X, Link2, Check, MoreHorizontal } from 'lucide-react';

const ANIMATION_MS = 200;

// Brand marks (lucide-react doesn't ship current X / WhatsApp logos)
const FacebookIcon = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M24 12.07C24 5.41 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.04V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.5c-1.5 0-1.96.93-1.96 1.89v2.26h3.32l-.53 3.5h-2.8V24C19.62 23.1 24 18.1 24 12.07Z" />
  </svg>
);

const XLogoIcon = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.66l-5.21-6.82-5.97 6.82H1.67l7.73-8.84L1.25 2.25h6.83l4.71 6.23 5.45-6.23Zm-1.16 17.52h1.83L7.08 4.13H5.12l11.96 15.64Z" />
  </svg>
);

const WhatsAppIcon = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Zm-5.42 7.4h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.9-9.88a9.83 9.83 0 0 1 9.88 9.9c0 5.45-4.44 9.88-9.89 9.88Zm8.41-18.3A11.81 11.81 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.89 0-3.18-1.24-6.17-3.48-8.42Z" />
  </svg>
);

const openShareWindow = (url) => {
  // Popup on desktop, new tab on mobile (popups are blocked or awkward there)
  const isDesktop = window.matchMedia('(min-width: 640px)').matches;
  const win = window.open(url, '_blank', isDesktop ? 'width=600,height=560' : undefined);
  // Sever the opener link manually ("noopener" in features makes some browsers ignore the size)
  if (win) win.opener = null;
};

const copyToClipboard = async (text) => {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  // Fallback for non-HTTPS origins (e.g. LAN testing)
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  if (!ok) throw new Error('Copy failed');
};

/**
 * Share sheet: bottom sheet on mobile, centered dialog on desktop.
 * Props: isOpen, onClose, url, title (used as share text)
 */
export default function ShareModal({ isOpen, onClose, url, title = '' }) {
  const [rendered, setRendered] = useState(isOpen);
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  const closeBtnRef = useRef(null);
  const lastFocusedRef = useRef(null);

  // Mount -> animate in; animate out -> unmount
  useEffect(() => {
    if (isOpen) {
      lastFocusedRef.current = document.activeElement;
      setRendered(true);
      const raf = requestAnimationFrame(() => requestAnimationFrame(() => setVisible(true)));
      return () => cancelAnimationFrame(raf);
    }
    setVisible(false);
    const timer = setTimeout(() => setRendered(false), ANIMATION_MS);
    return () => clearTimeout(timer);
  }, [isOpen]);

  // Esc to close, lock page scroll, manage focus
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    const focusTimer = setTimeout(() => closeBtnRef.current?.focus(), 50);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
      clearTimeout(focusTimer);
      lastFocusedRef.current?.focus?.();
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  if (!rendered || typeof document === 'undefined') return null;

  const shareUrl = url || window.location.href;
  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedText = encodeURIComponent(title);

  const handleCopy = async () => {
    try {
      await copyToClipboard(shareUrl);
      setCopied(true);
      toast.success('Link copied to clipboard');
    } catch {
      toast.error('Could not copy link. Please copy it manually.');
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title, text: title, url: shareUrl });
        onClose();
      } catch (e) {
        // AbortError = user dismissed the system sheet; not an error
        if (e?.name !== 'AbortError') toast.error('Sharing failed. Please try another option.');
      }
      return;
    }
    // Browsers without the Web Share API (e.g. desktop Firefox): fall back to copying
    await handleCopy();
    toast.info('More apps sharing isn’t supported in this browser — link copied instead.');
  };

  const options = [
    {
      key: 'copy',
      label: copied ? 'Copied!' : 'Copy Link',
      icon: copied ? <Check className="w-6 h-6" /> : <Link2 className="w-6 h-6" />,
      className: copied
        ? 'bg-emerald-500 text-white'
        : 'bg-slate-100 text-slate-700 group-hover:bg-slate-200',
      onClick: handleCopy,
    },
    {
      key: 'facebook',
      label: 'Facebook',
      icon: <FacebookIcon className="w-6 h-6" />,
      className: 'bg-[#1877F2] text-white group-hover:brightness-110',
      onClick: () => openShareWindow(`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`),
    },
    {
      key: 'x',
      label: 'X',
      icon: <XLogoIcon className="w-5 h-5" />,
      className: 'bg-black text-white group-hover:bg-slate-800',
      onClick: () => openShareWindow(`https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedText}`),
    },
    {
      key: 'whatsapp',
      label: 'WhatsApp',
      icon: <WhatsAppIcon className="w-6 h-6" />,
      className: 'bg-[#25D366] text-white group-hover:brightness-105',
      onClick: () => openShareWindow(`https://wa.me/?text=${encodeURIComponent(title ? `${title} ${shareUrl}` : shareUrl)}`),
    },
    {
      key: 'more',
      label: 'More Apps',
      icon: <MoreHorizontal className="w-6 h-6" />,
      className: 'bg-slate-100 text-slate-700 group-hover:bg-slate-200',
      onClick: handleNativeShare,
    },
  ];

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4"
      role="presentation"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className={`absolute inset-0 bg-slate-900/50 backdrop-blur-[2px] transition-opacity duration-200 motion-reduce:transition-none ${visible ? 'opacity-100' : 'opacity-0'}`}
        aria-hidden="true"
      />

      {/* Panel: slides up on mobile, scales in on desktop */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-title"
        className={`relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200/70 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 transition-all duration-200 ease-out motion-reduce:transition-none ${
          visible
            ? 'translate-y-0 opacity-100 sm:scale-100'
            : 'translate-y-full sm:translate-y-2 opacity-0 sm:scale-95'
        }`}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-2.5">
          <span className="w-10 h-1 rounded-full bg-slate-300" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 pt-3 sm:pt-5 pb-4 border-b border-slate-100">
          <h2 id="share-modal-title" className="font-display font-bold text-base sm:text-lg text-slate-900">
            Share
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="w-9 h-9 -mr-1.5 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Share targets */}
        <div className="px-3 sm:px-6 pt-5 grid grid-cols-5 gap-1 sm:gap-3">
          {options.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={opt.onClick}
              className="group flex flex-col items-center gap-2 py-1 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <span
                className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shadow-sm transition-all duration-150 group-hover:scale-105 group-active:scale-95 ${opt.className}`}
              >
                {opt.icon}
              </span>
              <span className="text-[11px] sm:text-xs font-medium text-slate-600 text-center leading-tight">
                {opt.label}
              </span>
            </button>
          ))}
        </div>

        {/* Link preview row */}
        <div className="mx-5 sm:mx-6 mt-5 flex items-center gap-2 p-1.5 pl-3 rounded-xl bg-slate-50 border border-slate-200">
          <span className="flex-1 min-w-0 truncate text-xs text-slate-500 font-mono" title={shareUrl}>
            {shareUrl}
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="shrink-0 px-3 py-1.5 rounded-lg gradient-brand text-white text-xs font-bold shadow-sm hover:brightness-110 active:scale-95 transition-all"
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
