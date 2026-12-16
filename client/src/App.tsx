import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuthStore } from './stores/useAuthStore';
import { homeOf } from './lib/api';
import { ToastContainer } from './components/ui/ToastContainer';
import { AuthPage } from './pages/AuthPage';
import { AdminPage } from './pages/AdminPage';
import { PosPage } from './pages/PosPage';
import { BarPage } from './pages/BarPage';
import { OrderPage } from './pages/OrderPage';
import type { Role } from './types';

function Protected({ roles, children }: { roles: Role[]; children: React.ReactNode }) {
  const { user, loading, fetchMe } = useAuthStore();

  useEffect(() => {
    if (!user) fetchMe();
  }, []);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-sm font-semibold text-espresso-500">Đang kiểm tra phiên đăng nhập...</div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to={homeOf(user.role)} replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<AuthPage />} />
        <Route path="/order" element={<OrderPage />} />
        <Route path="/pos" element={<Protected roles={['admin', 'thu_ngan']}><PosPage /></Protected>} />
        <Route path="/bar" element={<Protected roles={['admin', 'thu_ngan', 'pha_che']}><BarPage /></Protected>} />
        <Route path="/admin" element={<Protected roles={['admin', 'kho']}><AdminPage /></Protected>} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
      <ToastContainer />
    </BrowserRouter>
  );
}
