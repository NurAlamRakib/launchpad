import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Skeleton } from 'antd';
import {
  ArrowRightOutlined,
  CheckCircleFilled,
  FlagOutlined,
  MessageOutlined,
  PlusOutlined,
  RocketOutlined,
  SafetyCertificateOutlined,
  StarFilled,
  ThunderboltOutlined,
  TrophyOutlined,
  UserAddOutlined,
} from '@ant-design/icons';
import { catalogApi, projectApi } from '../api';
import { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { Category, PlatformOverview, ProjectCardData } from '../types';
import { CategoryIcon } from '../components/CategoryIcon';
import { ProjectCard } from '../components/ProjectCard';
import { ErrorState } from '../components/States';
import { ProjectStatusPill } from '../components/StatusPill';
import { UserAvatar } from '../components/UserAvatar';
import { categoryGradient } from '../utils/format';

const STEPS = [
  {
    icon: <ThunderboltOutlined />,
    title: 'Publish your idea',
    text: 'Turn a rough thought into a clear project page with a category, tech tags, team size and a short pitch.',
  },
  {
    icon: <UserAddOutlined />,
    title: 'Build your team',
    text: 'Students apply with a role and a short message. Accept the right teammates in one click and grow the roster.',
  },
  {
    icon: <FlagOutlined />,
    title: 'Track milestones',
    text: 'Break the work into dated milestones. Everyone on the team can move them forward and watch progress climb.',
  },
  {
    icon: <MessageOutlined />,
    title: 'Collect feedback & launch',
    text: 'Invite the campus community to review your venture, learn from ratings and launch when you are ready.',
  },
];

const STUDENT_PERKS = [
  'Publish unlimited project ventures',
  'Apply to join teams and manage applications',
  'Plan milestones with due dates and progress',
  'Bookmark ideas and leave peer feedback',
];

const ADMIN_PERKS = [
  'Moderate the catalogue and feature standout projects',
  'Manage student accounts, roles and suspensions',
  'Curate categories and technology tags',
  'Track growth with analytics and a CSV export',
];

export function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [overview, setOverview] = useState<PlatformOverview | null>(null);
  const [featured, setFeatured] = useState<ProjectCardData[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [overviewRes, featuredRes, categoriesRes] = await Promise.all([
        catalogApi.overview(),
        projectApi.list({ featured: true, sort: 'popular', limit: 3 }),
        catalogApi.categories(),
      ]);
      setOverview(overviewRes.data);
      setFeatured(featuredRes.data);
      setCategories(categoriesRes.data);
    } catch (err) {
      setError(getErrorMessage(err, 'We could not load the LaunchPad overview.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const heroProject = featured[0];
  const stats = [
    { value: overview?.projects ?? '—', label: 'Student projects' },
    { value: overview?.launched ?? '—', label: 'Ventures launched' },
    { value: overview?.students ?? '—', label: 'Student builders' },
    { value: overview?.categories ?? '—', label: 'Project categories' },
  ];

  return (
    <div className="lp-home">
      {/* ---------------------------------------------------------------- Hero */}
      <section className="lp-hero">
        <div className="lp-hero__glow lp-hero__glow--a" aria-hidden="true" />
        <div className="lp-hero__glow lp-hero__glow--b" aria-hidden="true" />
        <div className="lp-container lp-hero__inner">
          <div className="lp-hero__copy">
            <span className="lp-eyebrow">
              <span className="lp-eyebrow__dot" /> The student startup &amp; project incubator
            </span>
            <h1>
              Turn campus ideas into <span className="lp-text-gradient">launched ventures.</span>
            </h1>
            <p className="lp-hero__lead">
              LaunchPad is where students publish projects, find collaborators, plan milestones and collect honest feedback —
              all in one place built for the way campus teams actually work.
            </p>
            <div className="lp-hero__actions">
              <Button type="primary" size="large" className="lp-btn-gradient lp-btn-xl" onClick={() => navigate('/explore')}>
                Explore projects <ArrowRightOutlined />
              </Button>
              <Button
                size="large"
                className="lp-btn-ghost-light lp-btn-xl"
                icon={<PlusOutlined />}
                onClick={() => navigate(user ? '/projects/new' : '/register')}
              >
                Start a project
              </Button>
            </div>
            <div className="lp-hero__stats">
              {stats.map((stat) => (
                <div key={stat.label} className="lp-hero__stat">
                  <strong>{stat.value}</strong>
                  <span>{stat.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lp-hero__visual" aria-hidden={loading || !heroProject}>
            <div className="lp-hero__ring lp-hero__ring--one" />
            <div className="lp-hero__ring lp-hero__ring--two" />
            {loading ? (
              <div className="lp-hero-card lp-hero-card--main">
                <Skeleton active paragraph={{ rows: 5 }} />
              </div>
            ) : heroProject ? (
              <>
                <div
                  className="lp-hero-card lp-hero-card--main"
                  style={{ background: categoryGradient(heroProject.category.color) }}
                >
                  <div className="lp-hero-card__top">
                    <span className="lp-hero-card__chip">
                      <CategoryIcon slug={heroProject.category.slug} /> {heroProject.category.name}
                    </span>
                    <span className="lp-hero-card__featured">
                      <StarFilled /> Featured venture
                    </span>
                  </div>
                  <h3>{heroProject.title}</h3>
                  <p>{heroProject.summary}</p>
                  <div className="lp-hero-card__progress">
                    <div className="lp-hero-card__progress-head">
                      <span>Milestone progress</span>
                      <strong>{heroProject.progress}%</strong>
                    </div>
                    <div className="lp-hero-card__bar">
                      <span style={{ width: `${Math.max(heroProject.progress, 4)}%` }} />
                    </div>
                  </div>
                  <div className="lp-hero-card__bottom">
                    <div className="lp-hero-card__team">
                      <UserAvatar name={heroProject.owner.name} size={30} />
                      <span>
                        {heroProject.owner.name} · {heroProject.memberCount} members
                      </span>
                    </div>
                    <ProjectStatusPill status={heroProject.status} />
                  </div>
                </div>

                <div className="lp-hero-float lp-hero-float--a">
                  <span className="lp-hero-float__icon lp-hero-float__icon--green">
                    <CheckCircleFilled />
                  </span>
                  <div>
                    <strong>Join request accepted</strong>
                    <span>Welcome to the team!</span>
                  </div>
                </div>
                <div className="lp-hero-float lp-hero-float--b">
                  <span className="lp-hero-float__icon lp-hero-float__icon--amber">
                    <TrophyOutlined />
                  </span>
                  <div>
                    <strong>Milestone completed</strong>
                    <span>Progress just went up</span>
                  </div>
                </div>
              </>
            ) : (
              <div className="lp-hero-card lp-hero-card--main">
                <h3>Your idea could be next</h3>
                <p>Publish the first featured venture on LaunchPad and start building your team today.</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------------- Steps */}
      <section className="lp-section lp-how" id="how">
        <div className="lp-container">
          <div className="lp-section__head">
            <span className="lp-kicker">How LaunchPad works</span>
            <h2>From messy idea to real project in four steps</h2>
            <p>Every feature is designed around one journey: helping student ideas become shipped, well-rounded ventures.</p>
          </div>
          <div className="lp-steps">
            {STEPS.map((step, index) => (
              <div className="lp-step" key={step.title}>
                <span className="lp-step__num">0{index + 1}</span>
                <span className="lp-step__icon">{step.icon}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ Featured */}
      <section className="lp-section lp-section--tint">
        <div className="lp-container">
          <div className="lp-section__head lp-section__head--row">
            <div>
              <span className="lp-kicker">Featured ventures</span>
              <h2>Built by students, for campus</h2>
              <p>A snapshot of projects the LaunchPad team is highlighting this week.</p>
            </div>
            <Button type="link" onClick={() => navigate('/explore')} className="lp-link-btn">
              View all projects <ArrowRightOutlined />
            </Button>
          </div>

          {loading ? (
            <div className="lp-card-grid">
              {[0, 1, 2].map((item) => (
                <div className="lp-skeleton-card" key={item}>
                  <Skeleton active paragraph={{ rows: 4 }} />
                </div>
              ))}
            </div>
          ) : error ? (
            <ErrorState compact title="Featured projects are unavailable" message={error} onRetry={() => void load()} />
          ) : featured.length === 0 ? (
            <div className="lp-inline-empty">No featured ventures yet. Feature a project from the admin console to see it here.</div>
          ) : (
            <div className="lp-card-grid">
              {featured.map((project) => (
                <ProjectCard key={project.id} project={project} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ---------------------------------------------------------- Categories */}
      <section className="lp-section">
        <div className="lp-container">
          <div className="lp-section__head">
            <span className="lp-kicker">Explore by category</span>
            <h2>Find the corner of campus that needs your idea</h2>
            <p>Curated by administrators, every category groups ventures around a shared challenge.</p>
          </div>
          {loading ? (
            <div className="lp-cat-grid">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((item) => (
                <div className="lp-cat-tile lp-cat-tile--skeleton" key={item}>
                  <Skeleton active paragraph={{ rows: 1 }} />
                </div>
              ))}
            </div>
          ) : (
            <div className="lp-cat-grid">
              {categories.map((category) => (
                <button
                  type="button"
                  key={category.id}
                  className="lp-cat-tile"
                  onClick={() => navigate(`/explore?category=${encodeURIComponent(category.slug)}`)}
                  style={{ ['--cat-color' as string]: category.color }}
                >
                  <span className="lp-cat-tile__icon" style={{ color: category.color, backgroundColor: `${category.color}1A` }}>
                    <CategoryIcon slug={category.slug} />
                  </span>
                  <span className="lp-cat-tile__body">
                    <strong>{category.name}</strong>
                    <span>{category.description}</span>
                  </span>
                  <span className="lp-cat-tile__meta">
                    <b>{category.projectCount}</b>
                    <span>{category.projectCount === 1 ? 'project' : 'projects'}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* --------------------------------------------------------------- Roles */}
      <section className="lp-section lp-section--tint">
        <div className="lp-container">
          <div className="lp-section__head">
            <span className="lp-kicker">Roles &amp; permissions</span>
            <h2>One platform, two focused workspaces</h2>
            <p>Role-based access control keeps the student experience simple while giving administrators the controls they need.</p>
          </div>
          <div className="lp-role-grid">
            <div className="lp-role-card">
              <div className="lp-role-card__head">
                <span className="lp-role-card__icon lp-role-card__icon--indigo">
                  <RocketOutlined />
                </span>
                <div>
                  <h3>For student founders</h3>
                  <p>Publish, team up, track and launch</p>
                </div>
              </div>
              <ul>
                {STUDENT_PERKS.map((perk) => (
                  <li key={perk}>
                    <CheckCircleFilled /> {perk}
                  </li>
                ))}
              </ul>
              <Button type="primary" block size="large" className="lp-btn-gradient" onClick={() => navigate('/register')}>
                Join as a student
              </Button>
            </div>
            <div className="lp-role-card lp-role-card--dark">
              <div className="lp-role-card__head">
                <span className="lp-role-card__icon lp-role-card__icon--amber">
                  <SafetyCertificateOutlined />
                </span>
                <div>
                  <h3>For administrators</h3>
                  <p>Curate, moderate and measure</p>
                </div>
              </div>
              <ul>
                {ADMIN_PERKS.map((perk) => (
                  <li key={perk}>
                    <CheckCircleFilled /> {perk}
                  </li>
                ))}
              </ul>
              <Button size="large" block className="lp-btn-ghost-light" onClick={() => navigate('/login', { state: { demo: 'admin' } })}>
                Open admin demo
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------------------- CTA */}
      <section className="lp-cta-wrap">
        <div className="lp-container">
          <div className="lp-cta">
            <div className="lp-cta__glow" aria-hidden="true" />
            <div>
              <span className="lp-kicker lp-kicker--light">Ready when you are</span>
              <h2>Have an idea worth building?</h2>
              <p>Your campus is the perfect first market. Publish your venture in minutes and let the right teammates find you.</p>
            </div>
            <div className="lp-cta__actions">
              <Button size="large" className="lp-btn-white lp-btn-xl" icon={<PlusOutlined />} onClick={() => navigate(user ? '/projects/new' : '/register')}>
                Start your project
              </Button>
              <Button size="large" className="lp-btn-ghost-light lp-btn-xl" onClick={() => navigate('/explore')}>
                Browse projects
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
