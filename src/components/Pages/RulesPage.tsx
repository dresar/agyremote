import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Shield,
  FileText,
  Edit3,
  AlertTriangle,
  FolderGit2,
  Globe2,
  CheckCircle2
} from 'lucide-react';

interface RulesPageProps {
  onBack: () => void;
  onNavigate: (path: string) => void;
}

interface RuleScopeItem {
  scope: string;
  title: string;
  description: string;
  target: string;
  isGlobal: boolean;
  rulesCount: number;
  preview: string;
}

const DEFAULT_GLOBAL_RULES = `# Aturan Global Workspace Antigravity

## 1. Standar NOKOMEN
- Dilarang keras menulis komentar apapun dalam kode (Go, TypeScript, TSX, CSS).
- Semua kode harus bersih dan self-documenting.

## 2. Hemat Token & Efisiensi Konteks Maksimal
- Terapkan protokol hemat-token-wajib pada setiap interaksi.
- Zero conversational filler (gaya Caveman AI padat dan langsung).
- Dilarang membaca ulang berkas yang sama dalam sesi yang sama (zero re-reading).
- Gunakan line slicing untuk file berukuran > 200 baris.

## 3. Ponytail YAGNI (Minimalist Dev)
- Tulis sesedikit mungkin kode (absolute minimum code).
- Gunakan Standard Library bawaan sebelum menambah pustaka eksternal.`;

const DEFAULT_PROJECT_RULES = `# Aturan Direktori Proyek

## 1. Batasan Sumber Daya VPS (4GB RAM)
- Gunakan batasan memori build: NEXT_CPU_COUNT=1 NODE_OPTIONS="--max-old-space-size=768" npx next build --webpack
- Hindari starvation CPU dan timeout jaringan.

## 2. Antarmuka Mobile-First
- Pastikan tampilan bebas overflow horizontal pada viewport 320px - 430px.
- Target sentuh minimal 44px.

## 3. Navigasi Halaman Penuh
- Gunakan rute halaman penuh tanpa modal untuk layar fungsional utama.`;

export function getStoredRule(scope: string): string {
  if (typeof window === 'undefined') return '';
  const key = `agy_rule_${scope}`;
  const stored = localStorage.getItem(key);
  if (stored) return stored;
  return scope === 'global' ? DEFAULT_GLOBAL_RULES : DEFAULT_PROJECT_RULES;
}

export function setStoredRule(scope: string, content: string): void {
  if (typeof window === 'undefined') return;
  const key = `agy_rule_${scope}`;
  localStorage.setItem(key, content);
}

export const RulesPage: React.FC<RulesPageProps> = ({ onBack, onNavigate }) => {
  const [scopes, setScopes] = useState<RuleScopeItem[]>([]);

  useEffect(() => {
    const globalContent = getStoredRule('global');
    const projectContent = getStoredRule('project');

    setScopes([
      {
        scope: 'global',
        title: 'Global Rules',
        description: 'Aturan universal yang mengikat seluruh worker AGY01-AGY15 dan subagent.',
        target: 'Semua Worker & Sesi',
        isGlobal: true,
        rulesCount: 3,
        preview: globalContent.slice(0, 240) + '...'
      },
      {
        scope: 'project',
        title: 'Project Rules',
        description: 'Pedoman direktori kerja untuk resource ceiling, mobile-first, dan routing.',
        target: 'Direktori Proyek Aktif',
        isGlobal: false,
        rulesCount: 3,
        preview: projectContent.slice(0, 240) + '...'
      }
    ]);
  }, []);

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
          <div>
            <h1 className="text-base font-bold text-zinc-100 font-mono tracking-tight flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-400" />
              <span>Daftar Rules</span>
            </h1>
            <p className="text-[11px] font-mono text-zinc-400">
              Kebijakan eksekusi agent Antigravity
            </p>
          </div>
        </div>
      </div>

      <div className="p-3.5 rounded-2xl bg-amber-950/20 border border-amber-500/30 text-xs font-mono text-amber-300 flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          Aturan dimuat otomatis saat agent menerima instruksi. Pastikan aturan ringkas dan tidak melampaui alokasi konteks.
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {scopes.map((item) => (
          <div
            key={item.scope}
            className="p-4 rounded-2xl border border-[#242636] bg-gradient-to-b from-[#181924] to-[#12131b] shadow-xl flex flex-col justify-between gap-3.5"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {item.isGlobal ? (
                    <Globe2 className="w-4 h-4 text-blue-400" />
                  ) : (
                    <FolderGit2 className="w-4 h-4 text-purple-400" />
                  )}
                  <h2 className="text-sm font-bold font-mono text-zinc-100">
                    {item.title}
                  </h2>
                </div>

                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                    item.isGlobal
                      ? 'bg-blue-950/70 text-blue-300 border-blue-800'
                      : 'bg-purple-950/70 text-purple-300 border-purple-800'
                  }`}
                >
                  {item.isGlobal ? 'Universal' : 'Project'}
                </span>
              </div>

              <p className="text-[11px] font-mono text-zinc-400 leading-relaxed">
                {item.description}
              </p>

              <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-500">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Target: {item.target}</span>
              </div>

              <div className="p-3 rounded-xl bg-[#0c0d12] border border-[#202230] text-[11px] font-mono text-zinc-300 whitespace-pre-wrap leading-relaxed max-h-36 overflow-y-auto">
                {item.preview}
              </div>
            </div>

            <div className="pt-2 border-t border-[#1f212e] flex justify-end">
              <button
                type="button"
                onClick={() => onNavigate(`/rules/${item.scope}`)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-mono text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer shadow-lg shadow-blue-900/30"
              >
                <Edit3 className="w-4 h-4" />
                <span>Edit Rules</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
