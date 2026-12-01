import React, { useState, useEffect, useRef } from 'react';
import { Check, ChevronRight, ChevronLeft, Info, Activity, RefreshCw } from 'lucide-react';
import { fetchWorkerUsage } from '../../services/api.ts';
import type { WorkerUsage, ModelOption } from '../../types/telemetry.ts';

export type { ModelOption };

export const AVAILABLE_MODELS: ModelOption[] = [
  {
    id: 'gemini-4-hydrogen-high',
    name: 'Gemini 4 Hydrogen (High)',
    badge: 'High',
    badgeType: 'high'
  },
  {
    id: 'gemini-4-hydrogen-xhigh',
    name: 'Gemini 4 Hydrogen (XHigh)',
    badge: 'XHigh',
    badgeType: 'high'
  },
  {
    id: 'gemini-4-hydrogen-medium',
    name: 'Gemini 4 Hydrogen (Medium)',
    badge: 'Medium',
    badgeType: 'medium'
  },
  {
    id: 'gemini-4-hydrogen-low',
    name: 'Gemini 4 Hydrogen (Low)',
    badge: 'Low',
    badgeType: 'medium'
  }
];

interface ModelUsagePopoverProps {
  isOpen: boolean;
  onClose: () => void;
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
  workerId: string;
  models?: ModelOption[];
  usage?: WorkerUsage | null;
}

const CircularRing: React.FC<{ percent: number | null; size?: number }> = ({
  percent,
  size = 18
}) => {
  if (percent === null || isNaN(percent)) {
    return <span className="text-zinc-500 text-xs font-mono">—</span>;
  }
  const radius = 7;
  const circumference = 2 * Math.PI * radius;
  const clampedPercent = Math.max(0, Math.min(100, percent));
  const strokeDashoffset = circumference - (clampedPercent / 100) * circumference;
  const color = clampedPercent <= 25 ? '#f59e0b' : clampedPercent <= 50 ? '#eab308' : '#10b981';

  return (
    <svg width={size} height={size} viewBox="0 0 20 20" className="rotate-[-90deg] shrink-0">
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

export const ModelUsagePopover: React.FC<ModelUsagePopoverProps> = ({
  isOpen,
  onClose,
  selectedModel,
  onSelectModel,
  workerId,
  models,
  usage: propUsage
}) => {
  const modelList = models && models.length > 0 ? models : AVAILABLE_MODELS;
  const [showUsage, setShowUsage] = useState(false);
  const [internalUsage, setInternalUsage] = useState<WorkerUsage | null>(null);
  const [loadingUsage, setLoadingUsage] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadUsage = (refresh = false) => {
    if (propUsage !== undefined && !refresh) {
      setInternalUsage(propUsage);
      return;
    }
    setLoadingUsage(true);
    fetchWorkerUsage(workerId, refresh)
      .then((res) => {
        setInternalUsage(res);
      })
      .catch(() => {
        setInternalUsage(null);
      })
      .finally(() => {
        setLoadingUsage(false);
      });
  };

  useEffect(() => {
    if (isOpen) {
      loadUsage();
    } else {
      setShowUsage(false);
    }
  }, [isOpen, workerId, propUsage]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleRefresh = (e: React.MouseEvent) => {
    e.stopPropagation();
    loadUsage(true);
  };

  const renderBadge = (badge: string, type: ModelOption['badgeType']) => {
    let classes = 'bg-zinc-800 text-zinc-400 border-zinc-700';
    if (type === 'high') {
      classes = 'bg-emerald-950/70 text-emerald-400 border-emerald-800/80';
    } else if (type === 'notice') {
      classes = 'bg-amber-950/70 text-amber-400 border-amber-800/80';
    } else if (type === 'medium') {
      classes = 'bg-blue-950/70 text-blue-400 border-blue-800/80';
    } else if (type === 'unavailable') {
      classes = 'bg-zinc-900/60 text-zinc-500 border-zinc-800/80';
    }

    return (
      <span className={`inline-flex items-center gap-1 text-[10px] font-mono font-medium px-1.5 py-0.2 rounded border ${classes}`}>
        {badge}
        {(type === 'notice' || type === 'unavailable') && (
          <Info className="w-2.5 h-2.5" />
        )}
      </span>
    );
  };

  const activeUsage = propUsage !== undefined ? propUsage : internalUsage;
  const isLoading = propUsage !== undefined ? false : loadingUsage;
  const hasData = !isLoading && activeUsage !== null;

  const geminiWeeklyPercent = hasData && typeof activeUsage?.gemini?.weeklyPercentLeft === 'number'
    ? activeUsage.gemini.weeklyPercentLeft
    : null;
  const geminiWeeklyText = isLoading ? '...' : geminiWeeklyPercent !== null ? `${geminiWeeklyPercent}%` : '—';
  const geminiWeeklyReset = isLoading ? '...' : hasData && activeUsage?.gemini?.weeklyReset ? activeUsage.gemini.weeklyReset : '—';

  const gemini5hPercent = hasData && typeof activeUsage?.gemini?.fiveHourPercentLeft === 'number'
    ? activeUsage.gemini.fiveHourPercentLeft
    : null;
  const gemini5hText = isLoading ? '...' : gemini5hPercent !== null ? `${gemini5hPercent}%` : '—';
  const gemini5hReset = isLoading ? '...' : hasData && activeUsage?.gemini?.fiveHourReset ? activeUsage.gemini.fiveHourReset : '—';

  const claudeAvailable = activeUsage?.claudeGpt?.available !== false;
  const claudeWeeklyPercent = hasData && typeof activeUsage?.claudeGpt?.weeklyPercentLeft === 'number'
    ? activeUsage.claudeGpt.weeklyPercentLeft
    : null;
  const claudeWeeklyText = isLoading ? '...' : claudeWeeklyPercent !== null ? `${claudeWeeklyPercent}%` : '—';
  const claudeWeeklyReset = isLoading
    ? '...'
    : !claudeAvailable && hasData
    ? 'Paket Pro'
    : hasData && activeUsage?.claudeGpt?.weeklyReset
    ? activeUsage.claudeGpt.weeklyReset
    : '—';

  const claude5hDisabled = hasData && Boolean(activeUsage?.claudeGpt?.fiveHourDisabled);
  const claude5hPercent =
    hasData && !claude5hDisabled && typeof activeUsage?.claudeGpt?.fiveHourPercentLeft === 'number'
      ? activeUsage.claudeGpt.fiveHourPercentLeft
      : null;
  const claude5hText = isLoading ? '...' : claude5hDisabled ? 'Terkunci' : claude5hPercent !== null ? `${claude5hPercent}%` : '—';
  const claude5hReset = isLoading
    ? '...'
    : claude5hDisabled
    ? 'Ikut weekly'
    : !claudeAvailable && hasData
    ? 'Paket Pro'
    : hasData && activeUsage?.claudeGpt?.fiveHourReset
    ? activeUsage.claudeGpt.fiveHourReset
    : '—';

  const findModelQuota = (modelId: string): number | null => {
    const modelsQuota = activeUsage?.models;
    if (modelsQuota && modelsQuota.length > 0) {
      const exact = modelsQuota.find((m) => m.id === modelId && !m.disabled && typeof m.percentLeft === 'number');
      if (exact && typeof exact.percentLeft === 'number') return exact.percentLeft;
    }
    if (modelId.startsWith('claude-') || modelId.startsWith('gpt-')) {
      if (activeUsage?.claudeGpt?.available === false) return null;
      const base = modelId.split('-').slice(0, 2).join('-');
      const m3p = modelsQuota?.find((m) => !m.disabled && m.id.startsWith(base) && typeof m.percentLeft === 'number');
      if (m3p && typeof m3p.percentLeft === 'number') return m3p.percentLeft;
      const vals = [claudeWeeklyPercent, claude5hPercent].filter((v): v is number => v !== null);
      return vals.length > 0 ? Math.min(...vals) : null;
    }
    if (modelId.startsWith('gemini-')) {
      const enabledGoogle = modelsQuota?.filter((m) => m.provider === 'google' && !m.disabled && typeof m.percentLeft === 'number') || [];
      if (enabledGoogle.length > 0) {
        const prefixMatch = enabledGoogle.find((m) => modelId.startsWith(m.id) || m.id.startsWith(modelId.split('-').slice(0, 3).join('-')));
        if (prefixMatch && typeof prefixMatch.percentLeft === 'number') return prefixMatch.percentLeft;
        return enabledGoogle[0].percentLeft ?? null;
      }
      const gVals = [geminiWeeklyPercent, gemini5hPercent].filter((v): v is number => v !== null);
      return gVals.length > 0 ? Math.min(...gVals) : null;
    }
    return null;
  };

  return (
    <div
      ref={containerRef}
      className="fixed sm:absolute bottom-24 sm:bottom-full sm:mb-2 left-3 right-3 sm:left-0 sm:right-auto z-50 flex flex-col sm:flex-row items-stretch sm:items-start gap-2 max-h-[70dvh] overflow-y-auto sm:overflow-visible select-none agy-fade-up"
    >
      <div className="w-64 max-w-full bg-[#151620] border border-[#272938] rounded-2xl p-2 shadow-2xl shadow-black/80 flex flex-col shrink-0">
        <div className="flex items-center justify-between px-2.5 py-1">
          <span className="text-[11px] font-semibold text-zinc-400">Model</span>
          {hasData && activeUsage?.source === 'cloud_code' && (
            <span className="text-[10px] font-mono text-emerald-400">Live</span>
          )}
        </div>

        <div className="space-y-0.5 pt-0.5 max-h-60 overflow-y-auto">
          {modelList.map((model) => {
            const isSelected = selectedModel === model.id;
            const modelPct = findModelQuota(model.id);
            return (
              <button
                key={model.id}
                disabled={model.disabled}
                onClick={() => {
                  if (!model.disabled) {
                    onSelectModel(model.id);
                    onClose();
                  }
                }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-left transition-colors ${
                  model.disabled
                    ? 'opacity-40 cursor-not-allowed'
                    : isSelected
                    ? 'bg-[#1e202f] text-zinc-100 cursor-pointer'
                    : 'hover:bg-[#1a1b28] text-zinc-300 hover:text-zinc-100 cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0 pr-1 truncate">
                  <span className="text-xs font-semibold truncate tracking-tight">
                    {model.name}
                  </span>
                  {renderBadge(model.badge, model.badgeType)}
                </div>

                <div className="shrink-0 flex items-center gap-1.5">
                  {modelPct !== null && (
                    <span className={`text-[10px] font-mono font-semibold ${modelPct <= 25 ? 'text-amber-400' : 'text-zinc-400'}`}>
                      {modelPct}%
                    </span>
                  )}
                  <div className="w-4 flex items-center justify-center">
                    {isSelected && <Check className="w-4 h-4 text-zinc-100 stroke-[2.5]" />}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="pt-1.5 mt-1 border-t border-[#222434]">
          <button
            type="button"
            onClick={() => setShowUsage((prev) => !prev)}
            onMouseEnter={() => setShowUsage(true)}
            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
              showUsage
                ? 'bg-[#1e202f] text-zinc-100'
                : 'text-zinc-300 hover:bg-[#1a1b28] hover:text-zinc-100'
            }`}
          >
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-zinc-400" />
              <span className="font-semibold">Usage</span>
            </div>
            <ChevronRight className={`w-4 h-4 text-zinc-500 transition-transform ${showUsage ? 'translate-x-0.5 text-zinc-300' : ''}`} />
          </button>
        </div>
      </div>

      {showUsage && (
        <div className="w-72 bg-[#151620] border border-[#272938] rounded-2xl p-3.5 shadow-2xl shadow-black/80 flex flex-col shrink-0 animate-in fade-in duration-150">
          <div className="flex items-center justify-between pb-2 border-b border-[#222434] mb-2 sm:border-0 sm:pb-0 sm:mb-1">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-zinc-400">Usage</span>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isLoading}
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-200 cursor-pointer"
                title="Refresh"
              >
                <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin text-blue-400' : ''}`} />
              </button>
            </div>
            <button
              onClick={() => setShowUsage(false)}
              className="sm:hidden p-1 rounded-lg text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <div className="text-xs font-semibold text-zinc-200 tracking-tight mb-2 font-mono">
                Gemini
              </div>

              <div className="space-y-2.5">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs text-zinc-300 font-normal">Weekly</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5 font-mono">{geminiWeeklyReset}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-zinc-100 font-mono">
                      {geminiWeeklyText}
                    </span>
                    <CircularRing percent={geminiWeeklyPercent} />
                  </div>
                </div>

                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs text-zinc-300 font-normal">5h</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5 font-mono">{gemini5hReset}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-zinc-100 font-mono">
                      {gemini5hText}
                    </span>
                    <CircularRing percent={gemini5hPercent} />
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-[#222434]">
              <div className="flex items-center justify-between mb-2">
                <div className="text-xs font-semibold text-zinc-200 tracking-tight font-mono">
                  Claude / GPT
                </div>
                {!claudeAvailable && hasData && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800/80 text-zinc-400">
                    Paket Pro
                  </span>
                )}
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-zinc-300 font-normal">Weekly</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5 font-mono">{claudeWeeklyReset}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-zinc-100 font-mono">
                      {claudeWeeklyText}
                    </span>
                    <CircularRing percent={claudeWeeklyPercent} />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-zinc-300 font-normal">5h</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5 font-mono">{claude5hReset}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-semibold font-mono ${claude5hDisabled ? 'text-amber-400' : 'text-zinc-100'}`}>
                      {claude5hText}
                    </span>
                    <CircularRing percent={claude5hPercent} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
