import { useEffect, useState } from 'react';
import { Edit2, Plus, Printer, QrCode, Trash2 } from 'lucide-react';
import { api, money, ROLE_LABEL } from '../../lib/api';
import { useAuthStore } from '../../stores/useAuthStore';
import { toast } from '../../stores/useToastStore';
import { Modal } from '../ui/Modal';
import type { CafeTable, Customer, Feedback, Order, Promotion, Role, Shift, User } from '../../types';

export function TablesTab() {
  const user = useAuthStore((s) => s.user);
  const [tables, setTables] = useState<CafeTable[]>([]);
  const [edit, setEdit] = useState<Partial<CafeTable> | null>(null);
  const [qrTable, setQrTable] = useState<CafeTable | null>(null);

  const load = () => api<CafeTable[]>('/api/tables').then(setTables).catch((e) => toast(e.message, true));
  useEffect(() => { load(); }, []);

  return (
    <div className="bg-white rounded-2xl border border-espresso-200 p-5 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-extrabold">Sơ đồ Bàn &amp; Mã QR ({tables.length} bàn)</h2>
        <button onClick={() => setEdit({ area: 'Tầng trệt', seats: 4 })} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-caramel-500 text-white text-xs font-bold">
          <Plus className="w-4 h-4" /> Thêm bàn
        </button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3.5">
        {tables.map((t) => (
          <div key={t.id} className={`p-4 rounded-2xl border-2 text-center ${t.occupied ? 'border-amber-400 bg-amber-50/70' : 'border-espresso-200 bg-white'}`}>
            <div className="font-extrabold text-base">{t.name}</div>
            <div className="text-xs text-espresso-500">{t.area} · {t.seats} chỗ</div>
            <div className="my-2">
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${t.occupied ? 'bg-amber-200 text-amber-900' : 'bg-emerald-100 text-emerald-800'}`}>
                {t.occupied ? `Có khách (${t.current_order?.code})` : 'Bàn trống'}
              </span>
            </div>
            <div className="flex gap-1 justify-center">
              <button onClick={() => setQrTable(t)} className="px-2 py-1 rounded-lg border border-espresso-200 text-xs font-bold"><QrCode className="w-3.5 h-3.5 inline" /></button>
              <button onClick={() => setEdit(t)} className="px-2 py-1 rounded-lg border border-espresso-200 text-xs font-bold"><Edit2 className="w-3.5 h-3.5 inline" /></button>
              <button onClick={async () => { if (confirm('Xóa bàn?')) { await api(`/api/tables/${t.id}`, { method: 'DELETE' }); load(); } }} className="px-2 py-1 rounded-lg bg-red-600 text-white text-xs font-bold"><Trash2 className="w-3.5 h-3.5 inline" /></button>
            </div>
          </div>
        ))}
      </div>

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Sửa bàn' : 'Thêm bàn'} maxWidth="max-w-md">
        {edit && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <input value={edit.table_no || ''} onChange={(e) => setEdit({ ...edit, table_no: e.target.value })} placeholder="Mã bàn (VD: 11)" className="px-3 py-2 rounded-xl border border-espresso-200" />
              <input value={edit.name || ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Tên hiển thị" className="px-3 py-2 rounded-xl border border-espresso-200" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input value={edit.area || ''} onChange={(e) => setEdit({ ...edit, area: e.target.value })} placeholder="Khu vực" className="px-3 py-2 rounded-xl border border-espresso-200" />
              <input type="number" value={edit.seats || 4} onChange={(e) => setEdit({ ...edit, seats: Number(e.target.value) })} placeholder="Số chỗ" className="px-3 py-2 rounded-xl border border-espresso-200" />
            </div>
            <button onClick={async () => {
              try {
                await api(edit.id ? `/api/tables/${edit.id}` : '/api/tables', { method: edit.id ? 'PUT' : 'POST', body: edit });
                setEdit(null); toast('Đã lưu bàn'); load();
              } catch (e: any) { toast(e.message, true); }
            }} className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold">Lưu bàn</button>
          </div>
        )}
      </Modal>

      <Modal open={!!qrTable} onClose={() => setQrTable(null)} title="Mã QR gọi món tại bàn" maxWidth="max-w-sm">
        {qrTable && (() => {
          const url = `${window.location.origin}/order?ban=${encodeURIComponent(qrTable.table_no)}`;
          const qrImg = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(url)}`;
          return (
            <div>
              <div id="print-area" className="text-center space-y-2">
                <div className="font-extrabold text-lg">{user?.shop_name || 'Rovix Café'}</div>
                <div className="font-bold text-sm">{qrTable.name} – Quét mã gọi món</div>
                <img src={qrImg} alt="QR" className="w-56 h-56 mx-auto rounded-xl border border-espresso-200" />
                <div className="text-xs text-espresso-500 break-all">{url}</div>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-4">
                <a href={url} target="_blank" rel="noreferrer" className="py-2 rounded-xl border border-espresso-200 text-center text-xs font-bold">Mở thử</a>
                <button onClick={() => window.print()} className="py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1"><Printer className="w-3.5 h-3.5" /> In QR</button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}

export function PromosTab() {
  const [promos, setPromos] = useState<Promotion[]>([]);
  const [fb, setFb] = useState<{ avg_rating: number; total: number; rows: Feedback[] }>({ avg_rating: 0, total: 0, rows: [] });
  const [edit, setEdit] = useState<Partial<Promotion> | null>(null);

  const load = async () => {
    const [p, f] = await Promise.all([api<Promotion[]>('/api/promotions'), api<any>('/api/feedbacks')]);
    setPromos(p); setFb(f);
  };
  useEffect(() => { load().catch((e) => toast(e.message, true)); }, []);

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <div className="bg-white rounded-2xl border border-espresso-200 p-5 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-extrabold text-base">🏷️ Mã khuyến mãi ({promos.length})</h2>
          <button onClick={() => setEdit({ type: 'PERCENT', value: 10, min_order: 50000, max_discount: 30000, active: 1 })} className="px-3 py-1.5 rounded-xl bg-caramel-500 text-white text-xs font-bold">+ Tạo mã</button>
        </div>
        <table className="w-full text-xs">
          <thead><tr className="text-left text-espresso-500 border-b"><th className="py-2">Mã</th><th>Mô tả</th><th className="text-right">Giảm</th><th>Trạng thái</th><th className="text-right">Thao tác</th></tr></thead>
          <tbody className="divide-y divide-espresso-100">
            {promos.map((p) => (
              <tr key={p.id}>
                <td className="py-2 font-mono font-bold">{p.code}</td>
                <td>{p.name}<div className="text-espresso-400">Đơn từ {money(p.min_order)}</div></td>
                <td className="text-right font-bold">{p.type === 'PERCENT' ? `${p.value}%` : money(p.value)}</td>
                <td><span className={`px-2 py-0.5 rounded-full font-bold ${p.active ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}`}>{p.active ? 'Chạy' : 'Tắt'}</span></td>
                <td className="text-right space-x-1 whitespace-nowrap">
                  <button onClick={() => setEdit(p)} className="px-2 py-1 rounded border border-espresso-200 font-bold">Sửa</button>
                  <button onClick={async () => { if (confirm('Xóa mã?')) { await api(`/api/promotions/${p.id}`, { method: 'DELETE' }); load(); } }} className="px-2 py-1 rounded bg-red-600 text-white font-bold">Xóa</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-white rounded-2xl border border-espresso-200 p-5 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-extrabold text-base">⭐ Đánh giá khách hàng</h2>
          <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">TB {fb.avg_rating}/5 ★ ({fb.total})</span>
        </div>
        <table className="w-full text-xs">
          <thead><tr className="text-left text-espresso-500 border-b"><th className="py-2">Bàn/Đơn</th><th>Sao</th><th>Nhận xét</th><th className="text-right">Xóa</th></tr></thead>
          <tbody className="divide-y divide-espresso-100">
            {fb.rows.map((f) => (
              <tr key={f.id}>
                <td className="py-2">{f.table_no ? `Bàn ${f.table_no}` : '-'} {f.order_code && `(${f.order_code})`}</td>
                <td className="text-amber-500">{'★'.repeat(f.rating)}</td>
                <td>{f.comment}</td>
                <td className="text-right"><button onClick={async () => { await api(`/api/feedbacks/${f.id}`, { method: 'DELETE' }); load(); }} className="px-2 py-1 rounded bg-red-600 text-white font-bold">✕</button></td>
              </tr>
            ))}
            {fb.rows.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-espresso-400">Chưa có đánh giá thực tế</td></tr>}
          </tbody>
        </table>
      </div>

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Sửa mã khuyến mãi' : 'Tạo mã khuyến mãi'} maxWidth="max-w-md">
        {edit && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <input value={edit.code || ''} onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase() })} placeholder="MÃ CODE" className="px-3 py-2 rounded-xl border uppercase" />
              <select value={edit.type || 'PERCENT'} onChange={(e) => setEdit({ ...edit, type: e.target.value as any })} className="px-3 py-2 rounded-xl border">
                <option value="PERCENT">Phần trăm (%)</option><option value="FIXED">Tiền mặt (đ)</option>
              </select>
            </div>
            <input value={edit.name || ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Tên chương trình" className="w-full px-3 py-2 rounded-xl border" />
            <div className="grid grid-cols-3 gap-2">
              <div><label className="text-xs font-bold">Giá trị</label><input type="number" value={edit.value ?? 10} onChange={(e) => setEdit({ ...edit, value: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded-xl border" /></div>
              <div><label className="text-xs font-bold">Tối thiểu</label><input type="number" value={edit.min_order ?? 0} onChange={(e) => setEdit({ ...edit, min_order: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded-xl border" /></div>
              <div><label className="text-xs font-bold">Tối đa</label><input type="number" value={edit.max_discount ?? 0} onChange={(e) => setEdit({ ...edit, max_discount: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded-xl border" /></div>
            </div>
            <label className="flex items-center gap-2 text-xs font-bold"><input type="checkbox" checked={edit.active !== 0} onChange={(e) => setEdit({ ...edit, active: e.target.checked ? 1 : 0 })} /> Kích hoạt mã</label>
            <button onClick={async () => {
              try {
                await api(edit.id ? `/api/promotions/${edit.id}` : '/api/promotions', { method: edit.id ? 'PUT' : 'POST', body: edit });
                setEdit(null); toast('Đã lưu mã'); load();
              } catch (e: any) { toast(e.message, true); }
            }} className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold">Lưu</button>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function OrdersShiftsTab() {
  const [date, setDate] = useState(new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10));
  const [orders, setOrders] = useState<Order[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);

  const load = async () => {
    const [o, s] = await Promise.all([api<Order[]>(`/api/orders?date=${date}`), api<Shift[]>('/api/shifts')]);
    setOrders(o); setShifts(s);
  };
  useEffect(() => { load().catch((e) => toast(e.message, true)); }, [date]);

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-espresso-200 p-5 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-extrabold text-base">Đơn hàng ngày {date}</h2>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="px-3 py-1.5 rounded-xl border border-espresso-200 text-xs" />
        </div>
        <table className="w-full text-xs">
          <thead><tr className="text-left text-espresso-500 border-b"><th className="py-2">Mã</th><th>Giờ</th><th>Nguồn</th><th>Món</th><th className="text-right">Tổng thu</th><th>Trạng thái</th><th className="text-right">Xóa</th></tr></thead>
          <tbody className="divide-y divide-espresso-100">
            {orders.map((o) => (
              <tr key={o.id}>
                <td className="py-2 font-bold">{o.code}</td><td>{o.created_at.slice(11, 16)}</td><td>{o.table_no ? `Bàn ${o.table_no}` : o.source}</td>
                <td>{o.items.map((i) => `${i.qty}× ${i.name} ${i.size}`).join(', ')}</td>
                <td className="text-right font-bold">{money(o.total - o.discount)}</td>
                <td><span className={`px-2 py-0.5 rounded-full font-bold ${o.status === 'DA_THANH_TOAN' ? 'bg-emerald-100 text-emerald-800' : o.status === 'DA_HUY' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>{o.status}</span></td>
                <td className="text-right">{o.status !== 'DA_THANH_TOAN' ? <button onClick={async () => { await api(`/api/orders/${o.id}`, { method: 'DELETE' }); load(); }} className="px-2 py-1 rounded bg-red-600 text-white font-bold">Xóa</button> : '-'}</td>
              </tr>
            ))}
            {orders.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-espresso-400">Chưa có đơn trong ngày</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="bg-white rounded-2xl border border-espresso-200 p-5 shadow-sm">
        <h3 className="font-bold text-sm mb-3">Lịch sử Ca làm việc</h3>
        <table className="w-full text-xs">
          <thead><tr className="text-left text-espresso-500 border-b"><th className="py-2">Nhân viên</th><th>Mở ca</th><th>Chốt ca</th><th className="text-right">Tiền thực</th><th className="text-right">Hệ thống</th><th className="text-right">Chênh</th></tr></thead>
          <tbody className="divide-y divide-espresso-100">
            {shifts.map((s) => (
              <tr key={s.id}>
                <td className="py-2 font-bold">{s.full_name}</td><td>{s.opened_at.slice(5, 16)}</td>
                <td>{s.closed_at ? s.closed_at.slice(5, 16) : <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">Đang mở</span>}</td>
                <td className="text-right">{s.counted_cash != null ? money(s.counted_cash) : '-'}</td>
                <td className="text-right">{s.expected_cash != null ? money(s.expected_cash) : '-'}</td>
                <td className="text-right">{s.counted_cash != null && s.expected_cash != null ? money(s.counted_cash - s.expected_cash) : '-'}</td>
              </tr>
            ))}
            {shifts.length === 0 && <tr><td colSpan={6} className="py-4 text-center text-espresso-400">Chưa có ca làm việc</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function BankTxTab() {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => { api<any[]>('/api/bank-tx').then(setRows).catch((e) => toast(e.message, true)); }, []);
  return (
    <div className="bg-white rounded-2xl border border-espresso-200 p-5 shadow-sm">
      <h2 className="font-extrabold text-base mb-3">Đối soát Chuyển khoản Ngân hàng (SePay)</h2>
      <table className="w-full text-xs">
        <thead><tr className="text-left text-espresso-500 border-b"><th className="py-2">Thời gian</th><th>Đơn hàng</th><th className="text-right">Số tiền</th><th>Nội dung CK</th><th>Kết quả</th></tr></thead>
        <tbody className="divide-y divide-espresso-100">
          {rows.map((r) => <tr key={r.id}><td className="py-2">{r.created_at.slice(5, 16)}</td><td className="font-bold">{r.code || '-'}</td><td className="text-right font-bold">{money(r.amount)}</td><td>{r.content}</td><td><span className="px-2 py-0.5 rounded-full bg-espresso-100 font-bold">{r.result}</span></td></tr>)}
          {rows.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-espresso-400">Chưa có giao dịch chuyển khoản</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

export function CustomersTab() {
  const [rows, setRows] = useState<Customer[]>([]);
  const [edit, setEdit] = useState<Partial<Customer> | null>(null);
  const load = () => api<Customer[]>('/api/customers').then(setRows).catch((e) => toast(e.message, true));
  useEffect(() => { load(); }, []);

  return (
    <div className="bg-white rounded-2xl border border-espresso-200 p-5 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-extrabold text-base">Khách hàng thân thiết ({rows.length})</h2>
        <button onClick={() => setEdit({ points: 0 })} className="px-3 py-1.5 rounded-xl bg-caramel-500 text-white text-xs font-bold">+ Thêm khách hàng</button>
      </div>
      <table className="w-full text-xs">
        <thead><tr className="text-left text-espresso-500 border-b"><th className="py-2">SĐT</th><th>Tên khách</th><th className="text-right">Điểm</th><th>Ngày tạo</th><th className="text-right">Thao tác</th></tr></thead>
        <tbody className="divide-y divide-espresso-100">
          {rows.map((c) => (
            <tr key={c.id}>
              <td className="py-2 font-bold">{c.phone}</td><td>{c.name || '-'}</td>
              <td className="text-right"><span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">⭐ {c.points}</span></td>
              <td>{c.created_at.slice(0, 16)}</td>
              <td className="text-right space-x-1">
                <button onClick={() => setEdit(c)} className="px-2 py-1 rounded border border-espresso-200 font-bold">Sửa</button>
                <button onClick={async () => { if (confirm('Xóa khách hàng?')) { await api(`/api/customers/${c.id}`, { method: 'DELETE' }); load(); } }} className="px-2 py-1 rounded bg-red-600 text-white font-bold">Xóa</button>
              </td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-espresso-400">Chưa có khách hàng tích điểm</td></tr>}
        </tbody>
      </table>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Sửa khách hàng' : 'Thêm khách hàng'} maxWidth="max-w-md">
        {edit && (
          <div className="space-y-3 text-sm">
            <input value={edit.phone || ''} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} placeholder="Số điện thoại 10 số" maxLength={10} className="w-full px-3 py-2 rounded-xl border" />
            <input value={edit.name || ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Họ tên" className="w-full px-3 py-2 rounded-xl border" />
            <input type="number" value={edit.points ?? 0} onChange={(e) => setEdit({ ...edit, points: Number(e.target.value) })} placeholder="Điểm" className="w-full px-3 py-2 rounded-xl border" />
            <button onClick={async () => {
              try {
                await api(edit.id ? `/api/customers/${edit.id}` : '/api/customers', { method: edit.id ? 'PUT' : 'POST', body: edit });
                setEdit(null); toast('Đã lưu'); load();
              } catch (e: any) { toast(e.message, true); }
            }} className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold">Lưu</button>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function UsersTab() {
  const me = useAuthStore((s) => s.user);
  const [users, setUsers] = useState<User[]>([]);
  const [edit, setEdit] = useState<(Partial<User> & { password?: string }) | null>(null);
  const load = () => api<User[]>('/api/users').then(setUsers).catch((e) => toast(e.message, true));
  useEffect(() => { load(); }, []);

  return (
    <div className="bg-white rounded-2xl border border-espresso-200 p-5 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-extrabold text-base">Nhân viên &amp; Tài khoản ({users.length})</h2>
        <button onClick={() => setEdit({ role: 'thu_ngan' })} className="px-3 py-1.5 rounded-xl bg-caramel-500 text-white text-xs font-bold">+ Thêm tài khoản</button>
      </div>
      <table className="w-full text-xs">
        <thead><tr className="text-left text-espresso-500 border-b"><th className="py-2">ID</th><th>Họ tên</th><th>SĐT</th><th>Vai trò</th><th>Trạng thái</th><th className="text-right">Thao tác</th></tr></thead>
        <tbody className="divide-y divide-espresso-100">
          {users.map((u) => (
            <tr key={u.id}>
              <td className="py-2 font-mono">{u.username}</td><td className="font-bold">{u.full_name}</td><td>{u.phone || '-'}</td>
              <td><span className="px-2 py-0.5 rounded-full bg-espresso-100 font-bold">{ROLE_LABEL[u.role]}</span></td>
              <td><span className={`px-2 py-0.5 rounded-full font-bold ${u.active ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}`}>{u.active ? 'Hoạt động' : 'Khóa'}</span></td>
              <td className="text-right space-x-1 whitespace-nowrap">
                <button onClick={() => setEdit(u)} className="px-2 py-1 rounded border border-espresso-200 font-bold">Sửa</button>
                {u.id !== me?.id && (
                  <>
                    <button onClick={async () => { await api(`/api/users/${u.id}`, { method: 'PUT', body: { active: !u.active } }); load(); }} className="px-2 py-1 rounded border border-espresso-200 font-bold">{u.active ? 'Khóa' : 'Mở'}</button>
                    <button onClick={async () => { if (confirm('Xóa tài khoản?')) { await api(`/api/users/${u.id}`, { method: 'DELETE' }); load(); } }} className="px-2 py-1 rounded bg-red-600 text-white font-bold">Xóa</button>
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Sửa tài khoản' : 'Thêm tài khoản'} maxWidth="max-w-md">
        {edit && (
          <div className="space-y-3 text-sm">
            {!edit.id && <input value={edit.username || ''} onChange={(e) => setEdit({ ...edit, username: e.target.value })} placeholder="ID đăng nhập" className="w-full px-3 py-2 rounded-xl border" />}
            <input value={edit.full_name || ''} onChange={(e) => setEdit({ ...edit, full_name: e.target.value })} placeholder="Họ tên" className="w-full px-3 py-2 rounded-xl border" />
            <input value={edit.phone || ''} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} placeholder="Số điện thoại" className="w-full px-3 py-2 rounded-xl border" />
            <input type="password" value={edit.password || ''} onChange={(e) => setEdit({ ...edit, password: e.target.value })} placeholder={edit.id ? 'Mật khẩu mới (trống nếu giữ nguyên)' : 'Mật khẩu (>= 6 ký tự)'} className="w-full px-3 py-2 rounded-xl border" />
            <select value={edit.role || 'thu_ngan'} onChange={(e) => setEdit({ ...edit, role: e.target.value as Role })} className="w-full px-3 py-2 rounded-xl border">
              {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <button onClick={async () => {
              try {
                await api(edit.id ? `/api/users/${edit.id}` : '/api/users', { method: edit.id ? 'PUT' : 'POST', body: edit });
                setEdit(null); toast('Đã lưu tài khoản'); load();
              } catch (e: any) { toast(e.message, true); }
            }} className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold">Lưu</button>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function SettingsTab() {
  const [st, setSt] = useState<any>({});
  const [logs, setLogs] = useState<any[]>([]);
  useEffect(() => {
    Promise.all([api('/api/settings'), api<any[]>('/api/audit')]).then(([s, l]) => { setSt(s); setLogs(l); }).catch((e) => toast(e.message, true));
  }, []);

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <div className="bg-white rounded-2xl border border-espresso-200 p-5 shadow-sm space-y-3 text-sm">
        <h2 className="font-extrabold text-base">Cài đặt quán</h2>
        <div><label className="text-xs font-bold">Tên quán</label><input value={st.shop_name || ''} onChange={(e) => setSt({ ...st, shop_name: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
        <div><label className="text-xs font-bold">Cảnh báo biên lãi dưới (0.62 = 62%)</label><input type="number" step="0.01" value={st.margin_alert || ''} onChange={(e) => setSt({ ...st, margin_alert: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
        <div><label className="text-xs font-bold">Số đồng cho 1 điểm</label><input type="number" step="1000" value={st.points_per_vnd || ''} onChange={(e) => setSt({ ...st, points_per_vnd: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
        <div><label className="text-xs font-bold">Cảnh báo hết hạn trước (ngày)</label><input type="number" value={st.expiry_warn_days || ''} onChange={(e) => setSt({ ...st, expiry_warn_days: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
        <button onClick={async () => { await api('/api/settings', { body: st }); toast('Đã lưu cài đặt'); }} className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold">Lưu cài đặt</button>
      </div>

      <div className="bg-white rounded-2xl border border-espresso-200 p-5 shadow-sm">
        <h2 className="font-extrabold text-base mb-3">Nhật ký hệ thống (Audit Log)</h2>
        <table className="w-full text-xs">
          <thead><tr className="text-left text-espresso-500 border-b"><th className="py-1.5">Thời gian</th><th>Tài khoản</th><th>Hành động</th></tr></thead>
          <tbody className="divide-y divide-espresso-100">
            {logs.slice(0, 25).map((l) => <tr key={l.id}><td className="py-1.5">{l.created_at.slice(5, 16)}</td><td className="font-mono">{l.username || '-'}</td><td><b>{l.action}</b> {(l.detail || '').slice(0, 35)}</td></tr>)}
          </tbody>
        </table>
      </div>
    </div>
  );
}
