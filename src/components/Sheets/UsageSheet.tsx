import React, { useState, useEffect } from 'react';
import { BottomSheet } from './BottomSheet.tsx';
import { GoogleAvatar } from '../Common/GoogleAvatar.tsx';
import type { ModelOption, SystemVitals, WorkerProfile, WorkerUsage } from '../../types/telemetry.ts';
import { fetchModels, fetchWorkerUsage } from '../../services/api.ts';
import { ChevronLeft, ChevronDown, RefreshCw } from 'lucide-react';

interface UsageSheetProps {
  isOpen: boolean;
  onClose: () => void;
  vitals: SystemVitals | null;
  workers: WorkerProfile[];
  initialWorkerId?: string;
  onRefresh?: () => void;
}

export const UsageSheet: React.FC<UsageSheetProps> = ({
  isOpen,
  onClose,
  vitals,
  workers,
  initialWorkerId,
  onRefresh
}) => {
  const defaultWorker = initialWorkerId || workers.find((w) => w.authenticated)?.id || workers[0]?.id || 'agy01';
  const [activeSegment, setActiveSegment] = useState<'quota' | 'system'>('quota');
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>(defaultWorker);
  const [usageData, setUsageData] = useState<WorkerUsage | null>(null);
  const [cliModels, setCliModels] = useState<ModelOption[]>([]);
  const [loadingUsage, setLoadingUsage] = useState(false);

  const cleanEmail = (email?: string) => (email && email !== '-' ? email : 'Belum login');

  useEffect(() => {
    if (initialWorkerId) {
      setSelectedWorkerId(initialWorkerId);
    } else if (!workers.some((w) => w.id === selectedWorkerId) && workers.length > 0) {
      const next = workers.find((w) => w.authenticated)?.id || workers[0].id;
      setSelectedWorkerId(next);
    }
  }, [initialWorkerId, workers]);

  const loadUsage = (id: string, refresh = false) => {
    if (!id) return;
    setLoadingUsage(true);
    Promise.allSettled([fetchWorkerUsage(id, refresh), fetchModels(refresh, id)])
      .then(([usageRes, modelsRes]) => {
        setUsageData(usageRes.status === 'fulfilled' ? usageRes.value : null);
        if (modelsRes.status === 'fulfilled') {
          setCliModels(modelsRes.value);
        }
      })
      .finally(() => {
        setLoadingUsage(false);
      });
  };

  useEffect(() => {
    if (isOpen) {
      loadUsage(selectedWorkerId);
    }
  }, [isOpen, selectedWorkerId]);

  const handleSelectAccount = (id: string) => {
    setSelectedWorkerId(id);
    loadUsage(id);
  };

  const formatUptime = (seconds: number) => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${mins}m`;
    return `${mins}m`;
  };

  const formatBytes = (bytes: number) => {
    if (!bytes || isNaN(bytes)) return '0.0 GB';
    const gb = bytes / (1024 * 1024 * 1024);
    return `${gb.toFixed(1)} GB`;
  };

  const CircularRing: React.FC<{ percent: number | null; color?: string; size?: number }> = ({
    percent,
    color = '#10b981',
    size = 18
  }) => {
    if (percent === null || isNaN(percent)) {
      return <span className="text-zinc-500 text-xs font-mono">—</span>;
    }
    const radius = 7;
    const circumference = 2 * Math.PI * radius;
    const clamped = Math.max(0, Math.min(100, percent));
    const strokeDashoffset = circumference - (clamped / 100) * circumference;

    return (
      <svg width={size} height={size} viewBox="0 0 20 20" className="rotate-[-90deg]">
        <circle
          cx="10"
          cy="10"
          r={radius}
          stroke="#262836"
          strokeWidth="2.5"
          fill="none"
        />
        <circle
          cx="10"
          cy="10"
          r={radius}
          stroke={color}
          strokeWidth="2.5"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          fill="none"
        />
      </svg>
    );
  };

  const selectedWorkerObj = workers.find((w) => w.id === selectedWorkerId);
  const memPct = Math.round(vitals?.memory?.percent || 0);
  const diskPct = Math.round(vitals?.disk?.percent || 0);
  const cpuPct = Math.min(100, Math.round(((vitals?.cpu?.load1 || 0) / (vitals?.cpu?.cores || 2)) * 100));

  const geminiWeeklyLeft = usageData?.gemini?.weeklyPercentLeft !== undefined ? usageData.gemini.weeklyPercentLeft : null;
  const geminiWeeklyReset = usageData?.gemini?.weeklyReset || '—';
  const geminiFiveHourLeft = usageData?.gemini?.fiveHourPercentLeft !== undefined ? usageData.gemini.fiveHourPercentLeft : null;
  const geminiFiveHourReset = usageData?.gemini?.fiveHourReset || '—';

  const claudeAvailable = usageData?.claudeGpt?.available !== false;
  const claudeWeeklyLeft = usageData?.claudeGpt?.weeklyPercentLeft !== undefined ? usageData.claudeGpt.weeklyPercentLeft : null;
  const claudeWeeklyReset =
    !claudeAvailable && usageData
      ? 'Paket Pro'
      : usageData?.claudeGpt?.weeklyReset || '—';
  const claudeFiveHourDisabled = Boolean(usageData?.claudeGpt?.fiveHourDisabled);
  const claudeFiveHourLeft =
    !claudeFiveHourDisabled && usageData?.claudeGpt?.fiveHourPercentLeft !== undefined
      ? usageData.claudeGpt.fiveHourPercentLeft
      : null;
  const claudeFiveHourReset = claudeFiveHourDisabled
    ? 'Ikut weekly (limit habis)'
    : !claudeAvailable && usageData
    ? 'Paket Pro'
    : usageData?.claudeGpt?.fiveHourReset || '—';

  const ringColorFor = (pct: number | null) => {
    if (pct === null || isNaN(pct)) return '#52525b';
    if (pct <= 25) return '#f59e0b';
    if (pct <= 50) return '#eab308';
    return '#10b981';
  };

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose}>
      <div className="space-y-4 pb-2">
        <div className="flex items-center justify-between pb-2 border-b border-[#1f212d]">
          <button
            onClick={onClose}
            className="flex items-center gap-1.5 text-zinc-100 font-semibold text-sm hover:text-white transition-colors -ml-1"
          >
            <ChevronLeft className="w-5 h-5 stroke-[2.2]" />
            <span>Usage</span>
          </button>

          <div className="flex items-center gap-2">
            <div className="flex p-0.5 rounded-lg bg-[#14151e] border border-[#262835]">
              <button
                onClick={() => setActiveSegment('quota')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  activeSegment === 'quota'
                    ? 'bg-[#222434] text-white shadow-xs'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Antigravity
              </button>
              <button
                onClick={() => setActiveSegment('system')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  activeSegment === 'system'
                    ? 'bg-[#222434] text-white shadow-xs'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                VPS Monitor
              </button>
            </div>

            <button
              onClick={() => {
                loadUsage(selectedWorkerId, true);
                onRefresh?.();
              }}
              className="p-1 rounded-md text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
              title="Segarkan"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingUsage ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {activeSegment === 'quota' ? (
          <div className="space-y-4 px-0.5">
            <div className="space-y-1.5">
              <span className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wider block">
                Pilih Akun Worker
              </span>
              <div className="relative">
                <select
                  value={selectedWorkerId}
                  onChange={(e) => handleSelectAccount(e.target.value)}
                  className="w-full appearance-none bg-[#141520] hover:bg-[#1a1b2a] border border-[#27293a] text-zinc-100 text-xs font-bold font-mono rounded-xl px-3 py-2 pr-8 cursor-pointer focus:outline-none focus:border-blue-500 transition-colors shadow-inner"
                >
                  {workers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.id.toUpperCase()} • {w.daemonActive ? 'Online' : 'Offline'} — {cleanEmail(w.email)}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-[#12131c] border border-[#232536] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <GoogleAvatar
                  picture={selectedWorkerObj?.authenticated ? selectedWorkerObj?.picture : undefined}
                  id={selectedWorkerId}
                  email={
                    selectedWorkerObj?.authenticated
                      ? usageData?.email || selectedWorkerObj?.email
                      : ''
                  }
                  sizeClassName="w-8 h-8 rounded-xl"
                  iconSizeClassName="w-4 h-4"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-zinc-100 uppercase">
                      {selectedWorkerId}
                    </span>
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded-full font-medium ${
                        selectedWorkerObj?.daemonActive
                          ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-800'
                          : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {selectedWorkerObj?.daemonActive ? 'Online' : 'Offline'}
                    </span>
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded-full font-mono ${
                        usageData?.source === 'cloud_code'
                          ? 'bg-blue-950/70 text-blue-300 border border-blue-800/70'
                          : 'bg-zinc-800/80 text-zinc-400'
                      }`}
                    >
                      {usageData?.source === 'cloud_code'
                        ? 'Live API'
                        : usageData?.source === 'unavailable'
                        ? 'Limit/Err'
                        : 'No Auth'}
                    </span>
                  </div>
                  <div className="text-[10px] text-zinc-400 truncate mt-0.5">
                    {selectedWorkerObj?.authenticated
                      ? cleanEmail(usageData?.email || selectedWorkerObj?.email)
                      : 'Belum login'}
                  </div>
                </div>
              </div>

              {usageData?.gemini && (
                <div className="text-right shrink-0">
                  <div className="text-xs font-mono font-bold text-zinc-200">
                    {(usageData.gemini.totalTokens || 0) > 0
                      ? `${Math.round((usageData.gemini.totalTokens || 0) / 1000)}k tok`
                      : (usageData.gemini.totalSteps || 0).toLocaleString()}
                  </div>
                  <div className="text-[9px] text-zinc-500">
                    {(usageData.gemini.totalTokens || 0) > 0
                      ? `${usageData.gemini.totalSteps || 0} turn`
                      : 'Turn'}
                  </div>
                </div>
              )}
            </div>

            {usageData?.error && (
              <div className="px-3 py-2 rounded-xl bg-amber-950/40 border border-amber-800/50 text-[11px] font-mono text-amber-300">
                {usageData.error}
              </div>
            )}

            <div className="space-y-3 pt-1">
              <h3 className="text-xs font-semibold text-zinc-100 tracking-tight">
                Gemini
              </h3>

              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs text-zinc-300">Weekly</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5 font-mono">{geminiWeeklyReset}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-zinc-100 font-mono">
                      {geminiWeeklyLeft !== null ? `${geminiWeeklyLeft}%` : '—'}
                    </span>
                    <CircularRing percent={geminiWeeklyLeft} color={ringColorFor(geminiWeeklyLeft)} />
                  </div>
                </div>

                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs text-zinc-300">5h</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5 font-mono">{geminiFiveHourReset}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-zinc-100 font-mono">
                      {geminiFiveHourLeft !== null ? `${geminiFiveHourLeft}%` : '—'}
                    </span>
                    <CircularRing percent={geminiFiveHourLeft} color={ringColorFor(geminiFiveHourLeft)} />
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-[#1a1c26]">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-100 tracking-tight">
                  Claude / GPT
                </h3>
                {usageData && !claudeAvailable && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-800/80 text-zinc-400 border border-zinc-700/60">
                    Paket Pro
                  </span>
                )}
              </div>

              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs text-zinc-300">Weekly</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5 font-mono">{claudeWeeklyReset}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-zinc-100 font-mono">
                      {claudeWeeklyLeft !== null ? `${claudeWeeklyLeft}%` : '—'}
                    </span>
                    <CircularRing percent={claudeWeeklyLeft} color={ringColorFor(claudeWeeklyLeft)} />
                  </div>
                </div>

                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs text-zinc-300">5h</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5 font-mono">{claudeFiveHourReset}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-semibold font-mono ${claudeFiveHourDisabled ? 'text-amber-400' : 'text-zinc-100'}`}>
                      {claudeFiveHourDisabled ? 'Terkunci' : claudeFiveHourLeft !== null ? `${claudeFiveHourLeft}%` : '—'}
                    </span>
                    <CircularRing percent={claudeFiveHourLeft} color={ringColorFor(claudeFiveHourLeft)} />
                  </div>
                </div>
              </div>
            </div>

            {cliModels.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#1a1c26]">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-zinc-100 tracking-tight">
                    Model CLI Aktif
                  </h3>
                  <span className="text-[10px] font-mono text-zinc-400">
                    {cliModels.length} varian
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {cliModels.map((cm) => (
                    <span
                      key={cm.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#12131c] border border-[#222434] text-[11px] text-zinc-200 font-mono"
                    >
                      <span>{cm.name}</span>
                      <span className="text-[9px] text-blue-400 font-semibold">{cm.badge}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {usageData?.models && usageData.models.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#1a1c26]">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-zinc-100 tracking-tight">
                    Kuota Per Model
                  </h3>
                  <span className="text-[10px] font-mono text-zinc-400">
                    {usageData.models.filter((m) => !m.disabled).length} aktif
                    {usageData.models.some((m) => m.disabled) ? ` • ${usageData.models.filter((m) => m.disabled).length} terkunci` : ''}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {usageData.models.map((m) => (
                    <div
                      key={m.id}
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-[#12131c] border border-[#222434] text-[11px] font-mono ${
                        m.disabled ? 'opacity-55' : ''
                      }`}
                    >
                      <span className="text-zinc-200 truncate pr-2" title={m.id}>
                        {m.displayName || m.id}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-zinc-500">{m.resetIn}</span>
                        {m.disabled ? (
                          <span className="text-[10px] text-zinc-400 font-semibold">—</span>
                        ) : (
                          <span className={`font-bold ${(m.percentLeft ?? 0) <= 25 ? 'text-amber-400' : 'text-emerald-400'}`}>
                            {m.percentLeft !== null ? `${m.percentLeft}%` : '—'}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4 px-0.5">
            <div className="grid grid-cols-3 gap-2">
              <div className="p-3 rounded-2xl bg-[#141520] border border-[#242636] flex flex-col justify-between">
                <span className="text-[10px] text-zinc-400 font-medium uppercase tracking-wider">CPU Load</span>
                <div className="my-2">
                  <div className="text-base font-bold font-mono text-zinc-100">
                    {vitals?.cpu?.load1 !== undefined ? vitals.cpu.load1.toFixed(2) : '—'}
                  </div>
                  <div className="text-[9px] text-zinc-500 mt-0.5">{cpuPct}% kapasitas</div>
                </div>
                <div className="w-full bg-[#1e202e] h-1.5 rounded-full overflow-hidden">
                  <div className="bg-blue-500 h-full rounded-full" style={{ width: `${cpuPct}%` }} />
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-[#141520] border border-[#242636] flex flex-col justify-between">
                <span className="text-[10px] text-zinc-400 font-medium uppercase tracking-wider">RAM VPS</span>
                <div className="my-2">
                  <div className="text-base font-bold font-mono text-zinc-100">
                    {memPct}%
                  </div>
                  <div className="text-[9px] text-zinc-500 mt-0.5">
                    {formatBytes(vitals?.memory?.used || 0)}
                  </div>
                </div>
                <div className="w-full bg-[#1e202e] h-1.5 rounded-full overflow-hidden">
                  <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${memPct}%` }} />
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-[#141520] border border-[#242636] flex flex-col justify-between">
                <span className="text-[10px] text-zinc-400 font-medium uppercase tracking-wider">Storage</span>
                <div className="my-2">
                  <div className="text-base font-bold font-mono text-zinc-100">
                    {diskPct}%
                  </div>
                  <div className="text-[9px] text-zinc-500 mt-0.5">
                    {formatBytes(vitals?.disk?.free || 0)} sisa
                  </div>
                </div>
                <div className="w-full bg-[#1e202e] h-1.5 rounded-full overflow-hidden">
                  <div className="bg-amber-500 h-full rounded-full" style={{ width: `${diskPct}%` }} />
                </div>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-[#12131c] border border-[#232536] space-y-2 text-xs">
              <div className="flex justify-between items-center text-zinc-300">
                <span className="text-zinc-400">Status Uptime VPS</span>
                <span className="font-mono font-semibold text-zinc-200">
                  {vitals?.uptime ? formatUptime(vitals.uptime) : '—'}
                </span>
              </div>
              <div className="flex justify-between items-center text-zinc-300">
                <span className="text-zinc-400">Worker Online (Daemon)</span>
                <span className="font-mono font-semibold text-emerald-400">
                  {workers.filter((w) => w.daemonActive).length} / {workers.length}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
