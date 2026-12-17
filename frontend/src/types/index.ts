export type Role = 'student' | 'admin';
export type UserStatus = 'active' | 'suspended';
export type ProjectStatus = 'idea' | 'building' | 'launched' | 'archived';
export type MilestoneStatus = 'planned' | 'in_progress' | 'completed';
export type RequestStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn';
export type ProjectSort = 'newest' | 'oldest' | 'popular' | 'title';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  bio: string;
  major: string;
  avatarUrl: string | null;
  createdAt: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  color: string;
  projectCount: number;
  createdAt?: string;
}

export interface Tag {
  id: number;
  name: string;
  slug: string;
  usageCount?: number;
}

export interface ProjectCardData {
  id: number;
  title: string;
  summary: string;
  status: ProjectStatus;
  isFeatured: boolean;
  teamSize: number;
  seekingMembers: boolean;
  createdAt: string;
  updatedAt: string;
  category: { id: number; name: string; color: string; slug: string };
  owner: { id: number; name: string; avatarUrl: string | null };
  memberCount: number;
  milestoneTotal: number;
  milestoneCompleted: number;
  progress: number;
  bookmarkCount: number;
  feedbackCount: number;
  avgRating: number;
}

export interface Member {
  id: number;
  userId: number;
  name: string;
  avatarUrl: string | null;
  major: string;
  roleTitle: string;
  joinedAt: string;
  isOwner: boolean;
}

export interface Milestone {
  id: number;
  projectId: number;
  title: string;
  description: string;
  dueDate: string | null;
  status: MilestoneStatus;
  createdBy: number;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  isOverdue: boolean;
}

export interface Feedback {
  id: number;
  body: string;
  rating: number | null;
  createdAt: string;
  updatedAt: string;
  author: { id: number; name: string; avatarUrl: string | null; role: Role };
}

export interface ViewerContext {
  isBookmarked: boolean;
  canManage: boolean;
  isMember: boolean;
  myRoleTitle: string | null;
  myRequest: { id: number; status: RequestStatus; roleWanted: string; createdAt: string } | null;
}

export interface ProjectDetailData extends ProjectCardData {
  description: string;
  repoUrl: string | null;
  demoUrl: string | null;
  tags: Tag[];
  members: Member[];
  milestones: Milestone[];
  feedback: Feedback[];
  viewer: ViewerContext;
}

export interface ProjectPayload {
  title: string;
  summary: string;
  description: string;
  categoryId: number;
  status: ProjectStatus;
  teamSize: number;
  seekingMembers: boolean;
  repoUrl?: string | null;
  demoUrl?: string | null;
  tags: string[];
}

export interface JoinRequest {
  id: number;
  projectId: number;
  projectTitle: string;
  projectStatus: ProjectStatus;
  roleWanted: string;
  message: string;
  status: RequestStatus;
  reviewedBy: number | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  applicantId?: number;
  applicant?: { id: number; name: string; avatarUrl: string | null; major: string };
}

export interface MyRequest {
  id: number;
  projectId: number;
  projectTitle: string;
  projectStatus: ProjectStatus;
  projectOwner: { id: number; name: string };
  category: { name: string; color: string };
  roleWanted: string;
  message: string;
  status: RequestStatus;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PlatformOverview {
  projects: number;
  students: number;
  categories: number;
  launched: number;
  collaborators: number;
  milestonesCompleted: number;
  feedback: number;
}

export interface AdminUser extends Omit<User, 'bio'> {
  bio: string;
  projectCount: number;
}

export interface ActivityItem {
  id: number;
  userId?: number | null;
  userName?: string | null;
  action: string;
  entityType: string;
  entityId: number | null;
  summary: string;
  createdAt: string;
}

export interface AdminStats {
  totals: {
    users: number;
    students: number;
    admins: number;
    suspendedUsers: number;
    projects: number;
    launched: number;
    categories: number;
    milestones: number;
    completedMilestones: number;
    feedback: number;
    pendingRequests: number;
    bookmarks: number;
  };
  projectsByCategory: Array<{ id: number; name: string; color: string; count: number }>;
  projectsByStatus: Array<{ status: ProjectStatus; count: number }>;
  topProjects: Array<{ id: number; title: string; ownerName: string; bookmarkCount: number; feedbackCount: number }>;
  recentActivity: ActivityItem[];
}
