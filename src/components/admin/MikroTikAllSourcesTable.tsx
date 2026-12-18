import React, { useState, useEffect, useMemo } from 'react';
import { DatabaseState, MikroTikActiveSession, MikroTikSecret } from '../../types';
import { tk } from '../../data/seed';
import {
  Server,
  Activity,
  Zap,
  Users,
  Key,
  Layers,
  Network,
  Search,
  RefreshCw,
  Sliders,
  Filter,
  CheckCircle,
  XCircle,
  Clock,
  Shield,
  Download,
  Upload,
  ArrowUpDown,
  Eye,
  X,
  Radio,
  ExternalLink,
  Laptop,
  Check,
  Palette,
  LayoutGrid,
  List,
} from 'lucide-react';

export interface SimpleQueueItem {
  id?: string;
  name: string;
  target?: string;
  maxLimit?: string;
  bytes?: string;
  packets?: string;
  disabled?: boolean;
}

export interface InterfaceItem {
  id?: string;
  name: string;
  type?: string;
  running?: boolean;
  disabled?: boolean;
  mtu?: number;
  rxBytes?: number;
  txBytes?: number;
}

interface MikroTikAllSourcesTableProps {
  db: DatabaseState;
  onShowToast: (msg: string) => void;
  onRefreshStats?: () => Promise<void>;
  defaultTab?: 'active' | 'secrets' | 'queues' | 'interfaces';
  embeddedInDashboard?: boolean;
}

type TabType = 'active' | 'secrets' | 'queues' | 'interfaces';
type ColorMode = 'emerald' | 'blue' | 'amber' | 'purple';
type ViewTemplate = 'table' | 'cards';

export const MikroTikAllSourcesTable: React.FC<MikroTikAllSourcesTableProps> = ({
  db,
  onShowToast,
  onRefreshStats,
  defaultTab = 'active',
  embeddedInDashboard = false,
}) => {
  const [activeTab, setActiveTab] = useState<TabType>(defaultTab);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled'>('all');
  const [colorMode, setColorMode] = useState<ColorMode>('emerald');
  const [viewTemplate, setViewTemplate] = useState<ViewTemplate>('table');
  const [autoRefreshInterval, setAutoRefreshInterval] = useState<number>(10); // seconds, 0 = paused

  const [loading, setLoading] = useState<boolean>(false);
  const [isReal, setIsReal] = useState<boolean>(false);

  // Data states
  const [activeSessions, setActiveSessions] = useState<MikroTikActiveSession[]>([]);
  const [secrets, setSecrets] = useState<MikroTikSecret[]>([]);
  const [queues, setQueues] = useState<SimpleQueueItem[]>([]);
  const [interfaces, setInterfaces] = useState<InterfaceItem[]>([]);

  // Selected item for Subscriber Inspection Modal
  const [inspectedItem, setInspectedItem] = useState<{
    type: 'session' | 'secret';
    data: any;
  } | null>(null);

  const [actionInProgress, setActionInProgress] = useState<string | null>(null);

  // Fetch all sources data from router backend
  const fetchAllSources = async () => {
    if (!db.set.mt.host) {
      setIsReal(false);
      setActiveSessions([]);
      setSecrets([]);
      setQueues([]);
      setInterfaces([]);
      return;
    }
    setLoading(true);
    try {
      const qs = `host=${encodeURIComponent(db.set.mt.host)}&port=${encodeURIComponent(
        db.set.mt.port || '8728'
      )}&user=${encodeURIComponent(db.set.mt.user || 'admin')}&pass=${encodeURIComponent(
        db.set.mt.pass || ''
      )}&protocol=${db.set.mt.protocol || 'api'}&useSsl=${db.set.mt.useSsl || false}`;

      const res = await fetch(`/api/mikrotik/all-sources?${qs}`);
      if (res.ok) {
        const data = await res.json();
        if (data.ok) {
          setIsReal(Boolean(data.isReal));
          setActiveSessions(data.activeSessions || []);
          setSecrets(data.secrets || []);
          setQueues(data.queues || []);
          setInterfaces(data.interfaces || []);
        }
      }
    } catch {
      setIsReal(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllSources();
  }, [db.set.mt.host, db.set.mt.port, db.set.mt.user, db.set.mt.pass, db.set.mt.protocol, db.set.mt.useSsl]);

  // Auto-refresh timer
  useEffect(() => {
    if (autoRefreshInterval <= 0) return;
    const interval = setInterval(fetchAllSources, autoRefreshInterval * 1000);
    return () => clearInterval(interval);
  }, [autoRefreshInterval, db.set.mt.host, db.set.mt.port, db.set.mt.user, db.set.mt.pass]);

  // Disconnect / Kick Session
  const handleKick = async (session: MikroTikActiveSession) => {
    if (!confirm(`Disconnect live PPPoE session for "${session.name}" (${session.address})?`)) {
      return;
    }
    setActionInProgress(session.name);
    try {
      const res = await fetch('/api/mikrotik/kick-session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: session.name,
          id: session.id,
          host: db.set.mt.host,
          port: Number(db.set.mt.port) || 8728,
          user: db.set.mt.user,
          pass: db.set.mt.pass,
          protocol: db.set.mt.protocol || 'api',
          useSsl: db.set.mt.useSsl || false,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        onShowToast(`Session for ${session.name} disconnected.`);
        fetchAllSources();
        if (onRefreshStats) onRefreshStats();
      } else {
        throw new Error(data.error || 'Failed to kick session');
      }
    } catch (e: any) {
      onShowToast(`Error: ${e.message}`);
    } finally {
      setActionInProgress(null);
    }
  };

  // Toggle Secret Enabled / Disabled
  const handleToggleSecret = async (secret: MikroTikSecret) => {
    const nextDisabled = !secret.disabled;
    const actionLabel = nextDisabled ? 'Disable' : 'Enable';
    if (!confirm(`${actionLabel} PPPoE Secret for user "${secret.name}" on MikroTik Router?`)) {
      return;
    }
    setActionInProgress(secret.name);
    try {
      const res = await fetch('/api/mikrotik/toggle-secret', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          user: secret.name,
          disabled: nextDisabled,
          host: db.set.mt.host,
          port: Number(db.set.mt.port) || 8728,
          mtUser: db.set.mt.user,
          pass: db.set.mt.pass,
          protocol: db.set.mt.protocol || 'api',
          useSsl: db.set.mt.useSsl || false,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        onShowToast(`Secret for ${secret.name} ${nextDisabled ? 'Disabled' : 'Enabled'}.`);
        fetchAllSources();
      } else {
        throw new Error(data.error || 'Failed to update secret');
      }
    } catch (e: any) {
      onShowToast(`Error: ${e.message}`);
    } finally {
      setActionInProgress(null);
    }
  };

  // Filtered lists
  const filteredActiveSessions = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return activeSessions.filter((s) => {
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        (s.address && s.address.toLowerCase().includes(q)) ||
        (s.callerId && s.callerId.toLowerCase().includes(q)) ||
        (s.service && s.service.toLowerCase().includes(q))
      );
    });
  }, [activeSessions, searchQuery]);

  const filteredSecrets = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return secrets.filter((s) => {
      if (statusFilter === 'active' && s.disabled) return false;
      if (statusFilter === 'disabled' && !s.disabled) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        (s.profile && s.profile.toLowerCase().includes(q)) ||
        (s.service && s.service.toLowerCase().includes(q)) ||
        (s.comment && s.comment.toLowerCase().includes(q))
      );
    });
  }, [secrets, searchQuery, statusFilter]);

  const filteredQueues = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return queues.filter((item) => {
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.target && item.target.toLowerCase().includes(q)) ||
        (item.maxLimit && item.maxLimit.toLowerCase().includes(q))
      );
    });
  }, [queues, searchQuery]);

  const filteredInterfaces = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return interfaces.filter((item) => {
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.type && item.type.toLowerCase().includes(q))
      );
    });
  }, [interfaces, searchQuery]);

  // Color Theme definitions
  const colorThemes: Record<
    ColorMode,
    {
      label: string;
      headerBg: string;
      activePill: string;
      badge: string;
      accentText: string;
      border: string;
    }
  > = {
    emerald: {
      label: 'Cyber Emerald',
      headerBg: 'from-emerald-700 via-teal-700 to-cyan-800',
      activePill: 'bg-emerald-500 text-white shadow-emerald-500/25',
      badge: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/25',
      accentText: 'text-emerald-500',
      border: 'border-emerald-500/30',
    },
    blue: {
      label: 'Royal Blue',
      headerBg: 'from-blue-700 via-indigo-700 to-sky-800',
      activePill: 'bg-blue-600 text-white shadow-blue-500/25',
      badge: 'bg-blue-500/15 text-blue-500 border-blue-500/25',
      accentText: 'text-blue-500',
      border: 'border-blue-500/30',
    },
    amber: {
      label: 'Amber Gold',
      headerBg: 'from-amber-600 via-orange-600 to-yellow-700',
      activePill: 'bg-amber-500 text-white shadow-amber-500/25',
      badge: 'bg-amber-500/15 text-amber-500 border-amber-500/25',
      accentText: 'text-amber-500',
      border: 'border-amber-500/30',
    },
    purple: {
      label: 'Neon Violet',
      headerBg: 'from-purple-700 via-fuchsia-700 to-pink-800',
      activePill: 'bg-purple-600 text-white shadow-purple-500/25',
      badge: 'bg-purple-500/15 text-purple-500 border-purple-500/25',
      accentText: 'text-purple-500',
      border: 'border-purple-500/30',
    },
  };

  const currentTheme = colorThemes[colorMode];

  return (
    <div className={`space-y-4 ${embeddedInDashboard ? '' : 'max-w-6xl mx-auto'}`}>
      {/* Top Header Card with Premium Color Mode Accent */}
      <div
        className={`p-4 sm:p-5 rounded-3xl text-white shadow-lg bg-gradient-to-r ${currentTheme.headerBg} border border-white/10`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-white/15 backdrop-blur-xs border border-white/20 shadow-xs">
              <Server className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-white/20 border border-white/25">
                  MikroTik API Protocol Access
                </span>
                <span className="text-[11px] text-white/90">
                  {isReal
                    ? 'Live Hardware Connected'
                    : db.set.mt.host
                    ? 'Router Offline / Unreachable'
                    : 'Configure Router in Connection Settings'}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-black tracking-tight mt-0.5">
                All Source Show Table &amp; Advanced Options
              </h2>
            </div>
          </div>

          {/* Quick Actions & Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Color Mode Switcher */}
            <div className="flex items-center gap-1 bg-black/25 backdrop-blur-xs p-1 rounded-xl border border-white/15">
              {(Object.keys(colorThemes) as ColorMode[]).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setColorMode(mode)}
                  className={`w-5 h-5 rounded-lg transition-transform ${
                    mode === 'emerald'
                      ? 'bg-emerald-400'
                      : mode === 'blue'
                      ? 'bg-blue-400'
                      : mode === 'amber'
                      ? 'bg-amber-400'
                      : 'bg-purple-400'
                  } ${colorMode === mode ? 'scale-110 ring-2 ring-white' : 'opacity-60 hover:opacity-100'}`}
                  title={`Switch to ${colorThemes[mode].label} theme`}
                />
              ))}
            </div>

            {/* View Template Toggle (Table vs Cards) */}
            <div className="flex items-center bg-black/25 backdrop-blur-xs p-1 rounded-xl border border-white/15">
              <button
                onClick={() => setViewTemplate('table')}
                className={`p-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewTemplate === 'table' ? 'bg-white text-slate-900 shadow-xs' : 'text-white/80 hover:text-white'
                }`}
                title="Detailed Data Table Template"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewTemplate('cards')}
                className={`p-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewTemplate === 'cards' ? 'bg-white text-slate-900 shadow-xs' : 'text-white/80 hover:text-white'
                }`}
                title="Interactive Subscriber Card Template"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>

            {/* Refresh Button */}
            <button
              onClick={fetchAllSources}
              disabled={loading}
              className="px-3 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 backdrop-blur-xs text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer border border-white/20"
              title="Poll Router now"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">রিফ্রেশ</span>
            </button>
          </div>
        </div>

        {/* Telemetry Summary Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4 pt-3.5 border-t border-white/15 text-xs">
          <div className="bg-black/20 backdrop-blur-xs p-2.5 rounded-2xl border border-white/10">
            <span className="text-[10px] text-white/70 block uppercase font-bold">1. Active PPPoE</span>
            <span className="text-base font-black text-white">{activeSessions.length} Online</span>
          </div>
          <div className="bg-black/20 backdrop-blur-xs p-2.5 rounded-2xl border border-white/10">
            <span className="text-[10px] text-white/70 block uppercase font-bold">2. PPP Secrets</span>
            <span className="text-base font-black text-white">{secrets.length} Configured</span>
          </div>
          <div className="bg-black/20 backdrop-blur-xs p-2.5 rounded-2xl border border-white/10">
            <span className="text-[10px] text-white/70 block uppercase font-bold">3. Simple Queues</span>
            <span className="text-base font-black text-white">{queues.length} Rate Limits</span>
          </div>
          <div className="bg-black/20 backdrop-blur-xs p-2.5 rounded-2xl border border-white/10">
            <span className="text-[10px] text-white/70 block uppercase font-bold">4. Interfaces</span>
            <span className="text-base font-black text-white">{interfaces.length} Ports/VLANs</span>
          </div>
        </div>
      </div>

      {/* Tabs & Filter Bar */}
      <div className="p-3.5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs flex flex-wrap items-center justify-between gap-3">
        {/* Source Table Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setActiveTab('active')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'active'
                ? currentTheme.activePill
                : 'text-[var(--mu)] hover:text-[var(--tx)] hover:bg-[var(--bt)]'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Active Sessions ({activeSessions.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('secrets')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'secrets'
                ? currentTheme.activePill
                : 'text-[var(--mu)] hover:text-[var(--tx)] hover:bg-[var(--bt)]'
            }`}
          >
            <Key className="w-3.5 h-3.5" />
            <span>PPP Secrets ({secrets.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('queues')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'queues'
                ? currentTheme.activePill
                : 'text-[var(--mu)] hover:text-[var(--tx)] hover:bg-[var(--bt)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Simple Queues ({queues.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('interfaces')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'interfaces'
                ? currentTheme.activePill
                : 'text-[var(--mu)] hover:text-[var(--tx)] hover:bg-[var(--bt)]'
            }`}
          >
            <Network className="w-3.5 h-3.5" />
            <span>Interfaces ({interfaces.length})</span>
          </button>
        </div>

        {/* Search & Filter Options */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Search box */}
          <div className="relative min-w-[200px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[var(--mu)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search user, IP, MAC..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Auto Refresh dropdown */}
          <select
            value={autoRefreshInterval}
            onChange={(e) => setAutoRefreshInterval(Number(e.target.value))}
            className="px-2.5 py-1.5 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs font-semibold outline-none"
            title="Auto-refresh interval"
          >
            <option value="5">Live 5s</option>
            <option value="10">Auto 10s</option>
            <option value="30">Auto 30s</option>
            <option value="0">Manual</option>
          </select>
        </div>
      </div>

      {/* Content Section: Table View vs Card Template View */}
      {viewTemplate === 'table' ? (
        /* ============================================================ */
        /* 1. DATA GRID TABLE TEMPLATE                                  */
        /* ============================================================ */
        <div className="bg-[var(--cd)] rounded-2xl border border-[var(--ln)] shadow-xs overflow-hidden">
          {/* TAB 1: ACTIVE SESSIONS */}
          {activeTab === 'active' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--bt)] border-b border-[var(--ln)] text-[var(--mu)] font-bold uppercase tracking-wider text-[11px]">
                    <th className="p-3">PPPoE User</th>
                    <th className="p-3">IP Address</th>
                    <th className="p-3">MAC / Caller ID</th>
                    <th className="p-3">Session Uptime</th>
                    <th className="p-3">Traffic (Down / Up)</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ln)]">
                  {filteredActiveSessions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-[var(--mu)]">
                        {loading
                          ? 'রাউটার থেকে সেশন লোড হচ্ছে...'
                          : !db.set.mt.host
                          ? 'Connect your MikroTik router in Router Settings to load real-time sessions, secrets, queues & interfaces.'
                          : 'কোনো অ্যাক্টিভ PPPoE সেশন পাওয়া যায়নি।'}
                      </td>
                    </tr>
                  ) : (
                    filteredActiveSessions.map((session) => (
                      <tr
                        key={session.id || session.name}
                        className="hover:bg-[var(--bt)]/60 transition-colors"
                      >
                        <td className="p-3 font-bold text-[var(--tx)]">
                          <button
                            onClick={() => setInspectedItem({ type: 'session', data: session })}
                            className="text-left font-black hover:text-blue-600 transition-colors cursor-pointer flex items-center gap-1.5"
                          >
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            <span>{session.name}</span>
                          </button>
                        </td>
                        <td className="p-3 font-mono text-[var(--tx)]">{session.address || '—'}</td>
                        <td className="p-3 font-mono text-[var(--mu)]">{session.callerId || '—'}</td>
                        <td className="p-3 text-[var(--tx)] flex items-center gap-1 mt-2">
                          <Clock className="w-3 h-3 text-[var(--mu)]" />
                          <span>{session.uptime || 'just now'}</span>
                        </td>
                        <td className="p-3 font-mono text-xs">
                          <span className="text-emerald-600 font-bold">
                            ↓ {((session.bytesOut || 0) / 1024 / 1024).toFixed(1)} MB
                          </span>{' '}
                          / <span className="text-blue-600">↑ {((session.bytesIn || 0) / 1024 / 1024).toFixed(1)} MB</span>
                        </td>
                        <td className="p-3 text-right">
                          <button
                            onClick={() => handleKick(session)}
                            disabled={actionInProgress === session.name}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 font-bold text-[11px] transition-all cursor-pointer inline-flex items-center gap-1 border border-rose-500/20"
                            title="Disconnect this active PPPoE session from MikroTik"
                          >
                            <Zap className="w-3 h-3" />
                            <span>Kick</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 2: PPP SECRETS */}
          {activeTab === 'secrets' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--bt)] border-b border-[var(--ln)] text-[var(--mu)] font-bold uppercase tracking-wider text-[11px]">
                    <th className="p-3">Username</th>
                    <th className="p-3">Profile (Plan)</th>
                    <th className="p-3">Service</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Password</th>
                    <th className="p-3 text-right">Control Toggle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ln)]">
                  {filteredSecrets.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-[var(--mu)]">
                        কোনো সিক্রেট রেকর্ড পাওয়া যায়নি।
                      </td>
                    </tr>
                  ) : (
                    filteredSecrets.map((secret) => (
                      <tr
                        key={secret.name}
                        className="hover:bg-[var(--bt)]/60 transition-colors"
                      >
                        <td className="p-3 font-bold text-[var(--tx)]">
                          <button
                            onClick={() => setInspectedItem({ type: 'secret', data: secret })}
                            className="font-black hover:text-blue-600 cursor-pointer flex items-center gap-1.5"
                          >
                            <Key className="w-3.5 h-3.5 text-[var(--mu)]" />
                            <span>{secret.name}</span>
                          </button>
                        </td>
                        <td className="p-3 font-semibold text-[var(--tx)]">{secret.profile || 'default'}</td>
                        <td className="p-3 uppercase text-[var(--mu)]">{secret.service || 'pppoe'}</td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              secret.disabled
                                ? 'bg-rose-500/10 text-rose-600 border-rose-500/20'
                                : 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                            }`}
                          >
                            {secret.disabled ? 'Disabled' : 'Enabled'}
                          </span>
                        </td>
                        <td className="p-3 font-mono text-[var(--mu)]">
                          {secret.password ? '••••••••' : '(none)'}
                        </td>
                        <td className="p-3 text-right">
                          <button
                            onClick={() => handleToggleSecret(secret)}
                            disabled={actionInProgress === secret.name}
                            className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer border ${
                              secret.disabled
                                ? 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 border-emerald-500/20'
                                : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 border-rose-500/20'
                            }`}
                          >
                            {secret.disabled ? 'Enable Secret' : 'Disable Secret'}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 3: SIMPLE QUEUES */}
          {activeTab === 'queues' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--bt)] border-b border-[var(--ln)] text-[var(--mu)] font-bold uppercase tracking-wider text-[11px]">
                    <th className="p-3">Queue Name</th>
                    <th className="p-3">Target IP / User</th>
                    <th className="p-3">Max Bandwidth Limit (Upload/Download)</th>
                    <th className="p-3">Bytes / Packets</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ln)]">
                  {filteredQueues.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-[var(--mu)]">
                        কোনো সিম্পল কিউ রেকর্ড পাওয়া যায়নি।
                      </td>
                    </tr>
                  ) : (
                    filteredQueues.map((q) => (
                      <tr key={q.name} className="hover:bg-[var(--bt)]/60 transition-colors">
                        <td className="p-3 font-bold text-[var(--tx)] flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-blue-500" />
                          <span>{q.name}</span>
                        </td>
                        <td className="p-3 font-mono text-[var(--tx)]">{q.target || 'any'}</td>
                        <td className="p-3 font-mono font-bold text-emerald-600">{q.maxLimit || 'unlimited'}</td>
                        <td className="p-3 font-mono text-[var(--mu)]">{q.bytes || '0/0'}</td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600">
                            Active
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 4: INTERFACES */}
          {activeTab === 'interfaces' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--bt)] border-b border-[var(--ln)] text-[var(--mu)] font-bold uppercase tracking-wider text-[11px]">
                    <th className="p-3">Interface Name</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Link Status</th>
                    <th className="p-3">MTU</th>
                    <th className="p-3">Traffic (Rx / Tx)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ln)]">
                  {filteredInterfaces.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-[var(--mu)]">
                        কোনো ইন্টারফেস পাওয়া যায়নি।
                      </td>
                    </tr>
                  ) : (
                    filteredInterfaces.map((iface) => (
                      <tr key={iface.name} className="hover:bg-[var(--bt)]/60 transition-colors">
                        <td className="p-3 font-bold text-[var(--tx)] flex items-center gap-1.5">
                          <Network className="w-3.5 h-3.5 text-cyan-600" />
                          <span>{iface.name}</span>
                        </td>
                        <td className="p-3 uppercase text-[var(--mu)]">{iface.type || 'ether'}</td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              iface.running
                                ? 'bg-emerald-500/10 text-emerald-600'
                                : 'bg-slate-500/10 text-slate-500'
                            }`}
                          >
                            {iface.running ? 'Running (Up)' : 'Down'}
                          </span>
                        </td>
                        <td className="p-3 font-mono text-[var(--tx)]">{iface.mtu || 1500}</td>
                        <td className="p-3 font-mono text-xs">
                          ↓ {((iface.rxBytes || 0) / 1024 / 1024).toFixed(1)} MB / ↑{' '}
                          {((iface.txBytes || 0) / 1024 / 1024).toFixed(1)} MB
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* ============================================================ */
        /* 2. SUBSCRIBER CARD TEMPLATE ("userr view Templet")            */
        /* ============================================================ */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {activeTab === 'active' &&
            filteredActiveSessions.map((session) => (
              <div
                key={session.id || session.name}
                className="p-4 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] hover:border-blue-500/50 shadow-xs hover:shadow-md transition-all space-y-3 cursor-pointer group"
                onClick={() => setInspectedItem({ type: 'session', data: session })}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white font-black text-xs flex items-center justify-center shadow-xs">
                      {session.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="font-extrabold text-sm text-[var(--tx)] group-hover:text-blue-600 transition-colors">
                        {session.name}
                      </div>
                      <div className="text-[10px] text-[var(--mu)] font-mono">{session.address || '0.0.0.0'}</div>
                    </div>
                  </div>

                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-500 border border-emerald-500/25 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>ONLINE</span>
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-[var(--bt)] space-y-1 text-[11px] font-mono">
                  <div className="flex justify-between text-[var(--mu)]">
                    <span>MAC:</span>
                    <span className="text-[var(--tx)] font-bold">{session.callerId || 'Unknown'}</span>
                  </div>
                  <div className="flex justify-between text-[var(--mu)]">
                    <span>Uptime:</span>
                    <span className="text-[var(--tx)] font-bold">{session.uptime}</span>
                  </div>
                  <div className="flex justify-between text-[var(--mu)]">
                    <span>Downloaded:</span>
                    <span className="text-emerald-600 font-bold">
                      {((session.bytesOut || 0) / 1024 / 1024).toFixed(1)} MB
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] font-semibold text-[var(--mu)]">
                    Tap to inspect full template
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleKick(session);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 font-bold text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Zap className="w-3 h-3" />
                    <span>Kick</span>
                  </button>
                </div>
              </div>
            ))}

          {activeTab === 'secrets' &&
            filteredSecrets.map((secret) => (
              <div
                key={secret.name}
                className="p-4 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] hover:border-blue-500/50 shadow-xs hover:shadow-md transition-all space-y-3 cursor-pointer group"
                onClick={() => setInspectedItem({ type: 'secret', data: secret })}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 text-white font-black text-xs flex items-center justify-center shadow-xs">
                      <Key className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-extrabold text-sm text-[var(--tx)] group-hover:text-blue-600 transition-colors">
                        {secret.name}
                      </div>
                      <div className="text-[10px] text-[var(--mu)]">{secret.profile || 'Profile Default'}</div>
                    </div>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                      secret.disabled
                        ? 'bg-rose-500/15 text-rose-500 border-rose-500/25'
                        : 'bg-emerald-500/15 text-emerald-500 border-emerald-500/25'
                    }`}
                  >
                    {secret.disabled ? 'DISABLED' : 'ACTIVE'}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-[var(--bt)] space-y-1 text-[11px]">
                  <div className="flex justify-between text-[var(--mu)]">
                    <span>Service:</span>
                    <span className="text-[var(--tx)] font-bold uppercase">{secret.service || 'pppoe'}</span>
                  </div>
                  <div className="flex justify-between text-[var(--mu)]">
                    <span>Profile:</span>
                    <span className="text-[var(--tx)] font-bold">{secret.profile}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] font-semibold text-[var(--mu)]">
                    Tap to view template
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleSecret(secret);
                    }}
                    className={`px-2.5 py-1 rounded-lg font-bold text-xs cursor-pointer border ${
                      secret.disabled
                        ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                        : 'bg-rose-500/10 text-rose-600 border-rose-500/20'
                    }`}
                  >
                    {secret.disabled ? 'Enable' : 'Disable'}
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* Subscriber Full Diagnostic Inspection Modal */}
      {inspectedItem && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-3">
          <div className="bg-[var(--cd)] border border-[var(--ln)] rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden animate-scale-up">
            {/* Header */}
            <div className={`p-4 sm:p-5 text-white bg-gradient-to-r ${currentTheme.headerBg} flex items-center justify-between`}>
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-2xl bg-white/20">
                  <Server className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base">
                    MikroTik Subscriber Template: {inspectedItem.data.name}
                  </h3>
                  <p className="text-[11px] text-white/80">
                    RouterOS Hardware Binding &amp; Rate Telemetry
                  </p>
                </div>
              </div>
              <button
                onClick={() => setInspectedItem(null)}
                className="p-1 rounded-full hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 text-xs text-[var(--tx)]">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-2xl bg-[var(--bt)]">
                  <span className="text-[10px] text-[var(--mu)] block font-bold">SUBSCRIBER LOGIN ID</span>
                  <span className="font-mono font-black text-sm text-[var(--tx)]">
                    {inspectedItem.data.name}
                  </span>
                </div>
                <div className="p-3 rounded-2xl bg-[var(--bt)]">
                  <span className="text-[10px] text-[var(--mu)] block font-bold">ROUTER PROTOCOL</span>
                  <span className="font-bold text-sm text-blue-600">
                    {db.set.mt.protocol === 'rest' ? 'REST API (v7)' : 'Binary Socket API'}
                  </span>
                </div>
              </div>

              {inspectedItem.type === 'session' ? (
                <div className="space-y-2 p-3.5 rounded-2xl border border-[var(--ln)] bg-[var(--bg)] font-mono text-xs">
                  <div className="flex justify-between py-1 border-b border-[var(--ln)]">
                    <span className="text-[var(--mu)]">IP Address:</span>
                    <span className="font-bold">{inspectedItem.data.address}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[var(--ln)]">
                    <span className="text-[var(--mu)]">Caller ID (MAC):</span>
                    <span className="font-bold">{inspectedItem.data.callerId}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[var(--ln)]">
                    <span className="text-[var(--mu)]">Session Uptime:</span>
                    <span className="font-bold">{inspectedItem.data.uptime}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[var(--ln)]">
                    <span className="text-[var(--mu)]">Bytes Downloaded:</span>
                    <span className="font-bold text-emerald-600">
                      {((inspectedItem.data.bytesOut || 0) / 1024 / 1024).toFixed(2)} MB
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-[var(--mu)]">Bytes Uploaded:</span>
                    <span className="font-bold text-blue-600">
                      {((inspectedItem.data.bytesIn || 0) / 1024 / 1024).toFixed(2)} MB
                    </span>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 p-3.5 rounded-2xl border border-[var(--ln)] bg-[var(--bg)] font-mono text-xs">
                  <div className="flex justify-between py-1 border-b border-[var(--ln)]">
                    <span className="text-[var(--mu)]">Assigned Profile:</span>
                    <span className="font-bold">{inspectedItem.data.profile || 'default'}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[var(--ln)]">
                    <span className="text-[var(--mu)]">PPP Service:</span>
                    <span className="font-bold uppercase">{inspectedItem.data.service || 'pppoe'}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[var(--ln)]">
                    <span className="text-[var(--mu)]">Secret Status:</span>
                    <span className={`font-bold ${inspectedItem.data.disabled ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {inspectedItem.data.disabled ? 'Disabled (Expired)' : 'Active (Enabled)'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-[var(--mu)]">Comment:</span>
                    <span>{inspectedItem.data.comment || 'Amena FTTH Client'}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-[var(--ln)] bg-[var(--bt)] flex justify-between items-center">
              {inspectedItem.type === 'session' ? (
                <button
                  onClick={() => {
                    handleKick(inspectedItem.data);
                    setInspectedItem(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <Zap className="w-4 h-4" />
                  <span>Disconnect Live Session</span>
                </button>
              ) : (
                <button
                  onClick={() => {
                    handleToggleSecret(inspectedItem.data);
                    setInspectedItem(null);
                  }}
                  className={`px-4 py-2 rounded-xl text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm ${
                    inspectedItem.data.disabled ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  <span>{inspectedItem.data.disabled ? 'Enable Secret' : 'Disable Secret'}</span>
                </button>
              )}

              <button
                onClick={() => setInspectedItem(null)}
                className="px-4 py-2 rounded-xl bg-[var(--cd)] border border-[var(--ln)] text-xs font-semibold text-[var(--tx)] hover:bg-[var(--bt)] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
