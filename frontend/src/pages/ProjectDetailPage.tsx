import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Alert, App as AntdApp, Button, Form, Input, Modal, Popconfirm, Progress, Skeleton } from 'antd';
import axios from 'axios';
import {
  ArrowLeftOutlined,
  BookFilled,
  BookOutlined,
  CalendarOutlined,
  CheckCircleFilled,
  ClockCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  GlobalOutlined,
  GithubOutlined,
  LinkOutlined,
  MessageOutlined,
  SendOutlined,
  StarFilled,
  TeamOutlined,
  UserAddOutlined,
} from '@ant-design/icons';
import { projectApi, requestApi } from '../api';
import { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { ProjectDetailData } from '../types';
import { categoryGradient, formatDate } from '../utils/format';
import { CategoryIcon } from '../components/CategoryIcon';
import { ProjectStatusPill } from '../components/StatusPill';
import { UserAvatar } from '../components/UserAvatar';
import { ErrorState } from '../components/States';
import { MilestonePanel } from '../components/project/MilestonePanel';
import { FeedbackPanel } from '../components/project/FeedbackPanel';
import { JoinRequestsPanel, TeamPanel } from '../components/project/TeamPanel';

interface ApplyValues {
  roleWanted: string;
  message: string;
}

export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, initializing } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { message } = AntdApp.useApp();

  const [project, setProject] = useState<ProjectDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const [featureBusy, setFeatureBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [applyOpen, setApplyOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [applyForm] = Form.useForm<ApplyValues>();

  const load = useCallback(
    async (silent = false) => {
      if (!id) return;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const result = await projectApi.get(id);
        setProject(result.data);
        setNotFound(false);
        setRefreshKey((key) => key + 1);
      } catch (err) {
        const status = axios.isAxiosError(err) ? err.response?.status : undefined;
        if (status === 404) {
          setNotFound(true);
          setProject(null);
        } else if (!silent) {
          setError(getErrorMessage(err, 'We could not load this project.'));
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [id],
  );

  useEffect(() => {
    if (!initializing) void load();
  }, [load, initializing, user?.id, user?.role]);

  const goToLogin = () => {
    navigate('/login', { state: { from: location } });
  };

  const handleBookmark = async () => {
    if (!user) {
      message.info('Sign in to save projects to your dashboard.');
      goToLogin();
      return;
    }
    if (!project) return;
    setBookmarkBusy(true);
    try {
      if (project.viewer.isBookmarked) {
        await projectApi.unbookmark(project.id);
        message.success('Removed from your saved projects.');
      } else {
        await projectApi.bookmark(project.id);
        message.success('Project saved to your dashboard.');
      }
      await load(true);
    } catch (err) {
      message.error(getErrorMessage(err, 'We could not update your bookmark.'));
    } finally {
      setBookmarkBusy(false);
    }
  };

  const handleFeature = async () => {
    if (!project) return;
    setFeatureBusy(true);
    try {
      await projectApi.feature(project.id, !project.isFeatured);
      message.success(project.isFeatured ? 'Project removed from featured.' : 'Project is now featured on the home page.');
      await load(true);
    } catch (err) {
      message.error(getErrorMessage(err, 'We could not update the featured status.'));
    } finally {
      setFeatureBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!project) return;
    setDeleting(true);
    try {
      await projectApi.remove(project.id);
      message.success('Project deleted.');
      navigate('/dashboard');
    } catch (err) {
      message.error(getErrorMessage(err, 'The project could not be deleted.'));
      setDeleting(false);
    }
  };

  const handleWithdraw = async () => {
    if (!project?.viewer.myRequest) return;
    setWithdrawBusy(true);
    try {
      await requestApi.withdraw(project.viewer.myRequest.id);
      message.success('Application withdrawn. You can apply again while the project is open.');
      await load(true);
    } catch (err) {
      message.error(getErrorMessage(err, 'The application could not be withdrawn.'));
    } finally {
      setWithdrawBusy(false);
    }
  };

  const handleApply = async (values: ApplyValues) => {
    if (!project) return;
    setApplying(true);
    setApplyError(null);
    try {
      await requestApi.apply(project.id, { roleWanted: values.roleWanted.trim(), message: values.message.trim() });
      message.success('Application sent! The founder will review it soon.');
      setApplyOpen(false);
      applyForm.resetFields();
      await load(true);
    } catch (err) {
      setApplyError(getErrorMessage(err, 'Your application could not be sent.'));
    } finally {
      setApplying(false);
    }
  };

  // ---------------------------------------------------------------- states
  if (loading && !project) {
    return (
      <div className="lp-detail">
        <div className="lp-detail__hero lp-detail__hero--skeleton">
          <div className="lp-container">
            <Skeleton active paragraph={{ rows: 4 }} title={{ width: '55%' }} />
          </div>
        </div>
        <div className="lp-container lp-detail__body">
          <div className="lp-detail__grid">
            <div className="lp-panel">
              <Skeleton active paragraph={{ rows: 8 }} />
            </div>
            <div className="lp-panel">
              <Skeleton active paragraph={{ rows: 5 }} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="lp-container lp-section">
        <div className="lp-state-card">
          <div className="lp-404-art">404</div>
          <h2>We could not find that project</h2>
          <p>It may have been removed by its owner or an administrator, or the link might be mistyped.</p>
          <Button type="primary" icon={<ArrowLeftOutlined />} onClick={() => navigate('/explore')}>
            Back to explore
          </Button>
        </div>
      </div>
    );
  }

  if (error && !project) {
    return (
      <div className="lp-container lp-section">
        <ErrorState title="Could not load this project" message={error} onRetry={() => void load()} />
      </div>
    );
  }

  if (!project) return null;

  const color = project.category.color || '#4F46E5';
  const isOwner = Boolean(user && user.id === project.owner.id);
  const isOpen = project.status === 'idea' || project.status === 'building';
  const teamFull = project.memberCount >= project.teamSize;
  const canApply =
    Boolean(user) &&
    !isOwner &&
    !project.viewer.isMember &&
    project.viewer.myRequest?.status !== 'pending' &&
    project.seekingMembers &&
    isOpen &&
    !teamFull;
  const closedReason = !isOpen
    ? 'Applications are closed'
    : !project.seekingMembers
      ? 'Not seeking new members'
      : teamFull
        ? 'The team is full'
        : 'Applications unavailable';
  const paragraphs = project.description.split(/\n+/).map((part) => part.trim()).filter(Boolean);

  return (
    <div className="lp-detail">
      {/* ------------------------------------------------------------- Hero */}
      <section className="lp-detail__hero" style={{ background: categoryGradient(color) }}>
        <div className="lp-detail__pattern" aria-hidden="true" />
        <div className="lp-container lp-detail__hero-inner">
          <Link to="/explore" className="lp-detail__back">
            <ArrowLeftOutlined /> Back to explore
          </Link>

          <div className="lp-detail__badges">
            <span className="lp-detail__chip">
              <CategoryIcon slug={project.category.slug} /> {project.category.name}
            </span>
            <ProjectStatusPill status={project.status} />
            {project.isFeatured && (
              <span className="lp-detail__featured">
                <StarFilled /> Featured
              </span>
            )}
            {project.seekingMembers && isOpen && (
              <span className="lp-detail__hiring">
                <span className="lp-detail__hiring-dot" /> Seeking teammates
              </span>
            )}
          </div>

          <h1 data-testid="project-title">{project.title}</h1>
          <p className="lp-detail__summary">{project.summary}</p>

          <div className="lp-detail__meta">
            <span className="lp-detail__owner">
              <UserAvatar name={project.owner.name} src={project.owner.avatarUrl} size={30} />
              <span>
                by <strong>{project.owner.name}</strong>
              </span>
            </span>
            <span>
              <CalendarOutlined /> Started {formatDate(project.createdAt)}
            </span>
            <span>
              <TeamOutlined /> {project.memberCount} of {project.teamSize} seats filled
            </span>
          </div>

          <div className="lp-detail__actions">
            {user ? (
              <>
                <Button
                  className="lp-hero-btn"
                  icon={project.viewer.isBookmarked ? <BookFilled /> : <BookOutlined />}
                  loading={bookmarkBusy}
                  onClick={() => void handleBookmark()}
                  data-testid="bookmark-button"
                >
                  {project.viewer.isBookmarked ? 'Saved' : 'Save project'}
                </Button>

                {project.viewer.canManage && (
                  <Button
                    className="lp-hero-btn"
                    icon={<EditOutlined />}
                    onClick={() => navigate(`/projects/${project.id}/edit`)}
                    data-testid="edit-project-button"
                  >
                    Edit project
                  </Button>
                )}

                {user.role === 'admin' && (
                  <Button
                    className="lp-hero-btn"
                    icon={<StarFilled />}
                    loading={featureBusy}
                    onClick={() => void handleFeature()}
                    data-testid="feature-button"
                  >
                    {project.isFeatured ? 'Unfeature' : 'Feature project'}
                  </Button>
                )}

                {project.viewer.canManage && (
                  <Popconfirm
                    title="Delete this project?"
                    description="This permanently removes its milestones, team, feedback and bookmarks."
                    okText="Delete project"
                    okButtonProps={{ danger: true, loading: deleting }}
                    onConfirm={() => void handleDelete()}
                  >
                    <Button className="lp-hero-btn lp-hero-btn--danger" icon={<DeleteOutlined />} data-testid="delete-project-button">
                      Delete
                    </Button>
                  </Popconfirm>
                )}

                {!isOwner && project.viewer.isMember && (
                  <span className="lp-hero-chip lp-hero-chip--success">
                    <CheckCircleFilled /> You&apos;re on the team
                    {project.viewer.myRoleTitle ? ` · ${project.viewer.myRoleTitle}` : ''}
                  </span>
                )}

                {!isOwner && !project.viewer.isMember && project.viewer.myRequest?.status === 'pending' && (
                  <span className="lp-hero-pending">
                    <span className="lp-hero-chip">
                      <ClockCircleOutlined /> Application pending
                    </span>
                    <Popconfirm
                      title="Withdraw your application?"
                      description="You can apply again while the project is open."
                      okText="Withdraw"
                      onConfirm={() => void handleWithdraw()}
                    >
                      <Button className="lp-hero-btn lp-hero-btn--danger" loading={withdrawBusy} data-testid="withdraw-button">
                        Withdraw
                      </Button>
                    </Popconfirm>
                  </span>
                )}

                {!isOwner && !project.viewer.isMember && canApply && (
                  <Button
                    className="lp-hero-btn lp-hero-btn--solid"
                    icon={<UserAddOutlined />}
                    onClick={() => {
                      setApplyError(null);
                      setApplyOpen(true);
                    }}
                    data-testid="apply-button"
                  >
                    {project.viewer.myRequest ? 'Apply again' : 'Apply to join'}
                  </Button>
                )}

                {!isOwner && !project.viewer.isMember && !canApply && project.viewer.myRequest?.status !== 'pending' && (
                  <span className="lp-hero-chip lp-hero-chip--muted">{closedReason}</span>
                )}
              </>
            ) : (
              <>
                <Button className="lp-hero-btn" icon={<BookOutlined />} onClick={goToLogin}>
                  Save project
                </Button>
                <Button
                  className="lp-hero-btn lp-hero-btn--solid"
                  icon={<UserAddOutlined />}
                  onClick={goToLogin}
                  data-testid="signin-to-apply"
                >
                  Sign in to apply
                </Button>
              </>
            )}
          </div>

          {!isOwner && isOpen && !project.viewer.isMember && project.viewer.myRequest && project.viewer.myRequest.status !== 'pending' && (
            <p className="lp-detail__note">
              Your previous application was <strong>{project.viewer.myRequest.status}</strong> as {project.viewer.myRequest.roleWanted}.
              {canApply ? ' You are welcome to apply again.' : ''}
            </p>
          )}
        </div>
      </section>

      {/* ------------------------------------------------------------- Body */}
      <div className="lp-container lp-detail__body">
        <div className="lp-detail__grid">
          <div className="lp-detail__main">
            <section className="lp-panel">
              <div className="lp-panel__head">
                <div>
                  <h2>About this project</h2>
                  <p>The full story from the founder.</p>
                </div>
              </div>
              <div className="lp-about-text">
                {paragraphs.map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
              {project.tags.length > 0 && (
                <div className="lp-detail__tags">
                  <span className="lp-detail__tags-label">Tech &amp; topics</span>
                  <div>
                    {project.tags.map((tag) => (
                      <Link key={tag.id} to={`/explore?tag=${encodeURIComponent(tag.slug)}`} className="lp-tag">
                        {tag.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </section>

            <MilestonePanel project={project} onChanged={() => load(true)} />
            <FeedbackPanel project={project} onChanged={() => load(true)} />
          </div>

          <aside className="lp-detail__side">
            <section className="lp-panel lp-stats-card">
              <div className="lp-stats-card__top">
                <Progress
                  type="circle"
                  percent={project.progress}
                  size={112}
                  strokeWidth={9}
                  strokeColor={{ '0%': '#6366F1', '100%': '#EC4899' }}
                  trailColor="#EEEDF7"
                  format={(percent) => (
                    <span className="lp-stats-card__percent">
                      {percent}%<small>done</small>
                    </span>
                  )}
                />
                <div className="lp-stats-card__copy">
                  <h3>Delivery progress</h3>
                  <p>
                    {project.milestoneTotal === 0
                      ? 'No milestones published yet.'
                      : `${project.milestoneCompleted} of ${project.milestoneTotal} milestones completed.`}
                  </p>
                </div>
              </div>
              <div className="lp-stats-grid">
                <div>
                  <TeamOutlined />
                  <strong>
                    {project.memberCount}/{project.teamSize}
                  </strong>
                  <span>Team seats</span>
                </div>
                <div>
                  <BookOutlined />
                  <strong>{project.bookmarkCount}</strong>
                  <span>Bookmarks</span>
                </div>
                <div>
                  <StarFilled />
                  <strong>{project.avgRating > 0 ? project.avgRating.toFixed(1) : '—'}</strong>
                  <span>Avg rating</span>
                </div>
                <div>
                  <MessageOutlined />
                  <strong>{project.feedbackCount}</strong>
                  <span>Reviews</span>
                </div>
              </div>
            </section>

            <TeamPanel project={project} onChanged={() => load(true)} />
            <JoinRequestsPanel project={project} refreshKey={refreshKey} onChanged={() => load(true)} />

            {(project.repoUrl || project.demoUrl) && (
              <section className="lp-panel">
                <h3 className="lp-panel__mini-title">
                  <LinkOutlined /> Project links
                </h3>
                <div className="lp-link-list">
                  {project.demoUrl && (
                    <a href={project.demoUrl} target="_blank" rel="noreferrer noopener">
                      <GlobalOutlined /> Live demo
                    </a>
                  )}
                  {project.repoUrl && (
                    <a href={project.repoUrl} target="_blank" rel="noreferrer noopener">
                      <GithubOutlined /> Repository
                    </a>
                  )}
                </div>
              </section>
            )}
          </aside>
        </div>
      </div>

      {/* --------------------------------------------------------- Apply modal */}
      <Modal
        open={applyOpen}
        title="Apply to join this project"
        okText="Send application"
        confirmLoading={applying}
        onCancel={() => {
          setApplyOpen(false);
          setApplyError(null);
        }}
        onOk={() => applyForm.submit()}
        afterClose={() => {
          applyForm.resetFields();
          setApplyError(null);
        }}
        destroyOnClose
      >
        <div className="lp-apply-intro">
          <strong>{project.title}</strong>
          <span>
            {project.owner.name} will see your name, major, the role you want and your message.
          </span>
        </div>
        {applyError && <Alert type="error" showIcon message={applyError} className="auth-alert" />}
        <Form<ApplyValues> form={applyForm} layout="vertical" requiredMark={false} onFinish={handleApply}>
          <Form.Item
            label="Role you want to join as"
            name="roleWanted"
            rules={[
              { required: true, message: 'Tell the founder which role you would like.' },
              { min: 2, max: 40, message: 'Role must be between 2 and 40 characters.' },
            ]}
          >
            <Input placeholder="e.g. Frontend Developer" maxLength={40} showCount data-testid="apply-role" />
          </Form.Item>
          <Form.Item
            label="Message to the team"
            name="message"
            rules={[
              { required: true, message: 'Write a short message about what you can contribute.' },
              { min: 10, max: 600, message: 'Message must be between 10 and 600 characters.' },
            ]}
          >
            <Input.TextArea
              rows={4}
              placeholder="Share the skills, experience or ideas you would bring to this project."
              maxLength={600}
              showCount
              data-testid="apply-message"
            />
          </Form.Item>
        </Form>
        <p className="lp-apply-hint">
          <SendOutlined /> The founder can accept or reject your application. You can track it from your dashboard.
        </p>
      </Modal>
    </div>
  );
}
