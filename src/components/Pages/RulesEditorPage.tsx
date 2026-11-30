import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Save,
  Sparkles,
  Edit3,
  Eye,
  Check,
  X,
  Loader2,
  AlertTriangle
} from 'lucide-react';
import { enhancePromptApi, fetchRuleScope, saveRuleScope, fetchRulesList } from '../../services/api.ts';
import { MarkdownMessageView } from './MarkdownMessageView.tsx';
import { WorkerMultiSelect } from '../Common/WorkerMultiSelect.tsx';

interface RulesEditorPageProps {
  scope?: string;
  onBack: () => void;
  onSaved?: () => void;
}

export const RulesEditorPage: React.FC<RulesEditorPageProps> = ({
  scope = 'global',
  onBack,
  onSaved
}) => {
  const isGlobal = scope === 'global';
  const [content, setContent] = useState('');
  const [allWorkers, setAllWorkers] = useState<string[]>([]);
  const [targetWorkers, setTargetWorkers] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [enhancing, setEnhancing] = useState(false);

  const [activeMobileTab, setActiveMobileTab] = useState<'editor' | 'preview'>('editor');
  const [aiDiff, setAiDiff] = useState<{ before: string; after: string } | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    fetchRuleScope(scope)
      .then((res) => setContent(res.content || ''))
      .catch(() => setContent(''));
    fetchRulesList()
      .then((res) => {
        const list = res.workers || [];
        setAllWorkers(list);
        if (scope.startsWith('worker:')) {
          setTargetWorkers([scope.slice(7)]);
        } else {
          setTargetWorkers([]);
        }
      })
      .catch(() => {});
  }, [scope]);

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 3000);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveRuleScope({
        scope,
        content,
        targetWorkers: targetWorkers.length > 0 ? targetWorkers : undefined
      });
      showNotice('ok', 'Tersimpan');
      onSaved?.();
    } catch {
      showNotice('err', 'Gagal');
    } finally {
      setSaving(false);
    }
  };

  const handleEnhanceWithAI = async () => {
    if (!content.trim()) return;
    setEnhancing(true);
    try {
      const res = await enhancePromptApi(content);
      if (res.success && res.enhancedPrompt) {
        setAiDiff({
          before: content,
          after: res.enhancedPrompt
        });
      } else {
        showNotice('err', 'Gagal');
      }
    } catch (err: any) {
      showNotice('err', err?.message || 'Gagal');
    } finally {
      setEnhancing(false);
    }
  };

  const handleApplyAi = () => {
    if (aiDiff) {
      setContent(aiDiff.after);
      setAiDiff(null);
      showNotice('ok', 'Diterapkan');
    }
  };

  const handleRejectAi = () => {
    setAiDiff(null);
  };

  return (
    <div className="space-y-4 pb-12 select-none w-full max-w-6xl mx-auto px-1 sm:px-2">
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
            <h1 className="text-base font-bold text-zinc-100 font-mono tracking-tight">
              Edit {isGlobal ? 'Global' : scope.replace('worker:', '').toUpperCase()}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {allWorkers.length > 0 && (
            <WorkerMultiSelect
              allWorkers={allWorkers}
              selectedWorkers={targetWorkers}
              onChange={setTargetWorkers}
            />
          )}
          <button
            type="button"
            onClick={handleEnhanceWithAI}
            disabled={enhancing || !content.trim()}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/30 font-mono text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            {enhancing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4 text-purple-400" />
            )}
            <span>AI</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-mono text-xs font-semibold flex items-center gap-1.5 shadow-lg shadow-blue-900/30 transition-all cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>Simpan</span>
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
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {aiDiff && (
        <div className="p-4 rounded-2xl border border-purple-500/40 bg-purple-950/20 shadow-xl space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-purple-400" />
              <span className="text-xs font-bold font-mono text-purple-300">
                Diff
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleApplyAi}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-mono font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Terapkan</span>
              </button>
              <button
                type="button"
                onClick={handleRejectAi}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-mono flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Batal</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono">
            <div className="space-y-1">
              <span className="text-[10px] text-zinc-400 uppercase">Sebelum</span>
              <pre className="p-3 rounded-xl bg-[#0a0b10] border border-zinc-800 text-zinc-300 whitespace-pre-wrap max-h-60 overflow-y-auto leading-relaxed">
                {aiDiff.before}
              </pre>
            </div>
            <div className="space-y-1">
              <span className="text-[10px] text-emerald-400 uppercase">Sesudah</span>
              <pre className="p-3 rounded-xl bg-[#0e1613] border border-emerald-900/60 text-emerald-200 whitespace-pre-wrap max-h-60 overflow-y-auto leading-relaxed">
                {aiDiff.after}
              </pre>
            </div>
          </div>
        </div>
      )}

      <div className="flex md:hidden border-b border-[#232535] gap-2 pt-1">
        <button
          type="button"
          onClick={() => setActiveMobileTab('editor')}
          className={`min-h-[44px] flex-1 py-2 font-mono text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 cursor-pointer ${
            activeMobileTab === 'editor'
              ? 'border-blue-500 text-blue-400'
              : 'border-transparent text-zinc-400'
          }`}
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>Editor</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveMobileTab('preview')}
          className={`min-h-[44px] flex-1 py-2 font-mono text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 cursor-pointer ${
            activeMobileTab === 'preview'
              ? 'border-blue-500 text-blue-400'
              : 'border-transparent text-zinc-400'
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Preview</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          className={`space-y-1.5 ${
            activeMobileTab === 'editor' ? 'block' : 'hidden md:block'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
            <span>Editor</span>
            <span>{content.length}</span>
          </div>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={20}
            className="w-full p-3.5 rounded-2xl bg-[#0d0e14] border border-[#242636] text-xs font-mono text-zinc-200 focus:outline-none focus:border-blue-500 resize-y leading-relaxed min-h-[340px]"
            placeholder="Rules..."
          />
        </div>

        <div
          className={`space-y-1.5 ${
            activeMobileTab === 'preview' ? 'block' : 'hidden md:block'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
            <span>Preview</span>
          </div>
          <div className="p-4 rounded-2xl bg-[#0d0e14] border border-[#242636] min-h-[340px] max-h-[600px] overflow-y-auto leading-relaxed">
            <MarkdownMessageView content={content} />
          </div>
        </div>
      </div>
    </div>
  );
};
