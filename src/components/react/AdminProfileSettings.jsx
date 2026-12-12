import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useStore } from '@nanostores/react';
import { userStore, changeAdminPasswordApi } from '../../store/authStore.js';
import { Mail, ShieldCheck, KeyRound, Eye, EyeOff, RefreshCw, Lock } from 'lucide-react';

const MIN_LENGTH = 8;

function PasswordField({ label, value, onChange, show, onToggle, autoComplete, hint }) {
  return (
    <div className="space-y-1.5">
      <label className="text-slate-700 font-bold text-xs">{label}</label>
      <div className="relative">
        <input
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          required
          className="w-full p-2.5 pr-10 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:ring-2 focus:ring-brand-500 outline-none text-xs font-medium"
        />
        <button
          type="button"
          onClick={onToggle}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
          aria-label={show ? 'Hide password' : 'Show password'}
        >
          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      {hint && <p className="text-[11px] text-slate-500">{hint}</p>}
    </div>
  );
}

export default function AdminProfileSettings() {
  const user = useStore(userStore);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [show, setShow] = useState({ current: false, next: false, confirm: false });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const toggle = (key) => setShow((s) => ({ ...s, [key]: !s[key] }));
  const tooShort = newPassword.length > 0 && newPassword.length < MIN_LENGTH;
  const mismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;
  const canSubmit = currentPassword && newPassword.length >= MIN_LENGTH && newPassword === confirmPassword && !saving;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < MIN_LENGTH) return setError(`New password must be at least ${MIN_LENGTH} characters.`);
    if (newPassword !== confirmPassword) return setError('New password and confirmation do not match.');
    if (newPassword === currentPassword) return setError('New password must be different from the current password.');

    setSaving(true);
    try {
      await changeAdminPasswordApi(currentPassword, newPassword);
      toast.success('Password updated. Other signed-in sessions have been signed out.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err.message || 'Failed to update password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 text-xs">
      {/* Account overview (read-only) */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div>
          <h3 className="font-display font-bold text-base text-slate-900">Administrator Account</h3>
          <p className="text-slate-500 text-[11px] mt-0.5">Your sign-in identity. Only the password can be changed here.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <Mail className="w-4 h-4 text-brand-600 shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Sign-in Email</div>
              <div className="font-bold text-slate-900 truncate">{hydrated ? user?.email || '—' : '—'}</div>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <div>
              <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Role</div>
              <div className="font-bold text-slate-900">{hydrated ? user?.role || 'Admin' : 'Admin'}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Change password */}
      <form onSubmit={handleSubmit} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
        <div className="flex items-start gap-3 pb-4 border-b border-slate-100">
          <div className="w-9 h-9 rounded-xl bg-brand-50 border border-brand-100 text-brand-600 flex items-center justify-center shrink-0">
            <KeyRound className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-display font-bold text-base text-slate-900">Change Password</h3>
            <p className="text-slate-500 text-[11px] mt-0.5">
              Enter your current password to set a new one. Other devices signed in to this account will be signed out.
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">{error}</div>
        )}

        <PasswordField
          label="Current Password"
          value={currentPassword}
          onChange={setCurrentPassword}
          show={show.current}
          onToggle={() => toggle('current')}
          autoComplete="current-password"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <PasswordField
            label="New Password"
            value={newPassword}
            onChange={setNewPassword}
            show={show.next}
            onToggle={() => toggle('next')}
            autoComplete="new-password"
            hint={tooShort ? `At least ${MIN_LENGTH} characters (${newPassword.length}/${MIN_LENGTH})` : `Minimum ${MIN_LENGTH} characters`}
          />
          <PasswordField
            label="Confirm New Password"
            value={confirmPassword}
            onChange={setConfirmPassword}
            show={show.confirm}
            onToggle={() => toggle('confirm')}
            autoComplete="new-password"
            hint={mismatch ? 'Passwords do not match' : null}
          />
        </div>

        <div className="flex justify-end pt-4 border-t border-slate-100">
          <button
            type="submit"
            disabled={!canSubmit}
            className="px-5 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl font-bold shadow transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
            {saving ? 'Updating…' : 'Update Password'}
          </button>
        </div>
      </form>
    </div>
  );
}
