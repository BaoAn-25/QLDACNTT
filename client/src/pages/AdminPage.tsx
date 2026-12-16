import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3, Bot, Coffee, CreditCard, Package, Receipt, Settings, Star, Tag, Users, Utensils,
} from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import { ROLE_LABEL } from '../lib/api';
import { TopNav } from '../components/ui/TopNav';
import { AiChatWidget } from '../components/ui/AiChatWidget';
import { OverviewTab } from '../components/admin/OverviewTab';
import { MenuTab } from '../components/admin/MenuTab';
import { InventoryTab } from '../components/admin/InventoryTab';
import { BankTxTab, CustomersTab, OrdersShiftsTab, PromosTab, SettingsTab, TablesTab, UsersTab } from '../components/admin/OperationsTabs';
import type { Role } from '../types';

const TABS: { id: string; label: string; icon: React.ReactNode; roles: Role[] }[] = [
  { id: 'tongquan', label: 'Tổng quan', icon: <BarChart3 className="w-4 h-4" />, roles: ['admin'] },
  { id: 'thucdon', label: 'Thực đơn & Công thức', icon: <Coffee className="w-4 h-4" />, roles: ['admin'] },
  { id: 'kho', label: 'Kho & Nhà cung cấp', icon: <Package className="w-4 h-4" />, roles: ['admin', 'kho'] },
  { id: 'ban', label: 'Bàn & Mã QR', icon: <Utensils className="w-4 h-4" />, roles: ['admin'] },
  { id: 'khuyenmai', label: 'Khuyến mãi & Đánh giá', icon: <Tag className="w-4 h-4" />, roles: ['admin'] },
  { id: 'donhang', label: 'Đơn hàng & Ca', icon: <Receipt className="w-4 h-4" />, roles: ['admin'] },
  { id: 'doisoat', label: 'Đối soát chuyển khoản', icon: <CreditCard className="w-4 h-4" />, roles: ['admin'] },
  { id: 'khach', label: 'Khách hàng', icon: <Star className="w-4 h-4" />, roles: ['admin'] },
  { id: 'nhanvien', label: 'Nhân viên & Tài khoản', icon: <Users className="w-4 h-4" />, roles: ['admin'] },
  { id: 'tro_ly', label: 'Trợ lý AI', icon: <Bot className="w-4 h-4" />, roles: ['admin', 'kho'] },
  { id: 'caidat', label: 'Cài đặt & Nhật ký', icon: <Settings className="w-4 h-4" />, roles: ['admin'] },
];

export function AdminPage() {
  const user = useAuthStore((s) => s.user);
  const loc = useLocation();
  const allowed = TABS.filter((t) => user && t.roles.includes(user.role));
  const initial = loc.hash.replace('#', '');
  const [tab, setTab] = useState(allowed.find((t) => t.id === initial)?.id || allowed[0]?.id || 'tongquan');

  useEffect(() => {
    if (allowed.length && !allowed.find((t) => t.id === tab)) {
      setTab(allowed[0].id);
    }
  }, [user?.role]);

  const selectTab = (id: string) => {
    setTab(id);
    window.history.replaceState(null, '', `#${id}`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-espresso-50">
      <TopNav />
      <div className="flex-1 grid lg:grid-cols-[245px_1fr]">
        {/* Sidebar */}
        <aside className="bg-white border-b lg:border-b-0 lg:border-r border-espresso-200 p-3 flex lg:flex-col gap-1 overflow-x-auto">
          {allowed.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => selectTab(t.id)}
                className={`relative flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                  active ? 'text-white' : 'text-espresso-600 hover:bg-espresso-50 hover:text-espresso-900'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="admin-side-pill"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    className="absolute inset-0 bg-gradient-to-r from-espresso-800 to-espresso-700 rounded-xl shadow-sm -z-0"
                  />
                )}
                <span className="relative z-10">{t.icon}</span>
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Main Content */}
        <main className="p-5 sm:p-6 overflow-x-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
            >
              {tab === 'tongquan' && <OverviewTab />}
              {tab === 'thucdon' && <MenuTab />}
              {tab === 'kho' && <InventoryTab />}
              {tab === 'ban' && <TablesTab />}
              {tab === 'khuyenmai' && <PromosTab />}
              {tab === 'donhang' && <OrdersShiftsTab />}
              {tab === 'doisoat' && <BankTxTab />}
              {tab === 'khach' && <CustomersTab />}
              {tab === 'nhanvien' && <UsersTab />}
              {tab === 'tro_ly' && user && (
                <div className="bg-white rounded-2xl border border-espresso-200 p-5 shadow-sm">
                  <h2 className="text-lg font-extrabold mb-1">🤖 Trợ lý AI Quản trị ({ROLE_LABEL[user.role]})</h2>
                  <p className="text-xs text-espresso-500 mb-4">Truy vấn trực tiếp dữ liệu thật theo quyền hạn của bạn.</p>
                  <AiChatWidget
                    heightClass="h-96"
                    hello={`Xin chào ${user.full_name}! Mình có thể hỗ trợ tra cứu tồn kho, doanh thu, món bán chạy hoặc công thức pha chế.`}
                    suggestions={['Nguyên liệu nào sắp hết?', 'Doanh thu hôm nay?', 'Món nào bán chạy nhất?', 'Gợi ý nhập hàng 5 ngày']}
                  />
                </div>
              )}
              {tab === 'caidat' && <SettingsTab />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
