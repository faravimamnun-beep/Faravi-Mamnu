import React, { useState } from 'react';
import { DatabaseState, POP, PackagePlan } from '../../types';
import { tk, generateId } from '../../data/seed';
import { Building2, Package, Plus, Trash2, Edit2 } from 'lucide-react';

interface PopAndPackagesProps {
  db: DatabaseState;
  subview?: 'pops' | 'pkgs';
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
}

export const PopAndPackages: React.FC<PopAndPackagesProps> = ({
  db,
  subview = 'pops',
  onUpdateDb,
  onShowToast,
}) => {
  const [activeTab, setActiveTab] = useState<'pops' | 'pkgs'>(subview);

  // New POP
  const [showAddPop, setShowAddPop] = useState(false);
  const [popName, setPopName] = useState('');
  const [popZone, setPopZone] = useState(db.Z[0]?.name || 'Juri Sadar');
  const [popMobile, setPopMobile] = useState('');
  const [popBal, setPopBal] = useState(10000);

  // New Package
  const [showAddPkg, setShowAddPkg] = useState(false);
  const [pkgName, setPkgName] = useState('');
  const [pkgSpeed, setPkgSpeed] = useState(60);
  const [pkgPrice, setPkgPrice] = useState(850);

  const handleAddPop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!popName.trim()) return;

    const newPop: POP = {
      id: generateId('PO'),
      name: popName.trim(),
      zone: popZone,
      mobile: popMobile.trim(),
      bal: popBal,
    };

    onUpdateDb((prev) => ({
      ...prev,
      PO: [...prev.PO, newPop],
    }));

    onShowToast(`POP ${newPop.name} created!`);
    setShowAddPop(false);
    setPopName('');
    setPopMobile('');
  };

  const handleAddPkg = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pkgName.trim()) return;

    const newPkg: PackagePlan = {
      id: 'p' + pkgSpeed,
      name: pkgName.trim(),
      speed: pkgSpeed,
      price: pkgPrice,
    };

    onUpdateDb((prev) => ({
      ...prev,
      PK: [...prev.PK, newPkg],
    }));

    onShowToast(`Package ${newPkg.name} created!`);
    setShowAddPkg(false);
    setPkgName('');
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[var(--tx)]">
            Distribution POPs &amp; Internet Packages
          </h2>
          <div className="text-xs text-[var(--mu)]">
            Configure Points of Presence and FTTH speed profiles
          </div>
        </div>

        <div className="flex gap-2">
          {activeTab === 'pops' ? (
            <button
              onClick={() => setShowAddPop(true)}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add POP
            </button>
          ) : (
            <button
              onClick={() => setShowAddPkg(true)}
              className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Package
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-[var(--ln)] pb-2">
        <button
          onClick={() => setActiveTab('pops')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'pops'
              ? 'bg-[var(--bt)] text-[var(--tx)] border border-[var(--ln)]'
              : 'text-[var(--mu)] hover:text-[var(--tx)]'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>POPs ({db.PO.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('pkgs')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'pkgs'
              ? 'bg-[var(--bt)] text-[var(--tx)] border border-[var(--ln)]'
              : 'text-[var(--mu)] hover:text-[var(--tx)]'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Package Plans ({db.PK.length})</span>
        </button>
      </div>

      {activeTab === 'pops' ? (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                <th className="py-2 px-3">POP ID</th>
                <th className="py-2 px-3">POP Name</th>
                <th className="py-2 px-3">Zone / Area</th>
                <th className="py-2 px-3">Phone</th>
                <th className="py-2 px-3">Balance</th>
                <th className="py-2 px-3 text-right">Active OLTs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)]">
              {db.PO.map((p) => {
                const connectedOlts = db.OL.filter((o) => o.pop === p.name).length;
                return (
                  <tr key={p.id} className="hover:bg-[var(--bt)]/50">
                    <td className="py-3 px-3 font-mono font-bold text-blue-600">{p.id}</td>
                    <td className="py-3 px-3 font-bold text-[var(--tx)]">{p.name}</td>
                    <td className="py-3 px-3 text-[var(--tx)]">{p.zone}</td>
                    <td className="py-3 px-3 font-medium">{p.mobile || '—'}</td>
                    <td className="py-3 px-3 font-extrabold text-[var(--tx)]">{tk(p.bal)}</td>
                    <td className="py-3 px-3 text-right font-bold text-emerald-600">
                      {connectedOlts} OLTs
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
                <th className="py-2 px-3">Plan Name</th>
                <th className="py-2 px-3">Bandwidth Speed</th>
                <th className="py-2 px-3">Monthly Price</th>
                <th className="py-2 px-3">Active Subscribers</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)]">
              {db.PK.map((pkg) => {
                const subCount = db.CL.filter((c) => c.pkg === pkg.name).length;
                return (
                  <tr key={pkg.id} className="hover:bg-[var(--bt)]/50">
                    <td className="py-3 px-3 font-bold text-[var(--tx)]">{pkg.name}</td>
                    <td className="py-3 px-3 font-mono font-bold text-blue-600">
                      {pkg.speed} Mbps
                    </td>
                    <td className="py-3 px-3 font-extrabold text-[var(--tx)] text-sm">
                      {tk(pkg.price)}
                    </td>
                    <td className="py-3 px-3 font-bold text-emerald-600">
                      {subCount} clients
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add POP Modal */}
      {showAddPop && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--cd)] w-full max-w-md rounded-2xl p-5 border border-[var(--ln)] shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ln)] mb-4">
              <h3 className="font-extrabold text-sm text-[var(--tx)]">Add POP Location</h3>
              <button
                onClick={() => setShowAddPop(false)}
                className="text-[var(--mu)] hover:text-[var(--tx)] p-1 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddPop} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                  POP Name *
                </label>
                <input
                  type="text"
                  value={popName}
                  onChange={(e) => setPopName(e.target.value)}
                  placeholder="e.g. Somay Bazar POP"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                  Zone / Area *
                </label>
                <select
                  value={popZone}
                  onChange={(e) => setPopZone(e.target.value)}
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
                  Contact Phone
                </label>
                <input
                  type="tel"
                  value={popMobile}
                  onChange={(e) => setPopMobile(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddPop(false)}
                  className="px-4 py-2 rounded-xl bg-[var(--bt)] text-[var(--tx)] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                >
                  Save POP
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Package Modal */}
      {showAddPkg && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--cd)] w-full max-w-md rounded-2xl p-5 border border-[var(--ln)] shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ln)] mb-4">
              <h3 className="font-extrabold text-sm text-[var(--tx)]">Add Package Plan</h3>
              <button
                onClick={() => setShowAddPkg(false)}
                className="text-[var(--mu)] hover:text-[var(--tx)] p-1 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddPkg} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                  Package Name *
                </label>
                <input
                  type="text"
                  value={pkgName}
                  onChange={(e) => setPkgName(e.target.value)}
                  placeholder="e.g. 60 Mbps Ultra"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-orange-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                  Speed (Mbps) *
                </label>
                <input
                  type="number"
                  min="5"
                  value={pkgSpeed}
                  onChange={(e) => setPkgSpeed(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-orange-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                  Monthly Rate (BDT) *
                </label>
                <input
                  type="number"
                  min="100"
                  step="50"
                  value={pkgPrice}
                  onChange={(e) => setPkgPrice(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-orange-500"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddPkg(false)}
                  className="px-4 py-2 rounded-xl bg-[var(--bt)] text-[var(--tx)] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold cursor-pointer"
                >
                  Save Package
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
