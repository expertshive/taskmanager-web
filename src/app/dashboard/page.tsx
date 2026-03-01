'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AuthGuard } from '@/components/auth-guard';
import { Nav } from '@/components/nav';
import { useAuth } from '@/lib/auth-context';
import { tasksApi, TaskStatus } from '@/lib/api';

export default function DashboardPage() {
  return (
    <AuthGuard>
      <DashboardContent />
    </AuthGuard>
  );
}

function DashboardContent() {
  const { user, accessToken } = useAuth();
  const token = accessToken ?? '';

  const [stats, setStats] = useState({
    open: 0, inProgress: 0, done: 0, overdue: 0,
  });
  const [recentTasks, setRecentTasks] = useState<Array<{ id: string; title: string; status: string; priority: string }>>([]);
  const [loadingStats, setLoadingStats] = useState(false);

  useEffect(() => {
    const orgId = typeof window !== 'undefined' ? localStorage.getItem('_currentOrgId') : null;
    if (!orgId || !token) return;

    async function loadStats() {
      setLoadingStats(true);
      try {
        const [open, inProg, done, recent] = await Promise.all([
          tasksApi.list(token, { organizationId: orgId!, status: TaskStatus.DRAFT, pageSize: 1 }),
          tasksApi.list(token, { organizationId: orgId!, status: TaskStatus.IN_PROGRESS, pageSize: 1 }),
          tasksApi.list(token, { organizationId: orgId!, status: TaskStatus.DONE, pageSize: 1 }),
          tasksApi.list(token, { organizationId: orgId!, pageSize: 5, sortBy: 'createdAt', sortOrder: 'desc' }),
        ]);
        setStats({
          open: open.total,
          inProgress: inProg.total,
          done: done.total,
          overdue: 0,
        });
        setRecentTasks(recent.data.map((t) => ({ id: t.id, title: t.title, status: t.status, priority: t.priority })));
      } catch {
        // org not set or token expired
      } finally {
        setLoadingStats(false);
      }
    }

    loadStats();
  }, [token]);

  const STATUS_COLORS: Record<string, string> = {
    DRAFT: '#9ca3af', PENDING_APPROVAL: '#fbbf24', REJECTED: '#fca5a5',
    APPROVED: '#93c5fd', ASSIGNED: '#c4b5fd', IN_PROGRESS: '#a5b4fc',
    READY_FOR_CHECK: '#fcd34d', IN_REVIEW: '#67e8f9', CHANGES_REQUESTED: '#fdba74',
    DONE: '#86efac', CLOSED: '#94a3b8',
  };

  const statCards = [
    { label: 'Open Tasks', value: loadingStats ? '…' : stats.open, color: 'var(--primary)', icon: '📋' },
    { label: 'In Progress', value: loadingStats ? '…' : stats.inProgress, color: '#a5b4fc', icon: '⚙️' },
    { label: 'Completed', value: loadingStats ? '…' : stats.done, color: '#86efac', icon: '✅' },
    { label: 'Overdue', value: '—', color: '#fca5a5', icon: '⚠️' },
  ];

  return (
    <div className="dashboard-layout">
      <Nav />
      <div className="dashboard-content">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div>
            <h1 className="page-heading">
              Good {getGreeting()}, {user?.firstName}!
            </h1>
            <p className="page-subheading">Here&apos;s what&apos;s happening with your tasks today.</p>
          </div>
          <Link href="/tasks">
            <button className="btn btn-primary btn-sm" style={{ width: 'auto', marginTop: 0 }}>
              Go to Tasks →
            </button>
          </Link>
        </div>

        <div className="dashboard-grid">
          {statCards.map((s) => (
            <div key={s.label} className="stat-card">
              <div style={{ fontSize: '1.4rem', marginBottom: '0.5rem' }}>{s.icon}</div>
              <div className="stat-card-value" style={{ color: s.color }}>{s.value}</div>
              <div className="stat-card-label">{s.label}</div>
            </div>
          ))}
        </div>

        {/* Recent Tasks */}
        <div style={{ marginTop: '2.5rem' }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '1rem' }}>Recent Tasks</h2>
          {recentTasks.length === 0 ? (
            <div
              style={{
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius)',
                padding: '2rem',
                textAlign: 'center',
                color: 'var(--text-muted)',
              }}
            >
              <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>📋</div>
              <p>No tasks yet.</p>
              <Link href="/tasks" style={{ color: 'var(--primary)', fontSize: '0.875rem' }}>
                Create your first task →
              </Link>
            </div>
          ) : (
            <div
              style={{
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius)',
                overflow: 'hidden',
              }}
            >
              {recentTasks.map((t, i) => (
                <Link key={t.id} href="/tasks" style={{ textDecoration: 'none' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0.85rem 1.25rem',
                      borderTop: i > 0 ? '1px solid var(--border)' : 'none',
                      cursor: 'pointer',
                      transition: 'background 0.1s',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.025)')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                  >
                    <span style={{ fontSize: '0.875rem', fontWeight: 500 }}>{t.title}</span>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          padding: '0.15rem 0.5rem',
                          borderRadius: 999,
                          background: `${STATUS_COLORS[t.status]}22`,
                          color: STATUS_COLORS[t.status],
                        }}
                      >
                        {t.status.replace(/_/g, ' ')}
                      </span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t.priority}</span>
                    </div>
                  </div>
                </Link>
              ))}
              <div style={{ padding: '0.65rem 1.25rem', borderTop: '1px solid var(--border)', textAlign: 'center' }}>
                <Link href="/tasks" style={{ fontSize: '0.8rem', color: 'var(--primary)' }}>
                  View all tasks →
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 18) return 'afternoon';
  return 'evening';
}
