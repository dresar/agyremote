import React, { useState } from 'react';
import { GoogleAvatar } from '../Common/GoogleAvatar.tsx';
import {
  MoreVertical,
  Sparkles,
  LogIn,
  Power
} from 'lucide-react';
import type { WorkerProfile } from '../../types/telemetry.ts';
import { startWorkerDaemon, stopWorkerDaemon } from '../../services/api.ts';

const DEFAULT_WORKER_HOST_RE = /^(eka-0?\d+|agy\d+-eka\..+|worker\s+agy\d+)$/i;

export function getWorkerDisplayName(worker: {
  id: string;
  name?: string;
  hostname?: string;
}): string {
  const custom = (worker.hostname || worker.name || '').trim();
  if (!custom || custom.toLowerCase() === worker.id.toLowerCase() || DEFAULT_WORKER_HOST_RE.test(custom)) {
    return worker.id.toUpperCase();
  }
  return custom;
}

interface WorkerCardProps {
  worker: WorkerProfile;
  onSelect: (worker: WorkerProfile) => void;
  onLaunchPrompt: (worker: WorkerProfile) => void;
  onOpenMenu: (worker: WorkerProfile) => void;
  onOpenAccount?: (workerId?: string) => void;
  onRefresh?: () => void;
}

export const WorkerCard: React.FC<WorkerCardProps> = ({
  worker,
  onSelect,
  onLaunchPrompt,
  onOpenMenu,
  onOpenAccount,
  onRefresh
}) => {
  const [isTogglingPower, setIsTogglingPower] = useState(false);

  const isRunning =
    !!worker.activeSession ||
    (worker.activeTasks || []).some((t) => t.name !== 'Daemon Server');
  const isAuth = worker.authenticated;
  const isDaemonActive = !!worker.daemonActive;
  const hasEmail = isAuth && worker.email && worker.email !== '-';
  const displayName = getWorkerDisplayName(worker);

  const handleTogglePower = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isTogglingPower) return;
    setIsTogglingPower(true);
    try {
      if (isDaemonActive) {
        await stopWorkerDaemon(worker.id);
      } else {
        await startWorkerDaemon(worker.id);
      }
      onRefresh?.();
    } catch {
    } finally {
      setIsTogglingPower(false);
    }
  };

  return (
    <div
      onClick={() => onSelect(worker)}
      className="card rounded-2xl p-3 flex items-center justify-between gap-2.5 border-[#252736] bg-gradient-to-b from-[#181924] to-[#12131b] hover:border-[#3b4059] shadow-lg transition-all active:scale-[0.99] cursor-pointer select-none min-w-0"
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div className="relative shrink-0">
          <GoogleAvatar
            picture={isAuth ? worker.picture : undefined}
            id={worker.id}
            email={isAuth ? worker.email : ''}
            sizeClassName="w-10 h-10 rounded-xl"
            iconSizeClassName="w-5 h-5 stroke-[1.9]"
          />
          <span
            className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#181924] ${
              isRunning
                ? 'bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.9)]'
                : isDaemonActive
                ? 'bg-emerald-500'
                : isAuth
                ? 'bg-zinc-500'
                : 'bg-zinc-700'
            }`}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <h4 className="text-xs font-bold font-mono text-zinc-100 tracking-tight truncate">
              {displayName}
            </h4>
            {isRunning ? (
              <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1 shrink-0">
                <svg width="12" height="12" viewBox="0 0 12 12" className="shrink-0" fill="currentColor">
                  <rect x="1" y="4" width="2" height="7" rx="1" style={{ transformOrigin: '2px 11px', animation: 'agyBarPulse 0.9s ease-in-out infinite' }} />
                  <rect x="5" y="1" width="2" height="10" rx="1" style={{ transformOrigin: '6px 11px', animation: 'agyBarPulse 0.9s ease-in-out 0.2s infinite' }} />
                  <rect x="9" y="3" width="2" height="8" rx="1" style={{ transformOrigin: '10px 11px', animation: 'agyBarPulse 0.9s ease-in-out 0.4s infinite' }} />
                </svg>
                <span>Aktif</span>
              </span>
            ) : isDaemonActive ? (
              <span className="text-[10px] font-mono text-emerald-400 shrink-0">Online</span>
            ) : isAuth ? (
              <span className="text-[10px] font-mono text-zinc-500 shrink-0">Mati</span>
            ) : (
              <span className="text-[10px] font-mono text-zinc-500 shrink-0">Offline</span>
            )}
          </div>

          <div className="text-[11px] text-zinc-400 truncate mt-1">
            {hasEmail ? worker.email : 'Belum login'}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {isAuth && (
          <button
            type="button"
            onClick={handleTogglePower}
            disabled={isTogglingPower}
            className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-all cursor-pointer ${
              isDaemonActive
                ? 'bg-emerald-950/50 text-emerald-300 border-emerald-700/60 hover:bg-rose-950/50 hover:text-rose-300 hover:border-rose-700'
                : 'bg-[#1b1c28] text-zinc-400 border-[#2b2e40] hover:bg-emerald-950/40 hover:text-emerald-400 hover:border-emerald-600'
            }`}
            title={isDaemonActive ? 'Matikan' : 'Mulai'}
          >
            <Power className={`w-4 h-4 ${isTogglingPower ? 'animate-spin' : ''}`} />
          </button>
        )}

        {isAuth ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onLaunchPrompt(worker);
            }}
            className="w-9 h-9 rounded-xl bg-blue-600/20 text-blue-400 hover:bg-blue-600 hover:text-white flex items-center justify-center border border-blue-500/40 transition-colors cursor-pointer"
            title="Chat"
          >
            <Sparkles className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenAccount ? onOpenAccount(worker.id) : onSelect(worker);
            }}
            className="w-9 h-9 rounded-xl bg-[#1b1c28] text-zinc-300 hover:bg-[#252738] hover:text-white flex items-center justify-center border border-[#2b2e40] transition-colors cursor-pointer"
            title="Login"
          >
            <LogIn className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenMenu(worker);
          }}
          className="w-9 h-9 rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-[#202232] flex items-center justify-center transition-colors cursor-pointer"
          title="Menu"
        >
          <MoreVertical className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
