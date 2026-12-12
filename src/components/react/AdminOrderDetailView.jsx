import React, { useState, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import {
  fetchOrderByIdApi,
  updateOrderStatus,
  verifyOfflinePayment,
  updateOrderUtr,
  collectPartialBalance,
  uploadOrderInvoicePdfApi,
  updateOrderInvoicePdfApi,
  cancelOrderApi,
  processRefundApi,
} from '../../services/orderService.js';
import { confirmDialog } from '../../utils/dialogs.js';
import { formatPrice, formatOrderDate } from '../../utils/formatters.js';
import {
  ArrowLeft,
  Truck,
  CreditCard,
  CheckCircle2,
  Clock,
  Printer,
  Sparkles,
  FileText,
  Building2,
  User,
  MapPin,
  AlertCircle,
  RotateCcw,
  Check,
  PackageCheck,
  DollarSign,
  Tag,
  Percent,
  ShieldCheck,
  Download,
  XCircle,
  AlertTriangle,
  Save,
  Send,
  Info,
  Ban,
  UploadCloud,
  Trash2,
  ExternalLink,
  FileCheck,
  Eye,
  Upload,
} from 'lucide-react';

import { getFullInvoiceUrl, openInvoicePdf } from '../../utils/invoiceUtils.js';
import { formatIndianPhone } from '../../utils/phone.js';
import { getPaymentFeeLabel } from '../../utils/paymentFee.js';
import { getPlatformName } from '../../utils/brand.js';

// Mirrors the backend's default refund: what the customer actually paid, based on payment evidence
const estimatePaidAmount = (order) => {
  if (!order) return 0;
  const total = parseFloat(order.totalAmount || order.total || 0) || 0;
  if (order.isPartialBalanceCollected) return total;
  if (order.paymentMethod === 'OfflineTransfer' && order.isOfflineVerified) return total;
  if (order.paymentMethod === 'Razorpay' && order.razorpayPaymentId) return total;
  if (order.paymentMethod === 'HDFC' && order.hdfcTxnId) return total;
  if (order.paymentMethod === 'PartialCOD' && (order.razorpayPaymentId || order.hdfcTxnId)) return parseFloat(order.partialOnlineAmount || 0) || 0;
  return 0;
};

const CANCEL_REASON_PRESETS = {
  PAYMENT_FAILED: [
    'Online payment failed and was not retried',
    'Offline NEFT/RTGS payment not received within the payment window',
    'Payment verification failed — UTR not matched',
  ],
  CUSTOMER_REQUEST: [
    'Customer requested cancellation due to delivery delay',
    'Customer needs the goods immediately and cannot wait for dispatch',
    'Customer placed a duplicate order',
    'Customer changed requirements / project cancelled',
  ],
};

const REFUND_METHODS = ['Bank Transfer (NEFT/IMPS)', 'UPI', 'Razorpay Refund', 'HDFC Refund', 'Cheque', 'Store Credit'];

export default function AdminOrderDetailView({ orderId: initialOrderId }) {
  const getOrderId = () => {
    if (initialOrderId) return initialOrderId;
    if (typeof window !== 'undefined') {
      const parts = window.location.pathname.split('/').filter(Boolean);
      return parts[parts.length - 1] || '';
    }
    return '';
  };

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [adminNotesInput, setAdminNotesInput] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');

  // Cancellation & Logistics Inputs
  const [cancelReasonInput, setCancelReasonInput] = useState('');
  const [cancellationType, setCancellationType] = useState('CUSTOMER_REQUEST');
  const [cancelRefundInput, setCancelRefundInput] = useState('');
  const [restockOnCancel, setRestockOnCancel] = useState(true);

  // Manual Refund Recording Inputs
  const [refundAmountInput, setRefundAmountInput] = useState('');
  const [refundMethodInput, setRefundMethodInput] = useState('Bank Transfer (NEFT/IMPS)');
  const [refundReferenceInput, setRefundReferenceInput] = useState('');
  const [refundNotesInput, setRefundNotesInput] = useState('');
  const estimatedPaidAmount = estimatePaidAmount(order);

  // Paid orders can only be cancelled with a tracked refund: pre-select that option
  useEffect(() => {
    if (selectedStatus === 'Cancelled' && estimatedPaidAmount > 0 && cancellationType === 'PAYMENT_FAILED') {
      setCancellationType('CUSTOMER_REQUEST');
      setCancelReasonInput('');
    }
  }, [selectedStatus, estimatedPaidAmount, cancellationType]);
  const [carrierNameInput, setCarrierNameInput] = useState('');
  const [trackingNumberInput, setTrackingNumberInput] = useState('');
  const [utrInput, setUtrInput] = useState('');

  // Manual Invoice PDF Management States
  const [invoiceNumberInput, setInvoiceNumberInput] = useState('');
  const [isUploadingInvoice, setIsUploadingInvoice] = useState(false);
  const [isSavingInvoiceNumber, setIsSavingInvoiceNumber] = useState(false);
  const [selectedInvoiceFile, setSelectedInvoiceFile] = useState(null);
  const [isDraggingInvoice, setIsDraggingInvoice] = useState(false);
  const invoiceFileInputRef = useRef(null);

  const loadData = async () => {
    const idToFetch = getOrderId();
    if (!idToFetch) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const data = await fetchOrderByIdApi(idToFetch);
    if (data && data.id) {
      setOrder(data);
      setSelectedStatus(data.fulfillmentStatus || data.status || 'Pending');
      setCancelReasonInput(data.cancelReason || '');
      setRefundAmountInput(data.refundAmount != null ? String(data.refundAmount) : '');
      setCarrierNameInput(data.carrierName || '');
      setTrackingNumberInput(data.trackingNumber || '');
      setUtrInput(data.offlineUtrNumber || '');
      setInvoiceNumberInput(data.invoiceNumber || data.id || '');
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [initialOrderId]);

  const showNotification = (msg) => {
    if (msg.startsWith('⚠️')) {
      toast.warning(msg.replace(/^⚠️\s*/, ''));
    } else {
      toast.success(msg);
    }
  };

  const handleApplyStatusUpdate = async () => {
    if (!order) return;

    if (selectedStatus === 'Cancelled') {
      if (!cancelReasonInput || cancelReasonInput.trim() === '') {
        showNotification('⚠️ Choose a cancellation type and reason below, then click "Cancel Order".');
        return;
      }
      return handleCancelOrder();
    }

    if (selectedStatus === 'Dispatched') {
      if (!trackingNumberInput || trackingNumberInput.trim() === '') {
        showNotification('⚠️ Please enter the Airway Bill (AWB) Tracking No. below, then click "Save & Send Dispatch Tracking".');
        return;
      }
      return handleSaveLogisticsTracking();
    }

    setIsUpdating(true);
    try {
      const updatedList = await updateOrderStatus(order.id, selectedStatus, {});
      const matched = updatedList.find((o) => o.id === order.id);
      if (matched) {
        setOrder(matched);
        setSelectedStatus(matched.fulfillmentStatus || matched.status || selectedStatus);
      } else {
        setOrder({ ...order, status: selectedStatus, fulfillmentStatus: selectedStatus });
      }
      showNotification(
        selectedStatus === 'Confirmed'
          ? 'Confirmed & confirmation email sent to the customer!'
          : `Fulfillment status updated to "${selectedStatus}" and email notified!`,
      );
    } catch (err) {
      toast.error(err.message || 'Failed to update status');
      setSelectedStatus(order.fulfillmentStatus || order.status || 'Pending');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!order) return;
    const reason = cancelReasonInput.trim();
    if (!reason) {
      showNotification('⚠️ Please select or type a cancellation reason first.');
      return;
    }
    const isPaymentFailure = cancellationType === 'PAYMENT_FAILED';
    const refundValue = isPaymentFailure ? undefined : cancelRefundInput.trim();
    if (refundValue !== undefined && refundValue !== '' && (isNaN(Number(refundValue)) || Number(refundValue) < 0)) {
      toast.warning('Please enter a valid refund amount.');
      return;
    }
    const refundShown = refundValue !== undefined && refundValue !== '' ? Number(refundValue) : estimatedPaidAmount;

    const ok = await confirmDialog({
      title: `Cancel order ${order.id}?`,
      text: isPaymentFailure
        ? 'The order will be cancelled because payment failed or was not received. The customer will be emailed. No refund is involved.'
        : refundShown > 0
          ? `The order will be cancelled at the customer's request and a refund of ${formatPrice(refundShown)} will be marked as pending. The customer and admins will be emailed.`
          : 'The order will be cancelled at the customer\'s request. No payment is on record, so no refund will be created.',
      confirmButtonText: 'Yes, Cancel Order',
      cancelButtonText: 'Keep Order',
    });
    if (!ok) return;

    setIsUpdating(true);
    try {
      const updated = await cancelOrderApi(order.id, {
        cancellationType,
        cancelReason: reason,
        refundAmount: refundValue,
        restock: restockOnCancel,
      });
      setOrder({ ...order, ...updated });
      setSelectedStatus('Cancelled');
      setRefundAmountInput(updated.refundAmount != null ? String(updated.refundAmount) : '');
      showNotification(
        updated.refundStatus === 'Refund Pending'
          ? 'Order cancelled. Refund marked as pending — record it below once paid.'
          : 'Order cancelled & customer notified.',
      );
    } catch (err) {
      toast.error(err.message || 'Failed to cancel order');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRecordRefund = async () => {
    if (!order) return;
    const amount = Number(refundAmountInput);
    if (!refundAmountInput || isNaN(amount) || amount <= 0) {
      toast.warning('Please enter the refunded amount.');
      return;
    }
    if (!refundReferenceInput.trim()) {
      toast.warning('Please enter the refund transaction reference (UTR / Txn ID).');
      return;
    }
    const ok = await confirmDialog({
      title: 'Mark refund as completed?',
      text: `This records a refund of ${formatPrice(amount)} (ref: ${refundReferenceInput.trim()}) and emails the customer a refund confirmation. This can't be undone.`,
      icon: 'question',
      confirmButtonText: 'Yes, Record Refund',
      confirmButtonColor: '#059669',
    });
    if (!ok) return;

    setIsUpdating(true);
    try {
      const updated = await processRefundApi(order.id, {
        refundAmount: amount,
        refundMethod: refundMethodInput.trim() || 'Bank Transfer',
        refundReference: refundReferenceInput.trim(),
        refundNotes: refundNotesInput.trim() || undefined,
      });
      setOrder({ ...order, ...updated });
      showNotification('Refund recorded & confirmation email sent to the customer!');
    } catch (err) {
      toast.error(err.message || 'Failed to record refund');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleSaveLogisticsTracking = async () => {
    if (!order) return;
    if (!trackingNumberInput || trackingNumberInput.trim() === '') {
      showNotification('⚠️ Please enter Airway Bill (AWB) Tracking No. before saving.');
      return;
    }
    setIsUpdating(true);
    let updatedList;
    try {
      updatedList = await updateOrderStatus(order.id, 'Dispatched', {
        carrierName: carrierNameInput.trim() || `${getPlatformName()} Express Air Cargo`,
        trackingNumber: trackingNumberInput.trim(),
      });
    } catch (err) {
      toast.error(err.message || 'Failed to save dispatch details');
      setIsUpdating(false);
      return;
    }
    const matched = updatedList.find((o) => o.id === order.id);
    if (matched) {
      setOrder(matched);
      setSelectedStatus('Dispatched');
    } else {
      setOrder({
        ...order,
        status: 'Dispatched',
        fulfillmentStatus: 'Dispatched',
        carrierName: carrierNameInput.trim() || `${getPlatformName()} Express Air Cargo`,
        trackingNumber: trackingNumberInput.trim(),
      });
      setSelectedStatus('Dispatched');
    }
    setIsUpdating(false);
    showNotification('Consignment marked as Dispatched & live tracking email sent to customer!');
  };

  const handleSaveUtr = async () => {
    if (!order) return;
    if (!utrInput || !utrInput.trim()) {
      toast.warning('Please enter a Bank UTR Transaction Reference');
      return;
    }
    setIsUpdating(true);
    try {
      const updatedList = await updateOrderUtr(order.id, utrInput.trim());
      const matched = updatedList.find((o) => o.id === order.id);
      if (matched) {
        setOrder(matched);
      } else {
        setOrder({ ...order, offlineUtrNumber: utrInput.trim() });
      }
      toast.success('Bank UTR Transaction Reference saved successfully!');
    } catch (e) {
      toast.error('Failed to update Bank UTR number');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleVerifyOffline = async () => {
    if (!order) return;
    setIsUpdating(true);
    let updatedList;
    try {
      updatedList = await verifyOfflinePayment(
        order.id,
        adminNotesInput || 'NEFT bank credit verified by admin',
        utrInput.trim() || order.offlineUtrNumber || ''
      );
    } catch (err) {
      toast.error(err.message || 'Failed to verify offline payment');
      setIsUpdating(false);
      return;
    }
    const matched = updatedList.find((o) => o.id === order.id);
    if (matched) {
      setOrder(matched);
    } else {
      setOrder({
        ...order,
        paymentStatus: 'Paid (Verified NEFT)',
        isOfflineVerified: true,
        offlineUtrNumber: utrInput.trim() || order.offlineUtrNumber,
        status: 'Processing',
        fulfillmentStatus: 'Processing',
      });
    }
    setIsUpdating(false);
    showNotification('Offline NEFT Wire payment verified successfully!');
  };

  const handleCollectPartialBalance = async () => {
    if (!order) return;
    setIsUpdating(true);
    let updatedList;
    try {
      updatedList = await collectPartialBalance(order.id, adminNotesInput || '90% COD balance received at dispatch');
    } catch (err) {
      toast.error(err.message || 'Failed to record COD balance collection');
      setIsUpdating(false);
      return;
    }
    const matched = updatedList.find((o) => o.id === order.id);
    if (matched) {
      setOrder(matched);
    } else {
      setOrder({
        ...order,
        paymentStatus: 'Fully Paid (COD Cleared)',
        isPartialBalanceCollected: true,
      });
    }
    setIsUpdating(false);
    showNotification('90% COD Balance collected and recorded!');
  };

  const handleSelectInvoiceFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      toast.error('Only PDF documents (.pdf) are permitted for tax invoices.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      toast.error('Invoice PDF exceeds the 25 MB limit.');
      return;
    }
    setSelectedInvoiceFile(file);
  };

  const handleDropInvoiceFile = (e) => {
    e.preventDefault();
    setIsDraggingInvoice(false);
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      toast.error('Only PDF documents (.pdf) are permitted for tax invoices.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      toast.error('Invoice PDF exceeds the 25 MB limit.');
      return;
    }
    setSelectedInvoiceFile(file);
  };

  const handleUploadInvoicePdf = async () => {
    if (!selectedInvoiceFile || !order) return;

    if (order.invoicePdfUrl) {
      const confirmReplace = await confirmDialog({
        title: 'Replace Existing Invoice?',
        text: 'Uploading a new PDF will automatically delete the old invoice file permanently. Each order only retains one invoice. Proceed?',
        icon: 'warning',
        confirmButtonText: 'Yes, Replace & Delete Old',
        confirmButtonColor: '#2563eb',
      });
      if (!confirmReplace) return;
    }

    setIsUploadingInvoice(true);
    try {
      const res = await uploadOrderInvoicePdfApi(order.id, selectedInvoiceFile);
      setOrder((prev) => ({
        ...prev,
        invoicePdfUrl: res.invoicePdfUrl,
        invoiceNumber: res.invoiceNumber || invoiceNumberInput.trim() || prev.invoiceNumber,
      }));
      if (res.invoiceNumber) {
        setInvoiceNumberInput(res.invoiceNumber);
      }
      setSelectedInvoiceFile(null);
      if (invoiceFileInputRef.current) {
        invoiceFileInputRef.current.value = '';
      }
      toast.success('New invoice uploaded. Previous invoice file was automatically deleted!');
    } catch (err) {
      console.error(err);
      toast.error(err.message || 'Failed to upload invoice PDF');
    } finally {
      setIsUploadingInvoice(false);
    }
  };

  const handleSaveInvoiceNumber = async () => {
    if (!order) return;
    setIsSavingInvoiceNumber(true);
    try {
      await updateOrderInvoicePdfApi(order.id, order.invoicePdfUrl, invoiceNumberInput.trim());
      setOrder((prev) => ({
        ...prev,
        invoiceNumber: invoiceNumberInput.trim(),
      }));
      toast.success('Invoice number updated successfully!');
    } catch (err) {
      toast.error(err.message || 'Failed to update invoice number');
    } finally {
      setIsSavingInvoiceNumber(false);
    }
  };

  const handleDeleteInvoicePdf = async () => {
    if (!order || !order.invoicePdfUrl) return;
    const ok = await confirmDialog({
      title: 'Delete Invoice PDF?',
      text: 'This will permanently delete the invoice PDF file from the server. Are you sure?',
      confirmButtonText: 'Yes, Delete Permanently',
      confirmButtonColor: '#dc2626',
    });
    if (!ok) return;

    setIsUploadingInvoice(true);
    try {
      await updateOrderInvoicePdfApi(order.id, null, invoiceNumberInput.trim() || null);
      setOrder((prev) => ({
        ...prev,
        invoicePdfUrl: null,
      }));
      setSelectedInvoiceFile(null);
      if (invoiceFileInputRef.current) {
        invoiceFileInputRef.current.value = '';
      }
      toast.success('Invoice PDF file permanently deleted from server.');
    } catch (err) {
      toast.error(err.message || 'Failed to remove invoice PDF');
    } finally {
      setIsUploadingInvoice(false);
    }
  };

  const handleDownloadInvoice = () => {
    if (!order?.invoicePdfUrl) {
      toast.info('No invoice PDF has been uploaded yet. Please upload the official invoice PDF using the upload field below.');
      return;
    }
    showInvoice(true);
  };

  // Invoice PDFs are served by the authenticated API endpoint (no public file links)
  const showInvoice = (download = false) =>
    openInvoicePdf(order, { download }).catch((e) => toast.error(e.message || 'Could not open the invoice PDF'));

  if (loading) {
    return (
      <div className="space-y-6 max-w-6xl mx-auto animate-pulse">
        {/* Header Bar Placeholder */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div className="space-y-1.5">
            <div className="h-6 w-44 bg-slate-200 rounded-lg" />
            <div className="h-3 w-32 bg-slate-100 rounded" />
          </div>
          <div className="h-8 w-28 bg-slate-200 rounded-xl" />
        </div>

        {/* Order Details Grid Placeholder */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
              <div className="h-4 w-32 bg-slate-200 rounded" />
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="flex items-center justify-between py-2 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-slate-200" />
                    <div className="space-y-1">
                      <div className="h-4 w-40 bg-slate-200 rounded" />
                      <div className="h-3 w-20 bg-slate-100 rounded" />
                    </div>
                  </div>
                  <div className="h-4 w-16 bg-slate-200 rounded" />
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-3">
              <div className="h-4 w-28 bg-slate-200 rounded" />
              <div className="h-3 w-full bg-slate-100 rounded" />
              <div className="h-3 w-3/4 bg-slate-100 rounded" />
              <div className="h-3 w-1/2 bg-slate-100 rounded" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 shadow-sm space-y-4">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">Order Not Found</h2>
        <p className="text-xs text-slate-500">Could not locate order #{orderId} in database records.</p>
        <a
          href="/logix-portal/orders"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-all"
        >
          <ArrowLeft className="w-4 h-4" /> Back to All Orders
        </a>
      </div>
    );
  }

  const grandTotal = parseFloat(order.totalAmount || order.total || 0);
  const subtotal = parseFloat(order.subtotal || (grandTotal ? grandTotal * 0.847 : 0));
  const shippingCharge = parseFloat(order.shippingCharge || 0);

  const isOrderCancelled = order.status === 'Cancelled' || order.fulfillmentStatus === 'Cancelled';

  const getFulfillmentBadgeClass = (status) => {
    switch (status) {
      case 'Delivered':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'Dispatched':
      case 'Shipped':
        return 'bg-sky-100 text-sky-800 border-sky-300';
      case 'Processing':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'Confirmed':
        return 'bg-teal-100 text-teal-800 border-teal-300';
      case 'Cancelled':
        return 'bg-rose-100 text-rose-800 border-rose-300';
      default:
        return 'bg-amber-100 text-amber-800 border-amber-300';
    }
  };

  const renderPaymentBadge = () => {
    if (order.paymentMethod === 'Razorpay') {
      // Paid only once the server has verified the Razorpay signature and stored the payment ID
      if (order.razorpayPaymentId) {
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Paid via Razorpay
          </span>
        );
      }
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
          <Clock className="w-3.5 h-3.5 text-amber-600" />
          Awaiting Online Payment
        </span>
      );
    }
    // HDFC orders exist only once the server has confirmed the payment with HDFC
    if (order.paymentMethod === 'HDFC' && order.hdfcTxnId) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          Paid via HDFC SmartGateway
        </span>
      );
    }
    if (order.paymentMethod === 'OfflineTransfer') {
      if (order.isOfflineVerified || order.paymentStatus.includes('Verified')) {
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Verified NEFT Wire
          </span>
        );
      }
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
          <Clock className="w-3.5 h-3.5 text-amber-600" />
          Pending NEFT Verification
        </span>
      );
    }
    if (order.paymentMethod === 'PartialCOD') {
      if (order.isPartialBalanceCollected || order.paymentStatus.includes('Fully Paid')) {
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Fully Paid (Deposit + COD Cleared)
          </span>
        );
      }
      if (!order.razorpayPaymentId && !order.hdfcTxnId) {
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
            <Clock className="w-3.5 h-3.5 text-amber-600" />
            10% Deposit Not Yet Paid
          </span>
        );
      }
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800 border border-indigo-300">
          <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
          10% Paid • 90% Due on Delivery
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300">
        <DollarSign className="w-3.5 h-3.5 text-slate-600" />
        Cash On Delivery (Due at Arrival)
      </span>
    );
  };

  const lineItems = order.items && order.items.length > 0 ? order.items : [
    { id: 'item-1', name: 'Product Line Item', sku: 'SKU-GEN', qty: 1, price: grandTotal },
  ];

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-16">
      {/* Top Breadcrumbs & Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <a
          href="/logix-portal/orders"
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-slate-900 bg-white px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 transition-all w-fit shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" /> Back to All Orders
        </a>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={loadData}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold transition-all inline-flex items-center gap-1.5 shadow-sm"
            title="Reload from Database"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Refresh
          </button>

          <button
            type="button"
            onClick={handleDownloadInvoice}
            className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold transition-all inline-flex items-center gap-1.5 shadow-md shadow-brand-500/20 cursor-pointer"
            title={order.invoicePdfUrl ? 'Download Official Tax Invoice PDF' : 'Upload invoice PDF first'}
          >
            <Download className="w-3.5 h-3.5" /> Download Invoice (PDF)
          </button>

          {order.invoicePdfUrl ? (
            <button
              type="button"
              onClick={() => showInvoice()}
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold transition-all inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500" /> View Invoice
            </button>
          ) : (
            <button
              type="button"
              onClick={() => toast.info('No invoice PDF has been uploaded yet. Please upload it using the section below.')}
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-400 hover:bg-slate-50 text-xs font-bold transition-all inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              title="Upload invoice PDF below"
            >
              <FileText className="w-3.5 h-3.5 text-slate-400" /> View Invoice
            </button>
          )}
        </div>
      </div>

      {/* Main Order Header Card */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-sm space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-100">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="font-mono text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                {order.id}
              </h1>
              {renderPaymentBadge()}
              <span className={`px-3 py-1 rounded-full text-xs font-bold border ${getFulfillmentBadgeClass(order.fulfillmentStatus || order.status)}`}>
                {order.fulfillmentStatus || order.status || 'Pending'}
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium">
              Placed on {formatOrderDate(order)} • Order Reference ID: <span className="font-mono text-slate-700">{order.id}</span>
            </p>
          </div>

          {/* Quick Fulfillment Dropdown Selector & Update Button */}
          <div className="bg-slate-50 p-2.5 sm:p-3 rounded-2xl border border-slate-200 flex items-center gap-2.5 shrink-0 flex-wrap">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider pl-1">
              Fulfillment Status:
            </span>
            <select
              value={selectedStatus || order.fulfillmentStatus || order.status || 'Pending'}
              onChange={(e) => setSelectedStatus(e.target.value)}
              disabled={isUpdating || isOrderCancelled}
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 font-bold text-xs text-slate-900 focus:ring-2 focus:ring-brand-500 outline-none cursor-pointer shadow-sm disabled:opacity-50"
            >
              <option value="Pending">Pending</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Processing">Processing</option>
              <option value="Dispatched">Dispatched</option>
              <option value="Delivered">Delivered</option>
              <option value="Cancelled">Cancelled</option>
            </select>
            <button
              type="button"
              onClick={handleApplyStatusUpdate}
              disabled={isUpdating || isOrderCancelled}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition-all hover:scale-[1.02] active:scale-[0.98] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isUpdating ? (
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span>Update Status</span>
            </button>
          </div>
        </div>

        {/* CUSTOMER ORDER REMARKS (HIGH VISIBILITY PROMINENT BOX) */}
        {order.orderRemarks && (
          <div className="p-4 sm:p-5 rounded-2xl bg-amber-50 border border-amber-200/80 text-amber-950 space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-xs text-amber-900">
              <FileText className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Customer Order Remark / Special Instructions</span>
            </div>
            <p className="text-xs sm:text-sm font-medium leading-relaxed pl-6 italic text-amber-900/90">
              "{order.orderRemarks}"
            </p>
          </div>
        )}

        {/* ================= CANCEL ORDER FORM (selected "Cancelled", not yet cancelled) ================= */}
        {selectedStatus === 'Cancelled' && !isOrderCancelled && (
          <div className="p-5 sm:p-6 rounded-2xl bg-rose-50 border border-rose-200 text-rose-950 space-y-4 shadow-sm animate-fadeIn">
            <div className="flex items-center gap-2.5 font-bold text-sm text-rose-900 pb-3 border-b border-rose-200/80">
              <Ban className="w-5 h-5 text-rose-600 shrink-0" />
              <span>Cancel Order</span>
            </div>

            {/* Cancellation type */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-rose-900 uppercase tracking-wider block">Why is this order being cancelled?</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    value: 'PAYMENT_FAILED',
                    title: 'Payment failed / not received',
                    desc: 'Payment did not go through or never arrived. No refund needed.',
                    icon: CreditCard,
                  },
                  {
                    value: 'CUSTOMER_REQUEST',
                    title: 'Customer requested cancellation',
                    desc: 'E.g. delivery delay or needs it immediately. Any amount paid is refunded.',
                    icon: RotateCcw,
                  },
                ].map((opt) => {
                  const active = cancellationType === opt.value;
                  // A paid order can't be cancelled as "payment failed" — the refund must be tracked
                  const unavailable = opt.value === 'PAYMENT_FAILED' && estimatedPaidAmount > 0;
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={unavailable}
                      onClick={() => {
                        setCancellationType(opt.value);
                        setCancelReasonInput('');
                      }}
                      className={`text-left p-4 rounded-xl border-2 transition-all flex gap-3 ${unavailable
                        ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
                        : active
                          ? 'border-rose-500 bg-white shadow-sm cursor-pointer'
                          : 'border-rose-200 bg-white/60 hover:border-rose-400 hover:bg-white cursor-pointer'}`}
                    >
                      {/* Radio indicator so the cards read as a choice */}
                      <span className={`w-4 h-4 mt-0.5 rounded-full border-2 shrink-0 flex items-center justify-center ${active ? 'border-rose-600' : 'border-slate-300'}`}>
                        {active && <span className="w-2 h-2 rounded-full bg-rose-600" />}
                      </span>
                      <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${active ? 'text-rose-600' : 'text-rose-400'}`} />
                      <span>
                        <span className="block text-xs font-bold text-slate-900">{opt.title}</span>
                        <span className="block text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                          {unavailable ? `Not available — a payment of ${formatPrice(estimatedPaidAmount)} was received.` : opt.desc}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Payment-on-record warning for the payment-failure path */}
            {cancellationType === 'PAYMENT_FAILED' && estimatedPaidAmount > 0 && (
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>A payment of <strong>{formatPrice(estimatedPaidAmount)}</strong> is recorded for this order. Use <strong>Customer requested cancellation</strong> so the refund is tracked.</span>
              </div>
            )}

            {/* Reason */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-rose-900 uppercase tracking-wider block">Reason (sent to the customer)</label>
              <div className="flex flex-wrap items-center gap-1.5">
                {CANCEL_REASON_PRESETS[cancellationType].map((reasonChip) => (
                  <button
                    key={reasonChip}
                    type="button"
                    onClick={() => setCancelReasonInput(reasonChip)}
                    className={`text-[11px] font-medium px-2.5 py-1 rounded-lg border transition-all text-left cursor-pointer active:scale-95 ${cancelReasonInput === reasonChip ? 'bg-rose-600 text-white border-rose-600' : 'bg-white hover:bg-rose-100/70 text-rose-900 border-rose-200'}`}
                  >
                    {reasonChip}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={cancelReasonInput}
                onChange={(e) => setCancelReasonInput(e.target.value)}
                maxLength={500}
                placeholder="Or type a custom reason..."
                className="w-full px-4 py-2.5 rounded-xl border border-rose-300 bg-white text-slate-900 text-xs font-medium focus:ring-2 focus:ring-rose-500 outline-none"
              />
            </div>

            {/* Refund amount (customer request only) */}
            {cancellationType === 'CUSTOMER_REQUEST' && (
              <div className="p-4 bg-white rounded-xl border border-rose-200 space-y-2">
                <label className="text-xs font-bold text-slate-800 block">Refund amount</label>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-500">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    max={grandTotal}
                    value={cancelRefundInput}
                    onChange={(e) => setCancelRefundInput(e.target.value)}
                    placeholder={estimatedPaidAmount.toFixed(2)}
                    className="w-40 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm font-bold focus:ring-2 focus:ring-rose-500 outline-none"
                  />
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Leave blank to refund the amount paid so far ({formatPrice(estimatedPaidAmount)} of {formatPrice(grandTotal)}).
                  {estimatedPaidAmount === 0 && ' No payment is on record, so no refund will be created unless you enter an amount.'}
                </p>
              </div>
            )}

            <label className="flex items-center gap-2 text-xs text-rose-900 font-medium cursor-pointer w-fit">
              <input
                type="checkbox"
                checked={restockOnCancel}
                onChange={(e) => setRestockOnCancel(e.target.checked)}
                className="w-4 h-4 rounded border-rose-300 text-rose-600 focus:ring-rose-500"
              />
              Return items to warehouse stock
            </label>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-1">
              {!cancelReasonInput.trim() && (
                <span className="text-[11px] text-rose-700 sm:mr-auto">Select or type a reason to enable cancellation.</span>
              )}
              <button
                type="button"
                onClick={() => setSelectedStatus(order.fulfillmentStatus || order.status || 'Pending')}
                disabled={isUpdating}
                className="px-5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 transition-all cursor-pointer disabled:opacity-50"
              >
                Keep Order
              </button>
              <button
                type="button"
                onClick={handleCancelOrder}
                disabled={isUpdating || !cancelReasonInput.trim() || (cancellationType === 'PAYMENT_FAILED' && estimatedPaidAmount > 0)}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Cancel Order</span>
              </button>
            </div>
          </div>
        )}

        {/* ================= CANCELLED ORDER SUMMARY + REFUND WORKFLOW ================= */}
        {isOrderCancelled && (
          <div className="p-5 sm:p-6 rounded-2xl bg-rose-50 border border-rose-200 text-rose-950 space-y-4 shadow-sm">
            <div className="flex items-center justify-between pb-3 border-b border-rose-200/80 flex-wrap gap-2">
              <div className="flex items-center gap-2.5 font-bold text-sm text-rose-900">
                <Ban className="w-5 h-5 text-rose-600 shrink-0" />
                <span>Order Cancelled</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300">
                  {order.cancellationType === 'PAYMENT_FAILED'
                    ? 'Payment failed / not received'
                    : order.cancellationType === 'CUSTOMER_REQUEST'
                      ? 'Customer requested'
                      : 'Cancelled'}
                </span>
                {order.refundStatus && (
                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${order.refundStatus === 'Refunded'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : order.refundStatus === 'Refund Pending'
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : 'bg-slate-100 text-slate-700 border-slate-300'}`}>
                    {order.refundStatus === 'Not Required' ? 'No refund required' : order.refundStatus}
                  </span>
                )}
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-900 text-white border border-slate-700">
                  Invoice: VOID
                </span>
              </div>
            </div>

            <div className="p-4 bg-white rounded-xl border border-rose-200 space-y-1.5 text-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-900 block">Reason</span>
              <p className="font-semibold text-slate-800 leading-relaxed">{order.cancelReason || '—'}</p>
              {order.cancelledAt && (
                <p className="text-[11px] text-slate-500">Cancelled on {new Date(order.cancelledAt).toLocaleString('en-IN')}</p>
              )}
            </div>

            {/* Refund pending: record the manual refund */}
            {order.refundStatus === 'Refund Pending' && (
              <div className="p-4 sm:p-5 bg-white rounded-xl border-2 border-amber-300 space-y-3">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      Refund of {formatPrice(order.refundAmount || 0)} pending
                    </p>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Process the refund manually{order.razorpayPaymentId ? ` (Razorpay payment ${order.razorpayPaymentId})` : order.hdfcTxnId ? ` (HDFC transaction ${order.hdfcTxnId})` : order.offlineUtrNumber ? ` (original UTR ${order.offlineUtrNumber})` : ''}, then record it here. The customer will receive a refund confirmation email.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[11px] font-bold text-slate-700 block">Amount refunded (₹)</span>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      max={grandTotal}
                      value={refundAmountInput}
                      onChange={(e) => setRefundAmountInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs font-bold focus:ring-2 focus:ring-amber-500 outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-bold text-slate-700 block">Refund method</span>
                    <select
                      value={refundMethodInput}
                      onChange={(e) => setRefundMethodInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs font-medium focus:ring-2 focus:ring-amber-500 outline-none cursor-pointer"
                    >
                      {REFUND_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="text-[11px] font-bold text-slate-700 block">Transaction reference (UTR / Txn ID) *</span>
                    <input
                      type="text"
                      maxLength={150}
                      value={refundReferenceInput}
                      onChange={(e) => setRefundReferenceInput(e.target.value)}
                      placeholder="e.g. UTR 402918374651"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs font-mono focus:ring-2 focus:ring-amber-500 outline-none"
                    />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="text-[11px] font-bold text-slate-700 block">Internal notes (not sent to customer)</span>
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={refundNotesInput}
                      onChange={(e) => setRefundNotesInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs focus:ring-2 focus:ring-amber-500 outline-none resize-none"
                    />
                  </label>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleRecordRefund}
                    disabled={isUpdating || !refundReferenceInput.trim() || !refundAmountInput}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Mark Refund as Completed</span>
                  </button>
                </div>
              </div>
            )}

            {/* Refund completed */}
            {order.refundStatus === 'Refunded' && (
              <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-emerald-950">
                <p><span className="font-bold">Refunded:</span> {formatPrice(order.refundAmount || 0)}</p>
                <p><span className="font-bold">Method:</span> {order.refundMethod || '—'}</p>
                <p><span className="font-bold">Reference:</span> <span className="font-mono">{order.refundReference || '—'}</span></p>
                <p><span className="font-bold">Date:</span> {order.refundedAt ? new Date(order.refundedAt).toLocaleString('en-IN') : '—'}</p>
                {order.refundNotes && <p className="sm:col-span-2"><span className="font-bold">Notes:</span> {order.refundNotes}</p>}
              </div>
            )}
          </div>
        )}

        {/* ================= LOGISTICS & AWB TRACKING (IF DISPATCHED, DELIVERED, OR HAS LOGISTICS DATA) ================= */}
        {(selectedStatus === 'Dispatched' ||
          selectedStatus === 'Delivered' ||
          order.fulfillmentStatus === 'Dispatched' ||
          order.fulfillmentStatus === 'Delivered' ||
          order.status === 'Dispatched' ||
          order.status === 'Delivered' ||
          order.carrierName ||
          order.trackingNumber) && (
            <div className="p-5 sm:p-6 rounded-2xl bg-blue-50 border border-blue-200 text-blue-950 space-y-4 shadow-sm animate-fadeIn">
              <div className="flex items-center justify-between pb-3 border-b border-blue-200/80 flex-wrap gap-2">
                <div className="flex items-center gap-2.5 font-bold text-sm text-blue-900">
                  <Truck className="w-5 h-5 text-blue-600 shrink-0" />
                  <span>Logistics & Airway Bill (AWB) Tracking Details</span>
                </div>
                <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${(order.fulfillmentStatus === 'Delivered' || selectedStatus === 'Delivered')
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : 'bg-blue-100 text-blue-800 border-blue-300'
                  }`}>
                  Status: {order.fulfillmentStatus || order.status || selectedStatus || 'Dispatched'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-blue-900 uppercase tracking-wider block">
                    Carrier / Logistics Partner ({`{carrierName}`})
                  </label>
                  <input
                    type="text"
                    value={carrierNameInput}
                    onChange={(e) => setCarrierNameInput(e.target.value)}
                    placeholder="TradeLogix Express / Blue Dart / Delhivery"
                    className="w-full px-4 py-2.5 rounded-xl border border-blue-300 bg-white text-slate-900 text-xs font-semibold focus:ring-2 focus:ring-blue-500 outline-none shadow-2xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-blue-900 uppercase tracking-wider block">
                    Airway Bill / Tracking AWB No ({`{trackingNumber}`})
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={trackingNumberInput}
                      onChange={(e) => setTrackingNumberInput(e.target.value)}
                      placeholder="AWB-98201948201"
                      className="w-full px-4 py-2.5 rounded-xl border border-blue-300 bg-white text-slate-900 text-xs font-mono font-bold focus:ring-2 focus:ring-blue-500 outline-none shadow-2xs"
                    />
                    <button
                      type="button"
                      onClick={handleSaveLogisticsTracking}
                      disabled={isUpdating || !trackingNumberInput}
                      className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-all hover:scale-[1.02] active:scale-[0.98] flex items-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{order.trackingNumber ? 'Update Tracking & Notify' : 'Save & Send Dispatch Tracking'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

        {/* ================= PAYMENT AUDIT & META BOX ================= */}
        <div className="bg-slate-50 rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="bg-slate-100/90 px-6 py-3.5 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
            <div className="font-bold text-slate-900 text-xs flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-brand-600" />
              <span>Payment Gateway & Audit Trail</span>
            </div>
            <span className="font-mono text-xs text-slate-600">
              Method: <strong className="text-slate-900">{order.paymentMethod}{parseFloat(order.paymentFee || 0) > 0 ? ` (+ ${getPaymentFeeLabel(order.paymentMethod)})` : ''}</strong>
              {(order.razorpayPaymentMethod || order.hdfcPaymentMethod) && (
                <> · Paid with: <strong className="text-slate-900">{order.razorpayPaymentMethod || order.hdfcPaymentMethod}</strong></>
              )}
              {order.hdfcTxnId && (
                <> · HDFC transaction: <strong className="text-slate-900">{order.hdfcTxnId}</strong></>
              )}
            </span>
          </div>

          <div className="p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              <div className="p-4 bg-white rounded-xl border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Payment Method</span>
                <div className="font-bold text-slate-900 text-xs mt-1">
                  {order.paymentMethod === 'Razorpay'
                    ? (order.razorpayPaymentId ? 'Razorpay Online Gateway (100% Paid)' : 'Razorpay Online Gateway (Awaiting Payment)')
                    : order.paymentMethod === 'HDFC'
                      ? 'HDFC SmartGateway (100% Paid)'
                    : order.paymentMethod === 'OfflineTransfer'
                      ? 'Offline Bank Transfer (NEFT/RTGS)'
                      : order.paymentMethod === 'PartialCOD'
                        ? 'Conditional Partial COD (10%+90%)'
                        : 'Cash On Delivery'}
                </div>
              </div>

              <div className="p-4 bg-white rounded-xl border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Payment Status</span>
                <div className="mt-1">{renderPaymentBadge()}</div>
              </div>

              <div className="p-4 bg-white rounded-xl border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Order Value</span>
                <div className="font-display font-black text-slate-900 text-base mt-1">
                  {formatPrice(grandTotal)}
                </div>
              </div>
            </div>

            {/* Bank UTR Transaction Reference Section — bank transfer (NEFT / RTGS / IMPS) orders only */}
            {order.paymentMethod === 'OfflineTransfer' && (
              <div className="p-5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3.5 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-amber-200/80">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-800 shrink-0">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-xs sm:text-sm flex items-center gap-2">
                        <span>Bank UTR Transaction Reference</span>
                        <span className="text-[10px] font-mono font-normal text-slate-500">(NEFT / RTGS / IMPS)</span>
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Record, update, or audit the official banking transaction reference / UTR number for this order.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {order.offlineUtrNumber ? (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-bold">
                        UTR RECORDED
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                        UTR PENDING
                      </span>
                    )}

                    {order.isOfflineVerified && (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        NEFT VERIFIED
                      </span>
                    )}
                  </div>
                </div>

                {/* UTR Input & Action Buttons */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-amber-900 block">
                    Bank UTR Reference Number
                  </label>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <div className="relative flex-1">
                      <input
                        type="text"
                        value={utrInput}
                        onChange={(e) => setUtrInput(e.target.value)}
                        placeholder="e.g. UTR-2026-982019482 or SBIN00012345678"
                        className="w-full px-4 py-2.5 rounded-xl border border-amber-300 bg-white text-slate-900 text-xs font-mono font-bold focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none shadow-2xs"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={handleSaveUtr}
                      disabled={isUpdating || !utrInput.trim()}
                      className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition-all inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <Save className="w-3.5 h-3.5 text-amber-400" />
                      <span>{order.offlineUtrNumber ? 'Update UTR' : 'Save UTR'}</span>
                    </button>

                    {order.paymentMethod === 'OfflineTransfer' && !order.isOfflineVerified && (
                      <button
                        type="button"
                        onClick={handleVerifyOffline}
                        disabled={isUpdating}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-md inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Verify NEFT Payment</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Partial COD 10%/90% Breakdown and Collection */}
            {order.paymentMethod === 'PartialCOD' && (
              <div className="p-5 rounded-2xl bg-white border border-indigo-200 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                    <span className="text-[10px] font-bold text-emerald-700 uppercase">10% Online Advance Deposit</span>
                    <div className="font-display font-bold text-emerald-900 text-base mt-0.5">
                      {formatPrice(grandTotal * 0.10)}
                    </div>
                    <span className="text-[10px] text-emerald-600 font-semibold">{order.razorpayPaymentId ? 'Paid via Razorpay Gateway' : order.hdfcTxnId ? 'Paid via HDFC SmartGateway' : 'Not yet paid'}</span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200">
                    <span className="text-[10px] font-bold text-indigo-700 uppercase">90% Remaining Due on Arrival</span>
                    <div className="font-display font-bold text-indigo-900 text-base mt-0.5">
                      {formatPrice(grandTotal * 0.90)}
                    </div>
                    <span className="text-[10px] text-indigo-600 font-semibold">Collect Cash upon Delivery</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 flex-wrap gap-2">
                  <div className="text-xs text-slate-600">
                    COD Balance Status:{' '}
                    <strong className={order.isPartialBalanceCollected ? 'text-emerald-700' : 'text-amber-700'}>
                      {order.isPartialBalanceCollected ? 'Collected & Cleared' : 'Pending Delivery Collection'}
                    </strong>
                  </div>
                  {!order.isPartialBalanceCollected && (
                    <button
                      onClick={handleCollectPartialBalance}
                      disabled={isUpdating}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all shadow-md inline-flex items-center gap-2"
                    >
                      <Check className="w-4 h-4" /> Mark 90% Balance Collected
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ================= OFFICIAL TAX INVOICE PDF (MANUAL UPLOAD) ================= */}
        <div className="bg-slate-50 rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="bg-slate-100/90 px-6 py-3.5 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
            <div className="font-bold text-slate-900 text-xs flex items-center gap-2">
              <FileText className="w-4 h-4 text-brand-600" />
              <span>Official Tax Invoice PDF (Manual Upload)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-full bg-slate-200 text-slate-700 border border-slate-300 text-[10px] font-bold">
                AUTO-GENERATE DISABLED
              </span>
              {order.invoicePdfUrl ? (
                <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-bold inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  INVOICE UPLOADED
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-amber-600" />
                  INVOICE PENDING UPLOAD
                </span>
              )}
            </div>
          </div>

          <div className="p-6 space-y-6">
            {/* Top Row: Invoice Number Input & Status overview */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-2">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Invoice / Tax Bill Reference Number
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={invoiceNumberInput}
                    onChange={(e) => setInvoiceNumberInput(e.target.value)}
                    placeholder={order.id || 'INV-2026-0001'}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-mono font-bold focus:ring-2 focus:ring-brand-500 outline-none shadow-2xs"
                  />
                  <button
                    type="button"
                    onClick={handleSaveInvoiceNumber}
                    disabled={isSavingInvoiceNumber || !invoiceNumberInput.trim()}
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all shadow-sm shrink-0 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isSavingInvoiceNumber ? (
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>Save No.</span>
                  </button>
                </div>
                <p className="text-[10px] text-slate-400">
                  Custom invoice or bill number issued from your accounting or ERP software.
                </p>
              </div>

              <div className="p-4 bg-white rounded-xl border border-slate-200 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Invoice Document Status
                  </span>
                  <div className="mt-1 flex items-center gap-2">
                    {order.invoicePdfUrl ? (
                      <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs">
                        <FileCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Official PDF document uploaded and available to buyer</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-amber-700 font-medium text-xs">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>No invoice PDF attached. Buyer sees "Invoice Pending Upload".</span>
                      </div>
                    )}
                  </div>
                </div>
                <p className="text-[10px] text-slate-400 mt-2">
                  Allowed file format: <strong>.pdf</strong> (max 25MB). Auto-generation is disabled.
                </p>
              </div>
            </div>

            {/* Single Invoice Enforcement Notice */}
            <div className="p-3.5 bg-blue-50/90 rounded-2xl border border-blue-200/80 flex items-start sm:items-center justify-between text-xs text-blue-950 gap-2 shadow-2xs">
              <div className="flex items-center gap-2.5">
                <Info className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="leading-relaxed">
                  <strong>Single Active Invoice Rule:</strong> Each order can have only one official invoice PDF. When you upload a replacement or delete it, the old invoice file is permanently and automatically deleted from the server.
                </span>
              </div>
            </div>

            {/* If Invoice Already Uploaded: Preview & Management Card */}
            {order.invoicePdfUrl && (
              <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-100 border border-emerald-300 flex items-center justify-center text-emerald-800 shrink-0">
                    <FileText className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-bold text-slate-900 text-sm">
                        Official Invoice Attached
                      </h4>
                      {order.invoiceNumber && (
                        <span className="px-2 py-0.5 rounded bg-emerald-200 text-emerald-900 font-mono font-bold text-[11px]">
                          #{order.invoiceNumber}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 font-mono break-all line-clamp-1">
                      {order.invoicePdfUrl}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto justify-end">
                  <button
                    type="button"
                    onClick={() => showInvoice()}
                    className="px-3.5 py-2 rounded-xl bg-white border border-emerald-300 text-emerald-900 hover:bg-emerald-100/50 text-xs font-bold transition-all inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-emerald-700" /> View PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => showInvoice(true)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all inline-flex items-center gap-1.5 shadow-sm shadow-emerald-500/20 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Download
                  </button>
                  <button
                    type="button"
                    onClick={() => invoiceFileInputRef.current?.click()}
                    disabled={isUploadingInvoice}
                    className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-bold transition-all inline-flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5 text-slate-600" /> Replace
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteInvoicePdf}
                    disabled={isUploadingInvoice}
                    className="px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 text-xs font-bold transition-all inline-flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-600" /> Delete
                  </button>
                </div>
              </div>
            )}

            {/* File Dropzone & Upload Picker */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingInvoice(true);
              }}
              onDragLeave={() => setIsDraggingInvoice(false)}
              onDrop={handleDropInvoiceFile}
              className={`border-2 border-dashed rounded-2xl p-6 sm:p-8 text-center transition-all ${isDraggingInvoice
                  ? 'border-brand-500 bg-brand-50/50 scale-[1.005]'
                  : 'border-slate-300 hover:border-slate-400 bg-white'
                }`}
            >
              <input
                type="file"
                ref={invoiceFileInputRef}
                onChange={handleSelectInvoiceFile}
                accept=".pdf,application/pdf"
                className="hidden"
              />

              <div className="max-w-md mx-auto space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-brand-50 border border-brand-200 flex items-center justify-center text-brand-600 mx-auto shadow-2xs">
                  <UploadCloud className="w-6 h-6" />
                </div>
                <div>
                  <h5 className="font-bold text-slate-900 text-xs sm:text-sm">
                    {order.invoicePdfUrl ? 'Upload Replacement Invoice PDF' : 'Upload Official Tax Invoice PDF'}
                  </h5>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Drag and drop your signed GST invoice PDF here, or click to browse.
                  </p>
                </div>

                {selectedInvoiceFile ? (
                  <div className="p-3 bg-brand-50/80 border border-brand-200 rounded-xl flex items-center justify-between text-left gap-3 animate-fadeIn">
                    <div className="flex items-center gap-2.5 overflow-hidden">
                      <FileText className="w-5 h-5 text-brand-600 shrink-0" />
                      <div className="overflow-hidden">
                        <div className="text-xs font-bold text-brand-950 truncate">
                          {selectedInvoiceFile.name}
                        </div>
                        <div className="text-[10px] text-brand-700">
                          {(selectedInvoiceFile.size / (1024 * 1024)).toFixed(2)} MB • Ready to upload
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSelectedInvoiceFile(null)}
                        disabled={isUploadingInvoice}
                        className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        title="Clear selected file"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleUploadInvoicePdf}
                        disabled={isUploadingInvoice}
                        className="px-4 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold transition-all shadow-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {isUploadingInvoice ? (
                          <>
                            <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            <span>Uploading...</span>
                          </>
                        ) : (
                          <>
                            <Upload className="w-3.5 h-3.5" />
                            <span>Confirm & Upload</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <button
                      type="button"
                      onClick={() => invoiceFileInputRef.current?.click()}
                      disabled={isUploadingInvoice}
                      className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition-all hover:scale-[1.02] active:scale-[0.98] inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5 text-brand-400" />
                      <span>Browse PDF File</span>
                    </button>
                    <p className="text-[10px] text-slate-400 mt-2">
                      Accepted file: Adobe PDF (.pdf) • Maximum file size: 25 Megabytes
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ================= CUSTOMER & ADDRESSES (3 COLS) ================= */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Customer Profile Box */}
          <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200 space-y-3 flex flex-col justify-between">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2 pb-2 border-b border-slate-200/60">
                <User className="w-4 h-4 text-brand-600" /> Customer Account Details
              </h3>
              <div className="space-y-1.5 text-xs text-slate-700 pt-3">
                <div className="font-bold text-slate-900 text-sm">{order.customerName}</div>
                <div>Email: <strong className="text-slate-900">{order.customerEmail || 'N/A'}</strong></div>
                <div>Phone: <strong className="text-slate-900">{order.customerMobile || 'N/A'}</strong></div>
                {order.companyName && <div>Company: <strong className="text-slate-900">{order.companyName}</strong></div>}
                <div>GST: <strong className={`text-slate-900 ${order.gstin ? 'font-mono' : ''}`}>{order.gstin || 'N/A'}</strong></div>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between text-xs">
              <span className="text-slate-400">Category:</span>
              <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                {order.customerCategory || 'Retailer'}
              </span>
            </div>
          </div>

          {/* Shipping Consignee Address Box */}
          <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200 space-y-3 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-2 border-b border-slate-200/60">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <Truck className="w-4 h-4 text-brand-600" /> Consignee Shipping Address
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 text-[10px] font-bold">
                  Dispatch Dock
                </span>
              </div>
              {order.shippingAddress ? (
                <div className="space-y-1 text-xs text-slate-700 leading-relaxed pt-3">
                  <div className="font-bold text-slate-900 text-sm">{order.shippingAddress.name}</div>
                  <div>{order.shippingAddress.addressLine1}</div>
                  {order.shippingAddress.addressLine2 && <div>{order.shippingAddress.addressLine2}</div>}
                  <div>{order.shippingAddress.city}, {order.shippingAddress.state} - <strong>{order.shippingAddress.pincode}</strong></div>
                  <div className="pt-1 text-[11px] text-slate-500">Contact: {formatIndianPhone(order.shippingAddress.phone)} • {order.shippingAddress.email}</div>
                </div>
              ) : (
                <div className="text-xs text-slate-400 italic pt-3">No separate shipping address recorded.</div>
              )}
            </div>
          </div>

          {/* Billing / Tax Invoicing Address Box */}
          {(() => {
            const billing = order.billingAddress || (order.isBillingSameAsShipping ? order.shippingAddress : null);
            const isSame = order.isBillingSameAsShipping || !order.billingAddress;

            return (
              <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200 space-y-3 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200/60">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-brand-600" /> Billing & Invoicing Address
                    </h3>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${isSame ? 'bg-slate-200 text-slate-700' : 'bg-indigo-100 text-indigo-800'
                      }`}>
                      {isSame ? 'Same as Shipping' : 'Separate Entity'}
                    </span>
                  </div>
                  {billing ? (
                    <div className="space-y-1 text-xs text-slate-700 leading-relaxed pt-3">
                      <div className="font-bold text-slate-900 text-sm">{billing.name}</div>
                      <div>{billing.addressLine1}</div>
                      {billing.addressLine2 && <div>{billing.addressLine2}</div>}
                      <div>{billing.city}, {billing.state} - <strong>{billing.pincode}</strong></div>
                      <div className="pt-1 text-[11px] text-slate-500">
                        Contact: {formatIndianPhone(billing.phone || order.shippingAddress?.phone)} • {billing.email || order.shippingAddress?.email}
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400 italic pt-3">
                      Billing address matches shipping consignee.
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>

        {/* ================= ITEMIZED LINE ITEMS TABLE ================= */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
            <PackageCheck className="w-4 h-4 text-brand-600" /> Itemized Line Items ({lineItems.length} Products)
          </h3>
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="p-3.5 pl-5">Product Details</th>
                  <th className="p-3.5">SKU</th>
                  <th className="p-3.5 text-center">Qty</th>
                  <th className="p-3.5 text-right">Unit Price</th>
                  <th className="p-3.5 pr-5 text-right">Total Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {lineItems.map((item, idx) => {
                  const unitPrice = parseFloat(item.price || item.unitPrice || 0);
                  const qty = parseInt(item.qty || item.quantity || 1, 10);
                  const total = unitPrice * qty;
                  return (
                    <tr key={idx} className="hover:bg-slate-50/50">
                      <td className="p-3.5 pl-5 font-bold text-slate-900">{item.name}</td>
                      <td className="p-3.5 font-mono text-slate-500 text-[11px]">{item.sku || 'SKU-ITEM'}</td>
                      <td className="p-3.5 text-center font-bold text-slate-800">{qty}</td>
                      <td className="p-3.5 text-right font-medium text-slate-600">{formatPrice(unitPrice)}</td>
                      <td className="p-3.5 pr-5 text-right font-bold text-slate-900">{formatPrice(total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* ================= FINANCIAL TOTALS BREAKDOWN ================= */}
        <div className="flex justify-end pt-4">
          <div className="w-full sm:w-80 bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-2.5 text-xs">
            <div className="flex items-center justify-between text-slate-600">
              <span>Subtotal (Incl. Taxes)</span>
              <span className="font-semibold text-slate-900">{formatPrice(subtotal)}</span>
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
            <div className="flex items-center justify-between text-slate-600">
              <span>Shipping & Handling</span>
              <span className="font-bold text-emerald-600">FREE DELIVERY</span>
            </div>
            <div className="pt-2.5 border-t border-slate-200 flex items-center justify-between">
              <span className="font-bold text-slate-900 text-sm">Grand Total</span>
              <span className="font-display font-black text-brand-600 text-lg">
                {formatPrice(grandTotal)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
