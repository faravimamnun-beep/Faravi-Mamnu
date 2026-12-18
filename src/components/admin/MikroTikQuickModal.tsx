import React, { useState } from 'react';
import { DatabaseState, MikroTikActiveSession } from '../../types';
import { T0, addDays, detectRouterVendor } from '../../data/seed';
import { Server, Play, X, CheckCircle, AlertCircle, RefreshCw, Download } from 'lucide-react';

interface MikroTikQuickModalProps {
  db: DatabaseState;
  isOpen: boolean;
  onClose: () => void;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
  onPollMikrotik: () => Promise<void>;
}

export const MikroTikQuickModal: React.FC<MikroTikQuickModalProps> = ({
  db,
  isOpen,
  onClose,
  onUpdateDb,
  onShowToast,
  onPollMikrotik,
}) => {
  const [host, setHost] = useState(db.set.mt.host || '192.168.88.1');
  const [port, setPort] = useState(db.set.mt.port || '8728');
  const [user, setUser] = useState(db.set.mt.user || 'admin');
  const [pass, setPass] = useState(db.set.mt.pass || '');
  const [protocol, setProtocol] = useState<'api' | 'rest'>(db.set.mt.protocol || 'api');
  const [useSsl, setUseSsl] = useState<boolean>(db.set.mt.useSsl || false);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string; details?: any } | null>(null);
  const [importing, setImporting] = useState(false);

  if (!isOpen) return null;

  const handleSave = () => {
    onUpdateDb((prev) => ({
      ...prev,
      set: {
        ...prev.set,
        mt: {
          ...prev.set.mt,
          host,
          port,
          user,
          pass,
          protocol,
          useSsl,
        },
      },
    }));
    onShowToast('MikroTik credentials saved!');
    onPollMikrotik();
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/mikrotik/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ host, port: Number(port) || 8728, user, pass, protocol, useSsl }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setTestResult({
          ok: true,
          message: `Connected successfully to ${data.identity || 'MikroTik Router'}!`,
          details: data,
        });
        handleSave();
      } else {
        setTestResult({
          ok: false,
          message: data.error || 'Router connection failed. Check IP, Port 8728 and API service.',
        });
      }
    } catch (e: any) {
      setTestResult({
        ok: false,
        message: e.message || 'Network error connecting to router bridge',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleImportSecrets = async () => {
    if (!host.trim()) {
      onShowToast('Router IP / Host is required.');
      return;
    }
    if (!confirm('Import all PPPoE secrets and active sessions from MikroTik into client billing database?')) {
      return;
    }
    setImporting(true);
    try {
      const qs = `host=${encodeURIComponent(host)}&port=${port}&user=${encodeURIComponent(user)}&pass=${encodeURIComponent(pass)}&protocol=${protocol}&useSsl=${useSsl}`;
      const [secRes, liveRes] = await Promise.all([
        fetch(`/api/mikrotik/secrets?${qs}`),
        fetch(`/api/mikrotik/live?${qs}`),
      ]);
      const data = await secRes.json();
      if (!secRes.ok) throw new Error(data.error || 'Failed to fetch secrets');

      const liveData = liveRes.ok ? await liveRes.json() : { activeSessions: [] };
      const activeSessions: MikroTikActiveSession[] = Array.isArray(liveData.activeSessions)
        ? liveData.activeSessions
        : [];
      const activeMap = new Map(activeSessions.map((a) => [a.name, a]));

      const secrets = data.secrets || [];
      if (secrets.length === 0) {
        onShowToast('No PPPoE secrets found on router.');
        return;
      }

      onUpdateDb((prev) => {
        const existingUsers = new Map(prev.CL.map((c) => [c.user, c]));
        const updatedCL = prev.CL.map((c) => ({ ...c }));
        let nextNumericId = Math.max(
          1000000,
          ...updatedCL.map((c) => {
            const n = Number(c.id);
            return Number.isFinite(n) ? n : 0;
          })
        );

        secrets.forEach((s: any) => {
          const u = s.name;
          const active = activeMap.get(u);
          const pkgMatch = s.profile ? s.profile.match(/(\d+)/) : null;
          const pkgName = pkgMatch ? `${pkgMatch[1]} Mbps` : s.profile || prev.PK[0]?.name || '20 Mbps';
          const existing = existingUsers.get(u);

          if (existing) {
            const target = updatedCL.find((c) => c.id === existing.id);
            if (target) {
              target.conn = s.disabled ? 'Offline' : active ? 'Online' : 'Offline';
              target.st = s.disabled ? 'Expired' : 'Active';
              if (s.password) target.pw = s.password;
              if (active?.address) target.ip = active.address;
              if (active?.callerId) {
                target.callerId = active.callerId;
                target.routerVendor = detectRouterVendor(active.callerId);
              }
              if (active?.uptime) target.up = active.uptime;
              if (typeof active?.bytesOut === 'number') target.rxBytes = active.bytesOut;
              if (typeof active?.bytesIn === 'number') target.txBytes = active.bytesIn;
              if (liveData.identity) target.nasName = liveData.identity;
              target.nasIp = host;
            }
          } else {
            nextNumericId += 1;
            const idStr = /^\d{4,}$/.test(u) && !updatedCL.some((c) => c.id === u) ? u : String(nextNumericId);
            updatedCL.push({
              id: idStr,
              name: s.comment || `Subscriber ${u}`,
              mobile: '',
              email: '',
              address: prev.Z[0]?.name || '',
              nid: '',
              zone: prev.Z[0]?.name || 'Default',
              pkg: pkgName,
              rs: '',
              ownerName: prev.admin.name || 'Admin',
              clientType: 'Retail',
              exp: addDays(T0, 30),
              bal: 0,
              conn: s.disabled ? 'Offline' : active ? 'Online' : 'Offline',
              user: u,
              pw: s.password || '',
              cr: T0,
              st: s.disabled ? 'Expired' : 'Active',
              ip: active?.address,
              callerId: active?.callerId,
              routerVendor: active?.callerId ? detectRouterVendor(active.callerId) : undefined,
              up: active?.uptime,
              rxBytes: active?.bytesOut,
              txBytes: active?.bytesIn,
              nasName: liveData.identity || undefined,
              nasIp: host,
              lastLogout: s.lastLoggedOut || undefined,
            });
          }
        });

        return { ...prev, CL: updatedCL };
      });

      onShowToast(`Successfully imported ${secrets.length} PPPoE subscribers (${activeSessions.length} online) from MikroTik!`);
      onClose();
    } catch (e: any) {
      onShowToast(`Import failed: ${e.message}`);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-3">
      <div className="bg-[var(--cd)] border border-[var(--ln)] rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden animate-scale-up">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[var(--ln)] flex items-center justify-between bg-gradient-to-r from-blue-600/10 to-teal-600/10">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-600 text-white shadow-xs">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base text-[var(--tx)]">
                MikroTik RouterOS API কানেকশন
              </h3>
              <p className="text-[11px] text-[var(--mu)]">
                Real-time MikroTik Router Access for Live PPPoE & Billing
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-[var(--bt)] text-[var(--mu)] hover:text-[var(--tx)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Protocol Selector */}
          <div>
            <label className="block text-xs font-bold text-[var(--mu)] uppercase tracking-wider mb-1.5">
              কানেকশন প্রটোকল (Protocol)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setProtocol('api');
                  if (port === '80' || port === '443') setPort('8728');
                }}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  protocol === 'api'
                    ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300 font-bold'
                    : 'border-[var(--ln)] bg-[var(--bt)] text-[var(--mu)]'
                }`}
              >
                <div className="text-xs font-extrabold">RouterOS API Socket</div>
                <div className="text-[10px] opacity-80">Port 8728 / 8729 (Standard)</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setProtocol('rest');
                  if (port === '8728') setPort('80');
                }}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  protocol === 'rest'
                    ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300 font-bold'
                    : 'border-[var(--ln)] bg-[var(--bt)] text-[var(--mu)]'
                }`}
              >
                <div className="text-xs font-extrabold">RouterOS v7 REST API</div>
                <div className="text-[10px] opacity-80">Port 80 / 443 (HTTP/S)</div>
              </button>
            </div>
          </div>

          {/* Host & Port */}
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Router IP / Host
              </label>
              <input
                type="text"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="e.g. 192.168.88.1"
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs font-mono outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Port
              </label>
              <input
                type="text"
                value={port}
                onChange={(e) => setPort(e.target.value)}
                placeholder="8728"
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs font-mono outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* User & Password */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                API Username
              </label>
              <input
                type="text"
                value={user}
                onChange={(e) => setUser(e.target.value)}
                placeholder="admin"
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Password
              </label>
              <input
                type="password"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                placeholder="Router password"
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* SSL Checkbox */}
          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="useSslCheck"
              checked={useSsl}
              onChange={(e) => setUseSsl(e.target.checked)}
              className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
            <label htmlFor="useSslCheck" className="text-xs text-[var(--tx)] cursor-pointer">
              Use SSL / TLS (Port 8729 for API or 443 for HTTPS)
            </label>
          </div>

          {/* Test connection result */}
          {testResult && (
            <div
              className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 ${
                testResult.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              )}
              <div className="flex-1">
                <div className="font-bold">{testResult.message}</div>
                {testResult.details && (
                  <div className="text-[11px] mt-1 space-y-0.5 opacity-90 font-mono">
                    <div>RouterOS: {testResult.details.version}</div>
                    <div>Board: {testResult.details.board || 'MikroTik Router'}</div>
                    <div>Active Sessions: {testResult.details.activeCount ?? 0}</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Live Router Helper Notice */}
          <div className="p-3 bg-[var(--bt)] rounded-2xl text-[11px] text-[var(--mu)] space-y-1">
            <div className="font-bold text-[var(--tx)]">💡 MikroTik Router Setup Tips:</div>
            <div>• Make sure API service is enabled: <code className="bg-black/10 dark:bg-white/10 px-1 py-0.5 rounded">/ip service enable api</code></div>
            <div>• If your router is behind a NAT or public IP, ensure Port 8728 is forwarded or routed.</div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-5 border-t border-[var(--ln)] bg-[var(--bt)] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleImportSecrets}
            disabled={importing || testing}
            className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer transition-all"
            title="Import PPPoE secrets directly into CRM clients"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{importing ? 'Importing...' : 'রাউটার থেকে ইউজার ইমপোর্ট'}</span>
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer transition-all"
            >
              {testing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              <span>{testing ? 'Testing...' : 'Test & Save'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-xl border border-[var(--ln)] hover:bg-[var(--cd)] text-[var(--tx)] text-xs font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
