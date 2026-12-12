import React, { useState } from 'react';
import { toast } from 'sonner';
import { Save, RefreshCw, X } from 'lucide-react';
import PhoneInputField from './PhoneInputField.jsx';
import { updateCustomerDetailsApi, saveCustomerAddressAdminApi } from '../../store/authStore.js';
import { INDIAN_STATES } from '../../services/pincodeService.js';
import { isValidIndianMobile } from '../../utils/phone.js';

const inputCls =
  'w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:ring-2 focus:ring-brand-500 outline-none text-xs font-medium';
const phoneInputCls = 'h-10 text-xs font-medium bg-slate-50';

function Field({ label, children, className = '' }) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <label className="text-slate-700 font-bold text-xs">{label}</label>
      {children}
    </div>
  );
}

function StateSelect({ value, onChange }) {
  const options = value && !INDIAN_STATES.includes(value) ? [value, ...INDIAN_STATES] : INDIAN_STATES;
  return (
    <select value={value || ''} onChange={(e) => onChange(e.target.value)} className={`${inputCls} cursor-pointer`}>
      <option value="">-- Select State --</option>
      {options.map((s) => (
        <option key={s} value={s}>{s}</option>
      ))}
    </select>
  );
}

const pickDetails = (c) => ({
  firmName: c.firmName || '',
  ownerName: c.ownerName || '',
  email: c.email || '',
  mobileNumber: c.mobileNumber || '',
  buyerType: c.buyerType || 'NON_GST',
  gstin: c.gstin || '',
  businessConstitution: c.businessConstitution && c.businessConstitution !== 'N/A' ? c.businessConstitution : '',
  address: c.address || '',
  city: c.city || '',
  state: c.state || '',
  pincode: c.pincode || '',
});

/** Admin form for every business, contact and registered-address field of a customer */
export function CustomerDetailsForm({ customer, onSaved }) {
  const [form, setForm] = useState(() => pickDetails(customer));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const onInput = (key) => (e) => set(key)(e.target.value);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!isValidIndianMobile(form.mobileNumber)) return setError('Enter a valid 10-digit login mobile number.');
    if (form.buyerType === 'GST' && !/^[0-9]{2}[A-Z0-9]{13}$/.test(form.gstin.trim().toUpperCase())) {
      return setError('Enter a valid 15-character GSTIN for a GST buyer.');
    }
    if (form.pincode && !/^\d{6}$/.test(form.pincode)) return setError('Pincode must be 6 digits.');

    setSaving(true);
    try {
      const updated = await updateCustomerDetailsApi(customer.id, {
        ...form,
        gstin: form.buyerType === 'GST' ? form.gstin.trim().toUpperCase() : '',
      });
      toast.success('Customer details saved');
      onSaved?.(updated);
      setForm(pickDetails(updated));
    } catch (err) {
      setError(err.message || 'Failed to save customer details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-5 text-xs">
      <div className="pb-4 border-b border-slate-100">
        <h3 className="font-display font-bold text-base text-slate-900">Business & Contact Details</h3>
        <p className="text-slate-500 text-[11px] mt-0.5">
          Edit the customer's profile. Login mobile and email also update the customer's sign-in account.
        </p>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">{error}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Firm / Legal Name">
          <input value={form.firmName} onChange={onInput('firmName')} className={inputCls} />
        </Field>
        <Field label="Authorized Owner">
          <input value={form.ownerName} onChange={onInput('ownerName')} className={inputCls} />
        </Field>
        <Field label="Login Mobile Number">
          <PhoneInputField value={form.mobileNumber} onChange={set('mobileNumber')} inputClass={phoneInputCls} />
        </Field>
        <Field label="Billing Email">
          <input type="email" value={form.email} onChange={onInput('email')} className={inputCls} />
        </Field>

        <Field label="Buyer Type">
          <select value={form.buyerType} onChange={onInput('buyerType')} className={`${inputCls} cursor-pointer`}>
            <option value="GST">GST Registered</option>
            <option value="NON_GST">Non-GST</option>
          </select>
        </Field>
        <Field label="GSTIN">
          <input
            value={form.buyerType === 'GST' ? form.gstin : ''}
            onChange={(e) => set('gstin')(e.target.value.toUpperCase())}
            disabled={form.buyerType !== 'GST'}
            maxLength={15}
            placeholder={form.buyerType === 'GST' ? '15-character GSTIN' : 'Not applicable for Non-GST'}
            className={`${inputCls} font-mono disabled:opacity-60`}
          />
        </Field>
        <Field label="Business Constitution">
          <input value={form.businessConstitution} onChange={onInput('businessConstitution')} placeholder="e.g. Proprietorship" className={inputCls} />
        </Field>
        <Field label="Registered Business Address" className="sm:col-span-2">
          <textarea value={form.address} onChange={onInput('address')} rows={2} className={inputCls} />
        </Field>
        <Field label="City">
          <input value={form.city} onChange={onInput('city')} className={inputCls} />
        </Field>
        <Field label="State">
          <StateSelect value={form.state} onChange={set('state')} />
        </Field>
        <Field label="Pincode">
          <input
            inputMode="numeric"
            value={form.pincode}
            onChange={(e) => set('pincode')(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className={`${inputCls} font-mono`}
          />
        </Field>
      </div>

      <div className="flex justify-end pt-4 border-t border-slate-100">
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl font-bold shadow transition-all flex items-center gap-2 disabled:opacity-50"
        >
          {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          {saving ? 'Saving…' : 'Save Details'}
        </button>
      </div>
    </form>
  );
}

/** Admin add/edit form for one address-book entry (Shipping or Billing) */
export function CustomerAddressForm({ customerId, address, type, defaults = {}, onSaved, onCancel }) {
  const [form, setForm] = useState(() => ({
    name: address?.name || defaults.name || '',
    phone: address?.phone || defaults.phone || '',
    email: address?.email || defaults.email || '',
    addressLine1: address?.addressLine1 || '',
    addressLine2: address?.addressLine2 || '',
    city: address?.city || '',
    state: address?.state || '',
    pincode: address?.pincode || '',
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const onInput = (key) => (e) => set(key)(e.target.value);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!form.name.trim() || !form.addressLine1.trim() || !form.city.trim() || !form.state) {
      return setError('Name, address line 1, city and state are required.');
    }
    if (!isValidIndianMobile(form.phone)) return setError('Enter a valid 10-digit mobile number.');
    if (!/^\d{6}$/.test(form.pincode)) return setError('Pincode must be 6 digits.');

    setSaving(true);
    try {
      const saved = await saveCustomerAddressAdminApi(
        customerId,
        { ...form, type, title: address?.title || (type === 'Billing' ? 'Official Invoicing Address' : 'Primary Dispatch Warehouse / Dock'), isDefault: type === 'Shipping' },
        address?.id,
      );
      toast.success(`${type} address saved`);
      onSaved?.(saved);
    } catch (err) {
      setError(err.message || 'Failed to save address.');
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 text-xs">
      {error && <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">{error}</div>}
      <Field label="Contact / Company Name">
        <input value={form.name} onChange={onInput('name')} className={inputCls} />
      </Field>
      <Field label="Phone">
        <PhoneInputField value={form.phone} onChange={set('phone')} inputClass={phoneInputCls} />
      </Field>
      <Field label="Email">
        <input type="email" value={form.email} onChange={onInput('email')} className={inputCls} />
      </Field>
      <Field label="Address Line 1">
        <input value={form.addressLine1} onChange={onInput('addressLine1')} className={inputCls} />
      </Field>
      <Field label="Address Line 2">
        <input value={form.addressLine2} onChange={onInput('addressLine2')} className={inputCls} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="City">
          <input value={form.city} onChange={onInput('city')} className={inputCls} />
        </Field>
        <Field label="Pincode">
          <input
            inputMode="numeric"
            value={form.pincode}
            onChange={(e) => set('pincode')(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className={`${inputCls} font-mono`}
          />
        </Field>
      </div>
      <Field label="State">
        <StateSelect value={form.state} onChange={set('state')} />
      </Field>
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={onCancel} className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold flex items-center gap-1.5">
          <X className="w-3.5 h-3.5" /> Cancel
        </button>
        <button type="submit" disabled={saving} className="px-3.5 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-xl font-bold flex items-center gap-1.5 disabled:opacity-50">
          {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          {saving ? 'Saving…' : 'Save Address'}
        </button>
      </div>
    </form>
  );
}
