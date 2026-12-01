import type {
  WorkerProfile,
  SystemVitals,
  ProcessItem,
  TranscriptItem,
  WorkerUsage,
  WorkerWorkspaceData,
  WorkspaceFolder,
  SkillItem,
  SkillDetail,
  ModelOption,
  AgentOption,
  McpServerItem,
  PluginItem,
  WorkerConfigData,
  RuleScopeEntry
} from '../types/telemetry.ts';

const AUTH_STORAGE_KEY = 'agy_token';
const SYNC_STORAGE_KEY = 'agy_sync_event';
const SYNC_CHANNEL_NAME = 'agyremote-sync';

export interface RealtimeSyncMessage {
  type: 'auth_locked' | 'auth_unlocked' | 'workers_changed';
  workerId?: string;
  worker?: WorkerProfile;
  ts: number;
}

const syncChannel =
  typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel(SYNC_CHANNEL_NAME)
    : null;

export function emitSyncEvent(
  type: RealtimeSyncMessage['type'],
  workerId?: string,
  worker?: WorkerProfile
): void {
  const payload: RealtimeSyncMessage = { type, workerId, worker, ts: Date.now() };
  try {
    syncChannel?.postMessage(payload);
  } catch {}
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(payload));
    }
  } catch {}
}

export function subscribeRealtimeSync(
  onEvent: (msg: RealtimeSyncMessage) => void
): () => void {
  const handleChannel = (e: MessageEvent<RealtimeSyncMessage>) => {
    if (e.data && e.data.type) onEvent(e.data);
  };
  const handleStorage = (e: StorageEvent) => {
    if (e.key === AUTH_STORAGE_KEY) {
      onEvent({
        type: e.newValue ? 'auth_unlocked' : 'auth_locked',
        ts: Date.now()
      });
      return;
    }
    if (e.key === SYNC_STORAGE_KEY && e.newValue) {
      try {
        const parsed = JSON.parse(e.newValue) as RealtimeSyncMessage;
        if (parsed && parsed.type) onEvent(parsed);
      } catch {}
    }
  };
  syncChannel?.addEventListener('message', handleChannel);
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage);
  }
  return () => {
    syncChannel?.removeEventListener('message', handleChannel);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage);
    }
  };
}

export function getAuthToken(): string {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage.getItem(AUTH_STORAGE_KEY) || '';
  }
  return '';
}

export function setAuthToken(token: string): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(AUTH_STORAGE_KEY, token);
  }
  emitSyncEvent('auth_unlocked');
}

export function clearAuthToken(): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  }
  emitSyncEvent('auth_locked');
}

export async function validateAuthToken(token: string): Promise<boolean> {
  if (!token) return false;
  const res = await fetch('/api/system/vitals', {
    cache: 'no-store',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Cache-Control': 'no-cache'
    }
  });
  return res.ok;
}

async function apiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (!headers.has('Cache-Control')) {
    headers.set('Cache-Control', 'no-cache');
  }

  const res = await fetch(endpoint, {
    ...options,
    cache: 'no-store',
    headers
  });

  if (!res.ok) {
    const errorText = await res.text();
    let msg = errorText || res.statusText;
    try {
      const parsed = JSON.parse(errorText);
      if (parsed && parsed.error) msg = parsed.error;
    } catch {}
    const err = new Error(msg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return res.json() as Promise<T>;
}

export async function fetchHealth(): Promise<{ status: string; uptime: number; timestamp: string }> {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error('Health check failed');
  return res.json();
}

export async function fetchVitals(signal?: AbortSignal): Promise<SystemVitals> {
  return apiRequest<SystemVitals>('/api/system/vitals', { signal });
}

export async function fetchWorkers(): Promise<WorkerProfile[]> {
  const data = await apiRequest<{ workers: WorkerProfile[] }>('/api/workers');
  return data.workers;
}

export async function fetchWorkersMeta(
  signal?: AbortSignal,
  refresh = false
): Promise<{ workers: WorkerProfile[]; nextId?: string }> {
  const endpoint = refresh ? `/api/workers?refresh=1&_t=${Date.now()}` : '/api/workers';
  return apiRequest<{ workers: WorkerProfile[]; nextId?: string }>(endpoint, { signal });
}

export function subscribeWorkersStream(
  onEvent: (msg: RealtimeSyncMessage) => void
): () => void {
  let disposed = false;
  let controller: AbortController | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let attempt = 0;

  const scheduleReconnect = (immediate = false) => {
    if (disposed) return;
    if (retryTimer) clearTimeout(retryTimer);
    const delay = immediate ? 150 : Math.min(5000, 1500 * Math.max(1, attempt));
    retryTimer = setTimeout(() => {
      if (!disposed) void connect();
    }, delay);
  };

  const connect = async () => {
    if (disposed) return;
    const token = getAuthToken();
    if (!token) return;

    controller?.abort();
    controller = new AbortController();

    try {
      const res = await fetch('/api/workers/stream', {
        method: 'GET',
        cache: 'no-store',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'text/event-stream',
          'Cache-Control': 'no-cache'
        },
        signal: controller.signal
      });

      if (res.status === 401) {
        onEvent({ type: 'auth_locked', ts: Date.now() });
        return;
      }

      if (!res.ok || !res.body) {
        attempt += 1;
        scheduleReconnect();
        return;
      }

      attempt = 0;
      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (!disposed) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const raw = trimmed.slice(5).trim();
          if (!raw) continue;
          try {
            const parsed = JSON.parse(raw) as RealtimeSyncMessage;
            if (parsed.type === 'workers_changed') {
              onEvent(parsed);
            }
          } catch {}
        }
      }

      if (!disposed) {
        attempt += 1;
        scheduleReconnect();
      }
    } catch {
      if (!disposed) {
        attempt += 1;
        scheduleReconnect();
      }
    }
  };

  const handleResume = () => {
    if (disposed) return;
    if (typeof document === 'undefined' || !document.hidden) {
      attempt = 0;
      scheduleReconnect(true);
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('online', handleResume);
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleResume);
  }

  void connect();

  return () => {
    disposed = true;
    if (retryTimer) clearTimeout(retryTimer);
    controller?.abort();
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', handleResume);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleResume);
    }
  };
}

export async function fetchWorker(id: string): Promise<WorkerProfile> {
  return apiRequest<WorkerProfile>(`/api/workers/${id}`);
}

export async function createWorker(payload: {
  id?: string;
  hostname?: string;
  defaultModel?: string;
  mode?: string;
  effort?: string;
  rules?: string;
  autoExecute?: boolean;
}): Promise<{ success: boolean; worker: WorkerProfile; message: string }> {
  const res = await apiRequest<{ success: boolean; worker: WorkerProfile; message: string }>('/api/workers', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  emitSyncEvent('workers_changed', res.worker?.id, res.worker);
  return res;
}

export async function cloneWorker(
  sourceId: string,
  payload: {
    targetId?: string;
    hostname?: string;
    includeAuth?: boolean;
    copySkills?: boolean;
    copyPlugins?: boolean;
    copyMcp?: boolean;
    copyRules?: boolean;
    autoExecute?: boolean;
  }
): Promise<{ success: boolean; sourceId: string; worker: WorkerProfile; message: string }> {
  const res = await apiRequest<{ success: boolean; sourceId: string; worker: WorkerProfile; message: string }>(
    `/api/workers/${sourceId}/clone`,
    {
      method: 'POST',
      body: JSON.stringify(payload)
    }
  );
  emitSyncEvent('workers_changed', res.worker?.id, res.worker);
  return res;
}

export async function deleteWorker(
  id: string,
  force = false
): Promise<{ success: boolean; deletedId: string; message: string }> {
  const qs = force ? '?force=true' : '';
  const res = await apiRequest<{ success: boolean; deletedId: string; message: string }>(`/api/workers/${id}${qs}`, {
    method: 'DELETE'
  });
  emitSyncEvent('workers_changed', id);
  return res;
}

export async function fetchWorkerConfig(id: string): Promise<WorkerConfigData> {
  return apiRequest<WorkerConfigData>(`/api/workers/${id}/config`);
}

export async function updateWorkerConfig(
  id: string,
  payload: {
    hostname?: string;
    defaultModel?: string;
    mode?: string;
    effort?: string;
    autoExecute?: boolean;
    permissions?: Record<string, boolean>;
    userSettings?: Record<string, unknown>;
  }
): Promise<{ success: boolean; worker: WorkerProfile }> {
  const res = await apiRequest<{ success: boolean; worker: WorkerProfile }>(`/api/workers/${id}/config`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
  emitSyncEvent('workers_changed', id, res.worker);
  return res;
}

export async function killWorkerTask(id: string, pid: number): Promise<{ success: boolean; pid: number }> {
  const res = await apiRequest<{ success: boolean; pid: number }>(`/api/workers/${id}/tasks/${pid}/kill`, {
    method: 'POST'
  });
  emitSyncEvent('workers_changed', id);
  return res;
}

export async function fetchWorkerMcp(id: string): Promise<McpServerItem[]> {
  const data = await apiRequest<{ servers: McpServerItem[] }>(`/api/workers/${id}/mcp`);
  return data.servers || [];
}

export async function addWorkerMcp(
  id: string,
  payload: {
    name: string;
    type: 'stdio' | 'http';
    commandOrUrl: string;
    args?: string[];
    env?: Record<string, string>;
    headers?: Record<string, string>;
  }
): Promise<{ success: boolean; servers: McpServerItem[] }> {
  return apiRequest<{ success: boolean; servers: McpServerItem[] }>(`/api/workers/${id}/mcp`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function toggleWorkerMcp(
  id: string,
  name: string,
  enabled: boolean
): Promise<{ success: boolean; servers: McpServerItem[] }> {
  return apiRequest<{ success: boolean; servers: McpServerItem[] }>(
    `/api/workers/${id}/mcp/${encodeURIComponent(name)}/toggle`,
    {
      method: 'POST',
      body: JSON.stringify({ enabled })
    }
  );
}

export async function removeWorkerMcp(
  id: string,
  name: string
): Promise<{ success: boolean; servers: McpServerItem[] }> {
  return apiRequest<{ success: boolean; servers: McpServerItem[] }>(
    `/api/workers/${id}/mcp/${encodeURIComponent(name)}`,
    {
      method: 'DELETE'
    }
  );
}

export async function fetchWorkerPlugins(id: string): Promise<PluginItem[]> {
  const data = await apiRequest<{ plugins: PluginItem[] }>(`/api/workers/${id}/plugins`);
  return data.plugins || [];
}

export async function installWorkerPlugin(
  id: string,
  target: string
): Promise<{ success: boolean; plugins: PluginItem[]; output?: string }> {
  return apiRequest<{ success: boolean; plugins: PluginItem[]; output?: string }>(
    `/api/workers/${id}/plugins/install`,
    {
      method: 'POST',
      body: JSON.stringify({ target })
    }
  );
}

export async function toggleWorkerPlugin(
  id: string,
  name: string,
  enabled: boolean
): Promise<{ success: boolean; plugins: PluginItem[] }> {
  return apiRequest<{ success: boolean; plugins: PluginItem[] }>(
    `/api/workers/${id}/plugins/${encodeURIComponent(name)}/toggle`,
    {
      method: 'POST',
      body: JSON.stringify({ enabled })
    }
  );
}

export async function removeWorkerPlugin(
  id: string,
  name: string
): Promise<{ success: boolean; plugins: PluginItem[] }> {
  return apiRequest<{ success: boolean; plugins: PluginItem[] }>(
    `/api/workers/${id}/plugins/${encodeURIComponent(name)}`,
    {
      method: 'DELETE'
    }
  );
}

export async function fetchModels(refresh = false, workerId?: string): Promise<ModelOption[]> {
  const params = new URLSearchParams();
  if (refresh) params.set('refresh', '1');
  if (workerId) params.set('worker', workerId);
  const qs = params.toString() ? `?${params.toString()}` : '';
  const data = await apiRequest<{ models: ModelOption[] }>(`/api/models${qs}`);
  return data.models || [];
}

export async function fetchAgents(workerId?: string): Promise<AgentOption[]> {
  const qs = workerId ? `?worker=${encodeURIComponent(workerId)}` : '';
  const data = await apiRequest<{ agents: AgentOption[] }>(`/api/agents${qs}`);
  return data.agents || [];
}

export async function fetchRulesList(): Promise<{ rules: RuleScopeEntry[]; workers: string[] }> {
  return apiRequest<{ rules: RuleScopeEntry[]; workers: string[] }>('/api/rules');
}

export async function fetchRuleScope(scope: string): Promise<RuleScopeEntry> {
  return apiRequest<RuleScopeEntry>(`/api/rules?scope=${encodeURIComponent(scope)}`);
}

export async function saveRuleScope(payload: {
  scope?: string;
  content: string;
  targetWorkers?: string[];
}): Promise<{ success: boolean; savedCount: number }> {
  return apiRequest<{ success: boolean; savedCount: number }>('/api/rules', {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
}

export async function fetchWorkerTranscripts(id: string): Promise<TranscriptItem[]> {
  const data = await apiRequest<{ id: string; transcripts: TranscriptItem[] }>(`/api/workers/${id}/transcripts`);
  return data.transcripts || [];
}

export async function fetchProcesses(): Promise<ProcessItem[]> {
  const data = await apiRequest<{ processes: ProcessItem[] }>('/api/processes');
  return data.processes || [];
}

export async function killProcess(pid: number): Promise<{ success: boolean; signal: string; pid: number }> {
  return apiRequest<{ success: boolean; signal: string; pid: number }>(`/api/processes/${pid}/kill`, {
    method: 'POST'
  });
}

export interface FileChangeItem {
  path: string;
  name: string;
  action: 'modified' | 'created' | 'deleted';
  timestamp?: string;
}

export interface WorkerFileChanges {
  worker: string;
  conversation_id: string;
  changes: FileChangeItem[];
  summary: {
    modified: number;
    created: number;
    deleted: number;
    total: number;
  };
}

export async function fetchWorkerChanges(id: string): Promise<WorkerFileChanges> {
  return apiRequest<WorkerFileChanges>(`/api/workers/${id}/changes`);
}

export async function activateWorker(id: string): Promise<{ success: boolean; message: string; worker?: WorkerProfile }> {
  const res = await apiRequest<{ success: boolean; message: string; worker?: WorkerProfile }>(`/api/workers/${id}/activate`, {
    method: 'POST'
  });
  emitSyncEvent('workers_changed', id, res.worker);
  return res;
}

export async function startWorkerLogin(id: string): Promise<{ success: boolean; authUrl: string; worker: string }> {
  return apiRequest<{ success: boolean; authUrl: string; worker: string }>(`/api/workers/${id}/auth/login`, {
    method: 'POST'
  });
}

export async function submitWorkerAuthCode(id: string, code: string): Promise<{ success: boolean; message: string; worker?: WorkerProfile }> {
  const res = await apiRequest<{ success: boolean; message: string; worker?: WorkerProfile }>(`/api/workers/${id}/auth/submit`, {
    method: 'POST',
    body: JSON.stringify({ code })
  });
  emitSyncEvent('workers_changed', id, res.worker);
  return res;
}

export async function logoutWorker(id: string): Promise<{ success: boolean; message: string; worker?: WorkerProfile }> {
  const res = await apiRequest<{ success: boolean; message: string; worker?: WorkerProfile }>(`/api/workers/${id}/auth/logout`, {
    method: 'POST'
  });
  emitSyncEvent('workers_changed', id, res.worker);
  return res;
}

export async function startWorkerDaemon(
  id: string,
  opts?: { name?: string; session?: boolean }
): Promise<{ success: boolean; message: string; worker?: WorkerProfile }> {
  const res = await apiRequest<{ success: boolean; message: string; worker?: WorkerProfile }>(`/api/workers/${id}/daemon/start`, {
    method: 'POST',
    body: opts ? JSON.stringify(opts) : undefined
  });
  emitSyncEvent('workers_changed', id, res.worker);
  return res;
}

export async function stopWorkerDaemon(id: string): Promise<{ success: boolean; message: string; worker?: WorkerProfile }> {
  const res = await apiRequest<{ success: boolean; message: string; worker?: WorkerProfile }>(`/api/workers/${id}/daemon/stop`, {
    method: 'POST'
  });
  emitSyncEvent('workers_changed', id, res.worker);
  return res;
}

export async function fetchWorkerDaemonStatus(id: string): Promise<{ running: boolean; pid?: number }> {
  return apiRequest<{ running: boolean; pid?: number }>(`/api/workers/${id}/daemon/status`);
}

export async function fetchAntigravityVersion(): Promise<{ version: string; binPath: string; port?: number }> {
  return apiRequest<{ version: string; binPath: string; port?: number }>('/api/antigravity/version');
}

export async function triggerAntigravityUpdate(): Promise<{ success: boolean; output: string; version: string }> {
  return apiRequest<{ success: boolean; output: string; version: string }>('/api/antigravity/update', {
    method: 'POST'
  });
}

export async function fetchAntigravityChangelog(): Promise<{ changelog: string }> {
  return apiRequest<{ changelog: string }>('/api/antigravity/changelog');
}

export async function fetchWorkerUsage(id: string, refresh = false): Promise<WorkerUsage> {
  const qs = refresh ? '?refresh=1' : '';
  return apiRequest<WorkerUsage>(`/api/workers/${id}/usage${qs}`);
}

export interface EnhancePromptResponse {
  success: boolean;
  enhancedPrompt: string;
  originalPrompt: string;
  providerUsed?: string;
  routedProvider?: string;
  routedModel?: string;
}

export async function enhancePromptApi(
  prompt: string,
  workerId?: string,
  model?: string,
  provider?: string,
  projectContext?: string
): Promise<EnhancePromptResponse> {
  return apiRequest<EnhancePromptResponse>('/api/prompt/enhance', {
    method: 'POST',
    body: JSON.stringify({ prompt, worker: workerId, model, provider, projectContext })
  });
}

export async function fetchKarouterModels(): Promise<{ online: boolean; models: import('../types/telemetry.ts').KaRouterModel[]; defaultModel: string; error?: string }> {
  return apiRequest<{ online: boolean; models: import('../types/telemetry.ts').KaRouterModel[]; defaultModel: string; error?: string }>('/api/karouter/models');
}

export async function fetchKarouterStatus(): Promise<import('../types/telemetry.ts').KaRouterStatus> {
  return apiRequest<import('../types/telemetry.ts').KaRouterStatus>('/api/karouter/status');
}

export async function fetchWorkerConversations(workerId: string): Promise<WorkerWorkspaceData> {
  return apiRequest<WorkerWorkspaceData>(`/api/workers/${workerId}/conversations`);
}

export interface ConversationApiMessage {
  id: string;
  sender: 'user' | 'agent';
  content: string;
  timestamp: string;
  timestampISO?: string;
  thinking?: string;
  toolCalls?: { name: string; args?: Record<string, any> }[];
  model?: string;
  usage?: import('../types/telemetry.ts').TokenUsageStats;
}

export async function fetchConversationMessages(
  workerId: string,
  conversationId: string
): Promise<{ conversationId: string; messages: ConversationApiMessage[] }> {
  return apiRequest<{ conversationId: string; messages: ConversationApiMessage[] }>(
    `/api/workers/${workerId}/conversations/${conversationId}/messages`
  );
}

export async function createQuickFolderApi(
  workerId: string,
  folderName?: string
): Promise<{ success: boolean; folder: WorkspaceFolder }> {
  return apiRequest<{ success: boolean; folder: WorkspaceFolder }>(`/api/workers/${workerId}/folders/quick`, {
    method: 'POST',
    body: JSON.stringify({ folderName })
  });
}

export interface FileContentResult {
  path: string;
  name: string;
  content: string;
  language: string;
  lines: number;
  size: number;
}

export async function fetchFileContent(filePath: string, workerId?: string): Promise<FileContentResult> {
  const enc = encodeURIComponent(filePath);
  const endpoint = workerId ? `/api/workers/${workerId}/file?path=${enc}` : `/api/file?path=${enc}`;
  return apiRequest<FileContentResult>(endpoint);
}

export async function fetchSkills(): Promise<{ skills: SkillItem[]; workers: string[]; total: number }> {
  return apiRequest<{ skills: SkillItem[]; workers: string[]; total: number }>('/api/skills');
}

export async function fetchSkillDetail(name: string): Promise<SkillDetail> {
  const cleanName = decodeURIComponent(name);
  return apiRequest<SkillDetail>(`/api/skills/${encodeURIComponent(cleanName)}`);
}

export async function saveSkill(data: {
  name: string;
  description: string;
  content: string;
  targetWorkers: string[];
}): Promise<{ success: boolean; installedCount: number; name: string }> {
  return apiRequest<{ success: boolean; installedCount: number; name: string }>('/api/skills', {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function installSkill(data: {
  source: string;
  type?: string;
  targetWorkers: string[];
}): Promise<{ success: boolean; installedCount: number; name: string }> {
  return apiRequest<{ success: boolean; installedCount: number; name: string }>('/api/skills/install', {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function deleteSkill(name: string, targetWorkers?: string[]): Promise<{ success: boolean; deletedCount: number }> {
  const cleanName = decodeURIComponent(name);
  return apiRequest<{ success: boolean; deletedCount: number }>(`/api/skills/${encodeURIComponent(cleanName)}`, {
    method: 'DELETE',
    body: JSON.stringify({ targetWorkers })
  });
}

export async function fetchWorkerPalette(workerId: string): Promise<{ workerId: string; items: import('../types/telemetry.ts').WorkerPaletteItem[]; total: number }> {
  return apiRequest(`/api/workers/${workerId}/palette`);
}

export async function applyAllAutoExecute(autoExecute: boolean): Promise<{ success: boolean; updated: number; workers: string[] }> {
  const res = await apiRequest<{ success: boolean; updated: number; workers: string[] }>('/api/workers/auto-execute', {
    method: 'POST',
    body: JSON.stringify({ autoExecute })
  });
  emitSyncEvent('workers_changed');
  return res;
}
