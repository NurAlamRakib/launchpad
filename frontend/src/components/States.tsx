import { Button, Empty, Result, Skeleton, Spin } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import type { ReactNode } from 'react';

export function PageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="lp-page-loader" role="status" aria-live="polite">
      <Spin size="large" />
      <span>{label}</span>
    </div>
  );
}

export function InlineLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="lp-inline-loader" role="status" aria-live="polite">
      <Spin />
      <span>{label}</span>
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  compact?: boolean;
}

/** Friendly error panel with a retry action - never leaves the user on a blank screen. */
export function ErrorState({ title = 'We could not load this', message, onRetry, compact = false }: ErrorStateProps) {
  if (compact) {
    return (
      <div className="lp-error-inline" role="alert">
        <div>
          <strong>{title}</strong>
          <p>{message}</p>
        </div>
        {onRetry && (
          <Button icon={<ReloadOutlined />} onClick={onRetry}>
            Try again
          </Button>
        )}
      </div>
    );
  }
  return (
    <div className="lp-state-card" role="alert">
      <Result
        status="warning"
        title={title}
        subTitle={message}
        extra={
          onRetry ? (
            <Button type="primary" icon={<ReloadOutlined />} onClick={onRetry}>
              Try again
            </Button>
          ) : undefined
        }
      />
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}

export function EmptyState({ title, description, action, icon }: EmptyStateProps) {
  return (
    <div className="lp-state-card lp-empty">
      {icon ? (
        <div className="lp-empty__icon">{icon}</div>
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={false} />
      )}
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action && <div className="lp-empty__action">{action}</div>}
    </div>
  );
}

export function CardSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="lp-card-grid" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div className="lp-skeleton-card" key={index}>
          <Skeleton active paragraph={{ rows: 4 }} />
        </div>
      ))}
    </div>
  );
}
