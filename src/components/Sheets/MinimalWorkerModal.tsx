import React, { useState, useEffect } from 'react';
import { BottomSheet } from './BottomSheet.tsx';
import { GoogleAvatar } from '../Common/GoogleAvatar.tsx';
import { getWorkerDisplayName } from '../Cards/WorkerCard.tsx';
import type { WorkerProfile, WorkerUsage } from '../../types/telemetry.ts';
import {
  Sparkles,
  LogIn,
  LogOut,
  Mail,
  Globe,
  CheckCircle2,
  AlertCircle,
  Power,
  Terminal,
  Cpu,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';
import {
  startWorkerDaemon,
  stopWorkerDaemon,
  fetchWorkerUsage
} from '../../services/api.ts';

interface MinimalWorkerModalProps {
  worker: WorkerProfile | null;
  isOpen: boolean;
  onClose: () => void;
  onLaunchPrompt: (worker: WorkerProfile) => void;
  onOpenAccount: (workerId: string) => void;
  onRefreshWorkers?: (worker?: WorkerProfile) => void;
}

export const MinimalWorkerModal: React.FC<MinimalWorkerModalProps> = ({
  worker,
  isOpen,
  onClose,
  onLaunchPrompt,
  onOpenAccount,
  onRefreshWorkers
}) => {
  const [isTogglingPower, setIsTogglingPower] = useState(false);
  const [usage, setUsage] = useState<WorkerUsage | null>(null);
  const [loadingUsage, setLoadingUsage] = useState(false);

  const loadUsage = (id: string, force = false) => {
    setLoadingUsage(true);
    fetchWorkerUsage(id, force)
      .then((res) => setUsage(res))
      .catch(() => setUsage(null))
      .finally(() => setLoadingUsage(false));
  };

  useEffect(() => {
    if (!isOpen || !worker?.id) {
      setUsage(null);
      return;
    }
    if (worker.authenticated) {
      loadUsage(worker.id);
    } else {
      setUsage(null);
    }
  }, [isOpen, worker?.id, worker?.authenticated]);

  if (!worker) return null;

  const isAuth = worker.authenticated;
  const isDaemonActive = !!worker.daemonActive;
  const activeTasks = worker.activeTasks || [];
  const isRunning =
    !!worker.activeSession ||
    activeTasks.some((t) => t.name !== 'Daemon Server');
  const cleanEmail = isAuth && worker.email && worker.email !== '-' ? worker.email : 'Belum login';
  const safePicture = isAuth ? worker.picture : undefined;
  const displayName = getWorkerDisplayName(worker);

  const handleTogglePower = async () => {
    if (isTogglingPower) return;
    setIsTogglingPower(true);
    try {
      const res = isDaemonActive
        ? await stopWorkerDaemon(worker.id)
        : await startWorkerDaemon(worker.id);
      onRefreshWorkers?.(res.worker);
    } catch {
    } finally {
      setIsTogglingPower(false);
    }
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={`Detail ${displayName}`}
    >
      <div className="space-y-3.5 pb-2 select-none">
        <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#12131b] border border-[#232535]">
          <GoogleAvatar
            picture={safePicture}
            id={worker.id}
            email={isAuth ? worker.email : ''}
            sizeClassName="w-12 h-12 rounded-2xl"
            iconSizeClassName="w-6 h-6 stroke-[1.9]"
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold font-mono text-zinc-100 tracking-tight truncate">
                {displayName}
              </h3>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${
                  isRunning
                    ? 'bg-emerald-950/70 text-emerald-400 border-emerald-800'
                    : isDaemonActive
                    ? 'bg-emerald-950/50 text-emerald-300 border-emerald-800/60'
                    : isAuth
                    ? 'bg-zinc-800 text-zinc-300 border-zinc-700'
                    : 'bg-zinc-900 text-zinc-500 border-zinc-800'
                }`}
              >
                {isRunning ? (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Bekerja
                  </>
                ) : isDaemonActive ? (
                  <>
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                    Online
                  </>
                ) : isAuth ? (
                  'Siaga'
                ) : (
                  <>
                    <AlertCircle className="w-3 h-3" />
                    Offline
                  </>
                )}
              </span>
            </div>

            <div className="text-xs text-zinc-200 font-medium truncate mt-0.5">
              {cleanEmail}
            </div>
          </div>
        </div>

        <div className="p-3 rounded-2xl bg-[#13141c] border border-[#232535] space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2 text-zinc-300">
            <span className="text-zinc-500 flex items-center gap-1.5 shrink-0">
              <Mail className="w-3.5 h-3.5 text-blue-400" />
              <span>Akun Google</span>
            </span>
            <span className="font-mono text-zinc-100 truncate">
              {cleanEmail}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-zinc-300">
            <span className="text-zinc-500 flex items-center gap-1.5 shrink-0">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>OAuth Status</span>
            </span>
            <span className={`font-mono font-semibold ${isAuth ? 'text-emerald-400' : 'text-zinc-500'}`}>
              {isAuth ? 'Connected' : 'Disconnected'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-zinc-300">
            <span className="text-zinc-500 flex items-center gap-1.5 shrink-0">
              <Globe className="w-3.5 h-3.5 text-zinc-400" />
              <span>Nama</span>
            </span>
            <span className="font-mono text-zinc-200 truncate">
              {displayName}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-zinc-300 pt-1 border-t border-[#1e202d]">
            <span className="text-zinc-500 flex items-center gap-1.5 shrink-0">
              <Power className="w-3.5 h-3.5 text-zinc-400" />
              <span>Daemon</span>
            </span>
            <span
              className={`font-mono font-semibold ${
                isDaemonActive ? 'text-emerald-400' : isAuth ? 'text-zinc-400' : 'text-zinc-500'
              }`}
            >
              {isDaemonActive ? 'Online' : isAuth ? 'Mati' : 'Nonaktif'}
            </span>
          </div>

          {worker.activeSession && (
            <div className="flex items-center justify-between gap-2 text-zinc-300">
              <span className="text-zinc-500 shrink-0">Sesi Aktif</span>
              <span className="font-mono text-[11px] text-blue-300 truncate">
                {worker.activeSession}
              </span>
            </div>
          )}
        </div>

        {isAuth && (
          <div className="p-3 rounded-2xl bg-[#13141c] border border-[#232535] space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-zinc-400 font-mono text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-emerald-400" />
                <span>Kuota Model</span>
              </span>
              <button
                type="button"
                onClick={() => loadUsage(worker.id, true)}
                disabled={loadingUsage}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-[#1e202e] cursor-pointer"
                title="Refresh"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingUsage ? 'animate-spin' : ''}`} />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="p-2 rounded-xl bg-[#0e0f16] border border-[#202230] text-center">
                <div className="text-xs font-bold font-mono text-emerald-400">
                  {loadingUsage ? '...' : usage?.gemini?.fiveHourPercentLeft ?? '—'}
                  {!loadingUsage && usage?.gemini?.fiveHourPercentLeft != null ? '%' : ''}
                </div>
                <div className="text-[10px] font-mono text-zinc-500 mt-0.5">Gemini 5h</div>
              </div>
              <div className="p-2 rounded-xl bg-[#0e0f16] border border-[#202230] text-center">
                <div className="text-xs font-bold font-mono text-blue-400">
                  {loadingUsage ? '...' : usage?.gemini?.weeklyPercentLeft ?? '—'}
                  {!loadingUsage && usage?.gemini?.weeklyPercentLeft != null ? '%' : ''}
                </div>
                <div className="text-[10px] font-mono text-zinc-500 mt-0.5">Gemini 7d</div>
              </div>
              <div className="p-2 rounded-xl bg-[#0e0f16] border border-[#202230] text-center">
                <div className="text-xs font-bold font-mono text-purple-400">
                  {loadingUsage ? '...' : usage?.claudeGpt?.fiveHourPercentLeft ?? '—'}
                  {!loadingUsage && usage?.claudeGpt?.fiveHourPercentLeft != null ? '%' : ''}
                </div>
                <div className="text-[10px] font-mono text-zinc-500 mt-0.5">Claude 5h</div>
              </div>
            </div>
          </div>
        )}

        {activeTasks.length > 0 && (
          <div className="p-3 rounded-2xl bg-[#13141c] border border-[#232535] space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              Proses Berjalan ({activeTasks.length})
            </div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {activeTasks.map((task, idx) => (
                <div
                  key={idx}
                  className="p-2 rounded-xl bg-[#0e0f16] border border-[#202230] flex items-start gap-2"
                >
                  <Terminal className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono font-semibold text-zinc-200 truncate">
                        {task.name}
                      </span>
                      {task.pid ? (
                        <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                          PID {task.pid}
                        </span>
                      ) : null}
                    </div>
                    {task.details && (
                      <div className="text-[10px] font-mono text-zinc-400 mt-0.5 break-all">
                        {task.details}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 pt-0.5">
          {isAuth && (
            <button
              type="button"
              onClick={handleTogglePower}
              disabled={isTogglingPower}
              className={`min-h-[44px] px-3 rounded-xl text-xs font-mono font-semibold flex items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                isDaemonActive
                  ? 'bg-rose-950/40 text-rose-300 border-rose-800/60 hover:bg-rose-900/60'
                  : 'bg-emerald-950/40 text-emerald-300 border-emerald-800/60 hover:bg-emerald-900/60'
              }`}
            >
              <Power className={`w-3.5 h-3.5 ${isTogglingPower ? 'animate-spin' : ''}`} />
              <span>{isTogglingPower ? '...' : isDaemonActive ? 'Matikan' : 'Mulai'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAccount(worker.id);
            }}
            className={`min-h-[44px] px-3 rounded-xl text-xs font-mono font-semibold flex items-center justify-center gap-1.5 border cursor-pointer ${
              isAuth
                ? 'bg-amber-950/30 text-amber-300 border-amber-700/50 hover:bg-amber-950/50'
                : 'col-span-2 btn-deep-primary'
            }`}
          >
            {isAuth ? <LogOut className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
            <span>{isAuth ? 'Akun / Ganti' : 'Login Google'}</span>
          </button>
        </div>

        <div className="flex gap-2">
          {isAuth && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onLaunchPrompt(worker);
              }}
              className="flex-1 min-h-[44px] btn-deep-primary py-2.5 text-xs font-mono font-semibold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Buka</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className={`${isAuth ? 'px-4' : 'w-full'} min-h-[44px] btn-deep py-2.5 text-xs font-mono font-medium text-zinc-300 rounded-xl cursor-pointer`}
          >
            Tutup
          </button>
        </div>
      </div>
    </BottomSheet>
  );
};
