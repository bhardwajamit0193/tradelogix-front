import React from 'react';
import { useStore } from '@nanostores/react';
import {
  cartItems,
  isCartOpen,
  toggleCart,
  updateQuantity,
  removeFromCart,
  cartSubtotal,
  getAvailableStock,
  needsMinimumOrder,
  enrichCartItemsWithTiers,
} from '../../store/cartStore.js';
import { X, ShoppingCart, Plus, Minus, Trash2, ArrowRight, AlertCircle, CheckCircle2 } from 'lucide-react';
import QuantityInput from './QuantityInput.jsx';
import Image from './common/Image.jsx';
import { fetchPlatformSettingsApi } from '../../services/platformSettingsService.js';

export default function CartDrawer() {
  const isOpen = useStore(isCartOpen);
  const items = useStore(cartItems);
  const subtotal = useStore(cartSubtotal);

  const [platformSettings, setPlatformSettings] = React.useState(null);

  React.useEffect(() => {
    fetchPlatformSettingsApi().then((data) => {
      if (data) setPlatformSettings(data);
    });
    enrichCartItemsWithTiers();
  }, [isOpen]);

  // Digital-only carts have no minimum
  const minOrderEnabled = (platformSettings ? platformSettings.minOrderAmountEnabled !== false : true) && needsMinimumOrder(items);
  const minOrderAmount = platformSettings ? (parseFloat(platformSettings.minOrderAmount) || 5000) : 5000;
  const isBelowMinOrder = minOrderEnabled && subtotal < minOrderAmount;
  const remainingAmount = Math.max(0, minOrderAmount - subtotal);
  const minProgressPct = Math.min(100, Math.round((subtotal / minOrderAmount) * 100));

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity"
        onClick={() => toggleCart(false)}
      />

      <div className="fixed inset-y-0 right-0 flex w-full sm:w-auto sm:max-w-full sm:pl-10">
        <div className="w-full sm:w-screen sm:max-w-md h-full bg-white border-l border-slate-200 flex flex-col shadow-2xl">
          {/* Header */}
          <div className="px-4 py-4 sm:p-6 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-brand-50 text-brand-600 border border-brand-100 shrink-0">
                <ShoppingCart className="w-5 h-5" />
              </div>
              <h2 className="font-display font-bold text-lg sm:text-xl text-slate-900 truncate">Your Shopping Cart</h2>
            </div>
            <button
              onClick={() => toggleCart(false)}
              aria-label="Close cart"
              className="p-2 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-all shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Items List */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3 sm:space-y-4">
            {items.length === 0 ? (
              <div className="text-center py-16 space-y-4">
                <div className="w-16 h-16 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto text-slate-400">
                  <ShoppingCart className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 text-base">Your cart is empty</h3>
                  <p className="text-slate-500 text-xs mt-1">Explore our product catalog to add tech gear.</p>
                </div>
                <a
                  href="/shop"
                  onClick={() => toggleCart(false)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl gradient-brand text-white font-semibold text-xs shadow-md hover:opacity-90 transition-all"
                >
                  Browse Storefront
                </a>
              </div>
            ) : (
              items.map((item) => {
                const maxStock = getAvailableStock(item);
                const isMaxReached = item.quantity >= maxStock;

                return (
                  <div
                    key={`${item.id}-${item.variant}`}
                    className="glass-panel p-3 sm:p-3.5 rounded-2xl flex items-start gap-3 border border-slate-200 bg-slate-50/80 hover:border-slate-300 transition-all"
                  >
                    <Image
                      src={item.image || item.featuredImage}
                      alt={item.name}
                      className="w-16 h-16 rounded-xl object-contain border border-slate-200 shrink-0 bg-white"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-semibold text-slate-900 leading-snug line-clamp-2">{item.name}</h4>
                        {/* Remove Button */}
                        <button
                          onClick={() => removeFromCart(item.id, item.variant)}
                          className="p-1 -mt-0.5 -mr-0.5 text-slate-400 hover:text-rose-500 transition-colors shrink-0"
                          title="Remove item"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      {item.variant && item.variant.toLowerCase() !== 'default' && (
                        <p className="text-[11px] text-slate-500">Variant: {item.variant}</p>
                      )}
                      <div className="flex items-baseline gap-1.5 mt-1 flex-wrap">
                        <span className="text-xs font-bold text-brand-600">
                          ₹{typeof item.price === 'number' ? item.price.toLocaleString('en-IN') : item.price}
                        </span>
                        <span className="text-[10px] text-slate-400 font-normal">/ unit</span>
                        {item.basePrice && Number(item.price) < Number(item.basePrice) && (
                          <>
                            <span className="text-[10px] text-slate-400 line-through">
                              ₹{Number(item.basePrice).toLocaleString('en-IN')}
                            </span>
                        
                          </>
                        )}
                      </div>
                      {(() => {
                        const tiers = item.tiers || item.pricing?.tiers || [];
                        if (Array.isArray(tiers) && tiers.length > 0) {
                          const nextTier = [...tiers]
                            .filter((t) => Number(t.minQuantity) > Number(item.quantity))
                            .sort((a, b) => Number(a.minQuantity) - Number(b.minQuantity))[0];
                          if (nextTier && Number(nextTier.minQuantity) <= maxStock) {
                            return (
                              <p className="text-[10px] text-brand-600 font-medium mt-0.5">
                                Add {Number(nextTier.minQuantity) - Number(item.quantity)} more for ₹{parseFloat(nextTier.price).toLocaleString('en-IN')}/unit
                              </p>
                            );
                          }
                        }
                        return null;
                      })()}
                      {maxStock < 9999 && isMaxReached && (
                        <p className="text-[10px] text-amber-600 font-bold mt-0.5 flex items-center gap-1">
                          Max stock ({maxStock}) in cart
                        </p>
                      )}
                      {maxStock < 9999 && !isMaxReached && maxStock <= 5 && (
                        <p className="text-[10px] text-slate-500 font-medium mt-0.5">
                          Only {maxStock} left in stock
                        </p>
                      )}

                    {/* Quantity Modifiers */}
                    <div className="mt-2 inline-flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
                      <button
                        onClick={() => updateQuantity(item.id, item.variant, item.quantity - 1)}
                        className="p-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                        title="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <QuantityInput
                        value={item.quantity}
                        max={maxStock}
                        onCommit={(n) => updateQuantity(item.id, item.variant, n)}
                        maxMessage={(n) => `Only ${n} available in stock for "${item.name}".`}
                        className="w-10 py-0.5 text-xs font-bold text-slate-900"
                      />
                      <button
                        onClick={() => updateQuantity(item.id, item.variant, item.quantity + 1)}
                        disabled={isMaxReached}
                        className={`p-1 rounded-lg transition-colors ${isMaxReached
                            ? 'text-slate-300 bg-slate-50 cursor-not-allowed'
                            : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                          }`}
                        title={isMaxReached ? `Only ${maxStock} available in stock` : 'Increase quantity'}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer Summary */}
          {items.length > 0 && (
            <div className="p-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-200 bg-white space-y-3 sm:space-y-4">
              {/* Price Breakdown */}
              <div className="space-y-1.5 text-xs text-slate-500">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="text-slate-800 font-medium">₹{subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Estimated Shipping</span>
                  <span className="text-emerald-600 font-bold">FREE</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                  <span>Total</span>
                  <span className="text-brand-600 font-display text-base">₹{subtotal.toFixed(2)}</span>
                </div>
              </div>

              {/* Minimum Order Amount Threshold Alert & Progress */}
              {minOrderEnabled && items.length > 0 && (
                <div className={`p-3 rounded-xl border text-xs ${isBelowMinOrder
                    ? 'bg-amber-50/90 border-amber-200 text-amber-900'
                    : 'bg-emerald-50/90 border-emerald-200 text-emerald-900'
                  }`}>
                  <div className="flex items-center justify-between gap-2 font-bold mb-1.5">
                    <span className="flex items-center gap-1.5">
                      {isBelowMinOrder ? (
                        <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      )}
                      <span>Minimum Wholesale Order: ₹{minOrderAmount.toLocaleString('en-IN')}</span>
                    </span>
                    <span className="text-[11px] font-mono shrink-0">
                      {isBelowMinOrder ? `${minProgressPct}%` : '✓ Met'}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden mb-2">
                    <div
                      className={`h-full transition-all duration-300 ${isBelowMinOrder ? 'bg-amber-500' : 'bg-emerald-500'}`}
                      style={{ width: `${minProgressPct}%` }}
                    />
                  </div>
                  {isBelowMinOrder ? (
                    <p className="text-[11px] text-amber-800">
                      Add products worth <strong>₹{remainingAmount.toLocaleString('en-IN')}</strong> more to meet the wholesale order requirement.
                    </p>
                  ) : (
                    <p className="text-[11px] text-emerald-700 font-semibold">
                      Order requirement met! You can proceed to checkout.
                    </p>
                  )}
                </div>
              )}

              {/* Action CTAs */}
              <div className="pt-2">
                {isBelowMinOrder ? (
                  <button
                    type="button"
                    disabled
                    className="w-full py-3.5 text-center rounded-xl bg-slate-200 text-slate-400 text-xs font-bold cursor-not-allowed flex items-center justify-center gap-2"
                    title={`The minimum order amount must be ₹${minOrderAmount.toLocaleString('en-IN')} or greater.`}
                  >
                    <span>Min. Order ₹{minOrderAmount.toLocaleString('en-IN')} (Add ₹{remainingAmount.toLocaleString('en-IN')} more)</span>
                  </button>
                ) : (
                  <a
                    href="/checkout"
                    onClick={() => toggleCart(false)}
                    className="w-full py-3.5 text-center rounded-xl gradient-brand text-white text-xs font-bold shadow-md hover:opacity-90 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    Proceed to Checkout <ArrowRight className="w-4 h-4" />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
