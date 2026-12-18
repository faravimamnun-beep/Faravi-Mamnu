import React, { useState } from 'react';
import { AuthSession } from '../types';
import {
  LayoutDashboard,
  Users,
  Building2,
  ArrowUpCircle,
  Wallet,
  CreditCard,
  Receipt,
  Network,
  BarChart3,
  RefreshCw,
  Settings,
  Handshake,
  LifeBuoy,
  Briefcase,
  UserCheck,
  ChevronDown,
  ChevronRight,
  PieChart,
  DollarSign,
  FileText,
  ShieldCheck,
  Activity,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarProps {
  session: AuthSession;
  isOpen: boolean;
  onClose: () => void;
  currentHash: string;
  onNavigate: (hash: string) => void;
  pendingPaymentsCount?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  session,
  isOpen,
  onClose,
  currentHash,
  onNavigate,
  pendingPaymentsCount = 0,
}) => {
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    Client: true,
    Network: false,
    Reports: false,
    Settings: false,
  });

  const toggleGroup = (title: string) => {
    setOpenGroups((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  const isCurrent = (hash: string) => {
    const cleanCurrent = currentHash.replace('#', '') || 'dash';
    const cleanTarget = hash.replace('#', '');
    if (cleanTarget === cleanCurrent) return true;
    if (cleanTarget && cleanCurrent.startsWith(cleanTarget + '/')) return true;
    return false;
  };

  const handleNavClick = (hash: string) => {
    onNavigate(hash);
    onClose();
  };

  // Permission checker
  const canAccess = (target: string) => {
    const p = target.replace('#', '');
    if (p === 'logs') {
      return session.type === 'admin';
    }
    if (session.type === 'rs') {
      return /^(dash|clients|new|topups|bal|rep\/(ct|bt)|mig|sup|rs\/hist|profile)/.test(p);
    }
    if (session.type === 'emp') {
      return !/^(hr|st)\//.test(p);
    }
    return true;
  };

  // Client menu
  if (session.type === 'cl') {
    const clientItems = [
      { label: 'Dashboard', hash: '#dash', icon: LayoutDashboard },
      { label: 'Usage History', hash: '#usage', icon: PieChart },
      { label: 'Billing & Invoices', hash: '#billing', icon: Receipt },
      { label: 'Support Center', hash: '#support', icon: LifeBuoy },
      { label: 'Pay Now / Recharge', hash: '#pay', icon: CreditCard, badge: 'bKash' },
      { label: 'My Account', hash: '#cprofile', icon: UserCheck },
    ];

    return (
      <>
        {isOpen && (
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-2xs z-40 transition-opacity"
            onClick={onClose}
          />
        )}
        <aside
          className={`fixed top-0 bottom-0 left-0 z-50 w-64 bg-[var(--cd)] border-r border-[var(--ln)] flex flex-col transition-transform duration-200 ease-in-out ${
            isOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="p-4 border-b border-[var(--ln)] flex items-center justify-between">
            <div>
              <div className="font-extrabold text-sm text-[var(--tx)]">AMENA HOLDINGS</div>
              <div className="text-[10px] font-bold text-blue-500 uppercase tracking-wider">
                Customer Self-Care
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-[var(--mu)] hover:text-[var(--tx)] p-1 rounded-md text-sm font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
            {clientItems.map((item) => {
              const Icon = item.icon;
              const active = isCurrent(item.hash);
              return (
                <button
                  key={item.hash}
                  onClick={() => handleNavClick(item.hash)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                      : 'text-[var(--tx)] hover:bg-[var(--bt)]'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-[var(--mu)]'}`} />
                  <span className="flex-1 text-left">{item.label}</span>
                  {item.badge && (
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-pink-500 text-white">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="p-3 border-t border-[var(--ln)] space-y-2">
            <PWAInstallButton variant="sidebar" />
            <div className="text-center text-[10px] text-[var(--mu)]">
              Amena FTTH Broadband © 2026
            </div>
          </div>
        </aside>
      </>
    );
  }

  // CRM Navigation Structure
  interface NavGroup {
    title: string;
    icon: React.ComponentType<{ className?: string }>;
    children: Array<{ label: string; hash: string }>;
  }

  type NavEntry =
    | { type: 'link'; label: string; hash: string; icon: React.ComponentType<{ className?: string }>; badge?: number | string }
    | { type: 'group'; title: string; icon: React.ComponentType<{ className?: string }>; children: Array<{ label: string; hash: string }> };

  const navEntries: NavEntry[] = [
    { type: 'link', label: 'Dashboard', hash: '#dash', icon: LayoutDashboard },
    {
      type: 'group',
      title: 'Client',
      icon: Users,
      children: [
        { label: 'All Clients', hash: '#clients' },
        { label: 'New Client', hash: '#new' },
        { label: 'Zone / Area', hash: '#zone' },
        { label: 'New This Month', hash: '#clients/new' },
      ],
    },
    {
      type: 'group',
      title: 'POP & Packages',
      icon: Building2,
      children: [
        { label: 'POP List', hash: '#pops' },
        { label: 'Packages Plan', hash: '#pkgs' },
      ],
    },
    { type: 'link', label: 'Client Top-up', hash: '#topups', icon: ArrowUpCircle },
    { type: 'link', label: 'Financial Balance', hash: '#bal', icon: Wallet },
    {
      type: 'link',
      label: 'Client Payments',
      hash: '#pay',
      icon: CreditCard,
      badge: pendingPaymentsCount > 0 ? pendingPaymentsCount : undefined,
    },
    { type: 'link', label: 'bKash Statement', hash: '#bk', icon: Receipt },
    {
      type: 'group',
      title: 'Network & OLT',
      icon: Network,
      children: [
        { label: 'Login Logs', hash: '#net/logs' },
        { label: 'OLT Devices', hash: '#net/olt' },
        { label: 'ONU List', hash: '#net/onu' },
        { label: 'Optical Splitters', hash: '#net/spl' },
        { label: 'Fiber Distance', hash: '#net/fib' },
        { label: 'Core Color Code', hash: '#net/core' },
        { label: 'Network Diagram', hash: '#net/dia' },
        { label: 'Attack / Error Log', hash: '#net/ulog' },
      ],
    },
    {
      type: 'group',
      title: 'Reports',
      icon: BarChart3,
      children: [
        { label: 'Client Transactions', hash: '#rep/ct' },
        { label: 'Top-up History', hash: '#rep/bt' },
        { label: 'Area Transactions', hash: '#rep/at' },
      ],
    },
    {
      type: 'group',
      title: 'Migration',
      icon: RefreshCw,
      children: [
        { label: 'New Migration', hash: '#mig/new' },
        { label: 'Migration List', hash: '#mig/list' },
      ],
    },
    {
      type: 'group',
      title: 'Resellers',
      icon: Handshake,
      children: [
        { label: 'Reseller List', hash: '#rs/list' },
        { label: 'Create Reseller', hash: '#rs/new' },
        { label: 'Pay Bill / Recharge', hash: '#rs/pay' },
        { label: 'Collections', hash: '#rs/hist' },
      ],
    },
    {
      type: 'group',
      title: 'Support Tickets',
      icon: LifeBuoy,
      children: [
        { label: 'All Tickets', hash: '#sup/list' },
        { label: 'New Ticket', hash: '#sup/new' },
      ],
    },
    {
      type: 'group',
      title: 'HR & Payroll',
      icon: Briefcase,
      children: [
        { label: 'Employees', hash: '#hr/emp' },
        { label: 'Create Employee', hash: '#hr/new' },
        { label: 'Departments', hash: '#hr/dept' },
        { label: 'Roles & Permissions', hash: '#hr/role' },
        { label: 'Attendance', hash: '#hr/att' },
        { label: 'Payroll & Salary', hash: '#hr/pay' },
      ],
    },
    {
      type: 'group',
      title: 'Settings',
      icon: Settings,
      children: [
        { label: 'MikroTik Bridge', hash: '#st/mt' },
        { label: 'Payment & Biller', hash: '#st/pay' },
      ],
    },
    { type: 'link', label: 'Activity Logs', hash: '#logs', icon: Activity },
    { type: 'link', label: 'My Profile', hash: '#profile', icon: UserCheck },
  ];

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-2xs z-40 transition-opacity"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-64 bg-[var(--cd)] border-r border-[var(--ln)] flex flex-col transition-transform duration-200 ease-in-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 border-b border-[var(--ln)] flex items-center justify-between">
          <div>
            <div className="font-extrabold text-sm text-[var(--tx)]">AMENA HOLDINGS</div>
            <div className="text-[10px] font-bold text-[var(--mu)] uppercase tracking-wider">
              {session.type.toUpperCase()} CRM
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-[var(--mu)] hover:text-[var(--tx)] p-1 rounded-md text-sm font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {navEntries.map((entry, idx) => {
            if (entry.type === 'link') {
              if (!canAccess(entry.hash)) return null;
              const Icon = entry.icon;
              const active = isCurrent(entry.hash);
              return (
                <button
                  key={entry.hash}
                  onClick={() => handleNavClick(entry.hash)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--bn)] text-white shadow-sm'
                      : 'text-[var(--tx)] hover:bg-[var(--bt)]'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-[var(--mu)]'}`} />
                  <span className="flex-1 text-left">{entry.label}</span>
                  {entry.badge !== undefined && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500 text-white animate-pulse">
                      {entry.badge}
                    </span>
                  )}
                </button>
              );
            }

            // Group
            const visibleChildren = entry.children.filter((c) => canAccess(c.hash));
            if (visibleChildren.length === 0) return null;

            const Icon = entry.icon;
            const isExpanded = openGroups[entry.title];
            const hasActiveChild = visibleChildren.some((c) => isCurrent(c.hash));

            return (
              <div key={idx} className="space-y-0.5">
                <button
                  onClick={() => toggleGroup(entry.title)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    hasActiveChild
                      ? 'text-[var(--tx)] bg-[var(--bt)]/60 font-bold'
                      : 'text-[var(--tx)] hover:bg-[var(--bt)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 text-[var(--mu)]" />
                    <span>{entry.title}</span>
                  </div>
                  {isExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--mu)]" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-[var(--mu)]" />
                  )}
                </button>

                {isExpanded && (
                  <div className="ml-5 pl-2.5 border-l border-[var(--ln)] space-y-0.5">
                    {visibleChildren.map((child) => {
                      const active = isCurrent(child.hash);
                      return (
                        <button
                          key={child.hash}
                          onClick={() => handleNavClick(child.hash)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all cursor-pointer ${
                            active
                              ? 'bg-[var(--bn)] text-white font-bold'
                              : 'text-[var(--mu)] hover:text-[var(--tx)] hover:bg-[var(--bt)]'
                          }`}
                        >
                          {child.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="p-3 border-t border-[var(--ln)] space-y-2">
          <PWAInstallButton variant="sidebar" />
          <div className="text-center text-[10px] text-[var(--mu)]">
            AMENA HOLDINGS (ISP) · v3.0
          </div>
        </div>
      </aside>
    </>
  );
};
