import React, { useState, useEffect, useCallback } from 'react';
import { Client, DatabaseState, ClientPayment, Transaction, BkashStatement } from '../../types';
import { generateId, T0, addDays } from '../../data/seed';
import {
  X,
  ShieldCheck,
  CheckCircle2,
  Copy,
  Check,
  Printer,
  Smartphone,
  Zap,
  Clock,
  Radio,
  ExternalLink,
} from 'lucide-react';

interface BkashCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  client: Client;
  db: DatabaseState;
  amount: number;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
}

interface PaymentCapabilities {
  pgwConfigured: boolean;
  pgwSandbox: boolean;
  smsOtpConfigured: boolean;
  smsProvider: string;
  smsBridgeActive: boolean;
  merchantNumber: string;
  billerName: string;
}

export const BkashCheckoutModal: React.FC<BkashCheckoutModalProps> = ({
  isOpen,
  onClose,
  client,
  db,
  amount,
  onUpdateDb,
  onShowToast,
}) => {
  const [stage, setStage] = useState<'mobile' | 'otp' | 'trx_verify' | 'pending' | 'success'>('mobile');
  const [mobile, setMobile] = useState(client.mobile || '');
  const [agreed, setAgreed] = useState(true);
  const [paymentId, setPaymentId] = useState('');
  const [otp, setOtp] = useState('');
  const [trxInput, setTrxInput] = useState('');
  const [timer, setTimer] = useState(120);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [caps, setCaps] = useState<PaymentCapabilities | null>(null);
  const [successData, setSuccessData] = useState<{
    trxId: string;
    date: string;
    time: string;
    amount: number;
    routerUnblocked?: boolean;
  } | null>(null);
  const [pendingTrx, setPendingTrx] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setStage('mobile');
    setError('');
    setOtp('');
    setTrxInput('');
    setPaymentId('');
    fetch('/api/payment/capabilities')
      .then((r) => r.json())
      .then((data) => {
        if (data?.ok) setCaps(data);
      })
      .catch(() => {});
  }, [isOpen]);

  useEffect(() => {
    let interval: any;
    if (stage === 'otp' && timer > 0) {
      interval = setInterval(() => setTimer((t) => t - 1), 1000);
    }
    return () => clearInterval(interval);
  }, [stage, timer]);

  const applyVerifiedPaymentToDb = useCallback(
    (trxId: string, paidAmount: number, paidMethod: string, senderNo: string, routerUnblocked?: boolean) => {
      const nowIso = new Date().toISOString();
      onUpdateDb((prev) => {
        if (prev.PAY.some((p) => p.trx === trxId && p.status === 'Paid')) {
          return prev;
        }
        const existingPending = prev.PAY.find((p) => p.trx === trxId);
        const updatedClients = prev.CL.map((c) => {
          if (c.id !== client.id) return c;
          const planPrice = prev.PK.find((pk) => pk.name === c.pkg)?.price || 700;
          const newBal = c.bal + paidAmount;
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
          return {
            ...c,
            bal: finalBal,
            exp: newExp,
            st: newSt as 'Active' | 'Expired',
            conn: newConn as 'Online' | 'Offline',
          };
        });

        const nextPay: ClientPayment[] = existingPending
          ? prev.PAY.map((p) => (p.trx === trxId ? { ...p, status: 'Paid' as const } : p))
          : [
              {
                id: generateId('PAY'),
                date: T0,
                cl: client.id,
                amount: paidAmount,
                method: paidMethod,
                trx: trxId,
                sender: senderNo || client.mobile,
                ref: client.id,
                status: 'Paid',
              },
              ...prev.PAY,
            ];

        const nextBk: BkashStatement[] = prev.BK.some((b) => b.trx === trxId)
          ? prev.BK.map((b) => (b.trx === trxId ? { ...b, status: 'Claimed' as const } : b))
          : [
              {
                id: generateId('BK'),
                date: T0,
                trx: trxId,
                amount: paidAmount,
                ref: client.id,
                status: 'Claimed',
              },
              ...(prev.BK || []),
            ];

        const newTx: Transaction = {
          id: generateId('TX'),
          date: T0,
          type: 'Renewal',
          who: client.name,
          wid: client.id,
          rs: client.rs || 'admin',
          amount: paidAmount,
          note: `${paidMethod} (${trxId}) - Ref ${client.id}`,
        };

        return {
          ...prev,
          CL: updatedClients,
          PAY: nextPay,
          BK: nextBk,
          TX: [newTx, ...prev.TX],
        };
      });

      setSuccessData({
        trxId,
        date: nowIso.slice(0, 10),
        time: nowIso.slice(11, 19),
        amount: paidAmount,
        routerUnblocked,
      });
      setStage('success');
      onShowToast(`পেমেন্ট নিশ্চিত! TrxID: ${trxId} — লাইন অটো অ্যাক্টিভেট হয়েছে।`);
    },
    [client.id, client.mobile, client.name, client.rs, onUpdateDb, onShowToast]
  );

  // Live listener for Merchant SMS Webhook payment matching Reference Bill ID or pending TrxID
  useEffect(() => {
    if (!isOpen || (stage !== 'trx_verify' && stage !== 'pending')) return;
    let cancelled = false;

    const checkLiveSmsStatus = async () => {
      try {
        const qs = new URLSearchParams({ user: client.user || '' });
        if (pendingTrx) qs.set('trx', pendingTrx);
        const res = await fetch(`/api/sms-webhook/client-status/${encodeURIComponent(client.id)}?${qs.toString()}`);
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !Array.isArray(data.events)) return;

        const match = data.events.find(
          (ev: any) =>
            (!ev.consumed || (pendingTrx && ev.trx === pendingTrx)) &&
            Number(ev.amount) > 0
        );
        if (match) {
          await fetch('/api/sms-webhook/ack', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ eventIds: [match.id] }),
          }).catch(() => {});

          applyVerifiedPaymentToDb(
            match.trx,
            Number(match.amount),
            'bKash SMS Auto-Bridge',
            match.sender || mobile,
            match.routerActivated
          );
        }
      } catch {
        // Ignore transient network polling errors
      }
    };

    checkLiveSmsStatus();
    const t = setInterval(checkLiveSmsStatus, 4000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [isOpen, stage, client.id, client.user, pendingTrx, mobile, applyVerifiedPaymentToDb]);

  if (!isOpen) return null;

  const merchantNumber = caps?.merchantNumber || db.set.pay.bkash;
  const billerName = caps?.billerName || db.set.pay.biller || db.set.companyName || 'AMENA HOLDINGS (ISP)';

  // 1. Initiate Real Payment (Official bKash PGW OR Real SMS OTP OR Real Merchant Reference Bridge)
  const handleProceedMobile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanMobile = mobile.replace(/\D/g, '');
    if (!/^01\d{9}$/.test(cleanMobile)) {
      setError('সঠিক ১১ ডিজিটের বিকাশ নম্বর দিন (যেমন: 017XXXXXXXX)');
      return;
    }
    if (!agreed) {
      setError('শর্তাবলীতে সম্মতি প্রদান করুন');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/bkash/create-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          billId: client.id,
          user: client.user,
          amount,
          mobile: cleanMobile,
          clientName: client.name,
          callbackOrigin: window.location.origin,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to initiate payment');

      if (data.mode === 'pgw' && data.bkashURL) {
        // Redirect directly to Official bKash Checkout (bKash sends real OTP & handles PIN)
        window.location.href = data.bkashURL;
        return;
      }

      if (data.mode === 'sms-otp') {
        setPaymentId(data.paymentId);
        setStage('otp');
        setTimer(120);
        onShowToast(data.message || `${cleanMobile} নম্বরে আসল OTP পাঠানো হয়েছে।`);
        return;
      }

      // Honest Merchant SIM SMS Reference Flow (when PGW/SMS API not configured)
      setStage('trx_verify');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // 2. Verify Genuine SMS OTP
  const handleProceedOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (otp.trim().length < 6) {
      setError('ফোনে আসা ৬ ডিজিটের আসল OTP কোডটি লিখুন');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/bkash/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentId, otp: otp.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Invalid OTP');

      setStage('trx_verify');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // 3. Verify Real bKash Transaction ID (against live Merchant SMS Webhook Bridge — Zero Fake Paid!)
  const handleVerifyTrx = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanTrx = trxInput.trim().toUpperCase();
    if (!/^[A-Z0-9]{6,20}$/.test(cleanTrx)) {
      setError('সঠিক বিকাশ Transaction ID (TrxID) দিন (যেমন: DJ8K2M9P1Q)');
      return;
    }

    if (db.PAY.some((p) => p.trx === cleanTrx && p.status === 'Paid')) {
      setError('এই TrxID ইতিমধ্যে ব্যবহার করা হয়েছে।');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/bkash/verify-trx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentId: paymentId || undefined,
          trxId: cleanTrx,
          billId: client.id,
          user: client.user,
          amount,
          mobile: mobile.replace(/\D/g, ''),
          mtHost: db.set.mt.host,
          mtPort: db.set.mt.port,
          mtUser: db.set.mt.user,
          mtPass: db.set.mt.pass,
          mtProtocol: db.set.mt.protocol,
          mtUseSsl: db.set.mt.useSsl,
          mtSafeShared: db.set.mt.safeSharedRouter !== false,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Transaction verification failed');

      if (data.verified) {
        applyVerifiedPaymentToDb(
          data.trxId,
          Number(data.amount || amount),
          'bKash Verified Gateway',
          mobile,
          data.routerUnblocked
        );
      } else {
        // Record honestly as Pending — NEVER fake Paid!
        onUpdateDb((prev) => {
          if (prev.PAY.some((p) => p.trx === cleanTrx)) return prev;
          const pendingPay: ClientPayment = {
            id: generateId('PAY'),
            date: T0,
            cl: client.id,
            amount,
            method: 'bKash Reference Payment',
            trx: cleanTrx,
            sender: mobile.replace(/\D/g, '') || client.mobile,
            ref: client.id,
            status: 'Pending',
          };
          return {
            ...prev,
            PAY: [pendingPay, ...prev.PAY],
          };
        });
        setPendingTrx(cleanTrx);
        setStage('pending');
        onShowToast('TrxID জমা হয়েছে। মার্চেন্ট SMS ম্যাচ হওয়া মাত্রই লাইন অটো চালু হবে।');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (val: string, key: string) => {
    navigator.clipboard.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/75 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-md bg-white text-slate-800 rounded-3xl shadow-2xl overflow-hidden border border-pink-200 max-h-[92vh] overflow-y-auto">
        {/* Official bKash Branding Header */}
        <div className="bg-[#D12053] text-white p-5 relative select-none">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-full bg-white/20 hover:bg-white/30 text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center justify-between pr-8 mb-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-white p-1 flex items-center justify-center shadow-xs">
                <svg viewBox="0 0 100 100" className="w-full h-full fill-[#D12053]">
                  <polygon points="5,50 50,5 95,50 50,95" />
                  <polygon points="25,50 50,25 75,50 50,75" fill="#ffffff" />
                </svg>
              </div>
              <span className="font-extrabold text-lg tracking-wider">bKash</span>
            </div>
            <span className="text-[11px] bg-white/20 px-2.5 py-0.5 rounded-full font-semibold">
              {caps?.pgwConfigured
                ? 'Official Tokenized PGW'
                : caps?.smsOtpConfigured
                ? 'Real SMS OTP + Bridge'
                : 'Live SMS Bridge'}
            </span>
          </div>

          <div className="bg-white/10 rounded-2xl p-3 border border-white/15 space-y-1 text-xs">
            <div className="flex justify-between items-center opacity-90">
              <span>মার্চেন্ট (Merchant):</span>
              <span className="font-bold">{billerName}</span>
            </div>
            <div className="flex justify-between items-center opacity-90">
              <span>বিল আইডি / Reference Code:</span>
              <span className="font-mono font-bold">{client.id}</span>
            </div>
            <div className="flex justify-between items-center text-sm font-black pt-1 border-t border-white/20">
              <span>প্রদেয় টাকা (Amount):</span>
              <span className="text-base text-yellow-300">৳ {amount}</span>
            </div>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6">
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {error}
            </div>
          )}

          {stage === 'mobile' && (
            <form onSubmit={handleProceedMobile} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  আপনার বিকাশ একাউন্ট নম্বর দিন
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-3 text-xs font-bold text-slate-400">
                    +88
                  </span>
                  <input
                    type="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full pl-12 pr-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-bold text-sm tracking-wide outline-none focus:ring-2 focus:ring-[#D12053] focus:bg-white"
                    autoFocus
                    required
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                  {caps?.pgwConfigured
                    ? 'আপনাকে অফিসিয়াল bKash পেমেন্ট পেইজে নেওয়া হবে যেখানে আপনার নম্বরে আসল OTP যাবে এবং পিন দিয়ে পেমেন্ট সম্পন্ন হবে।'
                    : caps?.smsOtpConfigured
                    ? 'আপনার মোবাইলে আসল ৬ ডিজিটের SMS ভেরিফিকেশন কোড (OTP) পাঠানো হবে।'
                    : 'bKash মার্চেন্ট নম্বরে আপনার Bill Code রেফারেন্স দিয়ে পেমেন্ট করলে সিস্টেম লাইভ SMS ব্রিজের মাধ্যমে অটো লাইন চালু করবে।'}
                </p>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="bkashTerms"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="w-4 h-4 rounded text-[#D12053] focus:ring-[#D12053] cursor-pointer"
                />
                <label htmlFor="bkashTerms" className="text-xs text-slate-600 cursor-pointer select-none">
                  আমি বিকাশ পেমেন্টের সকল <strong>শর্তাবলী</strong> মেনে নিচ্ছি
                </label>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  বাতিল করুন
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-3 rounded-xl bg-[#D12053] hover:bg-[#b01742] text-white font-extrabold text-xs shadow-md shadow-pink-600/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {loading
                    ? 'প্রসেসিং...'
                    : caps?.pgwConfigured
                    ? 'bKash এ এগিয়ে যান ▷'
                    : caps?.smsOtpConfigured
                    ? 'আসল OTP পাঠান ▷'
                    : 'পেমেন্ট রেফারেন্স দেখুন ▷'}
                </button>
              </div>
            </form>
          )}

          {stage === 'otp' && (
            <form onSubmit={handleProceedOtp} className="space-y-4">
              <div className="text-center space-y-1">
                <div className="w-10 h-10 rounded-full bg-pink-100 text-[#D12053] flex items-center justify-center mx-auto mb-2">
                  <Smartphone className="w-5 h-5" />
                </div>
                <h4 className="font-bold text-sm text-slate-900">ভেরিফিকেশন কোড (OTP) দিন</h4>
                <p className="text-xs text-slate-500">
                  <strong className="text-slate-800">{mobile}</strong> নম্বরে SMS-এ পাঠানো আসল ৬ ডিজিটের OTP লিখুন
                </p>
              </div>

              <div>
                <input
                  type="text"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="• • • • • •"
                  className="w-full text-center tracking-widest text-xl font-bold py-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 outline-none focus:ring-2 focus:ring-[#D12053] focus:bg-white font-mono"
                  autoFocus
                  required
                />
              </div>

              <div className="flex justify-between items-center text-xs text-slate-500 px-1">
                <span>
                  সময় বাকি: <strong>{Math.floor(timer / 60)}:{String(timer % 60).padStart(2, '0')}</strong>
                </span>
                <button
                  type="button"
                  disabled={timer > 0 || loading}
                  onClick={handleProceedMobile as any}
                  className="font-bold text-[#D12053] hover:underline disabled:opacity-40 cursor-pointer"
                >
                  কোড পুনরায় পাঠান
                </button>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStage('mobile')}
                  className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  পিছনে যান
                </button>
                <button
                  type="submit"
                  disabled={loading || otp.length < 6}
                  className="flex-1 py-3 rounded-xl bg-[#D12053] hover:bg-[#b01742] text-white font-extrabold text-xs shadow-md shadow-pink-600/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'যাচাই হচ্ছে...' : 'OTP যাচাই করুন ▷'}
                </button>
              </div>
            </form>
          )}

          {stage === 'trx_verify' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-pink-50 border border-pink-200 space-y-2 text-xs">
                <div className="flex items-center justify-between font-bold text-[#D12053]">
                  <span className="flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 animate-pulse" />
                    <span>লাইভ মার্চেন্ট পেমেন্ট &amp; রেফারেন্স অটো-অ্যাক্টিভেশন</span>
                  </span>
                </div>

                <div className="flex justify-between items-center pt-1">
                  <span className="text-slate-600">মার্চেন্ট বিকাশ নম্বর:</span>
                  <div className="flex items-center gap-1.5 font-mono font-extrabold text-slate-900">
                    <span>{merchantNumber}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(merchantNumber, 'merchant')}
                      className="p-1 rounded bg-white border border-pink-200 cursor-pointer"
                    >
                      {copiedKey === 'merchant' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    </button>
                  </div>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-600">Reference / Bill Code:</span>
                  <div className="flex items-center gap-1.5 font-mono font-extrabold text-pink-700">
                    <span>{client.id}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(client.id, 'ref')}
                      className="p-1 rounded bg-white border border-pink-200 cursor-pointer"
                    >
                      {copiedKey === 'ref' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    </button>
                  </div>
                </div>

                <ol className="list-decimal list-inside text-[11px] text-slate-700 space-y-0.5 pt-1 border-t border-pink-200/70">
                  <li>বিকাশ অ্যাপ থেকে <b>Make Payment</b> অথবা <b>Pay Bill ({billerName})</b> নির্বাচন করুন।</li>
                  <li>নম্বর: <b>{merchantNumber}</b>, টাকা: <b>৳{amount}</b> দিন।</li>
                  <li>Reference-এ অবশ্যই আপনার Bill Code <b>{client.id}</b> দিন ও পিন দিয়ে সম্পন্ন করুন।</li>
                  <li>টাকা পাঠানো হলে আপনার লাইন <b>স্বয়ংক্রিয়ভাবে</b> চালু হবে (অথবা নিচে TrxID দিয়ে যাচাই করুন)।</li>
                </ol>
              </div>

              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-600 animate-pulse shrink-0" />
                <span>অটো-লিসেনার চালু আছে — Reference {client.id} সহ বিকাশ SMS আসলেই লাইন চালু হবে!</span>
              </div>

              <form onSubmit={handleVerifyTrx} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    পেমেন্টের পর প্রাপ্ত আসল TrxID লিখুন
                  </label>
                  <input
                    type="text"
                    value={trxInput}
                    onChange={(e) => setTrxInput(e.target.value.toUpperCase())}
                    placeholder="যেমন: DJ8K2M9P1Q"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-mono font-bold text-sm uppercase tracking-wider outline-none focus:ring-2 focus:ring-[#D12053] focus:bg-white"
                    required
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStage('mobile')}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-100 cursor-pointer"
                  >
                    পিছনে যান
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 py-2.5 rounded-xl bg-[#D12053] hover:bg-[#b01742] text-white font-extrabold text-xs shadow-md shadow-pink-600/30 cursor-pointer disabled:opacity-50"
                  >
                    {loading ? 'যাচাই হচ্ছে...' : 'TrxID যাচাই করুন ▷'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {stage === 'pending' && (
            <div className="space-y-4 text-center py-2">
              <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
                <Clock className="w-8 h-8 animate-pulse" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900">পেমেন্ট যাচাইয়ের অপেক্ষায় (Pending)</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  TrxID <strong className="font-mono text-pink-600">{pendingTrx}</strong> জমা হয়েছে। মার্চেন্ট সিমে বিকাশ কনফার্মেশন SMS পৌঁছালে অথবা এডমিন অনুমোদন করলে সাথে সাথেই লাইন সক্রিয় হবে।
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800 flex items-center justify-center gap-1.5">
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                <span>অটো-চেক চলছে... অপেক্ষা করুন অথবা উইন্ডো বন্ধ করুন।</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 rounded-xl bg-slate-900 text-white font-bold text-xs cursor-pointer"
              >
                ঠিক আছে (Close)
              </button>
            </div>
          )}

          {stage === 'success' && successData && (
            <div className="space-y-4 text-center py-2 animate-scale-up">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-sm">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div>
                <h3 className="text-lg font-black text-slate-900">পেমেন্ট সফল হয়েছে!</h3>
                <p className="text-xs text-slate-500 mt-0.5">Real Payment Verified &amp; Line Activated</p>
              </div>

              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-left space-y-2 text-xs">
                <div className="flex justify-between items-center">
                  <span className="text-slate-600">Transaction ID:</span>
                  <div className="flex items-center gap-1 font-mono font-bold text-emerald-800">
                    <span>{successData.trxId}</span>
                    <button
                      onClick={() => handleCopy(successData.trxId, 'trx')}
                      className="p-1 rounded hover:bg-emerald-100 cursor-pointer"
                      title="Copy TrxID"
                    >
                      {copiedKey === 'trx' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 text-slate-500" />}
                    </button>
                  </div>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-600">গ্রাহক বিল আইডি:</span>
                  <span className="font-mono font-bold text-slate-900">{client.id}</span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-600">পরিশোধিত টাকা:</span>
                  <span className="font-bold text-slate-900">৳ {successData.amount}</span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-600">তারিখ ও সময়:</span>
                  <span className="font-mono text-slate-700">{successData.date} {successData.time}</span>
                </div>

                <div className="pt-2 border-t border-emerald-200 flex items-center gap-2 text-emerald-700 font-bold text-[11px]">
                  <Zap className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>ইন্টারনেট লাইন সাথে সাথে ৩০ দিনের জন্য নবায়ন হয়েছে!</span>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  onClick={handlePrint}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-slate-100 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>রসিদ প্রিন্ট করুন</span>
                </button>

                <button
                  onClick={onClose}
                  className="flex-1 py-2.5 rounded-xl bg-[#D12053] text-white font-black text-xs hover:bg-[#b01742] cursor-pointer shadow-md shadow-pink-600/30"
                >
                  ঠিক আছে (Done)
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
