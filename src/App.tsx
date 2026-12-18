import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  DatabaseState,
  AuthSession,
  MikroTikStats,
  Client,
  ActivityLog,
  SmsWebhookEvent,
  ClientPayment,
  BkashStatement,
  Transaction,
} from './types';
import {
  loadDatabase,
  saveDatabase,
  normalizeClients,
  detectRouterVendor,
  generateId,
  T0,
  addDays,
  parseUptimeToMinutes,
} from './data/seed';
import { FirebaseProvider, useFirebase } from './contexts/FirebaseContext';
import { LoginPage } from './components/LoginPage';
import { SmsBridgeCompanion } from './components/SmsBridgeCompanion';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { InvoiceModal } from './components/InvoiceModal';
import { WifiOff, RefreshCw } from 'lucide-react';

// Client Views
import { ClientDashboard } from './components/client/ClientDashboard';
import { ClientUsage } from './components/client/ClientUsage';
import { ClientBilling } from './components/client/ClientBilling';
import { ClientPaymentCheckout } from './components/client/ClientPaymentCheckout';
import { ClientSupport } from './components/client/ClientSupport';
import { ClientAccount } from './components/client/ClientAccount';

// Admin Views
import { AdminDashboard } from './components/admin/AdminDashboard';
import { ClientManager } from './components/admin/ClientManager';
import { FinancialBalances } from './components/admin/FinancialBalances';
import { PaymentVerification } from './components/admin/PaymentVerification';
import { BkashStatementManager } from './components/admin/BkashStatementManager';
import { MikroTikBridgeView } from './components/admin/MikroTikBridgeView';
import { NetworkManager } from './components/admin/NetworkManager';
import { SupportTicketsAdmin } from './components/admin/SupportTicketsAdmin';
import { PopAndPackages } from './components/admin/PopAndPackages';
import { ZoneManager } from './components/admin/ZoneManager';
import { ResellerManager } from './components/admin/ResellerManager';
import { SettingsAdmin } from './components/admin/SettingsAdmin';
import { ReportsManager } from './components/admin/ReportsManager';
import { MigrationManager } from './components/admin/MigrationManager';
import { HrManager } from './components/admin/HrManager';
import { ProfileView } from './components/admin/ProfileView';
import { ActivityLogs } from './components/admin/ActivityLogs';

function buildAuditLogsFromDiff(
  prev: DatabaseState,
  next: DatabaseState,
  actorName: string
): ActivityLog[] {
  const logs: ActivityLog[] = [];
  const nowTimestamp = new Date().toISOString().replace('T', ' ').slice(0, 19);

  // 1. Clients created / deleted
  const prevClMap = new Map(prev.CL.map((c) => [c.id, c]));
  const nextClMap = new Map(next.CL.map((c) => [c.id, c]));
  next.CL.forEach((c) => {
    if (!prevClMap.has(c.id)) {
      logs.push({
        id: generateId('ACT'),
        timestamp: nowTimestamp,
        date: T0,
        category: 'client',
        action: 'Client Created',
        actor: actorName,
        targetId: c.id,
        targetName: c.name,
        details: `Created subscriber ${c.name} · ${c.pkg} (${c.zone})`,
      });
    }
  });
  prev.CL.forEach((c) => {
    if (!nextClMap.has(c.id)) {
      logs.push({
        id: generateId('ACT'),
        timestamp: nowTimestamp,
        date: T0,
        category: 'client',
        action: 'Client Deleted',
        actor: actorName,
        targetId: c.id,
        targetName: c.name,
        details: `Removed subscriber ${c.name} (${c.id})`,
      });
    }
  });

  // 2. Payments created or status updated
  const prevPayMap = new Map((prev.PAY || []).map((p) => [p.id, p]));
  let hasPaymentDiff = false;
  (next.PAY || []).forEach((p) => {
    const prevP = prevPayMap.get(p.id);
    const targetClient = nextClMap.get(p.cl) || prevClMap.get(p.cl);
    if (!prevP) {
      hasPaymentDiff = true;
      logs.push({
        id: generateId('ACT'),
        timestamp: nowTimestamp,
        date: p.date || T0,
        category: 'payment',
        action: p.status === 'Paid' ? 'Payment Received & Activated' : 'Payment Submitted',
        actor: actorName,
        targetId: p.cl,
        targetName: targetClient?.name || p.cl,
        details: `${p.method} · TrxID: ${p.trx} · Status: ${p.status}`,
        amount: p.amount,
      });
    } else if (prevP.status !== p.status) {
      hasPaymentDiff = true;
      logs.push({
        id: generateId('ACT'),
        timestamp: nowTimestamp,
        date: T0,
        category: 'payment',
        action:
          p.status === 'Paid'
            ? 'Payment Verified'
            : p.status === 'Rejected'
            ? 'Payment Rejected'
            : 'Payment Updated',
        actor: actorName,
        targetId: p.cl,
        targetName: targetClient?.name || p.cl,
        details: `${p.method} · TrxID: ${p.trx} · ${prevP.status} → ${p.status}`,
        amount: p.amount,
      });
    }
  });

  // 3. Direct ledger transactions (when not already accompanied by PAY diff)
  if (!hasPaymentDiff) {
    const prevTxIds = new Set((prev.TX || []).map((t) => t.id));
    (next.TX || []).forEach((tx) => {
      if (!prevTxIds.has(tx.id)) {
        logs.push({
          id: generateId('ACT'),
          timestamp: nowTimestamp,
          date: tx.date || T0,
          category: 'payment',
          action: tx.type,
          actor: actorName,
          targetId: tx.wid,
          targetName: tx.who,
          details: tx.note || `${tx.type} recorded for ${tx.who}`,
          amount: tx.amount,
        });
      }
    });
  }

  // 4. Support tickets created / resolved / updated
  const prevTkMap = new Map((prev.TK || []).map((t) => [t.id, t]));
  (next.TK || []).forEach((t) => {
    const prevT = prevTkMap.get(t.id);
    if (!prevT) {
      logs.push({
        id: generateId('ACT'),
        timestamp: nowTimestamp,
        date: t.date || T0,
        category: 'ticket',
        action: 'Ticket Created',
        actor: actorName,
        targetId: t.id,
        targetName: t.subject,
        details: `Priority: ${t.pr} · Subscriber: ${t.cl}`,
      });
    } else if (prevT.status !== t.status) {
      logs.push({
        id: generateId('ACT'),
        timestamp: nowTimestamp,
        date: T0,
        category: 'ticket',
        action:
          t.status === 'Resolved'
            ? 'Ticket Resolved'
            : t.status === 'Closed'
            ? 'Ticket Closed'
            : 'Ticket Updated',
        actor: actorName,
        targetId: t.id,
        targetName: t.subject,
        details: `${prevT.status} → ${t.status}${t.reply ? ' · Admin reply posted' : ''}`,
      });
    }
  });

  // 5. Migrations added
  const prevMgIds = new Set((prev.MG || []).map((m) => m.id));
  (next.MG || []).forEach((m) => {
    if (!prevMgIds.has(m.id)) {
      const targetClient = nextClMap.get(m.cl) || prevClMap.get(m.cl);
      logs.push({
        id: generateId('ACT'),
        timestamp: nowTimestamp,
        date: m.date || T0,
        category: 'migration',
        action: 'Package Migrated',
        actor: actorName,
        targetId: m.cl,
        targetName: targetClient?.name || m.cl,
        details: `Migrated package ${m.from} → ${m.to}`,
      });
    }
  });

  return logs;
}

function AppContent() {
  const { firebaseUser, pushActivityLog } = useFirebase();
  const [db, setDb] = useState<DatabaseState>(() => loadDatabase('live'));
  const [session, setSession] = useState<AuthSession | null>(() => {
    try {
      const stored = sessionStorage.getItem('amena_me');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [currentHash, setCurrentHash] = useState<string>(() => window.location.hash || '#dash');
  const [navOpen, setNavOpen] = useState<boolean>(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // MikroTik bridge state
  const [mikrotikStatus, setMikrotikStatus] = useState<MikroTikStats | null>(null);
  const [mikrotikBridgeOnline, setMikrotikBridgeOnline] = useState<boolean>(false);

  // Selected client for detail view from dashboard / navbar search & quick add
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [openAddClientModal, setOpenAddClientModal] = useState<boolean>(false);

  // Invoice to print
  const [activeInvoice, setActiveInvoice] = useState<{
    invoiceNo: string;
    date: string;
    client: Client;
    pkg: string;
    amount: number;
    status: string;
  } | null>(null);

  // Standalone Merchant SIM SMS Auto-Bridge companion mode (?sms-bridge=1)
  const [smsBridgeMode, setSmsBridgeMode] = useState<boolean>(
    () => new URLSearchParams(window.location.search).get('sms-bridge') === '1'
  );

  // Strict online-only guard: portal must not enter or operate offline
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [checkingOnline, setCheckingOnline] = useState<boolean>(false);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const verifyOnlineConnection = async () => {
    setCheckingOnline(true);
    try {
      const res = await fetch(`/manifest.webmanifest?ping=${Date.now()}`, {
        cache: 'no-store',
      });
      setIsOnline(navigator.onLine && res.ok);
    } catch {
      setIsOnline(false);
    } finally {
      setCheckingOnline(false);
    }
  };

  // Track known activity log IDs so newly created events can push to Firestore cleanly
  const knownLogIdsRef = useRef<Set<string>>(new Set((db.ACT || []).map((a) => a.id)));
  const sessionTrackerRef = useRef<
    Record<string, { rx: number; tx: number; min: number; uptime: string }>
  >({});
  const processedSmsEventIdsRef = useRef<Set<string>>(new Set());

  // Sync hash routing
  useEffect(() => {
    const handleHashChange = () => {
      setCurrentHash(window.location.hash || '#dash');
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Theme application
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme, session]);

  // Toast auto-hide
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Clear stale session if user record no longer exists (e.g. after demo data removal)
  useEffect(() => {
    if (!session) return;
    let valid = true;
    if (session.type === 'cl') valid = (db.CL || []).some((c) => c.id === session.id);
    else if (session.type === 'rs') valid = (db.RS || []).some((r) => r.id === session.id);
    else if (session.type === 'emp') valid = (db.EM || []).some((e) => e.id === session.id);
    else if (session.type === 'admin') valid = Boolean(db.admin);

    if (!valid) {
      setSession(null);
      try {
        sessionStorage.removeItem('amena_me');
      } catch {}
    }
  }, [session, db.CL, db.RS, db.EM, db.admin]);

  const getUserNameForState = useCallback(
    (state: DatabaseState, activeSession: AuthSession | null) => {
      if (!activeSession) return 'System';
      if (activeSession.type === 'admin') return state.admin?.name || 'Admin';
      if (activeSession.type === 'rs')
        return state.RS.find((r) => r.id === activeSession.id)?.name || 'Reseller';
      if (activeSession.type === 'emp')
        return state.EM.find((e) => e.id === activeSession.id)?.name || 'Staff';
      if (activeSession.type === 'cl')
        return state.CL.find((c) => c.id === activeSession.id)?.name || 'Subscriber';
      return 'User';
    },
    []
  );

  // State updater that persists to storage for active mode and automatically logs key audit events
  const updateDb = useCallback(
    (updater: (prev: DatabaseState) => DatabaseState) => {
      setDb((prev) => {
        const updated = updater(prev);
        normalizeClients(updated);

        const actor = getUserNameForState(updated, session);
        const diffLogs = buildAuditLogsFromDiff(prev, updated, actor);
        if (diffLogs.length > 0) {
          const existingIds = new Set((updated.ACT || []).map((l) => l.id));
          const uniqueDiffLogs = diffLogs.filter((l) => !existingIds.has(l.id));
          if (uniqueDiffLogs.length > 0) {
            updated.ACT = [...uniqueDiffLogs, ...(updated.ACT || [])].slice(0, 500);
          }
        }

        saveDatabase(updated, 'live');
        return updated;
      });
    },
    [session, getUserNameForState]
  );

  // Sync newly generated local activity logs to Firestore when signed in
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    const logs = db.ACT || [];
    const unsynced = logs.filter((item) => !knownLogIdsRef.current.has(item.id));
    if (unsynced.length === 0) return;

    unsynced.slice(0, 10).forEach((item) => {
      knownLogIdsRef.current.add(item.id);
      pushActivityLog(item).catch(() => {
        // Handled cleanly inside FirebaseContext
      });
    });
  }, [db.ACT, firebaseUser, pushActivityLog]);

  // Trigger browser download of current DatabaseState JSON
  const triggerDatabaseJsonDownload = useCallback((state: DatabaseState) => {
    try {
      const json = JSON.stringify(state, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `amena-isp-db-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return true;
    } catch {
      return false;
    }
  }, []);

  // Hash route parsing
  const cleanHash = currentHash.replace('#', '') || 'dash';
  const parts = cleanHash.split('/');
  const routeBase = parts[0];
  const routeSub = parts[1];

  // Auto-download JSON database backup when Admin exits Migration Manager (#mig)
  const prevRouteRef = useRef<string>(routeBase);
  useEffect(() => {
    const prevRoute = prevRouteRef.current;
    prevRouteRef.current = routeBase;

    if (prevRoute === 'mig' && routeBase !== 'mig' && session?.type === 'admin') {
      const ok = triggerDatabaseJsonDownload(db);
      if (ok) {
        const backupLog: ActivityLog = {
          id: generateId('ACT'),
          timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
          date: T0,
          category: 'migration',
          action: 'DB Backup Downloaded',
          actor: db.admin.name || 'Admin',
          details: 'Auto-downloaded live database JSON backup on exiting Migration Manager',
        };
        updateDb((prev) => ({
          ...prev,
          ACT: [backupLog, ...(prev.ACT || [])].slice(0, 500),
        }));
        showToast('Migration Manager exited — Database JSON backup downloaded.');
      }
    }
  }, [routeBase, session, db, triggerDatabaseJsonDownload, updateDb, showToast]);

  // Poll MikroTik router
  const pollMikrotik = useCallback(async () => {
    try {
      const { host, port, user, pass, protocol, useSsl } = db.set.mt;
      if (!host) {
        setMikrotikBridgeOnline(false);
        setMikrotikStatus(null);
        return;
      }

      const liveRes = await fetch(
        `/api/mikrotik/live?host=${encodeURIComponent(host)}&port=${port || '8728'}&user=${encodeURIComponent(
          user || 'admin'
        )}&pass=${encodeURIComponent(pass || '')}&protocol=${protocol || 'api'}&useSsl=${useSsl || false}`
      );

      if (liveRes.ok) {
        const data = await liveRes.json();
        if (data.ok && data.isReal) {
          const sessions: any[] = Array.isArray(data.activeSessions) ? data.activeSessions : [];
          setMikrotikBridgeOnline(true);
          setMikrotikStatus({
            identity: data.identity || host,
            version: data.version || 'RouterOS',
            board: data.board || 'MikroTik',
            cpu: Number(data.cpu ?? 0),
            mem: Number(data.mem ?? 0),
            uptime: data.uptime || '—',
            active: sessions.length,
            at: new Date().toLocaleTimeString(),
            realConnected: true,
          });

          // Merge live session status, daily MB usage & connected minutes into matching clients
          const activeMap = new Map(sessions.map((s) => [s.name, s]));
          setDb((prev) => {
            if (prev.CL.length === 0) return prev;
            let changed = false;
            const nextUSG: Record<string, Record<string, [number, number]>> = {
              ...(prev.USG || {}),
            };
            const nextUSGMin: Record<string, Record<string, number>> = {
              ...(prev.USG_MIN || {}),
            };

            const nextCL = prev.CL.map((c) => {
              const act = activeMap.get(c.user);
              if (act) {
                const vendor = act.callerId ? detectRouterVendor(act.callerId) : c.routerVendor;
                const curRx = typeof act.bytesOut === 'number' ? act.bytesOut : c.rxBytes || 0;
                const curTx = typeof act.bytesIn === 'number' ? act.bytesIn : c.txBytes || 0;
                const uptimeMin = parseUptimeToMinutes(act.uptime);

                const prevTrack = sessionTrackerRef.current[c.user];
                const baseRx = prevTrack?.rx ?? c.rxBytes ?? 0;
                const baseTx = prevTrack?.tx ?? c.txBytes ?? 0;
                const baseMin = prevTrack?.min ?? c.sessionMinutes ?? 0;

                const deltaRx = curRx >= baseRx ? curRx - baseRx : curRx;
                const deltaTx = curTx >= baseTx ? curTx - baseTx : curTx;
                const deltaMin = uptimeMin >= baseMin ? uptimeMin - baseMin : uptimeMin;

                sessionTrackerRef.current[c.user] = {
                  rx: curRx,
                  tx: curTx,
                  min: uptimeMin,
                  uptime: act.uptime || '',
                };

                if (deltaRx > 0 || deltaTx > 0 || deltaMin > 0) {
                  changed = true;
                  const userDays = { ...(nextUSG[c.user] || {}) };
                  const [prevDn, prevUp] = userDays[T0] || [0, 0];
                  userDays[T0] = [
                    Math.round((prevDn + deltaRx / (1024 * 1024)) * 100) / 100,
                    Math.round((prevUp + deltaTx / (1024 * 1024)) * 100) / 100,
                  ];
                  nextUSG[c.user] = userDays;

                  if (deltaMin > 0) {
                    const userMinDays = { ...(nextUSGMin[c.user] || {}) };
                    userMinDays[T0] = Math.round((userMinDays[T0] || 0) + deltaMin);
                    nextUSGMin[c.user] = userMinDays;
                  }
                }

                if (
                  c.conn !== 'Online' ||
                  c.ip !== act.address ||
                  c.callerId !== act.callerId ||
                  c.up !== act.uptime ||
                  c.rxBytes !== curRx ||
                  c.txBytes !== curTx ||
                  c.sessionMinutes !== uptimeMin
                ) {
                  changed = true;
                  return {
                    ...c,
                    conn: 'Online' as const,
                    ip: act.address || c.ip,
                    callerId: act.callerId || c.callerId,
                    routerVendor: vendor,
                    up: act.uptime || c.up,
                    nasIp: host,
                    nasName: data.identity || c.nasName,
                    rxBytes: curRx,
                    txBytes: curTx,
                    sessionMinutes: uptimeMin,
                  };
                }
              } else if (c.conn === 'Online') {
                delete sessionTrackerRef.current[c.user];
                changed = true;
                return {
                  ...c,
                  conn: 'Offline' as const,
                  up: undefined,
                };
              }
              return c;
            });
            if (!changed) return prev;
            const updated = { ...prev, CL: nextCL, USG: nextUSG, USG_MIN: nextUSGMin };
            saveDatabase(updated, 'live');
            return updated;
          });
          return;
        }
      }

      setMikrotikBridgeOnline(false);
      setMikrotikStatus(null);
    } catch {
      setMikrotikBridgeOnline(false);
      setMikrotikStatus(null);
    }
  }, [db.set.mt.host, db.set.mt.port, db.set.mt.user, db.set.mt.pass, db.set.mt.protocol, db.set.mt.useSsl]);

  useEffect(() => {
    pollMikrotik();
    const interval = setInterval(pollMikrotik, 20000);
    return () => clearInterval(interval);
  }, [pollMikrotik]);

  // Sync subscriber directory, MikroTik credentials & real PGW/SMS gateway config to backend
  useEffect(() => {
    if (!session || session.type === 'cl') return;
    const payload = {
      gatewayKey: db.set.pay.smsGatewayKey || 'amena-sms-2026',
      mt: db.set.mt,
      pay: db.set.pay,
      clients: (db.CL || []).map((c) => ({
        id: c.id,
        user: c.user,
        name: c.name,
        mobile: c.mobile,
        pkg: c.pkg,
        pkgPrice: (db.PK || []).find((p) => p.name === c.pkg)?.price || 700,
      })),
    };
    fetch('/api/sms-webhook/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});
  }, [session, db.CL, db.PK, db.set.mt, db.set.pay]);

  // Handle Official bKash PGW Callback query string returned on hash (#billing?bkashStatus=success&trxID=...)
  useEffect(() => {
    const hashStr = window.location.hash || '';
    const qIdx = hashStr.indexOf('?');
    if (qIdx === -1) return;
    const params = new URLSearchParams(hashStr.slice(qIdx + 1));
    const bkStatus = params.get('bkashStatus');
    if (!bkStatus) return;

    const cleanHash = hashStr.slice(0, qIdx) || '#billing';
    window.history.replaceState({}, '', window.location.pathname + cleanHash);

    if (bkStatus === 'success') {
      const trxId = (params.get('trxID') || '').toUpperCase();
      const billId = params.get('billId') || session?.id || '';
      const paidAmount = Number(params.get('amount') || 0);
      if (trxId && billId && paidAmount > 0) {
        updateDb((prev) => {
          if (prev.PAY.some((p) => p.trx === trxId && p.status === 'Paid')) return prev;
          const target = prev.CL.find((c) => c.id === billId);
          if (!target) return prev;
          const planPrice = prev.PK.find((p) => p.name === target.pkg)?.price || 700;
          const totalBal = target.bal + paidAmount;
          let finalBal = totalBal;
          let newExp = target.exp;
          let newSt = target.st;
          let newConn = target.conn;
          if (finalBal >= planPrice) {
            finalBal -= planPrice;
            newExp = addDays(target.exp > T0 ? target.exp : T0, 30);
            newSt = 'Active';
            newConn = 'Online';
          }
          return {
            ...prev,
            CL: prev.CL.map((c) =>
              c.id === target.id ? { ...c, bal: finalBal, exp: newExp, st: newSt, conn: newConn } : c
            ),
            PAY: [
              {
                id: generateId('PAY'),
                date: T0,
                cl: target.id,
                amount: paidAmount,
                method: 'bKash Official PGW',
                trx: trxId,
                sender: target.mobile,
                ref: target.id,
                status: 'Paid',
              },
              ...prev.PAY,
            ],
            BK: [
              { id: generateId('BK'), date: T0, trx: trxId, amount: paidAmount, ref: target.id, status: 'Claimed' },
              ...(prev.BK || []),
            ],
            TX: [
              {
                id: generateId('TX'),
                date: T0,
                type: 'Renewal',
                who: target.name,
                wid: target.id,
                rs: target.rs || 'admin',
                amount: paidAmount,
                note: `bKash PGW Verified (${trxId})`,
              },
              ...prev.TX,
            ],
          };
        });
        showToast(`বিকাশ পেমেন্ট সফল! TrxID: ${trxId} — ইন্টারনেট লাইন অটো চালু হয়েছে।`);
      }
    } else {
      const msg = params.get('msg') || bkStatus;
      showToast(`bKash payment status: ${msg}`);
    }
  }, [currentHash, session, updateDb, showToast]);

  // Poll backend SMS webhook queue and auto-apply received Merchant bKash payments for BOTH Admin & Customer portals
  useEffect(() => {
    if (!session) return;
    let cancelled = false;

    const syncSmsEvents = async () => {
      try {
        const endpoint =
          session.type === 'cl'
            ? `/api/sms-webhook/client-status/${encodeURIComponent(session.id)}`
            : '/api/sms-webhook/events';
        const res = await fetch(endpoint);
        if (!res.ok) return;
        const data = await res.json();
        const rawList =
          session.type === 'cl'
            ? data.unconsumedEvents || data.events
            : data.events;
        if (cancelled || !Array.isArray(rawList)) return;

        const pendingEvents = (rawList as SmsWebhookEvent[]).filter(
          (ev) => !ev.consumed && !processedSmsEventIdsRef.current.has(ev.id)
        );
        if (pendingEvents.length === 0) return;

        const consumedIds: string[] = [];

        updateDb((prev) => {
          let nextCL = [...prev.CL];
          let nextPAY = [...(prev.PAY || [])];
          let nextBK = [...(prev.BK || [])];
          let nextTX = [...(prev.TX || [])];
          let appliedCount = 0;

          pendingEvents.forEach((ev) => {
            const normPhone = (val?: string) => (val || '').replace(/\D/g, '').replace(/^88/, '');
            const matchedClient =
              nextCL.find((c) => c.id === ev.matchedClientId) ||
              nextCL.find(
                (c) =>
                  (ev.ref &&
                    (c.id.toLowerCase() === ev.ref.toLowerCase() ||
                      c.user.toLowerCase() === ev.ref.toLowerCase())) ||
                  (ev.sender &&
                    normPhone(ev.sender).length >= 10 &&
                    normPhone(c.mobile) === normPhone(ev.sender))
              );

            if (!matchedClient) return;
            consumedIds.push(ev.id);
            processedSmsEventIdsRef.current.add(ev.id);

            const alreadyRecorded =
              nextBK.some((b) => b.trx === ev.trx) ||
              nextPAY.some((p) => p.trx === ev.trx && p.status === 'Paid');
            if (alreadyRecorded) return;

            appliedCount++;
            const planPrice = prev.PK.find((pk) => pk.name === matchedClient.pkg)?.price || 700;
            const totalBal = matchedClient.bal + ev.amount;
            let finalBal = totalBal;
            let newExp = matchedClient.exp;
            let newSt = matchedClient.st;
            let newConn = matchedClient.conn;

            if (finalBal >= planPrice) {
              finalBal -= planPrice;
              newExp = addDays(matchedClient.exp > T0 ? matchedClient.exp : T0, 30);
              newSt = 'Active';
              newConn = 'Online';
            }

            nextCL = nextCL.map((c) =>
              c.id === matchedClient.id
                ? { ...c, bal: finalBal, exp: newExp, st: newSt, conn: newConn }
                : c
            );

            const newBk: BkashStatement = {
              id: generateId('BK'),
              date: ev.date || T0,
              trx: ev.trx,
              amount: ev.amount,
              ref: ev.ref || matchedClient.id,
              status: 'Claimed',
            };
            nextBK = [newBk, ...nextBK];

            const newPay: ClientPayment = {
              id: generateId('PAY'),
              date: ev.date || T0,
              cl: matchedClient.id,
              amount: ev.amount,
              method: 'bKash SMS Auto-Bridge',
              trx: ev.trx,
              sender: ev.sender || matchedClient.mobile,
              ref: ev.ref || `BILL-${matchedClient.id}`,
              status: 'Paid',
            };
            nextPAY = [newPay, ...nextPAY];

            const topupTx: Transaction = {
              id: generateId('TX'),
              date: ev.date || T0,
              type: 'Client Top-up',
              who: matchedClient.name,
              wid: matchedClient.id,
              rs: matchedClient.rs || 'admin',
              amount: ev.amount,
              note: `bKash SMS Bridge (${ev.trx})`,
            };
            nextTX = [topupTx, ...nextTX];

            if (totalBal >= planPrice) {
              const renewTx: Transaction = {
                id: generateId('TX'),
                date: ev.date || T0,
                type: 'Renewal',
                who: matchedClient.name,
                wid: matchedClient.id,
                rs: matchedClient.rs || 'admin',
                amount: planPrice,
                note: `30 days ${matchedClient.pkg} (SMS Auto)`,
              };
              nextTX = [renewTx, ...nextTX];
            }
          });

          if (appliedCount === 0) return prev;
          return {
            ...prev,
            CL: nextCL,
            PAY: nextPAY,
            BK: nextBK,
            TX: nextTX,
          };
        });

        if (consumedIds.length > 0) {
          await fetch('/api/sms-webhook/ack', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ eventIds: consumedIds }),
          }).catch(() => {});
          showToast(`bKash SMS Auto-Bridge synced ${consumedIds.length} payment(s)!`);
        }
      } catch {
        // Ignore transient network errors
      }
    };

    syncSmsEvents();
    const timer = setInterval(syncSmsEvents, 15000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [session, updateDb, showToast]);

  const handleLogin = (newSession: AuthSession) => {
    setSession(newSession);
    try {
      sessionStorage.setItem('amena_me', JSON.stringify(newSession));
    } catch {}
    window.location.hash = '#dash';
  };

  const handleLogout = () => {
    setSession(null);
    try {
      sessionStorage.removeItem('amena_me');
    } catch {}
    window.location.hash = '#';
  };

  const getUserName = () => {
    if (!session) return '';
    if (session.type === 'admin') return db.admin?.name || 'Admin';
    if (session.type === 'rs') return db.RS.find((r) => r.id === session.id)?.name || 'Reseller';
    if (session.type === 'emp') return db.EM.find((e) => e.id === session.id)?.name || 'Staff';
    if (session.type === 'cl') return db.CL.find((c) => c.id === session.id)?.name || 'Subscriber';
    return 'User';
  };

  // Block entire portal if offline — online connection is strictly required
  if (!isOnline) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#0f1722] text-[#e6edf6]">
        <div className="w-full max-w-md bg-[#172130] border border-rose-500/35 rounded-2xl p-7 text-center shadow-2xl space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
            <WifiOff className="w-7 h-7" />
          </div>
          <div className="inline-block px-3 py-1 rounded-full bg-rose-500/15 text-rose-300 text-[11px] font-extrabold uppercase tracking-wider">
            Offline Access Blocked
          </div>
          <h1 className="text-lg font-extrabold text-white">
            ইন্টারনেট সংযোগ নেই — পোর্টাল অফলাইনে চলবে না
          </h1>
          <p className="text-xs text-[#8fa1b9] leading-relaxed">
            AMENA HOLDINGS ISP পোর্টাল সম্পূর্ণ রিয়েল-টাইম অনলাইন সিস্টেম। অফলাইন অবস্থায় পোর্টালে প্রবেশ বা ব্যবহার করা যাবে না। অনুগ্রহ করে মোবাইল ডাটা বা Wi-Fi চালু করে পুনরায় চেষ্টা করুন।
          </p>
          <button
            type="button"
            onClick={verifyOnlineConnection}
            disabled={checkingOnline}
            className="w-full py-3 rounded-xl bg-[#3b82f6] hover:bg-[#2563eb] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-all"
          >
            <RefreshCw className={`w-4 h-4 ${checkingOnline ? 'animate-spin' : ''}`} />
            <span>{checkingOnline ? 'সংযোগ যাচাই হচ্ছে...' : 'পুনরায় চেষ্টা করুন (Retry Connection)'}</span>
          </button>
        </div>
      </div>
    );
  }

  // Standalone shareable Merchant SIM SMS Auto-Bridge companion app (?sms-bridge=1)
  if (smsBridgeMode) {
    return (
      <>
        <SmsBridgeCompanion
          db={db}
          gatewayKeyProp={db.set.pay.smsGatewayKey}
          onShowToast={showToast}
          onExitStandalone={() => {
            window.history.replaceState({}, '', window.location.pathname + window.location.hash);
            setSmsBridgeMode(false);
          }}
        />
        {toastMessage && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-slate-900/95 backdrop-blur-xs text-white px-5 py-2.5 rounded-full text-xs font-semibold shadow-2xl z-50 border border-slate-700 animate-fade-in">
            {toastMessage}
          </div>
        )}
      </>
    );
  }

  // If not logged in, show LoginPage
  if (!session) {
    return (
      <>
        <LoginPage db={db} onLogin={handleLogin} onUpdateDb={updateDb} />
        {toastMessage && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-slate-900/90 backdrop-blur-xs text-white px-5 py-2.5 rounded-full text-xs font-semibold shadow-xl z-50 animate-bounce">
            {toastMessage}
          </div>
        )}
      </>
    );
  }

  // Active client object if in self-care mode
  const currentClient = session.type === 'cl' ? db.CL.find((c) => c.id === session.id) : null;
  const pendingPaymentsCount = (db.PAY || []).filter((p) => p.status === 'Pending').length;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--tx)] flex flex-col transition-colors selection:bg-orange-500 selection:text-white">
      {/* Top Navbar */}
      <Navbar
        session={session}
        userName={getUserName()}
        theme={theme}
        db={db}
        onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        onToggleNav={() => setNavOpen(!navOpen)}
        onLogout={handleLogout}
        onNavigate={(h) => (window.location.hash = h)}
        onSelectClient={(id) => {
          setSelectedClientId(id);
          window.location.hash = '#clients';
        }}
        onQuickAddClient={() => {
          setOpenAddClientModal(true);
          window.location.hash = '#clients';
        }}
        mikrotikStatus={mikrotikStatus}
        mikrotikBridgeOnline={mikrotikBridgeOnline}
        companyLogo={db.set.logo}
        companyName={db.set.companyName}
      />

      {/* Slide-out Sidebar */}
      <Sidebar
        session={session}
        isOpen={navOpen}
        onClose={() => setNavOpen(false)}
        currentHash={currentHash}
        onNavigate={(h) => (window.location.hash = h)}
        pendingPaymentsCount={pendingPaymentsCount}
      />

      {/* Main Content View Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-3 sm:p-5">
        {session.type === 'cl' && currentClient ? (
          /* Customer Self-Care Views */
          <>
            {routeBase === 'dash' && (
              <ClientDashboard
                client={currentClient}
                db={db}
                onNavigate={(h) => (window.location.hash = h)}
                onOpenTicket={() => (window.location.hash = '#support/new')}
                onUpdateDb={updateDb}
                onShowToast={showToast}
              />
            )}
            {routeBase === 'usage' && <ClientUsage client={currentClient} db={db} />}
            {routeBase === 'billing' && (
              <ClientBilling
                client={currentClient}
                db={db}
                onNavigate={(h) => (window.location.hash = h)}
                onPrintInvoice={(inv) => setActiveInvoice(inv)}
                onUpdateDb={updateDb}
                onShowToast={showToast}
              />
            )}
            {routeBase === 'pay' && (
              <ClientPaymentCheckout
                client={currentClient}
                db={db}
                onNavigate={(h) => (window.location.hash = h)}
                onUpdateDb={updateDb}
                onShowToast={showToast}
              />
            )}
            {routeBase === 'support' && (
              <ClientSupport
                client={currentClient}
                db={db}
                onUpdateDb={updateDb}
                onShowToast={showToast}
                initialOpenCreate={routeSub === 'new'}
              />
            )}
            {routeBase === 'cprofile' && (
              <ClientAccount
                client={currentClient}
                db={db}
                onUpdateDb={updateDb}
                onShowToast={showToast}
              />
            )}
          </>
        ) : (
          /* Admin / Staff / Reseller CRM Views */
          <>
            {routeBase === 'dash' && (
              <AdminDashboard
                db={db}
                session={session}
                userName={getUserName()}
                onNavigate={(h) => (window.location.hash = h)}
                mikrotikStatus={mikrotikStatus}
                mikrotikBridgeOnline={mikrotikBridgeOnline}
                onSelectClient={(id) => {
                  setSelectedClientId(id);
                  window.location.hash = '#clients';
                }}
                onQuickAddClient={() => {
                  setOpenAddClientModal(true);
                  window.location.hash = '#clients';
                }}
                onUpdateDb={updateDb}
                onShowToast={showToast}
                onPollMikrotik={pollMikrotik}
              />
            )}

            {(routeBase === 'clients' || routeBase === 'new' || routeBase === 'topups') && (
              <ClientManager
                db={db}
                session={session}
                filterMode={routeBase === 'new' ? 'new' : routeSub || 'all'}
                onUpdateDb={updateDb}
                onShowToast={showToast}
                initialSelectedId={selectedClientId}
                onClearInitialSelected={() => setSelectedClientId(null)}
                openAddModal={openAddClientModal}
                onCloseAddModal={() => setOpenAddClientModal(false)}
              />
            )}

            {routeBase === 'zone' && (
              <ZoneManager db={db} onUpdateDb={updateDb} onShowToast={showToast} />
            )}

            {(routeBase === 'pops' || routeBase === 'pkgs') && (
              <PopAndPackages
                db={db}
                subview={routeBase === 'pkgs' ? 'pkgs' : 'pops'}
                onUpdateDb={updateDb}
                onShowToast={showToast}
              />
            )}

            {routeBase === 'bal' && (
              <FinancialBalances db={db} session={session} subview={routeSub || 'admin'} />
            )}

            {routeBase === 'pay' && (
              <PaymentVerification db={db} onUpdateDb={updateDb} onShowToast={showToast} />
            )}

            {routeBase === 'bk' && (
              <BkashStatementManager db={db} onUpdateDb={updateDb} onShowToast={showToast} />
            )}

            {routeBase === 'net' && (
              <NetworkManager
                db={db}
                subview={routeSub || 'dia'}
                onUpdateDb={updateDb}
                onShowToast={showToast}
              />
            )}

            {routeBase === 'rep' && (
              <ReportsManager db={db} session={session} subview={(routeSub as any) || 'ct'} />
            )}

            {routeBase === 'mig' && (
              <MigrationManager
                db={db}
                onUpdateDb={updateDb}
                onShowToast={showToast}
                openCreateModal={routeSub === 'new'}
              />
            )}

            {routeBase === 'st' && routeSub === 'mt' && (
              <MikroTikBridgeView
                db={db}
                mikrotikStatus={mikrotikStatus}
                mikrotikBridgeOnline={mikrotikBridgeOnline}
                onUpdateDb={updateDb}
                onShowToast={showToast}
                onPollMikrotik={pollMikrotik}
              />
            )}

            {routeBase === 'st' && routeSub === 'pay' && (
              <SettingsAdmin db={db} onUpdateDb={updateDb} onShowToast={showToast} />
            )}

            {routeBase === 'rs' && (
              <ResellerManager
                db={db}
                subview={(routeSub as any) || 'list'}
                onUpdateDb={updateDb}
                onShowToast={showToast}
              />
            )}

            {routeBase === 'sup' && (
              <SupportTicketsAdmin db={db} onUpdateDb={updateDb} onShowToast={showToast} />
            )}

            {routeBase === 'hr' && (
              <HrManager
                db={db}
                subview={(routeSub as any) || 'emp'}
                onUpdateDb={updateDb}
                onShowToast={showToast}
              />
            )}

            {routeBase === 'logs' && session.type === 'admin' && (
              <ActivityLogs db={db} portalMode="live" onShowToast={showToast} />
            )}

            {routeBase === 'profile' && (
              <ProfileView
                db={db}
                session={session}
                onUpdateDb={updateDb}
                onShowToast={showToast}
              />
            )}
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="no-print py-4 px-3 border-t border-[var(--ln)] text-center text-[11px] text-[var(--mu)]">
        Copyright © 2026 {db.set.companyName || 'AMENA HOLDINGS (ISP)'}. All rights reserved. ·{' '}
        {session.type === 'cl'
          ? 'Customer Self-Care Portal'
          : session.type === 'rs'
          ? 'Reseller Franchise CRM'
          : session.type === 'emp'
          ? 'Staff Operations Portal'
          : 'ISP Master Administration CRM'}
      </footer>

      {/* Printable Invoice Modal */}
      {activeInvoice && (
        <InvoiceModal
          invoice={activeInvoice}
          db={db}
          onClose={() => setActiveInvoice(null)}
        />
      )}

      {/* Toast Notification Pill */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-slate-900/95 backdrop-blur-xs text-white px-5 py-2.5 rounded-full text-xs font-semibold shadow-2xl z-50 border border-slate-700 animate-fade-in flex items-center gap-2">
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <FirebaseProvider>
      <AppContent />
    </FirebaseProvider>
  );
}
