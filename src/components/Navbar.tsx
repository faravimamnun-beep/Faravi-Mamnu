import React, { useState, useRef, useEffect } from 'react';
import { LM, addDays, T0, tk } from '../data/seed';
import { AuthSession, DatabaseState, MikroTikStats } from '../types';
import {
  Menu,
  Moon,
  Sun,
  Power,
  User,
  Activity,
  Plus,
  Search,
  Clock,
  Bell,
  X,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface NavbarProps {
  session: AuthSession;
  userName: string;
  theme: 'light' | 'dark';
  db: DatabaseState;
  onToggleTheme: () => void;
  onToggleNav: () => void;
  onLogout: () => void;
  onNavigate: (hash: string) => void;
  onSelectClient?: (clientId: string) => void;
  onQuickAddClient?: () => void;
  mikrotikStatus?: MikroTikStats | null;
  mikrotikBridgeOnline?: boolean;
  companyLogo?: string;
  companyName?: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  session,
  userName,
  theme,
  db,
  onToggleTheme,
  onToggleNav,
  onLogout,
  onNavigate,
  onSelectClient,
  onQuickAddClient,
  mikrotikStatus,
  mikrotikBridgeOnline,
  companyLogo,
  companyName,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const logoSrc = companyLogo || LM;
  const brandTitle = companyName || 'AMENA HOLDINGS (ISP)';
  const isStaff = session.type !== 'cl';

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Compute genuine actionable notifications
  const pendingPays = (db.PAY || []).filter((p) => p.status === 'Pending');
  const next3Days = addDays(T0, 3);
  const expiringSoon = (db.CL || []).filter(
    (c) =>
      (session.type !== 'rs' || c.rs === session.id) &&
      c.exp >= T0 &&
      c.exp <= next3Days
  );
  const openTickets = (db.TK || []).filter(
    (t) =>
      (session.type !== 'rs' || t.rs === session.id) &&
      (session.type !== 'cl' || t.cl === session.id) &&
      t.status !== 'Resolved'
  );
  const notifCount = isStaff
    ? pendingPays.length + expiringSoon.length + openTickets.length
    : openTickets.length;

  const matchedClients =
    searchQuery.trim().length > 0
      ? (db.CL || [])
          .filter((c) => {
            if (session.type === 'rs' && c.rs !== session.id) return false;
            const q = searchQuery.toLowerCase();
            return (
              c.name.toLowerCase().includes(q) ||
              c.id.toLowerCase().includes(q) ||
              c.user.toLowerCase().includes(q) ||
              (c.mobile || '').toLowerCase().includes(q) ||
              (c.ip || '').toLowerCase().includes(q)
            );
          })
          .slice(0, 8)
      : [];

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center gap-2 px-3 sm:px-4 py-2.5 bg-[var(--cd)] border-b border-[var(--ln)] transition-colors">
        <button
          onClick={onToggleNav}
          className="p-2 rounded-lg hover:bg-[var(--bt)] text-[var(--tx)] transition-colors cursor-pointer shrink-0"
          aria-label="Toggle Navigation Menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {isStaff && (
          <button
            onClick={() => (onQuickAddClient ? onQuickAddClient() : onNavigate('#clients'))}
            className="w-8 h-8 rounded-full bg-[var(--bt)] hover:bg-blue-500/20 text-[var(--tx)] border border-[var(--ln)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="Add New Subscriber"
            aria-label="Add New Subscriber"
          >
            <Plus className="w-4 h-4" />
          </button>
        )}

        <div
          onClick={() => onNavigate('#dash')}
          className="flex items-center gap-2 cursor-pointer select-none min-w-0"
        >
          <div className="bg-white rounded-md p-0.5 border border-slate-200 flex items-center justify-center w-8 h-8 overflow-hidden shrink-0">
            <img src={logoSrc} alt={brandTitle} className="h-6 w-auto object-contain" />
          </div>
          <div className="hidden sm:flex flex-col min-w-0">
            <span className="font-extrabold text-sm tracking-tight text-[var(--tx)] truncate max-w-[190px]">
              {brandTitle}
            </span>
            <span className="text-[10px] font-semibold text-[var(--mu)] tracking-wider uppercase -mt-0.5">
              {session.type === 'cl' ? 'Subscriber Portal' : 'ISP Control Panel'}
            </span>
          </div>
        </div>

        <div className="flex-1" />

        {/* Live MikroTik Indicator */}
        {isStaff && (
          <button
            onClick={() => onNavigate('#st/mt')}
            className={`hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
              mikrotikBridgeOnline
                ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/25 hover:bg-emerald-500/15'
                : 'bg-[var(--bt)] text-[var(--mu)] border-[var(--ln)] hover:text-[var(--tx)]'
            }`}
            title="MikroTik RouterOS Settings"
          >
            <Activity
              className={`w-3.5 h-3.5 ${
                mikrotikBridgeOnline ? 'text-emerald-500 animate-pulse' : 'text-[var(--mu)]'
              }`}
            />
            <span className="tabular-nums">
              {mikrotikBridgeOnline
                ? mikrotikStatus
                  ? `${mikrotikStatus.active} PPPoE Live`
                  : 'MikroTik Live'
                : 'Router Disconnected'}
            </span>
          </button>
        )}

        {/* Quick Subscriber Search */}
        {isStaff && (
          <button
            onClick={() => setSearchOpen(true)}
            className="p-2 rounded-lg hover:bg-[var(--bt)] text-[var(--tx)] transition-colors cursor-pointer"
            title="Quick Search Client"
            aria-label="Search Client"
          >
            <Search className="w-4 h-4" />
          </button>
        )}

        {/* Theme Toggle */}
        <button
          onClick={onToggleTheme}
          className="p-2 rounded-lg hover:bg-[var(--bt)] text-[var(--tx)] transition-colors cursor-pointer"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle Theme"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 text-slate-600" />
          )}
        </button>

        {/* Activity Logs / Recent History */}
        <button
          onClick={() =>
            onNavigate(
              session.type === 'admin'
                ? '#logs'
                : session.type === 'cl'
                ? '#cbill'
                : '#tx'
            )
          }
          className="p-2 rounded-lg hover:bg-[var(--bt)] text-[var(--tx)] transition-colors cursor-pointer"
          title={session.type === 'admin' ? 'Activity Logs' : 'Transaction History'}
          aria-label="Activity History"
        >
          <Clock className="w-4 h-4" />
        </button>

        {/* Notifications Popover */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setNotifOpen((o) => !o)}
            className="relative p-2 rounded-lg hover:bg-[var(--bt)] text-[var(--tx)] transition-colors cursor-pointer"
            title="Notifications"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            {notifCount > 0 && (
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-rose-500" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-[var(--cd)] border border-[var(--ln)] rounded-xl shadow-2xl p-3 z-50">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--ln)]">
                <span className="text-xs font-bold text-[var(--tx)]">
                  System Alerts ({notifCount})
                </span>
                <button
                  onClick={() => setNotifOpen(false)}
                  className="p-1 rounded hover:bg-[var(--bt)] text-[var(--mu)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {notifCount === 0 ? (
                <div className="py-5 text-center text-xs text-[var(--mu)]">
                  No pending payments, expiring lines, or open tickets.
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
                  {isStaff &&
                    pendingPays.slice(0, 4).map((p) => (
                      <button
                        key={p.id}
                        onClick={() => {
                          setNotifOpen(false);
                          onNavigate('#payq');
                        }}
                        className="w-full text-left p-2 rounded-lg bg-[var(--bt)] hover:bg-blue-500/10 transition-colors cursor-pointer"
                      >
                        <div className="font-bold text-amber-500">
                          Pending Payment &middot; {tk(p.amount)}
                        </div>
                        <div className="text-[11px] text-[var(--mu)]">
                          Bill ID: {p.cl} &middot; Trx: {p.trx}
                        </div>
                      </button>
                    ))}
                  {isStaff &&
                    expiringSoon.slice(0, 4).map((c) => (
                      <button
                        key={c.id}
                        onClick={() => {
                          setNotifOpen(false);
                          if (onSelectClient) onSelectClient(c.id);
                          else onNavigate('#clients');
                        }}
                        className="w-full text-left p-2 rounded-lg bg-[var(--bt)] hover:bg-blue-500/10 transition-colors cursor-pointer"
                      >
                        <div className="font-bold text-[var(--tx)]">
                          Expiring Soon: {c.name}
                        </div>
                        <div className="text-[11px] text-[var(--mu)]">
                          ID {c.id} &middot; Expires {c.exp}
                        </div>
                      </button>
                    ))}
                  {openTickets.slice(0, 4).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => {
                        setNotifOpen(false);
                        onNavigate(session.type === 'cl' ? '#ctick' : '#tick');
                      }}
                      className="w-full text-left p-2 rounded-lg bg-[var(--bt)] hover:bg-blue-500/10 transition-colors cursor-pointer"
                    >
                      <div className="font-bold text-rose-400">
                        Open Ticket: {t.subject}
                      </div>
                      <div className="text-[11px] text-[var(--mu)]">
                        {t.date} &middot; {t.pr}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* PWA Install */}
        <PWAInstallButton variant="navbar" />

        {/* User Profile */}
        <button
          onClick={() => onNavigate(session.type === 'cl' ? '#cprofile' : '#profile')}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-[var(--bt)] text-[var(--tx)] transition-colors text-xs font-semibold cursor-pointer max-w-[140px]"
          title="My Profile"
        >
          <span className="w-7 h-7 rounded-full bg-[var(--bt)] border border-[var(--ln)] flex items-center justify-center shrink-0">
            <User className="w-3.5 h-3.5 text-[var(--mu)]" />
          </span>
          <span className="hidden sm:inline truncate">{userName}</span>
        </button>

        {/* Logout */}
        <button
          onClick={onLogout}
          className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
          title="Sign Out"
          aria-label="Sign Out"
        >
          <Power className="w-4 h-4" />
        </button>
      </header>

      {/* Quick Client Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-start justify-center pt-16 p-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-[var(--cd)] border border-[var(--ln)] rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--ln)]">
              <Search className="w-4 h-4 text-[var(--mu)] shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search subscriber by Name, Bill ID, PPPoE user, Mobile, or IP..."
                className="w-full bg-transparent outline-none text-sm text-[var(--tx)] placeholder-[var(--mu)]"
              />
              <button
                onClick={() => setSearchOpen(false)}
                className="p-1 rounded hover:bg-[var(--bt)] text-[var(--mu)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-[var(--ln)]">
              {searchQuery.trim() === '' ? (
                <div className="p-6 text-center text-xs text-[var(--mu)]">
                  Start typing to jump straight to any subscriber detail panel.
                </div>
              ) : matchedClients.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--mu)]">
                  No matching subscribers found.
                </div>
              ) : (
                matchedClients.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery('');
                      if (onSelectClient) {
                        onSelectClient(c.id);
                      } else {
                        onNavigate('#clients');
                      }
                    }}
                    className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-[var(--bt)] text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[var(--bt)] border border-[var(--ln)] flex items-center justify-center font-bold text-xs text-[var(--tx)] shrink-0">
                        {c.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[var(--tx)] truncate">
                          {c.name}
                        </div>
                        <div className="text-[11px] text-[var(--mu)] font-mono truncate">
                          {c.id} &middot; {c.pkg} &middot; {c.ip || 'No IP'}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                        c.conn === 'Online'
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'bg-[var(--bt)] text-[var(--mu)]'
                      }`}
                    >
                      {c.conn}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
