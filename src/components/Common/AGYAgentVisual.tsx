import React from 'react';

export type AGYAgentState =
  | 'idle'
  | 'online'
  | 'thinking'
  | 'working'
  | 'tool_executing'
  | 'waiting'
  | 'completed'
  | 'failed'
  | 'stopped'
  | 'offline';

interface AGYAgentVisualProps {
  state?: AGYAgentState | string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showLabel?: boolean;
  className?: string;
}

const stateConfig: Record<
  string,
  {
    label: string;
    bg: string;
    border: string;
    core: string;
    halo: string;
    textColor: string;
  }
> = {
  idle: {
    label: 'Online',
    bg: 'bg-blue-950/40',
    border: 'border-blue-500/40',
    core: 'bg-blue-500',
    halo: 'shadow-[0_0_12px_rgba(59,130,246,0.35)]',
    textColor: 'text-blue-400'
  },
  online: {
    label: 'Online',
    bg: 'bg-blue-950/40',
    border: 'border-blue-500/40',
    core: 'bg-blue-500',
    halo: 'shadow-[0_0_12px_rgba(59,130,246,0.35)]',
    textColor: 'text-blue-400'
  },
  thinking: {
    label: 'Thinking',
    bg: 'bg-indigo-950/50',
    border: 'border-indigo-500/50',
    core: 'bg-indigo-400',
    halo: 'shadow-[0_0_16px_rgba(99,102,241,0.5)]',
    textColor: 'text-indigo-300'
  },
  working: {
    label: 'Working',
    bg: 'bg-cyan-950/50',
    border: 'border-cyan-500/50',
    core: 'bg-cyan-400',
    halo: 'shadow-[0_0_16px_rgba(6,182,212,0.5)]',
    textColor: 'text-cyan-300'
  },
  tool_executing: {
    label: 'Executing',
    bg: 'bg-amber-950/50',
    border: 'border-amber-500/50',
    core: 'bg-amber-400',
    halo: 'shadow-[0_0_16px_rgba(245,158,11,0.5)]',
    textColor: 'text-amber-300'
  },
  waiting: {
    label: 'Waiting',
    bg: 'bg-amber-950/30',
    border: 'border-amber-500/30',
    core: 'bg-amber-500',
    halo: 'shadow-[0_0_10px_rgba(245,158,11,0.25)]',
    textColor: 'text-amber-400'
  },
  completed: {
    label: 'Completed',
    bg: 'bg-emerald-950/40',
    border: 'border-emerald-500/50',
    core: 'bg-emerald-400',
    halo: 'shadow-[0_0_14px_rgba(16,185,129,0.4)]',
    textColor: 'text-emerald-400'
  },
  failed: {
    label: 'Failed',
    bg: 'bg-rose-950/50',
    border: 'border-rose-500/50',
    core: 'bg-rose-500',
    halo: 'shadow-[0_0_14px_rgba(244,63,94,0.4)]',
    textColor: 'text-rose-400'
  },
  stopped: {
    label: 'Stopped',
    bg: 'bg-zinc-900',
    border: 'border-zinc-700',
    core: 'bg-zinc-500',
    halo: '',
    textColor: 'text-zinc-400'
  },
  offline: {
    label: 'Offline',
    bg: 'bg-zinc-950',
    border: 'border-zinc-800',
    core: 'bg-zinc-700',
    halo: '',
    textColor: 'text-zinc-600'
  }
};

const sizeClasses = {
  sm: 'w-6 h-6 rounded-lg text-xs',
  md: 'w-9 h-9 rounded-xl text-sm',
  lg: 'w-12 h-12 rounded-2xl text-base',
  xl: 'w-16 h-16 rounded-2xl text-lg'
};

const iconSizes = {
  sm: 14,
  md: 20,
  lg: 26,
  xl: 34
};

export const AGYAgentVisual: React.FC<AGYAgentVisualProps> = ({
  state = 'idle',
  size = 'md',
  showLabel = false,
  className = ''
}) => {
  const normState = String(state).toLowerCase();
  const cfg = stateConfig[normState] || stateConfig.idle;
  const isSm = size === 'sm';
  const iconPx = iconSizes[size];

  const renderVisualContent = () => {
    switch (normState) {
      case 'thinking':
        return (
          <svg
            width={iconPx}
            height={iconPx}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            className="animate-spin motion-reduce:animate-none text-indigo-300"
          >
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.2" />
            <path d="M12 3a9 9 0 0 1 9 9" />
          </svg>
        );

      case 'working':
        return (
          <div className="flex items-center justify-center gap-0.5 h-full">
            <span className="w-0.5 h-3 bg-cyan-400 rounded-full animate-[pulse_0.8s_ease-in-out_infinite] motion-reduce:animate-none" />
            <span className="w-0.5 h-4.5 bg-cyan-300 rounded-full animate-[pulse_0.8s_ease-in-out_0.2s_infinite] motion-reduce:animate-none" />
            <span className="w-0.5 h-3 bg-cyan-400 rounded-full animate-[pulse_0.8s_ease-in-out_0.4s_infinite] motion-reduce:animate-none" />
          </div>
        );

      case 'tool_executing':
        return (
          <svg
            width={iconPx}
            height={iconPx}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="animate-pulse motion-reduce:animate-none text-amber-400"
          >
            <polyline points="4 17 10 11 4 5" />
            <line x1="12" y1="19" x2="20" y2="19" />
          </svg>
        );

      case 'waiting':
        return (
          <div className="flex items-center justify-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping motion-reduce:animate-none opacity-80" />
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 opacity-60" />
          </div>
        );

      case 'completed':
        return (
          <svg
            width={iconPx}
            height={iconPx}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-emerald-400"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        );

      case 'failed':
        return (
          <svg
            width={iconPx}
            height={iconPx}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-rose-400"
          >
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          </svg>
        );

      case 'stopped':
        return (
          <svg
            width={iconPx}
            height={iconPx}
            viewBox="0 0 24 24"
            fill="currentColor"
            className="text-zinc-400"
          >
            <rect x="6" y="6" width="12" height="12" rx="2" />
          </svg>
        );

      case 'offline':
        return (
          <div className="w-2 h-2 rounded-full bg-zinc-600" />
        );

      case 'idle':
      case 'online':
      default:
        return (
          <div className="relative flex items-center justify-center">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-400 animate-pulse motion-reduce:animate-none" />
            <span className="absolute w-4 h-4 rounded-full border border-blue-400/40 animate-ping motion-reduce:animate-none opacity-40" />
          </div>
        );
    }
  };

  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <div
        className={`relative flex items-center justify-center border backdrop-blur-sm transition-all duration-300 ${sizeClasses[size]} ${cfg.bg} ${cfg.border} ${cfg.halo}`}
      >
        {renderVisualContent()}
      </div>
      {showLabel && (
        <span className={`font-mono text-xs font-semibold ${cfg.textColor}`}>
          {cfg.label}
        </span>
      )}
    </div>
  );
};
