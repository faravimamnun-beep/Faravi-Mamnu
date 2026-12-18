import React from 'react';
import { LM } from '../data/seed';
import { Client, DatabaseState } from '../types';
import { tk } from '../data/seed';
import { Printer, X, Download, CheckCircle2 } from 'lucide-react';

interface InvoiceModalProps {
  invoice: {
    invoiceNo: string;
    date: string;
    client: Client;
    pkg: string;
    amount: number;
    status: string;
  };
  db: DatabaseState;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({ invoice, db, onClose }) => {
  const payConfig = db.set.pay;
  const pkg = db.PK.find((p) => p.name === invoice.pkg);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-2xs z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white text-slate-800 w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden border border-slate-200 my-8">
        {/* Modal Toolbar (hidden in print) */}
        <div className="no-print bg-slate-900 text-white px-5 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Printer className="w-4 h-4 text-orange-400" />
            <span>Official Invoice Preview</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-3.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save as PDF</span>
            </button>
            <button
              onClick={onClose}
              className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Sheet */}
        <div className="p-8 sm:p-10 bg-white" id="printable-invoice">
          {/* Header */}
          <div className="flex items-start justify-between border-b border-slate-200 pb-6 mb-6">
            <div className="flex items-center gap-3">
              <div className="p-1 border border-slate-200 rounded-lg">
                <img
                  src={db.set.logo || LM}
                  alt={db.set.companyName || 'Amena Logo'}
                  className="h-10 w-auto max-w-[120px] object-contain"
                />
              </div>
              <div>
                <h1 className="text-xl font-black text-slate-900 tracking-tight">
                  {db.set.companyName || 'AMENA HOLDINGS (ISP)'}
                </h1>
                <p className="text-xs text-slate-500 font-medium">
                  Broadband Internet &amp; FTTH Network Services
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Fultola Road, Somay Bazar, Juri, Moulvibazar, Sylhet
                </p>
              </div>
            </div>

            <div className="text-right">
              <span className="text-2xl font-black text-blue-900 tracking-wide block">
                INVOICE
              </span>
              <span className="text-xs font-mono font-bold text-slate-600">
                #{invoice.invoiceNo}
              </span>
              <div className="text-[11px] text-slate-500 mt-1">
                Date: <b>{invoice.date}</b>
              </div>
            </div>
          </div>

          {/* Billed To & Status Grid */}
          <div className="grid grid-cols-2 gap-6 mb-8 text-xs">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Billed To (Subscriber):
              </span>
              <div className="text-sm font-bold text-slate-900">{invoice.client.name}</div>
              <div className="text-slate-600 mt-0.5">Bill ID / User: <b>{invoice.client.id}</b></div>
              <div className="text-slate-600">Mobile: {invoice.client.mobile}</div>
              <div className="text-slate-600">Area: {invoice.client.zone}</div>
              <div className="text-slate-500 text-[11px] mt-0.5">{invoice.client.address}</div>
            </div>

            <div className="text-right flex flex-col justify-between items-end">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Payment Status:
                </span>
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  PAID IN FULL
                </span>
              </div>

              <div className="text-right text-[11px] text-slate-500 mt-2">
                <div>Support Phone: {payConfig.phone}</div>
                <div>WhatsApp: {payConfig.wa}</div>
                <div>Email: {payConfig.email}</div>
              </div>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden mb-6">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                  <th className="py-2.5 px-4">Item Description</th>
                  <th className="py-2.5 px-4">Speed</th>
                  <th className="py-2.5 px-4">Validity</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-3 px-4 font-semibold">
                    Broadband Internet Package · {invoice.pkg}
                    <div className="text-[10px] text-slate-400">
                      Unlimited high-speed optical fiber connection
                    </div>
                  </td>
                  <td className="py-3 px-4">{pkg?.speed || 40} Mbps</td>
                  <td className="py-3 px-4">30 Days</td>
                  <td className="py-3 px-4 text-right font-bold text-slate-900">
                    {tk(invoice.amount)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Total Breakdown */}
          <div className="flex justify-end mb-8">
            <div className="w-64 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal:</span>
                <span>{tk(invoice.amount)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>VAT / Tax (0%):</span>
                <span>Tk 0</span>
              </div>
              <div className="border-t border-slate-200 pt-1.5 flex justify-between font-black text-sm text-slate-900">
                <span>Total Amount:</span>
                <span className="text-blue-900">{tk(invoice.amount)}</span>
              </div>
            </div>
          </div>

          {/* Footer & Authorized Stamp */}
          <div className="border-t border-slate-200 pt-6 flex items-end justify-between text-xs text-slate-500">
            <div>
              <p className="font-semibold text-slate-700">Thank you for your business!</p>
              <p className="text-[10px] text-slate-400 mt-0.5">
                This is a computer-generated invoice from Amena Holdings Billing System.
              </p>
            </div>

            <div className="text-center">
              <div className="w-32 border-b border-slate-400 pb-1 mb-1 font-serif text-[11px] text-slate-700 italic">
                Amena Accounts
              </div>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                Authorized Signature
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
