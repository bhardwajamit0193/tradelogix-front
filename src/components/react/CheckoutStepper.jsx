import React, { useState, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { useStore } from '@nanostores/react';
import { cartItems, cartSubtotal, clearCart, needsMinimumOrder } from '../../store/cartStore.js';
import { userStore } from '../../store/authStore.js';
import { createOrder, verifyRazorpayPaymentApi, HDFC_CHECKOUT_KEY } from '../../services/orderService.js';
import { saveAddress, fetchCustomerAddressesApi } from '../../services/addressService.js';
import { fetchCustomerProfileApi } from '../../services/customerService.js';
import { getPaymentSettings, fetchPaymentSettingsApi } from '../../services/paymentSettingsService.js';
import { fetchPlatformSettingsApi } from '../../services/platformSettingsService.js';
import { validateCouponApi, fetchAvailableCouponsApi } from '../../services/couponService.js';
import { formatPrice } from '../../utils/formatters.js';
import PhoneInputField from './PhoneInputField.jsx';
import { formatIndianPhone, isValidIndianMobile } from '../../utils/phone.js';
import { getPaymentFeeLabel, isCodMethod } from '../../utils/paymentFee.js';
import { lookupPincode, INDIAN_STATES } from '../../services/pincodeService.js';
import {
  Truck,
  CreditCard,
  CheckCircle2,
  Building2,
  ArrowRight,
  ArrowLeft,
  Copy,
  Check,
  AlertCircle,
  Clock,
  Sparkles,
  ShoppingBag,
  Tag,
  Lock,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  FileText,
} from 'lucide-react';
import { getPlatformName } from '../../utils/brand.js';

// sessionStorage key for the in-progress checkout (step + entered details), cleared when the order is placed
const CHECKOUT_DRAFT_KEY = 'tradelogix_checkout_draft';

export default function CheckoutStepper() {
  const items = useStore(cartItems);
  const rawSubtotal = useStore(cartSubtotal);
  const user = useStore(userStore);

  // Mobile Order Summary Accordion State
  const [isMobileSummaryOpen, setIsMobileSummaryOpen] = useState(false);

  // Coupon State
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState(null);
  const [couponSuccess, setCouponSuccess] = useState(null);
  const [availableCoupons, setAvailableCoupons] = useState([]);
  const [isCouponsLoading, setIsCouponsLoading] = useState(false);
  const [showAvailableOffers, setShowAvailableOffers] = useState(true);

  const [shippingPincodeLoading, setShippingPincodeLoading] = useState(false);
  const [shippingPincodeMsg, setShippingPincodeMsg] = useState(null);
  const [billingPincodeLoading, setBillingPincodeLoading] = useState(false);
  const [billingPincodeMsg, setBillingPincodeMsg] = useState(null);

  const handleShippingPincodeChange = async (val) => {
    const clean = val.replace(/\D/g, '').slice(0, 6);
    setShippingForm(prev => ({ ...prev, pincode: clean, country: 'India' }));
    if (clean.length === 6) {
      setShippingPincodeLoading(true);
      setShippingPincodeMsg(null);
      const res = await lookupPincode(clean);
      setShippingPincodeLoading(false);
      if (res && res.success) {
        setShippingForm(prev => ({
          ...prev,
          pincode: clean,
          city: res.city || prev.city,
          state: res.state || prev.state,
          country: 'India'
        }));
        setShippingPincodeMsg({ success: true, text: `${res.city}, ${res.state}` });
        setErrors(prev => ({
          ...prev,
          shipping_pincode: undefined,
          shipping_city: undefined,
          shipping_state: undefined
        }));
      } else {
        setShippingPincodeMsg({ success: false, text: res?.message || 'PIN code not found' });
      }
    } else {
      setShippingPincodeMsg(null);
    }
  };

  const handleBillingPincodeChange = async (val) => {
    const clean = val.replace(/\D/g, '').slice(0, 6);
    setBillingForm(prev => ({ ...prev, pincode: clean, country: 'India' }));
    if (clean.length === 6) {
      setBillingPincodeLoading(true);
      setBillingPincodeMsg(null);
      const res = await lookupPincode(clean);
      setBillingPincodeLoading(false);
      if (res && res.success) {
        setBillingForm(prev => ({
          ...prev,
          pincode: clean,
          city: res.city || prev.city,
          state: res.state || prev.state,
          country: 'India'
        }));
        setBillingPincodeMsg({ success: true, text: `${res.city}, ${res.state}` });
        setErrors(prev => ({
          ...prev,
          billing_pincode: undefined,
          billing_city: undefined,
          billing_state: undefined
        }));
      } else {
        setBillingPincodeMsg({ success: false, text: res?.message || 'PIN code not found' });
      }
    } else {
      setBillingPincodeMsg(null);
    }
  };

  // Payment Gateway Settings
  const [paymentSettings, setPaymentSettings] = useState(getPaymentSettings());
  const [isPartialCodAllowed, setIsPartialCodAllowed] = useState(true);
  // Full COD is a per-customer permission ("COD Assign" on admin approval); hidden until confirmed
  const [isCodAllowed, setIsCodAllowed] = useState(false);

  // Platform & Commerce Policy Settings
  const [platformSettings, setPlatformSettings] = useState(null);
  useEffect(() => {
    fetchPlatformSettingsApi().then((data) => {
      if (data) setPlatformSettings(data);
    });
  }, []);

  // Digital-only orders have no minimum (the server applies the same rule)
  const minOrderEnabled = (platformSettings ? platformSettings.minOrderAmountEnabled !== false : true) && needsMinimumOrder(items);
  const minOrderAmount = platformSettings ? (parseFloat(platformSettings.minOrderAmount) || 5000) : 5000;
  const isBelowMinOrder = minOrderEnabled && (rawSubtotal || 0) < minOrderAmount;
  const minOrderRemaining = Math.max(0, minOrderAmount - (rawSubtotal || 0));

  // Client Hydration
  const [isHydrated, setIsHydrated] = useState(false);
  useEffect(() => {
    setIsHydrated(true);
  }, []);

  // Stepper state: 1 = Shipping, 2 = Billing & Remarks, 3 = Payment, 4 = Success
  const [step, setStep] = useState(1);

  // Every step change (Continue, Back, step tabs, order confirmation) starts at the top of the page
  const isFirstStepRender = useRef(true);
  useEffect(() => {
    if (isFirstStepRender.current) {
      isFirstStepRender.current = false;
      return;
    }
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [step]);
  const [copiedField, setCopiedField] = useState(null);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [createdOrder, setCreatedOrder] = useState(null);
  // Order already created on the server whose online payment hasn't completed yet (retry pays the same order)
  const [pendingPaymentOrder, setPendingPaymentOrder] = useState(null);
  const [errors, setErrors] = useState({});

  // Shipping Address Form State
  const [shippingForm, setShippingForm] = useState({
    name: user?.name || '',
    phone: user?.mobileNumber || user?.phone || '',
    email: user?.email || '',
    addressLine1: '',
    addressLine2: '',
    city: '',
    state: '',
    pincode: '',
    country: 'India',
  });

  // Billing Address Form State (Default: isBillingSame is true)
  const [isBillingSame, setIsBillingSame] = useState(true);
  const [billingForm, setBillingForm] = useState({
    name: '',
    phone: '',
    email: '',
    addressLine1: '',
    addressLine2: '',
    city: '',
    state: '',
    pincode: '',
    country: 'India',
  });

  // Synchronize billing form with shipping form when isBillingSame is true
  useEffect(() => {
    if (isBillingSame) {
      setBillingForm({
        name: shippingForm.name || '',
        phone: shippingForm.phone || '',
        email: shippingForm.email || '',
        addressLine1: shippingForm.addressLine1 || '',
        addressLine2: shippingForm.addressLine2 || '',
        city: shippingForm.city || '',
        state: shippingForm.state || '',
        pincode: shippingForm.pincode || '',
        country: 'India',
      });
    }
  }, [isBillingSame, shippingForm]);

  // Order Remarks State
  const [orderRemarks, setOrderRemarks] = useState('');

  // Payment Options State: 'Razorpay' | 'HDFC' | 'OfflineTransfer' | 'COD' | 'PartialCOD'
  const [paymentMethod, setPaymentMethod] = useState('Razorpay');
  const [utrNumber, setUtrNumber] = useState('');
  // Online payment split when the card surcharge is on: true = "Pay by Card", false = UPI/NetBanking/Wallet
  const [payWithCard, setPayWithCard] = useState(false);

  // Checkout draft (this browser tab only): a page refresh returns to the same step with the same
  // details. Removed once the order is placed. While a draft is restored, address auto-fill is skipped
  // so it can't overwrite what the customer entered.
  const restoredDraftRef = useRef(false);
  const [draftReady, setDraftReady] = useState(false);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(CHECKOUT_DRAFT_KEY);
      const draft = raw ? JSON.parse(raw) : null;
      if (draft && items && items.length > 0) {
        if (draft.shippingForm) setShippingForm((prev) => ({ ...prev, ...draft.shippingForm }));
        if (draft.billingForm) setBillingForm((prev) => ({ ...prev, ...draft.billingForm }));
        if (typeof draft.isBillingSame === 'boolean') setIsBillingSame(draft.isBillingSame);
        if (typeof draft.orderRemarks === 'string') setOrderRemarks(draft.orderRemarks);
        if (draft.paymentMethod) setPaymentMethod(draft.paymentMethod);
        if (typeof draft.payWithCard === 'boolean') setPayWithCard(draft.payWithCard);
        if (draft.step === 2 || draft.step === 3) setStep(draft.step);
        restoredDraftRef.current = true;
      }
    } catch (e) {
      // storage unavailable (private mode) or bad data: start fresh
    }
    setDraftReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!draftReady) return;
    try {
      if (step >= 4) {
        sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
        return;
      }
      sessionStorage.setItem(
        CHECKOUT_DRAFT_KEY,
        JSON.stringify({ step, shippingForm, billingForm, isBillingSame, orderRemarks, paymentMethod, payWithCard }),
      );
    } catch (e) {
      // storage unavailable: the checkout still works, it just won't survive a refresh
    }
  }, [draftReady, step, shippingForm, billingForm, isBillingSame, orderRemarks, paymentMethod, payWithCard]);

  // Calculations (Product prices are inclusive of GST)
  const subtotal = rawSubtotal || 0;
  // Whole rupees, matching the server's round-off (backend orders.service placeOrder)
  const discountedSubtotal = Math.max(0, Math.round(subtotal - (appliedCoupon ? (appliedCoupon.discountAmount || 0) : 0)));
  const discountAmount = appliedCoupon ? Math.max(0, subtotal - discountedSubtotal) : 0;
  // Tax is already included in product prices (18% GST standard)
  const taxAmount = Math.round((discountedSubtotal - discountedSubtotal / 1.18) * 100) / 100;
  const grandTotal = discountedSubtotal;

  // Fetch available coupons for current customer or guest
  useEffect(() => {
    let isMounted = true;
    const loadAvailableCoupons = async () => {
      setIsCouponsLoading(true);
      try {
        const activeEmail = user?.email || shippingForm.email;
        const activeId = user?.id;
        const list = await fetchAvailableCouponsApi(activeEmail, activeId);
        if (isMounted && Array.isArray(list)) {
          setAvailableCoupons(list);
        }
      } catch (err) {
        console.warn('Failed to load available coupons:', err);
      } finally {
        if (isMounted) setIsCouponsLoading(false);
      }
    };
    loadAvailableCoupons();
    return () => {
      isMounted = false;
    };
  }, [user?.email, user?.id, shippingForm.email]);

  const handleApplyCoupon = async (codeOrEvent) => {
    let codeToApply = couponInput.trim();
    if (typeof codeOrEvent === 'string') {
      codeToApply = codeOrEvent.trim();
      setCouponInput(codeToApply);
    } else if (codeOrEvent && codeOrEvent.preventDefault) {
      codeOrEvent.preventDefault();
    }
    if (!codeToApply) return;
    setCouponLoading(true);
    setCouponError(null);
    setCouponSuccess(null);
    try {
      const res = await validateCouponApi({
        code: codeToApply,
        subtotal: rawSubtotal || 0,
        items: items.map((i) => ({
          productId: i.id,
          quantity: i.quantity || 1,
          price: i.price,
          compareAtPrice: i.originalPrice || i.compareAtPrice,
          categoryId: i.category,
          isSale: Boolean(i.originalPrice && i.originalPrice > i.price),
        })),
        customerId: user?.id,
        customerEmail: user?.email || shippingForm.email,
      });
      setAppliedCoupon(res);
      setCouponSuccess(res.message || `Coupon "${res.code}" applied!`);
      setCouponInput('');
    } catch (err) {
      setCouponError(err.message || 'Invalid coupon code');
    } finally {
      setCouponLoading(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponSuccess(null);
    setCouponError(null);
  };

  // Listen to payment settings updates
  useEffect(() => {
    const syncSettings = (current) => {
      const live = current || getPaymentSettings();
      setPaymentSettings(live);
      
      // The selected method was switched off: move to the first one still on, in this order
      const enabled = {
        Razorpay: live.razorpayEnabled,
        HDFC: live.hdfcEnabled,
        OfflineTransfer: live.offlineTransferEnabled,
        COD: live.codEnabled,
        PartialCOD: live.partialCodEnabled,
      };
      if (!enabled[paymentMethod]) {
        const next = Object.keys(enabled).find((method) => enabled[method]);
        if (next) setPaymentMethod(next);
      }
    };

    syncSettings();
    fetchPaymentSettingsApi().then((data) => {
      if (data) syncSettings(data);
    });

    const handleCustomEvent = (e) => syncSettings(e.detail);
    window.addEventListener('tradelogix_payment_settings_updated', handleCustomEvent);
    return () => window.removeEventListener('tradelogix_payment_settings_updated', handleCustomEvent);
  }, [paymentMethod]);

  // Load this customer's COD permissions (the server enforces them too)
  useEffect(() => {
    if (!user?.isLoggedIn) {
      setIsCodAllowed(false);
      return;
    }
    fetchCustomerProfileApi(user?.accessToken).then((profile) => {
      setIsCodAllowed(profile?.isCodAllowed === true);
      setIsPartialCodAllowed(profile ? profile.isPartialCodAllowed !== false : true);
    });
  }, [user?.isLoggedIn, user?.accessToken]);

  // Never leave a payment method selected that this customer isn't allowed to use
  useEffect(() => {
    if ((paymentMethod === 'COD' && !isCodAllowed) || (paymentMethod === 'PartialCOD' && !isPartialCodAllowed)) {
      if (paymentSettings.razorpayEnabled) setPaymentMethod('Razorpay');
      else if (paymentSettings.hdfcEnabled) setPaymentMethod('HDFC');
      else if (paymentSettings.offlineTransferEnabled) setPaymentMethod('OfflineTransfer');
      else if (paymentSettings.partialCodEnabled && isPartialCodAllowed) setPaymentMethod('PartialCOD');
    }
  }, [paymentMethod, isCodAllowed, isPartialCodAllowed, paymentSettings]);

  // Auto-fill default addresses if available
  useEffect(() => {
    // A restored checkout draft already holds the customer's own details
    if (restoredDraftRef.current) return;
    fetchCustomerAddressesApi(user?.accessToken).then((list) => {
      if (list && Array.isArray(list) && list.length > 0) {
        const shippingAddr = list.find((a) => (a.type || '').toLowerCase() === 'shipping') || list[0];
        const billingAddr = list.find((a) => (a.type || '').toLowerCase() === 'billing');

        if (shippingAddr) {
          setShippingForm((prev) => ({
            name: shippingAddr.name || prev.name || user?.name || '',
            phone: shippingAddr.phone || prev.phone || user?.mobile || '',
            email: shippingAddr.email || prev.email || user?.email || '',
            addressLine1: shippingAddr.addressLine1 || prev.addressLine1 || '',
            addressLine2: shippingAddr.addressLine2 || prev.addressLine2 || '',
            city: shippingAddr.city || prev.city || '',
            state: shippingAddr.state || prev.state || '',
            pincode: shippingAddr.pincode || prev.pincode || '',
            country: shippingAddr.country || 'India',
          }));
        }

        if (billingAddr) {
          setBillingForm((prev) => ({
            name: billingAddr.name || prev.name || '',
            phone: billingAddr.phone || prev.phone || '',
            email: billingAddr.email || prev.email || '',
            addressLine1: billingAddr.addressLine1 || prev.addressLine1 || '',
            addressLine2: billingAddr.addressLine2 || prev.addressLine2 || '',
            city: billingAddr.city || prev.city || '',
            state: billingAddr.state || prev.state || '',
            pincode: billingAddr.pincode || prev.pincode || '',
            country: billingAddr.country || 'India',
          }));
        }
      } else if (user?.isLoggedIn) {
        // No saved address yet (first order): start from the business address captured at registration
        // (GST lookup or manual entry) on the customer profile
        fetchCustomerProfileApi(user?.accessToken).then((profile) => {
          if (!profile) return;
          setShippingForm((prev) => ({
            name: prev.name || profile.firmName || profile.ownerName || user.name || '',
            phone: prev.phone || profile.mobileNumber || '',
            email: prev.email || profile.email || user.email || '',
            addressLine1: prev.addressLine1 || profile.address || '',
            addressLine2: prev.addressLine2 || '',
            city: prev.city || profile.city || '',
            state: prev.state || profile.state || '',
            pincode: prev.pincode || profile.pincode || '',
            country: 'India',
          }));
        });
      }
    });
  }, [user]);

  // "Pay by Card" surcharge (full online payment only), mirrored from the server's calculation
  // One fee setting for Razorpay and HDFC; Razorpay's also needs Razorpay switched on
  const cardFeeSettingOn = paymentSettings.cardFeeEnabled === true && Number(paymentSettings.cardFeePercentage) > 0;
  const cardFeeEnabled = paymentSettings.razorpayEnabled !== false && cardFeeSettingOn;
  const hdfcCardFeeEnabled = cardFeeSettingOn;
  const cardFeePercentage = Math.min(10, Math.max(0, Number(paymentSettings.cardFeePercentage) || 0));
  const cardFeeAmount = cardFeeSettingOn ? Math.round((grandTotal * cardFeePercentage) / 100) : 0;
  const cardFee = payWithCard && ((paymentMethod === 'Razorpay' && cardFeeEnabled) || (paymentMethod === 'HDFC' && hdfcCardFeeEnabled))
    ? cardFeeAmount
    : 0;
  // COD fee (Cash on Delivery and Partial COD), mirrored from the server's calculation
  const codFeeEnabled = paymentSettings.codFeeEnabled === true && Number(paymentSettings.codFeePercentage) > 0;
  const codFeePercentage = Math.min(10, Math.max(0, Number(paymentSettings.codFeePercentage) || 0));
  const codFeeAmount = codFeeEnabled ? Math.round((grandTotal * codFeePercentage) / 100) : 0;
  const codFee = isCodMethod(paymentMethod) ? codFeeAmount : 0;

  const paymentFee = cardFee + codFee;
  const payableTotal = grandTotal + paymentFee;

  // Partial COD splits the total including its COD fee: deposit online now, balance on delivery
  const partialPercentage = paymentSettings.partialCodPercentage || 10;
  const partialTotal = grandTotal + codFeeAmount;
  const partialOnlineAmount = Math.round(partialTotal * (partialPercentage / 100));
  const partialCodAmount = partialTotal - partialOnlineAmount;
  // COD and Partial COD share both limits, checked on the order total before the COD fee, as on the server
  const maxCodLimit = paymentSettings.codMaxLimit || 50000;
  const minCodLimit = paymentSettings.codMinLimit || 0;
  const rupees = (amount) => `₹${amount.toLocaleString('en-IN')}`;
  const codLimitMessage = grandTotal > maxCodLimit
    ? `Not available for orders above ${rupees(maxCodLimit)}.`
    : grandTotal < minCodLimit
    ? `Available for orders of ${rupees(minCodLimit)} or more. Add ${rupees(Math.ceil(minCodLimit - grandTotal))} more to use it.`
    : '';
  const codOutOfRange = Boolean(codLimitMessage);

  // An unpaid online checkout is only reused while it still matches what the customer selected.
  // Switching option (e.g. UPI → Card), applying a coupon or any total change starts a fresh checkout,
  // so the Razorpay popup always shows the right amount and methods (cards only for "Credit / Debit Card").
  useEffect(() => {
    if (!pendingPaymentOrder) return;
    const pendingIsCard = ['Razorpay', 'HDFC'].includes(pendingPaymentOrder.paymentMethod) && Number(pendingPaymentOrder.paymentFee) > 0;
    const wantsCard = cardFee > 0;
    const pendingTotal = Math.round(Number(pendingPaymentOrder.total ?? pendingPaymentOrder.totalAmount) || 0);
    if (
      pendingPaymentOrder.paymentMethod !== paymentMethod ||
      pendingIsCard !== wantsCard ||
      pendingTotal !== Math.round(payableTotal)
    ) {
      setPendingPaymentOrder(null);
    }
  }, [pendingPaymentOrder, paymentMethod, cardFee, payableTotal]);

  const handleCopy = (text, fieldName) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

  // Validations
  const validateShipping = () => {
    const errs = {};
    if (!shippingForm.name.trim()) errs.shipping_name = 'Full name is required';
    if (!isValidIndianMobile(shippingForm.phone)) {
      errs.shipping_phone = 'Valid 10-digit mobile number is required';
    }
    if (!shippingForm.email.trim() || !shippingForm.email.includes('@')) {
      errs.shipping_email = 'Valid email address is required';
    }
    if (!shippingForm.addressLine1.trim()) errs.shipping_address1 = 'Street address is required';
    if (!shippingForm.city.trim()) errs.shipping_city = 'City is required';
    if (!shippingForm.state.trim()) errs.shipping_state = 'State is required';
    if (!shippingForm.pincode.trim() || shippingForm.pincode.trim().length < 6) {
      errs.shipping_pincode = '6-digit pincode is required';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const validateBilling = () => {
    const errs = {};
    if (!isBillingSame) {
      if (!billingForm.name.trim()) errs.billing_name = 'Company / Invoicing name is required';
      if (!isValidIndianMobile(billingForm.phone)) {
        errs.billing_phone = 'Valid 10-digit mobile number is required';
      }
      if (!billingForm.email.trim() || !billingForm.email.includes('@')) {
        errs.billing_email = 'Valid billing email is required';
      }
      if (!billingForm.addressLine1.trim()) errs.billing_address1 = 'Address Line 1 is required';
      if (!billingForm.city.trim()) errs.billing_city = 'City is required';
      if (!billingForm.state.trim()) errs.billing_state = 'State is required';
      if (!billingForm.pincode.trim() || billingForm.pincode.trim().length < 6) {
        errs.billing_pincode = '6-digit pincode is required';
      }
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const validatePayment = () => {
    const errs = {};
    // Offline Transfer UTR is completely optional
    if (isCodMethod(paymentMethod) && codOutOfRange) {
      errs.cod_limit = `${paymentMethod === 'COD' ? 'Cash on Delivery' : 'Partial COD'}: ${codLimitMessage}`;
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // Razorpay Integration: pays the Razorpay order the server created for this order, then has the
  // server verify the signature. The order is never marked paid by the browser.
  const finishOrder = (order) => {
    setPendingPaymentOrder(null);
    setCreatedOrder(order);
    clearCart();
    setStep(4);
  };

  // HDFC: the buyer pays on the bank's page and comes back to /payment/hdfc, which asks the server for the result
  const openHdfcPage = (order) => {
    setIsProcessingPayment(true);
    try {
      localStorage.setItem(HDFC_CHECKOUT_KEY, order.id);
    } catch (e) {
      // storage unavailable: payment still works, this browser just won't empty its cart by itself
    }
    window.location.assign(order.hdfcCheckout.paymentUrl);
  };

  // Coming back with the browser's Back button restores this page as it was left: make the button usable again
  useEffect(() => {
    const onPageShow = (e) => {
      if (e.persisted) setIsProcessingPayment(false);
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  const openRazorpayCheckout = (order) => {
    const rzp = order?.razorpayCheckout;
    if (!rzp) {
      toast.error('Online payment could not be started. Please try again.');
      return;
    }
    setIsProcessingPayment(true);

    const launch = () => {
      if (!window.Razorpay) {
        setIsProcessingPayment(false);
        toast.error('Could not load the payment window. Check your connection and click "Complete Payment" to retry.');
        return;
      }
      const isDeposit = order.paymentMethod === 'PartialCOD';
      // Card-fee orders may only be paid by card. Partial COD deposits never offer cards, and while the
      // card surcharge is on the no-fee online option hides cards too, so the fee can't be skipped.
      const orderHasCardFee = order.paymentMethod === 'Razorpay' && Number(order.paymentFee) > 0;
      const hideCards = { display: { hide: [{ method: 'card' }, { method: 'emi' }], preferences: { show_default_blocks: true } } };
      const displayConfig = orderHasCardFee
        ? {
            display: {
              blocks: { cards: { name: 'Pay by Card', instruments: [{ method: 'card' }] } },
              sequence: ['block.cards'],
              preferences: { show_default_blocks: false },
            },
          }
        : isDeposit || cardFeeEnabled
          ? hideCards
          : undefined;
      const checkout = new window.Razorpay({
        ...(displayConfig ? { config: displayConfig } : {}),
        key: rzp.keyId,
        order_id: rzp.razorpayOrderId,
        amount: rzp.amount,
        currency: rzp.currency || 'INR',
        name: getPlatformName(),
        description: `${isDeposit ? 'Deposit for' : 'Payment for'} order ${order.id}`,
        prefill: {
          name: shippingForm.name,
          email: shippingForm.email,
          contact: shippingForm.phone,
        },
        theme: { color: '#4f46e5' },
        handler: async (response) => {
          try {
            const verified = await verifyRazorpayPaymentApi({
              orderId: order.id,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            toast.success(isDeposit ? 'Deposit received — your order is confirmed!' : 'Payment successful — your order is confirmed!');
            finishOrder({ ...order, ...verified });
          } catch (err) {
            toast.error(err.message || 'Payment verification failed. Please contact support with your payment ID.');
          } finally {
            setIsProcessingPayment(false);
          }
        },
        modal: {
          ondismiss: () => {
            setIsProcessingPayment(false);
            toast.info(`Payment not completed. Order ${order.id} is reserved — click "Complete Payment" to pay.`);
          },
        },
      });
      checkout.on('payment.failed', (resp) => {
        toast.error(resp?.error?.description || 'Payment failed. Please try again.');
      });
      checkout.open();
    };

    const scriptId = 'razorpay-checkout-script';
    if (window.Razorpay) {
      launch();
      return;
    }
    let script = document.getElementById(scriptId);
    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      document.body.appendChild(script);
    }
    script.addEventListener('load', launch, { once: true });
    script.addEventListener('error', () => {
      script.remove(); // allow a fresh attempt on retry
      setIsProcessingPayment(false);
      toast.error('Could not load the payment window. Check your connection and click "Complete Payment" to retry.');
    }, { once: true });
  };

  // Final Order Placement
  const handleFinalOrderPlacement = async (e) => {
    e.preventDefault();
    if (pendingPaymentOrder?.hdfcCheckout) {
      // HDFC pages stop working after 15 minutes; with under a minute left, start a fresh checkout instead
      if (Date.parse(pendingPaymentOrder.hdfcCheckout.expiresAt) - Date.now() > 60_000) {
        openHdfcPage(pendingPaymentOrder);
        return;
      }
      setPendingPaymentOrder(null);
    } else if (pendingPaymentOrder) {
      openRazorpayCheckout(pendingPaymentOrder);
      return;
    }
    if (!validatePayment()) return;

    saveAddress({
      type: 'Shipping',
      title: `${shippingForm.city || 'Primary'} Address`,
      name: shippingForm.name,
      phone: shippingForm.phone,
      email: shippingForm.email,
      addressLine1: shippingForm.addressLine1,
      addressLine2: shippingForm.addressLine2,
      city: shippingForm.city,
      state: shippingForm.state,
      pincode: shippingForm.pincode,
      country: shippingForm.country || 'India',
      isDefault: true,
    }, user?.accessToken);

    if (!isBillingSame && billingForm.addressLine1) {
      saveAddress({
        type: 'Billing',
        title: `${billingForm.city || 'Billing'} Entity`,
        name: billingForm.name,
        phone: billingForm.phone,
        email: billingForm.email,
        addressLine1: billingForm.addressLine1,
        addressLine2: billingForm.addressLine2,
        city: billingForm.city,
        state: billingForm.state,
        pincode: billingForm.pincode,
        country: billingForm.country || 'India',
        isDefault: false,
      }, user?.accessToken);
    }

    if (!items || items.length === 0) {
      toast.error('Your cart is empty. Please add items before placing an order.');
      return;
    }

    if (minOrderEnabled && subtotal < minOrderAmount) {
      toast.error(`The minimum order amount must be ₹${minOrderAmount.toLocaleString('en-IN')}/- or greater to place an order.`);
      return;
    }

    const orderPayload = {
      customerName: shippingForm.name,
      customerEmail: shippingForm.email,
      customerMobile: shippingForm.phone,
      shippingAddress: shippingForm,
      billingAddress: isBillingSame ? shippingForm : billingForm,
      isBillingSameAsShipping: isBillingSame,
      orderRemarks: orderRemarks,
      paymentMethod,
      ...((paymentMethod === 'Razorpay' || paymentMethod === 'HDFC') && cardFee > 0 ? { payWithCard: true } : {}),
      ...(paymentMethod === 'PartialCOD' ? { partialOnlineAmount, partialCodAmount } : {}),
      ...(paymentMethod === 'OfflineTransfer' ? { offlineUtrNumber: utrNumber.trim() ? utrNumber.trim().toUpperCase() : null } : {}),
      couponCode: appliedCoupon ? appliedCoupon.code : null,
      discountAmount: discountAmount,
      items: items,
      subtotal: subtotal,
      taxAmount: taxAmount,
      total: payableTotal,
      token: user?.accessToken,
    };

    setIsProcessingPayment(true);
    let order;
    try {
      order = await createOrder(orderPayload);
    } catch (err) {
      setIsProcessingPayment(false);
      toast.error(err.message || 'Could not place your order. Please try again.');
      return;
    }

    if (order.hdfcCheckout) {
      // Full HDFC payment, or a Partial COD deposit when the admin has chosen HDFC for it
      setPendingPaymentOrder(order);
      openHdfcPage(order);
      return;
    }

    if (paymentMethod === 'Razorpay' || paymentMethod === 'PartialCOD') {
      // Order is reserved server-side as "Pending Payment" until the payment is verified
      setPendingPaymentOrder(order);
      setIsProcessingPayment(false);
      openRazorpayCheckout(order);
      return;
    }

    setIsProcessingPayment(false);
    finishOrder(order);
  };

  const renderAvailableOffers = () => {
    if (!availableCoupons || availableCoupons.length === 0) return null;

    return (
      <div className="pt-2 border-t border-slate-100/90 space-y-2">
        <button
          type="button"
          onClick={() => setShowAvailableOffers((prev) => !prev)}
          className="w-full flex items-center justify-between text-left group cursor-pointer py-1"
        >
          <div className="flex items-center gap-1.5">
            <span className="p-1 rounded-md bg-brand-50 text-brand-700 group-hover:bg-brand-100 transition-colors">
              <Tag className="w-3 h-3 text-brand-600" />
            </span>
            <span className="font-bold text-slate-800 text-[11px] group-hover:text-brand-700 transition-colors">
              Available Offers
            </span>
            <span className="px-1.5 py-0.2 bg-brand-50 text-brand-700 font-mono font-semibold text-[10px] rounded-full border border-brand-200/80">
              {availableCoupons.length}
            </span>
          </div>
          <span className="text-[10px] font-semibold text-brand-600 flex items-center gap-0.5">
            {showAvailableOffers ? 'Hide' : 'View'}
            {showAvailableOffers ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </span>
        </button>

        {showAvailableOffers && (
          <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5 pt-0.5">
            {availableCoupons.map((c) => {
              const isApplied = appliedCoupon && appliedCoupon.code?.toUpperCase() === c.code?.toUpperCase();
              const qualifies = !c.minimumSpend || subtotal >= c.minimumSpend;
              const discountText = c.discountType === 'percent'
                ? `${c.amount}% OFF`
                : `₹${c.amount} OFF`;

              return (
                <div
                  key={c.id || c.code}
                  className={`p-2.5 rounded-xl border transition-all ${
                    isApplied
                      ? 'bg-emerald-50/70 border-emerald-300 ring-1 ring-emerald-400'
                      : 'bg-slate-50/80 hover:bg-slate-50 border-slate-200/90'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-1.5 py-0.5 bg-white border border-dashed border-brand-300 text-brand-700 font-mono font-bold text-[11px] rounded tracking-wide shadow-2xs">
                          {c.code}
                        </span>
                        <span className="text-[11px] font-bold text-slate-900">
                          {discountText}
                        </span>
                      </div>
                      {c.description && (
                        <p className="text-[10.5px] text-slate-600 leading-tight line-clamp-1">
                          {c.description}
                        </p>
                      )}
                      {c.minimumSpend && (
                        <p className="text-[10px]">
                          {qualifies ? (
                            <span className="text-slate-500">Min spend: {formatPrice(c.minimumSpend)}</span>
                          ) : (
                            <span className="text-amber-600 font-medium">
                              Add {formatPrice(c.minimumSpend - subtotal)} more to qualify
                            </span>
                          )}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 pt-0.5">
                      {isApplied ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 text-white rounded-lg text-[10px] font-bold shadow-2xs">
                          <Check className="w-3 h-3 stroke-[3]" /> Applied
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleApplyCoupon(c.code)}
                          disabled={couponLoading || !qualifies}
                          className="px-2.5 py-1 gradient-brand hover:opacity-95 disabled:opacity-40 text-white rounded-lg text-[10px] font-display font-bold transition-all shadow-2xs cursor-pointer disabled:cursor-not-allowed"
                        >
                          {couponLoading && couponInput === c.code ? '...' : 'Apply'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  if (!isHydrated) {
    return <div className="h-96 rounded-2xl bg-slate-100 animate-pulse" />;
  }

  if (items.length === 0 && step !== 4 && !createdOrder) {
    return (
      <div className="max-w-md mx-auto my-12 p-8 bg-white rounded-2xl border border-slate-200 text-center space-y-4">
        <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto text-slate-500">
          <ShoppingBag className="w-8 h-8" />
        </div>
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-slate-900 font-display">Your Cart is Empty</h2>
          <p className="text-slate-500 text-xs">Add products to your cart to proceed with checkout.</p>
        </div>
        <a
          href="/shop"
          className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl gradient-brand text-white font-display font-bold text-xs shadow-md hover:scale-[1.02] transition-all"
        >
          Explore Shop <ArrowRight className="w-4 h-4" />
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ================= COMPACT SLEEK HEADER & STEPPER ================= */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200/80">
        <div>
          <nav className="flex items-center gap-2 text-xs text-slate-400 font-medium mb-1">
            <a href="/" className="hover:text-slate-700 transition-colors">Home</a>
            <span>/</span>
            <a href="/shop" className="hover:text-slate-700 transition-colors">Shop</a>
            <span>/</span>
            <span className="text-slate-900 font-semibold">Checkout</span>
          </nav>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight font-display">
            Checkout
          </h1>
        </div>

        {/* Minimalist Linear Stepper Bar */}
        {step < 4 && (
          <div className="inline-flex items-center gap-1.5 sm:gap-2 bg-slate-100/90 px-3 py-1.5 rounded-full border border-slate-200/80 self-start sm:self-auto overflow-x-auto max-w-full">
            {/* Step 1: Shipping */}
            <button
              type="button"
              onClick={() => step > 1 && setStep(1)}
              className={`flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap px-1.5 py-0.5 rounded-full transition-colors ${
                step === 1 ? 'text-brand-700 font-bold' : step > 1 ? 'text-emerald-700 hover:text-emerald-800' : 'text-slate-400'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                  step > 1 ? 'bg-emerald-600 text-white' : step === 1 ? 'gradient-brand text-white shadow-xs' : 'bg-slate-200 text-slate-500'
                }`}
              >
                {step > 1 ? <Check className="w-3 h-3 stroke-[3]" /> : '1'}
              </span>
              <span>Shipping</span>
            </button>

            <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />

            {/* Step 2: Billing */}
            <button
              type="button"
              onClick={() => {
                if (validateShipping()) setStep(2);
              }}
              className={`flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap px-1.5 py-0.5 rounded-full transition-colors ${
                step === 2 ? 'text-brand-700 font-bold' : step > 2 ? 'text-emerald-700 hover:text-emerald-800' : 'text-slate-400'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                  step > 2 ? 'bg-emerald-600 text-white' : step === 2 ? 'gradient-brand text-white shadow-xs' : 'bg-slate-200 text-slate-500'
                }`}
              >
                {step > 2 ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : '2'}
              </span>
              <span>Billing</span>
            </button>

            <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />

            {/* Step 3: Payment */}
            <button
              type="button"
              onClick={() => {
                if (validateShipping() && validateBilling()) setStep(3);
              }}
              className={`flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap px-1.5 py-0.5 rounded-full transition-colors ${
                step === 3 ? 'text-brand-700 font-bold' : 'text-slate-400'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                  step === 3 ? 'gradient-brand text-white shadow-xs' : 'bg-slate-200 text-slate-500'
                }`}
              >
                3
              </span>
              <span>Payment</span>
            </button>
          </div>
        )}
      </div>

      {/* ================= MOBILE ORDER SUMMARY ACCORDION BANNER ================= */}
      {step < 4 && (
        <div id="checkout-mobile-summary" className="lg:hidden scroll-mt-24 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <button
            type="button"
            onClick={() => setIsMobileSummaryOpen(!isMobileSummaryOpen)}
            aria-expanded={isMobileSummaryOpen}
            className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ShoppingBag className="w-4 h-4 text-brand-600 shrink-0" />
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-slate-900 leading-tight">
                  {isMobileSummaryOpen ? 'Hide order summary' : 'Show order summary'}
                </div>
                <div className="text-[11px] text-slate-500">{items.length} {items.length === 1 ? 'item' : 'items'}</div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-bold text-slate-900 text-sm tabular-nums">{formatPrice(payableTotal)}</span>
              {isMobileSummaryOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
            </div>
          </button>

          {isMobileSummaryOpen && (
            <div className="p-4 space-y-4 border-t border-slate-100 text-xs animate-fadeIn">
              {/* Items List */}
              <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                {items.map((item, idx) => (
                  <div key={idx} className="flex justify-between items-start gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 truncate">{item.name}</p>
                      <p className="text-[11px] text-slate-400">Qty: {item.quantity || 1} × {formatPrice(item.price)}</p>
                    </div>
                    <span className="font-bold text-slate-900 tabular-nums shrink-0">
                      {formatPrice((item.quantity || 1) * item.price)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Coupon Section */}
              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                {!appliedCoupon ? (
                  <div className="space-y-1">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Promo Code"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleApplyCoupon();
                          }
                        }}
                        className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg uppercase placeholder:normal-case font-mono"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        disabled={couponLoading || !couponInput.trim()}
                        className="px-4 py-2 gradient-brand hover:opacity-95 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-all shrink-0"
                      >
                        {couponLoading ? '...' : 'Apply'}
                      </button>
                    </div>
                    {couponError && <p className="text-[11px] text-red-500 font-medium">{couponError}</p>}
                  </div>
                ) : (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between">
                    <div>
                      <span className="font-bold text-emerald-900 font-mono">{appliedCoupon.code}</span>
                      <p className="text-[10px] text-emerald-700">Saved {formatPrice(discountAmount)}</p>
                    </div>
                    <button type="button" onClick={handleRemoveCoupon} className="text-xs text-red-600 font-semibold">Remove</button>
                  </div>
                )}
                {renderAvailableOffers()}
              </div>

              {/* Breakdown */}
              <div className="pt-2 border-t border-slate-100 space-y-1.5 text-slate-600">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="tabular-nums text-slate-900">{formatPrice(subtotal)}</span>
                </div>
                {appliedCoupon && discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Discount</span>
                    <span className="tabular-nums">- {formatPrice(discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Shipping</span>
                  <span className="text-emerald-600 font-bold uppercase text-[11px]">Free</span>
                </div>
                {paymentFee > 0 && (
                  <div className="flex justify-between">
                    <span>{getPaymentFeeLabel(paymentMethod)}</span>
                    <span className="tabular-nums text-slate-900">+ {formatPrice(paymentFee)}</span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-100 flex justify-between font-bold text-slate-900">
                  <span>Total</span>
                  <span className="tabular-nums">{formatPrice(payableTotal)}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= STEP 4: ORDER CONFIRMATION ================= */}
      {step === 4 && createdOrder ? (
        <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden animate-fadeIn">
          <div className="p-8 sm:p-10 text-center space-y-4 border-b border-slate-100 bg-slate-50/50">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <div className="space-y-1">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 font-display">Confirmed!</h2>
              <p className="text-slate-500 text-xs sm:text-sm">
                Thank you for your order. We have received your order details and started processing.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-white rounded-xl border border-slate-200 text-xs font-mono font-bold text-slate-800">
              <span>Order ID: {createdOrder.id}</span>
              <button
                type="button"
                onClick={() => handleCopy(createdOrder.id, 'order_id')}
                className="text-slate-400 hover:text-slate-700 p-0.5"
                title="Copy ID"
              >
                {copiedField === 'order_id' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6 text-xs">
            {/* Address Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <span className="text-slate-400 font-semibold uppercase text-[10px]">Shipping Destination</span>
                <p className="font-bold text-slate-900">{createdOrder.shippingAddress?.name}</p>
                <p className="text-slate-600">{createdOrder.shippingAddress?.addressLine1}</p>
                <p className="text-slate-600">{createdOrder.shippingAddress?.city}, {createdOrder.shippingAddress?.state} - {createdOrder.shippingAddress?.pincode}</p>
                <p className="text-slate-500 pt-1">Phone: {formatIndianPhone(createdOrder.shippingAddress?.phone)}</p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <span className="text-slate-400 font-semibold uppercase text-[10px]">Billing Entity</span>
                <p className="font-bold text-slate-900">{createdOrder.billingAddress?.name}</p>
                <p className="text-slate-600">{createdOrder.billingAddress?.addressLine1}</p>
                <p className="text-slate-600">{createdOrder.billingAddress?.city}, {createdOrder.billingAddress?.state} - {createdOrder.billingAddress?.pincode}</p>
                <p className="text-slate-500 pt-1">Email: {createdOrder.billingAddress?.email}</p>
              </div>
            </div>

            {/* Itemized Total */}
            <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
              <div className="p-4 bg-slate-50 font-bold text-slate-800 flex justify-between">
                <span>Summary</span>
                <span>{formatPrice(createdOrder.total)}</span>
              </div>
              <div className="p-4 space-y-2">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-semibold text-slate-900">{formatPrice(createdOrder.subtotal)}</span>
                </div>
                {createdOrder.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-semibold">
                    <span>Discount ({createdOrder.couponCode || 'Coupon'})</span>
                    <span>- {formatPrice(createdOrder.discountAmount)}</span>
                  </div>
                )}
                {Number(createdOrder.paymentFee) > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>{getPaymentFeeLabel(createdOrder.paymentMethod)}</span>
                    <span className="font-semibold text-slate-900">+ {formatPrice(Number(createdOrder.paymentFee))}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>Tax</span>
                  <span className="font-semibold text-emerald-600">Included in price</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Shipping</span>
                  <span className="font-semibold text-emerald-600 uppercase">FREE</span>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              <a href="/shop" className="px-5 py-2.5 rounded-xl text-slate-700 bg-slate-100 hover:bg-slate-200 font-semibold transition-colors">
                Continue Shopping
              </a>
              <a href="/orders" className="px-6 py-3 rounded-xl gradient-brand text-white font-display font-bold text-xs shadow-md hover:scale-[1.02] transition-all">
                View All Orders
              </a>
            </div>
          </div>
        </div>
      ) : (
        /* ================= MAIN 2-COLUMN CHECKOUT LAYOUT ================= */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
          
          {/* Form Wizard Column (7 Cols) */}
          <div className="lg:col-span-7 space-y-6">

            {/* Minimum Order Amount Threshold Alert */}
            {minOrderEnabled && isBelowMinOrder && (
              <div className="p-4 rounded-2xl border border-amber-300 bg-amber-50 text-amber-900 shadow-sm flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1.5 flex-1">
                  <div className="flex items-center justify-between font-bold">
                    <span className="text-amber-950 font-display text-sm">
                      Minimum Order Amount: ₹{minOrderAmount.toLocaleString('en-IN')}/-
                    </span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-amber-200/70 text-amber-900">
                      Required
                    </span>
                  </div>
                  <p className="text-amber-800 leading-relaxed">
                    The minimum wholesale order amount must be ₹{minOrderAmount.toLocaleString('en-IN')}/- or greater. Your current order subtotal is <strong>₹{subtotal.toLocaleString('en-IN')}</strong>. Please add items worth <strong>₹{minOrderRemaining.toLocaleString('en-IN')}</strong> more to checkout.
                  </p>
                  <a
                    href="/shop"
                    className="inline-flex items-center gap-1 font-bold text-brand-700 hover:text-brand-900 hover:underline pt-0.5"
                  >
                    <span>← Browse hardware catalog to add items</span>
                  </a>
                </div>
              </div>
            )}

            {/* ----------------- STEP 1: SHIPPING ----------------- */}
            {step === 1 && (
              <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/90 shadow-2xs space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 font-display">Shipping Details</h2>
                  <p className="text-xs text-slate-500">Enter where you'd like your order delivered.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  {/* Full Name */}
                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-semibold text-slate-700">Full Name *</label>
                    <input
                      type="text"
                      value={shippingForm.name}
                      onChange={(e) => setShippingForm({ ...shippingForm, name: e.target.value })}
                      placeholder="e.g. Aarav Sharma"
                      className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-slate-900 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all ${
                        errors.shipping_name ? 'border-red-400 bg-red-50/20' : 'border-slate-300'
                      }`}
                    />
                    {errors.shipping_name && <p className="text-red-500 text-[11px]">{errors.shipping_name}</p>}
                  </div>

                  {/* Phone Number */}
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">Phone Number *</label>
                    <PhoneInputField
                      value={shippingForm.phone}
                      onChange={(phone) => setShippingForm({ ...shippingForm, phone })}
                      inputClass="!w-full !h-10 !text-xs !bg-white !rounded-xl !border-slate-300"
                      buttonClass="!bg-white !border-slate-300 !rounded-l-xl"
                      containerClass="!w-full"
                    />
                    {errors.shipping_phone && <p className="text-red-500 text-[11px]">{errors.shipping_phone}</p>}
                  </div>

                  {/* Email */}
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">Email Address *</label>
                    <input
                      type="email"
                      value={shippingForm.email}
                      onChange={(e) => setShippingForm({ ...shippingForm, email: e.target.value })}
                      placeholder="aarav.sharma@example.com"
                      className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-slate-900 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all ${
                        errors.shipping_email ? 'border-red-400 bg-red-50/20' : 'border-slate-300'
                      }`}
                    />
                    {errors.shipping_email && <p className="text-red-500 text-[11px]">{errors.shipping_email}</p>}
                  </div>

                  {/* Address Line 1 */}
                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-semibold text-slate-700">Address Line 1 *</label>
                    <input
                      type="text"
                      value={shippingForm.addressLine1}
                      onChange={(e) => setShippingForm({ ...shippingForm, addressLine1: e.target.value })}
                      placeholder="Flat, building, street, or plot number"
                      className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-slate-900 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all ${
                        errors.shipping_address1 ? 'border-red-400 bg-red-50/20' : 'border-slate-300'
                      }`}
                    />
                    {errors.shipping_address1 && <p className="text-red-500 text-[11px]">{errors.shipping_address1}</p>}
                  </div>

                  {/* Address Line 2 */}
                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-semibold text-slate-700">Address Line 2 (Optional)</label>
                    <input
                      type="text"
                      value={shippingForm.addressLine2}
                      onChange={(e) => setShippingForm({ ...shippingForm, addressLine2: e.target.value })}
                      placeholder="Landmark, suite, or area"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all"
                    />
                  </div>

                  {/* Postal PIN Code with Autofill */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-slate-700">Postal PIN Code *</label>
                      {shippingPincodeLoading && (
                        <span className="text-[11px] text-brand-600 flex items-center gap-1 font-medium">
                          <span className="w-3 h-3 border-2 border-brand-600 border-t-transparent rounded-full animate-spin"></span>
                          Fetching City & State...
                        </span>
                      )}
                      {shippingPincodeMsg && (
                        <span className={`text-[11px] font-medium ${shippingPincodeMsg.success ? 'text-emerald-600 font-semibold' : 'text-amber-600'}`}>
                          {shippingPincodeMsg.success ? `✓ ${shippingPincodeMsg.text}` : shippingPincodeMsg.text}
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      value={shippingForm.pincode}
                      onChange={(e) => handleShippingPincodeChange(e.target.value)}
                      placeholder="e.g. 560100"
                      maxLength={6}
                      className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-slate-900 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all font-mono font-bold tracking-wider ${
                        errors.shipping_pincode ? 'border-red-400 bg-red-50/20' : 'border-slate-300'
                      }`}
                    />
                    {errors.shipping_pincode && <p className="text-red-500 text-[11px]">{errors.shipping_pincode}</p>}
                  </div>

                  {/* City / District (Autofilled from PIN Code, disabled) */}
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700 flex items-center justify-between">
                      <span>City / District *</span>
                      <span className="text-[10px] text-slate-400 font-normal">Auto-filled from PIN</span>
                    </label>
                    <input
                      type="text"
                      value={shippingForm.city}
                      readOnly
                      disabled
                      placeholder="Auto-filled from PIN code"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-slate-700 cursor-not-allowed outline-none font-medium text-sm"
                    />
                    {errors.shipping_city && <p className="text-red-500 text-[11px]">{errors.shipping_city}</p>}
                  </div>

                  {/* State (Autofilled from PIN Code, disabled) */}
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700 flex items-center justify-between">
                      <span>State *</span>
                      <span className="text-[10px] text-slate-400 font-normal">Auto-filled from PIN</span>
                    </label>
                    <input
                      type="text"
                      value={shippingForm.state}
                      readOnly
                      disabled
                      placeholder="Auto-filled from PIN code"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-slate-700 cursor-not-allowed outline-none font-medium text-sm"
                    />
                    {errors.shipping_state && <p className="text-red-500 text-[11px]">{errors.shipping_state}</p>}
                  </div>

                  {/* Country (India Only) */}
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">Country</label>
                    <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 font-medium text-sm select-none">
                      <span className="text-lg">🇮🇳</span>
                      <span>India</span>
                     
                    </div>
                  </div>
                </div>

                <div className="pt-4 flex justify-end">
                  {isBelowMinOrder ? (
                    <button
                      type="button"
                      onClick={() => toast.error(`The minimum order amount must be ₹${minOrderAmount.toLocaleString('en-IN')}/- or greater. Please add ₹${minOrderRemaining.toLocaleString('en-IN')} more to your cart.`)}
                      className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-slate-200 text-slate-400 font-display font-bold text-xs cursor-not-allowed flex items-center justify-center gap-2"
                      title={`Add ₹${minOrderRemaining.toLocaleString('en-IN')} more to qualify for checkout`}
                    >
                      <span>Min. Order ₹{minOrderAmount.toLocaleString('en-IN')} (Add ₹{minOrderRemaining.toLocaleString('en-IN')} more)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (validateShipping()) setStep(2);
                      }}
                      className="w-full sm:w-auto px-8 py-3.5 rounded-xl gradient-brand text-white font-display font-bold text-xs shadow-md hover:scale-[1.01] hover:opacity-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      Continue to Billing <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* ----------------- STEP 2: BILLING & REMARKS ----------------- */}
            {step === 2 && (
              <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/90 shadow-2xs space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 font-display">Billing Address & Notes</h2>
                  <p className="text-xs text-slate-500">Configure your invoicing entity and any special order remarks.</p>
                </div>

                {/* Same as Shipping Address Selection (YES / NO Buttons) */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50/80">
                  <div className="space-y-0.5">
                    <span className="font-semibold text-slate-800 text-xs sm:text-sm">Same as shipping address?</span>
                    <p className="text-[11px] text-slate-500">
                      {isBillingSame
                        ? 'Yes — Billing details match shipping address (fields below are locked).'
                        : 'No — Specify a different billing entity or registered address below.'}
                    </p>
                  </div>

                  {/* YES / NO Button Group */}
                  <div className="inline-flex rounded-xl bg-slate-200/80 p-1 border border-slate-300/60 shrink-0 gap-1 select-none">
                    <button
                      type="button"
                      onClick={() => {
                        if (!isBillingSame) {
                          setIsBillingSame(true);
                          setBillingForm({
                            name: shippingForm.name || '',
                            phone: shippingForm.phone || '',
                            email: shippingForm.email || '',
                            addressLine1: shippingForm.addressLine1 || '',
                            addressLine2: shippingForm.addressLine2 || '',
                            city: shippingForm.city || '',
                            state: shippingForm.state || '',
                            pincode: shippingForm.pincode || '',
                            country: 'India',
                          });
                          setErrors((prev) => {
                            const next = { ...prev };
                            Object.keys(next).forEach((k) => {
                              if (k.startsWith('billing_')) delete next[k];
                            });
                            return next;
                          });
                        }
                      }}
                      className={`px-5 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center min-w-[60px] ${
                        isBillingSame
                          ? 'bg-brand-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-300/50'
                      }`}
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (isBillingSame) {
                          setIsBillingSame(false);
                        }
                      }}
                      className={`px-5 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center min-w-[60px] ${
                        !isBillingSame
                          ? 'bg-brand-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-300/50'
                      }`}
                    >
                      No
                    </button>
                  </div>
                </div>

                {/* Billing Form Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-semibold text-slate-700 text-xs">Customer / Company Name *</label>
                    <input
                      type="text"
                      disabled={isBillingSame}
                      readOnly={isBillingSame}
                      value={billingForm.name}
                      onChange={(e) => setBillingForm({ ...billingForm, name: e.target.value })}
                      placeholder="e.g. Apex Logistics Solutions Pvt Ltd"
                      className={`w-full px-3.5 py-2.5 rounded-xl border outline-none font-medium text-xs sm:text-sm transition-all ${
                        isBillingSame
                          ? 'bg-slate-100 text-slate-700 border-slate-200 cursor-not-allowed select-none'
                          : 'bg-white text-slate-900 border-slate-300 focus:ring-2 focus:ring-brand-500 focus:border-brand-500'
                      }`}
                    />
                    {errors.billing_name && <p className="text-red-500 text-[11px]">{errors.billing_name}</p>}
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700 text-xs">Billing Phone *</label>
                    <PhoneInputField
                      disabled={isBillingSame}
                      value={billingForm.phone}
                      onChange={(phone) => setBillingForm({ ...billingForm, phone })}
                      inputClass={`!w-full !h-10 !text-xs !rounded-xl transition-all ${
                        isBillingSame
                          ? '!bg-slate-100/90 !text-slate-500 !border-slate-200 !cursor-not-allowed'
                          : '!bg-white !text-slate-900 !border-slate-300'
                      }`}
                      buttonClass={`!rounded-l-xl ${isBillingSame ? '!bg-slate-100/90 !border-slate-200' : '!bg-white !border-slate-300'}`}
                      containerClass="!w-full"
                    />
                    {errors.billing_phone && <p className="text-red-500 text-[11px]">{errors.billing_phone}</p>}
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700 text-xs">Billing Email *</label>
                    <input
                      type="email"
                      disabled={isBillingSame}
                      readOnly={isBillingSame}
                      value={billingForm.email}
                      onChange={(e) => setBillingForm({ ...billingForm, email: e.target.value })}
                      placeholder="billing@apexlogistics.in"
                      className={`w-full px-3.5 py-2.5 rounded-xl border outline-none font-medium text-xs sm:text-sm transition-all ${
                        isBillingSame
                          ? 'bg-slate-100/90 text-slate-500 border-slate-200 cursor-not-allowed select-none'
                          : 'bg-white text-slate-900 border-slate-300 focus:ring-2 focus:ring-brand-500 focus:border-brand-500'
                      }`}
                    />
                    {errors.billing_email && <p className="text-red-500 text-[11px]">{errors.billing_email}</p>}
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-semibold text-slate-700 text-xs">Address Line 1 *</label>
                    <input
                      type="text"
                      disabled={isBillingSame}
                      readOnly={isBillingSame}
                      value={billingForm.addressLine1}
                      onChange={(e) => setBillingForm({ ...billingForm, addressLine1: e.target.value })}
                      placeholder="Registered corporate address"
                      className={`w-full px-3.5 py-2.5 rounded-xl border outline-none font-medium text-xs sm:text-sm transition-all ${
                        isBillingSame
                          ? 'bg-slate-100/90 text-slate-500 border-slate-200 cursor-not-allowed select-none'
                          : 'bg-white text-slate-900 border-slate-300 focus:ring-2 focus:ring-brand-500 focus:border-brand-500'
                      }`}
                    />
                    {errors.billing_address1 && <p className="text-red-500 text-[11px]">{errors.billing_address1}</p>}
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-semibold text-slate-700 text-xs">Address Line 2 (Optional)</label>
                    <input
                      type="text"
                      disabled={isBillingSame}
                      readOnly={isBillingSame}
                      value={billingForm.addressLine2}
                      onChange={(e) => setBillingForm({ ...billingForm, addressLine2: e.target.value })}
                      placeholder="Area, landmark (Optional)"
                      className={`w-full px-3.5 py-2.5 rounded-xl border outline-none font-medium text-xs sm:text-sm transition-all ${
                        isBillingSame
                          ? 'bg-slate-100/90 text-slate-500 border-slate-200 cursor-not-allowed select-none'
                          : 'bg-white text-slate-900 border-slate-300 focus:ring-2 focus:ring-brand-500 focus:border-brand-500'
                      }`}
                    />
                  </div>

                  {/* Postal PIN Code */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-slate-700 text-xs">Postal PIN Code *</label>
                      {!isBillingSame && billingPincodeLoading && (
                        <span className="text-[11px] text-brand-600 flex items-center gap-1 font-medium">
                          <span className="w-3 h-3 border-2 border-brand-600 border-t-transparent rounded-full animate-spin"></span>
                          Fetching...
                        </span>
                      )}
                      {!isBillingSame && billingPincodeMsg && (
                        <span className={`text-[11px] font-medium ${billingPincodeMsg.success ? 'text-emerald-600 font-semibold' : 'text-amber-600'}`}>
                          {billingPincodeMsg.success ? `✓ ${billingPincodeMsg.text}` : billingPincodeMsg.text}
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      disabled={isBillingSame}
                      readOnly={isBillingSame}
                      value={billingForm.pincode}
                      onChange={(e) => handleBillingPincodeChange(e.target.value)}
                      placeholder="e.g. 560038"
                      maxLength={6}
                      className={`w-full px-3.5 py-2.5 rounded-xl border outline-none transition-all font-mono font-bold tracking-wider text-xs sm:text-sm ${
                        isBillingSame
                          ? 'bg-slate-100/90 text-slate-500 border-slate-200 cursor-not-allowed select-none'
                          : errors.billing_pincode 
                            ? 'border-red-400 bg-red-50/20 text-slate-900' 
                            : 'border-slate-300 bg-white text-slate-900 focus:ring-2 focus:ring-brand-500 focus:border-brand-500'
                      }`}
                    />
                    {errors.billing_pincode && <p className="text-red-500 text-[11px]">{errors.billing_pincode}</p>}
                  </div>

                  {/* City / District * */}
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700 text-xs flex items-center justify-between">
                      <span>City / District *</span>
                      <span className="text-[10px] text-slate-400 font-normal">Auto-filled</span>
                    </label>
                    <input
                      type="text"
                      value={billingForm.city}
                      readOnly
                      disabled
                      placeholder="Auto-filled from PIN"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-100/90 text-slate-500 cursor-not-allowed outline-none font-medium text-xs sm:text-sm"
                    />
                    {errors.billing_city && <p className="text-red-500 text-[11px]">{errors.billing_city}</p>}
                  </div>

                  {/* State * */}
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700 text-xs flex items-center justify-between">
                      <span>State *</span>
                      <span className="text-[10px] text-slate-400 font-normal">Auto-filled</span>
                    </label>
                    <input
                      type="text"
                      value={billingForm.state}
                      readOnly
                      disabled
                      placeholder="Auto-filled from PIN"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-100/90 text-slate-500 cursor-not-allowed outline-none font-medium text-xs sm:text-sm"
                    />
                    {errors.billing_state && <p className="text-red-500 text-[11px]">{errors.billing_state}</p>}
                  </div>

                  {/* Country (India Only) */}
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700 text-xs">Country</label>
                    <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 font-medium text-xs sm:text-sm select-none">
                      <span className="text-lg">🇮🇳</span>
                      <span>India</span>
                   
                    </div>
                  </div>
                </div>

                {/* Order Remarks */}
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-slate-700">Order Notes / Warehouse Remarks (Optional)</label>
                    <span className="text-[11px] text-slate-400">{orderRemarks.length}/500</span>
                  </div>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={orderRemarks}
                    onChange={(e) => setOrderRemarks(e.target.value)}
                    placeholder="Gate entry instructions, warehouse dock number, or packing preferences..."
                    className="w-full p-3 rounded-xl border border-slate-300 bg-white text-slate-900 focus:ring-2 focus:ring-brand-500 outline-none transition-all placeholder:text-slate-400"
                  />
                </div>

                {/* Form Action Buttons with proper spacing and alignment */}
                <div className="pt-6 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="w-full sm:w-auto px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors flex items-center justify-center gap-2"
                  >
                    <ArrowLeft className="w-4 h-4" /> Back to Shipping
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (validateBilling()) setStep(3);
                    }}
                    className="w-full sm:w-auto px-8 py-3.5 rounded-xl gradient-brand text-white font-display font-bold text-xs shadow-md hover:scale-[1.01] hover:opacity-95 transition-all flex items-center justify-center gap-2"
                  >
                    Continue to Payment <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* ----------------- STEP 3: PAYMENT ENGINE ----------------- */}
            {step === 3 && (
              <form id="checkout-payment-form" onSubmit={handleFinalOrderPlacement} className="bg-white p-4 sm:p-8 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4 sm:space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 font-display">Payment Method</h2>
                  <p className="text-xs text-slate-500">Choose how you want to pay.</p>
                </div>

                <div className="space-y-3">
                  {/* Option A: Razorpay */}
                  {paymentSettings.razorpayEnabled && (
                    <label
                      className={`block p-4 rounded-xl border transition-all cursor-pointer ${
                        paymentMethod === 'Razorpay' && !(cardFeeEnabled && payWithCard)
                          ? 'border-brand-600 bg-brand-50/20 ring-1 ring-brand-600 shadow-2xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="radio"
                          name="payment_method"
                          value="Razorpay"
                          checked={paymentMethod === 'Razorpay' && !(cardFeeEnabled && payWithCard)}
                          onChange={() => { setPaymentMethod('Razorpay'); setPayWithCard(false); }}
                          className="mt-0.5 text-brand-600 focus:ring-brand-500"
                        />
                        <div className="flex-1 text-xs space-y-0.5">
                          <div className="flex items-start justify-between gap-3">
                            <span className="min-w-0 font-bold text-[13px] leading-snug text-slate-900">
                              {cardFeeEnabled ? 'Online Payment (UPI, NetBanking, Wallets)' : 'Online Payment (UPI, Cards, NetBanking)'}
                            </span>
                            <span className="hidden sm:inline shrink-0 font-semibold text-brand-600 font-mono">{formatPrice(grandTotal)}</span>
                          </div>
                          <p className="text-slate-500 text-[11px]">
                            Confirmed instantly through Razorpay.
                          </p>
                        </div>
                      </div>
                    </label>
                  )}

                  {/* Option A2: Pay by Card (surcharge) — only when the admin has enabled the card fee */}
                  {paymentSettings.razorpayEnabled && cardFeeEnabled && (
                    <label
                      className={`block p-4 rounded-xl border transition-all cursor-pointer ${
                        paymentMethod === 'Razorpay' && payWithCard
                          ? 'border-brand-600 bg-brand-50/20 ring-1 ring-brand-600 shadow-2xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="radio"
                          name="payment_method"
                          value="RazorpayCard"
                          checked={paymentMethod === 'Razorpay' && payWithCard}
                          onChange={() => { setPaymentMethod('Razorpay'); setPayWithCard(true); }}
                          className="mt-0.5 text-brand-600 focus:ring-brand-500"
                        />
                        <div className="flex-1 text-xs space-y-0.5">
                          <div className="flex items-start justify-between gap-3">
                            <span className="min-w-0 font-bold text-[13px] leading-snug text-slate-900">Credit / Debit Card</span>
                            <span className="hidden sm:inline shrink-0 font-semibold text-brand-600 font-mono">
                              {formatPrice(grandTotal + cardFeeAmount)}
                            </span>
                          </div>
                          <p className="text-slate-500 text-[11px]">
                            Pay with your card through Razorpay.
                          </p>
                          {paymentMethod === 'Razorpay' && payWithCard && cardFee > 0 && (
                            <p className="mt-2 flex items-start gap-1.5 p-2.5 rounded-lg bg-orange-50 border border-orange-200 text-[11px] text-slate-700">
                              <AlertCircle className="w-3.5 h-3.5 text-orange-600 shrink-0 mt-px" />
                              <span>
                                <strong className="text-orange-700">+{formatPrice(cardFee)}</strong> will be charged extra as a processing fee for card payment.
                              </span>
                            </p>
                          )}
                        </div>
                      </div>
                    </label>
                  )}

                  {/* Option A3: HDFC SmartGateway (the buyer pays on the bank's page). With the card fee on, cards
                      get their own option, as with Razorpay, and HDFC's page shows only the methods of the option chosen. */}
                  {paymentSettings.hdfcEnabled && [false, ...(hdfcCardFeeEnabled ? [true] : [])].map((isCard) => {
                    const selected = paymentMethod === 'HDFC' && (hdfcCardFeeEnabled ? payWithCard === isCard : true);
                    return (
                      <label
                        key={isCard ? 'HDFCCard' : 'HDFC'}
                        className={`block p-4 rounded-xl border transition-all cursor-pointer ${
                          selected
                            ? 'border-brand-600 bg-brand-50/20 ring-1 ring-brand-600 shadow-2xs'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="radio"
                            name="payment_method"
                            value={isCard ? 'HDFCCard' : 'HDFC'}
                            checked={selected}
                            onChange={() => { setPaymentMethod('HDFC'); setPayWithCard(isCard); }}
                            className="mt-0.5 text-brand-600 focus:ring-brand-500"
                          />
                          <div className="flex-1 text-xs space-y-0.5">
                            <div className="flex items-start justify-between gap-3">
                              <span className="min-w-0 font-bold text-[13px] leading-snug text-slate-900">
                                {isCard
                                  ? 'Credit / Debit Card via HDFC Bank'
                                  : hdfcCardFeeEnabled
                                    ? 'Online Payment via HDFC Bank (UPI, NetBanking, Wallets)'
                                    : 'Online Payment via HDFC Bank'}
                              </span>
                              <span className="hidden sm:inline shrink-0 font-semibold text-brand-600 font-mono">
                                {formatPrice(isCard ? grandTotal + cardFeeAmount : grandTotal)}
                              </span>
                            </div>
                            <p className="text-slate-500 text-[11px]">
                              {isCard ? "Pay with your card on HDFC Bank's secure page." : "You pay on HDFC Bank's secure page, then return here."}
                            </p>
                            {selected && isCard && cardFee > 0 && (
                              <p className="mt-2 flex items-start gap-1.5 p-2.5 rounded-lg bg-orange-50 border border-orange-200 text-[11px] text-slate-700">
                                <AlertCircle className="w-3.5 h-3.5 text-orange-600 shrink-0 mt-px" />
                                <span>
                                  <strong className="text-orange-700">+{formatPrice(cardFee)}</strong> will be charged extra as a processing fee for card payment.
                                </span>
                              </p>
                            )}
                            {paymentSettings.hdfcSandbox && (
                              <p className="text-amber-700 text-[11px] font-semibold">
                                Test mode: only approved test numbers can pay.
                              </p>
                            )}
                          </div>
                        </div>
                      </label>
                    );
                  })}

                  {/* Option B: Offline Bank Transfer */}
                  {paymentSettings.offlineTransferEnabled && (
                    <div
                      className={`rounded-xl border transition-all overflow-hidden ${
                        paymentMethod === 'OfflineTransfer'
                          ? 'border-brand-600 bg-brand-50/20 ring-1 ring-brand-600 shadow-2xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <label className="block p-4 cursor-pointer">
                        <div className="flex items-start gap-3">
                          <input
                            type="radio"
                            name="payment_method"
                            value="OfflineTransfer"
                            checked={paymentMethod === 'OfflineTransfer'}
                            onChange={() => { setPaymentMethod('OfflineTransfer'); setPayWithCard(false); }}
                            className="mt-0.5 text-brand-600 focus:ring-brand-500"
                          />
                          <div className="flex-1 text-xs space-y-0.5">
                            <div className="flex items-start justify-between gap-3">
                              <span className="min-w-0 font-bold text-[13px] leading-snug text-slate-900">Bank Transfer (NEFT / RTGS / IMPS)</span>
                              <span className="hidden sm:inline shrink-0 font-semibold text-slate-900 font-mono">{formatPrice(grandTotal)}</span>
                            </div>
                            <p className="text-slate-500 text-[11px]">Transfer directly to our bank account.</p>
                          </div>
                        </div>
                      </label>

                      {paymentMethod === 'OfflineTransfer' && (
                        <div className="p-4 border-t border-slate-200 bg-slate-50/60 space-y-3 text-xs animate-fadeIn">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-white p-3 rounded-lg border border-slate-200 text-[11px]">
                            <div>
                              <span className="text-slate-400">Beneficiary:</span>
                              <div className="font-bold text-slate-900">{paymentSettings.bankBeneficiaryName}</div>
                            </div>
                            <div>
                              <span className="text-slate-400">Account Type:</span>
                              <div className="font-bold text-slate-900">{paymentSettings.bankAccountType}</div>
                            </div>
                            <div className="flex items-center justify-between">
                              <div>
                                <span className="text-slate-400">Account No:</span>
                                <div className="font-mono font-bold text-slate-900">{paymentSettings.bankAccountNumber}</div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleCopy(paymentSettings.bankAccountNumber, 'acc')}
                                className="px-2 py-0.5 bg-slate-100 rounded text-slate-600 text-[10px] font-semibold"
                              >
                                {copiedField === 'acc' ? 'Copied' : 'Copy'}
                              </button>
                            </div>
                            <div className="flex items-center justify-between">
                              <div>
                                <span className="text-slate-400">IFSC Code:</span>
                                <div className="font-mono font-bold text-slate-900">{paymentSettings.bankIfscCode}</div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleCopy(paymentSettings.bankIfscCode, 'ifsc')}
                                className="px-2 py-0.5 bg-slate-100 rounded text-slate-600 text-[10px] font-semibold"
                              >
                                {copiedField === 'ifsc' ? 'Copied' : 'Copy'}
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1.5 pt-1">
                            <div className="flex items-center justify-between">
                              <label className="font-semibold text-slate-800 text-xs">
                                Bank UTR / Transaction Reference ID
                              </label>
                              <span className="text-[10px] font-medium text-slate-500 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full">
                                Optional
                              </span>
                            </div>
                            <input
                              type="text"
                              value={utrNumber}
                              onChange={(e) => setUtrNumber(e.target.value.toUpperCase())}
                              placeholder="e.g. UTR-HDFC-98213876 (optional)"
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-mono text-xs focus:ring-2 focus:ring-brand-500 outline-none"
                            />
                            <p className="text-[11px] text-slate-500 leading-relaxed">
                              Add your bank reference number now, or later from Order History after you transfer the funds.
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Option C: COD */}
                  {paymentSettings.codEnabled && isCodAllowed && (
                    <label
                      // The radio can't change while disabled, so say why instead of leaving the
                      // previous option (and its fee) selected with no explanation
                      onClick={() => {
                        if (codOutOfRange) {
                          toast.error(`Cash on Delivery: ${codLimitMessage}`, { id: 'cod-limit' });
                        }
                      }}
                      className={`block p-4 rounded-xl border transition-all ${
                        codOutOfRange
                          ? 'border-slate-200 bg-slate-50 cursor-not-allowed'
                          : paymentMethod === 'COD'
                          ? 'border-brand-600 bg-brand-50/20 ring-1 ring-brand-600 cursor-pointer shadow-2xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white cursor-pointer'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="radio"
                          name="payment_method"
                          value="COD"
                          disabled={codOutOfRange}
                          checked={paymentMethod === 'COD'}
                          onChange={() => { setPaymentMethod('COD'); setPayWithCard(false); }}
                          className="mt-0.5 text-brand-600 focus:ring-brand-500"
                        />
                        <div className="flex-1 text-xs space-y-0.5">
                          <div className="flex items-start justify-between gap-3">
                            <span className={`min-w-0 font-bold text-[13px] leading-snug ${codOutOfRange ? 'text-slate-500' : 'text-slate-900'}`}>
                              Cash on Delivery (COD)
                            </span>
                            <span className="hidden sm:inline shrink-0 font-semibold text-slate-900 font-mono">{formatPrice(grandTotal + codFeeAmount)}</span>
                          </div>
                          <p className="text-slate-500 text-[11px]">
                            Pay by cash or UPI on delivery.
                          </p>
                          {paymentMethod === 'COD' && codFeeAmount > 0 && (
                            <p className="mt-2 flex items-start gap-1.5 p-2.5 rounded-lg bg-orange-50 border border-orange-200 text-[11px] text-slate-700">
                              <AlertCircle className="w-3.5 h-3.5 text-orange-600 shrink-0 mt-px" />
                              <span>
                                <strong className="text-orange-700">+{formatPrice(codFeeAmount)}</strong> will be charged extra for Cash on Delivery option.
                              </span>
                            </p>
                          )}
                          {codOutOfRange && (
                            <p className="flex items-start gap-1 text-rose-600 text-[11px] font-semibold pt-1">
                              <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                              <span>{codLimitMessage}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    </label>
                  )}

                  {/* Option D: Partial COD */}
                  {paymentSettings.partialCodEnabled && isPartialCodAllowed && (
                    <div
                      className={`rounded-xl border transition-all overflow-hidden ${
                        codOutOfRange
                          ? 'border-slate-200 bg-slate-50'
                          : paymentMethod === 'PartialCOD'
                          ? 'border-brand-600 bg-brand-50/20 ring-1 ring-brand-600 shadow-2xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <label
                        onClick={() => {
                          if (codOutOfRange) {
                            toast.error(`Partial COD: ${codLimitMessage}`, { id: 'partial-cod-limit' });
                          }
                        }}
                        className={`block p-4 ${codOutOfRange ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="radio"
                            name="payment_method"
                            value="PartialCOD"
                            disabled={codOutOfRange}
                            checked={paymentMethod === 'PartialCOD'}
                            onChange={() => { setPaymentMethod('PartialCOD'); setPayWithCard(false); }}
                            className="mt-0.5 text-brand-600 focus:ring-brand-500"
                          />
                          <div className="flex-1 text-xs space-y-0.5">
                            {/* Stacked on phones: this amount differs from the total, so it stays visible */}
                            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                              <span className={`min-w-0 font-bold text-[13px] leading-snug ${codOutOfRange ? 'text-slate-500' : 'text-slate-900'}`}>Partial COD ({partialPercentage}% Online + {100 - partialPercentage}% COD)</span>
                              {!codOutOfRange && (
                                <span className="shrink-0 font-semibold text-brand-600 tabular-nums">Pay {formatPrice(partialOnlineAmount)} now</span>
                              )}
                            </div>
                            {codOutOfRange ? (
                              <p className="flex items-start gap-1 text-rose-600 text-[11px] font-semibold pt-1">
                                <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                                <span>{codLimitMessage}</span>
                              </p>
                            ) : (
                              <p className="text-slate-500 text-[11px]">
                                Pay {partialPercentage}% deposit online now, balance of {formatPrice(partialCodAmount)} on delivery.
                              </p>
                            )}
                            {paymentMethod === 'PartialCOD' && codFeeAmount > 0 && (
                              <p className="mt-2 flex items-start gap-1.5 p-2.5 rounded-lg bg-orange-50 border border-orange-200 text-[11px] text-slate-700">
                                <AlertCircle className="w-3.5 h-3.5 text-orange-600 shrink-0 mt-px" />
                                <span>
                                  <strong className="text-orange-700">+{formatPrice(codFeeAmount)}</strong> will be charged extra for Cash on Delivery option.
                                </span>
                              </p>
                            )}
                          </div>
                        </div>
                      </label>
                    </div>
                  )}
                </div>

                {/* Form Action Buttons with proper spacing */}
                <div className="pt-6 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="w-full sm:w-auto px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors flex items-center justify-center gap-2"
                  >
                    <ArrowLeft className="w-4 h-4" /> Back to Notes
                  </button>

                  <button
                    type="submit"
                    disabled={isProcessingPayment || (isCodMethod(paymentMethod) && codOutOfRange)}
                    className="hidden lg:flex w-full sm:w-auto px-8 py-3.5 rounded-xl gradient-brand text-white font-display font-bold text-xs shadow-md hover:scale-[1.01] hover:opacity-95 disabled:opacity-50 transition-all items-center justify-center gap-2"
                  >
                    {isProcessingPayment ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Processing...
                      </>
                    ) : pendingPaymentOrder ? (
                      <>Complete Payment for {pendingPaymentOrder.id} <ArrowRight className="w-4 h-4" /></>
                    ) : paymentMethod === 'Razorpay' || paymentMethod === 'HDFC' ? (
                      <>Pay {formatPrice(payableTotal)} <ArrowRight className="w-4 h-4" /></>
                    ) : paymentMethod === 'PartialCOD' ? (
                      <>Pay Deposit ({formatPrice(partialOnlineAmount)}) <ArrowRight className="w-4 h-4" /></>
                    ) : paymentMethod === 'OfflineTransfer' ? (
                      <>Submit Bank Transfer Order <ArrowRight className="w-4 h-4" /></>
                    ) : (
                      <>Confirm COD Order <ArrowRight className="w-4 h-4" /></>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Desktop Summary Column (5 Cols) - Hidden on mobile, shown on lg+ */}
          <div className="hidden lg:block lg:col-span-5 space-y-4">
            <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4 sticky top-20">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="font-bold text-slate-900 text-sm font-display">Order Summary</h3>
                <span className="text-xs text-slate-500 font-medium">{items.length} items</span>
              </div>

              {/* Items List */}
              <div className="space-y-3 max-h-56 overflow-y-auto pr-1 text-xs">
                {items.map((item, idx) => (
                  <div key={idx} className="flex justify-between items-start gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 truncate">{item.name}</p>
                      <p className="text-[11px] text-slate-400">Qty: {item.quantity || 1} × {formatPrice(item.price)}</p>
                    </div>
                    <span className="font-bold text-slate-900 font-mono shrink-0">
                      {formatPrice((item.quantity || 1) * item.price)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Coupon Section */}
              <div className="pt-3 border-t border-slate-100 space-y-2">
                {!appliedCoupon ? (
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600">Promo Code</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Enter coupon"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleApplyCoupon();
                          }
                        }}
                        className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg uppercase placeholder:normal-case focus:bg-white focus:outline-none focus:ring-1 focus:ring-brand-500 font-mono"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        disabled={couponLoading || !couponInput.trim()}
                        className="px-4 py-2 gradient-brand hover:opacity-95 disabled:opacity-50 text-white rounded-lg text-xs font-display font-bold transition-all shadow-xs shrink-0"
                      >
                        {couponLoading ? '...' : 'Apply'}
                      </button>
                    </div>
                    {couponError && <p className="text-[11px] text-red-500 font-medium">{couponError}</p>}
                  </div>
                ) : (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-emerald-900 font-mono">{appliedCoupon.code}</span>
                      <p className="text-[11px] text-emerald-700">Saved {formatPrice(discountAmount)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      className="text-xs text-red-600 hover:underline font-semibold"
                    >
                      Remove
                    </button>
                  </div>
                )}
                {renderAvailableOffers()}
              </div>

              {/* Financial Calculation Breakdown */}
              <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-medium text-slate-900 font-mono">{formatPrice(subtotal)}</span>
                </div>

                {appliedCoupon && discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-medium">
                    <span>Coupon Discount</span>
                    <span className="font-mono">- {formatPrice(discountAmount)}</span>
                  </div>
                )}

                <div className="flex justify-between text-slate-600">
                  <span>Shipping</span>
                  <span className="font-semibold text-emerald-600 uppercase text-[11px]">Free</span>
                </div>

                {paymentFee > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>{getPaymentFeeLabel(paymentMethod)}</span>
                    <span className="font-medium text-slate-900 font-mono">+ {formatPrice(paymentFee)}</span>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-200 flex justify-between items-center text-sm font-bold text-slate-900">
                  <div>
                    <span>Total</span>
                    <span className="block text-[10px] font-normal text-slate-400">Inclusive of all taxes</span>
                  </div>
                  <span className="text-base text-slate-900 font-bold font-mono">{formatPrice(payableTotal)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MOBILE STICKY PAY BAR (payment step) ================= */}
      {step === 3 && (
        <>
          {/* Keeps the end of the form clear of the fixed bar */}
          <div className="h-20 lg:hidden" aria-hidden="true" />
          <div
            className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 shadow-[0_-4px_20px_-8px_rgba(15,23,42,0.2)] px-4 pt-2.5 flex items-center justify-between gap-3"
            style={{ paddingBottom: 'calc(0.625rem + env(safe-area-inset-bottom))' }}
          >
            <div className="min-w-0">
              <div className="font-bold text-lg leading-tight text-slate-900 tabular-nums truncate">
                {formatPrice(paymentMethod === 'PartialCOD' ? partialOnlineAmount : payableTotal)}
                {paymentMethod === 'PartialCOD' && <span className="ml-1 text-[11px] font-medium text-slate-500">now</span>}
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsMobileSummaryOpen(true);
                  requestAnimationFrame(() =>
                    document.getElementById('checkout-mobile-summary')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
                  );
                }}
                className="text-xs font-medium text-brand-600 hover:underline"
              >
                View price details
              </button>
            </div>
            <button
              type="submit"
              form="checkout-payment-form"
              disabled={isProcessingPayment || (isCodMethod(paymentMethod) && codOutOfRange)}
              className="shrink-0 min-w-[9rem] min-h-11 px-6 py-2.5 rounded-xl gradient-brand text-white font-display font-bold text-sm shadow-sm disabled:opacity-50 transition-all flex items-center justify-center gap-2"
            >
              {isProcessingPayment ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Processing
                </>
              ) : pendingPaymentOrder ? (
                'Complete Payment'
              ) : paymentMethod === 'Razorpay' || paymentMethod === 'HDFC' || paymentMethod === 'PartialCOD' ? (
                'Pay Now'
              ) : (
                'Place Order'
              )}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
