import React, { useState, useEffect } from 'react';
import { addToCart, cartItems, getAvailableStock } from '../../store/cartStore.js';
import { ShoppingCart, Check, Plus, Minus } from 'lucide-react';
import QuantityInput from './QuantityInput.jsx';
import { useStore } from '@nanostores/react';
import { userStore } from '../../store/authStore.js';

export default function AddToCartButton({ product, showVariantSelector = false, compact = false, showPriceBox = false }) {
  const [selectedVariant, setSelectedVariant] = useState(product.variants?.[0] || 'Default');
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  const user = useStore(userStore);
  const cart = useStore(cartItems);
  const isLoggedIn = user?.isLoggedIn;

  const maxStock = getAvailableStock(product);
  const inCart = cart.find((i) => String(i.id) === String(product?.id) && i.variant === selectedVariant)?.quantity || 0;
  const availableToAdd = Math.max(0, maxStock - inCart);
  const isOutOfStock = maxStock <= 0 || product?.inStock === false;
  const isMaxInCart = inCart >= maxStock && maxStock > 0;
  const canAdd = !isOutOfStock && !isMaxInCart && availableToAdd > 0;

  // Auto-clamp quantity
  useEffect(() => {
    if (availableToAdd > 0 && quantity > availableToAdd) {
      setQuantity(availableToAdd);
    } else if (availableToAdd <= 0 && quantity !== 1) {
      setQuantity(1);
    }
  }, [availableToAdd]);

  const handleAdd = () => {
    if (!canAdd) return;
    const toAdd = Math.min(quantity, availableToAdd);
    if (toAdd <= 0) return;
    if (addToCart(product, toAdd, selectedVariant) === false) return;
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
  };

  if (!isLoggedIn) {
    if (compact) return null;

    return (
      <div className="space-y-4">
        {showPriceBox && (
          <div className="p-5 rounded-2xl border border-dashed border-slate-350 bg-slate-50 text-center space-y-2 mb-2">
            <h4 className="text-sm font-bold text-slate-800">Pricing Locked</h4>
            <p className="text-slate-500 text-[11px] leading-relaxed max-w-sm mx-auto">
              Please sign in with your verified customer account to unlock bulk wholesale prices, volume quantity discounts, and inventory dispatch.
            </p>
          </div>
        )}
        <a
          href={typeof window !== 'undefined' ? `/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}` : (product?.slug ? `/login?redirect=${encodeURIComponent(`/shop/${product.slug}`)}` : '/login')}
          className="w-full py-3 px-6 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-display font-semibold text-xs transition-all flex items-center justify-center gap-2 shadow-md hover:scale-[1.01]"
        >
          Sign In to View
        </a>
      </div>
    );
  }

  if (compact) {
    return (
      <button
        onClick={handleAdd}
        disabled={!canAdd}
        className={`p-2.5 rounded-xl transition-all shadow-sm flex items-center justify-center ${
          !canAdd
            ? 'bg-slate-100 text-slate-300 border border-slate-200 cursor-not-allowed'
            : 'gradient-brand text-white hover:opacity-90'
        }`}
        title={
          isOutOfStock
            ? 'Out of Stock'
            : isMaxInCart
            ? `Max in cart (${inCart}/${maxStock})`
            : 'Add to Cart'
        }
      >
        {added ? <Check className="w-4 h-4 text-emerald-200" /> : <ShoppingCart className="w-4 h-4" />}
      </button>
    );
  }

  return (
    <div className="space-y-4">
      {showPriceBox && (
        <div className="glass-panel p-4 rounded-2xl flex items-baseline gap-3 border border-slate-200 bg-slate-50 mb-4">
          <span className="font-display font-extrabold text-3xl text-slate-900">₹{product.price.toFixed(2)}</span>
          {product.originalPrice && (
            <span className="text-base text-slate-400 line-through">₹{product.originalPrice.toFixed(2)}</span>
          )}
          {product.originalPrice && (
            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200">
              Save ₹{(product.originalPrice - product.price).toFixed(2)}
            </span>
          )}
        </div>
      )}
      {showVariantSelector && product.variants && product.variants.length > 0 && (
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
            Select Variant: <span className="text-slate-900 font-bold">{selectedVariant}</span>
          </label>
          <div className="flex flex-wrap gap-2">
            {product.variants.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setSelectedVariant(v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${selectedVariant === v
                    ? 'bg-brand-50 border-brand-300 text-brand-700 font-semibold shadow-sm'
                    : 'bg-slate-100 border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                  }`}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center gap-3">
          {/* Quantity selector */}
          <div className="flex items-center bg-slate-100 border border-slate-200 rounded-xl p-1 shrink-0">
            <button
              type="button"
              onClick={() => setQuantity(Math.max(1, quantity - 1))}
              disabled={quantity <= 1 || availableToAdd <= 0}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed"
              title="Decrease quantity"
            >
              <Minus className="w-4 h-4" />
            </button>
            <QuantityInput
              value={availableToAdd <= 0 ? 0 : quantity}
              max={availableToAdd}
              onCommit={setQuantity}
              disabled={availableToAdd <= 0}
              maxMessage={(n) => (inCart > 0 ? `Only ${n} more can be added (${inCart} already in cart).` : `Only ${n} available in stock.`)}
              className="w-10 py-1 text-sm font-bold text-slate-900"
            />
            <button
              type="button"
              onClick={() => setQuantity(Math.min(availableToAdd, quantity + 1))}
              disabled={quantity >= availableToAdd || availableToAdd <= 0}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed"
              title={quantity >= availableToAdd ? `Cannot add more (max ${availableToAdd} available)` : 'Increase quantity'}
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {/* Action Button */}
          <button
            type="button"
            onClick={handleAdd}
            disabled={!canAdd}
            className={`flex-1 py-3 px-6 rounded-xl font-display font-semibold text-sm transition-all flex items-center justify-center gap-2 shadow-md ${
              added
                ? 'bg-emerald-600 text-white'
                : !canAdd
                ? 'bg-slate-200 text-slate-400 border border-slate-300 cursor-not-allowed'
                : 'gradient-brand text-white hover:opacity-90 hover:scale-[1.01]'
            }`}
          >
            {added ? (
              <>
                <Check className="w-4 h-4" /> Added to Cart!
              </>
            ) : isOutOfStock ? (
              'Out of Stock'
            ) : isMaxInCart ? (
              `Max Stock in Cart (${inCart})`
            ) : (
              <>
                <ShoppingCart className="w-4 h-4" /> Add to Cart - ₹{(product.price * quantity).toFixed(2)}
              </>
            )}
          </button>
        </div>

        {inCart > 0 && availableToAdd > 0 && (
          <p className="text-[10px] text-slate-500">
            {inCart} in cart (can add up to {availableToAdd} more)
          </p>
        )}
        {isMaxInCart && (
          <p className="text-[10px] text-amber-600 font-semibold">
            Max stock limit ({maxStock}) reached
          </p>
        )}
      </div>
    </div>
  );
}
