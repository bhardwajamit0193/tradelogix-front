import React, { useEffect, useRef, useState } from 'react';
import { Loader2, AlertCircle, ShoppingCart, Clock, CheckCircle2 } from 'lucide-react';
import { userStore, fetchWithAuth } from '../../store/authStore.js';
import { addToCart, clearCart, getAvailableStock } from '../../store/cartStore.js';

const API_URL = import.meta.env.PUBLIC_API_URL || (typeof window !== 'undefined' && window.__PUBLIC_API_URL__) || 'http://localhost:6543';

const currentUser = () => {
  const u = userStore.get();
  if (u?.isLoggedIn) return u;
  try {
    return JSON.parse(localStorage.getItem('tradelogix_user') || 'null');
  } catch {
    return null;
  }
};

async function getJson(path, options) {
  const res = await fetchWithAuth(`${API_URL}${path}`, options);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.success === false) {
    const msg = Array.isArray(body.message) ? body.message[0] : body.message;
    const err = new Error(res.status < 500 && msg ? String(msg) : 'Something went wrong. Please try again.');
    err.status = res.status;
    throw err;
  }
  return body.data !== undefined ? body.data : body;
}

/**
 * /c/<code>: a cart link from the seller. Signed in as the right customer, it replaces the cart
 * with the link's products (at this customer's prices) and goes to checkout.
 */
export default function CartLinkRedeem({ code }) {
  const [view, setView] = useState({ kind: 'loading' });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    (async () => {
      const user = currentUser();
      if (!user?.isLoggedIn) {
        window.location.replace(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
        return;
      }
      if (String(user.role || '').toLowerCase() === 'admin') {
        setView({ kind: 'message', tone: 'warn', title: 'Open this link as the customer', text: 'Cart links fill the customer\'s own cart. Sign in with the customer\'s account to use it.' });
        return;
      }

      let link;
      try {
        link = await getJson(`/api/cart-links/${encodeURIComponent(code)}`);
      } catch (err) {
        setView({ kind: 'message', tone: 'error', title: "This link can't be used", text: err.message });
        return;
      }
      if (link.state === 'used') {
        setView({ kind: 'message', tone: 'info', title: 'This link has already been used', text: 'Its products were added to your cart earlier. Ask the seller for a new link if you need them again.', cta: { href: '/cart', label: 'Go to your cart' } });
        return;
      }
      // Load every product first (this customer's prices), so a failure leaves the current cart alone
      const ready = [];
      const skipped = [];
      for (const item of link.items || []) {
        try {
          const product = await getJson(`/api/shop/products/${encodeURIComponent(item.productId)}`);
          if (getAvailableStock(product) <= 0) skipped.push({ name: product.name, reason: 'out of stock' });
          else if (!(Number(product.price) > 0)) skipped.push({ name: product.name, reason: 'price not available' });
          else ready.push({ product, quantity: Number(item.quantity) || 1 });
        } catch {
          skipped.push({ name: null, reason: 'no longer in the shop' });
        }
      }
      if (!ready.length) {
        setView({ kind: 'message', tone: 'error', title: 'These products are not available', text: 'None of the products in this link can be bought right now. Please contact the seller.' });
        return;
      }

      clearCart();
      const short = [];
      for (const { product, quantity } of ready) {
        const stock = getAvailableStock(product);
        if (!addToCart(product, quantity, null, { silent: true })) skipped.push({ name: product.name, reason: 'could not be added' });
        else if (quantity > stock) short.push({ name: product.name, got: stock, wanted: quantity });
      }

      try {
        await getJson(`/api/cart-links/${encodeURIComponent(code)}/use`, { method: 'POST' });
      } catch {
        // The cart is filled either way; the link just stays Unused for the seller
      }

      if (!skipped.length && !short.length) {
        window.location.replace('/checkout');
        return;
      }
      setView({ kind: 'partial', skipped, short });
    })();
  }, [code]);

  const box = 'max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center space-y-4';

  if (view.kind === 'loading') {
    return (
      <div className={box}>
        <Loader2 className="w-8 h-8 mx-auto text-brand-600 animate-spin" />
        <h1 className="font-display font-bold text-xl text-slate-900">Preparing your cart…</h1>
        <p className="text-sm text-slate-500">Adding the products from your link, then taking you to checkout.</p>
      </div>
    );
  }

  if (view.kind === 'partial') {
    return (
      <div className={box}>
        <CheckCircle2 className="w-9 h-9 mx-auto text-emerald-600" />
        <h1 className="font-display font-bold text-xl text-slate-900">Your cart is ready, with some changes</h1>
        <ul className="text-sm text-left text-slate-700 space-y-1.5 bg-amber-50 border border-amber-200 rounded-xl p-4">
          {view.skipped.map((s, i) => (
            <li key={`s${i}`}>• {s.name ? `"${String(s.name).trim()}"` : 'A product'} was left out ({s.reason}).</li>
          ))}
          {view.short.map((s, i) => (
            <li key={`q${i}`}>• Only {s.got} of "{String(s.name).trim()}" in stock (you were sent {s.wanted}).</li>
          ))}
        </ul>
        <a href="/checkout" className="inline-flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold">
          <ShoppingCart className="w-4 h-4" /> Continue to checkout
        </a>
      </div>
    );
  }

  const Icon = view.tone === 'info' ? CheckCircle2 : view.tone === 'warn' ? Clock : AlertCircle;
  const color = view.tone === 'info' ? 'text-emerald-600' : view.tone === 'warn' ? 'text-amber-600' : 'text-rose-600';
  return (
    <div className={box}>
      <Icon className={`w-9 h-9 mx-auto ${color}`} />
      <h1 className="font-display font-bold text-xl text-slate-900">{view.title}</h1>
      <p className="text-sm text-slate-600">{view.text}</p>
      <a href={view.cta?.href || '/'} className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm">
        {view.cta?.label || 'Go to the shop'}
      </a>
    </div>
  );
}
