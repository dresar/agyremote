import React, { useState, useEffect } from 'react';
import { BottomSheet } from './BottomSheet.tsx';
import type { WorkerProfile, ModelOption } from '../../types/telemetry.ts';
import { createWorker, cloneWorker } from '../../services/api.ts';
import { Plus, Copy, Loader2, AlertCircle } from 'lucide-react';

interface WorkerCreateCloneModalProps {
  isOpen: boolean;
  onClose: () => void;
  workers: WorkerProfile[];
  models: ModelOption[];
  suggestedNextId: string;
  initialMode?: 'create' | 'clone';
  initialSourceId?: string;
  onCompleted: (createdWorker: WorkerProfile) => void;
}

function autoHostname(id: string): string {
  const m = /^agy0*([1-9][0-9]*)$/.exec(id.trim().toLowerCase());
  if (m) return `eka-${m[1]}`;
  return id.trim().toLowerCase() || 'eka-16';
}

export const WorkerCreateCloneModal: React.FC<WorkerCreateCloneModalProps> = ({
  isOpen,
  onClose,
  workers,
  models,
  suggestedNextId,
  initialMode = 'create',
  initialSourceId,
  onCompleted
}) => {
  const [tab, setTab] = useState<'create' | 'clone'>(initialMode);
  const [workerId, setWorkerId] = useState(suggestedNextId || 'agy16');
  const [hostname, setHostname] = useState(() => autoHostname(suggestedNextId || 'agy16'));
  const [hostnameEdited, setHostnameEdited] = useState(false);

  const [defaultModel, setDefaultModel] = useState('gemini-4-hydrogen-high');
  const [mode, setMode] = useState<'auto' | 'accept-edits' | 'plan'>('auto');
  const [effort, setEffort] = useState<'low' | 'medium' | 'high' | 'xhigh' | 'max'>('high');

  const [sourceId, setSourceId] = useState(initialSourceId || workers[0]?.id || 'agy01');
  const [copySkills, setCopySkills] = useState(true);
  const [copyMcp, setCopyMcp] = useState(true);
  const [copyPlugins, setCopyPlugins] = useState(true);
  const [copyRules, setCopyRules] = useState(true);
  const [includeAuth, setIncludeAuth] = useState(false);
  const [autoExecute, setAutoExecute] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const next = suggestedNextId || 'agy16';
      setTab(initialMode);
      setWorkerId(next);
      setHostname(autoHostname(next));
      setHostnameEdited(false);
      setSourceId(initialSourceId || workers[0]?.id || 'agy01');
      setIncludeAuth(false);
      setErrorMsg(null);
      if (models.length > 0 && !models.some((m) => m.id === defaultModel)) {
        setDefaultModel(models[0].id);
      }
    }
  }, [isOpen, initialMode, initialSourceId, suggestedNextId]);

  const handleIdChange = (val: string) => {
    const clean = val.toLowerCase().replace(/[^a-z0-9-]/g, '');
    setWorkerId(clean);
    if (!hostnameEdited) {
      setHostname(autoHostname(clean));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const cleanId = workerId.trim().toLowerCase();
    if (!cleanId) {
      setErrorMsg('ID worker wajib diisi');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      if (tab === 'create') {
        const res = await createWorker({
          id: cleanId,
          hostname: hostname.trim() || autoHostname(cleanId),
          defaultModel,
          mode,
          effort,
          autoExecute
        });
        onCompleted(res.worker);
      } else {
        const res = await cloneWorker(sourceId, {
          targetId: cleanId,
          hostname: hostname.trim() || autoHostname(cleanId),
          includeAuth,
          copySkills,
          copyMcp,
          copyPlugins,
          copyRules,
          autoExecute
        });
        onCompleted(res.worker);
      }
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memproses worker');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title="Worker">
      <form onSubmit={handleSubmit} className="space-y-3.5 pb-2 select-none">
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0e0f16] border border-[#222434]">
          <button
            type="button"
            onClick={() => {
              setTab('create');
              setErrorMsg(null);
            }}
            className={`min-h-[40px] rounded-lg text-xs font-mono font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              tab === 'create'
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Baru</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('clone');
              setErrorMsg(null);
            }}
            className={`min-h-[40px] rounded-lg text-xs font-mono font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              tab === 'clone'
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Clone</span>
          </button>
        </div>

        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-800 text-xs text-rose-300 flex items-center gap-2 font-mono">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {tab === 'clone' && (
          <div>
            <label className="text-[10px] font-mono font-bold uppercase text-zinc-400 block mb-1">
              Sumber
            </label>
            <select
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#0c0d14] border border-[#262838] text-xs font-mono text-zinc-100 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              {workers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.id.toUpperCase()} ({w.hostname || w.name})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-[10px] font-mono font-bold uppercase text-zinc-400 block mb-1">
              ID Worker
            </label>
            <input
              type="text"
              value={workerId}
              onChange={(e) => handleIdChange(e.target.value)}
              placeholder="agy16"
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#0c0d14] border border-[#262838] text-xs font-mono text-zinc-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="text-[10px] font-mono font-bold uppercase text-zinc-400 block mb-1">
              Hostname
            </label>
            <input
              type="text"
              value={hostname}
              onChange={(e) => {
                setHostnameEdited(true);
                setHostname(e.target.value);
              }}
              placeholder="eka-16"
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#0c0d14] border border-[#262838] text-xs font-mono text-zinc-100 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {tab === 'create' ? (
          <div className="space-y-2.5">
            <div>
              <label className="text-[10px] font-mono font-bold uppercase text-zinc-400 block mb-1">
                Model
              </label>
              <select
                value={defaultModel}
                onChange={(e) => setDefaultModel(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#0c0d14] border border-[#262838] text-xs font-mono text-zinc-100 focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[10px] font-mono font-bold uppercase text-zinc-400 block mb-1">
                  Mode
                </label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as any)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#0c0d14] border border-[#262838] text-xs font-mono text-zinc-100 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="auto">auto</option>
                  <option value="accept-edits">accept-edits</option>
                  <option value="plan">plan</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] font-mono font-bold uppercase text-zinc-400 block mb-1">
                  Effort
                </label>
                <select
                  value={effort}
                  onChange={(e) => setEffort(e.target.value as any)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#0c0d14] border border-[#262838] text-xs font-mono text-zinc-100 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="xhigh">xhigh</option>
                  <option value="high">high</option>
                  <option value="medium">medium</option>
                  <option value="low">low</option>
                  <option value="max">max</option>
                </select>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <span className="text-[10px] font-mono font-bold uppercase text-zinc-400 block">
              Salin
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: 'Skills', val: copySkills, set: setCopySkills },
                { label: 'MCP', val: copyMcp, set: setCopyMcp },
                { label: 'Plugin', val: copyPlugins, set: setCopyPlugins },
                { label: 'Rules', val: copyRules, set: setCopyRules },
                { label: 'OAuth', val: includeAuth, set: setIncludeAuth }
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => item.set(!item.val)}
                  className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-mono font-medium transition-colors cursor-pointer ${
                    item.val
                      ? 'bg-blue-600/20 text-blue-300 border-blue-500/50'
                      : 'bg-[#0e0f16] text-zinc-500 border-[#222434]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="pt-0.5">
          <button
            type="button"
            onClick={() => setAutoExecute((v) => !v)}
            className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
              autoExecute
                ? 'bg-emerald-950/40 text-emerald-200 border-emerald-600/60'
                : 'bg-[#0e0f16] text-zinc-400 border-[#222434]'
            }`}
          >
            <div className="min-w-0">
              <div className="text-xs font-mono font-bold">
                Auto-Eksekusi (Always / Tanpa Tanya)
              </div>
              <div className="text-[10px] font-mono text-zinc-400 truncate">
                {autoExecute
                  ? 'always-proceed, command(*), mcp(*), mode auto'
                  : 'Mode tanya konfirmasi sebelum eksekusi'}
              </div>
            </div>
            <span className={`shrink-0 text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
              autoExecute
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-zinc-800 text-zinc-400 border-zinc-700'
            }`}>
              {autoExecute ? 'ALWAYS' : 'ASK'}
            </span>
          </button>
        </div>

        <div className="flex gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 btn-deep text-xs font-mono text-zinc-300 rounded-xl"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 min-h-[44px] btn-deep-primary text-xs font-mono font-semibold rounded-xl flex items-center justify-center gap-1.5"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : tab === 'create' ? (
              <Plus className="w-4 h-4" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            <span>{submitting ? 'Memproses' : tab === 'create' ? 'Buat' : 'Clone'}</span>
          </button>
        </div>
      </form>
    </BottomSheet>
  );
};
