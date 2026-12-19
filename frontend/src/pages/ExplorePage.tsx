import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Input, Pagination, Select } from 'antd';
import { CloseOutlined, FilterOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { catalogApi, projectApi } from '../api';
import { getErrorMessage } from '../api/client';
import type { Category, PlatformOverview, ProjectCardData, ProjectSort, ProjectStatus, Tag } from '../types';
import { PROJECT_STATUS } from '../utils/format';
import { ProjectCard } from '../components/ProjectCard';
import { CardSkeleton, EmptyState, ErrorState } from '../components/States';
import { useAuth } from '../context/AuthContext';

const SORT_OPTIONS: Array<{ value: ProjectSort; label: string }> = [
  { value: 'newest', label: 'Newest first' },
  { value: 'popular', label: 'Most popular' },
  { value: 'title', label: 'Title A–Z' },
  { value: 'oldest', label: 'Oldest first' },
];

const PAGE_SIZE = 9;

export function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const q = (searchParams.get('q') ?? '').trim();
  const category = searchParams.get('category') ?? '';
  const status = searchParams.get('status') ?? '';
  const tag = searchParams.get('tag') ?? '';
  const sortParam = searchParams.get('sort');
  const sort: ProjectSort = SORT_OPTIONS.some((option) => option.value === sortParam) ? (sortParam as ProjectSort) : 'newest';
  const parsedPage = Number(searchParams.get('page') ?? '1');
  const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  const [searchText, setSearchText] = useState(q);
  const [items, setItems] = useState<ProjectCardData[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [overview, setOverview] = useState<PlatformOverview | null>(null);

  useEffect(() => {
    setSearchText(q);
  }, [q]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [catRes, tagRes, overviewRes] = await Promise.all([catalogApi.categories(), catalogApi.tags(), catalogApi.overview()]);
        if (!cancelled) {
          setCategories(catRes.data);
          setTags(tagRes.data);
          setOverview(overviewRes.data);
        }
      } catch {
        // Filters still work without metadata; the main list shows its own error state.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await projectApi.list({
        q: q || undefined,
        category: category || undefined,
        status: (status as ProjectStatus) || undefined,
        tag: tag || undefined,
        sort,
        page,
        limit: PAGE_SIZE,
      });
      setItems(res.data);
      setTotal(res.meta?.total ?? res.data.length);
    } catch (err) {
      setError(getErrorMessage(err, 'We could not load the project catalogue.'));
    } finally {
      setLoading(false);
    }
  }, [q, category, status, tag, sort, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateParams = useCallback(
    (patch: Record<string, string | null>) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          Object.entries(patch).forEach(([key, value]) => {
            if (value === null || value === '') next.delete(key);
            else next.set(key, value);
          });
          if (!('page' in patch)) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const clearFilters = () => {
    setSearchText('');
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const hasFilters = Boolean(q || category || status || tag || sort !== 'newest');
  const activeCategory = categories.find((item) => item.slug === category);
  const tagName = tags.find((item) => item.slug === tag)?.name ?? tag;
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(total, page * PAGE_SIZE);

  return (
    <div className="lp-explore">
      <section className="lp-page-head">
        <div className="lp-container lp-page-head__inner">
          <div>
            <span className="lp-kicker">Project catalogue</span>
            <h1>Explore student ventures</h1>
            <p>Search by keyword, filter by category, status or technology, and find a team that needs your skills.</p>
          </div>
          <div className="lp-page-head__stats" aria-label="Catalogue summary">
            <div>
              <strong>{overview ? overview.projects : '—'}</strong>
              <span>Live projects</span>
            </div>
            <div>
              <strong>{overview ? overview.launched : '—'}</strong>
              <span>Launched ventures</span>
            </div>
            <div>
              <strong>{overview ? overview.collaborators : '—'}</strong>
              <span>Team memberships</span>
            </div>
          </div>
        </div>
      </section>

      <section className="lp-container lp-explore__body">
        <div className="lp-filter-card">
          <div className="lp-filter-row">
            <Input.Search
              className="lp-filter-search"
              placeholder="Search projects, summaries or descriptions…"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              onSearch={(value) => updateParams({ q: value.trim() || null })}
              enterButton={<span><SearchOutlined /> Search</span>}
              size="large"
              allowClear
              aria-label="Search projects"
            />
            <Select
              className="lp-filter-select"
              size="large"
              value={category}
              onChange={(value) => updateParams({ category: value })}
              options={[{ value: '', label: 'All categories' }, ...categories.map((item) => ({ value: item.slug, label: item.name }))]}
              aria-label="Filter by category"
            />
            <Select
              className="lp-filter-select"
              size="large"
              value={status}
              onChange={(value) => updateParams({ status: value })}
              options={[
                { value: '', label: 'Any status' },
                ...Object.entries(PROJECT_STATUS)
                  .filter(([key]) => key !== 'archived')
                  .map(([key, meta]) => ({ value: key, label: meta.label })),
              ]}
              aria-label="Filter by status"
            />
            <Select
              className="lp-filter-select"
              size="large"
              value={sort}
              onChange={(value) => updateParams({ sort: value === 'newest' ? null : value })}
              options={SORT_OPTIONS}
              aria-label="Sort projects"
            />
          </div>

          <div className="lp-tag-filter">
            <span className="lp-tag-filter__label">
              <FilterOutlined /> Popular tags
            </span>
            <div className="lp-tag-filter__list">
              {tags.slice(0, 12).map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`lp-chip${tag === item.slug ? ' is-active' : ''}`}
                  onClick={() => updateParams({ tag: tag === item.slug ? null : item.slug })}
                  aria-pressed={tag === item.slug}
                >
                  {item.name}
                  {typeof item.usageCount === 'number' && <em>{item.usageCount}</em>}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="lp-results-bar">
          <div className="lp-results-bar__text">
            <strong>{loading ? 'Finding projects…' : `${total} ${total === 1 ? 'project' : 'projects'} found`}</strong>
            {!loading && total > 0 && (
              <span>
                Showing {from}–{to} of {total}
              </span>
            )}
            {(activeCategory || tagName || status) && (
              <span className="lp-results-bar__filters">
                {activeCategory && <em>Category: {activeCategory.name}</em>}
                {status && <em>Status: {PROJECT_STATUS[status as ProjectStatus]?.label ?? status}</em>}
                {tagName && <em>Tag: {tagName}</em>}
                {q && <em>Search: “{q}”</em>}
              </span>
            )}
          </div>
          {hasFilters && (
            <Button type="link" icon={<CloseOutlined />} onClick={clearFilters} className="lp-clear-btn">
              Clear all filters
            </Button>
          )}
        </div>

        {error ? (
          <ErrorState title="Could not load projects" message={error} onRetry={() => void load()} />
        ) : loading ? (
          <CardSkeleton count={6} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<SearchOutlined />}
            title="No projects match these filters"
            description={
              hasFilters
                ? 'Try removing a filter, searching for a different keyword, or explore everything on LaunchPad.'
                : 'The catalogue is empty right now. Be the first student to publish a venture!'
            }
            action={
              hasFilters ? (
                <Button type="primary" onClick={clearFilters}>
                  Clear all filters
                </Button>
              ) : (
                <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate(user ? '/projects/new' : '/register')}>
                  Publish the first project
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="lp-card-grid">
              {items.map((project) => (
                <ProjectCard key={project.id} project={project} />
              ))}
            </div>
            {total > PAGE_SIZE && (
              <div className="lp-pagination">
                <Pagination
                  current={page}
                  pageSize={PAGE_SIZE}
                  total={total}
                  showSizeChanger={false}
                  onChange={(nextPage) => {
                    updateParams({ page: nextPage === 1 ? null : String(nextPage) });
                    window.scrollTo({ top: 240, behavior: 'smooth' });
                  }}
                />
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
