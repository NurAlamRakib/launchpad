import {
  AppstoreOutlined,
  BankOutlined,
  EnvironmentOutlined,
  GlobalOutlined,
  HeartOutlined,
  MobileOutlined,
  ReadOutlined,
  RobotOutlined,
  RocketOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import type { ComponentType, CSSProperties } from 'react';

const ICONS: Record<string, ComponentType<{ style?: CSSProperties; className?: string }>> = {
  'ai-data': RobotOutlined,
  'web-mobile': MobileOutlined,
  sustainability: EnvironmentOutlined,
  edtech: ReadOutlined,
  'health-wellbeing': HeartOutlined,
  fintech: BankOutlined,
  'campus-life': TeamOutlined,
  'social-impact': GlobalOutlined,
  'career-growth': RocketOutlined,
};

interface CategoryIconProps {
  slug?: string;
  style?: CSSProperties;
  className?: string;
}

/** Icon per category slug with a safe generic fallback for custom categories. */
export function CategoryIcon({ slug, style, className }: CategoryIconProps) {
  const Icon = (slug && ICONS[slug]) || AppstoreOutlined;
  return <Icon style={style} className={className} />;
}
