import React, { useState } from 'react';
import { Client, DatabaseState } from '../../types';
import { tk } from '../../data/seed';
import { BkashCheckoutModal } from './BkashCheckoutModal';
import { Receipt, CreditCard, Printer, AlertCircle, Zap } from 'lucide-react';

interface ClientBillingProps {
  client: Client;
  db: DatabaseState;
  onNavigate: (hash: string) => void;
  onPrintInvoice: (invoice: {
    invoiceNo: string;
    date: string;
    client: Client;
    pkg: string;
    amount: number;
    status: string;
  }) => void;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
}

export const ClientBilling: React.FC<ClientBillingProps> = ({
  client,
  db,
  onNavigate,
  onPrintInvoice,
  onUpdateDb,
  onShowToast,
}) => {
  const [activeTab, setActiveTab] = useState<'history' | 'invoices'>('history');
  const [showBkashModal, setShowBkashModal] = useState(false);

  const pkgPrice = db.PK.find((p) => p.name === client.pkg)?.price || 700;
  const isLowBalance = client.bal < pkgPrice;

  // Pending user payments awaiting admin verification
  const pendingPayments = (db.PAY || []).filter((p) => p.cl === client.id);

  // Completed renewal transactions
  const renewals = (db.TX || []).filter((t) => t.wid === client.id && t.type === 'Renewal');

  // Completed wallet topups
  const topups = (db.TX || []).filter((t) => t.wid === client.id && t.type === 'Client Top-up');

  return (
    <div className="space-y-4">
      {/* Balance Card */}
      <div className="p-6 rounded-2xl bg-gradient-to-br from-[#2587bd] to-[#1d6fa5] text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-semibold text-blue-100 uppercase tracking-wider block mb-1">
              AVAILABLE WALLET BALANCE
            </span>
            <div className="text-3xl font-black tracking-tight">{tk(client.bal)}</div>
            <div className="text-xs text-blue-100 mt-1">
              Package Rate: <b>{tk(pkgPrice)}</b> / month · Next expiry: <b>{client.exp}</b>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowBkashModal(true)}
              className="px-5 py-2.5 rounded-xl bg-[#D12053] hover:bg-[#b01742] text-white font-extrabold text-xs tracking-wide shadow-md transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Zap className="w-4 h-4 fill-white" />
              <span>Pay Bill via bKash (Real Gateway / Ref)</span>
            </button>
            <button
              onClick={() => onNavigate('#pay')}
              className="px-4 py-2.5 rounded-xl bg-white text-blue-800 font-extrabold text-xs tracking-wide hover:bg-blue-50 shadow-md transition-all cursor-pointer flex items-center gap-1.5"
            >
              <CreditCard className="w-4 h-4 text-orange-600" />
              <span>Manual TrxID / Top-up</span>
            </button>
          </div>
        </div>

        {isLowBalance && (
          <div className="mt-4 pt-3 border-t border-white/20 text-xs text-amber-200 flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              Low wallet balance. Please add at least {tk(pkgPrice - client.bal)} to ensure uninterrupted connection upon expiry.
            </span>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-[var(--ln)] pb-2">
        <button
          onClick={() => setActiveTab('history')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'history'
              ? 'bg-[var(--bt)] text-[var(--tx)] border border-[var(--ln)]'
              : 'text-[var(--mu)] hover:text-[var(--tx)]'
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          <span>Payment & Billing History</span>
        </button>

        <button
          onClick={() => setActiveTab('invoices')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'invoices'
              ? 'bg-[var(--bt)] text-[var(--tx)] border border-[var(--ln)]'
              : 'text-[var(--mu)] hover:text-[var(--tx)]'
          }`}
        >
          <Printer className="w-3.5 h-3.5" />
          <span>View Official Invoices</span>
        </button>
      </div>

      {/* Content Area */}
      {activeTab === 'history' ? (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
          <h3 className="font-bold text-sm text-[var(--tx)] mb-3">Recent Transactions & Submissions</h3>

          {/* Pending payments alert if any */}
          {pendingPayments.length > 0 && (
            <div className="mb-4 divide-y divide-amber-200/40 rounded-xl bg-amber-500/10 border border-amber-500/20 p-3">
              <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 block mb-1">
                Recent Payment Submissions:
              </span>
              {pendingPayments.map((p) => (
                <div key={p.id} className="py-2 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-[var(--tx)]">
                      {p.method} · TrxID: {p.trx}
                    </div>
                    <div className="text-[10px] text-[var(--mu)]">
                      Submitted on {p.date} · Sender: {p.sender}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-[var(--tx)]">{tk(p.amount)}</div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-block mt-0.5 ${
                        p.status === 'Paid'
                          ? 'bg-emerald-500/15 text-emerald-600'
                          : p.status === 'Rejected'
                          ? 'bg-rose-500/15 text-rose-600'
                          : 'bg-amber-500/15 text-amber-600'
                      }`}
                    >
                      {p.status === 'Paid' ? 'Verified & Activated' : p.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Topups and renewals table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                  <th className="py-2 px-3">Date</th>
                  <th className="py-2 px-3">Type</th>
                  <th className="py-2 px-3">Note / Details</th>
                  <th className="py-2 px-3">Amount</th>
                  <th className="py-2 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ln)]">
                {renewals.concat(topups).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-[var(--mu)]">
                      No payment history recorded yet.
                    </td>
                  </tr>
                ) : (
                  renewals
                    .concat(topups)
                    .sort((a, b) => (a.date < b.date ? 1 : -1))
                    .map((item) => (
                      <tr key={item.id} className="hover:bg-[var(--bt)]/50 transition-colors">
                        <td className="py-2.5 px-3 font-semibold text-[var(--tx)]">{item.date}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                              item.type === 'Renewal'
                                ? 'bg-purple-500/10 text-purple-600'
                                : 'bg-emerald-500/10 text-emerald-600'
                            }`}
                          >
                            {item.type}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-[var(--mu)]">
                          {item.note || (item.type === 'Renewal' ? `${client.pkg} (30 days)` : 'Wallet Top-up')}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-[var(--tx)]">{tk(item.amount)}</td>
                        <td className="py-2.5 px-3 text-right">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600">
                            Completed
                          </span>
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
          <h3 className="font-bold text-sm text-[var(--tx)] mb-3">Official Service Invoices</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                  <th className="py-2 px-3">Invoice No</th>
                  <th className="py-2 px-3">Issue Date</th>
                  <th className="py-2 px-3">Description</th>
                  <th className="py-2 px-3">Amount</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ln)]">
                {renewals.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-[var(--mu)]">
                      No invoices generated yet.
                    </td>
                  </tr>
                ) : (
                  renewals.map((r, i) => {
                    const invNo = `${db.set.pay.prefix || 'AMN'}-${r.date.replace(/-/g, '')}-${r.id.slice(-4).toUpperCase()}`;
                    return (
                      <tr key={r.id} className="hover:bg-[var(--bt)]/50 transition-colors">
                        <td className="py-2.5 px-3 font-bold text-blue-600 dark:text-blue-400">
                          {invNo}
                        </td>
                        <td className="py-2.5 px-3 text-[var(--tx)]">{r.date}</td>
                        <td className="py-2.5 px-3 text-[var(--tx)] font-medium">
                          Broadband Internet · {client.pkg}
                        </td>
                        <td className="py-2.5 px-3 font-extrabold text-[var(--tx)]">
                          {tk(r.amount)}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600">
                            Paid
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            onClick={() =>
                              onPrintInvoice({
                                invoiceNo: invNo,
                                date: r.date,
                                client,
                                pkg: client.pkg,
                                amount: r.amount,
                                status: 'PAID',
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-[var(--bt)] hover:bg-[var(--bt)]/80 text-[var(--tx)] font-bold text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Printer className="w-3 h-3 text-slate-500" />
                            <span>Print / PDF</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Direct bKash Pay Bill OTP + PIN Checkout Modal */}
      <BkashCheckoutModal
        isOpen={showBkashModal}
        onClose={() => setShowBkashModal(false)}
        client={client}
        db={db}
        amount={pkgPrice}
        onUpdateDb={onUpdateDb}
        onShowToast={onShowToast}
      />
    </div>
  );
};
