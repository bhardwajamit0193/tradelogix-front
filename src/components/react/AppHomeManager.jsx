import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowDown, ArrowUp, Award, ChevronDown, GripVertical, Image as ImageIcon, LayoutGrid, Loader2, Megaphone,
  Package, Plus, RotateCcw, Save, Search, ShieldCheck, Trash2, Zap,
} from 'lucide-react';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { confirmDialog } from '../../utils/dialogs.js';
import MediaLibraryModal from './MediaLibraryModal.jsx';
import { CategoryPicker, cleanMediaUrl, fetchAllShopProducts, getProductImage, ProductPicker, resolveMediaDisplayUrl } from './AdminPageEditor.jsx';
import { call, card, fmtDateTime, TableSkeleton } from './CartLinks.jsx';

const PATH = '/api/logix-portal/app-home';
/** Same limits as backend/src/app-home/app-home.sections.ts */
const MAX = { promo: 5, products: 8, slides: 10, perProducts: 8 };
/** How many categories the app draws on Home */
const CATEGORIES_SHOWN = 8;

const field = 'w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500';
const labelClass = 'block font-bold text-slate-700 mb-1.5';
const outlineButton = 'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-bold text-slate-700 disabled:opacity-50 disabled:cursor-not-allowed';

const TYPES = {
  banners: { name: 'Banners', icon: ImageIcon },
  quickTiles: { name: 'Quick buttons', icon: Zap },
  categories: { name: 'Categories', icon: LayoutGrid },
  promo: { name: 'Promo banner', icon: Megaphone },
  brands: { name: 'Brands', icon: Award },
  products: { name: 'Products', icon: Package },
  trust: { name: 'Trust points', icon: ShieldCheck },
};
/** Product rows go by their own title, since there are several */
const nameOf = (s) => (s.type === 'products' && s.title.trim()) || TYPES[s.type].name;
const QUICK_BUTTONS = [['orders', 'My Orders'], ['reorder', 'Quick Reorder'], ['carts', 'Sales Carts'], ['support', 'Support']];
const QUICK_LABEL_MAX = 16;
const removable = (type) => type === 'promo' || type === 'products';

const uid = (prefix) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const blank = {
  promo: () => ({ id: uid('promo'), type: 'promo', enabled: true, image: '', title: '', link: '/shop' }),
  products: () => ({ id: uid('products'), type: 'products', enabled: true, title: '', source: 'newest', category: '', products: [], limit: 8 }),
};

/** What stops this section from being saved, or null (the backend checks the same) */
function problemOf(s) {
  if (!s.enabled) return null;
  if (s.type === 'banners') return !s.slides.length ? 'Add a banner, or switch this section off.' : s.slides.some((x) => !x.image) ? 'Choose an image for every banner.' : null;
  if (s.type === 'promo') return s.image ? null : 'Choose an image.';
  if (s.type === 'trust') return s.items.some((t) => t.title.trim()) ? null : 'Enter at least one point.';
  if (s.type === 'quickTiles') return Object.values(s.labels).every((t) => t.trim()) ? null : 'Enter a name for every button.';
  if ('title' in s && !s.title.trim()) return 'Enter a title.';
  if (s.type === 'categories' && s.mode === 'custom' && !s.categories.length) return 'Choose at least one category.';
  if (s.type === 'brands' && s.mode === 'custom' && !s.brands.length) return 'Choose at least one brand.';
  if (s.type === 'products' && s.source === 'category' && !s.category) return 'Choose a category.';
  if (s.type === 'products' && s.source === 'manual' && !s.products.length) return 'Choose at least one product.';
  return null;
}

/** The products a section would show. "Newest" follows the shop's own order, as the app does. */
function productsOf(s, products, categories) {
  if (s.source === 'manual') return s.products.map((k) => products.find((p) => p.id === k || p.slug === k)).filter(Boolean);
  if (s.source === 'category') {
    const ids = new Set([s.category]);
    for (let size = 0; size !== ids.size;) {
      size = ids.size;
      categories.forEach((c) => c.parentId && ids.has(c.parentId) && ids.add(c.id));
    }
    return products.filter((p) => (p.categories || []).some((c) => ids.has(c?.id))).slice(0, s.limit);
  }
  return products.slice(0, s.limit);
}

const findByKey = (list, k) => list.find((c) => c.id === k || c.name === k || c.slug === k);

/** The admin's own image for a listed category or brand, else the app's automatic one (only categories have one) */
function imageOf(s, key, item) {
  if (s.images[key]) return { image: resolveMediaDisplayUrl(s.images[key]), own: true };
  return { image: resolveMediaDisplayUrl(item.photo || ''), own: false };
}
const keyIn = (list, item) => list.find((k) => k === item.id || k === item.name || k === item.slug);

const brandsOf = (s, brands) => (s.mode === 'custom' ? s.brands.map((k) => findByKey(brands, k)).filter(Boolean) : brands);

const categoriesOf = (s, categories) => (s.mode === 'custom'
  ? s.categories.map((k) => findByKey(categories, k)).filter(Boolean)
  : categories.filter((c) => !c.parentId && c.productCount !== 0)
).slice(0, CATEGORIES_SHOWN);

function summaryOf(s, categories) {
  switch (s.type) {
    case 'banners': return `${s.slides.length} ${s.slides.length === 1 ? 'banner' : 'banners'}`;
    case 'quickTiles': return Object.values(s.labels).join(', ');
    case 'categories': return `${s.title} · ${s.mode === 'custom' ? `${s.categories.length} chosen` : 'all categories'}`;
    case 'promo': return s.title || 'One clickable image';
    case 'brands': return `${s.title} · ${s.mode === 'custom' ? `${s.brands.length} chosen` : 'all brands'}`;
    case 'products': {
      const what = s.source === 'manual' ? `${s.products.length} chosen` : s.source === 'category' ? categories.find((c) => c.id === s.category)?.name || 'one category' : 'newest';
      return `Products · ${what}`;
    }
    default: return s.items.map((t) => t.title).filter(Boolean).join(', ');
  }
}

function Switch({ checked, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={`relative w-10 h-6 rounded-full shrink-0 transition-colors ${checked ? 'bg-brand-600' : 'bg-slate-300'}`}>
      <span className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform ${checked ? 'translate-x-4' : ''}`} />
    </button>
  );
}

function IconButton({ label, icon: Icon, danger, ...props }) {
  return (
    <button type="button" aria-label={label} title={label} className={`p-1.5 rounded-lg disabled:opacity-30 ${danger ? 'text-rose-600 hover:bg-rose-50' : 'text-slate-500 hover:bg-slate-100'}`} {...props}>
      <Icon className="w-4 h-4" />
    </button>
  );
}

function TextField({ id, label, value, max, onChange, placeholder }) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <input id={id} className={field} value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/** What a banner opens. The app can only open its own screens, so this is a list, not a web address. */
function LinkField({ id, value, onChange, categories, products }) {
  const category = /^\/shop\?category=([^&]+)$/.exec(value)?.[1];
  const product = /^\/shop\/(.+)$/.exec(value)?.[1];
  const kind = category !== undefined ? 'category' : product !== undefined ? 'product' : ['', '/shop', '/orders'].includes(value) ? value : 'other';
  const choose = (next) => {
    if (next === 'category') onChange(categories[0] ? `/shop?category=${categories[0].slug}` : '/shop');
    else if (next === 'product') onChange(products[0] ? `/shop/${products[0].slug}` : '/shop');
    else if (next !== 'other') onChange(next);
  };
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label htmlFor={id} className={labelClass}>When tapped, open</label>
        <select id={id} className={field} value={kind} onChange={(e) => choose(e.target.value)}>
          <option value="/shop">All products</option>
          <option value="category">A category</option>
          <option value="product">A product</option>
          <option value="/orders">My orders</option>
          <option value="">Nothing</option>
          {kind === 'other' && <option value="other">Shop filter ({value})</option>}
        </select>
      </div>
      {kind === 'category' && (
        <div>
          <label htmlFor={`${id}-category`} className={labelClass}>Category</label>
          <select id={`${id}-category`} className={field} value={category} onChange={(e) => onChange(`/shop?category=${e.target.value}`)}>
            {!categories.some((c) => c.slug === category) && <option value={category}>{category} (not found)</option>}
            {categories.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
          </select>
        </div>
      )}
      {kind === 'product' && (
        <div>
          <label htmlFor={`${id}-product`} className={labelClass}>Product</label>
          <select id={`${id}-product`} className={field} value={product} onChange={(e) => onChange(`/shop/${e.target.value}`)}>
            {!products.some((p) => p.slug === product) && <option value={product}>{product} (not found)</option>}
            {products.map((p) => <option key={p.id} value={p.slug}>{p.name}</option>)}
          </select>
        </div>
      )}
    </div>
  );
}

/** One clickable image: used by the banners and the promo banner */
function BannerFields({ id, banner, onChange, pickImage, categories, products }) {
  const choose = () => pickImage((image) => onChange({ image }));
  return (
    <div className="space-y-3">
      <button type="button" onClick={choose} className="block w-full rounded-xl border border-dashed border-slate-300 hover:border-brand-400 bg-slate-50 overflow-hidden" aria-label={banner.image ? 'Change image' : 'Choose image'}>
        {banner.image
          ? <img src={resolveMediaDisplayUrl(banner.image)} alt="" className="w-full max-h-44 object-contain" />
          : <span className="flex flex-col items-center gap-1.5 py-8 text-slate-500 font-semibold"><ImageIcon className="w-5 h-5" /> Choose image</span>}
      </button>
      <p className="text-[10px] text-slate-500">
        {banner.image && 'Click the image to change it. '}Best size 1280 × 720. The whole image is shown, never cropped.
      </p>
      <TextField id={`${id}-title`} label="Name (for screen readers, not shown)" value={banner.title} max={150} placeholder="e.g. Diwali laptop sale" onChange={(title) => onChange({ title })} />
      <LinkField id={`${id}-link`} value={banner.link} onChange={(link) => onChange({ link })} categories={categories} products={products} />
    </div>
  );
}

function BannersFields({ section, onChange, ...shared }) {
  const { slides } = section;
  const setSlides = (next) => onChange({ slides: next });
  return (
    <div className="space-y-4">
      {slides.map((slide, i) => (
        <div key={slide.id} className="rounded-xl border border-slate-200 p-3 space-y-3">
          <div className="flex items-center justify-between">
            <p className="font-bold text-slate-800">Banner {i + 1}</p>
            <div className="flex gap-1">
              <IconButton label={`Move banner ${i + 1} up`} icon={ArrowUp} disabled={i === 0} onClick={() => setSlides(arrayMove(slides, i, i - 1))} />
              <IconButton label={`Move banner ${i + 1} down`} icon={ArrowDown} disabled={i === slides.length - 1} onClick={() => setSlides(arrayMove(slides, i, i + 1))} />
              <IconButton label={`Remove banner ${i + 1}`} icon={Trash2} danger onClick={() => setSlides(slides.filter((x) => x.id !== slide.id))} />
            </div>
          </div>
          <BannerFields id={slide.id} banner={slide} onChange={(patch) => setSlides(slides.map((x) => (x.id === slide.id ? { ...x, ...patch } : x)))} {...shared} />
        </div>
      ))}
      <button type="button" className={outlineButton} disabled={slides.length >= MAX.slides} onClick={() => setSlides([...slides, { id: uid('slide'), image: '', title: '', link: '/shop' }])}>
        <Plus className="w-4 h-4" /> Add banner
      </button>
    </div>
  );
}

function SectionFields({ section: s, onChange, pickImage, categories, products, brands }) {
  const shared = { pickImage, categories, products };
  // Choosing "only the ones I choose" starts from the full list, ready to reorder, trim and give images
  const listFields = (listKey, all, noun) => (
    <>
      <div>
        <label htmlFor={`${s.id}-mode`} className={labelClass}>Show</label>
        <select id={`${s.id}-mode`} className={field} value={s.mode} onChange={(e) => onChange({ mode: e.target.value, ...(e.target.value === 'custom' && !s[listKey].length ? { [listKey]: all.map((x) => x.name) } : {}) })}>
          <option value="all">{noun === 'brands' ? 'All brands' : 'All main categories'}</option>
          <option value="custom">Only the ones I choose (set order and images)</option>
        </select>
      </div>
      {s.mode === 'custom' && (
        <CategoryPicker
          noun={noun}
          categories={all}
          selected={s[listKey]}
          onChange={(next) => onChange({ [listKey]: next })}
          imageOf={(key, item) => imageOf(s, key, item)}
          onPickImage={(key) => pickImage((image) => onChange({ images: { ...s.images, [key]: image } }))}
          onClearImage={(key) => onChange({ images: Object.fromEntries(Object.entries(s.images).filter(([k]) => k !== key)) })}
        />
      )}
    </>
  );
  const title = (placeholder) => <TextField id={`${s.id}-title`} label="Title" value={s.title} max={60} placeholder={placeholder} onChange={(value) => onChange({ title: value })} />;
  switch (s.type) {
    case 'banners':
      return <BannersFields section={s} onChange={onChange} {...shared} />;
    case 'promo':
      return <BannerFields id={s.id} banner={s} onChange={onChange} {...shared} />;
    case 'quickTiles':
      return (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            {QUICK_BUTTONS.map(([key, name]) => (
              <TextField key={key} id={`${s.id}-${key}`} label={`Name of "${name}"`} value={s.labels[key]} max={QUICK_LABEL_MAX} placeholder={name} onChange={(value) => onChange({ labels: { ...s.labels, [key]: value } })} />
            ))}
          </div>
          <p className="text-slate-500">Only the name changes; each button still opens the same screen. Short names fit best.</p>
        </div>
      );
    case 'brands':
      return (
        <div className="space-y-3">
          {title('e.g. Shop by Brand')}
          {listFields('brands', brands, 'brands')}
          <p className="text-slate-500">{s.mode === 'custom' ? 'Click the picture box to choose a logo. Brands without one show their name.' : 'Shows every brand that has products.'}</p>
        </div>
      );
    case 'categories':
      return (
        <div className="space-y-3">
          {title('e.g. Shop by Category')}
          {listFields('categories', categories, 'categories')}
          <p className="text-slate-500">
            {s.mode === 'custom' && 'Click a picture to choose your own image. Without one, the app uses a product photo. '}
            The app shows the first {CATEGORIES_SHOWN} and a "View All" link. Categories without products are left out.
          </p>
        </div>
      );
    case 'products':
      return (
        <div className="space-y-3">
          {title('e.g. Best Selling Products')}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`${s.id}-source`} className={labelClass}>Show</label>
              <select id={`${s.id}-source`} className={field} value={s.source} onChange={(e) => onChange({ source: e.target.value })}>
                <option value="newest">Newest products</option>
                <option value="category">Products of one category</option>
                <option value="manual">Only the ones I choose</option>
              </select>
            </div>
            {s.source === 'category' && (
              <div>
                <label htmlFor={`${s.id}-category`} className={labelClass}>Category</label>
                <select id={`${s.id}-category`} className={field} value={s.category} onChange={(e) => onChange({ category: e.target.value })}>
                  <option value="">Choose a category</option>
                  {s.category && !categories.some((c) => c.id === s.category) && <option value={s.category}>Category not found</option>}
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            )}
            {s.source !== 'manual' && (
              <div>
                <label htmlFor={`${s.id}-limit`} className={labelClass}>How many products</label>
                <select id={`${s.id}-limit`} className={field} value={s.limit} onChange={(e) => onChange({ limit: Number(e.target.value) })}>
                  {[2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            )}
          </div>
          {s.source === 'manual' && <ProductPicker products={products} selected={s.products} max={MAX.perProducts} onChange={(next) => onChange({ products: next })} />}
        </div>
      );
    default:
      return (
        <div className="space-y-4">
          {s.items.map((item, i) => {
            const set = (patch) => onChange({ items: s.items.map((x, n) => (n === i ? { ...x, ...patch } : x)) });
            return (
              <div key={i} className="grid gap-3 sm:grid-cols-[1fr_2fr]">
                <TextField id={`${s.id}-${i}-title`} label={`Point ${i + 1}`} value={item.title} max={60} placeholder="e.g. Free shipping" onChange={(value) => set({ title: value })} />
                <TextField id={`${s.id}-${i}-text`} label="Text" value={item.description} max={200} onChange={(value) => set({ description: value })} />
              </div>
            );
          })}
          <p className="text-slate-500">Points without a title are not shown.</p>
        </div>
      );
  }
}

function SectionCard({ section, open, onToggle, onChange, onRemove, summary, problem, children }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: section.id });
  const Icon = TYPES[section.type].icon;
  const name = nameOf(section);
  return (
    <li ref={setNodeRef} data-section={section.id} style={{ transform: CSS.Translate.toString(transform), transition }} className={`${card} ${isDragging ? 'relative z-10 ring-2 ring-brand-500/30' : ''}`}>
      <div className="flex items-center gap-2 sm:gap-3 p-3">
        <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Drag to move ${name}`} className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-grab active:cursor-grabbing touch-none">
          <GripVertical className="w-4 h-4" />
        </button>
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex-1 min-w-0 flex items-center gap-3 text-left">
          <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${section.enabled ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-400'}`}><Icon className="w-4 h-4" /></span>
          <span className="min-w-0 flex-1">
            <span className={`block font-bold ${section.enabled ? 'text-slate-900' : 'text-slate-500'}`}>{name}</span>
            <span className={`block text-[11px] truncate ${problem ? 'text-rose-600 font-semibold' : 'text-slate-500'}`}>{problem || summary}</span>
          </span>
          <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {removable(section.type) && <IconButton label={`Remove ${name}`} icon={Trash2} danger onClick={onRemove} />}
        <Switch checked={section.enabled} onChange={(enabled) => onChange({ enabled })} label={`Show ${name}`} />
      </div>
      {open && <div className="border-t border-slate-100 p-4">{children}</div>}
    </li>
  );
}

/** A sketch of the app's home screen: right order and content, not the app's exact look */
function Preview({ sections, categories, products, brands }) {
  const heading = (title) => <p className="font-bold text-[11px] text-slate-900 px-3 mb-1.5 truncate">{title || 'Title'}</p>;
  const banner = (src) => (src
    ? <img src={resolveMediaDisplayUrl(src)} alt="" className="w-full rounded-lg" />
    : <div className="rounded-lg bg-slate-200 text-slate-500 text-[10px] flex items-center justify-center" style={{ aspectRatio: '16 / 9' }}>No image</div>);
  const thumb = (s, listed, item) => {
    const { image } = imageOf(s, s.mode === 'custom' ? keyIn(listed, item) : undefined, item);
    return image ? <img src={image} alt="" className="w-full h-full object-contain" /> : null;
  };
  const draw = (s) => {
    switch (s.type) {
      case 'banners':
        return (
          <div className="px-3">
            {banner(s.slides[0]?.image)}
            {s.slides.length > 1 && <div className="flex justify-center gap-1 mt-1.5">{s.slides.map((x, i) => <span key={x.id} className={`h-1 rounded-full ${i ? 'w-1 bg-slate-300' : 'w-3 bg-brand-700'}`} />)}</div>}
          </div>
        );
      case 'promo':
        return <div className="px-3">{banner(s.image)}</div>;
      case 'quickTiles':
        return <div className="grid grid-cols-4 gap-1.5 px-3">{QUICK_BUTTONS.map(([key]) => <div key={key} className="min-w-0 truncate rounded-lg border border-slate-200 bg-white py-2 px-0.5 text-center text-[8px] font-semibold text-slate-700">{s.labels[key]}</div>)}</div>;
      case 'categories':
        return <>{heading(s.title)}<div className="grid grid-cols-4 gap-1.5 px-3">{categoriesOf(s, categories).map((c) => <div key={c.id} className="text-center min-w-0"><div className="aspect-square rounded-lg border border-slate-200 bg-white p-1">{thumb(s, s.categories, c)}</div><p className="text-[8px] truncate text-slate-700 mt-0.5">{c.name}</p></div>)}</div></>;
      case 'brands':
        return <>{heading(s.title)}<div className="flex gap-1.5 px-3 overflow-hidden">{brandsOf(s, brands).slice(0, 8).map((b) => <div key={b.id} className="min-w-16 h-8 px-1.5 py-1 shrink-0 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-[9px] font-bold text-brand-800">{thumb(s, s.brands, b) || b.name}</div>)}</div></>;
      case 'products':
        return (
          <>
            {heading(s.title)}
            <div className="flex gap-1.5 px-3 overflow-hidden">
              {productsOf(s, products, categories).map((p) => (
                <div key={p.id} className="w-24 shrink-0 rounded-lg border border-slate-200 bg-white p-1.5">
                  <div className="aspect-square bg-slate-50 rounded flex items-center justify-center">{getProductImage(p) && <img src={resolveMediaDisplayUrl(getProductImage(p))} alt="" loading="lazy" className="max-w-full max-h-full object-contain" />}</div>
                  <p className="text-[8px] leading-tight line-clamp-2 text-slate-800 mt-1">{p.name}</p>
                </div>
              ))}
            </div>
          </>
        );
      default:
        return <div className="mx-3 rounded-lg border border-slate-200 bg-white p-2 space-y-1">{s.items.filter((t) => t.title).map((t, i) => <p key={i} className="text-[9px] text-slate-700 truncate"><b>{t.title}</b> {t.description}</p>)}</div>;
    }
  };
  return (
    <div className={`${card} p-5 lg:sticky lg:top-24`} aria-label="Preview">
      <p className="font-bold text-slate-700">Preview</p>
      <p className="text-[11px] text-slate-500 mb-3">Order and content. The app's exact look differs a little.</p>
      <div className="mx-auto w-full max-w-[270px] rounded-[28px] border-[6px] border-slate-800 overflow-hidden bg-slate-50">
        <div className="bg-brand-700 text-white px-3 pt-4 pb-3 rounded-b-2xl">
          <p className="font-display font-bold text-xs mb-2">TradeLogix</p>
          <div className="bg-white rounded-lg px-2 py-1.5 text-[9px] text-slate-500 flex items-center gap-1"><Search className="w-3 h-3" /> Search products…</div>
        </div>
        <div className="h-[440px] overflow-y-auto space-y-4 py-3">
          {sections.filter((s) => s.enabled).map((s) => <div key={s.id} data-preview-section={s.id}>{draw(s)}</div>)}
        </div>
      </div>
    </div>
  );
}

export default function AppHomeManager() {
  const [info, setInfo] = useState(null); // { custom, updatedBy, updatedAt }
  const [sections, setSections] = useState([]);
  const [savedCopy, setSavedCopy] = useState('');
  const [loadError, setLoadError] = useState('');
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState(null); // 'save' | 'reset'
  const [loadedCategories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [products, setProducts] = useState([]);
  const [onImage, setOnImage] = useState(null); // what to do with the image picked in the media library
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const show = ({ sections: next, ...rest }) => {
    setInfo(rest);
    setSections(next);
    setSavedCopy(JSON.stringify(next));
  };

  const load = () => {
    setLoadError('');
    // no-store: the site keeps answers for 30 s, which could bring back content from before a save
    call(PATH, { cache: 'no-store' }).then(show).catch((err) => setLoadError(err.message));
  };

  useEffect(() => {
    load();
    const photos = call('/api/app/categories').catch(() => []);
    call('/api/all-categories')
      .then(async (list) => {
        const photoOf = new Map((await photos).map((c) => [c.id, c.image]));
        setCategories((Array.isArray(list) ? list : []).filter((c) => c.slug).map((c) => ({ ...c, photo: photoOf.get(c.id) })));
      })
      .catch(() => {});
    call('/api/app/brands').then((list) => setBrands(Array.isArray(list) ? list : [])).catch(() => {});
    fetchAllShopProducts().then(setProducts).catch(() => {});
  }, []);

  // The app's category photos include the images saved here, so those aren't the automatic ones
  const categories = useMemo(() => {
    const saved = savedCopy ? JSON.parse(savedCopy).find((s) => s.type === 'categories') : null;
    const own = new Set(Object.values(saved?.images || {}));
    return loadedCategories.map((c) => (own.has(c.photo) ? { ...c, photo: '' } : c));
  }, [loadedCategories, savedCopy]);

  const dirty = useMemo(() => !!info && JSON.stringify(sections) !== savedCopy, [info, sections, savedCopy]);
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    // Menu links change pages without a reload; cancelling that makes Astro load the page normally, which warns
    const reload = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    document.addEventListener('astro:before-preparation', reload);
    return () => {
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('astro:before-preparation', reload);
    };
  }, [dirty]);

  const update = (id, patch) => setSections((all) => all.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  const add = (type) => {
    const section = blank[type]();
    // Above the trust points when they close the screen, as they usually do
    const at = sections[sections.length - 1]?.type === 'trust' ? sections.length - 1 : sections.length;
    setSections([...sections.slice(0, at), section, ...sections.slice(at)]);
    setOpenId(section.id);
  };

  const remove = async (section) => {
    if (await confirmDialog({ title: `Remove "${nameOf(section)}"?`, text: 'It leaves the app when you save.', confirmButtonText: 'Remove' })) {
      setSections((all) => all.filter((s) => s.id !== section.id));
    }
  };

  const dragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    setSections((all) => arrayMove(all, all.findIndex((s) => s.id === active.id), all.findIndex((s) => s.id === over.id)));
  };

  const save = async () => {
    const wrong = sections.find(problemOf);
    if (wrong) {
      setOpenId(wrong.id);
      toast.error(`${nameOf(wrong)}: ${problemOf(wrong)}`);
      return;
    }
    setBusy('save');
    try {
      show(await call(PATH, { method: 'PUT', body: JSON.stringify({ sections }) }));
      toast.success('Saved. Customers see it the next time Home loads in the app.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  const reset = async () => {
    const yes = await confirmDialog({
      title: 'Follow the website homepage again?',
      text: 'This deletes what you arranged here. The app will show the website homepage content, as before.',
      confirmButtonText: 'Delete and follow',
    });
    if (!yes) return;
    setBusy('reset');
    try {
      show(await call(PATH, { method: 'DELETE' }));
      setOpenId(null);
      toast.success('The app follows the website homepage again.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  if (!info) {
    return (
      <div className={`${card} max-w-6xl mx-auto p-5 text-xs`}>
        {loadError ? (
          <div className="text-center py-8 space-y-3">
            <p className="text-slate-600">{loadError}</p>
            <button type="button" onClick={load} className={outlineButton}>Try again</button>
          </div>
        ) : <TableSkeleton rows={6} />}
      </div>
    );
  }

  const count = (type) => sections.filter((s) => s.type === type).length;

  return (
    <div className="max-w-6xl mx-auto text-xs">
      <div className={`${card} p-4 mb-5 flex flex-wrap items-center justify-between gap-3 sticky top-2 z-20`}>
        <p className="text-slate-600 min-w-0" data-status>
          {dirty ? <b className="text-amber-700">You have unsaved changes.</b>
            : info.custom ? `The app shows this content. Last saved ${fmtDateTime(info.updatedAt)}${info.updatedBy ? ` by ${info.updatedBy}` : ''}.`
              : 'The app follows the website homepage now. Save here to give it its own content.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {info.custom && (
            <button type="button" onClick={reset} disabled={!!busy} className={outlineButton}>
              {busy === 'reset' ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />} Follow website
            </button>
          )}
          <button type="button" onClick={save} disabled={!!busy || (info.custom && !dirty)} className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold disabled:opacity-50 disabled:cursor-not-allowed">
            {busy === 'save' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save
          </button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] items-start">
        <div className="space-y-3 min-w-0">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dragEnd}>
            <SortableContext items={sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
              <ol className="space-y-2.5">
                {sections.map((s) => (
                  <SectionCard
                    key={s.id}
                    section={s}
                    open={openId === s.id}
                    summary={summaryOf(s, categories)}
                    problem={problemOf(s)}
                    onToggle={() => setOpenId(openId === s.id ? null : s.id)}
                    onChange={(patch) => update(s.id, patch)}
                    onRemove={() => remove(s)}
                  >
                    <SectionFields section={s} onChange={(patch) => update(s.id, patch)} pickImage={(use) => setOnImage(() => use)} categories={categories} products={products} brands={brands} />
                  </SectionCard>
                ))}
              </ol>
            </SortableContext>
          </DndContext>
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" className={outlineButton} disabled={count('products') >= MAX.products} onClick={() => add('products')}><Plus className="w-4 h-4" /> Add product section</button>
            <button type="button" className={outlineButton} disabled={count('promo') >= MAX.promo} onClick={() => add('promo')}><Plus className="w-4 h-4" /> Add promo banner section</button>
          </div>
        </div>
        <Preview sections={sections} categories={categories} products={products} brands={brands} />
      </div>

      {onImage && (
        <MediaLibraryModal
          isOpen
          onClose={() => setOnImage(null)}
          onSelect={(media) => {
            // Keep only the path of our own uploads, so the image still loads if the server's address changes
            onImage(cleanMediaUrl(media).replace(/^https?:\/\/[^/]+(?=\/uploads\/)/, ''));
            setOnImage(null);
          }}
        />
      )}
    </div>
  );
}
