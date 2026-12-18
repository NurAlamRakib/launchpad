import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { App as AntdApp, Button, Menu } from 'antd';
import {
  AppstoreOutlined,
  ArrowLeftOutlined,
  LogoutOutlined,
  PieChartOutlined,
  ProjectOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { useAuth } from '../context/AuthContext';
import { Logo } from './Logo';
import { UserAvatar } from './UserAvatar';

const TITLES: Record<string, { title: string; subtitle: string }> = {
  '/admin': { title: 'Overview', subtitle: 'Platform health, growth signals and recent activity.' },
  '/admin/users': { title: 'Users', subtitle: 'Search accounts, change roles and suspend or reactivate access.' },
  '/admin/projects': { title: 'Projects', subtitle: 'Moderate the catalogue and choose which ventures get featured.' },
  '/admin/categories': { title: 'Categories', subtitle: 'Curate the domains students can publish their projects in.' },
};

/** Admin console shell with a persistent sidebar on desktop and a horizontal menu on small screens. */
export function AdminLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { message } = AntdApp.useApp();

  const meta = TITLES[location.pathname] ?? TITLES['/admin']!;
  const selected = Object.keys(TITLES).find((key) => key !== '/admin' && location.pathname.startsWith(key)) ?? '/admin';

  const items = [
    { key: '/admin', icon: <PieChartOutlined />, label: <Link to="/admin">Overview</Link> },
    { key: '/admin/users', icon: <TeamOutlined />, label: <Link to="/admin/users">Users</Link> },
    { key: '/admin/projects', icon: <ProjectOutlined />, label: <Link to="/admin/projects">Projects</Link> },
    { key: '/admin/categories', icon: <AppstoreOutlined />, label: <Link to="/admin/categories">Categories</Link> },
  ];

  const handleLogout = async () => {
    await logout();
    message.success('You have been signed out.');
    navigate('/');
  };

  return (
    <div className="lp-admin">
      <aside className="lp-admin__side">
        <div className="lp-admin__brand">
          <Logo />
          <span className="lp-admin__eyebrow">Admin console</span>
        </div>
        <Menu mode="inline" selectedKeys={[selected]} items={items} className="lp-admin__menu" />
        <div className="lp-admin__side-foot">
          <Link to="/" className="lp-admin__back">
            <ArrowLeftOutlined /> Back to LaunchPad
          </Link>
          {user && (
            <div className="lp-admin__me">
              <UserAvatar name={user.name} src={user.avatarUrl} size={38} />
              <div>
                <strong>{user.name}</strong>
                <span>{user.email}</span>
              </div>
              <Button type="text" icon={<LogoutOutlined />} onClick={handleLogout} aria-label="Log out" />
            </div>
          )}
        </div>
      </aside>

      <div className="lp-admin__main">
        <header className="lp-admin__top">
          <div>
            <h1>{meta.title}</h1>
            <p>{meta.subtitle}</p>
          </div>
          <Button onClick={() => navigate('/')} icon={<ArrowLeftOutlined />} className="lp-admin__site-btn">
            View site
          </Button>
        </header>
        <div className="lp-admin__content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
