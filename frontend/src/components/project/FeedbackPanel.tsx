import { useState } from 'react';
import { Link } from 'react-router-dom';
import { App as AntdApp, Button, Form, Input, Modal, Popconfirm, Rate, Tooltip } from 'antd';
import { DeleteOutlined, EditOutlined, MessageOutlined, SendOutlined } from '@ant-design/icons';
import { feedbackApi } from '../../api';
import { getErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { Feedback, ProjectDetailData } from '../../types';
import { formatDate, timeAgo } from '../../utils/format';
import { UserAvatar } from '../UserAvatar';

interface FeedbackPanelProps {
  project: ProjectDetailData;
  onChanged: () => Promise<void>;
}

interface CreateValues {
  body: string;
  rating?: number;
}

interface EditValues {
  body: string;
  rating?: number;
}

/** Community reviews: rating summary, submit form and author/admin edit + delete. */
export function FeedbackPanel({ project, onChanged }: FeedbackPanelProps) {
  const { user } = useAuth();
  const { message } = AntdApp.useApp();
  const [createForm] = Form.useForm<CreateValues>();
  const [editForm] = Form.useForm<EditValues>();
  const [submitting, setSubmitting] = useState(false);
  const [editing, setEditing] = useState<Feedback | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const isOwner = Boolean(user && user.id === project.owner.id);
  const canReview = Boolean(user) && !isOwner;

  const handleCreate = async (values: CreateValues) => {
    setSubmitting(true);
    try {
      await feedbackApi.create(project.id, { body: values.body.trim(), rating: values.rating ?? null });
      message.success('Thanks! Your feedback is now visible to the community.');
      createForm.resetFields();
      await onChanged();
    } catch (error) {
      message.error(getErrorMessage(error, 'Your feedback could not be submitted.'));
    } finally {
      setSubmitting(false);
    }
  };

  const openEdit = (feedback: Feedback) => {
    setEditing(feedback);
    editForm.setFieldsValue({ body: feedback.body, rating: feedback.rating ?? 0 });
  };

  const handleEdit = async (values: EditValues) => {
    if (!editing) return;
    setSavingEdit(true);
    try {
      await feedbackApi.update(editing.id, { body: values.body.trim(), rating: values.rating ?? null });
      message.success('Feedback updated.');
      setEditing(null);
      await onChanged();
    } catch (error) {
      message.error(getErrorMessage(error, 'Your feedback could not be updated.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (feedback: Feedback) => {
    setBusyId(feedback.id);
    try {
      await feedbackApi.remove(feedback.id);
      message.success('Feedback deleted.');
      await onChanged();
    } catch (error) {
      message.error(getErrorMessage(error, 'The feedback could not be deleted.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="lp-panel" id="feedback">
      <div className="lp-panel__head">
        <div>
          <h2>
            <MessageOutlined /> Community feedback
          </h2>
          <p>Honest reviews from students and mentors help the team improve and prioritise.</p>
        </div>
        <div className="lp-rating-summary">
          <strong>{project.avgRating > 0 ? project.avgRating.toFixed(1) : '—'}</strong>
          <div>
            <Rate disabled allowHalf value={project.avgRating} className="lp-stars lp-stars--small" />
            <span>
              {project.feedbackCount} {project.feedbackCount === 1 ? 'review' : 'reviews'}
            </span>
          </div>
        </div>
      </div>

      {canReview ? (
        <div className="lp-feedback-form">
          <div className="lp-feedback-form__intro">
            <UserAvatar name={user!.name} src={user!.avatarUrl} size={36} />
            <div>
              <strong>Share your feedback</strong>
              <span>Be specific and kind — the founder reads every review.</span>
            </div>
          </div>
          <Form<CreateValues> form={createForm} layout="vertical" requiredMark={false} onFinish={handleCreate}>
            <Form.Item label="Your rating (optional)" name="rating">
              <Rate className="lp-stars" />
            </Form.Item>
            <Form.Item
              name="body"
              rules={[
                { required: true, message: 'Please write a short review.' },
                { min: 5, message: 'Feedback must be at least 5 characters.' },
                { max: 1000, message: 'Feedback must be at most 1000 characters.' },
              ]}
            >
              <Input.TextArea
                rows={3}
                placeholder="What is strong about this project? What could make it even better?"
                maxLength={1000}
                showCount
              />
            </Form.Item>
            <Button type="primary" htmlType="submit" icon={<SendOutlined />} loading={submitting}>
              Post feedback
            </Button>
          </Form>
        </div>
      ) : isOwner ? (
        <div className="lp-inline-note">
          <MessageOutlined /> You own this project, so you cannot review it. Use the community feedback below to plan your next
          iteration.
        </div>
      ) : (
        <div className="lp-inline-note">
          <MessageOutlined /> <Link to="/login">Sign in</Link> to share feedback and rate this project.
        </div>
      )}

      {project.feedback.length === 0 ? (
        <div className="lp-panel__empty lp-panel__empty--compact">
          <strong>No feedback yet</strong>
          <p>Be the first to share a thoughtful review and help this team grow.</p>
        </div>
      ) : (
        <ul className="lp-feedback-list">
          {project.feedback.map((feedback) => {
            const canModify = Boolean(user && (user.id === feedback.author.id || user.role === 'admin'));
            return (
              <li key={feedback.id} className="lp-feedback-item">
                <UserAvatar name={feedback.author.name} src={feedback.author.avatarUrl} size={40} />
                <div className="lp-feedback-item__body">
                  <div className="lp-feedback-item__top">
                    <div className="lp-feedback-item__author">
                      <strong>{feedback.author.name}</strong>
                      {feedback.author.role === 'admin' && <span className="lp-role-badge">Admin</span>}
                      <span className="lp-feedback-item__time" title={formatDate(feedback.createdAt, true)}>
                        {timeAgo(feedback.createdAt)}
                        {feedback.updatedAt !== feedback.createdAt ? ' · edited' : ''}
                      </span>
                    </div>
                    {typeof feedback.rating === 'number' && (
                      <Rate disabled value={feedback.rating} className="lp-stars lp-stars--small" />
                    )}
                  </div>
                  <p>{feedback.body}</p>
                </div>
                {canModify && (
                  <div className="lp-feedback-item__actions">
                    <Tooltip title="Edit feedback">
                      <Button type="text" size="small" icon={<EditOutlined />} onClick={() => openEdit(feedback)} aria-label="Edit feedback" />
                    </Tooltip>
                    <Popconfirm
                      title="Delete this feedback?"
                      description="This action cannot be undone."
                      okText="Delete"
                      okButtonProps={{ danger: true, loading: busyId === feedback.id }}
                      onConfirm={() => handleDelete(feedback)}
                    >
                      <Button type="text" size="small" danger icon={<DeleteOutlined />} aria-label="Delete feedback" />
                    </Popconfirm>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={Boolean(editing)}
        title="Edit your feedback"
        okText="Save changes"
        confirmLoading={savingEdit}
        onCancel={() => setEditing(null)}
        onOk={() => editForm.submit()}
        destroyOnClose
      >
        <Form<EditValues> form={editForm} layout="vertical" requiredMark={false} onFinish={handleEdit}>
          <Form.Item label="Rating" name="rating">
            <Rate className="lp-stars" />
          </Form.Item>
          <Form.Item
            label="Feedback"
            name="body"
            rules={[
              { required: true, message: 'Please write a short review.' },
              { min: 5, message: 'Feedback must be at least 5 characters.' },
              { max: 1000, message: 'Feedback must be at most 1000 characters.' },
            ]}
          >
            <Input.TextArea rows={4} maxLength={1000} showCount />
          </Form.Item>
        </Form>
      </Modal>
    </section>
  );
}
