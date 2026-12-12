import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Loader2 } from 'lucide-react';
import { checkHdfcPaymentApi, HDFC_CHECKOUT_KEY } from '../../services/orderService.js';
import { clearCart } from '../../store/cartStore.js';
import { formatPrice } from '../../utils/formatters.js';

// Checks every 3 seconds at first, then every 10, for about 3 minutes. After that the server keeps
// checking by itself, so the buyer can leave the page.
const FAST_CHECKS = 10;
const MAX_CHECKS = 25;
// A payment can still read as "not paid" for a moment after the bank sends the buyer back
const NOT_PAID_CHECKS = 3;

const primary = 'inline-flex items-center justify-center min-h-11 px-6 py-2.5 rounded-xl gradient-brand text-white font-display font-bold text-sm shadow-sm';
const secondary = 'inline-flex items-center justify-center min-h-11 px-6 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm transition-colors';

export default function HdfcPaymentStatus({ orderId }) {
  // checking | paid | pending | failed | not_paid | signed_out | unknown
  const [view, setView] = useState(orderId ? 'checking' : 'unknown');
  const [order, setOrder] = useState(null);
  const [run, setRun] = useState(0); // "Check again" starts a new round
  const headingRef = useRef(null);

  const finishPaid = useCallback((paidOrder) => {
    setOrder(paidOrder);
    setView('paid');
    try {
      // Only the checkout started from this browser empties the cart, and only once: opening this
      // page again later must not empty a new cart
      if (localStorage.getItem(HDFC_CHECKOUT_KEY) === orderId) {
        localStorage.removeItem(HDFC_CHECKOUT_KEY);
        sessionStorage.removeItem('tradelogix_checkout_draft');
        clearCart();
      }
    } catch (e) {
      // storage unavailable: the server has already emptied the saved cart
    }
  }, [orderId]);

  useEffect(() => {
    if (!orderId) return undefined;
    let stopped = false;
    let timer = null;
    let checks = 0;

    const check = async () => {
      checks += 1;
      let state = 'pending'; // an error below means "don't know yet", never "failed"
      try {
        const result = await checkHdfcPaymentApi(orderId);
        if (stopped) return;
        state = result.state;
        if (state === 'paid') return finishPaid(result.order);
      } catch (err) {
        if (stopped) return;
        if (err.status === 401) return setView('signed_out');
        if (err.status === 404 || err.status === 400) return setView('unknown');
      }
      if (state === 'failed') return setView('failed');
      if (state === 'not_paid' && checks >= NOT_PAID_CHECKS) return setView('not_paid');
      if (state === 'pending' && checks >= 2) setView('pending');
      if (checks < MAX_CHECKS) timer = setTimeout(check, checks < FAST_CHECKS ? 3000 : 10000);
      return undefined;
    };
    check();

    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [orderId, run, finishPaid]);

  // Screen readers hear the result when it changes
  useEffect(() => {
    if (view !== 'checking') headingRef.current?.focus();
  }, [view]);

  const checkAgain = () => {
    setView('checking');
    setRun((n) => n + 1);
  };

  const isDeposit = order?.paymentMethod === 'PartialCOD';
  const content = {
    checking: {
      icon: <Loader2 className="w-10 h-10 text-brand-600 animate-spin motion-reduce:animate-none" />,
      title: 'Checking your payment',
      body: "This takes a few seconds. Please don't close this page.",
    },
    paid: {
      icon: <CheckCircle2 className="w-12 h-12 text-emerald-600" />,
      title: isDeposit ? 'Deposit received. Your order is confirmed' : 'Payment received. Your order is confirmed',
      body: isDeposit
        ? `You paid ${formatPrice(Number(order?.partialOnlineAmount) || 0)} now. ${formatPrice(Number(order?.partialCodAmount) || 0)} is due on delivery.`
        : `You paid ${formatPrice(Number(order?.totalAmount) || 0)}.`,
      actions: (
        <>
          <a href={`/orders/${encodeURIComponent(orderId)}`} className={primary}>View order</a>
          <a href="/shop" className={secondary}>Continue shopping</a>
        </>
      ),
    },
    pending: {
      icon: <Clock className="w-12 h-12 text-amber-600" />,
      title: 'Your payment is being confirmed',
      body: "The bank hasn't confirmed it yet. Please don't pay again. The order appears in My Orders, and we email you, as soon as it is confirmed. You can leave this page.",
      actions: (
        <>
          <button type="button" onClick={checkAgain} className={primary}>Check again</button>
          <a href="/orders" className={secondary}>My orders</a>
        </>
      ),
    },
    failed: {
      icon: <AlertCircle className="w-12 h-12 text-rose-600" />,
      title: "Your payment didn't go through",
      body: 'Your cart is still saved. If money was debited, the bank normally returns it within a few days.',
      actions: <a href="/checkout" className={primary}>Try again</a>,
    },
    not_paid: {
      icon: <AlertCircle className="w-12 h-12 text-amber-600" />,
      title: 'Payment not completed',
      body: 'Your cart is still saved, so you can try again or choose another payment method.',
      actions: (
        <>
          <a href="/checkout" className={primary}>Back to checkout</a>
          <button type="button" onClick={checkAgain} className={secondary}>I have paid, check again</button>
        </>
      ),
    },
    signed_out: {
      icon: <AlertCircle className="w-12 h-12 text-amber-600" />,
      title: 'Please sign in to see your payment',
      body: 'Your payment is safe. If it went through, the order is in My Orders.',
      actions: (
        <a href={`/login?redirect=${encodeURIComponent(`/payment/hdfc?order=${encodeURIComponent(orderId)}`)}`} className={primary}>Sign in</a>
      ),
    },
    unknown: {
      icon: <AlertCircle className="w-12 h-12 text-amber-600" />,
      title: "We couldn't confirm this payment",
      body: 'Please check My Orders first. If money was debited and the order is missing, contact us with the order number.',
      actions: (
        <>
          <a href="/orders" className={primary}>My orders</a>
          <a href="/contact" className={secondary}>Contact us</a>
        </>
      ),
    },
  }[view];

  return (
    <div className="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-10 text-center space-y-4">
      <div className="flex justify-center" aria-hidden="true">{content.icon}</div>
      <h1 ref={headingRef} tabIndex={-1} aria-live="polite" className="text-xl font-display font-bold text-slate-900 outline-none">
        {content.title}
      </h1>
      <p className="text-sm text-slate-600 leading-relaxed">{content.body}</p>
      {orderId && (
        <p className="text-xs text-slate-500">
          Order number <span className="font-mono font-semibold text-slate-800 break-all">{orderId}</span>
        </p>
      )}
      {content.actions && <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">{content.actions}</div>}
    </div>
  );
}
