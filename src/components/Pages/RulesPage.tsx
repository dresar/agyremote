import React, { useState, useEffect } from 'react';
import { ArrowLeft, Shield, Edit3, Globe2, Bot, RefreshCw } from 'lucide-react';
import { fetchRulesList } from '../../services/api.ts';
import type { RuleScopeEntry } from '../../types/telemetry.ts';

interface RulesPageProps {
  onBack: () => void;
  onNavigate: (path: string) => void;
}

export const RulesPage: React.FC<RulesPageProps> = ({ onBack, onNavigate }) => {
  const [scopes, setScopes] = useState<RuleScopeEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const loadRules = async () => {
    setLoading(true);
    try {
      const res = await fetchRulesList();
      setScopes(res.rules || []);
    } catch {
      setScopes([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRules();
  }, []);

  return (
    <div className="space-y-4 pb-12 select-none w-full max-w-5xl mx-auto px-1 sm:px-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] p-2 rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-[#1a1b26] flex items-center justify-center transition-colors cursor-pointer"
            title="Kembali"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-base font-bold text-zinc-100 font-mono tracking-tight flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-400" />
            <span>Rules</span>
          </h1>
        </div>

        <button
          type="button"
          onClick={loadRules}
          className="min-h-[42px] min-w-[42px] p-2 rounded-xl border border-[#262838] bg-[#141520] text-zinc-300 flex items-center justify-center cursor-pointer"
          title="Segarkan"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {scopes.map((item) => {
          const isGlobal = item.type === 'global';
          return (
            <div
              key={item.scope}
              className="p-3.5 rounded-2xl border border-[#242636] bg-gradient-to-b from-[#181924] to-[#12131b] shadow-xl flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {isGlobal ? (
                      <Globe2 className="w-4 h-4 text-blue-400 shrink-0" />
                    ) : (
                      <Bot className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                    <h2 className="text-xs font-bold font-mono text-zinc-100 truncate">
                      {item.title}
                    </h2>
                  </div>

                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded-full border shrink-0 ${
                      isGlobal
                        ? 'bg-blue-950/70 text-blue-300 border-blue-800'
                        : 'bg-emerald-950/70 text-emerald-300 border-emerald-800'
                    }`}
                  >
                    {isGlobal ? 'Global' : 'Worker'}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-[#0c0d12] border border-[#202230] text-[11px] font-mono text-zinc-300 whitespace-pre-wrap leading-relaxed h-28 overflow-y-auto">
                  {item.content ? item.content.slice(0, 260) : 'Kosong'}
                </div>
              </div>

              <div className="pt-2 border-t border-[#1f212e] flex justify-end">
                <button
                  type="button"
                  onClick={() => onNavigate(`/rules/${encodeURIComponent(item.scope)}`)}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-mono text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
