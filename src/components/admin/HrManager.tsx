import React, { useState } from 'react';
import { DatabaseState, Employee, Department, RolePermission, Attendance, Payroll } from '../../types';
import { tk, generateId, T0 } from '../../data/seed';
import { Briefcase, Users, Shield, CalendarCheck, DollarSign, Plus } from 'lucide-react';

interface HrManagerProps {
  db: DatabaseState;
  subview?: 'emp' | 'dept' | 'role' | 'att' | 'pay';
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
}

export const HrManager: React.FC<HrManagerProps> = ({
  db,
  subview = 'emp',
  onUpdateDb,
  onShowToast,
}) => {
  const [activeTab, setActiveTab] = useState<'emp' | 'dept' | 'role' | 'att' | 'pay'>(subview);

  // Add employee modal
  const [showAddEmp, setShowAddEmp] = useState(false);
  const [empName, setEmpName] = useState('');
  const [empMobile, setEmpMobile] = useState('');
  const [empRole, setEmpRole] = useState(db.RL[0]?.name || 'Technician');
  const [empDept, setEmpDept] = useState(db.DP[0]?.name || 'Network');
  const [empSalary, setEmpSalary] = useState(15000);
  const [empUser, setEmpUser] = useState('');
  const [empPass, setEmpPass] = useState('emp12345');

  const handleAddEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!empName.trim() || !empUser.trim() || !empPass.trim()) {
      onShowToast('Name, username and password are required.');
      return;
    }

    const newEmp: Employee = {
      id: generateId('e'),
      name: empName.trim(),
      mobile: empMobile.trim(),
      role: empRole,
      dept: empDept,
      salary: empSalary,
      user: empUser.trim(),
      pass: empPass.trim(),
    };

    onUpdateDb((prev) => ({
      ...prev,
      EM: [...prev.EM, newEmp],
    }));

    onShowToast(`Employee ${newEmp.name} added!`);
    setShowAddEmp(false);
    setEmpName('');
    setEmpUser('');
  };

  return (
    <div className="space-y-4">
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[var(--tx)]">
            Human Resources, Staff &amp; Payroll
          </h2>
          <div className="text-xs text-[var(--mu)]">
            Employee profiles, departmental roles, daily attendance and salary dispatches
          </div>
        </div>

        {activeTab === 'emp' && (
          <button
            onClick={() => setShowAddEmp(true)}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Staff</span>
          </button>
        )}
      </div>

      <div className="flex gap-2 border-b border-[var(--ln)] pb-2 overflow-x-auto">
        {[
          { key: 'emp', label: `Employees (${db.EM.length})`, icon: Users },
          { key: 'dept', label: `Departments (${db.DP.length})`, icon: Briefcase },
          { key: 'role', label: `Roles & Permissions (${db.RL.length})`, icon: Shield },
          { key: 'att', label: 'Attendance', icon: CalendarCheck },
          { key: 'pay', label: 'Payroll & Salaries', icon: DollarSign },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === tab.key
                  ? 'bg-[var(--bt)] text-[var(--tx)] border border-[var(--ln)]'
                  : 'text-[var(--mu)] hover:text-[var(--tx)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'emp' && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                <th className="py-2 px-3">Name</th>
                <th className="py-2 px-3">Designation</th>
                <th className="py-2 px-3">Department</th>
                <th className="py-2 px-3">Mobile Contact</th>
                <th className="py-2 px-3">Salary</th>
                <th className="py-2 px-3">System Login</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)]">
              {db.EM.map((emp) => (
                <tr key={emp.id} className="hover:bg-[var(--bt)]/50">
                  <td className="py-2.5 px-3 font-bold text-[var(--tx)]">{emp.name}</td>
                  <td className="py-2.5 px-3 font-semibold text-blue-600">{emp.role}</td>
                  <td className="py-2.5 px-3">{emp.dept}</td>
                  <td className="py-2.5 px-3">{emp.mobile}</td>
                  <td className="py-2.5 px-3 font-extrabold text-[var(--tx)]">{tk(emp.salary)}</td>
                  <td className="py-2.5 px-3 font-mono">{emp.user}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'dept' && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                <th className="py-2 px-3">Department Name</th>
                <th className="py-2 px-3">Assigned Staff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)]">
              {db.DP.map((d) => {
                const count = db.EM.filter((e) => e.dept === d.name).length;
                return (
                  <tr key={d.id} className="hover:bg-[var(--bt)]/50">
                    <td className="py-2.5 px-3 font-bold text-[var(--tx)]">{d.name}</td>
                    <td className="py-2.5 px-3 font-bold text-blue-600">{count} staff members</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'role' && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                <th className="py-2 px-3">Role</th>
                <th className="py-2 px-3">Granted System Permissions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)]">
              {db.RL.map((rl) => (
                <tr key={rl.id} className="hover:bg-[var(--bt)]/50">
                  <td className="py-2.5 px-3 font-bold text-[var(--tx)]">{rl.name}</td>
                  <td className="py-2.5 px-3 text-[var(--mu)]">{rl.perm}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'att' && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                <th className="py-2 px-3">Date</th>
                <th className="py-2 px-3">Employee</th>
                <th className="py-2 px-3 text-right">Attendance Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)]">
              {db.AT.map((a) => {
                const emp = db.EM.find((e) => e.id === a.emp);
                return (
                  <tr key={a.id} className="hover:bg-[var(--bt)]/50">
                    <td className="py-2.5 px-3 text-[var(--tx)]">{a.date}</td>
                    <td className="py-2.5 px-3 font-bold text-[var(--tx)]">{emp?.name || a.emp}</td>
                    <td className="py-2.5 px-3 text-right">
                      <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600">
                        {a.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'pay' && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                <th className="py-2 px-3">Month</th>
                <th className="py-2 px-3">Employee</th>
                <th className="py-2 px-3">Salary Amount</th>
                <th className="py-2 px-3 text-right">Payroll Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)]">
              {db.PY.map((p) => {
                const emp = db.EM.find((e) => e.id === p.emp);
                return (
                  <tr key={p.id} className="hover:bg-[var(--bt)]/50">
                    <td className="py-2.5 px-3 text-[var(--tx)]">{p.month}</td>
                    <td className="py-2.5 px-3 font-bold text-[var(--tx)]">{emp?.name || p.emp}</td>
                    <td className="py-2.5 px-3 font-extrabold text-[var(--tx)]">{tk(p.amount)}</td>
                    <td className="py-2.5 px-3 text-right">
                      <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600">
                        {p.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Staff Modal */}
      {showAddEmp && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--cd)] w-full max-w-lg rounded-2xl p-5 border border-[var(--ln)] shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ln)] mb-4">
              <h3 className="font-extrabold text-sm text-[var(--tx)]">Add Employee / Staff</h3>
              <button
                onClick={() => setShowAddEmp(false)}
                className="text-[var(--mu)] hover:text-[var(--tx)] p-1 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddEmployee} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                    Staff Name *
                  </label>
                  <input
                    type="text"
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                    Mobile Phone
                  </label>
                  <input
                    type="tel"
                    value={empMobile}
                    onChange={(e) => setEmpMobile(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                    Designation Role *
                  </label>
                  <select
                    value={empRole}
                    onChange={(e) => setEmpRole(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {db.RL.map((r) => (
                      <option key={r.id} value={r.name}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                    Department *
                  </label>
                  <select
                    value={empDept}
                    onChange={(e) => setEmpDept(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {db.DP.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                    Monthly Salary (BDT)
                  </label>
                  <input
                    type="number"
                    value={empSalary}
                    onChange={(e) => setEmpSalary(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                    Login ID *
                  </label>
                  <input
                    type="text"
                    value={empUser}
                    onChange={(e) => setEmpUser(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--mu)] mb-1">
                    Password *
                  </label>
                  <input
                    type="password"
                    value={empPass}
                    onChange={(e) => setEmpPass(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddEmp(false)}
                  className="px-4 py-2 rounded-xl bg-[var(--bt)] text-[var(--tx)] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                >
                  Save Staff
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
