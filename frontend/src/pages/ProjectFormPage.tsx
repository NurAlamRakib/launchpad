import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alert, App as AntdApp, Button, Form, Input, InputNumber, Result, Select, Switch } from 'antd';
import axios from 'axios';
import {
  ArrowLeftOutlined,
  BulbOutlined,
  CheckCircleFilled,
  GithubOutlined,
  GlobalOutlined,
  RocketOutlined,
  SaveOutlined,
} from '@ant-design/icons';
import { catalogApi, projectApi } from '../api';
import { getErrorMessage } from '../api/client';
import type { Category, ProjectDetailData, ProjectPayload, ProjectStatus, Tag } from '../types';
import { PROJECT_STATUS, categoryGradient } from '../utils/format';
import { PageLoader, ErrorState } from '../components/States';

interface ProjectFormValues {
  title: string;
  summary: string;
  description: string;
  categoryId: number;
  status: ProjectStatus;
  teamSize: number;
  seekingMembers: boolean;
  repoUrl?: string;
  demoUrl?: string;
  tags?: string[];
}

const CREATE_STATUSES: ProjectStatus[] = ['idea', 'building', 'launched'];
const EDIT_STATUSES: ProjectStatus[] = ['idea', 'building', 'launched', 'archived'];

const TIPS = [
  'Lead with the problem: who feels it, and why it matters on campus.',
  'Describe what already exists — a sketch, a survey, a prototype, a pilot.',
  'Be specific about the teammates and skills you need right now.',
  'Add a repository or demo link so reviewers can see the real thing.',
];

/** Shared create / edit form for projects with a live card preview. */
export function ProjectFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { message } = AntdApp.useApp();
  const [form] = Form.useForm<ProjectFormValues>();

  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [project, setProject] = useState<ProjectDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const watchedTitle = Form.useWatch('title', form);
  const watchedSummary = Form.useWatch('summary', form);
  const watchedCategoryId = Form.useWatch('categoryId', form);
  const watchedStatus = Form.useWatch('status', form);
  const watchedTeamSize = Form.useWatch('teamSize', form);
  const watchedTags = Form.useWatch('tags', form);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(null);
      setForbidden(false);
      setNotFound(false);
      try {
        const [catRes, tagRes] = await Promise.all([catalogApi.categories(), catalogApi.tags()]);
        if (cancelled) return;
        setCategories(catRes.data);
        setTags(tagRes.data);

        if (isEdit && id) {
          const res = await projectApi.get(id);
          if (cancelled) return;
          const current = res.data;
          setProject(current);
          if (!current.viewer.canManage) {
            setForbidden(true);
            return;
          }
          form.setFieldsValue({
            title: current.title,
            summary: current.summary,
            description: current.description,
            categoryId: current.category.id,
            status: current.status,
            teamSize: current.teamSize,
            seekingMembers: current.seekingMembers,
            repoUrl: current.repoUrl ?? '',
            demoUrl: current.demoUrl ?? '',
            tags: current.tags.map((tag) => tag.name),
          });
        } else {
          form.setFieldsValue({ status: 'idea', teamSize: 6, seekingMembers: true, tags: [] });
        }
      } catch (err) {
        if (cancelled) return;
        const status = axios.isAxiosError(err) ? err.response?.status : undefined;
        if (status === 404) setNotFound(true);
        else setLoadError(getErrorMessage(err, 'We could not load the project editor.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, isEdit, form, reloadTick]);

  const handleFinish = async (values: ProjectFormValues) => {
    setSaving(true);
    setSubmitError(null);
    try {
      const payload: ProjectPayload = {
        title: values.title.trim(),
        summary: values.summary.trim(),
        description: values.description.trim(),
        categoryId: values.categoryId,
        status: values.status,
        teamSize: values.teamSize,
        seekingMembers: values.seekingMembers,
        repoUrl: values.repoUrl?.trim() || null,
        demoUrl: values.demoUrl?.trim() || null,
        tags: values.tags ?? [],
      };
      if (isEdit && id) {
        const res = await projectApi.update(id, payload);
        message.success('Project updated successfully.');
        navigate(`/projects/${res.data.id}`);
      } else {
        const res = await projectApi.create(payload);
        message.success('Project published! Share it with your campus.');
        navigate(`/projects/${res.data.id}`);
      }
    } catch (err) {
      setSubmitError(getErrorMessage(err, 'Your project could not be saved.'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="lp-container lp-section">
        <PageLoader label={isEdit ? 'Loading project editor…' : 'Preparing the editor…'} />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="lp-container lp-section">
        <div className="lp-state-card">
          <Result
            status="404"
            title="Project not found"
            subTitle="The project you tried to edit does not exist or has been removed."
            extra={
              <Button type="primary" onClick={() => navigate('/dashboard')}>
                Back to dashboard
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="lp-container lp-section">
        <ErrorState title="The editor could not be loaded" message={loadError} onRetry={() => setReloadTick((tick) => tick + 1)} />
      </div>
    );
  }

  if (forbidden && project) {
    return (
      <div className="lp-container lp-section">
        <div className="lp-state-card">
          <Result
            status="403"
            title="Only the project owner or an administrator can edit this project"
            subTitle="You can still view the project page and leave feedback if you are not the owner."
            extra={
              <Button type="primary" onClick={() => navigate(`/projects/${project.id}`)}>
                Back to the project
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  const selectedCategory = categories.find((category) => category.id === watchedCategoryId);
  const statusOptions = (isEdit ? EDIT_STATUSES : CREATE_STATUSES).map((value) => ({
    value,
    label: PROJECT_STATUS[value].label,
  }));
  const minTeamSize = Math.max(2, project?.memberCount ?? 2);
  const previewStatus = PROJECT_STATUS[(watchedStatus as ProjectStatus) ?? 'idea'];
  const previewTags = (watchedTags as string[] | undefined) ?? [];

  return (
    <div className="lp-container lp-form-page">
      <div className="lp-form-page__head">
        <Link to={isEdit && id ? `/projects/${id}` : '/dashboard'} className="lp-detail__back lp-detail__back--dark">
          <ArrowLeftOutlined /> {isEdit ? 'Back to project' : 'Back to dashboard'}
        </Link>
        <span className="lp-kicker">{isEdit ? 'Edit project' : 'New project'}</span>
        <h1>{isEdit ? 'Refine your project page' : 'Publish a new project'}</h1>
        <p>
          {isEdit
            ? 'Update the pitch, team settings, tags or links. Changes are visible on the public project page immediately.'
            : 'Tell the campus what you are building, who you need and why it matters. You can edit everything later.'}
        </p>
      </div>

      {submitError && (
        <Alert
          type="error"
          showIcon
          message="We could not save your project"
          description={submitError}
          closable
          onClose={() => setSubmitError(null)}
          className="lp-form-alert"
        />
      )}

      <Form<ProjectFormValues>
        form={form}
        layout="vertical"
        requiredMark={false}
        onFinish={handleFinish}
        size="large"
        scrollToFirstError
        className="lp-project-form"
      >
        <div className="lp-form-grid">
          <div className="lp-form-main">
            <section className="lp-panel">
              <h2 className="lp-form-section-title">The basics</h2>
              <Form.Item
                label="Project title"
                name="title"
                rules={[
                  { required: true, message: 'Give your project a title.' },
                  { min: 4, max: 90, message: 'Title must be between 4 and 90 characters.' },
                ]}
              >
                <Input placeholder="e.g. CampusLoop — Textbook Recommerce" maxLength={90} showCount data-testid="project-title-input" />
              </Form.Item>
              <Form.Item
                label="Short summary"
                name="summary"
                extra="Shown on catalogue cards. One clear sentence about what the project does."
                rules={[
                  { required: true, message: 'Write a one-sentence summary.' },
                  { min: 10, max: 220, message: 'Summary must be between 10 and 220 characters.' },
                ]}
              >
                <Input.TextArea
                  rows={2}
                  placeholder="e.g. A peer-to-peer marketplace that keeps used textbooks circulating inside the campus."
                  maxLength={220}
                  showCount
                  data-testid="project-summary-input"
                />
              </Form.Item>
              <Form.Item
                label="Full description"
                name="description"
                extra="Explain the problem, your solution, current progress and who you are looking for."
                rules={[
                  { required: true, message: 'Describe your project in a few paragraphs.' },
                  { min: 30, max: 6000, message: 'Description must be between 30 and 6000 characters.' },
                ]}
              >
                <Input.TextArea
                  rows={8}
                  placeholder="What problem are you solving? What exists today? Who do you need on the team?"
                  maxLength={6000}
                  showCount
                  data-testid="project-description-input"
                />
              </Form.Item>
            </section>

            <section className="lp-panel">
              <h2 className="lp-form-section-title">Category, status &amp; team</h2>
              <div className="lp-form-row">
                <Form.Item
                  label="Category"
                  name="categoryId"
                  className="lp-form-row__grow"
                  rules={[{ required: true, message: 'Choose the best category for your project.' }]}
                >
                  <Select
                    placeholder="Select a category"
                    options={categories.map((category) => ({
                      value: category.id,
                      label: (
                        <span className="lp-select-option">
                          <i style={{ backgroundColor: category.color }} /> {category.name}
                        </span>
                      ),
                    }))}
                    data-testid="project-category-select"
                  />
                </Form.Item>
                <Form.Item label="Current status" name="status" rules={[{ required: true, message: 'Pick a status.' }]}>
                  <Select options={statusOptions} data-testid="project-status-select" />
                </Form.Item>
              </div>

              <div className="lp-form-row">
                <Form.Item
                  label="Team size (including you)"
                  name="teamSize"
                  className="lp-form-row__grow"
                  extra={isEdit ? `Your team already has ${project?.memberCount ?? 1} member(s), so ${minTeamSize} is the minimum.` : 'You can grow the team up to this many members.'}
                  rules={[{ required: true, message: 'Set a team size.' }]}
                >
                  <InputNumber min={minTeamSize} max={20} style={{ width: '100%' }} data-testid="project-team-size" />
                </Form.Item>
                <Form.Item
                  label="Looking for teammates?"
                  name="seekingMembers"
                  valuePropName="checked"
                  className="lp-form-row__grow"
                >
                  <Switch checkedChildren="Yes, seeking members" unCheckedChildren="Not right now" />
                </Form.Item>
              </div>
            </section>

            <section className="lp-panel">
              <h2 className="lp-form-section-title">Tags &amp; links</h2>
              <Form.Item
                label="Technology & topic tags"
                name="tags"
                extra="Pick existing tags or type a new one and press Enter (up to 8)."
              >
                <Select
                  mode="tags"
                  maxCount={8}
                  tokenSeparators={[',']}
                  placeholder="e.g. React, Cloudflare, Sustainability"
                  options={tags.map((tag) => ({ value: tag.name, label: tag.name }))}
                  data-testid="project-tags"
                />
              </Form.Item>
              <div className="lp-form-row">
                <Form.Item
                  label="Repository URL (optional)"
                  name="repoUrl"
                  className="lp-form-row__grow"
                  rules={[
                    { type: 'url', message: 'Enter a valid URL starting with http:// or https://' },
                    { max: 300, message: 'URL must be at most 300 characters.' },
                  ]}
                >
                  <Input prefix={<GithubOutlined />} placeholder="https://github.com/your-team/project" />
                </Form.Item>
                <Form.Item
                  label="Live demo URL (optional)"
                  name="demoUrl"
                  className="lp-form-row__grow"
                  rules={[
                    { type: 'url', message: 'Enter a valid URL starting with http:// or https://' },
                    { max: 300, message: 'URL must be at most 300 characters.' },
                  ]}
                >
                  <Input prefix={<GlobalOutlined />} placeholder="https://your-project.pages.dev" />
                </Form.Item>
              </div>
            </section>

            <div className="lp-form-actions">
              <Button size="large" onClick={() => navigate(isEdit && id ? `/projects/${id}` : '/dashboard')}>
                Cancel
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                size="large"
                loading={saving}
                icon={isEdit ? <SaveOutlined /> : <RocketOutlined />}
                className="lp-btn-gradient"
                data-testid="project-submit-button"
              >
                {isEdit ? 'Save changes' : 'Publish project'}
              </Button>
            </div>
          </div>

          <aside className="lp-form-side">
            <section className="lp-panel lp-preview-panel">
              <span className="lp-kicker">Live preview</span>
              <h3>How your card will look</h3>
              <div className="lp-preview-card">
                <div className="lp-preview-card__cover" style={{ background: categoryGradient(selectedCategory?.color ?? '#4F46E5') }}>
                  <span>{selectedCategory?.name ?? 'Category'}</span>
                  <span className="lp-preview-card__status">{previewStatus.label}</span>
                </div>
                <div className="lp-preview-card__body">
                  <strong>{watchedTitle?.trim() || 'Your project title'}</strong>
                  <p>{watchedSummary?.trim() || 'Your short summary will appear here to attract teammates and reviewers.'}</p>
                  <div className="lp-preview-card__tags">
                    {previewTags.slice(0, 4).map((tag) => (
                      <span key={tag}>{tag}</span>
                    ))}
                    {previewTags.length > 4 && <span>+{previewTags.length - 4}</span>}
                    {previewTags.length === 0 && <span className="is-muted">Tags</span>}
                  </div>
                  <div className="lp-preview-card__foot">
                    <span>Team up to {watchedTeamSize ?? 6}</span>
                    <span>Progress starts at 0%</span>
                  </div>
                </div>
              </div>
            </section>

            <section className="lp-panel lp-tips-panel">
              <h3>
                <BulbOutlined /> Tips for a strong project page
              </h3>
              <ul>
                {TIPS.map((tip) => (
                  <li key={tip}>
                    <CheckCircleFilled /> {tip}
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>
      </Form>
    </div>
  );
}
