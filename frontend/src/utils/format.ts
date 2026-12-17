import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import type { MilestoneStatus, ProjectStatus, RequestStatus } from '../types';

dayjs.extend(relativeTime);

export function formatDate(value?: string | null, withTime = false): string {
  if (!value) return '—';
  const d = dayjs(value);
  if (!d.isValid()) return '—';
  return withTime ? d.format('MMM D, YYYY · HH:mm') : d.format('MMM D, YYYY');
}

export function formatDateOnly(value?: string | null): string {
  if (!value) return 'No due date';
  const d = dayjs(value);
  return d.isValid() ? d.format('MMM D, YYYY') : value;
}

export function timeAgo(value?: string | null): string {
  if (!value) return '';
  const d = dayjs(value);
  return d.isValid() ? d.fromNow() : '';
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return (parts[0] as string).slice(0, 2).toUpperCase();
  return `${(parts[0] as string)[0] ?? ''}${(parts[parts.length - 1] as string)[0] ?? ''}`.toUpperCase();
}

const AVATAR_COLORS = ['#4F46E5', '#0EA5E9', '#0D9488', '#D97706', '#DB2777', '#7C3AED', '#DC2626', '#059669', '#2563EB', '#C026D3'];

export function avatarColor(seed: string | number): string {
  const text = String(seed);
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length] as string;
}

/** Darken (percent < 0) or lighten (percent > 0) a #RRGGBB colour. */
export function shadeColor(hex: string, percent: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const amt = Math.round(2.55 * percent);
  const r = Math.max(0, Math.min(255, (num >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 0x00ff) + amt));
  const b = Math.max(0, Math.min(255, (num & 0x0000ff) + amt));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export function rgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(79, 70, 229, ${alpha})`;
  const num = parseInt(clean, 16);
  return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
}

export function categoryGradient(color: string): string {
  const dark = shadeColor(color, -38);
  const light = shadeColor(color, 8);
  return `linear-gradient(135deg, ${light} 0%, ${color} 45%, ${dark} 100%)`;
}

export const PROJECT_STATUS: Record<ProjectStatus, { label: string; color: string; bg: string; dot: string }> = {
  idea: { label: 'Idea', color: '#92400E', bg: '#FEF3C7', dot: '#F59E0B' },
  building: { label: 'Building', color: '#3730A3', bg: '#E0E7FF', dot: '#4F46E5' },
  launched: { label: 'Launched', color: '#065F46', bg: '#D1FAE5', dot: '#10B981' },
  archived: { label: 'Archived', color: '#475569', bg: '#E2E8F0', dot: '#64748B' },
};

export const MILESTONE_STATUS: Record<MilestoneStatus, { label: string; color: string; bg: string }> = {
  planned: { label: 'Planned', color: '#475569', bg: '#EEF2F7' },
  in_progress: { label: 'In progress', color: '#1D4ED8', bg: '#DBEAFE' },
  completed: { label: 'Completed', color: '#047857', bg: '#D1FAE5' },
};

export const REQUEST_STATUS: Record<RequestStatus, { label: string; color: string; bg: string }> = {
  pending: { label: 'Pending', color: '#92400E', bg: '#FEF3C7' },
  accepted: { label: 'Accepted', color: '#065F46', bg: '#D1FAE5' },
  rejected: { label: 'Rejected', color: '#991B1B', bg: '#FEE2E2' },
  withdrawn: { label: 'Withdrawn', color: '#475569', bg: '#E2E8F0' },
};

export const CATEGORY_ICON_KEYS: Record<string, string> = {
  'ai-data': 'ai',
  'web-mobile': 'web',
  sustainability: 'leaf',
  edtech: 'book',
  'health-wellbeing': 'heart',
  fintech: 'bank',
  'career-growth': 'rocket',
  'campus-life': 'team',
  'social-impact': 'globe',
};
