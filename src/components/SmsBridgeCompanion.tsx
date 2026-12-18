import React, { useState, useEffect, useRef, useCallback } from 'react';
import { DatabaseState, SmsWebhookEvent } from '../types';
import { DEFAULT_BRAND_LOGO, tk } from '../data/seed';
import { PWAInstallButton } from './PWAInstallButton';
import {
  Smartphone,
  Copy,
  Check,
  Share2,
  Zap,
  Send,
  Wifi,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ClipboardPaste,
  ExternalLink,
  Radio,
  ArrowLeft,
} from 'lucide-react';

interface SmsBridgeCompanionProps {
  db?: DatabaseState;
  gatewayKeyProp?: string;
  onShowToast?: (msg: string) => void;
  embedded?: boolean;
  onExitStandalone?: () => void;
}

function previewParseSms(text: string) {
  const clean = text.trim();
  if (!clean) return null;
  const amtMatch = clean.match(/(?:tk|bdt|amount|৳)\s*[:.]?\s*([\d,]+(?:\.\d{1,2})?)/i);
  const trxMatch =
    clean.match(/(?:TrxID|TxnId|TRX|TxID)\s*[:#-]?\s*([A-Z0-9]{6,16})/i) ||
    clean.match(/\b([A-Z0-9]{9,12})\b/);
  const senderMatch =
    clean.match(/(?:from|sender|ac|number)\s*[:#-]?\s*(?:\+?88)?(01\d{9})/i) ||
    clean.match(/(?:\+?88)?(01[3-9]\d{8})/);
  const refMatch =
    clean.match(/(?:Ref(?:erence)?|Bill\s*ID|Account(?:\s*No)?|ID)\s*[:#-]?\s*([A-Za-z0-9_-]{3,24})/i) ||
    clean.match(/\b(\d{6,8})\b/);
  return {
    amount: amtMatch ? Number(amtMatch[1].replace(/,/g, '')) : 0,
    trx: trxMatch ? trxMatch[1].toUpperCase() : '',
    sender: senderMatch ? senderMatch[1] : '',
    ref: refMatch ? refMatch[1] : '',
  };
}

export const SmsBridgeCompanion: React.FC<SmsBridgeCompanionProps> = ({
  db,
  gatewayKeyProp,
  onShowToast,
  embedded = false,
  onExitStandalone,
}) => {
  const urlParams = new URLSearchParams(window.location.search);
  const initialToken =
    urlParams.get('token') ||
    urlParams.get('key') ||
    gatewayKeyProp ||
    db?.set?.pay?.smsGatewayKey ||
    'amena-sms-2026';

  const [token, setToken] = useState<string>(initialToken);
  const [smsText, setSmsText] = useState<string>('');
  const [manualTrx, setManualTrx] = useState<string>('');
  const [manualAmount, setManualAmount] = useState<string>('');
  const [manualRef, setManualRef] = useState<string>('');
  const [manualSender, setManualSender] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [clipboardWatch, setClipboardWatch] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [serverStatus, setServerStatus] = useState<{
    clientCount: number;
    hasRouterConfig: boolean;
    unconsumedCount: number;
  }>({ clientCount: 0, hasRouterConfig: false, unconsumedCount: 0 });
  const [events, setEvents] = useState<SmsWebhookEvent[]>([]);
  const processedClipboardTrxRef = useRef<Set<string>>(new Set());

  const origin = window.location.origin;
  const companionUrl = `${origin}/?sms-bridge=1&token=${encodeURIComponent(token)}`;
  const webhookEndpoint = `${origin}/api/sms-webhook?key=${encodeURIComponent(token)}`;
  const webhookJsonTemplate = JSON.stringify({
    smsText: '{sms_body}',
    sender: '{from}',
    key: token,
  });

  const notify = (msg: string, ok = true) => {
    setStatusMsg({ ok, text: msg });
    if (onShowToast) onShowToast(msg);
  };

  const fetchBridgeState = useCallback(async () => {
    try {
      const [cfgRes, evRes] = await Promise.all([
        fetch('/api/sms-webhook/config'),
        fetch('/api/sms-webhook/events'),
      ]);
      if (cfgRes.ok) {
        const cfg = await cfgRes.json();
        setServerStatus({
          clientCount: Number(cfg.clientCount || 0),
          hasRouterConfig: Boolean(cfg.hasRouterConfig),
          unconsumedCount: Number(cfg.unconsumedCount || 0),
        });
      }
      if (evRes.ok) {
        const ev = await evRes.json();
        if (Array.isArray(ev.events)) {
          setEvents(ev.events);
        }
      }
    } catch {
      // Ignore transient network polling errors
    }
  }, []);

  useEffect(() => {
    fetchBridgeState();
    const t = setInterval(fetchBridgeState, 5000);
    return () => clearInterval(t);
  }, [fetchBridgeState]);

  const submitToWebhook = useCallback(
    async (payload: Record<string, any>) => {
      setSubmitting(true);
      try {
        const res = await fetch('/api/sms-webhook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, key: token }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'Failed to process SMS');
        }
        notify(data.message || 'SMS captured and queued!', true);
        await fetchBridgeState();
        return true;
      } catch (err: any) {
        notify(err.message || 'Error sending SMS to portal backend', false);
        return false;
      } finally {
        setSubmitting(false);
      }
    },
    [token, fetchBridgeState]
  );

  // Auto-watch clipboard when toggle is enabled (for mobile SMS phone kept open online)
  useEffect(() => {
    if (!clipboardWatch) return;
    const scanClipboard = async () => {
      try {
        if (!navigator.clipboard || !navigator.clipboard.readText) return;
        const clip = await navigator.clipboard.readText();
        if (!clip) return;
        const parsed = previewParseSms(clip);
        if (
          parsed &&
          parsed.trx &&
          parsed.amount > 0 &&
          !processedClipboardTrxRef.current.has(parsed.trx)
        ) {
          processedClipboardTrxRef.current.add(parsed.trx);
          await submitToWebhook({ smsText: clip });
        }
      } catch {
        // Browser clipboard permissions may require focus
      }
    };
    scanClipboard();
    const timer = setInterval(scanClipboard, 4000);
    window.addEventListener('focus', scanClipboard);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', scanClipboard);
    };
  }, [clipboardWatch, submitToWebhook]);

  // Native Android APK / WebView JS Bridge & URL ?sms= parameter auto-capture
  useEffect(() => {
    const win = window as any;
    win.receiveBkashSms = (incomingText: string, sender?: string) => {
      if (!incomingText) return;
      submitToWebhook({ smsText: incomingText, sender: sender || '' });
    };

    const params = new URLSearchParams(window.location.search);
    const urlSms = params.get('sms') || params.get('smsText');
    const urlSender = params.get('sender') || '';
    if (urlSms) {
      submitToWebhook({ smsText: urlSms, sender: urlSender });
    }
    return () => {
      delete win.receiveBkashSms;
    };
  }, [submitToWebhook]);

  const handleCopy = (val: string, label: string) => {
    navigator.clipboard.writeText(val);
    setCopiedKey(label);
    if (onShowToast) onShowToast(`${label} copied`);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleShareWhatsApp = () => {
    const msg = `AMENA HOLDINGS ISP - bKash Merchant SMS Auto-Bridge Link:\n${companionUrl}\n\nএই লিংকটি যেই ফোনে বিকাশ মার্চেন্ট সিম আছে সেই ফোনে ওপেন করে ইনস্টল করুন।`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const handleSmsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smsText.trim()) return;
    const ok = await submitToWebhook({ smsText: smsText.trim() });
    if (ok) setSmsText('');
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTrx.trim() || Number(manualAmount) <= 0) return;
    const ok = await submitToWebhook({
      trx: manualTrx.trim().toUpperCase(),
      amount: Number(manualAmount),
      ref: manualRef.trim(),
      sender: manualSender.trim(),
      provider: 'bKash',
    });
    if (ok) {
      setManualTrx('');
      setManualAmount('');
      setManualRef('');
      setManualSender('');
    }
  };

  const parsedPreview = previewParseSms(smsText);

  const wrapperClass = embedded
    ? 'space-y-4'
    : 'min-h-screen bg-[#0c1528] text-[#e6edf6] p-3 sm:p-6 flex flex-col items-center';

  const containerClass = embedded ? 'space-y-4' : 'w-full max-w-2xl space-y-4';

  return (
    <div className={wrapperClass}>
      <div className={containerClass}>
        {/* Header Card */}
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {!embedded && (
                <div className="w-12 h-12 rounded-xl bg-white p-1.5 flex items-center justify-center shadow-sm shrink-0">
                  <img
                    src={db?.set?.logo || DEFAULT_BRAND_LOGO}
                    alt="AMENA HOLDINGS"
                    className="w-full h-full object-contain"
                  />
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm sm:text-base font-extrabold text-[var(--tx)] flex items-center gap-1.5">
                    <Radio className="w-4 h-4 text-pink-500 animate-pulse" />
                    <span>bKash Merchant SMS Auto-Recharge Bridge</span>
                  </h2>
                </div>
                <p className="text-[11px] text-[var(--mu)] mt-0.5">
                  No official bKash API needed — catches merchant SMS from external mobile and activates MikroTik even when Portal is closed/offline.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {!embedded && onExitStandalone && (
                <button
                  onClick={onExitStandalone}
                  className="px-3 py-1.5 rounded-xl bg-[#172130] border border-[#243347] text-xs font-bold text-[#e6edf6] flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Portal Login</span>
                </button>
              )}
              {!embedded && <PWAInstallButton variant="navbar" />}
            </div>
          </div>

          {/* Live Bridge Status Strip */}
          <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-[var(--ln)] text-center text-[11px]">
            <div className="p-2 rounded-xl bg-[var(--bt)] border border-[var(--ln)]">
              <div className="text-[var(--mu)] font-semibold">Synced Subscribers</div>
              <div className="text-sm font-extrabold text-[var(--tx)] tabular-nums">
                {serverStatus.clientCount}
              </div>
            </div>
            <div className="p-2 rounded-xl bg-[var(--bt)] border border-[var(--ln)]">
              <div className="text-[var(--mu)] font-semibold">MikroTik Auto-Unblock</div>
              <div
                className={`text-xs font-extrabold mt-0.5 flex items-center justify-center gap-1 ${
                  serverStatus.hasRouterConfig ? 'text-emerald-500' : 'text-amber-500'
                }`}
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>{serverStatus.hasRouterConfig ? 'Router Ready' : 'Configure MT'}</span>
              </div>
            </div>
            <div className="p-2 rounded-xl bg-[var(--bt)] border border-[var(--ln)]">
              <div className="text-[var(--mu)] font-semibold">Offline Queue</div>
              <div className="text-sm font-extrabold text-pink-500 tabular-nums">
                {serverStatus.unconsumedCount} Pending
              </div>
            </div>
          </div>

          {/* Share Link & Token Config */}
          <div className="mt-4 p-3 rounded-xl bg-pink-500/10 border border-pink-500/20 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-pink-600 dark:text-pink-400 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4" />
                <span>মার্চেন্ট সিম মোবাইলের জন্য শেয়ারযোগ্য অ্যাপ লিংক (Share &amp; Install):</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCopy(companionUrl, 'Companion App Link')}
                  className="px-2.5 py-1 rounded-lg bg-pink-600 hover:bg-pink-700 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  {copiedKey === 'Companion App Link' ? (
                    <Check className="w-3 h-3" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>Copy Link</span>
                </button>
                <button
                  type="button"
                  onClick={handleShareWhatsApp}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <Share2 className="w-3 h-3" />
                  <span>WhatsApp</span>
                </button>
                {embedded && (
                  <a
                    href={companionUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-[var(--cd)] border border-[var(--ln)] text-[var(--tx)] font-bold text-[11px] flex items-center gap-1 no-underline"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open</span>
                  </a>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                readOnly
                value={companionUrl}
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--cd)] border border-[var(--ln)] text-[11px] font-mono text-[var(--tx)] outline-none"
              />
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-[var(--mu)] uppercase">Key:</span>
                <input
                  type="text"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="w-36 px-2 py-1.5 rounded-lg bg-[var(--cd)] border border-[var(--ln)] text-[11px] font-mono font-bold text-[var(--tx)] outline-none"
                  placeholder="amena-sms-2026"
                />
              </div>
            </div>
          </div>
        </div>

        {!embedded && <PWAInstallButton variant="banner" />}

        {statusMsg && (
          <div
            className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
              statusMsg.ok
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-500'
            }`}
          >
            {statusMsg.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{statusMsg.text}</span>
          </div>
        )}

        {/* SMS Catcher & Auto-Watcher */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <form
            onSubmit={handleSmsSubmit}
            className="p-4 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-[var(--tx)] flex items-center gap-1.5">
                <ClipboardPaste className="w-4 h-4 text-pink-500" />
                <span>bKash SMS Catch &amp; Activate</span>
              </h3>
              <label className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--tx)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={clipboardWatch}
                  onChange={(e) => setClipboardWatch(e.target.checked)}
                  className="rounded accent-pink-600 cursor-pointer"
                />
                <span>Auto-Watch Clipboard</span>
              </label>
            </div>

            <textarea
              rows={4}
              value={smsText}
              onChange={(e) => setSmsText(e.target.value)}
              placeholder="Paste received bKash Merchant / Pay Bill SMS here, e.g.: You have received Tk 600.00 from 017XXXXXXXX. Ref 1156597. TrxID DJ8K2M9P1Q"
              className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs font-mono outline-none focus:ring-2 focus:ring-pink-500 resize-none"
            />

            {parsedPreview && (parsedPreview.trx || parsedPreview.amount > 0) && (
              <div className="p-2 rounded-xl bg-[var(--bt)] border border-[var(--ln)] text-[11px] grid grid-cols-2 gap-1.5">
                <div>
                  <span className="text-[var(--mu)]">TrxID:</span>{' '}
                  <b className="font-mono text-pink-500">{parsedPreview.trx || '—'}</b>
                </div>
                <div>
                  <span className="text-[var(--mu)]">Amount:</span>{' '}
                  <b className="text-emerald-500">{tk(parsedPreview.amount)}</b>
                </div>
                <div>
                  <span className="text-[var(--mu)]">Ref / Bill ID:</span>{' '}
                  <b className="font-mono">{parsedPreview.ref || '—'}</b>
                </div>
                <div>
                  <span className="text-[var(--mu)]">Sender:</span>{' '}
                  <b className="font-mono">{parsedPreview.sender || '—'}</b>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !smsText.trim()}
              className="w-full py-2.5 rounded-xl bg-[#D12053] hover:bg-[#b01742] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Zap className="w-3.5 h-3.5 fill-white" />
              <span>{submitting ? 'Activating...' : 'Catch SMS & Activate Line'}</span>
            </button>
          </form>

          {/* Manual Quick Entry + Background Android Forwarder Webhook */}
          <div className="space-y-4">
            <form
              onSubmit={handleManualSubmit}
              className="p-4 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs space-y-2.5"
            >
              <h3 className="text-xs font-extrabold text-[var(--tx)] flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5 text-emerald-500" />
                <span>Quick Recharge by Reference Bill ID</span>
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <input
                  type="text"
                  value={manualRef}
                  onChange={(e) => setManualRef(e.target.value)}
                  placeholder="Ref / Bill ID *"
                  className="px-2.5 py-2 rounded-lg border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono outline-none"
                  required
                />
                <input
                  type="number"
                  value={manualAmount}
                  onChange={(e) => setManualAmount(e.target.value)}
                  placeholder="Amount (Tk) *"
                  className="px-2.5 py-2 rounded-lg border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-bold outline-none"
                  required
                />
                <input
                  type="text"
                  value={manualTrx}
                  onChange={(e) => setManualTrx(e.target.value.toUpperCase())}
                  placeholder="TrxID *"
                  className="px-2.5 py-2 rounded-lg border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono uppercase outline-none"
                  required
                />
                <input
                  type="tel"
                  value={manualSender}
                  onChange={(e) => setManualSender(e.target.value)}
                  placeholder="Sender Mobile"
                  className="px-2.5 py-2 rounded-lg border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                Activate Client Line Immediately
              </button>
            </form>

            {/* Android SMS Forwarder / MacroDroid Auto HTTP Webhook */}
            <div className="p-3.5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] space-y-2 text-[11px]">
              <div className="font-extrabold text-[var(--tx)]">
                Android Auto Background SMS Forwarder (অটোমেটিক ক্যাচ সেটআপ)
              </div>
              <p className="text-[var(--mu)] leading-relaxed">
                মার্চেন্ট সিমের ফোনে <b>SMS Forwarder / MacroDroid</b> ইনস্টল করে নিচের HTTP POST URL সেট করলে ব্রাউজার বন্ধ থাকলেও টাকা রিসিভ হওয়া মাত্রই লাইন অটো চালু হবে:
              </p>
              <div className="flex items-center gap-1.5">
                <code className="flex-1 px-2 py-1 rounded bg-[var(--bg)] border border-[var(--ln)] font-mono text-[10px] truncate">
                  {webhookEndpoint}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy(webhookEndpoint, 'Webhook URL')}
                  className="px-2 py-1 rounded bg-[var(--bt)] border border-[var(--ln)] text-[10px] font-bold cursor-pointer"
                >
                  {copiedKey === 'Webhook URL' ? 'Copied' : 'Copy URL'}
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <code className="flex-1 px-2 py-1 rounded bg-[var(--bg)] border border-[var(--ln)] font-mono text-[10px] truncate">
                  {webhookJsonTemplate}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy(webhookJsonTemplate, 'JSON Body')}
                  className="px-2 py-1 rounded bg-[var(--bt)] border border-[var(--ln)] text-[10px] font-bold cursor-pointer"
                >
                  {copiedKey === 'JSON Body' ? 'Copied' : 'Copy JSON'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Live Captured Events Feed */}
        <div className="p-4 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-extrabold text-[var(--tx)]">
              Live SMS Webhook Feed ({events.length})
            </h3>
            <button
              type="button"
              onClick={fetchBridgeState}
              className="p-1.5 rounded-lg bg-[var(--bt)] border border-[var(--ln)] text-[var(--tx)] cursor-pointer"
              title="Refresh Feed"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
          {events.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--mu)]">
              No SMS events received yet. Share the Companion Link to your merchant SIM phone or send a test SMS above.
            </div>
          ) : (
            <div className="divide-y divide-[var(--ln)] max-h-64 overflow-y-auto text-xs">
              {events.map((ev) => (
                <div key={ev.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-pink-500">{ev.trx}</span>
                      <span className="font-extrabold text-[var(--tx)]">{tk(ev.amount)}</span>
                      {ev.ref && (
                        <span className="text-[11px] text-[var(--mu)] font-mono">
                          Ref: {ev.ref}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--mu)]">
                      {ev.matchedClientName
                        ? `${ev.matchedClientName} (${ev.matchedClientId})`
                        : 'Unmatched subscriber'}{' '}
                      &middot; {ev.receivedAt.slice(0, 16).replace('T', ' ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {ev.routerActivated && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500">
                        Router Unblocked
                      </span>
                    )}
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        ev.consumed
                          ? 'bg-sky-500/15 text-sky-500'
                          : ev.status === 'matched'
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'bg-amber-500/15 text-amber-500'
                      }`}
                    >
                      {ev.consumed ? 'Portal Synced' : ev.status === 'matched' ? 'Queued' : 'Unmatched'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
