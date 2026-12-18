import type { ReactNode } from 'react';
import { CheckCircleFilled } from '@ant-design/icons';
import { Logo } from './Logo';

interface AuthPanelProps {
  kicker: string;
  title: ReactNode;
  text: string;
  bullets: string[];
}

/** Brand-side half of the login / register split screen. */
export function AuthPanel({ kicker, title, text, bullets }: AuthPanelProps) {
  return (
    <aside className="auth-brand">
      <div className="auth-brand__orb auth-brand__orb--a" aria-hidden="true" />
      <div className="auth-brand__orb auth-brand__orb--b" aria-hidden="true" />
      <div className="auth-brand__top">
        <Logo variant="light" />
        <span className="auth-brand__tag">CST 2026 · Group 14</span>
      </div>

      <div className="auth-brand__body">
        <span className="lp-kicker lp-kicker--light">{kicker}</span>
        <h2>{title}</h2>
        <p>{text}</p>
        <ul>
          {bullets.map((bullet) => (
            <li key={bullet}>
              <CheckCircleFilled /> {bullet}
            </li>
          ))}
        </ul>
      </div>

      <div className="auth-brand__flow" aria-hidden="true">
        <span>Idea</span>
        <i />
        <span>Team</span>
        <i />
        <span>Milestones</span>
        <i />
        <span className="is-active">Launch</span>
      </div>
    </aside>
  );
}
