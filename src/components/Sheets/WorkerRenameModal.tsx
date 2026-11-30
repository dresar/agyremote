import React, { useState, useEffect } from 'react';
import { BottomSheet } from './BottomSheet.tsx';
import { getWorkerDisplayName } from '../Cards/WorkerCard.tsx';
import type { WorkerProfile } from '../../types/telemetry.ts';
import { updateWorkerConfig } from '../../services/api.ts';
import { Loader2, AlertCircle, Check } from 'lucide-react';

interface WorkerRenameModalProps {
  worker: WorkerProfile | null;
  isOpen: boolean;
  onClose: () => void;
  onCompleted?: (updated: WorkerProfile) => void;
}

export const WorkerRenameModal: React.FC<WorkerRenameModalProps> = ({
  worker,
  isOpen,
  onClose,
  onCompleted
}) => {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && worker) {
      setName(getWorkerDisplayName(worker));
      setError(null);
    }
  }, [isOpen, worker]);

  if (!worker) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) {
      setError('Nama wajib diisi');
      return;
    }
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await updateWorkerConfig(worker.id, { hostname: clean });
      if (res.worker) {
        onCompleted?.(res.worker);
      }
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Gagal ubah nama');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={() => {
        if (!saving) onClose();
      }}
      title="Rename"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5 pb-2 select-none">
        <div>
          <label className="text-[11px] font-mono font-bold uppercase text-zinc-400 block mb-1.5">
            Nama ({worker.id.toUpperCase()})
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={48}
            autoFocus
            placeholder={worker.id.toUpperCase()}
            className="w-full min-h-[44px] px-3 rounded-xl bg-[#0c0d14] border border-[#262838] text-xs font-mono text-zinc-100 focus:outline-none focus:border-blue-500"
          />
        </div>

        {error && (
          <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-800 text-xs text-rose-300 flex items-center gap-2 font-mono">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="min-h-[44px] px-4 btn-deep text-xs font-mono text-zinc-300 rounded-xl cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="flex-1 min-h-[44px] btn-deep-primary text-xs font-mono font-semibold rounded-xl flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            <span>{saving ? 'Menyimpan' : 'Simpan'}</span>
          </button>
        </div>
      </form>
    </BottomSheet>
  );
};
