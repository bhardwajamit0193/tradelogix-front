import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { useStore } from '@nanostores/react';
import { userStore } from '../../store/authStore.js';
import { fetchCustomerOrderDetailApi } from '../../services/customerService.js';
import {
  Package,
  ArrowLeft,
  Printer,
  Truck,
  Building,
  Building2,
  Receipt,
  CreditCard,
  CheckCircle2,
  Clock,
  Sparkles,
  MapPin,
  FileText,
  ShoppingBag,
  Tag,
  Download,
  Ban,
  AlertTriangle,
  Info,
  XCircle,
} from 'lucide-react';

import { getFullInvoiceUrl, openInvoicePdf } from '../../utils/invoiceUtils.js';
import { formatIndianPhone } from '../../utils/phone.js';
import { getPaymentFeeLabel } from '../../utils/paymentFee.js';
import { getPlatformName } from '../../utils/brand.js';


export default function CustomerOrderDetailView({ orderId }) {
  const user = useStore(userStore);
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadOrder() {
      if (!orderId) return;
      setLoading(true);
      try {
        const data = await fetchCustomerOrderDetailApi(user?.accessToken, orderId);
        if (data) setOrder(data);
      } catch (e) {
        console.warn('Order detail fetch error', e);
      } finally {
        setLoading(false);
      }
    }
    loadOrder();
  }, [orderId, user]);

  const formatPrice = (amt) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amt || 0);

  const getStatusBadge = (status) => {
    const s = (status || 'Pending').toLowerCase();
    if (s.includes('cancel')) {
      return 'bg-rose-100 text-rose-800 border-rose-200';
    }
    if (s.includes('delivered') || s.includes('completed') || s.includes('paid')) {
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    }
    if (s.includes('shipped') || s.includes('dispatched')) {
      return 'bg-blue-100 text-blue-800 border-blue-200';
    }
    if (s.includes('confirmed')) {
      return 'bg-teal-100 text-teal-800 border-teal-200';
    }
    if (s.includes('processing')) {
      return 'bg-indigo-100 text-indigo-800 border-indigo-200';
    }
    if (s.includes('pending') || s.includes('verification')) {
      return 'bg-amber-100 text-amber-800 border-amber-200';
    }
    return 'bg-slate-100 text-slate-700 border-slate-200';
  };

  // Invoice PDFs are served by the authenticated API endpoint (no public file links)
  const showInvoice = (download = false) =>
    openInvoicePdf(order, { download }).catch((e) => toast.error(e.message || 'Could not open the invoice PDF'));

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-10 bg-slate-200 rounded-2xl w-40" />
        <div className="h-40 bg-slate-200 rounded-3xl" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="h-32 bg-slate-200 rounded-3xl" />
          <div className="h-32 bg-slate-200 rounded-3xl" />
          <div className="h-32 bg-slate-200 rounded-3xl" />
        </div>
        <div className="h-64 bg-slate-200 rounded-3xl" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="bg-white rounded-2xl p-10 border border-slate-200 text-center space-y-4 shadow-sm">
        <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
          <Package className="w-8 h-8" />
        </div>
        <h3 className="font-bold text-slate-800 text-base">Order Not Found</h3>
        <p className="text-xs text-slate-500 max-w-sm mx-auto">
          We couldn't retrieve order details for ID: <span className="font-mono font-bold">{orderId}</span>
        </p>
        <a
          href="/dashboard/orders"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl gradient-brand text-white text-xs font-bold shadow-md hover:opacity-90 transition-all"
        >
          <ArrowLeft className="w-4 h-4" /> Back to My Orders
        </a>
      </div>
    );
  }

  const billingAddr = order.billingAddress || (order.isBillingSameAsShipping ? order.shippingAddress : null);
  const isSameBilling = order.isBillingSameAsShipping || !order.billingAddress;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Top Header Row with Back Button & Print Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <a
          href="/dashboard/orders"
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-brand-600 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to My Orders
        </a>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!order.invoicePdfUrl) {
                toast.info('The official tax invoice PDF has not been uploaded by the merchant yet.');
                return;
              }
              showInvoice(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl gradient-brand text-white shadow-sm text-xs font-bold hover:opacity-95 transition-all cursor-pointer"
            title={order.invoicePdfUrl ? 'Download Official Tax Invoice PDF' : 'Invoice PDF pending upload'}
          >
            <Download className="w-4 h-4" /> Download Invoice (PDF)
          </button>

          {order.invoicePdfUrl ? (
            <button
              type="button"
              onClick={() => showInvoice()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-slate-300 shadow-sm text-slate-700 hover:text-slate-900 text-xs font-bold transition-all cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500" /> View Invoice
            </button>
          ) : (
            <button
              type="button"
              onClick={() => toast.info('The official tax invoice PDF has not been uploaded by the merchant yet.')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-slate-300 shadow-sm text-slate-400 text-xs font-bold transition-all cursor-pointer"
              title="Invoice pending upload"
            >
              <FileText className="w-3.5 h-3.5 text-slate-400" /> View Invoice
            </button>
          )}
        </div>
      </div>

      {/* Order Main Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono font-black text-lg text-brand-900">{order.id}</span>
              <span
                className={`px-3 py-0.5 rounded-full text-xs font-bold border ${getStatusBadge(
                  order.status
                )}`}
              >
                {order.status || 'Processing'}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Placed on {order.createdAt ? new Date(order.createdAt).toLocaleString('en-IN') : 'N/A'} • Assigned Hub: <span className="font-semibold text-slate-700">{order.warehouse || 'Mumbai Central'}</span>
            </p>
          </div>

          <div className="sm:text-right">
            <span className="text-xs text-slate-400 font-medium">Grand Total</span>
            <div className="font-display text-2xl font-black text-brand-600">
              {formatPrice(order.total || order.totalAmount)}
            </div>
          </div>
        </div>

        {/* ================= ORDER CANCELLED BANNER WITH REASON ================= */}
        {(order.status === 'Cancelled' || order.fulfillmentStatus === 'Cancelled') && (
          <div className="p-5 sm:p-6 rounded-2xl bg-rose-50 border border-rose-200 text-rose-950 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-rose-200/80">
              <div className="flex items-center gap-2 font-bold text-sm text-rose-900">
                <Ban className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Order Cancelled</span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 font-bold text-[10px]">
                Tax Invoice: VOID
              </span>
            </div>

            <div className="p-4 bg-white rounded-xl border border-rose-200 space-y-2 text-xs">
              <div className="space-y-1">
                <span className="text-[11px] font-bold text-rose-900 uppercase tracking-wider block">
                  Reason for Cancellation:
                </span>
                <p className="text-slate-800 font-semibold bg-rose-50/60 p-3 rounded-lg border border-rose-100 leading-relaxed">
                  {order.cancelReason || 'This order was cancelled by the order administration desk.'}
                </p>
              </div>
              {order.refundStatus === 'Refund Pending' && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-relaxed">
                  <strong>Refund in progress:</strong> {formatPrice(order.refundAmount || 0)} is being refunded to your original payment method or bank account (usually within 5–7 business days). You'll get an email with the transaction reference once it's processed.
                </div>
              )}
              {order.refundStatus === 'Refunded' && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] leading-relaxed space-y-0.5">
                  <p><strong>Refund processed:</strong> {formatPrice(order.refundAmount || 0)} via {order.refundMethod || 'bank transfer'}</p>
                  {order.refundReference && <p>Reference: <span className="font-mono">{order.refundReference}</span></p>}
                  {order.refundedAt && <p>Processed on {new Date(order.refundedAt).toLocaleDateString('en-IN')}</p>}
                </div>
              )}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2 text-[11px] text-slate-500">
                <span>
                  {order.cancellationType === 'PAYMENT_FAILED'
                    ? 'No amount was charged for this order. If money was debited from your account, please contact support with your transaction reference.'
                    : order.refundStatus
                      ? 'Questions about your refund? Our support desk can help.'
                      : 'Any prepaid amounts are credited back or refunded to the original payment instrument within 3-5 business days.'}
                </span>
                <a href="mailto:support@tradelogix.in" className="text-brand-600 font-bold hover:underline">
                  Contact Support Desk
                </a>
              </div>
            </div>
          </div>
        )}

        {/* ================= LOGISTICS DISPATCH TRACKING BANNER ================= */}
        {(order.status === 'Dispatched' ||
          order.status === 'Delivered' ||
          order.fulfillmentStatus === 'Dispatched' ||
          order.fulfillmentStatus === 'Delivered' ||
          order.carrierName ||
          order.trackingNumber) && (
            <div className="p-4 sm:p-5 rounded-2xl bg-blue-50 border border-blue-200 text-blue-950 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 font-bold text-xs text-blue-900">
                  <Truck className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Consignment Logistics & Tracking</span>
                </div>
                <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${(order.status === 'Delivered' || order.fulfillmentStatus === 'Delivered')
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                  : 'bg-blue-100 text-blue-800 border-blue-300'
                  }`}>
                  {order.status === 'Delivered' || order.fulfillmentStatus === 'Delivered' ? 'Delivered' : 'En Route'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                <div>
                  <span className="text-slate-500 text-[11px]">Logistics Carrier:</span>
                  <div className="font-bold text-slate-900">{order.carrierName || `${getPlatformName()} Express Air Cargo`}</div>
                </div>
                <div>
                  <span className="text-slate-500 text-[11px]">Tracking AWB No:</span>
                  <div className="font-mono font-bold text-blue-700">{order.trackingNumber || 'Available Upon Dispatch'}</div>
                </div>
              </div>
            </div>
          )}

        {/* 3-Column Addresses & Payment Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Shipping Destination */}
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200/60">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Truck className="w-4 h-4 text-brand-600" />
                  Shipping Destination
                </div>
                <span className="px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 text-[10px] font-bold">
                  Dispatch Dock
                </span>
              </div>
              <div className="text-xs text-slate-600 space-y-0.5">
                <div className="font-bold text-slate-900">{order.shippingAddress?.name || order.customerName || 'Customer'}</div>
                <div>{order.shippingAddress?.addressLine1}</div>
                {order.shippingAddress?.addressLine2 && <div>{order.shippingAddress.addressLine2}</div>}
                <div>
                  {order.shippingAddress?.city}, {order.shippingAddress?.state} - <span className="font-mono font-semibold">{order.shippingAddress?.pincode}</span>
                </div>
                <div className="pt-1 text-slate-500">
                  Phone: <span className="font-semibold text-slate-800">{formatIndianPhone(order.shippingAddress?.phone || order.customerMobile)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Billing / Tax Invoicing Address */}
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200/60">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Building2 className="w-4 h-4 text-brand-600" />
                  Billing & Tax Invoicing
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${isSameBilling ? 'bg-slate-200 text-slate-700' : 'bg-indigo-100 text-indigo-800'
                  }`}>
                  {isSameBilling ? 'Same as Shipping' : 'Separate Entity'}
                </span>
              </div>
              {billingAddr ? (
                <div className="text-xs text-slate-600 space-y-0.5">
                  <div className="font-bold text-slate-900">{billingAddr.name || order.customerName || 'Company Entity'}</div>
                  <div>{billingAddr.addressLine1}</div>
                  {billingAddr.addressLine2 && <div>{billingAddr.addressLine2}</div>}
                  <div>
                    {billingAddr.city}, {billingAddr.state} - <span className="font-mono font-semibold">{billingAddr.pincode}</span>
                  </div>
                  <div className="pt-1 text-slate-500">
                    Contact: <span className="font-semibold text-slate-800">{formatIndianPhone(billingAddr.phone || order.shippingAddress?.phone)}</span>
                  </div>
                  {order.gstin && (
                    <div className="text-slate-500">
                      GSTIN: <span className="font-mono font-semibold text-slate-800">{order.gstin}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-xs text-slate-400 italic pt-1">
                  Tax invoice issued to consignee shipping details.
                </div>
              )}
            </div>
          </div>

          {/* Payment & Invoicing Info */}
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200/60">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <CreditCard className="w-4 h-4 text-indigo-600" />
                  Payment Settlement
                </div>
                <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold">
                  {order.paymentMethod === 'HDFC' ? 'HDFC Bank' : order.paymentMethod || 'Razorpay'}
                </span>
              </div>
              <div className="text-xs text-slate-600 space-y-1.5">
                <div>
                  Method: <span className="font-bold text-slate-900">{order.paymentMethod === 'HDFC' ? 'Online via HDFC Bank' : order.paymentMethod || 'Razorpay Online'}</span>
                </div>
                <div>
                  Status: <span className="font-bold text-slate-900">{order.paymentStatus || 'Verified'}</span>
                </div>
                {order.offlineUtrNumber && (
                  <div className="p-2 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 font-mono text-[11px]">
                    UTR: {order.offlineUtrNumber}
                  </div>
                )}
                {order.paymentMethod === 'PartialCOD' && (
                  <div className="p-2 bg-indigo-50 rounded-xl border border-indigo-200 text-indigo-900 text-[11px] space-y-0.5">
                    <div className="font-bold">Partial COD Settlement:</div>
                    <div>Online Advance: {formatPrice(order.partialOnlineAmount || 0)} (PAID)</div>
                    <div>Balance on Delivery: {formatPrice(order.partialCodAmount || 0)}</div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Itemized Products Breakdown Table */}
        <div className="border border-slate-200 rounded-2xl overflow-hidden">
          <div className="bg-slate-50 px-5 py-3 border-b border-slate-200 flex items-center justify-between font-bold text-xs text-slate-800">
            <span>Ordered Items & Hardware</span>
            <span>{order.items?.length || 1} Item(s)</span>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {(order.items || []).map((item, idx) => (
              <div key={idx} className="p-4 sm:px-5 flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="font-bold text-slate-900">{item.name || 'Product Item'}</div>
                  <div className="text-slate-400 text-[11px] font-mono">
                    SKU: {item.sku || 'N/A'} • Qty: <span className="font-bold text-slate-700">{item.qty || item.quantity}</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-slate-900">
                    {formatPrice((item.price || item.unitPrice) * (item.qty || item.quantity))}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    ({formatPrice(item.price || item.unitPrice)} each)
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Calculations Footer */}
          <div className="bg-slate-50/70 p-5 border-t border-slate-200 space-y-2 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-semibold text-slate-900">{formatPrice(order.subtotal)}</span>
            </div>

            {/* Coupon discount — only when one was actually applied to this order */}
            {parseFloat(order.discountAmount || 0) > 0 && (
              <div className="flex items-center justify-between text-emerald-700 font-semibold">
                <span className="flex items-center gap-1">
                  <Tag className="w-3.5 h-3.5 text-emerald-600" /> Coupon Discount{order.couponCode ? ` (${order.couponCode})` : ''}
                </span>
                <span>- {formatPrice(order.discountAmount)}</span>
              </div>
            )}

            {parseFloat(order.paymentFee || 0) > 0 && (
              <div className="flex items-center justify-between text-slate-600">
                <span>{getPaymentFeeLabel(order.paymentMethod)}</span>
                <span className="font-semibold text-slate-900">+ {formatPrice(order.paymentFee)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Logistics & Freight</span>
              <span className="font-bold text-emerald-600 uppercase">FREE DELIVERY</span>
            </div>
            <div className="pt-3 border-t border-slate-200 flex justify-between items-center text-sm font-bold text-slate-900">
              <span>Grand Total</span>
              <span className="font-display text-lg text-brand-600">{formatPrice(order.total || order.totalAmount)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
