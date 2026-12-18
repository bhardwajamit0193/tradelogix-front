import { openLiveEvents } from '../utils/liveEvents.js';
import { atom, computed } from 'nanostores';
import { toast } from 'sonner';
import { fetchWithAuth, onBeforeLogout, userStore } from './authStore.js';

const API_URL = import.meta.env.PUBLIC_API_URL || (typeof window !== 'undefined' && window.__PUBLIC_API_URL__) || 'http://localhost:6543';

const getAuthHeaders = () => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem('tradelogix_user');
    if (raw) {
      const user = JSON.parse(raw);
      if (user?.accessToken) {
        return { Authorization: `Bearer ${user.accessToken}` };
      }
    }
  } catch (e) {}
  return {};
};

// Helper to resolve the correct unit price for a given quantity based on wholesale tiers
export const calculateTierUnitPrice = (item, quantity) => {
  if (!item) return 0;
  const rawBase = item.basePrice !== undefined && item.basePrice !== null
    ? item.basePrice
    : (item.pricing?.basePrice !== undefined ? item.pricing.basePrice : item.price);
  const basePrice = parseFloat(rawBase) || 0;
  const tiers = item.tiers || item.pricing?.tiers || [];
  if (Array.isArray(tiers) && tiers.length > 0) {
    const sorted = [...tiers].sort((a, b) => Number(b.minQuantity) - Number(a.minQuantity));
    const matched = sorted.find((t) => Number(quantity) >= Number(t.minQuantity));
    if (matched && matched.price !== undefined && matched.price !== null) {
      return parseFloat(matched.price);
    }
  }
  return basePrice;
};

// Initial cart state from localStorage if client side
const getInitialCart = () => {
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem('tradelogix_cart');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map((item) => {
            const rawBase = item.basePrice !== undefined && item.basePrice !== null
              ? item.basePrice
              : (item.pricing?.basePrice !== undefined ? item.pricing.basePrice : item.price);
            const basePrice = parseFloat(rawBase) || 0;
            const itemWithBase = { ...item, basePrice };
            const correctPrice = calculateTierUnitPrice(itemWithBase, item.quantity);
            return { ...itemWithBase, price: correctPrice };
          });
        }
      }
    } catch (e) {
      console.error('Failed to load cart state', e);
    }
  }
  return [];
};

export const cartItems = atom(getInitialCart());
export const isCartOpen = atom(false);
export const cartNotification = atom(null);

// Save to local storage on change
if (typeof window !== 'undefined') {
  cartItems.subscribe((items) => {
    try {
      localStorage.setItem('tradelogix_cart', JSON.stringify(items));
    } catch (e) {
      console.error('Failed to persist cart', e);
    }
  });
}

// Automatically enrich cart items that might have missing tiers in localStorage
export const enrichCartItemsWithTiers = async () => {
  if (typeof window === 'undefined') return;
  const currentItems = cartItems.get();
  if (!Array.isArray(currentItems) || currentItems.length === 0) return;

  // Items without tiers, plus any saved with a missing/zero price (re-priced from the API)
  const itemsNeedingTiers = currentItems.filter((i) => !i.tiers || i.tiers.length === 0 || !(Number(i.price) > 0) || !(Number(i.basePrice) > 0) || typeof i.isPhysicalProduct !== 'boolean');
  if (itemsNeedingTiers.length === 0) {
    // Check if any prices mismatch their tier quantities
    let anyPriceMismatch = false;
    const verified = currentItems.map((item) => {
      const expectedPrice = calculateTierUnitPrice(item, item.quantity);
      if (expectedPrice !== item.price) {
        anyPriceMismatch = true;
        return { ...item, price: expectedPrice };
      }
      return item;
    });
    if (anyPriceMismatch) {
      cartItems.set(verified);
    }
    return;
  }

  let hasUpdates = false;
  const updated = [...cartItems.get()];
  const headers = { 'Content-Type': 'application/json', ...getAuthHeaders() };

  await Promise.all(
    itemsNeedingTiers.map(async (item) => {
      try {
        const identifier = item.slug || item.id;
        if (!identifier) return;
        const res = await fetch(`${API_URL}/api/shop/products/${identifier}`, { headers });
        if (!res.ok) return;
        const json = await res.json();
        const p = json.data || json;
        const tiers = p.pricing?.tiers || p.tiers || [];
        const rawBase = p.pricing?.basePrice ? parseFloat(p.pricing.basePrice) : (parseFloat(p.price) || item.price);

        const idx = updated.findIndex((i) => String(i.id) === String(item.id) && i.variant === item.variant);
        if (idx > -1 && typeof p.isPhysicalProduct === 'boolean' && updated[idx].isPhysicalProduct !== p.isPhysicalProduct) {
          updated[idx] = { ...updated[idx], isPhysicalProduct: p.isPhysicalProduct };
          hasUpdates = true;
        }
        const needsRepricing = idx > -1 && !(Number(updated[idx].basePrice) > 0) && rawBase > 0;
        if (idx > -1 && ((Array.isArray(tiers) && tiers.length > 0) || needsRepricing)) {
          updated[idx] = {
            ...updated[idx],
            tiers: Array.isArray(tiers) ? tiers : [],
            basePrice: Number(updated[idx].basePrice) > 0 ? updated[idx].basePrice : rawBase,
            pricing: p.pricing || updated[idx].pricing,
          };
          updated[idx].price = calculateTierUnitPrice(updated[idx], updated[idx].quantity);
          hasUpdates = true;
        }
      } catch (e) {
        // network or offline
      }
    })
  );

  if (hasUpdates) {
    cartItems.set(updated);
  }
};

/**
 * Re-reads each cart item's "Physical product" setting from the shop, so a product the admin
 * later marks digital (or physical) gets the right minimum-order rule in carts saved earlier.
 * Runs once per page load; network failures leave the saved value as it is.
 */
let physicalFlagsRefreshed = false;
export const refreshCartItemPhysicalFlags = async () => {
  if (typeof window === 'undefined' || physicalFlagsRefreshed) return;
  physicalFlagsRefreshed = true;
  const items = cartItems.get();
  if (!Array.isArray(items) || items.length === 0) return;
  const headers = { 'Content-Type': 'application/json', ...getAuthHeaders() };
  const flags = new Map();
  await Promise.all(
    [...new Set(items.map((i) => String(i.id)))].map(async (id) => {
      const item = items.find((i) => String(i.id) === id);
      try {
        const res = await fetch(`${API_URL}/api/shop/products/${item.slug || item.id}`, { headers });
        if (!res.ok) return;
        const json = await res.json();
        const p = json.data || json;
        if (typeof p?.isPhysicalProduct === 'boolean') flags.set(id, p.isPhysicalProduct);
      } catch (e) {
        // offline: keep the saved value
      }
    })
  );
  if (flags.size === 0) return;
  let changed = false;
  const updated = cartItems.get().map((i) => {
    const flag = flags.get(String(i.id));
    if (typeof flag !== 'boolean' || i.isPhysicalProduct === flag) return i;
    changed = true;
    return { ...i, isPhysicalProduct: flag };
  });
  if (changed) cartItems.set(updated);
};

if (typeof window !== 'undefined') {
  setTimeout(() => {
    enrichCartItemsWithTiers();
    refreshCartItemPhysicalFlags();
  }, 100);
}

/**
 * The minimum order applies only when the cart has a physical product. Digital products
 * (software, licences: "Physical product" switched off) can be bought on their own.
 * Items saved before this flag existed count as physical until they are refreshed.
 */
export const needsMinimumOrder = (items) =>
  Array.isArray(items) && items.some((i) => i && i.isPhysicalProduct !== false);

// Computed total count of items in cart
export const cartItemCount = computed(cartItems, (items) => {
  return items.reduce((total, item) => total + item.quantity, 0);
});

// Computed subtotal cost
export const cartSubtotal = computed(cartItems, (items) => {
  return items.reduce((total, item) => total + (item.price * item.quantity), 0);
});

// Helper to resolve available stock for a product or cart item
export const getAvailableStock = (product) => {
  if (!product) return 0;
  if (product.inStock === false) return 0;
  if (typeof product.stockCount === 'number') return Math.max(0, product.stockCount);
  if (typeof product.stock === 'number') return Math.max(0, product.stock);
  if (typeof product.totalStock === 'number') return Math.max(0, product.totalStock);
  if (typeof product.stockCount === 'string' && !isNaN(parseInt(product.stockCount, 10))) {
    return Math.max(0, parseInt(product.stockCount, 10));
  }
  if (typeof product.stock === 'string' && !isNaN(parseInt(product.stock, 10))) {
    return Math.max(0, parseInt(product.stock, 10));
  }
  return product.inStock !== false ? 9999 : 0;
};

// Add item to cart with strict inventory/stock limit checks
const isAdminSession = () => {
  if (typeof window === 'undefined') return false;
  try {
    const user = JSON.parse(localStorage.getItem('tradelogix_user') || 'null');
    return Boolean(user?.isLoggedIn) && String(user?.role || '').toLowerCase() === 'admin';
  } catch (e) {
    return false;
  }
};

export const addToCart = (product, quantity = 1, selectedVariant = null, { silent = false } = {}) => {
  // silent: no toasts, notices or drawer (used when adding the products an admin put in the cart)
  const say = silent ? { error() {}, warning() {}, success() {} } : toast;
  // Every add-to-cart button comes through here. The server refuses admin orders too.
  if (isAdminSession()) {
    say.error("Admin accounts can't place orders.", { id: 'admin-no-orders' });
    return false;
  }

  const variantVal = selectedVariant || product.variant || product.variants?.[0] || 'Default';
  const currentItems = cartItems.get();
  
  const existingIndex = currentItems.findIndex(
    (item) => String(item.id) === String(product.id) && item.variant === variantVal
  );

  const maxStock = getAvailableStock(product);

  // Out of stock guard
  if (maxStock <= 0) {
    say.error(`"${product.name}" is currently out of stock.`);
    if (!silent) cartNotification.set(`"${product.name}" is currently out of stock.`);
    if (!silent) setTimeout(() => cartNotification.set(null), 3500);
    return false;
  }

  const fallbackImage = '/placeholder-product.svg';
  const img = product.featuredImage || product.image || (product.images && product.images[0]) || fallbackImage;
  const rawBase = product.basePrice !== undefined && product.basePrice !== null
    ? product.basePrice
    : (product.pricing?.basePrice !== undefined ? product.pricing.basePrice : product.price);
  const basePrice = parseFloat(rawBase) || 0;
  const tiers = (product.tiers && product.tiers.length > 0)
    ? product.tiers
    : (product.pricing?.tiers || []);

  // Never add an item without a real price (the API withholds prices until the session is valid)
  if (!(basePrice > 0) && !(parseFloat(product.price) > 0)) {
    const msg = `The price for "${product.name}" is still loading. Please try again in a moment.`;
    say.error(msg);
    if (!silent) cartNotification.set(msg);
    if (!silent) setTimeout(() => cartNotification.set(null), 3500);
    return false;
  }

  if (existingIndex > -1) {
    const updated = [...currentItems];
    const currentQty = updated[existingIndex].quantity;
    const remainingAllowed = Math.max(0, maxStock - currentQty);

    if (remainingAllowed <= 0) {
      say.warning(`Cannot add more. All ${maxStock} available unit(s) of "${product.name}" are already in your cart.`);
      if (!silent) cartNotification.set(`Cannot add more. All ${maxStock} available unit(s) of "${product.name}" are already in your cart.`);
      if (!silent) setTimeout(() => cartNotification.set(null), 3500);
      if (!silent) isCartOpen.set(true);
      return false;
    }

    const addQty = Math.min(quantity, remainingAllowed);
    const newQty = currentQty + addQty;
    updated[existingIndex].quantity = newQty;
    updated[existingIndex].stockCount = maxStock;
    if (typeof product.isPhysicalProduct === 'boolean') updated[existingIndex].isPhysicalProduct = product.isPhysicalProduct;
    
    const existingTiers = (tiers && tiers.length > 0)
      ? tiers
      : (updated[existingIndex].tiers && updated[existingIndex].tiers.length > 0 ? updated[existingIndex].tiers : []);
    const existingBasePrice = updated[existingIndex].basePrice !== undefined && updated[existingIndex].basePrice !== null
      ? parseFloat(updated[existingIndex].basePrice)
      : (basePrice || parseFloat(updated[existingIndex].price) || 0);

    updated[existingIndex].tiers = existingTiers;
    updated[existingIndex].basePrice = existingBasePrice;

    // Auto-recalculate unit price for the merged quantity
    const newUnitPrice = calculateTierUnitPrice(
      {
        basePrice: existingBasePrice,
        tiers: existingTiers,
        price: updated[existingIndex].price,
      },
      newQty
    );
    updated[existingIndex].price = newUnitPrice;
    if (!updated[existingIndex].image || updated[existingIndex].image === fallbackImage) {
      updated[existingIndex].image = img;
    }
    cartItems.set(updated);

    if (quantity > remainingAllowed) {
      say.warning(`Added ${addQty} unit(s). Maximum available stock (${maxStock}) reached.`);
    } else {
      say.success(`Added "${product.name}" to your cart.`);
    }
  } else {
    const finalQty = Math.min(quantity, maxStock);
    const initialUnitPrice = calculateTierUnitPrice({ basePrice, tiers, price: product.price }, finalQty);
    cartItems.set([
      ...currentItems,
      {
        id: product.id,
        name: product.name,
        slug: product.slug,
        basePrice,
        price: initialUnitPrice,
        tiers,
        pricing: product.pricing || null,
        image: img,
        featuredImage: img,
        category: product.category,
        variant: variantVal,
        quantity: finalQty,
        stockCount: maxStock,
        isPhysicalProduct: product.isPhysicalProduct !== false,
      },
    ]);

    if (quantity > maxStock) {
      say.warning(`Added ${finalQty} unit(s) of "${product.name}". Only ${maxStock} unit(s) in stock.`);
    } else {
      say.success(`Added "${product.name}" to your cart.`);
    }
  }

  // Automatically open cart drawer
  if (!silent) isCartOpen.set(true);
  return true;
};

// Update item quantity with strict stock limit enforcement
export const updateQuantity = (id, variant, newQuantity) => {
  if (newQuantity <= 0) {
    removeFromCart(id, variant);
    return;
  }
  const currentItems = cartItems.get();
  const targetItem = currentItems.find((item) => String(item.id) === String(id) && item.variant === variant);
  if (!targetItem) return;

  const maxStock = getAvailableStock(targetItem);
  let effectiveQty = newQuantity;

  if (effectiveQty > maxStock) {
    effectiveQty = maxStock;
    toast.warning(`Maximum available stock (${maxStock}) reached for "${targetItem.name}".`);
    cartNotification.set(`Maximum available stock (${maxStock}) reached for "${targetItem.name}".`);
    setTimeout(() => {
      cartNotification.set(null);
    }, 3500);
  }

  const updated = currentItems.map((item) => {
    if (String(item.id) === String(id) && item.variant === variant) {
      const newUnitPrice = calculateTierUnitPrice(item, effectiveQty);
      return { ...item, quantity: effectiveQty, price: newUnitPrice, stockCount: maxStock };
    }
    return item;
  });
  cartItems.set(updated);

  // If item lacks tiers, fetch them in background and update price
  if (!targetItem.tiers || targetItem.tiers.length === 0) {
    const identifier = targetItem.slug || targetItem.id;
    if (identifier && typeof window !== 'undefined') {
      const headers = { 'Content-Type': 'application/json', ...getAuthHeaders() };
      fetch(`${API_URL}/api/shop/products/${identifier}`, { headers })
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          if (!json) return;
          const p = json.data || json;
          const tiers = p.pricing?.tiers || p.tiers || [];
          if (Array.isArray(tiers) && tiers.length > 0) {
            const latestItems = cartItems.get();
            const reUpdated = latestItems.map((it) => {
              if (String(it.id) === String(id) && it.variant === variant) {
                const basePrice = it.basePrice || (p.pricing?.basePrice ? parseFloat(p.pricing.basePrice) : (parseFloat(p.price) || it.price));
                const itemWithTiers = { ...it, tiers, basePrice, pricing: p.pricing || it.pricing };
                const updatedPrice = calculateTierUnitPrice(itemWithTiers, it.quantity);
                return { ...itemWithTiers, price: updatedPrice };
              }
              return it;
            });
            cartItems.set(reUpdated);
          }
        })
        .catch(() => {});
    }
  }
};

// Remove item from cart
export const removeFromCart = (id, variant) => {
  const currentItems = cartItems.get();
  const targetItem = currentItems.find((item) => String(item.id) === String(id) && item.variant === variant);
  const updated = currentItems.filter(
    (item) => !(String(item.id) === String(id) && item.variant === variant)
  );
  cartItems.set(updated);
  if (targetItem) {
    toast.info(`Removed "${targetItem.name}" from cart.`);
  }
};

// Clear all items from cart
export const clearCart = () => {
  cartItems.set([]);
};

// Toggle cart drawer visibility
export const toggleCart = (openState) => {
  if (typeof openState === 'boolean') {
    isCartOpen.set(openState);
  } else {
    isCartOpen.set(!isCartOpen.get());
  }
};

// ─── Cart sync across devices ─────────────────────────────────────────────────
// A signed-in buyer has one cart on the server (/api/cart), shared with the mobile app. This browser
// keeps its local copy (prices, tiers, images) and syncs ids, variants and quantities:
//   - sign-in: the local cart is merged into the saved one (same product: the larger quantity wins)
//   - every change: the whole cart is sent, 600 ms after the last change, with the version it was made on.
//     If another device changed the cart meanwhile (409), its cart is loaded and only the lines changed
//     here are applied on top
//   - while the tab is visible, a live connection announces changes made on other devices; without one
//     the cart is checked about every 30 s. Page load and returning to the tab also load the saved cart
//   - sign-out: the local cart is cleared; it stays saved on the account
// Guests and admins keep a local-only cart. Failed syncs never block the cart; they retry later.
// The app does the same in tradelogix-app/src/lib/cart.tsx.

const SYNC_DELAY_MS = 600;
const RETRY_MS = 30_000;
const BASE_KEY = 'tradelogix_cart_base';
// The account this browser's cart was last synced with. Without it (first sync, or carts kept from
// before sync existed) the local cart is merged in rather than replaced by the saved one.
const SYNCED_USER_KEY = 'tradelogix_cart_synced_user';

const syncUser = () => {
  const u = userStore.get();
  return u?.isLoggedIn && u.accessToken && String(u.role || '').toLowerCase() === 'customer' ? u : null;
};

const cartLines = (items) =>
  (items || []).map((i) => ({ productId: String(i.id), variant: i.variant || 'Default', quantity: Number(i.quantity) || 0 })).filter((l) => l.quantity > 0);

const lineKey = (l) => `${l.productId}::${l.variant}`;
const signature = (lines) => lines.map((l) => `${lineKey(l)}::${l.quantity}`).sort().join('|');

const readStorage = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const writeStorage = (key, value) => {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {}
};
const syncedUser = () => readStorage(SYNCED_USER_KEY);
const setSyncedUser = (id) => writeStorage(SYNCED_USER_KEY, id ? String(id) : '');

/** The saved cart as this browser last saw it: `{ lines, version }`. A local cart that differs has unsent changes. */
let base = { lines: [] };
const setBase = (lines, version) => {
  base = { lines, version };
  writeStorage(BASE_KEY, JSON.stringify(base));
};
const hasUnsentChange = () => signature(cartLines(cartItems.get())) !== signature(base.lines);

let syncTimer = null;

const cartApi = async (method, path, lines, baseVersion) => {
  const res = await fetchWithAuth(`${API_URL}/api/cart${path}`, {
    method,
    cache: 'no-store', // the page's 30 s cache would bring back an old cart
    headers: { 'Content-Type': 'application/json' },
    ...(lines ? { body: JSON.stringify({ items: lines, ...(baseVersion ? { baseVersion } : {}) }) } : {}),
  });
  if (res.status === 409) return null;
  if (!res.ok) throw new Error(`Cart sync failed (${res.status})`);
  const json = await res.json();
  return json?.data || json;
};

/**
 * Puts the saved cart in this browser, keeping the local product details where it already has them.
 * Lines changed here since the last sync keep the local change; it is then sent.
 */
const applyServerCart = (saved) => {
  const theirs = Array.isArray(saved?.items) ? saved.items : [];
  const local = cartItems.get();
  const mine = new Map(cartLines(local).map((l) => [lineKey(l), l]));
  const before = new Map(base.lines.map((l) => [lineKey(l), l.quantity]));
  const merged = new Map(theirs.map((l) => [lineKey(l), l]));
  for (const key of new Set([...before.keys(), ...mine.keys()])) {
    const line = mine.get(key);
    if (line?.quantity === before.get(key)) continue;
    if (line) merged.set(key, { ...merged.get(key), ...line });
    else merged.delete(key);
  }
  const next = [...merged.values()].map((l) => {
    const existing = local.find((i) => String(i.id) === String(l.productId) && (i.variant || 'Default') === l.variant);
    if (existing) {
      const withQty = { ...existing, quantity: l.quantity };
      return { ...withQty, price: calculateTierUnitPrice(withQty, l.quantity) };
    }
    // Added on another device: priced and completed by enrichCartItemsWithTiers below
    return {
      id: l.productId,
      name: l.name,
      slug: l.slug,
      basePrice: 0,
      price: 0,
      tiers: [],
      pricing: null,
      image: l.image || '/placeholder-product.svg',
      featuredImage: l.image || '/placeholder-product.svg',
      variant: l.variant || 'Default',
      quantity: l.quantity,
    };
  });
  setBase(theirs.map(({ productId, variant, quantity }) => ({ productId, variant, quantity })), saved?.version);
  setSyncedUser(syncUser()?.id);
  if (signature(cartLines(next)) !== signature(cartLines(local))) cartItems.set(next);
  if (next.some((i) => !(Number(i.price) > 0))) enrichCartItemsWithTiers();
};

const syncOnce = async () => {
  clearTimeout(syncTimer);
  syncTimer = null;
  const user = syncUser();
  if (!user) return;
  const signedOutOrChanged = () => syncUser()?.id !== user.id;

  if (syncedUser() !== String(user.id)) {
    const sent = cartLines(cartItems.get());
    const saved = await cartApi('POST', '/merge', sent);
    if (signedOutOrChanged()) return;
    setBase(sent);
    applyServerCart(saved);
    return;
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    if (hasUnsentChange()) {
      const lines = cartLines(cartItems.get());
      const saved = await cartApi('PUT', '', lines, base.version);
      if (signedOutOrChanged()) return;
      if (saved) {
        setBase(lines, saved.version); // a change made while this was in flight is sent by its own timer
        return;
      }
    }
    const saved = await cartApi('GET', '');
    if (signedOutOrChanged()) return;
    applyServerCart(saved);
    if (!hasUnsentChange()) return;
  }
};

/** Sends this browser's change, if any, or else loads the saved cart. Calls never overlap. */
let running = null;
let runAgain = false;
let announced = null; // version announced by the live connection while a sync was running
export const pullCart = () => {
  if (running) {
    runAgain = true;
    return running;
  }
  running = (async () => {
    let failed;
    do {
      runAgain = false;
      failed = await syncOnce().then(() => false, () => true); // offline or server error: the local cart stays
      // Usually our own change being announced back to us
      if (announced && announced !== base.version) runAgain = true;
      announced = null;
    } while (runAgain);
    running = null;
    // A hidden tab syncs when it is shown again
    if (failed && !syncTimer && syncUser() && document.visibilityState === 'visible') syncTimer = setTimeout(pullCart, RETRY_MS);
  })();
  return running;
};

if (typeof window !== 'undefined') {
  try {
    const stored = JSON.parse(readStorage(BASE_KEY) || 'null');
    // Carts kept from before versions existed count as synced
    base = Array.isArray(stored?.lines) ? stored : { lines: cartLines(cartItems.get()) };
  } catch {
    base = { lines: cartLines(cartItems.get()) };
  }

  // Every change by this browser is sent
  cartItems.subscribe(() => {
    if (!syncUser() || !hasUnsentChange()) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(pullCart, SYNC_DELAY_MS);
  });

  // Live updates, only while the tab is visible: browsers allow few connections to one server, and a
  // hidden tab loads the cart when it is shown again
  let closeLive = null;
  let liveUser = null;
  const updateLive = () => {
    const user = document.visibilityState === 'visible' ? syncUser()?.id ?? null : null;
    if (user === liveUser) return;
    closeLive?.();
    liveUser = user;
    closeLive = user
      ? openLiveEvents(
          (signal) => fetchWithAuth(`${API_URL}/api/cart/events`, { signal, cache: 'no-store' }),
          ({ version }) => {
            if (running) announced = version;
            else if (version !== base.version) pullCart();
          },
          pullCart,
        )
      : null;
  };

  // Sign-out: send the last change while the session is still valid, then forget the local cart
  onBeforeLogout(() => {
    const user = syncUser();
    if (!user || !syncTimer) return;
    clearTimeout(syncTimer);
    syncTimer = null;
    try {
      fetch(`${API_URL}/api/cart`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.accessToken}` },
        body: JSON.stringify({ items: cartLines(cartItems.get()), ...(base.version ? { baseVersion: base.version } : {}) }),
        keepalive: true,
      }).catch(() => {});
    } catch {}
  });

  let wasCustomer = Boolean(syncUser());
  userStore.subscribe((user) => {
    const isCustomer = Boolean(syncUser());
    const signedOut = !user?.isLoggedIn;
    if (isCustomer && !wasCustomer) pullCart();
    if (signedOut && wasCustomer) {
      clearTimeout(syncTimer);
      syncTimer = null;
      setBase([]);
      setSyncedUser(null);
      cartItems.set([]);
      isCartOpen.set(false);
    }
    wasCustomer = isCustomer;
    updateLive();
  });

  if (wasCustomer) setTimeout(pullCart, 0);
  window.addEventListener('online', pullCart);
  updateLive();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') pullCart();
    updateLive();
  });
}
