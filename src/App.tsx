import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Loader2 } from 'lucide-react';
import { TabBar } from './components/Navigation/TabBar.tsx';
import { AppHeader } from './components/Navigation/AppHeader.tsx';
import { OverviewTab } from './components/Tabs/OverviewTab.tsx';
import { WorkersTab } from './components/Tabs/WorkersTab.tsx';
import { LogsTab } from './components/Tabs/LogsTab.tsx';
import { SettingsTab } from './components/Tabs/SettingsTab.tsx';
import { PromptPage } from './components/Pages/PromptPage.tsx';
import { WorkerWorkspacePage, type WorkerSection } from './components/Pages/WorkerWorkspacePage.tsx';
import { SkillPage } from './components/Pages/SkillPage.tsx';
import { SkillEditorPage } from './components/Pages/SkillEditorPage.tsx';
import { RulesPage } from './components/Pages/RulesPage.tsx';
import { RulesEditorPage } from './components/Pages/RulesEditorPage.tsx';
import { MinimalWorkerModal } from './components/Sheets/MinimalWorkerModal.tsx';
import { ModelSelectorSheet, AVAILABLE_MODELS } from './components/Sheets/ModelSelectorSheet.tsx';
import { UsageSheet } from './components/Sheets/UsageSheet.tsx';
import { AccountSheet } from './components/Sheets/AccountSheet.tsx';
import { getWorkerDisplayName } from './components/Cards/WorkerCard.tsx';
import {
  fetchVitals,
  fetchWorkersMeta,
  fetchModels,
  fetchAgents,
  activateWorker,
  clearAuthToken,
  getAuthToken,
  validateAuthToken,
  subscribeRealtimeSync,
  subscribeWorkersStream
} from './services/api.ts';
import { LoginGate } from './components/Common/LoginGate.tsx';
import type { TabType, WorkerProfile, SystemVitals, ConversationItem, WorkspaceFolder, ModelOption, AgentOption } from './types/telemetry.ts';

type AppRouteType = 'tab' | 'skills' | 'skill_editor' | 'rules' | 'rules_editor';

function toSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'main';
}

function updateSlugUrl(path: string) {
  if (typeof window !== 'undefined' && window.history && window.location.pathname !== path) {
    window.history.pushState(null, '', path);
  }
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [currentRoute, setCurrentRoute] = useState<AppRouteType>('tab');
  const [activeSkillName, setActiveSkillName] = useState<string | undefined>(undefined);
  const [activeRuleScope, setActiveRuleScope] = useState<string | undefined>(undefined);

  const [vitals, setVitals] = useState<SystemVitals | null>(null);
  const [workers, setWorkers] = useState<WorkerProfile[]>([]);
  const [suggestedNextId, setSuggestedNextId] = useState<string>('agy16');
  const [models, setModels] = useState<ModelOption[]>(AVAILABLE_MODELS);
  const [agents, setAgents] = useState<AgentOption[]>([]);
  const [loadingVitals, setLoadingVitals] = useState(false);
  const [loadingWorkers, setLoadingWorkers] = useState(false);

  const [selectedWorker, setSelectedWorker] = useState<WorkerProfile | null>(null);
  const [isMinimalModalOpen, setIsMinimalModalOpen] = useState(false);
  const [workspaceWorker, setWorkspaceWorker] = useState<WorkerProfile | null>(null);
  const [workspaceSection, setWorkspaceSection] = useState<WorkerSection>('chat');
  const [promptingWorker, setPromptingWorker] = useState<WorkerProfile | null>(null);
  const [initialPromptForPage, setInitialPromptForPage] = useState<string | undefined>(undefined);
  const [activeConversation, setActiveConversation] = useState<ConversationItem | null>(null);
  const [activeFolder, setActiveFolder] = useState<WorkspaceFolder | null>(null);

  const [isModelSheetOpen, setIsModelSheetOpen] = useState(false);
  const [isUsageSheetOpen, setIsUsageSheetOpen] = useState(false);
  const [isAccountSheetOpen, setIsAccountSheetOpen] = useState(false);
  const [accountTargetWorkerId, setAccountTargetWorkerId] = useState<string | null>(null);
  const [globalModel, setGlobalModel] = useState('gemini-4-hydrogen-high');
  const [isTabBarVisible, setIsTabBarVisible] = useState(true);
  const [selectedHeaderWorkerId, setSelectedHeaderWorkerId] = useState<string>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem('agyremote_active_worker') || '';
    }
    return '';
  });

  const selectActiveWorker = useCallback((workerId?: string) => {
    if (!workerId) return;
    const clean = workerId.toLowerCase();
    setSelectedHeaderWorkerId(clean);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('agyremote_active_worker', clean);
      }
    } catch {}
  }, []);

  const openAccountSheet = (workerId?: string) => {
    setAccountTargetWorkerId(workerId || null);
    setIsAccountSheetOpen(true);
  };

  const [authState, setAuthState] = useState<'checking' | 'locked' | 'open'>('checking');

  useEffect(() => {
    const stored = getAuthToken();
    if (!stored) {
      setAuthState('locked');
      return;
    }
    let cancelled = false;
    validateAuthToken(stored)
      .then((ok) => {
        if (!cancelled) setAuthState(ok ? 'open' : 'locked');
      })
      .catch(() => {
        if (!cancelled) setAuthState('locked');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadSeqRef = useRef(0);
  const loadAbortRef = useRef<AbortController | null>(null);

  const resetSessionState = useCallback(() => {
    loadAbortRef.current?.abort();
    loadSeqRef.current += 1;
    setWorkers([]);
    setVitals(null);
    setSelectedWorker(null);
    setWorkspaceWorker(null);
    setPromptingWorker(null);
    setActiveConversation(null);
    setActiveFolder(null);
    setIsMinimalModalOpen(false);
    setIsAccountSheetOpen(false);
    setIsUsageSheetOpen(false);
    setIsModelSheetOpen(false);
    setAccountTargetWorkerId(null);
    setAuthState('locked');
  }, []);

  const handleLogout = useCallback(() => {
    clearAuthToken();
    resetSessionState();
  }, [resetSessionState]);

  const applyWorkerPatch = useCallback((updated?: WorkerProfile) => {
    if (!updated?.id) return;
    setWorkers((prev) => {
      const exists = prev.some((w) => w.id === updated.id);
      if (!exists) return [...prev, updated];
      return prev.map((w) => (w.id === updated.id ? updated : w));
    });
    setSelectedWorker((prev) => (prev && prev.id === updated.id ? updated : prev));
    setWorkspaceWorker((prev) => (prev && prev.id === updated.id ? updated : prev));
    setPromptingWorker((prev) => (prev && prev.id === updated.id ? updated : prev));
  }, []);

  const loadData = useCallback(async (silent = false, refresh = false) => {
    if (getAuthToken() === '') {
      resetSessionState();
      return;
    }
    loadAbortRef.current?.abort();
    const controller = new AbortController();
    loadAbortRef.current = controller;
    const seq = ++loadSeqRef.current;

    if (!silent) {
      setLoadingVitals(true);
      setLoadingWorkers(true);
    }

    let unauthorized = false;
    try {
      const [vData, wMeta] = await Promise.all([
        fetchVitals(controller.signal).catch((err: any) => {
          if (err?.status === 401) unauthorized = true;
          return null;
        }),
        fetchWorkersMeta(controller.signal, refresh).catch((err: any) => {
          if (err?.status === 401) unauthorized = true;
          return null;
        })
      ]);
      if (controller.signal.aborted || seq !== loadSeqRef.current) return;
      if (unauthorized) {
        handleLogout();
        return;
      }
      if (vData) setVitals(vData);
      if (wMeta?.workers) {
        setWorkers(wMeta.workers);
        if (wMeta.nextId) setSuggestedNextId(wMeta.nextId);
        setSelectedWorker((prev) =>
          prev ? wMeta.workers.find((w) => w.id === prev.id) || prev : null
        );
        setWorkspaceWorker((prev) =>
          prev ? wMeta.workers.find((w) => w.id === prev.id) || prev : null
        );
        setPromptingWorker((prev) =>
          prev ? wMeta.workers.find((w) => w.id === prev.id) || prev : null
        );
      }
    } finally {
      if (seq === loadSeqRef.current) {
        setLoadingVitals(false);
        setLoadingWorkers(false);
      }
    }
  }, [handleLogout, resetSessionState]);

  const handleWorkerUpdated = useCallback((updated?: WorkerProfile) => {
    if (updated?.id && updated.authenticated) {
      selectActiveWorker(updated.id);
    }
    applyWorkerPatch(updated);
    void loadData(true);
  }, [applyWorkerPatch, loadData, selectActiveWorker]);

  const isWorkerRunning = (w: WorkerProfile) =>
    !!w.activeSession || (w.activeTasks || []).some((t) => t.name !== 'Daemon Server');
  const activeHeaderWorker =
    (promptingWorker?.authenticated ? promptingWorker : undefined) ||
    (workspaceWorker?.authenticated ? workspaceWorker : undefined) ||
    (selectedHeaderWorkerId
      ? workers.find((w) => w.id === selectedHeaderWorkerId && w.authenticated)
      : undefined) ||
    workers.find((w) => w.authenticated && isWorkerRunning(w)) ||
    workers.find((w) => w.id === 'agy01' && w.authenticated) ||
    workers.find((w) => w.authenticated && !!w.picture) ||
    workers.find((w) => w.authenticated);
  const activeWorkerAvatar = activeHeaderWorker?.picture;
  const activeWorkerEmail = activeHeaderWorker?.email;
  const activeWorkerId = activeHeaderWorker?.id;

  useEffect(() => {
    if (authState !== 'open') return;
    let cancelled = false;
    fetchModels(false, activeWorkerId)
      .then((list) => {
        if (cancelled || list.length === 0) return;
        setModels(list);
        setGlobalModel((prev) => (list.some((m) => m.id === prev) ? prev : list[0].id));
      })
      .catch(() => {});
    fetchAgents(activeWorkerId)
      .then((list) => {
        if (!cancelled && list.length > 0) setAgents(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authState, activeWorkerId]);

  const navigateTo = (path: string) => {
    updateSlugUrl(path);
    syncFromUrl(workers);
  };

  const syncFromUrl = (currentWorkers: WorkerProfile[] = workers) => {
    if (typeof window === 'undefined') return;
    const path = window.location.pathname;
    const parts = path.split('/').filter(Boolean);

    if (parts.length === 0 || parts[0] === 'overview') {
      setCurrentRoute('tab');
      setActiveTab('overview');
      setWorkspaceWorker(null);
      setPromptingWorker(null);
      setIsTabBarVisible(true);
      return;
    }

    if (parts[0] === 'skills') {
      setWorkspaceWorker(null);
      setPromptingWorker(null);
      setIsTabBarVisible(true);
      if (parts[1]) {
        try {
          setActiveSkillName(decodeURIComponent(parts.slice(1).join('/')));
        } catch {
          setActiveSkillName(parts.slice(1).join('/'));
        }
        setCurrentRoute('skill_editor');
      } else {
        setActiveSkillName(undefined);
        setCurrentRoute('skills');
      }
      return;
    }

    if (parts[0] === 'rules') {
      setWorkspaceWorker(null);
      setPromptingWorker(null);
      setIsTabBarVisible(true);
      if (parts[1]) {
        setActiveRuleScope(decodeURIComponent(parts[1]));
        setCurrentRoute('rules_editor');
      } else {
        setActiveRuleScope(undefined);
        setCurrentRoute('rules');
      }
      return;
    }

    if (parts[0] === 'workers') {
      setCurrentRoute('tab');
      setActiveTab('workers');
      setWorkspaceWorker(null);
      setPromptingWorker(null);
      setIsTabBarVisible(true);
      return;
    }

    if (parts[0] === 'worker' && parts[1]) {
      const targetId = parts[1].toLowerCase();
      selectActiveWorker(targetId);
      const w = currentWorkers.find((item) => item.id.toLowerCase() === targetId) || {
        id: targetId,
        name: targetId.toUpperCase(),
        role: 'Worker',
        authenticated: true,
        daemonActive: false,
        rssMemoryMb: 0,
        cpuPercent: 0,
        turnCount: 0
      };
      setCurrentRoute('tab');
      setActiveTab('workers');
      setWorkspaceWorker(w);
      setPromptingWorker(null);
      setIsTabBarVisible(true);
      return;
    }

    if (parts[0] === 'chat' && parts[1]) {
      const targetId = parts[1].toLowerCase();
      selectActiveWorker(targetId);
      const w = currentWorkers.find((item) => item.id.toLowerCase() === targetId) || {
        id: targetId,
        name: targetId.toUpperCase(),
        role: 'Worker',
        authenticated: true,
        daemonActive: false,
        rssMemoryMb: 0,
        cpuPercent: 0,
        turnCount: 0
      };
      const folderSlug = parts[2] || undefined;
      const convId = parts[3] || undefined;

      setCurrentRoute('tab');
      setPromptingWorker(w);
      setWorkspaceWorker(w);
      if (folderSlug) {
        setActiveFolder({
          name: folderSlug,
          path: `/opt/data/home/${folderSlug}`,
          uri: `file:///opt/data/home/${folderSlug}`,
          conversations: []
        });
      } else {
        setActiveFolder(null);
      }
      if (convId) {
        setActiveConversation({
          id: convId,
          title: convId,
          preview: '',
          stepCount: 0,
          lastModified: ''
        });
      } else {
        setActiveConversation(null);
      }
      setIsTabBarVisible(false);
      return;
    }

    if (parts[0] === 'discuss') {
      setCurrentRoute('tab');
      setActiveTab('overview');
      setWorkspaceWorker(null);
      setPromptingWorker(null);
      setIsTabBarVisible(true);
      updateSlugUrl('/overview');
      return;
    }

    if (parts[0] === 'logs' || parts[0] === 'transcripts' || parts[0] === 'console') {
      setCurrentRoute('tab');
      setActiveTab('logs');
      setWorkspaceWorker(null);
      setPromptingWorker(null);
      setIsTabBarVisible(true);
      return;
    }

    if (parts[0] === 'settings') {
      setCurrentRoute('tab');
      setActiveTab('settings');
      setWorkspaceWorker(null);
      setPromptingWorker(null);
      setIsTabBarVisible(true);
      return;
    }
  };

  const hasActiveTasks = workers.some(
    (w) => !!w.activeSession || (w.activeTasks || []).some((t) => t.name !== 'Daemon Server')
  );
  const pollIntervalMs =
    isAccountSheetOpen || isMinimalModalOpen || isUsageSheetOpen || hasActiveTasks
      ? 1000
      : 2000;

  useEffect(() => {
    if (authState !== 'open') return;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const unsub = subscribeWorkersStream((msg) => {
      if (msg.type === 'auth_locked') {
        handleLogout();
        return;
      }
      if (msg.type === 'workers_changed') {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          void loadData(true);
        }, 120);
      }
    });
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsub();
    };
  }, [authState, handleLogout, loadData]);

  useEffect(() => {
    return subscribeRealtimeSync((msg) => {
      if (msg.type === 'auth_locked') {
        resetSessionState();
        return;
      }
      if (msg.type === 'auth_unlocked') {
        setAuthState('open');
        void loadData(true);
        return;
      }
      if (msg.type === 'workers_changed' && authState === 'open') {
        if (msg.worker) applyWorkerPatch(msg.worker);
        void loadData(true);
      }
    });
  }, [authState, applyWorkerPatch, loadData, resetSessionState]);

  useEffect(() => {
    if (authState !== 'open') return;
    void loadData(false);
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        void loadData(true);
      }
    }, pollIntervalMs);

    const handleWakeup = () => {
      if (typeof document === 'undefined' || !document.hidden) {
        void loadData(true);
      }
    };
    document.addEventListener('visibilitychange', handleWakeup);
    window.addEventListener('focus', handleWakeup);
    window.addEventListener('pageshow', handleWakeup);
    window.addEventListener('online', handleWakeup);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleWakeup);
      window.removeEventListener('focus', handleWakeup);
      window.removeEventListener('pageshow', handleWakeup);
      window.removeEventListener('online', handleWakeup);
    };
  }, [authState, pollIntervalMs, loadData]);

  useEffect(() => {
    syncFromUrl(workers);
    const handlePopState = () => {
      syncFromUrl(workers);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [workers.length]);

  const handleSelectWorker = (worker: WorkerProfile) => {
    selectActiveWorker(worker.id);
    setWorkspaceWorker(worker);
    updateSlugUrl(`/worker/${worker.id}`);
  };

  const handleOpenWorkerWorkspace = (worker: WorkerProfile, section: WorkerSection = 'chat') => {
    selectActiveWorker(worker.id);
    setIsMinimalModalOpen(false);
    setSelectedWorker(null);
    setPromptingWorker(null);
    setActiveConversation(null);
    setActiveFolder(null);
    setWorkspaceSection(section);
    setWorkspaceWorker(worker);
    updateSlugUrl(`/worker/${worker.id}`);
  };

  const handleLaunchPrompt = (
    worker: WorkerProfile,
    initialText?: string,
    conversationId?: string,
    workspaceUri?: string,
    folderName?: string,
    conversationTitle?: string
  ) => {
    selectActiveWorker(worker.id);
    setIsMinimalModalOpen(false);
    setSelectedWorker(null);
    setInitialPromptForPage(initialText);
    setPromptingWorker(worker);
    setWorkspaceWorker(worker);
    setActiveConversation(
      conversationId
        ? {
            id: conversationId,
            title: conversationTitle || 'Percakapan',
            preview: '',
            stepCount: 0,
            lastModified: '',
            workspaceUri
          }
        : null
    );
    setActiveFolder(
      folderName
        ? {
            name: folderName,
            path: workspaceUri ? workspaceUri.replace('file://', '') : '',
            uri: workspaceUri || '',
            conversations: []
          }
        : null
    );
    setIsTabBarVisible(false);
    const fSlug = folderName ? toSlug(folderName) : '';
    const cSlug = conversationId ? `/${conversationId}` : '';
    const targetUrl = fSlug ? `/chat/${worker.id}/${fSlug}${cSlug}` : `/chat/${worker.id}${cSlug}`;
    updateSlugUrl(targetUrl);
  };

  const handleActivateWorker = async (worker: WorkerProfile) => {
    try {
      await activateWorker(worker.id);
      loadData();
    } catch {}
  };

  const getHeaderTitle = () => {
    if (promptingWorker) {
      return getWorkerDisplayName(promptingWorker);
    }
    if (workspaceWorker) {
      return getWorkerDisplayName(workspaceWorker);
    }
    if (currentRoute === 'skills') {
      return 'Skill';
    }
    if (currentRoute === 'skill_editor') {
      return 'Skill';
    }
    if (currentRoute === 'rules') {
      return 'Rules';
    }
    if (currentRoute === 'rules_editor') {
      return 'Rules';
    }
    switch (activeTab) {
      case 'overview':
        return 'Overview';
      case 'workers':
        return 'Workers';
      case 'logs':
      case 'transcripts':
      case 'console':
        return 'Logs';
      case 'settings':
        return 'Settings';
      default:
        return 'AgyRemote';
    }
  };

  const canGoBack =
    !!promptingWorker ||
    !!workspaceWorker ||
    currentRoute !== 'tab' ||
    activeTab !== 'overview';

  const handleHeaderBack = () => {
    if (promptingWorker) {
      const prevWorker = promptingWorker;
      setPromptingWorker(null);
      setInitialPromptForPage(undefined);
      setActiveConversation(null);
      setActiveFolder(null);
      setIsTabBarVisible(true);
      navigateTo(`/worker/${prevWorker.id}`);
    } else if (workspaceWorker) {
      setWorkspaceWorker(null);
      navigateTo('/workers');
    } else if (currentRoute === 'skill_editor') {
      navigateTo('/skills');
    } else if (currentRoute === 'skills') {
      navigateTo('/overview');
    } else if (currentRoute === 'rules_editor') {
      navigateTo('/rules');
    } else if (currentRoute === 'rules') {
      navigateTo('/overview');
    } else if (activeTab !== 'overview') {
      setActiveTab('overview');
      navigateTo('/overview');
    }
  };

  const isFullScreenChat = !!promptingWorker;
  const showBottomNav = !isFullScreenChat && isTabBarVisible;

  if (authState === 'checking') {
    return (
      <div className="min-h-screen bg-[#0c0d0e] text-[#f4f4f5] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 text-emerald-400 animate-spin" />
        <p className="text-xs text-zinc-500 font-mono">Memeriksa sesi</p>
      </div>
    );
  }

  if (authState === 'locked') {
    return <LoginGate onAuthenticated={() => setAuthState('open')} />;
  }

  return (
    <div
      className={`bg-[#0c0d0e] text-[#f4f4f5] flex flex-col items-center selection:bg-blue-600/30 ${
        isFullScreenChat
          ? 'fixed inset-0 h-[100dvh] max-h-[100dvh] overflow-hidden overscroll-none'
          : 'min-h-screen overflow-x-hidden'
      }`}
    >
      <div
        className={`w-full ${
          isFullScreenChat
            ? 'max-w-none h-full max-h-[100dvh] overflow-hidden'
            : 'max-w-md md:max-w-3xl lg:max-w-5xl xl:max-w-6xl min-w-[320px] mx-auto min-h-screen pb-20 overflow-x-hidden'
        } flex flex-col relative`}
      >
        {!promptingWorker && (
          <AppHeader
            title={getHeaderTitle()}
            canGoBack={canGoBack}
            onBack={handleHeaderBack}
            onOpenModelSelector={() => setIsModelSheetOpen(true)}
            onOpenUsage={() => setIsUsageSheetOpen(true)}
            onOpenAccount={() => openAccountSheet()}
            onOpenSkills={() => navigateTo('/skills')}
            onOpenRules={() => navigateTo('/rules')}
            onOpenSettings={() => {
              setPromptingWorker(null);
              setWorkspaceWorker(null);
              setIsTabBarVisible(true);
              setActiveTab('settings');
              navigateTo('/settings');
            }}
            onToggleTabBar={() => setIsTabBarVisible((prev) => !prev)}
            isTabBarVisible={showBottomNav}
            onRefresh={() => void loadData(false, true)}
            isLoading={loadingVitals || loadingWorkers}
            onLogout={handleLogout}
            userPicture={activeWorkerAvatar}
            userEmail={activeWorkerEmail}
            userId={activeWorkerId}
          />
        )}

        <main
          className={`w-full ${
            isFullScreenChat
              ? 'flex-1 flex flex-col min-h-0 overflow-hidden px-0 pt-0 pb-0'
              : 'px-2.5 sm:px-4 pt-2.5 flex-1 transition-opacity duration-150 motion-reduce:transition-none'
          }`}
        >
          {promptingWorker ? (
            <PromptPage
              worker={promptingWorker}
              models={models}
              agents={agents}
              onBack={handleHeaderBack}
              onActivate={handleActivateWorker}
              onOpenAccount={(wid) => openAccountSheet(wid)}
              onOpenUsage={() => setIsUsageSheetOpen(true)}
              onOpenSettings={() => {
                setPromptingWorker(null);
                setWorkspaceWorker(null);
                setIsTabBarVisible(true);
                setActiveTab('settings');
                navigateTo('/settings');
              }}
              initialPrompt={initialPromptForPage}
              initialConversationId={activeConversation?.id}
              initialWorkspaceUri={activeConversation?.workspaceUri || activeFolder?.uri}
              folderName={activeFolder?.name}
              conversationTitle={activeConversation?.title}
            />
          ) : workspaceWorker ? (
            <WorkerWorkspacePage
              worker={workers.find((w) => w.id === workspaceWorker.id) || workspaceWorker}
              workers={workers}
              models={models}
              suggestedNextId={suggestedNextId}
              initialSection={workspaceSection}
              onSelectWorker={(w) => {
                selectActiveWorker(w.id);
                setWorkspaceSection('chat');
                setWorkspaceWorker(w);
                updateSlugUrl(`/worker/${w.id}`);
              }}
              onBack={handleHeaderBack}
              onSelectConversation={(conv, folder) => {
                handleLaunchPrompt(
                  workspaceWorker,
                  undefined,
                  conv.id,
                  conv.workspaceUri || folder?.uri,
                  folder?.name,
                  conv.title
                );
              }}
              onNewChat={(folder) => {
                handleLaunchPrompt(
                  workspaceWorker,
                  undefined,
                  undefined,
                  folder?.uri,
                  folder?.name,
                  undefined
                );
              }}
              onOpenUsage={() => setIsUsageSheetOpen(true)}
              onRefreshWorkers={() => void loadData(true)}
              onWorkerUpdated={handleWorkerUpdated}
            />
          ) : currentRoute === 'skills' ? (
            <SkillPage
              onBack={() => navigateTo('/overview')}
              onNavigate={(path) => navigateTo(path)}
            />
          ) : currentRoute === 'skill_editor' ? (
            <SkillEditorPage
              skillName={activeSkillName}
              onBack={() => navigateTo('/skills')}
              onSaved={() => navigateTo('/skills')}
            />
          ) : currentRoute === 'rules' ? (
            <RulesPage
              onBack={() => navigateTo('/overview')}
              onNavigate={(path) => navigateTo(path)}
            />
          ) : currentRoute === 'rules_editor' ? (
            <RulesEditorPage
              scope={activeRuleScope}
              onBack={() => navigateTo('/rules')}
              onSaved={() => navigateTo('/rules')}
            />
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewTab
                  vitals={vitals}
                  workers={workers}
                  loadingVitals={loadingVitals}
                  loadingWorkers={loadingWorkers}
                  onRefresh={() => void loadData(false, true)}
                  onSelectWorker={handleOpenWorkerWorkspace}
                  onLaunchPrompt={handleOpenWorkerWorkspace}
                  onOpenDetail={(w) => {
                    selectActiveWorker(w.id);
                    setSelectedWorker(w);
                    setIsMinimalModalOpen(true);
                  }}
                  onNavigateToWorkers={() => {
                    setActiveTab('workers');
                    navigateTo('/workers');
                  }}
                  onOpenSkills={() => navigateTo('/skills')}
                  onOpenRules={() => navigateTo('/rules')}
                />
              )}

              {activeTab === 'workers' && (
                <WorkersTab
                  workers={workers}
                  models={models}
                  suggestedNextId={suggestedNextId}
                  loading={loadingWorkers}
                  onRefresh={() => void loadData(false, true)}
                  onWorkerUpdated={handleWorkerUpdated}
                  onSelectWorker={handleOpenWorkerWorkspace}
                  onLaunchPrompt={handleOpenWorkerWorkspace}
                  onOpenUsage={() => setIsUsageSheetOpen(true)}
                  onOpenAccount={(wid) => {
                    if (wid) selectActiveWorker(wid);
                    openAccountSheet(wid);
                  }}
                />
              )}

              {(activeTab === 'logs' || activeTab === 'transcripts' || activeTab === 'console') && (
                <LogsTab
                  workers={workers}
                  onOpenConversation={handleLaunchPrompt}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsTab
                  workers={workers}
                  onRefreshWorkers={() => void loadData(true)}
                  onOpenSkills={() => navigateTo('/skills')}
                  onOpenRules={() => navigateTo('/rules')}
                  onLogout={handleLogout}
                />
              )}
            </>
          )}
        </main>

        {showBottomNav && (
          <TabBar
            activeTab={activeTab}
            onTabChange={(tab) => {
              setPromptingWorker(null);
              setWorkspaceWorker(null);
              setIsTabBarVisible(true);
              setActiveTab(tab);
              navigateTo(`/${tab}`);
            }}
          />
        )}

        <MinimalWorkerModal
          worker={
            selectedWorker
              ? workers.find((w) => w.id === selectedWorker.id) || selectedWorker
              : null
          }
          isOpen={isMinimalModalOpen}
          onClose={() => {
            setIsMinimalModalOpen(false);
            setSelectedWorker(null);
          }}
          onLaunchPrompt={handleOpenWorkerWorkspace}
          onOpenAccount={(wid) => openAccountSheet(wid)}
          onRefreshWorkers={handleWorkerUpdated}
        />

        <ModelSelectorSheet
          isOpen={isModelSheetOpen}
          onClose={() => setIsModelSheetOpen(false)}
          selectedModel={globalModel}
          onSelectModel={(model) => setGlobalModel(model)}
          onOpenUsage={() => setIsUsageSheetOpen(true)}
          models={models}
        />

        <UsageSheet
          isOpen={isUsageSheetOpen}
          onClose={() => setIsUsageSheetOpen(false)}
          vitals={vitals}
          workers={workers}
          initialWorkerId={promptingWorker?.id || workspaceWorker?.id || activeWorkerId}
          onRefresh={() => void loadData(true)}
        />

        <AccountSheet
          isOpen={isAccountSheetOpen}
          onClose={() => {
            setIsAccountSheetOpen(false);
            setAccountTargetWorkerId(null);
          }}
          workers={workers}
          initialWorkerId={accountTargetWorkerId}
          selectedHeaderWorkerId={activeWorkerId}
          onSelectActiveWorker={selectActiveWorker}
          onWorkerUpdated={handleWorkerUpdated}
        />
      </div>
    </div>
  );
};

export default App;
