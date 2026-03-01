'use client';

import { useState, useEffect, useCallback } from 'react';
import { AuthGuard } from '@/components/auth-guard';
import { Nav } from '@/components/nav';
import { useAuth } from '@/lib/auth-context';
import {
  tasksApi,
  ApiError,
  TaskStatus,
  TaskPriority,
  TaskType,
  type ListTasksParams,
  type CreateTaskPayload,
  type UpdateTaskPayload,
} from '@/lib/api';
import type { TaskDto } from '@task-manager/shared-types';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draft',
  PENDING_APPROVAL: 'Pending Approval',
  REJECTED: 'Rejected',
  APPROVED: 'Approved',
  ASSIGNED: 'Assigned',
  IN_PROGRESS: 'In Progress',
  READY_FOR_CHECK: 'Ready for Check',
  IN_REVIEW: 'In Review',
  CHANGES_REQUESTED: 'Changes Requested',
  DONE: 'Done',
  CLOSED: 'Closed',
};

const PRIORITY_ICONS: Record<string, string> = {
  LOW: '▽',
  MEDIUM: '◈',
  HIGH: '▲',
  CRITICAL: '🔴',
};

const ALLOWED_TRANSITIONS: Record<string, TaskStatus[]> = {
  DRAFT: [TaskStatus.PENDING_APPROVAL],
  PENDING_APPROVAL: [TaskStatus.APPROVED, TaskStatus.REJECTED],
  REJECTED: [TaskStatus.DRAFT],
  APPROVED: [TaskStatus.ASSIGNED],
  ASSIGNED: [TaskStatus.IN_PROGRESS],
  IN_PROGRESS: [TaskStatus.READY_FOR_CHECK],
  READY_FOR_CHECK: [TaskStatus.IN_REVIEW],
  IN_REVIEW: [TaskStatus.DONE, TaskStatus.CHANGES_REQUESTED],
  CHANGES_REQUESTED: [TaskStatus.IN_PROGRESS],
  DONE: [TaskStatus.CLOSED],
  CLOSED: [],
};

function fmtDate(d: string | null | undefined) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function fmtTime(d: string | null | undefined) {
  if (!d) return '';
  return new Date(d).toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

function shortId(id: string) {
  return id.slice(0, 8) + '…';
}

function fileIcon(type: string | null) {
  if (!type) return '📄';
  if (type.includes('image')) return '🖼️';
  if (type.includes('pdf')) return '📕';
  if (type.includes('video')) return '🎬';
  if (type.includes('zip') || type.includes('archive')) return '🗜️';
  return '📄';
}

function formatBytes(b: number | null) {
  if (!b) return '';
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1048576).toFixed(1)} MB`;
}

// ─── Status + Priority Pill ───────────────────────────────────────────────────

function StatusPill({ status }: { status: string }) {
  return (
    <span className={`pill status-${status}`}>{STATUS_LABELS[status] ?? status}</span>
  );
}

function PriorityPill({ priority }: { priority: string }) {
  return (
    <span className={`pill priority-${priority}`}>
      {PRIORITY_ICONS[priority]} {priority}
    </span>
  );
}

// ─── Main Export ──────────────────────────────────────────────────────────────

export default function TasksPage() {
  return (
    <AuthGuard>
      <TasksContent />
    </AuthGuard>
  );
}

// ─── Tasks Content ────────────────────────────────────────────────────────────

function TasksContent() {
  const { accessToken, user } = useAuth();
  const token = accessToken ?? '';

  // Org context
  const [orgId, setOrgId] = useState('');
  const [orgInput, setOrgInput] = useState('');
  const [orgSaved, setOrgSaved] = useState(false);

  // Task list state
  const [tasks, setTasks] = useState<TaskDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState('');

  // Filters
  const [searchQ, setSearchQ] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [filterPriority, setFilterPriority] = useState<string>('');

  // Selected task (detail panel)
  const [selectedTask, setSelectedTask] = useState<TaskDto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'details' | 'comments' | 'attachments' | 'history'>('details');

  // Create modal
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState<Partial<CreateTaskPayload>>({
    type: TaskType.TASK,
    priority: TaskPriority.MEDIUM,
    labels: [],
  });
  const [createLabels, setCreateLabels] = useState('');
  const [createError, setCreateError] = useState('');
  const [createLoading, setCreateLoading] = useState(false);

  // Transition
  const [showTransition, setShowTransition] = useState(false);
  const [transitionTo, setTransitionTo] = useState<TaskStatus | null>(null);
  const [transitionNote, setTransitionNote] = useState('');
  const [transitionLoading, setTransitionLoading] = useState(false);

  // Edit task inline
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState<UpdateTaskPayload>({});
  const [editError, setEditError] = useState('');

  // Comments
  const [commentText, setCommentText] = useState('');
  const [commentLoading, setCommentLoading] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editCommentText, setEditCommentText] = useState('');

  // Attachments
  const [attForm, setAttForm] = useState({ fileUrl: '', fileName: '', fileType: '', fileSize: '' });
  const [attLoading, setAttLoading] = useState(false);
  const [showAttForm, setShowAttForm] = useState(false);

  // Assignees
  const [assigneeInput, setAssigneeInput] = useState('');
  const [assigneeLoading, setAssigneeLoading] = useState(false);

  // ─── Load org from localStorage ───────────────────────────────────────────

  useEffect(() => {
    const stored = localStorage.getItem('_currentOrgId') ?? '';
    if (stored) {
      setOrgId(stored);
      setOrgInput(stored);
      setOrgSaved(true);
    }
  }, []);

  // ─── Load Tasks ───────────────────────────────────────────────────────────

  const loadTasks = useCallback(async (pg = 1) => {
    if (!orgId) return;
    setLoading(true);
    setListError('');
    try {
      const params: ListTasksParams = {
        organizationId: orgId,
        page: pg,
        pageSize,
      };
      if (searchQ) params.search = searchQ;
      if (filterStatus) params.status = filterStatus as TaskStatus;
      if (filterPriority) params.priority = filterPriority as TaskPriority;
      const res = await tasksApi.list(token, params);
      setTasks(res.data);
      setTotal(res.total);
      setPage(pg);
    } catch (e) {
      setListError(e instanceof ApiError ? e.message : 'Failed to load tasks');
    } finally {
      setLoading(false);
    }
  }, [orgId, token, searchQ, filterStatus, filterPriority]);

  useEffect(() => {
    if (orgId) loadTasks(1);
  }, [orgId, filterStatus, filterPriority, loadTasks]);

  // search debounce
  useEffect(() => {
    if (!orgId) return;
    const t = setTimeout(() => loadTasks(1), 400);
    return () => clearTimeout(t);
  }, [searchQ, orgId, loadTasks]);

  // ─── Select Task (full detail) ────────────────────────────────────────────

  async function selectTask(id: string) {
    setDetailLoading(true);
    setActiveTab('details');
    setEditMode(false);
    setCommentText('');
    setShowAttForm(false);
    try {
      const t = await tasksApi.get(id, token);
      setSelectedTask(t);
      setEditForm({
        title: t.title,
        description: t.description ?? '',
        priority: t.priority as TaskPriority,
        labels: t.labels ?? [],
        dueDate: t.dueDate ? t.dueDate.slice(0, 10) : '',
        startDate: t.startDate ? t.startDate.slice(0, 10) : '',
        approverId: t.approverId ?? '',
        assignerId: t.assignerId ?? '',
        checkerId: t.checkerId ?? '',
        teamId: t.teamId ?? '',
      });
    } catch {
      setSelectedTask(null);
    } finally {
      setDetailLoading(false);
    }
  }

  async function refreshDetail() {
    if (!selectedTask) return;
    const updated = await tasksApi.get(selectedTask.id, token);
    setSelectedTask(updated);
    // update in list too
    setTasks((prev) => prev.map((t) => (t.id === updated.id ? { ...t, status: updated.status } : t)));
  }

  // ─── Save Org ─────────────────────────────────────────────────────────────

  function saveOrg() {
    const trimmed = orgInput.trim();
    if (!trimmed) return;
    localStorage.setItem('_currentOrgId', trimmed);
    setOrgId(trimmed);
    setOrgSaved(true);
  }

  // ─── Create Task ──────────────────────────────────────────────────────────

  async function createTask() {
    if (!createForm.title?.trim()) { setCreateError('Title is required'); return; }
    setCreateLoading(true);
    setCreateError('');
    try {
      const labels = createLabels.split(',').map((s) => s.trim()).filter(Boolean);
      const payload: CreateTaskPayload = {
        title: createForm.title!,
        type: createForm.type ?? TaskType.TASK,
        priority: createForm.priority ?? TaskPriority.MEDIUM,
        organizationId: orgId,
        description: createForm.description,
        teamId: createForm.teamId || undefined,
        dueDate: createForm.dueDate || undefined,
        startDate: createForm.startDate || undefined,
        approverId: createForm.approverId || undefined,
        assignerId: createForm.assignerId || undefined,
        checkerId: createForm.checkerId || undefined,
        parentTaskId: createForm.parentTaskId || undefined,
        labels,
      };
      const created = await tasksApi.create(payload, token);
      setShowCreate(false);
      setCreateForm({ type: TaskType.TASK, priority: TaskPriority.MEDIUM, labels: [] });
      setCreateLabels('');
      await loadTasks(1);
      selectTask(created.id);
    } catch (e) {
      setCreateError(e instanceof ApiError ? e.message : 'Failed to create task');
    } finally {
      setCreateLoading(false);
    }
  }

  // ─── Update Task ──────────────────────────────────────────────────────────

  async function saveEdit() {
    if (!selectedTask) return;
    setEditError('');
    try {
      const payload: UpdateTaskPayload = {};
      if (editForm.title !== selectedTask.title) payload.title = editForm.title;
      if (editForm.description !== (selectedTask.description ?? '')) payload.description = editForm.description;
      if (editForm.priority !== selectedTask.priority) payload.priority = editForm.priority;
      if (JSON.stringify(editForm.labels) !== JSON.stringify(selectedTask.labels)) payload.labels = editForm.labels as string[];
      if (editForm.dueDate !== (selectedTask.dueDate ? selectedTask.dueDate.slice(0, 10) : '')) {
        payload.dueDate = editForm.dueDate || undefined;
      }
      if (editForm.startDate !== (selectedTask.startDate ? selectedTask.startDate.slice(0, 10) : '')) {
        payload.startDate = editForm.startDate || undefined;
      }
      if (editForm.approverId !== (selectedTask.approverId ?? '')) payload.approverId = editForm.approverId || undefined;
      if (editForm.assignerId !== (selectedTask.assignerId ?? '')) payload.assignerId = editForm.assignerId || undefined;
      if (editForm.checkerId !== (selectedTask.checkerId ?? '')) payload.checkerId = editForm.checkerId || undefined;
      if (editForm.teamId !== (selectedTask.teamId ?? '')) payload.teamId = editForm.teamId || undefined;

      await tasksApi.update(selectedTask.id, payload, token);
      setEditMode(false);
      await refreshDetail();
    } catch (e) {
      setEditError(e instanceof ApiError ? e.message : 'Failed to update task');
    }
  }

  // ─── Delete Task ──────────────────────────────────────────────────────────

  async function deleteTask() {
    if (!selectedTask) return;
    if (!confirm(`Delete "${selectedTask.title}"? This cannot be undone.`)) return;
    try {
      await tasksApi.delete(selectedTask.id, token);
      setSelectedTask(null);
      await loadTasks(page);
    } catch (e) {
      alert(e instanceof ApiError ? e.message : 'Failed to delete task');
    }
  }

  // ─── Transition ───────────────────────────────────────────────────────────

  async function doTransition() {
    if (!selectedTask || !transitionTo) return;
    setTransitionLoading(true);
    try {
      await tasksApi.transition(selectedTask.id, transitionTo, transitionNote || undefined, token);
      setShowTransition(false);
      setTransitionNote('');
      await refreshDetail();
      await loadTasks(page);
    } catch (e) {
      alert(e instanceof ApiError ? e.message : 'Transition failed');
    } finally {
      setTransitionLoading(false);
    }
  }

  // ─── Add Assignee ─────────────────────────────────────────────────────────

  async function addAssignee() {
    if (!selectedTask || !assigneeInput.trim()) return;
    setAssigneeLoading(true);
    try {
      await tasksApi.addAssignees(selectedTask.id, [assigneeInput.trim()], token);
      setAssigneeInput('');
      await refreshDetail();
      await loadTasks(page);
    } catch (e) {
      alert(e instanceof ApiError ? e.message : 'Failed to add assignee');
    } finally {
      setAssigneeLoading(false);
    }
  }

  async function removeAssignee(userId: string) {
    if (!selectedTask) return;
    try {
      await tasksApi.removeAssignee(selectedTask.id, userId, token);
      await refreshDetail();
      await loadTasks(page);
    } catch (e) {
      alert(e instanceof ApiError ? e.message : 'Failed to remove assignee');
    }
  }

  // ─── Comments ─────────────────────────────────────────────────────────────

  async function addComment() {
    if (!selectedTask || !commentText.trim()) return;
    setCommentLoading(true);
    try {
      await tasksApi.addComment(selectedTask.id, commentText.trim(), undefined, token);
      setCommentText('');
      await refreshDetail();
    } catch (e) {
      alert(e instanceof ApiError ? e.message : 'Failed to add comment');
    } finally {
      setCommentLoading(false);
    }
  }

  async function saveEditComment(commentId: string) {
    if (!selectedTask || !editCommentText.trim()) return;
    try {
      await tasksApi.updateComment(selectedTask.id, commentId, editCommentText.trim(), token);
      setEditingCommentId(null);
      await refreshDetail();
    } catch (e) {
      alert(e instanceof ApiError ? e.message : 'Failed to update comment');
    }
  }

  async function deleteComment(commentId: string) {
    if (!selectedTask) return;
    if (!confirm('Delete this comment?')) return;
    try {
      await tasksApi.deleteComment(selectedTask.id, commentId, token);
      await refreshDetail();
    } catch (e) {
      alert(e instanceof ApiError ? e.message : 'Failed to delete comment');
    }
  }

  // ─── Attachments ──────────────────────────────────────────────────────────

  async function addAttachment() {
    if (!selectedTask || !attForm.fileUrl.trim() || !attForm.fileName.trim()) return;
    setAttLoading(true);
    try {
      await tasksApi.addAttachment(
        selectedTask.id,
        {
          fileUrl: attForm.fileUrl.trim(),
          fileName: attForm.fileName.trim(),
          fileType: attForm.fileType.trim() || undefined,
          fileSize: attForm.fileSize ? parseInt(attForm.fileSize, 10) : undefined,
        },
        token,
      );
      setAttForm({ fileUrl: '', fileName: '', fileType: '', fileSize: '' });
      setShowAttForm(false);
      await refreshDetail();
    } catch (e) {
      alert(e instanceof ApiError ? e.message : 'Failed to add attachment');
    } finally {
      setAttLoading(false);
    }
  }

  async function deleteAttachment(attachmentId: string) {
    if (!selectedTask) return;
    if (!confirm('Remove this attachment?')) return;
    try {
      await tasksApi.deleteAttachment(selectedTask.id, attachmentId, token);
      await refreshDetail();
    } catch (e) {
      alert(e instanceof ApiError ? e.message : 'Failed to delete attachment');
    }
  }

  // ─── Allowed transitions for UI ───────────────────────────────────────────

  const allowedNext = selectedTask ? (ALLOWED_TRANSITIONS[selectedTask.status] ?? []) : [];

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="tasks-page">
      <Nav />

      {/* Org Banner */}
      {!orgSaved ? (
        <div className="org-banner">
          <span style={{ color: 'var(--primary)', fontWeight: 600 }}>⚙ Set Organization ID</span>
          <span style={{ color: 'var(--text-muted)' }}>Enter your organization UUID to load tasks</span>
          <input
            placeholder="e.g. 3fa85f64-5717-4562-b3fc-2c963f66afa6"
            value={orgInput}
            onChange={(e) => setOrgInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && saveOrg()}
          />
          <button className="btn btn-primary btn-sm" style={{ width: 'auto', marginTop: 0 }} onClick={saveOrg}>
            Save & Load
          </button>
        </div>
      ) : (
        <div className="org-banner" style={{ justifyContent: 'space-between' }}>
          <span style={{ color: 'var(--text-muted)' }}>
            Organization: <span style={{ color: 'var(--text)', fontFamily: 'monospace', fontSize: '0.8rem' }}>{orgId}</span>
          </span>
          <button
            className="icon-btn"
            style={{ fontSize: '0.75rem' }}
            onClick={() => { setOrgSaved(false); setOrgInput(orgId); }}
          >
            Change
          </button>
        </div>
      )}

      <div className="tasks-body">
        {/* ── Left: List ── */}
        <div className="tasks-list-col">
          {/* Filter Bar */}
          <div className="tasks-filter-bar">
            <input
              type="text"
              placeholder="🔍  Search tasks…"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
            />
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              <option value="">All statuses</option>
              {Object.values(TaskStatus).map((s) => (
                <option key={s} value={s}>{STATUS_LABELS[s]}</option>
              ))}
            </select>
            <select value={filterPriority} onChange={(e) => setFilterPriority(e.target.value)}>
              <option value="">All priorities</option>
              {Object.values(TaskPriority).map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <div style={{ flex: 1 }} />
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {total} task{total !== 1 ? 's' : ''}
            </span>
            <button
              className="btn btn-primary btn-sm"
              style={{ width: 'auto', marginTop: 0 }}
              onClick={() => { if (!orgId) { alert('Set your Organization ID first'); return; } setShowCreate(true); }}
            >
              + New Task
            </button>
          </div>

          {/* Task List */}
          <div className="tasks-list">
            {loading ? (
              <div className="tasks-empty">
                <div className="tasks-empty-icon">⏳</div>
                <p>Loading tasks…</p>
              </div>
            ) : listError ? (
              <div className="tasks-empty">
                <div className="tasks-empty-icon">⚠️</div>
                <p style={{ color: '#fca5a5' }}>{listError}</p>
                <button className="btn btn-ghost btn-sm" onClick={() => loadTasks(1)}>Retry</button>
              </div>
            ) : !orgId ? (
              <div className="tasks-empty">
                <div className="tasks-empty-icon">🏢</div>
                <p>Set your organization ID above to view tasks.</p>
              </div>
            ) : tasks.length === 0 ? (
              <div className="tasks-empty">
                <div className="tasks-empty-icon">📋</div>
                <p>No tasks found.</p>
                <button
                  className="btn btn-primary btn-sm"
                  style={{ width: 'auto', marginTop: 0 }}
                  onClick={() => setShowCreate(true)}
                >
                  Create first task
                </button>
              </div>
            ) : (
              tasks.map((task) => (
                <div
                  key={task.id}
                  className={`task-row${selectedTask?.id === task.id ? ' selected' : ''}`}
                  onClick={() => selectTask(task.id)}
                >
                  <div>
                    <div className="task-row-title">{task.title}</div>
                    <div className="task-row-sub">
                      {task.type} · {fmtDate(task.dueDate)}
                      {(task.labels?.length ?? 0) > 0 && (
                        <> · {task.labels!.map((l) => (
                          <span key={l} className="badge" style={{ marginLeft: 4, fontSize: '0.68rem' }}>{l}</span>
                        ))}</>
                      )}
                    </div>
                  </div>
                  <StatusPill status={task.status} />
                  <PriorityPill priority={task.priority} />
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {(task.assignees?.length ?? 0)} assigned
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Pagination */}
          {total > pageSize && (
            <div className="pagination">
              <span>Page {page} of {Math.ceil(total / pageSize)}</span>
              <div className="pagination-btns">
                <button className="icon-btn" disabled={page <= 1} onClick={() => loadTasks(page - 1)}>← Prev</button>
                <button className="icon-btn" disabled={page >= Math.ceil(total / pageSize)} onClick={() => loadTasks(page + 1)}>Next →</button>
              </div>
            </div>
          )}
        </div>

        {/* ── Right: Detail Panel ── */}
        {selectedTask ? (
          <div className="task-detail-panel">
            {detailLoading ? (
              <div className="tasks-empty" style={{ flex: 1 }}>
                <div className="tasks-empty-icon">⏳</div>
                <p>Loading…</p>
              </div>
            ) : (
              <>
                {/* Header */}
                <div className="task-detail-header">
                  <div className="task-detail-header-info">
                    <div className="task-detail-title">{selectedTask.title}</div>
                    <div className="task-detail-id">#{shortId(selectedTask.id)} · {selectedTask.type}</div>
                    <div style={{ marginTop: '0.5rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <StatusPill status={selectedTask.status} />
                      <PriorityPill priority={selectedTask.priority} />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem', flexShrink: 0 }}>
                    {!editMode && (
                      <button className="icon-btn" title="Edit" onClick={() => setEditMode(true)}>✏️</button>
                    )}
                    <button className="icon-btn danger" title="Delete" onClick={deleteTask}>🗑</button>
                    <button className="icon-btn" onClick={() => setSelectedTask(null)}>✕</button>
                  </div>
                </div>

                {/* Workflow */}
                {allowedNext.length > 0 && (
                  <div className="detail-section" style={{ background: 'rgba(99,102,241,0.04)' }}>
                    <div className="detail-section-title">Workflow Transition</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
                      Current: <StatusPill status={selectedTask.status} />
                    </div>
                    <div className="workflow-btns">
                      {allowedNext.map((next) => (
                        <button
                          key={next}
                          className="workflow-btn"
                          onClick={() => { setTransitionTo(next); setTransitionNote(''); setShowTransition(true); }}
                        >
                          → {STATUS_LABELS[next]}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Tabs */}
                <div className="tabs" style={{ padding: '0 1.5rem' }}>
                  {(['details', 'comments', 'attachments', 'history'] as const).map((tab) => (
                    <button
                      key={tab}
                      className={`tab-btn${activeTab === tab ? ' active' : ''}`}
                      onClick={() => setActiveTab(tab)}
                    >
                      {tab.charAt(0).toUpperCase() + tab.slice(1)}
                      {tab === 'comments' && (selectedTask.comments?.length ?? 0) > 0 && (
                        <span className="task-count-badge">{selectedTask.comments!.length}</span>
                      )}
                      {tab === 'attachments' && (selectedTask.attachments?.length ?? 0) > 0 && (
                        <span className="task-count-badge">{selectedTask.attachments!.length}</span>
                      )}
                    </button>
                  ))}
                </div>

                {/* Tab Body */}
                <div className="task-detail-body">
                  {/* ── Details Tab ── */}
                  {activeTab === 'details' && (
                    <>
                      {/* Assignees */}
                      <div className="detail-section">
                        <div className="detail-section-title">Assignees</div>
                        {(selectedTask.assignees?.length ?? 0) === 0 ? (
                          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No assignees yet</p>
                        ) : (
                          <div className="assignees-list">
                            {selectedTask.assignees!.map((a) => (
                              <span key={a.userId} className="assignee-chip">
                                <span className="avatar" style={{ width: 22, height: 22, minWidth: 22, fontSize: '0.6rem' }}>
                                  {a.userId.slice(0, 2).toUpperCase()}
                                </span>
                                <span style={{ fontFamily: 'monospace', fontSize: '0.72rem' }}>{shortId(a.userId)}</span>
                                <button
                                  onClick={() => removeAssignee(a.userId)}
                                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 0, fontSize: '0.75rem' }}
                                >✕</button>
                              </span>
                            ))}
                          </div>
                        )}
                        <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.65rem' }}>
                          <input
                            placeholder="Paste user UUID to assign"
                            value={assigneeInput}
                            onChange={(e) => setAssigneeInput(e.target.value)}
                            style={{ flex: 1, fontSize: '0.8rem', padding: '0.35rem 0.6rem' }}
                            onKeyDown={(e) => e.key === 'Enter' && addAssignee()}
                          />
                          <button className="icon-btn" onClick={addAssignee} disabled={assigneeLoading}>
                            {assigneeLoading ? '…' : '+ Add'}
                          </button>
                        </div>
                      </div>

                      {/* Meta Grid */}
                      <div className="detail-section">
                        <div className="detail-section-title">Details</div>
                        {editMode ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            <div className="form-group">
                              <label>Title</label>
                              <input value={editForm.title ?? ''} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} />
                            </div>
                            <div className="form-group">
                              <label>Description</label>
                              <textarea rows={3} value={editForm.description ?? ''} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} />
                            </div>
                            <div className="form-row">
                              <div className="form-group">
                                <label>Priority</label>
                                <select value={editForm.priority ?? ''} onChange={(e) => setEditForm({ ...editForm, priority: e.target.value as TaskPriority })}>
                                  {Object.values(TaskPriority).map((p) => <option key={p} value={p}>{p}</option>)}
                                </select>
                              </div>
                              <div className="form-group">
                                <label>Team ID (optional)</label>
                                <input value={editForm.teamId ?? ''} onChange={(e) => setEditForm({ ...editForm, teamId: e.target.value })} placeholder="Team UUID" />
                              </div>
                            </div>
                            <div className="form-row">
                              <div className="form-group">
                                <label>Start Date</label>
                                <input type="date" value={editForm.startDate ?? ''} onChange={(e) => setEditForm({ ...editForm, startDate: e.target.value })} />
                              </div>
                              <div className="form-group">
                                <label>Due Date</label>
                                <input type="date" value={editForm.dueDate ?? ''} onChange={(e) => setEditForm({ ...editForm, dueDate: e.target.value })} />
                              </div>
                            </div>
                            <div className="form-group">
                              <label>Labels (comma-separated)</label>
                              <input
                                value={(editForm.labels as string[] ?? []).join(', ')}
                                onChange={(e) => setEditForm({ ...editForm, labels: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })}
                                placeholder="frontend, bug, urgent"
                              />
                            </div>
                            <div className="form-row">
                              <div className="form-group">
                                <label>Approver ID</label>
                                <input value={editForm.approverId ?? ''} onChange={(e) => setEditForm({ ...editForm, approverId: e.target.value })} placeholder="User UUID" />
                              </div>
                              <div className="form-group">
                                <label>Assigner ID</label>
                                <input value={editForm.assignerId ?? ''} onChange={(e) => setEditForm({ ...editForm, assignerId: e.target.value })} placeholder="User UUID" />
                              </div>
                            </div>
                            <div className="form-group">
                              <label>Checker ID</label>
                              <input value={editForm.checkerId ?? ''} onChange={(e) => setEditForm({ ...editForm, checkerId: e.target.value })} placeholder="User UUID" />
                            </div>
                            {editError && <div className="alert alert-error">{editError}</div>}
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                              <button className="btn btn-primary btn-sm" style={{ width: 'auto', marginTop: 0 }} onClick={saveEdit}>Save Changes</button>
                              <button className="btn btn-ghost btn-sm" onClick={() => { setEditMode(false); setEditError(''); }}>Cancel</button>
                            </div>
                          </div>
                        ) : (
                          <>
                            {selectedTask.description && (
                              <p style={{ fontSize: '0.875rem', marginBottom: '1rem', lineHeight: 1.6, color: 'var(--text-muted)' }}>
                                {selectedTask.description}
                              </p>
                            )}
                            <div className="detail-meta-grid">
                              <div className="detail-meta-item">
                                <span className="detail-meta-label">Start Date</span>
                                <span className="detail-meta-value">{fmtDate(selectedTask.startDate)}</span>
                              </div>
                              <div className="detail-meta-item">
                                <span className="detail-meta-label">Due Date</span>
                                <span className="detail-meta-value">{fmtDate(selectedTask.dueDate)}</span>
                              </div>
                              <div className="detail-meta-item">
                                <span className="detail-meta-label">Creator</span>
                                <span className="detail-meta-value" style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>{shortId(selectedTask.creatorId)}</span>
                              </div>
                              <div className="detail-meta-item">
                                <span className="detail-meta-label">Team</span>
                                <span className="detail-meta-value">{selectedTask.teamId ? shortId(selectedTask.teamId) : '—'}</span>
                              </div>
                              <div className="detail-meta-item">
                                <span className="detail-meta-label">Approver</span>
                                <span className="detail-meta-value" style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>{selectedTask.approverId ? shortId(selectedTask.approverId) : '—'}</span>
                              </div>
                              <div className="detail-meta-item">
                                <span className="detail-meta-label">Assigner</span>
                                <span className="detail-meta-value" style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>{selectedTask.assignerId ? shortId(selectedTask.assignerId) : '—'}</span>
                              </div>
                              <div className="detail-meta-item">
                                <span className="detail-meta-label">Checker</span>
                                <span className="detail-meta-value" style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>{selectedTask.checkerId ? shortId(selectedTask.checkerId) : '—'}</span>
                              </div>
                              <div className="detail-meta-item">
                                <span className="detail-meta-label">Parent Task</span>
                                <span className="detail-meta-value">{selectedTask.parentTaskId ? shortId(selectedTask.parentTaskId) : '—'}</span>
                              </div>
                              <div className="detail-meta-item">
                                <span className="detail-meta-label">Created</span>
                                <span className="detail-meta-value">{fmtDate(selectedTask.createdAt)}</span>
                              </div>
                              <div className="detail-meta-item">
                                <span className="detail-meta-label">Updated</span>
                                <span className="detail-meta-value">{fmtDate(selectedTask.updatedAt)}</span>
                              </div>
                            </div>
                            {(selectedTask.labels?.length ?? 0) > 0 && (
                              <div style={{ marginTop: '0.85rem' }}>
                                <span className="detail-meta-label">Labels</span>
                                <div style={{ marginTop: '0.3rem', display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                                  {selectedTask.labels!.map((l) => (
                                    <span key={l} className="badge">{l}</span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </>
                  )}

                  {/* ── Comments Tab ── */}
                  {activeTab === 'comments' && (
                    <div className="detail-section">
                      <div className="detail-section-title">
                        Comments ({selectedTask.comments?.length ?? 0})
                      </div>
                      {(selectedTask.comments?.length ?? 0) === 0 ? (
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>No comments yet. Be the first!</p>
                      ) : (
                        <div className="comment-list">
                          {selectedTask.comments!.map((c) => (
                            <div key={c.id} className="comment-item">
                              <div className="avatar" style={{ width: 30, height: 30, minWidth: 30, fontSize: '0.62rem', flexShrink: 0 }}>
                                {c.createdBy.slice(0, 2).toUpperCase()}
                              </div>
                              <div className="comment-content">
                                <div>
                                  <span className="comment-author" style={{ fontFamily: 'monospace', fontSize: '0.75rem' }}>{shortId(c.createdBy)}</span>
                                  <span className="comment-time">{fmtTime(c.createdAt)}</span>
                                  {c.editedAt && <span className="comment-time">(edited)</span>}
                                </div>
                                {editingCommentId === c.id ? (
                                  <div style={{ marginTop: '0.4rem' }}>
                                    <textarea
                                      className="comment-input"
                                      value={editCommentText}
                                      onChange={(e) => setEditCommentText(e.target.value)}
                                      rows={2}
                                    />
                                    <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.35rem' }}>
                                      <button className="icon-btn" onClick={() => saveEditComment(c.id)}>Save</button>
                                      <button className="icon-btn" onClick={() => setEditingCommentId(null)}>Cancel</button>
                                    </div>
                                  </div>
                                ) : (
                                  <>
                                    <p className="comment-body">{c.message}</p>
                                    {(c.mentions?.length ?? 0) > 0 && (
                                      <p style={{ fontSize: '0.72rem', color: 'var(--primary)', marginTop: '0.2rem' }}>
                                        Mentions: {(c.mentions as string[]).map((m) => shortId(m)).join(', ')}
                                      </p>
                                    )}
                                    {c.createdBy === user?.id && (
                                      <div className="comment-actions">
                                        <button className="icon-btn" style={{ fontSize: '0.72rem' }} onClick={() => { setEditingCommentId(c.id); setEditCommentText(c.message); }}>Edit</button>
                                        <button className="icon-btn danger" style={{ fontSize: '0.72rem' }} onClick={() => deleteComment(c.id)}>Delete</button>
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Add Comment */}
                      <div className="comment-form">
                        <textarea
                          className="comment-input"
                          placeholder="Write a comment…"
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          rows={3}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) addComment();
                          }}
                        />
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                          <button
                            className="btn btn-primary btn-sm"
                            style={{ width: 'auto', marginTop: 0 }}
                            onClick={addComment}
                            disabled={commentLoading || !commentText.trim()}
                          >
                            {commentLoading ? 'Posting…' : 'Post Comment'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ── Attachments Tab ── */}
                  {activeTab === 'attachments' && (
                    <div className="detail-section">
                      <div className="detail-section-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>Attachments ({selectedTask.attachments?.length ?? 0})</span>
                        <button className="icon-btn" style={{ fontSize: '0.72rem' }} onClick={() => setShowAttForm(!showAttForm)}>
                          {showAttForm ? '✕ Cancel' : '+ Add'}
                        </button>
                      </div>

                      {showAttForm && (
                        <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, padding: '1rem', marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                          <div className="form-group">
                            <label>File URL *</label>
                            <input placeholder="https://…" value={attForm.fileUrl} onChange={(e) => setAttForm({ ...attForm, fileUrl: e.target.value })} />
                          </div>
                          <div className="form-group">
                            <label>File Name *</label>
                            <input placeholder="document.pdf" value={attForm.fileName} onChange={(e) => setAttForm({ ...attForm, fileName: e.target.value })} />
                          </div>
                          <div className="form-row">
                            <div className="form-group">
                              <label>File Type</label>
                              <input placeholder="application/pdf" value={attForm.fileType} onChange={(e) => setAttForm({ ...attForm, fileType: e.target.value })} />
                            </div>
                            <div className="form-group">
                              <label>Size (bytes)</label>
                              <input type="number" placeholder="102400" value={attForm.fileSize} onChange={(e) => setAttForm({ ...attForm, fileSize: e.target.value })} />
                            </div>
                          </div>
                          <button
                            className="btn btn-primary btn-sm"
                            style={{ width: 'auto', marginTop: 0 }}
                            onClick={addAttachment}
                            disabled={attLoading}
                          >
                            {attLoading ? 'Saving…' : 'Save Attachment'}
                          </button>
                        </div>
                      )}

                      {(selectedTask.attachments?.length ?? 0) === 0 ? (
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No attachments. Add a file URL above.</p>
                      ) : (
                        <div className="attachment-list">
                          {selectedTask.attachments!.map((a) => (
                            <div key={a.id} className="attachment-item">
                              <div className="attachment-icon">{fileIcon(a.fileType)}</div>
                              <div className="attachment-info">
                                <a
                                  href={a.fileUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="attachment-name"
                                  style={{ display: 'block' }}
                                >
                                  {a.fileName}
                                </a>
                                <div className="attachment-meta">
                                  {a.fileType && <span>{a.fileType} · </span>}
                                  {a.fileSize && <span>{formatBytes(a.fileSize)} · </span>}
                                  <span>Uploaded {fmtTime(a.uploadedAt)}</span>
                                </div>
                              </div>
                              {a.uploadedBy === user?.id && (
                                <button className="icon-btn danger" style={{ fontSize: '0.72rem' }} onClick={() => deleteAttachment(a.id)}>🗑</button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ── History Tab ── */}
                  {activeTab === 'history' && (
                    <div className="detail-section">
                      <div className="detail-section-title">Status Transitions</div>
                      {(selectedTask.transitions?.length ?? 0) === 0 ? (
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '1.5rem' }}>No transitions yet.</p>
                      ) : (
                        <div className="history-list" style={{ marginBottom: '1.5rem' }}>
                          {[...selectedTask.transitions!].reverse().map((t) => (
                            <div key={t.id} className="history-item">
                              <div className="history-dot" />
                              <div className="history-content">
                                <div className="history-label">
                                  <StatusPill status={t.fromStatus} />
                                  <span style={{ margin: '0 0.35rem', color: 'var(--text-muted)' }}>→</span>
                                  <StatusPill status={t.toStatus} />
                                  {t.note && <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem', marginLeft: '0.5rem' }}>"{t.note}"</span>}
                                </div>
                                <div className="history-time">
                                  by {shortId(t.changedBy)} · {fmtTime(t.changedAt)}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="detail-section-title">Field Changes</div>
                      {(selectedTask.activityLogs?.length ?? 0) === 0 ? (
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No field changes logged.</p>
                      ) : (
                        <div className="history-list">
                          {[...selectedTask.activityLogs!].reverse().map((log) => (
                            <div key={log.id} className="history-item">
                              <div className="history-dot" style={{ background: 'var(--text-muted)' }} />
                              <div className="history-content">
                                <div className="history-label">
                                  <span style={{ fontWeight: 600 }}>{log.fieldName}</span>
                                  {log.oldValue && (
                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                                      {' '}changed from <code style={{ background: 'var(--bg)', padding: '0 3px', borderRadius: 3 }}>{log.oldValue}</code>
                                    </span>
                                  )}
                                  {log.newValue && (
                                    <span style={{ fontSize: '0.78rem' }}>
                                      {' '}to <code style={{ background: 'var(--bg)', padding: '0 3px', borderRadius: 3 }}>{log.newValue}</code>
                                    </span>
                                  )}
                                </div>
                                <div className="history-time">
                                  by {shortId(log.changedBy)} · {fmtTime(log.changedAt)}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          /* No task selected empty state */
          <div
            className="task-detail-panel"
            style={{ alignItems: 'center', justifyContent: 'center', display: 'flex' }}
          >
            <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
              <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>👈</div>
              <p style={{ fontSize: '0.875rem' }}>Select a task to view details</p>
            </div>
          </div>
        )}
      </div>

      {/* ── Create Task Modal ── */}
      {showCreate && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setShowCreate(false)}>
          <div className="modal modal-lg">
            <h2 className="modal-title">Create New Task</h2>
            <div className="form">
              <div className="form-group">
                <label>Title *</label>
                <input
                  placeholder="What needs to be done?"
                  value={createForm.title ?? ''}
                  onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                  autoFocus
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Type</label>
                  <select value={createForm.type} onChange={(e) => setCreateForm({ ...createForm, type: e.target.value as TaskType })}>
                    {Object.values(TaskType).map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Priority</label>
                  <select value={createForm.priority} onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value as TaskPriority })}>
                    {Object.values(TaskPriority).map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label>Description</label>
                <textarea
                  rows={3}
                  placeholder="Describe the task in detail…"
                  value={createForm.description ?? ''}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Start Date</label>
                  <input type="date" value={createForm.startDate ?? ''} onChange={(e) => setCreateForm({ ...createForm, startDate: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Due Date</label>
                  <input type="date" value={createForm.dueDate ?? ''} onChange={(e) => setCreateForm({ ...createForm, dueDate: e.target.value })} />
                </div>
              </div>

              <div className="form-group">
                <label>Labels (comma-separated)</label>
                <input
                  placeholder="frontend, bug, urgent"
                  value={createLabels}
                  onChange={(e) => setCreateLabels(e.target.value)}
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Approver ID (optional)</label>
                  <input placeholder="User UUID" value={createForm.approverId ?? ''} onChange={(e) => setCreateForm({ ...createForm, approverId: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Assigner ID (optional)</label>
                  <input placeholder="User UUID" value={createForm.assignerId ?? ''} onChange={(e) => setCreateForm({ ...createForm, assignerId: e.target.value })} />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Checker ID (optional)</label>
                  <input placeholder="User UUID" value={createForm.checkerId ?? ''} onChange={(e) => setCreateForm({ ...createForm, checkerId: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Parent Task ID (optional)</label>
                  <input placeholder="Task UUID for subtask" value={createForm.parentTaskId ?? ''} onChange={(e) => setCreateForm({ ...createForm, parentTaskId: e.target.value })} />
                </div>
              </div>

              {createError && <div className="alert alert-error">{createError}</div>}

              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  className="btn btn-primary"
                  onClick={createTask}
                  disabled={createLoading}
                  style={{ marginTop: 0 }}
                >
                  {createLoading ? 'Creating…' : 'Create Task'}
                </button>
                <button className="btn btn-ghost" onClick={() => { setShowCreate(false); setCreateError(''); }}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Transition Modal ── */}
      {showTransition && transitionTo && selectedTask && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setShowTransition(false)}>
          <div className="modal">
            <h2 className="modal-title">Confirm Transition</h2>
            <p style={{ fontSize: '0.875rem', marginBottom: '1.25rem', color: 'var(--text-muted)' }}>
              Move <strong style={{ color: 'var(--text)' }}>{selectedTask.title}</strong> from{' '}
              <StatusPill status={selectedTask.status} /> to{' '}
              <StatusPill status={transitionTo} />
            </p>
            <div className="form-group">
              <label>Note (optional)</label>
              <textarea
                rows={2}
                placeholder="Add a note explaining this transition…"
                value={transitionNote}
                onChange={(e) => setTransitionNote(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.25rem' }}>
              <button
                className="btn btn-primary"
                onClick={doTransition}
                disabled={transitionLoading}
                style={{ marginTop: 0 }}
              >
                {transitionLoading ? 'Transitioning…' : 'Confirm'}
              </button>
              <button className="btn btn-ghost" onClick={() => setShowTransition(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
