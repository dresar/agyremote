import React, { useId } from 'react';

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

export interface AGYAgentVisualProps {
  state?: AGYAgentState | string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showLabel?: boolean;
  showStatus?: boolean;
  className?: string;
}

const sizeConfig: Record<string, { size: number; radius: number; svgSize: number; dotSize: number }> = {
  sm: { size: 34, radius: 11, svgSize: 24, dotSize: 7 },
  md: { size: 48, radius: 15, svgSize: 34, dotSize: 9 },
  lg: { size: 58, radius: 18, svgSize: 42, dotSize: 10 },
  xl: { size: 72, radius: 22, svgSize: 52, dotSize: 12 }
};

const stateThemes: Record<string, { label: string; textClass: string; c1: string; c2: string; dot: string }> = {
  idle: { label: 'Online', textClass: 'text-blue-400', c1: '#38bdf8', c2: '#3b82f6', dot: '#00d6a0' },
  online: { label: 'Online', textClass: 'text-blue-400', c1: '#38bdf8', c2: '#3b82f6', dot: '#00d6a0' },
  thinking: { label: 'Thinking', textClass: 'text-indigo-300', c1: '#818cf8', c2: '#c084fc', dot: '#818cf8' },
  working: { label: 'Working', textClass: 'text-cyan-300', c1: '#22d3ee', c2: '#3b82f6', dot: '#00d6a0' },
  tool_executing: { label: 'Executing', textClass: 'text-amber-300', c1: '#fbbf24', c2: '#f97316', dot: '#fbbf24' },
  waiting: { label: 'Waiting', textClass: 'text-amber-400', c1: '#fbbf24', c2: '#f59e0b', dot: '#fbbf24' },
  completed: { label: 'Completed', textClass: 'text-emerald-400', c1: '#34d399', c2: '#10b981', dot: '#10b981' },
  failed: { label: 'Failed', textClass: 'text-rose-400', c1: '#fb7185', c2: '#ef4444', dot: '#ef4444' },
  stopped: { label: 'Stopped', textClass: 'text-zinc-400', c1: '#94a3b8', c2: '#64748b', dot: '#788196' },
  offline: { label: 'Offline', textClass: 'text-zinc-500', c1: '#94a3b8', c2: '#64748b', dot: '#788196' }
};

export const AGYAgentVisual: React.FC<AGYAgentVisualProps> = ({
  state = 'idle',
  size = 'md',
  showLabel = false,
  showStatus = false,
  className = ''
}) => {
  const uid = useId().replace(/:/g, '');
  const normState = String(state).toLowerCase();
  const cfg = sizeConfig[size] || sizeConfig.md;
  const theme = stateThemes[normState] || stateThemes.idle;

  const isOffline = normState === 'offline' || normState === 'stopped';
  const isWorking = normState === 'working' || normState === 'tool_executing' || normState === 'thinking';

  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <div
        className="relative flex items-center justify-center shrink-0 transition-all duration-300"
        style={{
          width: `${cfg.size}px`,
          height: `${cfg.size}px`,
          borderRadius: `${cfg.radius}px`,
          border: isOffline ? '1px solid rgba(120, 129, 150, 0.38)' : `1px solid var(--agy-box-border)`,
          background: isOffline ? 'var(--agy-box-offline)' : 'var(--agy-box-bg)',
          boxShadow: isOffline ? 'none' : 'var(--agy-box-shadow)'
        }}
      >
        {!isOffline && (
          <>
            <span
              className="pointer-events-none absolute inset-0"
              style={{
                borderRadius: `${cfg.radius}px`,
                border: `1px solid ${theme.c1}44`,
                animation: isWorking
                  ? 'halo 2.4s linear infinite'
                  : 'breathe 3s ease-in-out infinite'
              }}
            />
            <span
              className="pointer-events-none absolute inset-0"
              style={{
                borderRadius: `${cfg.radius}px`,
                border: `1px solid ${theme.c2}38`,
                animation: isWorking
                  ? 'halo 2.4s linear 1.2s infinite'
                  : 'breathe 3s ease-in-out 1.5s infinite',
                opacity: isWorking ? 0 : undefined
              }}
            />
          </>
        )}

        <svg
          width={cfg.svgSize}
          height={cfg.svgSize}
          viewBox="0 0 40 40"
          fill="none"
          className="relative z-[1] overflow-visible"
        >
          <defs>
            <linearGradient id={`grad_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={theme.c1} />
              <stop offset="100%" stopColor={theme.c2} />
            </linearGradient>
          </defs>

          <circle
            cx="20"
            cy="20"
            r="16.2"
            stroke={isOffline ? '#788196' : `url(#grad_${uid})`}
            strokeOpacity={isOffline ? 0.35 : 0.72}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray={isOffline ? 'none' : isWorking ? '18 7 5 7' : '12 8'}
            style={{
              transformOrigin: '20px 20px',
              animation: isOffline ? 'none' : `rotate ${isWorking ? '3.2s' : '10s'} linear infinite`
            }}
          />

          {!isOffline && (
            <circle
              cx="20"
              cy="20"
              r="12.2"
              stroke={theme.c2}
              strokeOpacity="0.32"
              strokeWidth="1"
              strokeDasharray="3 5"
              style={{
                transformOrigin: '20px 20px',
                animation: `rotateReverse ${isWorking ? '5s' : '14s'} linear infinite`
              }}
            />
          )}

          <path
            d="M4 21h6l3.8-10.5L20.4 31l4.8-13.5 3 3.5H36"
            stroke={isOffline ? '#788196' : `url(#grad_${uid})`}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={isWorking ? '9 5' : 'none'}
            style={{
              animation: isWorking ? 'waveFlow 1.1s linear infinite' : 'none',
              filter: isOffline ? 'none' : `drop-shadow(0 0 4px ${theme.c1}66)`
            }}
          />

          {!isOffline && (
            <circle
              cx="20.4"
              cy="31"
              r="1.9"
              fill={theme.c1}
              style={{ opacity: isWorking ? 0.95 : 0.6 }}
            >
              {isWorking && (
                <animate
                  attributeName="r"
                  values="1.5;2.8;1.5"
                  dur="1.2s"
                  repeatCount="indefinite"
                />
              )}
            </circle>
          )}
        </svg>

        {showStatus && (
          <span
            className="absolute rounded-full"
            style={{
              width: `${cfg.dotSize}px`,
              height: `${cfg.dotSize}px`,
              right: `-${Math.round(cfg.dotSize / 4)}px`,
              bottom: `-${Math.round(cfg.dotSize / 4)}px`,
              backgroundColor: theme.dot,
              border: '1.5px solid var(--bg-primary)',
              animation: isOffline ? 'none' : 'dotPulse 1.8s infinite',
              zIndex: 10
            }}
          />
        )}
      </div>

      {showLabel && (
        <span className={`font-mono text-xs font-semibold ${theme.textClass}`}>
          {theme.label}
        </span>
      )}
    </div>
  );
};
