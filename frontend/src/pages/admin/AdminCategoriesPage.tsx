import { useCallback, useEffect, useState } from 'react';
import { App as AntdApp, Button, Form, Input, Modal, Popconfirm, Tooltip } from 'antd';
import {
  AppstoreOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { catalogApi } from '../../api';
import { getErrorMessage } from '../../api/client';
import type { Category } from '../../types';
import { CategoryIcon } from '../../components/CategoryIcon';
import { EmptyState, ErrorState, InlineLoader } from '../../components/States';

const PRESET_COLORS = ['#4F46E5', '#0EA5E9', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#14B8A6'];

interface CategoryValues {
  name: string;
  description?: string;
  color: string;
}

interface ColorFieldProps {
  value?: string;
  onChange?: (value: string) => void;
}

/** Swatch grid + free hex input, wired to Ant Design Form via value/onChange. */
function ColorField({ value, onChange }: ColorFieldProps) {
  return (
    <div className="lp-color-field">
      <div className="lp-color-field__swatches">
        {PRESET_COLORS.map((color) => (
          <button
            type="button"
            key={color}
            className={`lp-color-swatch${value?.toUpperCase() === color ? ' is-active' : ''}`}
            style={{ backgroundColor: color }}
            onClick={() => onChange?.(color)}
            aria-label={`Use colour ${color}`}
            aria-pressed={value?.toUpperCase() === color}
          />
        ))}
      </div>
      <Input
        value={value}
        onChange={(event) => onChange?.(event.target.value.toUpperCase())}
        maxLength={7}
        placeholder="#4F46E5"
        prefix={
          <span
            className="lp-color-preview"
            style={{ backgroundColor: /^#[0-9A-Fa-f]{6}$/.test(value ?? '') ? (value as string) : '#CBD5E1' }}
          />
        }
        aria-label="Hex colour"
      />
    </div>
  );
}

export function AdminCategoriesPage() {
  const { message } = AntdApp.useApp();
  const [form] = Form.useForm<CategoryValues>();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteBusyId, setDeleteBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await catalogApi.categories();
      setCategories(result.data);
    } catch (err) {
      setError(getErrorMessage(err, 'We could not load the categories.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    form.setFieldsValue({ name: '', description: '', color: '#4F46E5' });
    setModalOpen(true);
  };

  const openEdit = (category: Category) => {
    setEditing(category);
    form.setFieldsValue({ name: category.name, description: category.description, color: category.color });
    setModalOpen(true);
  };

  const handleSubmit = async (values: CategoryValues) => {
    setSaving(true);
    try {
      const payload = { name: values.name.trim(), description: values.description?.trim() ?? '', color: values.color };
      if (editing) {
        await catalogApi.updateCategory(editing.id, payload);
        message.success(`Category “${values.name.trim()}” updated.`);
      } else {
        await catalogApi.createCategory(payload);
        message.success(`Category “${values.name.trim()}” created.`);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      message.error(getErrorMessage(err, 'The category could not be saved.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (category: Category) => {
    setDeleteBusyId(category.id);
    try {
      await catalogApi.deleteCategory(category.id);
      message.success(`Category “${category.name}” deleted.`);
      await load();
    } catch (err) {
      message.error(getErrorMessage(err, 'The category could not be deleted.'));
    } finally {
      setDeleteBusyId(null);
    }
  };

  const totalProjects = categories.reduce((sum, category) => sum + category.projectCount, 0);

  return (
    <div>
      <div className="lp-admin-toolbar">
        <div>
          <strong>
            {categories.length} {categories.length === 1 ? 'category' : 'categories'}
          </strong>
          <span>
            {totalProjects} {totalProjects === 1 ? 'project' : 'projects'} distributed across the catalogue
          </span>
        </div>
        <div className="lp-admin-toolbar__actions">
          <Button icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>
            Refresh
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate} className="lp-btn-gradient">
            New category
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="lp-panel">
          <InlineLoader label="Loading categories…" />
        </div>
      ) : error ? (
        <ErrorState title="Categories could not be loaded" message={error} onRetry={() => void load()} />
      ) : categories.length === 0 ? (
        <EmptyState
          icon={<AppstoreOutlined />}
          title="No categories yet"
          description="Create the first category so students can publish projects."
          action={
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              New category
            </Button>
          }
        />
      ) : (
        <div className="lp-admin-cat-grid">
          {categories.map((category) => (
            <article key={category.id} className="lp-admin-cat" style={{ ['--cat-color' as string]: category.color }}>
              <div className="lp-admin-cat__top">
                <span className="lp-admin-cat__icon" style={{ color: category.color, backgroundColor: `${category.color}1A` }}>
                  <CategoryIcon slug={category.slug} />
                </span>
                <div className="lp-admin-cat__actions">
                  <Tooltip title="Edit category">
                    <Button type="text" icon={<EditOutlined />} onClick={() => openEdit(category)} aria-label={`Edit ${category.name}`} />
                  </Tooltip>
                  {category.projectCount > 0 ? (
                    <Tooltip title="Move or delete the projects in this category first.">
                      <Button type="text" danger icon={<DeleteOutlined />} disabled aria-label={`Delete ${category.name}`} />
                    </Tooltip>
                  ) : (
                    <Popconfirm
                      title={`Delete “${category.name}”?`}
                      description="This category is empty and will be removed permanently."
                      okText="Delete"
                      okButtonProps={{ danger: true, loading: deleteBusyId === category.id }}
                      onConfirm={() => handleDelete(category)}
                    >
                      <Button type="text" danger icon={<DeleteOutlined />} aria-label={`Delete ${category.name}`} />
                    </Popconfirm>
                  )}
                </div>
              </div>
              <h3>{category.name}</h3>
              <span className="lp-admin-cat__slug">/{category.slug}</span>
              <p>{category.description || 'No description yet.'}</p>
              <div className="lp-admin-cat__foot">
                <span className="lp-admin-cat__count">
                  <strong>{category.projectCount}</strong> {category.projectCount === 1 ? 'project' : 'projects'}
                </span>
                <span className="lp-admin-cat__hex">{category.color}</span>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? `Edit category` : 'Create a category'}
        okText={editing ? 'Save changes' : 'Create category'}
        confirmLoading={saving}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        destroyOnClose
      >
        <Form<CategoryValues> form={form} layout="vertical" requiredMark={false} onFinish={handleSubmit}>
          <Form.Item
            label="Category name"
            name="name"
            rules={[
              { required: true, message: 'Enter a category name.' },
              { min: 2, max: 40, message: 'Name must be between 2 and 40 characters.' },
            ]}
          >
            <Input placeholder="e.g. Robotics & Automation" maxLength={40} showCount />
          </Form.Item>
          <Form.Item
            label="Description"
            name="description"
            rules={[{ max: 240, message: 'Description must be at most 240 characters.' }]}
          >
            <Input.TextArea rows={2} placeholder="What kind of projects belong in this category?" maxLength={240} showCount />
          </Form.Item>
          <Form.Item
            label="Accent colour"
            name="color"
            rules={[
              { required: true, message: 'Choose a colour.' },
              { pattern: /^#[0-9A-Fa-f]{6}$/, message: 'Use a hex colour such as #4F46E5.' },
            ]}
          >
            <ColorField />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
