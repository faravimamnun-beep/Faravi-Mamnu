import React, { useState } from 'react';
import { Client, DatabaseState } from '../../types';
import { tk, addDays, T0 } from '../../data/seed';
import { BkashCheckoutModal } from './BkashCheckoutModal';
import {
  Wifi,
  WifiOff,
  AlertTriangle,
  CreditCard,
  PhoneCall,
  MessageCircle,
  Mail,
  Headphones,
  PlusCircle,
  ArrowUpRight,
  Zap,
  Clock,
} from 'lucide-react';

interface ClientDashboardProps {
  client: Client;
  db: DatabaseState;
  onNavigate: (hash: string) => void;
  onOpenTicket: () => void;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
}

export const ClientDashboard: React.FC<ClientDashboardProps> = ({
  client,
  db,
  onNavigate,
  onOpenTicket,
  onUpdateDb,
  onShowToast,
}) => {
  const [showBkashModal, setShowBkashModal] = useState(false);
  const pkg = db.PK.find((p) => p.name === client.pkg);
  const pkgPrice = pkg?.price || 700;
  const remainingBalance = Number(client.bal || 0);
  const balanceShortfall = Math.max(0, pkgPrice - remainingBalance);
  const isBalanceSufficient = remainingBalance >= pkgPrice;

  const parseIsoDateUtc = (s?: string): number | null => {
    if (!s || !/^\d{4}-\d{2}-\d{2}/.test(s)) return null;
    const [y, m, d] = s.slice(0, 10).split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const todayUtc = parseIsoDateUtc(T0);
  const expUtc = parseIsoDateUtc(client.exp);
  const daysUntilExpiry =
    todayUtc !== null && expUtc !== null
      ? Math.round((expUtc - todayUtc) / (24 * 60 * 60 * 1000))
      : null;

  const isExpired =
    client.st === 'Expired' ||
    (daysUntilExpiry !== null ? daysUntilExpiry < 0 : client.exp < T0);
  const isNearExpiry =
    !isExpired &&
    (daysUntilExpiry !== null ? daysUntilExpiry >= 0 && daysUntilExpiry <= 3 : client.exp <= addDays(T0, 3));
  const payConfig = db.set.pay;

  // Real last-30-days usage & active connected minutes (zero synthetic fallback)
  let downloadMb = 0;
  let uploadMb = 0;
  let totalMinutes = 0;
  for (let i = 0; i < 30; i++) {
    const d = addDays(T0, -i);
    const dayEntry = db.USG?.[client.user]?.[d];
    if (dayEntry) {
      downloadMb += Number(dayEntry[0] || 0);
      uploadMb += Number(dayEntry[1] || 0);
    } else if (d === T0 && (client.rxBytes || client.txBytes)) {
      downloadMb += (client.rxBytes || 0) / (1024 * 1024);
      uploadMb += (client.txBytes || 0) / (1024 * 1024);
    }
    const dayMin = db.USG_MIN?.[client.user]?.[d];
    if (typeof dayMin === 'number') {
      totalMinutes += dayMin;
    } else if (d === T0 && client.sessionMinutes) {
      totalMinutes += client.sessionMinutes;
    }
  }
  const totalMb = downloadMb + uploadMb;

  const formatMb = (mb: number) => {
    if (mb >= 1024) return (mb / 1024).toFixed(2) + ' GB';
    return mb.toFixed(1) + ' MB';
  };

  const formatMinutes = (mins: number) => {
    const m = Math.round(mins);
    const hrs = Math.floor(m / 60);
    const rem = m % 60;
    return hrs > 0 ? `${m} min · ${hrs}h ${rem}m` : `${m} min`;
  };

  const circumference = 2 * Math.PI * 40;
  const downloadRatio = totalMb > 0 ? downloadMb / totalMb : 0;
  const strokeDash = downloadRatio * circumference;

  const tickets = (db.TK || []).filter((t) => t.cl === client.id).slice(0, 3);

  const getGreeting = () => {
    const hr = new Date().getHours();
    if (hr < 12) return 'Good Morning';
    if (hr < 17) return 'Good Afternoon';
    if (hr < 20) return 'Good Evening';
    return 'Good Night';
  };

  return (
    <div className="space-y-4">
      {/* Expiry & Renewal Warning Banner */}
      {(isExpired || isNearExpiry) && (
        <div
          className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center gap-3 shadow-xs ${
            isExpired
              ? 'bg-red-500/10 border-red-500/25 text-red-600 dark:text-red-400'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
          }`}
        >
          <div className="flex items-start gap-3 flex-1">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="flex-1 text-xs leading-relaxed">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="font-bold text-sm">
                  {isExpired ? 'লাইন মেয়াদোত্তীর্ণ (Service Expired)' : 'প্যাকেজের মেয়াদ শীঘ্রই শেষ হবে'}
                </span>
                {isNearExpiry && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-500 text-slate-950 shadow-xs">
                    <Clock className="w-3 h-3" />
                    <span>
                      Renewal Warning ·{' '}
                      {daysUntilExpiry === 0
                        ? 'Expires Today'
                        : `${daysUntilExpiry} day${daysUntilExpiry === 1 ? '' : 's'} left`}
                    </span>
                  </span>
                )}
              </div>

              {/* Balance vs Package Price comparison */}
              <div className="mt-1.5 mb-1.5 inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--cd)]/90 border border-[var(--ln)] text-[11px] text-[var(--tx)]">
                <span>
                  Remaining Balance:{' '}
                  <strong className={isBalanceSufficient ? 'text-emerald-500' : 'text-rose-500'}>
                    {tk(remainingBalance)}
                  </strong>
                </span>
                <span className="text-[var(--mu)]">vs</span>
                <span>
                  Package Price: <strong className="text-[var(--tx)]">{tk(pkgPrice)}</strong>
                </span>
                <span
                  className={`font-extrabold px-2 py-0.5 rounded-md text-[10px] ${
                    isBalanceSufficient
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : 'bg-rose-500/15 text-rose-500'
                  }`}
                >
                  {isBalanceSufficient
                    ? 'Auto-Renew Covered'
                    : `Shortfall: ${tk(balanceShortfall)}`}
                </span>
              </div>

              <div>
                প্রিয় গ্রাহক, {isExpired ? 'আপনার প্যাকেজের মেয়াদ শেষ হয়েছে।' : 'আপনার প্যাকেজের মেয়াদ শীঘ্রই শেষ হবে।'} অনুগ্রহ করে এখনই বিল পরিশোধ করুন।{' '}
                {payConfig.auto === 'Yes'
                  ? 'পেমেন্ট সম্পন্ন হলে লাইন স্বয়ংক্রিয়ভাবে সচল হবে।'
                  : 'পেমেন্ট ট্রানজেকশন যাচাইয়ের পর লাইন সক্রিয় হবে।'}
              </div>
            </div>
          </div>
          <button
            onClick={() => setShowBkashModal(true)}
            className="px-3.5 py-2 rounded-xl bg-[#D12053] hover:bg-[#b01742] text-white font-bold text-xs tracking-wide shrink-0 transition-all cursor-pointer shadow-sm flex items-center justify-center gap-1.5"
          >
            <Zap className="w-3.5 h-3.5 fill-white" />
            <span>Pay Bill (bKash)</span>
          </button>
        </div>
      )}

      {/* Main Profile & Status Card */}
      <div className="p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-bold text-[var(--tx)]">
              {getGreeting()}, {client.name}
            </h2>
            <div className="text-xs text-[var(--mu)] font-medium">
              Bill ID: <b className="text-[var(--tx)]">{client.id}</b> · PPPoE User: {client.user} · Area: {client.zone}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isNearExpiry && (
              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 border ${
                  isBalanceSufficient
                    ? 'bg-amber-500/15 border-amber-500/35 text-amber-500'
                    : 'bg-rose-500/15 border-rose-500/35 text-rose-500'
                }`}
                title={`Remaining Balance ${tk(remainingBalance)} vs Package Price ${tk(pkgPrice)}`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>
                  Renewal Warning: {tk(remainingBalance)} / {tk(pkgPrice)}
                </span>
              </span>
            )}

            <span
              className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${
                client.st === 'Active'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${client.st === 'Active' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
              {client.st === 'Active' ? 'Active' : 'Expired'}
            </span>

            <span
              className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${
                client.conn === 'Online'
                  ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                  : 'bg-slate-500/15 text-slate-500 dark:text-slate-400'
              }`}
            >
              {client.conn === 'Online' ? (
                <>
                  <Wifi className="w-3.5 h-3.5" />
                  <span>ONLINE</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5" />
                  <span>OFFLINE</span>
                </>
              )}
            </span>

            <button
              onClick={() => setShowBkashModal(true)}
              className="px-4 py-2 rounded-xl text-white font-bold text-xs tracking-wide bg-gradient-to-r from-[#D12053] to-[#e91e63] hover:from-[#b01742] hover:to-[#c2185b] shadow-md shadow-pink-600/25 transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Zap className="w-3.5 h-3.5 fill-white" />
              <span>PAY BILL (bKash)</span>
            </button>

            <button
              onClick={() => onNavigate('#pay')}
              className="px-3 py-2 rounded-xl bg-[var(--bt)] hover:bg-[var(--bt)]/80 border border-[var(--ln)] text-[var(--tx)] font-bold text-xs transition-all cursor-pointer flex items-center gap-1"
              title="Other Payment Methods / Manual TrxID"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">More Options</span>
            </button>
          </div>
        </div>

        {/* 3 Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-[var(--tx)]">
            <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider block mb-1">
              PACKAGE SPEED
            </span>
            <div className="text-xl font-extrabold text-[var(--tx)]">{client.pkg}</div>
            <div className="text-[11px] text-[var(--mu)] mt-0.5">High Speed Unlimited Fiber</div>
          </div>

          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[var(--tx)]">
            <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider block mb-1">
              MONTHLY PRICE
            </span>
            <div className="text-xl font-extrabold text-[var(--tx)]">{tk(pkgPrice)}</div>
            <div className="text-[11px] text-[var(--mu)] mt-0.5">
              Wallet Balance: <b className="text-[var(--tx)]">{tk(client.bal)}</b>
            </div>
          </div>

          <div
            className={`p-3.5 rounded-xl border ${
              isExpired
                ? 'bg-rose-500/10 border-rose-500/20'
                : 'bg-emerald-500/10 border-emerald-500/20'
            }`}
          >
            <span
              className={`text-[10px] font-bold uppercase tracking-wider block mb-1 ${
                isExpired ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              EXPIRY DATE
            </span>
            <div className="text-xl font-extrabold text-[var(--tx)]">{client.exp}</div>
            <div className="text-[11px] text-[var(--mu)] mt-0.5">
              {isExpired ? 'Line is disconnected' : 'Auto renews on balance'}
            </div>
          </div>
        </div>
      </div>

      {/* Usage Breakdown Donut */}
      <div className="p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="font-bold text-sm text-[var(--tx)]">Usage Breakdown (Last 30 Days)</h3>
            <span className="text-xs text-[var(--mu)]">
              গত ৩০ দিনের মোট ডাটা (MB/GB) ও সংযুক্ত সময় (মিনিট)
            </span>
          </div>
          <button
            onClick={() => onNavigate('#usage')}
            className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
          >
            Full Usage History <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-6 py-2">
          <div className="relative w-36 h-36 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke={totalMb > 0 ? '#f59e0b' : 'rgba(148,163,184,0.25)'}
                strokeWidth="14"
              />
              {totalMb > 0 && (
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="none"
                  stroke="#2587bd"
                  strokeWidth="14"
                  strokeDasharray={`${strokeDash} ${circumference}`}
                  strokeLinecap="round"
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
              <span className="text-[9px] font-bold text-[var(--mu)] uppercase tracking-wider">
                30D TOTAL
              </span>
              <span className="text-sm font-extrabold text-[var(--tx)] tabular-nums">
                {formatMb(totalMb)}
              </span>
            </div>
          </div>

          <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3 w-full">
            <div className="p-3 rounded-xl bg-[var(--bt)] border border-[var(--ln)]">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#2587bd] mb-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#2587bd]" />
                DOWNLOAD
              </div>
              <div className="text-lg font-extrabold text-[var(--tx)] tabular-nums">
                {formatMb(downloadMb)}
              </div>
              <div className="text-[11px] text-[var(--mu)] mt-0.5">Last 30 days received</div>
            </div>

            <div className="p-3 rounded-xl bg-[var(--bt)] border border-[var(--ln)]">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#f59e0b] mb-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b]" />
                UPLOAD
              </div>
              <div className="text-lg font-extrabold text-[var(--tx)] tabular-nums">
                {formatMb(uploadMb)}
              </div>
              <div className="text-[11px] text-[var(--mu)] mt-0.5">Last 30 days sent</div>
            </div>

            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-500 mb-1">
                <Clock className="w-3.5 h-3.5" />
                ACTIVE TIME
              </div>
              <div className="text-base font-extrabold text-[var(--tx)] tabular-nums">
                {formatMinutes(totalMinutes)}
              </div>
              <div className="text-[11px] text-[var(--mu)] mt-0.5">
                {totalMinutes > 0 ? `${(totalMb / totalMinutes).toFixed(2)} MB/min avg` : 'Live session tracking'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Contact Us Support Grid */}
      <div className="p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
        <h3 className="font-bold text-sm text-[var(--tx)] mb-3">24/7 Customer Care & Support</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
          {payConfig.phone && (
            <a
              href={`tel:${payConfig.phone}`}
              className="p-3 rounded-xl bg-[var(--bt)] hover:bg-[var(--bt)]/80 border border-[var(--ln)] flex items-center gap-3 transition-colors no-underline text-inherit"
            >
              <div className="p-2 rounded-lg bg-blue-500/10 text-blue-600">
                <PhoneCall className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[10px] text-[var(--mu)] font-bold block uppercase">Hotline 1</span>
                <span className="text-xs font-bold text-[var(--tx)]">{payConfig.phone}</span>
              </div>
            </a>
          )}

          {payConfig.phone2 && (
            <a
              href={`tel:${payConfig.phone2}`}
              className="p-3 rounded-xl bg-[var(--bt)] hover:bg-[var(--bt)]/80 border border-[var(--ln)] flex items-center gap-3 transition-colors no-underline text-inherit"
            >
              <div className="p-2 rounded-lg bg-blue-500/10 text-blue-600">
                <PhoneCall className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[10px] text-[var(--mu)] font-bold block uppercase">Hotline 2</span>
                <span className="text-xs font-bold text-[var(--tx)]">{payConfig.phone2}</span>
              </div>
            </a>
          )}

          {payConfig.wa && (
            <a
              href={`https://wa.me/88${payConfig.wa}`}
              target="_blank"
              rel="noopener noreferrer"
              className="p-3 rounded-xl bg-[var(--bt)] hover:bg-[var(--bt)]/80 border border-[var(--ln)] flex items-center gap-3 transition-colors no-underline text-inherit"
            >
              <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600">
                <MessageCircle className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[10px] text-[var(--mu)] font-bold block uppercase">WhatsApp</span>
                <span className="text-xs font-bold text-[var(--tx)]">{payConfig.wa}</span>
              </div>
            </a>
          )}

          {payConfig.email && (
            <a
              href={`mailto:${payConfig.email}`}
              className="p-3 rounded-xl bg-[var(--bt)] hover:bg-[var(--bt)]/80 border border-[var(--ln)] flex items-center gap-3 transition-colors no-underline text-inherit"
            >
              <div className="p-2 rounded-lg bg-purple-500/10 text-purple-600">
                <Mail className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[10px] text-[var(--mu)] font-bold block uppercase">Support Email</span>
                <span className="text-xs font-bold text-[var(--tx)] truncate">{payConfig.email}</span>
              </div>
            </a>
          )}

          {payConfig.help && (
            <a
              href={`mailto:${payConfig.help}`}
              className="p-3 rounded-xl bg-[var(--bt)] hover:bg-[var(--bt)]/80 border border-[var(--ln)] flex items-center gap-3 transition-colors no-underline text-inherit"
            >
              <div className="p-2 rounded-lg bg-amber-500/10 text-amber-600">
                <Headphones className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[10px] text-[var(--mu)] font-bold block uppercase">Helpdesk</span>
                <span className="text-xs font-bold text-[var(--tx)] truncate">{payConfig.help}</span>
              </div>
            </a>
          )}
        </div>
      </div>

      {/* Recent Support Tickets */}
      <div className="p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-sm text-[var(--tx)]">My Support Tickets</h3>
          <button
            onClick={onOpenTicket}
            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Open Ticket</span>
          </button>
        </div>

        {tickets.length === 0 ? (
          <div className="text-center py-6 text-xs text-[var(--mu)]">
            No active support tickets — connection is healthy!
          </div>
        ) : (
          <div className="divide-y divide-[var(--ln)]">
            {tickets.map((t) => (
              <div
                key={t.id}
                onClick={() => onNavigate('#support')}
                className="py-3 flex items-center justify-between gap-3 hover:bg-[var(--bt)]/50 px-2 rounded-xl transition-colors cursor-pointer"
              >
                <div>
                  <div className="font-bold text-xs text-[var(--tx)]">{t.subject}</div>
                  <div className="text-[10px] text-[var(--mu)] mt-0.5">
                    TK-{t.id.slice(-5).toUpperCase()} · {t.date}
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                    t.status === 'Open'
                      ? 'bg-rose-500/10 text-rose-600'
                      : t.status === 'In Progress'
                      ? 'bg-amber-500/10 text-amber-600'
                      : 'bg-emerald-500/10 text-emerald-600'
                  }`}
                >
                  {t.status === 'In Progress' ? 'Replied' : t.status}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-3 text-right">
          <button
            onClick={() => onNavigate('#support')}
            className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
          >
            View all tickets →
          </button>
        </div>
      </div>

      {/* Direct bKash Pay Bill OTP + PIN Checkout Modal */}
      <BkashCheckoutModal
        isOpen={showBkashModal}
        onClose={() => setShowBkashModal(false)}
        client={client}
        db={db}
        amount={pkgPrice}
        onUpdateDb={onUpdateDb}
        onShowToast={onShowToast}
      />
    </div>
  );
};
