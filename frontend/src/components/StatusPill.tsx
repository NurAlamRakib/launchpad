import type { CSSProperties, ReactNode } from 'react';
import type { MilestoneStatus, ProjectStatus, RequestStatus } from '../types';
import { MILESTONE_STATUS, PROJECT_STATUS, REQUEST_STATUS } from '../utils/format';

interface PillProps {
  label: ReactNode;
  color: string;
  bg: string;
  dot?: string;
  style?: CSSProperties;
  className?: string;
}

export function Pill({ label, color, bg, dot, style, className }: PillProps) {
  return (
    <span className={`lp-pill${className ? ` ${className}` : ''}`} style={{ color, backgroundColor: bg, ...style }}>
      {dot && <span className="lp-pill__dot" style={{ backgroundColor: dot }} />}
      {label}
    </span>
  );
}

export function ProjectStatusPill({ status }: { status: ProjectStatus }) {
  const meta = PROJECT_STATUS[status];
  return <Pill label={meta.label} color={meta.color} bg={meta.bg} dot={meta.dot} />;
}

export function MilestoneStatusPill({ status }: { status: MilestoneStatus }) {
  const meta = MILESTONE_STATUS[status];
  return <Pill label={meta.label} color={meta.color} bg={meta.bg} />;
}

export function RequestStatusPill({ status }: { status: RequestStatus }) {
  const meta = REQUEST_STATUS[status];
  return <Pill label={meta.label} color={meta.color} bg={meta.bg} />;
}
