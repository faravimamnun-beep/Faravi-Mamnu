import React, { useState } from 'react';
import { Client, DatabaseState, SupportTicket } from '../../types';
import { generateId, T0 } from '../../data/seed';
import {
  LifeBuoy,
  PlusCircle,
  Clock,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
  Send,
  HelpCircle,
  PhoneCall,
} from 'lucide-react';

interface ClientSupportProps {
  client: Client;
  db: DatabaseState;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
  initialOpenCreate?: boolean;
}

export const ClientSupport: React.FC<ClientSupportProps> = ({
  client,
  db,
  onUpdateDb,
  onShowToast,
  initialOpenCreate = false,
}) => {
  const [filter, setFilter] = useState<string>('all');
  const [showCreateModal, setShowCreateModal] = useState<boolean>(initialOpenCreate);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);

  // New ticket state
  const [subject, setSubject] = useState('');
  const [issueType, setIssueType] = useState('Slow Speed');
  const [description, setDescription] = useState('');

  const allTickets = (db.TK || []).filter((t) => t.cl === client.id);

  const filteredTickets = allTickets.filter((t) => {
    if (filter === 'all') return true;
    if (filter === 'open') return t.status === 'Open';
    if (filter === 'replied') return t.status === 'In Progress';
    if (filter === 'resolved') return t.status === 'Resolved';
    if (filter === 'closed') return t.status === 'Closed';
    return true;
  });

  const handleCreateTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      onShowToast('Please fill in both subject and description.');
      return;
    }

    const newTicket: SupportTicket = {
      id: generateId('TK'),
      subject: subject.trim(),
      cl: client.id,
      pr: issueType === 'No Internet' ? 'High' : 'Medium',
      status: 'Open',
      note: `[${issueType}] ${description.trim()}`,
      reply: '',
      date: T0,
      rs: client.rs || '',
    };

    onUpdateDb((prev) => ({
      ...prev,
      TK: [newTicket, ...(prev.TK || [])],
    }));

    onShowToast('Support ticket submitted successfully!');
    setSubject('');
    setDescription('');
    setShowCreateModal(false);
  };

  const getStatusBadge = (status: SupportTicket['status']) => {
    switch (status) {
      case 'Open':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 border border-rose-500/20">
            Open
          </span>
        );
      case 'In Progress':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20">
            Replied by Admin
          </span>
        );
      case 'Resolved':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
            Resolved
          </span>
        );
      case 'Closed':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/10 text-slate-600 border border-slate-500/20">
            Closed
          </span>
        );
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[var(--tx)]">Customer Support Helpdesk</h2>
          <div className="text-xs text-[var(--mu)]">
            Amena Holdings 24/7 FTTH Network Operations Center
          </div>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs tracking-wide flex items-center gap-1.5 shadow-md shadow-blue-600/20 transition-all cursor-pointer"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Open New Ticket</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-1.5 border-b border-[var(--ln)] pb-2 overflow-x-auto">
        {[
          { key: 'all', label: 'All Tickets', count: allTickets.length },
          { key: 'open', label: 'Open', count: allTickets.filter((t) => t.status === 'Open').length },
          { key: 'replied', label: 'Replied', count: allTickets.filter((t) => t.status === 'In Progress').length },
          { key: 'resolved', label: 'Resolved', count: allTickets.filter((t) => t.status === 'Resolved').length },
          { key: 'closed', label: 'Closed', count: allTickets.filter((t) => t.status === 'Closed').length },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              filter === tab.key
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-[var(--mu)] hover:text-[var(--tx)] hover:bg-[var(--bt)]'
            }`}
          >
            <span>{tab.label}</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                filter === tab.key ? 'bg-white/20 text-white' : 'bg-[var(--bt)] text-[var(--mu)]'
              }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* Tickets List */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
        {filteredTickets.length === 0 ? (
          <div className="text-center py-10 text-xs text-[var(--mu)]">
            <HelpCircle className="w-8 h-8 mx-auto mb-2 text-slate-300 dark:text-slate-700" />
            No tickets found in this filter category.
          </div>
        ) : (
          <div className="divide-y divide-[var(--ln)]">
            {filteredTickets.map((ticket) => (
              <div
                key={ticket.id}
                onClick={() => setSelectedTicket(ticket)}
                className="py-3.5 flex items-start justify-between gap-3 hover:bg-[var(--bt)]/50 px-2.5 rounded-xl transition-colors cursor-pointer"
              >
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-extrabold text-xs text-[var(--tx)]">
                      {ticket.subject}
                    </span>
                    {getStatusBadge(ticket.status)}
                  </div>
                  <div className="text-xs text-[var(--mu)] line-clamp-1 mb-1">
                    {ticket.note}
                  </div>
                  <div className="text-[10px] text-[var(--mu)] flex items-center gap-2">
                    <span>ID: TK-{ticket.id.slice(-5).toUpperCase()}</span>
                    <span>·</span>
                    <span>Created: {ticket.date}</span>
                    {ticket.reply && (
                      <span className="font-bold text-amber-600 dark:text-amber-400">
                        · Reply received
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* View Ticket Details Modal */}
      {selectedTicket && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--cd)] w-full max-w-lg rounded-2xl p-5 border border-[var(--ln)] shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between pb-3 border-b border-[var(--ln)] mb-4">
              <div>
                <h3 className="font-extrabold text-sm text-[var(--tx)]">
                  {selectedTicket.subject}
                </h3>
                <div className="text-[11px] text-[var(--mu)] mt-0.5">
                  Ticket #TK-{selectedTicket.id.slice(-5).toUpperCase()} · {selectedTicket.date}
                </div>
              </div>
              <button
                onClick={() => setSelectedTicket(null)}
                className="text-[var(--mu)] hover:text-[var(--tx)] p-1 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <span className="text-[10px] font-bold text-[var(--mu)] uppercase tracking-wider block mb-1">
                  Your Issue Description
                </span>
                <div className="p-3 rounded-xl bg-[var(--bt)] text-xs text-[var(--tx)] leading-relaxed whitespace-pre-wrap">
                  {selectedTicket.note}
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-[var(--mu)] uppercase tracking-wider block mb-1">
                  Amena Holdings NOC Response
                </span>
                {selectedTicket.reply ? (
                  <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs text-[var(--tx)] leading-relaxed whitespace-pre-wrap">
                    {selectedTicket.reply}
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-slate-500/10 text-xs text-[var(--mu)] italic">
                    Our technical support team has received your ticket and is investigating your connection. A reply will appear here shortly.
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[var(--ln)]">
                <div>{getStatusBadge(selectedTicket.status)}</div>
                <button
                  onClick={() => setSelectedTicket(null)}
                  className="px-4 py-2 rounded-xl bg-[var(--bt)] hover:bg-[var(--bt)]/80 text-[var(--tx)] font-bold text-xs cursor-pointer transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Ticket Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--cd)] w-full max-w-lg rounded-2xl p-5 border border-[var(--ln)] shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ln)] mb-4">
              <h3 className="font-extrabold text-sm text-[var(--tx)]">
                Create Support Ticket
              </h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-[var(--mu)] hover:text-[var(--tx)] p-1 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateTicket} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                  Subject *
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Red LOS Light on ONU or Slow browsing"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs font-semibold outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                  Issue Category *
                </label>
                <select
                  value={issueType}
                  onChange={(e) => setIssueType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs font-semibold outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="No Internet">No Internet (LOS / Red Light)</option>
                  <option value="Slow Speed">Slow Speed / High Latency</option>
                  <option value="Billing / Payment">Billing & Payment Issue</option>
                  <option value="Router / ONU Problem">Router / ONU Device Issue</option>
                  <option value="Package Change">Upgrade or Package Change</option>
                  <option value="Other">Other Query</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                  Detailed Description *
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Please describe the issue, router lights, and how long it has been occurring..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs font-semibold outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                  required
                />
              </div>

              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-700 dark:text-amber-400">
                💡 <b>Quick Tip:</b> If your router is displaying a solid green or blue light but no internet, try turning off your router and ONU power for 30 seconds before submitting.
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl bg-[var(--bt)] hover:bg-[var(--bt)]/80 text-[var(--tx)] font-bold text-xs cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-600/20 cursor-pointer transition-all"
                >
                  Submit Ticket ▷
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
