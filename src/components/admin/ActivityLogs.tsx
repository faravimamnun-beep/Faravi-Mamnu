import React, { useMemo, useState } from 'react';
import { ActivityLog, DatabaseState, PortalMode } from '../../types';
import { tk } from '../../data/seed';
import { useFirebase } from '../../contexts/FirebaseContext';
import {
  Activity,
  CreditCard,
  UserPlus,
  LifeBuoy,
  RefreshCw,
  Server,
  ShieldCheck,
  Search,
  Download,
  Cloud,
  CheckCircle2,
  Filter,
  Clock,
} from 'lucide-react';

interface ActivityLogsProps {
  db: DatabaseState;
  portalMode: PortalMode;
  onShowToast: (msg: string) => void;
}

export const ActivityLogs: React.FC<ActivityLogsProps> = ({
  db,
  portalMode,
  onShowToast,
}) => {
  const { firebaseUser, cloudActivityLogs, syncPortalSnapshot, syncing, signInWithGoogle } = useFirebase();
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [dateFilter, setDateFilter] = useState<string>('');

  // Merge local DB activity logs with cloud Firestore activity logs cleanly
  const allLogs = useMemo(() => {
    const map = new Map<string, ActivityLog>();
    (cloudActivityLogs || []).forEach((item) => map.set(item.id, item));
    (db.ACT || []).forEach((item) => map.set(item.id, item));
    return Array.from(map.values()).sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
  }, [db.ACT, cloudActivityLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allLogs.filter((log) => {
      if (categoryFilter !== 'all' && log.category !== categoryFilter) return false;
      if (dateFilter && log.date !== dateFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.actor.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q) ||
        (log.targetId && log.targetId.toLowerCase().includes(q)) ||
        (log.targetName && log.targetName.toLowerCase().includes(q))
      );
    });
  }, [allLogs, categoryFilter, dateFilter, searchQuery]);

  const stats = useMemo(() => {
    return {
      total: allLogs.length,
      payments: allLogs.filter((l) => l.category === 'payment').length,
      clients: allLogs.filter((l) => l.category === 'client').length,
      tickets: allLogs.filter((l) => l.category === 'ticket').length,
    };
  }, [allLogs]);

  const handleExportJson = () => {
    try {
      const blob = new Blob([JSON.stringify(filteredLogs, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `amena-activity-logs-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onShowToast(`Exported ${filteredLogs.length} audit log records.`);
    } catch {
      onShowToast('Failed to export audit logs.');
    }
  };

  const handleCloudSync = async () => {
    try {
      if (!firebaseUser) {
        await signInWithGoogle();
      }
      await syncPortalSnapshot(db, portalMode);
      onShowToast('Activity logs & CRM state synced to Firebase Firestore!');
    } catch (e: any) {
      onShowToast(`Firebase Sync: ${e.message || 'Sign in required'}`);
    }
  };

  const categoryMeta: Record<
    ActivityLog['category'],
    { label: string; badge: string; icon: React.ComponentType<{ className?: string }> }
  > = {
    payment: {
      label: 'Payment',
      badge: 'bg-pink-500/15 text-pink-600 border-pink-500/20',
      icon: CreditCard,
    },
    client: {
      label: 'Client',
      badge: 'bg-blue-500/15 text-blue-600 border-blue-500/20',
      icon: UserPlus,
    },
    ticket: {
      label: 'Ticket',
      badge: 'bg-emerald-500/15 text-emerald-600 border-emerald-500/20',
      icon: LifeBuoy,
    },
    migration: {
      label: 'Migration',
      badge: 'bg-purple-500/15 text-purple-600 border-purple-500/20',
      icon: RefreshCw,
    },
    mikrotik: {
      label: 'MikroTik',
      badge: 'bg-amber-500/15 text-amber-600 border-amber-500/20',
      icon: Server,
    },
    system: {
      label: 'System',
      badge: 'bg-slate-500/15 text-slate-600 border-slate-500/20',
      icon: ShieldCheck,
    },
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue-600/10 text-blue-600 border border-blue-500/20">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[var(--tx)]">
              System Activity &amp; Audit Logs
            </h2>
            <div className="text-xs text-[var(--mu)]">
              Real-time audit history tracking payments, subscriber creations, and ticket resolutions
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleCloudSync}
            disabled={syncing}
            className="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/25 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all"
          >
            <Cloud className={`w-3.5 h-3.5 ${syncing ? 'animate-pulse' : ''}`} />
            <span>{syncing ? 'Syncing...' : firebaseUser ? 'Sync to Firestore' : 'Connect Google Cloud'}</span>
          </button>

          <button
            onClick={handleExportJson}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer transition-all"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
        </div>
      </div>

      {/* Audit Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3.5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
          <span className="text-[10px] font-bold text-[var(--mu)] uppercase block">Total Audit Events</span>
          <span className="text-2xl font-black text-[var(--tx)]">{stats.total}</span>
        </div>
        <div className="p-3.5 rounded-2xl bg-pink-500/10 border border-pink-500/20">
          <span className="text-[10px] font-bold text-pink-600 uppercase block">Payment Events</span>
          <span className="text-2xl font-black text-pink-700 dark:text-pink-300">{stats.payments}</span>
        </div>
        <div className="p-3.5 rounded-2xl bg-blue-500/10 border border-blue-500/20">
          <span className="text-[10px] font-bold text-blue-600 uppercase block">Client Events</span>
          <span className="text-2xl font-black text-blue-700 dark:text-blue-300">{stats.clients}</span>
        </div>
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
          <span className="text-[10px] font-bold text-emerald-600 uppercase block">Ticket Resolutions</span>
          <span className="text-2xl font-black text-emerald-700 dark:text-emerald-300">{stats.tickets}</span>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="p-3.5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { key: 'all', label: 'All Events' },
            { key: 'payment', label: 'Payments' },
            { key: 'client', label: 'Clients' },
            { key: 'ticket', label: 'Tickets' },
            { key: 'migration', label: 'Migrations' },
            { key: 'mikrotik', label: 'MikroTik' },
            { key: 'system', label: 'System' },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setCategoryFilter(tab.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                categoryFilter === tab.key
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-[var(--mu)] hover:text-[var(--tx)] hover:bg-[var(--bt)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[var(--mu)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search action, user, Bill ID..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs outline-none"
          />
          {dateFilter && (
            <button
              onClick={() => setDateFilter('')}
              className="text-xs font-bold text-rose-500 hover:underline cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Audit Timeline Table */}
      <div className="bg-[var(--cd)] rounded-2xl border border-[var(--ln)] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[var(--bt)] border-b border-[var(--ln)] text-[var(--mu)] font-bold uppercase tracking-wider text-[10px]">
                <th className="p-3">Timestamp</th>
                <th className="p-3">Category</th>
                <th className="p-3">Event Action</th>
                <th className="p-3">Actor</th>
                <th className="p-3">Target</th>
                <th className="p-3">Details</th>
                <th className="p-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)]">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-[var(--mu)]">
                    No activity logs match the current filters. Perform a billing, client, or ticket action to record audit history.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const meta = categoryMeta[log.category] || categoryMeta.system;
                  const Icon = meta.icon;
                  return (
                    <tr key={log.id} className="hover:bg-[var(--bt)]/50 transition-colors">
                      <td className="p-3 font-mono text-[11px] text-[var(--mu)] whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 opacity-60" />
                          {log.timestamp || log.date}
                        </span>
                      </td>
                      <td className="p-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badge}`}
                        >
                          <Icon className="w-3 h-3" />
                          {meta.label}
                        </span>
                      </td>
                      <td className="p-3 font-bold text-[var(--tx)]">{log.action}</td>
                      <td className="p-3 text-[var(--tx)] font-medium">{log.actor}</td>
                      <td className="p-3">
                        {log.targetName || log.targetId ? (
                          <div>
                            <span className="font-bold text-[var(--tx)] block">
                              {log.targetName || log.targetId}
                            </span>
                            {log.targetId && log.targetName && (
                              <span className="text-[10px] font-mono text-[var(--mu)]">
                                #{log.targetId}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[var(--mu)]">—</span>
                        )}
                      </td>
                      <td className="p-3 text-[var(--mu)] max-w-xs truncate" title={log.details}>
                        {log.details}
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-emerald-600">
                        {typeof log.amount === 'number' ? tk(log.amount) : '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
