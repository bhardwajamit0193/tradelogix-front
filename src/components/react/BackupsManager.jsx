import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import {
  DatabaseBackup, Download, RotateCcw, Trash2, Loader2, CheckCircle2, AlertCircle, Clock, HardDrive, Cloud, Copy, Link2Off, Save, Upload, Archive, ChevronDown,
} from 'lucide-react';
import { fetchWithAuth } from '../../store/authStore.js';

const API_URL = import.meta.env.PUBLIC_API_URL || (typeof window !== 'undefined' && window.__PUBLIC_API_URL__) || 'http://localhost:6543';
const BASE = `${API_URL}/api/logix-portal/backups`;

async function call(url, options = {}) {
  let res;
  try {
    res = await fetchWithAuth(url, { ...options, headers: options.body ? { 'Content-Type': 'application/json' } : undefined });
  } catch {
    throw new Error('Could not reach the server. Please check your connection and try again.');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.success === false) {
    const msg = Array.isArray(body.message) ? body.message[0] : body.message;
    throw new Error(res.status < 500 && msg ? String(msg) : 'Something went wrong. Please try again.');
  }
  return body.data !== undefined ? body.data : body;
}

const card = 'bg-white rounded-2xl border border-slate-200 shadow-sm';
const btn = 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 disabled:opacity-50 disabled:cursor-not-allowed';
const primaryBtn = 'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed';
const input = 'w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500';

// The schedule is stored as 24-hour "HH:MM" (what the server runs on); admins pick it as 12-hour with AM/PM
const parseTime24 = (value) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(value || ''));
  const h24 = m ? Math.min(23, Number(m[1])) : 12;
  const minute = m ? Math.min(59, Number(m[2])) : 0;
  return { hour: h24 % 12 || 12, minute, period: h24 >= 12 ? 'PM' : 'AM' };
};
const toTime24 = ({ hour, minute, period }) => {
  const h24 = (Number(hour) % 12) + (period === 'PM' ? 12 : 0);
  return `${String(h24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
};
const formatTime12 = (value) => {
  const t = parseTime24(value);
  return `${t.hour}:${String(t.minute).padStart(2, '0')} ${t.period}`;
};

function TimePicker12({ value, onChange, disabled }) {
  const t = parseTime24(value);
  const set = (patch) => onChange(toTime24({ ...t, ...patch }));
  // Minutes in 5-minute steps, plus a saved odd minute so it isn't lost
  const minutes = Array.from({ length: 12 }, (_, i) => i * 5);
  if (!minutes.includes(t.minute)) minutes.push(t.minute), minutes.sort((a, b) => a - b);
  return (
    <div className={`flex items-center gap-1.5 ${disabled ? 'opacity-60' : ''}`}>
      <TimeSelect label="Hour" value={t.hour} onChange={(v) => set({ hour: Number(v) })} disabled={disabled}>
        {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => <option key={h} value={h}>{h}</option>)}
      </TimeSelect>
      <span className="text-slate-400 font-bold" aria-hidden="true">:</span>
      <TimeSelect label="Minute" value={t.minute} onChange={(v) => set({ minute: Number(v) })} disabled={disabled}>
        {minutes.map((m) => <option key={m} value={m}>{String(m).padStart(2, '0')}</option>)}
      </TimeSelect>
      <TimeSelect label="AM or PM" value={t.period} onChange={(v) => set({ period: v })} disabled={disabled}>
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </TimeSelect>
    </div>
  );
}

/** Fixed-width dropdown with its own arrow, so the value is never hidden behind the browser's arrow */
function TimeSelect({ label, value, onChange, disabled, children }) {
  return (
    <div className="relative w-[4.25rem] shrink-0">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="appearance-none w-full pl-3 pr-7 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 tabular-nums cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 disabled:cursor-not-allowed disabled:bg-slate-50"
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
    </div>
  );
}
const Bone = ({ className = '' }) => <div className={`animate-pulse rounded-md bg-slate-200/80 ${className}`} aria-hidden="true" />;

const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const fmtSize = (n) => {
  const b = Number(n) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / 1024 / 1024).toFixed(1)} MB`;
  return `${(b / 1024 / 1024 / 1024).toFixed(2)} GB`;
};
const TRIGGER = { manual: 'Manual', scheduled: 'Daily', 'pre-restore': 'Before restore', imported: 'Imported' };

function StatusBadge({ status }) {
  if (status === 'done') return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold bg-emerald-50 text-emerald-700 border-emerald-200"><CheckCircle2 className="w-3 h-3" /> Done</span>;
  if (status === 'running') return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold bg-brand-50 text-brand-700 border-brand-200"><Loader2 className="w-3 h-3 animate-spin" /> Running</span>;
  return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold bg-rose-50 text-rose-700 border-rose-200"><AlertCircle className="w-3 h-3" /> Failed</span>;
}

export default function BackupsManager() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [importing, setImporting] = useState(false);
  const pollRef = useRef(null);
  const fileRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const d = await call(BASE);
      setData(d);
      setError('');
      return d;
    } catch (err) {
      setError(err.message);
      return null;
    }
  }, []);

  // Result of the Google sign-in redirect (?drive=connected|denied|error)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get('drive');
    if (!result) return;
    if (result === 'connected') toast.success('Google Drive connected. New backups are saved there.');
    else if (result === 'denied') toast.error('Google Drive access was not granted.');
    else toast.error(`Google Drive could not be connected: ${params.get('reason') || 'unknown error'}`);
    params.delete('drive');
    params.delete('reason');
    const q = params.toString();
    window.history.replaceState({}, '', `${window.location.pathname}${q ? `?${q}` : ''}`);
  }, []);

  useEffect(() => { load(); }, [load]);

  // Refresh every 3 seconds while a backup or restore is running
  const running = !!data && (data.busy || data.items.some((b) => b.status === 'running') || data.restores.some((r) => r.status === 'running'));
  useEffect(() => {
    if (!running) return;
    pollRef.current = setInterval(async () => {
      const before = data;
      const d = await load();
      if (!d) return;
      const finished = before.items.find((b) => b.status === 'running' && d.items.find((x) => x.id === b.id && x.status !== 'running'));
      if (finished) {
        const now = d.items.find((x) => x.id === finished.id);
        if (now.status === 'done') toast.success(`Backup finished${now.location === 'drive' ? ' and saved to Google Drive' : ''}.`);
        else toast.error(`Backup failed: ${now.error || 'unknown error'}`);
      }
      const restoreDone = before.restores.find((r) => r.status === 'running' && d.restores.find((x) => x.id === r.id && x.status !== 'running'));
      if (restoreDone) {
        const now = d.restores.find((x) => x.id === restoreDone.id);
        if (now.status === 'done') toast.success('Restore finished. Sign in again if you are asked to.');
        else toast.error(`Restore failed: ${now.error || 'unknown error'}`);
      }
    }, 3000);
    return () => clearInterval(pollRef.current);
  }, [running, data, load]);

  const createBackup = async () => {
    setCreating(true);
    try {
      await call(BASE, { method: 'POST', body: JSON.stringify({}) });
      toast.success('Backup started. It continues if you leave this page.');
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCreating(false);
    }
  };

  // Upload a backup ZIP from this computer; the server checks it before listing it
  const importZip = async (file) => {
    if (!file) return;
    if (!/\.zip$/i.test(file.name)) {
      toast.error('Choose a .zip backup file.');
      return;
    }
    setImporting(true);
    const id = toast.loading(`Uploading and checking ${file.name}…`);
    try {
      const form = new FormData();
      form.append('file', file, file.name);
      const res = await fetchWithAuth(`${BASE}/import`, { method: 'POST', body: form });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body.success === false) {
        const msg = Array.isArray(body.message) ? body.message[0] : body.message;
        throw new Error(res.status < 500 && msg ? String(msg) : 'The backup could not be imported.');
      }
      toast.success('Backup imported. You can restore it from the list.', { id });
      await load();
    } catch (err) {
      toast.error(err.message, { id });
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const download = async (b) => {
    const id = toast.loading(`Downloading ${b.fileName}…`);
    try {
      // no-store: a ZIP must never go through the page's response cache
      const res = await fetchWithAuth(`${BASE}/${b.id}/download`, { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message || `Download failed (${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = b.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast.success('Download started.', { id });
    } catch (err) {
      toast.error(err.message, { id });
    }
  };

  const remove = async (b) => {
    if (!window.confirm(`Delete the backup from ${fmtDateTime(b.startedAt)}?${b.location === 'drive' ? ' It is also removed from Google Drive.' : ''}`)) return;
    try {
      await call(`${BASE}/${b.id}`, { method: 'DELETE' });
      toast.success('Backup deleted.');
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (!data) {
    return (
      <div className="max-w-6xl mx-auto space-y-5" aria-busy="true" aria-label="Loading backups">
        {error ? (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">{error}</div>
        ) : (
          <>
            <div className={`${card} p-5 flex justify-between items-center`}><div className="space-y-2"><Bone className="h-4 w-56" /><Bone className="h-3 w-80" /></div><Bone className="h-10 w-40 rounded-xl" /></div>
            <div className={`${card} p-5 space-y-3`}>{[0, 1, 2].map((i) => <Bone key={i} className="h-10 w-full" />)}</div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5"><div className={`${card} p-5 h-48`}><Bone className="h-full w-full" /></div><div className={`${card} p-5 h-48`}><Bone className="h-full w-full" /></div></div>
          </>
        )}
      </div>
    );
  }

  const { settings } = data;
  const features = settings.features || { schedule: true, drive: true };
  const runningBackup = data.items.find((b) => b.status === 'running');
  const runningRestore = data.restores.find((r) => r.status === 'running');
  const doneCount = data.items.filter((b) => b.status === 'done').length;

  return (
    <div className="max-w-6xl mx-auto space-y-5 text-xs">
      {/* Summary + create */}
      <div className={`${card} p-5 flex items-center justify-between gap-4 flex-wrap`}>
        <div className="space-y-1">
          <h3 className="font-bold text-sm text-slate-900">Database and all uploaded files, in one ZIP</h3>
          <p className="text-slate-500">
            {features.schedule && (
              <>
                {settings.scheduleEnabled ? <>Daily at <strong className="text-slate-700">{formatTime12(settings.scheduleTime)}</strong> ({settings.timeZone})</> : 'Daily backup is off'}
                {' · '}
              </>
            )}
            keeps the newest <strong className="text-slate-700">{settings.keepCount}</strong>
            {' · '}saved to {settings.drive.connected
              ? <strong className="text-slate-700">Google Drive ({settings.drive.email || 'connected'})</strong>
              : <strong className="text-slate-700">this server</strong>}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <input
            ref={fileRef}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            aria-label="Backup ZIP file to import"
            onChange={(e) => importZip(e.target.files?.[0])}
          />
          <button type="button" onClick={() => fileRef.current?.click()} disabled={importing || running} className={btn}>
            {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />} Import backup
          </button>
          <button type="button" onClick={createBackup} disabled={creating || running || importing} className={primaryBtn}>
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <DatabaseBackup className="w-4 h-4" />} Create backup now
          </button>
        </div>
      </div>

      {runningRestore && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center gap-3">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <div><strong>Restoring {runningRestore.backupFileName}</strong> · {runningRestore.step || 'Starting'}… Don't change anything until it finishes.</div>
        </div>
      )}
      {runningBackup && !runningRestore && (
        <div className="p-4 rounded-2xl bg-brand-50 border border-brand-200 text-brand-900 flex items-center gap-3">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <div><strong>Backup in progress</strong> · started {fmtDateTime(runningBackup.startedAt)}. You can leave this page.</div>
        </div>
      )}

      {/* Backups list */}
      <div className={`${card} p-5 space-y-3`}>
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900">Backups</h3>
          <span className="text-slate-500">{doneCount} saved</span>
        </div>
        {data.items.length === 0 ? (
          <div className="text-center py-10 text-slate-500">
            <DatabaseBackup className="w-8 h-8 mx-auto text-slate-300 mb-2" />
            No backups yet. Use “Create backup now”, or wait for the daily backup.
          </div>
        ) : (
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-left min-w-[760px]">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <th className="py-2 pr-3 font-bold">Date</th>
                  <th className="py-2 pr-3 font-bold">Type</th>
                  <th className="py-2 pr-3 font-bold">Saved to</th>
                  <th className="py-2 pr-3 font-bold">Size</th>
                  <th className="py-2 pr-3 font-bold">Contents</th>
                  <th className="py-2 pr-3 font-bold">Status</th>
                  <th className="py-2 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((b) => (
                  <tr key={b.id} className="align-top">
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{fmtDateTime(b.startedAt)}</div>
                      {b.createdBy && <div className="text-[10px] text-slate-500 truncate max-w-[180px]">{b.createdBy}</div>}
                    </td>
                    <td className="py-3 pr-3 text-slate-700">{TRIGGER[b.trigger] || b.trigger}</td>
                    <td className="py-3 pr-3 text-slate-700">
                      {b.location === 'drive' ? <span className="inline-flex items-center gap-1"><Cloud className="w-3.5 h-3.5 text-sky-600" /> Google Drive</span>
                        : b.location === 'server' ? <span className="inline-flex items-center gap-1"><HardDrive className="w-3.5 h-3.5 text-slate-500" /> Server</span> : '—'}
                      {b.note && <div className="text-[10px] text-amber-700 max-w-[220px]">{b.note}</div>}
                    </td>
                    <td className="py-3 pr-3 text-slate-700 whitespace-nowrap">{b.sizeBytes ? fmtSize(b.sizeBytes) : '—'}</td>
                    <td className="py-3 pr-3 text-slate-700">
                      {b.stats ? <>{b.stats.tables} tables, {Number(b.stats.rows).toLocaleString('en-IN')} rows<div className="text-[10px] text-slate-500">{b.stats.files} files ({fmtSize(b.stats.uploadBytes)})</div></> : '—'}
                    </td>
                    <td className="py-3 pr-3">
                      <StatusBadge status={b.status} />
                      {b.status === 'failed' && b.error && <div className="text-[10px] text-rose-700 mt-1 max-w-[240px]">{b.error}</div>}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      {b.status === 'done' && (
                        <div className="inline-flex items-center gap-1">
                          <button type="button" className={btn} onClick={() => download(b)} disabled={running}><Download className="w-3.5 h-3.5" /> Download</button>
                          <button type="button" className={`${btn} text-amber-700 border-amber-200 hover:bg-amber-50`} onClick={() => setRestoreTarget(b)} disabled={running}><RotateCcw className="w-3.5 h-3.5" /> Restore</button>
                          <button type="button" className={`${btn} text-rose-600 border-rose-200 hover:bg-rose-50`} onClick={() => remove(b)} disabled={running} aria-label="Delete backup"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      )}
                      {b.status === 'failed' && (
                        <button type="button" className={`${btn} text-rose-600 border-rose-200 hover:bg-rose-50`} onClick={() => remove(b)} disabled={running} aria-label="Delete entry"><Trash2 className="w-3.5 h-3.5" /></button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <ScheduleCard settings={settings} scheduleAvailable={features.schedule} onSaved={load} />
        {features.drive && <DriveCard settings={settings} redirectUri={data.redirectUri} onChanged={load} />}
      </div>

      {data.restores.length > 0 && (
        <div className={`${card} p-5 space-y-2`}>
          <h3 className="font-bold text-sm text-slate-900">Recent restores</h3>
          <ul className="divide-y divide-slate-100">
            {data.restores.map((r) => (
              <li key={r.id} className="py-2 flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <div className="font-semibold text-slate-800">{r.backupFileName}</div>
                  <div className="text-[10px] text-slate-500">{fmtDateTime(r.startedAt)}{r.startedBy ? ` · ${r.startedBy}` : ''}{r.status === 'running' && r.step ? ` · ${r.step}` : ''}</div>
                  {r.error && <div className="text-[10px] text-rose-700 max-w-xl">{r.error}</div>}
                </div>
                <StatusBadge status={r.status} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {restoreTarget && (
        <RestoreDialog
          backup={restoreTarget}
          onClose={() => setRestoreTarget(null)}
          onStarted={() => { setRestoreTarget(null); load(); }}
        />
      )}
    </div>
  );
}

function ScheduleCard({ settings, scheduleAvailable = true, onSaved }) {
  const [enabled, setEnabled] = useState(settings.scheduleEnabled);
  const [time, setTime] = useState(settings.scheduleTime);
  const [keep, setKeep] = useState(settings.keepCount);
  const [saving, setSaving] = useState(false);
  const dirty = Number(keep) !== settings.keepCount
    || (scheduleAvailable && (enabled !== settings.scheduleEnabled || time !== settings.scheduleTime));

  const save = async () => {
    setSaving(true);
    try {
      // With the schedule turned off on the server (BK_SCHEDULE=False) only "keep" can change
      const body = scheduleAvailable ? { scheduleEnabled: enabled, scheduleTime: time, keepCount: Number(keep) } : { keepCount: Number(keep) };
      await call(`${BASE}/settings`, { method: 'PATCH', body: JSON.stringify(body) });
      toast.success(scheduleAvailable ? 'Backup schedule saved.' : 'Saved.');
      onSaved();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`${card} p-5 space-y-4`}>
      <div>
        {scheduleAvailable ? (
          <>
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2"><Clock className="w-4 h-4 text-brand-600" /> Schedule</h3>
            <p className="text-slate-500 mt-0.5">One backup a day. Older ones are deleted automatically.</p>
          </>
        ) : (
          <>
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2"><Archive className="w-4 h-4 text-brand-600" /> Keep backups</h3>
            <p className="text-slate-500 mt-0.5">Older backups are deleted automatically.</p>
          </>
        )}
      </div>
      {scheduleAvailable && (
        <label className="flex items-center justify-between gap-3">
          <span className="font-semibold text-slate-800">Daily backup</span>
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 border-slate-300" />
        </label>
      )}
      <div className={`grid gap-3 ${scheduleAvailable ? 'grid-cols-1 sm:grid-cols-[auto_minmax(0,1fr)]' : 'grid-cols-2'}`}>
        {scheduleAvailable && (
          <label className="space-y-1.5">
            <span className="font-semibold text-slate-700 block">Time (India)</span>
            <TimePicker12 value={time} onChange={setTime} disabled={!enabled} />
          </label>
        )}
        <label className="space-y-1.5">
          <span className="font-semibold text-slate-700 block">Keep the newest</span>
          <input type="number" min={1} max={30} value={keep} onChange={(e) => setKeep(e.target.value)} className={input} />
        </label>
      </div>
      <div className="flex justify-end">
        <button type="button" onClick={save} disabled={!dirty || saving || !(Number(keep) >= 1 && Number(keep) <= 30)} className={primaryBtn}>
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save
        </button>
      </div>
    </div>
  );
}

function DriveCard({ settings, redirectUri, onChanged }) {
  const { drive } = settings;
  const [clientId, setClientId] = useState(drive.clientId || '');
  const [clientSecret, setClientSecret] = useState('');
  const [busy, setBusy] = useState(false);

  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); toast.success('Copied.'); } catch { toast.error('Copy failed. Select the text and copy it.'); }
  };

  const connect = async () => {
    setBusy(true);
    try {
      const needsSave = clientId.trim() !== (drive.clientId || '') || clientSecret.trim() || !drive.hasClientSecret;
      if (needsSave) {
        await call(`${BASE}/google`, { method: 'PUT', body: JSON.stringify({ clientId: clientId.trim(), clientSecret: clientSecret.trim() || undefined }) });
      }
      const { authUrl } = await call(`${BASE}/google/connect`, {
        method: 'POST',
        body: JSON.stringify({ returnUrl: `${window.location.origin}${window.location.pathname}` }),
      });
      window.location.href = authUrl;
    } catch (err) {
      toast.error(err.message);
      setBusy(false);
    }
  };

  const disconnect = async () => {
    if (!window.confirm('Disconnect Google Drive? New backups will be saved on the server. Backups already in Drive stay there.')) return;
    setBusy(true);
    try {
      await call(`${BASE}/google/disconnect`, { method: 'POST', body: JSON.stringify({}) });
      toast.success('Google Drive disconnected.');
      onChanged();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${card} p-5 space-y-4`}>
      <div>
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2"><Cloud className="w-4 h-4 text-sky-600" /> Google Drive</h3>
        <p className="text-slate-500 mt-0.5">When connected, backups go to a “TradeLogix Backups” folder in Drive. Otherwise they stay on the server.</p>
      </div>

      {drive.connected ? (
        <div className="space-y-3">
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> Connected as <strong>{drive.email || 'your Google account'}</strong>
          </div>
          <button type="button" onClick={disconnect} disabled={busy} className={`${btn} text-rose-600 border-rose-200 hover:bg-rose-50`}>
            <Link2Off className="w-3.5 h-3.5" /> Disconnect
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <ol className="list-decimal pl-4 space-y-1 text-slate-600">
            <li>In Google Cloud Console, enable the <strong>Google Drive API</strong> and create an <strong>OAuth client ID</strong> (type: Web application).</li>
            <li>Add this as an authorised redirect URI:</li>
          </ol>
          <div className="flex items-stretch gap-2">
            <input readOnly value={redirectUri} onFocus={(e) => e.target.select()} className={`${input} font-mono bg-slate-50`} aria-label="Redirect URI" />
            <button type="button" onClick={() => copy(redirectUri)} className={btn} aria-label="Copy redirect URI"><Copy className="w-3.5 h-3.5" /></button>
          </div>
          <ol start={3} className="list-decimal pl-4 text-slate-600"><li>Paste the client's ID and secret here, then connect.</li></ol>
          <label className="block space-y-1.5">
            <span className="font-semibold text-slate-700 block">Client ID</span>
            <input value={clientId} onChange={(e) => setClientId(e.target.value)} className={input} placeholder="1234567890-abc.apps.googleusercontent.com" />
          </label>
          <label className="block space-y-1.5">
            <span className="font-semibold text-slate-700 block">Client secret</span>
            <input type="password" value={clientSecret} onChange={(e) => setClientSecret(e.target.value)} className={input} placeholder={drive.hasClientSecret ? 'Saved (leave empty to keep)' : 'GOCSPX-…'} autoComplete="off" />
          </label>
          <div className="flex justify-end">
            <button type="button" onClick={connect} disabled={busy || !clientId.trim() || (!clientSecret.trim() && !drive.hasClientSecret)} className={primaryBtn}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Cloud className="w-4 h-4" />} Connect Google Drive
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function RestoreDialog({ backup, onClose, onStarted }) {
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [busy, onClose]);

  const start = async (e) => {
    e.preventDefault();
    if (confirm !== 'RESTORE' || busy) return;
    setBusy(true);
    setError('');
    try {
      await call(`${BASE}/${backup.id}/restore`, { method: 'POST', body: JSON.stringify({ confirm }) });
      toast.success('Restore started. A safety backup is taken first.');
      onStarted();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 text-left whitespace-normal" role="dialog" aria-modal="true" aria-labelledby="restore-title">
      <div className="absolute inset-0 bg-slate-900/40" onClick={() => !busy && onClose()} />
      <form onSubmit={start} className="relative w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-4 text-xs">
        <div>
          <h3 id="restore-title" className="font-display font-bold text-base text-slate-900">Restore this backup?</h3>
          <p className="text-slate-500 mt-1">{backup.fileName} · {fmtDateTime(backup.startedAt)}</p>
        </div>
        <ul className="space-y-1.5 text-slate-700 list-disc pl-4">
          <li>A <strong>safety backup</strong> of the current data is taken first, so you can undo this.</li>
          <li>All data (orders, customers, products, settings…) is <strong>replaced</strong> with the data from this backup. Anything added since then is removed.</li>
          <li>All images and files are replaced with the ones in the backup.</li>
          <li>Everyone may need to sign in again afterwards.</li>
        </ul>
        <label className="block space-y-1.5">
          <span className="font-semibold text-slate-800">Type <span className="font-mono">RESTORE</span> to confirm</span>
          <input autoFocus value={confirm} onChange={(e) => setConfirm(e.target.value)} className={`${input} font-mono`} aria-label="Type RESTORE to confirm" />
        </label>
        {error && <p className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className={btn}>Cancel</button>
          <button type="submit" disabled={confirm !== 'RESTORE' || busy} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />} Restore
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
