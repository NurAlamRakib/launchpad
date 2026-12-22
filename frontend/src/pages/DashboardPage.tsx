import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { App as AntdApp, Button, Popconfirm, Skeleton, Tabs } from 'antd';
import {
  ArrowRightOutlined,
  BookOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
  ProjectOutlined,
  RocketOutlined,
  SendOutlined,
} from '@ant-design/icons';
import { projectApi, requestApi, userApi } from '../api';
import { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { MyRequest, ProjectCardData } from '../types';
import {
  REQUEST_STATUS,
  categoryGradient,
  formatDate,
  timeAgo,
} from '../utils/format';
import { CategoryIcon } from '../components/CategoryIcon';
import { ProjectCard } from '../components/ProjectCard';
import { EmptyState, ErrorState } from '../components/States';
import { ProjectStatusPill, RequestStatusPill } from '../components/StatusPill';

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { message } = AntdApp.useApp();

  const [myProjects, setMyProjects] = useState<ProjectCardData[]>([]);
  const [myRequests, setMyRequests] = useState<MyRequest[]>([]);
  const [bookmarks, setBookmarks] = useState<ProjectCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  // Controlled so that reloading data after an action (e.g. withdrawing an application) keeps the user on the same tab.
  const [activeTab, setActiveTab] = useState('projects');

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [projectsRes, requestsRes, bookmarksRes] = await Promise.all([
        projectApi.list({ ownerId: user.id, limit: 50, sort: 'newest' }),
        userApi.myRequests(),
        userApi.bookmarks(),
      ]);
      setMyProjects(projectsRes.data);
      setMyRequests(requestsRes.data);
      setBookmarks(bookmarksRes.data);
    } catch (err) {
      setError(getErrorMessage(err, 'We could not load your dashboard.'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDeleteProject = async (project: ProjectCardData) => {
    setBusyId(project.id);
    try {
      await projectApi.remove(project.id);
      message.success(`“${project.title}” was deleted.`);
      await load();
    } catch (err) {
      message.error(getErrorMessage(err, 'The project could not be deleted.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleWithdraw = async (request: MyRequest) => {
    setBusyId(request.id);
    try {
      await requestApi.withdraw(request.id);
      message.success('Application withdrawn.');
      await load();
    } catch (err) {
      message.error(getErrorMessage(err, 'The application could not be withdrawn.'));
    } finally {
      setBusyId(null);
    }
  };

  if (!user) return null;

  const launchedCount = myProjects.filter((project) => project.status === 'launched').length;
  const pendingCount = myRequests.filter((request) => request.status === 'pending').length;
  const completedMilestones = myProjects.reduce((sum, project) => sum + project.milestoneCompleted, 0);
  const totalMilestones = myProjects.reduce((sum, project) => sum + project.milestoneTotal, 0);
  const firstName = user.name.split(' ')[0] ?? user.name;

  const stats = [
    {
      icon: <ProjectOutlined />,
      tone: 'indigo',
      value: myProjects.length,
      label: 'My projects',
      sub: `${launchedCount} launched · ${myProjects.length - launchedCount} in progress`,
    },
    {
      icon: <SendOutlined />,
      tone: 'sky',
      value: myRequests.length,
      label: 'Applications sent',
      sub: `${pendingCount} awaiting review`,
    },
    {
      icon: <BookOutlined />,
      tone: 'amber',
      value: bookmarks.length,
      label: 'Saved projects',
      sub: 'Bookmarked from the catalogue',
    },
    {
      icon: <CheckCircleOutlined />,
      tone: 'green',
      value: completedMilestones,
      label: 'Milestones completed',
      sub: `${totalMilestones} planned across your projects`,
    },
  ];

  const projectsTab = (
    <div className="lp-dash-tab">
      {myProjects.length === 0 ? (
        <EmptyState
          icon={<RocketOutlined />}
          title="You have not published a project yet"
          description="Turn that idea into a public project page. It takes about three minutes and you can edit everything later."
          action={
            <Button type="primary" size="large" icon={<PlusOutlined />} className="lp-btn-gradient" onClick={() => navigate('/projects/new')}>
              Start a project
            </Button>
          }
        />
      ) : (
        <div className="lp-mine-grid">
          {myProjects.map((project) => (
            <article key={project.id} className="lp-mine-card">
              <div className="lp-mine-card__banner" style={{ background: categoryGradient(project.category.color) }}>
                <span className="lp-mine-card__cat">
                  <CategoryIcon slug={project.category.slug} /> {project.category.name}
                </span>
                <ProjectStatusPill status={project.status} />
              </div>
              <div className="lp-mine-card__body">
                <Link to={`/projects/${project.id}`} className="lp-mine-card__title">
                  {project.title}
                </Link>
                <p>{project.summary}</p>
                <div className="lp-mine-card__progress">
                  <div className="lp-mine-card__progress-head">
                    <span>
                      {project.milestoneCompleted}/{project.milestoneTotal} milestones
                    </span>
                    <strong>{project.progress}%</strong>
                  </div>
                  <div className="lp-bar">
                    <span style={{ width: `${project.progress}%`, background: project.category.color }} />
                  </div>
                </div>
                <div className="lp-mine-card__meta">
                  <span>
                    {project.memberCount}/{project.teamSize} members
                  </span>
                  <span>{project.bookmarkCount} bookmarks</span>
                  <span>{project.feedbackCount} reviews</span>
                </div>
              </div>
              <div className="lp-mine-card__actions">
                <Button icon={<EyeOutlined />} onClick={() => navigate(`/projects/${project.id}`)}>
                  View
                </Button>
                <Button icon={<EditOutlined />} onClick={() => navigate(`/projects/${project.id}/edit`)}>
                  Edit
                </Button>
                <Popconfirm
                  title="Delete this project?"
                  description="This permanently removes its milestones, team, feedback and bookmarks."
                  okText="Delete"
                  okButtonProps={{ danger: true, loading: busyId === project.id }}
                  onConfirm={() => handleDeleteProject(project)}
                >
                  <Button danger icon={<DeleteOutlined />}>
                    Delete
                  </Button>
                </Popconfirm>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );

  const requestsTab = (
    <div className="lp-dash-tab">
      {myRequests.length === 0 ? (
        <EmptyState
          icon={<SendOutlined />}
          title="No applications yet"
          description="Browse the catalogue, find a project that excites you and introduce yourself to the founder."
          action={
            <Button type="primary" size="large" icon={<ArrowRightOutlined />} onClick={() => navigate('/explore')}>
              Explore projects
            </Button>
          }
        />
      ) : (
        <ul className="lp-app-list">
          {myRequests.map((request) => {
            const statusMeta = REQUEST_STATUS[request.status];
            return (
              <li key={request.id} className="lp-app-card">
                <span className="lp-app-card__bar" style={{ backgroundColor: request.category.color }} />
                <div className="lp-app-card__main">
                  <div className="lp-app-card__title-row">
                    <Link to={`/projects/${request.projectId}`} className="lp-app-card__title">
                      {request.projectTitle}
                    </Link>
                    <RequestStatusPill status={request.status} />
                  </div>
                  <div className="lp-app-card__meta">
                    <span>
                      Role: <strong>{request.roleWanted}</strong>
                    </span>
                    <span>
                      <i className="lp-dot" style={{ backgroundColor: request.category.color }} /> {request.category.name}
                    </span>
                    <span>Owner: {request.projectOwner.name}</span>
                    <span title={formatDate(request.createdAt, true)}>Applied {timeAgo(request.createdAt)}</span>
                  </div>
                  <p className="lp-app-card__message">“{request.message}”</p>
                  {request.status === 'pending' && <span className="lp-app-card__hint">Waiting for the founder to review your application.</span>}
                  {request.status === 'accepted' && (
                    <span className="lp-app-card__hint" style={{ color: statusMeta.color }}>
                      Accepted — you are now part of the team. Open the project to see your milestones.
                    </span>
                  )}
                </div>
                <div className="lp-app-card__actions">
                  <Button icon={<EyeOutlined />} onClick={() => navigate(`/projects/${request.projectId}`)}>
                    View project
                  </Button>
                  {request.status === 'pending' && (
                    <Popconfirm
                      title="Withdraw this application?"
                      description="You can apply again while the project is still open."
                      okText="Withdraw"
                      onConfirm={() => handleWithdraw(request)}
                    >
                      <Button danger loading={busyId === request.id}>
                        Withdraw
                      </Button>
                    </Popconfirm>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  const bookmarksTab = (
    <div className="lp-dash-tab">
      {bookmarks.length === 0 ? (
        <EmptyState
          icon={<BookOutlined />}
          title="No saved projects yet"
          description="Tap “Save project” on any venture you want to follow. It will appear here for quick access."
          action={
            <Button type="primary" size="large" icon={<ArrowRightOutlined />} onClick={() => navigate('/explore')}>
              Find projects to save
            </Button>
          }
        />
      ) : (
        <div className="lp-card-grid">
          {bookmarks.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="lp-container lp-dash">
      <div className="lp-dash__head">
        <div>
          <span className="lp-kicker">My workspace</span>
          <h1>Welcome back, {firstName}.</h1>
          <p>Here is what is happening across your projects, applications and saved ideas.</p>
        </div>
        <Button
          type="primary"
          size="large"
          icon={<PlusOutlined />}
          className="lp-btn-gradient"
          onClick={() => navigate('/projects/new')}
        >
          Start a project
        </Button>
      </div>

      {error ? (
        <ErrorState title="Your dashboard could not be loaded" message={error} onRetry={() => void load()} />
      ) : (
        <>
          <div className="lp-stat-grid">
            {stats.map((stat) => (
              <div key={stat.label} className="lp-stat-card">
                <span className={`lp-stat-card__icon lp-stat-card__icon--${stat.tone}`}>{stat.icon}</span>
                {loading ? (
                  <Skeleton active paragraph={false} title={{ width: 80 }} />
                ) : (
                  <>
                    <strong className="lp-stat-card__value">{stat.value}</strong>
                    <span className="lp-stat-card__label">{stat.label}</span>
                    <span className="lp-stat-card__sub">{stat.sub}</span>
                  </>
                )}
              </div>
            ))}
          </div>

          <div className="lp-dash__tabs">
            {loading ? (
              <div className="lp-card-grid">
                {[0, 1, 2].map((item) => (
                  <div className="lp-skeleton-card" key={item}>
                    <Skeleton active paragraph={{ rows: 5 }} />
                  </div>
                ))}
              </div>
            ) : (
              <Tabs
                activeKey={activeTab}
                onChange={setActiveTab}
                items={[
                  { key: 'projects', label: `My projects (${myProjects.length})`, children: projectsTab },
                  { key: 'applications', label: `My applications (${myRequests.length})`, children: requestsTab },
                  { key: 'bookmarks', label: `Saved projects (${bookmarks.length})`, children: bookmarksTab },
                ]}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
