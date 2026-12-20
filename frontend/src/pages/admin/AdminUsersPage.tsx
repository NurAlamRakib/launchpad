import { useCallback, useEffect, useState } from 'react';
import { App as AntdApp, Badge, Button, Input, Select, Space, Table, Tag, Tooltip } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CheckCircleOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  StopOutlined,
  UserSwitchOutlined,
} from '@ant-design/icons';
import { adminApi } from '../../api';
import { getErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { AdminUser, Role, UserStatus } from '../../types';
import { formatDate } from '../../utils/format';
import { UserAvatar } from '../../components/UserAvatar';
import { ErrorState } from '../../components/States';

const PAGE_SIZE = 8;

interface Filters {
  q?: string;
  role?: Role;
  status?: UserStatus;
}

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const { message, modal } = AntdApp.useApp();
  const [filters, setFilters] = useState<Filters>({});
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await adminApi.users({ q: filters.q, role: filters.role, status: filters.status, page, limit: PAGE_SIZE });
      setData(result.data);
      setTotal(result.meta?.total ?? result.data.length);
    } catch (err) {
      setError(getErrorMessage(err, 'We could not load the user directory.'));
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleRole = (record: AdminUser) => {
    const nextRole: Role = record.role === 'admin' ? 'student' : 'admin';
    modal.confirm({
      title: nextRole === 'admin' ? `Make ${record.name} an administrator?` : `Remove administrator access from ${record.name}?`,
      content:
        nextRole === 'admin'
          ? 'Administrators can manage users, categories and every project, and can open the admin console. Their current sessions will be refreshed.'
          : 'They keep their account, projects and data, but lose access to the admin console. Their current sessions will be refreshed.',
      okText: nextRole === 'admin' ? 'Make administrator' : 'Make student',
      okButtonProps: nextRole === 'student' ? { danger: true } : undefined,
      onOk: async () => {
        try {
          await adminApi.updateUser(record.id, { role: nextRole });
          message.success(`${record.name} is now ${nextRole === 'admin' ? 'an administrator' : 'a student'}.`);
          await load();
        } catch (err) {
          message.error(getErrorMessage(err, 'The role could not be updated.'));
        }
      },
    });
  };

  const toggleStatus = (record: AdminUser) => {
    const nextStatus: UserStatus = record.status === 'active' ? 'suspended' : 'active';
    modal.confirm({
      title: nextStatus === 'suspended' ? `Suspend ${record.name}'s account?` : `Reactivate ${record.name}'s account?`,
      content:
        nextStatus === 'suspended'
          ? 'Suspended users are signed out immediately and cannot log in or use the API until reactivated. Their projects remain visible.'
          : 'The account will be able to sign in again. For security, the user must log in again to get a fresh session.',
      okText: nextStatus === 'suspended' ? 'Suspend account' : 'Reactivate account',
      okButtonProps: nextStatus === 'suspended' ? { danger: true } : undefined,
      onOk: async () => {
        try {
          await adminApi.updateUser(record.id, { status: nextStatus });
          message.success(`${record.name}'s account is now ${nextStatus}.`);
          await load();
        } catch (err) {
          message.error(getErrorMessage(err, 'The account status could not be updated.'));
        }
      },
    });
  };

  const columns: ColumnsType<AdminUser> = [
    {
      title: 'User',
      key: 'user',
      width: 280,
      render: (_, record) => (
        <div className="lp-table-user">
          <UserAvatar name={record.name} src={record.avatarUrl} size={38} />
          <div>
            <strong>
              {record.name}
              {record.id === currentUser?.id && <span className="lp-you-badge">You</span>}
            </strong>
            <span>{record.email}</span>
          </div>
        </div>
      ),
    },
    {
      title: 'Role',
      dataIndex: 'role',
      key: 'role',
      width: 150,
      render: (role: Role) =>
        role === 'admin' ? (
          <Tag color="geekblue" icon={<SafetyCertificateOutlined />} className="lp-table-tag">
            Administrator
          </Tag>
        ) : (
          <Tag className="lp-table-tag">Student</Tag>
        ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 130,
      render: (status: UserStatus) => <Badge status={status === 'active' ? 'success' : 'error'} text={status === 'active' ? 'Active' : 'Suspended'} />,
    },
    {
      title: 'Projects',
      dataIndex: 'projectCount',
      key: 'projectCount',
      width: 92,
      align: 'center',
    },
    {
      title: 'Joined',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 126,
      render: (value: string) => formatDate(value),
    },
    {
      title: 'Actions',
      key: 'actions',
      width: 250,
      render: (_, record) => {
        const isSelf = record.id === currentUser?.id;
        if (isSelf) {
          return (
            <Tooltip title="You cannot change your own role or status.">
              <span className="lp-muted">Current administrator</span>
            </Tooltip>
          );
        }
        return (
          <Space size={8} wrap>
            <Button size="small" icon={<UserSwitchOutlined />} onClick={() => toggleRole(record)}>
              {record.role === 'admin' ? 'Make student' : 'Make admin'}
            </Button>
            <Button
              size="small"
              danger={record.status === 'active'}
              icon={record.status === 'active' ? <StopOutlined /> : <CheckCircleOutlined />}
              onClick={() => toggleStatus(record)}
            >
              {record.status === 'active' ? 'Suspend' : 'Activate'}
            </Button>
          </Space>
        );
      },
    },
  ];

  return (
    <div>
      <div className="lp-admin-toolbar">
        <div className="lp-admin-filters">
          <Input.Search
            allowClear
            placeholder="Search by name or email…"
            onSearch={(value) => {
              setPage(1);
              setFilters((prev) => ({ ...prev, q: value.trim() || undefined }));
            }}
            style={{ width: 280 }}
            aria-label="Search users"
          />
          <Select
            allowClear
            placeholder="All roles"
            value={filters.role}
            onChange={(value?: Role) => {
              setPage(1);
              setFilters((prev) => ({ ...prev, role: value }));
            }}
            options={[
              { value: 'student', label: 'Students' },
              { value: 'admin', label: 'Administrators' },
            ]}
            style={{ width: 165 }}
            aria-label="Filter by role"
          />
          <Select
            allowClear
            placeholder="Any status"
            value={filters.status}
            onChange={(value?: UserStatus) => {
              setPage(1);
              setFilters((prev) => ({ ...prev, status: value }));
            }}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'suspended', label: 'Suspended' },
            ]}
            style={{ width: 155 }}
            aria-label="Filter by status"
          />
        </div>
        <Button icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>
          Refresh
        </Button>
      </div>

      {error ? (
        <ErrorState title="Users could not be loaded" message={error} onRetry={() => void load()} />
      ) : (
        <div className="lp-panel lp-admin-table-card">
          <Table<AdminUser>
            rowKey="id"
            columns={columns}
            dataSource={data}
            loading={loading}
            scroll={{ x: 1000 }}
            locale={{ emptyText: 'No users match these filters.' }}
            pagination={{
              current: page,
              pageSize: PAGE_SIZE,
              total,
              showSizeChanger: false,
              onChange: (next) => setPage(next),
              showTotal: (count, range) => `${range[0]}–${range[1]} of ${count} users`,
            }}
          />
        </div>
      )}
    </div>
  );
}
