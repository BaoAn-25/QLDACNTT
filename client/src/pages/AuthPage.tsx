import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Bot, Coffee, Eye, EyeOff, PackageCheck } from 'lucide-react';
import { api, homeOf } from '../lib/api';
import { useAuthStore } from '../stores/useAuthStore';
import { toast } from '../stores/useToastStore';
import type { User } from '../types';

export function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [showPw, setShowPw] = useState(false);
  const [showRp, setShowRp] = useState(false);
  const [showRp2, setShowRp2] = useState(false);
  const [busy, setBusy] = useState(false);

  const [lu, setLu] = useState('');
  const [lp, setLp] = useState('');

  const [rn, setRn] = useState('');
  const [rph, setRph] = useState('');
  const [ru, setRu] = useState('');
  const [rp, setRp] = useState('');
  const [rp2, setRp2] = useState('');

  const setUser = useAuthStore((s) => s.setUser);
  const nav = useNavigate();

  const submitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const me = await api<User>('/api/login', { body: { username: lu, password: lp }, public: true });
      setUser(me);
      toast(`Xin chào, ${me.full_name}!`);
      nav(homeOf(me.role));
    } catch (err: any) {
      toast(err.message, true);
    } finally {
      setBusy(false);
    }
  };

  const submitRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rp !== rp2) return toast('Mật khẩu xác nhận không khớp', true);
    setBusy(true);
    try {
      const me = await api<User>('/api/register', {
        body: { full_name: rn, phone: rph, username: ru, password: rp },
        public: true,
      });
      setUser(me);
      toast('Đăng ký tài khoản thành công!');
      nav(homeOf(me.role));
    } catch (err: any) {
      toast(err.message, true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-[1.08fr_1fr]">
      {/* Left Hero */}
      <div
        className="hidden lg:flex flex-col justify-between p-12 text-white relative overflow-hidden"
        style={{
          backgroundImage: `linear-gradient(155deg, rgba(34,16,8,0.92), rgba(92,50,24,0.86)), url('/images/menu/latte.jpg')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold bg-white/15 border border-white/20 backdrop-blur-md">
            <Coffee className="w-4 h-4 text-amber-300" /> HỆ THỐNG QUẢN LÝ QUÁN CÀ PHÊ
          </span>
          <h1 className="text-4xl xl:text-5xl font-extrabold tracking-tight mt-5 mb-4 leading-tight">
            Rovix Café POS &amp; AI
          </h1>
          <p className="text-base text-white/85 max-w-md leading-relaxed">
            Giải pháp bán hàng tại quầy, gọi món QR tại bàn, quản lý kho nguyên liệu FEFO theo công thức định lượng và trợ lý AI thông minh.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.12 }}
          className="grid grid-cols-2 gap-4 max-w-lg"
        >
          <div className="p-4 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-md">
            <PackageCheck className="w-5 h-5 text-amber-300 mb-2" />
            <div className="font-bold text-sm mb-1">Kho FEFO tự động</div>
            <p className="text-xs text-white/80">Tự động trừ lô sắp hết hạn theo từng công thức pha chế.</p>
          </div>
          <div className="p-4 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-md">
            <Bot className="w-5 h-5 text-amber-300 mb-2" />
            <div className="font-bold text-sm mb-1">Trợ lý Chatbot AI</div>
            <p className="text-xs text-white/80">Gợi ý món cho khách &amp; thống kê số liệu thực tế theo quyền.</p>
          </div>
        </motion.div>
      </div>

      {/* Right Auth Form */}
      <div className="flex items-center justify-center p-6 sm:p-10 bg-espresso-50">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="w-full max-w-md bg-white rounded-3xl border border-espresso-200 shadow-xl p-7 sm:p-8"
        >
          {/* Sliding Tabs */}
          <div className="grid grid-cols-2 p-1 bg-espresso-50 border border-espresso-200 rounded-xl mb-6 relative">
            {(['login', 'register'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setMode(t)}
                className={`relative z-10 py-2.5 text-sm font-bold rounded-lg transition-colors ${
                  mode === t ? 'text-espresso-900' : 'text-espresso-500 hover:text-espresso-800'
                }`}
              >
                {mode === t && (
                  <motion.div
                    layoutId="auth-tab-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 bg-white rounded-lg shadow-sm border border-espresso-200/70 -z-10"
                  />
                )}
                {t === 'login' ? 'Đăng nhập' : 'Đăng ký'}
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            {mode === 'login' ? (
              <motion.form
                key="login"
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 12 }}
                transition={{ duration: 0.2 }}
                onSubmit={submitLogin}
                className="space-y-4"
              >
                <div>
                  <h2 className="text-xl font-extrabold text-espresso-900">Chào mừng trở lại</h2>
                  <p className="text-xs text-espresso-500 mt-0.5">Đăng nhập dành cho Quản lý (Admin), Nhân viên &amp; Khách hàng</p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-espresso-600 mb-1">Tên đăng nhập</label>
                  <input
                    value={lu}
                    onChange={(e) => setLu(e.target.value)}
                    placeholder="Nhập tên đăng nhập..."
                    autoComplete="username"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-espresso-200 text-sm focus:outline-none focus:ring-2 focus:ring-caramel-500/30 focus:border-caramel-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-espresso-600 mb-1">Mật khẩu</label>
                  <div className="relative">
                    <input
                      type={showPw ? 'text' : 'password'}
                      value={lp}
                      onChange={(e) => setLp(e.target.value)}
                      placeholder="Nhập mật khẩu..."
                      autoComplete="current-password"
                      required
                      className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-espresso-200 text-sm focus:outline-none focus:ring-2 focus:ring-caramel-500/30 focus:border-caramel-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw(!showPw)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-espresso-400 hover:text-espresso-700"
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <motion.button
                  whileTap={{ scale: 0.98 }}
                  disabled={busy}
                  type="submit"
                  className="w-full py-3 rounded-xl bg-espresso-800 hover:bg-espresso-900 text-white font-bold text-sm shadow-md transition-colors disabled:opacity-50"
                >
                  {busy ? 'Đang đăng nhập...' : 'Đăng nhập'}
                </motion.button>
              </motion.form>
            ) : (
              <motion.form
                key="register"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.2 }}
                onSubmit={submitRegister}
                className="space-y-3.5"
              >
                <div>
                  <h2 className="text-xl font-extrabold text-espresso-900">Tạo tài khoản Khách hàng</h2>
                  <p className="text-xs text-espresso-500 mt-0.5">Đăng ký để gọi món nhanh, tích điểm &amp; theo dõi đơn hàng</p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-espresso-600 mb-1">Họ và tên</label>
                  <input
                    value={rn}
                    onChange={(e) => setRn(e.target.value)}
                    placeholder="VD: Nguyễn Văn A"
                    required
                    className="w-full px-3.5 py-2 rounded-xl border border-espresso-200 text-sm focus:outline-none focus:ring-2 focus:ring-caramel-500/30 focus:border-caramel-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-espresso-600 mb-1">Số điện thoại</label>
                    <input
                      value={rph}
                      onChange={(e) => setRph(e.target.value)}
                      placeholder="0901234567"
                      maxLength={10}
                      className="w-full px-3.5 py-2 rounded-xl border border-espresso-200 text-sm focus:outline-none focus:ring-2 focus:ring-caramel-500/30 focus:border-caramel-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-espresso-600 mb-1">Tên đăng nhập</label>
                    <input
                      value={ru}
                      onChange={(e) => setRu(e.target.value)}
                      placeholder="khach01"
                      required
                      className="w-full px-3.5 py-2 rounded-xl border border-espresso-200 text-sm focus:outline-none focus:ring-2 focus:ring-caramel-500/30 focus:border-caramel-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-espresso-600 mb-1">Mật khẩu</label>
                    <div className="relative">
                      <input
                        type={showRp ? 'text' : 'password'}
                        value={rp}
                        onChange={(e) => setRp(e.target.value)}
                        placeholder=">= 6 ký tự"
                        required
                        className="w-full px-3.5 py-2 pr-9 rounded-xl border border-espresso-200 text-sm focus:outline-none focus:ring-2 focus:ring-caramel-500/30 focus:border-caramel-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRp(!showRp)}
                        title="Hiện/ẩn mật khẩu"
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-espresso-400 hover:text-espresso-700"
                      >
                        {showRp ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-espresso-600 mb-1">Xác nhận</label>
                    <div className="relative">
                      <input
                        type={showRp2 ? 'text' : 'password'}
                        value={rp2}
                        onChange={(e) => setRp2(e.target.value)}
                        placeholder="Nhập lại"
                        required
                        className="w-full px-3.5 py-2 pr-9 rounded-xl border border-espresso-200 text-sm focus:outline-none focus:ring-2 focus:ring-caramel-500/30 focus:border-caramel-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRp2(!showRp2)}
                        title="Hiện/ẩn mật khẩu"
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-espresso-400 hover:text-espresso-700"
                      >
                        {showRp2 ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <motion.button
                  whileTap={{ scale: 0.98 }}
                  disabled={busy}
                  type="submit"
                  className="w-full py-3 rounded-xl bg-caramel-500 hover:bg-caramel-600 text-white font-bold text-sm shadow-md transition-colors disabled:opacity-50"
                >
                  {busy ? 'Đang tạo tài khoản...' : 'Đăng ký ngay'}
                </motion.button>
              </motion.form>
            )}
          </AnimatePresence>

          <div className="mt-6 pt-4 border-t border-dashed border-espresso-200 flex items-center justify-between gap-2">
            <span className="text-xs text-espresso-500">Gọi món tại bàn không cần tài khoản:</span>
            <Link
              to="/order"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-espresso-100 hover:bg-espresso-200 text-espresso-800 transition-colors"
            >
              Chọn bàn <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
