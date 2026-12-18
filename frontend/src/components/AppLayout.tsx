import { useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { App as AntdApp, Button, Drawer, Dropdown, type MenuProps } from 'antd';
import {
  DashboardOutlined,
  GithubOutlined,
  LogoutOutlined,
  MenuOutlined,
  PlusOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useAuth } from '../context/AuthContext';
import { GITHUB_REPO_URL } from '../config';
import { Logo } from './Logo';
import { UserAvatar } from './UserAvatar';

const navClass = ({ isActive }: { isActive: boolean }) => `lp-nav__link${isActive ? ' is-active' : ''}`;

/** Public shell: sticky glass header, page content and footer. */
export function AppLayout({ children }: { children?: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { message } = AntdApp.useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const closeDrawer = () => setDrawerOpen(false);

  const handleLogout = async () => {
    closeDrawer();
    await logout();
    message.success('You have been signed out.');
    navigate('/');
  };

  const accountMenu: MenuProps = {
    items: [
      { key: 'profile', icon: <UserOutlined />, label: 'My profile' },
      { key: 'dashboard', icon: <DashboardOutlined />, label: 'My dashboard' },
      ...(user?.role === 'admin' ? [{ key: 'admin', icon: <SafetyCertificateOutlined />, label: 'Admin console' }] : []),
      { type: 'divider' as const },
      { key: 'logout', icon: <LogoutOutlined />, label: 'Log out', danger: true },
    ],
    onClick: async ({ key }) => {
      if (key === 'profile') navigate('/profile');
      if (key === 'dashboard') navigate('/dashboard');
      if (key === 'admin') navigate('/admin');
      if (key === 'logout') await handleLogout();
    },
  };

  const startProject = () => {
    closeDrawer();
    navigate(user ? '/projects/new' : '/login', { state: user ? undefined : { from: { pathname: '/projects/new' } } });
  };

  return (
    <div className="lp-shell">
      <header className="lp-header">
        <div className="lp-container lp-header__inner">
          <Logo />
          <nav className="lp-nav" aria-label="Primary navigation">
            <NavLink end to="/" className={navClass}>
              Home
            </NavLink>
            <NavLink to="/explore" className={navClass}>
              Explore
            </NavLink>
            {user && (
              <NavLink to="/dashboard" className={navClass}>
                Dashboard
              </NavLink>
            )}
            {user?.role === 'admin' && (
              <NavLink to="/admin" className={navClass}>
                Admin
              </NavLink>
            )}
          </nav>

          <div className="lp-header__actions">
            {user ? (
              <>
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={() => navigate('/projects/new')}
                  className="lp-btn-gradient"
                >
                  Start a project
                </Button>
                <Dropdown menu={accountMenu} trigger={['click']} placement="bottomRight">
                  <button type="button" className="lp-user-chip" aria-label="Account menu">
                    <UserAvatar name={user.name} src={user.avatarUrl} size={34} />
                    <span className="lp-user-chip__name">{user.name.split(' ')[0]}</span>
                  </button>
                </Dropdown>
              </>
            ) : (
              <>
                <Button
                  type="text"
                  onClick={() => navigate('/login', { state: { from: location } })}
                  className="lp-header__login"
                >
                  Log in
                </Button>
                <Button type="primary" onClick={() => navigate('/register')} className="lp-btn-gradient">
                  Get started
                </Button>
              </>
            )}
          </div>

          <Button
            className="lp-burger"
            type="text"
            icon={<MenuOutlined style={{ fontSize: 20 }} />}
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
          />
        </div>
      </header>

      <main className="lp-main">{children ?? <Outlet />}</main>

      <footer className="lp-footer">
        <div className="lp-container">
          <div className="lp-footer__top">
            <div className="lp-footer__brand">
              <Logo variant="light" />
              <p>Turn campus ideas into launched ventures. Publish your project, build your team, track milestones and ship with confidence.</p>
              <span className="lp-footer__badge">CST 2026 · Group 14 · Software Project Training</span>
            </div>
            <div className="lp-footer__cols">
              <div>
                <h4>Platform</h4>
                <Link to="/explore">Explore projects</Link>
                <Link to="/projects/new">Start a project</Link>
                <Link to="/dashboard">My dashboard</Link>
                <Link to="/admin">Admin console</Link>
              </div>
              <div>
                <h4>Account</h4>
                <Link to="/login">Sign in</Link>
                <Link to="/register">Create account</Link>
                <Link to="/profile">My profile</Link>
                <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer noopener">
                  <GithubOutlined /> Source code
                </a>
              </div>
              <div>
                <h4>Built with</h4>
                <span>React 18 + TypeScript</span>
                <span>Ant Design 5</span>
                <span>Cloudflare Pages &amp; Functions</span>
                <span>Cloudflare D1 (SQLite)</span>
              </div>
            </div>
          </div>
          <div className="lp-footer__bottom">
            <span>© 2026 LaunchPad. Built for Software Project Training.</span>
            <span>TypeScript everywhere · Edge-first on Cloudflare</span>
          </div>
        </div>
      </footer>

      <Drawer
        title={<Logo />}
        placement="right"
        open={drawerOpen}
        onClose={closeDrawer}
        width={300}
        className="lp-drawer"
      >
        <nav className="lp-drawer__nav" aria-label="Mobile navigation">
          <NavLink end to="/" className={navClass} onClick={closeDrawer}>
            Home
          </NavLink>
          <NavLink to="/explore" className={navClass} onClick={closeDrawer}>
            Explore projects
          </NavLink>
          {user && (
            <NavLink to="/dashboard" className={navClass} onClick={closeDrawer}>
              My dashboard
            </NavLink>
          )}
          {user && (
            <NavLink to="/profile" className={navClass} onClick={closeDrawer}>
              My profile
            </NavLink>
          )}
          {user?.role === 'admin' && (
            <NavLink to="/admin" className={navClass} onClick={closeDrawer}>
              Admin console
            </NavLink>
          )}
        </nav>
        <div className="lp-drawer__actions">
          {user ? (
            <>
              <Button type="primary" size="large" block icon={<PlusOutlined />} onClick={startProject}>
                Start a project
              </Button>
              <Button size="large" block icon={<LogoutOutlined />} onClick={handleLogout}>
                Log out
              </Button>
            </>
          ) : (
            <>
              <Button type="primary" size="large" block onClick={() => { closeDrawer(); navigate('/register'); }}>
                Get started
              </Button>
              <Button size="large" block onClick={() => { closeDrawer(); navigate('/login'); }}>
                Log in
              </Button>
            </>
          )}
        </div>
      </Drawer>
    </div>
  );
}
