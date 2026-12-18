import { Avatar } from 'antd';
import { avatarColor, initials } from '../utils/format';

interface UserAvatarProps {
  name: string;
  src?: string | null;
  size?: number;
  className?: string;
}

/** Avatar that falls back to deterministic coloured initials when there is no image. */
export function UserAvatar({ name, src, size = 40, className }: UserAvatarProps) {
  return (
    <Avatar
      size={size}
      src={src || undefined}
      className={className}
      style={{ backgroundColor: src ? undefined : avatarColor(name), color: '#fff', fontWeight: 700, flexShrink: 0, fontSize: Math.max(12, Math.round(size * 0.36)) }}
    >
      {initials(name)}
    </Avatar>
  );
}
