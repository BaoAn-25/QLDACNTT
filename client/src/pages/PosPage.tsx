import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Banknote, CheckCircle2, Clock, FileText, Minus, Plus, Printer, QrCode, Search, ShoppingBag, Trash2, UserCheck, Utensils,
} from 'lucide-react';
import { api, FALLBACK_IMG, money } from '../lib/api';
import { useAuthStore } from '../stores/useAuthStore';
import { toast } from '../stores/useToastStore';
import { TopNav } from '../components/ui/TopNav';
import { Modal } from '../components/ui/Modal';
import type { CafeTable, MenuItem, Order, Promotion, Shift } from '../types';

interface CartLine {
  item_id: number;
  name: string;
  size: string;
  price: number;
  qty: number;
  note: string;
}

export function PosPage() {
  const user = useAuthStore((s) => s.user);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [cat, setCat] = useState('Tất cả');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [tableNo, setTableNo] = useState('');
  const [promoInput, setPromoInput] = useState('');
  const [activePromo, setActivePromo] = useState<Promotion | null>(null);
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);

  const [shift, setShift] = useState<Shift | null>(null);
  const [pending, setPending] = useState<Order[]>([]);

  // Modals
  const [tableModal, setTableModal] = useState(false);
  const [tables, setTables] = useState<CafeTable[]>([]);
  const [pendingModal, setPendingModal] = useState(false);
  const [shiftModal, setShiftModal] = useState(false);
  const [openingCash, setOpeningCash] = useState('500000');
  const [countedCash, setCountedCash] = useState('0');
  const [shiftNote, setShiftNote] = useState('');

  const [cashModal, setCashModal] = useState(false);
  const [givenCash, setGivenCash] = useState(0);
  const [billOrder, setBillOrder] = useState<Order | null>(null);
  const [qrState, setQrState] = useState<{ order: Order; qr: any } | null>(null);

  const loadShift = async () => {
    try { setShift(await api<Shift | null>('/api/shift')); } catch {}
  };
  const loadPending = async () => {
    try { setPending(await api<Order[]>('/api/orders?status=CHO_THANH_TOAN&limit=50')); } catch {}
  };

  useEffect(() => {
    api<MenuItem[]>('/api/menu').then(setMenu).catch((e) => toast(e.message, true));
    loadShift();
    loadPending();
    const es = new EventSource('/api/events');
    es.addEventListener('order', (e) => {
      const d = JSON.parse(e.data) as Order;
      loadPending();
      setQrState((prev) => {
        if (!prev || prev.order.id !== d.id) return prev;
        if (d.status === 'DA_THANH_TOAN') {
          toast(`✔ Đã nhận đủ tiền đơn ${d.code}`);
          loadShift();
          setTimeout(() => setQrState(null), 1600);
        }
        return { ...prev, order: d };
      });
      if (d.source === 'QR_BAN' && d.status === 'CHO_THANH_TOAN' && !d.paid_qr) {
        toast(`🔔 Bàn ${d.table_no} vừa gọi món (${d.code})`);
      }
    });
    return () => es.close();
  }, []);

  const cats = ['Tất cả', ...Array.from(new Set(menu.map((m) => m.category)))];
  const filtered = menu.filter(
    (m) => (cat === 'Tất cả' || m.category === cat) && (!search.trim() || m.name.toLowerCase().includes(search.toLowerCase()))
  );

  const addLine = (m: MenuItem, size: string, price: number) => {
    setCart((prev) => {
      const idx = prev.findIndex((l) => l.item_id === m.id && l.size === size && !l.note);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [...prev, { item_id: m.id, name: m.name, size, price, qty: 1, note: '' }];
    });
  };

  const subtotal = cart.reduce((s, l) => s + l.qty * l.price, 0);
  let discount = 0;
  if (activePromo && subtotal >= activePromo.min_order) {
    discount = activePromo.type === 'PERCENT' ? Math.round((subtotal * activePromo.value) / 100) : activePromo.value;
    if (activePromo.max_discount > 0) discount = Math.min(discount, activePromo.max_discount);
    discount = Math.min(discount, subtotal);
  }
  const finalTotal = subtotal - discount;

  const applyPromo = async () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) { setActivePromo(null); return; }
    try {
      const p = await api<Promotion>('/api/public/promo/check', { body: { code, subtotal }, public: true });
      setActivePromo(p);
      toast(`Đã áp dụng mã ${p.code}`);
    } catch (e: any) { toast(e.message, true); }
  };

  const resetCart = () => {
    setCart([]); setTableNo(''); setPromoInput(''); setActivePromo(null); setPhone(''); setConsent(false);
  };

  const createOrder = async () => {
    return api<Order>('/api/orders', {
      body: {
        items: cart.map((l) => ({ item_id: l.item_id, size: l.size, qty: l.qty, note: l.note || undefined })),
        table_no: tableNo.trim() || null,
        promo_code: activePromo ? activePromo.code : null,
        customer: phone.trim() ? { phone: phone.trim(), consent } : null,
      },
    });
  };

  const confirmCash = async () => {
    if (givenCash < finalTotal) return toast('Khách đưa chưa đủ tiền', true);
    try {
      const o = await createOrder();
      const paid = await api<Order>(`/api/orders/${o.id}/pay-cash`, { body: {} });
      setCashModal(false);
      resetCart();
      toast(`Đã thanh toán đơn ${o.code}`);
      loadShift();
      setBillOrder(paid);
    } catch (e: any) { toast(e.message, true); }
  };

  const startQr = async () => {
    try {
      const o = await createOrder();
      resetCart();
      const data = await api<{ order: Order; qr: any }>(`/api/orders/${o.id}/qr`);
      setQrState(data);
    } catch (e: any) { toast(e.message, true); }
  };

  const openQrForOrder = async (id: number) => {
    try {
      const data = await api<{ order: Order; qr: any }>(`/api/orders/${id}/qr`);
      setPendingModal(false);
      setQrState(data);
    } catch (e: any) { toast(e.message, true); }
  };

  return (
    <div className="min-h-screen flex flex-col bg-espresso-50">
      <TopNav />
      <div className="flex-1 grid lg:grid-cols-[1fr_410px] gap-4 p-4 max-w-[1600px] w-full mx-auto lg:h-[calc(100vh-56px)]">
        {/* Left Menu */}
        <div className="flex flex-col min-h-0">
          <div className="flex flex-wrap items-center gap-2.5 mb-3">
            <div className="flex items-center gap-2 text-xs font-semibold bg-white px-3 py-1.5 rounded-xl border border-espresso-200">
              <Clock className="w-3.5 h-3.5 text-caramel-500" />
              {shift ? (
                <span>
                  <span className="text-emerald-700 font-bold">Ca #{shift.id}</span> · Tiền mặt: <b>{money(shift.expected_cash_now)}</b> · CK: <b>{money(shift.sales_qr)}</b>
                </span>
              ) : (
                <span className="text-amber-700">Chưa mở ca làm việc</span>
              )}
            </div>
            <button
              onClick={() => {
                if (shift) setCountedCash(String(shift.expected_cash_now || 0));
                setShiftModal(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-white border border-espresso-200 text-xs font-bold text-espresso-800 hover:bg-espresso-100"
            >
              {shift ? 'Chốt ca' : 'Mở ca'}
            </button>
            <button
              onClick={() => { loadPending(); setPendingModal(true); }}
              className="px-3 py-1.5 rounded-xl bg-white border border-espresso-200 text-xs font-bold text-espresso-800 hover:bg-espresso-100 flex items-center gap-1.5"
            >
              <span>Đơn chờ TT</span>
              <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px]">{pending.length}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 mb-4">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-espresso-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên món..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-espresso-200 text-sm focus:outline-none focus:ring-2 focus:ring-caramel-500/30"
              />
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {cats.map((c) => (
                <button
                  key={c}
                  onClick={() => setCat(c)}
                  className={`relative px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    cat === c ? 'text-white' : 'bg-white border border-espresso-200 text-espresso-700 hover:bg-espresso-100'
                  }`}
                >
                  {cat === c && (
                    <motion.span
                      layoutId="pos-cat-pill"
                      className="absolute inset-0 bg-espresso-800 rounded-full -z-0"
                      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                    />
                  )}
                  <span className="relative z-10">{c}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto pr-1 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5 content-start">
            {filtered.map((m, idx) => (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: Math.min(idx * 0.02, 0.25) }}
                className="bg-white rounded-2xl border border-espresso-200 overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col"
              >
                <div className="relative aspect-[4/3] bg-espresso-100 overflow-hidden">
                  <img
                    src={m.image_url || FALLBACK_IMG}
                    alt={m.name}
                    onError={(e) => { (e.currentTarget as HTMLImageElement).src = FALLBACK_IMG; }}
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-espresso-900/75 text-white backdrop-blur-sm">
                    {m.category}
                  </span>
                </div>
                <div className="p-3 flex-1 flex flex-col">
                  <div className="font-bold text-sm text-espresso-900 leading-snug">{m.name}</div>
                  <div className="text-[11px] text-espresso-500 mt-0.5 mb-2.5 flex-1 line-clamp-2">{m.description}</div>
                  <div className="flex gap-1.5">
                    {m.sizes.map((s) => (
                      <motion.button
                        whileTap={{ scale: 0.94 }}
                        key={s.size}
                        onClick={() => addLine(m, s.size, s.price)}
                        className="flex-1 py-1.5 px-2 rounded-lg bg-espresso-800 hover:bg-espresso-900 text-white text-xs font-bold transition-colors"
                      >
                        {s.size} · {money(s.price)}
                      </motion.button>
                    ))}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Right Cart */}
        <div className="bg-white rounded-2xl border border-espresso-200 shadow-lg p-4 flex flex-col min-h-0">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-extrabold text-espresso-900 flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-caramel-500" /> Đơn hàng mới
            </h2>
            <button
              onClick={async () => {
                setTables(await api<CafeTable[]>('/api/tables'));
                setTableModal(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-espresso-50 border border-espresso-200 text-xs font-bold text-espresso-800 hover:bg-espresso-100"
            >
              <Utensils className="w-3.5 h-3.5" /> Chọn bàn
            </button>
          </div>

          <div className="grid grid-cols-[1fr_115px_auto] gap-1.5 mb-2">
            <input
              value={tableNo}
              onChange={(e) => setTableNo(e.target.value)}
              placeholder="Số bàn (trống = mang về)"
              maxLength={4}
              className="px-3 py-1.5 rounded-xl border border-espresso-200 text-xs"
            />
            <input
              value={promoInput}
              onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
              placeholder="Mã giảm giá"
              className="px-2.5 py-1.5 rounded-xl border border-espresso-200 text-xs uppercase"
            />
            <button onClick={applyPromo} className="px-2.5 py-1.5 rounded-xl border border-espresso-200 text-xs font-bold hover:bg-espresso-50">
              Áp
            </button>
          </div>
          {activePromo && (
            <div className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg mb-2">
              ✔ {activePromo.name} (-{money(discount)})
            </div>
          )}

          <div className="flex-1 overflow-y-auto divide-y divide-dashed divide-espresso-200 my-1">
            <AnimatePresence>
              {cart.map((l, i) => (
                <motion.div
                  key={`${l.item_id}-${l.size}-${i}`}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  className="py-2.5 flex items-center gap-2"
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-sm text-espresso-900 truncate">
                      {l.name} <span className="text-[11px] px-1.5 py-0.5 rounded bg-espresso-100 text-espresso-700">{l.size}</span>
                    </div>
                    <div className="text-xs text-espresso-500">
                      {money(l.price)} {l.note && <span className="italic text-amber-700">· {l.note}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        const n = prompt(`Ghi chú cho ${l.name}:`, l.note);
                        if (n !== null) setCart((c) => c.map((x, idx) => (idx === i ? { ...x, note: n.trim() } : x)));
                      }}
                      className="p-1 rounded-lg border border-espresso-200 hover:bg-espresso-50 text-espresso-600"
                      title="Ghi chú"
                    >
                      <FileText className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() =>
                        setCart((c) => c.map((x, idx) => (idx === i ? { ...x, qty: x.qty - 1 } : x)).filter((x) => x.qty > 0))
                      }
                      className="p-1 rounded-lg border border-espresso-200 hover:bg-espresso-50"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-5 text-center font-bold text-xs">{l.qty}</span>
                    <button
                      onClick={() => setCart((c) => c.map((x, idx) => (idx === i ? { ...x, qty: x.qty + 1 } : x)))}
                      className="p-1 rounded-lg border border-espresso-200 hover:bg-espresso-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            {cart.length === 0 && (
              <div className="text-center py-12 text-xs text-espresso-400">Chọn món bên trái để thêm vào đơn</div>
            )}
          </div>

          <details className="my-2 text-xs">
            <summary className="cursor-pointer font-bold text-espresso-700 flex items-center gap-1">
              <UserCheck className="w-3.5 h-3.5" /> Tích điểm khách hàng
            </summary>
            <div className="mt-2 space-y-1.5">
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="SĐT khách (10 số)"
                maxLength={10}
                className="w-full px-3 py-1.5 rounded-lg border border-espresso-200"
              />
              <label className="flex items-center gap-1.5 text-espresso-600">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                Khách đồng ý lưu SĐT để tích điểm
              </label>
            </div>
          </details>

          <div className="border-t border-espresso-200 pt-2.5 mt-1">
            {discount > 0 && (
              <div className="flex justify-between text-xs font-semibold text-emerald-700 mb-1">
                <span>Giảm giá</span>
                <span>-{money(discount)}</span>
              </div>
            )}
            <div className="flex justify-between items-center text-lg font-extrabold text-espresso-900 mb-3">
              <span>Tổng thu</span>
              <span>{money(finalTotal)}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <motion.button
                whileTap={{ scale: 0.97 }}
                disabled={!cart.length}
                onClick={() => { setGivenCash(finalTotal); setCashModal(true); }}
                className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-1.5 disabled:opacity-45"
              >
                <Banknote className="w-4 h-4" /> Tiền mặt
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.97 }}
                disabled={!cart.length}
                onClick={startQr}
                className="py-2.5 rounded-xl bg-caramel-500 hover:bg-caramel-600 text-white font-bold text-sm flex items-center justify-center gap-1.5 disabled:opacity-45"
              >
                <QrCode className="w-4 h-4" /> VietQR
              </motion.button>
            </div>
            {cart.length > 0 && (
              <button onClick={resetCart} className="w-full mt-2 py-1.5 rounded-lg text-xs font-semibold text-espresso-500 hover:bg-espresso-100 flex items-center justify-center gap-1">
                <Trash2 className="w-3.5 h-3.5" /> Xóa giỏ hàng
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table Modal */}
      <Modal open={tableModal} onClose={() => setTableModal(false)} title="Chọn bàn phục vụ">
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
          <button
            onClick={() => { setTableNo(''); setTableModal(false); }}
            className={`p-3 rounded-xl border-2 text-center ${!tableNo ? 'border-espresso-800 bg-espresso-50' : 'border-espresso-200'}`}
          >
            <div className="font-bold text-sm">Mang về</div>
            <div className="text-[11px] text-espresso-500">Take-away</div>
          </button>
          {tables.map((t) => (
            <button
              key={t.id}
              onClick={() => { setTableNo(t.table_no); setTableModal(false); }}
              className={`p-3 rounded-xl border-2 text-center ${
                tableNo === t.table_no ? 'border-espresso-800 bg-espresso-50' : t.occupied ? 'border-amber-400 bg-amber-50' : 'border-espresso-200'
              }`}
            >
              <div className="font-bold text-sm">{t.name}</div>
              <div className="text-[11px] text-espresso-500">{t.area}</div>
              <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${t.occupied ? 'bg-amber-200 text-amber-900' : 'bg-emerald-100 text-emerald-800'}`}>
                {t.occupied ? 'Có khách' : 'Trống'}
              </span>
            </button>
          ))}
        </div>
      </Modal>

      {/* Cash Modal */}
      <Modal open={cashModal} onClose={() => setCashModal(false)} title="Thanh toán tiền mặt" maxWidth="max-w-md">
        <div className="space-y-3">
          <div className="p-3 rounded-xl bg-espresso-50 flex justify-between items-center">
            <span className="text-sm font-semibold text-espresso-700">Cần thu:</span>
            <span className="text-xl font-extrabold text-espresso-900">{money(finalTotal)}</span>
          </div>
          <div>
            <label className="block text-xs font-bold text-espresso-600 mb-1">Khách đưa (đ)</label>
            <input
              type="number"
              step={1000}
              value={givenCash}
              onChange={(e) => setGivenCash(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-espresso-200 text-base font-bold"
            />
          </div>
          <div className="flex justify-between items-center text-sm">
            <span>Tiền thối lại:</span>
            <b className="text-lg text-emerald-700">{money(Math.max(0, givenCash - finalTotal))}</b>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2">
            <button onClick={() => setCashModal(false)} className="py-2.5 rounded-xl border border-espresso-200 font-bold text-sm">Quay lại</button>
            <button onClick={confirmCash} className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm">Xác nhận thu</button>
          </div>
        </div>
      </Modal>

      {/* Print Bill Modal */}
      <Modal open={!!billOrder} onClose={() => setBillOrder(null)} title="Hóa đơn thanh toán" maxWidth="max-w-md">
        {billOrder && (
          <div>
            <div id="print-area" className="space-y-2 text-sm">
              <div className="text-center border-b border-dashed border-espresso-300 pb-2">
                <div className="font-extrabold text-base">{user?.shop_name || 'Rovix Café'}</div>
                <div className="text-xs text-espresso-500">Hóa đơn: <b>{billOrder.code}</b> · {billOrder.table_no ? `Bàn ${billOrder.table_no}` : 'Mang về'}</div>
                <div className="text-xs text-espresso-400">{billOrder.created_at}</div>
              </div>
              <table className="w-full text-xs">
                <thead><tr className="border-b"><th className="text-left py-1">Món</th><th className="text-right">SL</th><th className="text-right">Tiền</th></tr></thead>
                <tbody>
                  {billOrder.items.map((it, i) => (
                    <tr key={i}><td className="py-1">{it.name} ({it.size})</td><td className="text-right">{it.qty}</td><td className="text-right">{money(it.unit_price * it.qty)}</td></tr>
                  ))}
                </tbody>
              </table>
              <div className="border-t border-dashed border-espresso-300 pt-2">
                {billOrder.discount > 0 && <div className="flex justify-between text-xs"><span>Giảm giá</span><span>-{money(billOrder.discount)}</span></div>}
                <div className="flex justify-between font-extrabold text-base"><span>Tổng cộng</span><span>{money(billOrder.total - billOrder.discount)}</span></div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 mt-4">
              <button onClick={() => setBillOrder(null)} className="py-2 rounded-xl border border-espresso-200 font-bold text-sm">Đóng</button>
              <button onClick={() => window.print()} className="py-2 rounded-xl bg-espresso-800 text-white font-bold text-sm flex items-center justify-center gap-1.5">
                <Printer className="w-4 h-4" /> In hóa đơn
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* QR Modal */}
      <Modal open={!!qrState} onClose={() => { setQrState(null); loadPending(); }} title={qrState ? `Chuyển khoản QR – ${qrState.order.code}` : ''}>
        {qrState && (
          <div className="space-y-3">
            <div className="flex justify-center">
              <img src={qrState.qr.url} alt="VietQR" className="w-56 rounded-xl border border-espresso-200" />
            </div>
            <div className="text-sm bg-espresso-50 rounded-xl p-3 space-y-1">
              <div className="flex justify-between"><span className="text-espresso-500">Ngân hàng</span><b>{qrState.qr.bank} – {qrState.qr.account}</b></div>
              <div className="flex justify-between"><span className="text-espresso-500">Cần thanh toán</span><b className="text-espresso-900">{money(qrState.order.amount_due)}</b></div>
              <div className="flex justify-between"><span className="text-espresso-500">Nội dung CK</span><b>{qrState.qr.content}</b></div>
            </div>
            <div className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 ${
              qrState.order.status === 'DA_THANH_TOAN' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
            }`}>
              <CheckCircle2 className="w-4 h-4" />
              {qrState.order.status === 'DA_THANH_TOAN' ? 'Đã nhận đủ tiền – chuyển sang pha chế' : 'Đang chờ ngân hàng báo có...'}
            </div>
            <div className="p-3 rounded-xl bg-espresso-50 border border-espresso-200 text-xs space-y-2">
              <div className="font-bold">Giả lập ngân hàng (Test)</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => api('/api/demo/bank-transfer', { body: { code: qrState.order.code, amount: Math.max(1000, qrState.order.amount_due - 10000) } })}
                  className="py-1.5 rounded-lg bg-white border border-espresso-200 font-semibold"
                >CK thiếu 10.000đ</button>
                <button
                  onClick={() => api('/api/demo/bank-transfer', { body: { code: qrState.order.code, amount: qrState.order.amount_due } })}
                  className="py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                >CK đủ tiền</button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => { setQrState(null); loadPending(); }} className="py-2 rounded-xl border border-espresso-200 font-bold text-sm">Đóng (thu sau)</button>
              <button
                onClick={async () => {
                  await api(`/api/orders/${qrState.order.id}/pay-cash`, { body: {} });
                  setQrState(null); loadShift(); toast('Đã thu tiền mặt');
                }}
                className="py-2 rounded-xl bg-caramel-500 text-white font-bold text-sm"
              >Đổi sang tiền mặt</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Pending Modal */}
      <Modal open={pendingModal} onClose={() => setPendingModal(false)} title={`Đơn chờ thanh toán (${pending.length})`} maxWidth="max-w-2xl">
        <div className="space-y-2">
          {pending.map((o) => (
            <div key={o.id} className="p-3 rounded-xl border border-espresso-200 flex items-center justify-between gap-3">
              <div>
                <div className="font-bold text-sm">{o.code} · {o.table_no ? `Bàn ${o.table_no}` : o.source}</div>
                <div className="text-xs text-espresso-500">{o.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}</div>
              </div>
              <div className="flex items-center gap-1.5">
                <b className="text-sm mr-2">{money(o.total - o.discount - o.paid_qr - o.paid_cash)}</b>
                <button
                  onClick={async () => { await api(`/api/orders/${o.id}/pay-cash`, { body: {} }); setPendingModal(false); loadPending(); loadShift(); toast('Đã thu tiền mặt'); }}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                >Tiền mặt</button>
                <button onClick={() => openQrForOrder(o.id)} className="px-2.5 py-1 rounded-lg bg-caramel-500 text-white text-xs font-bold">QR</button>
                <button
                  onClick={async () => {
                    const r = prompt('Lý do hủy:');
                    if (r !== null) { await api(`/api/orders/${o.id}/cancel`, { body: { reason: r } }); loadPending(); toast('Đã hủy đơn'); }
                  }}
                  className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-bold"
                >Hủy</button>
              </div>
            </div>
          ))}
          {pending.length === 0 && <div className="text-center py-6 text-sm text-espresso-400">Không có đơn chờ</div>}
        </div>
      </Modal>

      {/* Shift Modal */}
      <Modal open={shiftModal} onClose={() => setShiftModal(false)} title={shift ? `Chốt ca #${shift.id}` : 'Mở ca làm việc'} maxWidth="max-w-md">
        {!shift ? (
          <div className="space-y-3">
            <label className="block text-xs font-bold text-espresso-600">Tiền mặt đầu ca (đ)</label>
            <input type="number" value={openingCash} onChange={(e) => setOpeningCash(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-espresso-200" />
            <button
              onClick={async () => {
                await api('/api/shift/open', { body: { opening_cash: Number(openingCash) } });
                setShiftModal(false); loadShift(); toast('Đã mở ca làm việc');
              }}
              className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm"
            >Mở ca</button>
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <div className="bg-espresso-50 p-3 rounded-xl space-y-1">
              <div className="flex justify-between"><span>Tiền đầu ca</span><b>{money(shift.opening_cash)}</b></div>
              <div className="flex justify-between"><span>Thu tiền mặt</span><b>{money(shift.sales_cash)}</b></div>
              <div className="flex justify-between"><span>Tiền mặt cần có</span><b>{money(shift.expected_cash_now)}</b></div>
              <div className="flex justify-between"><span>Chuyển khoản</span><b>{money(shift.sales_qr)}</b></div>
            </div>
            <div>
              <label className="block text-xs font-bold text-espresso-600 mb-1">Tiền mặt thực tế</label>
              <input type="number" value={countedCash} onChange={(e) => setCountedCash(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-espresso-200" />
            </div>
            <div>
              <label className="block text-xs font-bold text-espresso-600 mb-1">Ghi chú</label>
              <input value={shiftNote} onChange={(e) => setShiftNote(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-espresso-200" />
            </div>
            <button
              onClick={async () => {
                const r = await api<any>('/api/shift/close', { body: { counted_cash: Number(countedCash), note: shiftNote } });
                setShiftModal(false); loadShift(); toast(`Đã chốt ca. Chênh lệch: ${money(r.diff)}`);
              }}
              className="w-full py-2.5 rounded-xl bg-espresso-800 text-white font-bold text-sm"
            >Xác nhận chốt ca</button>
          </div>
        )}
      </Modal>
    </div>
  );
}
