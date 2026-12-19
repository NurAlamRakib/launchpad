import { useState } from 'react';
import { App as AntdApp, Button, DatePicker, Form, Input, Modal, Popconfirm, Select, Tooltip } from 'antd';
import {
  CalendarOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  FlagOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { milestoneApi } from '../../api';
import { getErrorMessage } from '../../api/client';
import type { Milestone, MilestoneStatus, ProjectDetailData } from '../../types';
import { MILESTONE_STATUS, formatDate, formatDateOnly } from '../../utils/format';
import { MilestoneStatusPill } from '../StatusPill';

interface MilestonePanelProps {
  project: ProjectDetailData;
  onChanged: () => Promise<void>;
}

interface MilestoneFormValues {
  title: string;
  description?: string;
  dueDate?: Dayjs | null;
  status: MilestoneStatus;
}

const STATUS_OPTIONS = (Object.keys(MILESTONE_STATUS) as MilestoneStatus[]).map((value) => ({
  value,
  label: MILESTONE_STATUS[value].label,
}));

/** Project milestones: timeline, status transitions and owner/admin management. */
export function MilestonePanel({ project, onChanged }: MilestonePanelProps) {
  const { message } = AntdApp.useApp();
  const [form] = Form.useForm<MilestoneFormValues>();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Milestone | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const canManage = project.viewer.canManage;
  const canChangeStatus = canManage || project.viewer.isMember;
  const milestones = project.milestones;
  const completed = milestones.filter((item) => item.status === 'completed').length;

  const openCreate = () => {
    setEditing(null);
    form.setFieldsValue({ title: '', description: '', dueDate: null, status: 'planned' });
    setOpen(true);
  };

  const openEdit = (milestone: Milestone) => {
    setEditing(milestone);
    form.setFieldsValue({
      title: milestone.title,
      description: milestone.description,
      dueDate: milestone.dueDate ? dayjs(milestone.dueDate) : null,
      status: milestone.status,
    });
    setOpen(true);
  };

  const handleSubmit = async (values: MilestoneFormValues) => {
    setSaving(true);
    try {
      const payload = {
        title: values.title.trim(),
        description: values.description?.trim() ?? '',
        dueDate: values.dueDate ? values.dueDate.format('YYYY-MM-DD') : null,
        status: values.status,
      };
      if (editing) {
        await milestoneApi.update(editing.id, payload);
        message.success('Milestone updated.');
      } else {
        await milestoneApi.create(project.id, payload);
        message.success('Milestone added to the plan.');
      }
      setOpen(false);
      await onChanged();
    } catch (error) {
      message.error(getErrorMessage(error, 'The milestone could not be saved.'));
    } finally {
      setSaving(false);
    }
  };

  const handleStatus = async (milestone: Milestone, status: MilestoneStatus) => {
    if (status === milestone.status) return;
    setBusyId(milestone.id);
    try {
      await milestoneApi.updateStatus(milestone.id, status);
      message.success(`“${milestone.title}” moved to ${MILESTONE_STATUS[status].label.toLowerCase()}.`);
      await onChanged();
    } catch (error) {
      message.error(getErrorMessage(error, 'The milestone status could not be updated.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (milestone: Milestone) => {
    setBusyId(milestone.id);
    try {
      await milestoneApi.remove(milestone.id);
      message.success('Milestone deleted.');
      await onChanged();
    } catch (error) {
      message.error(getErrorMessage(error, 'The milestone could not be deleted.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="lp-panel" id="milestones">
      <div className="lp-panel__head">
        <div>
          <h2>
            <FlagOutlined /> Milestones
          </h2>
          <p>
            {milestones.length === 0
              ? 'Break the work into clear, dated deliverables.'
              : `${completed} of ${milestones.length} completed · keeps the team honest about scope.`}
          </p>
        </div>
        {canManage && (
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate} className="lp-btn-gradient">
            Add milestone
          </Button>
        )}
      </div>

      {milestones.length === 0 ? (
        <div className="lp-panel__empty">
          <span className="lp-panel__empty-icon">
            <FlagOutlined />
          </span>
          <strong>No milestones yet</strong>
          <p>
            {canManage
              ? 'Add the first deliverable so the team and visitors can follow your progress.'
              : 'The founder has not published a delivery plan yet. Check back soon.'}
          </p>
          {canManage && (
            <Button icon={<PlusOutlined />} onClick={openCreate}>
              Add the first milestone
            </Button>
          )}
        </div>
      ) : (
        <ol className="lp-milestones">
          {milestones.map((milestone, index) => (
            <li
              key={milestone.id}
              className={`lp-milestone${milestone.status === 'completed' ? ' is-completed' : ''}${
                milestone.isOverdue ? ' is-overdue' : ''
              }`}
            >
              <span className="lp-milestone__rail" aria-hidden="true">
                <span className="lp-milestone__dot">
                  {milestone.status === 'completed' ? <CheckCircleOutlined /> : index + 1}
                </span>
              </span>
              <div className="lp-milestone__card">
                <div className="lp-milestone__main">
                  <div className="lp-milestone__title-row">
                    <h3>{milestone.title}</h3>
                    <MilestoneStatusPill status={milestone.status} />
                    {milestone.isOverdue && <span className="lp-overdue">Overdue</span>}
                  </div>
                  {milestone.description && <p className="lp-milestone__desc">{milestone.description}</p>}
                  <div className="lp-milestone__meta">
                    <span>
                      <CalendarOutlined /> Due {formatDateOnly(milestone.dueDate)}
                    </span>
                    {milestone.completedAt && (
                      <span className="lp-milestone__done">
                        <CheckCircleOutlined /> Completed {formatDate(milestone.completedAt)}
                      </span>
                    )}
                  </div>
                </div>
                {(canChangeStatus || canManage) && (
                  <div className="lp-milestone__controls">
                    {canChangeStatus && (
                      <Tooltip title={canManage || canChangeStatus ? 'Update status' : undefined}>
                        <Select
                          size="small"
                          value={milestone.status}
                          loading={busyId === milestone.id}
                          onChange={(value: MilestoneStatus) => void handleStatus(milestone, value)}
                          options={STATUS_OPTIONS}
                          className="lp-milestone__select"
                          aria-label={`Status for ${milestone.title}`}
                        />
                      </Tooltip>
                    )}
                    {canManage && (
                      <span className="lp-milestone__icon-btns">
                        <Tooltip title="Edit milestone">
                          <Button type="text" size="small" icon={<EditOutlined />} onClick={() => openEdit(milestone)} aria-label="Edit milestone" />
                        </Tooltip>
                        <Popconfirm
                          title="Delete this milestone?"
                          description="Project progress will be recalculated."
                          okText="Delete"
                          okButtonProps={{ danger: true }}
                          onConfirm={() => handleDelete(milestone)}
                        >
                          <Tooltip title="Delete milestone">
                            <Button type="text" size="small" danger icon={<DeleteOutlined />} aria-label="Delete milestone" />
                          </Tooltip>
                        </Popconfirm>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}

      <Modal
        open={open}
        title={editing ? 'Edit milestone' : 'Add a milestone'}
        okText={editing ? 'Save changes' : 'Add milestone'}
        confirmLoading={saving}
        onCancel={() => setOpen(false)}
        onOk={() => form.submit()}
        destroyOnClose
      >
        <Form<MilestoneFormValues>
          form={form}
          layout="vertical"
          requiredMark={false}
          onFinish={handleSubmit}
          initialValues={{ status: 'planned' }}
        >
          <Form.Item
            label="Milestone title"
            name="title"
            rules={[
              { required: true, message: 'Give this milestone a clear title.' },
              { min: 3, max: 100, message: 'Title must be between 3 and 100 characters.' },
            ]}
          >
            <Input placeholder="e.g. Launch the MVP listing flow" maxLength={100} showCount />
          </Form.Item>
          <Form.Item
            label="Description (optional)"
            name="description"
            rules={[{ max: 600, message: 'Description must be at most 600 characters.' }]}
          >
            <Input.TextArea rows={3} placeholder="What does “done” look like for this milestone?" maxLength={600} showCount />
          </Form.Item>
          <div className="lp-form-row">
            <Form.Item label="Due date (optional)" name="dueDate" className="lp-form-row__grow">
              <DatePicker format="MMM D, YYYY" placeholder="Pick a target date" style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item label="Status" name="status" className="lp-form-row__status">
              <Select options={STATUS_OPTIONS} />
            </Form.Item>
          </div>
        </Form>
      </Modal>
    </section>
  );
}
