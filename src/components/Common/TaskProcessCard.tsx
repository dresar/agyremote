import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Terminal, MessageSquare, Info } from 'lucide-react';
import { GoogleAvatar } from './GoogleAvatar.tsx';
import { getWorkerDisplayName } from '../Cards/WorkerCard.tsx';
import type { WorkerProfile, WorkerSubTask } from '../../types/telemetry.ts';

interface TaskProcessCardProps {
  worker: WorkerProfile;
  tasks?: WorkerSubTask[];
  onOpenChat?: () => void;
  onOpenDetail?: () => void;
  className?: string;
}

export const TaskProcessCard: React.FC<TaskProcessCardProps> = ({
  worker,
  tasks,
  onOpenChat,
  onOpenDetail,
  className = ''
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const rawTasks = tasks || worker.activeTasks || [];
  const hasPromptTask =
    !!worker.activeSession || rawTasks.some((t) => t.name !== 'Daemon Server');
  const isDaemonOnline = !!worker.daemonActive;
  const isWorking = hasPromptTask;
  const isAuth = worker.authenticated;
  const displayEmail = isAuth && worker.email && worker.email !== '-' ? worker.email : 'Belum login';
  const displayName = getWorkerDisplayName(worker);

  const displayTasks = rawTasks.length > 0
    ? rawTasks
    : hasPromptTask
    ? [
        {
          name: 'Antigravity Execution',
          details: worker.activeSession || '',
          status: 'running'
        }
      ]
    : [];

  const uniquePids = Array.from(
    new Set(
      displayTasks
        .map((t) => t.pid)
        .filter((pid): pid is number => typeof pid === 'number' && pid > 0)
    )
  );
  const primaryPid = uniquePids.length > 0 ? uniquePids[0] : undefined;

  return (
    <div
      className={`rounded-2xl border border-[#252736] bg-gradient-to-b from-[#181924] to-[#12131b] shadow-xl overflow-hidden transition-all ${className}`}
    >
      <div className="p-3.5 flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="flex items-center gap-3 min-w-0 text-left flex-1 cursor-pointer min-h-[44px]"
        >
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
                isWorking
                  ? 'bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.9)]'
                  : worker.daemonActive
                  ? 'bg-emerald-500'
                  : 'bg-zinc-600'
              }`}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-mono font-bold text-zinc-100 truncate">
                {displayName}
              </span>
              <span
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                  isWorking
                    ? 'bg-emerald-950/70 text-emerald-400 border-emerald-800'
                    : isDaemonOnline
                    ? 'bg-blue-950/50 text-blue-300 border-blue-800/60'
                    : 'bg-zinc-900 text-zinc-500 border-zinc-800'
                }`}
              >
                {isWorking ? 'Bekerja' : isDaemonOnline ? 'Online' : 'Siap'}
              </span>
              {primaryPid ? (
                <span className="text-[10px] font-mono text-zinc-500">
                  PID {primaryPid}
                </span>
              ) : null}
            </div>
            <div className="text-[11px] text-zinc-300 font-mono truncate mt-0.5">
              {displayEmail}
            </div>
          </div>

          <div className="p-1 rounded-lg text-zinc-400 hover:text-zinc-200 shrink-0">
            {isExpanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenDetail && (
            <button
              type="button"
              onClick={onOpenDetail}
              className="min-h-[44px] px-2.5 py-2 text-xs font-mono font-semibold rounded-xl bg-[#1a1c28] hover:bg-[#242738] text-zinc-200 border border-[#2c2f44] flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
              title="Detail Akun & Worker"
            >
              <Info className="w-3.5 h-3.5 text-amber-400" />
              <span>Detail</span>
            </button>
          )}

          {onOpenChat && (
            <button
              type="button"
              onClick={onOpenChat}
              className="min-h-[44px] px-2.5 py-2 text-xs font-mono font-semibold rounded-xl bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Buka</span>
            </button>
          )}
        </div>
      </div>

      {isExpanded && (
        <div className="px-3.5 pb-3.5 pt-1 border-t border-[#1f212e] space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 px-1 pt-1">
            <span>{displayName}</span>
            <span>{worker.daemonActive ? 'Daemon Online' : 'Daemon Mati'}</span>
          </div>
          {displayTasks.length === 0 ? (
            <div className="p-3 rounded-xl bg-[#0e0f16] border border-[#202230] text-center text-xs font-mono text-zinc-500">
              Kosong
            </div>
          ) : (
            displayTasks.map((task, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-xl bg-[#0e0f16] border border-[#202230] flex items-start gap-2.5"
              >
                <Terminal className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-semibold text-zinc-200 truncate">
                      {task.name}
                    </span>
                    {task.pid ? (
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                        PID {task.pid}
                      </span>
                    ) : null}
                  </div>
                  {task.details && (
                    <div className="text-[11px] font-mono text-zinc-400 mt-1 whitespace-pre-wrap break-all leading-relaxed">
                      {task.details}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
