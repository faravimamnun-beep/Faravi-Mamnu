import React, { useState } from 'react';
import { DatabaseState, AuthSession } from '../../types';
import { tk } from '../../data/seed';
import { BarChart3, Receipt, ArrowUpCircle, MapPin } from 'lucide-react';

interface ReportsManagerProps {
  db: DatabaseState;
  session: AuthSession;
  subview?: 'ct' | 'bt' | 'at';
}

export const ReportsManager: React.FC<ReportsManagerProps> = ({
  db,
  session,
  subview = 'ct',
}) => {
  const [activeTab, setActiveTab] = useState<'ct' | 'bt' | 'at'>(subview);

  const isReseller = session.type === 'rs';
  const transactions = isReseller ? db.TX.filter((t) => t.rs === session.id) : db.TX;

  // Filter lists
  const clientTransactions = transactions.filter((t) => /Renewal|Client/.test(t.type));
  const topupHistory = transactions.filter((t) => /Top-up|Recharge/.test(t.type));

  // Area aggregations
  const areaSummary = db.Z.map((zone) => {
    const clientIds = db.CL.filter((c) => c.zone === zone.name).map((c) => c.id);
    const zoneTxs = db.TX.filter((t) => clientIds.includes(t.wid));
    const renewalsTotal = zoneTxs
      .filter((t) => t.type === 'Renewal')
      .reduce((acc, t) => acc + t.amount, 0);
    const topupsTotal = zoneTxs
      .filter((t) => t.type === 'Client Top-up')
      .reduce((acc, t) => acc + t.amount, 0);

    return {
      zone: zone.name,
      subscribers: clientIds.length,
      renewalsTotal,
      topupsTotal,
      grandTotal: renewalsTotal + topupsTotal,
    };
  });

  return (
    <div className="space-y-4">
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
        <h2 className="text-base font-bold text-[var(--tx)]">
          Financial &amp; Operational Reports
        </h2>
        <div className="text-xs text-[var(--mu)]">
          Audit trails, transaction logs, and geographical revenue breakdowns
        </div>
      </div>

      <div className="flex gap-2 border-b border-[var(--ln)] pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('ct')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'ct'
              ? 'bg-[var(--bt)] text-[var(--tx)] border border-[var(--ln)]'
              : 'text-[var(--mu)] hover:text-[var(--tx)]'
          }`}
        >
          <Receipt className="w-4 h-4" />
          <span>Client Transactions ({clientTransactions.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('bt')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'bt'
              ? 'bg-[var(--bt)] text-[var(--tx)] border border-[var(--ln)]'
              : 'text-[var(--mu)] hover:text-[var(--tx)]'
          }`}
        >
          <ArrowUpCircle className="w-4 h-4" />
          <span>Balance Top-up History ({topupHistory.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('at')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'at'
              ? 'bg-[var(--bt)] text-[var(--tx)] border border-[var(--ln)]'
              : 'text-[var(--mu)] hover:text-[var(--tx)]'
          }`}
        >
          <MapPin className="w-4 h-4" />
          <span>Area Revenue Breakdown</span>
        </button>
      </div>

      {activeTab === 'at' ? (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                <th className="py-2.5 px-3">Zone / Area Name</th>
                <th className="py-2.5 px-3">Active Clients</th>
                <th className="py-2.5 px-3">Renewal Revenue</th>
                <th className="py-2.5 px-3">Wallet Top-ups</th>
                <th className="py-2.5 px-3 text-right">Total Collection</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)]">
              {areaSummary.map((a, idx) => (
                <tr key={idx} className="hover:bg-[var(--bt)]/50">
                  <td className="py-3 px-3 font-bold text-[var(--tx)] flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-blue-600" />
                    <span>{a.zone}</span>
                  </td>
                  <td className="py-3 px-3 font-bold text-blue-600">{a.subscribers}</td>
                  <td className="py-3 px-3 font-extrabold text-[var(--tx)]">{tk(a.renewalsTotal)}</td>
                  <td className="py-3 px-3 font-extrabold text-emerald-600">{tk(a.topupsTotal)}</td>
                  <td className="py-3 px-3 text-right font-black text-indigo-600 dark:text-indigo-400 text-sm">
                    {tk(a.grandTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Transaction Type</th>
                <th className="py-2.5 px-3">Subscriber / Account</th>
                <th className="py-2.5 px-3">Attributed Branch</th>
                <th className="py-2.5 px-3">Amount</th>
                <th className="py-2.5 px-3">Reference / Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)]">
              {(activeTab === 'ct' ? clientTransactions : topupHistory).map((t) => (
                <tr key={t.id} className="hover:bg-[var(--bt)]/50">
                  <td className="py-2.5 px-3 text-[var(--tx)]">{t.date}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                        t.type === 'Renewal'
                          ? 'bg-purple-500/15 text-purple-600'
                          : 'bg-emerald-500/15 text-emerald-600'
                      }`}
                    >
                      {t.type}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-bold text-[var(--tx)]">{t.who}</td>
                  <td className="py-2.5 px-3 uppercase text-[10px] font-semibold">{t.rs}</td>
                  <td className="py-2.5 px-3 font-extrabold text-[var(--tx)]">{tk(t.amount)}</td>
                  <td className="py-2.5 px-3 text-[var(--mu)]">{t.note || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
