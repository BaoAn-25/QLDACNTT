import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Coffee, LayoutDashboard, LogOut, ShoppingBag, UtensilsCrossed } from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';
import { ROLE_LABEL } from '../../lib/api';
import type { Role } from '../../types';

const NAV_ITEMS: { to: string; label: string; icon: React.ReactNode; roles: Role[] }[] = [
  { to: '/pos', label: 'Bán hàng', icon: <ShoppingBag className="w-4 h-4" />, roles: ['admin', 'thu_ngan'] },
  { to: '/bar', label: 'Pha chế', icon: <UtensilsCrossed className="w-4 h-4" />, roles: ['admin', 'thu_ngan', 'pha_che'] },
  { to: '/admin', label: 'Quản trị', icon: <LayoutDashboard className="w-4 h-4" />, roles: ['admin', 'kho'] },
];

export function TopNav() {
  const { user, logout } = useAuthStore();
  const loc = useLocation();
  const nav = useNavigate();

  if (!user) return null;

  const handleLogout = async () => {
    await logout();
    nav('/login');
  };

  return (
    <header className="sticky top-0 z-30 flex items-center gap-3 px-5 py-2.5 bg-gradient-to-r from-espresso-900 via-espresso-800 to-espresso-700 text-white shadow-md">
      <Link to={NAV_ITEMS.find((n) => n.roles.includes(user.role))?.to || '/order'} className="flex items-center gap-2 font-extrabold text-base tracking-tight mr-3">
        <span className="p-1.5 rounded-lg bg-white/15">
          <Coffee className="w-4 h-4 text-amber-300" />
        </span>
        <span>{user.shop_name || 'Rovix Café'}</span>
      </Link>

      <nav className="flex items-center gap-1">
        {NAV_ITEMS.filter((n) => n.roles.includes(user.role)).map((item) => {
          const active = loc.pathname.startsWith(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-all ${
                active ? 'bg-white/20 text-white shadow-inner ring-1 ring-white/20' : 'text-white/80 hover:text-white hover:bg-white/10'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="flex-1" />

      <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs font-medium">
        <span className="font-bold">{user.full_name}</span>
        <span className="text-white/70">· {ROLE_LABEL[user.role]}</span>
      </div>

      <button
        onClick={handleLogout}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold text-white/85 hover:text-white hover:bg-white/15 transition-colors"
      >
        <LogOut className="w-4 h-4" />
        <span className="hidden sm:inline">Đăng xuất</span>
      </button>
    </header>
  );
}
