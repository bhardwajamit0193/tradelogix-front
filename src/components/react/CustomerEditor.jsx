import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { getCustomerByIdApi, updateCustomerStatusApi, userStore } from '../../store/authStore.js';
import {
  ArrowLeft,
  Save,
  Building2,
  User2,
  Mail,
  Phone,
  Calendar,
  ShieldCheck,
  MapPin,
  AlertCircle,
  RefreshCw,
  Truck,
  Building,
  CheckCircle2,
  Clock,
  Warehouse,
  Pencil,
} from 'lucide-react';
import { getWarehouses } from '../../utils/mockDb.js';
import { formatIndianPhone } from '../../utils/phone.js';
import { CustomerDetailsForm, CustomerAddressForm } from './AdminCustomerForms.jsx';

const API_URL = import.meta.env.PUBLIC_API_URL || 'http://localhost:6543';

export default function CustomerEditor({ customerId }) {
  const [customer, setCustomer] = useState(null);
  const [warehousesList, setWarehousesList] = useState(() => getWarehouses());
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState(null);

  // Form States
  const [status, setStatus] = useState('Pending Approval');
  const [priceGroup, setPriceGroup] = useState('Default');
  const [warehouse, setWarehouse] = useState('');
  const [codAllowed, setCodAllowed] = useState(false);
  const [partialCodAllowed, setPartialCodAllowed] = useState(true);
  // Shown to the customer on their "Account Rejected" screen and in the rejection email
  const [rejectionReason, setRejectionReason] = useState('');
  // Which address-book entry is open for editing: null | 'Shipping' | 'Billing'
  const [editingAddress, setEditingAddress] = useState(null);

  const token = userStore.get()?.accessToken || '';

  // Fetch warehouses list dynamically
  useEffect(() => {
    const fetchWarehouses = async () => {
      try {
        const res = await fetch(`${API_URL}/api/logix-portal/warehouses`);
        if (res.ok) {
          const json = await res.json();
          const list = json.data || json;
          if (Array.isArray(list) && list.length > 0) {
            setWarehousesList(list);
            return;
          }
        }
      } catch (e) {}
      setWarehousesList(getWarehouses());
    };
    fetchWarehouses();
  }, []);

  useEffect(() => {
    if (!token) {
      setError('Admin session not found. Please login again.');
      setIsLoading(false);
      return;
    }

    const fetchCustomer = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const data = await getCustomerByIdApi(token, customerId);
        setCustomer(data);
        setStatus(data.status || 'Pending Approval');
        setPriceGroup(data.priceGroup || 'Default');
        setWarehouse(data.assignedWarehouse || '');
        setCodAllowed(data.isCodAllowed === true);
        setPartialCodAllowed(data.isPartialCodAllowed !== false);
        setRejectionReason(data.rejectionReason || '');
      } catch (err) {
        setError(err.message || 'Failed to fetch customer profile.');
      } finally {
        setIsLoading(false);
      }
    };

    fetchCustomer();
  }, [customerId, token]);

  const handleSaveWithStatus = async (statusValue) => {
    if (!token) return;
    // The customer can only fix what they're told about
    if (statusValue === 'Rejected' && !rejectionReason.trim()) {
      const msg = 'Enter a rejection reason. The customer sees it and can correct their details.';
      setStatus('Rejected');
      setError(msg);
      toast.error(msg);
      return;
    }
    setIsSaving(true);
    setError(null);

    try {
      const payload = {
        status: statusValue,
        priceGroup,
        assignedWarehouse: warehouse,
        isCodAllowed: codAllowed,
        isPartialCodAllowed: partialCodAllowed,
        ...(statusValue === 'Rejected' ? { rejectionReason: rejectionReason.trim() } : {}),
      };

      await updateCustomerStatusApi(token, customerId, payload);
      toast.success('Customer changes saved successfully');
      window.location.href = '/logix-portal/users';
    } catch (err) {
      const msg = err.message || 'Failed to save customer changes.';
      toast.error(msg);
      setError(msg);
      setIsSaving(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    handleSaveWithStatus(status);
  };

  if (isLoading) {
    return (
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-sm max-w-xl mx-auto space-y-6 animate-pulse">
        <div className="flex items-center gap-4 pb-4 border-b border-slate-100">
          <div className="w-14 h-14 rounded-2xl bg-slate-200 shrink-0" />
          <div className="space-y-2 flex-1">
            <div className="h-5 w-40 bg-slate-200 rounded" />
            <div className="h-3.5 w-28 bg-slate-100 rounded" />
          </div>
        </div>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="h-3 w-20 bg-slate-200 rounded" />
            <div className="h-10 w-full bg-slate-100 rounded-xl" />
          </div>
          <div className="space-y-1.5">
            <div className="h-3 w-20 bg-slate-200 rounded" />
            <div className="h-10 w-full bg-slate-100 rounded-xl" />
          </div>
          <div className="space-y-1.5">
            <div className="h-3 w-24 bg-slate-200 rounded" />
            <div className="h-20 w-full bg-slate-100 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (error && !customer) {
    return (
      <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center space-y-6 shadow-sm max-w-xl mx-auto text-xs">
        <div className="w-12 h-12 bg-rose-50 border border-rose-200 text-rose-600 rounded-full flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h3 className="font-bold text-slate-800 text-sm">Failed to Load Profile</h3>
          <p className="text-slate-500">{error}</p>
        </div>
        <a
          href="/logix-portal/users"
          className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Return to Customer List
        </a>
      </div>
    );
  }

  // Extract addresses
  const addresses = customer.addresses || [];
  const shippingAddr = addresses.find((a) => (a.type || '').toLowerCase() === 'shipping') || addresses.find((a) => (a.type || '').toLowerCase() !== 'billing');
  const billingAddr = addresses.find((a) => (a.type || '').toLowerCase() === 'billing');

  return (
    <div className="max-w-6xl mx-auto space-y-6 text-xs animate-fadeIn">
      {/* Top Header Navigation Bar */}
      <div className="flex items-center justify-between">
        <a
          href="/logix-portal/users"
          className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold rounded-xl shadow-sm transition-all text-xs"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Customer Directory
        </a>
        <div className="text-slate-500 font-medium">
          Customer ID: <span className="font-mono text-slate-900 font-bold">{customerId}</span>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-center gap-3 shadow-sm font-semibold text-xs">
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Grid: Admin Form (Left) & Customer Overview / Addresses (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column: Admin Classification & Approval Form */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 flex-wrap gap-2">
              <div>
                <h3 className="font-display font-bold text-base text-slate-900">Administrative Configuration</h3>
                <p className="text-slate-500 text-[11px] mt-0.5">Assign classification tiers, pricing groups, and approval status.</p>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-bold border ${
                status === 'Approved'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : status === 'Pending Approval'
                  ? 'bg-amber-50 text-amber-700 border-amber-200 animate-pulse'
                  : status === 'Rejected'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : status === 'Suspended'
                  ? 'bg-orange-50 text-orange-700 border-orange-200'
                  : 'bg-red-50 text-red-700 border-red-200'
              }`}>
                {status || customer.status || 'Pending Approval'}
              </span>
              {customer.resubmissionCount > 0 && (
                <p className="w-full text-[11px] font-semibold text-amber-700">
                  Resubmitted after rejection: {customer.resubmissionCount} of {customer.maxResubmissions || 3} times
                </p>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <label className="text-slate-700 font-bold">Account Status</label>
                    <span className="text-[10px] text-slate-400 font-normal">
                      Status updates automatically trigger customer email notification
                    </span>
                  </div>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:ring-2 focus:ring-brand-500 outline-none text-xs font-medium cursor-pointer"
                  >
                    <option value="Pending Approval">Pending Approval</option>
                    <option value="Approved">Approved</option>
                    <option value="Rejected">Rejected</option>
                    <option value="Suspended">Suspended</option>
                    <option value="Blocked">Blocked</option>
                  </select>
                </div>

                {(status === 'Rejected' || customer.status === 'Pending Approval') && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <div className="flex items-center justify-between">
                      <label htmlFor="rejectionReason" className="text-slate-700 font-bold">
                        Rejection reason {status === 'Rejected' && <span className="text-rose-600">*</span>}
                      </label>
                      <span className="text-[10px] text-slate-400 font-normal">{rejectionReason.length}/500</span>
                    </div>
                    <textarea
                      id="rejectionReason"
                      rows={3}
                      maxLength={500}
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="e.g. The GSTIN doesn't match the business name. Please enter the GSTIN registered to your firm."
                      className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:ring-2 focus:ring-brand-500 outline-none text-xs"
                    />
                    <p className="text-[10px] text-slate-400">
                      Needed only when rejecting. The customer sees it at sign-in and in the rejection email, and can correct their details.
                    </p>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-slate-700 font-bold">Price Group</label>
                  <select
                    value={priceGroup}
                    onChange={(e) => setPriceGroup(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:ring-2 focus:ring-brand-500 outline-none text-xs font-medium"
                  >
                    <option value="Default">Default</option>
                    <option value="Dealer">Dealer Group</option>
                    <option value="Distributor">Distributor Group</option>
                    <option value="Special">Special Group</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-700 font-bold">Assigned Fulfillment Warehouse</label>
                  <select
                    value={warehouse}
                    onChange={(e) => setWarehouse(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:ring-2 focus:ring-brand-500 outline-none text-xs font-medium cursor-pointer"
                  >
                    <option value="">-- Select Fulfillment Warehouse --</option>
                    {warehousesList.map((wh) => (
                      <option key={wh.id || wh.code} value={wh.name}>
                        {wh.name} ({wh.code}) - {wh.city}, {wh.state}
                      </option>
                    ))}
                  </select>
                </div>

                {/* COD Assign: per-customer Cash on Delivery permission */}
                <label className="sm:col-span-2 flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white cursor-pointer transition-colors">
                  <input
                    type="checkbox"
                    checked={codAllowed}
                    onChange={(e) => setCodAllowed(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 accent-brand-600 cursor-pointer shrink-0"
                  />
                  <span className="space-y-0.5">
                    <span className="flex items-center gap-1.5 text-slate-800 font-bold text-xs">
                      <Truck className="w-3.5 h-3.5 text-brand-600" />
                      COD Assign — Allow Cash on Delivery
                    </span>
                    <span className="block text-[11px] text-slate-500 leading-relaxed">
                      When enabled, this customer can choose Cash on Delivery at checkout (subject to the store-wide COD setting and order limit).
                    </span>
                  </span>
                </label>

                {/* Partial COD: 10% paid online as a deposit, 90% collected on delivery */}
                <label className="sm:col-span-2 flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white cursor-pointer transition-colors">
                  <input
                    type="checkbox"
                    checked={partialCodAllowed}
                    onChange={(e) => setPartialCodAllowed(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 accent-brand-600 cursor-pointer shrink-0"
                  />
                  <span className="space-y-0.5">
                    <span className="flex items-center gap-1.5 text-slate-800 font-bold text-xs">
                      <ShieldCheck className="w-3.5 h-3.5 text-brand-600" />
                      Partial COD — 10% Online + 90% COD
                    </span>
                    <span className="block text-[11px] text-slate-500 leading-relaxed">
                      When enabled, this customer can pay a 10% advance online and the remaining 90% in cash on delivery (subject to the store-wide Partial COD setting).
                    </span>
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100 flex-wrap">
                <a
                  href="/logix-portal/users"
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors text-center text-xs"
                >
                  Cancel
                </a>
                {customer.status === 'Pending Approval' && (
                  <>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleSaveWithStatus('Rejected')}
                      className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-bold shadow transition-all flex items-center gap-1.5 disabled:opacity-50 text-xs"
                    >
                      {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : 'Reject Application'}
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleSaveWithStatus('Approved')}
                      className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold shadow transition-all flex items-center gap-1.5 disabled:opacity-50 text-xs"
                    >
                      {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : 'Approve Application'}
                    </button>
                  </>
                )}
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl font-bold shadow transition-all flex items-center gap-2 disabled:opacity-50 text-xs"
                >
                  {isSaving ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Saving...
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" /> Save Changes
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* ================= EDITABLE BUSINESS & CONTACT DETAILS ================= */}
          <CustomerDetailsForm
            key={customer.updatedAt || customer.id}
            customer={customer}
            onSaved={(updated) => setCustomer((prev) => ({ ...prev, ...updated }))}
          />

          {/* ================= CUSTOMER FULL ADDRESS DETAILS ================= */}
          <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="space-y-0.5">
                <h3 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-brand-600" /> Customer Address Book & Dispatch Locations
                </h3>
                <p className="text-slate-500 text-[11px]">
                  Registered delivery docks and tax invoicing addresses configured for this customer.
                </p>
              </div>
              <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
                {addresses.length} address record(s)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* 1. Primary Shipping Address */}
              <div className="p-5 rounded-2xl bg-slate-50/80 border border-slate-200/90 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5 text-xs">
                    <Truck className="w-4 h-4 text-brand-600" />
                    Primary Shipping Address
                  </div>
                  {editingAddress === 'Shipping' ? (
                    <span className="px-2 py-0.5 bg-brand-50 text-brand-700 text-[10px] font-bold rounded-full border border-brand-200">
                      Dispatch Dock
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingAddress('Shipping')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-bold"
                    >
                      <Pencil className="w-3 h-3" /> {shippingAddr ? 'Edit' : 'Add'}
                    </button>
                  )}
                </div>

                {editingAddress === 'Shipping' ? (
                  <CustomerAddressForm
                    customerId={customer.id}
                    address={shippingAddr}
                    type="Shipping"
                    defaults={{ name: customer.firmName || customer.ownerName, phone: customer.mobileNumber, email: customer.email }}
                    onCancel={() => setEditingAddress(null)}
                    onSaved={(saved) => {
                      setCustomer((prev) => ({
                        ...prev,
                        addresses: [...(prev.addresses || []).filter((a) => a.id !== saved.id), saved],
                      }));
                      setEditingAddress(null);
                    }}
                  />
                ) : shippingAddr ? (
                  <div className="space-y-1.5 text-slate-700 leading-relaxed text-xs">
                    <div className="font-bold text-slate-900">{shippingAddr.name || customer.firmName || customer.ownerName}</div>
                    <div className="flex items-center gap-2 text-slate-600">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{formatIndianPhone(shippingAddr.phone || customer.mobileNumber)}</span>
                    </div>
                    {shippingAddr.email && (
                      <div className="flex items-center gap-2 text-slate-600">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{shippingAddr.email}</span>
                      </div>
                    )}
                    <div className="text-slate-800 pt-1">
                      {shippingAddr.addressLine1}
                      {shippingAddr.addressLine2 && <div>{shippingAddr.addressLine2}</div>}
                    </div>
                    <div className="font-semibold text-slate-900">
                      {shippingAddr.city}, {shippingAddr.state} - <span className="font-mono">{shippingAddr.pincode}</span>
                    </div>
                  </div>
                ) : customer.address ? (
                  <div className="space-y-1.5 text-slate-700 leading-relaxed text-xs">
                    <div className="font-bold text-slate-900">{customer.firmName || customer.ownerName}</div>
                    <div className="text-slate-800">{customer.address}</div>
                    <div className="font-semibold text-slate-900">
                      {customer.city}, {customer.state} - <span className="font-mono">{customer.pincode}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 italic pt-1">From initial registration profile</div>
                  </div>
                ) : (
                  <p className="text-slate-400 italic text-xs py-4 text-center">No shipping address configured yet</p>
                )}
              </div>

              {/* 2. Billing / Invoicing Address */}
              <div className="p-5 rounded-2xl bg-slate-50/80 border border-slate-200/90 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5 text-xs">
                    <Building className="w-4 h-4 text-indigo-600" />
                    Billing & Tax Invoicing Address
                  </div>
                  {editingAddress === 'Billing' ? (
                    <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 text-[10px] font-bold rounded-full border border-indigo-200">
                      Tax Invoicing
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingAddress('Billing')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-bold"
                    >
                      <Pencil className="w-3 h-3" /> {billingAddr ? 'Edit' : 'Add'}
                    </button>
                  )}
                </div>

                {editingAddress === 'Billing' ? (
                  <CustomerAddressForm
                    customerId={customer.id}
                    address={billingAddr}
                    type="Billing"
                    defaults={{ name: customer.firmName || customer.ownerName, phone: customer.mobileNumber, email: customer.email }}
                    onCancel={() => setEditingAddress(null)}
                    onSaved={(saved) => {
                      setCustomer((prev) => ({
                        ...prev,
                        addresses: [...(prev.addresses || []).filter((a) => a.id !== saved.id), saved],
                      }));
                      setEditingAddress(null);
                    }}
                  />
                ) : billingAddr ? (
                  <div className="space-y-1.5 text-slate-700 leading-relaxed text-xs">
                    <div className="font-bold text-slate-900">{billingAddr.name || customer.firmName}</div>
                    <div className="flex items-center gap-2 text-slate-600">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{formatIndianPhone(billingAddr.phone || customer.mobileNumber)}</span>
                    </div>
                    {billingAddr.email && (
                      <div className="flex items-center gap-2 text-slate-600">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{billingAddr.email}</span>
                      </div>
                    )}
                    <div className="text-slate-800 pt-1">
                      {billingAddr.addressLine1}
                      {billingAddr.addressLine2 && <div>{billingAddr.addressLine2}</div>}
                    </div>
                    <div className="font-semibold text-slate-900">
                      {billingAddr.city}, {billingAddr.state} - <span className="font-mono">{billingAddr.pincode}</span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 text-slate-600 text-xs">
                    <p className="text-slate-700 font-medium">Same as Primary Shipping & Registered Address</p>
                    <div className="p-3 bg-white rounded-xl border border-slate-200 text-[11px] text-slate-500">
                      Invoices are issued to <strong className="text-slate-800">{customer.firmName || customer.ownerName || 'Customer'}</strong> at registered address {customer.city ? `(${customer.city}, ${customer.state})` : ''}.
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Customer Details & Tax Identity Overview */}
        <div className="space-y-6">
          {/* Identity Card */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
            <div>
              <h3 className="font-display font-bold text-sm text-slate-900">B2B Business Profile</h3>
              <p className="text-slate-400 text-[10px]">Verified credentials & contact points.</p>
            </div>

            <div className="space-y-3.5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-brand-50 border border-brand-100 text-brand-600 flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Firm / Legal Name</div>
                  <div className="font-bold text-slate-900 text-xs truncate" title={customer.firmName}>{customer.firmName || 'N/A'}</div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center shrink-0">
                  <User2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Authorized Owner</div>
                  <div className="font-bold text-slate-800 text-xs truncate">{customer.ownerName || 'N/A'}</div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Billing Email</div>
                  <div className="font-bold text-slate-800 text-xs truncate" title={customer.email}>{customer.email || 'N/A'}</div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center shrink-0">
                  <Phone className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Login Mobile Number</div>
                  <div className="font-mono font-bold text-slate-900 text-xs">{formatIndianPhone(customer.mobileNumber) || 'N/A'}</div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Registered Since</div>
                  <div className="font-bold text-slate-800 text-xs">
                    {customer.createdAt ? new Date(customer.createdAt).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric'
                    }) : 'Recent'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Legal / GST Verification Box */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" /> Tax & Legal Identification
            </h4>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Buyer Type:</span>
                <span className="font-bold text-slate-800">{customer.buyerType === 'GST' ? 'GST Registered' : 'Non-GST'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">GSTIN:</span>
                <span className="font-mono font-bold text-slate-900">{customer.gstin || 'Non-GST Registered'}</span>
              </div>
              {customer.pan && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">PAN Number:</span>
                  <span className="font-mono font-bold text-slate-900">{customer.pan}</span>
                </div>
              )}
              {customer.businessConstitution && customer.businessConstitution !== 'N/A' && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Constitution:</span>
                  <span className="font-bold text-slate-700">{customer.businessConstitution}</span>
                </div>
              )}
              <div className="flex items-center justify-between pt-1 border-t border-slate-200">
                <span className="text-slate-500 font-medium">GST Status:</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  customer.gstVerificationStatus === 'Verified'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-slate-100 text-slate-600'
                }`}>
                  {customer.gstVerificationStatus || 'Not Verified'}
                </span>
              </div>
            </div>

            {customer.address && (
              <div className="space-y-1 bg-slate-50 p-3.5 border border-slate-200 rounded-xl">
                <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-500" /> Registered Business Premises
                </div>
                <p className="text-slate-800 leading-relaxed mt-0.5 font-medium">{customer.address}</p>
                <p className="text-slate-600 font-bold mt-0.5">{customer.city}, {customer.state} - {customer.pincode}</p>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
