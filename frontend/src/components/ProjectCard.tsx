import { BookOutlined, BookFilled, StarFilled, TeamOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import type { ProjectCardData } from '../types';
import { categoryGradient, formatDate, rgba } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';
import { ProjectStatusPill } from './StatusPill';
import { UserAvatar } from './UserAvatar';

interface ProjectCardProps {
  project: ProjectCardData;
}

/** Catalogue card with a generated cover (category colour + progress ring) and key signals. */
export function ProjectCard({ project }: ProjectCardProps) {
  const navigate = useNavigate();
  const color = project.category?.color || '#4F46E5';
  const ringCircumference = 2 * Math.PI * 17;
  const ringOffset = ringCircumference * (1 - Math.min(100, Math.max(0, project.progress)) / 100);

  return (
    <article
      className="lp-project-card"
      role="link"
      tabIndex={0}
      onClick={() => navigate(`/projects/${project.id}`)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          navigate(`/projects/${project.id}`);
        }
      }}
      aria-label={`View project ${project.title}`}
    >
      <div className="lp-project-card__cover" style={{ background: categoryGradient(color) }}>
        <div className="lp-project-card__pattern" aria-hidden="true" />
        <div className="lp-project-card__cover-top">
          <span className="lp-project-card__category">
            <CategoryIcon slug={project.category?.slug} />
            {project.category?.name ?? 'Uncategorised'}
          </span>
          <span className="lp-project-card__status">
            <ProjectStatusPill status={project.status} />
          </span>
        </div>
        <div className="lp-project-card__cover-bottom">
          <div className="lp-project-card__cover-info">
            {project.isFeatured && (
              <span className="lp-project-card__featured">
                <StarFilled /> Featured
              </span>
            )}
            <span className="lp-project-card__date">Started {formatDate(project.createdAt)}</span>
          </div>
          <div
            className="lp-project-card__ring"
            title={`${project.progress}% of milestones completed`}
          >
            <svg viewBox="0 0 40 40" width="44" height="44" aria-hidden="true">
              <circle cx="20" cy="20" r="17" fill="none" stroke={rgba('#FFFFFF', 0.28)} strokeWidth="3.5" />
              <circle
                cx="20"
                cy="20"
                r="17"
                fill="none"
                stroke="#fff"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                transform="rotate(-90 20 20)"
              />
            </svg>
            <span>{project.progress}%</span>
          </div>
        </div>
      </div>

      <div className="lp-project-card__body">
        <h3 className="lp-project-card__title">{project.title}</h3>
        <p className="lp-project-card__summary">{project.summary}</p>

        <div className="lp-project-card__stats">
          <span title="Team members">
            <TeamOutlined /> {project.memberCount}/{project.teamSize}
          </span>
          <span title="Average rating">
            <StarFilled style={{ color: '#F59E0B' }} /> {project.avgRating > 0 ? project.avgRating.toFixed(1) : 'New'}
          </span>
          <span title="Bookmarks">
            <BookOutlined /> {project.bookmarkCount}
          </span>
          {project.seekingMembers && project.status !== 'launched' && project.status !== 'archived' && (
            <span className="lp-project-card__hiring">Seeking teammates</span>
          )}
        </div>

        <div className="lp-project-card__footer">
          <div className="lp-project-card__owner">
            <UserAvatar name={project.owner.name} src={project.owner.avatarUrl} size={30} />
            <span>{project.owner.name}</span>
          </div>
          <span className="lp-project-card__links">
            {project.feedbackCount} {project.feedbackCount === 1 ? 'review' : 'reviews'}
            {project.bookmarkCount > 0 && <BookFilled />}
          </span>
        </div>
      </div>
    </article>
  );
}
