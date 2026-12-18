import React, { useState, useEffect } from 'react';
import { Client, DatabaseState, AuthSession, Transaction, MikroTikActiveSession } from '../../types';
import { tk, addDays, T0, generateId, detectRouterVendor } from '../../data/seed';
import { ClientDetailView } from './ClientDetailView';
import {
  Search,
  Plus,
  Download,
  UploadCloud,
} from 'lucide-react';

interface ClientManagerProps {
  db: DatabaseState;
  session: AuthSession;
  filterMode?: string;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
  initialSelectedId?: string | null;
  onClearInitialSelected?: () => void;
  openAddModal?: boolean;
  onCloseAddModal?: () => void;
}

export const ClientManager: React.FC<ClientManagerProps> = ({
  db,
  session,
  filterMode = 'all',
  onUpdateDb,
  onShowToast,
  initialSelectedId,
  onClearInitialSelected,
  openAddModal,
  onCloseAddModal,
}) => {
  const [activeFilter, setActiveFilter] = useState<string>(filterMode);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(initialSelectedId || null);
  const [showAddModal, setShowAddModal] = useState<boolean>(Boolean(openAddModal));

  useEffect(() => {
    setActiveFilter(filterMode);
  }, [filterMode]);

  useEffect(() => {
    if (initialSelectedId) {
      setSelectedClientId(initialSelectedId);
      onClearInitialSelected?.();
    }
  }, [initialSelectedId, onClearInitialSelected]);

  useEffect(() => {
    if (openAddModal) {
      setShowAddModal(true);
      onCloseAddModal?.();
    }
  }, [openAddModal, onCloseAddModal]);

  const liveSelectedClient = selectedClientId
    ? db.CL.find((c) => c.id === selectedClientId) || null
    : null;

  // Top-up modal state
  const [topupTarget, setTopupTarget] = useState<Client | null>(null);
  const [topupAmount, setTopupAmount] = useState<number>(500);

  // New client form state
  const [formName, setFormName] = useState('');
  const [formMobile, setFormMobile] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formNid, setFormNid] = useState('');
  const [formZone, setFormZone] = useState(db.Z[0]?.name || 'SomayBazar_Juri');
  const [formPkg, setFormPkg] = useState(db.PK[0]?.name || '20 Mbps');
  const [formReseller, setFormReseller] = useState(session.type === 'rs' ? session.id : '');
  const [formExp, setFormExp] = useState(addDays(T0, 30));
  const [formBal] = useState(0);
  const [formUser, setFormUser] = useState(generateId('CL'));
  const [formPw, setFormPw] = useState('tu' + Math.floor(1000 + Math.random() * 8999));

  const isReseller = session.type === 'rs';
  const myClients = isReseller
    ? db.CL.filter((c) => c.rs === session.id)
    : db.CL;

  // Filter predicates
  const applyFilter = (c: Client) => {
    switch (activeFilter) {
      case 'active':
        return c.st === 'Active';
      case 'online':
        return c.st === 'Active' && c.conn === 'Online';
      case 'expired':
        return c.st === 'Expired';
      case 'exp7':
        return c.exp >= T0 && c.exp <= addDays(T0, 7);
      case 'last7':
        return c.exp < T0 && c.exp >= addDays(T0, -7);
      case 'today':
        return c.exp === T0;
      case 'new':
        return c.cr.slice(0, 7) === T0.slice(0, 7);
      default:
        return true;
    }
  };

  const filteredClients = myClients.filter((c) => {
    if (!applyFilter(c)) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.id.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.mobile.toLowerCase().includes(q) ||
      c.user.toLowerCase().includes(q) ||
      c.zone.toLowerCase().includes(q) ||
      c.pkg.toLowerCase().includes(q)
    );
  });

  // Actions
  const handleRenew = (client: Client) => {
    const pkg = db.PK.find((p) => p.name === client.pkg);
    const cost = pkg?.price || 700;

    if (client.bal < cost) {
      onShowToast(`Low wallet: need ${tk(cost)}, has ${tk(client.bal)}. Please top-up first.`);
      setTopupTarget(client);
      setTopupAmount(cost - client.bal);
      return;
    }

    onUpdateDb((prev) => {
      const updatedClients = prev.CL.map((c) => {
        if (c.id === client.id) {
          const newExp = addDays(c.exp > T0 ? c.exp : T0, 30);
          return {
            ...c,
            bal: c.bal - cost,
            exp: newExp,
            st: 'Active' as const,
            conn: 'Online' as const,
          };
        }
        return c;
      });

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
        CL: updatedClients,
        TX: [newTx, ...prev.TX],
      };
    });

    onShowToast(`Subscribed! ${client.name} renewed until ${addDays(client.exp > T0 ? client.exp : T0, 30)}.`);
  };

  const handleTopupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!topupTarget || !(topupAmount > 0)) return;

    onUpdateDb((prev) => {
      // Check reseller balance if applicable
      let updatedResellers = prev.RS;
      if (topupTarget.rs) {
        const reseller = prev.RS.find((r) => r.id === topupTarget.rs);
        if (reseller) {
          if (reseller.bal < topupAmount) {
            onShowToast(`Reseller balance too low (has ${tk(reseller.bal)}).`);
            return prev;
          }
          updatedResellers = prev.RS.map((r) =>
            r.id === topupTarget.rs ? { ...r, bal: r.bal - topupAmount } : r
          );
        }
      }

      const updatedClients = prev.CL.map((c) => {
        if (c.id === topupTarget.id) {
          return { ...c, bal: c.bal + topupAmount };
        }
        return c;
      });

      const newTx: Transaction = {
        id: generateId('TX'),
        date: T0,
        type: 'Client Top-up',
        who: topupTarget.name,
        wid: topupTarget.id,
        rs: topupTarget.rs || 'admin',
        amount: topupAmount,
        note: `Wallet Top-up by ${session.type}`,
      };

      return {
        ...prev,
        RS: updatedResellers,
        CL: updatedClients,
        TX: [newTx, ...prev.TX],
      };
    });

    onShowToast(`Top-up successful! Added ${tk(topupAmount)} to ${topupTarget.name}'s wallet.`);
    setTopupTarget(null);
  };

  const handleDeleteClient = (client: Client) => {
    if (!confirm(`Are you sure you want to delete subscriber ${client.name} (${client.id})?`)) {
      return;
    }

    onUpdateDb((prev) => ({
      ...prev,
      CL: prev.CL.filter((c) => c.id !== client.id),
      ON: prev.ON.filter((u) => u.cl !== client.id),
      TK: prev.TK.filter((t) => t.cl !== client.id),
    }));

    onShowToast(`Subscriber ${client.name} deleted.`);
    setSelectedClientId(null);
  };

  const handleSaveAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formMobile.trim()) {
      onShowToast('Subscriber name and mobile number are required.');
      return;
    }

    const newClient: Client = {
      id: formUser,
      name: formName.trim(),
      mobile: formMobile.trim(),
      email: formEmail.trim(),
      address: formAddress.trim() || 'Juri, Moulvibazar',
      nid: formNid.trim(),
      zone: formZone,
      pkg: formPkg,
      rs: isReseller ? session.id : formReseller,
      ownerName: isReseller
        ? db.RS.find((r) => r.id === session.id)?.name || 'Reseller'
        : db.admin.name || 'Admin',
      clientType: 'Retail',
      exp: formExp,
      bal: formBal,
      conn: 'Offline',
      user: formUser,
      pw: formPw,
      cr: T0,
      st: formExp >= T0 ? 'Active' : 'Expired',
    };

    onUpdateDb((prev) => ({
      ...prev,
      CL: [newClient, ...prev.CL],
    }));

    // Push to MikroTik RouterOS if configured
    if (db.set.mt.host && db.set.mt.pass) {
      try {
        const res = await fetch('/api/mikrotik/sync-client', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            name: newClient.user,
            password: newClient.pw,
            profile: newClient.pkg.replace(/\s+/g, ''),
            comment: `${newClient.name} [AMENA]`,
            disabled: newClient.st !== 'Active',
            mtHost: db.set.mt.host,
            mtPort: Number(db.set.mt.port) || 8728,
            mtUser: db.set.mt.user,
            mtPass: db.set.mt.pass,
            mtProtocol: db.set.mt.protocol || 'api',
            mtUseSsl: db.set.mt.useSsl || false,
            mtSafeShared: db.set.mt.safeSharedRouter !== false,
          }),
        });
        const mtResData = await res.json().catch(() => ({}));
        if (res.ok && mtResData.skippedForeign) {
          onShowToast(`Subscriber added in CRM (existing primary-portal secret '${formUser}' left untouched).`);
        } else if (res.ok) {
          onShowToast(`Subscriber added & synced safely to MikroTik! (${formUser})`);
        } else {
          onShowToast(`Subscriber saved (${formUser}). Push to router skipped.`);
        }
      } catch {
        onShowToast(`Subscriber saved! PPPoE User: ${formUser}`);
      }
    } else {
      onShowToast(`Subscriber added! PPPoE User: ${formUser} / ${formPw}`);
    }

    setShowAddModal(false);

    // Reset
    setFormName('');
    setFormMobile('');
    setFormEmail('');
    setFormAddress('');
    setFormNid('');
    setFormUser(generateId('CL'));
    setFormPw('tu' + Math.floor(1000 + Math.random() * 8999));
  };

  const [syncingRouter, setSyncingRouter] = useState(false);

  const handleImportFromRouter = async () => {
    if (!db.set.mt.host) {
      onShowToast('Please configure MikroTik Router IP & credentials first.');
      return;
    }
    if (!confirm('Import PPPoE secrets and active session telemetry from MikroTik into billing?')) {
      return;
    }
    setSyncingRouter(true);
    try {
      const qs = `host=${encodeURIComponent(db.set.mt.host)}&port=${db.set.mt.port}&user=${encodeURIComponent(
        db.set.mt.user
      )}&pass=${encodeURIComponent(db.set.mt.pass)}&protocol=${db.set.mt.protocol || 'api'}&useSsl=${
        db.set.mt.useSsl || false
      }`;

      const [secRes, liveRes] = await Promise.all([
        fetch(`/api/mikrotik/secrets?${qs}`),
        fetch(`/api/mikrotik/live?${qs}`),
      ]);

      const secData = await secRes.json();
      if (!secRes.ok) throw new Error(secData.error || 'Failed to fetch secrets from MikroTik');

      const liveData = liveRes.ok ? await liveRes.json() : { activeSessions: [] };
      const activeSessions: MikroTikActiveSession[] = Array.isArray(liveData.activeSessions)
        ? liveData.activeSessions
        : [];
      const activeMap = new Map(activeSessions.map((a) => [a.name, a]));

      const secrets = secData.secrets || [];
      if (secrets.length === 0) {
        onShowToast('No PPPoE secrets returned from router.');
        return;
      }

      onUpdateDb((prev) => {
        const updatedCL = prev.CL.map((c) => ({ ...c }));
        const existingUsers = new Map(updatedCL.map((c) => [c.user, c]));
        let nextNumericId = Math.max(
          1000000,
          ...prev.CL.map((c) => {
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
            existing.conn = s.disabled ? 'Offline' : active ? 'Online' : 'Offline';
            existing.st = s.disabled ? 'Expired' : 'Active';
            if (s.password) existing.pw = s.password;
            if (active?.address) existing.ip = active.address;
            if (active?.callerId) {
              existing.callerId = active.callerId;
              existing.routerVendor = detectRouterVendor(active.callerId);
            }
            if (active?.uptime) existing.up = active.uptime;
            if (typeof active?.bytesOut === 'number') existing.rxBytes = active.bytesOut;
            if (typeof active?.bytesIn === 'number') existing.txBytes = active.bytesIn;
            if (liveData.identity) existing.nasName = liveData.identity;
            if (prev.set.mt.host) existing.nasIp = prev.set.mt.host;
            if (s.lastLoggedOut) existing.lastLogout = s.lastLoggedOut;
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
              nasIp: prev.set.mt.host || undefined,
              lastLogout: s.lastLoggedOut || undefined,
            });
          }
        });

        return { ...prev, CL: updatedCL };
      });

      onShowToast(`Imported ${secrets.length} PPPoE subscribers (${activeSessions.length} online) from MikroTik.`);
    } catch (e: any) {
      onShowToast(`MikroTik error: ${e.message}`);
    } finally {
      setSyncingRouter(false);
    }
  };

  const handleSyncToRouter = async () => {
    if (!db.set.mt.host) {
      onShowToast('Please configure MikroTik Router IP & credentials first.');
      return;
    }
    if (!confirm(`Push ${myClients.length} subscriber PPPoE secrets to MikroTik RouterOS?`)) {
      return;
    }
    setSyncingRouter(true);
    try {
      const clientsPayload = myClients.map((c) => ({
        user: c.user,
        pass: c.pw,
        profile: c.pkg.replace(/\s+/g, ''),
        disabled: c.st !== 'Active',
      }));

      const res = await fetch('/mt/sync', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': db.set.mt.key || '',
        },
        body: JSON.stringify({
          clients: clientsPayload,
          mtHost: db.set.mt.host,
          mtPort: Number(db.set.mt.port) || 8728,
          mtUser: db.set.mt.user,
          mtPass: db.set.mt.pass,
          mtProtocol: db.set.mt.protocol || 'api',
          mtUseSsl: db.set.mt.useSsl || false,
          mtSafeShared: db.set.mt.safeSharedRouter !== false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to sync with router');

      onShowToast(
        `Synced ${data.synced ?? data.ok ?? 0} AMENA secrets (${
          data.skippedExisting || 0
        } primary-portal secrets untouched).`
      );
    } catch (e: any) {
      onShowToast(`Sync failed: ${e.message}`);
    } finally {
      setSyncingRouter(false);
    }
  };

  if (liveSelectedClient) {
    return (
      <ClientDetailView
        client={liveSelectedClient}
        db={db}
        session={session}
        onBack={() => setSelectedClientId(null)}
        onUpdateDb={onUpdateDb}
        onShowToast={onShowToast}
        onDeleteClient={handleDeleteClient}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Filter Bar */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[var(--tx)]">
            Subscriber Directory
          </h2>
          <div className="text-xs text-[var(--mu)]">
            Total {filteredClients.length} of {myClients.length} subscribers listed
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Search box */}
          <div className="flex items-center gap-2 border border-[var(--ln)] rounded-xl bg-[var(--bg)] px-3 py-1.5 focus-within:ring-2 focus-within:ring-blue-500">
            <Search className="w-3.5 h-3.5 text-[var(--mu)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, ID, phone..."
              className="bg-transparent border-0 outline-none text-xs text-[var(--tx)] placeholder-[var(--mu)] w-32 sm:w-44"
            />
          </div>

          {!isReseller && (
            <>
              <button
                onClick={handleImportFromRouter}
                disabled={syncingRouter}
                className="px-3 py-2 rounded-xl bg-[var(--bt)] hover:bg-[var(--bt)]/80 text-[var(--tx)] font-bold text-xs border border-[var(--ln)] flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Fetch all PPPoE secrets from MikroTik into client database"
              >
                <Download className="w-3.5 h-3.5 text-blue-600" />
                <span className="hidden sm:inline">রাউটার থেকে ইমপোর্ট</span>
              </button>

              <button
                onClick={handleSyncToRouter}
                disabled={syncingRouter}
                className="px-3 py-2 rounded-xl bg-[var(--bt)] hover:bg-[var(--bt)]/80 text-[var(--tx)] font-bold text-xs border border-[var(--ln)] flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Push all client credentials to MikroTik /ppp/secret"
              >
                <UploadCloud className="w-3.5 h-3.5 text-emerald-600" />
                <span className="hidden sm:inline">রাউটারে সিঙ্ক</span>
              </button>
            </>
          )}

          <button
            onClick={() => setShowAddModal(true)}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#f97d1c] to-[#ee4310] hover:from-[#ea6e0f] hover:to-[#db3c0b] text-white font-bold text-xs tracking-wide shadow-md shadow-orange-500/20 flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Subscriber</span>
          </button>
        </div>
      </div>

      {/* Filter Category Pills */}
      <div className="flex gap-1.5 border-b border-[var(--ln)] pb-2 overflow-x-auto">
        {[
          { key: 'all', label: 'All', count: myClients.length },
          { key: 'active', label: 'Active', count: myClients.filter((c) => c.st === 'Active').length },
          { key: 'online', label: 'Online', count: myClients.filter((c) => c.st === 'Active' && c.conn === 'Online').length },
          { key: 'expired', label: 'Expired / Failed', count: myClients.filter((c) => c.st === 'Expired').length },
          { key: 'exp7', label: 'Expiring in 7 Days', count: myClients.filter((c) => c.exp >= T0 && c.exp <= addDays(T0, 7)).length },
          { key: 'last7', label: 'Expired in Last 7 Days', count: myClients.filter((c) => c.exp < T0 && c.exp >= addDays(T0, -7)).length },
          { key: 'today', label: 'Expiring Today', count: myClients.filter((c) => c.exp === T0).length },
          { key: 'new', label: 'New This Month', count: myClients.filter((c) => c.cr.slice(0, 7) === T0.slice(0, 7)).length },
        ].map((f) => (
          <button
            key={f.key}
            onClick={() => setActiveFilter(f.key)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeFilter === f.key
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-[var(--mu)] hover:text-[var(--tx)] hover:bg-[var(--bt)]'
            }`}
          >
            <span>{f.label}</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                activeFilter === f.key ? 'bg-white/20 text-white' : 'bg-[var(--bt)] text-[var(--mu)]'
              }`}
            >
              {f.count}
            </span>
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
              <th className="py-2.5 px-3">Bill ID / User</th>
              <th className="py-2.5 px-3">Subscriber</th>
              <th className="py-2.5 px-3">Contact</th>
              <th className="py-2.5 px-3">Zone / Area</th>
              <th className="py-2.5 px-3">Package</th>
              <th className="py-2.5 px-3">Expiry</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3">Line</th>
              <th className="py-2.5 px-3">Balance</th>
              <th className="py-2.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--ln)]">
            {filteredClients.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-8 text-center text-[var(--mu)]">
                  No subscribers found matching the criteria.
                </td>
              </tr>
            ) : (
              filteredClients.map((client) => (
                <tr
                  key={client.id}
                  className="hover:bg-[var(--bt)]/60 transition-colors group cursor-pointer"
                  onClick={() => setSelectedClientId(client.id)}
                >
                  <td className="py-3 px-3 font-mono font-bold text-blue-600 dark:text-blue-400">
                    {client.id}
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-bold text-[var(--tx)]">{client.name}</div>
                    <div className="text-[10px] text-[var(--mu)]">PPPoE: {client.user}</div>
                  </td>
                  <td className="py-3 px-3 text-[var(--tx)] font-medium">
                    {client.mobile}
                  </td>
                  <td className="py-3 px-3 text-[var(--tx)]">{client.zone}</td>
                  <td className="py-3 px-3 font-bold text-[var(--tx)]">
                    {client.pkg}
                  </td>
                  <td className="py-3 px-3 font-semibold text-[var(--tx)]">
                    {client.exp}
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                        client.st === 'Active'
                          ? 'bg-emerald-500/15 text-emerald-600'
                          : 'bg-rose-500/15 text-rose-600'
                      }`}
                    >
                      {client.st}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`text-[9px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                        client.conn === 'Online'
                          ? 'bg-sky-500/15 text-sky-600'
                          : 'bg-slate-500/15 text-slate-500'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${client.conn === 'Online' ? 'bg-sky-500' : 'bg-slate-400'}`} />
                      {client.conn}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-extrabold text-[var(--tx)]">
                    {tk(client.bal)}
                  </td>
                  <td className="py-3 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => handleRenew(client)}
                        className="px-2 py-1 rounded-lg bg-blue-600 text-white font-bold text-[10px] hover:bg-blue-700 transition-colors cursor-pointer"
                        title="Renew Subscription (30 Days)"
                      >
                        Renew
                      </button>
                      <button
                        onClick={() => {
                          setTopupTarget(client);
                          setTopupAmount(500);
                        }}
                        className="px-2 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[10px] hover:bg-emerald-700 transition-colors cursor-pointer"
                        title="Top-up Wallet"
                      >
                        Top-up
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Top-up Modal */}
      {topupTarget && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--cd)] w-full max-w-md rounded-2xl p-5 border border-[var(--ln)] shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ln)] mb-4">
              <h3 className="font-extrabold text-sm text-[var(--tx)]">
                Top-up Wallet — {topupTarget.name}
              </h3>
              <button
                onClick={() => setTopupTarget(null)}
                className="text-[var(--mu)] hover:text-[var(--tx)] p-1 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleTopupSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                  Amount (BDT) *
                </label>
                <input
                  type="number"
                  min="50"
                  step="50"
                  value={topupAmount}
                  onChange={(e) => setTopupAmount(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>

              {topupTarget.rs && (
                <div className="p-2.5 rounded-xl bg-blue-500/10 text-xs text-blue-700 dark:text-blue-300">
                  ℹ️ This top-up will be deducted from the reseller's balance.
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTopupTarget(null)}
                  className="px-4 py-2 rounded-xl bg-[var(--bt)] text-[var(--tx)] font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 cursor-pointer"
                >
                  Add Balance ▷
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Client Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--cd)] w-full max-w-2xl rounded-2xl p-6 border border-[var(--ln)] shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ln)] mb-4">
              <h3 className="font-extrabold text-base text-[var(--tx)]">
                Add New FTTH Subscriber
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-[var(--mu)] hover:text-[var(--tx)] p-1 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveAddClient} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                    Subscriber Name *
                  </label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. Subscriber Full Name"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                    Mobile Phone *
                  </label>
                  <input
                    type="tel"
                    value={formMobile}
                    onChange={(e) => setFormMobile(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                    Zone / Area *
                  </label>
                  <select
                    value={formZone}
                    onChange={(e) => setFormZone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {db.Z.map((z) => (
                      <option key={z.id} value={z.name}>
                        {z.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                    Package Plan *
                  </label>
                  <select
                    value={formPkg}
                    onChange={(e) => setFormPkg(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {db.PK.map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.name} — {tk(p.price)}/mo
                      </option>
                    ))}
                  </select>
                </div>

                {!isReseller && (
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                      Attributed Reseller
                    </label>
                    <select
                      value={formReseller}
                      onChange={(e) => setFormReseller(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">— Direct Amena Holdings —</option>
                      {db.RS.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                    Initial Validity Expiry Date
                  </label>
                  <input
                    type="date"
                    value={formExp}
                    onChange={(e) => setFormExp(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* PPPoE Credentials */}
              <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20">
                <span className="text-[11px] font-bold text-blue-700 dark:text-blue-300 block mb-2">
                  RouterOS PPPoE Credentials (Auto-generated)
                </span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-[var(--mu)] mb-0.5">
                      BILL ID / PPPOE USER
                    </label>
                    <input
                      type="text"
                      value={formUser}
                      onChange={(e) => setFormUser(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-[var(--ln)] bg-[var(--cd)] font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-[var(--mu)] mb-0.5">
                      PPPOE PASSWORD
                    </label>
                    <input
                      type="text"
                      value={formPw}
                      onChange={(e) => setFormPw(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-[var(--ln)] bg-[var(--cd)] font-mono font-bold"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                  Physical Installation Address
                </label>
                <input
                  type="text"
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  placeholder="e.g. Ward 2, Somay Bazar Road, Juri, Moulvibazar"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl bg-[var(--bt)] text-[var(--tx)] font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-md shadow-orange-600/20 cursor-pointer"
                >
                  Save Subscriber ▷
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
