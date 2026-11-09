import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Shield,
  Edit3,
  FolderGit2,
  Globe2
} from 'lucide-react';

interface RulesPageProps {
  onBack: () => void;
  onNavigate: (path: string) => void;
}

interface RuleScopeItem {
  scope: string;
  title: string;
  isGlobal: boolean;
  preview: string;
}

const DEFAULT_GLOBAL_RULES = `# Global Workspace

1. Standar NOKOMEN
- Dilarang menulis komentar dalam kode (Go, TypeScript, TSX, CSS).
- Kode bersih dan self-documenting.

2. Hemat Token
- Zero conversational filler.
- Line slicing untuk file > 200 baris.

3. Ponytail YAGNI
- Tulis sesedikit mungkin kode.
- Standard Library bawaan diutamakan.`;

const DEFAULT_PROJECT_RULES = `# Direktori Proyek

1. Batasan VPS (4GB RAM)
- NEXT_CPU_COUNT=1 NODE_OPTIONS="--max-old-space-size=768" npx next build --webpack

2. Mobile-First
- Bebas overflow horizontal 320px - 430px.
- Target sentuh minimal 44px.

3. Halaman Penuh
- Navigasi halaman penuh untuk fitur utama.`;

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
        title: 'Global',
        isGlobal: true,
        preview: globalContent.slice(0, 240) + '...'
      },
      {
        scope: 'project',
        title: 'Project',
        isGlobal: false,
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
          <div className="flex items-center gap-2">
            <h1 className="text-base font-bold text-zinc-100 font-mono tracking-tight flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-400" />
              <span>Rules</span>
            </h1>
          </div>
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
                  {item.isGlobal ? 'Global' : 'Project'}
                </span>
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
                <span>Edit</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
