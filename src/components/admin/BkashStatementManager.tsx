import React, { useState } from 'react';
import { DatabaseState, BkashStatement, Transaction } from '../../types';
import { tk, generateId, T0, addDays } from '../../data/seed';
import { Upload } from 'lucide-react';
import { SmsBridgeCompanion } from '../SmsBridgeCompanion';

interface BkashStatementManagerProps {
  db: DatabaseState;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
}

export const BkashStatementManager: React.FC<BkashStatementManagerProps> = ({
  db,
  onUpdateDb,
  onShowToast,
}) => {
  const [showImportModal, setShowImportModal] = useState<boolean>(false);
  const [importText, setImportText] = useState<string>('');

  const statements = db.BK || [];

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!importText.trim()) return;

    const lines = importText.split(/\n+/);
    let addedCount = 0;
    const newItems: BkashStatement[] = [];

    lines.forEach((line) => {
      const parts = line.trim().split(/[,\s;]+/);
      const trx = (parts[0] || '').toUpperCase();
      const amount = Number(parts[1]);
      const ref = parts[2] || '';

      if (/^[A-Z0-9]{8,}$/.test(trx) && amount > 0 && !statements.some((s) => s.trx === trx)) {
        newItems.push({
          id: generateId('BK'),
          date: T0,
          trx,
          amount,
          ref,
          status: 'Unclaimed',
        });
        addedCount++;
      }
    });

    if (addedCount === 0) {
      onShowToast('No valid new statements found. Ensure format is: TrxID, Amount, BillID');
      return;
    }

    onUpdateDb((prev) => {
      let updatedStatements = [...newItems, ...prev.BK];
      let updatedPayments = [...prev.PAY];
      let updatedClients = [...prev.CL];
      let updatedTx = [...prev.TX];

      // Auto-claim any matching pending customer payment
      updatedPayments = updatedPayments.map((p) => {
        if (p.status === 'Pending') {
          const match = updatedStatements.find((s) => s.trx === p.trx);
          if (match && match.status === 'Unclaimed') {
            match.status = 'Claimed';

            // Update client
            const clientIndex = updatedClients.findIndex((c) => c.id === p.cl);
            if (clientIndex !== -1) {
              const c = updatedClients[clientIndex];
              const planPrice = prev.PK.find((pk) => pk.name === c.pkg)?.price || 700;
              const newBal = c.bal + p.amount;
              let finalBal = newBal;
              let newExp = c.exp;
              let newSt = c.st;
              let newConn = c.conn;

              if (finalBal >= planPrice) {
                finalBal -= planPrice;
                newExp = addDays(c.exp > T0 ? c.exp : T0, 30);
                newSt = 'Active';
                newConn = 'Online';
              }

              updatedClients[clientIndex] = {
                ...c,
                bal: finalBal,
                exp: newExp,
                st: newSt,
                conn: newConn,
              };

              // Transactions
              updatedTx.unshift({
                id: generateId('TX'),
                date: T0,
                type: 'Client Top-up',
                who: c.name,
                wid: c.id,
                rs: c.rs || 'admin',
                amount: p.amount,
                note: `bKash Auto-claimed statement ${p.trx}`,
              });

              if (newBal >= planPrice) {
                updatedTx.unshift({
                  id: generateId('TX'),
                  date: T0,
                  type: 'Renewal',
                  who: c.name,
                  wid: c.id,
                  rs: c.rs || 'admin',
                  amount: planPrice,
                  note: `30 days ${c.pkg}`,
                });
              }
            }

            return { ...p, status: 'Paid' as const };
          }
        }
        return p;
      });

      return {
        ...prev,
        BK: updatedStatements,
        PAY: updatedPayments,
        CL: updatedClients,
        TX: updatedTx,
      };
    });

    onShowToast(`Imported ${addedCount} statement records.`);
    setImportText('');
    setShowImportModal(false);
  };

  return (
    <div className="space-y-4">
      {/* Live Merchant SIM SMS Auto-Bridge Companion Section */}
      <SmsBridgeCompanion
        db={db}
        gatewayKeyProp={db.set.pay.smsGatewayKey}
        onShowToast={onShowToast}
        embedded={true}
      />

      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[var(--tx)]">
            bKash Merchant / Biller Statement
          </h2>
          <div className="text-xs text-[var(--mu)]">
            Import settlement reports or capture SMS events to instantly auto-verify customer payments
          </div>
        </div>

        <button
          onClick={() => setShowImportModal(true)}
          className="px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-700 text-white font-bold text-xs tracking-wide shadow-md shadow-pink-600/20 flex items-center gap-1.5 transition-all cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>+ Import Statement</span>
        </button>
      </div>

      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
              <th className="py-2.5 px-3">Date</th>
              <th className="py-2.5 px-3">Transaction ID (TrxID)</th>
              <th className="py-2.5 px-3">Amount</th>
              <th className="py-2.5 px-3">Reference / Bill ID</th>
              <th className="py-2.5 px-3 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--ln)]">
            {statements.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-[var(--mu)]">
                  No statement records imported yet.
                </td>
              </tr>
            ) : (
              statements.map((s) => (
                <tr key={s.id} className="hover:bg-[var(--bt)]/50">
                  <td className="py-2.5 px-3 text-[var(--tx)]">{s.date}</td>
                  <td className="py-2.5 px-3 font-mono font-bold text-pink-600 dark:text-pink-400">
                    {s.trx}
                  </td>
                  <td className="py-2.5 px-3 font-extrabold text-[var(--tx)]">
                    {tk(s.amount)}
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-[var(--tx)]">
                    {s.ref || '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <span
                      className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                        s.status === 'Claimed'
                          ? 'bg-emerald-500/15 text-emerald-600'
                          : 'bg-amber-500/15 text-amber-600'
                      }`}
                    >
                      {s.status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--cd)] w-full max-w-lg rounded-2xl p-5 border border-[var(--ln)] shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ln)] mb-4">
              <h3 className="font-extrabold text-sm text-[var(--tx)]">
                Import bKash Statement
              </h3>
              <button
                onClick={() => setShowImportModal(false)}
                className="text-[var(--mu)] hover:text-[var(--tx)] p-1 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleImportSubmit} className="space-y-3.5">
              <p className="text-xs text-[var(--mu)] leading-relaxed">
                Copy and paste your bKash merchant or biller settlement report lines. One record per line in format:
                <br />
                <code className="text-pink-600 font-bold">TrxID, Amount, Bill ID (or sender)</code>
              </p>

              <div>
                <textarea
                  rows={6}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder={`DJ1A2B3C4D, 700, 1000101\nBK8X9Y1Z2A, 600, 1000102`}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono text-xs outline-none focus:ring-2 focus:ring-pink-500 resize-none"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="px-4 py-2 rounded-xl bg-[var(--bt)] text-[var(--tx)] font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-pink-600 hover:bg-pink-700 text-white font-bold text-xs shadow-md shadow-pink-600/20 cursor-pointer"
                >
                  Import &amp; Match Payments ▷
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
