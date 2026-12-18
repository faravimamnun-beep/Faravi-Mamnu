import React, { useState } from 'react';
import { DatabaseState, Zone } from '../../types';
import { generateId } from '../../data/seed';
import { MapPin, Plus, Trash2 } from 'lucide-react';

interface ZoneManagerProps {
  db: DatabaseState;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
}

export const ZoneManager: React.FC<ZoneManagerProps> = ({
  db,
  onUpdateDb,
  onShowToast,
}) => {
  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState('');
  const [upazila, setUpazila] = useState('Juri');
  const [note, setNote] = useState('');

  const handleAddZone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const newZone: Zone = {
      id: generateId('z'),
      name: name.trim(),
      upazila: upazila.trim(),
      note: note.trim(),
    };

    onUpdateDb((prev) => ({
      ...prev,
      Z: [...prev.Z, newZone],
    }));

    onShowToast(`Zone ${newZone.name} created!`);
    setShowAddModal(false);
    setName('');
    setNote('');
  };

  return (
    <div className="space-y-4">
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[var(--tx)]">
            Distribution Coverage Zones &amp; Areas
          </h2>
          <div className="text-xs text-[var(--mu)]">
            FTTH fiber service areas in Juri and Moulvibazar
          </div>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Area</span>
        </button>
      </div>

      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
              <th className="py-2.5 px-3">Zone / Area Name</th>
              <th className="py-2.5 px-3">Upazila</th>
              <th className="py-2.5 px-3">Subscribers</th>
              <th className="py-2.5 px-3">Remarks / Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--ln)]">
            {db.Z.map((zone) => {
              const clientCount = db.CL.filter((c) => c.zone === zone.name).length;
              return (
                <tr key={zone.id} className="hover:bg-[var(--bt)]/50">
                  <td className="py-3 px-3 font-bold text-[var(--tx)] flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-blue-600" />
                    <span>{zone.name}</span>
                  </td>
                  <td className="py-3 px-3 text-[var(--tx)]">{zone.upazila}</td>
                  <td className="py-3 px-3 font-extrabold text-blue-600">
                    {clientCount} clients
                  </td>
                  <td className="py-3 px-3 text-[var(--mu)]">{zone.note || '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--cd)] w-full max-w-md rounded-2xl p-5 border border-[var(--ln)] shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ln)] mb-4">
              <h3 className="font-extrabold text-sm text-[var(--tx)]">Add Coverage Zone</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-[var(--mu)] hover:text-[var(--tx)] p-1 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddZone} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                  Area / Zone Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Somay Bazar Ward 3"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                  Upazila *
                </label>
                <input
                  type="text"
                  value={upazila}
                  onChange={(e) => setUpazila(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                  Note / Remarks
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Primary fiber distribution notes..."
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
                  Save Zone
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
