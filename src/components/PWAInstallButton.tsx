import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  Smartphone,
  Download,
  X,
  RefreshCw,
  ExternalLink,
  Shield,
  Copy,
  Check,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';

interface PWAInstallButtonProps {
  variant?: 'navbar' | 'sidebar' | 'banner' | 'card';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'navbar',
  className = '',
}) => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isInIframe,
    isSecureContext,
    updateAvailable,
    swRegistered,
    registrationError,
    isUpdating,
    appVersion,
    install,
    updateApp,
    repairPwa,
  } = usePWAInstall();

  const [showModal, setShowModal] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [diagResult, setDiagResult] = useState<{
    manifestOk: boolean;
    swCount: number;
    error?: string;
  } | null>(null);
  const [repairing, setRepairing] = useState(false);

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';

  const handleInstallClick = async () => {
    if (isInstalled) {
      if (updateAvailable) {
        await updateApp();
      } else {
        setShowModal(true);
      }
      return;
    }

    if (isInstallable && !isInIframe) {
      const success = await install();
      if (!success) {
        setShowModal(true);
      }
    } else {
      setShowModal(true);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleRepair = async () => {
    setRepairing(true);
    try {
      const res = await repairPwa();
      setDiagResult(res);
    } finally {
      setRepairing(false);
    }
  };

  // When already running inside installed standalone APK/PWA:
  // - Navbar: only show compact Update button if a new build is detected (keep header uncluttered)
  // - Card / Banner / Sidebar: show Installed + 1-tap "Update APK" so old installed APKs always update cleanly
  if (isInstalled) {
    if (variant === 'navbar' && !updateAvailable) {
      return null;
    }

    return (
      <>
        {variant === 'navbar' && updateAvailable && (
          <button
            type="button"
            onClick={updateApp}
            disabled={isUpdating}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black bg-amber-500 hover:bg-amber-600 text-white shadow-sm transition-all cursor-pointer ${className}`}
            title="New published version ready — Update installed app"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
            <span>{isUpdating ? 'Updating...' : 'Update APK'}</span>
          </button>
        )}

        {variant === 'sidebar' && (
          <button
            type="button"
            onClick={updateApp}
            disabled={isUpdating}
            className={`w-full text-left p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-between cursor-pointer hover:bg-emerald-500/15 transition-all ${className}`}
          >
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-emerald-600 text-white shadow-xs">
                <RefreshCw className={`w-4 h-4 ${isUpdating ? 'animate-spin' : ''}`} />
              </div>
              <div>
                <div className="text-xs font-black text-[var(--tx)]">
                  {updateAvailable ? 'নতুন আপডেট রেডি!' : 'APK / App Update'}
                </div>
                <div className="text-[10px] text-[var(--mu)]">
                  Build v{appVersion} · {isUpdating ? 'Updating cache...' : 'Tap to refresh latest'}
                </div>
              </div>
            </div>
            <RefreshCw className={`w-4 h-4 text-emerald-500 ${isUpdating ? 'animate-spin' : ''}`} />
          </button>
        )}

        {variant === 'banner' && (
          <div
            className={`p-4 rounded-3xl bg-gradient-to-r from-slate-900 to-emerald-950 text-white border border-emerald-500/30 flex flex-wrap items-center justify-between gap-3 shadow-md ${className}`}
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-emerald-600 text-white shadow-lg">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <div className="text-sm font-black flex items-center gap-2">
                  <span>AMENA ISP App Installed (v{appVersion})</span>
                  {updateAvailable && (
                    <span className="text-[10px] bg-amber-500 text-white font-bold px-2 py-0.5 rounded-full">
                      Update Ready
                    </span>
                  )}
                </div>
                <p className="text-xs text-emerald-200 mt-0.5">
                  পুরাতন APK থেকে নতুন ভার্সনে আপডেট করতে বা ক্যাশ রিফ্রেশ করতে বাটনে চাপুন।
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={updateApp}
              disabled={isUpdating}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-black text-xs shadow-md flex items-center gap-2 cursor-pointer transition-all ml-auto"
            >
              <RefreshCw className={`w-4 h-4 ${isUpdating ? 'animate-spin' : ''}`} />
              <span>{isUpdating ? 'আপডেট হচ্ছে...' : 'Update App Now'}</span>
            </button>
          </div>
        )}

        {variant === 'card' && (
          <div
            className={`p-3.5 rounded-2xl bg-[#0f1722] border border-[#243347] flex items-center justify-between gap-3 ${className}`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-white p-1 shadow-xs shrink-0 overflow-hidden">
                <img
                  src="/assets/aistudio/icon-512_fe851f50.png"
                  alt="AMENA HOLDINGS APK"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-white truncate">
                  AMENA ISP App Installed
                </div>
                <div className="text-[11px] text-[#8fa1b9] truncate">
                  Build v{appVersion} · পুরাতন APK আপডেট করুন
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={updateApp}
              disabled={isUpdating}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-md flex items-center gap-1.5 shrink-0 cursor-pointer transition-all"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
              <span>{isUpdating ? 'Updating' : 'Update APK'}</span>
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      {variant === 'navbar' && (
        <button
          type="button"
          onClick={handleInstallClick}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm transition-all cursor-pointer ${className}`}
          title="Install AMENA ISP App on your Phone / Desktop (APK / PWA)"
        >
          <Smartphone className="w-3.5 h-3.5 animate-bounce" />
          <span className="hidden sm:inline">অ্যাপ ইনস্টল</span>
          <span className="sm:hidden">Install</span>
        </button>
      )}

      {variant === 'sidebar' && (
        <div
          onClick={handleInstallClick}
          className={`p-3 rounded-2xl bg-gradient-to-r from-blue-600/15 via-teal-600/15 to-emerald-600/15 border border-blue-500/25 flex items-center justify-between cursor-pointer hover:bg-blue-600/20 transition-all ${className}`}
        >
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-600 text-white shadow-xs">
              <Smartphone className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-black text-[var(--tx)]">অ্যাপ ইনস্টল (APK / App)</div>
              <div className="text-[10px] text-[var(--mu)]">ফোনে ইন্সটল করে দ্রুত চালান</div>
            </div>
          </div>
          <Download className="w-4 h-4 text-blue-600" />
        </div>
      )}

      {variant === 'banner' && (
        <div
          className={`p-4 rounded-3xl bg-gradient-to-r from-slate-900 to-blue-950 text-white border border-blue-500/30 flex flex-wrap items-center justify-between gap-3 shadow-md ${className}`}
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-gradient-to-tr from-blue-600 to-cyan-400 text-white shadow-lg">
              <Smartphone className="w-6 h-6" />
            </div>
            <div>
              <div className="text-sm font-black flex items-center gap-2">
                <span>AMENA ISP মোবাইল অ্যাপ (Android / iOS / PC)</span>
                <span className="text-[10px] bg-emerald-500 text-white font-bold px-2 py-0.5 rounded-full">
                  v{appVersion}
                </span>
              </div>
              <p className="text-xs text-blue-200 mt-0.5">
                সরাসরি মোবাইলে ইনস্টল করুন, হোম স্ক্রিনে অ্যাপ আইকন থেকে ১-ট্যাপে বিলিং ও মাইক্রোটিক চালান।
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={updateApp}
              disabled={isUpdating}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all"
              title="Clear old APK cache & refresh latest published build"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
              <span>Update Cache</span>
            </button>
            <button
              type="button"
              onClick={handleInstallClick}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-black text-xs shadow-md flex items-center gap-2 cursor-pointer transition-all"
            >
              <Download className="w-4 h-4" />
              <span>ইনস্টল করুন (Install Now)</span>
            </button>
          </div>
        </div>
      )}

      {variant === 'card' && (
        <div
          className={`p-3.5 rounded-2xl bg-[#0f1722] border border-[#243347] flex items-center justify-between gap-3 ${className}`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-white p-1 shadow-xs shrink-0 overflow-hidden">
              <img
                src="/assets/aistudio/icon-512_fe851f50.png"
                alt="AMENA HOLDINGS APK"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-white truncate">
                AH · AMENA HOLDINGS App
              </div>
              <div className="text-[11px] text-[#8fa1b9] truncate">
                Build v{appVersion} · ফোনে অ্যাপ (APK) ইনস্টল/আপডেট
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleInstallClick}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-extrabold text-xs shadow-md flex items-center gap-1.5 shrink-0 cursor-pointer transition-all"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Install APK</span>
          </button>
        </div>
      )}

      {/* Installation & Published Troubleshooting Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/65 backdrop-blur-xs z-50 flex items-center justify-center p-3">
          <div className="bg-[var(--cd)] border border-[var(--ln)] rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-scale-up">
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-[var(--ln)] flex items-center justify-between bg-gradient-to-r from-blue-600/10 to-teal-600/10">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-600 text-white shadow-xs">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-[var(--tx)]">
                    মোবাইল অ্যাপ ইনস্টল ও আপডেট গাইড
                  </h3>
                  <p className="text-[11px] text-[var(--mu)]">
                    AMENA ISP App (WebAPK) · Build v{appVersion}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-full hover:bg-[var(--bt)] text-[var(--mu)] hover:text-[var(--tx)] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-5 space-y-3.5 text-xs text-[var(--tx)] max-h-[80vh] overflow-y-auto">
              {/* Embedded Iframe Blocker Warning */}
              {isInIframe && (
                <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/35 space-y-2.5">
                  <div className="flex items-start gap-2 text-amber-500 font-extrabold">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>প্রিভিউ ফ্রেমের ভেতর থেকে APK ইনস্টল ব্লক করা থাকে!</span>
                  </div>
                  <p className="text-[11px] text-[var(--tx)] leading-relaxed">
                    সরাসরি Chrome ব্রাউজারে ফুল-স্ক্রিন লিংক ওপেন করলে <strong>Install APK / App</strong> ১-ট্যাপেই কাজ করবে:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={currentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 no-underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open in Chrome</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="py-2 px-3 rounded-xl bg-[var(--cd)] border border-[var(--ln)] text-[var(--tx)] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedUrl ? 'Copied' : 'Copy Link'}</span>
                    </button>
                  </div>
                </div>
              )}

              {isInstallable && !isInIframe ? (
                <div className="text-center py-2 space-y-3">
                  <p className="text-sm font-semibold text-[var(--tx)]">
                    আপনার ব্রাউজার সরাসরি ১-ক্লিকে অ্যাপ ইনস্টলেশন সাপোর্ট করে!
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      await install();
                      setShowModal(false);
                    }}
                    className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-black text-sm shadow-md flex items-center justify-center gap-2 cursor-pointer hover:brightness-105"
                  >
                    <Download className="w-4 h-4" />
                    <span>এখনই ডিভাইসে ইনস্টল করুন</span>
                  </button>
                </div>
              ) : isIOS ? (
                <div className="space-y-2.5 bg-[var(--bt)] p-4 rounded-2xl">
                  <div className="font-extrabold text-sm text-blue-500">
                    iPhone / iPad এ যেভাবে ইনস্টল করবেন:
                  </div>
                  <ol className="list-decimal list-inside space-y-1.5 text-xs leading-relaxed text-[var(--tx)]">
                    <li>
                      Safari ব্রাউজারের নিচের <strong>Share</strong> আইকনে চাপুন।
                    </li>
                    <li>
                      <strong>Add to Home Screen</strong> সিলেক্ট করে <strong>Add</strong> চাপুন।
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-2.5 bg-[var(--bt)] p-4 rounded-2xl">
                  <div className="font-extrabold text-sm text-emerald-500">
                    {isAndroid ? 'Android Chrome APK ইনস্টল / আপডেট সমাধান:' : 'Chrome / Edge এ ইনস্টল ও আপডেট:'}
                  </div>
                  <ol className="list-decimal list-inside space-y-1.5 text-xs leading-relaxed text-[var(--tx)]">
                    <li>
                      সরাসরি <strong>Google Chrome</strong>-এ Published লিংক ওপেন করুন (Facebook/In-App ব্রাউজারে APK ইনস্টল হয় না)।
                    </li>
                    <li>
                      উপরে ডানদিকের <strong>Menu (⋮) → Install app / Add to Home screen</strong> চাপুন।
                    </li>
                    <li>
                      আগে থেকেই <strong>পুরাতন AMENA ISP APK</strong> ইনস্টল করা থাকলে এবং নতুন Published APK ইনস্টল ফেল করলে: আগে পুরাতন অ্যাপ আইকনটি ফোন থেকে <strong>Uninstall</strong> করে নিচের <strong>Refresh &amp; Repair</strong> চেপে পুনরায় ইনস্টল করুন।
                    </li>
                  </ol>
                </div>
              )}

              {/* Live PWA Diagnostics + Old APK Force Update */}
              <div className="p-3.5 rounded-2xl bg-[var(--bt)] border border-[var(--ln)] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-[11px] uppercase tracking-wider text-[var(--mu)]">
                    Published APK Readiness
                  </span>
                  <span className="text-[10px] font-mono text-[var(--mu)]">v{appVersion}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-bold">
                  <div className={`p-1.5 rounded-lg border ${isSecureContext ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500' : 'bg-rose-500/10 border-rose-500/30 text-rose-500'}`}>
                    HTTPS: {isSecureContext ? 'OK' : 'NO'}
                  </div>
                  <div className={`p-1.5 rounded-lg border ${swRegistered || (diagResult && diagResult.swCount > 0) ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500' : 'bg-amber-500/10 border-amber-500/30 text-amber-500'}`}>
                    SW: {swRegistered || (diagResult && diagResult.swCount > 0) ? 'Active' : 'Pending'}
                  </div>
                  <div className={`p-1.5 rounded-lg border ${diagResult?.manifestOk !== false ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500' : 'bg-rose-500/10 border-rose-500/30 text-rose-500'}`}>
                    Manifest: {diagResult ? (diagResult.manifestOk ? 'OK' : 'Fail') : 'Ready'}
                  </div>
                </div>
                {registrationError && (
                  <div className="text-[10px] text-rose-400 font-mono break-all">
                    SW Notice: {registrationError}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleRepair}
                    disabled={repairing}
                    className="py-2 px-3 rounded-xl bg-blue-600/15 border border-blue-500/30 text-blue-500 font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer hover:bg-blue-600/25"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>{repairing ? 'Checking...' : 'Verify Manifest & SW'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={updateApp}
                    disabled={isUpdating}
                    className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
                    <span>{isUpdating ? 'Updating...' : 'Update Old APK'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-[var(--ln)] bg-[var(--bt)] flex justify-between items-center gap-2">
              <button
                type="button"
                onClick={handleCopyUrl}
                className="px-3 py-2 rounded-xl bg-[var(--cd)] border border-[var(--ln)] text-xs font-semibold text-[var(--tx)] hover:bg-[var(--bt)] cursor-pointer flex items-center gap-1.5"
              >
                {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedUrl ? 'Link Copied' : 'Copy Install URL'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-xl bg-[var(--cd)] border border-[var(--ln)] text-xs font-semibold text-[var(--tx)] hover:bg-[var(--bt)] cursor-pointer"
              >
                বুঝেছি (Close)
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
