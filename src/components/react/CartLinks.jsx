import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import {
  Search, User2, Plus, Minus, Trash2, Loader2, CheckCircle2, ArrowLeft, Package, Link2, Copy,
  ChevronLeft, ChevronRight, Clock, Pencil, Eye, AlertCircle, Mail,
} from 'lucide-react';
import { fetchWithAuth } from '../../store/authStore.js';
import { formatPrice } from '../../utils/formatters.js';
import { fetchPlatformSettingsApi } from '../../services/platformSettingsService.js';

const API_URL = import.meta.env.PUBLIC_API_URL || 'http://localhost:6543';
const CUSTOMERS_PER_PAGE = 10;
const PRODUCTS_PER_PAGE = 12;
const LINKS_PER_PAGE = 20;

/** Sends a request and returns `data`, or throws an error whose message is safe to show */
export async function call(path, options = {}) {
  let res;
  try {
    res = await fetchWithAuth(`${API_URL}${path}`, {
      ...options,
      headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
    });
  } catch {
    throw new Error('Could not reach the server. Please check your connection and try again.');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.success === false) {
    const msg = Array.isArray(body.message) ? body.message[0] : body.message;
    throw new Error(res.status < 500 && msg ? String(msg) : 'Something went wrong. Please try again.');
  }
  return body.data !== undefined ? body.data : body;
}

export const linkUrl = (code) => `${typeof window !== 'undefined' ? window.location.origin : ''}/c/${code}`;

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  toast.success('Link copied.');
}

export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

/** Unit price for a quantity, using the customer's quantity tiers (same rule as the shop cart) */
export const unitPriceFor = (p, qty) => {
  const tiers = Array.isArray(p.tiers) ? [...p.tiers].sort((a, b) => Number(b.minQuantity) - Number(a.minQuantity)) : [];
  const tier = tiers.find((t) => qty >= Number(t.minQuantity) && Number(t.price) > 0);
  return tier ? Number(tier.price) : Number(p.price) || 0;
};

const customerName = (c) => c?.firmName || c?.ownerName || c?.email || c?.mobileNumber || 'Customer';

/** Previous / Next with "Page X of Y"; just the count when everything fits on one page */
export function Pager({ info, loading, noun, onPage }) {
  const { page = 1, totalPages = 1, total = 0 } = info || {};
  if (totalPages <= 1) return total > 0 ? <p className="text-[11px] text-slate-500">{total} {noun}</p> : null;
  const btn = 'inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed';
  return (
    <nav className="flex items-center justify-between gap-2 pt-1" aria-label={`${noun} pages`}>
      <button type="button" className={btn} disabled={loading || page <= 1} onClick={() => onPage(page - 1)}>
        <ChevronLeft className="w-3.5 h-3.5" /> Previous
      </button>
      <span className="text-[11px] text-slate-500 text-center">
        Page <strong className="text-slate-800">{page}</strong> of {totalPages} · {total} {noun}
      </span>
      <button type="button" className={btn} disabled={loading || page >= totalPages} onClick={() => onPage(page + 1)}>
        Next <ChevronRight className="w-3.5 h-3.5" />
      </button>
    </nav>
  );
}

function Steps({ step }) {
  const steps = ['Select customer', 'Select products', 'Share link'];
  return (
    <ol className="flex items-center gap-2 text-[11px] font-bold flex-wrap">
      {steps.map((label, i) => {
        const n = i + 1;
        const state = n < step ? 'done' : n === step ? 'now' : 'next';
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center border ${
                state === 'done' ? 'bg-emerald-500 border-emerald-500 text-white'
                  : state === 'now' ? 'bg-brand-600 border-brand-600 text-white'
                  : 'bg-white border-slate-300 text-slate-400'
              }`}
            >
              {state === 'done' ? <CheckCircle2 className="w-3.5 h-3.5" /> : n}
            </span>
            <span className={state === 'next' ? 'text-slate-400' : 'text-slate-800'}>{label}</span>
            {n < steps.length && <span className="w-6 h-px bg-slate-300" />}
          </li>
        );
      })}
    </ol>
  );
}

export const card = 'bg-white rounded-2xl border border-slate-200 shadow-sm';
export const actionBtn = 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 font-bold text-slate-700 hover:bg-slate-50';

/** Open: the customer opened the link and it filled their cart. Unopened: not yet. */
export function StatusBadge({ status }) {
  return status === 'Open' ? (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold bg-emerald-50 text-emerald-700 border-emerald-200">
      <CheckCircle2 className="w-3 h-3" /> Open
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold bg-slate-50 text-slate-700 border-slate-200">
      <Clock className="w-3 h-3" /> Unopened
    </span>
  );
}

/** Gray placeholder shapes shown while content loads */
export const Bone = ({ className = '', style }) => <div className={`animate-pulse rounded-md bg-slate-200/80 ${className}`} style={style} aria-hidden="true" />;

export function TableSkeleton({ rows = 6 }) {
  return (
    <div className="divide-y divide-slate-100" aria-busy="true" aria-label="Loading links">
      <div className="flex gap-6 pb-3">
        {[20, 28, 16, 14].map((w, i) => <Bone key={i} className="h-2.5" style={{ width: w * 4 }} />)}
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-6 py-3.5">
          <Bone className="h-3 w-24" />
          <div className="flex-1 space-y-1.5"><Bone className="h-3 w-36" /><Bone className="h-2.5 w-24" /></div>
          <Bone className="h-3 w-8" />
          <Bone className="h-5 w-20 rounded-full" />
          <Bone className="h-7 w-44 rounded-lg" />
        </div>
      ))}
    </div>
  );
}

function CardSkeletons({ count = 6, image = false }) {
  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="p-3 rounded-xl border border-slate-200 flex items-center gap-3">
          <Bone className={image ? 'w-11 h-11 rounded-lg' : 'w-9 h-9 rounded-xl'} />
          <div className="flex-1 space-y-1.5">
            <Bone className="h-3 w-3/4" />
            <Bone className="h-2.5 w-1/3" />
            {image && <Bone className="h-3 w-1/2" />}
          </div>
        </li>
      ))}
    </ul>
  );
}

function EditorSkeleton() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 text-left" aria-busy="true" aria-label="Loading link">
      <div className="lg:col-span-3 space-y-4"><Bone className="h-4 w-40" /><Bone className="h-10 w-full rounded-xl" /><CardSkeletons count={4} image /></div>
      <div className="lg:col-span-2 space-y-3"><Bone className="h-4 w-24" />{[0, 1, 2].map((i) => <Bone key={i} className="h-10 w-full rounded-lg" />)}<Bone className="h-11 w-full rounded-xl" /></div>
    </div>
  );
}

/** Copies the link to the clipboard */
export function CopyLinkButton({ code, primary = false }) {
  return (
    <button
      type="button"
      onClick={() => copyText(linkUrl(code))}
      className={primary
        ? 'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold'
        : actionBtn}
    >
      <Copy className="w-3.5 h-3.5" /> Copy link
    </button>
  );
}

/** Opens the "Email cart link" dialog; hidden once the customer has opened the link */
export function SendEmailButton({ link, primary = false }) {
  const [open, setOpen] = useState(false);
  if (link.status === 'Open') return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Send the link by email"
        className={primary
          ? 'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 font-bold text-slate-700'
          : actionBtn}
      >
        <Mail className="w-3.5 h-3.5" /> Send email
      </button>
      {open && <EmailLinkDialog link={link} onClose={() => setOpen(false)} />}
    </>
  );
}

/**
 * Asks for an address and sends the link from the shop, the same way order emails go out
 * ("Cart Link" template in Settings → Email Templates, sent with the saved SMTP details).
 */
function EmailLinkDialog({ link, onClose }) {
  const [email, setEmail] = useState(link.customer?.email || '');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
    const esc = (e) => { if (e.key === 'Escape' && !sending) onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose, sending]);

  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const send = async (e) => {
    e.preventDefault();
    if (!valid || sending) return;
    setSending(true);
    setError('');
    try {
      const res = await call(`/api/logix-portal/cart-links/${link.id}/email`, {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), siteUrl: window.location.origin }),
      });
      toast.success(`Cart link emailed to ${res.to || email.trim()}.`);
      onClose();
    } catch (err) {
      setError(err.message);
      setSending(false);
    }
  };

  // Portal to <body>: opened from a table cell, it must not inherit the cell's no-wrap / right alignment
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 text-left whitespace-normal" role="dialog" aria-modal="true" aria-labelledby={`email-link-${link.id}`}>
      <div className="absolute inset-0 bg-slate-900/40" onClick={() => !sending && onClose()} />
      <form onSubmit={send} className="relative w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-4 text-xs">
        <div>
          <h3 id={`email-link-${link.id}`} className="font-display font-bold text-base text-slate-900">Email cart link</h3>
          <p className="text-slate-500 mt-1">
            Sends <span className="font-mono text-slate-700">/c/{link.code}</span> for <strong className="text-slate-700">{link.customer?.name || 'this customer'}</strong> using the
            "Cart Link" email template and your email settings.
          </p>
        </div>
        <label className="block space-y-1.5">
          <span className="font-semibold text-slate-800">Email address</span>
          <input
            ref={inputRef}
            type="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); setError(''); }}
            placeholder="customer@example.com"
            autoComplete="email"
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
          />
        </label>
        {error && <p className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={sending} className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 disabled:opacity-50">
            Cancel
          </button>
          <button type="submit" disabled={!valid || sending} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold disabled:opacity-50 disabled:cursor-not-allowed">
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />} Send email
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}

/** Same minimum-order box the customer sees in their cart, for the products picked here */
function MinOrderBox({ settings, subtotal, hasPhysical = true }) {
  if (!settings || settings.minOrderAmountEnabled === false || !hasPhysical) return null;
  const min = parseFloat(settings.minOrderAmount) || 5000;
  const below = subtotal < min;
  const pct = Math.min(100, Math.round((subtotal / min) * 100));
  return (
    <div className={`p-3 rounded-xl border text-xs ${below ? 'bg-amber-50/90 border-amber-200 text-amber-900' : 'bg-emerald-50/90 border-emerald-200 text-emerald-900'}`}>
      <div className="flex items-center justify-between gap-2 font-bold mb-1.5">
        <span className="flex items-center gap-1.5">
          {below ? <AlertCircle className="w-3.5 h-3.5 text-amber-600" /> : <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
          <span>Minimum Wholesale Order: ₹{min.toLocaleString('en-IN')}</span>
        </span>
        <span className="text-[11px] font-mono shrink-0">{below ? `${pct}%` : '✓ Met'}</span>
      </div>
      <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden mb-2">
        <div className={`h-full transition-all duration-300 ${below ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${pct}%` }} />
      </div>
      {below ? (
        <p className="text-[11px] text-amber-800">
          Add products worth <strong>₹{Math.ceil(min - subtotal).toLocaleString('en-IN')}</strong> more to meet the wholesale order requirement.
        </p>
      ) : (
        <p className="text-[11px] text-emerald-700 font-semibold">Order requirement met. The customer can check out.</p>
      )}
    </div>
  );
}

const isBelowMinimum = (settings, subtotal, hasPhysical = true) =>
  !!settings && settings.minOrderAmountEnabled !== false && hasPhysical && subtotal < (parseFloat(settings.minOrderAmount) || 5000);

/** Asks, deletes, and says how it went. Returns true when the link was deleted. */
export async function deleteLink(link) {
  const note = link.status === 'Open' ? ' The customer has already opened it; only this record is removed.' : ' It will stop working.';
  if (!window.confirm(`Delete the cart link for ${link.customer?.name || 'this customer'}?${note}`)) return false;
  try {
    await call(`/api/logix-portal/cart-links/${link.id}`, { method: 'DELETE' });
    toast.success('Link deleted.');
    return true;
  } catch (err) {
    toast.error(err.message);
    return false;
  }
}

const input ='w-full pl-9 pr-9 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500';

export default function CartLinks() {
  const [mode, setMode] = useState('list'); // 'list' | 'create'
  return mode === 'list'
    ? <LinkList onCreate={() => setMode('create')} />
    : <CreateLink onDone={() => setMode('list')} />;
}

// ─── List of links ──────────────────────────────────────────────────────────

function LinkList({ onCreate }) {
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageInfo, setPageInfo] = useState({ page: 1, totalPages: 1, total: 0 });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await call(`/api/logix-portal/cart-links?page=${page}&limit=${LINKS_PER_PAGE}`);
      setLinks(data.items || []);
      setPageInfo(data.pagination || { page, totalPages: 1, total: (data.items || []).length });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { load(); }, [load]);

  const remove = async (link) => {
    if (await deleteLink(link)) load();
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5 text-xs">
      <div className={`${card} p-5 flex items-center justify-between gap-3 flex-wrap`}>
        <div>
          <h3 className="font-display font-bold text-base text-slate-900">Cart links</h3>
          <p className="text-slate-500 text-[11px] mt-0.5">
            A link fills the customer's cart with the products you picked and takes them to checkout. It works once, for that customer only.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold"
        >
          <Plus className="w-4 h-4" /> Create Cart Link
        </button>
      </div>

      <div className={`${card} p-5 space-y-4`}>
        {loading && !links.length ? (
          <TableSkeleton rows={8} />
        ) : links.length === 0 ? (
          <div className="text-center py-10 space-y-2">
            <Link2 className="w-8 h-8 mx-auto text-slate-300" />
            <p className="text-slate-600 font-semibold">No cart links yet</p>
            <p className="text-slate-500 text-[11px]">Use "Create Cart Link" to make the first one.</p>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-left min-w-[640px]">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <th className="py-2 pr-3 font-bold">Created Date</th>
                  <th className="py-2 pr-3 font-bold">Customer</th>
                  <th className="py-2 pr-3 font-bold">Product items</th>
                  <th className="py-2 pr-3 font-bold">Status</th>
                  <th className="py-2 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {links.map((l) => (
                  <tr key={l.id}>
                    <td className="py-3 pr-3 text-slate-700 whitespace-nowrap">{fmtDate(l.createdAt)}</td>
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-slate-900">{l.customer.name}</div>
                      <div className="text-[10px] text-slate-500">{l.customer.mobileNumber}</div>
                    </td>
                    <td className="py-3 pr-3 font-semibold text-slate-800">{l.products.length}</td>
                    <td className="py-3 pr-3"><StatusBadge status={l.status} /></td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {l.status === 'Unopened' && <CopyLinkButton code={l.code} />}
                        <SendEmailButton link={l} />
                        {l.status === 'Unopened' && (
                          <a href={`/logix-portal/cart-links/${l.id}/edit`} className={actionBtn}>
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </a>
                        )}
                        <a href={`/logix-portal/cart-links/${l.id}`} className={actionBtn}>
                          <Eye className="w-3.5 h-3.5" /> View
                        </a>
                        <button type="button" onClick={() => remove(l)} className={`${actionBtn} text-rose-600 hover:bg-rose-50 border-rose-200`}>
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager info={pageInfo} loading={loading} noun="links" onPage={setPage} />
      </div>
    </div>
  );
}

// ─── Create a link: customer → products → share ─────────────────────────────

/** /logix-portal/cart-links/[id]/edit: change the products of an Unopened link */
export function CartLinkEditor({ linkId }) {
  return <CreateLink editId={linkId} onDone={() => { window.location.href = `/logix-portal/cart-links/${linkId}`; }} />;
}

function CreateLink({ onDone, editId = null }) {
  const [step, setStep] = useState(editId ? 0 : 1); // 0 = loading the link to edit
  const [customer, setCustomer] = useState(null);
  const [editInfo, setEditInfo] = useState(null); // { code } of the link being edited
  const [editBlocked, setEditBlocked] = useState(''); // why this link can't be edited

  const [custSearch, setCustSearch] = useState('');
  const [custResults, setCustResults] = useState([]);
  const [custLoading, setCustLoading] = useState(false);
  const [custPage, setCustPage] = useState(1);
  const [custPageInfo, setCustPageInfo] = useState({ page: 1, totalPages: 1, total: 0 });
  const custSeq = useRef(0);

  const [prodSearch, setProdSearch] = useState('');
  const [products, setProducts] = useState([]);
  const [priceGroup, setPriceGroup] = useState('');
  const [prodLoading, setProdLoading] = useState(false);
  const [prodPage, setProdPage] = useState(1);
  const [prodPageInfo, setProdPageInfo] = useState({ page: 1, totalPages: 1, total: 0 });
  const prodSeq = useRef(0);
  const [selected, setSelected] = useState([]); // [{ product, quantity }]
  const [generating, setGenerating] = useState(false);
  const [created, setCreated] = useState(null);
  const [platformSettings, setPlatformSettings] = useState(null);

  useEffect(() => {
    fetchPlatformSettingsApi().then((data) => data && setPlatformSettings(data)).catch(() => {});
  }, []);

  // Editing: start from the link's customer and products
  useEffect(() => {
    if (!editId) return;
    (async () => {
      try {
        const link = await call(`/api/logix-portal/cart-links/${editId}`);
        if (link.status !== 'Unopened') {
          setEditBlocked('The customer has already opened this link, so it can no longer be edited.');
          return;
        }
        setCustomer(link.customer);
        setPriceGroup(link.customer.priceGroup || '');
        setEditInfo({ code: link.code });
        setSelected(link.items
          .filter((i) => !i.missing && i.isActive)
          .map((i) => ({ product: { id: i.productId, name: i.name, sku: i.sku, image: i.image, price: i.price, tiers: i.tiers, stock: i.stock, isPhysicalProduct: i.isPhysicalProduct }, quantity: i.quantity })));
        if (link.items.some((i) => i.missing || !i.isActive)) toast.warning('Products no longer in the shop were left out.');
        setStep(2);
      } catch (err) {
        setEditBlocked(err.message);
      }
    })();
  }, [editId]);

  // Step 1: approved customers
  useEffect(() => {
    if (step !== 1) return;
    const seq = ++custSeq.current;
    setCustLoading(true);
    const t = setTimeout(async () => {
      try {
        const q = custSearch.trim();
        const data = await call(`/api/logix-portal/customers?status=Approved&limit=${CUSTOMERS_PER_PAGE}&page=${custPage}${q ? `&search=${encodeURIComponent(q)}` : ''}`);
        if (seq === custSeq.current) {
          setCustResults(Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : []);
          const pg = data?.pagination || {};
          setCustPageInfo({ page: pg.page || custPage, totalPages: Math.max(pg.totalPages || 1, 1), total: pg.total || 0 });
        }
      } catch (err) {
        if (seq === custSeq.current) { setCustResults([]); toast.error(err.message); }
      } finally {
        if (seq === custSeq.current) setCustLoading(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [custSearch, custPage, step]);

  // Step 2: products with this customer's prices
  useEffect(() => {
    if (step !== 2 || !customer) return;
    const seq = ++prodSeq.current;
    setProdLoading(true);
    const t = setTimeout(async () => {
      try {
        const q = prodSearch.trim();
        const data = await call(`/api/logix-portal/cart-links/products?customerId=${encodeURIComponent(customer.id)}&limit=${PRODUCTS_PER_PAGE}&page=${prodPage}${q ? `&search=${encodeURIComponent(q)}` : ''}`);
        if (seq === prodSeq.current) {
          setProducts(data.items || []);
          setPriceGroup(data.priceGroup || '');
          setProdPageInfo(data.pageInfo || { page: prodPage, totalPages: 1, total: (data.items || []).length });
        }
      } catch (err) {
        if (seq === prodSeq.current) { setProducts([]); toast.error(err.message); }
      } finally {
        if (seq === prodSeq.current) setProdLoading(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [prodSearch, prodPage, step, customer]);

  const chooseCustomer = (c) => {
    setCustomer(c);
    setSelected([]);
    setProdSearch('');
    setProdPage(1);
    setProducts([]);
    setStep(2);
  };

  const changeCustomer = () => {
    if (selected.length && !window.confirm('Change customer? The products you selected will be cleared.')) return;
    setCustomer(null);
    setSelected([]);
    setStep(1);
  };

  const selectedQty = (productId) => selected.find((s) => s.product.id === productId)?.quantity || 0;

  const addProduct = (p) => {
    if (selectedQty(p.id) >= p.stock) {
      toast.warning(`Only ${p.stock} of "${p.name.trim()}" available.`);
      return;
    }
    setSelected((prev) => (prev.some((s) => s.product.id === p.id)
      ? prev.map((s) => (s.product.id === p.id ? { ...s, quantity: s.quantity + 1 } : s))
      : [...prev, { product: p, quantity: 1 }]));
  };

  const setQty = (productId, qty) => {
    setSelected((prev) => prev.map((s) => (s.product.id !== productId ? s
      : { ...s, quantity: Math.min(Math.max(1, qty || 1), Math.max(1, s.product.stock)) })));
  };

  const removeProduct = (productId) => setSelected((prev) => prev.filter((s) => s.product.id !== productId));

  const total = selected.reduce((sum, s) => sum + unitPriceFor(s.product, s.quantity) * s.quantity, 0);
  // Digital-only links have no minimum, same as checkout
  const hasPhysical = selected.some((s) => s.product.isPhysicalProduct !== false);
  const belowMinimum = selected.length > 0 && isBelowMinimum(platformSettings, total, hasPhysical);
  const units = selected.reduce((sum, s) => sum + s.quantity, 0);

  const generate = async () => {
    if (!selected.length || generating || belowMinimum) return;
    setGenerating(true);
    try {
      if (editId) {
        await call(`/api/logix-portal/cart-links/${editId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            items: selected.map((s) => ({ productId: s.product.id, quantity: s.quantity })),
          }),
        });
        toast.success('Link updated.');
        onDone();
        return;
      }
      const link = await call('/api/logix-portal/cart-links', {
        method: 'POST',
        body: JSON.stringify({
          customerId: customer.id,
          items: selected.map((s) => ({ productId: s.product.id, quantity: s.quantity })),
        }),
      });
      setCreated(link);
      setStep(3);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setGenerating(false);
    }
  };

  const createAnother = () => {
    setCustomer(null);
    setSelected([]);
    setCreated(null);
    setCustSearch('');
    setCustPage(1);
    setStep(1);
  };

  if (editId && editBlocked) {
    return (
      <div className={`${card} max-w-xl mx-auto p-8 text-center space-y-4 text-xs`}>
        <p className="font-bold text-slate-900 text-sm">{editBlocked}</p>
        <a href={`/logix-portal/cart-links/${editId}`} className={actionBtn}>View link</a>
      </div>
    );
  }
  if (editId && step === 0) {
    return (
      <div className={`${card} max-w-6xl mx-auto p-5`}>
        <EditorSkeleton />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-5 text-xs">
      <div className={`${card} p-4 sm:p-5 flex items-center justify-between gap-3 flex-wrap`}>
        <div className="flex items-center gap-4 flex-wrap">
          <button type="button" onClick={onDone} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700">
            <ArrowLeft className="w-3.5 h-3.5" /> {editId ? 'Back to link' : 'All links'}
          </button>
          {editId ? (
            <span className="font-bold text-slate-800">
              Editing <span className="font-mono">/c/{editInfo?.code}</span>
            </span>
          ) : (
            <Steps step={step} />
          )}
        </div>
        {customer && (
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 border border-brand-100 flex items-center justify-center shrink-0">
              <User2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-slate-900 truncate">{customerName(customer)}</div>
              <div className="text-[10px] text-slate-500 truncate">
                {customer.mobileNumber}{priceGroup || customer.priceGroup ? ` · Price group: ${priceGroup || customer.priceGroup}` : ''}
              </div>
            </div>
            {step === 2 && !editId && (
              <button type="button" onClick={changeCustomer} className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700">
                Change
              </button>
            )}
          </div>
        )}
      </div>

      {step === 1 && (
        <div className={`${card} p-5 sm:p-6 space-y-4`}>
          <div>
            <h3 className="font-display font-bold text-base text-slate-900">Select customer</h3>
            <p className="text-slate-500 text-[11px] mt-0.5">Only approved customers are listed. The link will only work for this customer.</p>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={custSearch}
              onChange={(e) => { setCustSearch(e.target.value); setCustPage(1); }}
              placeholder="Search by firm name, owner, phone, email or GSTIN"
              aria-label="Search customer"
              className={input}
            />
          </div>
          {custLoading ? (
            <CardSkeletons count={6} />
          ) : custResults.length === 0 ? (
            <p className="text-slate-500 text-[11px]">No approved customers match.</p>
          ) : (
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {custResults.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => chooseCustomer(c)}
                    className="w-full text-left p-3 rounded-xl border border-slate-200 hover:border-brand-400 hover:bg-brand-50/40 transition-colors flex items-center gap-3"
                  >
                    <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
                      <User2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-slate-900 truncate">{customerName(c)}</div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {[c.ownerName && c.ownerName !== customerName(c) ? c.ownerName : null, c.mobileNumber, c.city].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <span className="text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full shrink-0">{c.priceGroup || 'Default'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Pager info={custPageInfo} loading={custLoading} noun="customers" onPage={setCustPage} />
        </div>
      )}

      {step === 2 && customer && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-start">
          <div className={`${card} p-5 space-y-4 lg:col-span-3`}>
            <div>
              <h3 className="font-display font-bold text-base text-slate-900">Select products</h3>
              <p className="text-slate-500 text-[11px] mt-0.5">Prices and stock shown are this customer's own. Click a product to add it.</p>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={prodSearch}
                onChange={(e) => { setProdSearch(e.target.value); setProdPage(1); }}
                placeholder="Search product name or SKU"
                aria-label="Search product"
                className={input}
              />
            </div>
            {prodLoading ? (
              <CardSkeletons count={8} image />
            ) : products.length === 0 ? (
              <p className="text-slate-500 text-[11px]">No products match.</p>
            ) : (
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {products.map((p) => {
                  const inSel = selectedQty(p.id);
                  // The shop cart refuses products without a price, so a link can't carry them either
                  const noPrice = !(Number(p.price) > 0);
                  const out = p.stock <= 0 || noPrice;
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => addProduct(p)}
                        disabled={out}
                        className={`w-full text-left p-3 rounded-xl border flex items-center gap-3 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                          inSel ? 'border-brand-400 bg-brand-50/50' : 'border-slate-200 hover:border-brand-400'
                        }`}
                      >
                        {p.image ? (
                          <img src={p.image} alt="" className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0" />
                        ) : (
                          <div className="w-11 h-11 rounded-lg bg-slate-100 flex items-center justify-center shrink-0"><Package className="w-4 h-4 text-slate-400" /></div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-slate-900 truncate">{p.name}</div>
                          <div className="text-[10px] font-mono text-slate-500">{p.sku}</div>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="font-bold text-brand-700">{formatPrice(p.price)}</span>
                            <span className={`text-[10px] font-semibold ${out ? 'text-rose-600' : 'text-slate-500'}`}>
                              {noPrice ? 'No price for this customer' : p.stock <= 0 ? 'Out of stock' : `${p.stock} available`}
                            </span>
                          </div>
                        </div>
                        {inSel > 0 ? (
                          <span className="text-[10px] font-bold text-brand-700 bg-white border border-brand-200 px-2 py-0.5 rounded-full shrink-0">× {inSel}</span>
                        ) : (
                          !out && <Plus className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <Pager info={prodPageInfo} loading={prodLoading} noun="products" onPage={setProdPage} />
          </div>

          <div className={`${card} p-5 space-y-4 lg:col-span-2 lg:sticky lg:top-4`}>
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">Selected</h3>
              {selected.length > 0 && (
                <button type="button" onClick={() => setSelected([])} className="text-[11px] font-bold text-rose-600 hover:underline">Clear</button>
              )}
            </div>
            {selected.length === 0 ? (
              <p className="text-slate-500 text-[11px]">No products selected yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {selected.map(({ product: p, quantity }) => {
                  const unit = unitPriceFor(p, quantity);
                  return (
                    <li key={p.id} className="py-2.5 flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-slate-900 truncate">{p.name}</div>
                        <div className="text-[10px] text-slate-500">{formatPrice(unit)} each</div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button type="button" aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => setQty(p.id, quantity - 1)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40">
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          value={quantity}
                          onChange={(e) => setQty(p.id, parseInt(e.target.value, 10))}
                          aria-label={`Quantity of ${p.name}`}
                          className="w-14 text-center py-1 rounded-lg border border-slate-200 font-bold text-slate-900"
                        />
                        <button type="button" aria-label="Increase quantity" disabled={quantity >= p.stock} onClick={() => setQty(p.id, quantity + 1)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40">
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="w-20 text-right font-bold text-slate-900 shrink-0">{formatPrice(unit * quantity)}</div>
                      <button type="button" aria-label={`Remove ${p.name}`} onClick={() => removeProduct(p.id)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 shrink-0">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-slate-600">{selected.length} product(s), {units} unit(s)</span>
              <span className="font-display font-bold text-lg text-slate-900">{formatPrice(total)}</span>
            </div>
            <p className="text-[10px] text-slate-500">Estimate incl. GST. The customer pays the price shown at checkout.</p>
            {selected.length > 0 && <MinOrderBox settings={platformSettings} subtotal={total} hasPhysical={hasPhysical} />}
            <button
              type="button"
              onClick={generate}
              disabled={!selected.length || generating || belowMinimum}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : editId ? <CheckCircle2 className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
              {editId ? 'Save changes' : 'Generate link'}
            </button>
          </div>
        </div>
      )}

      {step === 3 && customer && created && (
        <div className={`${card} p-6 sm:p-8 max-w-2xl mx-auto text-center space-y-5`}>
          <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6 text-emerald-600" />
          </div>
          <div>
            <h3 className="font-display font-bold text-lg text-slate-900">Link ready for {customerName(customer)}</h3>
            <p className="text-slate-500 mt-1">
              Send it to the customer. When they open it signed in, their cart is replaced with these products and they go to checkout.
              It works once, and only for this customer.
            </p>
          </div>
          <div className="flex items-stretch gap-2">
            <input
              readOnly
              value={linkUrl(created.code)}
              aria-label="Cart link"
              onFocus={(e) => e.target.select()}
              className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 font-mono text-sm text-slate-900"
            />
            <button type="button" onClick={() => copyText(linkUrl(created.code))} className="inline-flex items-center gap-1.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold">
              <Copy className="w-4 h-4" /> Copy
            </button>
            <SendEmailButton link={{ id: created.id, code: created.code, status: 'Unopened', customer: { name: customerName(customer), mobileNumber: customer.mobileNumber, email: customer.email } }} primary />
          </div>
          <div className="flex flex-col sm:flex-row gap-2 justify-center">
            <button type="button" onClick={onDone} className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-700">
              Back to all links
            </button>
            <button type="button" onClick={createAnother} className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 font-bold text-slate-700">
              Create another
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
