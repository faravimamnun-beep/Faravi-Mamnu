import React, { useState, useEffect } from 'react';
import { DatabaseState, AuthSession } from '../../types';
import { User, Lock, MapPin, Trash2 } from 'lucide-react';

interface ProfileViewProps {
  db: DatabaseState;
  session: AuthSession;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  db,
  session,
  onUpdateDb,
  onShowToast,
}) => {
  const fallbackRecord = db?.admin || {
    id: 'admin',
    user: 'admin',
    pass: '',
    name: 'AMENA Admin',
    email: '',
    mobile: '',
    address: '',
    extra: [] as Array<{ l: string; v: string }>,
  };

  const getRecord = () => {
    if (session.type === 'admin') return db?.admin || fallbackRecord;
    if (session.type === 'rs') {
      return (db?.RS || []).find((r) => r.id === session.id) || db?.RS?.[0] || fallbackRecord;
    }
    if (session.type === 'emp') {
      return (db?.EM || []).find((e) => e.id === session.id) || db?.EM?.[0] || fallbackRecord;
    }
    if (session.type === 'cl') {
      return (db?.CL || []).find((c) => c.id === session.id) || fallbackRecord;
    }
    return fallbackRecord;
  };

  const userRecord = getRecord() || fallbackRecord;

  const [name, setName] = useState(userRecord?.name || '');
  const [email, setEmail] = useState((userRecord as any)?.email || '');
  const [mobile, setMobile] = useState((userRecord as any)?.mobile || '');
  const [address, setAddress] = useState((userRecord as any)?.address || '');

  // Custom key/value addresses
  const [extraLabel, setExtraLabel] = useState('');
  const [extraValue, setExtraValue] = useState('');

  // Password change
  const [loginUser, setLoginUser] = useState((userRecord as any)?.user || '');
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');

  useEffect(() => {
    const rec = getRecord() || fallbackRecord;
    setName(rec?.name || '');
    setEmail((rec as any)?.email || '');
    setMobile((rec as any)?.mobile || '');
    setAddress((rec as any)?.address || '');
    setLoginUser((rec as any)?.user || '');
  }, [session.type, session.id]);

  const handleSaveInfo = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateDb((prev) => {
      if (session.type === 'admin') {
        return {
          ...prev,
          admin: { ...prev.admin, name, email, mobile, address },
        };
      }
      if (session.type === 'rs') {
        return {
          ...prev,
          RS: prev.RS.map((r) =>
            r.id === session.id ? { ...r, name, email, mobile, address } : r
          ),
        };
      }
      if (session.type === 'emp') {
        return {
          ...prev,
          EM: prev.EM.map((em) =>
            em.id === session.id ? { ...em, name, mobile } : em
          ),
        };
      }
      return prev;
    });

    onShowToast('Profile information saved!');
  };

  const handleAddExtra = (e: React.FormEvent) => {
    e.preventDefault();
    if (!extraLabel.trim() || !extraValue.trim()) return;

    onUpdateDb((prev) => {
      const newExtra = { l: extraLabel.trim(), v: extraValue.trim() };
      if (session.type === 'admin') {
        return {
          ...prev,
          admin: {
            ...prev.admin,
            extra: [...(prev.admin.extra || []), newExtra],
          },
        };
      }
      if (session.type === 'rs') {
        return {
          ...prev,
          RS: prev.RS.map((r) =>
            r.id === session.id
              ? { ...r, extra: [...(r.extra || []), newExtra] }
              : r
          ),
        };
      }
      return prev;
    });

    onShowToast('Custom attribute added.');
    setExtraLabel('');
    setExtraValue('');
  };

  const handleDeleteExtra = (index: number) => {
    onUpdateDb((prev) => {
      if (session.type === 'admin') {
        const nextExtras = [...(prev.admin.extra || [])];
        nextExtras.splice(index, 1);
        return { ...prev, admin: { ...prev.admin, extra: nextExtras } };
      }
      if (session.type === 'rs') {
        return {
          ...prev,
          RS: prev.RS.map((r) => {
            if (r.id === session.id) {
              const nextExtras = [...(r.extra || [])];
              nextExtras.splice(index, 1);
              return { ...r, extra: nextExtras };
            }
            return r;
          }),
        };
      }
      return prev;
    });
    onShowToast('Attribute removed.');
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    const recordPass = (userRecord as any)?.pass ?? (userRecord as any)?.pw ?? '';
    if (currentPw !== recordPass) {
      onShowToast('Current password is incorrect.');
      return;
    }
    if (newPw.length > 0 && newPw.length < 6) {
      onShowToast('New password must be at least 6 characters.');
      return;
    }
    if (newPw !== confirmPw) {
      onShowToast('Passwords do not match.');
      return;
    }

    onUpdateDb((prev) => {
      const finalPw = newPw ? newPw : recordPass;
      if (session.type === 'admin') {
        return {
          ...prev,
          admin: { ...prev.admin, user: loginUser, pass: finalPw },
        };
      }
      if (session.type === 'rs') {
        return {
          ...prev,
          RS: prev.RS.map((r) =>
            r.id === session.id ? { ...r, user: loginUser, pass: finalPw } : r
          ),
        };
      }
      if (session.type === 'emp') {
        return {
          ...prev,
          EM: prev.EM.map((em) =>
            em.id === session.id ? { ...em, user: loginUser, pass: finalPw } : em
          ),
        };
      }
      return prev;
    });

    onShowToast('Login ID and credentials updated.');
    setCurrentPw('');
    setNewPw('');
    setConfirmPw('');
  };

  const extras = (userRecord as any)?.extra || [];

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[var(--tx)]">
            Account &amp; Security Profile
          </h2>
          <div className="text-xs text-[var(--mu)]">
            Role: <b className="uppercase">{session.type}</b>
          </div>
        </div>
      </div>

      {/* Info Form */}
      <form onSubmit={handleSaveInfo} className="p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs space-y-3.5 text-xs">
        <h3 className="font-bold text-sm text-[var(--tx)] mb-2 flex items-center gap-2">
          <User className="w-4 h-4 text-blue-600" />
          <span>Basic Details</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
              Full Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
              Mobile Contact
            </label>
            <input
              type="tel"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
              Office / Address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
          >
            Save Info
          </button>
        </div>
      </form>

      {/* Custom Key-Values / Secondary Addresses */}
      <div className="p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs space-y-3.5 text-xs">
        <h3 className="font-bold text-sm text-[var(--tx)] mb-2 flex items-center gap-2">
          <MapPin className="w-4 h-4 text-emerald-600" />
          <span>Additional Addresses &amp; Attributes</span>
        </h3>

        {extras.length === 0 ? (
          <p className="text-[var(--mu)] text-xs italic">No custom attributes recorded.</p>
        ) : (
          <div className="divide-y divide-[var(--ln)]">
            {extras.map((ex: any, idx: number) => (
              <div key={idx} className="py-2 flex items-center justify-between">
                <div>
                  <span className="font-bold text-[var(--tx)]">{ex.l}: </span>
                  <span className="text-[var(--mu)]">{ex.v}</span>
                </div>
                <button
                  onClick={() => handleDeleteExtra(idx)}
                  className="p-1 rounded-md text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAddExtra} className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
          <input
            type="text"
            value={extraLabel}
            onChange={(e) => setExtraLabel(e.target.value)}
            placeholder="Label (e.g. Warehouse address)"
            className="px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={extraValue}
              onChange={(e) => setExtraValue(e.target.value)}
              placeholder="Value"
              className="flex-1 px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer shrink-0"
            >
              Add
            </button>
          </div>
        </form>
      </div>

      {/* Change Password */}
      <form onSubmit={handleChangePassword} className="p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs space-y-3 text-xs">
        <h3 className="font-bold text-sm text-[var(--tx)] mb-2 flex items-center gap-2">
          <Lock className="w-4 h-4 text-orange-600" />
          <span>Security Credentials</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
              Login ID
            </label>
            <input
              type="text"
              value={loginUser}
              onChange={(e) => setLoginUser(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-orange-500"
              required
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
              Current Password *
            </label>
            <input
              type="password"
              value={currentPw}
              onChange={(e) => setCurrentPw(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-orange-500"
              required
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
              New Password (min 6)
            </label>
            <input
              type="password"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
              Confirm New Password
            </label>
            <input
              type="password"
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold cursor-pointer"
          >
            Update Credentials
          </button>
        </div>
      </form>
    </div>
  );
};
