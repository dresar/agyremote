import React, { useState } from 'react';
import {
  Terminal,
  FileText,
  Edit3,
  FilePlus,
  Search,
  Wrench,
  Bot,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Copy,
  Check
} from 'lucide-react';
import type { ExecutionStep } from '../../services/transcript.ts';

interface ActivityItemProps {
  step: ExecutionStep;
  index?: number;
  isLive?: boolean;
  onInspect?: (step: ExecutionStep) => void;
}

export const ActivityItem: React.FC<ActivityItemProps> = ({
  step,
  isLive = false,
  onInspect
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const getToolIcon = () => {
    const name = (step.name || '').toLowerCase();
    const act = (step.action || '').toLowerCase();

    if (name.includes('command') || name === 'run_command' || !!step.command) {
      return <Terminal className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    }
    if (name.includes('read') || act === 'read') {
      return <FileText className="w-3.5 h-3.5 text-blue-400 shrink-0" />;
    }
    if (name.includes('edit') || act === 'modified') {
      return <Edit3 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    }
    if (name.includes('write') || act === 'created') {
      return <FilePlus className="w-3.5 h-3.5 text-cyan-400 shrink-0" />;
    }
    if (name.includes('search')) {
      return <Search className="w-3.5 h-3.5 text-purple-400 shrink-0" />;
    }
    if (name.includes('agent') || name.includes('subagent')) {
      return <Bot className="w-3.5 h-3.5 text-indigo-400 shrink-0" />;
    }
    return <Wrench className="w-3.5 h-3.5 text-zinc-400 shrink-0" />;
  };

  const getStatusBadge = () => {
    const state = (step.state || '').toUpperCase();
    const name = (step.name || '').toLowerCase();

    if (state === 'ERROR' || state === 'FAILED') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20 shrink-0">
          <AlertCircle className="w-2.5 h-2.5 shrink-0" />
          <span>Failed</span>
        </span>
      );
    }

    if (state === 'RUNNING' || (isLive && !state)) {
      let label = 'Working';
      if (name.includes('command') || step.command) label = 'Running';
      else if (name.includes('read')) label = 'Reading';
      else if (name.includes('edit') || name.includes('write')) label = 'Editing';

      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-500/10 text-blue-400 border border-blue-500/25 shrink-0">
          <Loader2 className="w-2.5 h-2.5 animate-spin shrink-0" />
          <span>{label}</span>
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
        <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
        <span>Completed</span>
      </span>
    );
  };

  const formatLabel = (): string => {
    const name = (step.name || '').toLowerCase();
    if (step.summary) {
      return step.summary.trim();
    }
    if (name.includes('command') || step.command) {
      const raw = (step.command || step.detail || step.name).trim();
      const firstLine = raw.split('\n')[0].trim();
      return `Run ${firstLine.length > 50 ? firstLine.slice(0, 47) + '...' : firstLine}`;
    }
    const fileName = step.path ? step.path.split('/').pop() : 'file';
    if (name.includes('edit') || step.action === 'modified') {
      return `Edit ${fileName}`;
    }
    if (name.includes('write') || step.action === 'created') {
      return `Create ${fileName}`;
    }
    if (name.includes('read')) {
      return `Read ${fileName}`;
    }
    return step.detail || step.name || 'Tool step';
  };

  const hasDetails = Boolean(step.output || step.command || step.detail || step.path);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    const text = step.command || step.output || step.path || '';
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="w-full text-xs font-mono group">
      <div className="flex items-center justify-between gap-2 py-1.5 px-2 rounded-lg hover:bg-[#151722]/60 transition-colors">
        <div
          className={`flex items-center gap-2 min-w-0 flex-1 ${hasDetails ? 'cursor-pointer' : ''}`}
          onClick={() => {
            if (hasDetails) {
              setIsExpanded((prev) => !prev);
            }
          }}
        >
          <div className="w-5 h-5 rounded-md bg-[#131520] border border-[#23263b] flex items-center justify-center shrink-0">
            {getToolIcon()}
          </div>

          <span className="text-zinc-200 hover:text-white truncate text-xs select-text">
            {formatLabel()}
          </span>

          {hasDetails && (
            <button
              type="button"
              className="text-zinc-500 hover:text-zinc-300 p-0.5 rounded transition-colors shrink-0"
              onClick={(e) => {
                e.stopPropagation();
                setIsExpanded((prev) => !prev);
              }}
            >
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {getStatusBadge()}

          {hasDetails && onInspect && (
            <button
              type="button"
              onClick={() => onInspect(step)}
              className="p-1 rounded text-zinc-500 hover:text-blue-300 hover:bg-[#1a1c2b] transition-colors cursor-pointer"
              title="Inspect details"
            >
              <ExternalLink className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {isExpanded && hasDetails && (
        <div className="mt-1 mb-2 ml-7 p-2.5 rounded-xl bg-[#090a10] border border-[#1d2030] shadow-md select-text">
          <div className="flex items-center justify-between gap-2 mb-1.5 pb-1 border-b border-[#171824]">
            <span className="text-[10px] text-zinc-500 truncate font-mono uppercase">
              {step.path ? step.path : (step.name || 'Output')}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleCopy}
                className="p-1 rounded text-zinc-400 hover:text-white hover:bg-[#151722] transition-colors cursor-pointer"
                title="Copy"
              >
                {copied ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
              </button>
              {onInspect && (
                <button
                  type="button"
                  onClick={() => onInspect(step)}
                  className="px-1.5 py-0.5 rounded text-[10px] text-blue-400 hover:text-blue-300 hover:bg-blue-500/10 transition-colors cursor-pointer"
                >
                  Modal View
                </button>
              )}
            </div>
          </div>

          {step.command && (
            <div className="text-[11px] text-zinc-300 font-mono break-all whitespace-pre-wrap mb-1.5">
              <span className="text-zinc-500 mr-1">$</span>
              {step.command}
            </div>
          )}

          {step.output && (
            <div className="max-h-36 overflow-y-auto scrollbar-thin text-[11px] text-zinc-400 font-mono whitespace-pre-wrap break-all leading-relaxed">
              {step.output}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
