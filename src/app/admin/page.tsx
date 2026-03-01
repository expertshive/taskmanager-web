'use client';

import { useState, useEffect, useCallback } from 'react';
import { AuthGuard } from '@/components/auth-guard';
import { Nav } from '@/components/nav';
import { useAuth } from '@/lib/auth-context';
import { usersApi, rolesApi, auditApi, ApiError } from '@/lib/api';
import type { UserWithRolesDto, RoleDto, AuditLogDto } from '@task-manager/shared-types';

type Tab = 'users' | 'roles' | 'orgs' | 'audit';

export default function AdminPage() {
  return (
    <AuthGuard requiredRoles={['admin', 'super_admin']}>
      <AdminContent />
    </AuthGuard>
  );
}

function AdminContent() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>('users');

  const tabs: { id: Tab; label: string }[] = [
    { id: 'users', label: 'Users' },
    { id: 'roles', label: 'Roles & Permissions' },
    { id: 'orgs', label: 'Organizations' },
    { id: 'audit', label: 'Audit Logs' },
  ];

  return (
    <div className="dashboard-layout">
      <Nav />
      <div className="dashboard-content">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', marginBottom: '0.3rem' }}>
          <h1 className="page-heading" style={{ marginBottom: 0 }}>Admin Panel</h1>
          <span className="badge">{user?.email}</span>
        </div>
        <p className="page-subheading">Manage users, roles, and platform settings.</p>

        <div className="tabs" style={{ marginTop: '2rem' }}>
          {tabs.map((t) => (
            <button
              key={t.id}
              className={`tab-btn${activeTab === t.id ? ' active' : ''}`}
              onClick={() => setActiveTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {activeTab === 'users' && <UsersTab />}
        {activeTab === 'roles' && (
          <ComingSoonTab
            title="Roles & Permissions"
            description="Configure system roles, assign granular permissions to each role, and control what every user can do across the platform."
          />
        )}
        {activeTab === 'orgs' && (
          <ComingSoonTab
            title="Organizations"
            description="Create and manage organizations, control membership, and configure per-organization settings."
          />
        )}
        {activeTab === 'audit' && <AuditLogsTab />}
      </div>
    </div>
  );
}

function ComingSoonTab({ title, description }: { title: string; description: string }) {
  return (
    <div
      style={{
        marginTop: '2rem',
        background: 'rgba(99,102,241,0.06)',
        border: '1px solid rgba(99,102,241,0.2)',
        borderRadius: 'var(--radius)',
        padding: '2.5rem 2rem',
        textAlign: 'center',
      }}
    >
      <div style={{ fontSize: '2rem', marginBottom: '0.8rem' }}>🚧</div>
      <div style={{ fontWeight: 700, fontSize: '1.1rem', marginBottom: '0.5rem' }}>{title}</div>
      <div style={{ color: 'var(--text-muted)', fontSize: '0.875rem', maxWidth: 420, margin: '0 auto' }}>
        {description}
      </div>
    </div>
  );
}

// ─── Users Tab ────────────────────────────────────────────────────────────────

function UsersTab() {
  const { accessToken } = useAuth();
  const [users, setUsers] = useState<UserWithRolesDto[]>([]);
  const [allRoles, setAllRoles] = useState<RoleDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [editingUser, setEditingUser] = useState<UserWithRolesDto | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const load = useCallback(async () => {
    if (!accessToken) return;
    try {
      setLoading(true);
      setError('');
      const [usersData, rolesData] = await Promise.all([
        usersApi.list(accessToken),
        rolesApi.list(accessToken),
      ]);
      setUsers(usersData);
      setAllRoles(rolesData);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = users.filter((u) =>
    `${u.firstName} ${u.lastName} ${u.email}`.toLowerCase().includes(search.toLowerCase()),
  );

  const handleDelete = async (userId: string) => {
    if (!accessToken || !confirm('Permanently delete this user? This cannot be undone.')) return;
    setDeletingId(userId);
    try {
      await usersApi.delete(userId, accessToken);
      setUsers((prev) => prev.filter((u) => u.id !== userId));
    } catch (e) {
      alert(e instanceof ApiError ? e.message : 'Failed to delete user');
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaved = (updated: UserWithRolesDto) => {
    setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    setEditingUser(null);
  };

  const handleCreated = (newUser: UserWithRolesDto) => {
    setUsers((prev) => [newUser, ...prev]);
    setShowCreate(false);
  };

  if (loading) {
    return (
      <div style={{ marginTop: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
        Loading users…
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ marginTop: '2rem' }}>
        <div className="alert alert-error">{error}</div>
        <button className="btn btn-ghost" style={{ marginTop: '1rem' }} onClick={load}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
          marginTop: '1.5rem',
          marginBottom: '1.2rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
          <span style={{ fontWeight: 600, color: 'var(--text)' }}>{filtered.length}</span>{' '}
          {filtered.length === 1 ? 'user' : 'users'}
          {search && ' matching'}
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
          <input
            placeholder="Search by name or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ maxWidth: 240, padding: '0.5rem 0.85rem', fontSize: '0.875rem' }}
          />
          <button
            className="btn btn-primary"
            style={{ width: 'auto', whiteSpace: 'nowrap' }}
            onClick={() => setShowCreate(true)}
          >
            + Create User
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>User</th>
              <th>Roles</th>
              <th>Status</th>
              <th>Verified</th>
              <th>Joined</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2.5rem' }}
                >
                  {search ? 'No users match your search.' : 'No users found.'}
                </td>
              </tr>
            ) : (
              filtered.map((u) => (
                <UserRow
                  key={u.id}
                  user={u}
                  isDeleting={deletingId === u.id}
                  onEdit={() => setEditingUser(u)}
                  onDelete={() => handleDelete(u.id)}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Edit modal */}
      {editingUser && (
        <EditUserModal
          user={editingUser}
          allRoles={allRoles}
          onClose={() => setEditingUser(null)}
          onSave={handleSaved}
        />
      )}

      {/* Create modal */}
      {showCreate && (
        <CreateUserModal
          allRoles={allRoles}
          onClose={() => setShowCreate(false)}
          onCreate={handleCreated}
        />
      )}
    </>
  );
}

function UserRow({
  user,
  isDeleting,
  onEdit,
  onDelete,
}: {
  user: UserWithRolesDto;
  isDeleting: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const initials = `${user.firstName[0] ?? ''}${user.lastName[0] ?? ''}`;
  const joined = new Date(user.createdAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <tr style={{ opacity: isDeleting ? 0.5 : 1 }}>
      {/* User */}
      <td>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div className="avatar">{initials}</div>
          <div>
            <div style={{ fontWeight: 600, lineHeight: 1.3 }}>
              {user.firstName} {user.lastName}
            </div>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{user.email}</div>
          </div>
        </div>
      </td>

      {/* Roles */}
      <td>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
          {user.roles.length === 0 ? (
            <span className="pill pill-gray">No roles</span>
          ) : (
            user.roles.map((r) => (
              <span key={r.id} className="pill pill-purple">
                {r.name}
              </span>
            ))
          )}
        </div>
      </td>

      {/* Status */}
      <td>
        <span className={`pill ${user.isActive ? 'pill-green' : 'pill-red'}`}>
          {user.isActive ? 'Active' : 'Inactive'}
        </span>
      </td>

      {/* Verified */}
      <td>
        <span className={`pill ${user.isEmailVerified ? 'pill-green' : 'pill-gray'}`}>
          {user.isEmailVerified ? 'Verified' : 'Unverified'}
        </span>
      </td>

      {/* Joined */}
      <td style={{ color: 'var(--text-muted)', fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
        {joined}
      </td>

      {/* Actions */}
      <td>
        <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end' }}>
          <button className="icon-btn" onClick={onEdit} disabled={isDeleting}>
            ✏️ Edit
          </button>
          <button className="icon-btn danger" onClick={onDelete} disabled={isDeleting}>
            {isDeleting ? '…' : '🗑 Delete'}
          </button>
        </div>
      </td>
    </tr>
  );
}

// ─── Edit User Modal ──────────────────────────────────────────────────────────

function EditUserModal({
  user,
  allRoles,
  onClose,
  onSave,
}: {
  user: UserWithRolesDto;
  allRoles: RoleDto[];
  onClose: () => void;
  onSave: (updated: UserWithRolesDto) => void;
}) {
  const { accessToken } = useAuth();
  const [firstName, setFirstName] = useState(user.firstName);
  const [lastName, setLastName] = useState(user.lastName);
  const [isActive, setIsActive] = useState(user.isActive);
  const [isEmailVerified, setIsEmailVerified] = useState(user.isEmailVerified);
  const [userRoleNames, setUserRoleNames] = useState<string[]>(user.roles.map((r) => r.name));
  const [saving, setSaving] = useState(false);
  const [togglingRole, setTogglingRole] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (!accessToken) return;
    try {
      setSaving(true);
      setError('');
      const updated = await usersApi.update(
        user.id,
        { firstName: firstName.trim(), lastName: lastName.trim(), isActive, isEmailVerified },
        accessToken,
      );
      onSave(updated);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to save changes');
    } finally {
      setSaving(false);
    }
  };

  const toggleRole = async (role: RoleDto) => {
    if (!accessToken) return;
    const hasRole = userRoleNames.includes(role.name);
    setTogglingRole(role.id);
    try {
      if (hasRole) {
        await rolesApi.revoke(role.id, user.id, accessToken);
        setUserRoleNames((prev) => prev.filter((n) => n !== role.name));
      } else {
        await rolesApi.assign(role.id, user.id, accessToken);
        setUserRoleNames((prev) => [...prev, role.name]);
      }
    } catch (e) {
      alert(e instanceof ApiError ? e.message : 'Failed to update role');
    } finally {
      setTogglingRole(null);
    }
  };

  const initials = `${user.firstName[0] ?? ''}${user.lastName[0] ?? ''}`;

  return (
    <div
      className="modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal">
        {/* Modal header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.85rem',
            marginBottom: '1.5rem',
          }}
        >
          <div className="avatar" style={{ width: 42, height: 42, fontSize: '0.85rem' }}>
            {initials}
          </div>
          <div>
            <div className="modal-title" style={{ marginBottom: 0 }}>
              {user.firstName} {user.lastName}
            </div>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{user.email}</div>
          </div>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: '1.2rem' }}>
            {error}
          </div>
        )}

        {/* Name fields */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div className="form-group">
            <label>First Name</label>
            <input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Last Name</label>
            <input value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </div>
        </div>

        <div className="form-group" style={{ marginTop: '1rem' }}>
          <label>Email</label>
          <input
            value={user.email}
            disabled
            style={{ opacity: 0.55, cursor: 'not-allowed' }}
          />
        </div>

        {/* Toggles */}
        <div style={{ display: 'flex', gap: '2rem', marginTop: '1.4rem' }}>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.65rem',
              cursor: 'pointer',
              fontSize: '0.875rem',
              color: 'var(--text)',
              userSelect: 'none',
            }}
          >
            <input
              type="checkbox"
              className="toggle"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Active account
          </label>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.65rem',
              cursor: 'pointer',
              fontSize: '0.875rem',
              color: 'var(--text)',
              userSelect: 'none',
            }}
          >
            <input
              type="checkbox"
              className="toggle"
              checked={isEmailVerified}
              onChange={(e) => setIsEmailVerified(e.target.checked)}
            />
            Email verified
          </label>
        </div>

        <hr className="divider" />

        {/* Roles */}
        <div>
          <div style={{ fontWeight: 600, marginBottom: '0.75rem', fontSize: '0.875rem' }}>
            Roles
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {allRoles.map((role) => {
              const has = userRoleNames.includes(role.name);
              const toggling = togglingRole === role.id;
              return (
                <button
                  key={role.id}
                  onClick={() => toggleRole(role)}
                  disabled={toggling}
                  style={{
                    background: has ? 'rgba(99,102,241,0.2)' : 'transparent',
                    border: `1px solid ${has ? 'rgba(99,102,241,0.5)' : 'var(--border)'}`,
                    borderRadius: '999px',
                    color: has ? 'var(--primary)' : 'var(--text-muted)',
                    cursor: toggling ? 'not-allowed' : 'pointer',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    opacity: toggling ? 0.6 : 1,
                    padding: '0.3rem 1rem',
                    transition: 'all 0.15s',
                  }}
                >
                  {toggling ? '…' : has ? `✓ ${role.name}` : `+ ${role.name}`}
                </button>
              );
            })}
          </div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem', marginTop: '0.6rem' }}>
            Click a role to assign or revoke it. Changes apply immediately.
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            gap: '0.75rem',
            justifyContent: 'flex-end',
            marginTop: '2rem',
          }}
        >
          <button className="btn btn-ghost" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            onClick={handleSave}
            disabled={saving || !firstName.trim() || !lastName.trim()}
            style={{ width: 'auto' }}
          >
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Create User Modal ────────────────────────────────────────────────────────

function CreateUserModal({
  allRoles,
  onClose,
  onCreate,
}: {
  allRoles: RoleDto[];
  onClose: () => void;
  onCreate: (user: UserWithRolesDto) => void;
}) {
  const { accessToken } = useAuth();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [roleId, setRoleId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const passwordStrength = (() => {
    if (!password) return null;
    let score = 0;
    if (password.length >= 8) score++;
    if (password.length >= 12) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    if (score <= 1) return { label: 'Weak', color: 'var(--danger)', width: '25%' };
    if (score <= 3) return { label: 'Fair', color: '#f59e0b', width: '55%' };
    return { label: 'Strong', color: 'var(--success)', width: '100%' };
  })();

  const canSubmit =
    firstName.trim() &&
    lastName.trim() &&
    email.trim() &&
    password.length >= 8 &&
    password === confirmPassword;

  const handleCreate = async () => {
    if (!accessToken || !canSubmit) return;
    try {
      setSaving(true);
      setError('');
      const created = await usersApi.create(
        {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim(),
          password,
          isActive,
          isEmailVerified,
          roleId: roleId || undefined,
        },
        accessToken,
      );
      onCreate(created);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to create user');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="modal">
        <div className="modal-title">Create New User</div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: '1.2rem' }}>
            {error}
          </div>
        )}

        {/* Name row */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div className="form-group">
            <label>First Name *</label>
            <input
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Jane"
              autoFocus
            />
          </div>
          <div className="form-group">
            <label>Last Name *</label>
            <input
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Doe"
            />
          </div>
        </div>

        {/* Email */}
        <div className="form-group" style={{ marginTop: '1rem' }}>
          <label>Email *</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="jane@example.com"
            autoComplete="off"
          />
        </div>

        {/* Password */}
        <div className="form-group" style={{ marginTop: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label>Password *</label>
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.78rem', padding: 0 }}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
          <input
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Min. 8 characters"
            autoComplete="new-password"
          />
          {passwordStrength && (
            <div style={{ marginTop: '0.4rem' }}>
              <div style={{ background: 'var(--border)', borderRadius: '999px', height: 4, overflow: 'hidden' }}>
                <div style={{ background: passwordStrength.color, borderRadius: '999px', height: '100%', transition: 'width 0.3s, background 0.3s', width: passwordStrength.width }} />
              </div>
              <div style={{ color: passwordStrength.color, fontSize: '0.75rem', marginTop: '0.25rem' }}>{passwordStrength.label}</div>
            </div>
          )}
        </div>

        {/* Confirm Password */}
        <div className="form-group" style={{ marginTop: '1rem' }}>
          <label>Confirm Password *</label>
          <input
            type={showPassword ? 'text' : 'password'}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Repeat password"
            autoComplete="new-password"
            style={confirmPassword && confirmPassword !== password ? { borderColor: 'var(--danger)' } : {}}
          />
          {confirmPassword && confirmPassword !== password && (
            <div style={{ color: 'var(--danger)', fontSize: '0.78rem', marginTop: '0.25rem' }}>Passwords don&apos;t match</div>
          )}
        </div>

        <hr className="divider" />

        {/* Role */}
        <div className="form-group">
          <label>Initial Role</label>
          <select
            value={roleId}
            onChange={(e) => setRoleId(e.target.value)}
            style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, color: roleId ? 'var(--text)' : 'var(--text-muted)', fontSize: '0.95rem', padding: '0.65rem 0.9rem' }}
          >
            <option value="">No role assigned</option>
            {allRoles.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </div>

        {/* Toggles */}
        <div style={{ display: 'flex', gap: '2rem', marginTop: '1.2rem' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', cursor: 'pointer', fontSize: '0.875rem', color: 'var(--text)', userSelect: 'none' }}>
            <input type="checkbox" className="toggle" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            Active account
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', cursor: 'pointer', fontSize: '0.875rem', color: 'var(--text)', userSelect: 'none' }}>
            <input type="checkbox" className="toggle" checked={isEmailVerified} onChange={(e) => setIsEmailVerified(e.target.checked)} />
            Email verified
          </label>
        </div>

        {/* Footer */}
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '2rem' }}>
          <button className="btn btn-ghost" onClick={onClose} disabled={saving}>Cancel</button>
          <button
            className="btn btn-primary"
            onClick={handleCreate}
            disabled={saving || !canSubmit}
            style={{ width: 'auto' }}
          >
            {saving ? 'Creating…' : 'Create User'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Audit Logs Tab ───────────────────────────────────────────────────────────

const ACTION_LABELS: Record<string, { label: string; color: string }> = {
  'user.register':      { label: 'Registered',      color: '#818cf8' },
  'user.login':         { label: 'Login',            color: '#34d399' },
  'user.logout':        { label: 'Logout',           color: '#94a3b8' },
  'user.refresh_token': { label: 'Token Refresh',    color: '#64748b' },
  'user.change_password':{ label: 'Password Changed',color: '#f59e0b' },
  'user.update_profile':{ label: 'Profile Updated',  color: '#a78bfa' },
  'role.assigned':      { label: 'Role Assigned',    color: '#38bdf8' },
  'role.revoked':       { label: 'Role Revoked',     color: '#fb923c' },
  'org.created':        { label: 'Org Created',      color: '#4ade80' },
  'org.updated':        { label: 'Org Updated',      color: '#86efac' },
  'org.deleted':        { label: 'Org Deleted',      color: '#fca5a5' },
};

function ActionBadge({ action }: { action: string }) {
  const meta = ACTION_LABELS[action];
  return (
    <span
      style={{
        background: `${meta?.color ?? '#6366f1'}22`,
        border: `1px solid ${meta?.color ?? '#6366f1'}55`,
        borderRadius: '999px',
        color: meta?.color ?? '#6366f1',
        display: 'inline-block',
        fontSize: '0.72rem',
        fontWeight: 700,
        padding: '0.18rem 0.65rem',
        whiteSpace: 'nowrap',
      }}
    >
      {meta?.label ?? action}
    </span>
  );
}

function AuditLogsTab() {
  const { accessToken } = useAuth();
  const [logs, setLogs] = useState<AuditLogDto[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (p: number, s: string, a: string) => {
    if (!accessToken) return;
    try {
      setLoading(true);
      setError('');
      const res = await auditApi.list(accessToken, {
        page: p,
        pageSize,
        search: s || undefined,
        action: a || undefined,
      });
      setLogs(res.data);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => { load(page, search, actionFilter); }, [load, page, search, actionFilter]);

  const handleSearch = (val: string) => { setSearch(val); setPage(1); };
  const handleAction = (val: string) => { setActionFilter(val); setPage(1); };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });

  const parseUA = (ua: string | null) => {
    if (!ua) return '—';
    if (ua.includes('Chrome')) return 'Chrome';
    if (ua.includes('Firefox')) return 'Firefox';
    if (ua.includes('Safari')) return 'Safari';
    if (ua.includes('Edge')) return 'Edge';
    if (ua.includes('curl')) return 'curl';
    return ua.length > 30 ? ua.slice(0, 28) + '…' : ua;
  };

  return (
    <>
      {/* Controls */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
          marginTop: '1.5rem',
          marginBottom: '1.2rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
          <span style={{ fontWeight: 600, color: 'var(--text)' }}>{total.toLocaleString()}</span> events
          {totalPages > 1 && ` · page ${page} of ${totalPages}`}
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <select
            value={actionFilter}
            onChange={(e) => handleAction(e.target.value)}
            style={{
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              borderRadius: 6,
              color: 'var(--text)',
              fontSize: '0.875rem',
              padding: '0.5rem 0.8rem',
            }}
          >
            <option value="">All actions</option>
            {Object.entries(ACTION_LABELS).map(([key, { label }]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
          <input
            placeholder="Search user, IP…"
            value={search}
            onChange={(e) => handleSearch(e.target.value)}
            style={{ maxWidth: 220, padding: '0.5rem 0.85rem', fontSize: '0.875rem' }}
          />
        </div>
      </div>

      {error && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

      {/* Table */}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>User</th>
              <th>Action</th>
              <th>IP Address</th>
              <th>Browser</th>
              <th>Timestamp</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2.5rem' }}>
                  Loading…
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2.5rem' }}>
                  No audit logs found.
                </td>
              </tr>
            ) : (
              logs.map((log, i) => (
                <tr key={log.id}>
                  {/* Row number */}
                  <td style={{ color: 'var(--text-muted)', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                    {(page - 1) * pageSize + i + 1}
                  </td>

                  {/* User */}
                  <td>
                    {log.userEmail ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <div className="avatar" style={{ width: 28, height: 28, minWidth: 28, fontSize: '0.65rem' }}>
                          {log.userName?.split(' ').map(n => n[0]).join('') ?? '?'}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.82rem', lineHeight: 1.3 }}>
                            {log.userName}
                            <span
                              style={{
                                marginLeft: '0.4rem',
                                background: 'rgba(99,102,241,0.15)',
                                borderRadius: 4,
                                color: 'var(--primary)',
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                padding: '0.1rem 0.35rem',
                              }}
                            >
                              #{log.userNumber}
                            </span>
                          </div>
                          <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>{log.userEmail}</div>
                        </div>
                      </div>
                    ) : (
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>System</span>
                    )}
                  </td>

                  {/* Action */}
                  <td><ActionBadge action={log.action} /></td>

                  {/* IP */}
                  <td style={{ color: 'var(--text-muted)', fontSize: '0.82rem', fontFamily: 'monospace' }}>
                    {log.ipAddress ?? '—'}
                  </td>

                  {/* Browser */}
                  <td style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                    {parseUA(log.userAgent)}
                  </td>

                  {/* Timestamp */}
                  <td style={{ color: 'var(--text-muted)', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                    {formatDate(log.createdAt)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginTop: '1.2rem' }}>
          <button
            className="icon-btn"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1 || loading}
          >
            ← Prev
          </button>
          {Array.from({ length: Math.min(7, totalPages) }, (_, i) => {
            const p = totalPages <= 7 ? i + 1 : page <= 4 ? i + 1 : page >= totalPages - 3 ? totalPages - 6 + i : page - 3 + i;
            return (
              <button
                key={p}
                className="icon-btn"
                onClick={() => setPage(p)}
                disabled={loading}
                style={p === page ? { background: 'var(--primary)', color: '#fff', borderColor: 'var(--primary)' } : {}}
              >
                {p}
              </button>
            );
          })}
          <button
            className="icon-btn"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages || loading}
          >
            Next →
          </button>
        </div>
      )}
    </>
  );
}
