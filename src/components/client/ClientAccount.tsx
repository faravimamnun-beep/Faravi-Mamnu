import React, { useState } from 'react';
import { Client, DatabaseState } from '../../types';
import { User, Lock, Mail, Phone, MapPin, Shield, CheckCircle } from 'lucide-react';

interface ClientAccountProps {
  client: Client;
  db: DatabaseState;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
}

export const ClientAccount: React.FC<ClientAccountProps> = ({
  client,
  db,
  onUpdateDb,
  onShowToast,
}) => {
  // Profile edit state
  const [email, setEmail] = useState(client.email || '');
  const [mobile, setMobile] = useState(client.mobile || '');
  const [address, setAddress] = useState(client.address || '');

  // Password change state
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateDb((prev) => {
      const updatedClients = prev.CL.map((c) => {
        if (c.id === client.id) {
          return {
            ...c,
            email: email.trim(),
            mobile: mobile.trim(),
            address: address.trim(),
          };
        }
        return c;
      });
      return { ...prev, CL: updatedClients };
    });
    onShowToast('Account details updated successfully!');
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentPw !== client.pw) {
      onShowToast('Current password does not match.');
      return;
    }
    if (newPw.length < 6) {
      onShowToast('New password must be at least 6 characters.');
      return;
    }
    if (newPw !== confirmPw) {
      onShowToast('New password and confirmation do not match.');
      return;
    }

    onUpdateDb((prev) => {
      const updatedClients = prev.CL.map((c) => {
        if (c.id === client.id) {
          return { ...c, pw: newPw };
        }
        return c;
      });
      return { ...prev, CL: updatedClients };
    });

    onShowToast('Password changed successfully!');
    setCurrentPw('');
    setNewPw('');
    setConfirmPw('');
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {/* Profile Header Card */}
      <div className="p-6 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs text-center">
        <div className="w-16 h-16 rounded-2xl border-2 border-[var(--bn)] bg-blue-500/10 text-[var(--bn)] font-black text-2xl mx-auto flex items-center justify-center mb-2">
          {client.name.charAt(0)}
        </div>
        <h2 className="text-lg font-extrabold text-[var(--tx)]">{client.name}</h2>
        <div className="flex items-center justify-center gap-2 mt-1">
          <span
            className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
              client.st === 'Active'
                ? 'bg-emerald-500/15 text-emerald-600'
                : 'bg-rose-500/15 text-rose-600'
            }`}
          >
            {client.st === 'Active' ? 'Active Subscription' : 'Expired'}
          </span>
          <span className="text-xs text-[var(--mu)]">
            Client ID: <b className="text-[var(--tx)]">{client.id}</b>
          </span>
        </div>
        <p className="text-xs text-[var(--mu)] mt-1">
          Registered on {client.cr} · Service: {client.pkg}
        </p>
      </div>

      {/* Account Info Form */}
      <div className="p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
        <h3 className="font-bold text-sm text-[var(--tx)] mb-4 flex items-center gap-2">
          <User className="w-4 h-4 text-blue-600" />
          <span>Subscriber Information</span>
        </h3>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Full Name
              </label>
              <input
                type="text"
                value={client.name}
                disabled
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bt)] text-[var(--mu)] text-xs font-semibold cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs font-semibold outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Mobile Number
              </label>
              <input
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs font-semibold outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Zone / Area
              </label>
              <input
                type="text"
                value={client.zone}
                disabled
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bt)] text-[var(--mu)] text-xs font-semibold cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Subscribed Plan
              </label>
              <input
                type="text"
                value={client.pkg}
                disabled
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bt)] text-[var(--mu)] text-xs font-semibold cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Expiry Date
              </label>
              <input
                type="text"
                value={client.exp}
                disabled
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bt)] text-[var(--mu)] text-xs font-semibold cursor-not-allowed"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
              Installation Physical Address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs font-semibold outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs tracking-wide shadow-sm transition-all cursor-pointer"
            >
              Save Profile Changes
            </button>
          </div>
        </form>
      </div>

      {/* Password Change Card */}
      <div className="p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
        <h3 className="font-bold text-sm text-[var(--tx)] mb-4 flex items-center gap-2">
          <Lock className="w-4 h-4 text-orange-600" />
          <span>Change Self-Care Password</span>
        </h3>

        <form onSubmit={handleChangePassword} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Current Password *
              </label>
              <input
                type="password"
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs outline-none focus:ring-2 focus:ring-orange-500"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                New Password (min 6) *
              </label>
              <input
                type="password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs outline-none focus:ring-2 focus:ring-orange-500"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Confirm Password *
              </label>
              <input
                type="password"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs outline-none focus:ring-2 focus:ring-orange-500"
                required
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs tracking-wide shadow-sm transition-all cursor-pointer"
            >
              Update Password
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
