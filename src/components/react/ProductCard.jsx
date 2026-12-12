import React, { useState, useEffect } from 'react';
import AddToCartButton from './AddToCartButton.jsx';
import { formatPrice } from '../../utils/formatters.js';
import { useStore } from '@nanostores/react';
import { userStore } from '../../store/authStore.js';
import Image from './common/Image.jsx';

export const getBadgeStyle = (badge) => {
  switch (badge) {
    case 'Best Seller':
      return 'bg-amber-500 text-white border-amber-400 font-bold shadow-sm';
    case 'Pro Choice':
      return 'bg-brand-600 text-white border-brand-500 font-bold shadow-sm';
    case 'Hot Item':
      return 'bg-rose-500 text-white border-rose-400 font-bold shadow-sm';
    case 'New Arrival':
      return 'bg-emerald-600 text-white border-emerald-500 font-bold shadow-sm';
    default:
      return 'bg-amber-100 text-amber-900 border-amber-300 font-bold shadow-sm';
  }
};

export const ProductCardSkeleton = () => {
  return (
    <div className="glass-panel rounded-3xl p-4 flex flex-col justify-between border border-slate-200/80 bg-white/90 shadow-sm animate-pulse">
      <div>
        {/* Skeleton Image */}
        <div className="w-full aspect-[4/3] rounded-2xl bg-slate-200/70 mb-4" />

        {/* Skeleton Category */}
        <div className="flex items-center justify-between mb-2">
          <div className="h-3 w-20 bg-slate-200 rounded" />
        </div>

        {/* Skeleton Title */}
        <div className="space-y-2 mb-4">
          <div className="h-4 w-full bg-slate-200 rounded" />
          <div className="h-4 w-3/4 bg-slate-200 rounded" />
        </div>
      </div>

      {/* Skeleton Price & Button */}
      <div className="flex items-center justify-between pt-4 border-t border-slate-100 mt-2">
        <div className="h-6 w-24 bg-slate-200 rounded" />
        <div className="h-9 w-24 bg-slate-200 rounded-xl" />
      </div>
    </div>
  );
};

class CardErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error, info) {
    console.warn('ProductCard failed to render:', error, info);
  }
  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

function ProductCardInner({ product, hydrated = true }) {
  if (!product || typeof product !== 'object') {
    return null;
  }

  const defaultFallbackImage = '/placeholder-product.svg';
  const user = useStore(userStore);
  // Signed-in state comes from localStorage (unknown to the server): only apply it after hydration
  const isLoggedIn = hydrated && user?.isLoggedIn;

  const displayImage = product.featuredImage || product.image || (Array.isArray(product.images) && product.images[0]) || defaultFallbackImage;

  const resolveCategory = (cat) => {
    if (!cat) return '';
    if (typeof cat === 'string') return cat;
    if (typeof cat === 'object') {
      return typeof cat.name === 'string' ? cat.name : (typeof cat.title === 'string' ? cat.title : (typeof cat.slug === 'string' ? cat.slug : ''));
    }
    return '';
  };

  const rawCategory = (Array.isArray(product.categories) && product.categories.length > 0)
    ? resolveCategory(product.categories[0])
    : (typeof product.category === 'string' ? product.category.split(',')[0].trim() : resolveCategory(product.category));
  const displayCategory = rawCategory || 'Hardware';

  const displayName = typeof product.name === 'string'
    ? product.name
    : (typeof product.title === 'string' ? product.title : (typeof product.name?.name === 'string' ? product.name.name : 'Hardware Unit'));

  const displaySlug = product.slug || product.id || '';
  const isInStock = product.inStock !== false && (typeof product.stockCount !== 'number' || product.stockCount > 0);
  const displayBadge = typeof product.badge === 'string' ? product.badge : (typeof product.badge?.name === 'string' ? product.badge.name : null);
  const numPrice = typeof product.price === 'number' ? product.price : parseFloat(product.price) || 0;
  const numOriginalPrice = typeof product.originalPrice === 'number'
    ? product.originalPrice
    : (product.originalPrice ? parseFloat(product.originalPrice) : null);
  const discountPercent = numOriginalPrice && numOriginalPrice > numPrice
    ? Math.round(((numOriginalPrice - numPrice) / numOriginalPrice) * 100)
    : 0;

  // Same value on server and first client render; the current page is used once hydrated
  const loginRedirect = hydrated && typeof window !== 'undefined'
    ? (window.location.pathname + window.location.search)
    : (displaySlug ? `/shop/${displaySlug}` : '/login');

  return (
    <div className="glass-panel glass-panel-hover rounded-3xl p-4 flex flex-col justify-between group border border-slate-200/80 bg-white/90 shadow-sm hover:shadow-xl hover:shadow-slate-200/50 transition-all duration-300">
      <div>
        {/* Product Image Container with High-Contrast Badge & Discount Badge */}
        <a
          href={`/shop/${displaySlug}`}
          className="block relative overflow-hidden rounded-2xl mb-4 bg-slate-50 group"
        >
          {displayBadge && (
            <span
              className={`absolute top-2 left-2 sm:top-3 sm:left-3 z-10 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] uppercase tracking-wider border ${getBadgeStyle(
                displayBadge
              )}`}
            >
              {displayBadge}
            </span>
          )}
          {discountPercent > 0 && (
            <span
              className="absolute top-2 right-2 sm:top-3 sm:right-3 z-10 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] font-black uppercase tracking-wider bg-rose-600 text-white shadow-sm border border-rose-500"
            >
              {discountPercent}% OFF
            </span>
          )}
          <Image
            src={displayImage}
            alt={displayName}
            fallback={defaultFallbackImage}
            className="w-full aspect-[4/3] object-contain p-4 mix-blend-multiply group-hover:scale-105 transition-transform duration-500"
          />
        </a>

        {/* Product Category & Stock Status */}
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1">
          <span className="font-semibold text-brand-600 uppercase tracking-wider text-[11px] sm:text-[10px] truncate min-w-0">
            {displayCategory}
          </span>
          <span
            className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold uppercase tracking-wider border ${
              isInStock ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${isInStock ? 'bg-emerald-500' : 'bg-rose-500'}`} />
            {isInStock ? 'In Stock' : 'Out of Stock'}
          </span>
        </div>

        {/* Product Title */}
        <a href={`/shop/${displaySlug}`} className="block group-hover:text-brand-600 transition-colors">
          <h3 className="font-display font-semibold text-base text-slate-900 mb-2 ">
            {displayName}
          </h3>
        </a>
      </div>

      {/* Product Price & Add to Cart Action */}
      <div className="flex flex-row items-center justify-between gap-2 pt-4 border-t border-slate-100 mt-2 w-full">
        {isLoggedIn && (product.price === null || product.price === undefined) && product.priceUnavailable ? (
          <span className="text-xs font-semibold text-slate-500">Price unavailable — refresh the page</span>
        ) : isLoggedIn && (product.price === null || product.price === undefined) ? (
          // Signed-in buyer whose price is still loading (card came from anonymous server-rendered data)
          <div className="flex items-center justify-between w-full gap-2" aria-busy="true">
            <span className="h-6 w-24 rounded-lg bg-slate-100 animate-pulse" />
            <span className="h-9 w-24 rounded-xl bg-slate-100 animate-pulse" />
          </div>
        ) : isLoggedIn ? (
          <>
            <div className="flex items-baseline gap-1.5 flex-wrap min-w-0">
              <span className="text-xl sm:text-lg font-extrabold font-display text-slate-900">{formatPrice(product.price)}</span>
              {product.originalPrice != null && product.originalPrice !== product.price && (
                <span className="text-xs text-slate-400 line-through">
                  {formatPrice(product.originalPrice)}
                </span>
              )}
            </div>
            <AddToCartButton
              product={{
                ...product,
                name: displayName,
                slug: displaySlug,
                image: displayImage,
                category: displayCategory,
                pricing: product.pricing || null,
                tiers: product.tiers || product.pricing?.tiers || [],
                basePrice: product.basePrice !== undefined ? product.basePrice : (product.pricing?.basePrice ? parseFloat(product.pricing.basePrice) : product.price),
              }}
              compact={true}
            />
          </>
        ) : (
          <a
            href={`/login?redirect=${encodeURIComponent(loginRedirect)}`}
            className="w-full text-center py-2 px-2.5 rounded-xl border border-brand-200 text-brand-600 bg-brand-50 hover:bg-brand-100 font-semibold text-[11px] sm:text-xs transition-colors truncate"
          >
            Sign In to View Price
          </a>
        )}
      </div>
    </div>
  );
}

const API_URL = import.meta.env.PUBLIC_API_URL || (typeof window !== 'undefined' && window.__PUBLIC_API_URL__) || 'http://localhost:6543';

/**
 * The public catalogue API omits wholesale prices for anonymous requests, so cards rendered from
 * anonymous (server-side) data have no price. For a signed-in buyer, load this product's price for
 * their own price group (auth header added by the global API fetch wrapper; responses are cached).
 */
function useViewerPricing(product) {
  const user = useStore(userStore);
  const [pricing, setPricing] = useState(null);
  const slug = product?.slug || product?.id;
  const needsPricing = Boolean(user?.isLoggedIn && slug && (product?.price === null || product?.price === undefined));

  useEffect(() => {
    if (!needsPricing) return;
    let cancelled = false;
    fetch(`${API_URL}/api/shop/products/${encodeURIComponent(slug)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const d = json?.data || json;
        if (cancelled) return;
        if (d && d.price !== null && d.price !== undefined) {
          setPricing({ price: d.price, originalPrice: d.originalPrice, pricing: d.pricing });
        } else {
          // Finished without a price: stop the loader rather than spinning forever
          setPricing({ priceUnavailable: true });
        }
      })
      .catch(() => { if (!cancelled) setPricing({ priceUnavailable: true }); });
    return () => { cancelled = true; };
  }, [needsPricing, slug, user?.accessToken]);

  return pricing && product ? { ...product, ...pricing } : product;
}

export default function ProductCard(props) {
  const product = useViewerPricing(props.product);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => { setHydrated(true); }, []);
  return (
    <CardErrorBoundary>
      <ProductCardInner {...props} product={product} hydrated={hydrated} />
    </CardErrorBoundary>
  );
}
