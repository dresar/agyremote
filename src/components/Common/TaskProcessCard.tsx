import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Activity, Terminal, MessageSquare } from 'lucide-react';
import type { WorkerProfile, ActiveTask } from '../../types/telemetry.ts';

interface TaskProcessCardProps {
  worker: WorkerProfile;
  tasks?: ActiveTask[];
  onOpenChat?: () => void;
  className?: string;
}

export const TaskProcessCard: React.FC<TaskProcessCardProps> = ({
  worker,
  tasks,
  onOpenChat,
  className = ''
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const rawTasks = tasks || worker.activeTasks || [];
  const isWorking = worker.status === 'running' || !!worker.activeSession || rawTasks.length > 0;

  const displayTasks = rawTasks.length > 0
    ? rawTasks
    : isWorking
    ? [
        {
          name: 'Antigravity Execution',
          details: worker.activeSession || 'Pemrosesan tugas aktif',
          status: 'running',
          pid: worker.pid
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
  const primaryPid = uniquePids.length > 0 ? uniquePids[0] : worker.pid;

  return (
    <div
      className={`rounded-2xl border border-[#252736] bg-gradient-to-b from-[#181924] to-[#12131b] shadow-xl overflow-hidden transition-all ${className}`}
    >
      <div className="p-3.5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="flex items-center gap-3 min-w-0 text-left flex-1 cursor-pointer min-h-[44px]"
        >
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
              isWorking
                ? 'bg-blue-600/20 text-blue-400 border-blue-500/40'
                : 'bg-zinc-900 text-zinc-500 border-zinc-800'
            }`}
          >
            <Activity className={`w-4 h-4 ${isWorking ? 'animate-spin' : ''}`} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-mono font-bold text-zinc-100 uppercase">
                {worker.id}
              </span>
              <span className="text-zinc-600">•</span>
              <span className="text-xs font-semibold text-zinc-200">
                Pemrosesan Tugas
              </span>
              <span
                className={`text-[10px] font-mono px-1.5 py-0.2 rounded border ${
                  isWorking
                    ? 'bg-emerald-950/70 text-emerald-400 border-emerald-800'
                    : 'bg-zinc-900 text-zinc-500 border-zinc-800'
                }`}
              >
                {isWorking ? 'Sedang bekerja' : 'Standby'}
              </span>
            </div>

            <div className="flex items-center gap-2 mt-0.5 text-[11px] font-mono text-zinc-400 truncate">
              {primaryPid ? <span>PID {primaryPid}</span> : null}
              {primaryPid && <span>•</span>}
              <span className="truncate">
                {isWorking
                  ? `${displayTasks.length || 1} aktivitas berjalan`
                  : 'Tidak ada tugas aktif'}
              </span>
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

        {onOpenChat && (
          <button
            type="button"
            onClick={onOpenChat}
            className="min-h-[44px] px-3 py-2 text-xs font-mono font-semibold rounded-xl bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Buka Chat</span>
          </button>
        )}
      </div>

      {isExpanded && (
        <div className="px-3.5 pb-3.5 pt-1 border-t border-[#1f212e] space-y-2">
          {displayTasks.length === 0 ? (
            <div className="p-3 rounded-xl bg-[#0e0f16] border border-[#202230] text-center text-xs font-mono text-zinc-500">
              Antrean tugas kosong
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
                    {task.startTime && (
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                        {task.startTime}
                      </span>
                    )}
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
