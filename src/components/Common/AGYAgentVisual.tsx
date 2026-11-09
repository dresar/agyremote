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

export interface AGYAgentVisualProps {
  state?: AGYAgentState | string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showLabel?: boolean;
  showStatus?: boolean;
  className?: string;
}

const sizeConfig: Record<string, { size: number; radius: number; svgSize: number; dotSize: number }> = {
  sm: { size: 36, radius: 12, svgSize: 26, dotSize: 7 },
  md: { size: 50, radius: 16, svgSize: 36, dotSize: 9 },
  lg: { size: 58, radius: 19, svgSize: 42, dotSize: 10 },
  xl: { size: 72, radius: 24, svgSize: 52, dotSize: 12 }
};

const stateLabels: Record<string, { label: string; textClass: string }> = {
  idle: { label: 'Online', textClass: 'text-blue-400' },
  online: { label: 'Online', textClass: 'text-blue-400' },
  thinking: { label: 'Thinking', textClass: 'text-indigo-300' },
  working: { label: 'Working', textClass: 'text-cyan-300' },
  tool_executing: { label: 'Executing', textClass: 'text-amber-300' },
  waiting: { label: 'Waiting', textClass: 'text-amber-400' },
  completed: { label: 'Completed', textClass: 'text-emerald-400' },
  failed: { label: 'Failed', textClass: 'text-rose-400' },
  stopped: { label: 'Stopped', textClass: 'text-zinc-400' },
  offline: { label: 'Offline', textClass: 'text-zinc-500' }
};

export const AGYAgentVisual: React.FC<AGYAgentVisualProps> = ({
  state = 'idle',
  size = 'md',
  showLabel = false,
  showStatus = false,
  className = ''
}) => {
  const normState = String(state).toLowerCase();
  const cfg = sizeConfig[size] || sizeConfig.md;
  const labelInfo = stateLabels[normState] || stateLabels.idle;

  const isOffline = normState === 'offline' || normState === 'stopped';
  const isWorking = normState === 'working' || normState === 'tool_executing' || normState === 'thinking';

  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <style>{`
        @keyframes waveFlow {
          to {
            stroke-dashoffset: -28;
          }
        }
        @keyframes rotate {
          to {
            transform: rotate(360deg);
          }
        }
        @keyframes halo {
          0% {
            transform: scale(0.92);
            opacity: 0.7;
          }
          100% {
            transform: scale(1.28);
            opacity: 0;
          }
        }
        @keyframes dotPulse {
          0% {
            box-shadow: 0 0 0 0 rgba(0, 214, 160, 0.48);
          }
          70% {
            box-shadow: 0 0 0 7px rgba(0, 214, 160, 0);
          }
          100% {
            box-shadow: 0 0 0 0 rgba(0, 214, 160, 0);
          }
        }
        @keyframes breathe {
          0%, 100% {
            transform: scale(0.98);
            opacity: 0.25;
          }
          50% {
            transform: scale(1.09);
            opacity: 0.65;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .agy-core-ring,
          .agy-wave-path,
          .agy-halo,
          .agy-live-dot {
            animation: none !important;
          }
        }
      `}</style>

      <div
        className="relative flex items-center justify-center shrink-0"
        style={{
          width: `${cfg.size}px`,
          height: `${cfg.size}px`,
          borderRadius: `${cfg.radius}px`,
          border: isOffline ? '1px solid rgba(120, 129, 150, 0.48)' : '1px solid rgba(57, 136, 255, 0.48)',
          background: isOffline
            ? 'linear-gradient(145deg, rgba(120, 129, 150, 0.15), rgba(19, 28, 54, 0.8))'
            : 'linear-gradient(145deg, rgba(29, 83, 166, 0.3), rgba(19, 28, 54, 0.8))',
          boxShadow: isOffline ? 'none' : '0 4px 16px rgba(10, 25, 55, 0.4)'
        }}
      >
        {!isOffline && (
          <>
            <span
              className="agy-halo pointer-events-none absolute inset-0"
              style={{
                borderRadius: `${cfg.radius}px`,
                border: '1px solid rgba(57, 136, 255, 0.28)',
                animation: isWorking
                  ? 'halo 2.8s linear infinite'
                  : 'breathe 2.8s ease-in-out infinite'
              }}
            />
            <span
              className="agy-halo pointer-events-none absolute inset-0"
              style={{
                borderRadius: `${cfg.radius}px`,
                border: '1px solid rgba(57, 136, 255, 0.28)',
                animation: isWorking
                  ? 'halo 2.8s linear 1.4s infinite'
                  : 'breathe 2.8s ease-in-out 1.4s infinite',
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
          <circle
            className="agy-core-ring"
            cx="20"
            cy="20"
            r="15"
            stroke={isOffline ? '#788196' : 'rgba(57, 136, 255, 0.65)'}
            strokeWidth="1.5"
            strokeDasharray={isOffline ? 'none' : '2 5'}
            style={{
              transformOrigin: '20px 20px',
              animation: isOffline ? 'none' : 'rotate 8s linear infinite'
            }}
          />
          <path
            className="agy-wave-path"
            d="M4 21h6l4-11 7 21 5-14 3 4h7"
            stroke={isOffline ? '#788196' : '#3988ff'}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={isWorking ? '9 5' : 'none'}
            style={{
              animation: isWorking ? 'waveFlow 1.2s linear infinite' : 'none'
            }}
          />
        </svg>

        {showStatus && (
          <span
            className="agy-live-dot absolute rounded-full"
            style={{
              width: `${cfg.dotSize}px`,
              height: `${cfg.dotSize}px`,
              right: `-${Math.round(cfg.dotSize / 4)}px`,
              bottom: `-${Math.round(cfg.dotSize / 4)}px`,
              backgroundColor: isOffline ? '#788196' : '#00d6a0',
              border: '1.5px solid #0c0d0e',
              animation: isOffline ? 'none' : 'dotPulse 1.8s infinite',
              zIndex: 10
            }}
          />
        )}
      </div>

      {showLabel && (
        <span className={`font-mono text-xs font-semibold ${labelInfo.textClass}`}>
          {labelInfo.label}
        </span>
      )}
    </div>
  );
};
