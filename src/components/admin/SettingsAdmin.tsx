import React, { useState } from 'react';
import { DatabaseState, AppSettings } from '../../types';
import { LM } from '../../data/seed';
import { Settings, CreditCard, Phone, Mail, MessageCircle, Save, Image, Upload, RotateCcw, Building, ShieldCheck, KeyRound } from 'lucide-react';

interface SettingsAdminProps {
  db: DatabaseState;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
}

export const SettingsAdmin: React.FC<SettingsAdminProps> = ({
  db,
  onUpdateDb,
  onShowToast,
}) => {
  const [pay, setPay] = useState(db.set.pay);
  const [companyLogo, setCompanyLogo] = useState<string>(db.set.logo || LM);
  const [companyName, setCompanyName] = useState<string>(db.set.companyName || 'AMENA HOLDINGS (ISP)');
  const [logoInputUrl, setLogoInputUrl] = useState<string>('');

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      onShowToast('Please select a valid image file (PNG, JPG, SVG, WebP)');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      onShowToast('Image size exceeds 2MB limit. Please choose a smaller logo file.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      if (result) {
        setCompanyLogo(result);
        onShowToast('Company logo updated! Click Save Settings to apply.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleApplyLogoUrl = () => {
    if (!logoInputUrl.trim()) return;
    setCompanyLogo(logoInputUrl.trim());
    setLogoInputUrl('');
    onShowToast('Logo URL applied! Click Save Settings to persist.');
  };

  const handleResetLogo = () => {
    setCompanyLogo(LM);
    setCompanyName('AMENA HOLDINGS (ISP)');
    onShowToast('Reset to default AMENA ISP branding.');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateDb((prev) => ({
      ...prev,
      set: {
        ...prev.set,
        logo: companyLogo,
        companyName,
        pay,
      },
    }));
    onShowToast('Company branding and payment settings saved successfully!');
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
        <h2 className="text-base font-bold text-[var(--tx)]">
          Company Branding &amp; Payment Gateway Configuration
        </h2>
        <div className="text-xs text-[var(--mu)]">
          Customize company logo, ISP branding name, bKash Pay Bill merchant accounts, and customer support contact details
        </div>
      </div>

      <form onSubmit={handleSubmit} className="p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs space-y-6 text-xs">
        {/* Company Branding & Logo Section */}
        <div>
          <h3 className="font-bold text-sm text-[var(--tx)] mb-3 flex items-center gap-2">
            <Building className="w-4 h-4 text-blue-600" />
            <span>কোম্পানি ব্র্যান্ডিং ও লোগো (Company Branding &amp; Logo)</span>
          </h3>

          <div className="p-4 rounded-2xl bg-[var(--bt)] border border-[var(--ln)] space-y-4">
            <div className="flex flex-wrap items-center gap-4">
              {/* Logo Preview Box */}
              <div className="relative group">
                <div className="w-20 h-20 rounded-2xl bg-white border-2 border-dashed border-slate-300 dark:border-slate-600 p-2 flex items-center justify-center shadow-xs overflow-hidden">
                  <img
                    src={companyLogo}
                    alt="Company Logo Preview"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <span className="block text-[10px] text-center font-bold text-[var(--mu)] mt-1">
                  Logo Preview
                </span>
              </div>

              {/* Upload & Controls */}
              <div className="flex-1 min-w-[240px] space-y-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[var(--tx)] mb-1">
                    Company Name / ISP Title *
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--cd)] text-[var(--tx)] font-bold outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="AMENA HOLDINGS (ISP)"
                    required
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {/* File Upload Button */}
                  <label className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-all">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Logo File (PNG/SVG)</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>

                  {/* Reset to default */}
                  <button
                    type="button"
                    onClick={handleResetLogo}
                    className="px-3 py-1.5 rounded-xl bg-[var(--cd)] border border-[var(--ln)] hover:bg-[var(--bt)] text-[var(--tx)] font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-[var(--mu)]" />
                    <span>Reset Default</span>
                  </button>
                </div>
              </div>
            </div>

            {/* URL input fallback */}
            <div className="pt-2 border-t border-[var(--ln)] flex items-center gap-2">
              <input
                type="url"
                value={logoInputUrl}
                onChange={(e) => setLogoInputUrl(e.target.value)}
                placeholder="Or paste direct image URL (https://.../logo.png)"
                className="flex-1 px-3 py-1.5 rounded-xl border border-[var(--ln)] bg-[var(--cd)] text-[var(--tx)] text-xs outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="button"
                onClick={handleApplyLogoUrl}
                disabled={!logoInputUrl.trim()}
                className="px-3 py-1.5 rounded-xl bg-[var(--cd)] border border-[var(--ln)] hover:bg-[var(--bt)] text-[var(--tx)] font-bold text-xs disabled:opacity-40 cursor-pointer"
              >
                Apply URL
              </button>
            </div>
          </div>
        </div>

        {/* Payment & Merchant Numbers */}
        <div className="pt-4 border-t border-[var(--ln)]">
          <h3 className="font-bold text-sm text-[var(--tx)] mb-3 flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-pink-600" />
            <span>MFS Accounts &amp; Invoicing</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                bKash Merchant Account Number *
              </label>
              <input
                type="text"
                value={pay.bkash}
                onChange={(e) => setPay({ ...pay, bkash: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono font-bold outline-none focus:ring-2 focus:ring-pink-500"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Nagad Merchant Account (Optional)
              </label>
              <input
                type="text"
                value={pay.nagad}
                onChange={(e) => setPay({ ...pay, nagad: e.target.value })}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono font-bold outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Merchant / Entity Name *
              </label>
              <input
                type="text"
                value={pay.merchant}
                onChange={(e) => setPay({ ...pay, merchant: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-bold outline-none focus:ring-2 focus:ring-pink-500"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                bKash Biller Name (In App Pay Bill) *
              </label>
              <input
                type="text"
                value={pay.biller}
                onChange={(e) => setPay({ ...pay, biller: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-bold outline-none focus:ring-2 focus:ring-pink-500"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Invoice Number Prefix
              </label>
              <input
                type="text"
                value={pay.prefix}
                onChange={(e) => setPay({ ...pay, prefix: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono font-bold outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Monthly Due Day of Month
              </label>
              <input
                type="number"
                min="1"
                max="31"
                value={pay.due}
                onChange={(e) => setPay({ ...pay, due: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Auto-Activate Line on Payment
              </label>
              <select
                value={pay.auto}
                onChange={(e) => setPay({ ...pay, auto: e.target.value as 'Yes' | 'No' })}
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-bold outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="Yes">Yes (Instant auto-activation)</option>
                <option value="No">No (Requires manual admin verification or statement match)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                SMS Bridge Gateway Key
              </label>
              <input
                type="text"
                value={pay.smsGatewayKey || 'amena-sms-2026'}
                onChange={(e) => setPay({ ...pay, smsGatewayKey: e.target.value })}
                placeholder="amena-sms-2026"
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono font-bold outline-none focus:ring-2 focus:ring-pink-500"
              />
            </div>
          </div>
        </div>

        {/* Real Official bKash Tokenized Checkout API (PGW) */}
        <div className="pt-4 border-t border-[var(--ln)]">
          <h3 className="font-bold text-sm text-[var(--tx)] mb-1 flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-pink-600" />
            <span>Official bKash Tokenized Checkout API (Real PGW — OTP &amp; PIN on bKash)</span>
          </h3>
          <p className="text-[11px] text-[var(--mu)] mb-3">
            Enter your official bKash Merchant PGW credentials to send customers directly to bKash for real SMS OTP, PIN verification &amp; instant settlement. Leave blank to use the Real-Time Merchant SIM SMS Bridge (Reference Bill Code).
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                bKash App Key
              </label>
              <input
                type="password"
                value={pay.bkashAppKey || ''}
                onChange={(e) => setPay({ ...pay, bkashAppKey: e.target.value })}
                placeholder="bKash X-APP-Key"
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono outline-none focus:ring-2 focus:ring-pink-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                bKash App Secret
              </label>
              <input
                type="password"
                value={pay.bkashAppSecret || ''}
                onChange={(e) => setPay({ ...pay, bkashAppSecret: e.target.value })}
                placeholder="bKash App Secret"
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono outline-none focus:ring-2 focus:ring-pink-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                bKash PGW Username
              </label>
              <input
                type="text"
                value={pay.bkashUsername || ''}
                onChange={(e) => setPay({ ...pay, bkashUsername: e.target.value })}
                placeholder="Merchant API Username"
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono outline-none focus:ring-2 focus:ring-pink-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                bKash PGW Password
              </label>
              <input
                type="password"
                value={pay.bkashPassword || ''}
                onChange={(e) => setPay({ ...pay, bkashPassword: e.target.value })}
                placeholder="Merchant API Password"
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono outline-none focus:ring-2 focus:ring-pink-500"
              />
            </div>

            <div className="sm:col-span-2 flex items-center gap-2">
              <input
                type="checkbox"
                id="bkashSandboxCheck"
                checked={Boolean(pay.bkashSandbox)}
                onChange={(e) => setPay({ ...pay, bkashSandbox: e.target.checked })}
                className="w-4 h-4 rounded text-pink-600 cursor-pointer"
              />
              <label htmlFor="bkashSandboxCheck" className="text-xs font-semibold text-[var(--tx)] cursor-pointer">
                Use bKash Sandbox Environment (uncheck for Live Production PGW)
              </label>
            </div>
          </div>
        </div>

        {/* Real SMS OTP Gateway (BulkSMSBD / GreenWeb / Custom HTTPS) */}
        <div className="pt-4 border-t border-[var(--ln)]">
          <h3 className="font-bold text-sm text-[var(--tx)] mb-1 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Real SMS OTP Gateway (Sends Real SMS OTP to Customer Mobile)</span>
          </h3>
          <p className="text-[11px] text-[var(--mu)] mb-3">
            When using Merchant Number without bKash PGW, configure a real Bangladesh SMS Gateway to dispatch genuine 6-digit OTP codes to customer phones before TrxID verification.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                SMS Gateway Provider
              </label>
              <select
                value={pay.smsProvider || 'none'}
                onChange={(e) => setPay({ ...pay, smsProvider: e.target.value as any })}
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-bold outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="none">Disabled (Use Merchant SMS Bridge Direct Reference)</option>
                <option value="bulksmsbd">BulkSMSBD (bulksmsbd.net)</option>
                <option value="greenweb">GreenWeb / BDBulkSMS</option>
                <option value="custom">Custom HTTPS SMS API URL</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                SMS API Key / Token
              </label>
              <input
                type="password"
                value={pay.smsApiKey || ''}
                onChange={(e) => setPay({ ...pay, smsApiKey: e.target.value })}
                placeholder="API Key or Token"
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Sender ID (Optional)
              </label>
              <input
                type="text"
                value={pay.smsSenderId || ''}
                onChange={(e) => setPay({ ...pay, smsSenderId: e.target.value })}
                placeholder="e.g. AMENA or 88096..."
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {pay.smsProvider === 'custom' && (
              <div>
                <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                  Custom SMS API Endpoint URL
                </label>
                <input
                  type="url"
                  value={pay.smsApiUrl || ''}
                  onChange={(e) => setPay({ ...pay, smsApiUrl: e.target.value })}
                  placeholder="https://.../send?api={apiKey}&to={to}&msg={message}"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            )}
          </div>
        </div>

        {/* Support Contact Information */}
        <div className="pt-4 border-t border-[var(--ln)]">
          <h3 className="font-bold text-sm text-[var(--tx)] mb-3 flex items-center gap-2">
            <Phone className="w-4 h-4 text-blue-600" />
            <span>Customer Hotlines &amp; Helpdesk</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Support Phone 1 *
              </label>
              <input
                type="text"
                value={pay.phone}
                onChange={(e) => setPay({ ...pay, phone: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Support Phone 2
              </label>
              <input
                type="text"
                value={pay.phone2}
                onChange={(e) => setPay({ ...pay, phone2: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                WhatsApp Hotline
              </label>
              <input
                type="text"
                value={pay.wa}
                onChange={(e) => setPay({ ...pay, wa: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Support Email
              </label>
              <input
                type="email"
                value={pay.email}
                onChange={(e) => setPay({ ...pay, email: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                Helpdesk Email
              </label>
              <input
                type="email"
                value={pay.help}
                onChange={(e) => setPay({ ...pay, help: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs tracking-wide shadow-md shadow-blue-600/20 flex items-center gap-2 cursor-pointer transition-all"
          >
            <Save className="w-4 h-4" />
            <span>Save Settings</span>
          </button>
        </div>
      </form>
    </div>
  );
};
