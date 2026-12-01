import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Brain,
  Loader2,
  CheckCircle2,
  Clock,
  Sparkles
} from 'lucide-react';
import type { ExecutionStep } from '../../services/transcript.ts';
import { ActivityItem } from './ActivityItem.tsx';
import { ToolExecutionDetailsModal } from './ToolExecutionDetailsModal.tsx';

interface ActivityTimelineProps {
  duration?: string;
  thinking?: string;
  steps: ExecutionStep[];
  tokensLabel?: string;
  isLive?: boolean;
  defaultExpanded?: boolean;
}

export const ActivityTimeline: React.FC<ActivityTimelineProps> = ({
  duration = '1s',
  thinking,
  steps = [],
  tokensLabel,
  isLive = false,
  defaultExpanded = true
}) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [isThinkingExpanded, setIsThinkingExpanded] = useState(isLive && !!thinking);
  const [inspectStep, setInspectStep] = useState<ExecutionStep | null>(null);

  if (steps.length === 0 && !thinking && !isLive) {
    return null;
  }

  const latestStep = steps.length > 0 ? steps[steps.length - 1] : null;

  const countCommands = steps.filter((s) => s.name === 'run_command' || !!s.command).length;
  const countFiles = steps.filter((s) => s.name !== 'run_command' && !s.command && (s.path || s.name.includes('file'))).length;

  const getLiveLabel = () => {
    if (!latestStep) return 'Thinking & planning...';
    const name = (latestStep.name || '').toLowerCase();
    if (name.includes('command') || latestStep.command) {
      const cmd = latestStep.command || latestStep.detail || '';
      const firstLine = cmd.split('\n')[0].trim();
      return `Running: ${firstLine.length > 30 ? firstLine.slice(0, 28) + '...' : firstLine || 'command'}`;
    }
    if (name.includes('read')) {
      const file = latestStep.path ? latestStep.path.split('/').pop() : 'file';
      return `Reading ${file}`;
    }
    if (name.includes('edit') || latestStep.action === 'modified') {
      const file = latestStep.path ? latestStep.path.split('/').pop() : 'file';
      return `Editing ${file}`;
    }
    if (name.includes('write') || latestStep.action === 'created') {
      const file = latestStep.path ? latestStep.path.split('/').pop() : 'file';
      return `Writing ${file}`;
    }
    return `Running ${latestStep.name}`;
  };

  return (
    <div className="w-full text-zinc-300 font-mono text-xs select-none mb-3">
      <div className="flex flex-wrap items-center justify-between gap-1.5 py-1 px-1">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="flex items-center gap-2 text-zinc-400 hover:text-zinc-200 text-xs font-mono font-medium transition-colors cursor-pointer min-w-0"
        >
          {isExpanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          )}

          <div className="flex items-center gap-1.5 truncate">
            {isLive ? (
              <span className="flex items-center gap-1.5 text-blue-400 font-semibold truncate">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span className="truncate">{getLiveLabel()}</span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-zinc-300">
                <Clock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                <span>Worked for {duration}</span>
              </span>
            )}
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0 text-[11px] text-zinc-500">
          {tokensLabel && (
            <span className="px-1.5 py-0.5 rounded bg-[#151722] border border-[#202334] text-zinc-400 font-mono">
              {tokensLabel}
            </span>
          )}
          {countCommands > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-[#151722] border border-[#202334] text-zinc-400">
              {countCommands} {countCommands === 1 ? 'cmd' : 'cmds'}
            </span>
          )}
          {countFiles > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-[#151722] border border-[#202334] text-zinc-400">
              {countFiles} {countFiles === 1 ? 'file' : 'files'}
            </span>
          )}
          {isLive ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-500/10 text-blue-400 border border-blue-500/30 animate-pulse">
              <Sparkles className="w-2.5 h-2.5" />
              Live
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] text-zinc-400 bg-[#12131d] border border-[#1e202e]">
              <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" />
              <span>{steps.length} {steps.length === 1 ? 'step' : 'steps'}</span>
            </span>
          )}
        </div>
      </div>

      {isExpanded && (
        <div className="mt-1.5 pl-3 border-l border-[#1d2030] ml-2 space-y-1.5">
          {thinking && (
            <div className="py-0.5">
              <button
                type="button"
                onClick={() => setIsThinkingExpanded((prev) => !prev)}
                className="flex items-center gap-1.5 text-zinc-400 hover:text-zinc-200 text-xs font-mono py-1 px-2 rounded-lg hover:bg-[#141520] transition-colors cursor-pointer w-full text-left"
              >
                <Brain className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                <span className="text-zinc-300 font-medium">Thinking process</span>
                {isThinkingExpanded ? (
                  <ChevronDown className="w-3 h-3 text-zinc-500 ml-auto shrink-0" />
                ) : (
                  <ChevronRight className="w-3 h-3 text-zinc-500 ml-auto shrink-0" />
                )}
              </button>

              {isThinkingExpanded && (
                <div className="mt-1 ml-6 p-3 rounded-xl bg-[#08090e] border border-[#1b1c28] text-[11px] text-zinc-400 whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto scrollbar-thin select-text">
                  {thinking}
                </div>
              )}
            </div>
          )}

          {steps.map((step, idx) => (
            <ActivityItem
              key={`${step.name}_${step.path || step.command || idx}_${idx}`}
              step={step}
              index={idx}
              isLive={isLive && idx === steps.length - 1}
              onInspect={(s) => setInspectStep(s)}
            />
          ))}
        </div>
      )}

      <ToolExecutionDetailsModal
        isOpen={Boolean(inspectStep)}
        onClose={() => setInspectStep(null)}
        step={inspectStep}
      />
    </div>
  );
};
