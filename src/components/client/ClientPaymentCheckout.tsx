import React, { useState, useEffect } from 'react';
import { Client, DatabaseState, ClientPayment } from '../../types';
import { tk, generateId, T0, addDays } from '../../data/seed';
import {
  CreditCard,
  Copy,
  Check,
  ArrowLeft,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  QrCode,
  Zap,
  Radio,
} from 'lucide-react';
import { BkashCheckoutModal } from './BkashCheckoutModal';

interface ClientPaymentCheckoutProps {
  client: Client;
  db: DatabaseState;
  onNavigate: (hash: string) => void;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
}

export const ClientPaymentCheckout: React.FC<ClientPaymentCheckoutProps> = ({
  client,
  db,
  onNavigate,
  onUpdateDb,
  onShowToast,
}) => {
  const pkgPrice = db.PK.find((p) => p.name === client.pkg)?.price || 700;
  const payConfig = db.set.pay;

  const [step, setStep] = useState<'select' | 'checkout'>('select');
  const [amount, setAmount] = useState<number>(pkgPrice);
  const [method, setMethod] = useState<string>('bKash Bill');
  const [senderNumber, setSenderNumber] = useState<string>(client.mobile || '');
  const [trxId, setTrxId] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [showBkashModal, setShowBkashModal] = useState<boolean>(false);

  const referenceCode = `ACC-PAY-${T0.slice(0, 4)}-${Math.floor(Date.now() % 1000000)}`;

  const methodsList = [
    {
      id: 'bKash Bill',
      title: 'bKash Pay Bill — ISP Biller',
      subtitle: 'bKash app → Pay Bill → AMENA HOLDINGS. Use your Bill ID.',
      badge: 'Recommended',
      color: 'bg-pink-500/10 text-pink-600 border-pink-500/20',
    },
    {
      id: 'bKash',
      title: `bKash Payment — Merchant ${payConfig.bkash}`,
      subtitle: 'bKash app → Make Payment to our official merchant account',
      badge: 'Direct Merchant',
      color: 'bg-rose-500/10 text-rose-600 border-rose-500/20',
    },
    ...(payConfig.nagad
      ? [
          {
            id: 'Nagad',
            title: `Nagad — ${payConfig.nagad}`,
            subtitle: 'Direct merchant payment via Nagad',
            badge: 'Nagad',
            color: 'bg-orange-500/10 text-orange-600 border-orange-500/20',
          },
        ]
      : []),
  ];

  const handleCopy = (text: string, key: string) => {
    try {
      navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onShowToast(`Copied ${text}`);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      onShowToast(text);
    }
  };

  const [submitting, setSubmitting] = useState<boolean>(false);

  // Live check if Customer already paid via bKash Reference Bill Code (caught by Merchant SIM SMS Bridge)
  useEffect(() => {
    let cancelled = false;
    const pollRefPayment = async () => {
      try {
        const res = await fetch(
          `/api/sms-webhook/client-status/${encodeURIComponent(client.id)}?user=${encodeURIComponent(
            client.user || ''
          )}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !Array.isArray(data.unconsumedEvents) || data.unconsumedEvents.length === 0) return;
        const ev = data.unconsumedEvents[0];
        if (!ev || !ev.trx) return;

        await fetch('/api/sms-webhook/ack', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ eventIds: [ev.id] }),
        }).catch(() => {});

        onUpdateDb((prev) => {
          if (prev.PAY.some((p) => p.trx === ev.trx && p.status === 'Paid')) return prev;
          const updatedClients = prev.CL.map((c) => {
            if (c.id !== client.id) return c;
            const planPrice = prev.PK.find((pk) => pk.name === c.pkg)?.price || 700;
            const tot = c.bal + Number(ev.amount);
            let finalBal = tot;
            let exp = c.exp;
            let st = c.st;
            let conn = c.conn;
            if (finalBal >= planPrice) {
              finalBal -= planPrice;
              exp = addDays(c.exp > T0 ? c.exp : T0, 30);
              st = 'Active';
              conn = 'Online';
            }
            return { ...c, bal: finalBal, exp, st: st as 'Active' | 'Expired', conn: conn as 'Online' | 'Offline' };
          });
          const paidRec: ClientPayment = {
            id: generateId('PAY'),
            date: ev.date || T0,
            cl: client.id,
            amount: Number(ev.amount),
            method: 'bKash SMS Auto-Bridge',
            trx: ev.trx,
            sender: ev.sender || client.mobile,
            ref: client.id,
            status: 'Paid',
          };
          return {
            ...prev,
            CL: updatedClients,
            PAY: [paidRec, ...prev.PAY],
            BK: [
              { id: generateId('BK'), date: ev.date || T0, trx: ev.trx, amount: Number(ev.amount), ref: client.id, status: 'Claimed' },
              ...(prev.BK || []),
            ],
            TX: [
              {
                id: generateId('TX'),
                date: ev.date || T0,
                type: 'Renewal',
                who: client.name,
                wid: client.id,
                rs: client.rs || 'admin',
                amount: Number(ev.amount),
                note: `bKash Ref ${client.id} Auto-Activated (${ev.trx})`,
              },
              ...prev.TX,
            ],
          };
        });
        onShowToast(`বিকাশ রেফারেন্স (${client.id}) পেমেন্ট ${ev.trx} নিশ্চিত হয়েছে! লাইন সক্রিয়।`);
        onNavigate('#billing');
      } catch {}
    };
    pollRefPayment();
    const timer = setInterval(pollRefPayment, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [client.id, client.user, client.mobile, client.name, client.rs, onUpdateDb, onShowToast, onNavigate]);

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTrx = trxId.trim().toUpperCase();
    const cleanSender = senderNumber.trim();

    if (!/^01\d{9}$/.test(cleanSender)) {
      onShowToast('Please enter a valid 11-digit mobile number (e.g. 017XXXXXXXX)');
      return;
    }

    if (!/^[A-Z0-9]{8,}$/.test(cleanTrx)) {
      onShowToast('Please enter a valid bKash/Nagad Transaction ID (min 8 characters)');
      return;
    }

    if (db.PAY.some((p) => p.trx === cleanTrx)) {
      onShowToast('This TrxID has already been submitted and processed.');
      return;
    }

    // Check bKash statement claim match
    const statementMatch = db.BK.find((b) => b.trx === cleanTrx);
    if (
      statementMatch &&
      (statementMatch.status === 'Claimed' ||
        (/^\d{6,8}$/.test(statementMatch.ref) && statementMatch.ref !== client.id))
    ) {
      onShowToast('This statement record is already claimed or attributed to another Bill ID.');
      return;
    }

    // Verify against real backend Merchant SMS Bridge events BEFORE activating
    setSubmitting(true);
    let realSmsVerified = false;
    try {
      const verifyRes = await fetch('/api/bkash/verify-trx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trxId: cleanTrx,
          billId: client.id,
          user: client.user,
          amount,
          mobile: cleanSender,
          mtHost: db.set.mt.host,
          mtPort: db.set.mt.port,
          mtUser: db.set.mt.user,
          mtPass: db.set.mt.pass,
          mtProtocol: db.set.mt.protocol,
          mtUseSsl: db.set.mt.useSsl,
          mtSafeShared: db.set.mt.safeSharedRouter !== false,
        }),
      });
      const verifyData = await verifyRes.json();
      if (verifyRes.ok && verifyData.verified) {
        realSmsVerified = true;
      }
    } catch {
      // Fallback to local statementMatch check only
    } finally {
      setSubmitting(false);
    }

    const newPayment: ClientPayment = {
      id: generateId('PAY'),
      date: T0,
      cl: client.id,
      amount,
      method,
      trx: cleanTrx,
      sender: cleanSender,
      ref: client.id,
      status: 'Pending',
    };

    const isVerifiedReal = Boolean(statementMatch || realSmsVerified);

    onUpdateDb((prev) => {
      const updatedClient = prev.CL.find((c) => c.id === client.id);
      if (!updatedClient) return prev;

      const updatedClients = [...prev.CL];
      const clientIndex = updatedClients.findIndex((c) => c.id === client.id);
      const targetClient = { ...updatedClients[clientIndex] };

      let updatedBk = [...prev.BK];
      if (statementMatch) {
        updatedBk = updatedBk.map((b) => (b.trx === cleanTrx ? { ...b, status: 'Claimed' } : b));
      } else if (realSmsVerified) {
        updatedBk = [
          { id: generateId('BK'), date: T0, trx: cleanTrx, amount, ref: client.id, status: 'Claimed' },
          ...updatedBk,
        ];
      }

      const updatedTx = [...prev.TX];

      if (isVerifiedReal) {
        newPayment.status = 'Paid';
        targetClient.bal += amount;

        updatedTx.unshift({
          id: generateId('TX'),
          date: T0,
          type: 'Client Top-up',
          who: targetClient.name,
          wid: targetClient.id,
          rs: targetClient.rs || 'admin',
          amount,
          note: `${method} Verified (${cleanTrx})`,
        });

        const planPrice = prev.PK.find((p) => p.name === targetClient.pkg)?.price || 700;
        if (targetClient.bal >= planPrice) {
          targetClient.bal -= planPrice;
          targetClient.exp = addDays(targetClient.exp > T0 ? targetClient.exp : T0, 30);
          targetClient.st = 'Active';
          targetClient.conn = 'Online';

          updatedTx.unshift({
            id: generateId('TX'),
            date: T0,
            type: 'Renewal',
            who: targetClient.name,
            wid: targetClient.id,
            rs: targetClient.rs || 'admin',
            amount: planPrice,
            note: `30 days ${targetClient.pkg}`,
          });
        }
      }

      updatedClients[clientIndex] = targetClient;

      return {
        ...prev,
        CL: updatedClients,
        PAY: [newPayment, ...prev.PAY],
        BK: updatedBk,
        TX: updatedTx,
      };
    });

    onShowToast(
      isVerifiedReal
        ? `Real Payment Verified (${cleanTrx})! Line active until ${addDays(T0, 30)}.`
        : 'TrxID submitted as Pending! Line auto-activates as soon as Merchant SMS arrives or Admin confirms.'
    );

    onNavigate('#billing');
  };

  if (step === 'select') {
    return (
      <div className="max-w-xl mx-auto space-y-4">
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-[var(--tx)]">Create Payment / Recharge</h2>
            <button
              onClick={() => onNavigate('#billing')}
              className="text-xs font-semibold text-[var(--mu)] hover:text-[var(--tx)] flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>
          </div>

          <div className="mb-4">
            <label className="block text-xs font-bold text-[var(--mu)] uppercase tracking-wider mb-1.5">
              Recharge Amount (BDT) *
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-3 text-sm font-bold text-[var(--mu)]">৳</span>
              <input
                type="number"
                min="50"
                step="50"
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full pl-8 pr-4 py-2.5 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-bold text-base outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <div className="flex gap-2 mt-2">
              {[pkgPrice, 1000, 1500, 2000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setAmount(amt)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                    amount === amt
                      ? 'bg-orange-500 text-white border-orange-500'
                      : 'border-[var(--ln)] text-[var(--tx)] hover:bg-[var(--bt)]'
                  }`}
                >
                  ৳{amt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--mu)] uppercase tracking-wider mb-2">
              Select Payment Method
            </label>
            <div className="space-y-2">
              {methodsList.map((m) => (
                <div
                  key={m.id}
                  onClick={() => setMethod(m.id)}
                  className={`p-3.5 rounded-xl border-2 transition-all cursor-pointer flex items-center justify-between ${
                    method === m.id
                      ? 'border-blue-600 bg-blue-50/20 dark:bg-blue-900/10'
                      : 'border-[var(--ln)] hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-[var(--tx)]">{m.title}</span>
                      <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full border ${m.color}`}>
                        {m.badge}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--mu)] mt-0.5">{m.subtitle}</div>
                  </div>
                  <div
                    className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                      method === m.id ? 'border-blue-600 bg-blue-600' : 'border-slate-300'
                    }`}
                  >
                    {method === m.id && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 mt-5">
            {/* Primary Instant bKash Gateway Button */}
            <button
              onClick={() => setShowBkashModal(true)}
              disabled={!(amount >= 50)}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#D12053] to-[#e91e63] hover:from-[#b01742] hover:to-[#c2185b] text-white font-black text-sm tracking-wide shadow-lg shadow-pink-600/25 transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Zap className="w-4 h-4 fill-white" />
              <span>বিকাশ পে বিল দিয়ে অটো রিচার্জ (OTP & PIN) — {tk(amount)}</span>
            </button>

            <button
              onClick={() => setStep('checkout')}
              disabled={!(amount >= 50)}
              className="w-full py-2.5 rounded-xl border border-[var(--ln)] hover:bg-[var(--bt)] text-[var(--tx)] font-bold text-xs tracking-wide transition-all cursor-pointer disabled:opacity-50"
            >
              ম্যানুয়াল TrxID সাবমিট করুন (Manual Verification) ▷
            </button>
          </div>
        </div>

        {/* Instant bKash Checkout Modal */}
        <BkashCheckoutModal
          isOpen={showBkashModal}
          onClose={() => setShowBkashModal(false)}
          client={client}
          db={db}
          amount={amount}
          onUpdateDb={onUpdateDb}
          onShowToast={onShowToast}
        />
      </div>
    );
  }

  // Checkout step with instructions and Trx submission
  const isBiller = method === 'bKash Bill';
  const merchantNum = method === 'Nagad' ? payConfig.nagad : payConfig.bkash;
  const billerName = payConfig.biller || payConfig.merchant || 'AMENA HOLDINGS';

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-[var(--ln)]">
          <div>
            <h2 className="text-base font-bold text-[var(--tx)]">Complete Payment</h2>
            <div className="text-xs text-[var(--mu)]">Amena Holdings Secure Payment Gateway</div>
          </div>
          <button
            onClick={() => setStep('select')}
            className="text-xs font-semibold text-[var(--mu)] hover:text-[var(--tx)] flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </button>
        </div>

        {/* Bill Summary Table */}
        <div className="rounded-xl bg-[var(--bt)] p-3.5 border border-[var(--ln)] space-y-2 text-xs mb-4">
          <div className="flex justify-between items-center">
            <span className="text-[var(--mu)]">Total Payable:</span>
            <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
              {tk(amount)}
            </span>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-[var(--mu)]">Bill ID / Account No:</span>
            <div className="flex items-center gap-1.5 font-bold text-[var(--tx)]">
              <span>{client.id}</span>
              <button
                type="button"
                onClick={() => handleCopy(client.id, 'billId')}
                className="p-1 rounded-md bg-[var(--cd)] border border-[var(--ln)] hover:bg-[var(--bt)] text-[var(--mu)] transition-colors cursor-pointer"
                title="Copy Bill ID"
              >
                {copiedKey === 'billId' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-[var(--mu)]">Payment Method:</span>
            <span className="font-semibold text-[var(--tx)]">{method}</span>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-[var(--mu)]">
              {isBiller ? 'Biller Name:' : 'Official Merchant Number:'}
            </span>
            <div className="flex items-center gap-1.5 font-bold text-[var(--tx)]">
              <span>{isBiller ? billerName : merchantNum}</span>
              {!isBiller && (
                <button
                  type="button"
                  onClick={() => handleCopy(merchantNum, 'merchant')}
                  className="p-1 rounded-md bg-[var(--cd)] border border-[var(--ln)] hover:bg-[var(--bt)] text-[var(--mu)] transition-colors cursor-pointer"
                  title="Copy Merchant Number"
                >
                  {copiedKey === 'merchant' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Step-by-step instructions in Bengali & English */}
        <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs text-[var(--tx)] space-y-1.5 mb-5">
          <div className="font-bold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>পেমেন্ট নির্দেশিকা (How to pay):</span>
          </div>
          {isBiller ? (
            <ol className="list-decimal list-inside space-y-1 text-slate-700 dark:text-slate-300 leading-relaxed text-[11px]">
              <li>bKash অ্যাপে <b>Pay Bill</b> অপশন বেছে নিন।</li>
              <li>সার্চ বক্সে <b>{billerName}</b> (ISP / Internet Bill) সিলেক্ট করুন।</li>
              <li>Bill / Account Number-এ আপনার Bill ID <b>{client.id}</b> লিখুন।</li>
              <li>পেমেন্ট পরিমাণ <b>{amount} টাকা</b> দিন এবং পিন দিয়ে কনফার্ম করুন।</li>
              <li>পেমেন্ট সফল হলে প্রাপ্ত <b>TrxID</b> এবং আপনার <b>বিকাশ নম্বর</b> নিচের ফর্মে সাবমিট করুন।</li>
            </ol>
          ) : (
            <ol className="list-decimal list-inside space-y-1 text-slate-700 dark:text-slate-300 leading-relaxed text-[11px]">
              <li>bKash অ্যাপের <b>Payment</b> অপশনে গিয়ে মার্চেন্ট নম্বর <b>{merchantNum}</b> দিন।</li>
              <li>টাকার পরিমাণ <b>{amount}</b> এবং Reference-এ আপনার Bill ID <b>{client.id}</b> দিন।</li>
              <li>পেমেন্ট কনফার্ম করার পর ফিরতি এসএমএসে পাওয়া <b>TrxID</b> কপি করুন।</li>
              <li>নিচের ফর্মে প্রাপ্ত <b>TrxID</b> ও আপনার <b>বিকাশ নম্বর</b> দিয়ে সাবমিট করুন।</li>
            </ol>
          )}
        </div>

        {/* Form Submission */}
        <form onSubmit={handleSubmitPayment} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
              Your {isBiller ? 'bKash' : method} Number *
            </label>
            <input
              type="tel"
              value={senderNumber}
              onChange={(e) => setSenderNumber(e.target.value)}
              placeholder="01XXXXXXXXX"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-sm font-semibold outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
              Transaction ID (TrxID) *
            </label>
            <input
              type="text"
              value={trxId}
              onChange={(e) => setTrxId(e.target.value.toUpperCase())}
              placeholder="e.g. DJ1A2B3C4D"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-sm font-mono font-bold tracking-wider uppercase outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold text-sm tracking-wide shadow-md shadow-emerald-600/25 transition-all cursor-pointer mt-2 disabled:opacity-50"
          >
            {submitting ? 'Verifying Real Transaction...' : 'Submit & Verify Payment ▷'}
          </button>
        </form>

        <div className="pt-3 border-t border-[var(--ln)] mt-3">
          <button
            type="button"
            onClick={() => setShowBkashModal(true)}
            className="w-full py-3 rounded-xl bg-[#D12053] hover:bg-[#b01742] text-white font-black text-xs flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-pink-600/25 transition-all"
          >
            <Zap className="w-3.5 h-3.5 fill-white" />
            <span>বিকাশ পে বিল গেটওয়ে (OTP / Reference Bridge) দিয়ে রিচার্জ করুন ▷</span>
          </button>
        </div>

        <p className="text-[10px] text-[var(--mu)] text-center mt-3 leading-normal flex items-center justify-center gap-1.5">
          <Radio className="w-3 h-3 text-emerald-500 animate-pulse" />
          <span>
            Each TrxID is validated against real Merchant SMS Bridge / PGW records before activation (Zero fake approval).
          </span>
        </p>

        {/* Modal mount */}
        <BkashCheckoutModal
          isOpen={showBkashModal}
          onClose={() => setShowBkashModal(false)}
          client={client}
          db={db}
          amount={amount}
          onUpdateDb={onUpdateDb}
          onShowToast={onShowToast}
        />
      </div>
    </div>
  );
};
