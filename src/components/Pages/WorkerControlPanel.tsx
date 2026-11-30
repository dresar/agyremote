import React, { useState, useEffect } from 'react';
import type {
  WorkerProfile,
  ModelOption,
  McpServerItem,
  PluginItem
} from '../../types/telemetry.ts';
import {
  fetchWorkerConfig,
  updateWorkerConfig,
  fetchWorkerMcp,
  addWorkerMcp,
  toggleWorkerMcp,
  removeWorkerMcp,
  fetchWorkerPlugins,
  installWorkerPlugin,
  toggleWorkerPlugin,
  removeWorkerPlugin,
  saveRuleScope,
  killWorkerTask,
  startWorkerDaemon,
  stopWorkerDaemon,
  enhancePromptApi
} from '../../services/api.ts';
import {
  Save,
  Plus,
  Trash2,
  Power,
  RefreshCw,
  Loader2,
  Check,
  AlertCircle,
  Copy,
  Server,
  Puzzle,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Square
} from 'lucide-react';

interface WorkerControlPanelProps {
  worker: WorkerProfile;
  section: 'config' | 'mcp' | 'plugin' | 'rules';
  models: ModelOption[];
  onRefreshWorkers?: () => void;
  onCloneRequest?: (worker: WorkerProfile) => void;
  onDeleteRequest?: (worker: WorkerProfile) => void;
}

export const WorkerControlPanel: React.FC<WorkerControlPanelProps> = ({
  worker,
  section,
  models,
  onRefreshWorkers,
  onCloneRequest,
  onDeleteRequest
}) => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [hostname, setHostname] = useState(worker.hostname || worker.name);
  const [defaultModel, setDefaultModel] = useState('gemini-4-hydrogen-high');
  const [mode, setMode] = useState<'auto' | 'accept-edits' | 'plan'>('auto');
  const [effort, setEffort] = useState<'low' | 'medium' | 'high' | 'xhigh' | 'max'>('high');
  const [perms, setPerms] = useState<Record<string, boolean>>({
    allowAllTools: true,
    autoApprove: true,
    dangerouslySkip: true,
    skipConfirmation: true
  });
  const [userFlags, setUserFlags] = useState<Record<string, boolean>>({
    bypassPermissions: true,
    fullAccess: true,
    turboMode: true
  });
  const [autoExecute, setAutoExecute] = useState(true);
  const [sessionScopedDaemon, setSessionScopedDaemon] = useState(false);
  const [daemonStatusText, setDaemonStatusText] = useState('');

  const [mcpServers, setMcpServers] = useState<McpServerItem[]>([]);
  const [showAddMcp, setShowAddMcp] = useState(false);
  const [mcpName, setMcpName] = useState('');
  const [mcpType, setMcpType] = useState<'stdio' | 'http'>('stdio');
  const [mcpTarget, setMcpTarget] = useState('');
  const [mcpArgs, setMcpArgs] = useState('');
  const [mcpEnv, setMcpEnv] = useState('');

  const [plugins, setPlugins] = useState<PluginItem[]>([]);
  const [showAddPlugin, setShowAddPlugin] = useState(false);
  const [pluginTarget, setPluginTarget] = useState('');

  const [rulesContent, setRulesContent] = useState('');
  const [enhancingRules, setEnhancingRules] = useState(false);

  const notify = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 2600);
  };

  const loadSectionData = async () => {
    setLoading(true);
    try {
      if (section === 'config' || section === 'rules') {
        const cfg = await fetchWorkerConfig(worker.id);
        const us = cfg.userSettings || {};
        setHostname(String(us.cliRemoteControlHostname || worker.hostname || worker.id));
        setDefaultModel(String(us.defaultModel || 'gemini-4-hydrogen-high'));
        const m = String(us.mode || 'auto');
        if (m === 'auto' || m === 'accept-edits' || m === 'plan') setMode(m);
        const ef = String(us.effort || 'high');
        if (ef === 'low' || ef === 'medium' || ef === 'high' || ef === 'xhigh' || ef === 'max') setEffort(ef);
        setPerms({
          allowAllTools: Boolean(cfg.permissions?.allowAllTools ?? true),
          autoApprove: Boolean(cfg.permissions?.autoApprove ?? true),
          dangerouslySkip: Boolean(cfg.permissions?.dangerouslySkip ?? true),
          skipConfirmation: Boolean(cfg.permissions?.skipConfirmation ?? true)
        });
        setUserFlags({
          bypassPermissions: Boolean(us.bypassPermissions ?? true),
          fullAccess: Boolean(us.fullAccess ?? true),
          turboMode: Boolean(us.turboMode ?? true)
        });
        setAutoExecute(Boolean(cfg.autoExecute ?? (cfg.permissions?.autoApprove ?? true)));
        setDaemonStatusText(cfg.daemonStatusText || '');
        setRulesContent(cfg.rulesContent || '');
      } else if (section === 'mcp') {
        const list = await fetchWorkerMcp(worker.id);
        setMcpServers(list);
      } else if (section === 'plugin') {
        const list = await fetchWorkerPlugins(worker.id);
        setPlugins(list);
      }
    } catch (err: any) {
      notify('err', err?.message || 'Gagal memuat');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSectionData();
  }, [worker.id, section]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateWorkerConfig(worker.id, {
        hostname: hostname.trim(),
        defaultModel,
        mode,
        effort,
        autoExecute,
        permissions: perms,
        userSettings: userFlags
      });
      notify('ok', 'Tersimpan');
      onRefreshWorkers?.();
    } catch (err: any) {
      notify('err', err?.message || 'Gagal simpan');
    } finally {
      setSaving(false);
    }
  };

  const handleDaemonToggle = async () => {
    setSaving(true);
    try {
      if (worker.daemonActive) {
        await stopWorkerDaemon(worker.id);
      } else {
        await startWorkerDaemon(worker.id, {
          name: hostname.trim() || undefined,
          session: sessionScopedDaemon
        });
      }
      onRefreshWorkers?.();
      await loadSectionData();
    } catch (err: any) {
      notify('err', err?.message || 'Gagal');
    } finally {
      setSaving(false);
    }
  };

  const handleKillTask = async (pid?: number) => {
    if (!pid) return;
    setSaving(true);
    try {
      await killWorkerTask(worker.id, pid);
      notify('ok', `PID ${pid} dihentikan`);
      onRefreshWorkers?.();
    } catch (err: any) {
      notify('err', err?.message || 'Gagal');
    } finally {
      setSaving(false);
    }
  };

  const handleAddMcp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mcpName.trim() || !mcpTarget.trim()) return;
    setSaving(true);
    try {
      const envObj: Record<string, string> = {};
      mcpEnv.split('\n').forEach((line) => {
        const idx = line.indexOf('=');
        if (idx > 0) {
          envObj[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
        }
      });
      const argsList = mcpArgs.trim() ? mcpArgs.trim().split(/\s+/) : [];
      const res = await addWorkerMcp(worker.id, {
        name: mcpName.trim(),
        type: mcpType,
        commandOrUrl: mcpTarget.trim(),
        args: argsList,
        env: envObj
      });
      setMcpServers(res.servers || []);
      setMcpName('');
      setMcpTarget('');
      setMcpArgs('');
      setMcpEnv('');
      setShowAddMcp(false);
      notify('ok', 'MCP ditambah');
    } catch (err: any) {
      notify('err', err?.message || 'Gagal tambah MCP');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleMcp = async (item: McpServerItem) => {
    setSaving(true);
    try {
      const res = await toggleWorkerMcp(worker.id, item.name, !item.enabled);
      setMcpServers(res.servers || []);
    } catch (err: any) {
      notify('err', err?.message || 'Gagal');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveMcp = async (name: string) => {
    setSaving(true);
    try {
      const res = await removeWorkerMcp(worker.id, name);
      setMcpServers(res.servers || []);
      notify('ok', 'Dihapus');
    } catch (err: any) {
      notify('err', err?.message || 'Gagal');
    } finally {
      setSaving(false);
    }
  };

  const handleInstallPlugin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pluginTarget.trim()) return;
    setSaving(true);
    try {
      const res = await installWorkerPlugin(worker.id, pluginTarget.trim());
      setPlugins(res.plugins || []);
      setPluginTarget('');
      setShowAddPlugin(false);
      notify('ok', 'Terpasang');
    } catch (err: any) {
      notify('err', err?.message || 'Gagal install');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePlugin = async (item: PluginItem) => {
    setSaving(true);
    try {
      const res = await toggleWorkerPlugin(worker.id, item.name, !item.enabled);
      setPlugins(res.plugins || []);
    } catch (err: any) {
      notify('err', err?.message || 'Gagal');
    } finally {
      setSaving(false);
    }
  };

  const handleRemovePlugin = async (name: string) => {
    setSaving(true);
    try {
      const res = await removeWorkerPlugin(worker.id, name);
      setPlugins(res.plugins || []);
      notify('ok', 'Dihapus');
    } catch (err: any) {
      notify('err', err?.message || 'Gagal');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRules = async () => {
    setSaving(true);
    try {
      await saveRuleScope({
        scope: `worker:${worker.id}`,
        content: rulesContent
      });
      notify('ok', 'Tersimpan');
    } catch (err: any) {
      notify('err', err?.message || 'Gagal');
    } finally {
      setSaving(false);
    }
  };

  const handleEnhanceRules = async () => {
    if (!rulesContent.trim() || enhancingRules) return;
    setEnhancingRules(true);
    try {
      const res = await enhancePromptApi(`Rapikan dan optimalkan aturan GEMINI.md ini:\n\n${rulesContent}`, worker.id);
      if (res.enhancedPrompt) setRulesContent(res.enhancedPrompt);
    } catch (err: any) {
      notify('err', err?.message || 'Gagal AI');
    } finally {
      setEnhancingRules(false);
    }
  };

  return (
    <div className="space-y-3">
      {notice && (
        <div
          className={`p-2.5 rounded-xl border text-xs font-mono flex items-center gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
              : 'bg-rose-950/60 border-rose-800 text-rose-300'
          }`}
        >
          {notice.type === 'ok' ? <Check className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {loading ? (
        <div className="card p-8 text-center text-xs font-mono text-zinc-400 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
          <span>Memuat</span>
        </div>
      ) : section === 'config' ? (
        <div className="space-y-3">
          <form onSubmit={handleSaveConfig} className="card p-3.5 space-y-3 rounded-2xl border-[#252736] bg-[#141520]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-blue-400" />
                <h3 className="text-xs font-bold font-mono text-zinc-100">Konfigurasi</h3>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[38px] px-3 btn-deep-primary rounded-xl text-xs font-mono font-semibold flex items-center gap-1.5"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Simpan</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[10px] font-mono font-bold uppercase text-zinc-400 block mb-1">
                  Nama
                </label>
                <input
                  type="text"
                  value={hostname}
                  onChange={(e) => setHostname(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0c0d14] border border-[#262838] text-xs font-mono text-zinc-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="text-[10px] font-mono font-bold uppercase text-zinc-400 block mb-1">
                  Model
                </label>
                <select
                  value={defaultModel}
                  onChange={(e) => setDefaultModel(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0c0d14] border border-[#262838] text-xs font-mono text-zinc-100 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] font-mono font-bold uppercase text-zinc-400 block mb-1">
                  Mode
                </label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as any)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0c0d14] border border-[#262838] text-xs font-mono text-zinc-100 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="auto">auto</option>
                  <option value="accept-edits">accept-edits</option>
                  <option value="plan">plan</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-mono font-bold uppercase text-zinc-400 block mb-1">
                  Effort
                </label>
                <select
                  value={effort}
                  onChange={(e) => setEffort(e.target.value as any)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0c0d14] border border-[#262838] text-xs font-mono text-zinc-100 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="xhigh">xhigh</option>
                  <option value="high">high</option>
                  <option value="medium">medium</option>
                  <option value="low">low</option>
                  <option value="max">max</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <span className="text-[10px] font-mono font-bold uppercase text-zinc-400 block">
                Izin & Eksekusi
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = !autoExecute;
                  setAutoExecute(next);
                  setPerms({
                    allowAllTools: next,
                    autoApprove: next,
                    dangerouslySkip: next,
                    skipConfirmation: next
                  });
                  setUserFlags({
                    bypassPermissions: next,
                    fullAccess: next,
                    turboMode: next
                  });
                  if (next) setMode('auto');
                }}
                className={`w-full min-h-[42px] px-3 rounded-xl border text-xs font-mono flex items-center justify-between cursor-pointer ${
                  autoExecute
                    ? 'bg-emerald-950/50 text-emerald-200 border-emerald-600/60'
                    : 'bg-[#0c0d14] text-zinc-400 border-[#232535]'
                }`}
              >
                <span className="font-bold">Auto-Eksekusi (Always / Tanpa Tanya)</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-black/30">
                  {autoExecute ? 'ALWAYS' : 'ASK'}
                </span>
              </button>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {[
                  { key: 'autoApprove', label: 'Auto Approve', source: 'perms' },
                  { key: 'allowAllTools', label: 'All Tools', source: 'perms' },
                  { key: 'fullAccess', label: 'Full Access', source: 'user' },
                  { key: 'turboMode', label: 'Turbo', source: 'user' }
                ].map((opt) => {
                  const active = opt.source === 'perms' ? perms[opt.key] : userFlags[opt.key];
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        if (opt.source === 'perms') {
                          setPerms((p) => ({ ...p, [opt.key]: !p[opt.key] }));
                        } else {
                          setUserFlags((u) => ({ ...u, [opt.key]: !u[opt.key] }));
                        }
                      }}
                      className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-mono flex items-center justify-between cursor-pointer ${
                        active
                          ? 'bg-emerald-950/40 text-emerald-300 border-emerald-700/60'
                          : 'bg-[#0c0d14] text-zinc-500 border-[#232535]'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      <span>{active ? 'ON' : 'OFF'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </form>

          <div className="card p-3.5 space-y-2.5 rounded-2xl border-[#252736] bg-[#141520]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold font-mono text-zinc-100">Daemon Remote</span>
              <button
                type="button"
                onClick={handleDaemonToggle}
                disabled={saving}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-mono font-semibold flex items-center gap-1.5 border cursor-pointer ${
                  worker.daemonActive
                    ? 'bg-rose-950/50 text-rose-300 border-rose-800'
                    : 'bg-emerald-950/50 text-emerald-300 border-emerald-800'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{worker.daemonActive ? 'Mati' : 'Mulai'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs font-mono">
              <button
                type="button"
                onClick={() => setSessionScopedDaemon((v) => !v)}
                className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] cursor-pointer ${
                  sessionScopedDaemon
                    ? 'bg-blue-600/20 text-blue-300 border-blue-500/50'
                    : 'bg-[#0c0d14] text-zinc-400 border-[#232535]'
                }`}
              >
                Session Scoped: {sessionScopedDaemon ? 'Ya' : 'Tidak'}
              </button>
              {daemonStatusText && (
                <span className="text-[10px] text-zinc-400 truncate max-w-[200px]">
                  {daemonStatusText.split('\n')[0]}
                </span>
              )}
            </div>

            {worker.activeTasks && worker.activeTasks.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-[#202230]">
                <span className="text-[10px] font-mono font-bold uppercase text-zinc-400 block">
                  Tugas Aktif
                </span>
                {worker.activeTasks.map((t, idx) => (
                  <div
                    key={`${t.pid || idx}`}
                    className="p-2 rounded-xl bg-[#0c0d14] border border-[#222434] flex items-center justify-between gap-2 text-xs font-mono"
                  >
                    <div className="min-w-0">
                      <div className="text-zinc-200 truncate">{t.name}</div>
                      <div className="text-[10px] text-zinc-500 truncate">{t.details}</div>
                    </div>
                    {t.pid ? (
                      <button
                        type="button"
                        onClick={() => handleKillTask(t.pid)}
                        className="min-h-[34px] px-2.5 rounded-lg bg-rose-950/50 text-rose-300 border border-rose-800/60 text-[11px] flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Square className="w-3 h-3 fill-current" />
                        <span>Kill</span>
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {onCloneRequest && (
              <button
                type="button"
                onClick={() => onCloneRequest(worker)}
                className="min-h-[44px] btn-deep rounded-xl text-xs font-mono font-semibold text-cyan-300 flex items-center justify-center gap-1.5"
              >
                <Copy className="w-4 h-4" />
                <span>Clone</span>
              </button>
            )}
            {worker.id !== 'agy01' && onDeleteRequest && (
              <button
                type="button"
                onClick={() => onDeleteRequest(worker)}
                className="min-h-[44px] btn-deep-danger rounded-xl text-xs font-mono font-semibold flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Hapus</span>
              </button>
            )}
          </div>
        </div>
      ) : section === 'mcp' ? (
        <div className="card p-3.5 space-y-3 rounded-2xl border-[#252736] bg-[#141520]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-cyan-400" />
              <h3 className="text-xs font-bold font-mono text-zinc-100">MCP ({mcpServers.length})</h3>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={loadSectionData}
                className="min-h-[36px] min-w-[36px] btn-deep rounded-xl p-2"
                title="Segarkan"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowAddMcp((v) => !v)}
                className="min-h-[36px] px-3 btn-deep-primary rounded-xl text-xs font-mono font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah</span>
              </button>
            </div>
          </div>

          {showAddMcp && (
            <form onSubmit={handleAddMcp} className="p-3 rounded-xl bg-[#0c0d14] border border-[#242636] space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={mcpName}
                  onChange={(e) => setMcpName(e.target.value)}
                  placeholder="Nama"
                  className="min-h-[40px] px-2.5 rounded-lg bg-[#141520] border border-[#27293a] text-xs font-mono text-zinc-100 focus:outline-none focus:border-blue-500"
                />
                <select
                  value={mcpType}
                  onChange={(e) => setMcpType(e.target.value as 'stdio' | 'http')}
                  className="min-h-[40px] px-2.5 rounded-lg bg-[#141520] border border-[#27293a] text-xs font-mono text-zinc-100 focus:outline-none focus:border-blue-500"
                >
                  <option value="stdio">stdio</option>
                  <option value="http">http</option>
                </select>
              </div>
              <input
                type="text"
                value={mcpTarget}
                onChange={(e) => setMcpTarget(e.target.value)}
                placeholder={mcpType === 'http' ? 'https://...' : 'Command (misal npx)'}
                className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#141520] border border-[#27293a] text-xs font-mono text-zinc-100 focus:outline-none focus:border-blue-500"
              />
              {mcpType === 'stdio' && (
                <input
                  type="text"
                  value={mcpArgs}
                  onChange={(e) => setMcpArgs(e.target.value)}
                  placeholder="Args (opsional)"
                  className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#141520] border border-[#27293a] text-xs font-mono text-zinc-100 focus:outline-none focus:border-blue-500"
                />
              )}
              <textarea
                value={mcpEnv}
                onChange={(e) => setMcpEnv(e.target.value)}
                placeholder="Env KEY=VAL"
                rows={2}
                className="w-full p-2.5 rounded-lg bg-[#141520] border border-[#27293a] text-xs font-mono text-zinc-100 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[40px] btn-deep-primary rounded-lg text-xs font-mono font-semibold"
              >
                {saving ? 'Menyimpan' : 'Simpan'}
              </button>
            </form>
          )}

          {mcpServers.length === 0 ? (
            <div className="text-center py-6 text-xs font-mono text-zinc-500">Kosong</div>
          ) : (
            <div className="space-y-2">
              {mcpServers.map((srv) => (
                <div
                  key={srv.name}
                  className="p-2.5 rounded-xl bg-[#0c0d14] border border-[#222434] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold font-mono text-zinc-100 truncate">{srv.name}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#181926] text-zinc-400 border border-[#262838]">
                        {srv.type}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500 truncate mt-0.5">{srv.target}</div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleMcp(srv)}
                      disabled={saving}
                      className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-mono cursor-pointer ${
                        srv.enabled
                          ? 'bg-emerald-950/50 text-emerald-300 border-emerald-800'
                          : 'bg-zinc-900 text-zinc-500 border-zinc-800'
                      }`}
                    >
                      {srv.enabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveMcp(srv.name)}
                      disabled={saving}
                      className="min-h-[36px] min-w-[36px] rounded-lg bg-rose-950/40 text-rose-400 border border-rose-800/50 flex items-center justify-center cursor-pointer"
                      title="Hapus"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : section === 'plugin' ? (
        <div className="card p-3.5 space-y-3 rounded-2xl border-[#252736] bg-[#141520]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Puzzle className="w-4 h-4 text-purple-400" />
              <h3 className="text-xs font-bold font-mono text-zinc-100">Plugin ({plugins.length})</h3>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={loadSectionData}
                className="min-h-[36px] min-w-[36px] btn-deep rounded-xl p-2"
                title="Segarkan"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowAddPlugin((v) => !v)}
                className="min-h-[36px] px-3 btn-deep-primary rounded-xl text-xs font-mono font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Install</span>
              </button>
            </div>
          </div>

          {showAddPlugin && (
            <form onSubmit={handleInstallPlugin} className="p-3 rounded-xl bg-[#0c0d14] border border-[#242636] flex gap-2">
              <input
                type="text"
                value={pluginTarget}
                onChange={(e) => setPluginTarget(e.target.value)}
                placeholder="plugin@marketplace / URL"
                className="flex-1 min-w-0 min-h-[40px] px-2.5 rounded-lg bg-[#141520] border border-[#27293a] text-xs font-mono text-zinc-100 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-3 btn-deep-primary rounded-lg text-xs font-mono font-semibold shrink-0"
              >
                Install
              </button>
            </form>
          )}

          {plugins.length === 0 ? (
            <div className="text-center py-6 text-xs font-mono text-zinc-500">Kosong</div>
          ) : (
            <div className="space-y-2">
              {plugins.map((pl) => (
                <div
                  key={pl.name}
                  className="p-2.5 rounded-xl bg-[#0c0d14] border border-[#222434] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold font-mono text-zinc-100 truncate">{pl.name}</span>
                      {pl.version && (
                        <span className="text-[10px] font-mono text-zinc-500">v{pl.version}</span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono text-zinc-500 mt-0.5">
                      {(pl.skills?.length || 0)} skill • {(pl.agents?.length || 0)} agent
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTogglePlugin(pl)}
                      disabled={saving}
                      className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-mono cursor-pointer ${
                        pl.enabled
                          ? 'bg-emerald-950/50 text-emerald-300 border-emerald-800'
                          : 'bg-zinc-900 text-zinc-500 border-zinc-800'
                      }`}
                    >
                      {pl.enabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemovePlugin(pl.name)}
                      disabled={saving}
                      className="min-h-[36px] min-w-[36px] rounded-lg bg-rose-950/40 text-rose-400 border border-rose-800/50 flex items-center justify-center cursor-pointer"
                      title="Hapus"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="card p-3.5 space-y-2.5 rounded-2xl border-[#252736] bg-[#141520]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-400" />
              <h3 className="text-xs font-bold font-mono text-zinc-100">GEMINI.md</h3>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleEnhanceRules}
                disabled={enhancingRules}
                className="min-h-[36px] px-2.5 btn-deep rounded-xl text-xs font-mono text-purple-300 flex items-center gap-1"
              >
                {enhancingRules ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>AI</span>
              </button>
              <button
                type="button"
                onClick={handleSaveRules}
                disabled={saving}
                className="min-h-[36px] px-3 btn-deep-primary rounded-xl text-xs font-mono font-semibold flex items-center gap-1.5"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Simpan</span>
              </button>
            </div>
          </div>

          <textarea
            value={rulesContent}
            onChange={(e) => setRulesContent(e.target.value)}
            rows={14}
            className="w-full p-3 rounded-xl bg-[#0c0d14] border border-[#242636] text-xs font-mono text-zinc-100 leading-relaxed focus:outline-none focus:border-blue-500 select-text"
          />
        </div>
      )}
    </div>
  );
};
