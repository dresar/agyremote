import React, { useState, useEffect } from 'react';
import {
  Plus,
  Trash2,
  RefreshCw,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Check,
  X
} from 'lucide-react';
import {
  type EnhancerConfig,
  type ApiKeyItem,
  loadEnhancerConfig,
  saveEnhancerConfig,
  syncDefaultGeminiKeys,
  testSingleApiKey,
  DEFAULT_GEMINI_KEYS
} from '../../services/promptEnhancer.ts';
import { fetchKarouterModels, fetchKarouterStatus } from '../../services/api.ts';
import type { KaRouterModel, KaRouterStatus } from '../../types/telemetry.ts';

export const PromptEnhancerSettings: React.FC = () => {
  const [config, setConfig] = useState<EnhancerConfig>(loadEnhancerConfig());
  const [karouterModels, setKarouterModels] = useState<KaRouterModel[]>([]);
  const [karouterStatus, setKarouterStatus] = useState<KaRouterStatus | null>(null);
  const [newKeyInput, setNewKeyInput] = useState('');
  const [newKeyLabel, setNewKeyLabel] = useState('');
  const [showSecretInput, setShowSecretInput] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ id: string; success: boolean; msg: string } | null>(null);
  const [searchFilter, setSearchFilter] = useState('');
  const [showKeyList, setShowKeyList] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const loadKarouterInfo = () => {
    fetchKarouterStatus().then((st) => setKarouterStatus(st)).catch(() => setKarouterStatus({ online: false }));
    fetchKarouterModels().then((res) => {
      if (res && Array.isArray(res.models)) {
        setKarouterModels(res.models);
      }
    }).catch(() => {});
  };

  useEffect(() => {
    loadKarouterInfo();
    const loaded = loadEnhancerConfig();
    if (loaded.keys.length === 0 && loaded.provider !== 'karouter') {
      syncDefaultGeminiKeys().then((keys) => {
        const updated = {
          ...loaded,
          keys: [...loaded.keys, ...keys]
        };
        setConfig(updated);
        saveEnhancerConfig(updated);
      });
    } else {
      setConfig(loaded);
    }
  }, []);

  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 2500);
  };

  const handleProviderChange = (provider: 'karouter' | 'gemini' | 'bynara' | 'openai' | 'custom') => {
    let defaultModel = config.model;
    if (provider === 'karouter') defaultModel = 'auto';
    else if (provider === 'bynara') defaultModel = 'stepfun-3.7-flash';
    else if (provider === 'gemini') defaultModel = 'gemini-3-flash-preview';
    else if (provider === 'openai') defaultModel = 'gpt-4o-mini';
    else if (provider === 'custom') defaultModel = 'deepseek-chat';

    const updated: EnhancerConfig = {
      ...config,
      provider,
      model: defaultModel
    };
    setConfig(updated);
    saveEnhancerConfig(updated);
    showFeedback(provider === 'karouter' ? 'KaRouter' : provider.toUpperCase());
  };

  const handleModelChange = (model: string) => {
    const updated: EnhancerConfig = { ...config, model };
    setConfig(updated);
    saveEnhancerConfig(updated);
  };

  const handleCustomBaseUrlChange = (url: string) => {
    const updated: EnhancerConfig = { ...config, customBaseUrl: url };
    setConfig(updated);
    saveEnhancerConfig(updated);
  };

  const handleToggleAutoRotate = () => {
    const updated: EnhancerConfig = { ...config, autoRotate: !config.autoRotate };
    setConfig(updated);
    saveEnhancerConfig(updated);
  };

  const handleAddKey = () => {
    const trimmed = newKeyInput.trim();
    if (!trimmed || trimmed.length < 5) return;

    if (config.keys.some((k) => k.key === trimmed)) {
      showFeedback('Ada');
      return;
    }

    const newItem: ApiKeyItem = {
      id: `key_${Date.now()}`,
      key: trimmed,
      label: newKeyLabel.trim() || `${config.provider.toUpperCase()} #${config.keys.length + 1}`,
      provider: config.provider,
      status: 'active'
    };

    const updated: EnhancerConfig = {
      ...config,
      keys: [newItem, ...config.keys]
    };
    setConfig(updated);
    saveEnhancerConfig(updated);
    setNewKeyInput('');
    setNewKeyLabel('');
    setShowAddForm(false);
    showFeedback('Tersimpan');
  };

  const handleDeleteKey = (id: string) => {
    const updated: EnhancerConfig = {
      ...config,
      keys: config.keys.filter((k) => k.id !== id)
    };
    setConfig(updated);
    saveEnhancerConfig(updated);
    showFeedback('Dihapus');
  };

  const handleTestKey = async (item: ApiKeyItem) => {
    setTestingId(item.id);
    setTestResult(null);

    const res = await testSingleApiKey(item, config.model, config.customBaseUrl);
    setTestingId(null);
    setTestResult({ id: item.id, success: res.success, msg: res.message });

    const updatedKeys = config.keys.map((k) => {
      if (k.id === item.id) {
        return {
          ...k,
          status: (res.success ? 'tested' : 'error') as ApiKeyItem['status'],
          lastTested: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          errorMsg: res.success ? undefined : res.message
        };
      }
      return k;
    });

    const updated = { ...config, keys: updatedKeys };
    setConfig(updated);
    saveEnhancerConfig(updated);
  };

  const handleSyncDefaults = async () => {
    let defaults = await syncDefaultGeminiKeys();
    if (defaults.length === 0) {
      defaults = DEFAULT_GEMINI_KEYS;
    }
    const otherKeys = config.keys.filter((k) => k.provider !== 'gemini');
    const updated: EnhancerConfig = {
      ...config,
      keys: [...otherKeys, ...defaults]
    };
    setConfig(updated);
    saveEnhancerConfig(updated);
    showFeedback('Sync');
  };

  const providerKeys = config.keys.filter((k) => k.provider === config.provider);

  const filteredKeys = providerKeys.filter((k) => {
    if (!searchFilter.trim()) return true;
    const term = searchFilter.toLowerCase();
    return k.label.toLowerCase().includes(term) || k.key.toLowerCase().includes(term);
  });

  const maskSecretKey = (raw: string) => {
    if (raw.length <= 8) return 'sk-***';
    if (raw.startsWith('sk-')) {
      return `sk-***${raw.slice(-4)}`;
    }
    return `${raw.slice(0, 3)}***${raw.slice(-3)}`;
  };

  return (
    <div className="card p-3 space-y-3 border-[#242636] bg-[#141520] rounded-2xl shadow-xl relative select-none">
      <div className="flex items-center justify-between gap-2 border-b border-[#1f2130] pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-purple-600/20 text-purple-400 border border-purple-500/30 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-1.5 min-w-0">
            <h3 className="text-xs font-bold text-zinc-100 font-mono tracking-tight truncate">
              Kunci
            </h3>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-purple-950/80 text-purple-300 border border-purple-800 shrink-0">
              {providerKeys.length}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleSyncDefaults}
            className="btn-deep py-1 px-2.5 text-[11px] font-mono font-medium text-zinc-300 hover:text-white rounded-lg flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3 text-blue-400" />
            <span>Sync</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-mono text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah</span>
          </button>
        </div>
      </div>

      {feedbackMsg && (
        <div className="p-1.5 px-2.5 rounded-lg bg-purple-950/50 border border-purple-800/60 text-[11px] text-purple-300 font-mono">
          {feedbackMsg}
        </div>
      )}

      <div className="space-y-2.5">
        <div>
          <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider font-mono block mb-1">
            Provider
          </span>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
            {(['karouter', 'bynara', 'gemini', 'openai', 'custom'] as const).map((prov) => {
              const count = prov === 'karouter'
                ? (karouterStatus?.pool?.healthy ?? 0)
                : config.keys.filter((k) => k.provider === prov).length;
              const isSelected = config.provider === prov;
              return (
                <button
                  key={prov}
                  type="button"
                  onClick={() => handleProviderChange(prov)}
                  className={`py-1.5 px-1 rounded-xl border text-[11px] font-mono font-medium flex items-center justify-center gap-1 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-blue-600 text-white border-blue-500 shadow-md'
                      : 'bg-[#0e0f17] text-zinc-400 border-[#202230] hover:text-zinc-200'
                  }`}
                >
                  <span className="capitalize">{prov === 'karouter' ? 'KaRouter' : prov}</span>
                  <span className="text-[10px] opacity-70">({count})</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider font-mono block mb-1">
              Model
            </span>
            {config.provider === 'karouter' ? (
              <select
                value={config.model}
                onChange={(e) => handleModelChange(e.target.value)}
                className="w-full p-2 rounded-xl bg-[#0a0b10] border border-[#222432] text-xs text-zinc-100 font-mono focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                {karouterModels.length > 0 ? (
                  karouterModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id} ({m.provider})
                    </option>
                  ))
                ) : (
                  <>
                    <option value="auto">auto (karouter)</option>
                    <option value="router">router</option>
                    <option value="gemini-3-flash-preview">gemini-3-flash-preview</option>
                    <option value="agnes-3.0-flash">agnes-3.0-flash</option>
                    <option value="glm-5.3-flash">glm-5.3-flash</option>
                  </>
                )}
              </select>
            ) : config.provider === 'bynara' ? (
              <select
                value={config.model}
                onChange={(e) => handleModelChange(e.target.value)}
                className="w-full p-2 rounded-xl bg-[#0a0b10] border border-[#222432] text-xs text-zinc-100 font-mono focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                <option value="stepfun-3.7-flash">stepfun-3.7-flash</option>
                <option value="laguna-s-2.1">laguna-s-2.1</option>
                <option value="step-5-preview">step-5-preview</option>
              </select>
            ) : config.provider === 'gemini' ? (
              <select
                value={config.model}
                onChange={(e) => handleModelChange(e.target.value)}
                className="w-full p-2 rounded-xl bg-[#0a0b10] border border-[#222432] text-xs text-zinc-100 font-mono focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                <option value="gemini-4-hydrogen-high">gemini-4-hydrogen-high</option>
                <option value="gemini-2.5-flash">gemini-2.5-flash</option>
                <option value="gemini-3.8-flash-high">gemini-3.8-flash-high</option>
                <option value="gemini-3-flash-preview">gemini-3-flash-preview</option>
                <option value="gemini-3.1-flash-lite-preview">gemini-3.1-flash-lite-preview</option>
                <option value="gemini-flash-latest">gemini-flash-latest</option>
              </select>
            ) : config.provider === 'openai' ? (
              <select
                value={config.model}
                onChange={(e) => handleModelChange(e.target.value)}
                className="w-full p-2 rounded-xl bg-[#0a0b10] border border-[#222432] text-xs text-zinc-100 font-mono focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                <option value="gpt-4o-mini">gpt-4o-mini</option>
                <option value="gpt-4o">gpt-4o</option>
                <option value="gpt-3.5-turbo">gpt-3.5-turbo</option>
              </select>
            ) : (
              <input
                type="text"
                value={config.model}
                onChange={(e) => handleModelChange(e.target.value)}
                placeholder="Model"
                className="w-full p-2 rounded-xl bg-[#0a0b10] border border-[#222432] text-xs text-zinc-100 font-mono focus:outline-none focus:border-blue-500"
              />
            )}
          </div>

          <div className="flex items-center justify-between p-2 rounded-xl bg-[#0a0b10] border border-[#222432]">
            <span className="text-xs font-mono text-zinc-200">Rotasi</span>
            <button
              type="button"
              onClick={handleToggleAutoRotate}
              className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                config.autoRotate ? 'bg-blue-600' : 'bg-zinc-700'
              }`}
            >
              <div
                className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                  config.autoRotate ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {config.provider === 'karouter' && (
          <div className="p-2.5 rounded-xl bg-[#0a0b10] border border-[#222432] flex items-center justify-between gap-2 text-xs font-mono">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`w-2 h-2 rounded-full shrink-0 ${karouterStatus?.online ? 'bg-emerald-400' : 'bg-rose-400'}`} />
              <span className="text-zinc-200 truncate">
                {karouterStatus?.online
                  ? `KaRouter v${karouterStatus.version || ''} • ${karouterStatus.pool?.healthy ?? 0}/${karouterStatus.pool?.total ?? 0} keys`
                  : 'KaRouter Offline'}
              </span>
            </div>
            <button
              type="button"
              onClick={loadKarouterInfo}
              className="px-2 py-1 rounded-lg bg-[#161824] hover:bg-[#1f2233] text-zinc-300 text-[11px] cursor-pointer shrink-0"
            >
              Cek
            </button>
          </div>
        )}

        {config.provider === 'custom' && (
          <div>
            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider font-mono block mb-1">
              URL
            </span>
            <input
              type="text"
              value={config.customBaseUrl || ''}
              onChange={(e) => handleCustomBaseUrlChange(e.target.value)}
              placeholder="https://api..."
              className="w-full p-2 rounded-xl bg-[#0a0b10] border border-[#222432] text-xs text-zinc-100 font-mono focus:outline-none focus:border-blue-500"
            />
          </div>
        )}

        {showAddForm && (
          <div className="p-3 rounded-xl bg-[#0a0b10] border border-[#222432] space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-zinc-400 uppercase font-mono mb-1">
                  Nama
                </label>
                <input
                  type="text"
                  value={newKeyLabel}
                  onChange={(e) => setNewKeyLabel(e.target.value)}
                  placeholder="Nama"
                  className="w-full p-2 rounded-lg bg-[#141520] border border-[#27293a] text-xs text-zinc-200 font-mono focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-zinc-400 uppercase font-mono mb-1">
                  Kunci
                </label>
                <div className="relative">
                  <input
                    type={showSecretInput ? 'text' : 'password'}
                    value={newKeyInput}
                    onChange={(e) => setNewKeyInput(e.target.value)}
                    placeholder="sk-..."
                    className="w-full p-2 pr-9 rounded-lg bg-[#141520] border border-[#27293a] text-xs text-zinc-200 font-mono focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecretInput((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  >
                    {showSecretInput ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-mono cursor-pointer flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>Batal</span>
              </button>
              <button
                type="button"
                onClick={handleAddKey}
                disabled={!newKeyInput.trim()}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-mono font-semibold cursor-pointer flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Simpan</span>
              </button>
            </div>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between pb-1">
            <button
              type="button"
              onClick={() => setShowKeyList((prev) => !prev)}
              className="text-xs font-mono text-zinc-400 hover:text-zinc-200 flex items-center gap-1 cursor-pointer"
            >
              <span>Daftar ({filteredKeys.length})</span>
              {showKeyList ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          </div>

          {showKeyList && (
            <div className="space-y-1.5 pt-1">
              {providerKeys.length > 4 && (
                <input
                  type="text"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Cari..."
                  className="w-full p-1.5 px-2 rounded-lg bg-[#0a0b10] border border-[#202230] text-xs text-zinc-200 font-mono focus:outline-none focus:border-blue-500"
                />
              )}

              <div className="space-y-1 max-h-52 overflow-y-auto pr-0.5">
                {filteredKeys.length === 0 ? (
                  <div className="p-2 text-center text-xs text-zinc-500 font-mono">
                    Kosong
                  </div>
                ) : (
                  filteredKeys.map((item) => {
                    const isTesting = testingId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-1.5 p-2 rounded-lg bg-[#0a0b10] border border-[#1b1d28] text-xs font-mono"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              item.status === 'tested'
                                ? 'bg-emerald-400'
                                : item.status === 'error'
                                ? 'bg-rose-500'
                                : 'bg-blue-400'
                            }`}
                          />
                          <span className="text-zinc-200 text-xs font-medium truncate">
                            {item.label}
                          </span>
                          <span className="text-[11px] text-zinc-500 truncate">
                            {maskSecretKey(item.key)}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {testResult && testResult.id === item.id && (
                            <span
                              className={`text-[10px] ${
                                testResult.success ? 'text-emerald-400' : 'text-rose-400'
                              } max-w-[120px] truncate`}
                            >
                              {testResult.msg}
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => handleTestKey(item)}
                            disabled={isTesting}
                            className="btn-deep py-1 px-2 text-[10px] font-mono text-blue-300 rounded flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw className={`w-3 h-3 ${isTesting ? 'animate-spin' : ''}`} />
                            <span>Uji</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteKey(item.id)}
                            className="p-1 rounded text-zinc-500 hover:text-rose-400 transition-colors cursor-pointer"
                            title="Hapus"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
