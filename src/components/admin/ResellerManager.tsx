import React, { useState } from 'react';
import { DatabaseState, Reseller, Transaction } from '../../types';
import { tk, generateId, T0 } from '../../data/seed';
import { Handshake, Plus, ArrowUpCircle, History } from 'lucide-react';

interface ResellerManagerProps {
  db: DatabaseState;
  subview?: 'list' | 'pay' | 'hist';
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
}

export const ResellerManager: React.FC<ResellerManagerProps> = ({
  db,
  subview = 'list',
  onUpdateDb,
  onShowToast,
}) => {
  const [activeTab, setActiveTab] = useState<'list' | 'hist'>(
    subview === 'hist' ? 'hist' : 'list'
  );

  // Recharge modal
  const [rechargeTarget, setRechargeTarget] = useState<Reseller | null>(null);
  const [rechargeAmount, setRechargeAmount] = useState<number>(5000);
  const [rechargeNote, setRechargeNote] = useState<string>('Bank transfer deposit');

  // Add Reseller modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [rName, setRName] = useState('');
  const [rMobile, setRMobile] = useState('');
  const [rEmail, setREmail] = useState('');
  const [rAddress, setRAddress] = useState('Juri, Moulvibazar');
  const [rZone, setRZone] = useState(db.Z[0]?.name || 'Juri Sadar');
  const [rComm, setRComm] = useState(10);
  const [rUser, setRUser] = useState('');
  const [rPass, setRPass] = useState('reseller123');

  const handleRechargeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rechargeTarget || !(rechargeAmount > 0)) return;

    onUpdateDb((prev) => {
      const updatedResellers = prev.RS.map((r) =>
        r.id === rechargeTarget.id ? { ...r, bal: r.bal + rechargeAmount } : r
      );

      const newTx: Transaction = {
        id: generateId('tr'),
        date: T0,
        type: 'Reseller Recharge',
        who: rechargeTarget.name,
        wid: rechargeTarget.id,
        rs: rechargeTarget.id,
        amount: rechargeAmount,
        note: rechargeNote || 'Reseller deposit',
      };

      return {
        ...prev,
        RS: updatedResellers,
        TX: [newTx, ...prev.TX],
      };
    });

    onShowToast(`Recharged ${tk(rechargeAmount)} to ${rechargeTarget.name}!`);
    setRechargeTarget(null);
  };

  const handleAddReseller = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rName.trim() || !rUser.trim() || !rPass.trim()) {
      onShowToast('Name, login ID and password are required.');
      return;
    }

    if (db.RS.some((r) => r.user === rUser.trim())) {
      onShowToast('This login ID is already taken.');
      return;
    }

    const newReseller: Reseller = {
      id: generateId('r'),
      name: rName.trim(),
      mobile: rMobile.trim(),
      email: rEmail.trim(),
      address: rAddress.trim(),
      zone: rZone,
      bal: 0,
      comm: rComm,
      user: rUser.trim(),
      pass: rPass.trim(),
      extra: [],
    };

    onUpdateDb((prev) => ({
      ...prev,
      RS: [...prev.RS, newReseller],
    }));

    onShowToast(`Reseller ${newReseller.name} added!`);
    setShowAddModal(false);
    setRName('');
    setRUser('');
  };

  const rechargesList = db.TX.filter((t) => t.type === 'Reseller Recharge');

  return (
    <div className="space-y-4">
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[var(--tx)]">
            Reseller &amp; Distribution Franchisees
          </h2>
          <div className="text-xs text-[var(--mu)]">
            Manage local partner ISP balance, billing recharges, and commission rates
          </div>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Reseller</span>
        </button>
      </div>

      <div className="flex gap-2 border-b border-[var(--ln)] pb-2">
        <button
          onClick={() => setActiveTab('list')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'list'
              ? 'bg-[var(--bt)] text-[var(--tx)] border border-[var(--ln)]'
              : 'text-[var(--mu)] hover:text-[var(--tx)]'
          }`}
        >
          <Handshake className="w-4 h-4" />
          <span>Resellers Directory ({db.RS.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('hist')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'hist'
              ? 'bg-[var(--bt)] text-[var(--tx)] border border-[var(--ln)]'
              : 'text-[var(--mu)] hover:text-[var(--tx)]'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Recharge History</span>
        </button>
      </div>

      {activeTab === 'list' ? (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                <th className="py-2.5 px-3">Partner Name</th>
                <th className="py-2.5 px-3">Mobile Contact</th>
                <th className="py-2.5 px-3">Assigned Area</th>
                <th className="py-2.5 px-3">Available Balance</th>
                <th className="py-2.5 px-3">Commission %</th>
                <th className="py-2.5 px-3">Login User</th>
                <th className="py-2.5 px-3">Clients</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)]">
              {db.RS.map((r) => {
                const subCount = db.CL.filter((c) => c.rs === r.id).length;
                return (
                  <tr key={r.id} className="hover:bg-[var(--bt)]/50">
                    <td className="py-3 px-3 font-bold text-[var(--tx)]">{r.name}</td>
                    <td className="py-3 px-3">{r.mobile}</td>
                    <td className="py-3 px-3 text-[var(--tx)]">{r.zone}</td>
                    <td className="py-3 px-3 font-extrabold text-blue-600 text-sm">
                      {tk(r.bal)}
                    </td>
                    <td className="py-3 px-3 font-bold">{r.comm}%</td>
                    <td className="py-3 px-3 font-mono">{r.user}</td>
                    <td className="py-3 px-3 font-bold text-emerald-600">{subCount}</td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => {
                          setRechargeTarget(r);
                          setRechargeAmount(5000);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs cursor-pointer"
                      >
                        Recharge Balance
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                <th className="py-2 px-3">Date</th>
                <th className="py-2 px-3">Reseller</th>
                <th className="py-2 px-3">Recharge Amount</th>
                <th className="py-2 px-3">Reference / Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)]">
              {rechargesList.map((t) => (
                <tr key={t.id} className="hover:bg-[var(--bt)]/50">
                  <td className="py-2.5 px-3 text-[var(--tx)]">{t.date}</td>
                  <td className="py-2.5 px-3 font-bold text-[var(--tx)]">{t.who}</td>
                  <td className="py-2.5 px-3 font-extrabold text-emerald-600">{tk(t.amount)}</td>
                  <td className="py-2.5 px-3 text-[var(--mu)]">{t.note || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Recharge Modal */}
      {rechargeTarget && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--cd)] w-full max-w-md rounded-2xl p-5 border border-[var(--ln)] shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ln)] mb-4">
              <h3 className="font-extrabold text-sm text-[var(--tx)]">
                Add Balance — {rechargeTarget.name}
              </h3>
              <button
                onClick={() => setRechargeTarget(null)}
                className="text-[var(--mu)] hover:text-[var(--tx)] p-1 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRechargeSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                  Recharge Amount (BDT) *
                </label>
                <input
                  type="number"
                  min="500"
                  step="500"
                  value={rechargeAmount}
                  onChange={(e) => setRechargeAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-bold text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                  Payment Reference Note
                </label>
                <input
                  type="text"
                  value={rechargeNote}
                  onChange={(e) => setRechargeNote(e.target.value)}
                  placeholder="e.g. Bank slip #98124 or Cash payment"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRechargeTarget(null)}
                  className="px-4 py-2 rounded-xl bg-[var(--bt)] text-[var(--tx)] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  Add Balance ▷
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Reseller Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--cd)] w-full max-w-lg rounded-2xl p-5 border border-[var(--ln)] shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ln)] mb-4">
              <h3 className="font-extrabold text-sm text-[var(--tx)]">Add Partner Reseller</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-[var(--mu)] hover:text-[var(--tx)] p-1 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddReseller} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                    Reseller Name *
                  </label>
                  <input
                    type="text"
                    value={rName}
                    onChange={(e) => setRName(e.target.value)}
                    placeholder="e.g. Fultola Net Point"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                    Mobile Phone *
                  </label>
                  <input
                    type="tel"
                    value={rMobile}
                    onChange={(e) => setRMobile(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                    Zone / Area *
                  </label>
                  <select
                    value={rZone}
                    onChange={(e) => setRZone(e.target.value)}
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
                  <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                    Commission %
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    value={rComm}
                    onChange={(e) => setRComm(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                    Login ID *
                  </label>
                  <input
                    type="text"
                    value={rUser}
                    onChange={(e) => setRUser(e.target.value)}
                    placeholder="e.g. fultolanet"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                    Password (min 6) *
                  </label>
                  <input
                    type="password"
                    value={rPass}
                    onChange={(e) => setRPass(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                  Physical Office Address
                </label>
                <input
                  type="text"
                  value={rAddress}
                  onChange={(e) => setRAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl bg-[var(--bt)] text-[var(--tx)] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                >
                  Save Reseller
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
