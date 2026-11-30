import React from 'react';
import { SystemVitalsCard } from '../Cards/SystemVitalsCard.tsx';
import type { SystemVitals, WorkerProfile } from '../../types/telemetry.ts';
import { TaskProcessCard } from '../Common/TaskProcessCard.tsx';
import { RefreshCw, Activity, Sparkles, Layers, Shield, ArrowRight } from 'lucide-react';

interface OverviewTabProps {
  vitals: SystemVitals | null;
  workers: WorkerProfile[];
  loadingVitals: boolean;
  loadingWorkers: boolean;
  onRefresh: () => void;
  onSelectWorker: (worker: WorkerProfile) => void;
  onLaunchPrompt: (worker: WorkerProfile) => void;
  onOpenDetail?: (worker: WorkerProfile) => void;
  onNavigateToWorkers?: () => void;
  onOpenSkills?: () => void;
  onOpenRules?: () => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  vitals,
  workers,
  loadingVitals,
  loadingWorkers,
  onRefresh,
  onLaunchPrompt,
  onOpenDetail,
  onNavigateToWorkers,
  onOpenSkills,
  onOpenRules
}) => {
  const isPrompting = (w: WorkerProfile) =>
    !!w.activeSession ||
    (w.activeTasks || []).some((t) => t.name !== 'Daemon Server');

  const onlineCount = workers.filter((w) => !!w.daemonActive).length;
  const runningWorkers = workers.filter((w) => isPrompting(w));
  const offlineCount = workers.filter((w) => !w.daemonActive && !isPrompting(w)).length;

  const displayWorkers = workers
    .filter((w) => !!w.daemonActive || isPrompting(w))
    .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));

  return (
    <div className="space-y-3.5 pb-6 select-none">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div className="card p-4 rounded-2xl space-y-3 border-[#252736] bg-gradient-to-b from-[#181924] to-[#12131b] shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-blue-400" />
              <h2 className="text-xs font-semibold text-zinc-100 uppercase tracking-wider font-mono">
                Kluster
              </h2>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {onNavigateToWorkers && (
                <button
                  type="button"
                  onClick={onNavigateToWorkers}
                  className="btn-deep-primary px-2.5 py-1.5 rounded-xl text-xs font-mono flex items-center gap-1 cursor-pointer min-h-[36px]"
                  title="Workers"
                >
                  <span>Workers ({workers.length})</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              {onOpenSkills && (
                <button
                  type="button"
                  onClick={onOpenSkills}
                  className="btn-deep px-2.5 py-1.5 rounded-xl text-xs font-mono text-zinc-300 hover:text-white flex items-center gap-1.5 cursor-pointer min-h-[36px]"
                  title="Skill"
                >
                  <Layers className="w-3.5 h-3.5 text-purple-400" />
                  <span>Skill</span>
                </button>
              )}
              {onOpenRules && (
                <button
                  type="button"
                  onClick={onOpenRules}
                  className="btn-deep px-2.5 py-1.5 rounded-xl text-xs font-mono text-zinc-300 hover:text-white flex items-center gap-1.5 cursor-pointer min-h-[36px]"
                  title="Rules"
                >
                  <Shield className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Rules</span>
                </button>
              )}
              <button
                type="button"
                onClick={onRefresh}
                className="btn-deep p-2 rounded-xl text-zinc-300 hover:text-white min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer"
                title="Refresh"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingVitals || loadingWorkers ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-[#1f212e]">
            <div className="p-2.5 rounded-xl bg-[#12131b] border border-[#232535] text-center">
              <div className="text-base font-bold text-emerald-400 font-mono">{onlineCount}</div>
              <div className="text-[10px] text-zinc-400 font-medium uppercase mt-0.5 font-mono">Online</div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#12131b] border border-[#232535] text-center">
              <div className="text-base font-bold text-blue-400 font-mono">{runningWorkers.length}</div>
              <div className="text-[10px] text-zinc-400 font-medium uppercase mt-0.5 font-mono">Prompting</div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#12131b] border border-[#232535] text-center">
              <div className="text-base font-bold text-zinc-500 font-mono">{offlineCount}</div>
              <div className="text-[10px] text-zinc-500 font-medium uppercase mt-0.5 font-mono">Offline</div>
            </div>
          </div>
        </div>

        <SystemVitalsCard vitals={vitals} loading={loadingVitals} />
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5 font-mono">
            <Sparkles className="w-3.5 h-3.5 text-blue-400" />
            <span>Aktivitas</span>
          </h3>
          {displayWorkers.length > 0 && (
            <span className="text-xs text-emerald-400 font-medium font-mono flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-[2px] bg-emerald-400 animate-pulse inline-block" />
              {displayWorkers.length}
            </span>
          )}
        </div>

        {displayWorkers.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {displayWorkers.map((w) => (
              <TaskProcessCard
                key={w.id}
                worker={w}
                onOpenChat={() => onLaunchPrompt(w)}
                onOpenDetail={onOpenDetail ? () => onOpenDetail(w) : undefined}
              />
            ))}
          </div>
        ) : (
          <div className="card p-6 rounded-2xl border-[#232535] bg-[#12131a] text-center space-y-2">
            <p className="text-xs text-zinc-400 font-mono">
              Kosong
            </p>
            {onNavigateToWorkers && (
              <button
                type="button"
                onClick={onNavigateToWorkers}
                className="btn-deep-primary px-3 py-1.5 text-xs font-mono font-medium rounded-xl inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Buka</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
