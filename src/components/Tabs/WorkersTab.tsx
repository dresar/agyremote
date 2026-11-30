import React, { useState } from 'react';
import { WorkerCard, getWorkerDisplayName } from '../Cards/WorkerCard.tsx';
import { WorkerCreateCloneModal } from '../Sheets/WorkerCreateCloneModal.tsx';
import { WorkerRenameModal } from '../Sheets/WorkerRenameModal.tsx';
import { BottomSheet } from '../Sheets/BottomSheet.tsx';
import type { WorkerProfile, ModelOption } from '../../types/telemetry.ts';
import type { WorkerSection } from '../Pages/WorkerWorkspacePage.tsx';
import { deleteWorker, startWorkerDaemon, stopWorkerDaemon } from '../../services/api.ts';
import {
  Search,
  RefreshCw,
  Plus,
  Trash2,
  Loader2,
  AlertCircle,
  FolderOpen,
  SlidersHorizontal,
  Server,
  Puzzle,
  Shield,
  Copy,
  Cpu,
  Power,
  LogIn,
  Pencil
} from 'lucide-react';

interface WorkersTabProps {
  workers: WorkerProfile[];
  models: ModelOption[];
  suggestedNextId?: string;
  loading: boolean;
  onRefresh: () => void;
  onWorkerUpdated?: (worker?: WorkerProfile) => void;
  onSelectWorker: (worker: WorkerProfile, section?: WorkerSection) => void;
  onLaunchPrompt: (worker: WorkerProfile) => void;
  onOpenUsage?: () => void;
  onOpenAccount?: (workerId?: string) => void;
}

export const WorkersTab: React.FC<WorkersTabProps> = ({
  workers,
  models,
  suggestedNextId = 'agy16',
  loading,
  onRefresh,
  onWorkerUpdated,
  onSelectWorker,
  onLaunchPrompt,
  onOpenUsage,
  onOpenAccount
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'idle' | 'off'>('all');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'clone'>('create');
  const [cloneSource, setCloneSource] = useState<string | undefined>(undefined);

  const [menuWorker, setMenuWorker] = useState<WorkerProfile | null>(null);
  const [renameTarget, setRenameTarget] = useState<WorkerProfile | null>(null);
  const [togglingDaemon, setTogglingDaemon] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<WorkerProfile | null>(null);
  const [forceDelete, setForceDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const filtered = workers.filter((w) => {
    const matchesSearch =
      w.id.toLowerCase().includes(search.toLowerCase()) ||
      (w.name && w.name.toLowerCase().includes(search.toLowerCase())) ||
      (w.email && w.email.toLowerCase().includes(search.toLowerCase())) ||
      (w.hostname && w.hostname.toLowerCase().includes(search.toLowerCase()));

    if (!matchesSearch) return false;

    if (filter === 'active') return w.status === 'running' || !!w.activeSession;
    if (filter === 'idle') return w.authenticated && w.status !== 'running';
    if (filter === 'off') return !w.authenticated;
    return true;
  });

  const activeCount = workers.filter((w) => w.status === 'running' || !!w.activeSession).length;
  const onlineCount = workers.filter((w) => w.authenticated && w.status !== 'running').length;
  const offlineCount = workers.filter((w) => !w.authenticated).length;

  const openCreateModal = () => {
    setModalMode('create');
    setCloneSource(undefined);
    setIsModalOpen(true);
  };

  const openCloneModal = (worker: WorkerProfile) => {
    setMenuWorker(null);
    setModalMode('clone');
    setCloneSource(worker.id);
    setIsModalOpen(true);
  };

  const handleToggleMenuDaemon = async () => {
    if (!menuWorker || togglingDaemon) return;
    setTogglingDaemon(true);
    try {
      if (menuWorker.daemonActive) {
        await stopWorkerDaemon(menuWorker.id);
      } else {
        await startWorkerDaemon(menuWorker.id);
      }
      setMenuWorker(null);
      onRefresh();
    } catch {
    } finally {
      setTogglingDaemon(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteWorker(deleteTarget.id, forceDelete);
      setDeleteTarget(null);
      setForceDelete(false);
      onRefresh();
    } catch (err: any) {
      setDeleteError(err?.message || 'Gagal menghapus worker');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-3 pb-6">
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari worker..."
            className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl bg-[#14151e] border border-[#262836] text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500 shadow-inner"
          />
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="btn-deep min-h-[42px] min-w-[42px] p-2 rounded-xl text-zinc-300 hover:text-white shrink-0"
          title="Segarkan"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>

        <button
          type="button"
          onClick={openCreateModal}
          className="btn-deep-primary min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-mono font-semibold shrink-0"
          title="Tambah"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah</span>
        </button>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
        {[
          { id: 'all', label: `Semua (${workers.length})` },
          { id: 'idle', label: `Online (${onlineCount})` },
          { id: 'active', label: `Prompting (${activeCount})` },
          { id: 'off', label: `Offline (${offlineCount})` }
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setFilter(item.id as any)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors border cursor-pointer ${
              filter === item.id
                ? 'bg-blue-600 text-white border-blue-500 shadow-sm'
                : 'bg-[#151620] text-zinc-400 border-[#262836] hover:bg-[#1d1f2c]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="card text-center py-10 text-zinc-400 text-xs border-[#252736] bg-[#14151e] rounded-2xl shadow-xl">
          Kosong
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {filtered.map((worker) => (
            <WorkerCard
              key={worker.id}
              worker={worker}
              onSelect={(w) => onSelectWorker(w, 'chat')}
              onLaunchPrompt={onLaunchPrompt}
              onOpenMenu={(w) => setMenuWorker(w)}
              onOpenAccount={onOpenAccount}
              onRefresh={onRefresh}
            />
          ))}
        </div>
      )}

      <BottomSheet
        isOpen={!!menuWorker}
        onClose={() => setMenuWorker(null)}
        title={menuWorker ? getWorkerDisplayName(menuWorker) : 'Worker'}
      >
        {menuWorker && (
          <div className="space-y-3 pb-2 select-none">
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Rename', Icon: Pencil, color: 'text-amber-300', action: () => { const w = menuWorker; setMenuWorker(null); setRenameTarget(w); } },
                { label: 'Workspace', Icon: FolderOpen, color: 'text-blue-400', action: () => { const w = menuWorker; setMenuWorker(null); onSelectWorker(w, 'chat'); } },
                { label: 'Config', Icon: SlidersHorizontal, color: 'text-purple-400', action: () => { const w = menuWorker; setMenuWorker(null); onSelectWorker(w, 'config'); } },
                { label: 'MCP', Icon: Server, color: 'text-cyan-400', action: () => { const w = menuWorker; setMenuWorker(null); onSelectWorker(w, 'mcp'); } },
                { label: 'Plugin', Icon: Puzzle, color: 'text-pink-400', action: () => { const w = menuWorker; setMenuWorker(null); onSelectWorker(w, 'plugin'); } },
                { label: 'Rules', Icon: Shield, color: 'text-emerald-400', action: () => { const w = menuWorker; setMenuWorker(null); onSelectWorker(w, 'rules'); } },
                { label: 'Clone', Icon: Copy, color: 'text-sky-400', action: () => openCloneModal(menuWorker) },
                { label: 'Usage', Icon: Cpu, color: 'text-emerald-400', action: () => { setMenuWorker(null); onOpenUsage?.(); } },
                { label: 'Akun', Icon: LogIn, color: 'text-amber-400', action: () => { const wid = menuWorker.id; setMenuWorker(null); onOpenAccount?.(wid); } }
              ].map(({ label, Icon, color, action }) => (
                <button
                  key={label}
                  type="button"
                  onClick={action}
                  className="min-h-[46px] px-3.5 rounded-xl bg-[#13141c] hover:bg-[#1b1d2b] border border-[#252736] text-xs font-mono font-medium text-zinc-100 flex items-center gap-2.5 cursor-pointer"
                >
                  <Icon className={`w-4 h-4 ${color} shrink-0`} />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {menuWorker.authenticated && (
              <button
                type="button"
                disabled={togglingDaemon}
                onClick={handleToggleMenuDaemon}
                className={`w-full min-h-[44px] rounded-xl text-xs font-mono font-semibold flex items-center justify-center gap-2 border cursor-pointer ${
                  menuWorker.daemonActive
                    ? 'bg-rose-950/40 text-rose-300 border-rose-800/60'
                    : 'bg-emerald-950/40 text-emerald-300 border-emerald-800/60'
                }`}
              >
                {togglingDaemon ? <Loader2 className="w-4 h-4 animate-spin" /> : <Power className="w-4 h-4" />}
                <span>{menuWorker.daemonActive ? 'Matikan Daemon' : 'Hidupkan Daemon'}</span>
              </button>
            )}

            {menuWorker.id !== 'agy01' && (
              <button
                type="button"
                onClick={() => {
                  const target = menuWorker;
                  setMenuWorker(null);
                  setDeleteError(null);
                  setForceDelete(false);
                  setDeleteTarget(target);
                }}
                className="w-full min-h-[44px] btn-deep-danger rounded-xl text-xs font-mono font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Hapus Worker</span>
              </button>
            )}
          </div>
        )}
      </BottomSheet>

      <WorkerCreateCloneModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        workers={workers}
        models={models}
        suggestedNextId={suggestedNextId}
        initialMode={modalMode}
        initialSourceId={cloneSource}
        onCompleted={() => onRefresh()}
      />

      <WorkerRenameModal
        worker={renameTarget}
        isOpen={!!renameTarget}
        onClose={() => setRenameTarget(null)}
        onCompleted={(updated) => {
          if (onWorkerUpdated) {
            onWorkerUpdated(updated);
          } else {
            onRefresh();
          }
        }}
      />

      <BottomSheet
        isOpen={!!deleteTarget}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="Hapus"
      >
        {deleteTarget && (
          <div className="space-y-3.5 pb-2 select-none">
            <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-800/50 text-xs font-mono text-zinc-200 space-y-1">
              <div className="font-bold text-rose-300">{getWorkerDisplayName(deleteTarget)}</div>
              <div className="text-zinc-400 truncate">
                {deleteTarget.email && deleteTarget.email !== '-' ? deleteTarget.email : 'Offline'}
              </div>
            </div>

            {deleteError && (
              <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-800 text-xs text-rose-300 flex items-center gap-2 font-mono">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setForceDelete((v) => !v)}
              className={`w-full min-h-[42px] px-3 rounded-xl border text-xs font-mono flex items-center justify-between cursor-pointer ${
                forceDelete
                  ? 'bg-rose-950/40 text-rose-200 border-rose-700'
                  : 'bg-[#12131b] text-zinc-400 border-[#252736]'
              }`}
            >
              <span>Hapus Paksa</span>
              <span className="text-[10px] uppercase">{forceDelete ? 'Ya' : 'Tidak'}</span>
            </button>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[44px] px-4 btn-deep text-xs font-mono text-zinc-300 rounded-xl"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="flex-1 min-h-[44px] btn-deep-danger text-xs font-mono font-semibold rounded-xl flex items-center justify-center gap-1.5"
              >
                {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                <span>{deleting ? 'Menghapus' : 'Hapus'}</span>
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
