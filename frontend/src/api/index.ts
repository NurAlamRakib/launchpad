import { http, request, type ApiResult } from './client';
import type {
  ActivityItem,
  AdminStats,
  AdminUser,
  Category,
  Feedback,
  JoinRequest,
  Member,
  Milestone,
  MilestoneStatus,
  MyRequest,
  PaginationMeta,
  PlatformOverview,
  ProjectCardData,
  ProjectDetailData,
  ProjectPayload,
  ProjectSort,
  ProjectStatus,
  Role,
  Tag,
  User,
  UserStatus,
} from '../types';

export interface ProjectQuery {
  q?: string;
  category?: string;
  status?: ProjectStatus;
  tag?: string;
  featured?: boolean;
  ownerId?: number;
  sort?: ProjectSort;
  page?: number;
  limit?: number;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export const authApi = {
  login: (email: string, password: string) => request<AuthResponse>({ method: 'POST', url: '/auth/login', data: { email, password } }),
  register: (payload: { name: string; email: string; password: string; major?: string }) =>
    request<AuthResponse>({ method: 'POST', url: '/auth/register', data: payload }),
  logout: () => request<null>({ method: 'POST', url: '/auth/logout' }),
  me: () => request<User>({ method: 'GET', url: '/auth/me' }),
};

export const userApi = {
  updateProfile: (payload: { name?: string; bio?: string; major?: string }) =>
    request<User>({ method: 'PUT', url: '/users/me', data: payload }),
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<null>({ method: 'PUT', url: '/users/me/password', data: payload }),
  uploadAvatar: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<User>({ method: 'POST', url: '/users/me/avatar', data: form });
  },
  bookmarks: () => request<ProjectCardData[]>({ method: 'GET', url: '/users/me/bookmarks' }),
  myRequests: () => request<MyRequest[]>({ method: 'GET', url: '/users/me/requests' }),
};

export const projectApi = {
  list: (params: ProjectQuery = {}) => request<ProjectCardData[]>({ method: 'GET', url: '/projects', params }),
  get: (id: number | string) => request<ProjectDetailData>({ method: 'GET', url: `/projects/${id}` }),
  create: (payload: ProjectPayload) => request<ProjectDetailData>({ method: 'POST', url: '/projects', data: payload }),
  update: (id: number | string, payload: ProjectPayload) =>
    request<ProjectDetailData>({ method: 'PUT', url: `/projects/${id}`, data: payload }),
  remove: (id: number | string) => request<null>({ method: 'DELETE', url: `/projects/${id}` }),
  feature: (id: number | string, featured: boolean) =>
    request<{ id: number; isFeatured: boolean }>({ method: 'PATCH', url: `/projects/${id}/feature`, data: { featured } }),
  bookmark: (id: number | string) =>
    request<{ projectId: number; bookmarked: boolean; bookmarkCount: number }>({ method: 'POST', url: `/projects/${id}/bookmark` }),
  unbookmark: (id: number | string) => request<null>({ method: 'DELETE', url: `/projects/${id}/bookmark` }),
};

export const memberApi = {
  list: (projectId: number | string) => request<Member[]>({ method: 'GET', url: `/projects/${projectId}/members` }),
  add: (projectId: number | string, payload: { userId: number; roleTitle: string }) =>
    request<Member>({ method: 'POST', url: `/projects/${projectId}/members`, data: payload }),
  update: (projectId: number | string, memberId: number, payload: { roleTitle: string }) =>
    request<Member>({ method: 'PUT', url: `/projects/${projectId}/members/${memberId}`, data: payload }),
  remove: (projectId: number | string, memberId: number) =>
    request<null>({ method: 'DELETE', url: `/projects/${projectId}/members/${memberId}` }),
};

export const requestApi = {
  apply: (projectId: number | string, payload: { roleWanted: string; message: string }) =>
    request<JoinRequest>({ method: 'POST', url: `/projects/${projectId}/requests`, data: payload }),
  listForProject: (projectId: number | string, status?: string) =>
    request<JoinRequest[]>({ method: 'GET', url: `/projects/${projectId}/requests`, params: status ? { status } : {} }),
  review: (requestId: number, status: 'accepted' | 'rejected') =>
    request<JoinRequest>({ method: 'PATCH', url: `/requests/${requestId}`, data: { status } }),
  withdraw: (requestId: number) => request<JoinRequest>({ method: 'DELETE', url: `/requests/${requestId}` }),
};

export const milestoneApi = {
  list: (projectId: number | string) => request<Milestone[]>({ method: 'GET', url: `/projects/${projectId}/milestones` }),
  create: (projectId: number | string, payload: { title: string; description?: string; dueDate?: string | null; status?: MilestoneStatus }) =>
    request<Milestone>({ method: 'POST', url: `/projects/${projectId}/milestones`, data: payload }),
  update: (id: number, payload: { title: string; description?: string; dueDate?: string | null; status?: MilestoneStatus }) =>
    request<Milestone>({ method: 'PUT', url: `/milestones/${id}`, data: payload }),
  updateStatus: (id: number, status: MilestoneStatus) =>
    request<Milestone>({ method: 'PATCH', url: `/milestones/${id}/status`, data: { status } }),
  remove: (id: number) => request<null>({ method: 'DELETE', url: `/milestones/${id}` }),
};

export const feedbackApi = {
  list: (projectId: number | string) => request<Feedback[]>({ method: 'GET', url: `/projects/${projectId}/feedback` }),
  create: (projectId: number | string, payload: { body: string; rating: number | null }) =>
    request<Feedback>({ method: 'POST', url: `/projects/${projectId}/feedback`, data: payload }),
  update: (id: number, payload: { body: string; rating: number | null }) =>
    request<Feedback>({ method: 'PUT', url: `/feedback/${id}`, data: payload }),
  remove: (id: number) => request<null>({ method: 'DELETE', url: `/feedback/${id}` }),
};

export const catalogApi = {
  categories: () => request<Category[]>({ method: 'GET', url: '/categories' }),
  createCategory: (payload: { name: string; description?: string; color?: string }) =>
    request<Category>({ method: 'POST', url: '/categories', data: payload }),
  updateCategory: (id: number, payload: { name: string; description?: string; color?: string }) =>
    request<Category>({ method: 'PUT', url: `/categories/${id}`, data: payload }),
  deleteCategory: (id: number) => request<null>({ method: 'DELETE', url: `/categories/${id}` }),
  tags: () => request<Tag[]>({ method: 'GET', url: '/tags' }),
  overview: () => request<PlatformOverview>({ method: 'GET', url: '/stats/overview' }),
};

export const adminApi = {
  stats: () => request<AdminStats>({ method: 'GET', url: '/admin/stats' }),
  users: (params: { q?: string; role?: Role; status?: UserStatus; page?: number; limit?: number }) =>
    request<AdminUser[]>({ method: 'GET', url: '/admin/users', params }),
  updateUser: (id: number, payload: { role?: Role; status?: UserStatus }) =>
    request<AdminUser>({ method: 'PATCH', url: `/admin/users/${id}`, data: payload }),
  activity: (limit = 25) => request<ActivityItem[]>({ method: 'GET', url: '/admin/activity', params: { limit } }),
  exportProjectsCsv: async (): Promise<void> => {
    const response = await http.get('/admin/export/projects.csv', { responseType: 'blob' });
    const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `launchpad-projects-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};

export type { ApiResult, PaginationMeta };
