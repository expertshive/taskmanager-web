'use client';

import { useState, FormEvent } from 'react';
import Link from 'next/link';
import { authApi, ApiError } from '@/lib/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ resetId: string; token: string } | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await authApi.forgotPassword(email.trim());
      if (res.resetId) {
        setResult({ resetId: res.resetId, token: res.token });
      } else {
        // User not found — show generic message
        setResult({ resetId: '', token: '' });
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const resetUrl = result?.resetId
    ? `/reset-password?id=${result.resetId}&token=${result.token}`
    : null;

  return (
    <div className="page-center">
      <div className="card">
        {/* Back link */}
        <Link
          href="/login"
          style={{ fontSize: '0.82rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', marginBottom: '1.5rem' }}
        >
          ← Back to login
        </Link>

        <h1 className="card-title">Forgot password?</h1>
        <p className="card-subtitle">
          Enter your email and we&apos;ll send you a reset link.
        </p>

        {!result ? (
          <>
            {error && (
              <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
                {error}
              </div>
            )}

            <form className="form" onSubmit={handleSubmit}>
              <div className="form-group">
                <label htmlFor="email">Email address</label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  autoComplete="email"
                  autoFocus
                />
              </div>

              <button className="btn btn-primary" type="submit" disabled={submitting}>
                {submitting ? 'Sending…' : 'Send reset link'}
              </button>
            </form>
          </>
        ) : (
          <div>
            <div className="alert alert-success" style={{ marginBottom: '1.5rem' }}>
              If an account with that email exists, a reset link has been generated.
            </div>

            {resetUrl ? (
              <div
                style={{
                  background: 'rgba(99,102,241,0.08)',
                  border: '1px solid rgba(99,102,241,0.25)',
                  borderRadius: 'var(--radius)',
                  padding: '1.2rem',
                  marginBottom: '1.5rem',
                }}
              >
                <div
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    color: 'var(--primary)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    marginBottom: '0.6rem',
                  }}
                >
                  Development mode — reset link
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
                  In production this would be emailed. Click below to reset your password:
                </p>
                <Link
                  href={resetUrl}
                  className="btn btn-primary"
                  style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}
                >
                  Reset my password →
                </Link>
              </div>
            ) : (
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
                No account found with that email address.
              </p>
            )}

            <button
              className="btn btn-ghost"
              style={{ width: '100%' }}
              onClick={() => { setResult(null); setEmail(''); }}
            >
              Try a different email
            </button>
          </div>
        )}

        <hr className="divider" />
        <p style={{ textAlign: 'center', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
          Remember your password?{' '}
          <Link href="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
