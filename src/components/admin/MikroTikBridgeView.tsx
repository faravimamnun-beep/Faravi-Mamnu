import React, { useState } from 'react';
import { DatabaseState, MikroTikStats } from '../../types';
import {
  Play,
  RefreshCw,
  Trash2,
  Activity,
  Layers,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { MikroTikAllSourcesTable } from './MikroTikAllSourcesTable';

interface MikroTikBridgeViewProps {
  db: DatabaseState;
  mikrotikStatus: MikroTikStats | null;
  mikrotikBridgeOnline: boolean;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
  onPollMikrotik: () => Promise<void>;
}

export const MikroTikBridgeView: React.FC<MikroTikBridgeViewProps> = ({
  db,
  mikrotikStatus,
  mikrotikBridgeOnline,
  onUpdateDb,
  onShowToast,
  onPollMikrotik,
}) => {
  const [host, setHost] = useState<string>(db.set.mt.host || '192.168.88.1');
  const [port, setPort] = useState<string>(db.set.mt.port || '8728');
  const [user, setUser] = useState<string>(db.set.mt.user || 'admin');
  const [pass, setPass] = useState<string>(db.set.mt.pass || '');
  const [protocol, setProtocol] = useState<'api' | 'rest'>(db.set.mt.protocol || 'api');
  const [useSsl, setUseSsl] = useState<boolean>(db.set.mt.useSsl || false);
  const [safeSharedRouter, setSafeSharedRouter] = useState<boolean>(
    db.set.mt.safeSharedRouter !== false
  );
  const [apiKey, setApiKey] = useState<string>(db.set.mt.key || '');
  const [outputLog, setOutputLog] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);

  const cleanProfileName = (name: string) => name.replace(/\s+/g, '');

  const handleSaveRouterConfig = () => {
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
          safeSharedRouter,
          key: apiKey,
        },
      },
    }));
    onShowToast('MikroTik Router settings saved (Co-Existence Safe Mode updated)!');
    onPollMikrotik();
  };

  const handleTestRouter = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/mikrotik/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          host,
          port: Number(port) || 8728,
          user,
          pass,
          protocol,
          useSsl,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Router connection failed');
      setOutputLog(
        `✓ Router connected via ${protocol.toUpperCase()} protocol!\nIdentity: ${data.identity}\nRouterOS: ${
          data.version
        }\nBoard: ${data.board || 'CCR / RouterBOARD'}\nActive Sessions: ${data.activeCount ?? 0}\nTimestamp: ${new Date().toLocaleTimeString()}`
      );
      handleSaveRouterConfig();
      onShowToast(`Connected to MikroTik (${data.identity || 'Router'})!`);
      onPollMikrotik();
    } catch (e: any) {
      setOutputLog(`✗ Connection failed: ${e.message}\nEnsure /ip service enable api is active on port 8728.`);
      onShowToast(`MikroTik: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateProfiles = async () => {
    setLoading(true);
    try {
      const profiles = db.PK.map((p) => ({
        name: cleanProfileName(p.name),
        rate: `${p.speed}M/${p.speed}M`,
      }));

      const res = await fetch('/mt/profiles', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
        },
        body: JSON.stringify({
          profiles,
          mtHost: host,
          mtPort: Number(port) || 8728,
          mtUser: user,
          mtPass: pass,
          mtProtocol: protocol,
          mtUseSsl: useSsl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create profiles');

      setOutputLog(
        `✓ Created PPP Profiles:\nAdded: ${data.created?.join(', ') || 'None'}\nExisting: ${
          data.existing?.join(', ') || 'All matched'
        }`
      );
      onShowToast('PPP Profiles synchronized with router!');
    } catch (e: any) {
      setOutputLog(`✗ Error creating profiles: ${e.message}`);
      onShowToast(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePushAllClients = async () => {
    if (!confirm(`Push ${db.CL.length} subscriber PPPoE secrets to MikroTik Router?`)) {
      return;
    }
    setLoading(true);
    try {
      const clients = db.CL.map((c) => ({
        user: c.user,
        pass: c.pw,
        profile: cleanProfileName(c.pkg),
        disabled: c.st !== 'Active',
      }));

      const res = await fetch('/mt/sync', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
        },
        body: JSON.stringify({
          clients,
          mtHost: host,
          mtPort: Number(port) || 8728,
          mtUser: user,
          mtPass: pass,
          mtProtocol: protocol,
          mtUseSsl: useSsl,
          mtSafeShared: safeSharedRouter,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sync failed');

      setOutputLog(
        `✓ Secrets Synchronized safely!\nSynced / Added: ${data.synced ?? data.ok}\nSkipped (Managed by other portal): ${
          data.skippedExisting || 0
        }\nShared-Router Safe Mode: ${data.safeMode !== false ? 'ACTIVE' : 'OFF'}`
      );
      onShowToast(
        `${data.synced ?? data.ok} synced (${data.skippedExisting || 0} primary-portal secrets untouched)!`
      );
    } catch (e: any) {
      setOutputLog(`✗ Sync error: ${e.message}`);
      onShowToast(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRefreshOnline = async () => {
    setLoading(true);
    try {
      await onPollMikrotik();
      setOutputLog(
        `✓ Status refreshed.\nActive sessions: ${mikrotikStatus?.active || 0}\nTimestamp: ${new Date().toLocaleTimeString()}`
      );
      onShowToast('Subscriber online status refreshed.');
    } catch (e: any) {
      setOutputLog(`✗ Refresh error: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleResetOperationalData = () => {
    if (
      !confirm(
        'Reset operational records? This clears subscribers, transactions, tickets, and network nodes, while preserving your Admin credentials, Packages, Zones, and Settings.'
      )
    ) {
      return;
    }

    onUpdateDb((prev) => ({
      ...prev,
      CL: [],
      TX: [],
      TK: [],
      PAY: [],
      BK: [],
      ON: [],
      MG: [],
      LG: [],
      AT: [],
      PY: [],
      RS: [],
      EM: [],
      OL: [],
      SP: [],
      FB: [],
      CR: [],
      PO: [],
      USG: {},
    }));

    setOutputLog('Operational records cleared. Ready to sync live subscribers from MikroTik.');
    onShowToast('Operational records cleared successfully!');
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[var(--tx)]">
            MikroTik RouterOS Core Bridge
          </h2>
          <div className="text-xs text-[var(--mu)]">
            Direct API bridge for PPPoE secrets, rate limiting, and real-time session monitor
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1.5 ${
              mikrotikBridgeOnline
                ? 'bg-emerald-500/15 text-emerald-600'
                : 'bg-amber-500/15 text-amber-600'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{mikrotikBridgeOnline ? 'Bridge Online' : 'Bridge Offline'}</span>
          </span>
        </div>
      </div>

      {/* Router stats banner if live */}
      {mikrotikStatus && (
        <div className="p-4 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
          <div className="text-xs font-bold text-[var(--mu)] uppercase tracking-wider mb-2">
            Live Hardware Telemetry
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[var(--bt)]">
              <span className="text-[10px] text-[var(--mu)] block">IDENTITY</span>
              <span className="font-bold text-[var(--tx)] text-sm">{mikrotikStatus.identity}</span>
            </div>
            <div className="p-3 rounded-xl bg-[var(--bt)]">
              <span className="text-[10px] text-[var(--mu)] block">VERSION</span>
              <span className="font-bold text-[var(--tx)] text-sm">{mikrotikStatus.version}</span>
            </div>
            <div className="p-3 rounded-xl bg-[var(--bt)]">
              <span className="text-[10px] text-[var(--mu)] block">CPU LOAD</span>
              <span className="font-bold text-emerald-600 text-sm">{mikrotikStatus.cpu}%</span>
            </div>
            <div className="p-3 rounded-xl bg-[var(--bt)]">
              <span className="text-[10px] text-[var(--mu)] block">ACTIVE PPPOE</span>
              <span className="font-bold text-blue-600 text-sm">{mikrotikStatus.active} Sessions</span>
            </div>
          </div>
        </div>
      )}

      {/* Live All Sources Show Table (Active Sessions, Secrets, Simple Queues, Interfaces) */}
      <MikroTikAllSourcesTable
        db={db}
        onShowToast={onShowToast}
        onRefreshStats={onPollMikrotik}
      />

      {/* Router Connection & Credentials Form */}
      <div className="p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs space-y-4">
        <div>
          <h3 className="text-xs font-bold text-[var(--mu)] uppercase tracking-wider mb-2">
            MikroTik RouterOS API কানেকশন সেটিংস
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <div>
              <label className="block text-[11px] font-bold text-[var(--tx)] mb-1">
                Protocol
              </label>
              <select
                value={protocol}
                onChange={(e) => {
                  const p = e.target.value as 'api' | 'rest';
                  setProtocol(p);
                  if (p === 'api') setPort('8728');
                  else setPort('80');
                }}
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs outline-none"
              >
                <option value="api">Binary Socket API (Port 8728 / 8729)</option>
                <option value="rest">RouterOS v7 REST API (Port 80 / 443)</option>
              </select>
            </div>

            <div className="flex items-center gap-2 pt-5">
              <input
                type="checkbox"
                id="sslCheckBridge"
                checked={useSsl}
                onChange={(e) => setUseSsl(e.target.checked)}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
              <label htmlFor="sslCheckBridge" className="text-xs text-[var(--tx)] cursor-pointer">
                Use SSL / TLS Encryption (Port 8729 / 443)
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-[var(--tx)] mb-1">
                Router IP / Host
              </label>
              <input
                type="text"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="192.168.88.1"
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs font-mono outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--tx)] mb-1">
                Port
              </label>
              <input
                type="text"
                value={port}
                onChange={(e) => setPort(e.target.value)}
                placeholder="8728"
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs font-mono outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--tx)] mb-1">
                API Username
              </label>
              <input
                type="text"
                value={user}
                onChange={(e) => setUser(e.target.value)}
                placeholder="admin"
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <div>
              <label className="block text-[11px] font-bold text-[var(--tx)] mb-1">
                API Password
              </label>
              <input
                type="password"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                placeholder="Router password"
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--tx)] mb-1">
                Bridge Security API Key (Optional)
              </label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="amena-secret-key-2026"
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs font-mono outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Shared-Router Co-Existence Protection Banner */}
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 mb-3">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <div className="flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                    Shared-Router Co-Existence Protection (অন্য পোর্টাল সুরক্ষা মোড)
                  </span>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-[var(--tx)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={safeSharedRouter}
                      onChange={(e) => setSafeSharedRouter(e.target.checked)}
                      className="w-4 h-4 rounded accent-emerald-600 cursor-pointer"
                    />
                    <span>{safeSharedRouter ? 'Safe Mode ON' : 'OFF'}</span>
                  </label>
                </div>
                <p className="text-[11px] text-[var(--mu)] leading-relaxed">
                  একই মাইক্রোটিকে আগে থেকে চালু থাকা অন্য বিলিং পোর্টালের ওপর কোনো ধরনের প্রভাব পড়বে না। Safe Mode চালু থাকলে পুরনো প্রোফাইল, স্ক্রিপ্ট, শিডিউলার বা অন্য পোর্টালের ইউজার সিক্রেট কখনো পরিবর্তন বা ডিজেবল হবে না; বিল পরিশোধ হলে শুধু নির্দিষ্ট গ্রাহকের লাইন (<code className="font-mono">disabled=no</code>) চালু হবে।
                </p>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              onClick={handleSaveRouterConfig}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs cursor-pointer transition-colors"
            >
              সেটিংস সংরক্ষণ করুন (Save Settings)
            </button>
          </div>
        </div>

        {/* Action Buttons */}
        <div>
          <span className="block text-xs font-bold text-[var(--tx)] mb-2">
            Router Operations
          </span>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleTestRouter}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl bg-[var(--bt)] hover:bg-[var(--bt)]/80 text-[var(--tx)] font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer border border-[var(--ln)]"
            >
              <Play className="w-3.5 h-3.5 text-blue-600" />
              <span>Test Router Connection</span>
            </button>

            <button
              onClick={handleCreateProfiles}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl bg-[var(--bt)] hover:bg-[var(--bt)]/80 text-[var(--tx)] font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer border border-[var(--ln)]"
            >
              <Layers className="w-3.5 h-3.5 text-purple-600" />
              <span>Create PPP Profiles</span>
            </button>

            <button
              onClick={handlePushAllClients}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl bg-[var(--bt)] hover:bg-[var(--bt)]/80 text-[var(--tx)] font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer border border-[var(--ln)]"
            >
              <Send className="w-3.5 h-3.5 text-emerald-600" />
              <span>Push All Clients</span>
            </button>

            <button
              onClick={handleRefreshOnline}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl bg-[var(--bt)] hover:bg-[var(--bt)]/80 text-[var(--tx)] font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer border border-[var(--ln)]"
            >
              <RefreshCw className="w-3.5 h-3.5 text-cyan-600" />
              <span>Refresh Online Status</span>
            </button>

            <button
              onClick={handleResetOperationalData}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl text-rose-600 hover:bg-rose-500/10 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer ml-auto"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Reset Operational Data</span>
            </button>
          </div>
        </div>

        {/* Output Console Log */}
        {outputLog && (
          <div className="mt-3">
            <span className="block text-[10px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
              Bridge Terminal Output
            </span>
            <pre className="p-3.5 rounded-xl bg-slate-900 text-emerald-400 font-mono text-xs whitespace-pre-wrap leading-relaxed border border-slate-800">
              {outputLog}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};
