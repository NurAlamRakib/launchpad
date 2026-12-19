import { useCallback, useEffect, useState } from 'react';
import { App as AntdApp, Button, Form, Input, Modal, Popconfirm, Tooltip } from 'antd';
import {
  CheckOutlined,
  CloseOutlined,
  EditOutlined,
  InboxOutlined,
  LogoutOutlined,
  TeamOutlined,
  UserAddOutlined,
} from '@ant-design/icons';
import { memberApi, requestApi } from '../../api';
import { getErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { JoinRequest, Member, ProjectDetailData } from '../../types';
import { formatDate, timeAgo } from '../../utils/format';
import { InlineLoader } from '../States';
import { RequestStatusPill } from '../StatusPill';
import { UserAvatar } from '../UserAvatar';

interface PanelProps {
  project: ProjectDetailData;
  onChanged: () => Promise<void>;
}

interface RoleFormValues {
  roleTitle: string;
}

/** Sidebar team roster with owner/admin controls and self-service leave. */
export function TeamPanel({ project, onChanged }: PanelProps) {
  const { user } = useAuth();
  const { message } = AntdApp.useApp();
  const [roleForm] = Form.useForm<RoleFormValues>();
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [savingRole, setSavingRole] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const canManage = project.viewer.canManage;
  const myMember = project.members.find((member) => member.userId === user?.id);
  const fillPercent = Math.min(100, Math.round((project.memberCount / Math.max(1, project.teamSize)) * 100));

  const openRoleEdit = (member: Member) => {
    setEditingMember(member);
    roleForm.setFieldsValue({ roleTitle: member.roleTitle });
  };

  const handleRoleSubmit = async (values: RoleFormValues) => {
    if (!editingMember) return;
    setSavingRole(true);
    try {
      await memberApi.update(project.id, editingMember.id, { roleTitle: values.roleTitle.trim() });
      message.success(`${editingMember.name}'s role has been updated.`);
      setEditingMember(null);
      await onChanged();
    } catch (error) {
      message.error(getErrorMessage(error, 'The role could not be updated.'));
    } finally {
      setSavingRole(false);
    }
  };

  const handleRemove = async (member: Member, isSelf: boolean) => {
    setBusyId(member.id);
    try {
      await memberApi.remove(project.id, member.id);
      message.success(isSelf ? 'You left the team.' : `${member.name} was removed from the team.`);
      await onChanged();
    } catch (error) {
      message.error(getErrorMessage(error, 'The team member could not be removed.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="lp-panel">
      <div className="lp-panel__head">
        <div>
          <h2>
            <TeamOutlined /> Team
          </h2>
          <p>
            {project.memberCount} of {project.teamSize} seats filled
          </p>
        </div>
      </div>

      <div className="lp-seat-bar" aria-hidden="true">
        <span style={{ width: `${fillPercent}%` }} />
      </div>

      <ul className="lp-team-list">
        {project.members.map((member) => (
          <li key={member.id} className="lp-team-member">
            <UserAvatar name={member.name} src={member.avatarUrl} size={42} />
            <div className="lp-team-member__info">
              <div className="lp-team-member__name">
                <strong>{member.name}</strong>
                {member.isOwner && <span className="lp-founder-badge">Founder</span>}
                {user?.id === member.userId && <span className="lp-you-badge">You</span>}
              </div>
              <span>
                {member.roleTitle}
                {member.major ? ` · ${member.major}` : ''}
              </span>
            </div>
            {canManage && !member.isOwner && (
              <span className="lp-team-member__actions">
                <Tooltip title="Change role">
                  <Button type="text" size="small" icon={<EditOutlined />} onClick={() => openRoleEdit(member)} aria-label={`Change role for ${member.name}`} />
                </Tooltip>
                <Popconfirm
                  title={`Remove ${member.name}?`}
                  description="They will need to apply again to rejoin."
                  okText="Remove"
                  okButtonProps={{ danger: true, loading: busyId === member.id }}
                  onConfirm={() => handleRemove(member, false)}
                >
                  <Button type="text" size="small" danger icon={<CloseOutlined />} aria-label={`Remove ${member.name}`} />
                </Popconfirm>
              </span>
            )}
          </li>
        ))}
      </ul>

      {myMember && !canManage && (
        <Popconfirm
          title="Leave this team?"
          description="You can apply again later if the project is still open."
          okText="Leave team"
          okButtonProps={{ danger: true, loading: busyId === myMember.id }}
          onConfirm={() => handleRemove(myMember, true)}
        >
          <Button block danger icon={<LogoutOutlined />} className="lp-leave-btn">
            Leave team
          </Button>
        </Popconfirm>
      )}

      <Modal
        open={Boolean(editingMember)}
        title={editingMember ? `Change role for ${editingMember.name}` : 'Change role'}
        okText="Save role"
        confirmLoading={savingRole}
        onCancel={() => setEditingMember(null)}
        onOk={() => roleForm.submit()}
        destroyOnClose
      >
        <Form<RoleFormValues> form={roleForm} layout="vertical" requiredMark={false} onFinish={handleRoleSubmit}>
          <Form.Item
            label="Role title"
            name="roleTitle"
            rules={[
              { required: true, message: 'Enter a role title.' },
              { min: 2, max: 40, message: 'Role title must be between 2 and 40 characters.' },
            ]}
          >
            <Input placeholder="e.g. Lead Frontend Developer" maxLength={40} showCount />
          </Form.Item>
        </Form>
      </Modal>
    </section>
  );
}

interface RequestsPanelProps extends PanelProps {
  /** Bumped by the parent after every mutation so the list stays in sync. */
  refreshKey: number;
}

/** Owner/admin inbox for join requests with accept / reject actions. */
export function JoinRequestsPanel({ project, refreshKey, onChanged }: RequestsPanelProps) {
  const { message } = AntdApp.useApp();
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const canManage = project.viewer.canManage;

  const load = useCallback(async () => {
    if (!canManage) return;
    setLoadError(null);
    try {
      const result = await requestApi.listForProject(project.id);
      setRequests(result.data);
    } catch (error) {
      setLoadError(getErrorMessage(error, 'Applications could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [canManage, project.id]);

  useEffect(() => {
    if (!canManage) return;
    setLoading(true);
    void load();
  }, [canManage, load, refreshKey]);

  if (!canManage) return null;

  const pending = requests.filter((request) => request.status === 'pending');
  const history = requests.filter((request) => request.status !== 'pending');

  const review = async (request: JoinRequest, status: 'accepted' | 'rejected') => {
    setBusyId(request.id);
    try {
      await requestApi.review(request.id, status);
      message.success(
        status === 'accepted'
          ? `${request.applicant?.name ?? 'The applicant'} joined the team.`
          : `Application from ${request.applicant?.name ?? 'the student'} was rejected.`,
      );
      await load();
      await onChanged();
    } catch (error) {
      message.error(getErrorMessage(error, 'The application could not be updated.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="lp-panel">
      <div className="lp-panel__head">
        <div>
          <h2>
            <UserAddOutlined /> Join requests
            {pending.length > 0 && <span className="lp-count-badge">{pending.length}</span>}
          </h2>
          <p>Students who want to join this project.</p>
        </div>
      </div>

      {loading ? (
        <InlineLoader label="Loading applications…" />
      ) : loadError ? (
        <div className="lp-inline-error" role="alert">
          <p>{loadError}</p>
          <Button size="small" onClick={() => { setLoading(true); void load(); }}>
            Try again
          </Button>
        </div>
      ) : requests.length === 0 ? (
        <div className="lp-panel__empty lp-panel__empty--compact">
          <span className="lp-panel__empty-icon">
            <InboxOutlined />
          </span>
          <strong>No applications yet</strong>
          <p>When students apply to join, their role, message and profile appear here for review.</p>
        </div>
      ) : (
        <>
          {pending.length === 0 ? (
            <div className="lp-inline-note lp-inline-note--success">You are all caught up — there are no pending applications.</div>
          ) : (
            <ul className="lp-request-list">
              {pending.map((request) => (
                <li key={request.id} className="lp-request-item">
                  <div className="lp-request-item__head">
                    <UserAvatar name={request.applicant?.name ?? 'Student'} src={request.applicant?.avatarUrl} size={38} />
                    <div className="lp-request-item__who">
                      <strong>{request.applicant?.name ?? 'Student'}</strong>
                      <span>
                        {request.applicant?.major || 'Student'} · {timeAgo(request.createdAt)}
                      </span>
                    </div>
                  </div>
                  <span className="lp-request-role">Wants to join as {request.roleWanted}</span>
                  <p>{request.message}</p>
                  <div className="lp-request-item__actions">
                    <Button
                      type="primary"
                      icon={<CheckOutlined />}
                      loading={busyId === request.id}
                      onClick={() => void review(request, 'accepted')}
                    >
                      Accept
                    </Button>
                    <Popconfirm
                      title="Reject this application?"
                      description="The student will see the decision in their dashboard."
                      okText="Reject"
                      okButtonProps={{ danger: true }}
                      onConfirm={() => review(request, 'rejected')}
                    >
                      <Button icon={<CloseOutlined />} disabled={busyId === request.id}>
                        Reject
                      </Button>
                    </Popconfirm>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {history.length > 0 && (
            <details className="lp-request-history">
              <summary>Processed applications ({history.length})</summary>
              <ul>
                {history.map((request) => (
                  <li key={request.id}>
                    <UserAvatar name={request.applicant?.name ?? 'Student'} src={request.applicant?.avatarUrl} size={30} />
                    <div>
                      <strong>{request.applicant?.name ?? 'Student'}</strong>
                      <span>
                        {request.roleWanted} · {formatDate(request.reviewedAt ?? request.updatedAt)}
                      </span>
                    </div>
                    <RequestStatusPill status={request.status} />
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}
