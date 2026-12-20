import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { App as AntdApp, Button, Skeleton } from 'antd';
import {
  AppstoreOutlined,
  BookOutlined,
  ClockCircleOutlined,
  DownloadOutlined,
  FlagOutlined,
  MessageOutlined,
  ProjectOutlined,
  ReloadOutlined,
  StarFilled,
  TeamOutlined,
  ThunderboltOutlined,
  UserAddOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as ReTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { adminApi } from '../../api';
import { getErrorMessage } from '../../api/client';
import type { AdminStats } from '../../types';
import { PROJECT_STATUS, formatDate, timeAgo } from '../../utils/format';
import { ErrorState } from '../../components/States';

function activityIcon(action: string) {
  if (action.startsWith('project')) return <ProjectOutlined />;
  if (action.startsWith('request')) return <UserAddOutlined />;
  if (action.startsWith('feedback')) return <MessageOutlined />;
  if (action.startsWith('category')) return <AppstoreOutlined />;
  if (action.startsWith('milestone')) return <FlagOutlined />;
  if (action.startsWith('admin') || action.startsWith('user')) return <UserOutlined />;
  return <ThunderboltOutlined />;
}

export function AdminOverviewPage() {
  const { message } = AntdApp.useApp();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await adminApi.stats();
      setStats(result.data);
    } catch (err) {
      setError(getErrorMessage(err, 'We could not load the admin analytics.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleExport = async () => {
    setExporting(true);
    try {
      await adminApi.exportProjectsCsv();
      message.success('Projects exported as a CSV file.');
    } catch (err) {
      message.error(getErrorMessage(err, 'The CSV export failed.'));
    } finally {
      setExporting(false);
    }
  };

  if (error) {
    return <ErrorState title="Analytics are unavailable" message={error} onRetry={() => void load()} />;
  }

  if (loading || !stats) {
    return (
      <div className="lp-admin-overview">
        <div className="lp-stat-grid">
          {[0, 1, 2, 3].map((item) => (
            <div className="lp-stat-card" key={item}>
              <Skeleton active paragraph={{ rows: 2 }} />
            </div>
          ))}
        </div>
        <div className="lp-admin-charts">
          <div className="lp-panel">
            <Skeleton active paragraph={{ rows: 7 }} />
          </div>
          <div className="lp-panel">
            <Skeleton active paragraph={{ rows: 7 }} />
          </div>
        </div>
      </div>
    );
  }

  const { totals } = stats;
  const cards = [
    {
      icon: <TeamOutlined />,
      tone: 'indigo',
      value: totals.users,
      label: 'Registered users',
      sub: `${totals.students} students · ${totals.admins} admins${totals.suspendedUsers > 0 ? ` · ${totals.suspendedUsers} suspended` : ''}`,
    },
    {
      icon: <ProjectOutlined />,
      tone: 'sky',
      value: totals.projects,
      label: 'Projects on LaunchPad',
      sub: `${totals.launched} launched · ${totals.categories} categories`,
    },
    {
      icon: <ClockCircleOutlined />,
      tone: 'amber',
      value: totals.pendingRequests,
      label: 'Pending join requests',
      sub: `${totals.bookmarks} bookmarks saved by students`,
    },
    {
      icon: <MessageOutlined />,
      tone: 'pink',
      value: totals.feedback,
      label: 'Reviews written',
      sub: `${totals.completedMilestones} of ${totals.milestones} milestones completed`,
    },
  ];

  const statusData = stats.projectsByStatus.map((item) => ({
    status: item.status,
    label: PROJECT_STATUS[item.status]?.label ?? item.status,
    color: PROJECT_STATUS[item.status]?.dot ?? '#94A3B8',
    count: item.count,
  }));

  return (
    <div className="lp-admin-overview">
      <div className="lp-admin-toolbar">
        <div>
          <strong>Platform snapshot</strong>
          <span>Live data from D1 · refreshed {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        <div className="lp-admin-toolbar__actions">
          <Button icon={<ReloadOutlined />} onClick={() => void load()}>
            Refresh
          </Button>
          <Button type="primary" icon={<DownloadOutlined />} loading={exporting} onClick={() => void handleExport()} className="lp-btn-gradient" data-testid="export-csv-button">
            Export projects CSV
          </Button>
        </div>
      </div>

      <div className="lp-stat-grid">
        {cards.map((card) => (
          <div key={card.label} className="lp-stat-card">
            <span className={`lp-stat-card__icon lp-stat-card__icon--${card.tone}`}>{card.icon}</span>
            <strong className="lp-stat-card__value">{card.value}</strong>
            <span className="lp-stat-card__label">{card.label}</span>
            <span className="lp-stat-card__sub">{card.sub}</span>
          </div>
        ))}
      </div>

      <div className="lp-admin-charts">
        <section className="lp-panel">
          <div className="lp-panel__head">
            <div>
              <h2>Projects by category</h2>
              <p>Where student teams are building right now.</p>
            </div>
          </div>
          <div className="lp-chart">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={stats.projectsByCategory} layout="vertical" margin={{ top: 4, right: 28, bottom: 4, left: 8 }}>
                <CartesianGrid horizontal={false} stroke="#ECEBF5" strokeDasharray="3 3" />
                <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#6B6A8A' }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={126}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 12, fill: '#3C3A5E', fontWeight: 600 }}
                />
                <ReTooltip cursor={{ fill: 'rgba(79,70,229,0.05)' }} contentStyle={{ borderRadius: 12, border: '1px solid #ECEBF5', boxShadow: '0 12px 30px rgba(23,18,74,0.12)' }} />
                <Bar dataKey="count" name="Projects" radius={[0, 8, 8, 0]} barSize={16} isAnimationActive={false}>
                  {stats.projectsByCategory.map((entry) => (
                    <Cell key={entry.id} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lp-panel">
          <div className="lp-panel__head">
            <div>
              <h2>Projects by status</h2>
              <p>Idea → building → launched pipeline.</p>
            </div>
          </div>
          <div className="lp-donut">
            <div className="lp-donut__chart">
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={statusData} dataKey="count" nameKey="label" innerRadius={62} outerRadius={94} paddingAngle={3} stroke="none" isAnimationActive={false}>
                    {statusData.map((entry) => (
                      <Cell key={entry.status} fill={entry.color} />
                    ))}
                  </Pie>
                  <ReTooltip contentStyle={{ borderRadius: 12, border: '1px solid #ECEBF5', boxShadow: '0 12px 30px rgba(23,18,74,0.12)' }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="lp-donut__center">
                <strong>{totals.projects}</strong>
                <span>projects</span>
              </div>
            </div>
            <ul className="lp-donut__legend">
              {statusData.map((item) => (
                <li key={item.status}>
                  <span className="lp-donut__dot" style={{ backgroundColor: item.color }} />
                  <span>{item.label}</span>
                  <strong>{item.count}</strong>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      <div className="lp-admin-lists">
        <section className="lp-panel">
          <div className="lp-panel__head">
            <div>
              <h2>
                <StarFilled /> Most bookmarked projects
              </h2>
              <p>The ventures students are saving for later.</p>
            </div>
          </div>
          {stats.topProjects.length === 0 ? (
            <p className="lp-muted">No projects yet.</p>
          ) : (
            <ol className="lp-top-list">
              {stats.topProjects.map((project, index) => (
                <li key={project.id}>
                  <span className={`lp-top-list__rank${index < 3 ? ' is-top' : ''}`}>{index + 1}</span>
                  <div className="lp-top-list__info">
                    <Link to={`/projects/${project.id}`}>{project.title}</Link>
                    <span>by {project.ownerName}</span>
                  </div>
                  <div className="lp-top-list__meta">
                    <span>
                      <BookOutlined /> {project.bookmarkCount}
                    </span>
                    <span>
                      <MessageOutlined /> {project.feedbackCount}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="lp-panel">
          <div className="lp-panel__head">
            <div>
              <h2>Recent activity</h2>
              <p>The latest audit-trail entries across LaunchPad.</p>
            </div>
          </div>
          <ul className="lp-activity-list">
            {stats.recentActivity.map((item) => (
              <li key={item.id}>
                <span className="lp-activity-list__icon">{activityIcon(item.action)}</span>
                <div className="lp-activity-list__body">
                  <strong>{item.summary || item.action}</strong>
                  <span>
                    {item.userName ?? 'System'} · <time title={formatDate(item.createdAt, true)}>{timeAgo(item.createdAt)}</time>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
