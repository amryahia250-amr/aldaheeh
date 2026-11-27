import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Loader2 } from 'lucide-react';

export default function ProtectedRoute({
  role,
  children,
}: {
  role: 'admin' | 'student';
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-slate-50 dark:bg-slate-950">
        <Loader2 className="w-9 h-9 animate-spin text-indigo-500" />
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">جاري التحقق من صلاحيات الجلسة...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Strict client-side guard matching server RBAC: student NEVER enters admin, admin redirects cleanly
  if (user.role !== role) {
    return <Navigate to={user.role === 'admin' ? '/admin' : '/student'} replace />;
  }

  return <>{children}</>;
}
