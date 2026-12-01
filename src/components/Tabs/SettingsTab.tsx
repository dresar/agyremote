import React, { useState, useEffect } from 'react';
import {
  getAuthToken,
  setAuthToken,
  fetchAntigravityVersion,
  triggerAntigravityUpdate,
  fetchAntigravityChangelog,
  stopWorkerDaemon,
  startWorkerDaemon,
  applyAllAutoExecute
} from '../../services/api.ts';
import type { WorkerProfile } from '../../types/telemetry.ts';
import { PromptEnhancerSettings } from '../Settings/PromptEnhancerSettings.tsx';
import { RemoteServerControl } from '../Common/RemoteServerControl.tsx';
import { useAppTheme } from '../Common/ThemeToggle.tsx';
import {
  Key,
  Globe,
  Check,
  RefreshCw,
  Power,
  Play,
  Square,
  ChevronDown,
  ChevronUp,
  FileText,
  Zap,
  Terminal,
  Layers,
  Shield,
  LogOut,
  Smartphone,
  Sun,
  Moon
} from 'lucide-react';

interface SettingsTabProps {
  workers?: WorkerProfile[];
  onRefreshWorkers?: () => void;
  onOpenSkills?: () => void;
  onOpenRules?: () => void;
  onLogout?: () => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  workers = [],
  onRefreshWorkers,
  onOpenSkills,
  onOpenRules,
  onLogout
}) => {
  const [tokenInput, setTokenInput] = useState(getAuthToken());
  const [saved, setSaved] = useState(false);

  const [agyVersion, setAgyVersion] = useState<string>('1.5.18');
  const [serverPort, setServerPort] = useState<number>(8788);
  const [isUpdatingAgy, setIsUpdatingAgy] = useState(false);
  const [updateOutput, setUpdateOutput] = useState<string | null>(null);

  const [showChangelog, setShowChangelog] = useState(false);
  const [changelogText, setChangelogText] = useState<string | null>(null);
  const [loadingChangelog, setLoadingChangelog] = useState(false);

  const [isPowerManaging, setIsPowerManaging] = useState(false);
  const [powerMsg, setPowerMsg] = useState<string | null>(null);
  const [applyingAutoExec, setApplyingAutoExec] = useState(false);
  const [autoExecMsg, setAutoExecMsg] = useState<string | null>(null);
  const [selectedControlWorker, setSelectedControlWorker] = useState<string>(() => {
    return workers.length > 0 ? workers[0].id : 'agy01';
  });
  const [theme, setTheme] = useAppTheme();

  useEffect(() => {
    fetchAntigravityVersion()
      .then((res) => {
        setAgyVersion(res.version || '1.5.18');
        if (res.port) setServerPort(res.port);
      })
      .catch(() => {
        setAgyVersion('1.5.18');
      });
  }, []);

  useEffect(() => {
    if (workers.length > 0 && !workers.some((w) => w.id === selectedControlWorker)) {
      setSelectedControlWorker(workers[0].id);
    }
  }, [workers, selectedControlWorker]);

  const handleSaveToken = () => {
    setAuthToken(tokenInput.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleUpdateAntigravity = async () => {
    setIsUpdatingAgy(true);
    setUpdateOutput(null);
    try {
      const res = await triggerAntigravityUpdate();
      setUpdateOutput(res.output || 'Selesai');
      if (res.version) {
        setAgyVersion(res.version);
      }
    } catch (err: any) {
      setUpdateOutput(err.message || 'Gagal');
    } finally {
      setIsUpdatingAgy(false);
    }
  };

  const handleToggleChangelog = async () => {
    if (showChangelog) {
      setShowChangelog(false);
      return;
    }
    setShowChangelog(true);
    if (!changelogText) {
      setLoadingChangelog(true);
      try {
        const res = await fetchAntigravityChangelog();
        setChangelogText(res.changelog || 'Kosong');
      } catch {
        setChangelogText('Gagal');
      } finally {
        setLoadingChangelog(false);
      }
    }
  };

  const handleStartAll = async () => {
    setIsPowerManaging(true);
    setPowerMsg(null);
    try {
      await Promise.all(workers.map((w) => startWorkerDaemon(w.id).catch(() => null)));
      setPowerMsg('Online');
      onRefreshWorkers?.();
    } finally {
      setIsPowerManaging(false);
    }
  };

  const handleStopAll = async () => {
    setIsPowerManaging(true);
    setPowerMsg(null);
    try {
      await Promise.all(workers.map((w) => stopWorkerDaemon(w.id).catch(() => null)));
      setPowerMsg('Offline');
      onRefreshWorkers?.();
    } finally {
      setIsPowerManaging(false);
    }
  };

  const handleApplyAllAutoExec = async (enable: boolean) => {
    setApplyingAutoExec(true);
    setAutoExecMsg(null);
    try {
      const res = await applyAllAutoExecute(enable);
      setAutoExecMsg(`${enable ? 'Always' : 'Ask'} (${res.updated})`);
      onRefreshWorkers?.();
    } catch {
      setAutoExecMsg('Gagal');
    } finally {
      setApplyingAutoExec(false);
    }
  };

  const activeDaemonsCount = workers.filter((w) => w.daemonActive).length;

  return (
    <div className="space-y-3 pb-8 select-none">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold text-zinc-300 uppercase tracking-wider font-mono">
          Settings
        </h2>
        <span className="text-[11px] font-mono text-zinc-400">
          <strong className="text-emerald-400">{activeDaemonsCount}</strong>/{workers.length}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="card p-3 space-y-2.5 border-[#242636] bg-[#141520] rounded-2xl shadow-xl md:col-span-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center">
                {theme === 'light' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </div>
              <div>
                <h3 className="text-xs font-bold text-zinc-100 font-mono">Tema</h3>
                <p className="text-[10px] font-mono text-zinc-500">Tampilan gelap atau terang</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0a0b10] border border-[#222432]">
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-mono font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Gelap</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-mono font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                  theme === 'light'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Terang</span>
              </button>
            </div>
          </div>
        </div>

        <div className="md:col-span-2">
          <PromptEnhancerSettings />
        </div>

        <div className="card p-3 space-y-2.5 border-[#242636] bg-[#141520] rounded-2xl shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
                <Power className="w-4 h-4" />
              </div>
              <h3 className="text-xs font-bold text-zinc-100 font-mono">Daya</h3>
            </div>
            {powerMsg && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-800">
                {powerMsg}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleStartAll}
              disabled={isPowerManaging}
              className="min-h-[44px] btn-deep py-2 px-3 text-xs font-mono font-medium text-emerald-300 hover:text-emerald-200 border-emerald-900/50 bg-emerald-950/30 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 text-emerald-400 fill-current" />
              <span>Mulai</span>
            </button>

            <button
              type="button"
              onClick={handleStopAll}
              disabled={isPowerManaging}
              className="min-h-[44px] btn-deep py-2 px-3 text-xs font-mono font-medium text-rose-300 hover:text-rose-200 border-rose-900/50 bg-rose-950/30 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Square className="w-3.5 h-3.5 text-rose-400 fill-current" />
              <span>Mati</span>
            </button>
          </div>
        </div>

        <div className="card p-3 space-y-2.5 border-[#242636] bg-[#141520] rounded-2xl shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-cyan-600/20 text-cyan-400 border border-cyan-500/30 flex items-center justify-center">
                <Zap className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-zinc-100 font-mono">Auto-Exec Global</h3>
                <p className="text-[10px] font-mono text-zinc-500">Always Proceed tanpa tanya</p>
              </div>
            </div>
            {autoExecMsg && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-950/70 text-cyan-300 border border-cyan-800">
                {autoExecMsg}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => handleApplyAllAutoExec(true)}
              disabled={applyingAutoExec}
              className="min-h-[44px] btn-deep py-2 px-3 text-xs font-mono font-semibold text-emerald-300 border-emerald-900/50 bg-emerald-950/30 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span>Always All</span>
            </button>
            <button
              type="button"
              onClick={() => handleApplyAllAutoExec(false)}
              disabled={applyingAutoExec}
              className="min-h-[44px] btn-deep py-2 px-3 text-xs font-mono font-medium text-zinc-300 border-[#262838] rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <span>Mode Tanya</span>
            </button>
          </div>
        </div>

        <div className="card p-3 space-y-2.5 border-[#242636] bg-[#141520] rounded-2xl shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center">
                <Zap className="w-4 h-4" />
              </div>
              <h3 className="text-xs font-bold text-zinc-100 font-mono">CLI</h3>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-blue-950/80 text-blue-300 border border-blue-800">
              v{agyVersion}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleUpdateAntigravity}
              disabled={isUpdatingAgy}
              className="min-h-[44px] btn-deep-primary py-1.5 px-3 text-xs font-mono font-medium rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isUpdatingAgy ? 'animate-spin' : ''}`} />
              <span>{isUpdatingAgy ? '...' : 'Perbarui'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleChangelog}
              className="min-h-[44px] btn-deep py-1.5 px-3 text-xs font-mono font-medium text-zinc-300 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-zinc-400" />
              <span>Changelog</span>
              {showChangelog ? (
                <ChevronUp className="w-3 h-3 text-zinc-400" />
              ) : (
                <ChevronDown className="w-3 h-3 text-zinc-400" />
              )}
            </button>
          </div>

          {updateOutput && (
            <div className="p-2.5 rounded-xl bg-[#0a0b10] border border-[#222432] text-[11px] font-mono text-zinc-300 whitespace-pre-wrap leading-relaxed">
              <div className="flex items-center gap-1.5 text-emerald-400 mb-1 font-semibold">
                <Terminal className="w-3 h-3" />
                <span>Output</span>
              </div>
              {updateOutput}
            </div>
          )}

          {showChangelog && (
            <div className="p-2.5 rounded-xl bg-[#0a0b10] border border-[#222432] text-[10px] font-mono text-zinc-300 max-h-48 overflow-y-auto leading-relaxed">
              {loadingChangelog ? (
                <div className="py-2 text-center text-zinc-500">Memuat...</div>
              ) : (
                <pre className="whitespace-pre-wrap font-sans text-[11px] text-zinc-300">
                  {changelogText}
                </pre>
              )}
            </div>
          )}
        </div>

        <div className="md:col-span-2 space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-mono font-bold text-zinc-300 uppercase">
              Server
            </span>
            {workers.length > 0 && (
              <select
                value={selectedControlWorker}
                onChange={(e) => setSelectedControlWorker(e.target.value)}
                className="px-2.5 py-1 rounded-lg bg-[#141520] border border-[#242636] text-xs font-mono text-zinc-200 focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.id.toUpperCase()} ({w.daemonActive ? 'Online' : 'Offline'})
                  </option>
                ))}
              </select>
            )}
          </div>
          <RemoteServerControl
            workerId={selectedControlWorker}
            onStatusChange={() => onRefreshWorkers?.()}
          />
        </div>

        <div className="card p-3 space-y-2.5 border-[#242636] bg-[#141520] rounded-2xl shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-purple-600/20 text-purple-400 border border-purple-500/30 flex items-center justify-center">
                <Layers className="w-4 h-4" />
              </div>
              <h3 className="text-xs font-bold text-zinc-100 font-mono">Skill</h3>
            </div>
          </div>

          <div className="pt-0.5">
            <button
              type="button"
              onClick={onOpenSkills}
              className="w-full min-h-[44px] btn-deep-primary py-2 px-3 text-xs font-mono font-medium rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Buka</span>
            </button>
          </div>
        </div>

        <div className="card p-3 space-y-2.5 border-[#242636] bg-[#141520] rounded-2xl shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
                <Shield className="w-4 h-4" />
              </div>
              <h3 className="text-xs font-bold text-zinc-100 font-mono">Rules</h3>
            </div>
          </div>

          <div className="pt-0.5">
            <button
              type="button"
              onClick={onOpenRules}
              className="w-full min-h-[44px] btn-deep-primary py-2 px-3 text-xs font-mono font-medium rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Buka</span>
            </button>
          </div>
        </div>

        <div className="card p-3 space-y-2 border-[#242636] bg-[#141520] rounded-2xl shadow-xl">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-amber-600/20 text-amber-400 border border-amber-500/30 flex items-center justify-center">
              <Key className="w-4 h-4" />
            </div>
            <h3 className="text-xs font-bold text-zinc-100 font-mono">Token</h3>
          </div>

          <div className="space-y-1.5 pt-0.5">
            <input
              type="password"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Token"
              className="w-full min-h-[44px] p-2 rounded-xl bg-[#0a0b10] border border-[#222432] text-xs text-zinc-100 font-mono focus:outline-none focus:border-blue-500"
            />
            <button
              type="button"
              onClick={handleSaveToken}
              className="w-full min-h-[44px] btn-deep-primary py-2 text-xs font-mono font-medium rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {saved ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Tersimpan</span>
                </>
              ) : (
                <span>Simpan</span>
              )}
            </button>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="w-full min-h-[44px] py-2 text-xs font-mono font-medium rounded-xl flex items-center justify-center gap-1.5 text-red-400 bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            )}
          </div>
        </div>

        <div className="card p-3 space-y-2 border-[#242636] bg-[#141520] rounded-2xl shadow-xl">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-purple-600/20 text-purple-400 border border-purple-500/30 flex items-center justify-center">
              <Globe className="w-4 h-4" />
            </div>
            <h3 className="text-xs font-bold text-zinc-100 font-mono">Jaringan</h3>
          </div>

          <div className="space-y-1 text-xs font-mono pt-0.5">
            <div className="flex justify-between items-center p-2 rounded-lg bg-[#0a0b10] border border-[#222432]">
              <span className="text-zinc-500">Domain</span>
              <span className="text-zinc-200 font-medium">remote.agentai.my.id</span>
            </div>
            <div className="flex justify-between items-center p-2 rounded-lg bg-[#0a0b10] border border-[#222432]">
              <span className="text-zinc-500">Port</span>
              <span className="text-zinc-200 font-medium">{serverPort}</span>
            </div>
            <div className="flex justify-between items-center p-2 rounded-lg bg-[#0a0b10] border border-[#222432]">
              <span className="text-zinc-500">Protokol</span>
              <span className="text-zinc-200 font-medium">HTTP/2 SSE</span>
            </div>
            <a
              href="/agyremote.apk"
              download="agyremote.apk"
              className="mt-1.5 w-full min-h-[42px] btn-deep-primary rounded-xl text-xs font-mono font-semibold flex items-center justify-center gap-1.5"
            >
              <Smartphone className="w-4 h-4" />
              <span>APK v2.1.0</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
