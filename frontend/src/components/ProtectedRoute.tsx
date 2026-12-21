import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Result, Button } from 'antd';
import { useAuth } from '../context/AuthContext';
import { PageLoader } from './States';
import { AppLayout } from './AppLayout';

/** Route guard for signed-in pages; remembers where the user was heading. */
export function ProtectedRoute() {
  const { user, initializing } = useAuth();
  const location = useLocation();

  if (initializing) return <PageLoader label="Checking your session…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

/** Route guard for the admin console: 401 -> login, non-admin -> friendly 403. */
export function AdminRoute() {
  const { user, initializing } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (initializing) return <PageLoader label="Checking your permissions…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (user.role !== 'admin') {
    return (
      <AppLayout>
        <div className="lp-container lp-section">
          <div className="lp-state-card">
            <Result
              status="403"
              title="Administrator access only"
              subTitle="This area is reserved for LaunchPad administrators. If you believe you should have access, ask an administrator to update your role."
              extra={
                <Button type="primary" onClick={() => navigate('/dashboard')}>
                  Back to my dashboard
                </Button>
              }
            />
          </div>
        </div>
      </AppLayout>
    );
  }
  return <Outlet />;
}
