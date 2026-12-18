import React, { useState } from 'react';
import { DatabaseState, MigrationRecord } from '../../types';
import { generateId, T0 } from '../../data/seed';
import { RefreshCw, Plus, Download, ShieldCheck } from 'lucide-react';

interface MigrationManagerProps {
  db: DatabaseState;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
  openCreateModal?: boolean;
}

export const MigrationManager: React.FC<MigrationManagerProps> = ({
  db,
  onUpdateDb,
  onShowToast,
  openCreateModal = false,
}) => {
  const [showModal, setShowModal] = useState(openCreateModal);
  const [selectedClient, setSelectedClient] = useState(db.CL[0]?.id || '');
  const [newPkg, setNewPkg] = useState(db.PK[0]?.name || '40 Mbps');

  const migrations = db.MG || [];

  const handleDownloadBackup = () => {
    try {
      const json = JSON.stringify(db, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `amena-isp-db-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onShowToast('Database state downloaded as JSON backup.');
    } catch {
      onShowToast('Failed to export database JSON.');
    }
  };

  const handleMigrate = (e: React.FormEvent) => {
    e.preventDefault();
    const client = db.CL.find((c) => c.id === selectedClient);
    if (!client) return;

    if (client.pkg === newPkg) {
      onShowToast('Subscriber is already assigned to this package.');
      return;
    }

    const newRecord: MigrationRecord = {
      id: generateId('MG'),
      date: T0,
      cl: client.id,
      from: client.pkg,
      to: newPkg,
    };

    onUpdateDb((prev) => ({
      ...prev,
      CL: prev.CL.map((c) => (c.id === client.id ? { ...c, pkg: newPkg } : c)),
      MG: [newRecord, ...(prev.MG || [])],
    }));

    onShowToast(`Migrated ${client.name} from ${client.pkg} to ${newPkg}!`);
    setShowModal(false);
  };

  return (
    <div className="space-y-4">
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[var(--tx)]">
            Subscriber Package Migrations
          </h2>
          <div className="text-xs text-[var(--mu)]">
            Upgrade, downgrade, and track bandwidth profile changes
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleDownloadBackup}
            className="px-3.5 py-2 rounded-xl bg-[var(--bt)] hover:bg-[var(--bt)]/80 text-[var(--tx)] border border-[var(--ln)] font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Download DB JSON</span>
          </button>

          <button
            onClick={() => setShowModal(true)}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Migration</span>
          </button>
        </div>
      </div>

      <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 shrink-0" />
        <span>
          <strong>Auto-Backup Active:</strong> Exiting the Migration Manager section automatically downloads a JSON backup of the current database state.
        </span>
      </div>

      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
              <th className="py-2.5 px-3">Date</th>
              <th className="py-2.5 px-3">Bill ID</th>
              <th className="py-2.5 px-3">Subscriber</th>
              <th className="py-2.5 px-3">Previous Package</th>
              <th className="py-2.5 px-3">New Package</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--ln)]">
            {migrations.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-[var(--mu)]">
                  No migration history recorded yet.
                </td>
              </tr>
            ) : (
              migrations.map((m) => {
                const client = db.CL.find((c) => c.id === m.cl);
                return (
                  <tr key={m.id} className="hover:bg-[var(--bt)]/50">
                    <td className="py-2.5 px-3 text-[var(--tx)]">{m.date}</td>
                    <td className="py-2.5 px-3 font-mono font-bold text-blue-600">{m.cl}</td>
                    <td className="py-2.5 px-3 font-bold text-[var(--tx)]">
                      {client?.name || m.cl}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--mu)] line-through">{m.from}</td>
                    <td className="py-2.5 px-3 font-extrabold text-emerald-600">
                      {m.to}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--cd)] w-full max-w-md rounded-2xl p-5 border border-[var(--ln)] shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ln)] mb-4">
              <h3 className="font-extrabold text-sm text-[var(--tx)]">
                Migrate Subscriber Package
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="text-[var(--mu)] hover:text-[var(--tx)] p-1 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleMigrate} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                  Select Subscriber *
                </label>
                <select
                  value={selectedClient}
                  onChange={(e) => setSelectedClient(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {db.CL.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id} · {c.name} (Current: {c.pkg})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                  New Package Plan *
                </label>
                <select
                  value={newPkg}
                  onChange={(e) => setNewPkg(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500 font-bold"
                >
                  {db.PK.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl bg-[var(--bt)] text-[var(--tx)] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                >
                  Migrate Plan ▷
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
