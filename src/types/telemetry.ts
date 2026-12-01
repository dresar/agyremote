export interface WorkerSubTask {
  name: string;
  details: string;
  pid?: number;
  status: string;
}

export interface WorkerProfile {
  id: string;
  name: string;
  email: string;
  authenticated: boolean;
  activeSession: string | null;
  status: 'idle' | 'running' | 'unauthenticated';
  hostname?: string;
  daemonActive?: boolean;
  picture?: string;
  activeTasks?: WorkerSubTask[];
}

export interface SystemVitals {
  cpu: {
    load1: number;
    load5: number;
    load15: number;
    cores: number;
  };
  memory: {
    total: number;
    free: number;
    used: number;
    percent: number;
  };
  disk: {
    total: number;
    used: number;
    free: number;
    percent: number;
  };
  uptime: number;
}

export interface ProcessItem {
  pid: number;
  ppid: number;
  user: string;
  cpu: number;
  mem: number;
  command: string;
}

export interface TranscriptItem {
  conversation_id: string;
  started_at: string;
  last_updated_at: string;
  turn_count: number;
  first_prompt: string;
  last_response: string;
}

export interface TokenUsageStats {
  input_tokens?: number;
  output_tokens?: number;
  thinking_tokens?: number;
  cache_read_tokens?: number;
  total_tokens?: number;
}

export interface PromptSSEEvent {
  type: 'start' | 'text_delta' | 'thinking_delta' | 'usage' | 'tool_status' | 'file_change' | 'result' | 'error';
  worker?: string;
  model?: string;
  text?: string;
  name?: string;
  state?: string;
  status?: string;
  summary?: string;
  conversation_id?: string;
  message?: string;
  step_index?: number;
  duration_seconds?: number;
  thinking?: string;
  usage?: TokenUsageStats;
}

export interface ModelOption {
  id: string;
  name: string;
  badge: string;
  badgeType: 'high' | 'notice' | 'medium' | 'unavailable';
  family?: string;
  disabled?: boolean;
}

export interface AgentOption {
  id: string;
  name: string;
}

export interface PromptOptions {
  mode?: 'auto' | 'accept-edits' | 'plan';
  effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  agent?: string;
  sandbox?: boolean;
  disableSlashCommands?: boolean;
  printTimeout?: string;
  remoteAgent?: boolean;
  remoteControl?: boolean;
  autoExecute?: boolean;
}

export interface WorkerPaletteItem {
  id: string;
  cmd: string;
  name: string;
  description: string;
  category: 'command' | 'workflow' | 'skill' | 'plugin' | 'mcp' | 'agent';
  insertText: string;
  source?: string;
  localCluster?: boolean;
}

export interface McpServerItem {
  name: string;
  type: string;
  enabled: boolean;
  target: string;
  args?: string[];
  env?: Record<string, string>;
  headers?: Record<string, string>;
}

export interface PluginItem {
  name: string;
  enabled: boolean;
  version?: string;
  source?: string;
  path?: string;
  skills?: string[];
  agents?: string[];
}

export interface WorkerConfigData {
  worker: WorkerProfile;
  permissions: Record<string, boolean>;
  userSettings: Record<string, unknown>;
  cliSettings?: Record<string, unknown>;
  autoExecute?: boolean;
  daemonStatusText: string;
  rulesContent: string;
}

export interface RuleScopeEntry {
  scope: string;
  title: string;
  type: string;
  path: string;
  content: string;
  workerId?: string;
}

export interface ModelQuotaDetail {
  id: string;
  displayName: string;
  provider: string;
  percentLeft: number | null;
  fraction: number;
  resetTime?: string;
  resetIn: string;
  disabled?: boolean;
  tagTitle?: string;
}

export interface WorkerUsage {
  workerId: string;
  email: string;
  authenticated: boolean;
  source?: 'cloud_code' | 'unauthenticated' | 'unavailable';
  error?: string;
  fetchedAt?: string;
  gemini: {
    weeklyPercentLeft: number | null;
    weeklyReset: string;
    weeklyDisabled?: boolean;
    fiveHourPercentLeft: number | null;
    fiveHourReset: string;
    fiveHourDisabled?: boolean;
    weeklySteps?: number;
    fiveHourSteps?: number;
    totalSteps?: number;
    weeklyTokens?: number;
    fiveHourTokens?: number;
    totalTokens?: number;
  };
  claudeGpt: {
    available?: boolean;
    weeklyPercentLeft: number | null;
    weeklyReset: string;
    weeklyDisabled?: boolean;
    fiveHourPercentLeft: number | null;
    fiveHourReset: string;
    fiveHourDisabled?: boolean;
  };
  models?: ModelQuotaDetail[];
}

export interface KaRouterModel {
  id: string;
  object: string;
  owned_by: string;
  provider: string;
  routed_id: string;
  category: string;
  description: string;
  is_default: boolean;
}

export interface KaRouterStatus {
  online: boolean;
  url?: string;
  version?: string;
  status?: string;
  uptime_sec?: number;
  error?: string;
  pool?: {
    total: number;
    healthy: number;
    eligible: number;
    providers: number;
  };
}

export interface ConversationItem {
  id: string;
  title: string;
  preview: string;
  stepCount: number;
  lastModified: string;
  workspaceUri?: string;
}

export interface WorkspaceFolder {
  name: string;
  path: string;
  uri: string;
  conversations: ConversationItem[];
}

export interface SkillItem {
  name: string;
  description: string;
  workers: string[];
  path?: string;
}

export interface SkillDetail {
  name: string;
  description: string;
  content: string;
  workers: string[];
}

export interface WorkerWorkspaceData {
  workerId: string;
  folders: WorkspaceFolder[];
  nonProjectConversations: ConversationItem[];
}

export type TabType = 'overview' | 'workers' | 'transcripts' | 'console' | 'settings' | 'logs';
