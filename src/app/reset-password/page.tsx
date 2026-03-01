'use client';

import { useState, FormEvent, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { authApi, ApiError } from '@/lib/api';

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="page-center" />}>
      <ResetPasswordContent />
    </Suspense>
  );
}

function ResetPasswordContent() {
  const router = useRouter();
  const params = useSearchParams();

  const resetId = params.get('id') ?? '';
  const token = params.get('token') ?? '';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!resetId || !token) {
      setError('Invalid or missing reset link. Please request a new one.');
    }
  }, [resetId, token]);

  const passwordStrength = (() => {
    if (!newPassword) return null;
    let score = 0;
    if (newPassword.length >= 8) score++;
    if (newPassword.length >= 12) score++;
    if (/[A-Z]/.test(newPassword)) score++;
    if (/[0-9]/.test(newPassword)) score++;
    if (/[^A-Za-z0-9]/.test(newPassword)) score++;
    if (score <= 1) return { label: 'Weak', color: 'var(--danger)', width: '25%' };
    if (score <= 3) return { label: 'Fair', color: '#f59e0b', width: '55%' };
    return { label: 'Strong', color: 'var(--success)', width: '100%' };
  })();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await authApi.resetPassword(resetId, token, newPassword);
      setSuccess(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div className="page-center">
        <div className="card" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>✓</div>
          <h1 className="card-title">Password reset!</h1>
          <p className="card-subtitle" style={{ marginBottom: '2rem' }}>
            Your password has been updated. All active sessions have been signed out for security.
          </p>
          <button
            className="btn btn-primary"
            onClick={() => router.push('/login')}
          >
            Sign in with new password
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page-center">
      <div className="card">
        <h1 className="card-title">Set new password</h1>
        <p className="card-subtitle">
          Choose a strong password for your account.
        </p>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
            {error}
            {(!resetId || !token) && (
              <div style={{ marginTop: '0.6rem' }}>
                <Link href="/forgot-password" style={{ color: '#fca5a5', fontWeight: 600 }}>
                  Request a new link →
                </Link>
              </div>
            )}
          </div>
        )}

        <form className="form" onSubmit={handleSubmit}>
          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label htmlFor="new-password">New password</label>
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  fontSize: '0.78rem',
                  padding: 0,
                }}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            <input
              id="new-password"
              type={showPassword ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min. 8 characters"
              required
              autoComplete="new-password"
              autoFocus
              disabled={!resetId || !token}
            />
            {/* Strength bar */}
            {passwordStrength && (
              <div style={{ marginTop: '0.4rem' }}>
                <div style={{ background: 'var(--border)', borderRadius: '999px', height: 4, overflow: 'hidden' }}>
                  <div
                    style={{
                      background: passwordStrength.color,
                      borderRadius: '999px',
                      height: '100%',
                      transition: 'width 0.3s, background 0.3s',
                      width: passwordStrength.width,
                    }}
                  />
                </div>
                <div style={{ color: passwordStrength.color, fontSize: '0.75rem', marginTop: '0.25rem' }}>
                  {passwordStrength.label}
                </div>
              </div>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="confirm-password">Confirm password</label>
            <input
              id="confirm-password"
              type={showPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat your password"
              required
              autoComplete="new-password"
              disabled={!resetId || !token}
              style={
                confirmPassword && confirmPassword !== newPassword
                  ? { borderColor: 'var(--danger)' }
                  : {}
              }
            />
            {confirmPassword && confirmPassword !== newPassword && (
              <div style={{ color: 'var(--danger)', fontSize: '0.78rem', marginTop: '0.25rem' }}>
                Passwords don&apos;t match
              </div>
            )}
          </div>

          <button
            className="btn btn-primary"
            type="submit"
            disabled={submitting || !resetId || !token || !newPassword || newPassword !== confirmPassword}
          >
            {submitting ? 'Resetting…' : 'Reset password'}
          </button>
        </form>

        <hr className="divider" />
        <p style={{ textAlign: 'center', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
          Remember your password?{' '}
          <Link href="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
