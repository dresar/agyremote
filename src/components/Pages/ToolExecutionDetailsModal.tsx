import React, { useState, useEffect } from 'react';
import {
  X,
  Terminal,
  FileText,
  Edit3,
  FilePlus,
  Search,
  Wrench,
  Bot,
  Copy,
  Check,
  CheckCircle2,
  AlertCircle,
  Loader2
} from 'lucide-react';
import type { ExecutionStep } from '../../services/transcript.ts';

interface ToolExecutionDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  step: ExecutionStep | null;
}

export const ToolExecutionDetailsModal: React.FC<ToolExecutionDetailsModalProps> = ({
  isOpen,
  onClose,
  step
}) => {
  const [copiedCommand, setCopiedCommand] = useState(false);
  const [copiedOutput, setCopiedOutput] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !step) {
    return null;
  }

  const handleCopyCommand = () => {
    const text = step.command || step.detail || step.name;
    navigator.clipboard.writeText(text);
    setCopiedCommand(true);
    setTimeout(() => setCopiedCommand(false), 1500);
  };

  const handleCopyOutput = () => {
    if (!step.output) return;
    navigator.clipboard.writeText(step.output);
    setCopiedOutput(true);
    setTimeout(() => setCopiedOutput(false), 1500);
  };

  const getIcon = () => {
    const name = (step.name || '').toLowerCase();
    const act = (step.action || '').toLowerCase();
    if (name.includes('command') || name === 'run_command' || !!step.command) {
      return <Terminal className="w-4 h-4 text-amber-400 shrink-0" />;
    }
    if (name.includes('read') || act === 'read') {
      return <FileText className="w-4 h-4 text-blue-400 shrink-0" />;
    }
    if (name.includes('edit') || act === 'modified') {
      return <Edit3 className="w-4 h-4 text-emerald-400 shrink-0" />;
    }
    if (name.includes('write') || act === 'created') {
      return <FilePlus className="w-4 h-4 text-cyan-400 shrink-0" />;
    }
    if (name.includes('search')) {
      return <Search className="w-4 h-4 text-purple-400 shrink-0" />;
    }
    if (name.includes('agent') || name.includes('subagent')) {
      return <Bot className="w-4 h-4 text-indigo-400 shrink-0" />;
    }
    return <Wrench className="w-4 h-4 text-zinc-400 shrink-0" />;
  };

  const isFailed = (step.state || '').toUpperCase() === 'ERROR' || (step.state || '').toUpperCase() === 'FAILED';
  const isRunning = (step.state || '').toUpperCase() === 'RUNNING';

  const cwdDisplay = step.cwd || '.../home/agyremote';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-[#0c0d14] border border-[#23263b] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-3.5 sm:p-4 bg-[#11131e] border-b border-[#1f2235] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[#181a28] border border-[#2b2e44] flex items-center justify-center shrink-0">
              {getIcon()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold text-zinc-200 truncate">
                  {step.name}
                </span>
                {isRunning ? (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-500/10 text-blue-400 border border-blue-500/25">
                    <Loader2 className="w-2.5 h-2.5 animate-spin" />
                    Running
                  </span>
                ) : isFailed ? (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20">
                    <AlertCircle className="w-2.5 h-2.5" />
                    Failed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <CheckCircle2 className="w-2.5 h-2.5" />
                    Completed
                  </span>
                )}
              </div>
              {step.summary && (
                <p className="text-[11px] text-zinc-400 truncate mt-0.5 font-mono">
                  {step.summary}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1a1c2b] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 sm:p-4 space-y-3 overflow-y-auto scrollbar-thin">
          {(step.command || step.detail) && (
            <div className="rounded-xl bg-[#08090e] border border-[#1d2030] p-3">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[11px] font-mono text-zinc-400 font-medium">
                  Command / Target
                </span>
                <button
                  type="button"
                  onClick={handleCopyCommand}
                  className="flex items-center gap-1 text-[11px] font-mono text-zinc-400 hover:text-white px-2 py-0.5 rounded bg-[#131520] hover:bg-[#1a1c2b] border border-[#23263b] transition-colors cursor-pointer"
                >
                  {copiedCommand ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span className="text-emerald-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <div className="font-mono text-xs text-zinc-200 break-all whitespace-pre-wrap select-text leading-relaxed">
                <span className="text-zinc-500 select-none mr-1.5">{cwdDisplay} $</span>
                {step.command || step.detail}
              </div>
            </div>
          )}

          {step.path && (
            <div className="rounded-xl bg-[#08090e] border border-[#1d2030] p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-mono text-zinc-500 uppercase">File Path</div>
                <div className="text-xs font-mono text-zinc-300 truncate mt-0.5 select-text">
                  {step.path}
                </div>
              </div>
              {step.action && (
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/25 shrink-0">
                  {step.action}
                </span>
              )}
            </div>
          )}

          <div className="rounded-xl bg-[#06070a] border border-[#1a1b27] overflow-hidden">
            <div className="px-3 py-2 bg-[#0d0e17] border-b border-[#191b29] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80 inline-block" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80 inline-block" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80 inline-block" />
                </div>
                <span className="font-mono text-[11px] text-zinc-400 font-medium ml-1">
                  Terminal Output
                </span>
              </div>
              {step.output && (
                <button
                  type="button"
                  onClick={handleCopyOutput}
                  className="flex items-center gap-1 text-[11px] font-mono text-zinc-400 hover:text-white px-2 py-0.5 rounded bg-[#131520] hover:bg-[#1a1c2b] border border-[#23263b] transition-colors cursor-pointer"
                >
                  {copiedOutput ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span className="text-emerald-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy Output</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="p-3 sm:p-4 text-xs font-mono text-zinc-300 leading-relaxed max-h-[46vh] overflow-x-auto overflow-y-auto scrollbar-thin select-text whitespace-pre-wrap break-all">
              {step.output ? (
                step.output
              ) : (
                <span className="text-zinc-500 italic">
                  No terminal output recorded for this tool step.
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="p-3 bg-[#0d0e17] border-t border-[#1b1c2b] flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg bg-[#1a1c2b] hover:bg-[#23263a] text-zinc-200 text-xs font-medium transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
