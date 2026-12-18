import React, { useState } from 'react';
import { Client, DatabaseState } from '../../types';
import { addDays, T0 } from '../../data/seed';
import {
  ChevronLeft,
  ChevronRight,
  BarChart2,
  HardDriveDownload,
  HardDriveUpload,
  Clock,
} from 'lucide-react';

interface ClientUsageProps {
  client: Client;
  db: DatabaseState;
}

type Mode = 'daily' | 'weekly' | 'monthly';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const ClientUsage: React.FC<ClientUsageProps> = ({ client, db }) => {
  const [mode, setMode] = useState<Mode>('daily');
  const [offset, setOffset] = useState<number>(0);

  const getUsage = (dateStr: string): [number, number] => {
    if (db.USG?.[client.user]?.[dateStr]) {
      return db.USG[client.user][dateStr];
    }
    if (dateStr === T0 && (client.rxBytes || client.txBytes)) {
      return [
        Math.round(((client.rxBytes || 0) / (1024 * 1024)) * 100) / 100,
        Math.round(((client.txBytes || 0) / (1024 * 1024)) * 100) / 100,
      ];
    }
    return [0, 0];
  };

  const getMinutes = (dateStr: string): number => {
    const stored = db.USG_MIN?.[client.user]?.[dateStr];
    if (typeof stored === 'number') return stored;
    if (dateStr === T0 && client.sessionMinutes) return client.sessionMinutes;
    return 0;
  };

  const computeBuckets = () => {
    const rawBuckets: Array<{ label: string; days: string[]; periodName: string }> = [];

    if (mode === 'daily') {
      for (let i = 29; i >= 0; i--) {
        const d = addDays(T0, -i - offset * 30);
        rawBuckets.push({
          label: d.slice(8),
          days: [d],
          periodName: new Date(d + 'T12:00:00').toDateString().slice(0, 15),
        });
      }
    } else if (mode === 'weekly') {
      for (let i = 11; i >= 0; i--) {
        const endDay = -i * 7 - offset * 84;
        const ds: string[] = [];
        for (let j = 6; j >= 0; j--) {
          ds.push(addDays(T0, endDay - j));
        }
        rawBuckets.push({
          label: 'W' + (12 - i),
          days: ds,
          periodName: `${ds[0].slice(5)} → ${ds[6].slice(5)}`,
        });
      }
    } else {
      // Monthly
      for (let i = 11; i >= 0; i--) {
        const d = new Date();
        d.setDate(1);
        d.setMonth(d.getMonth() - i - offset * 12);
        const y = d.getFullYear();
        const mo = d.getMonth() + 1;
        const lastDay = new Date(y, mo, 0).getDate();
        const ds: string[] = [];
        for (let j = 1; j <= lastDay; j++) {
          ds.push(`${y}-${String(mo).padStart(2, '0')}-${String(j).padStart(2, '0')}`);
        }
        rawBuckets.push({
          label: MONTH_NAMES[mo - 1],
          days: ds,
          periodName: `${MONTH_NAMES[mo - 1]} ${y}`,
        });
      }
    }

    return rawBuckets.map((b) => {
      let download = 0;
      let upload = 0;
      let minutes = 0;
      b.days.forEach((day) => {
        const [dn, up] = getUsage(day);
        download += dn;
        upload += up;
        minutes += getMinutes(day);
      });
      return {
        label: b.label,
        name: b.periodName,
        download,
        upload,
        total: download + upload,
        minutes: Math.round(minutes),
      };
    });
  };

  const buckets = computeBuckets();
  const totalDownload = buckets.reduce((acc, b) => acc + b.download, 0);
  const totalUpload = buckets.reduce((acc, b) => acc + b.upload, 0);
  const grandTotal = totalDownload + totalUpload;
  const totalMinutes = buckets.reduce((acc, b) => acc + b.minutes, 0);
  const maxUsage = Math.max(1, ...buckets.map((b) => b.total));

  const formatMb = (mb: number) => {
    if (mb >= 1024) return (mb / 1024).toFixed(2) + ' GB';
    return mb.toFixed(1) + ' MB';
  };

  const formatMinutes = (mins: number) => {
    const m = Math.round(mins);
    const hrs = Math.floor(m / 60);
    const rem = m % 60;
    return hrs > 0 ? `${m} min (${hrs}h ${rem}m)` : `${m} min`;
  };

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[var(--tx)]">
            Bandwidth &amp; Time Usage History ({mode === 'daily' ? 'Last 30 Days' : mode})
          </h2>
          <div className="text-xs text-[var(--mu)]">
            Subscriber: <b className="text-[var(--tx)]">{client.name}</b> ({client.pkg}) · Real-time MB &amp; Connected Minutes
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Mode switch */}
          <div className="flex bg-[var(--bt)] p-1 rounded-xl border border-[var(--ln)]">
            {(['daily', 'weekly', 'monthly'] as Mode[]).map((m) => (
              <button
                key={m}
                onClick={() => {
                  setMode(m);
                  setOffset(0);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold capitalize transition-all cursor-pointer ${
                  mode === m
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-[var(--mu)] hover:text-[var(--tx)]'
                }`}
              >
                {m === 'daily' ? '30 Days' : m}
              </button>
            ))}
          </div>

          {/* Offset pager */}
          <div className="flex items-center gap-1 bg-[var(--bt)] p-1 rounded-xl border border-[var(--ln)]">
            <button
              onClick={() => setOffset((prev) => prev + 1)}
              className="p-1 rounded-lg hover:bg-[var(--cd)] text-[var(--tx)] transition-colors cursor-pointer"
              title="Earlier"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-semibold px-1.5 text-[var(--mu)]">
              {offset === 0 ? 'Current' : `-${offset}`}
            </span>
            <button
              onClick={() => setOffset((prev) => Math.max(0, prev - 1))}
              disabled={offset === 0}
              className={`p-1 rounded-lg transition-colors ${
                offset === 0
                  ? 'text-slate-300 dark:text-slate-700 cursor-not-allowed'
                  : 'hover:bg-[var(--cd)] text-[var(--tx)] cursor-pointer'
              }`}
              title="Later"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 4 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/20 text-[var(--tx)]">
          <div className="flex items-center gap-2 text-xs font-bold text-blue-600 dark:text-blue-400 mb-1">
            <HardDriveDownload className="w-4 h-4" />
            DOWNLOADED
          </div>
          <div className="text-xl font-extrabold text-[var(--tx)] tabular-nums">{formatMb(totalDownload)}</div>
          <div className="text-[11px] text-[var(--mu)] mt-0.5">
            {totalDownload.toFixed(1)} MB total received
          </div>
        </div>

        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[var(--tx)]">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-600 dark:text-amber-400 mb-1">
            <HardDriveUpload className="w-4 h-4" />
            UPLOADED
          </div>
          <div className="text-xl font-extrabold text-[var(--tx)] tabular-nums">{formatMb(totalUpload)}</div>
          <div className="text-[11px] text-[var(--mu)] mt-0.5">
            {totalUpload.toFixed(1)} MB total sent
          </div>
        </div>

        <div className="p-4 rounded-xl bg-purple-500/10 border border-purple-500/20 text-[var(--tx)]">
          <div className="flex items-center gap-2 text-xs font-bold text-purple-600 dark:text-purple-400 mb-1">
            <BarChart2 className="w-4 h-4" />
            TOTAL BANDWIDTH
          </div>
          <div className="text-xl font-extrabold text-[var(--tx)] tabular-nums">{formatMb(grandTotal)}</div>
          <div className="text-[11px] text-[var(--mu)] mt-0.5">
            {grandTotal.toFixed(1)} MB combined
          </div>
        </div>

        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[var(--tx)]">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400 mb-1">
            <Clock className="w-4 h-4" />
            ACTIVE TIME
          </div>
          <div className="text-lg font-extrabold text-[var(--tx)] tabular-nums">{formatMinutes(totalMinutes)}</div>
          <div className="text-[11px] text-[var(--mu)] mt-0.5">
            {totalMinutes > 0 ? `${(grandTotal / totalMinutes).toFixed(2)} MB/min avg` : 'Connected minutes'}
          </div>
        </div>
      </div>

      {/* Dual Bar Chart */}
      <div className="p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-sm text-[var(--tx)]">Usage Chart</h3>
          <div className="flex items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-[#2587bd]" />
              <span className="text-[var(--mu)]">Download</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-[#f59e0b]" />
              <span className="text-[var(--mu)]">Upload</span>
            </div>
          </div>
        </div>

        <div className="h-44 flex items-end gap-1.5 sm:gap-2 pt-6 border-b border-[var(--ln)] pb-2 px-1">
          {buckets.map((b, idx) => {
            const dnHeight = (b.download / maxUsage) * 120;
            const upHeight = (b.upload / maxUsage) * 120;
            return (
              <div
                key={idx}
                className="flex-1 flex flex-col justify-end items-center h-full group relative cursor-pointer"
              >
                {/* Tooltip */}
                <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute -top-14 z-20 bg-slate-900 text-white text-[10px] px-2.5 py-1.5 rounded-md shadow-md whitespace-nowrap transition-opacity">
                  <div className="font-bold">{b.name}</div>
                  <div>
                    ↓ {formatMb(b.download)} · ↑ {formatMb(b.upload)}
                  </div>
                  <div className="text-emerald-400 font-semibold">⏱ {b.minutes} min</div>
                </div>

                <div className="w-full max-w-[18px] flex flex-col justify-end items-center">
                  <div
                    style={{ height: `${upHeight}px` }}
                    className="w-full bg-[#f59e0b] rounded-t-xs transition-all hover:brightness-110"
                  />
                  <div
                    style={{ height: `${dnHeight}px` }}
                    className="w-full bg-[#2587bd] transition-all hover:brightness-110"
                  />
                </div>
                <span className="text-[9px] text-[var(--mu)] font-medium mt-1.5 truncate">
                  {b.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Breakdown Table */}
      <div className="p-5 rounded-2xl bg-[var(--cd)] border border-[var(--ln)] shadow-xs">
        <h3 className="font-bold text-sm text-[var(--tx)] mb-3 uppercase tracking-wide">
          {mode === 'daily' ? 'Last 30 Days' : mode} Breakdown
        </h3>
        {buckets.every((b) => b.total === 0 && b.minutes === 0) ? (
          <div className="py-6 text-center text-xs text-[var(--mu)]">
            No MikroTik traffic or session time logged in this window yet.
          </div>
        ) : (
          <div className="divide-y divide-[var(--ln)]">
            {buckets
              .filter((b) => b.total > 0 || b.minutes > 0)
              .reverse()
              .map((b, idx) => (
                <div key={idx} className="py-2.5 flex items-center justify-between text-xs gap-2">
                  <div>
                    <div className="font-bold text-[var(--tx)]">{b.name}</div>
                    <div className="text-[10px] text-[var(--mu)] mt-0.5">
                      ↓ {formatMb(b.download)} · ↑ {formatMb(b.upload)} ·{' '}
                      <span className="text-emerald-500 font-semibold">⏱ {b.minutes} min</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-extrabold text-[var(--tx)] text-sm tabular-nums">
                      {formatMb(b.total)}
                    </div>
                    <div className="text-[10px] text-[var(--mu)] tabular-nums">
                      {b.total.toFixed(1)} MB
                    </div>
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
};
