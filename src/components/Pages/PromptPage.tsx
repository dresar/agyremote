import React, { useState, useEffect, useRef } from 'react';
import type { WorkerProfile, WorkspaceFolder, ConversationItem, ModelOption, AgentOption, TokenUsageStats } from '../../types/telemetry.ts';
import { streamWorkerPrompt, streamConversationTranscript } from '../../services/sse.ts';
import {
  fetchWorkerChanges,
  enhancePromptApi,
  fetchConversationMessages,
  fetchWorkerConversations,
  fetchModels,
  fetchAgents,
  fetchWorkerConfig,
  updateWorkerConfig,
  fetchVitals,
  fetchWorkers,
  fetchProcesses,
  fetchWorkerUsage,
  type FileChangeItem
} from '../../services/api.ts';
import { ModelUsagePopover, AVAILABLE_MODELS } from './ModelUsagePopover.tsx';
import { AddContextSheet } from '../Sheets/AddContextSheet.tsx';
import { SlashCommandsMenu } from './SlashCommandsMenu.tsx';
import { IdeLeftSidebar } from './IdeLeftSidebar.tsx';
import { CodeViewerPanel } from './CodeViewerPanel.tsx';
import { GoogleAvatar } from '../Common/GoogleAvatar.tsx';
import { getWorkerDisplayName } from '../Cards/WorkerCard.tsx';
import { AGYAgentVisual, type AGYAgentState } from '../Common/AGYAgentVisual.tsx';
import { ThemeToggleButton } from '../Common/ThemeToggle.tsx';
import { ActivityTimeline } from './ActivityTimeline.tsx';
import { fetchConversationTranscript, type ExecutionStep, type FileChangeDetail } from '../../services/transcript.ts';
import { MarkdownMessageView } from './MarkdownMessageView.tsx';
import { TurnFileChanges } from './TurnFileChanges.tsx';
import {
  enhancePromptWithRotation,
  loadProjectMetadata,
  type ProjectFolderMetadata
} from '../../services/promptEnhancer.ts';
import { ProjectMetadataModal } from './ProjectMetadataModal.tsx';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Square,
  Bot,
  Terminal,
  Loader2,
  Plus,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Copy,
  Check,
  Code2,
  Wand2,
  Folder,
  PanelLeftOpen,
  PanelRightOpen,
  MoreVertical,
  FileText,
  Brain,
  Search,
  CheckCircle2,
  AlertCircle,
  Mic,
  SlidersHorizontal,
  Slash,
  Zap,
  Save
} from 'lucide-react';

interface PromptPageProps {
  worker: WorkerProfile;
  models?: ModelOption[];
  agents?: AgentOption[];
  onBack: () => void;
  onActivate?: (worker: WorkerProfile) => void;
  onOpenAccount?: (workerId: string) => void;
  onOpenUsage?: () => void;
  onOpenSettings?: () => void;
  initialPrompt?: string;
  initialConversationId?: string;
  initialWorkspaceUri?: string;
  folderName?: string;
  conversationTitle?: string;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'agent';
  content: string;
  timestamp: string;
  duration?: string;
  steps?: ExecutionStep[];
  thinking?: string;
  tokensLabel?: string;
  fileChanges?: FileChangeDetail[];
  totalAdditions?: number;
  totalDeletions?: number;
}

function formatCompactTokens(u?: TokenUsageStats): string | undefined {
  if (!u) return undefined;
  const tot = u.total_tokens || ((u.input_tokens || 0) + (u.output_tokens || 0) + (u.thinking_tokens || 0));
  if (!tot || tot <= 0) return undefined;
  return tot >= 1000 ? `${(tot / 1000).toFixed(1)}k tok` : `${tot} tok`;
}

export const PromptPage: React.FC<PromptPageProps> = ({
  worker,
  models: propModels,
  agents: propAgents,
  onBack,
  onActivate,
  onOpenAccount,
  onOpenUsage,
  onOpenSettings,
  initialPrompt,
  initialConversationId,
  initialWorkspaceUri,
  folderName: initialFolderName,
  conversationTitle: initialTitle
}) => {
  const [promptText, setPromptText] = useState(initialPrompt || '');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | undefined>(initialConversationId);
  const [activeTitle, setActiveTitle] = useState<string | undefined>(initialTitle);
  const [activeFolder, setActiveFolder] = useState<string | undefined>(initialFolderName);
  const [activeWorkspaceUri, setActiveWorkspaceUri] = useState<string | undefined>(initialWorkspaceUri);

  const [isLoadingMessages, setIsLoadingMessages] = useState<boolean>(!!initialConversationId);
  const [isStreaming, setIsStreaming] = useState(false);
  const [currentSteps, setCurrentSteps] = useState<(ExecutionStep & { stepIndex?: number })[]>([]);
  const [streamingDelta, setStreamingDelta] = useState('');
  const [streamingThinking, setStreamingThinking] = useState('');
  const [liveUsage, setLiveUsage] = useState<TokenUsageStats | undefined>(undefined);
  const [sidebarRefreshKey, setSidebarRefreshKey] = useState(0);
  const [tailConnected, setTailConnected] = useState(false);
  const [tailWorkerActive, setTailWorkerActive] = useState(false);
  const [enhanceNotice, setEnhanceNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [fileChanges, setFileChanges] = useState<FileChangeItem[]>([]);
  const [showSteps, setShowSteps] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [isLeftSidebarOpen, setIsLeftSidebarOpen] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 1024);
  const [isRightSidebarOpen, setIsRightSidebarOpen] = useState(false);
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  const [selectedModel, setSelectedModel] = useState<string>('gemini-4-hydrogen-high');
  const [liveModels, setLiveModels] = useState<ModelOption[]>(propModels && propModels.length > 0 ? propModels : AVAILABLE_MODELS);
  const [liveAgents, setLiveAgents] = useState<AgentOption[]>(propAgents || []);
  const [execMode, setExecMode] = useState<'auto' | 'accept-edits' | 'plan'>('auto');
  const [execEffort, setExecEffort] = useState<'low' | 'medium' | 'high' | 'xhigh' | 'max'>('high');
  const [execAgent, setExecAgent] = useState<string>('');
  const [execSandbox, setExecSandbox] = useState(false);
  const [execDisableSlash, setExecDisableSlash] = useState(false);
  const [execRemoteAgent, setExecRemoteAgent] = useState(false);
  const [execRemoteControl, setExecRemoteControl] = useState(false);
  const [execAutoExecute, setExecAutoExecute] = useState(true);
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);
  const [isModelSheetOpen, setIsModelSheetOpen] = useState(false);
  const [isAddContextOpen, setIsAddContextOpen] = useState(false);
  const [showSlashMenu, setShowSlashMenu] = useState(false);
  const [paletteSearchOpen, setPaletteSearchOpen] = useState(false);
  const [savingDefault, setSavingDefault] = useState(false);
  const [defaultSaved, setDefaultSaved] = useState(false);
  const [isEnhancing, setIsEnhancing] = useState(false);

  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const [isMetadataModalOpen, setIsMetadataModalOpen] = useState(false);
  const [projectMetadata, setProjectMetadata] = useState<ProjectFolderMetadata>(() => {
    return loadProjectMetadata(initialWorkspaceUri || '/opt/data/home/agyremote');
  });

  const [isListening, setIsListening] = useState(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const recognitionRef = useRef<any>(null);
  const speechBaseRef = useRef<string>('');

  const abortRef = useRef<(() => void) | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef<boolean>(true);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const optionsRef = useRef<HTMLDivElement>(null);
  const startTimeRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const liveDeltaRef = useRef<string>('');
  const liveThinkingRef = useRef<string>('');
  const liveUsageRef = useRef<TokenUsageStats | undefined>(undefined);
  const currentStepsRef = useRef<(ExecutionStep & { stepIndex?: number })[]>([]);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1024) {
        setIsLeftSidebarOpen(false);
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const loadChanges = () => {
    fetchWorkerChanges(worker.id)
      .then((data) => {
        if (data && data.changes) {
          setFileChanges(data.changes);
          if (!selectedFilePath && data.changes.length > 0) {
            setSelectedFilePath(data.changes[0].path);
          }
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    let cancelled = false;
    if (propModels && propModels.length > 0) {
      setLiveModels(propModels);
    }
    fetchModels(false, worker.id)
      .then((list) => {
        if (cancelled || list.length === 0) return;
        setLiveModels(list);
        setSelectedModel((prev) => (list.some((m) => m.id === prev) ? prev : list[0].id));
      })
      .catch(() => {});
    if (propAgents && propAgents.length > 0) {
      setLiveAgents(propAgents);
    }
    fetchAgents(worker.id)
      .then((list) => {
        if (!cancelled && list.length > 0) setLiveAgents(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [worker.id, propModels, propAgents]);

  useEffect(() => {
    loadChanges();
    let cancelled = false;
    fetchWorkerConfig(worker.id)
      .then((cfg) => {
        if (cancelled) return;
        const us = cfg.userSettings || {};
        if (typeof us.defaultModel === 'string' && us.defaultModel) {
          setSelectedModel(us.defaultModel);
        }
        const m = String(us.mode || 'auto');
        if (m === 'auto' || m === 'accept-edits' || m === 'plan') {
          setExecMode(m);
        }
        const ef = String(us.effort || 'high');
        if (ef === 'low' || ef === 'medium' || ef === 'high' || ef === 'xhigh' || ef === 'max') {
          setExecEffort(ef);
        }
        if (typeof cfg.autoExecute === 'boolean') {
          setExecAutoExecute(cfg.autoExecute);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [worker.id]);

  useEffect(() => {
    if (initialPrompt && messages.length === 0) {
      setPromptText(initialPrompt);
    }
  }, [initialPrompt]);

  const loadConversation = (cid: string) => {
    setConversationId(cid);
    setIsLoadingMessages(true);
    Promise.all([
      fetchConversationMessages(worker.id, cid).catch(() => ({ conversationId: cid, messages: [] })),
      fetchConversationTranscript(worker.id, cid).catch(() => [])
    ])
      .then(([msgRes, turns]) => {
        const rawMsgs = msgRes?.messages || [];
        if (rawMsgs.length > 0) {
          let agentTurnIdx = 0;
          const enriched: ChatMessage[] = rawMsgs.map((m) => {
            if (m.sender === 'agent') {
              const matchedTurn = turns[agentTurnIdx];
              agentTurnIdx++;
              const stepsFromMsg: ExecutionStep[] = Array.isArray(m.toolCalls)
                ? m.toolCalls.map((tc) => ({
                    name: tc.name,
                    state: 'DONE',
                    command: tc.args?.CommandLine ? String(tc.args.CommandLine) : undefined,
                    path: tc.args?.Path || tc.args?.path ? String(tc.args.Path || tc.args.path) : undefined,
                    summary: tc.name
                  }))
                : [];
              return {
                ...m,
                duration: matchedTurn?.duration || '1s',
                thinking: m.thinking || matchedTurn?.thinking,
                tokensLabel: formatCompactTokens(m.usage),
                steps: matchedTurn?.steps && matchedTurn.steps.length > 0 ? matchedTurn.steps : stepsFromMsg,
                fileChanges: matchedTurn?.fileChanges,
                totalAdditions: matchedTurn?.totalAdditions,
                totalDeletions: matchedTurn?.totalDeletions
              };
            }
            return m;
          });
          setMessages(enriched);
        } else if (turns.length > 0) {
          const synthesized: ChatMessage[] = [];
          turns.forEach((t, i) => {
            if (t.userPrompt) {
              synthesized.push({
                id: `u_${i}`,
                sender: 'user',
                content: t.userPrompt,
                timestamp: t.timestamp || ''
              });
            }
            if (t.agentResponse || t.steps.length > 0) {
              synthesized.push({
                id: `a_${i}`,
                sender: 'agent',
                content: t.agentResponse,
                timestamp: t.timestamp || '',
                duration: t.duration || '1s',
                thinking: t.thinking,
                steps: t.steps,
                fileChanges: t.fileChanges,
                totalAdditions: t.totalAdditions,
                totalDeletions: t.totalDeletions
              });
            }
          });
          setMessages(synthesized);
        }
      })
      .finally(() => {
        setIsLoadingMessages(false);
      });
  };

  useEffect(() => {
    if (initialConversationId) {
      loadConversation(initialConversationId);
    } else if (initialFolderName) {
      fetchWorkerConversations(worker.id)
        .then((ws) => {
          if (ws && Array.isArray(ws.folders)) {
            const fTarget = initialFolderName.toLowerCase().replace(/[^a-z0-9]/g, '');
            const matched = ws.folders.find((f) => {
              const fName = f.name.toLowerCase().replace(/[^a-z0-9]/g, '');
              return fName === fTarget;
            });
            if (matched && matched.conversations && matched.conversations.length > 0) {
              const validConvs = matched.conversations.filter(
                (c) => ((c.title && c.title !== 'Percakapan Tanpa Judul') || c.preview) && (c.stepCount === undefined || c.stepCount > 0)
              );
              const latest = validConvs.length > 0 ? validConvs[0] : matched.conversations[0];
              if (latest) {
                setActiveTitle(latest.title);
                loadConversation(latest.id);
              }
            }
          }
        })
        .catch(() => {});
    }
  }, [worker.id, initialConversationId, initialFolderName]);

  useEffect(() => {
    if (isStreaming) {
      timerRef.current = window.setInterval(() => {
        const sec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        setElapsedSeconds(sec);
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isStreaming]);

  useEffect(() => {
    if (!conversationId || isStreaming) {
      setTailConnected(false);
      setTailWorkerActive(false);
      return;
    }
    const stopTail = streamConversationTranscript(
      worker.id,
      conversationId,
      (item) => {
        if (!item || !item.type) return;
        const tsStr = item.created_at
          ? new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        if (item.type === 'USER_INPUT' && item.content) {
          let content = String(item.content);
          const match = content.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/);
          if (match && match[1]) content = match[1].trim();
          const id = `u_live_${item.step_index ?? Date.now()}`;
          setMessages((prev) => {
            if (prev.some((m) => m.id === id)) return prev;
            return [...prev, { id, sender: 'user', content, timestamp: tsStr }];
          });
        } else if (item.type === 'PLANNER_RESPONSE') {
          const id = `a_live_${item.step_index ?? Date.now()}`;
          const tCalls = Array.isArray(item.tool_calls) ? item.tool_calls : [];
          const steps: ExecutionStep[] = tCalls.map((tc: any) => ({
            name: tc.name || 'tool',
            state: 'DONE',
            command: tc.args?.CommandLine ? String(tc.args.CommandLine) : undefined,
            path: tc.args?.Path || tc.args?.path ? String(tc.args.Path || tc.args.path) : undefined,
            summary: tc.name || 'tool'
          }));
          const usageObj: TokenUsageStats | undefined =
            item.input_tokens || item.output_tokens
              ? {
                  input_tokens: item.input_tokens,
                  output_tokens: item.output_tokens,
                  thinking_tokens: item.thinking_tokens
                }
              : undefined;
          setMessages((prev) => {
            if (prev.some((m) => m.id === id)) return prev;
            return [
              ...prev,
              {
                id,
                sender: 'agent',
                content: item.content || '',
                thinking: item.thinking || undefined,
                tokensLabel: formatCompactTokens(usageObj),
                steps,
                timestamp: tsStr
              }
            ];
          });
          if (tCalls.length > 0) {
            loadChanges();
          }
          setSidebarRefreshKey((k) => k + 1);
        }
      },
      (connected, active) => {
        setTailConnected(connected);
        setTailWorkerActive(!!active);
      }
    );
    return () => {
      stopTail();
    };
  }, [worker.id, conversationId, isStreaming]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (el && isNearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, streamingDelta, streamingThinking, currentSteps]);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(144, Math.max(40, ta.scrollHeight))}px`;
  }, [promptText]);

  useEffect(() => {
    if (!showMoreMenu && !isOptionsOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (showMoreMenu && moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setShowMoreMenu(false);
      }
      if (isOptionsOpen && optionsRef.current && !optionsRef.current.contains(target)) {
        setIsOptionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [showMoreMenu, isOptionsOpen]);

  const handleChatScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distFromBottom < 120;
    isNearBottomRef.current = nearBottom;
    setShowScrollBtn(!nearBottom);
  };

  const scrollToBottom = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    isNearBottomRef.current = true;
    setShowScrollBtn(false);
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  };

  const handlePromptInputChange = (val: string) => {
    setPromptText(val);
    const lastWord = val.split(/\s+/).pop() || '';
    if (lastWord.startsWith('/') && lastWord.length <= 64) {
      setPaletteSearchOpen(false);
      setShowSlashMenu(true);
    } else {
      setShowSlashMenu(false);
    }
  };

  const handleSelectSlashCommand = (cmd: string) => {
    if (cmd.trim() === '/plan') {
      setExecMode('plan');
    }
    setPromptText((prev) => {
      const words = prev.trimEnd().split(/\s+/);
      if (words.length > 0 && words[words.length - 1].startsWith('/')) {
        words.pop();
        return words.length > 0 ? `${words.join(' ')} ${cmd}` : cmd;
      }
      return prev ? `${prev} ${cmd}` : cmd;
    });
    setShowSlashMenu(false);
    setPaletteSearchOpen(false);
  };

  const handleSaveWorkerDefault = async () => {
    if (savingDefault) return;
    setSavingDefault(true);
    try {
      await updateWorkerConfig(worker.id, {
        defaultModel: selectedModel,
        mode: execMode,
        effort: execEffort,
        autoExecute: execAutoExecute
      });
      setDefaultSaved(true);
      setTimeout(() => setDefaultSaved(false), 2000);
    } catch {
    } finally {
      setSavingDefault(false);
    }
  };

  const handleEnhancePrompt = async () => {
    const text = promptText.trim();
    if (!text || isEnhancing) return;
    setIsEnhancing(true);
    setEnhanceNotice(null);
    try {
      const folderLabel = activeWorkspaceUri || activeFolder || '/opt/data/home/agyremote';
      const projectCtx = `Worker: ${worker.id}. Workspace aktif: ${folderLabel}. Aturan: NOKOMEN (tanpa komentar di kode), hemat-token-wajib, simpel-text UI, responsif mobile-first.`;
      const res = await enhancePromptWithRotation(text, projectCtx, worker.id);
      if (res && res.success && res.enhancedPrompt) {
        setPromptText(res.enhancedPrompt);
        setEnhanceNotice({ text: res.keyUsed || res.providerUsed });
        setTimeout(() => setEnhanceNotice(null), 3500);
      } else {
        const backendRes = await enhancePromptApi(text, worker.id, 'auto', 'karouter', projectCtx);
        if (backendRes && backendRes.enhancedPrompt) {
          setPromptText(backendRes.enhancedPrompt);
          setEnhanceNotice({ text: backendRes.routedModel ? `KaRouter (${backendRes.routedModel})` : 'KaRouter' });
          setTimeout(() => setEnhanceNotice(null), 3500);
        } else {
          setEnhanceNotice({ text: res?.error || 'KaRouter offline', error: true });
          setTimeout(() => setEnhanceNotice(null), 3500);
        }
      }
    } catch (err: any) {
      try {
        const fallbackRes = await enhancePromptApi(text, worker.id);
        if (fallbackRes && fallbackRes.enhancedPrompt) {
          setPromptText(fallbackRes.enhancedPrompt);
          setEnhanceNotice({ text: fallbackRes.routedModel ? `KaRouter (${fallbackRes.routedModel})` : 'KaRouter' });
          setTimeout(() => setEnhanceNotice(null), 3500);
        }
      } catch (e2: any) {
        setEnhanceNotice({ text: e2?.message || err?.message || 'Gagal enhance', error: true });
        setTimeout(() => setEnhanceNotice(null), 3500);
      }
    } finally {
      setIsEnhancing(false);
    }
  };

  const toggleVoiceInput = () => {
    if (isListening) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
      setIsListening(false);
      return;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert('Browser tidak mendukung Web Speech API');
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'id-ID';

      speechBaseRef.current = promptText ? promptText.trim() + ' ' : '';

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        let interim = '';
        let final = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            final += transcript;
          } else {
            interim += transcript;
          }
        }

        if (final) {
          speechBaseRef.current += final + ' ';
        }

        const liveText = (speechBaseRef.current + interim).trimStart();
        setPromptText(liveText);
      };

      recognition.onerror = () => {
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
    };
  }, []);

  const runLocalCommand = async (rawCmd: string): Promise<boolean> => {
    const cmd = rawCmd.trim().toLowerCase();
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (cmd === '/clear') {
      setPromptText('');
      handleNewConversation();
      return true;
    }
    if (cmd === '/refresh') {
      setPromptText('');
      loadChanges();
      setSidebarRefreshKey((k) => k + 1);
      setMessages((prev) => [
        ...prev,
        { id: `sys_${Date.now()}`, sender: 'agent', content: 'Sinkronisasi data kluster & perubahan selesai.', timestamp: nowTime }
      ]);
      return true;
    }
    if (cmd === '/status' || cmd === '/workers' || cmd === '/usage' || cmd === '/ps') {
      setPromptText('');
      const userMsg: ChatMessage = { id: `u_${Date.now()}`, sender: 'user', content: rawCmd, timestamp: nowTime };
      setMessages((prev) => [...prev, userMsg]);
      try {
        let out = '';
        if (cmd === '/status') {
          const [v, ws] = await Promise.all([fetchVitals(), fetchWorkers()]);
          const online = ws.filter((w) => w.authenticated).length;
          const active = ws.filter((w) => w.daemonActive).length;
          out = `**Cluster Status**\n- CPU Load: \`${v.cpu.load1.toFixed(2)}\` (${v.cpu.cores} cores)\n- RAM: \`${v.memory.percent.toFixed(1)}%\`\n- Disk: \`${v.disk.percent.toFixed(1)}%\`\n- Workers: **${online}/${ws.length}** auth, **${active}** daemon aktif`;
        } else if (cmd === '/workers') {
          const ws = await fetchWorkers();
          out = `**Workers (${ws.length})**\n` + ws.map((w) => `- \`${w.id}\` (${getWorkerDisplayName(w)}) — ${w.status}${w.daemonActive ? ' • daemon' : ''}`).join('\n');
        } else if (cmd === '/usage') {
          const u = await fetchWorkerUsage(worker.id, true);
          out = `**Usage ${worker.id.toUpperCase()} (${u.email})**\n- Gemini 5h: \`${u.gemini.fiveHourPercentLeft ?? '-'}%\` (reset ${u.gemini.fiveHourReset})\n- Gemini 7d: \`${u.gemini.weeklyPercentLeft ?? '-'}%\`\n- Claude/GPT 5h: \`${u.claudeGpt.fiveHourPercentLeft ?? '-'}%\``;
        } else if (cmd === '/ps') {
          const procs = await fetchProcesses();
          const top = procs.slice(0, 12);
          out = `**Active Processes (${procs.length})**\n` + top.map((p) => `- \`PID ${p.pid}\` (${p.cpu.toFixed(1)}% CPU, ${p.mem.toFixed(1)}% MEM) \`${p.command.slice(0, 80)}\``).join('\n');
        }
        setMessages((prev) => [...prev, { id: `sys_${Date.now()}`, sender: 'agent', content: out, timestamp: nowTime }]);
      } catch (err: any) {
        setMessages((prev) => [...prev, { id: `err_${Date.now()}`, sender: 'agent', content: `Kendala: ${err?.message || 'Gagal'}`, timestamp: nowTime }]);
      }
      return true;
    }
    return false;
  };

  const handleSend = () => {
    const text = promptText.trim();
    if (!text || isStreaming) return;

    const low = text.toLowerCase();
    if (low === '/clear' || low === '/refresh' || low === '/status' || low === '/workers' || low === '/usage' || low === '/ps') {
      void runLocalCommand(text);
      return;
    }

    startTimeRef.current = Date.now();
    setElapsedSeconds(1);

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      sender: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMsg]);
    isNearBottomRef.current = true;
    setShowScrollBtn(false);
    setPromptText('');
    setShowSlashMenu(false);
    setIsStreaming(true);
    setCurrentSteps([]);
    setStreamingDelta('');
    setStreamingThinking('');
    setLiveUsage(undefined);
    liveDeltaRef.current = '';
    liveThinkingRef.current = '';
    liveUsageRef.current = undefined;
    currentStepsRef.current = [];

    const cancel = streamWorkerPrompt(
      worker.id,
      text,
      {
        onStart: (info) => {
          if (info.conversation_id) {
            setConversationId(info.conversation_id);
            setSidebarRefreshKey((k) => k + 1);
            if (typeof window !== 'undefined' && window.location.pathname.startsWith('/chat/')) {
              const folderSeg = encodeURIComponent(activeFolder || 'workspace');
              window.history.replaceState({}, '', `/chat/${worker.id}/${folderSeg}/${info.conversation_id}`);
            }
          }
        },
        onDelta: (chunk) => {
          liveDeltaRef.current += chunk;
          setStreamingDelta(liveDeltaRef.current);
        },
        onThinking: (chunk) => {
          liveThinkingRef.current += chunk;
          setStreamingThinking(liveThinkingRef.current);
        },
        onUsage: (usage) => {
          liveUsageRef.current = usage;
          setLiveUsage(usage);
        },
        onTool: (tool) => {
          const stepObj: ExecutionStep & { stepIndex?: number } = {
            stepIndex: tool.step_index,
            name: tool.name,
            state: tool.state,
            path: tool.path,
            action: tool.action,
            detail: tool.detail,
            command: tool.name === 'run_command' ? (tool.detail || tool.name) : undefined,
            summary: tool.name === 'run_command'
              ? (tool.detail || 'Command')
              : (tool.path ? `${tool.name} ${tool.path.split('/').pop()}` : tool.name),
            output: tool.output
          };
          const copy = [...currentStepsRef.current];
          const existingIdx = copy.findIndex((s) =>
            tool.step_index !== undefined && s.stepIndex !== undefined
              ? s.stepIndex === tool.step_index
              : s.name === tool.name && s.path === tool.path && (!tool.detail || s.detail === tool.detail)
          );
          if (existingIdx >= 0) {
            copy[existingIdx] = { ...copy[existingIdx], ...stepObj };
          } else {
            copy.push(stepObj);
          }
          currentStepsRef.current = copy;
          setCurrentSteps(copy);
        },
        onFileChange: (file) => {
          setFileChanges((prev) => {
            const exists = prev.some((f) => f.path === file.path);
            if (exists) return prev;
            return [
              {
                path: file.path,
                name: file.name,
                action: file.action,
                timestamp: new Date().toISOString()
              },
              ...prev
            ];
          });
          setSelectedFilePath(file.path);
          if (window.innerWidth >= 1024) {
            setIsRightSidebarOpen(true);
          }
        },
        onResult: (result) => {
          const cidToUse = result.conversation_id || conversationId;
          if (result.conversation_id) {
            setConversationId(result.conversation_id);
          }
          const durationSec = result.duration_seconds
            ? Math.max(1, Math.round(result.duration_seconds))
            : Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
          const finalUsage = result.usage || liveUsageRef.current;
          const finalThinking = result.thinking || liveThinkingRef.current || undefined;
          const agentMsg: ChatMessage = {
            id: `a_${Date.now()}`,
            sender: 'agent',
            content: liveDeltaRef.current || result.summary || 'Selesai',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            duration: `${durationSec}s`,
            thinking: finalThinking,
            tokensLabel: formatCompactTokens(finalUsage),
            steps: currentStepsRef.current
          };
          setMessages((prev) => [...prev, agentMsg]);
          setIsStreaming(false);
          setStreamingDelta('');
          setStreamingThinking('');
          setLiveUsage(undefined);
          setCurrentSteps([]);
          loadChanges();
          setSidebarRefreshKey((k) => k + 1);

          if (cidToUse) {
            setTimeout(() => {
              fetchConversationTranscript(worker.id, cidToUse)
                .then((turns) => {
                  if (turns.length > 0) {
                    const lastTurn = turns[turns.length - 1];
                    if (lastTurn && (lastTurn.steps.length > 0 || lastTurn.thinking || lastTurn.duration)) {
                      setMessages((prev) => {
                        const copy = [...prev];
                        const lastAgentIdx = copy.map((m) => m.sender).lastIndexOf('agent');
                        if (lastAgentIdx >= 0) {
                          copy[lastAgentIdx] = {
                            ...copy[lastAgentIdx],
                            duration: lastTurn.duration || copy[lastAgentIdx].duration,
                            thinking: lastTurn.thinking || copy[lastAgentIdx].thinking,
                            steps: lastTurn.steps.length > 0 ? lastTurn.steps : copy[lastAgentIdx].steps,
                            fileChanges: lastTurn.fileChanges,
                            totalAdditions: lastTurn.totalAdditions,
                            totalDeletions: lastTurn.totalDeletions
                          };
                        }
                        return copy;
                      });
                    }
                  }
                })
                .catch(() => {});
            }, 900);
          }
        },
        onError: (err) => {
          const errMsg: ChatMessage = {
            id: `err_${Date.now()}`,
            sender: 'agent',
            content: `Kendala: ${err}`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          };
          setMessages((prev) => [...prev, errMsg]);
          setIsStreaming(false);
          setStreamingDelta('');
          setStreamingThinking('');
          setLiveUsage(undefined);
          setCurrentSteps([]);
        },
        onClose: () => {
          setIsStreaming(false);
        }
      },
      selectedModel,
      conversationId,
      activeWorkspaceUri ? activeWorkspaceUri.replace('file://', '') : undefined,
      {
        mode: execMode,
        effort: execEffort,
        agent: execAgent || undefined,
        sandbox: execSandbox,
        disableSlashCommands: execDisableSlash,
        remoteAgent: execRemoteAgent,
        remoteControl: execRemoteControl,
        autoExecute: execAutoExecute
      }
    );

    abortRef.current = cancel;
  };

  const handleStop = () => {
    if (abortRef.current) {
      abortRef.current();
      abortRef.current = null;
    }
    setIsStreaming(false);
  };

  const handleCopyMessage = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleNewConversation = () => {
    setMessages([]);
    setConversationId(undefined);
    setActiveTitle(undefined);
    setFileChanges([]);
    setCurrentSteps([]);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsLeftSidebarOpen(false);
    }
  };

  const handleSelectConvFromSidebar = (conv: ConversationItem, folder?: WorkspaceFolder) => {
    setActiveTitle(conv.title);
    if (folder) {
      setActiveFolder(folder.name);
      setActiveWorkspaceUri(folder.uri);
    } else {
      setActiveFolder('CLI Project');
      setActiveWorkspaceUri(undefined);
    }
    loadConversation(conv.id);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsLeftSidebarOpen(false);
    }
  };

  const activeModelObj = liveModels.find((m) => m.id === selectedModel) || liveModels[0] || AVAILABLE_MODELS[0];

  const countExplored = (steps: ExecutionStep[]) =>
    steps.filter((s) => ['read_file', 'list_dir', 'find', 'grep', 'search', 'browse'].some((k) => s.name.toLowerCase().includes(k))).length;

  const countCommands = (steps: ExecutionStep[]) =>
    steps.filter((s) => ['run_command', 'exec', 'bash', 'cmd', 'terminal'].some((k) => s.name.toLowerCase().includes(k))).length;

  const countEdited = (steps: ExecutionStep[]) =>
    steps.filter((s) => ['edit_file', 'write_file', 'create_file', 'patch'].some((k) => s.name.toLowerCase().includes(k))).length;

  const getAgentVisualState = (): AGYAgentState => {
    if (isStreaming) {
      if (currentSteps.length > 0 && currentSteps[currentSteps.length - 1].state === 'RUNNING') {
        const step = currentSteps[currentSteps.length - 1];
        if (['run_command', 'exec', 'bash', 'cmd', 'terminal'].some((k) => step.name.toLowerCase().includes(k))) {
          return 'tool_executing';
        }
        return 'working';
      }
      if (streamingDelta && streamingDelta.length > 0) {
        return 'thinking';
      }
      return 'working';
    }
    if (!worker.daemonActive) {
      return 'offline';
    }
    const lastMsg = messages[messages.length - 1];
    if (lastMsg && lastMsg.sender === 'agent') {
      if (lastMsg.content.includes('Error:') || lastMsg.content.includes('failed:')) {
        return 'failed';
      }
      return 'completed';
    }
    return 'online';
  };

  return (
    <div className="w-full flex flex-row flex-1 h-full min-h-0 overflow-hidden bg-[#0a0b10] relative select-none">
      <IdeLeftSidebar
        worker={worker}
        currentConversationId={conversationId}
        refreshKey={sidebarRefreshKey}
        onSelectConversation={handleSelectConvFromSidebar}
        onNewConversation={handleNewConversation}
        onToggleCollapse={() => setIsLeftSidebarOpen(false)}
        onOpenSettings={onOpenSettings}
        isOpen={isLeftSidebarOpen}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-[#0c0d12] relative">
        <div className="flex items-center justify-between px-2 sm:px-3 h-12 bg-[#10111a]/95 backdrop-blur-xl border-b border-[#1f212f] shrink-0 text-xs text-zinc-300">
          <div className="flex items-center gap-1 sm:gap-2 truncate min-w-0 pr-1.5">
            <button
              onClick={onBack}
              className="lg:hidden p-2 rounded-xl hover:bg-[#1a1c2a] text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer shrink-0"
              title="Kembali"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            {!isLeftSidebarOpen && (
              <button
                onClick={() => setIsLeftSidebarOpen(true)}
                className="p-2 rounded-xl hover:bg-[#1a1c2a] text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer shrink-0"
                title="Buka Sidebar"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}

            <div className="hidden sm:flex items-center gap-2 truncate text-[11px] font-mono">
              <AGYAgentVisual state={getAgentVisualState()} size="sm" />
              <Folder className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span className="font-semibold text-zinc-300 truncate">
                {activeFolder || getWorkerDisplayName(worker)}
              </span>
              <span className="text-zinc-600">/</span>
              <span className="text-zinc-100 font-medium truncate">
                {activeTitle || 'Chat'}
              </span>
              {(isStreaming || tailConnected) && (
                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] border shrink-0 ${
                  isStreaming || tailWorkerActive
                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/60'
                    : 'bg-blue-950/50 text-blue-300 border-blue-800/50'
                }`}>
                  <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                  Live
                </span>
              )}
            </div>

            <div className="flex sm:hidden items-center gap-1.5 truncate text-xs min-w-0">
              <AGYAgentVisual state={getAgentVisualState()} size="sm" />
              <div className="min-w-0">
                <div className="font-bold text-zinc-100 truncate leading-tight">
                  {getWorkerDisplayName(worker)}
                </div>
                <div className="text-[10px] text-zinc-400 truncate leading-tight">
                  {activeTitle || activeFolder || 'Chat'}
                </div>
              </div>
              {(isStreaming || tailConnected) && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              )}
            </div>
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 text-zinc-400">
            {fileChanges.length > 0 && (
              <button
                onClick={() => {
                  if (fileChanges.length > 0 && !selectedFilePath) {
                    setSelectedFilePath(fileChanges[0].path);
                  }
                  setIsRightSidebarOpen((prev) => !prev);
                }}
                className={`flex items-center gap-1 px-2 py-1.5 rounded-xl text-[11px] font-medium transition-colors cursor-pointer ${
                  isRightSidebarOpen
                    ? 'bg-blue-600/20 text-blue-300 border border-blue-500/30'
                    : 'hover:bg-[#1a1c2a] text-zinc-300'
                }`}
                title="Review Perubahan Berkas"
              >
                <FileText className="w-3.5 h-3.5 text-blue-400" />
                <span className="hidden xs:inline sm:inline">Review</span>
                <span>({fileChanges.length})</span>
              </button>
            )}

            <button
              onClick={() => {
                if (!selectedFilePath && fileChanges.length > 0) {
                  setSelectedFilePath(fileChanges[0].path);
                }
                setIsRightSidebarOpen((prev) => !prev);
              }}
              className="p-2 rounded-xl hover:bg-[#1a1c2a] hover:text-zinc-200 transition-colors cursor-pointer"
              title="Buka Panel Editor Kanan"
            >
              <PanelRightOpen className="w-4 h-4" />
            </button>

            <ThemeToggleButton className="p-2" />

            <div className="relative" ref={moreMenuRef}>
              <button
                onClick={() => setShowMoreMenu((prev) => !prev)}
                className="p-2 rounded-xl hover:bg-[#1a1c2a] hover:text-zinc-200 transition-colors cursor-pointer"
                title="Menu Aksi"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {showMoreMenu && (
                <div className="absolute right-0 top-full mt-1 w-44 bg-[#141520] border border-[#27293a] rounded-xl shadow-2xl p-1 z-50 text-xs agy-fade-up">
                  <button
                    onClick={() => {
                      handleNewConversation();
                      setShowMoreMenu(false);
                    }}
                    className="w-full min-h-[38px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[#1d1f30] text-zinc-200 text-left cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Baru</span>
                  </button>
                  <button
                    onClick={() => {
                      if (conversationId) navigator.clipboard.writeText(conversationId);
                      setShowMoreMenu(false);
                    }}
                    className="w-full min-h-[38px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[#1d1f30] text-zinc-200 text-left cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onOpenAccount?.(worker.id)}
              className="pl-1 shrink-0 cursor-pointer"
              title="Akun"
            >
              <GoogleAvatar
                picture={worker.authenticated ? worker.picture : undefined}
                id={worker.id}
                email={worker.authenticated ? worker.email : ''}
                sizeClassName="w-7 h-7 rounded-full ring-1 ring-[#2a2d40]"
              />
            </button>
          </div>
        </div>

        {!worker.authenticated && (
          <div className="shrink-0 m-2 p-2.5 rounded-xl bg-amber-950/40 border border-amber-800/60 flex items-center justify-between gap-2 shadow-lg">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              <span className="text-xs text-amber-200 font-medium">Belum Login</span>
            </div>
            <button
              onClick={() => (onOpenAccount ? onOpenAccount(worker.id) : onActivate?.(worker))}
              className="btn-deep-primary px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              Login
            </button>
          </div>
        )}

        <div className="relative flex-1 min-h-0 flex flex-col">
          <div
            ref={scrollContainerRef}
            onScroll={handleChatScroll}
            className="flex-1 overflow-y-auto space-y-4 px-3 sm:px-6 py-4 min-h-0 scrollbar-thin select-text"
          >
            {isLoadingMessages && (
              <div className="flex items-center justify-center my-auto py-16 text-zinc-400 text-xs gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                <span>Memuat...</span>
              </div>
            )}

            {!isLoadingMessages && messages.length === 0 && !isStreaming && (
              <div className="flex flex-col items-center justify-center my-auto py-12 sm:py-16 text-center space-y-4 select-none agy-fade-up">
                <AGYAgentVisual state={getAgentVisualState()} size="xl" showStatus />
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-zinc-100 font-mono">
                    {getWorkerDisplayName(worker)}
                  </h3>
                  <p className="text-[11px] text-zinc-400 font-mono">
                    {worker.daemonActive ? 'Online' : 'Siap'}
                    {activeFolder ? ` • ${activeFolder}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 max-w-sm px-2">
                  {[
                    { label: '/status', val: '/status' },
                    { label: 'Cek proyek', val: 'Cek status proyek dan file terbaru' },
                    { label: '/usage', val: '/usage' }
                  ].map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => {
                        setPromptText(chip.val);
                        textareaRef.current?.focus();
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#151722] hover:bg-[#1e2132] border border-[#272a3c] text-[11px] font-mono text-zinc-300 transition-all active:scale-95 cursor-pointer"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => {
              const mSteps = m.steps || [];

              return (
                <div
                  key={m.id}
                  className={`flex flex-col agy-fade-up ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  {m.sender === 'user' ? (
                    <div className="chat-bubble-user max-w-[88%] md:max-w-[72%] px-3.5 py-2.5 rounded-2xl rounded-br-md text-[13px] sm:text-xs leading-relaxed shadow-md break-words">
                      <div className="whitespace-pre-wrap">{m.content}</div>
                      {m.timestamp && (
                        <div className="mt-1 text-[10px] opacity-60 text-right font-mono">
                          {m.timestamp}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="w-full space-y-2 max-w-[96%] lg:max-w-[90%] overflow-hidden">
                      {(mSteps.length > 0 || m.thinking || m.duration || m.tokensLabel) && (
                        <ActivityTimeline
                          duration={m.duration || '1s'}
                          thinking={m.thinking}
                          tokensLabel={m.tokensLabel}
                          steps={mSteps}
                        />
                      )}

                      {m.content && (
                        <div className="card p-3.5 sm:p-4 text-[13px] sm:text-xs leading-relaxed text-zinc-200 shadow-lg rounded-2xl rounded-tl-md border-[#232535] bg-[#14151f] w-full overflow-hidden">
                          <div className="max-w-full overflow-x-auto">
                            <MarkdownMessageView content={m.content} />
                          </div>

                          {m.fileChanges && m.fileChanges.length > 0 ? (
                            <TurnFileChanges
                              files={m.fileChanges}
                              totalAdditions={m.totalAdditions}
                              totalDeletions={m.totalDeletions}
                              onSelectFile={(path) => {
                                setSelectedFilePath(path);
                                setIsRightSidebarOpen(true);
                              }}
                              onOpenReview={() => {
                                if (m.fileChanges && m.fileChanges.length > 0) {
                                  setSelectedFilePath(m.fileChanges[0].path);
                                }
                                setIsRightSidebarOpen(true);
                              }}
                            />
                          ) : null}

                          <div className="mt-2.5 pt-2 border-t border-[#1e202e] flex items-center justify-between text-zinc-500 text-[11px] font-mono">
                            <div className="flex items-center gap-2">
                              <span>{m.timestamp}</span>
                              {m.duration && (
                                <span className="px-1.5 py-0.5 rounded bg-[#181a26] border border-[#242738] text-[10px]">
                                  {m.duration}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(m.id, m.content)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[#1b1d2b] hover:text-zinc-200 transition-colors cursor-pointer"
                              title="Salin"
                            >
                              {copiedId === m.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  <span className="text-[10px] text-emerald-400">Tersalin</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span className="text-[10px]">Salin</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {isStreaming && (
              <div className="space-y-2 max-w-[96%] lg:max-w-[90%] w-full overflow-hidden agy-fade-up">
                <ActivityTimeline
                  duration={`${elapsedSeconds}s`}
                  thinking={streamingThinking || undefined}
                  tokensLabel={formatCompactTokens(liveUsage)}
                  steps={currentSteps}
                  isLive={true}
                />

                {streamingDelta ? (
                  <div className="card p-3.5 sm:p-4 text-[13px] sm:text-xs leading-relaxed text-zinc-100 shadow-xl rounded-2xl border-blue-500/30 bg-[#14151f] w-full overflow-hidden">
                    <div className="max-w-full overflow-x-auto">
                      <MarkdownMessageView content={streamingDelta} />
                    </div>
                    <div className="mt-2 flex items-center gap-1.5 text-[10px] font-mono text-blue-400">
                      <span className="w-1.5 h-3.5 rounded-sm bg-blue-400 animate-pulse" />
                      <span>Menulis...</span>
                    </div>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-[#14151f] border border-[#242838] text-xs font-mono text-zinc-400">
                    <AGYAgentVisual state={getAgentVisualState()} size="sm" />
                    <span>Memproses ({elapsedSeconds}s)</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {showScrollBtn && (
            <button
              type="button"
              onClick={scrollToBottom}
              className="absolute bottom-3 right-3 sm:right-6 z-20 w-9 h-9 rounded-full btn-deep-primary shadow-xl flex items-center justify-center agy-fade-up cursor-pointer"
              title="Ke Bawah"
            >
              <ArrowDown className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="shrink-0 px-2.5 pt-2 sm:px-6 bg-[#0c0d12]/95 backdrop-blur-md border-t border-[#1a1b24] relative z-20 safe-bottom">
          {showSlashMenu && (
            <SlashCommandsMenu
              workerId={worker.id}
              filter={paletteSearchOpen ? '' : (promptText.split(/\s+/).pop() || '')}
              showSearchBar={paletteSearchOpen}
              onSelect={handleSelectSlashCommand}
              onClose={() => {
                setShowSlashMenu(false);
                setPaletteSearchOpen(false);
              }}
            />
          )}

          {enhanceNotice && (
            <div className={`mb-1.5 px-2.5 py-1 rounded-xl text-[11px] font-mono flex items-center justify-between border ${
              enhanceNotice.error
                ? 'bg-rose-950/50 text-rose-300 border-rose-800/60'
                : 'bg-purple-950/40 text-purple-300 border-purple-700/50'
            }`}>
              <span>{enhanceNotice.error ? `Enhance gagal: ${enhanceNotice.text}` : `Enhanced via ${enhanceNotice.text}`}</span>
              <button type="button" onClick={() => setEnhanceNotice(null)} className="opacity-70 hover:opacity-100 cursor-pointer">×</button>
            </div>
          )}

          <div className="rounded-2xl bg-[#141520] border border-[#262838] shadow-2xl p-2 sm:p-2.5 flex flex-col gap-1.5 relative">
            <textarea
              ref={textareaRef}
              value={promptText}
              onChange={(e) => handlePromptInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Perintah..."
              rows={1}
              disabled={isStreaming}
              className="w-full min-h-[40px] max-h-36 bg-transparent px-2 pt-1 text-sm sm:text-[13px] leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:outline-none resize-none overflow-y-auto"
            />

            <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 pt-1.5 border-t border-[#1e202f]">
              <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setIsAddContextOpen(true)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-[#1e202e] transition-colors cursor-pointer shrink-0"
                  title="Add Context"
                >
                  <Plus className="w-4 h-4 stroke-[2.2]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPaletteSearchOpen(true);
                    setShowSlashMenu((prev) => !prev);
                  }}
                  className={`w-8 h-8 rounded-full flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
                    showSlashMenu
                      ? 'bg-blue-600/25 text-blue-300 border-blue-500/50'
                      : 'text-zinc-400 border-transparent hover:text-white hover:bg-[#1e202e]'
                  }`}
                  title="Skills, Slash Commands & Tools (/)"
                >
                  <Slash className="w-3.5 h-3.5 stroke-[2.4]" />
                </button>

                <button
                  type="button"
                  onClick={() => setExecAutoExecute((v) => !v)}
                  className={`flex items-center gap-1 h-8 px-2.5 rounded-full text-[10px] font-mono font-bold border transition-colors cursor-pointer shrink-0 ${
                    execAutoExecute
                      ? 'bg-emerald-950/60 text-emerald-300 border-emerald-600/50'
                      : 'bg-amber-950/40 text-amber-300 border-amber-700/50'
                  }`}
                  title="Toggle Always Proceed (Eksekusi langsung tanpa tanya)"
                >
                  <Zap className="w-3 h-3" />
                  <span>{execAutoExecute ? 'Always' : 'Ask'}</span>
                </button>

                <div className="relative min-w-0">
                  <button
                    type="button"
                    onClick={() => setIsModelSheetOpen((prev) => !prev)}
                    className="flex items-center gap-1 h-8 px-2.5 rounded-full bg-[#1b1c28] hover:bg-[#232535] text-zinc-300 text-[11px] font-medium border border-[#2c2f40] transition-colors cursor-pointer"
                  >
                    <span className="truncate max-w-[92px] sm:max-w-none">{activeModelObj.name}</span>
                    <span className="text-[10px] text-zinc-400 hidden sm:inline">{activeModelObj.badge}</span>
                    {isModelSheetOpen ? (
                      <ChevronUp className="w-3 h-3 text-zinc-400 ml-0.5 shrink-0" />
                    ) : (
                      <ChevronDown className="w-3 h-3 text-zinc-400 ml-0.5 shrink-0" />
                    )}
                  </button>

                  <ModelUsagePopover
                    isOpen={isModelSheetOpen}
                    onClose={() => setIsModelSheetOpen(false)}
                    selectedModel={selectedModel}
                    onSelectModel={(model) => setSelectedModel(model)}
                    workerId={worker.id}
                    models={liveModels}
                  />
                </div>

                <div className="relative shrink-0" ref={optionsRef}>
                  <button
                    type="button"
                    onClick={() => setIsOptionsOpen((prev) => !prev)}
                    className={`flex items-center gap-1 h-8 px-2.5 rounded-full text-[11px] font-mono border transition-colors cursor-pointer ${
                      execMode !== 'auto' || execEffort !== 'high' || execAgent || execSandbox || execRemoteAgent || execRemoteControl || execDisableSlash
                        ? 'bg-blue-600/20 text-blue-300 border-blue-500/50'
                        : 'bg-[#1b1c28] text-zinc-400 hover:text-zinc-200 border-[#2c2f40]'
                    }`}
                    title="Opsi AGY"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span className="hidden sm:inline">{execMode}/{execEffort}</span>
                  </button>

                  {isOptionsOpen && (
                    <div className="fixed sm:absolute bottom-20 sm:bottom-full sm:mb-2 left-3 right-3 sm:left-auto sm:right-0 z-50 sm:w-64 bg-[#151620] border border-[#272938] rounded-2xl p-3 shadow-2xl space-y-2.5 text-xs font-mono agy-fade-up">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-zinc-300">Opsi AGY</span>
                        <button
                          type="button"
                          onClick={() => setIsOptionsOpen(false)}
                          className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                        >
                          Tutup
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="text-[10px] text-zinc-500 block mb-1">Mode</span>
                          <select
                            value={execMode}
                            onChange={(e) => setExecMode(e.target.value as any)}
                            className="w-full p-1.5 rounded-lg bg-[#0d0e15] border border-[#242636] text-[11px] text-zinc-100"
                          >
                            <option value="auto">auto</option>
                            <option value="accept-edits">accept-edits</option>
                            <option value="plan">plan</option>
                          </select>
                        </div>
                        <div>
                          <span className="text-[10px] text-zinc-500 block mb-1">Effort</span>
                          <select
                            value={execEffort}
                            onChange={(e) => setExecEffort(e.target.value as any)}
                            className="w-full p-1.5 rounded-lg bg-[#0d0e15] border border-[#242636] text-[11px] text-zinc-100"
                          >
                            <option value="xhigh">xhigh</option>
                            <option value="high">high</option>
                            <option value="medium">medium</option>
                            <option value="low">low</option>
                            <option value="max">max</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <span className="text-[10px] text-zinc-500 block mb-1">Agent</span>
                        <select
                          value={execAgent}
                          onChange={(e) => setExecAgent(e.target.value)}
                          className="w-full p-1.5 rounded-lg bg-[#0d0e15] border border-[#242636] text-[11px] text-zinc-100"
                        >
                          <option value="">Default</option>
                          {liveAgents.map((a) => (
                            <option key={a.id} value={a.id}>{a.name}</option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                        {[
                          { label: 'Auto-Exec', val: execAutoExecute, set: setExecAutoExecute },
                          { label: 'Sandbox', val: execSandbox, set: setExecSandbox },
                          { label: 'Remote', val: execRemoteAgent, set: setExecRemoteAgent },
                          { label: 'Daemon', val: execRemoteControl, set: setExecRemoteControl },
                          { label: 'No Slash', val: execDisableSlash, set: setExecDisableSlash }
                        ].map((opt) => (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => opt.set(!opt.val)}
                            className={`px-2 py-1.5 rounded-lg border text-[10px] flex items-center justify-between cursor-pointer ${
                              opt.val
                                ? 'bg-blue-600/20 text-blue-300 border-blue-500/50'
                                : 'bg-[#0d0e15] text-zinc-500 border-[#242636]'
                            }`}
                          >
                            <span>{opt.label}</span>
                            <span>{opt.val ? 'ON' : 'OFF'}</span>
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={handleSaveWorkerDefault}
                        disabled={savingDefault}
                        className="w-full py-1.5 px-2.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 text-[10px] font-mono font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {savingDefault ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : defaultSaved ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Save className="w-3 h-3" />
                        )}
                        <span>{defaultSaved ? 'Default Tersimpan' : 'Simpan Default Worker'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0 ml-auto">
                <button
                  type="button"
                  onClick={handleEnhancePrompt}
                  disabled={!promptText.trim() || isEnhancing}
                  className={`w-8 h-8 rounded-full border flex items-center justify-center transition-all ${
                    isEnhancing
                      ? 'bg-purple-950/60 text-purple-300 border-purple-600/50 animate-pulse'
                      : promptText.trim()
                      ? 'text-purple-400 hover:text-purple-200 bg-purple-950/30 border-purple-800/40 hover:bg-purple-900/40 cursor-pointer'
                      : 'text-zinc-600 border-transparent cursor-not-allowed'
                  }`}
                  title="Sempurnakan"
                >
                  {isEnhancing ? (
                    <Loader2 className="w-4 h-4 animate-spin text-purple-400" />
                  ) : (
                    <Wand2 className="w-4 h-4 stroke-[2]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                    isListening
                      ? 'bg-rose-600 text-white animate-pulse ring-2 ring-rose-400 shadow-md'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-[#1e202e]'
                  }`}
                  title={isListening ? 'Stop' : 'Voice'}
                >
                  <Mic className="w-4 h-4 stroke-[2]" />
                </button>

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={handleStop}
                    className="w-9 h-9 rounded-full bg-rose-600 hover:bg-rose-500 flex items-center justify-center text-white shadow-lg transition-transform active:scale-95 cursor-pointer"
                    title="Stop"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSend}
                    disabled={!promptText.trim()}
                    className="w-9 h-9 rounded-full bg-blue-600 hover:bg-blue-500 disabled:bg-zinc-800 disabled:text-zinc-600 flex items-center justify-center text-white shadow-lg transition-transform active:scale-95 cursor-pointer disabled:cursor-not-allowed"
                    title="Kirim"
                  >
                    <ArrowUp className="w-4 h-4 stroke-[2.5]" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <CodeViewerPanel
        isOpen={isRightSidebarOpen}
        filePath={selectedFilePath}
        workerId={worker.id}
        userPicture={worker.authenticated ? worker.picture : undefined}
        onClose={() => setIsRightSidebarOpen(false)}
        onToggleCollapse={() => setIsRightSidebarOpen(false)}
      />

      <AddContextSheet
        isOpen={isAddContextOpen}
        onClose={() => setIsAddContextOpen(false)}
        onSelectContext={(snippet) => {
          setPromptText((prev) => (prev ? `${prev} ${snippet}` : snippet));
        }}
      />

      <ProjectMetadataModal
        isOpen={isMetadataModalOpen}
        onClose={() => setIsMetadataModalOpen(false)}
        folderPath={activeWorkspaceUri || '/opt/data/home/agyremote'}
        metadata={projectMetadata}
        onMetadataUpdated={(newMeta) => setProjectMetadata(newMeta)}
      />
    </div>
  );
};
