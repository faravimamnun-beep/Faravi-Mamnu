import React, { useState } from 'react';
import { DatabaseState, AuthSession } from '../../types';
import { tk, T0 } from '../../data/seed';
import { Wallet, DollarSign, TrendingUp, AlertCircle, ArrowUpRight } from 'lucide-react';

interface FinancialBalancesProps {
  db: DatabaseState;
  session: AuthSession;
  subview?: string;
}

export const FinancialBalances: React.FC<FinancialBalancesProps> = ({
  db,
  session,
  subview = 'admin',
}) => {
  const isReseller = session.type === 'rs';
  const [activeCategory, setActiveCategory] = useState<string>(
    subview || (isReseller ? 'mine' : 'admin')
  );

  const clients = isReseller ? db.CL.filter((c) => c.rs === session.id) : db.CL;
  const transactions = isReseller ? db.TX.filter((t) => t.rs === session.id) : db.TX;
  const myResellerRecord = isReseller ? db.RS.find((r) => r.id === session.id) : null;
  const todayTransactions = transactions.filter((t) => t.date === T0 && t.type !== 'Renewal');

  const categories = isReseller
    ? [
        { id: 'mine', label: 'My Balance', amount: myResellerRecord?.bal || 0, bg: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400' },
        { id: 'cl', label: 'My Clients Wallet', amount: clients.reduce((acc, c) => acc + c.bal, 0), bg: 'bg-blue-500/10 border-blue-500/20 text-blue-700 dark:text-blue-400' },
        { id: 'ren', label: 'Renewal Sales', amount: transactions.filter((t) => t.type === 'Renewal').reduce((acc, t) => acc + t.amount, 0), bg: 'bg-purple-500/10 border-purple-500/20 text-purple-700 dark:text-purple-400' },
        { id: 'today', label: 'Today Top-ups', amount: todayTransactions.reduce((acc, t) => acc + t.amount, 0), bg: 'bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-400' },
      ]
    : [
        { id: 'admin', label: 'Direct Collection', amount: db.TX.filter((t) => t.rs === 'admin' && t.type === 'Client Top-up').reduce((acc, t) => acc + t.amount, 0), bg: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400' },
        { id: 'rs', label: 'Reseller Balances', amount: db.RS.reduce((acc, r) => acc + r.bal, 0), bg: 'bg-blue-500/10 border-blue-500/20 text-blue-700 dark:text-blue-400' },
        { id: 'cl', label: 'Client Wallets', amount: db.CL.reduce((acc, c) => acc + c.bal, 0), bg: 'bg-cyan-500/10 border-cyan-500/20 text-cyan-700 dark:text-cyan-400' },
        { id: 'ren', label: 'Renewal Revenue', amount: db.TX.filter((t) => t.type === 'Renewal').reduce((acc, t) => acc + t.amount, 0), bg: 'bg-purple-500/10 border-purple-500/20 text-purple-700 dark:text-purple-400' },
        { id: 'today', label: 'Today Collection', amount: todayTransactions.reduce((acc, t) => acc + t.amount, 0), bg: 'bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-400' },
        { id: 'due', label: 'Due (Expired)', amount: db.CL.filter((c) => c.st === 'Expired').reduce((acc, c) => acc + (db.PK.find((p) => p.name === c.pkg)?.price || 0), 0), bg: 'bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-400' },
        { id: 'pop', label: 'POP Balances', amount: db.PO.reduce((acc, p) => acc + p.bal, 0), bg: 'bg-teal-500/10 border-teal-500/20 text-teal-700 dark:text-teal-400' },
        { id: 'rec', label: 'Reseller Recharges', amount: db.TX.filter((t) => t.type === 'Reseller Recharge').reduce((acc, t) => acc + t.amount, 0), bg: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400' },
      ];

  const renderActiveTable = () => {
    switch (activeCategory) {
      case 'admin': {
        const rows = db.TX.filter((t) => t.rs === 'admin' && t.type === 'Client Top-up');
        return (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Subscriber</th>
                <th className="py-2.5 px-3">Owner / Branch</th>
                <th className="py-2.5 px-3">Amount</th>
                <th className="py-2.5 px-3">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)]">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 px-3 text-[var(--tx)]">{r.date}</td>
                  <td className="py-2.5 px-3 font-bold text-[var(--tx)]">{r.who}</td>
                  <td className="py-2.5 px-3 uppercase text-[10px] font-bold">{r.rs}</td>
                  <td className="py-2.5 px-3 font-extrabold text-emerald-600">{tk(r.amount)}</td>
                  <td className="py-2.5 px-3 text-[var(--mu)]">{r.note || 'Direct Top-up'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        );
      }
      case 'rs': {
        return (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                <th className="py-2.5 px-3">Reseller Name</th>
                <th className="py-2.5 px-3">Contact</th>
                <th className="py-2.5 px-3">Area / Zone</th>
                <th className="py-2.5 px-3">Available Balance</th>
                <th className="py-2.5 px-3">Commission %</th>
                <th className="py-2.5 px-3">Active Clients</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)]">
              {db.RS.map((r) => {
                const clientCount = db.CL.filter((c) => c.rs === r.id).length;
                return (
                  <tr key={r.id}>
                    <td className="py-2.5 px-3 font-bold text-[var(--tx)]">{r.name}</td>
                    <td className="py-2.5 px-3">{r.mobile}</td>
                    <td className="py-2.5 px-3">{r.zone}</td>
                    <td className="py-2.5 px-3 font-extrabold text-blue-600 text-sm">
                      {tk(r.bal)}
                    </td>
                    <td className="py-2.5 px-3 font-bold">{r.comm}%</td>
                    <td className="py-2.5 px-3 font-bold text-emerald-600">{clientCount}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        );
      }
      case 'cl': {
        const sorted = [...clients].sort((a, b) => b.bal - a.bal);
        return (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                <th className="py-2.5 px-3">Bill ID</th>
                <th className="py-2.5 px-3">Subscriber</th>
                <th className="py-2.5 px-3">Package</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Wallet Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)]">
              {sorted.slice(0, 30).map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 px-3 font-mono font-bold text-blue-600">{c.id}</td>
                  <td className="py-2.5 px-3 font-bold text-[var(--tx)]">{c.name}</td>
                  <td className="py-2.5 px-3">{c.pkg}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                        c.st === 'Active'
                          ? 'bg-emerald-500/15 text-emerald-600'
                          : 'bg-rose-500/15 text-rose-600'
                      }`}
                    >
                      {c.st}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-extrabold text-[var(--tx)]">
                    {tk(c.bal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        );
      }
      case 'due': {
        const expiredClients = clients.filter((c) => c.st === 'Expired');
        return (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                <th className="py-2.5 px-3">Bill ID</th>
                <th className="py-2.5 px-3">Subscriber</th>
                <th className="py-2.5 px-3">Phone</th>
                <th className="py-2.5 px-3">Expired Date</th>
                <th className="py-2.5 px-3">Subscribed Plan</th>
                <th className="py-2.5 px-3 text-right">Package Due Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)]">
              {expiredClients.map((c) => {
                const planPrice = db.PK.find((p) => p.name === c.pkg)?.price || 700;
                return (
                  <tr key={c.id}>
                    <td className="py-2.5 px-3 font-mono font-bold text-rose-600">{c.id}</td>
                    <td className="py-2.5 px-3 font-bold text-[var(--tx)]">{c.name}</td>
                    <td className="py-2.5 px-3">{c.mobile}</td>
                    <td className="py-2.5 px-3 text-rose-600 font-semibold">{c.exp}</td>
                    <td className="py-2.5 px-3">{c.pkg}</td>
                    <td className="py-2.5 px-3 text-right font-extrabold text-rose-600">
                      {tk(planPrice)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        );
      }
      case 'pop': {
        return (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                <th className="py-2.5 px-3">POP Name</th>
                <th className="py-2.5 px-3">Zone</th>
                <th className="py-2.5 px-3">Contact</th>
                <th className="py-2.5 px-3 text-right">POP Account Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)]">
              {db.PO.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 px-3 font-bold text-[var(--tx)]">{p.name}</td>
                  <td className="py-2.5 px-3">{p.zone}</td>
                  <td className="py-2.5 px-3">{p.mobile}</td>
                  <td className="py-2.5 px-3 text-right font-extrabold text-blue-600">
                    {tk(p.bal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        );
      }
      default: {
        // generic transactions view (ren, today, rec, mine)
        let txs = transactions;
        if (activeCategory === 'ren') txs = txs.filter((t) => t.type === 'Renewal');
        if (activeCategory === 'today') txs = txs.filter((t) => t.date === T0 && t.type !== 'Renewal');
        if (activeCategory === 'rec') txs = db.TX.filter((t) => t.type === 'Reseller Recharge');
        return (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3">Account / Subscriber</th>
                <th className="py-2.5 px-3">Owner</th>
                <th className="py-2.5 px-3">Amount</th>
                <th className="py-2.5 px-3">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)]">
              {txs.slice(0, 30).map((t) => (
                <tr key={t.id}>
                  <td className="py-2.5 px-3 text-[var(--tx)]">{t.date}</td>
                  <td className="py-2.5 px-3">
                    <span className="font-bold text-[10px] px-2 py-0.5 rounded-md bg-[var(--bt)]">
                      {t.type}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-bold text-[var(--tx)]">{t.who}</td>
                  <td className="py-2.5 px-3 uppercase text-[10px]">{t.rs}</td>
                  <td className="py-2.5 px-3 font-extrabold text-[var(--tx)]">{tk(t.amount)}</td>
                  <td className="py-2.5 px-3 text-[var(--mu)]">{t.note || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        );
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
        <h2 className="text-base font-bold text-[var(--tx)]">
          Financial Balances &amp; Revenue Overview
        </h2>
        <div className="text-xs text-[var(--mu)]">
          Real-time ledger of direct collections, wallet balances, and subscriber dues
        </div>
      </div>

      {/* Categories Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {categories.map((c) => (
          <div
            key={c.id}
            onClick={() => setActiveCategory(c.id)}
            className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${c.bg} ${
              activeCategory === c.id ? 'ring-2 ring-blue-500 shadow-md scale-[1.01]' : 'hover:shadow-xs'
            }`}
          >
            <div className="text-xl font-black">{tk(c.amount)}</div>
            <div className="text-xs font-semibold text-[var(--mu)] mt-0.5">{c.label}</div>
          </div>
        ))}
      </div>

      {/* Table view */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs overflow-x-auto">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-sm text-[var(--tx)] uppercase tracking-wide">
            {categories.find((c) => c.id === activeCategory)?.label || 'Transactions'} Details
          </h3>
        </div>
        {renderActiveTable()}
      </div>
    </div>
  );
};
