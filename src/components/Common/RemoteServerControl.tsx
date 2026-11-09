import React, { useState, useEffect } from 'react';
import { Power, Loader2, Check, AlertCircle } from 'lucide-react';
import {
  fetchWorkerDaemonStatus,
  startWorkerDaemon,
  stopWorkerDaemon
} from '../../services/api.ts';

interface RemoteServerControlProps {
  workerId: string;
  initialRunning?: boolean;
  onStatusChange?: (running: boolean) => void;
  className?: string;
}

export const RemoteServerControl: React.FC<RemoteServerControlProps> = ({
  workerId,
  initialRunning = false,
  onStatusChange,
  className = ''
}) => {
  const [isRunning, setIsRunning] = useState(initialRunning);
  const [pid, setPid] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const checkStatus = async () => {
    try {
      const res = await fetchWorkerDaemonStatus(workerId);
      setIsRunning(res.running);
      setPid(res.pid);
      onStatusChange?.(res.running);
    } catch {
      setErrorMsg('Gagal cek status');
    }
  };

  useEffect(() => {
    checkStatus();
    const interval = setInterval(checkStatus, 10000);
    return () => clearInterval(interval);
  }, [workerId]);

  const handleToggle = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      if (isRunning) {
        await stopWorkerDaemon(workerId);
        setIsRunning(false);
        setPid(undefined);
        onStatusChange?.(false);
      } else {
        const res = await startWorkerDaemon(workerId);
        setIsRunning(true);
        if (res.worker?.daemonActive) {
          setIsRunning(true);
        }
        onStatusChange?.(true);
        await checkStatus();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Operasi gagal');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`p-3.5 rounded-2xl border bg-gradient-to-b from-[#181924] to-[#12131b] shadow-xl ${
        isRunning ? 'border-emerald-500/30' : 'border-[#252736]'
      } ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
              isRunning
                ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800'
                : 'bg-zinc-900 text-zinc-500 border-zinc-800'
            }`}
          >
            <Power className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold text-zinc-100 uppercase truncate">
                {workerId} Daemon
              </span>
              <span
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                  isRunning
                    ? 'bg-emerald-950/70 text-emerald-300 border-emerald-800'
                    : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                }`}
              >
                {isRunning ? 'Online' : 'Offline'}
              </span>
            </div>
            <div className="text-[11px] font-mono text-zinc-400 truncate mt-0.5">
              {isRunning && pid ? `PID ${pid}` : 'Server kontrol nonaktif'}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleToggle}
          disabled={loading}
          className={`min-h-[44px] px-4 py-2 text-xs font-mono font-semibold rounded-xl flex items-center gap-2 transition-all cursor-pointer ${
            isRunning
              ? 'bg-rose-950/60 hover:bg-rose-900/60 text-rose-300 border border-rose-800'
              : 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-900/30'
          }`}
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Power className="w-4 h-4" />
          )}
          <span>{isRunning ? 'Stop' : 'Jalankan'}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="mt-2.5 p-2 rounded-xl bg-rose-950/40 border border-rose-800 text-xs text-rose-300 flex items-center gap-1.5 font-mono">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
    </div>
  );
};
