import React, { useEffect, useState } from 'react';
import { Link2, CheckCircle2, Clock, ShoppingCart } from 'lucide-react';
import { fetchWithAuth } from '../../store/authStore.js';

const API_URL = import.meta.env.PUBLIC_API_URL || (typeof window !== 'undefined' && window.__PUBLIC_API_URL__) || 'http://localhost:6543';

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** Customer dashboard → My Cart Links: links the seller made for this customer */
export default function MyCartLinks() {
  const [links, setLinks] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await fetchWithAuth(`${API_URL}/api/cart-links`);
        const body = await res.json().catch(() => ({}));
        if (!res.ok || body.success === false) throw new Error(res.status < 500 && body.message ? String(body.message) : 'Could not load your cart links.');
        setLinks(Array.isArray(body.data) ? body.data : []);
      } catch (err) {
        setError(err.message || 'Could not load your cart links.');
      }
    })();
  }, []);

  if (error) {
    return <div className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-semibold">{error}</div>;
  }
  if (!links) {
    return (
      <ul className="space-y-3" aria-busy="true" aria-label="Loading your cart links">
        {[0, 1, 2].map((i) => (
          <li key={i} className="bg-white rounded-2xl border border-slate-200 p-5 flex items-center gap-4">
            <div className="flex-1 space-y-2">
              <div className="animate-pulse h-4 w-48 rounded-md bg-slate-200/80" />
              <div className="animate-pulse h-3 w-72 max-w-full rounded-md bg-slate-200/80" />
              <div className="animate-pulse h-2.5 w-40 rounded-md bg-slate-200/80" />
            </div>
            <div className="animate-pulse h-10 w-32 rounded-xl bg-slate-200/80" />
          </li>
        ))}
      </ul>
    );
  }
  if (!links.length) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
        <Link2 className="w-8 h-8 mx-auto text-slate-300" />
        <p className="font-semibold text-slate-700">No cart links yet</p>
        <p className="text-sm text-slate-500">When our team prepares a cart for you, the link appears here.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">Opening a link replaces what is in your cart with its products and takes you to checkout.</p>
      <ul className="space-y-3">
        {links.map((l) => {
          const canOpen = l.status === 'Unopened';
          return (
            <li key={l.code} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-slate-900">{l.products.length} product(s), {l.units} unit(s)</span>
                  {l.status === 'Open' ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold bg-emerald-50 text-emerald-700 border-emerald-200">
                      <CheckCircle2 className="w-3 h-3" /> Open
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold bg-slate-50 text-slate-700 border-slate-200">
                      <Clock className="w-3 h-3" /> Unopened
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 truncate" title={l.products.map((p) => `${p.name} × ${p.quantity}`).join('\n')}>
                  {l.products.map((p) => `${p.name} × ${p.quantity}`).join(', ')}
                </p>
                <p className="text-[11px] text-slate-500">
                  Received {fmtDate(l.createdAt)}
                  {l.status === 'Open' && ` · Opened ${fmtDate(l.openedAt)}`}
                </p>
              </div>
              {canOpen ? (
                <a href={`/c/${l.code}`} className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm shrink-0">
                  <ShoppingCart className="w-4 h-4" /> Open in cart
                </a>
              ) : (
                <span className="text-xs text-slate-500 shrink-0">Already used</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
