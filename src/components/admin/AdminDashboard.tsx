import React, { useState, useEffect, useMemo } from 'react';
import { DatabaseState, AuthSession, MikroTikStats, MikroTikActiveSession } from '../../types';
import { tk, addDays, T0, LM } from '../../data/seed';
import { MikroTikQuickModal } from './MikroTikQuickModal';
import { PWAInstallButton } from '../PWAInstallButton';
import { MikroTikAllSourcesTable } from './MikroTikAllSourcesTable';
import { useFirebase } from '../../contexts/FirebaseContext';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import {
  Users,
  CheckCircle,
  Wifi,
  AlertTriangle,
  Clock,
  XCircle,
  Hourglass,
  UserPlus,
  Activity,
  TrendingUp,
  Settings,
  Layers,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Cloud,
  LifeBuoy,
  MapPin,
  Map as MapIcon,
  Send,
  Wallet,
} from 'lucide-react';

interface AdminDashboardProps {
  db: DatabaseState;
  session: AuthSession;
  userName: string;
  onNavigate: (hash: string) => void;
  mikrotikStatus: MikroTikStats | null;
  mikrotikBridgeOnline: boolean;
  onSelectClient: (clientId: string) => void;
  onQuickAddClient?: () => void;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
  onPollMikrotik: () => Promise<void>;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  db,
  session,
  userName,
  onNavigate,
  mikrotikStatus,
  mikrotikBridgeOnline,
  onSelectClient,
  onQuickAddClient,
  onUpdateDb,
  onShowToast,
  onPollMikrotik,
}) => {
  const isReseller = session.type === 'rs';
  const { firebaseUser, syncing, lastSyncedAt, signInWithGoogle, syncPortalSnapshot } = useFirebase();

  const [showRouterModal, setShowRouterModal] = useState<boolean>(false);
  const [showAllSourcesPanel, setShowAllSourcesPanel] = useState<boolean>(true);
  const [liveSessions, setLiveSessions] = useState<MikroTikActiveSession[]>([]);

  const fetchLiveSessions = async () => {
    if (!db.set.mt.host) {
      setLiveSessions([]);
      return;
    }
    try {
      const res = await fetch(
        `/api/mikrotik/live?host=${encodeURIComponent(db.set.mt.host)}&port=${db.set.mt.port}&user=${encodeURIComponent(
          db.set.mt.user
        )}&pass=${encodeURIComponent(db.set.mt.pass)}&protocol=${db.set.mt.protocol || 'api'}&useSsl=${
          db.set.mt.useSsl || false
        }`
      );
      if (res.ok) {
        const data = await res.json();
        if (data.ok && Array.isArray(data.activeSessions)) {
          setLiveSessions(data.activeSessions);
        } else {
          setLiveSessions([]);
        }
      }
    } catch {
      // ignore transient polling errors
    }
  };

  useEffect(() => {
    fetchLiveSessions();
    const interval = setInterval(fetchLiveSessions, 15000);
    return () => clearInterval(interval);
  }, [db.set.mt.host, db.set.mt.port, db.set.mt.user, db.set.mt.pass, db.set.mt.protocol, db.set.mt.useSsl]);

  const clients = isReseller
    ? db.CL.filter((c) => c.rs === session.id)
    : db.CL;

  const transactions = isReseller
    ? db.TX.filter((t) => t.rs === session.id)
    : db.TX;

  // Filters
  const totalCount = clients.length;
  const registeredCount = clients.filter((c) => c.st === 'Active').length;
  const onlineCount = clients.filter((c) => c.st === 'Active' && c.conn === 'Online').length;
  const expiredCount = clients.filter((c) => c.st === 'Expired').length;
  const zoneRegisteredCount = clients.filter((c) => Boolean(c.zone)).length;
  const exp7Count = clients.filter((c) => c.exp >= T0 && c.exp <= addDays(T0, 7)).length;
  const last7Count = clients.filter((c) => c.exp < T0 && c.exp >= addDays(T0, -7)).length;
  const todayCount = clients.filter((c) => c.exp === T0).length;
  const newThisMonthCount = clients.filter((c) => c.cr.slice(0, 7) === T0.slice(0, 7)).length;
  const areaOltRegisteredCount = clients.filter((c) => Boolean(c.oltName || c.oltIp)).length;

  // Pending payments
  const pendingPayments = (db.PAY || []).filter((p) => p.status === 'Pending');

  // Greeting
  const hr = new Date().getHours();
  const greeting = hr < 12 ? 'Good Morning' : hr < 17 ? 'Good Afternoon' : 'Good Evening';

  // Balances
  const myResellerRecord = isReseller ? db.RS.find((r) => r.id === session.id) : null;
  const todayTransactions = transactions.filter((t) => t.date === T0 && t.type !== 'Renewal');
  const directCollectionTotal = db.TX.filter((t) => t.rs === 'admin' && t.type === 'Client Top-up').reduce(
    (acc, t) => acc + t.amount,
    0
  );

  const balancesList = isReseller
    ? [
        { id: 'mine', label: 'My Balance', amount: myResellerRecord?.bal || 0, bg: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400' },
        { id: 'cl', label: 'My Clients Wallet', amount: clients.reduce((acc, c) => acc + c.bal, 0), bg: 'bg-blue-500/10 border-blue-500/20 text-blue-700 dark:text-blue-400' },
        { id: 'ren', label: 'Renewal Sales', amount: transactions.filter((t) => t.type === 'Renewal').reduce((acc, t) => acc + t.amount, 0), bg: 'bg-purple-500/10 border-purple-500/20 text-purple-700 dark:text-purple-400' },
        { id: 'today', label: 'Today Top-ups', amount: todayTransactions.reduce((acc, t) => acc + t.amount, 0), bg: 'bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-400' },
      ]
    : [
        { id: 'admin', label: 'Direct Collection', amount: directCollectionTotal, bg: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400' },
        { id: 'rs', label: 'Reseller Balances', amount: db.RS.reduce((acc, r) => acc + r.bal, 0), bg: 'bg-blue-500/10 border-blue-500/20 text-blue-700 dark:text-blue-400' },
        { id: 'cl', label: 'Client Wallets', amount: db.CL.reduce((acc, c) => acc + c.bal, 0), bg: 'bg-cyan-500/10 border-cyan-500/20 text-cyan-700 dark:text-cyan-400' },
        { id: 'ren', label: 'Renewal Revenue', amount: db.TX.filter((t) => t.type === 'Renewal').reduce((acc, t) => acc + t.amount, 0), bg: 'bg-purple-500/10 border-purple-500/20 text-purple-700 dark:text-purple-400' },
        { id: 'today', label: 'Today Collection', amount: todayTransactions.reduce((acc, t) => acc + t.amount, 0), bg: 'bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-400' },
        { id: 'due', label: 'Due (Expired)', amount: db.CL.filter((c) => c.st === 'Expired').reduce((acc, c) => acc + (db.PK.find((p) => p.name === c.pkg)?.price || 0), 0), bg: 'bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-400' },
        { id: 'pop', label: 'POP Balances', amount: db.PO.reduce((acc, p) => acc + p.bal, 0), bg: 'bg-teal-500/10 border-teal-500/20 text-teal-700 dark:text-teal-400' },
        { id: 'rec', label: 'Reseller Recharges', amount: db.TX.filter((t) => t.type === 'Reseller Recharge').reduce((acc, t) => acc + t.amount, 0), bg: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400' },
      ];

  // 30-Day Daily Billing Trends for Recharts
  const dailyBilling30d = useMemo(() => {
    const start30 = addDays(T0, -29);
    const dayTotals = new Map<string, { renewals: number; topups: number }>();
    for (let i = 29; i >= 0; i--) {
      dayTotals.set(addDays(T0, -i), { renewals: 0, topups: 0 });
    }

    transactions.forEach((tx) => {
      if (tx.date >= start30 && tx.date <= T0) {
        const entry = dayTotals.get(tx.date) || { renewals: 0, topups: 0 };
        if (tx.type === 'Renewal') {
          entry.renewals += tx.amount;
        } else {
          entry.topups += tx.amount;
        }
        dayTotals.set(tx.date, entry);
      }
    });

    return Array.from(dayTotals.entries()).map(([date, vals]) => ({
      date: date.slice(5),
      fullDate: date,
      Renewals: vals.renewals,
      Collections: vals.topups,
      Total: vals.renewals + vals.topups,
    }));
  }, [transactions]);

  // 30-Day Support Ticket Distribution for Recharts
  const ticketDist30d = useMemo(() => {
    const start30 = addDays(T0, -29);
    const allTickets = isReseller
      ? (db.TK || []).filter((t) => t.rs === session.id)
      : db.TK || [];
    const recentTickets = allTickets.filter((t) => t.date >= start30 || t.status === 'Open' || t.status === 'In Progress');

    const counts: Record<string, number> = {
      Open: 0,
      'In Progress': 0,
      Resolved: 0,
      Closed: 0,
    };

    recentTickets.forEach((t) => {
      counts[t.status] = (counts[t.status] || 0) + 1;
    });

    return [
      { name: 'Open', value: counts.Open, color: '#ef4444' },
      { name: 'In Progress', value: counts['In Progress'], color: '#f59e0b' },
      { name: 'Resolved', value: counts.Resolved, color: '#10b981' },
      { name: 'Closed', value: counts.Closed, color: '#64748b' },
    ];
  }, [db.TK, isReseller, session.id]);

  const totalTickets30d = ticketDist30d.reduce((acc, d) => acc + d.value, 0);

  const handleCloudSync = async () => {
    try {
      if (!firebaseUser) {
        await signInWithGoogle();
      }
      await syncPortalSnapshot(db, 'live');
      onShowToast('Live CRM data synced to Firebase Firestore!');
    } catch (e: any) {
      onShowToast(`Firebase Sync: ${e.message || 'Sign in required'}`);
    }
  };

  // Recent clients
  const recentClients = [...clients]
    .sort((a, b) => (a.cr < b.cr ? 1 : -1))
    .slice(0, 8);

  const companyLogo = db.set.logo || LM;
  const companyTitle = db.set.companyName || 'AMENA HOLDINGS (ISP)';
  const heroBalance = isReseller ? (myResellerRecord?.bal || 0) : directCollectionTotal;

  const kpiCards = [
    {
      key: 'all',
      label: 'Total Clients',
      count: totalCount,
      icon: Users,
      cardBg: 'bg-[var(--k0)]',
      iconBox: 'bg-blue-500/15 text-blue-600',
    },
    {
      key: 'active',
      label: 'Registered Clients',
      count: registeredCount,
      icon: CheckCircle,
      cardBg: 'bg-[var(--k1)]',
      iconBox: 'bg-emerald-500/15 text-emerald-600',
    },
    {
      key: 'online',
      label: 'Online Clients',
      count: onlineCount,
      icon: Wifi,
      cardBg: 'bg-[var(--k2)]',
      iconBox: 'bg-cyan-500/15 text-cyan-600',
    },
    {
      key: 'expired',
      label: 'Renewal Failed',
      count: expiredCount,
      icon: AlertTriangle,
      cardBg: 'bg-[var(--k3)]',
      iconBox: 'bg-rose-500/15 text-rose-600',
    },
    {
      key: 'all',
      navHash: '#zone',
      label: 'Zone Registered Clients',
      count: zoneRegisteredCount,
      icon: MapIcon,
      cardBg: 'bg-[var(--k4)]',
      iconBox: 'bg-violet-500/15 text-violet-600',
    },
    {
      key: 'exp7',
      label: 'Expiring in Next 7 Days',
      count: exp7Count,
      icon: Clock,
      cardBg: 'bg-[var(--k5)]',
      iconBox: 'bg-amber-500/15 text-amber-600',
    },
    {
      key: 'last7',
      label: 'Expired in Last 7 Days',
      count: last7Count,
      icon: XCircle,
      cardBg: 'bg-[var(--k3)]',
      iconBox: 'bg-rose-500/15 text-rose-600',
    },
    {
      key: 'new',
      label: 'New Clients This Month',
      count: newThisMonthCount,
      icon: UserPlus,
      cardBg: 'bg-[var(--k1)]',
      iconBox: 'bg-emerald-500/15 text-emerald-600',
    },
    {
      key: 'today',
      label: 'Today Expired',
      count: todayCount,
      icon: Hourglass,
      cardBg: 'bg-[var(--k3)]',
      iconBox: 'bg-rose-500/15 text-rose-600',
    },
    {
      key: 'all',
      navHash: '#net/olt',
      label: 'Area / OLT Registered',
      count: areaOltRegisteredCount,
      icon: MapPin,
      cardBg: 'bg-[var(--k2)]',
      iconBox: 'bg-teal-500/15 text-teal-600',
    },
  ];

  return (
    <div className="space-y-4">
      {/* Organic Area Dashboard Breadcrumb + Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <div className="flex items-center gap-2 text-xs">
          <h1 className="text-base sm:text-lg font-extrabold text-[var(--tx)] tracking-tight">
            Area Dashboard
          </h1>
          <span className="text-[var(--ln)]">|</span>
          <span className="text-emerald-600 font-semibold">Home</span>
          <ChevronRight className="w-3.5 h-3.5 text-[var(--mu)]" />
          <span className="text-[var(--mu)] font-medium">Dashboard</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => (onQuickAddClient ? onQuickAddClient() : onNavigate('#clients'))}
            className="w-8 h-8 rounded-lg bg-[var(--cd)] border border-[var(--ln)] hover:border-blue-500/50 text-blue-600 flex items-center justify-center transition-colors cursor-pointer"
            title="Add New Subscriber"
          >
            <UserPlus className="w-4 h-4" />
          </button>
          {!isReseller && (
            <button
              onClick={() => {
                onPollMikrotik();
                fetchLiveSessions();
                onShowToast('Polling MikroTik RouterOS...');
              }}
              className="w-8 h-8 rounded-lg bg-[var(--cd)] border border-[var(--ln)] hover:border-sky-500/50 text-sky-600 flex items-center justify-center transition-colors cursor-pointer"
              title="Sync Router Telemetry"
            >
              <Send className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={() => onNavigate('#bal')}
            className="px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/25 text-rose-600 dark:text-rose-400 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer tabular-nums"
            title="View Wallet & Collection Balances"
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>{tk(heroBalance)}</span>
          </button>
        </div>
      </div>

      {/* Organic Greeting Card with Company Logo & Router Access */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-white p-1.5 border border-[var(--ln)] flex items-center justify-center shrink-0 overflow-hidden">
            <img
              src={companyLogo}
              alt={companyTitle}
              className="max-h-full max-w-full object-contain"
            />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[var(--tx)] tracking-tight">
              {greeting}, {userName}!
            </h2>
            <p className="text-xs text-[var(--mu)] mt-0.5">
              {companyTitle} · Real MikroTik RouterOS API &amp; OLT Billing Control
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isReseller && (
            <button
              onClick={handleCloudSync}
              disabled={syncing}
              className="px-3 py-2 rounded-xl bg-[var(--bt)] hover:bg-[var(--bt)]/80 text-[var(--tx)] text-xs font-bold flex items-center gap-1.5 border border-[var(--ln)] transition-all cursor-pointer"
              title={lastSyncedAt ? `Last synced at ${lastSyncedAt}` : 'Sync ISP data to Firebase Firestore'}
            >
              <Cloud className={`w-3.5 h-3.5 ${syncing ? 'animate-pulse text-amber-500' : 'text-emerald-600'}`} />
              <span>
                {syncing
                  ? 'Syncing...'
                  : firebaseUser
                  ? lastSyncedAt
                    ? `Synced ${lastSyncedAt}`
                    : 'Firebase Sync'
                  : 'Connect Cloud'}
              </span>
            </button>
          )}

          {!isReseller && (
            <button
              onClick={() => setShowRouterModal(true)}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-xs"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>রাউটার API কানেকশন</span>
            </button>
          )}
        </div>
      </div>

      {/* PWA Mobile / APK Install Banner */}
      <PWAInstallButton variant="banner" />

      {/* Pending payments alert */}
      {pendingPayments.length > 0 && !isReseller && (
        <div
          onClick={() => onNavigate('#pay')}
          className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-between cursor-pointer hover:bg-amber-500/20 transition-all shadow-xs"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500 text-white animate-pulse">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="font-extrabold text-sm text-[var(--tx)]">
                {pendingPayments.length} Pending Client Payment{pendingPayments.length > 1 ? 's' : ''}
              </div>
              <div className="text-xs text-[var(--mu)]">
                Customers submitted TrxIDs via bKash. Click to review and activate their lines.
              </div>
            </div>
          </div>
          <button className="px-4 py-2 rounded-xl bg-amber-600 text-white font-bold text-xs tracking-wide shadow-sm hover:bg-amber-700 cursor-pointer">
            Review Payments →
          </button>
        </div>
      )}

      {/* 10-Card Organic KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {kpiCards.map((item, idx) => {
          const Icon = item.icon;
          return (
            <div
              key={`${item.key}-${idx}`}
              onClick={() => onNavigate(item.navHash || `#clients/${item.key}`)}
              className={`p-3.5 rounded-2xl border border-[var(--ln)] ${item.cardBg} hover:border-blue-500/40 transition-all cursor-pointer flex items-center gap-3`}
            >
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.iconBox}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xl font-black text-[var(--tx)] tabular-nums leading-tight">
                  {item.count}
                </div>
                <div className="text-[11px] font-semibold text-[var(--mu)] leading-snug mt-0.5 line-clamp-2">
                  {item.label}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent Clients (Organic List Card matching Screenshots) */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-extrabold text-sm sm:text-base text-[var(--tx)]">Recent Clients</h3>
          <button
            onClick={() => onNavigate('#clients')}
            className="px-3 py-1.5 rounded-lg border border-[var(--ln)] bg-[var(--bt)] hover:border-blue-500/50 text-[11px] font-extrabold text-[var(--tx)] tracking-wider uppercase cursor-pointer transition-colors"
          >
            VIEW ALL
          </button>
        </div>

        {recentClients.length === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--mu)] space-y-2">
            <div>No subscribers registered yet.</div>
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={() => (onQuickAddClient ? onQuickAddClient() : onNavigate('#clients'))}
                className="px-3 py-1.5 rounded-xl bg-blue-600 text-white font-bold text-xs cursor-pointer"
              >
                + Add Subscriber
              </button>
              {!isReseller && (
                <button
                  onClick={() => setShowRouterModal(true)}
                  className="px-3 py-1.5 rounded-xl bg-[var(--bt)] border border-[var(--ln)] text-[var(--tx)] font-bold text-xs cursor-pointer"
                >
                  Import from MikroTik
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[var(--ln)]">
            {recentClients.map((client) => {
              const initial = (client.name || client.user || 'C').trim().charAt(0).toUpperCase();
              const isOnline = client.conn === 'Online';
              return (
                <div
                  key={client.id}
                  onClick={() => onSelectClient(client.id)}
                  className="py-3 flex items-center justify-between gap-3 hover:bg-[var(--bt)]/50 px-2 rounded-xl transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[var(--bt)] border border-[var(--ln)] flex items-center justify-center font-extrabold text-sm text-[var(--tx)] shrink-0">
                      {initial}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-[var(--tx)] truncate">{client.name}</div>
                      <div className="text-[11px] text-[var(--mu)] font-mono truncate">
                        {client.id} · {client.exp}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                      isOnline
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25'
                        : 'bg-[var(--bt)] text-[var(--mu)] border border-[var(--ln)]'
                    }`}
                  >
                    {isOnline ? 'Online' : 'Offline'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MikroTik Router Live Card (admin/emp only) */}
      {!isReseller && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-blue-600" />
              <h3 className="font-bold text-sm text-[var(--tx)]">
                MikroTik RouterOS API লাইভ স্ট্যাটাস
              </h3>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                  mikrotikBridgeOnline && mikrotikStatus?.realConnected
                    ? 'bg-emerald-500/15 text-emerald-600'
                    : 'bg-rose-500/15 text-rose-600'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    mikrotikBridgeOnline && mikrotikStatus?.realConnected ? 'bg-emerald-500 animate-ping' : 'bg-rose-500'
                  }`}
                />
                <span>
                  {mikrotikBridgeOnline && mikrotikStatus?.realConnected
                    ? 'Connected'
                    : 'Disconnected — Configure Router'}
                </span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowRouterModal(true)}
                className="px-3 py-1.5 rounded-xl bg-[var(--bt)] hover:bg-[var(--bt)]/80 text-[var(--tx)] text-xs font-bold border border-[var(--ln)] flex items-center gap-1.5 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-blue-600" />
                <span>কানেকশন সেটিংস</span>
              </button>

              <button
                onClick={() => onNavigate('#st/mt')}
                className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
              >
                Full Bridge Details →
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
            <div className="p-2.5 rounded-xl bg-[var(--bt)]">
              <span className="text-[10px] font-bold text-[var(--mu)] block uppercase">ROUTER ID</span>
              <span className="text-xs font-extrabold text-[var(--tx)] truncate block">
                {mikrotikStatus?.identity || 'Not Connected'}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--bt)]">
              <span className="text-[10px] font-bold text-[var(--mu)] block uppercase">ROUTEROS</span>
              <span className="text-xs font-extrabold text-[var(--tx)] truncate block">
                {mikrotikStatus?.version || '—'}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--bt)]">
              <span className="text-[10px] font-bold text-[var(--mu)] block uppercase">ACTIVE PPPoE</span>
              <span className="text-xs font-extrabold text-emerald-600 block tabular-nums">
                {mikrotikStatus?.active ?? liveSessions.length} Online
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--bt)]">
              <span className="text-[10px] font-bold text-[var(--mu)] block uppercase">CPU LOAD</span>
              <span className="text-xs font-extrabold text-[var(--tx)] block tabular-nums">
                {mikrotikStatus?.cpu ?? 0}%
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--bt)]">
              <span className="text-[10px] font-bold text-[var(--mu)] block uppercase">RAM USAGE</span>
              <span className="text-xs font-extrabold text-[var(--tx)] block tabular-nums">
                {mikrotikStatus?.mem ?? 0}%
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--bt)]">
              <span className="text-[10px] font-bold text-[var(--mu)] block uppercase">ROUTER IP</span>
              <span className="text-xs font-extrabold text-[var(--tx)] block truncate font-mono">
                {db.set.mt.host ? `${db.set.mt.host}:${db.set.mt.port}` : 'Not Configured'}
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--ln)] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-[var(--tx)] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-emerald-500" />
                <span>MikroTik API Protocol — All Source Show Table</span>
              </span>
              <button
                onClick={() => setShowAllSourcesPanel(!showAllSourcesPanel)}
                className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>{showAllSourcesPanel ? 'Hide Table' : 'Show All Sources Table'}</span>
                {showAllSourcesPanel ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>

            {showAllSourcesPanel && (
              <MikroTikAllSourcesTable
                db={db}
                onShowToast={onShowToast}
                onRefreshStats={onPollMikrotik}
                embeddedInDashboard
              />
            )}
          </div>
        </div>
      )}

      {/* Quick Router Connection Modal */}
      <MikroTikQuickModal
        db={db}
        isOpen={showRouterModal}
        onClose={() => setShowRouterModal(false)}
        onUpdateDb={onUpdateDb}
        onShowToast={onShowToast}
        onPollMikrotik={onPollMikrotik}
      />

      {/* Financial Balances Cards */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-sm text-[var(--tx)]">Financial Balances Overview</h3>
          <button
            onClick={() => onNavigate('#bal')}
            className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
          >
            All Balances Breakdown →
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {balancesList.map((b) => (
            <div
              key={b.id}
              onClick={() => onNavigate(`#bal/${b.id}`)}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer hover:shadow-sm ${b.bg}`}
            >
              <div className="text-lg font-black tabular-nums">{tk(b.amount)}</div>
              <div className="text-[11px] font-semibold text-[var(--mu)] mt-0.5">{b.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 30-Day Analytics Charts (Recharts) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Daily Billing Trends (Last 30 Days) */}
        <div className="lg:col-span-2 p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-bold text-sm text-[var(--tx)] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-blue-600" />
                <span>Daily Billing Trends — Last 30 Days</span>
              </h3>
              <p className="text-[11px] text-[var(--mu)]">
                Daily package renewals &amp; subscriber wallet collections (BDT)
              </p>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-bold text-[var(--mu)] uppercase block">30-Day Revenue</span>
              <span className="text-sm font-black text-emerald-600 tabular-nums">
                {tk(dailyBilling30d.reduce((acc, d) => acc + d.Total, 0))}
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyBilling30d} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="billingGradRenewals" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2587bd" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#2587bd" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="billingGradCollections" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  interval={4}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--cd)',
                    borderColor: 'var(--ln)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area
                  type="monotone"
                  dataKey="Renewals"
                  stroke="#2587bd"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#billingGradRenewals)"
                />
                <Area
                  type="monotone"
                  dataKey="Collections"
                  stroke="#10b981"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#billingGradCollections)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Support Ticket Distribution (Last 30 Days) */}
        <div className="p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="font-bold text-sm text-[var(--tx)] flex items-center gap-2">
                <LifeBuoy className="w-4 h-4 text-rose-500" />
                <span>Support Tickets (30d)</span>
              </h3>
              <p className="text-[11px] text-[var(--mu)]">
                Active &amp; resolved ticket distribution
              </p>
            </div>
            <button
              onClick={() => onNavigate('#sup/list')}
              className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
            >
              Tickets →
            </button>
          </div>

          {totalTickets30d === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-xs text-[var(--mu)]">
              <CheckCircle className="w-8 h-8 text-emerald-500/40 mb-2" />
              <span>No support tickets in the last 30 days</span>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={ticketDist30d.filter((d) => d.value > 0)}
                    cx="50%"
                    cy="45%"
                    innerRadius={48}
                    outerRadius={76}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {ticketDist30d
                      .filter((d) => d.value > 0)
                      .map((entry, idx) => (
                        <Cell key={`cell-${idx}`} fill={entry.color} />
                      ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--cd)',
                      borderColor: 'var(--ln)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

