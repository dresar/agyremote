import React, { useState, useEffect } from 'react';
import { BottomSheet } from './BottomSheet.tsx';
import { GoogleAvatar } from '../Common/GoogleAvatar.tsx';
import { getWorkerDisplayName } from '../Cards/WorkerCard.tsx';
import type { WorkerProfile } from '../../types/telemetry.ts';
import {
  startWorkerLogin,
  submitWorkerAuthCode,
  logoutWorker
} from '../../services/api.ts';
import {
  LogIn,
  LogOut,
  ExternalLink,
  Copy,
  Check,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  X
} from 'lucide-react';

interface AccountSheetProps {
  isOpen: boolean;
  onClose: () => void;
  workers: WorkerProfile[];
  initialWorkerId?: string | null;
  selectedHeaderWorkerId?: string;
  onSelectActiveWorker?: (workerId: string) => void;
  onWorkerUpdated: (worker?: WorkerProfile) => void;
}

export const AccountSheet: React.FC<AccountSheetProps> = ({
  isOpen,
  onClose,
  workers,
  initialWorkerId,
  selectedHeaderWorkerId,
  onSelectActiveWorker,
  onWorkerUpdated
}) => {
  const [expandedWorkerId, setExpandedWorkerId] = useState<string | null>(null);
  const [authUrl, setAuthUrl] = useState<string | null>(null);
  const [authCode, setAuthCode] = useState('');
  const [activeWorkerId, setActiveWorkerId] = useState<string | null>(null);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [confirmLogoutId, setConfirmLogoutId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setAuthUrl(null);
      setAuthCode('');
      setActiveWorkerId(null);
      setConfirmLogoutId(null);
      setErrorMsg(null);
      setSuccessMsg(null);
      setExpandedWorkerId(null);
      return;
    }
    if (initialWorkerId) {
      setExpandedWorkerId(initialWorkerId);
    }
  }, [isOpen, initialWorkerId]);

  useEffect(() => {
    if (!confirmLogoutId) return;
    const target = workers.find((w) => w.id === confirmLogoutId);
    if (!target || !target.authenticated) {
      setConfirmLogoutId(null);
      return;
    }
    const timer = setTimeout(() => setConfirmLogoutId(null), 4000);
    return () => clearTimeout(timer);
  }, [confirmLogoutId, workers]);

  const handleStartLogin = async (id: string) => {
    setLoadingAction(`login_${id}`);
    setErrorMsg(null);
    setSuccessMsg(null);
    setConfirmLogoutId(null);
    setActiveWorkerId(id);
    setAuthUrl(null);
    setAuthCode('');

    try {
      const res = await startWorkerLogin(id);
      if (res.success && res.authUrl) {
        setAuthUrl(res.authUrl);
        setExpandedWorkerId(id);
      } else {
        setErrorMsg('Gagal mendapatkan URL otorisasi Google');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal memulai login Google');
    } finally {
      setLoadingAction(null);
    }
  };

  const handleSubmitCode = async (id: string) => {
    if (!authCode.trim()) return;
    setLoadingAction(`submit_${id}`);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await submitWorkerAuthCode(id, authCode.trim());
      if (res.success) {
        setSuccessMsg(res.message || `Otorisasi ${id.toUpperCase()} berhasil`);
        setAuthUrl(null);
        setAuthCode('');
        setActiveWorkerId(null);
        setExpandedWorkerId(null);
        onWorkerUpdated(res.worker);
      } else {
        setErrorMsg('Verifikasi kode otorisasi gagal');
      }
    } catch (err: any) {
      const msg = err?.message || 'Kode otorisasi tidak valid';
      setErrorMsg(msg);
      if (/tidak aktif|kedaluwarsa|jalankan start|mulai ulang/i.test(msg)) {
        setAuthUrl(null);
        setActiveWorkerId(null);
      }
    } finally {
      setLoadingAction(null);
    }
  };

  const handleLogout = async (id: string) => {
    if (confirmLogoutId !== id) {
      setConfirmLogoutId(id);
      return;
    }
    setConfirmLogoutId(null);
    setLoadingAction(`logout_${id}`);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const target = workers.find((w) => w.id === id);
      const res = await logoutWorker(id);
      if (res.success) {
        setSuccessMsg(`Akun ${id.toUpperCase()} dihapus & sesi diputuskan`);
        if (activeWorkerId === id) {
          setAuthUrl(null);
          setAuthCode('');
          setActiveWorkerId(null);
        }
        setExpandedWorkerId(null);
        onWorkerUpdated(
          res.worker ||
            (target
              ? {
                  ...target,
                  authenticated: false,
                  email: '-',
                  picture: undefined,
                  daemonActive: false,
                  status: 'unauthenticated',
                  activeSession: null,
                  activeTasks: []
                }
              : undefined)
        );
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal logout');
    } finally {
      setLoadingAction(null);
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const sortedWorkers = [...workers].sort((a, b) =>
    a.id.localeCompare(b.id, undefined, { numeric: true })
  );

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title="Akun">
      <div className="space-y-3">
        {successMsg && (
          <div className="p-2.5 rounded-md bg-emerald-950/60 border border-emerald-800 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-2.5 rounded-md bg-rose-950/60 border border-rose-800 text-xs text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="divide-y divide-[#20222a] rounded-lg border border-[#272832] bg-[#121318] overflow-hidden">
          {sortedWorkers.map((worker) => {
            const isExpanded = expandedWorkerId === worker.id;
            const isCurrentLoggingIn = activeWorkerId === worker.id && !!authUrl;
            const isAuth = worker.authenticated;
            const isHeaderActive = selectedHeaderWorkerId === worker.id;
            const displayName = getWorkerDisplayName(worker);
            const cleanEmail = isAuth && worker.email && worker.email !== '-' ? worker.email : 'Belum ditautkan';

            return (
              <div key={worker.id} className="p-3 hover:bg-[#15161c] transition-colors">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (isAuth && onSelectActiveWorker) {
                        onSelectActiveWorker(worker.id);
                      } else {
                        setExpandedWorkerId(isExpanded ? null : worker.id);
                      }
                    }}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    title={isAuth ? 'Jadikan aktif di header' : undefined}
                  >
                    <div className={isHeaderActive ? 'ring-2 ring-blue-500 rounded-full shrink-0' : 'shrink-0'}>
                      <GoogleAvatar
                        picture={isAuth ? worker.picture : undefined}
                        id={worker.id}
                        email={isAuth ? worker.email : ''}
                        sizeClassName="w-8 h-8 rounded-full"
                        iconSizeClassName="w-4 h-4 text-blue-400"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-zinc-100 truncate">
                          {displayName}
                        </span>
                        {isHeaderActive && (
                          <span className="text-[9px] font-semibold px-1.5 py-0.2 rounded border bg-blue-950/70 text-blue-300 border-blue-700/60 shrink-0">
                            Aktif
                          </span>
                        )}
                        <span
                          className={`text-[9px] font-semibold px-1.5 py-0.2 rounded border shrink-0 ${
                            isAuth
                              ? 'bg-emerald-950/70 text-emerald-400 border-emerald-800'
                              : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                          }`}
                        >
                          {isAuth ? 'Connected' : 'Disconnected'}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-400 truncate font-mono">
                        {cleanEmail}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isAuth ? (
                      <button
                        type="button"
                        onClick={() => handleLogout(worker.id)}
                        disabled={loadingAction === `logout_${worker.id}`}
                        className="btn-deep-danger px-2.5 py-1 text-[11px] font-medium min-h-[36px] flex items-center gap-1 cursor-pointer"
                      >
                        {loadingAction === `logout_${worker.id}` ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : confirmLogoutId === worker.id ? (
                          <span>Yakin?</span>
                        ) : (
                          <>
                            <LogOut className="w-3 h-3" />
                            <span>Logout</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleStartLogin(worker.id)}
                        disabled={loadingAction === `login_${worker.id}`}
                        className="btn-deep-primary px-2.5 py-1 text-[11px] font-medium min-h-[36px] flex items-center gap-1 cursor-pointer"
                      >
                        {loadingAction === `login_${worker.id}` ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <>
                            <LogIn className="w-3 h-3" />
                            <span>Login</span>
                          </>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedWorkerId(isExpanded ? null : worker.id)
                      }
                      className="p-1.5 rounded text-zinc-400 hover:text-zinc-200 cursor-pointer"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-3 pt-2.5 border-t border-[#20222a] space-y-2 text-xs">
                    <div className="flex justify-between text-zinc-400 font-mono text-[11px]">
                      <span>ID:</span>
                      <span className="text-zinc-200 uppercase">{worker.id}</span>
                    </div>

                    {isAuth && !isCurrentLoggingIn && (
                      <button
                        type="button"
                        onClick={() => handleStartLogin(worker.id)}
                        disabled={loadingAction === `login_${worker.id}`}
                        className="w-full btn-deep py-1.5 text-[11px] font-mono text-amber-300 flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {loadingAction === `login_${worker.id}` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <>
                            <LogIn className="w-3.5 h-3.5" />
                            <span>Ganti Akun Google</span>
                          </>
                        )}
                      </button>
                    )}

                    {isCurrentLoggingIn && (
                      <div className="p-3 rounded-lg bg-[#181920] border border-[#2c2d3a] space-y-2 mt-2">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-zinc-200 text-xs">
                            Otorisasi Google OAuth
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setAuthUrl(null);
                              setAuthCode('');
                              setActiveWorkerId(null);
                            }}
                            className="p-1 rounded text-zinc-400 hover:text-zinc-200 cursor-pointer"
                            title="Batal"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-[11px] text-zinc-400 leading-relaxed">
                          Buka link Google, izinkan akses, lalu tempel kode atau URL callback:
                        </p>
                        <div className="flex gap-2">
                          <a
                            href={authUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-deep-primary flex-1 py-1.5 text-xs font-semibold flex items-center justify-center gap-1.5"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Buka Link Google
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopy(authUrl)}
                            className="btn-deep px-3 text-xs cursor-pointer"
                          >
                            {copied ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5 text-zinc-300" />
                            )}
                          </button>
                        </div>
                        <div className="space-y-2 pt-1">
                          {errorMsg && activeWorkerId === worker.id && (
                            <div className="p-2 rounded-md bg-rose-950/60 border border-rose-800 text-[11px] text-rose-300 flex items-center gap-1.5">
                              <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                              <span>{errorMsg}</span>
                            </div>
                          )}
                          <input
                            type="text"
                            value={authCode}
                            onChange={(e) => {
                              setAuthCode(e.target.value);
                              if (errorMsg) setErrorMsg(null);
                            }}
                            placeholder="Tempel authorization code atau URL callback..."
                            className="w-full min-h-[42px] p-2.5 rounded-md bg-[#121318] border border-[#272832] text-xs text-zinc-100 font-mono focus:outline-none focus:border-blue-500"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleStartLogin(worker.id)}
                              disabled={loadingAction === `login_${worker.id}`}
                              className="btn-deep px-3 min-h-[40px] text-xs font-medium cursor-pointer shrink-0"
                              title="Mulai Ulang Sesi"
                            >
                              Ulangi
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSubmitCode(worker.id)}
                              disabled={
                                loadingAction === `submit_${worker.id}` ||
                                !authCode.trim()
                              }
                              className="flex-1 btn-deep-primary min-h-[40px] py-1.5 text-xs font-semibold disabled:opacity-40 flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              {loadingAction === `submit_${worker.id}` ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                'Verifikasi & Simpan Token'
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </BottomSheet>
  );
};
