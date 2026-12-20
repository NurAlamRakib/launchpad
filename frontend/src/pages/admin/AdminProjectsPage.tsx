import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { App as AntdApp, Button, Input, Popconfirm, Progress, Select, Space, Switch, Table, Tooltip } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  DeleteOutlined,
  EyeOutlined,
  MessageOutlined,
  ReloadOutlined,
  StarFilled,
  StarOutlined,
} from '@ant-design/icons';
import { projectApi } from '../../api';
import { getErrorMessage } from '../../api/client';
import type { ProjectCardData, ProjectStatus } from '../../types';
import { PROJECT_STATUS, formatDate } from '../../utils/format';
import { CategoryIcon } from '../../components/CategoryIcon';
import { ProjectStatusPill } from '../../components/StatusPill';
import { ErrorState } from '../../components/States';

const PAGE_SIZE = 7;

interface Filters {
  q?: string;
  status?: ProjectStatus;
  featured?: 'featured' | 'unfeatured';
}

export function AdminProjectsPage() {
  const { message } = AntdApp.useApp();
  const [filters, setFilters] = useState<Filters>({});
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ProjectCardData[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [featureBusyId, setFeatureBusyId] = useState<number | null>(null);
  const [deleteBusyId, setDeleteBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await projectApi.list({
        q: filters.q,
        status: filters.status,
        featured: filters.featured === undefined ? undefined : filters.featured === 'featured',
        sort: 'newest',
        page,
        limit: PAGE_SIZE,
      });
      setData(result.data);
      setTotal(result.meta?.total ?? result.data.length);
    } catch (err) {
      setError(getErrorMessage(err, 'We could not load the project catalogue.'));
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleFeature = async (project: ProjectCardData, featured: boolean) => {
    setFeatureBusyId(project.id);
    try {
      await projectApi.feature(project.id, featured);
      message.success(featured ? `“${project.title}” is now featured on the home page.` : `“${project.title}” was removed from featured.`);
      await load();
    } catch (err) {
      message.error(getErrorMessage(err, 'The featured status could not be updated.'));
    } finally {
      setFeatureBusyId(null);
    }
  };

  const handleDelete = async (project: ProjectCardData) => {
    setDeleteBusyId(project.id);
    try {
      await projectApi.remove(project.id);
      message.success(`“${project.title}” was deleted.`);
      if (data.length === 1 && page > 1) setPage(page - 1);
      else await load();
    } catch (err) {
      message.error(getErrorMessage(err, 'The project could not be deleted.'));
    } finally {
      setDeleteBusyId(null);
    }
  };

  const columns: ColumnsType<ProjectCardData> = [
    {
      title: 'Project',
      key: 'project',
      render: (_, record) => (
        <div className="lp-table-project">
          <span className="lp-table-project__icon" style={{ backgroundColor: `${record.category.color}1A`, color: record.category.color }}>
            <CategoryIcon slug={record.category.slug} />
          </span>
          <div>
            <Link to={`/projects/${record.id}`} className="lp-table-project__title">
              {record.title}
            </Link>
            <span>
              {record.category.name} · started {formatDate(record.createdAt)}
            </span>
          </div>
        </div>
      ),
    },
    {
      title: 'Owner',
      key: 'owner',
      width: 140,
      render: (_, record) => record.owner.name,
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 112,
      render: (status: ProjectStatus) => <ProjectStatusPill status={status} />,
    },
    {
      title: 'Progress',
      key: 'progress',
      width: 138,
      render: (_, record) => (
        <div className="lp-table-progress">
          <Progress percent={record.progress} size="small" showInfo={false} strokeColor={record.category.color} trailColor="#EEEDF7" />
          <span>
            {record.milestoneCompleted}/{record.milestoneTotal} · {record.progress}%
          </span>
        </div>
      ),
    },
    {
      title: 'Engagement',
      key: 'engagement',
      width: 120,
      render: (_, record) => (
        <div className="lp-table-engagement">
          <span>
            <StarOutlined /> {record.bookmarkCount}
          </span>
          <span>
            <MessageOutlined /> {record.feedbackCount}
          </span>
        </div>
      ),
    },
    {
      title: 'Featured',
      key: 'featured',
      width: 88,
      render: (_, record) => (
        <Tooltip title={record.isFeatured ? 'Shown on the home page' : 'Not featured'}>
          <Switch
            checked={record.isFeatured}
            loading={featureBusyId === record.id}
            onChange={(checked) => void handleFeature(record, checked)}
            checkedChildren={<StarFilled />}
            unCheckedChildren={<StarOutlined />}
            aria-label={`Feature ${record.title}`}
          />
        </Tooltip>
      ),
    },
    {
      title: 'Actions',
      key: 'actions',
      width: 96,
      render: (_, record) => (
        <Space size={4}>
          <Tooltip title="View public page">
            <Link to={`/projects/${record.id}`} aria-label={`View ${record.title}`}>
              <Button size="small" icon={<EyeOutlined />} />
            </Link>
          </Tooltip>
          <Popconfirm
            title="Delete this project?"
            description="Milestones, team, feedback and bookmarks are removed too."
            okText="Delete"
            okButtonProps={{ danger: true, loading: deleteBusyId === record.id }}
            onConfirm={() => handleDelete(record)}
          >
            <Button size="small" danger icon={<DeleteOutlined />} aria-label={`Delete ${record.title}`} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div className="lp-admin-toolbar">
        <div className="lp-admin-filters">
          <Input.Search
            allowClear
            placeholder="Search projects by title or description…"
            onSearch={(value) => {
              setPage(1);
              setFilters((prev) => ({ ...prev, q: value.trim() || undefined }));
            }}
            style={{ width: 320 }}
            aria-label="Search projects"
          />
          <Select
            allowClear
            placeholder="Any status"
            value={filters.status}
            onChange={(value?: ProjectStatus) => {
              setPage(1);
              setFilters((prev) => ({ ...prev, status: value }));
            }}
            options={Object.entries(PROJECT_STATUS).map(([value, meta]) => ({ value, label: meta.label }))}
            style={{ width: 150 }}
            aria-label="Filter by status"
          />
          <Select
            allowClear
            placeholder="Featured or not"
            value={filters.featured}
            onChange={(value?: 'featured' | 'unfeatured') => {
              setPage(1);
              setFilters((prev) => ({ ...prev, featured: value }));
            }}
            options={[
              { value: 'featured', label: 'Featured only' },
              { value: 'unfeatured', label: 'Not featured' },
            ]}
            style={{ width: 170 }}
            aria-label="Filter by featured status"
          />
        </div>
        <Button icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>
          Refresh
        </Button>
      </div>

      {error ? (
        <ErrorState title="Projects could not be loaded" message={error} onRetry={() => void load()} />
      ) : (
        <div className="lp-panel lp-admin-table-card">
          <Table<ProjectCardData>
            rowKey="id"
            columns={columns}
            dataSource={data}
            loading={loading}
            scroll={{ x: 980 }}
            locale={{ emptyText: 'No projects match these filters.' }}
            pagination={{
              current: page,
              pageSize: PAGE_SIZE,
              total,
              showSizeChanger: false,
              onChange: (next) => setPage(next),
              showTotal: (count, range) => `${range[0]}–${range[1]} of ${count} projects`,
            }}
          />
        </div>
      )}
    </div>
  );
}
