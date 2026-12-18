import { Link } from 'react-router-dom';

interface LogoProps {
  variant?: 'dark' | 'light';
  compact?: boolean;
}

/** LaunchPad brand mark: gradient tile with a paper-plane rocket + wordmark. */
export function Logo({ variant = 'dark', compact = false }: LogoProps) {
  return (
    <Link to="/" className={`lp-logo lp-logo--${variant}`} aria-label="LaunchPad home">
      <span className="lp-logo__mark" aria-hidden="true">
        <svg viewBox="0 0 40 40" width="34" height="34" role="img">
          <defs>
            <linearGradient id="lp-logo-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#6366F1" />
              <stop offset="0.55" stopColor="#7C3AED" />
              <stop offset="1" stopColor="#EC4899" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" rx="11" fill="url(#lp-logo-grad)" />
          <path d="M11.5 28.5c1.3-5.6 4.4-9.4 9.4-11.9 2.5-1.2 5-1.9 7.6-1.9 0 2.5-.6 5.1-1.9 7.6-2.5 5-6.3 8.1-11.9 9.4l-3.2-3.2Z" fill="#fff" />
          <circle cx="23.7" cy="16.3" r="2" fill="#4F46E5" />
          <path d="M10.2 23.4c-1.9 0-3.2 1.3-3.2 3.8 2.5 0 3.8-1.3 3.8-3.2l-.6-.6Z" fill="#FDBA74" />
          <path d="M16.8 29.7c0 1.9-1.3 3.2-3.8 3.2 0-2.5 1.3-3.8 3.2-3.8l.6.6Z" fill="#FDBA74" />
        </svg>
      </span>
      {!compact && (
        <span className="lp-logo__text">
          Launch<span>Pad</span>
        </span>
      )}
    </Link>
  );
}
