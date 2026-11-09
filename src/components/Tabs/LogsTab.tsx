import React, { useState, useEffect, useMemo } from 'react';
import { fetchWorkerTranscripts, fetchProcesses } from '../../services/api.ts';
import { ProcessCard } from '../Cards/ProcessCard.tsx';
import { ProcessDetailSheet } from '../Sheets/ProcessDetailSheet.tsx';
import { WorkerMultiSelect } from '../Common/WorkerMultiSelect.tsx';
import type { WorkerProfile, TranscriptItem, ProcessItem } from '../../types/telemetry.ts';
import {
  Clock,
  Loader2,
  RefreshCw,
  MessageSquare,
  Terminal,
  Search,
  Sparkles,
  ArrowRight
} from 'lucide-react';

interface LogsTabProps {
  workers: WorkerProfile[];
  onOpenConversation: (worker: WorkerProfile, initialPrompt?: string) => void;
}

interface WorkerTranscriptItem extends TranscriptItem {
  workerId?: string;
}

export const LogsTab: React.FC<LogsTabProps> = ({ workers, onOpenConversation }) => {
  const [activeSubTab, setActiveSubTab] = useState<'transcripts' | 'console'>('transcripts');

  const [selectedWorkers, setSelectedWorkers] = useState<string[]>(() => {
    const active = workers.filter((w) => w.authenticated);
    if (active.length > 0) return [active[0].id];
    if (workers.length > 0) return [workers[0].id];
    return ['agy01'];
  });

  const [transcripts, setTranscripts] = useState<WorkerTranscriptItem[]>([]);
  const [loadingTranscripts, setLoadingTranscripts] = useState(false);

  const [processes, setProcesses] = useState<ProcessItem[]>([]);
  const [loadingProcesses, setLoadingProcesses] = useState(false);
  const [searchProc, setSearchProc] = useState('');
  const [sortBy, setSortBy] = useState<'cpu' | 'mem' | 'pid'>('cpu');
  const [selectedProcess, setSelectedProcess] = useState<ProcessItem | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const workerIds = useMemo(() => workers.map((w) => w.id), [workers]);

  useEffect(() => {
    if (workers.length > 0 && selectedWorkers.length === 0) {
      setSelectedWorkers([workers[0].id]);
    }
  }, [workers]);

  const loadTranscripts = async () => {
    if (selectedWorkers.length === 0) {
      setTranscripts([]);
      return;
    }
    setLoadingTranscripts(true);
    try {
      const results = await Promise.all(
        selectedWorkers.map(async (id) => {
          try {
            const items = await fetchWorkerTranscripts(id);
            return items.map((it) => ({ ...it, workerId: id }));
          } catch {
            return [];
          }
        })
      );
      const merged = results.flat().sort((a, b) => {
        const ta = new Date(a.last_updated_at).getTime() || 0;
        const tb = new Date(b.last_updated_at).getTime() || 0;
        return tb - ta;
      });
      setTranscripts(merged);
    } finally {
      setLoadingTranscripts(false);
    }
  };

  const loadProcesses = () => {
    setLoadingProcesses(true);
    fetchProcesses()
      .then((items) => setProcesses(items))
      .catch(() => setProcesses([]))
      .finally(() => setLoadingProcesses(false));
  };

  useEffect(() => {
    if (activeSubTab === 'transcripts') {
      loadTranscripts();
    } else {
      loadProcesses();
    }
  }, [selectedWorkers, activeSubTab]);

  const filteredProcesses = useMemo(() => {
    return processes
      .filter((p) => {
        const query = searchProc.toLowerCase();
        return (
          p.command.toLowerCase().includes(query) ||
          p.user.toLowerCase().includes(query) ||
          p.pid.toString().includes(query)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'cpu') return b.cpu - a.cpu;
        if (sortBy === 'mem') return b.mem - a.mem;
        return b.pid - a.pid;
      });
  }, [processes, searchProc, sortBy]);

  return (
    <div className="space-y-3.5 pb-6">
      <div className="flex items-center justify-between pb-1 border-b border-[#1f212d]">
        <div className="flex p-0.5 rounded-xl bg-[#14151e] border border-[#262835]">
          <button
            onClick={() => setActiveSubTab('transcripts')}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeSubTab === 'transcripts'
                ? 'bg-[#222434] text-white shadow-xs'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-blue-400" />
            <span>Chat</span>
          </button>
          <button
            onClick={() => setActiveSubTab('console')}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeSubTab === 'console'
                ? 'bg-[#222434] text-white shadow-xs'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Terminal className="w-3.5 h-3.5 text-purple-400" />
            <span>Konsol</span>
          </button>
        </div>

        <button
          onClick={activeSubTab === 'transcripts' ? loadTranscripts : loadProcesses}
          className="btn-deep p-2 rounded-xl text-zinc-300 hover:text-white cursor-pointer"
          title="Refresh"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${
              loadingTranscripts || loadingProcesses ? 'animate-spin' : ''
            }`}
          />
        </button>
      </div>

      {activeSubTab === 'transcripts' ? (
        <div className="space-y-3">
          <div className="w-full sm:w-72">
            <WorkerMultiSelect
              selectedWorkers={selectedWorkers}
              onChange={setSelectedWorkers}
              allWorkers={workerIds}
              placeholder="Worker"
            />
          </div>

          <div className="space-y-2.5">
            {loadingTranscripts && transcripts.length === 0 ? (
              <div className="flex items-center justify-center py-12 text-zinc-500 gap-2 text-xs font-mono">
                <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
              </div>
            ) : transcripts.length === 0 ? (
              <div className="card text-center py-12 text-zinc-400 text-xs font-mono border-[#252736] bg-[#14151e] rounded-2xl shadow-xl space-y-2">
                <p>Kosong</p>
                {workers.length > 0 && workers[0].authenticated && (
                  <button
                    onClick={() => onOpenConversation(workers[0])}
                    className="btn-deep-primary px-3 py-1 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Mulai</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {transcripts.map((t) => {
                  const targetWorker = workers.find((w) => w.id === t.workerId) || workers[0];
                  return (
                    <div
                      key={`${t.workerId}-${t.conversation_id}`}
                      onClick={() => targetWorker && onOpenConversation(targetWorker, t.first_prompt)}
                      className="card p-4 space-y-2.5 border-[#252736] bg-gradient-to-b from-[#181924] to-[#12131b] hover:border-[#3b3f55] rounded-2xl shadow-xl transition-all cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-xs text-zinc-400 pb-2 border-b border-[#1f212e]">
                        <div className="flex items-center gap-1.5">
                          {t.workerId && (
                            <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-blue-950/70 text-blue-300 border border-blue-800 font-bold">
                              {t.workerId}
                            </span>
                          )}
                          <span className="font-semibold text-zinc-200 uppercase tracking-tight">
                            #{t.conversation_id.slice(0, 8)}
                          </span>
                        </div>
                        <span className="flex items-center gap-1.5 text-zinc-400 text-[11px] font-mono">
                          <Clock className="w-3 h-3" />
                          {new Date(t.last_updated_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                      </div>

                      <div>
                        <div className="text-xs text-zinc-100 font-medium line-clamp-2">
                          {t.first_prompt}
                        </div>
                      </div>

                      {t.last_response && (
                        <div className="text-xs text-zinc-300 line-clamp-2 bg-[#12131b] p-2.5 rounded-xl border border-[#232535] leading-relaxed">
                          {t.last_response}
                        </div>
                      )}

                      <div className="pt-1 flex items-center justify-between text-blue-400 text-xs font-medium font-mono">
                        <span>{t.turn_count || 1} turn</span>
                        <span className="flex items-center gap-1 hover:underline">
                          <span>Buka</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchProc}
              onChange={(e) => setSearchProc(e.target.value)}
              placeholder="Cari..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#14151e] border border-[#262836] text-xs font-mono text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500 shadow-inner"
            />
          </div>

          <div className="flex items-center justify-between px-1 font-mono">
            <div className="flex gap-1.5">
              {(['cpu', 'mem', 'pid'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setSortBy(mode)}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium uppercase transition-colors border cursor-pointer ${
                    sortBy === mode
                      ? 'bg-blue-600 text-white border-blue-500 shadow-sm'
                      : 'bg-[#151620] border-[#262836] text-zinc-400 hover:bg-[#1d1f2c]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <span className="text-xs text-zinc-400">{filteredProcesses.length}</span>
          </div>

          <div className="space-y-2">
            {loadingProcesses && processes.length === 0 ? (
              <div className="flex items-center justify-center py-12 text-zinc-500 gap-2 text-xs font-mono">
                <Loader2 className="w-4 h-4 animate-spin text-purple-400" />
              </div>
            ) : filteredProcesses.length === 0 ? (
              <div className="card text-center py-10 rounded-2xl bg-[#14151e] border border-[#252736] text-zinc-400 text-xs font-mono shadow-xl">
                Kosong
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {filteredProcesses.map((p) => (
                  <ProcessCard
                    key={p.pid}
                    process={p}
                    onSelect={(proc) => {
                      setSelectedProcess(proc);
                      setIsDetailOpen(true);
                    }}
                    onKill={(proc) => {
                      setSelectedProcess(proc);
                      setIsDetailOpen(true);
                    }}
                  />
                ))}
              </div>
            )}
          </div>

          <ProcessDetailSheet
            process={selectedProcess}
            isOpen={isDetailOpen}
            onClose={() => setIsDetailOpen(false)}
            onTerminated={(pid) => {
              setProcesses((prev) => prev.filter((p) => p.pid !== pid));
            }}
          />
        </div>
      )}
    </div>
  );
};
