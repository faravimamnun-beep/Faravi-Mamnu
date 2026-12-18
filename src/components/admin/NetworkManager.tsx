import React, { useState, useEffect } from 'react';
import { DatabaseState, OLT, ONU } from '../../types';
import { generateId } from '../../data/seed';
import {
  Network,
  Share2,
  Server,
  Cpu,
  Layers,
  Ruler,
  Palette,
  ShieldAlert,
  Plus,
  Trash2,
  RefreshCw,
  Edit2,
  List,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';

interface NetworkManagerProps {
  db: DatabaseState;
  subview?: string;
  onUpdateDb: (updater: (prev: DatabaseState) => DatabaseState) => void;
  onShowToast: (msg: string) => void;
}

export const NetworkManager: React.FC<NetworkManagerProps> = ({
  db,
  subview = 'dia',
  onUpdateDb,
  onShowToast,
}) => {
  const [activeTab, setActiveTab] = useState<string>(subview);
  const [selectedOltFilter, setSelectedOltFilter] = useState<string>('all');
  const [probingOltId, setProbingOltId] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(subview);
  }, [subview]);

  // Add / Edit OLT modal state
  const [showOltModal, setShowOltModal] = useState(false);
  const [editingOlt, setEditingOlt] = useState<OLT | null>(null);
  const [oltName, setOltName] = useState('');
  const [oltIp, setOltIp] = useState('');
  const [oltPort, setOltPort] = useState('8001');
  const [oltProtocol, setOltProtocol] = useState<'https' | 'http' | 'snmp'>('https');
  const [oltUsername, setOltUsername] = useState('admin');
  const [oltPassword, setOltPassword] = useState('');
  const [oltModel, setOltModel] = useState('Vsol EPON');
  const [oltFirmware, setOltFirmware] = useState('Auto-Detect');
  const [oltHardware, setOltHardware] = useState('EPON Chassis');
  const [oltSerial, setOltSerial] = useState('');
  const [oltPop, setOltPop] = useState(db.PO[0]?.name || 'Main POP');
  const [oltPorts, setOltPorts] = useState(8);
  const [oltLoc, setOltLoc] = useState('');

  // Add ONU modal state
  const [showAddOnu, setShowAddOnu] = useState(false);
  const [onuMac, setOnuMac] = useState('');
  const [onuClientId, setOnuClientId] = useState(db.CL[0]?.id || '');
  const [onuOltId, setOnuOltId] = useState(db.OL[0]?.id || '');
  const [onuPort, setOnuPort] = useState('PON1');
  const [onuRx, setOnuRx] = useState('-19.4 dBm');
  const [onuStatus, setOnuStatus] = useState<'Online' | 'Offline' | 'LOS'>('Online');

  const olts = db.OL || [];
  const onus = db.ON || [];
  const splitters = db.SP || [];
  const fibers = db.FB || [];
  const cores = db.CR || [];
  const logs = db.LG || [];
  const attackLogs = logs.filter((l) => l.result !== 'Success');

  const openCreateOlt = () => {
    setEditingOlt(null);
    setOltName('');
    setOltIp('');
    setOltPort('8001');
    setOltProtocol('https');
    setOltUsername('admin');
    setOltPassword('');
    setOltModel('Vsol EPON');
    setOltFirmware('Auto-Detect');
    setOltHardware('EPON Chassis');
    setOltSerial('');
    setOltPop(db.PO[0]?.name || 'Main POP');
    setOltPorts(8);
    setOltLoc('');
    setShowOltModal(true);
  };

  const openEditOlt = (olt: OLT) => {
    setEditingOlt(olt);
    setOltName(olt.name);
    setOltIp(olt.ip);
    setOltPort(olt.port || '80');
    setOltProtocol(olt.protocol || 'https');
    setOltUsername(olt.username || 'admin');
    setOltPassword(olt.password || '');
    setOltModel(olt.model || 'Vsol EPON');
    setOltFirmware(olt.firmware || 'Auto-Detect');
    setOltHardware(olt.hardwareVersion || 'EPON Chassis');
    setOltSerial(olt.serial || '');
    setOltPop(olt.pop || db.PO[0]?.name || 'Main POP');
    setOltPorts(olt.ports || 8);
    setOltLoc(olt.loc || '');
    setShowOltModal(true);
  };

  const handleSaveOlt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!oltName.trim() || !oltIp.trim()) {
      onShowToast('OLT Name and IP Address are required.');
      return;
    }

    if (editingOlt) {
      onUpdateDb((prev) => ({
        ...prev,
        OL: prev.OL.map((item) =>
          item.id === editingOlt.id
            ? {
                ...item,
                name: oltName.trim(),
                ip: oltIp.trim(),
                port: oltPort.trim() || '80',
                protocol: oltProtocol,
                username: oltUsername.trim(),
                password: oltPassword,
                model: oltModel.trim(),
                firmware: oltFirmware.trim() || 'Auto-Detect',
                hardwareVersion: oltHardware.trim() || 'EPON Chassis',
                serial: oltSerial.trim(),
                pop: oltPop,
                ports: Number(oltPorts) || 8,
                loc: oltLoc.trim(),
              }
            : item
        ),
      }));
      onShowToast(`OLT ${oltName.trim()} updated!`);
    } else {
      const newOlt: OLT = {
        id: generateId('OL'),
        name: oltName.trim(),
        ip: oltIp.trim(),
        port: oltPort.trim() || '80',
        protocol: oltProtocol,
        username: oltUsername.trim(),
        password: oltPassword,
        model: oltModel.trim(),
        firmware: oltFirmware.trim() || 'Auto-Detect',
        detectedFirmware: 'Auto-Detect',
        hardwareVersion: oltHardware.trim() || 'EPON Chassis',
        serial: oltSerial.trim(),
        macAddress: 'Pending HTTP Poll',
        pop: oltPop,
        ports: Number(oltPorts) || 8,
        status: 'Up',
        loc: oltLoc.trim() || oltPop,
      };

      onUpdateDb((prev) => ({
        ...prev,
        OL: [...prev.OL, newOlt],
      }));
      onShowToast(`OLT ${newOlt.name} added!`);
    }
    setShowOltModal(false);
  };

  const handleProbeOlt = async (olt: OLT) => {
    setProbingOltId(olt.id);
    try {
      const res = await fetch('/api/olt/probe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ip: olt.ip,
          port: olt.port || (olt.protocol === 'https' ? '443' : '80'),
          protocol: olt.protocol || 'https',
        }),
      });
      const data = await res.json();
      const nowTime = new Date().toLocaleTimeString();

      onUpdateDb((prev) => ({
        ...prev,
        OL: prev.OL.map((item) =>
          item.id === olt.id
            ? {
                ...item,
                status: data.reachable ? 'Up' : 'Down',
                detectedFirmware: data.serverHeader || data.title || item.detectedFirmware || 'Auto-Detect',
                lastChecked: nowTime,
                lastError: data.reachable
                  ? `Connected via ${(olt.protocol || 'https').toUpperCase()} [OLT Web Management Interface] (HTTP ${
                      data.statusCode || 200
                    }) · ${data.latencyMs || 0}ms`
                  : data.error || 'OLT host unreachable',
              }
            : item
        ),
      }));

      if (data.reachable) {
        onShowToast(`OLT ${olt.name} reachable (HTTP ${data.statusCode}, ${data.latencyMs}ms)`);
      } else {
        onShowToast(`OLT ${olt.name} unreachable: ${data.error || 'Connection failed'}`);
      }
    } catch (e: any) {
      onShowToast(`Probe error: ${e.message}`);
    } finally {
      setProbingOltId(null);
    }
  };

  const handleDeleteOlt = (olt: OLT) => {
    if (!confirm(`Delete OLT "${olt.name}" (${olt.ip})?`)) return;
    onUpdateDb((prev) => ({
      ...prev,
      OL: prev.OL.filter((o) => o.id !== olt.id),
    }));
    onShowToast(`OLT ${olt.name} removed.`);
  };

  const handleAddOnu = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onuMac.trim()) {
      onShowToast('ONU MAC Address is required.');
      return;
    }
    const targetOlt = olts.find((o) => o.id === (onuOltId || olts[0]?.id));
    const newOnu: ONU = {
      id: generateId('ON'),
      mac: onuMac.trim().toUpperCase(),
      cl: onuClientId,
      olt: targetOlt?.id || onuOltId,
      port: onuPort.trim() || 'PON1',
      rx: onuRx.trim() || '-19.5 dBm',
      status: onuStatus,
    };

    onUpdateDb((prev) => ({
      ...prev,
      ON: [newOnu, ...prev.ON],
      CL: prev.CL.map((c) =>
        c.id === onuClientId
          ? {
              ...c,
              oltName: targetOlt?.name || c.oltName,
              oltIp: targetOlt?.ip || c.oltIp,
              onuPort: newOnu.port,
              onuMac: newOnu.mac,
              onuPower: newOnu.rx,
              onuModel: targetOlt?.model || c.onuModel,
              onuLastUpdate: new Date().toLocaleTimeString(),
            }
          : c
      ),
    }));

    onShowToast(`ONU ${newOnu.mac} registered!`);
    setShowAddOnu(false);
    setOnuMac('');
  };

  const visibleOnus =
    selectedOltFilter === 'all'
      ? onus
      : onus.filter((u) => u.olt === selectedOltFilter);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[var(--tx)]">
            FTTH Optical Network Infrastructure
          </h2>
          <div className="text-xs text-[var(--mu)]">
            Core router, EPON/GPON OLTs, optical splitters, fiber distances and ONU optical power
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={openCreateOlt}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add OLT
          </button>
          <button
            onClick={() => {
              setOnuOltId(olts[0]?.id || '');
              setOnuClientId(db.CL[0]?.id || '');
              setShowAddOnu(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-[var(--bt)] border border-[var(--ln)] hover:border-blue-500/50 text-[var(--tx)] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-600" /> Register ONU
          </button>
        </div>
      </div>

      {/* Navigation Subtabs */}
      <div className="flex gap-1.5 border-b border-[var(--ln)] pb-2 overflow-x-auto">
        {[
          { key: 'dia', label: 'Network Diagram', icon: Share2 },
          { key: 'olt', label: `OLTs (${olts.length})`, icon: Server },
          { key: 'onu', label: `ONUs (${onus.length})`, icon: Cpu },
          { key: 'spl', label: `Splitters (${splitters.length})`, icon: Layers },
          { key: 'fib', label: 'Fiber Distances', icon: Ruler },
          { key: 'core', label: 'Core Color Code', icon: Palette },
          { key: 'logs', label: 'Login Logs', icon: Network },
          { key: 'ulog', label: `Attack Logs (${attackLogs.length})`, icon: ShieldAlert },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === tab.key
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-[var(--mu)] hover:text-[var(--tx)] hover:bg-[var(--bt)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Network Diagram View */}
      {activeTab === 'dia' && (
        <div className="p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
          <h3 className="font-bold text-sm text-[var(--tx)] mb-2">
            Physical Topology Schematic
          </h3>
          <p className="text-xs text-[var(--mu)] mb-4">
            Live hierarchy from MikroTik Core Router ({db.set.mt.host || 'Unconfigured'}) through Distribution OLTs down to Splitters and Customer ONUs
          </p>

          <div className="overflow-x-auto p-4 bg-[var(--bg)] rounded-xl border border-[var(--ln)]">
            <svg
              viewBox="0 0 700 260"
              className="w-full min-w-[550px] text-xs font-sans select-none"
            >
              <rect
                x="255"
                y="12"
                width="190"
                height="36"
                rx="8"
                fill="#2587bd"
              />
              <text x="350" y="34" textAnchor="middle" fill="#fff" fontWeight="bold">
                MikroTik Core ({db.set.mt.host || 'Not Set'})
              </text>

              {olts.length === 0 ? (
                <text x="350" y="135" textAnchor="middle" fill="var(--mu)" fontSize="13">
                  No OLT chassis configured. Click "+ Add OLT" to register your first EPON/GPON OLT.
                </text>
              ) : (
                olts.map((olt, idx) => {
                  const cx = (idx + 0.5) * (700 / Math.max(1, olts.length));
                  const oOnus = onus.filter((u) => u.olt === olt.id);
                  const oSpls = splitters.filter((s) => s.olt === olt.id);
                  return (
                    <g key={olt.id}>
                      <line
                        x1="350"
                        y1="48"
                        x2={cx}
                        y2="90"
                        stroke="#94a3b8"
                        strokeWidth="2"
                        strokeDasharray="4 2"
                      />
                      <rect
                        x={cx - 75}
                        y="90"
                        width="150"
                        height="38"
                        rx="8"
                        fill={olt.status === 'Up' ? '#16a34a' : '#dc2626'}
                      />
                      <text x={cx} y="108" textAnchor="middle" fill="#fff" fontWeight="bold">
                        {olt.name}
                      </text>
                      <text x={cx} y="121" textAnchor="middle" fill="#f0fdf4" fontSize="10">
                        {olt.ip}:{olt.port || '80'} · {olt.status}
                      </text>
                      <line x1={cx} y1="128" x2={cx} y2="170" stroke="#94a3b8" strokeWidth="2" />
                      <rect x={cx - 60} y="170" width="120" height="30" rx="6" fill="#6366f1" />
                      <text x={cx} y="189" textAnchor="middle" fill="#fff" fontWeight="bold">
                        {oSpls.length} Splitters
                      </text>
                      <line x1={cx} y1="200" x2={cx} y2="225" stroke="#94a3b8" strokeWidth="2" />
                      <text x={cx} y="242" textAnchor="middle" fill="var(--tx)" fontWeight="bold">
                        {oOnus.length} Registered ONUs
                      </text>
                    </g>
                  );
                })
              )}
            </svg>
          </div>
        </div>
      )}

      {/* OLT Devices View (Screenshot 7 Organic Mobile/Desktop Card Layout) */}
      {activeTab === 'olt' && (
        <div className="space-y-4">
          {olts.length === 0 ? (
            <div className="p-10 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] text-center space-y-3">
              <Server className="w-10 h-10 text-blue-500/50 mx-auto" />
              <div className="font-bold text-sm text-[var(--tx)]">No OLT Chassis Configured</div>
              <p className="text-xs text-[var(--mu)] max-w-md mx-auto">
                Add your VSOL, Huawei, BDCOM, or C-Data EPON/GPON OLT IP and web/SNMP credentials to monitor live status and manage subscriber ONUs.
              </p>
              <button
                onClick={openCreateOlt}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add OLT Device
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {olts.map((o) => {
                const oltOnus = onus.filter((u) => u.olt === o.id);
                const onlineCount = oltOnus.filter((u) => u.status === 'Online').length;
                const offlineCount = oltOnus.length - onlineCount;
                const vendorShort = (o.model || 'Vsol').split(' ')[0];
                const isUp = o.status === 'Up';
                const protoLabel = (o.protocol || 'https').toUpperCase();

                return (
                  <div
                    key={o.id}
                    className="rounded-3xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs overflow-hidden p-4 space-y-4"
                  >
                    {/* Top Vibrant OLT Status Card */}
                    <div
                      className={`p-4 rounded-2xl text-white shadow-sm ${
                        isUp
                          ? 'bg-gradient-to-br from-[#1d4ed8] via-[#2563eb] to-[#1e40af]'
                          : 'bg-gradient-to-br from-rose-700 via-rose-600 to-red-800'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-2xl bg-white text-blue-700 flex flex-col items-center justify-center shrink-0 font-black text-[10px] shadow-xs">
                            <Server className="w-5 h-5 text-rose-600 mb-0.5" />
                            <span>{vendorShort.toUpperCase()}</span>
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] text-white/85 font-mono truncate">
                              {vendorShort} · {o.ip}:{o.port || '80'}
                            </div>
                            <h3 className="text-lg font-extrabold tracking-tight truncate">
                              {o.name}
                            </h3>
                          </div>
                        </div>

                        <span className="px-2.5 py-1 rounded-full bg-white/20 border border-white/25 text-[10px] font-black tracking-wider uppercase shrink-0">
                          {isUp ? 'OLT ONLINE' : 'OLT OFFLINE'}
                        </span>
                      </div>

                      <div className="mt-4 pt-3 border-t border-white/20">
                        <div className="w-full h-1.5 rounded-full bg-white/25 overflow-hidden mb-2">
                          <div
                            className="h-full bg-white rounded-full transition-all"
                            style={{
                              width: oltOnus.length > 0 ? `${Math.max(8, (onlineCount / oltOnus.length) * 100)}%` : '100%',
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-xs text-white/90 font-semibold tabular-nums">
                          <span>
                            {onlineCount} online · {offlineCount} offline
                          </span>
                          <span>{oltOnus.length} total ONUs</span>
                        </div>
                      </div>
                    </div>

                    {/* View OLT ONU Table CTA Button */}
                    <button
                      onClick={() => {
                        setSelectedOltFilter(o.id);
                        setActiveTab('onu');
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
                    >
                      <List className="w-4 h-4" />
                      <span>View OLT ONU Table &amp; User List ({oltOnus.length})</span>
                    </button>

                    {/* Probe Result / Management Connection Banner */}
                    <div
                      className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                        isUp
                          ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {isUp ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                      )}
                      <div className="leading-relaxed">
                        {o.lastError ||
                          `Configured via ${protoLabel} [OLT Web Management Interface]. Click "Probe Live Status" to test connectivity and refresh telemetry.`}
                      </div>
                    </div>

                    {/* CPU / Memory / Uptime Mini Tiles */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-2.5 rounded-xl bg-[var(--bt)] border border-[var(--ln)]">
                        <span className="text-[10px] font-bold text-[var(--mu)] block">CPU</span>
                        <span className="text-xs font-black text-blue-600 font-mono">
                          {o.cpu || '--'}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[var(--bt)] border border-[var(--ln)]">
                        <span className="text-[10px] font-bold text-[var(--mu)] block">Memory</span>
                        <span className="text-xs font-black text-amber-600 font-mono">
                          {o.memory || '--'}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[var(--bt)] border border-[var(--ln)]">
                        <span className="text-[10px] font-bold text-[var(--mu)] block">Uptime</span>
                        <span className="text-xs font-black text-emerald-600 font-mono truncate block">
                          {o.uptime || '--'}
                        </span>
                      </div>
                    </div>

                    {/* DEVICE DETAILS Table */}
                    <div className="space-y-1.5 pt-1">
                      <div className="text-[11px] font-black text-blue-600 uppercase tracking-wider mb-2">
                        DEVICE DETAILS
                      </div>
                      {[
                        { label: 'Connection', value: `${protoLabel} Live (${vendorShort})` },
                        { label: 'Firmware Version', value: o.firmware || 'Auto-Detect' },
                        { label: 'Detected Firmware', value: o.detectedFirmware || 'Auto-Detect' },
                        { label: 'Serial Number', value: o.serial || '—' },
                        { label: 'Hardware Version', value: o.hardwareVersion || 'EPON Chassis' },
                        { label: 'MAC Address', value: o.macAddress || 'Pending HTTP Poll' },
                        { label: 'Device Model', value: o.model || 'Vsol EPON' },
                      ].map((row) => (
                        <div
                          key={row.label}
                          className="flex items-center justify-between py-1.5 border-b border-[var(--ln)]/60 last:border-b-0 text-xs"
                        >
                          <span className="text-[var(--mu)]">{row.label}</span>
                          <span className="font-bold text-[var(--tx)] font-mono text-right truncate max-w-[60%]">
                            {row.value}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Card Action Footer */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--ln)]">
                      <button
                        onClick={() => handleProbeOlt(o)}
                        disabled={probingOltId === o.id}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${probingOltId === o.id ? 'animate-spin' : ''}`} />
                        <span>{probingOltId === o.id ? 'Probing...' : 'Probe Live Status'}</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => openEditOlt(o)}
                          className="px-2.5 py-1.5 rounded-xl bg-[var(--bt)] border border-[var(--ln)] hover:border-blue-500/50 text-[var(--tx)] font-bold text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          onClick={() => handleDeleteOlt(o)}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 font-bold text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ONU List Table */}
      {activeTab === 'onu' && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm text-[var(--tx)]">
                Customer ONUs &amp; Optical Power
              </h3>
              <div className="text-[11px] text-[var(--mu)]">
                Showing {visibleOnus.length} registered ONU endpoints
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedOltFilter}
                onChange={(e) => setSelectedOltFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] text-xs font-semibold outline-none"
              >
                <option value="all">All OLT Chassis ({onus.length})</option>
                {olts.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({onus.filter((u) => u.olt === o.id).length})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                  <th className="py-2 px-3">MAC Address</th>
                  <th className="py-2 px-3">Subscriber Bill ID</th>
                  <th className="py-2 px-3">Connected OLT</th>
                  <th className="py-2 px-3">PON Port</th>
                  <th className="py-2 px-3">Optical Rx Power</th>
                  <th className="py-2 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ln)]">
                {visibleOnus.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[var(--mu)]">
                      No ONU records found. Click "+ Register ONU" to link an ONU to a subscriber.
                    </td>
                  </tr>
                ) : (
                  visibleOnus.map((u) => {
                    const client = db.CL.find((c) => c.id === u.cl);
                    const rxNum = parseFloat(u.rx);
                    const isPowerGood = !isNaN(rxNum) && rxNum >= -25 && rxNum <= -12;
                    return (
                      <tr key={u.id} className="hover:bg-[var(--bt)]/50">
                        <td className="py-2.5 px-3 font-mono font-bold text-blue-600 dark:text-blue-400">
                          {u.mac}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-bold text-[var(--tx)]">{u.cl || 'Unlinked'}</span>
                          {client && <span className="text-[var(--mu)] ml-1">({client.name})</span>}
                        </td>
                        <td className="py-2.5 px-3">
                          {olts.find((o) => o.id === u.olt)?.name || u.olt || '—'}
                        </td>
                        <td className="py-2.5 px-3 font-mono">{u.port}</td>
                        <td className="py-2.5 px-3 font-mono font-bold">
                          <span className={isPowerGood ? 'text-emerald-600' : 'text-amber-600'}>
                            {u.rx}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span
                            className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                              u.status === 'Online'
                                ? 'bg-emerald-500/15 text-emerald-600'
                                : 'bg-rose-500/15 text-rose-600'
                            }`}
                          >
                            {u.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Splitters Table */}
      {activeTab === 'spl' && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
          <h3 className="font-bold text-sm text-[var(--tx)] mb-3">PLC Optical Splitters</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                  <th className="py-2 px-3">Splitter ID</th>
                  <th className="py-2 px-3">Splitting Ratio</th>
                  <th className="py-2 px-3">Parent OLT</th>
                  <th className="py-2 px-3">Physical Location</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ln)]">
                {splitters.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-[var(--mu)]">
                      No optical splitters recorded yet.
                    </td>
                  </tr>
                ) : (
                  splitters.map((s) => (
                    <tr key={s.id} className="hover:bg-[var(--bt)]/50">
                      <td className="py-2.5 px-3 font-bold text-[var(--tx)]">{s.name}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-purple-600">{s.ratio}</td>
                      <td className="py-2.5 px-3">
                        {olts.find((o) => o.id === s.olt)?.name || s.olt}
                      </td>
                      <td className="py-2.5 px-3 text-[var(--mu)]">{s.loc}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Fiber Distances Table */}
      {activeTab === 'fib' && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
          <h3 className="font-bold text-sm text-[var(--tx)] mb-3">Optical Fiber Cable Spans</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                  <th className="py-2 px-3">Origin (From)</th>
                  <th className="py-2 px-3">Destination (To)</th>
                  <th className="py-2 px-3">Distance (Meters)</th>
                  <th className="py-2 px-3">Fiber Specification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ln)]">
                {fibers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-[var(--mu)]">
                      No fiber cable span records found.
                    </td>
                  </tr>
                ) : (
                  fibers.map((f) => (
                    <tr key={f.id} className="hover:bg-[var(--bt)]/50">
                      <td className="py-2.5 px-3 font-bold text-[var(--tx)]">{f.from}</td>
                      <td className="py-2.5 px-3 font-bold text-[var(--tx)]">{f.to}</td>
                      <td className="py-2.5 px-3 font-mono font-bold">{f.dist} m</td>
                      <td className="py-2.5 px-3">{f.type}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Core Color Chart Table */}
      {activeTab === 'core' && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
          <h3 className="font-bold text-sm text-[var(--tx)] mb-3">
            TIA-598 Optical Fiber Core Color Standardization
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                  <th className="py-2 px-3">Cable Group</th>
                  <th className="py-2 px-3">Core No</th>
                  <th className="py-2 px-3">Color Identifier</th>
                  <th className="py-2 px-3">Allocated Service / PON</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ln)]">
                {cores.map((c) => (
                  <tr key={c.id} className="hover:bg-[var(--bt)]/50">
                    <td className="py-2.5 px-3 font-bold">{c.cable}</td>
                    <td className="py-2.5 px-3 font-mono">Core #{c.core}</td>
                    <td className="py-2.5 px-3 font-bold">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="w-3 h-3 rounded-full border border-slate-300"
                          style={{ backgroundColor: c.color.toLowerCase() }}
                        />
                        <span>{c.color}</span>
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-[var(--mu)]">{c.use}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Login and Attack Logs */}
      {(activeTab === 'logs' || activeTab === 'ulog') && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
          <h3 className="font-bold text-sm text-[var(--tx)] mb-3">
            {activeTab === 'ulog' ? 'Security Attack & Failed Authentication Logs' : 'System Login Logs'}
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--ln)] text-[var(--mu)] text-[11px]">
                  <th className="py-2 px-3">Timestamp</th>
                  <th className="py-2 px-3">User Identifier</th>
                  <th className="py-2 px-3">Account Type</th>
                  <th className="py-2 px-3 text-right">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ln)]">
                {(activeTab === 'ulog' ? attackLogs : logs).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-[var(--mu)]">
                      No logs recorded.
                    </td>
                  </tr>
                ) : (
                  (activeTab === 'ulog' ? attackLogs : logs).slice(0, 30).map((log) => (
                    <tr key={log.id} className="hover:bg-[var(--bt)]/50">
                      <td className="py-2.5 px-3 font-mono">{log.time}</td>
                      <td className="py-2.5 px-3 font-bold text-[var(--tx)]">{log.user}</td>
                      <td className="py-2.5 px-3 uppercase text-[10px] font-semibold">
                        {log.type}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span
                          className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                            log.result === 'Success'
                              ? 'bg-emerald-500/15 text-emerald-600'
                              : 'bg-rose-500/15 text-rose-600'
                          }`}
                        >
                          {log.result}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit OLT Modal */}
      {showOltModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--cd)] w-full max-w-lg rounded-2xl p-5 border border-[var(--ln)] shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ln)] mb-4">
              <h3 className="font-extrabold text-sm text-[var(--tx)]">
                {editingOlt ? `Edit OLT — ${editingOlt.name}` : 'Add OLT Device'}
              </h3>
              <button
                onClick={() => setShowOltModal(false)}
                className="text-[var(--mu)] hover:text-[var(--tx)] p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveOlt} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-[var(--mu)] uppercase mb-1">
                    OLT Name *
                  </label>
                  <input
                    type="text"
                    value={oltName}
                    onChange={(e) => setOltName(e.target.value)}
                    placeholder="e.g. Core-Vsol-01"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[var(--mu)] uppercase mb-1">
                    Device Model
                  </label>
                  <input
                    type="text"
                    value={oltModel}
                    onChange={(e) => setOltModel(e.target.value)}
                    placeholder="Vsol EPON"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[var(--mu)] uppercase mb-1">
                    Management IP *
                  </label>
                  <input
                    type="text"
                    value={oltIp}
                    onChange={(e) => setOltIp(e.target.value)}
                    placeholder="e.g. 103.199.108.218"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[var(--mu)] uppercase mb-1">
                    Web/API Port
                  </label>
                  <input
                    type="text"
                    value={oltPort}
                    onChange={(e) => setOltPort(e.target.value)}
                    placeholder="8001"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[var(--mu)] uppercase mb-1">
                    Protocol
                  </label>
                  <select
                    value={oltProtocol}
                    onChange={(e) => setOltProtocol(e.target.value as 'https' | 'http' | 'snmp')}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none"
                  >
                    <option value="https">HTTPS</option>
                    <option value="http">HTTP</option>
                    <option value="snmp">SNMP</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[var(--mu)] uppercase mb-1">
                    Firmware Version
                  </label>
                  <input
                    type="text"
                    value={oltFirmware}
                    onChange={(e) => setOltFirmware(e.target.value)}
                    placeholder="Auto-Detect"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[var(--mu)] uppercase mb-1">
                    Username
                  </label>
                  <input
                    type="text"
                    value={oltUsername}
                    onChange={(e) => setOltUsername(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[var(--mu)] uppercase mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    value={oltPassword}
                    onChange={(e) => setOltPassword(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[var(--mu)] uppercase mb-1">
                    Serial Number
                  </label>
                  <input
                    type="text"
                    value={oltSerial}
                    onChange={(e) => setOltSerial(e.target.value)}
                    placeholder="e.g. VSOL-AF6372"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[var(--mu)] uppercase mb-1">
                    PON Ports
                  </label>
                  <input
                    type="number"
                    value={oltPorts}
                    onChange={(e) => setOltPorts(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowOltModal(false)}
                  className="px-4 py-2 rounded-xl bg-[var(--bt)] text-[var(--tx)] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                >
                  {editingOlt ? 'Update OLT' : 'Save OLT'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Register ONU Modal */}
      {showAddOnu && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--cd)] w-full max-w-md rounded-2xl p-5 border border-[var(--ln)] shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ln)] mb-4">
              <h3 className="font-extrabold text-sm text-[var(--tx)]">
                Register Customer ONU
              </h3>
              <button
                onClick={() => setShowAddOnu(false)}
                className="text-[var(--mu)] hover:text-[var(--tx)] p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddOnu} className="space-y-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-[var(--mu)] uppercase mb-1">
                  ONU MAC Address *
                </label>
                <input
                  type="text"
                  value={onuMac}
                  onChange={(e) => setOnuMac(e.target.value)}
                  placeholder="AA:BB:CC:DD:EE:FF"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-[var(--mu)] uppercase mb-1">
                  Subscriber
                </label>
                <select
                  value={onuClientId}
                  onChange={(e) => setOnuClientId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none"
                >
                  <option value="">— Select Subscriber —</option>
                  {db.CL.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.id})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-[var(--mu)] uppercase mb-1">
                    Parent OLT
                  </label>
                  <select
                    value={onuOltId}
                    onChange={(e) => setOnuOltId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none"
                  >
                    <option value="">— Select OLT —</option>
                    {olts.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-[var(--mu)] uppercase mb-1">
                    PON Port
                  </label>
                  <input
                    type="text"
                    value={onuPort}
                    onChange={(e) => setOnuPort(e.target.value)}
                    placeholder="PON1"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-[var(--mu)] uppercase mb-1">
                    Optical Rx Power
                  </label>
                  <input
                    type="text"
                    value={onuRx}
                    onChange={(e) => setOnuRx(e.target.value)}
                    placeholder="-19.4 dBm"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] font-mono outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-[var(--mu)] uppercase mb-1">
                    Status
                  </label>
                  <select
                    value={onuStatus}
                    onChange={(e) => setOnuStatus(e.target.value as 'Online' | 'Offline' | 'LOS')}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--ln)] bg-[var(--bg)] text-[var(--tx)] outline-none"
                  >
                    <option value="Online">Online</option>
                    <option value="Offline">Offline</option>
                    <option value="LOS">LOS</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddOnu(false)}
                  className="px-4 py-2 rounded-xl bg-[var(--bt)] text-[var(--tx)] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  Register ONU
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

