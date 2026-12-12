import React, { useEffect, useState } from 'react';
import { ArrowLeft, Copy, Package, Pencil, Trash2, User2 } from 'lucide-react';
import { formatPrice } from '../../utils/formatters.js';
import { Bone, SendEmailButton, StatusBadge, actionBtn, call, card, copyText, deleteLink, fmtDateTime, linkUrl } from './CartLinks.jsx';

/** /logix-portal/cart-links/[id]: everything about one link */
export default function CartLinkDetail({ linkId }) {
  const [link, setLink] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    call(`/api/logix-portal/cart-links/${linkId}`).then(setLink).catch((err) => setError(err.message));
  }, [linkId]);

  const back = (
    <a href="/logix-portal/cart-links" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700">
      <ArrowLeft className="w-3.5 h-3.5" /> All links
    </a>
  );

  if (error || !link) {
    return (
      <div className="max-w-5xl mx-auto space-y-4 text-xs">
        {back}
        {error ? (
          <div className={`${card} p-8 text-center`}><p className="font-bold text-slate-900 text-sm">{error}</p></div>
        ) : (
          <div className="space-y-5" aria-busy="true" aria-label="Loading link">
            <div className={`${card} p-6 space-y-5`}>
              <div className="flex justify-between"><Bone className="h-4 w-48" /><Bone className="h-5 w-20 rounded-full" /></div>
              <Bone className="h-10 w-full rounded-xl" />
              <div className="grid grid-cols-3 gap-4">{[0, 1, 2].map((i) => <div key={i} className="space-y-1.5"><Bone className="h-2.5 w-16" /><Bone className="h-3 w-28" /></div>)}</div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className={`${card} p-5 space-y-4 lg:col-span-2`}>
                <Bone className="h-3.5 w-24" />
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex items-center gap-3"><Bone className="w-11 h-11 rounded-lg" /><div className="flex-1 space-y-1.5"><Bone className="h-3 w-2/3" /><Bone className="h-2.5 w-1/3" /></div><Bone className="h-3 w-16" /></div>
                ))}
              </div>
              <div className={`${card} p-5 space-y-3`}><Bone className="h-3.5 w-24" /><Bone className="h-10 w-full rounded-xl" /><Bone className="h-8 w-full rounded-lg" /></div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const url = linkUrl(link.code);
  const total = link.items.reduce((s, i) => s + (i.missing ? 0 : i.unitPrice * i.quantity), 0);
  const remove = async () => {
    if (await deleteLink(link)) window.location.href = '/logix-portal/cart-links';
  };

  const fact = (label, value) => (
    <div>
      <dt className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">{label}</dt>
      <dd className="mt-0.5 text-slate-900 font-semibold">{value}</dd>
    </div>
  );

  return (
    <div className="max-w-5xl mx-auto space-y-5 text-xs">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        {back}
        <div className="flex items-center gap-1.5">
          <SendEmailButton link={link} />
          {link.status === 'Unopened' && (
            <a href={`/logix-portal/cart-links/${link.id}/edit`} className={actionBtn}>
              <Pencil className="w-3.5 h-3.5" /> Edit
            </a>
          )}
          <button type="button" onClick={remove} className={`${actionBtn} text-rose-600 hover:bg-rose-50 border-rose-200`}>
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
        </div>
      </div>

      <div className={`${card} p-5 sm:p-6 space-y-5`}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h3 className="font-display font-bold text-base text-slate-900">Cart link <span className="font-mono">/c/{link.code}</span></h3>
          <StatusBadge status={link.status} />
        </div>
        <div className="flex items-stretch gap-2">
          <input
            readOnly
            value={url}
            aria-label="Cart link"
            onFocus={(e) => e.target.select()}
            className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 font-mono text-sm text-slate-900"
          />
          {link.status === 'Unopened' && (
            <button type="button" onClick={() => copyText(url)} className="inline-flex items-center gap-1.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold">
              <Copy className="w-4 h-4" /> Copy
            </button>
          )}
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {fact('Created', fmtDateTime(link.createdAt))}
          {fact('Created by', link.createdBy || '—')}
          {fact('Opened', link.openedAt ? fmtDateTime(link.openedAt) : 'Not yet')}
        </dl>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <div className={`${card} p-5 space-y-3 lg:col-span-2`}>
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-slate-900">Products</h4>
            <span className="text-slate-500">{link.items.length} product(s), {link.units} unit(s)</span>
          </div>
          <ul className="divide-y divide-slate-100">
            {link.items.map((i) => (
              <li key={i.productId} className="py-3 flex items-center gap-3">
                {i.image ? (
                  <img src={i.image} alt="" className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0" />
                ) : (
                  <div className="w-11 h-11 rounded-lg bg-slate-100 flex items-center justify-center shrink-0"><Package className="w-4 h-4 text-slate-400" /></div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-slate-900 truncate">{i.name}</div>
                  <div className="text-[10px] text-slate-500">
                    {i.sku && <span className="font-mono">{i.sku}</span>}
                    {!i.missing && ` · ${formatPrice(i.unitPrice)} each`}
                    {!i.missing && !i.isActive && <span className="text-rose-600 font-semibold"> · hidden from the shop</span>}
                    {!i.missing && i.isActive && i.stock < i.quantity && <span className="text-amber-600 font-semibold"> · only {i.stock} in stock now</span>}
                  </div>
                </div>
                <span className="font-bold text-slate-900 shrink-0">× {i.quantity}</span>
                <span className="w-24 text-right font-bold text-slate-900 shrink-0">{i.missing ? '—' : formatPrice(i.unitPrice * i.quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
            <span className="text-slate-500">Estimate incl. GST, at this customer's prices today</span>
            <span className="font-display font-bold text-lg text-slate-900">{formatPrice(total)}</span>
          </div>
        </div>

        <div className={`${card} p-5 space-y-3`}>
          <h4 className="font-bold text-slate-900">Customer</h4>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 border border-brand-100 flex items-center justify-center shrink-0">
              <User2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-slate-900 truncate">{link.customer.name}</div>
              <div className="text-[10px] text-slate-500 truncate">{link.customer.mobileNumber}</div>
              {link.customer.email && <div className="text-[10px] text-slate-500 truncate">{link.customer.email}</div>}
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-3 pt-1">
            {fact('Price group', link.customer.priceGroup || 'Default')}
            {fact('Account', link.customer.status)}
          </dl>
          <a href={`/logix-portal/users/${link.customer.id}`} className={`${actionBtn} w-full justify-center`}>View customer</a>
        </div>
      </div>
    </div>
  );
}
