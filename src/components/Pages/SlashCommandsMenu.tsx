import React, { useState, useEffect } from 'react';
import {
  Activity,
  Users,
  BarChart2,
  Terminal,
  Zap,
  Sparkles,
  BookOpen,
  Share2,
  Trash2,
  RefreshCw,
  GitBranch,
  Puzzle,
  Server,
  Bot,
  Target,
  Maximize2,
  Calendar,
  Globe,
  Layers,
  Search
} from 'lucide-react';
import type { WorkerPaletteItem } from '../../types/telemetry.ts';
import { fetchWorkerPalette } from '../../services/api.ts';

const CACHE_TTL = 2 * 60 * 1000;
const paletteCache: Map<string, { ts: number; items: WorkerPaletteItem[] }> = new Map();

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  command: Zap,
  workflow: GitBranch,
  skill: BookOpen,
  plugin: Puzzle,
  mcp: Server,
  agent: Bot
};

const CATEGORY_COLORS: Record<string, string> = {
  command: 'text-blue-400',
  workflow: 'text-purple-400',
  skill: 'text-emerald-400',
  plugin: 'text-amber-400',
  mcp: 'text-cyan-400',
  agent: 'text-rose-400'
};

const STATIC_FALLBACK: WorkerPaletteItem[] = [
  { id: 'cmd_plan', cmd: '/plan', name: 'Plan', description: 'Mode rencana langkah terstruktur sebelum edit', category: 'command', insertText: '/plan ', localCluster: false },
  { id: 'cmd_goal', cmd: '/goal', name: 'Goal', description: 'Eksekusi penuh hingga tujuan tercapai', category: 'command', insertText: '/goal ', localCluster: false },
  { id: 'cmd_boost', cmd: '/boost', name: 'Boost', description: 'Deep thinking & verifikasi ketat multi-perspektif', category: 'command', insertText: '/boost ', localCluster: false },
  { id: 'cmd_teamwork', cmd: '/teamwork', name: 'Teamwork', description: 'Koordinasi multi-agent / subagent paralel', category: 'command', insertText: '/teamwork ', localCluster: false },
  { id: 'cmd_grill', cmd: '/grill-me', name: 'Grill Me', description: 'Stress-test asumsi & desain lewat tanya jawab', category: 'command', insertText: '/grill-me ', localCluster: false },
  { id: 'cmd_learn', cmd: '/learn', name: 'Learn', description: 'Simpan pola solusi & aturan untuk sesi berikutnya', category: 'command', insertText: '/learn ', localCluster: false },
  { id: 'cmd_compact', cmd: '/compact', name: 'Compact', description: 'Ringkas konteks percakapan saat ini', category: 'command', insertText: '/compact ', localCluster: false },
  { id: 'cmd_schedule', cmd: '/schedule', name: 'Schedule', description: 'Jadwalkan timer atau cron job berulang', category: 'command', insertText: '/schedule ', localCluster: false },
  { id: 'cmd_browser', cmd: '/browser', name: 'Browser', description: 'Buka & inspeksi web via browser agent', category: 'command', insertText: '/browser ', localCluster: false },
  { id: 'cmd_swarm', cmd: '/swarm', name: 'Swarm', description: 'Kelola swarm worker paralel', category: 'command', insertText: '/swarm ', localCluster: false },
  { id: 'cmd_status', cmd: '/status', name: 'Status', description: 'Cek kesehatan kluster & koneksi langsung', category: 'command', insertText: '/status', localCluster: true },
  { id: 'cmd_workers', cmd: '/workers', name: 'Workers', description: 'Daftar worker aktif & status auth', category: 'command', insertText: '/workers', localCluster: true },
  { id: 'cmd_usage', cmd: '/usage', name: 'Usage', description: 'Cek sisa kuota & vitals VPS', category: 'command', insertText: '/usage', localCluster: true },
  { id: 'cmd_ps', cmd: '/ps', name: 'Proses', description: 'Daftar proses berjalan di VPS', category: 'command', insertText: '/ps', localCluster: true },
  { id: 'cmd_refresh', cmd: '/refresh', name: 'Refresh', description: 'Sinkronisasi data kluster & percakapan', category: 'command', insertText: '/refresh', localCluster: true },
  { id: 'cmd_clear', cmd: '/clear', name: 'Clear', description: 'Mulai percakapan baru', category: 'command', insertText: '/clear', localCluster: true }
];

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  cmd_status: Activity, cmd_workers: Users, cmd_usage: BarChart2, cmd_ps: Terminal, cmd_clear: Trash2,
  cmd_refresh: RefreshCw, cmd_plan: Sparkles, cmd_goal: Target, cmd_boost: Maximize2, cmd_teamwork: Share2,
  cmd_learn: BookOpen, cmd_compact: Layers, cmd_schedule: Calendar, cmd_browser: Globe, cmd_swarm: Share2, cmd_grill: Bot
};

interface SlashCommandsMenuProps {
  workerId?: string;
  filter: string;
  showSearchBar?: boolean;
  onSelect: (insertText: string, item?: WorkerPaletteItem) => void;
  onClose: () => void;
}

export const SlashCommandsMenu: React.FC<SlashCommandsMenuProps> = ({
  workerId,
  filter,
  showSearchBar = false,
  onSelect,
  onClose
}) => {
  const [items, setItems] = useState<WorkerPaletteItem[]>(STATIC_FALLBACK);
  const [loading, setLoading] = useState(false);
  const [activeCategory, setActiveCategory] = useState<'all' | WorkerPaletteItem['category']>('all');
  const [localSearch, setLocalSearch] = useState('');

  useEffect(() => {
    if (!workerId) return;
    const cached = paletteCache.get(workerId);
    if (cached && Date.now() - cached.ts < CACHE_TTL) {
      setItems(cached.items);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchWorkerPalette(workerId)
      .then((res) => {
        if (cancelled) return;
        if (res && Array.isArray(res.items) && res.items.length > 0) {
          paletteCache.set(workerId, { ts: Date.now(), items: res.items });
          setItems(res.items);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [workerId]);

  const rawQuery = localSearch.trim() ? localSearch.trim() : filter;
  const query = rawQuery.startsWith('/') ? rawQuery.slice(1).toLowerCase() : rawQuery.toLowerCase();

  const filtered = items.filter((c) => {
    if (activeCategory !== 'all' && c.category !== activeCategory) return false;
    if (!query) return true;
    return (
      c.cmd.toLowerCase().includes(query) ||
      c.name.toLowerCase().includes(query) ||
      c.description.toLowerCase().includes(query) ||
      c.category.toLowerCase().includes(query)
    );
  });

  const categoryOrder: WorkerPaletteItem['category'][] = ['command', 'skill', 'workflow', 'mcp', 'agent', 'plugin'];
  const counts: Record<string, number> = {};
  for (const it of items) {
    counts[it.category] = (counts[it.category] || 0) + 1;
  }

  const grouped: Record<string, WorkerPaletteItem[]> = {};
  for (const item of filtered) {
    if (!grouped[item.category]) grouped[item.category] = [];
    grouped[item.category].push(item);
  }

  return (
    <div className="absolute bottom-full left-0 right-0 mb-2 rounded-2xl bg-[#13141c] border border-[#272832] shadow-2xl overflow-hidden z-40 flex flex-col max-h-80">
      <div className="px-3 py-2 bg-[#0e0f16] border-b border-[#20222a] space-y-1.5 shrink-0">
        <div className="flex items-center justify-between text-[10px] font-mono uppercase text-zinc-400 font-semibold">
          <span>
            {loading ? 'Memuat skills & tools...' : `Remote Palette (${filtered.length}/${items.length})`}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-white font-sans normal-case text-[11px] cursor-pointer"
          >
            Tutup
          </button>
        </div>

        {showSearchBar && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Cari /plan, skill, workflow, MCP, agent..."
              autoFocus
              className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[#161824] border border-[#282a3a] text-[11px] font-mono text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500"
            />
          </div>
        )}

        <div className="flex gap-1 overflow-x-auto scrollbar-none pb-0.5">
          {[
            { id: 'all' as const, label: `Semua (${items.length})` },
            { id: 'command' as const, label: `Cmd (${counts.command || 0})` },
            { id: 'skill' as const, label: `Skill (${counts.skill || 0})` },
            { id: 'workflow' as const, label: `Flow (${counts.workflow || 0})` },
            { id: 'mcp' as const, label: `MCP (${counts.mcp || 0})` },
            { id: 'agent' as const, label: `Agent (${counts.agent || 0})` },
            { id: 'plugin' as const, label: `Plugin (${counts.plugin || 0})` }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveCategory(tab.id)}
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono whitespace-nowrap border cursor-pointer transition-colors ${
                activeCategory === tab.id
                  ? 'bg-blue-600 text-white border-blue-500'
                  : 'bg-[#161722] text-zinc-400 border-[#262838] hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-y-auto flex-1">
        {filtered.length === 0 && !loading ? (
          <div className="py-6 text-center text-[11px] font-mono text-zinc-500">
            Tidak ada perintah atau skill yang cocok
          </div>
        ) : (
          categoryOrder.map((cat) => {
            const catItems = grouped[cat];
            if (!catItems || catItems.length === 0) return null;
            const CatIcon = CATEGORY_ICONS[cat] || Zap;
            const catColor = CATEGORY_COLORS[cat] || 'text-zinc-400';
            return (
              <div key={cat}>
                <div className={`px-3 py-1 text-[9px] font-mono uppercase font-bold ${catColor} bg-[#0f1018] flex items-center gap-1.5 border-b border-[#1a1b22] sticky top-0`}>
                  <CatIcon className="w-3 h-3" />
                  <span>{cat} ({catItems.length})</span>
                </div>
                {catItems.map((item) => {
                  const ItemIcon = ICON_MAP[item.id] || CATEGORY_ICONS[item.category] || Zap;
                  const iconColor = CATEGORY_COLORS[item.category] || 'text-zinc-400';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelect(item.insertText, item)}
                      className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-[#1f2029] active:bg-[#1a1b22] transition-colors border-b border-[#1a1b22]/60 cursor-pointer"
                    >
                      <div className={`p-1 rounded bg-[#1c1d25] border border-[#2c2e3a] ${iconColor} shrink-0`}>
                        <ItemIcon className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className={`font-mono text-[11px] font-bold ${iconColor} shrink-0`}>
                            {item.cmd}
                          </span>
                          <span className="text-[11px] font-semibold text-zinc-200 truncate">
                            {item.name}
                          </span>
                        </div>
                        <div className="text-[10px] text-zinc-500 truncate">{item.description}</div>
                      </div>
                      {item.localCluster ? (
                        <span className="shrink-0 text-[9px] font-mono px-1.5 py-0.5 rounded bg-blue-950/60 text-blue-400 border border-blue-800/50">
                          local
                        </span>
                      ) : item.source ? (
                        <span className="shrink-0 text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#1a1c28] text-zinc-400 border border-[#2a2d3e]">
                          {item.source}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
