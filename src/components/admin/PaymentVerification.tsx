import React from 'react';
import { DatabaseState, ClientPayment, Transaction } from '../../types';
import { tk, generateId, T0, addDays } from '../../data/seed';
import { CheckCircle2, XCircle, Clock, ShieldCheck, User } from 'lucide-react';

interface PaymentVerificationProps {
  db: DatabaseState;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
}

export const PaymentVerification: React.FC<PaymentVerificationProps> = ({
  db,
  onUpdateDb,
  onShowToast,
}) => {
  const payments = db.PAY || [];
  const pendingPayments = payments.filter((p) => p.status === 'Pending');
  const pastPayments = payments.filter((p) => p.status !== 'Pending');

  const handleApprove = (payment: ClientPayment) => {
    onUpdateDb((prev) => {
      const client = prev.CL.find((c) => c.id === payment.cl);
      if (!client) return prev;

      const planPrice = prev.PK.find((p) => p.name === client.pkg)?.price || 700;

      // Update client
      const updatedClients = prev.CL.map((c) => {
        if (c.id === client.id) {
          const newBal = c.bal + payment.amount;
          let newExp = c.exp;
          let newSt = c.st;
          let newConn = c.conn;
          let finalBal = newBal;

          // Auto-renew if balance is sufficient
          if (finalBal >= planPrice) {
            finalBal -= planPrice;
            newExp = addDays(c.exp > T0 ? c.exp : T0, 30);
            newSt = 'Active';
            newConn = 'Online';
          }

          return {
            ...c,
            bal: finalBal,
            exp: newExp,
            st: newSt as 'Active' | 'Expired',
            conn: newConn as 'Online' | 'Offline',
          };
        }
        return c;
      });

      // Update payment record
      const updatedPayments = prev.PAY.map((p) =>
        p.id === payment.id ? { ...p, status: 'Paid' as const } : p
      );

      // Auto-claim corresponding statement if exists
      const updatedBk = prev.BK.map((b) =>
        b.trx === payment.trx ? { ...b, status: 'Claimed' as const } : b
      );

      // Create transactions
      const newTxList: Transaction[] = [
        {
          id: generateId('TX'),
          date: T0,
          type: 'Client Top-up',
          who: client.name,
          wid: client.id,
          rs: client.rs || 'admin',
          amount: payment.amount,
          note: `${payment.method} ${payment.trx} verified by Admin`,
        },
      ];

      if (client.bal + payment.amount >= planPrice) {
        newTxList.push({
          id: generateId('TX'),
          date: T0,
          type: 'Renewal',
          who: client.name,
          wid: client.id,
          rs: client.rs || 'admin',
          amount: planPrice,
          note: `30 days ${client.pkg} (Auto-activated)`,
        });
      }

      return {
        ...prev,
        CL: updatedClients,
        PAY: updatedPayments,
        BK: updatedBk,
        TX: [...newTxList, ...prev.TX],
      };
    });

    const targetClient = db.CL.find((c) => c.id === payment.cl);
    if (targetClient && db.set.mt.host && db.set.mt.pass) {
      fetch('/api/mikrotik/toggle-secret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user: targetClient.user,
          disabled: false,
          mtHost: db.set.mt.host,
          mtPort: Number(db.set.mt.port) || 8728,
          mtUser: db.set.mt.user,
          mtPass: db.set.mt.pass,
          mtProtocol: db.set.mt.protocol || 'api',
          mtUseSsl: Boolean(db.set.mt.useSsl),
          mtSafeShared: db.set.mt.safeSharedRouter !== false,
        }),
      }).catch(() => {});
    }

    onShowToast(`Payment approved! ${payment.cl} line activated.`);
  };

  const handleReject = (payment: ClientPayment) => {
    onUpdateDb((prev) => ({
      ...prev,
      PAY: prev.PAY.map((p) =>
        p.id === payment.id ? { ...p, status: 'Rejected' as const } : p
      ),
    }));
    onShowToast(`Payment ${payment.trx} marked as rejected.`);
  };

  return (
    <div className="space-y-4">
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
        <h2 className="text-base font-bold text-[var(--tx)]">
          Client Payment Verifications
        </h2>
        <div className="text-xs text-[var(--mu)]">
          Review incoming bKash Pay Bill &amp; Merchant transactions submitted by subscribers
        </div>
      </div>

      {/* Pending Queue */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
        <h3 className="font-bold text-sm text-[var(--tx)] mb-3 flex items-center gap-2">
          <Clock className="w-4 h-4 text-amber-500" />
          <span>Pending Verifications ({pendingPayments.length})</span>
        </h3>

        {pendingPayments.length === 0 ? (
          <div className="text-center py-8 text-xs text-[var(--mu)]">
            <CheckCircle2 className="w-7 h-7 mx-auto mb-2 text-emerald-500" />
            All caught up! No pending payments awaiting verification.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Bill ID</th>
                  <th className="py-2.5 px-3">Subscriber</th>
                  <th className="py-2.5 px-3">Method</th>
                  <th className="py-2.5 px-3">TrxID</th>
                  <th className="py-2.5 px-3">Sender No</th>
                  <th className="py-2.5 px-3">Amount</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ln)]">
                {pendingPayments.map((payment) => {
                  const client = db.CL.find((c) => c.id === payment.cl);
                  return (
                    <tr key={payment.id} className="hover:bg-[var(--bt)]/60">
                      <td className="py-3 px-3 font-semibold text-[var(--tx)]">{payment.date}</td>
                      <td className="py-3 px-3 font-mono font-bold text-blue-600">
                        {payment.cl}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-[var(--tx)]">{client?.name || '—'}</div>
                        <div className="text-[10px] text-[var(--mu)]">{client?.pkg}</div>
                      </td>
                      <td className="py-3 px-3 font-semibold">{payment.method}</td>
                      <td className="py-3 px-3 font-mono font-bold text-purple-600 dark:text-purple-400">
                        {payment.trx}
                      </td>
                      <td className="py-3 px-3 font-medium">{payment.sender}</td>
                      <td className="py-3 px-3 font-extrabold text-[var(--tx)] text-sm">
                        {tk(payment.amount)}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleApprove(payment)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => handleReject(payment)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 font-bold text-xs transition-colors cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Completed History */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
        <h3 className="font-bold text-sm text-[var(--tx)] mb-3">Verified / Past Submissions</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                <th className="py-2 px-3">Date</th>
                <th className="py-2 px-3">Bill ID</th>
                <th className="py-2 px-3">Method</th>
                <th className="py-2 px-3">TrxID</th>
                <th className="py-2 px-3">Sender No</th>
                <th className="py-2 px-3">Amount</th>
                <th className="py-2 px-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)]">
              {pastPayments.slice(0, 15).map((p) => (
                <tr key={p.id} className="hover:bg-[var(--bt)]/40">
                  <td className="py-2 px-3 text-[var(--tx)]">{p.date}</td>
                  <td className="py-2 px-3 font-mono font-bold text-blue-600">{p.cl}</td>
                  <td className="py-2 px-3">{p.method}</td>
                  <td className="py-2 px-3 font-mono">{p.trx}</td>
                  <td className="py-2 px-3">{p.sender}</td>
                  <td className="py-2 px-3 font-bold">{tk(p.amount)}</td>
                  <td className="py-2 px-3 text-right">
                    <span
                      className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                        p.status === 'Paid'
                          ? 'bg-emerald-500/15 text-emerald-600'
                          : 'bg-rose-500/15 text-rose-600'
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
