import React, { useState, useEffect, useMemo } from 'react';
import {
  Client,
  DatabaseState,
  AuthSession,
  Transaction,
  SupportTicket,
} from '../../types';
import {
  tk,
  T0,
  addDays,
  generateId,
  detectRouterVendor,
  parseUptimeToMinutes,
} from '../../data/seed';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  AreaChart,
  Area,
} from 'recharts';
import {
  ArrowLeft,
  User,
  Hash,
  Tag,
  MapPin,
  Phone,
  Box,
  CreditCard,
  Activity,
  Calendar,
  Wifi,
  LogIn,
  Lock,
  Unlock,
  Globe,
  Router,
  LogOut,
  Clock,
  Share2,
  Server,
  Eye,
  EyeOff,
  Edit2,
  Copy,
  Check,
  Zap,
  WifiOff,
  Power,
  RefreshCw,
  Radio,
  Camera,
  ExternalLink,
  BarChart2,
  X,
  Send,
  LifeBuoy,
  ChevronLeft,
  ChevronRight,
  HardDriveDownload,
  HardDriveUpload,
  Cpu,
  Thermometer,
  Ruler,
  Trash2,
} from 'lucide-react';

interface ClientDetailViewProps {
  client: Client;
  db: DatabaseState;
  session: AuthSession;
  onBack: () => void;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
  onDeleteClient?: (client: Client) => void;
}

type DetailTab = 'dashboard' | 'details' | 'sessions' | 'traffic';
type UsagePeriod = 'daily' | 'weekly' | 'monthly';

interface TrafficSample {
  time: string;
  rxMbps: number;
  txMbps: number;
  rxBps: number;
  txBps: number;
}

function formatPrettyDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T10:00:00');
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatBps(bps: number): string {
  if (!bps || bps <= 0) return '0 bps';
  if (bps >= 1_000_000) return `${(bps / 1_000_000).toFixed(2)} Mbps`;
  if (bps >= 1_000) return `${(bps / 1_000).toFixed(1)} Kbps`;
  return `${Math.round(bps)} bps`;
}

function formatMb(mb: number): { value: string; unit: string } {
  if (mb >= 1024) return { value: (mb / 1024).toFixed(2), unit: 'GB' };
  return { value: mb.toFixed(2), unit: 'MB' };
}

export const ClientDetailView: React.FC<ClientDetailViewProps> = ({
  client,
  db,
  session,
  onBack,
  onUpdateDb,
  onShowToast,
  onDeleteClient,
}) => {
  const [activeTab, setActiveTab] = useState<DetailTab>('dashboard');
  const [showPw, setShowPw] = useState(false);
  const [editingPw, setEditingPw] = useState(false);
  const [newPwValue, setNewPwValue] = useState(client.pw);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Quick action states
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [pingResult, setPingResult] = useState<{
    ok: boolean;
    source: string;
    address: string;
    sent: number;
    received: number;
    lossPct: number;
    avgRttMs: number | null;
    error?: string;
  } | null>(null);

  // Modals & floating sheets
  const [showTrafficModal, setShowTrafficModal] = useState(false);
  const [showQuickFabMenu, setShowQuickFabMenu] = useState(false);
  const [showTopupModal, setShowTopupModal] = useState(false);
  const [topupAmount, setTopupAmount] = useState(500);
  const [showPkgModal, setShowPkgModal] = useState(false);
  const [selectedPkg, setSelectedPkg] = useState(client.pkg);
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketNote, setTicketNote] = useState('');
  const [ticketPr, setTicketPr] = useState<'Low' | 'Medium' | 'High'>('Medium');

  // Usage History state
  const [usagePeriod, setUsagePeriod] = useState<UsagePeriod>('daily');
  const [usageOffset, setUsageOffset] = useState(0);

  // Live traffic telemetry
  const [liveTraffic, setLiveTraffic] = useState<{
    online: boolean;
    rxBps: number;
    txBps: number;
    uptime: string;
    address: string;
    callerId: string;
    bytesIn: number;
    bytesOut: number;
    error?: string;
  }>({
    online: client.conn === 'Online',
    rxBps: 0,
    txBps: 0,
    uptime: client.up || '0s',
    address: client.ip || '',
    callerId: client.callerId || '',
    bytesIn: client.rxBytes || 0,
    bytesOut: client.txBytes || 0,
  });
  const [trafficHistory, setTrafficHistory] = useState<TrafficSample[]>([]);

  // Details tab edit form
  const [editForm, setEditForm] = useState({
    name: client.name,
    mobile: client.mobile,
    address: client.address,
    clientType: client.clientType || 'Retail',
    zone: client.zone,
    ownerName: client.ownerName || '',
    oltName: client.oltName || '',
    oltIp: client.oltIp || '',
    onuPort: client.onuPort || '',
    onuMac: client.onuMac || '',
    onuPower: client.onuPower || '',
    onuTemp: client.onuTemp || '',
    onuDistance: client.onuDistance || '',
    onuModel: client.onuModel || '',
  });

  useEffect(() => {
    setNewPwValue(client.pw);
    setSelectedPkg(client.pkg);
    setEditForm({
      name: client.name,
      mobile: client.mobile,
      address: client.address,
      clientType: client.clientType || 'Retail',
      zone: client.zone,
      ownerName: client.ownerName || '',
      oltName: client.oltName || '',
      oltIp: client.oltIp || '',
      onuPort: client.onuPort || '',
      onuMac: client.onuMac || '',
      onuPower: client.onuPower || '',
      onuTemp: client.onuTemp || '',
      onuDistance: client.onuDistance || '',
      onuModel: client.onuModel || '',
    });
  }, [client]);

  // Poll live traffic when Live Traffic modal OR Live Traffic tab is open
  useEffect(() => {
    if (!showTrafficModal && activeTab !== 'traffic') return;

    let cancelled = false;
    const poll = async () => {
      try {
        const qs = new URLSearchParams({
          name: client.user,
          mtHost: db.set.mt.host,
          mtPort: db.set.mt.port,
          mtUser: db.set.mt.user,
          mtPass: db.set.mt.pass,
          mtProtocol: db.set.mt.protocol || 'api',
          mtUseSsl: String(db.set.mt.useSsl || false),
        });
        const res = await fetch(`/api/mikrotik/client-traffic?${qs.toString()}`);
        const data = await res.json();
        if (cancelled) return;
        if (res.ok && data.ok) {
          setLiveTraffic({
            online: Boolean(data.online),
            rxBps: Number(data.rxBps || 0),
            txBps: Number(data.txBps || 0),
            uptime: data.uptime || '0s',
            address: data.address || client.ip || '',
            callerId: data.callerId || client.callerId || '',
            bytesIn: Number(data.bytesIn || 0),
            bytesOut: Number(data.bytesOut || 0),
          });
          setTrafficHistory((prev) => [
            ...prev.slice(-24),
            {
              time: new Date().toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              }),
              rxMbps: Math.round((Number(data.rxBps || 0) / 1_000_000) * 100) / 100,
              txMbps: Math.round((Number(data.txBps || 0) / 1_000_000) * 100) / 100,
              rxBps: Number(data.rxBps || 0),
              txBps: Number(data.txBps || 0),
            },
          ]);
        } else {
          setLiveTraffic((prev) => ({
            ...prev,
            error: data.error || 'Router not connected',
          }));
        }
      } catch (e: any) {
        if (!cancelled) {
          setLiveTraffic((prev) => ({ ...prev, error: e.message }));
        }
      }
    };

    poll();
    const timer = setInterval(poll, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [showTrafficModal, activeTab, client.user, client.ip, client.callerId, db.set.mt]);

  const pkgObj = db.PK.find((p) => p.name === client.pkg);
  const pkgPrice = pkgObj?.price || 600;
  const resellerObj = client.rs ? db.RS.find((r) => r.id === client.rs) : null;
  const ownerDisplay =
    client.ownerName || resellerObj?.name || client.zone || db.set.companyName || 'Admin';

  // Lookup matching ONU / OLT records if not stored directly on client
  const matchedOnu = db.ON.find((o) => o.cl === client.id);
  const matchedOlt = matchedOnu ? db.OL.find((l) => l.id === matchedOnu.olt) : undefined;

  const oltName = client.oltName || matchedOlt?.name || '—';
  const oltIp = client.oltIp || matchedOlt?.ip || '—';
  const onuPort = client.onuPort || matchedOnu?.port || '—';
  const onuMac = client.onuMac || matchedOnu?.mac || '—';
  const onuPower = client.onuPower || matchedOnu?.rx || '—';
  const onuTemp = client.onuTemp || '—';
  const onuDistance = client.onuDistance || '—';
  const onuUpSince = client.onuUpSince || '—';
  const onuLastUpdate = client.onuLastUpdate || '—';
  const onuModel = client.onuModel || matchedOlt?.model || '—';

  const routerVendor = client.routerVendor || detectRouterVendor(client.callerId);

  const copyText = (val: string, key: string) => {
    if (!val || val === '—') return;
    navigator.clipboard?.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const mtCredsPayload = {
    mtHost: db.set.mt.host,
    mtPort: Number(db.set.mt.port) || 8728,
    mtUser: db.set.mt.user,
    mtPass: db.set.mt.pass,
    mtProtocol: db.set.mt.protocol || 'api',
    mtUseSsl: Boolean(db.set.mt.useSsl),
    mtSafeShared: db.set.mt.safeSharedRouter !== false,
  };

  // Action Handlers
  const handleDisconnect = async () => {
    setActionBusy('disconnect');
    try {
      const res = await fetch('/api/mikrotik/kick-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: client.user, ...mtCredsPayload }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Disconnect failed');

      onUpdateDb((prev) => ({
        ...prev,
        CL: prev.CL.map((c) =>
          c.id === client.id
            ? {
                ...c,
                conn: 'Offline',
                lastLogout: new Date().toLocaleString('en-GB', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                }),
              }
            : c
        ),
      }));
      onShowToast(data.message || `Disconnected ${client.user}`);
    } catch (e: any) {
      onShowToast(`Disconnect error: ${e.message}`);
    } finally {
      setActionBusy(null);
    }
  };

  const handleToggleDisable = async () => {
    const currentlyActive = client.st === 'Active';
    setActionBusy('disable');
    try {
      const res = await fetch('/api/mikrotik/toggle-secret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user: client.user,
          disabled: currentlyActive,
          ...mtCredsPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok && db.set.mt.host && db.set.mt.pass) {
        throw new Error(data.error || 'Router secret toggle failed');
      }
      onUpdateDb((prev) => ({
        ...prev,
        CL: prev.CL.map((c) =>
          c.id === client.id
            ? {
                ...c,
                st: currentlyActive ? 'Expired' : 'Active',
                conn: currentlyActive ? 'Offline' : c.conn,
                exp: !currentlyActive && c.exp < T0 ? addDays(T0, 30) : c.exp,
              }
            : c
        ),
      }));
      onShowToast(
        currentlyActive
          ? `Subscriber ${client.user} disabled on MikroTik & CRM.`
          : `Subscriber ${client.user} enabled on MikroTik & CRM.`
      );
    } catch (e: any) {
      onShowToast(`Error: ${e.message}`);
    } finally {
      setActionBusy(null);
    }
  };

  const handleRenewId = async () => {
    const cost = pkgPrice;
    if (client.bal < cost) {
      onShowToast(`Wallet balance is ${tk(client.bal)}. Top up at least ${tk(cost - client.bal)} first.`);
      setTopupAmount(cost - client.bal);
      setShowTopupModal(true);
      return;
    }

    const nextExp = addDays(client.exp > T0 ? client.exp : T0, 30);
    setActionBusy('renew');
    try {
      if (db.set.mt.host && db.set.mt.pass) {
        await fetch('/api/mikrotik/toggle-secret', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user: client.user, disabled: false, ...mtCredsPayload }),
        }).catch(() => {});
      }

      onUpdateDb((prev) => {
        const newTx: Transaction = {
          id: generateId('TX'),
          date: T0,
          type: 'Renewal',
          who: client.name,
          wid: client.id,
          rs: client.rs || 'admin',
          amount: cost,
          note: `30 days ${client.pkg}`,
        };
        return {
          ...prev,
          CL: prev.CL.map((c) =>
            c.id === client.id
              ? { ...c, bal: c.bal - cost, exp: nextExp, st: 'Active' }
              : c
          ),
          TX: [newTx, ...prev.TX],
        };
      });
      onShowToast(`Renewed ${client.name} until ${formatPrettyDate(nextExp)}!`);
    } finally {
      setActionBusy(null);
    }
  };

  const handlePing = async () => {
    const targetIp = liveTraffic.address || client.ip;
    if (!targetIp) {
      onShowToast('No assigned IP recorded for this subscriber. Sync active sessions from MikroTik first.');
      return;
    }
    setActionBusy('ping');
    setPingResult(null);
    try {
      const res = await fetch('/api/mikrotik/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: targetIp, count: 3, ...mtCredsPayload }),
      });
      const data = await res.json();
      setPingResult({
        ok: Boolean(data.ok),
        source: data.source || 'mikrotik',
        address: targetIp,
        sent: data.sent || 3,
        received: data.received || 0,
        lossPct: data.lossPct ?? 100,
        avgRttMs: data.avgRttMs ?? null,
        error: data.error,
      });
    } catch (e: any) {
      setPingResult({
        ok: false,
        source: 'error',
        address: targetIp,
        sent: 3,
        received: 0,
        lossPct: 100,
        avgRttMs: null,
        error: e.message,
      });
    } finally {
      setActionBusy(null);
    }
  };

  const handleSnapshot = () => {
    const snap = {
      exportedAt: new Date().toISOString(),
      subscriber: {
        ...client,
        routerVendor,
        olt: { oltName, oltIp, onuPort, onuMac, onuPower, onuTemp, onuDistance, onuModel },
        liveTraffic,
      },
    };
    const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `subscriber-${client.id}-snapshot-${T0}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onShowToast(`Snapshot saved for ${client.name}`);
  };

  const handlePayLink = () => {
    const link = `${window.location.origin}/#pay/${client.id}`;
    navigator.clipboard?.writeText(link);
    onShowToast(`Payment link copied: ${link}`);
  };

  const handleSavePassword = async () => {
    if (!newPwValue.trim()) {
      onShowToast('Password cannot be empty');
      return;
    }
    const trimmed = newPwValue.trim();
    if (db.set.mt.host && db.set.mt.pass) {
      try {
        await fetch('/api/mikrotik/sync-client', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: client.user,
            password: trimmed,
            forceOverwrite: true,
            ...mtCredsPayload,
          }),
        });
      } catch {}
    }
    onUpdateDb((prev) => ({
      ...prev,
      CL: prev.CL.map((c) => (c.id === client.id ? { ...c, pw: trimmed } : c)),
    }));
    setEditingPw(false);
    onShowToast('PPPoE password updated.');
  };

  const handleToggleMacLock = () => {
    onUpdateDb((prev) => ({
      ...prev,
      CL: prev.CL.map((c) =>
        c.id === client.id ? { ...c, macLocked: !c.macLocked } : c
      ),
    }));
    onShowToast(
      client.macLocked ? 'MAC Lock released.' : `Locked to router MAC ${client.callerId || ''}.`
    );
  };

  const handleTopupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!(topupAmount > 0)) return;
    onUpdateDb((prev) => {
      let updatedRS = prev.RS;
      if (client.rs) {
        const rs = prev.RS.find((r) => r.id === client.rs);
        if (rs && rs.bal < topupAmount) {
          onShowToast(`Reseller balance too low (${tk(rs.bal)})`);
          return prev;
        }
        updatedRS = prev.RS.map((r) =>
          r.id === client.rs ? { ...r, bal: r.bal - topupAmount } : r
        );
      }
      const newTx: Transaction = {
        id: generateId('TX'),
        date: T0,
        type: 'Client Top-up',
        who: client.name,
        wid: client.id,
        rs: client.rs || 'admin',
        amount: topupAmount,
        note: `Top-up by ${session.type}`,
      };
      return {
        ...prev,
        RS: updatedRS,
        CL: prev.CL.map((c) =>
          c.id === client.id ? { ...c, bal: c.bal + topupAmount } : c
        ),
        TX: [newTx, ...prev.TX],
      };
    });
    onShowToast(`Added ${tk(topupAmount)} to ${client.name}'s wallet.`);
    setShowTopupModal(false);
  };

  const handlePkgMigration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedPkg === client.pkg) {
      setShowPkgModal(false);
      return;
    }
    if (db.set.mt.host && db.set.mt.pass) {
      await fetch('/api/mikrotik/sync-client', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: client.user,
          profile: selectedPkg.replace(/\s+/g, ''),
          forceOverwrite: true,
          ...mtCredsPayload,
        }),
      }).catch(() => {});
    }
    onUpdateDb((prev) => ({
      ...prev,
      CL: prev.CL.map((c) => (c.id === client.id ? { ...c, pkg: selectedPkg } : c)),
    }));
    onShowToast(`Package migrated to ${selectedPkg}.`);
    setShowPkgModal(false);
  };

  const handleCreateTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim()) return;
    const tkItem: SupportTicket = {
      id: generateId('TK'),
      subject: ticketSubject.trim(),
      cl: client.id,
      pr: ticketPr,
      status: 'Open',
      note: ticketNote.trim(),
      date: T0,
      rs: client.rs,
    };
    onUpdateDb((prev) => ({
      ...prev,
      TK: [tkItem, ...prev.TK],
    }));
    setTicketSubject('');
    setTicketNote('');
    setShowTicketModal(false);
    onShowToast('Support ticket created.');
  };

  const handleSaveDetails = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateDb((prev) => ({
      ...prev,
      CL: prev.CL.map((c) =>
        c.id === client.id
          ? {
              ...c,
              name: editForm.name.trim() || c.name,
              mobile: editForm.mobile.trim() || c.mobile,
              address: editForm.address.trim() || c.address,
              clientType: editForm.clientType,
              zone: editForm.zone,
              ownerName: editForm.ownerName.trim() || undefined,
              oltName: editForm.oltName.trim() || undefined,
              oltIp: editForm.oltIp.trim() || undefined,
              onuPort: editForm.onuPort.trim() || undefined,
              onuMac: editForm.onuMac.trim() || undefined,
              onuPower: editForm.onuPower.trim() || undefined,
              onuTemp: editForm.onuTemp.trim() || undefined,
              onuDistance: editForm.onuDistance.trim() || undefined,
              onuModel: editForm.onuModel.trim() || undefined,
              onuLastUpdate: new Date().toLocaleTimeString(),
            }
          : c
      ),
    }));
    onShowToast('Subscriber profile & OLT info saved.');
    setActiveTab('dashboard');
  };

  // Compute Usage History buckets from real db.USG + db.USG_MIN + active session telemetry
  const usageData = useMemo(() => {
    const getDayUsage = (dateStr: string): [number, number] => {
      if (db.USG?.[client.user]?.[dateStr]) {
        return db.USG[client.user][dateStr];
      }
      if (dateStr === T0 && (liveTraffic.bytesOut || liveTraffic.bytesIn || client.rxBytes || client.txBytes)) {
        const downBytes = liveTraffic.bytesOut || client.rxBytes || 0;
        const upBytes = liveTraffic.bytesIn || client.txBytes || 0;
        return [
          Math.round((downBytes / (1024 * 1024)) * 100) / 100,
          Math.round((upBytes / (1024 * 1024)) * 100) / 100,
        ];
      }
      return [0, 0];
    };

    const getDayMinutes = (dateStr: string): number => {
      const stored = db.USG_MIN?.[client.user]?.[dateStr];
      if (typeof stored === 'number') return stored;
      if (dateStr === T0) {
        return liveTraffic.uptime
          ? parseUptimeToMinutes(liveTraffic.uptime)
          : client.sessionMinutes || 0;
      }
      return 0;
    };

    const buckets: Array<{
      label: string;
      download: number;
      upload: number;
      minutes: number;
      rangeDate: string;
    }> = [];
    if (usagePeriod === 'daily') {
      for (let i = 29; i >= 0; i--) {
        const d = addDays(T0, -i - usageOffset * 30);
        const [dn, up] = getDayUsage(d);
        const mins = getDayMinutes(d);
        const parsed = new Date(d + 'T12:00:00');
        const label = parsed.toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
        buckets.push({ label, download: dn, upload: up, minutes: Math.round(mins), rangeDate: d });
      }
    } else if (usagePeriod === 'weekly') {
      for (let i = 7; i >= 0; i--) {
        let dn = 0;
        let up = 0;
        let mins = 0;
        const end = -i * 7 - usageOffset * 56;
        const startStr = addDays(T0, end - 6);
        for (let j = 6; j >= 0; j--) {
          const day = addDays(T0, end - j);
          const [dDn, dUp] = getDayUsage(day);
          dn += dDn;
          up += dUp;
          mins += getDayMinutes(day);
        }
        buckets.push({
          label: `W${8 - i}`,
          download: Math.round(dn * 100) / 100,
          upload: Math.round(up * 100) / 100,
          minutes: Math.round(mins),
          rangeDate: startStr,
        });
      }
    } else {
      const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      for (let i = 11; i >= 0; i--) {
        const ref = new Date();
        ref.setDate(1);
        ref.setMonth(ref.getMonth() - i - usageOffset * 12);
        const y = ref.getFullYear();
        const m = ref.getMonth() + 1;
        const last = new Date(y, m, 0).getDate();
        let dn = 0;
        let up = 0;
        let mins = 0;
        for (let d = 1; d <= last; d++) {
          const ds = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          const [dDn, dUp] = getDayUsage(ds);
          dn += dDn;
          up += dUp;
          mins += getDayMinutes(ds);
        }
        buckets.push({
          label: `${MONTHS[m - 1]} ${String(y).slice(2)}`,
          download: Math.round(dn * 100) / 100,
          upload: Math.round(up * 100) / 100,
          minutes: Math.round(mins),
          rangeDate: `${y}-${String(m).padStart(2, '0')}-01`,
        });
      }
    }
    return buckets;
  }, [usagePeriod, usageOffset, db.USG, db.USG_MIN, client.user, client.rxBytes, client.txBytes, client.sessionMinutes, liveTraffic]);

  const sumDownMb = usageData.reduce((a, b) => a + b.download, 0);
  const sumUpMb = usageData.reduce((a, b) => a + b.upload, 0);
  const sumTotalMb = sumDownMb + sumUpMb;
  const sumMinutes = usageData.reduce((a, b) => a + b.minutes, 0);
  const downFmt = formatMb(sumDownMb);
  const upFmt = formatMb(sumUpMb);
  const totalFmt = formatMb(sumTotalMb);
  const hrsConnected = Math.floor(sumMinutes / 60);
  const minsRemainder = sumMinutes % 60;

  const rangeStart = usageData[0]?.rangeDate;
  const rangeEnd = usageData[usageData.length - 1]?.rangeDate;

  const clientTx = db.TX.filter((t) => t.wid === client.id).slice(0, 15);
  const clientLogs = (db.ACT || [])
    .filter((a) => a.targetId === client.id || a.targetName === client.name)
    .slice(0, 15);

  const isOnline = liveTraffic.online || client.conn === 'Online';

  return (
    <div className="space-y-4 pb-20 relative">
      {/* Header Breadcrumb */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={onBack}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--cd)] border border-[var(--ln)] hover:bg-[var(--bt)] text-xs font-semibold text-[var(--tx)] transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
          <span className="text-[var(--mu)]">|</span>
          <h1 className="text-base sm:text-lg font-extrabold text-[var(--tx)] truncate">
            {client.name}
          </h1>
        </div>
        {onDeleteClient && session.type === 'admin' && (
          <button
            onClick={() => onDeleteClient(client)}
            className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20 transition-colors cursor-pointer"
            title="Delete Subscriber"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* 6 Summary KPI Tiles (Organic Screenshot Structure) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="p-3.5 rounded-xl bg-[var(--cd)] border border-[var(--ln)] text-center">
          <div className="text-[10px] font-bold text-[var(--mu)] tracking-wider uppercase">
            CLIENT ID
          </div>
          <div className="text-sm font-extrabold text-violet-400 font-mono tabular-nums mt-1">
            {client.id}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[var(--cd)] border border-[var(--ln)] text-center">
          <div className="text-[10px] font-bold text-[var(--mu)] tracking-wider uppercase">
            CLIENT NAME
          </div>
          <div className="text-sm font-extrabold text-sky-400 truncate mt-1">
            {client.name}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[var(--cd)] border border-[var(--ln)] text-center">
          <div className="text-[10px] font-bold text-[var(--mu)] tracking-wider uppercase">
            CONNECTION
          </div>
          <div
            className={`text-sm font-extrabold mt-1 flex items-center justify-center gap-1.5 ${
              isOnline ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isOnline ? 'bg-emerald-400' : 'bg-rose-400'
              }`}
            />
            <span>{isOnline ? 'Online' : 'Offline'}</span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[var(--cd)] border border-[var(--ln)] text-center">
          <div className="text-[10px] font-bold text-[var(--mu)] tracking-wider uppercase">
            PACKAGE
          </div>
          <div className="text-sm font-extrabold text-emerald-400 tabular-nums mt-1 truncate">
            {client.pkg}@{pkgPrice}Tk
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[var(--cd)] border border-[var(--ln)] text-center">
          <div className="text-[10px] font-bold text-[var(--mu)] tracking-wider uppercase">
            EXPIRE DATE
          </div>
          <div className="text-sm font-extrabold text-amber-400 tabular-nums mt-1">
            {formatPrettyDate(client.exp)}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[var(--cd)] border border-[var(--ln)] text-center">
          <div className="text-[10px] font-bold text-[var(--mu)] tracking-wider uppercase">
            SUBSCRIPTION STATUS
          </div>
          <div
            className={`text-sm font-extrabold mt-1 flex items-center justify-center gap-1 ${
              client.st === 'Active' ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{client.st === 'Active' ? 'Registered' : 'Expired'}</span>
          </div>
        </div>
      </div>

      {/* Section Sub-Tabs */}
      <div className="flex items-center gap-1 border-b border-[var(--ln)] overflow-x-auto">
        {(
          [
            ['dashboard', 'Dashboard'],
            ['details', 'Details'],
            ['sessions', 'Session History'],
            ['traffic', 'Live Traffic'],
          ] as Array<[DetailTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`px-4 py-2.5 text-xs font-bold whitespace-nowrap transition-colors border-b-2 cursor-pointer ${
              activeTab === key
                ? 'border-[#3b82f6] text-[#3b82f6]'
                : 'border-transparent text-[var(--mu)] hover:text-[var(--tx)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* CLIENT INFO CARD */}
            <div className="rounded-xl bg-[var(--cd)] border border-[var(--ln)] border-t-2 border-t-[#3b82f6] overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--ln)]">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-[#3b82f6]/15 text-[#3b82f6] flex items-center justify-center">
                    <User className="w-4 h-4" />
                  </div>
                  <h2 className="text-sm font-bold text-[var(--tx)]">Client Info</h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      copyText(
                        `${client.name} (${client.id}) - ${client.mobile} - ${client.pkg}`,
                        'clientAll'
                      )
                    }
                    className="p-1.5 rounded-lg hover:bg-[var(--bt)] text-[var(--mu)] hover:text-[var(--tx)] cursor-pointer"
                    title="Copy Client Info"
                  >
                    {copiedKey === 'clientAll' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <span
                    className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold ${
                      client.st === 'Active'
                        ? 'bg-[#10b981] text-white'
                        : 'bg-rose-500 text-white'
                    }`}
                  >
                    {client.st}
                  </span>
                </div>
              </div>

              <div className="p-3 space-y-1.5 text-xs">
                {[
                  {
                    icon: Hash,
                    iconColor: 'text-sky-400 bg-sky-500/15',
                    label: 'Client ID',
                    value: (
                      <div className="flex items-center gap-1.5 font-mono font-bold text-[var(--tx)]">
                        <span>{client.id}</span>
                        <button
                          onClick={() => copyText(client.id, 'cid')}
                          className="text-[var(--mu)] hover:text-[var(--tx)] cursor-pointer"
                          title="Copy ID"
                        >
                          {copiedKey === 'cid' ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    ),
                  },
                  {
                    icon: User,
                    iconColor: 'text-amber-400 bg-amber-500/15',
                    label: 'Client Name',
                    value: <span className="font-bold text-[var(--tx)]">{client.name}</span>,
                  },
                  {
                    icon: Tag,
                    iconColor: 'text-cyan-400 bg-cyan-500/15',
                    label: 'Client Type',
                    value: (
                      <span className="font-semibold text-[var(--tx)]">
                        {client.clientType || 'Retail'}
                      </span>
                    ),
                  },
                  {
                    icon: MapPin,
                    iconColor: 'text-rose-400 bg-rose-500/15',
                    label: 'Address',
                    value: <span className="text-[var(--tx)]">{client.address || '—'}</span>,
                  },
                  {
                    icon: Phone,
                    iconColor: 'text-emerald-400 bg-emerald-500/15',
                    label: 'Mobile',
                    value: (
                      <span className="font-mono font-semibold text-[var(--tx)]">
                        {client.mobile || '—'}
                      </span>
                    ),
                  },
                  {
                    icon: Box,
                    iconColor: 'text-violet-400 bg-violet-500/15',
                    label: 'Package',
                    value: (
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[var(--tx)]">{client.pkg}</span>
                        <button
                          onClick={() => setShowPkgModal(true)}
                          className="text-sky-400 hover:text-sky-300 cursor-pointer"
                          title="Migrate Package"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ),
                  },
                  {
                    icon: CreditCard,
                    iconColor: 'text-emerald-400 bg-emerald-500/15',
                    label: 'Balance',
                    value: (
                      <span className="font-bold text-[var(--tx)] tabular-nums">
                        TK {client.bal.toLocaleString('en-IN')}
                      </span>
                    ),
                  },
                  {
                    icon: Activity,
                    iconColor: 'text-emerald-400 bg-emerald-500/15',
                    label: 'Sub. Status',
                    value: (
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          client.st === 'Active'
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                        }`}
                      >
                        {client.st === 'Active' ? 'Registered' : 'Expired'}
                      </span>
                    ),
                  },
                  {
                    icon: Calendar,
                    iconColor: 'text-rose-400 bg-rose-500/15',
                    label: 'Expired Date',
                    value: (
                      <span className="font-semibold text-[var(--tx)] tabular-nums">
                        {formatPrettyDate(client.exp)}
                      </span>
                    ),
                  },
                  {
                    icon: User,
                    iconColor: 'text-indigo-400 bg-indigo-500/15',
                    label: 'Owner',
                    value: <span className="font-semibold text-[var(--tx)]">{ownerDisplay}</span>,
                  },
                ].map((row, idx) => {
                  const Icon = row.icon;
                  return (
                    <div
                      key={idx}
                      className="flex items-center gap-3 px-2.5 py-2 rounded-lg bg-[var(--bt)]/60"
                    >
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${row.iconColor}`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <span className="w-24 text-[var(--mu)] font-semibold shrink-0">
                        {row.label}
                      </span>
                      <span className="text-[var(--mu)]">|</span>
                      <div className="flex-1 min-w-0 truncate">{row.value}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* CONNECTION CARD */}
            <div
              className={`rounded-xl bg-[var(--cd)] border border-[var(--ln)] border-t-2 overflow-hidden ${
                isOnline ? 'border-t-[#10b981]' : 'border-t-rose-500'
              }`}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--ln)]">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                      isOnline
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-rose-500/15 text-rose-400'
                    }`}
                  >
                    <Wifi className="w-4 h-4" />
                  </div>
                  <h2 className="text-sm font-bold text-[var(--tx)]">Connection</h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      copyText(`User: ${client.user} / Pass: ${client.pw}`, 'connAll')
                    }
                    className="p-1.5 rounded-lg hover:bg-[var(--bt)] text-[var(--mu)] hover:text-[var(--tx)] cursor-pointer"
                    title="Copy PPPoE Credentials"
                  >
                    {copiedKey === 'connAll' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <span
                    className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold flex items-center gap-1 ${
                      isOnline
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isOnline ? 'bg-emerald-400' : 'bg-rose-400'
                      }`}
                    />
                    <span>{isOnline ? 'Online' : 'Offline'}</span>
                  </span>
                </div>
              </div>

              <div className="p-3 space-y-1.5 text-xs">
                {/* Login ID */}
                <div className="flex items-center gap-3 px-2.5 py-2 rounded-lg bg-[var(--bt)]/60">
                  <div className="w-7 h-7 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center shrink-0">
                    <LogIn className="w-3.5 h-3.5" />
                  </div>
                  <span className="w-24 text-[var(--mu)] font-semibold shrink-0">Login ID</span>
                  <span className="text-[var(--mu)]">|</span>
                  <div className="flex items-center gap-1.5 font-mono font-bold text-[var(--tx)]">
                    <span>{client.user}</span>
                    <button
                      onClick={() => copyText(client.user, 'loginId')}
                      className="text-[var(--mu)] hover:text-[var(--tx)] cursor-pointer"
                    >
                      {copiedKey === 'loginId' ? (
                        <Check className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Password */}
                <div className="flex items-center gap-3 px-2.5 py-2 rounded-lg bg-[var(--bt)]/60">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                    <Lock className="w-3.5 h-3.5" />
                  </div>
                  <span className="w-24 text-[var(--mu)] font-semibold shrink-0">Password</span>
                  <span className="text-[var(--mu)]">|</span>
                  {editingPw ? (
                    <div className="flex items-center gap-1.5 flex-1">
                      <input
                        type="text"
                        value={newPwValue}
                        onChange={(e) => setNewPwValue(e.target.value)}
                        className="px-2 py-0.5 rounded bg-[var(--cd)] border border-[var(--ln)] font-mono text-xs text-[var(--tx)] w-28 outline-none"
                      />
                      <button
                        onClick={handleSavePassword}
                        className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        onClick={() => {
                          setEditingPw(false);
                          setNewPwValue(client.pw);
                        }}
                        className="px-2 py-0.5 rounded bg-[var(--cd)] text-[var(--mu)] text-[10px] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 font-mono font-bold text-[var(--tx)]">
                      <span>{showPw ? client.pw : '••••••'}</span>
                      <button
                        onClick={() => setShowPw((s) => !s)}
                        className="p-1 rounded hover:bg-[var(--cd)] text-sky-400 cursor-pointer"
                        title={showPw ? 'Hide Password' : 'Reveal Password'}
                      >
                        {showPw ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        onClick={() => setEditingPw(true)}
                        className="p-1 rounded hover:bg-[var(--cd)] text-sky-400 cursor-pointer"
                        title="Change Password"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Assigned IP */}
                <div className="flex items-center gap-3 px-2.5 py-2 rounded-lg bg-[var(--bt)]/60">
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                    <Globe className="w-3.5 h-3.5" />
                  </div>
                  <span className="w-24 text-[var(--mu)] font-semibold shrink-0">Assigned IP</span>
                  <span className="text-[var(--mu)]">|</span>
                  <span className="font-mono font-semibold text-[var(--tx)]">
                    {liveTraffic.address || client.ip || '—'}
                  </span>
                </div>

                {/* Router MAC */}
                <div className="flex items-center gap-3 px-2.5 py-2 rounded-lg bg-[var(--bt)]/60">
                  <div className="w-7 h-7 rounded-lg bg-slate-500/15 text-slate-300 flex items-center justify-center shrink-0">
                    <Wifi className="w-3.5 h-3.5" />
                  </div>
                  <span className="w-24 text-[var(--mu)] font-semibold shrink-0">Router MAC</span>
                  <span className="text-[var(--mu)]">|</span>
                  <div className="flex items-center gap-2 font-mono font-semibold text-[var(--tx)] min-w-0">
                    <span className="truncate">{liveTraffic.callerId || client.callerId || '—'}</span>
                    <button
                      onClick={handleToggleMacLock}
                      className={`px-2 py-0.5 rounded border text-[10px] font-bold flex items-center gap-1 cursor-pointer shrink-0 ${
                        client.macLocked
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                          : 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                      }`}
                      title="Toggle Router MAC Lock"
                    >
                      {client.macLocked ? (
                        <Lock className="w-3 h-3" />
                      ) : (
                        <Unlock className="w-3 h-3" />
                      )}
                      <span>{client.macLocked ? 'Locked' : 'Unlocked'}</span>
                    </button>
                  </div>
                </div>

                {/* Remaining Connection rows */}
                {[
                  {
                    icon: Router,
                    color: 'text-sky-400 bg-sky-500/15',
                    label: 'Router Name',
                    val: routerVendor,
                  },
                  {
                    icon: LogOut,
                    color: 'text-indigo-400 bg-indigo-500/15',
                    label: 'Last Logout',
                    val: client.lastLogout || '—',
                  },
                  {
                    icon: Clock,
                    color: 'text-amber-400 bg-amber-500/15',
                    label: 'Session Time',
                    val: liveTraffic.uptime || client.up || '—',
                  },
                  {
                    icon: Share2,
                    color: 'text-sky-400 bg-sky-500/15',
                    label: 'Conn. Port',
                    val: client.connPort || onuPort || '—',
                  },
                  {
                    icon: Server,
                    color: 'text-cyan-400 bg-cyan-500/15',
                    label: 'NAS IP',
                    val: client.nasIp || db.set.mt.host || '—',
                  },
                  {
                    icon: Server,
                    color: 'text-emerald-400 bg-emerald-500/15',
                    label: 'NAS Name',
                    val: client.nasName || 'MikroTik Core',
                  },
                ].map((r, i) => {
                  const Icon = r.icon;
                  return (
                    <div
                      key={i}
                      className="flex items-center gap-3 px-2.5 py-2 rounded-lg bg-[var(--bt)]/60"
                    >
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${r.color}`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <span className="w-24 text-[var(--mu)] font-semibold shrink-0">
                        {r.label}
                      </span>
                      <span className="text-[var(--mu)]">|</span>
                      <span className="font-medium text-[var(--tx)] truncate">{r.val}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* OLT INFORMATION CARD */}
          <div className="rounded-xl bg-[var(--cd)] border border-[var(--ln)] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--ln)]">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-cyan-500/15 text-cyan-400 flex items-center justify-center">
                  <Cpu className="w-4 h-4" />
                </div>
                <h2 className="text-sm font-bold text-[var(--tx)]">OLT Information</h2>
              </div>
              <button
                onClick={() => setActiveTab('details')}
                className="text-xs font-semibold text-[#3b82f6] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Edit2 className="w-3 h-3" />
                <span>Edit ONU Info</span>
              </button>
            </div>

            <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-1.5 text-xs">
              {[
                { icon: Server, label: 'OLT Name', val: oltName },
                { icon: Globe, label: 'OLT IP', val: oltIp },
                { icon: Share2, label: 'ONU Port', val: onuPort },
                { icon: Wifi, label: 'ONU MAC', val: onuMac },
                { icon: Zap, label: 'ONU Power', val: onuPower },
                { icon: Thermometer, label: 'ONU Temp.', val: onuTemp },
                { icon: Ruler, label: 'Distance', val: onuDistance },
                { icon: Clock, label: 'Up Since', val: onuUpSince },
                { icon: Clock, label: 'Last Update', val: onuLastUpdate },
                { icon: Cpu, label: 'ONU Model', val: onuModel },
              ].map((item, i) => {
                const Icon = item.icon;
                return (
                  <div
                    key={i}
                    className="flex items-center gap-3 px-2.5 py-2 rounded-lg bg-[var(--bt)]/60"
                  >
                    <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <span className="w-24 text-[var(--mu)] font-semibold shrink-0">
                      {item.label}
                    </span>
                    <span className="text-[var(--mu)]">|</span>
                    <span className="font-mono text-[var(--tx)] truncate">{item.val}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* QUICK ACTIONS BAR (Matches Reference Screenshot Layout) */}
          <div className="p-4 rounded-xl bg-[var(--cd)] border border-[var(--ln)] space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 mr-2 text-xs font-bold text-[var(--tx)]">
                <Zap className="w-4 h-4 text-amber-400" />
                <span>Quick Actions</span>
              </div>

              <button
                onClick={handleDisconnect}
                disabled={actionBusy === 'disconnect'}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-[11px] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <WifiOff className="w-3.5 h-3.5" />
                <span>DISCONNECT</span>
              </button>

              <button
                onClick={handleToggleDisable}
                disabled={actionBusy === 'disable'}
                className={`px-3 py-1.5 rounded-lg font-extrabold text-[11px] flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  client.st === 'Active'
                    ? 'bg-rose-500 hover:bg-rose-600 text-white'
                    : 'bg-emerald-500 hover:bg-emerald-600 text-white'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{client.st === 'Active' ? 'DISABLE' : 'ENABLE'}</span>
              </button>

              <button
                onClick={handleRenewId}
                disabled={actionBusy === 'renew'}
                className="px-3 py-1.5 rounded-lg bg-[#3b82f6] hover:bg-[#2563eb] text-white font-extrabold text-[11px] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>RENEW ID</span>
              </button>

              <button
                onClick={handlePing}
                disabled={actionBusy === 'ping'}
                className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-extrabold text-[11px] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Radio className="w-3.5 h-3.5" />
                <span>{actionBusy === 'ping' ? 'PINGING...' : 'PING'}</span>
              </button>

              <button
                onClick={handleSnapshot}
                className="px-3 py-1.5 rounded-lg bg-[#1d2a3d] hover:bg-[#25364e] text-[#e6edf6] border border-[#243347] font-extrabold text-[11px] flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-sky-400" />
                <span>SNAPSHOT</span>
              </button>

              <button
                onClick={handlePayLink}
                className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/40 font-extrabold text-[11px] flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>PAY LINK</span>
              </button>
            </div>

            {pingResult && (
              <div
                className={`p-3 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  pingResult.ok && pingResult.received > 0
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                }`}
              >
                <div className="font-mono">
                  PING {pingResult.address} via {pingResult.source.toUpperCase()}: {pingResult.received}/
                  {pingResult.sent} packets &middot; {pingResult.lossPct}% loss
                  {pingResult.avgRttMs !== null ? ` · Avg RTT ${pingResult.avgRttMs} ms` : ''}
                  {pingResult.error ? ` — ${pingResult.error}` : ''}
                </div>
                <button
                  onClick={() => setPingResult(null)}
                  className="text-[var(--mu)] hover:text-[var(--tx)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* USAGE HISTORY CARD */}
          <div className="p-4 rounded-xl bg-[var(--cd)] border border-[var(--ln)] border-t-2 border-t-[#3b82f6] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-[#3b82f6]" />
                <h2 className="text-sm font-bold text-[var(--tx)]">Usage History</h2>
                <span className="text-xs text-[var(--mu)] tabular-nums">
                  {formatPrettyDate(rangeStart)} &ndash; {formatPrettyDate(rangeEnd)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex rounded-lg border border-[var(--ln)] overflow-hidden bg-[var(--bt)]">
                  {(['daily', 'weekly', 'monthly'] as UsagePeriod[]).map((p) => (
                    <button
                      key={p}
                      onClick={() => {
                        setUsagePeriod(p);
                        setUsageOffset(0);
                      }}
                      className={`px-3 py-1 text-xs font-bold capitalize cursor-pointer ${
                        usagePeriod === p
                          ? 'bg-[#3b82f6] text-white'
                          : 'text-[var(--mu)] hover:text-[var(--tx)]'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setUsageOffset((o) => o + 1)}
                    className="p-1.5 rounded-lg bg-[var(--bt)] border border-[var(--ln)] text-[var(--tx)] cursor-pointer"
                    title="Previous period"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setUsageOffset((o) => Math.max(0, o - 1))}
                    disabled={usageOffset === 0}
                    className="p-1.5 rounded-lg bg-[var(--bt)] border border-[var(--ln)] text-[var(--tx)] disabled:opacity-40 cursor-pointer"
                    title="Next period"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* 4 Usage KPI Tiles (MB/GB & Active Minutes) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-sky-500 text-white flex items-center justify-center shrink-0">
                  <HardDriveDownload className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[10px] font-bold text-[var(--mu)] uppercase">DOWNLOAD</div>
                  <div className="text-lg font-extrabold text-sky-400 tabular-nums">
                    {downFmt.value} <span className="text-xs">{downFmt.unit}</span>
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-orange-500/10 border border-orange-500/20 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-orange-500 text-white flex items-center justify-center shrink-0">
                  <HardDriveUpload className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[10px] font-bold text-[var(--mu)] uppercase">UPLOAD</div>
                  <div className="text-lg font-extrabold text-orange-400 tabular-nums">
                    {upFmt.value} <span className="text-xs">{upFmt.unit}</span>
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-violet-500/10 border border-violet-500/20 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-violet-500 text-white flex items-center justify-center shrink-0">
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[10px] font-bold text-[var(--mu)] uppercase">TOTAL</div>
                  <div className="text-lg font-extrabold text-violet-400 tabular-nums">
                    {totalFmt.value} <span className="text-xs">{totalFmt.unit}</span>
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[10px] font-bold text-[var(--mu)] uppercase">ACTIVE TIME</div>
                  <div className="text-base font-extrabold text-emerald-400 tabular-nums">
                    {sumMinutes} <span className="text-xs">min</span>
                  </div>
                  <div className="text-[10px] text-[var(--mu)]">
                    {hrsConnected > 0 ? `${hrsConnected}h ${minsRemainder}m connected` : 'Connected minutes'}
                  </div>
                </div>
              </div>
            </div>

            {/* Recharts Usage BarChart */}
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={usageData} margin={{ top: 8, right: 8, left: 0, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 10, fill: '#8fa1b9' }}
                    angle={-35}
                    textAnchor="end"
                    interval={usagePeriod === 'daily' ? 2 : 0}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 10, fill: '#8fa1b9' }}
                    axisLine={false}
                    tickLine={false}
                    width={45}
                  />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload || !payload.length) return null;
                      const pt = payload[0]?.payload;
                      return (
                        <div className="p-2.5 rounded-xl bg-[var(--cd)] border border-[var(--ln)] shadow-lg text-xs space-y-1">
                          <div className="font-bold text-[var(--tx)]">{label}</div>
                          <div className="text-sky-400">↓ Download: {Number(pt?.download || 0).toFixed(2)} MB</div>
                          <div className="text-orange-400">↑ Upload: {Number(pt?.upload || 0).toFixed(2)} MB</div>
                          <div className="text-emerald-400 font-bold">
                            ⏱ Connected: {pt?.minutes || 0} min
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                  <Bar dataKey="download" name="Download (MB)" fill="#2587bd" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="upload" name="Upload (MB)" fill="#f97316" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DETAILS EDIT FORM */}
      {activeTab === 'details' && (
        <form
          onSubmit={handleSaveDetails}
          className="p-5 rounded-xl bg-[var(--cd)] border border-[var(--ln)] space-y-4 text-xs"
        >
          <h3 className="text-sm font-bold text-[var(--tx)]">
            Edit Subscriber &amp; OLT Hardware Details
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              ['Subscriber Name', 'name', 'text'],
              ['Mobile Number', 'mobile', 'tel'],
              ['Address', 'address', 'text'],
              ['Client Type', 'clientType', 'text'],
              ['Owner / POP Area', 'ownerName', 'text'],
              ['OLT Name', 'oltName', 'text'],
              ['OLT IP', 'oltIp', 'text'],
              ['ONU Port', 'onuPort', 'text'],
              ['ONU MAC', 'onuMac', 'text'],
              ['ONU Optical Power', 'onuPower', 'text'],
              ['ONU Temperature', 'onuTemp', 'text'],
              ['Fiber Distance', 'onuDistance', 'text'],
              ['ONU Model', 'onuModel', 'text'],
            ].map(([label, field, type]) => (
              <div key={field}>
                <label className="block text-[10px] font-bold text-[var(--mu)] uppercase mb-1">
                  {label}
                </label>
                <input
                  type={type}
                  value={(editForm as any)[field]}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, [field]: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:border-[#3b82f6]"
                />
              </div>
            ))}
            <div>
              <label className="block text-[10px] font-bold text-[var(--mu)] uppercase mb-1">
                Zone
              </label>
              <select
                value={editForm.zone}
                onChange={(e) => setEditForm((prev) => ({ ...prev, zone: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none"
              >
                {db.Z.map((z) => (
                  <option key={z.id} value={z.name}>
                    {z.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className="px-4 py-2 rounded-lg bg-[var(--bt)] text-[var(--tx)] font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#3b82f6] hover:bg-[#2563eb] text-white font-bold cursor-pointer"
            >
              Save Details
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: SESSION HISTORY & TRANSACTIONS */}
      {activeTab === 'sessions' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-[var(--cd)] border border-[var(--ln)]">
            <h3 className="text-sm font-bold text-[var(--tx)] mb-3">
              Billing &amp; Renewal Ledger
            </h3>
            {clientTx.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--mu)]">
                No transactions recorded yet for {client.name}.
              </div>
            ) : (
              <div className="divide-y divide-[var(--ln)] text-xs">
                {clientTx.map((t) => (
                  <div key={t.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-[var(--tx)]">{t.type}</div>
                      <div className="text-[11px] text-[var(--mu)]">
                        {t.date} &middot; {t.note || '—'}
                      </div>
                    </div>
                    <span className="font-mono font-bold text-emerald-400 tabular-nums">
                      {tk(t.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-4 rounded-xl bg-[var(--cd)] border border-[var(--ln)]">
            <h3 className="text-sm font-bold text-[var(--tx)] mb-3">
              Session &amp; Audit Events
            </h3>
            {clientLogs.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--mu)]">
                No audit events logged yet for this client.
              </div>
            ) : (
              <div className="divide-y divide-[var(--ln)] text-xs">
                {clientLogs.map((l) => (
                  <div key={l.id} className="py-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[var(--tx)]">{l.action}</span>
                      <span className="text-[11px] text-[var(--mu)] font-mono">
                        {l.timestamp}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--mu)] mt-0.5">{l.details}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: LIVE TRAFFIC MONITOR */}
      {activeTab === 'traffic' && (
        <div className="p-4 rounded-xl bg-[var(--cd)] border border-[var(--ln)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[var(--tx)] flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#3b82f6]" />
                <span>Real-Time PPPoE Throughput (&lt;pppoe-{client.user}&gt;)</span>
              </h3>
              <p className="text-[11px] text-[var(--mu)]">
                Polled live from MikroTik RouterOS interface monitor-traffic every 2.5s
              </p>
            </div>
            <span
              className={`text-xs font-bold px-2.5 py-1 rounded-md ${
                liveTraffic.online
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-rose-500/15 text-rose-400'
              }`}
            >
              {liveTraffic.online ? 'Session Online' : 'Session Offline'}
            </span>
          </div>

          {liveTraffic.error && (
            <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-400">
              {liveTraffic.error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-[var(--bt)] border border-[var(--ln)]">
              <div className="text-[10px] font-bold text-[var(--mu)] uppercase">DOWNLOAD</div>
              <div className="text-lg font-extrabold text-sky-400 font-mono tabular-nums mt-1">
                {formatBps(liveTraffic.rxBps)}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-[var(--bt)] border border-[var(--ln)]">
              <div className="text-[10px] font-bold text-[var(--mu)] uppercase">UPLOAD</div>
              <div className="text-lg font-extrabold text-emerald-400 font-mono tabular-nums mt-1">
                {formatBps(liveTraffic.txBps)}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-[var(--bt)] border border-[var(--ln)]">
              <div className="text-[10px] font-bold text-[var(--mu)] uppercase">SESSION</div>
              <div className="text-sm font-extrabold text-[var(--tx)] font-mono tabular-nums mt-1">
                {liveTraffic.uptime || '0s'} &middot; IP {liveTraffic.address || '—'}
              </div>
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trafficHistory}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#8fa1b9' }} />
                <YAxis tick={{ fontSize: 10, fill: '#8fa1b9' }} unit=" Mbps" width={54} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--cd)',
                    borderColor: 'var(--ln)',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="rxMbps"
                  name="Download (Mbps)"
                  stroke="#38bdf8"
                  fill="#38bdf8"
                  fillOpacity={0.2}
                />
                <Area
                  type="monotone"
                  dataKey="txMbps"
                  name="Upload (Mbps)"
                  stroke="#10b981"
                  fill="#10b981"
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* FLOATING ACTION BUTTONS (Organic Reference Style) */}
      <div className="fixed bottom-5 right-5 z-30 flex flex-col gap-2.5">
        <button
          onClick={() => {
            setShowTrafficModal(true);
            setShowQuickFabMenu(false);
          }}
          className="w-12 h-12 rounded-full bg-[#3b82f6] hover:bg-[#2563eb] text-white shadow-xl flex items-center justify-center cursor-pointer transition-transform active:scale-95"
          title="Live Traffic Monitor"
          aria-label="Live Traffic Monitor"
        >
          <BarChart2 className="w-5 h-5" />
        </button>

        <button
          onClick={() => setShowQuickFabMenu((s) => !s)}
          className="w-12 h-12 rounded-full bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-xl flex items-center justify-center cursor-pointer transition-transform active:scale-95"
          title="Quick Actions"
          aria-label="Quick Actions"
        >
          <Zap className="w-5 h-5" />
        </button>
      </div>

      {/* FLOATING QUICK ACTIONS MENU */}
      {showQuickFabMenu && (
        <div className="fixed bottom-20 right-5 z-40 w-64 rounded-xl bg-[var(--cd)] border border-[var(--ln)] shadow-2xl overflow-hidden">
          <div className="bg-amber-500 text-slate-950 px-4 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-extrabold text-xs">
              <Zap className="w-4 h-4" />
              <span>Quick Actions</span>
            </div>
            <button
              onClick={() => setShowQuickFabMenu(false)}
              className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="divide-y divide-[var(--ln)] text-xs">
            <button
              onClick={() => {
                setShowQuickFabMenu(false);
                setShowTopupModal(true);
              }}
              className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-[var(--bt)] text-[var(--tx)] font-semibold cursor-pointer"
            >
              <Send className="w-4 h-4 text-sky-400" />
              <span>Client Top Up</span>
            </button>
            <button
              onClick={() => {
                setShowQuickFabMenu(false);
                handleDisconnect();
              }}
              className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-[var(--bt)] text-[var(--tx)] font-semibold cursor-pointer"
            >
              <Power className="w-4 h-4 text-rose-400" />
              <span>Disconnect</span>
            </button>
            <button
              onClick={() => {
                setShowQuickFabMenu(false);
                setShowPkgModal(true);
              }}
              className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-[var(--bt)] text-[var(--tx)] font-semibold cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 text-amber-400" />
              <span>Package Migration</span>
            </button>
            <button
              onClick={() => {
                setShowQuickFabMenu(false);
                setShowTicketModal(true);
              }}
              className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-[var(--bt)] text-[var(--tx)] font-semibold cursor-pointer"
            >
              <LifeBuoy className="w-4 h-4 text-cyan-400" />
              <span>Create Ticket</span>
            </button>
            <button
              onClick={() => {
                setShowQuickFabMenu(false);
                handleSnapshot();
              }}
              className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-[var(--bt)] text-[var(--tx)] font-semibold cursor-pointer"
            >
              <Camera className="w-4 h-4 text-violet-400" />
              <span>Snapshot</span>
            </button>
          </div>
        </div>
      )}

      {/* LIVE TRAFFIC FLOATING MODAL */}
      {showTrafficModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowTrafficModal(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-[var(--cd)] border border-[var(--ln)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#3b82f6] text-white px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <BarChart2 className="w-4 h-4" />
                <span>Live Traffic &mdash; {client.user}</span>
              </div>
              <button
                onClick={() => setShowTrafficModal(false)}
                className="p-1 rounded hover:bg-white/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              {liveTraffic.error && (
                <div className="text-[11px] text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg p-2">
                  {liveTraffic.error}
                </div>
              )}
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-3 rounded-lg bg-[var(--bt)] border border-[var(--ln)]">
                  <div className="text-[10px] font-bold text-[var(--mu)]">DOWNLOAD</div>
                  <div className="text-sm font-extrabold text-sky-400 font-mono tabular-nums mt-1">
                    {formatBps(liveTraffic.rxBps)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[var(--bt)] border border-[var(--ln)]">
                  <div className="text-[10px] font-bold text-[var(--mu)]">UPLOAD</div>
                  <div className="text-sm font-extrabold text-emerald-400 font-mono tabular-nums mt-1">
                    {formatBps(liveTraffic.txBps)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[var(--bt)] border border-[var(--ln)]">
                  <div className="text-[10px] font-bold text-[var(--mu)]">SESSION</div>
                  <div className="text-sm font-extrabold text-[var(--tx)] font-mono tabular-nums mt-1">
                    {liveTraffic.uptime || '0s'}
                  </div>
                </div>
              </div>
              <div className="text-[11px] text-[var(--mu)] flex items-center justify-between">
                <span>IP: {liveTraffic.address || '—'}</span>
                <span>MAC: {liveTraffic.callerId || '—'}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TOP UP MODAL */}
      {showTopupModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-xl bg-[var(--cd)] border border-[var(--ln)] p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ln)] mb-4">
              <h3 className="text-sm font-bold text-[var(--tx)]">
                Client Top Up &mdash; {client.name}
              </h3>
              <button
                onClick={() => setShowTopupModal(false)}
                className="text-[var(--mu)] hover:text-[var(--tx)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleTopupSubmit} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-[var(--mu)] uppercase mb-1">
                  Amount (BDT)
                </label>
                <input
                  type="number"
                  min={10}
                  step={10}
                  value={topupAmount}
                  onChange={(e) => setTopupAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-bold text-sm outline-none"
                  required
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowTopupModal(false)}
                  className="px-4 py-2 rounded-lg bg-[var(--bt)] text-[var(--tx)] text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  Add Balance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PACKAGE MIGRATION MODAL */}
      {showPkgModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-xl bg-[var(--cd)] border border-[var(--ln)] p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ln)] mb-4">
              <h3 className="text-sm font-bold text-[var(--tx)]">Package Migration</h3>
              <button
                onClick={() => setShowPkgModal(false)}
                className="text-[var(--mu)] hover:text-[var(--tx)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePkgMigration} className="space-y-4">
              <select
                value={selectedPkg}
                onChange={(e) => setSelectedPkg(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs font-bold outline-none"
              >
                {db.PK.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name} ({tk(p.price)}/mo)
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPkgModal(false)}
                  className="px-4 py-2 rounded-lg bg-[var(--bt)] text-[var(--tx)] text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#3b82f6] text-white text-xs font-bold cursor-pointer"
                >
                  Migrate Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE TICKET MODAL */}
      {showTicketModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-xl bg-[var(--cd)] border border-[var(--ln)] p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ln)] mb-4">
              <h3 className="text-sm font-bold text-[var(--tx)]">Create Support Ticket</h3>
              <button
                onClick={() => setShowTicketModal(false)}
                className="text-[var(--mu)] hover:text-[var(--tx)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTicket} className="space-y-3 text-xs">
              <input
                type="text"
                value={ticketSubject}
                onChange={(e) => setTicketSubject(e.target.value)}
                placeholder="Ticket Subject (e.g. Optical LOS / Slow Speed)"
                className="w-full px-3 py-2 rounded-lg border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none"
                required
              />
              <select
                value={ticketPr}
                onChange={(e) => setTicketPr(e.target.value as any)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none"
              >
                <option value="Low">Low Priority</option>
                <option value="Medium">Medium Priority</option>
                <option value="High">High Priority</option>
              </select>
              <textarea
                rows={3}
                value={ticketNote}
                onChange={(e) => setTicketNote(e.target.value)}
                placeholder="Issue details..."
                className="w-full px-3 py-2 rounded-lg border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowTicketModal(false)}
                  className="px-4 py-2 rounded-lg bg-[var(--bt)] text-[var(--tx)] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#3b82f6] text-white font-bold cursor-pointer"
                >
                  Submit Ticket
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
