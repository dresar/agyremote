import React from 'react';
import type { ExecutionStep } from '../../services/transcript.ts';
import { ActivityTimeline } from './ActivityTimeline.tsx';

interface AgentExecutionViewProps {
  duration?: string;
  thinking?: string;
  steps: ExecutionStep[];
  isLive?: boolean;
}

export const AgentExecutionView: React.FC<AgentExecutionViewProps> = ({
  duration = '1s',
  thinking,
  steps = [],
  isLive = false
}) => {
  return (
    <ActivityTimeline
      duration={duration}
      thinking={thinking}
      steps={steps}
      isLive={isLive}
    />
  );
};
