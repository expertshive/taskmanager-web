import type {
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  RegisterResponse,
  RefreshRequest,
  TokenPair,
  UserWithRolesDto,
  RoleDto,
  UpdateUserRequest,
  CreateUserRequest,
  AuditLogsResponse,
  TaskDto,
  PaginatedResponse,
} from '@task-manager/shared-types';
import { TaskStatus, TaskPriority, TaskType } from '@task-manager/shared-types';

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';

class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public data?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { token?: string } = {},
): Promise<T> {
  const { token, ...rest } = options;
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(rest.headers ?? {}),
  };

  const res = await fetch(`${BASE_URL}/v1${path}`, { ...rest, headers });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: res.statusText }));
    throw new ApiError(res.status, (error as { message: string }).message, error);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

export const authApi = {
  register: (body: RegisterRequest) =>
    request<RegisterResponse>('/auth/register', { method: 'POST', body: JSON.stringify(body) }),

  login: (body: LoginRequest) =>
    request<LoginResponse>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),

  refresh: (body: RefreshRequest) =>
    request<{ user: UserWithRolesDto; tokens: TokenPair }>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  logout: (refreshToken: string, accessToken: string) =>
    request<void>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
      token: accessToken,
    }),

  me: (accessToken: string) =>
    request<{ user: UserWithRolesDto }>('/auth/me', { token: accessToken }),

  forgotPassword: (email: string) =>
    request<{ message: string; resetId: string; token: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  resetPassword: (resetId: string, token: string, newPassword: string) =>
    request<{ message: string }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ resetId, token, newPassword }),
    }),
};

// ─── Users ────────────────────────────────────────────────────────────────────

export const usersApi = {
  create: (body: CreateUserRequest, token: string) =>
    request<UserWithRolesDto>('/users', {
      method: 'POST',
      body: JSON.stringify(body),
      token,
    }),

  list: (token: string) =>
    request<UserWithRolesDto[]>('/users', { token }),

  get: (id: string, token: string) =>
    request<UserWithRolesDto>(`/users/${id}`, { token }),

  update: (id: string, body: UpdateUserRequest, token: string) =>
    request<UserWithRolesDto>(`/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
      token,
    }),

  delete: (id: string, token: string) =>
    request<void>(`/users/${id}`, { method: 'DELETE', token }),
};

// ─── Roles ────────────────────────────────────────────────────────────────────

export const rolesApi = {
  list: (token: string) =>
    request<RoleDto[]>('/roles', { token }),

  assign: (roleId: string, userId: string, token: string) =>
    request<void>(`/roles/${roleId}/assign/${userId}`, { method: 'POST', token }),

  revoke: (roleId: string, userId: string, token: string) =>
    request<void>(`/roles/${roleId}/revoke/${userId}`, { method: 'DELETE', token }),
};

// ─── Audit ────────────────────────────────────────────────────────────────────

export const auditApi = {
  list: (
    token: string,
    params: { page?: number; pageSize?: number; search?: string; action?: string } = {},
  ) => {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.pageSize) qs.set('pageSize', String(params.pageSize));
    if (params.search) qs.set('search', params.search);
    if (params.action) qs.set('action', params.action);
    const query = qs.toString();
    return request<AuditLogsResponse>(`/audit${query ? `?${query}` : ''}`, { token });
  },
};

// ─── Tasks ────────────────────────────────────────────────────────────────────

export interface ListTasksParams {
  organizationId: string;
  teamId?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  assigneeId?: string;
  createdBy?: string;
  search?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
  sortBy?: 'createdAt' | 'dueDate' | 'priority';
  sortOrder?: 'asc' | 'desc';
}

export interface CreateTaskPayload {
  title: string;
  description?: string;
  type: TaskType;
  priority?: TaskPriority;
  organizationId: string;
  teamId?: string;
  labels?: string[];
  dueDate?: string;
  startDate?: string;
  approverId?: string;
  assignerId?: string;
  checkerId?: string;
  parentTaskId?: string;
}

export interface UpdateTaskPayload {
  title?: string;
  description?: string;
  priority?: TaskPriority;
  labels?: string[];
  dueDate?: string;
  startDate?: string;
  approverId?: string;
  assignerId?: string;
  checkerId?: string;
  teamId?: string;
}

export const tasksApi = {
  list: (token: string, params: ListTasksParams) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    return request<PaginatedResponse<TaskDto>>(`/tasks?${qs.toString()}`, { token });
  },

  get: (id: string, token: string) =>
    request<TaskDto>(`/tasks/${id}`, { token }),

  create: (body: CreateTaskPayload, token: string) =>
    request<TaskDto>('/tasks', { method: 'POST', body: JSON.stringify(body), token }),

  update: (id: string, body: UpdateTaskPayload, token: string) =>
    request<TaskDto>(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(body), token }),

  delete: (id: string, token: string) =>
    request<void>(`/tasks/${id}`, { method: 'DELETE', token }),

  addAssignees: (taskId: string, assigneeIds: string[], token: string) =>
    request<TaskDto>(`/tasks/${taskId}/assignees`, {
      method: 'POST',
      body: JSON.stringify({ assigneeIds }),
      token,
    }),

  removeAssignee: (taskId: string, userId: string, token: string) =>
    request<void>(`/tasks/${taskId}/assignees/${userId}`, { method: 'DELETE', token }),

  transition: (taskId: string, toStatus: TaskStatus, note: string | undefined, token: string) =>
    request<TaskDto>(`/tasks/${taskId}/transition`, {
      method: 'POST',
      body: JSON.stringify({ toStatus, note }),
      token,
    }),

  addComment: (taskId: string, comment: string, mentions: string[] | undefined, token: string) =>
    request<unknown>(`/tasks/${taskId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ comment, mentions }),
      token,
    }),

  updateComment: (taskId: string, commentId: string, comment: string, token: string) =>
    request<unknown>(`/tasks/${taskId}/comments/${commentId}`, {
      method: 'PATCH',
      body: JSON.stringify({ comment }),
      token,
    }),

  deleteComment: (taskId: string, commentId: string, token: string) =>
    request<void>(`/tasks/${taskId}/comments/${commentId}`, { method: 'DELETE', token }),

  addAttachment: (
    taskId: string,
    body: { fileUrl: string; fileName: string; fileType?: string; fileSize?: number },
    token: string,
  ) =>
    request<unknown>(`/tasks/${taskId}/attachments`, {
      method: 'POST',
      body: JSON.stringify(body),
      token,
    }),

  deleteAttachment: (taskId: string, attachmentId: string, token: string) =>
    request<void>(`/tasks/${taskId}/attachments/${attachmentId}`, { method: 'DELETE', token }),
};

export { ApiError };
export { TaskStatus, TaskPriority, TaskType };
