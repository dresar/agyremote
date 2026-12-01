import React, { useState, useRef, useEffect } from 'react';
import { GoogleAvatar } from '../Common/GoogleAvatar.tsx';
import { AGYAgentVisual } from '../Common/AGYAgentVisual.tsx';
import { ThemeToggleButton, useAppTheme } from '../Common/ThemeToggle.tsx';
import {
  ArrowLeft,
  MoreVertical,
  Cpu,
  Settings,
  RefreshCw,
  Sparkles,
  Shield,
  Eye,
  EyeOff,
  LogOut,
  Layers,
  Sun,
  Moon
} from 'lucide-react';

interface AppHeaderProps {
  title: string;
  canGoBack?: boolean;
  onBack?: () => void;
  onOpenModelSelector?: () => void;
  onOpenUsage?: () => void;
  onOpenAccount?: () => void;
  onOpenSettings?: () => void;
  onOpenSkills?: () => void;
  onOpenRules?: () => void;
  onToggleTabBar?: () => void;
  isTabBarVisible?: boolean;
  onRefresh?: () => void;
  isLoading?: boolean;
  onLogout?: () => void;
  userPicture?: string;
  userEmail?: string;
  userId?: string;
  agentState?: string;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  title,
  canGoBack = false,
  onBack,
  onOpenModelSelector,
  onOpenUsage,
  onOpenAccount,
  onOpenSettings,
  onOpenSkills,
  onOpenRules,
  onToggleTabBar,
  isTabBarVisible = true,
  onRefresh,
  isLoading = false,
  onLogout,
  userPicture,
  userEmail,
  userId,
  agentState = 'online'
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [theme, , toggleTheme] = useAppTheme();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    if (isMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isMenuOpen]);

  return (
    <header className="sticky top-0 inset-x-0 w-full shrink-0 flex items-center justify-between py-2.5 px-3 bg-[#0c0d0e]/90 backdrop-blur-xl border-b border-[#1f212a] z-40 select-none">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {canGoBack && onBack ? (
          <button
            onClick={onBack}
            className="p-2 -ml-1 rounded-full text-zinc-300 hover:text-white hover:bg-[#1a1b24] active:bg-[#12131a] transition-all cursor-pointer shrink-0"
            title="Kembali"
          >
            <ArrowLeft className="w-5 h-5 stroke-[2.2]" />
          </button>
        ) : null}

        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-semibold text-sm text-zinc-100 truncate tracking-tight">
            {title}
          </span>
          <AGYAgentVisual state={agentState} size="sm" />
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <ThemeToggleButton />

        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setIsMenuOpen((prev) => !prev)}
            className="p-2 rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-[#181922] transition-colors cursor-pointer"
            title="Menu Aksi"
          >
            <MoreVertical className="w-5 h-5 stroke-[2]" />
          </button>

          {isMenuOpen && (
            <div className="absolute right-0 top-full mt-1.5 w-52 rounded-2xl bg-[#161720] border border-[#2b2d3c] shadow-2xl py-1.5 z-50 text-xs animate-in fade-in zoom-in-95 duration-100">
              <button
                onClick={() => {
                  setIsMenuOpen(false);
                  onOpenModelSelector?.();
                }}
                className="w-full px-3.5 py-2.5 text-left text-zinc-200 hover:bg-[#202230] flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-blue-400" />
                <span>Model</span>
              </button>

              <button
                onClick={() => {
                  setIsMenuOpen(false);
                  onOpenUsage?.();
                }}
                className="w-full px-3.5 py-2.5 text-left text-zinc-200 hover:bg-[#202230] flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <Cpu className="w-4 h-4 text-emerald-400" />
                <span>Usage</span>
              </button>

              <button
                onClick={() => {
                  setIsMenuOpen(false);
                  onOpenAccount?.();
                }}
                className="w-full px-3.5 py-2.5 text-left text-zinc-200 hover:bg-[#202230] flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <Shield className="w-4 h-4 text-amber-400" />
                <span>Akun</span>
              </button>

              {onOpenSkills && (
                <button
                  onClick={() => {
                    setIsMenuOpen(false);
                    onOpenSkills();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-zinc-200 hover:bg-[#202230] flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <Layers className="w-4 h-4 text-purple-400" />
                  <span>Skill</span>
                </button>
              )}

              {onOpenRules && (
                <button
                  onClick={() => {
                    setIsMenuOpen(false);
                    onOpenRules();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-zinc-200 hover:bg-[#202230] flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <Shield className="w-4 h-4 text-emerald-400" />
                  <span>Rules</span>
                </button>
              )}

              {onToggleTabBar && (
                <button
                  onClick={() => {
                    setIsMenuOpen(false);
                    onToggleTabBar();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-zinc-200 hover:bg-[#202230] flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  {isTabBarVisible ? (
                    <>
                      <EyeOff className="w-4 h-4 text-zinc-400" />
                      <span>Sembunyikan</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-4 h-4 text-blue-400" />
                      <span>Tampilkan</span>
                    </>
                  )}
                </button>
              )}

              <div className="my-1 border-t border-[#232533]" />

              <button
                onClick={() => {
                  setIsMenuOpen(false);
                  onRefresh?.();
                }}
                className="w-full px-3.5 py-2.5 text-left text-zinc-200 hover:bg-[#202230] flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 text-zinc-400 ${isLoading ? 'animate-spin' : ''}`} />
                <span>Segarkan Data</span>
              </button>

              <button
                onClick={() => {
                  setIsMenuOpen(false);
                  toggleTheme();
                }}
                className="w-full px-3.5 py-2.5 text-left text-zinc-200 hover:bg-[#202230] flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                {theme === 'light' ? (
                  <>
                    <Moon className="w-4 h-4 text-indigo-400" />
                    <span>Tema Gelap</span>
                  </>
                ) : (
                  <>
                    <Sun className="w-4 h-4 text-amber-400" />
                    <span>Tema Terang</span>
                  </>
                )}
              </button>

              <button
                onClick={() => {
                  setIsMenuOpen(false);
                  onOpenSettings?.();
                }}
                className="w-full px-3.5 py-2.5 text-left text-zinc-200 hover:bg-[#202230] flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4 text-zinc-400" />
                <span>Pengaturan</span>
              </button>

              {onLogout && (
                <>
                  <div className="my-1 border-t border-[#232533]" />
                  <button
                    onClick={() => {
                      setIsMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-rose-400 hover:bg-[#202230] flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Keluar</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <button
          onClick={onOpenAccount}
          className="relative rounded-full focus:outline-none focus:ring-1 focus:ring-blue-500/50 cursor-pointer"
          title="Akun"
        >
          <GoogleAvatar
            picture={userPicture}
            id={userId}
            email={userEmail}
            sizeClassName="w-7 h-7 rounded-full ring-1 ring-[#282a38]"
          />
        </button>
      </div>
    </header>
  );
};
