import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Bell, Loader2, Package, Search, Send, Smartphone, X } from 'lucide-react';
import { confirmDialog } from '../../utils/dialogs.js';
import { call, card, fmtDateTime, Pager, TableSkeleton } from './CartLinks.jsx';
import { fetchAllShopProducts, getProductImage, resolveMediaDisplayUrl } from './AdminPageEditor.jsx';

const PATH = '/api/logix-portal/notifications';
const PER_PAGE = 20;
const TITLE_MAX = 65;
const BODY_MAX = 240;
const EMPTY = { title: '', body: '', opens: 'home', category: '', product: '' };

const field = 'w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500';
const label = 'block font-bold text-slate-700 mb-1.5';
const plural = (n, word) => `${n.toLocaleString('en-IN')} ${word}${n === 1 ? '' : 's'}`;

/** Where tapping goes (backend CAMPAIGN_URL and the app's push-notifications.tsx allow the same list) */
const OPENS = [
  { value: 'home', label: 'Home screen', url: '/' },
  { value: 'shop', label: 'All products', url: '/shop' },
  { value: 'category', label: 'A category', url: null },
  { value: 'product', label: 'A product', url: null },
  { value: 'orders', label: 'My orders', url: '/orders' },
];

// Works on plain http too, where crypto.randomUUID is missing
const newId = () => {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

const STATUS = {
  sending: ['Sending', 'bg-amber-50 text-amber-700 border-amber-200'],
  sent: ['Sent', 'bg-emerald-50 text-emerald-700 border-emerald-200'],
  failed: ['Failed', 'bg-rose-50 text-rose-700 border-rose-200'],
  interrupted: ['Interrupted', 'bg-rose-50 text-rose-700 border-rose-200'],
};

export default function PushNotificationsManager() {
  const [form, setForm] = useState(EMPTY);
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState(null); // loaded when first needed
  const [testNumber, setTestNumber] = useState('');
  const [busy, setBusy] = useState(null); // 'send' | 'test'
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [page, setPage] = useState(1);
  // One id per message: sending the same message again after a lost answer can't reach buyers twice
  const messageId = useRef(null);

  const load = useCallback(async () => {
    try {
      // no-store: skip the 30s browser cache, or a message being sent looks stuck
      setData(await call(`${PATH}?page=${page}&limit=${PER_PAGE}`, { cache: 'no-store' }));
      setLoadError('');
    } catch (err) {
      setLoadError(err.message);
    }
  }, [page]);

  useEffect(() => { load(); }, [load]);

  // Follow a message that is still going out
  const sending = !!data?.items?.some((c) => c.status === 'sending');
  useEffect(() => {
    if (!sending) return undefined;
    const timer = setInterval(load, 3000);
    return () => clearInterval(timer);
  }, [sending, load]);

  useEffect(() => {
    call('/api/all-categories')
      .then((list) => setCategories((Array.isArray(list) ? list : []).filter((c) => c.slug)))
      .catch(() => {});
  }, []);

  // Products in the shop (active only): for picking one, and for naming them in the list below
  const needsProducts = form.opens === 'product' || !!data?.items?.some((c) => c.url?.startsWith('/product/'));
  useEffect(() => {
    if (!needsProducts || products) return;
    setProducts([]);
    fetchAllShopProducts().then(setProducts).catch(() => setProducts(null));
  }, [needsProducts, products]);

  const change = (patch) => {
    messageId.current = null;
    setForm((f) => ({ ...f, ...patch }));
  };

  const url = form.opens === 'category'
    ? (form.category ? `/shop?category=${form.category}` : null)
    : form.opens === 'product'
      ? (form.product ? `/product/${form.product}` : null)
      : OPENS.find((o) => o.value === form.opens).url;
  const problem = !form.title.trim() ? 'Enter a title.' : !form.body.trim() ? 'Enter a message.' : !url ? (form.opens === 'product' ? 'Choose a product.' : 'Choose a category.') : null;
  const message = () => ({ title: form.title.trim(), body: form.body.trim(), url });
  const audience = data?.audience;

  const opensLabel = (value) => {
    const slug = /^\/shop\?category=(.+)$/.exec(value)?.[1];
    if (slug) return categories.find((c) => c.slug === slug)?.name || slug;
    const product = /^\/product\/(.+)$/.exec(value)?.[1];
    if (product) return products?.find((p) => p.slug === product)?.name || product;
    return OPENS.find((o) => o.url === value)?.label || value;
  };

  const sendTest = async () => {
    if (problem) return toast.error(problem);
    if (testNumber.replace(/\D/g, '').length < 10) return toast.error('Enter the 10-digit mobile number to test with.');
    setBusy('test');
    try {
      const res = await call(`${PATH}/test`, { method: 'POST', body: JSON.stringify({ ...message(), mobileNumber: testNumber }) });
      toast.success(`Test sent to ${plural(res.sent, 'phone')}.`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
    return undefined;
  };

  const send = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (problem) {
      toast.error(problem);
      return;
    }
    const confirmed = await confirmDialog({
      title: `Send to ${plural(audience?.phones || 0, 'phone')}?`,
      text: `"${form.title.trim()}" will go to every app user now. It can't be taken back.`,
      icon: 'question',
      confirmButtonText: 'Send now',
      confirmButtonColor: '#3b47ed',
    });
    if (!confirmed) return;
    setBusy('send');
    messageId.current = messageId.current || newId();
    try {
      await call(PATH, { method: 'POST', body: JSON.stringify({ id: messageId.current, ...message() }) });
      toast.success('Your notification is being sent.');
      messageId.current = null;
      setForm(EMPTY);
      if (page === 1) await load();
      else setPage(1);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5 text-xs">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] items-start">
        <form onSubmit={send} className={`${card} p-5 space-y-4`}>
          <div>
            <h3 className="font-display font-bold text-base text-slate-900">New notification</h3>
            <p className="text-slate-500 text-[11px] mt-0.5" data-audience>
              {audience
                ? audience.phones > 0
                  ? `Goes to ${plural(audience.phones, 'phone')} of ${plural(audience.customers, 'customer')} who use the app and allow notifications.`
                  : 'No phones can receive notifications yet. Customers must sign in to the new app and allow notifications first.'
                : loadError || 'Counting phones…'}
            </p>
          </div>

          <div>
            <label htmlFor="push-title" className={label}>Title</label>
            <input id="push-title" className={field} maxLength={TITLE_MAX} value={form.title} onChange={(e) => change({ title: e.target.value })} placeholder="e.g. New stock has arrived" />
            <p className="text-[10px] text-slate-500 text-right mt-1">{form.title.length}/{TITLE_MAX}</p>
          </div>

          <div>
            <label htmlFor="push-body" className={label}>Message</label>
            <textarea id="push-body" rows={3} className={field} maxLength={BODY_MAX} value={form.body} onChange={(e) => change({ body: e.target.value })} placeholder="e.g. Fresh laptops at wholesale prices. Tap to see them." />
            <p className="text-[10px] text-slate-500 text-right mt-1">{form.body.length}/{BODY_MAX}</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="push-opens" className={label}>When tapped, open</label>
              <select id="push-opens" className={field} value={form.opens} onChange={(e) => change({ opens: e.target.value })}>
                {OPENS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            {form.opens === 'category' && (
              <div>
                <label htmlFor="push-category" className={label}>Category</label>
                <select id="push-category" className={field} value={form.category} onChange={(e) => change({ category: e.target.value })}>
                  <option value="">Choose a category</option>
                  {categories.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
                </select>
              </div>
            )}
          </div>
          {form.opens === 'product' && (
            <ProductChooser products={products} value={form.product} onChange={(slug) => change({ product: slug })} />
          )}

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <label htmlFor="push-test" className={label}>Send a test first (recommended)</label>
            <div className="flex gap-2 flex-wrap">
              <input id="push-test" type="tel" className={`${field} flex-1 min-w-[180px]`} value={testNumber} onChange={(e) => setTestNumber(e.target.value)} placeholder="Mobile number signed in to the app" />
              <button type="button" onClick={sendTest} disabled={!!busy} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 font-bold text-slate-700 disabled:opacity-50">
                {busy === 'test' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Smartphone className="w-4 h-4" />} Send test
              </button>
            </div>
          </div>

          <button type="submit" disabled={!!busy || !audience?.phones} className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold disabled:opacity-50 disabled:cursor-not-allowed">
            {busy === 'send' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Send to all app users
          </button>
        </form>

        <div className={`${card} p-5`} aria-label="Preview">
          <p className="font-bold text-slate-700 mb-3">Preview</p>
          <div className="rounded-2xl bg-slate-100 p-3">
            <div className="rounded-2xl bg-white shadow-sm p-3 flex gap-3">
              <span className="w-8 h-8 shrink-0 rounded-full bg-brand-600 text-white flex items-center justify-center"><Bell className="w-4 h-4" /></span>
              <div className="min-w-0">
                <p className="text-[10px] text-slate-500">TradeLogix · now</p>
                <p className="font-bold text-slate-900 break-words">{form.title || 'Title'}</p>
                <p className="text-slate-600 break-words whitespace-pre-line">{form.body || 'Your message'}</p>
              </div>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 mt-3">Phones may shorten long messages. Customers can turn off "Offers and news" in their phone settings and still get order updates.</p>
        </div>
      </div>

      <div className={`${card} p-5 space-y-4`}>
        <h3 className="font-display font-bold text-base text-slate-900">Sent notifications</h3>
        {!data ? (
          loadError ? (
            <div className="text-center py-8 space-y-3">
              <p className="text-slate-600">{loadError}</p>
              <button type="button" onClick={load} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-700 hover:bg-slate-50">Try again</button>
            </div>
          ) : <TableSkeleton rows={4} />
        ) : data.items.length === 0 ? (
          <div className="text-center py-10 space-y-2">
            <Bell className="w-8 h-8 mx-auto text-slate-300" />
            <p className="text-slate-600 font-semibold">Nothing sent yet</p>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-left min-w-[640px]">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <th className="py-2 pr-3 font-bold">Date</th>
                  <th className="py-2 pr-3 font-bold">Notification</th>
                  <th className="py-2 pr-3 font-bold">Opens</th>
                  <th className="py-2 pr-3 font-bold">Phones</th>
                  <th className="py-2 font-bold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((c) => {
                  const [text, tone] = STATUS[c.status] || STATUS.sent;
                  return (
                    <tr key={c.id}>
                      <td className="py-3 pr-3 text-slate-700 whitespace-nowrap">
                        {fmtDateTime(c.createdAt)}
                        {c.createdBy && <div className="text-[10px] text-slate-500">{c.createdBy}</div>}
                      </td>
                      <td className="py-3 pr-3 max-w-[320px]">
                        <div className="font-semibold text-slate-900 break-words">{c.title}</div>
                        <div className="text-[11px] text-slate-500 break-words">{c.body}</div>
                      </td>
                      <td className="py-3 pr-3 text-slate-700">{opensLabel(c.url)}</td>
                      <td className="py-3 pr-3 text-slate-700 whitespace-nowrap">
                        {c.sent.toLocaleString('en-IN')} of {c.phones.toLocaleString('en-IN')}
                        {c.failed > 0 && <div className="text-[10px] text-rose-600">{c.failed.toLocaleString('en-IN')} failed</div>}
                      </td>
                      <td className="py-3"><span className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold ${tone}`}>{text}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pager info={data.pagination} loading={false} noun={data.pagination.total === 1 ? 'notification' : 'notifications'} onPage={setPage} />}
      </div>
    </div>
  );
}

/** Search the shop and pick the one product the notification opens */
function ProductChooser({ products, value, onChange }) {
  const [query, setQuery] = useState('');
  const chosen = value ? products?.find((p) => p.slug === value) : null;
  const loading = products && products.length === 0;

  if (value) {
    return (
      <div>
        <p className={label}>Product</p>
        <div className="flex items-center gap-3 p-2.5 rounded-xl border border-brand-200 bg-brand-50/40">
          <Thumb product={chosen} />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-slate-900 truncate">{chosen?.name || value}</p>
            <p className="text-[10px] text-slate-500 font-mono truncate">/product/{value}</p>
          </div>
          <button type="button" onClick={() => onChange('')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 font-bold text-slate-700">
            <X className="w-3.5 h-3.5" /> Change
          </button>
        </div>
      </div>
    );
  }

  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = words.length
    ? (products || []).filter((p) => words.every((w) => `${p.name} ${p.sku || ''}`.toLowerCase().includes(w))).slice(0, 8)
    : [];

  return (
    <div>
      <label htmlFor="push-product" className={label}>Product</label>
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input id="push-product" className={`${field} pl-9`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by product name or SKU" autoComplete="off" />
      </div>
      {!products ? (
        <p className="text-[11px] text-rose-600 mt-1.5">Products could not be loaded. Reload the page to try again.</p>
      ) : loading ? (
        <p className="text-[11px] text-slate-500 mt-1.5 flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading products…</p>
      ) : words.length > 0 && (
        <ul className="mt-1.5 rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
          {matches.length === 0 && <li className="p-3 text-slate-500">No product matches "{query.trim()}".</li>}
          {matches.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onChange(p.slug)} className="w-full flex items-center gap-3 p-2.5 text-left hover:bg-slate-50">
                <Thumb product={p} />
                <span className="min-w-0">
                  <span className="block font-semibold text-slate-900 truncate">{p.name}</span>
                  {p.sku && <span className="block text-[10px] text-slate-500">SKU {p.sku}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Thumb({ product }) {
  const image = product ? getProductImage(product) : '';
  return image ? (
    <img src={resolveMediaDisplayUrl(image)} alt="" className="w-10 h-10 shrink-0 rounded-lg object-contain bg-white border border-slate-200" />
  ) : (
    <span className="w-10 h-10 shrink-0 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-400"><Package className="w-4 h-4" /></span>
  );
}
