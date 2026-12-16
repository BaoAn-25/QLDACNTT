import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Coffee, FileText, LogOut, Minus, Plus, Search, ShoppingCart, Star, Tag, Utensils } from 'lucide-react';
import { api, FALLBACK_IMG, money } from '../lib/api';
import { useAuthStore } from '../stores/useAuthStore';
import { toast } from '../stores/useToastStore';
import { Modal } from '../components/ui/Modal';
import { AiChatWidget } from '../components/ui/AiChatWidget';
import type { CafeTable, MenuItem, Promotion } from '../types';

interface CustCartLine {
  item_id: number;
  name: string;
  size: string;
  price: number;
  qty: number;
  note: string;
}

export function OrderPage() {
  const [params, setParams] = useSearchParams();
  const tableParam = (params.get('ban') || params.get('table') || '').replace(/[^0-9A-Za-z]/g, '').slice(0, 4);
  const { user, fetchMe, logout } = useAuthStore();

  const [table, setTable] = useState(tableParam);
  const [tables, setTables] = useState<CafeTable[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [promos, setPromos] = useState<Promotion[]>([]);
  const [shopName, setShopName] = useState('Rovix Café');
  const [cat, setCat] = useState('Tất cả');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CustCartLine[]>([]);

  const [tablePicker, setTablePicker] = useState(!tableParam);
  const [cartOpen, setCartOpen] = useState(false);
  const [pointsOpen, setPointsOpen] = useState(false);
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupRes, setLookupRes] = useState<any>(null);

  const [promoCode, setPromoCode] = useState('');
  const [activePromo, setActivePromo] = useState<Promotion | null>(null);
  const [custPhone, setCustPhone] = useState('');
  const [orderNote, setOrderNote] = useState('');

  const [activeOrder, setActiveOrder] = useState<any>(null);
  const [rating, setRating] = useState(5);
  const [fbComment, setFbComment] = useState('');
  const [fbSent, setFbSent] = useState(false);

  const storageKey = `axiom_order_${table || '0'}`;

  useEffect(() => {
    fetchMe(true).then((u) => {
      if (u?.phone) setCustPhone(u.phone);
    });
    Promise.all([
      api<{ shop_name: string; menu: MenuItem[]; tables: CafeTable[] }>('/api/public/menu', { public: true }),
      api<Promotion[]>('/api/public/promotions', { public: true }),
    ])
      .then(([mRes, pRes]) => {
        setShopName(mRes.shop_name);
        setMenu(mRes.menu);
        setTables(mRes.tables || []);
        setPromos(pRes || []);
      })
      .catch((e) => toast(e.message, true));
  }, []);

  const pollOrder = async () => {
    const code = localStorage.getItem(storageKey);
    if (!code) { setActiveOrder(null); return; }
    try {
      const o = await api(`/api/public/orders/${code}`, { public: true });
      setActiveOrder(o);
    } catch {
      localStorage.removeItem(storageKey);
      setActiveOrder(null);
    }
  };

  useEffect(() => {
    pollOrder();
    const id = setInterval(pollOrder, 5000);
    return () => clearInterval(id);
  }, [table]);

  const cats = ['Tất cả', ...Array.from(new Set(menu.map((m) => m.category)))];
  const filtered = menu.filter(
    (m) => (cat === 'Tất cả' || m.category === cat) && (!search.trim() || m.name.toLowerCase().includes(search.toLowerCase()))
  );

  const addItem = (id: number, size: string, qty = 1) => {
    const m = menu.find((x) => x.id === id);
    if (!m) return;
    const s = m.sizes.find((x) => x.size === size) || m.sizes[0];
    setCart((prev) => {
      const idx = prev.findIndex((l) => l.item_id === id && l.size === s.size && !l.note);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + qty };
        return next;
      }
      return [...prev, { item_id: id, name: m.name, size: s.size, price: s.price, qty, note: '' }];
    });
    toast(`Đã thêm ${m.name} (${s.size})`);
  };

  const subtotal = cart.reduce((s, l) => s + l.qty * l.price, 0);
  let discount = 0;
  if (activePromo && subtotal >= activePromo.min_order) {
    discount = activePromo.type === 'PERCENT' ? Math.round((subtotal * activePromo.value) / 100) : activePromo.value;
    if (activePromo.max_discount > 0) discount = Math.min(discount, activePromo.max_discount);
    discount = Math.min(discount, subtotal);
  }
  const finalTotal = subtotal - discount;

  const checkPromo = async (code: string) => {
    const c = code.trim().toUpperCase();
    setPromoCode(c);
    if (!c) { setActivePromo(null); return; }
    try {
      const p = await api<Promotion>('/api/public/promo/check', { body: { code: c, subtotal }, public: true });
      setActivePromo(p);
      toast(`Áp dụng mã ${p.code}`);
    } catch (e: any) { toast(e.message, true); }
  };

  const submitOrder = async () => {
    if (!table) { setCartOpen(false); setTablePicker(true); return toast('Vui lòng chọn bàn trước', true); }
    try {
      const r = await api<{ code: string }>('/api/public/orders', {
        body: {
          table_no: table,
          note: orderNote,
          promo_code: activePromo ? activePromo.code : null,
          customer: custPhone.trim() ? { phone: custPhone.trim(), consent: true } : null,
          items: cart.map((l) => ({ item_id: l.item_id, size: l.size, qty: l.qty, note: l.note || undefined })),
        },
        public: true,
      });
      localStorage.setItem(storageKey, r.code);
      setCart([]); setActivePromo(null); setPromoCode(''); setOrderNote(''); setCartOpen(false); setFbSent(false);
      toast(`Đã gửi đơn ${r.code}`);
      pollOrder();
    } catch (e: any) { toast(e.message, true); }
  };

  return (
    <div className="min-h-screen bg-espresso-50 pb-24">
      <header className="sticky top-0 z-30 flex items-center gap-2 px-4 py-3 bg-gradient-to-r from-espresso-900 to-espresso-700 text-white shadow-md">
        <Coffee className="w-5 h-5 text-amber-300" />
        <span className="font-extrabold text-base">{shopName}</span>
        <div className="flex-1" />
        {user ? (
          <div className="flex items-center gap-2 text-xs">
            <span className="hidden sm:inline font-semibold">👤 {user.full_name}</span>
            <button onClick={() => logout()} className="p-1.5 rounded-lg hover:bg-white/15" title="Đăng xuất">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <Link to="/login" className="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold">
            Đăng nhập / Đăng ký
          </Link>
        )}
        <button onClick={() => setPointsOpen(true)} className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1">
          <Star className="w-3.5 h-3.5 text-amber-300" /> Điểm
        </button>
        <button onClick={() => setTablePicker(true)} className="px-3 py-1 rounded-full bg-amber-500 text-white text-xs font-extrabold">
          {table ? `Bàn ${table}` : 'Chọn bàn'}
        </button>
      </header>

      <div className="max-w-3xl mx-auto p-4 space-y-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl p-5 text-white shadow-md bg-gradient-to-br from-espresso-900 via-espresso-800 to-caramel-600"
        >
          <h1 className="text-xl font-extrabold">Chào mừng bạn đến với {shopName}!</h1>
          <p className="text-xs text-white/85 mt-1">Xem thực đơn, gọi món trực tiếp tại bàn và theo dõi tiến độ pha chế theo thời gian thực.</p>
        </motion.div>

        {/* Active Order Tracker */}
        {activeOrder && (
          <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-2xl border-2 border-caramel-500 p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <b className="text-base text-espresso-900">Đơn {activeOrder.code}</b>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                activeOrder.status === 'DA_HUY' ? 'bg-red-100 text-red-700' : activeOrder.prep_status === 'XONG' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'
              }`}>
                {activeOrder.status === 'DA_HUY' ? 'Đã hủy' : activeOrder.prep_status === 'XONG' ? 'Món đã xong!' : 'Đang xử lý'}
              </span>
            </div>
            {activeOrder.status !== 'DA_HUY' && (
              <div className="grid grid-cols-4 gap-1.5 text-center text-[11px] font-bold">
                {[
                  { label: '1. Đã gửi', on: true },
                  { label: '2. Thanh toán', on: activeOrder.status === 'DA_THANH_TOAN' },
                  { label: '3. Pha chế', on: ['DANG_LAM', 'XONG'].includes(activeOrder.prep_status) },
                  { label: '4. Hoàn tất', on: activeOrder.prep_status === 'XONG' },
                ].map((st) => (
                  <div key={st.label} className={`py-1.5 rounded-lg ${st.on ? 'bg-emerald-100 text-emerald-800' : 'bg-espresso-100 text-espresso-400'}`}>
                    {st.label}
                  </div>
                ))}
              </div>
            )}
            <div className="text-xs text-espresso-600">
              {activeOrder.items.map((i: any) => `${i.qty}× ${i.name} ${i.size}`).join(', ')} · <b>{money(activeOrder.total - (activeOrder.discount || 0))}</b>
            </div>
            {activeOrder.qr && (
              <details open className="bg-espresso-50 p-3 rounded-xl">
                <summary className="cursor-pointer font-bold text-xs text-espresso-900">📱 Quét mã thanh toán ({money(activeOrder.amount_due)})</summary>
                <div className="flex flex-col items-center mt-2">
                  <img src={activeOrder.qr.url} alt="VietQR" className="w-48 rounded-xl border border-espresso-200" />
                  <p className="text-[11px] text-espresso-500 mt-1.5">Nội dung CK: <b>{activeOrder.code}</b> (hoặc thanh toán tiền mặt tại quầy)</p>
                </div>
              </details>
            )}
            {activeOrder.prep_status === 'XONG' && !fbSent && (
              <div className="pt-2 border-t border-dashed border-espresso-200 space-y-2">
                <div className="text-xs font-bold">Đánh giá trải nghiệm của bạn:</div>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button key={s} onClick={() => setRating(s)} className={`text-2xl ${s <= rating ? 'text-amber-400' : 'text-espresso-200'}`}>★</button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input value={fbComment} onChange={(e) => setFbComment(e.target.value)} placeholder="Nhận xét về đồ uống..." className="flex-1 px-3 py-1.5 rounded-xl border border-espresso-200 text-xs" />
                  <button
                    onClick={async () => {
                      await api('/api/public/feedback', { body: { order_code: activeOrder.code, table_no: table, rating, comment: fbComment }, public: true });
                      setFbSent(true); toast('Cảm ơn bạn đã đánh giá!');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                  >Gửi</button>
                </div>
              </div>
            )}
            {(activeOrder.status === 'DA_HUY' || activeOrder.prep_status === 'XONG') && (
              <button onClick={() => { localStorage.removeItem(storageKey); setActiveOrder(null); }} className="px-3 py-1.5 rounded-lg border border-espresso-200 text-xs font-bold">
                Gọi đơn mới
              </button>
            )}
          </motion.div>
        )}

        {/* AI Chatbot */}
        <div className="bg-white rounded-2xl border border-espresso-200 p-4 shadow-sm">
          <div className="font-bold text-sm text-espresso-900 mb-2">🤖 Trợ lý AI Gợi ý Món</div>
          <AiChatWidget
            heightClass="h-56"
            hello="Xin chào! Mình có thể gợi ý đồ uống theo khẩu vị, xem thành phần hoặc thêm nhanh vào giỏ hàng."
            suggestions={['Gợi ý món không cà phê', 'Món nào ngon nhất?', 'Cho mình 2 bạc xỉu size L']}
            onAddDraft={(items) => items.forEach((i) => addItem(i.item_id, i.size, i.qty))}
          />
        </div>

        {/* Search + Categories */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-espresso-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm đồ uống hoặc bánh..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-espresso-200 text-sm focus:outline-none focus:ring-2 focus:ring-caramel-500/30"
            />
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {cats.map((c) => (
              <button
                key={c}
                onClick={() => setCat(c)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                  cat === c ? 'bg-espresso-800 text-white' : 'bg-white border border-espresso-200 text-espresso-700'
                }`}
              >{c}</button>
            ))}
          </div>
        </div>

        {/* Menu List */}
        <div className="space-y-2.5">
          {filtered.map((m) => (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-2xl border border-espresso-200 p-3 flex gap-3.5 items-center shadow-sm"
            >
              <img
                src={m.image_url || FALLBACK_IMG}
                alt={m.name}
                onError={(e) => { (e.currentTarget as HTMLImageElement).src = FALLBACK_IMG; }}
                className="w-20 h-20 rounded-xl object-cover shrink-0 bg-espresso-100"
              />
              <div className="flex-1 min-w-0">
                <div className="font-bold text-sm text-espresso-900">{m.name}</div>
                <div className="text-xs text-espresso-500 line-clamp-2 mt-0.5">{m.description}</div>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {m.sizes.map((s) => (
                    <motion.button
                      whileTap={{ scale: 0.94 }}
                      key={s.size}
                      onClick={() => addItem(m.id, s.size, 1)}
                      className="px-2.5 py-1 rounded-lg bg-espresso-800 hover:bg-espresso-900 text-white text-xs font-bold"
                    >
                      + {s.size} · {money(s.price)}
                    </motion.button>
                  ))}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Floating Cart Button */}
      <AnimatePresence>
        {cart.length > 0 && (
          <motion.button
            initial={{ opacity: 0, y: 24, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.9 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => setCartOpen(true)}
            className="fixed right-5 bottom-5 z-40 flex items-center gap-2 px-5 py-3.5 rounded-full bg-gradient-to-r from-espresso-800 to-caramel-600 text-white font-extrabold text-sm shadow-2xl"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Giỏ hàng ({cart.reduce((a, l) => a + l.qty, 0)}) · {money(finalTotal)}</span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Table Picker Modal */}
      <Modal open={tablePicker} onClose={() => setTablePicker(false)} title="Chọn bàn bạn đang ngồi">
        <div className="grid grid-cols-3 gap-2.5">
          {tables.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setTable(t.table_no);
                setParams({ ban: t.table_no });
                setTablePicker(false);
              }}
              className={`p-3 rounded-xl border-2 text-center hover:border-caramel-500 transition-colors ${
                table === t.table_no ? 'border-espresso-800 bg-espresso-50' : 'border-espresso-200'
              }`}
            >
              <Utensils className="w-4 h-4 mx-auto mb-1 text-espresso-700" />
              <div className="font-bold text-sm">{t.name}</div>
              <div className="text-[11px] text-espresso-500">{t.area}</div>
            </button>
          ))}
        </div>
      </Modal>

      {/* Cart Modal */}
      <Modal open={cartOpen} onClose={() => setCartOpen(false)} title={`Giỏ hàng – Bàn ${table || '?'}`}>
        <div className="space-y-3">
          <div className="divide-y divide-dashed divide-espresso-200">
            {cart.map((l, i) => (
              <div key={i} className="py-2 flex items-center gap-2">
                <div className="flex-1">
                  <div className="font-bold text-sm">{l.name} <span className="text-xs px-1.5 py-0.5 rounded bg-espresso-100">{l.size}</span></div>
                  <div className="text-xs text-espresso-500">{money(l.price)} {l.note && `· ${l.note}`}</div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      const n = prompt(`Ghi chú cho ${l.name}:`, l.note);
                      if (n !== null) setCart((c) => c.map((x, idx) => (idx === i ? { ...x, note: n.trim() } : x)));
                    }}
                    className="p-1 rounded-lg border border-espresso-200"
                  ><FileText className="w-3.5 h-3.5" /></button>
                  <button onClick={() => setCart((c) => c.map((x, idx) => (idx === i ? { ...x, qty: x.qty - 1 } : x)).filter((x) => x.qty > 0))} className="p-1 rounded-lg border border-espresso-200"><Minus className="w-3.5 h-3.5" /></button>
                  <b className="w-5 text-center text-xs">{l.qty}</b>
                  <button onClick={() => setCart((c) => c.map((x, idx) => (idx === i ? { ...x, qty: x.qty + 1 } : x)))} className="p-1 rounded-lg border border-espresso-200"><Plus className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-espresso-600">Mã khuyến mãi</label>
            <div className="flex gap-2">
              <input value={promoCode} onChange={(e) => setPromoCode(e.target.value.toUpperCase())} placeholder="Nhập mã giảm giá" className="flex-1 px-3 py-1.5 rounded-xl border border-espresso-200 text-xs uppercase" />
              <button onClick={() => checkPromo(promoCode)} className="px-3 py-1.5 rounded-xl border border-espresso-200 text-xs font-bold">Áp dụng</button>
            </div>
            {promos.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {promos.map((p) => (
                  <button key={p.id} onClick={() => checkPromo(p.code)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
                    <Tag className="w-3 h-3" /> {p.code}
                  </button>
                ))}
              </div>
            )}
          </div>

          <input value={custPhone} onChange={(e) => setCustPhone(e.target.value)} placeholder="SĐT tích điểm (không bắt buộc)" maxLength={10} className="w-full px-3 py-2 rounded-xl border border-espresso-200 text-xs" />
          <input value={orderNote} onChange={(e) => setOrderNote(e.target.value)} placeholder="Ghi chú chung cho quầy (ít đá, ít ngọt...)" className="w-full px-3 py-2 rounded-xl border border-espresso-200 text-xs" />

          <div className="flex justify-between items-center text-lg font-extrabold pt-2 border-t border-espresso-200">
            <span>Tổng thanh toán</span>
            <span>{money(finalTotal)} {discount > 0 && <span className="text-xs text-emerald-600 font-bold">(-{money(discount)})</span>}</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setCartOpen(false)} className="py-2.5 rounded-xl border border-espresso-200 font-bold text-sm">Chọn thêm</button>
            <button onClick={submitOrder} className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm">Gửi đơn ngay</button>
          </div>
        </div>
      </Modal>

      {/* Points Lookup Modal */}
      <Modal open={pointsOpen} onClose={() => setPointsOpen(false)} title="Tra cứu Điểm thành viên" maxWidth="max-w-md">
        <div className="space-y-3">
          <div className="flex gap-2">
            <input value={lookupPhone} onChange={(e) => setLookupPhone(e.target.value)} placeholder="Nhập SĐT 10 số" maxLength={10} className="flex-1 px-3 py-2 rounded-xl border border-espresso-200 text-sm" />
            <button
              onClick={async () => {
                try {
                  setLookupRes(await api(`/api/public/customer/${encodeURIComponent(lookupPhone.trim())}`, { public: true }));
                } catch (e: any) { toast(e.message, true); }
              }}
              className="px-4 py-2 rounded-xl bg-espresso-800 text-white text-sm font-bold"
            >Tra cứu</button>
          </div>
          {lookupRes && (
            <div className="p-3 rounded-xl bg-espresso-50 border border-espresso-200 space-y-1.5 text-sm">
              <div className="flex justify-between"><b>{lookupRes.name || 'Khách hàng'}</b><span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">⭐ {lookupRes.points} điểm</span></div>
              {lookupRes.orders?.map((o: any) => (
                <div key={o.code} className="text-xs text-espresso-600">{o.code} · {money(o.total - o.discount)} · {o.created_at.slice(0, 16)}</div>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
