import React, { useState } from 'react';
import { DatabaseState, SupportTicket } from '../../types';
import { generateId, T0 } from '../../data/seed';
import { LifeBuoy, MessageSquare, Send, CheckCircle2, Clock, Plus } from 'lucide-react';

interface SupportTicketsAdminProps {
  db: DatabaseState;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
}

export const SupportTicketsAdmin: React.FC<SupportTicketsAdminProps> = ({
  db,
  onUpdateDb,
  onShowToast,
}) => {
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [replyText, setReplyText] = useState<string>('');
  const [statusChange, setStatusChange] = useState<SupportTicket['status']>('In Progress');

  // New ticket state
  const [showNewModal, setShowNewModal] = useState(false);
  const [newClient, setNewClient] = useState(db.CL[0]?.id || '');
  const [newSubject, setNewSubject] = useState('');
  const [newPriority, setNewPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [newNote, setNewNote] = useState('');

  const tickets = db.TK || [];

  const filteredTickets = tickets.filter((t) => {
    if (activeFilter === 'open') return t.status === 'Open';
    if (activeFilter === 'replied') return t.status === 'In Progress';
    if (activeFilter === 'resolved') return t.status === 'Resolved';
    if (activeFilter === 'closed') return t.status === 'Closed';
    return true;
  });

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim()) return;

    onUpdateDb((prev) => ({
      ...prev,
      TK: prev.TK.map((t) => {
        if (t.id === selectedTicket.id) {
          return {
            ...t,
            reply: replyText.trim(),
            status: statusChange,
          };
        }
        return t;
      }),
    }));

    onShowToast(`Replied to ticket #TK-${selectedTicket.id.slice(-5).toUpperCase()}`);
    setSelectedTicket(null);
    setReplyText('');
  };

  const handleCreateNewTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubject.trim() || !newNote.trim()) return;

    const targetClient = db.CL.find((c) => c.id === newClient);
    const newTk: SupportTicket = {
      id: generateId('TK'),
      subject: newSubject.trim(),
      cl: newClient,
      pr: newPriority,
      status: 'Open',
      note: newNote.trim(),
      reply: '',
      date: T0,
      rs: targetClient?.rs || '',
    };

    onUpdateDb((prev) => ({
      ...prev,
      TK: [newTk, ...prev.TK],
    }));

    onShowToast('Support ticket created!');
    setShowNewModal(false);
    setNewSubject('');
    setNewNote('');
  };

  return (
    <div className="space-y-4">
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[var(--tx)]">
            Subscriber Support Helpdesk
          </h2>
          <div className="text-xs text-[var(--mu)]">
            Technical queries, connectivity issues, and dispatch tickets
          </div>
        </div>

        <button
          onClick={() => setShowNewModal(true)}
          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-blue-600/20 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Ticket</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-1.5 border-b border-[var(--ln)] pb-2 overflow-x-auto">
        {[
          { key: 'all', label: 'All Tickets', count: tickets.length },
          { key: 'open', label: 'Open', count: tickets.filter((t) => t.status === 'Open').length },
          { key: 'replied', label: 'In Progress / Replied', count: tickets.filter((t) => t.status === 'In Progress').length },
          { key: 'resolved', label: 'Resolved', count: tickets.filter((t) => t.status === 'Resolved').length },
          { key: 'closed', label: 'Closed', count: tickets.filter((t) => t.status === 'Closed').length },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveFilter(tab.key)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeFilter === tab.key
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-[var(--mu)] hover:text-[var(--tx)] hover:bg-[var(--bt)]'
            }`}
          >
            <span>{tab.label}</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                activeFilter === tab.key ? 'bg-white/20 text-white' : 'bg-[var(--bt)] text-[var(--mu)]'
              }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* Tickets Table */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
              <th className="py-2.5 px-3">Ticket ID</th>
              <th className="py-2.5 px-3">Subscriber</th>
              <th className="py-2.5 px-3">Subject</th>
              <th className="py-2.5 px-3">Priority</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3">Date</th>
              <th className="py-2.5 px-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--ln)]">
            {filteredTickets.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-[var(--mu)]">
                  No tickets found in this view.
                </td>
              </tr>
            ) : (
              filteredTickets.map((t) => {
                const client = db.CL.find((c) => c.id === t.cl);
                return (
                  <tr
                    key={t.id}
                    onClick={() => {
                      setSelectedTicket(t);
                      setReplyText(t.reply || '');
                      setStatusChange(t.status);
                    }}
                    className="hover:bg-[var(--bt)]/60 transition-colors cursor-pointer"
                  >
                    <td className="py-2.5 px-3 font-mono font-bold text-blue-600">
                      TK-{t.id.slice(-5).toUpperCase()}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-bold text-[var(--tx)]">{client?.name || t.cl}</span>
                      <div className="text-[10px] text-[var(--mu)]">Bill ID: {t.cl}</div>
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-[var(--tx)]">
                      {t.subject}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          t.pr === 'High'
                            ? 'bg-rose-500/15 text-rose-600'
                            : t.pr === 'Medium'
                            ? 'bg-amber-500/15 text-amber-600'
                            : 'bg-slate-500/15 text-slate-600'
                        }`}
                      >
                        {t.pr}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                          t.status === 'Open'
                            ? 'bg-rose-500/15 text-rose-600'
                            : t.status === 'In Progress'
                            ? 'bg-amber-500/15 text-amber-600'
                            : 'bg-emerald-500/15 text-emerald-600'
                        }`}
                      >
                        {t.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-[var(--mu)]">{t.date}</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedTicket(t);
                          setReplyText(t.reply || '');
                          setStatusChange(t.status);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[var(--bt)] hover:bg-[var(--bt)]/80 text-[var(--tx)] font-bold text-xs"
                      >
                        Reply
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Reply Modal */}
      {selectedTicket && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--cd)] w-full max-w-lg rounded-2xl p-5 border border-[var(--ln)] shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between pb-3 border-b border-[var(--ln)] mb-4">
              <div>
                <h3 className="font-extrabold text-sm text-[var(--tx)]">
                  {selectedTicket.subject}
                </h3>
                <div className="text-xs text-[var(--mu)]">
                  Subscriber: <b>{db.CL.find((c) => c.id === selectedTicket.cl)?.name || selectedTicket.cl}</b> ({selectedTicket.cl})
                </div>
              </div>
              <button
                onClick={() => setSelectedTicket(null)}
                className="text-[var(--mu)] hover:text-[var(--tx)] p-1 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSendReply} className="space-y-4">
              <div>
                <span className="text-[10px] font-bold text-[var(--mu)] uppercase block mb-1">
                  Customer Description
                </span>
                <div className="p-3 rounded-xl bg-[var(--bt)] text-xs text-[var(--tx)] whitespace-pre-wrap">
                  {selectedTicket.note}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                  NOC Support Reply (visible to customer) *
                </label>
                <textarea
                  rows={4}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Type official reply or technician status update..."
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                  Update Ticket Status
                </label>
                <select
                  value={statusChange}
                  onChange={(e) => setStatusChange(e.target.value as SupportTicket['status'])}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs font-semibold outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="In Progress">In Progress (Replied)</option>
                  <option value="Resolved">Resolved</option>
                  <option value="Closed">Closed</option>
                  <option value="Open">Keep Open</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedTicket(null)}
                  className="px-4 py-2 rounded-xl bg-[var(--bt)] text-[var(--tx)] font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-600/20 cursor-pointer"
                >
                  Send Reply ▷
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Ticket Modal */}
      {showNewModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--cd)] w-full max-w-lg rounded-2xl p-5 border border-[var(--ln)] shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ln)] mb-4">
              <h3 className="font-extrabold text-sm text-[var(--tx)]">
                Create Support Ticket
              </h3>
              <button
                onClick={() => setShowNewModal(false)}
                className="text-[var(--mu)] hover:text-[var(--tx)] p-1 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateNewTicket} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                  Subscriber *
                </label>
                <select
                  value={newClient}
                  onChange={(e) => setNewClient(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {db.CL.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id} · {c.name} ({c.pkg})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                  Subject *
                </label>
                <input
                  type="text"
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="e.g. Optical fiber cut on pole 12"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                  Priority
                </label>
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--mu)] uppercase tracking-wider mb-1">
                  Details *
                </label>
                <textarea
                  rows={3}
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder="Ticket details..."
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 rounded-xl bg-[var(--bt)] text-[var(--tx)] font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-600/20 cursor-pointer"
                >
                  Save Ticket ▷
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
