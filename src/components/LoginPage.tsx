import React, { useState } from 'react';
import { DEFAULT_BRAND_LOGO, generateId } from '../data/seed';
import { DatabaseState, AuthSession } from '../types';
import { User, Lock, Eye, EyeOff, ShieldCheck } from 'lucide-react';

interface LoginPageProps {
  db: DatabaseState;
  onLogin: (session: AuthSession) => void;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
}

function normalizePhone(val?: string): string {
  return (val || '').replace(/\D/g, '').replace(/^88/, '');
}

export const LoginPage: React.FC<LoginPageProps> = ({ db, onLogin, onUpdateDb }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(false);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const u = username.trim();
    const uLower = u.toLowerCase();
    const uPhone = normalizePhone(u);
    const p = password;

    type AccountCandidate = [
      AuthSession['type'],
      { id: string; user?: string; pass?: string; pw?: string; mobile?: string },
    ];
    const candidates: AccountCandidate[] = [
      ['admin', db.admin],
      ...db.RS.map((x): AccountCandidate => ['rs', x]),
      ...db.EM.map((x): AccountCandidate => ['emp', x]),
      ...db.CL.map((x): AccountCandidate => ['cl', x]),
    ];

    const match = candidates.find(([type, account]) => {
      const accUser = (account.user || account.id || '').trim().toLowerCase();
      const accId = (account.id || '').trim().toLowerCase();
      const accPhone = normalizePhone(account.mobile);
      const accPass = type === 'cl' ? account.pw : account.pass;

      const idMatches =
        (uLower !== '' && (accUser === uLower || accId === uLower)) ||
        (uPhone.length >= 10 && accPhone !== '' && accPhone === uPhone);

      return idMatches && accPass === p;
    });

    const logItem = {
      id: generateId('LG'),
      time: new Date().toLocaleString(),
      user: u || '—',
      type: match ? match[0] : 'unknown',
      result: (match ? 'Success' : 'Failed') as 'Success' | 'Failed',
    };

    onUpdateDb((prev) => ({
      ...prev,
      LG: [logItem, ...(prev.LG || [])].slice(0, 200),
    }));

    if (!match) {
      setError(true);
      return;
    }

    setError(false);
    onLogin({ type: match[0], id: match[1].id });
  };

  const brandName = db.set.companyName || 'AMENA HOLDINGS (ISP)';
  const logoSrc = db.set.logo || DEFAULT_BRAND_LOGO;

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[#0f1722] text-[#e6edf6]">
      <div className="w-full max-w-[420px] bg-[#172130] rounded-2xl p-7 sm:p-8 shadow-2xl border border-[#243347]">
        <div className="flex flex-col items-center text-center">
          <div className="w-24 h-24 bg-white rounded-2xl p-2 shadow-md mb-3 flex items-center justify-center overflow-hidden border border-slate-200/40">
            <img
              src={logoSrc}
              alt="AH AMENA HOLDINGS"
              className="w-full h-full object-contain"
            />
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#38bdf8]/10 border border-[#38bdf8]/25 text-[#38bdf8] text-[11px] font-extrabold tracking-[0.2em] uppercase">
            <span>AH</span>
            <span>&middot;</span>
            <span>{brandName}</span>
          </div>
          <h1 className="text-lg font-extrabold text-white mt-2">
            Unified Billing &amp; Network Portal
          </h1>
          <p className="text-xs text-[#8fa1b9] mt-1">
            Admin, Staff, Reseller &amp; Subscriber — এক পোর্টাল থেকেই লগিন করুন
          </p>
        </div>

        {error && (
          <div className="mt-5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-semibold text-center">
            Invalid Username, Bill ID, Mobile or Password. Please verify your credentials.
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-[11px] font-bold text-[#8fa1b9] tracking-wider mb-1.5 uppercase">
              User ID / Bill ID / Mobile
            </label>
            <div className="flex items-center gap-2.5 border border-[#243347] rounded-xl bg-[#0f1722] px-3.5 py-2.5 focus-within:border-[#3b82f6] transition-colors">
              <User className="w-4 h-4 text-[#8fa1b9] shrink-0" />
              <input
                id="login-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Username, Bill ID or 01XXXXXXXXX"
                className="w-full bg-transparent border-0 outline-none text-sm text-white placeholder-[#5e7189] font-medium"
                autoComplete="username"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#8fa1b9] tracking-wider mb-1.5 uppercase">
              Password
            </label>
            <div className="flex items-center gap-2.5 border border-[#243347] rounded-xl bg-[#0f1722] px-3.5 py-2.5 focus-within:border-[#3b82f6] transition-colors">
              <Lock className="w-4 h-4 text-[#8fa1b9] shrink-0" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full bg-transparent border-0 outline-none text-sm text-white placeholder-[#5e7189] font-medium"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="text-[11px] font-bold text-[#8fa1b9] hover:text-white tracking-wider transition-colors ml-1 cursor-pointer flex items-center gap-1"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="w-full mt-2 rounded-xl py-3 text-white font-bold text-sm tracking-wide bg-[#3b82f6] hover:bg-[#2563eb] shadow-lg shadow-blue-500/20 transition-all cursor-pointer"
          >
            Sign In to Portal
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-[#243347] flex items-center justify-center gap-2 text-[11px] text-[#8fa1b9]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#10b981] shrink-0" />
          <span>Real-Time MikroTik RouterOS &amp; Cloud Sync</span>
        </div>
      </div>

      <footer className="mt-6 text-center text-[11px] text-[#6d8099] space-y-0.5">
        <div>
          &copy; {new Date().getFullYear()} <strong className="text-[#9eb0c7]">{brandName}</strong>. All rights reserved.
        </div>
        <div>Support Hotline: {db.set.pay.phone || '01759668152'}</div>
      </footer>
    </div>
  );
};
