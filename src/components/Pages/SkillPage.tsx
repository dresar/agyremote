import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Search,
  Plus,
  Trash2,
  Edit3,
  Download,
  Layers,
  RefreshCw,
  Loader2,
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { fetchSkills, deleteSkill, installSkill } from '../../services/api.ts';
import { WorkerMultiSelect } from '../Common/WorkerMultiSelect.tsx';
import type { SkillItem } from '../../types/telemetry.ts';

interface SkillPageProps {
  onBack: () => void;
  onNavigate: (path: string) => void;
}

export const SkillPage: React.FC<SkillPageProps> = ({ onBack, onNavigate }) => {
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [allWorkers, setAllWorkers] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedWorkers, setSelectedWorkers] = useState<string[]>([]);

  const [isInstallOpen, setIsInstallOpen] = useState(false);
  const [installSource, setInstallSource] = useState('');
  const [installing, setInstalling] = useState(false);
  const [installTargetWorkers, setInstallTargetWorkers] = useState<string[]>([]);

  const [deletingName, setDeletingName] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchSkills();
      setSkills(res.skills || []);
      if (res.workers && res.workers.length > 0) {
        setAllWorkers(res.workers);
        setSelectedWorkers((prev) => (prev.length === 0 ? res.workers : prev));
        setInstallTargetWorkers((prev) => (prev.length === 0 ? res.workers : prev));
      }
    } catch {
      setNotice({ type: 'err', text: 'Gagal' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 3000);
  };

  const handleInstall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!installSource.trim()) return;
    setInstalling(true);
    try {
      await installSkill({
        source: installSource.trim(),
        targetWorkers: installTargetWorkers
      });
      showNotice('ok', 'Terpasang');
      setInstallSource('');
      setIsInstallOpen(false);
      await loadData();
    } catch (err: any) {
      showNotice('err', err?.message || 'Gagal');
    } finally {
      setInstalling(false);
    }
  };

  const handleDelete = async (rawName: string) => {
    const cleanName = decodeURIComponent(rawName);
    setDeletingName(cleanName);
    try {
      await deleteSkill(cleanName);
      showNotice('ok', 'Dihapus');
      setConfirmDelete(null);
      await loadData();
    } catch (err: any) {
      showNotice('err', err?.message || 'Gagal');
    } finally {
      setDeletingName(null);
    }
  };

  const filteredSkills = skills.filter((item) => {
    const cleanItemName = decodeURIComponent(item.name).toLowerCase();
    const cleanSearch = search.trim().toLowerCase();
    const matchesSearch =
      !cleanSearch ||
      cleanItemName.includes(cleanSearch) ||
      (item.description && item.description.toLowerCase().includes(cleanSearch));

    if (!matchesSearch) return false;

    if (allWorkers.length > 0 && selectedWorkers.length === allWorkers.length) return true;
    if (!item.workers || item.workers.length === 0) return true;

    return item.workers.some((w) => selectedWorkers.includes(w.toLowerCase()));
  });

  return (
    <div className="space-y-4 pb-12 select-none w-full max-w-5xl mx-auto px-1 sm:px-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] p-2 rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-[#1a1b26] flex items-center justify-center transition-colors cursor-pointer"
            title="Kembali"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-bold text-zinc-100 font-mono tracking-tight flex items-center gap-2">
              <Layers className="w-4 h-4 text-purple-400" />
              <span>Skill</span>
            </h1>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[#1c1d2b] text-zinc-400 border border-[#2b2d3e]">
              {skills.length}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="min-h-[44px] min-w-[44px] p-2.5 rounded-xl border border-[#262838] bg-[#141520] hover:bg-[#1a1c2a] text-zinc-300 flex items-center justify-center cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/skills/new')}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-mono text-xs font-semibold flex items-center gap-1.5 shadow-lg shadow-blue-900/30 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-xl border text-xs font-mono flex items-center gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800'
              : 'bg-rose-950/60 text-rose-300 border-rose-800'
          }`}
        >
          {notice.type === 'ok' ? (
            <Check className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      <div className="rounded-2xl border border-[#242636] bg-[#141520] overflow-hidden">
        <button
          type="button"
          onClick={() => setIsInstallOpen((prev) => !prev)}
          className="w-full p-3.5 flex items-center justify-between text-xs font-mono font-semibold text-zinc-300 hover:text-zinc-100 cursor-pointer min-h-[44px]"
        >
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4 text-purple-400" />
            <span>Install</span>
          </div>
          {isInstallOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {isInstallOpen && (
          <form onSubmit={handleInstall} className="p-3.5 pt-1 border-t border-[#1f212e] space-y-3">
            <div>
              <label className="block text-[11px] font-mono text-zinc-400 mb-1">
                Sumber
              </label>
              <input
                type="text"
                value={installSource}
                onChange={(e) => setInstallSource(e.target.value)}
                placeholder="github:user/repo"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0a0b10] border border-[#262838] text-xs font-mono text-zinc-200 focus:outline-none focus:border-purple-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono text-zinc-400 mb-1">
                Target
              </label>
              <WorkerMultiSelect
                selectedWorkers={installTargetWorkers}
                onChange={setInstallTargetWorkers}
                allWorkers={allWorkers}
              />
            </div>

            <button
              type="submit"
              disabled={installing || !installSource.trim()}
              className="min-h-[44px] w-full py-2 px-4 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-mono font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all"
            >
              {installing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>Install</span>
            </button>
          </form>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari..."
            className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl bg-[#12131b] border border-[#232535] text-xs font-mono text-zinc-200 focus:outline-none focus:border-blue-500"
          />
        </div>

        <WorkerMultiSelect
          selectedWorkers={selectedWorkers}
          onChange={setSelectedWorkers}
          allWorkers={allWorkers}
          placeholder="Worker"
        />
      </div>

      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-6 h-6 text-purple-400 animate-spin" />
        </div>
      ) : filteredSkills.length === 0 ? (
        <div className="p-8 rounded-2xl border border-[#242636] bg-[#141520] text-center space-y-2">
          <Layers className="w-8 h-8 text-zinc-600 mx-auto" />
          <p className="text-xs font-mono text-zinc-400">Kosong</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredSkills.map((item) => {
            const displayName = decodeURIComponent(item.name);
            return (
              <div
                key={item.name}
                className="p-3.5 rounded-2xl border border-[#242636] bg-gradient-to-b from-[#181924] to-[#12131b] shadow-xl flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold font-mono text-zinc-100 truncate">
                      {displayName}
                    </h3>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-950/70 text-purple-300 border border-purple-800 shrink-0">
                      {item.workers?.length || allWorkers.length}
                    </span>
                  </div>

                  {item.description && (
                    <p className="text-[11px] font-mono text-zinc-400 line-clamp-2 leading-relaxed">
                      {item.description}
                    </p>
                  )}

                  {item.workers && item.workers.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {item.workers.slice(0, 5).map((w) => (
                        <span
                          key={w}
                          className="text-[9px] font-mono uppercase px-1.5 py-0.2 rounded bg-[#0e0f17] text-zinc-400 border border-[#232535]"
                        >
                          {w}
                        </span>
                      ))}
                      {item.workers.length > 5 && (
                        <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-[#0e0f17] text-zinc-500 border border-[#232535]">
                          +{item.workers.length - 5}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1f212e]">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/skills/${encodeURIComponent(displayName)}`)}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#1e202e] hover:bg-[#282b3d] text-zinc-200 text-xs font-mono font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-blue-400" />
                    <span>Edit</span>
                  </button>

                  {confirmDelete === item.name ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={deletingName === cleanItemNameOrRaw(displayName)}
                        onClick={() => handleDelete(item.name)}
                        className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-mono font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        {deletingName === displayName ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <span>Hapus</span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(null)}
                        className="min-h-[40px] px-2 py-1.5 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-mono cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(item.name)}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-xl text-zinc-500 hover:text-rose-400 hover:bg-rose-950/30 transition-colors cursor-pointer"
                      title="Hapus"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

function cleanItemNameOrRaw(name: string): string {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}
