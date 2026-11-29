import { useEffect, useRef } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { requestedTarget } from '../lib/redirect.js';

export function RequireAuth({ children }) {
  const { session } = useAuth();
  const location = useLocation();
  if (!session) {
    // Keep the whole requested URL, query string included, so signing in
    // restores /aboneler?filter=risk&q=ş&drawer=KV-1042 exactly.
    return <Navigate to="/giris" replace state={{ from: requestedTarget(location) }} />;
  }
  return children;
}

export function RequireRole({ view, children }) {
  const { session, canView } = useAuth();
  const showToast = useToast();
  const location = useLocation();
  const allowed = Boolean(session) && canView(view);
  const lastRole = useRef(session?.role);

  useEffect(() => {
    // A role switch on this view is confirmed by the layout's own toast. Only
    // an unchanged role reaching a forbidden URL is an unauthorized visit.
    const roleChanged = lastRole.current !== session?.role;
    lastRole.current = session?.role;
    if (session && !allowed && !roleChanged) {
      showToast('Bu görünüm için yetkiniz yok; genel bakışa yönlendirildiniz.');
    }
  }, [session, allowed, showToast]);

  if (!session) {
    return <Navigate to="/giris" replace state={{ from: requestedTarget(location) }} />;
  }
  if (!allowed) return <Navigate to="/genel-bakis" replace />;
  return children;
}

export function RedirectSignedIn() {
  const { session } = useAuth();
  return <Navigate to={session ? '/genel-bakis' : '/giris'} replace />;
}
