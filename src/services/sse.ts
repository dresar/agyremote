import { getAuthToken } from './api.ts';
import type { PromptSSEEvent, PromptOptions, TokenUsageStats } from '../types/telemetry.ts';

export interface StreamCallbacks {
  onStart?: (info: { worker?: string; conversation_id?: string; model?: string }) => void;
  onDelta: (text: string) => void;
  onThinking?: (text: string) => void;
  onUsage?: (usage: TokenUsageStats, durationSec?: number) => void;
  onTool: (tool: {
    step_index?: number;
    name: string;
    state: string;
    path?: string;
    action?: string;
    detail?: string;
    output?: string;
    duration_seconds?: number;
  }) => void;
  onFileChange?: (file: { path: string; action: 'modified' | 'created' | 'deleted'; name: string }) => void;
  onResult: (result: {
    status: string;
    summary: string;
    conversation_id?: string;
    duration_seconds?: number;
    usage?: TokenUsageStats;
    thinking?: string;
  }) => void;
  onError: (error: string) => void;
  onClose: () => void;
}

export function streamWorkerPrompt(
  workerId: string,
  prompt: string,
  callbacks: StreamCallbacks,
  model?: string,
  conversationId?: string,
  workspaceDir?: string,
  options?: PromptOptions
): () => void {
  const controller = new AbortController();
  const token = getAuthToken();

  async function execute() {
    try {
      const res = await fetch(`/api/workers/${workerId}/prompt`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          prompt,
          model,
          conversationId,
          workspaceDir,
          mode: options?.mode,
          effort: options?.effort,
          agent: options?.agent,
          sandbox: options?.sandbox,
          disableSlashCommands: options?.disableSlashCommands,
          printTimeout: options?.printTimeout,
          remoteAgent: options?.remoteAgent,
          remoteControl: options?.remoteControl,
          autoExecute: options?.autoExecute
        }),
        signal: controller.signal
      });

      if (!res.ok) {
        const errorText = await res.text();
        callbacks.onError(`HTTP ${res.status}: ${errorText || res.statusText}`);
        callbacks.onClose();
        return;
      }

      if (!res.body) {
        callbacks.onError('ReadableStream body is absent from response');
        callbacks.onClose();
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data:')) continue;

          const dataPayload = trimmed.slice(5).trim();
          if (dataPayload === '[DONE]') {
            callbacks.onClose();
            return;
          }

          try {
            const event: PromptSSEEvent = JSON.parse(dataPayload);
            if (event.type === 'start') {
              callbacks.onStart?.({
                worker: event.worker,
                conversation_id: event.conversation_id,
                model: event.model
              });
            } else if (event.type === 'text_delta' && event.text) {
              callbacks.onDelta(event.text);
            } else if (event.type === 'thinking_delta' && event.text) {
              callbacks.onThinking?.(event.text);
            } else if (event.type === 'usage' && event.usage) {
              callbacks.onUsage?.(event.usage, event.duration_seconds);
            } else if (event.type === 'tool_status') {
              callbacks.onTool({
                step_index: event.step_index,
                name: (event as any).name || 'tool',
                state: (event as any).state || 'DONE',
                path: (event as any).path,
                action: (event as any).action,
                detail: (event as any).detail,
                output: (event as any).output,
                duration_seconds: event.duration_seconds
              });
            } else if (event.type === 'file_change' && (event as any).file) {
              callbacks.onFileChange?.((event as any).file);
            } else if (event.type === 'result') {
              callbacks.onResult({
                status: event.status || 'COMPLETED',
                summary: event.summary || '',
                conversation_id: event.conversation_id,
                duration_seconds: event.duration_seconds,
                usage: event.usage,
                thinking: event.thinking
              });
            } else if (event.type === 'error') {
              callbacks.onError(event.message || 'Stream encountered error');
            }
          } catch {}
        }
      }

      callbacks.onClose();
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        callbacks.onError(err.message || 'Network stream error');
      }
      callbacks.onClose();
    }
  }

  execute();

  return () => {
    controller.abort();
  };
}

export function streamConversationTranscript(
  workerId: string,
  conversationId: string,
  onTranscriptLine: (item: any) => void,
  onStatus?: (connected: boolean, active?: boolean) => void
): () => void {
  const controller = new AbortController();
  const token = getAuthToken();

  async function listen() {
    try {
      const res = await fetch(`/api/workers/${workerId}/conversations/${encodeURIComponent(conversationId)}/stream`, {
        headers: {
          Authorization: `Bearer ${token}`
        },
        signal: controller.signal
      });
      if (!res.ok || !res.body) {
        onStatus?.(false);
        return;
      }
      onStatus?.(true);
      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data:')) continue;
          const payload = trimmed.slice(5).trim();
          if (payload === '[DONE]') break;
          try {
            const ev = JSON.parse(payload);
            if (ev.type === 'tail_ready' || ev.type === 'heartbeat') {
              onStatus?.(true, !!ev.active);
            } else if (ev.type === 'transcript_line' && ev.item) {
              onTranscriptLine(ev.item);
            }
          } catch {}
        }
      }
    } catch {}
    onStatus?.(false);
  }

  listen();

  return () => {
    controller.abort();
  };
}
