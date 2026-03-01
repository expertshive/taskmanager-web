'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';

interface AuthGuardProps {
  children: React.ReactNode;
  requiredRoles?: string[];
}

export function AuthGuard({ children, requiredRoles }: AuthGuardProps) {
  const { user, accessToken, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    if (!accessToken) {
      router.replace('/login');
      return;
    }
    if (requiredRoles?.length && user) {
      // Role check would compare against user roles from JWT
      // For MVP we skip deep role verification here
    }
  }, [isLoading, accessToken, user, requiredRoles, router]);

  if (isLoading) {
    return (
      <div className="page-center">
        <div style={{ color: 'var(--text-muted)' }}>Loading…</div>
      </div>
    );
  }

  if (!accessToken) return null;

  return <>{children}</>;
}
