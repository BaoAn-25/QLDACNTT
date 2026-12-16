import { useEffect, useState } from 'react';
import { ClipboardCheck, Edit2, PackagePlus, Plus, Trash2, Truck } from 'lucide-react';
import { api, money } from '../../lib/api';
import { toast } from '../../stores/useToastStore';
import { Modal } from '../ui/Modal';
import type { Ingredient, Supplier } from '../../types';

export function InventoryTab() {
  const [ings, setIngs] = useState<Ingredient[]>([]);
  const [sups, setSups] = useState<Supplier[]>([]);
  const [reorder, setReorder] = useState<any[]>([]);
  const [moves, setMoves] = useState<any[]>([]);

  const [ingModal, setIngModal] = useState<Partial<Ingredient> | null>(null);
  const [supModal, setSupModal] = useState<Partial<Supplier> | null>(null);
  const [rcvOpen, setRcvOpen] = useState(false);
  const [rcvForm, setRcvForm] = useState({ ingredient_id: 0, supplier_id: 0, qty: '', unit_cost: '', expiry_date: '', invoice_ref: '' });
  const [wasteOpen, setWasteOpen] = useState(false);
  const [wasteForm, setWasteForm] = useState({ ingredient_id: 0, qty: '', reason: 'Hết hạn' });
  const [takeOpen, setTakeOpen] = useState(false);
  const [takeVals, setTakeVals] = useState<Record<number, string>>({});
  const [batches, setBatches] = useState<any[] | null>(null);

  const load = async () => {
    const [i, s, r, m] = await Promise.all([
      api<Ingredient[]>('/api/ingredients'),
      api<Supplier[]>('/api/suppliers'),
      api<any[]>('/api/reports/reorder'),
      api<any[]>('/api/stock/moves'),
    ]);
    setIngs(i); setSups(s); setReorder(r); setMoves(m);
    if (i[0] && !rcvForm.ingredient_id) setRcvForm((f) => ({ ...f, ingredient_id: i[0].id, supplier_id: s[0]?.id || 0 }));
    if (i[0] && !wasteForm.ingredient_id) setWasteForm((f) => ({ ...f, ingredient_id: i[0].id }));
  };

  useEffect(() => { load().catch((e) => toast(e.message, true)); }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setRcvOpen(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"><PackagePlus className="w-4 h-4" /> Nhập kho</button>
        <button onClick={() => setIngModal({ unit: 'g', min_stock: 0, last_cost: 0 })} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-caramel-500 text-white text-xs font-bold"><Plus className="w-4 h-4" /> Thêm nguyên liệu</button>
        <button onClick={() => setWasteOpen(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-espresso-200 text-xs font-bold"><Trash2 className="w-4 h-4 text-red-600" /> Hủy hàng</button>
        <button onClick={() => { setTakeVals({}); setTakeOpen(true); }} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-espresso-200 text-xs font-bold"><ClipboardCheck className="w-4 h-4 text-espresso-700" /> Kiểm kê</button>
        <button onClick={() => setSupModal({})} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-espresso-200 text-xs font-bold"><Truck className="w-4 h-4 text-espresso-700" /> + Nhà cung cấp</button>
      </div>

      <div className="bg-white rounded-2xl border border-espresso-200 p-5 shadow-sm overflow-x-auto">
        <h2 className="text-lg font-extrabold mb-3">Tồn kho Nguyên liệu ({ings.length})</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-espresso-500 bg-espresso-50 border-b">
              <th className="p-2.5">Nguyên liệu</th><th className="p-2.5 text-right">Tồn</th><th className="p-2.5 text-right">Tối thiểu</th><th className="p-2.5">Hạn gần nhất</th><th className="p-2.5 text-right">Giá vốn</th><th className="p-2.5 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-espresso-100">
            {ings.map((i) => (
              <tr key={i.id}>
                <td className="p-2.5 font-semibold">
                  {i.name}{' '}
                  {i.low && <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[11px] font-bold">Sắp hết</span>}
                  {i.expired ? <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[11px] font-bold">Hết hạn</span> : i.expiring ? <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">Sắp hết hạn</span> : null}
                </td>
                <td className="p-2.5 text-right font-bold">{i.stock.toLocaleString('vi-VN')} {i.unit}</td>
                <td className="p-2.5 text-right">{i.min_stock.toLocaleString('vi-VN')}</td>
                <td className="p-2.5 text-xs">{i.next_expiry || '-'}</td>
                <td className="p-2.5 text-right">{money(i.last_cost)}/{i.unit}</td>
                <td className="p-2.5 text-right space-x-1 whitespace-nowrap">
                  <button onClick={async () => setBatches(await api(`/api/ingredients/${i.id}/batches`))} className="px-2 py-1 rounded-lg border border-espresso-200 text-xs font-bold">Lô</button>
                  <button onClick={() => setIngModal(i)} className="px-2 py-1 rounded-lg border border-espresso-200 text-xs font-bold"><Edit2 className="w-3.5 h-3.5 inline" /></button>
                  <button onClick={async () => {
                    if (!confirm('Xóa nguyên liệu này?')) return;
                    try { await api(`/api/ingredients/${i.id}`, { method: 'DELETE' }); toast('Đã xóa'); load(); } catch (e: any) { toast(e.message, true); }
                  }} className="px-2 py-1 rounded-lg bg-red-600 text-white text-xs font-bold"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-espresso-200 p-5 shadow-sm">
          <h3 className="font-bold text-sm mb-3">Gợi ý nhập hàng (5 ngày tới)</h3>
          <table className="w-full text-xs">
            <thead><tr className="text-left text-espresso-500 border-b"><th className="py-1.5">Nguyên liệu</th><th className="text-right">Dùng/ngày</th><th className="text-right">Nên nhập</th></tr></thead>
            <tbody className="divide-y divide-espresso-100">
              {reorder.map((r, i) => <tr key={i}><td className="py-2 font-semibold">{r.name}</td><td className="text-right">{r.per_day} {r.unit}</td><td className="text-right font-bold">{r.suggest.toLocaleString('vi-VN')} {r.unit}</td></tr>)}
              {reorder.length === 0 && <tr><td colSpan={3} className="py-4 text-center text-espresso-400">Đủ dùng trong 5 ngày tới</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="bg-white rounded-2xl border border-espresso-200 p-5 shadow-sm">
          <h3 className="font-bold text-sm mb-3">Nhà cung cấp ({sups.length})</h3>
          <table className="w-full text-xs">
            <thead><tr className="text-left text-espresso-500 border-b"><th className="py-1.5">Tên NCC</th><th>SĐT</th><th className="text-right">Thao tác</th></tr></thead>
            <tbody className="divide-y divide-espresso-100">
              {sups.map((s) => (
                <tr key={s.id}>
                  <td className="py-2 font-semibold">{s.name}</td><td>{s.phone || '-'}</td>
                  <td className="text-right space-x-1">
                    <button onClick={() => setSupModal(s)} className="px-2 py-1 rounded border border-espresso-200 font-bold">Sửa</button>
                    <button onClick={async () => { if (confirm('Xóa NCC?')) { await api(`/api/suppliers/${s.id}`, { method: 'DELETE' }); load(); } }} className="px-2 py-1 rounded bg-red-600 text-white font-bold">Xóa</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modals */}
      <Modal open={!!ingModal} onClose={() => setIngModal(null)} title={ingModal?.id ? 'Sửa nguyên liệu' : 'Thêm nguyên liệu'} maxWidth="max-w-md">
        {ingModal && (
          <div className="space-y-3 text-sm">
            <input value={ingModal.name || ''} onChange={(e) => setIngModal({ ...ingModal, name: e.target.value })} placeholder="Tên nguyên liệu" className="w-full px-3 py-2 rounded-xl border border-espresso-200" />
            <input value={ingModal.unit || ''} onChange={(e) => setIngModal({ ...ingModal, unit: e.target.value })} placeholder="Đơn vị (g, ml, cái)" className="w-full px-3 py-2 rounded-xl border border-espresso-200" />
            <div className="grid grid-cols-2 gap-2">
              <div><label className="text-xs font-bold">Tồn tối thiểu</label><input type="number" value={ingModal.min_stock ?? 0} onChange={(e) => setIngModal({ ...ingModal, min_stock: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-espresso-200" /></div>
              <div><label className="text-xs font-bold">Giá vốn/đv</label><input type="number" value={ingModal.last_cost ?? 0} onChange={(e) => setIngModal({ ...ingModal, last_cost: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-espresso-200" /></div>
            </div>
            <button onClick={async () => {
              try {
                await api(ingModal.id ? `/api/ingredients/${ingModal.id}` : '/api/ingredients', { method: ingModal.id ? 'PUT' : 'POST', body: ingModal });
                setIngModal(null); toast('Đã lưu nguyên liệu'); load();
              } catch (e: any) { toast(e.message, true); }
            }} className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold">Lưu</button>
          </div>
        )}
      </Modal>

      <Modal open={!!supModal} onClose={() => setSupModal(null)} title={supModal?.id ? 'Sửa NCC' : 'Thêm NCC'} maxWidth="max-w-md">
        {supModal && (
          <div className="space-y-3 text-sm">
            <input value={supModal.name || ''} onChange={(e) => setSupModal({ ...supModal, name: e.target.value })} placeholder="Tên nhà cung cấp" className="w-full px-3 py-2 rounded-xl border border-espresso-200" />
            <input value={supModal.phone || ''} onChange={(e) => setSupModal({ ...supModal, phone: e.target.value })} placeholder="Số điện thoại" className="w-full px-3 py-2 rounded-xl border border-espresso-200" />
            <button onClick={async () => {
              try {
                await api(supModal.id ? `/api/suppliers/${supModal.id}` : '/api/suppliers', { method: supModal.id ? 'PUT' : 'POST', body: supModal });
                setSupModal(null); toast('Đã lưu NCC'); load();
              } catch (e: any) { toast(e.message, true); }
            }} className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold">Lưu</button>
          </div>
        )}
      </Modal>

      <Modal open={rcvOpen} onClose={() => setRcvOpen(false)} title="Phiếu nhập kho" maxWidth="max-w-md">
        <div className="space-y-3 text-sm">
          <select value={rcvForm.ingredient_id} onChange={(e) => setRcvForm({ ...rcvForm, ingredient_id: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-espresso-200">
            {ings.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
          </select>
          <select value={rcvForm.supplier_id} onChange={(e) => setRcvForm({ ...rcvForm, supplier_id: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-espresso-200">
            {sups.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input type="number" placeholder="Số lượng" value={rcvForm.qty} onChange={(e) => setRcvForm({ ...rcvForm, qty: e.target.value })} className="px-3 py-2 rounded-xl border border-espresso-200" />
            <input type="number" placeholder="Đơn giá (đ)" value={rcvForm.unit_cost} onChange={(e) => setRcvForm({ ...rcvForm, unit_cost: e.target.value })} className="px-3 py-2 rounded-xl border border-espresso-200" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input type="date" value={rcvForm.expiry_date} onChange={(e) => setRcvForm({ ...rcvForm, expiry_date: e.target.value })} className="px-3 py-2 rounded-xl border border-espresso-200" />
            <input placeholder="Số hóa đơn" value={rcvForm.invoice_ref} onChange={(e) => setRcvForm({ ...rcvForm, invoice_ref: e.target.value })} className="px-3 py-2 rounded-xl border border-espresso-200" />
          </div>
          <button onClick={async () => {
            try {
              await api('/api/stock/receive', { body: { ...rcvForm, qty: Number(rcvForm.qty), unit_cost: Number(rcvForm.unit_cost), expiry_date: rcvForm.expiry_date || null } });
              setRcvOpen(false); toast('Đã nhập kho'); load();
            } catch (e: any) { toast(e.message, true); }
          }} className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold">Lưu phiếu nhập</button>
        </div>
      </Modal>

      <Modal open={wasteOpen} onClose={() => setWasteOpen(false)} title="Hủy hàng" maxWidth="max-w-md">
        <div className="space-y-3 text-sm">
          <select value={wasteForm.ingredient_id} onChange={(e) => setWasteForm({ ...wasteForm, ingredient_id: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-espresso-200">
            {ings.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
          </select>
          <input type="number" placeholder="Số lượng hủy" value={wasteForm.qty} onChange={(e) => setWasteForm({ ...wasteForm, qty: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-espresso-200" />
          <select value={wasteForm.reason} onChange={(e) => setWasteForm({ ...wasteForm, reason: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-espresso-200">
            <option>Hết hạn</option><option>Hư hỏng / đổ vỡ</option><option>Pha lỗi</option><option>Khác</option>
          </select>
          <button onClick={async () => {
            try {
              const r = await api<{ cost: number }>('/api/stock/waste', { body: { ...wasteForm, qty: Number(wasteForm.qty) } });
              setWasteOpen(false); toast(`Đã hủy, giá trị ${money(r.cost)}`); load();
            } catch (e: any) { toast(e.message, true); }
          }} className="w-full py-2.5 rounded-xl bg-red-600 text-white font-bold">Xác nhận hủy</button>
        </div>
      </Modal>

      <Modal open={takeOpen} onClose={() => setTakeOpen(false)} title="Kiểm kê kho">
        <div className="space-y-3 text-sm">
          <table className="w-full text-xs">
            <thead><tr className="text-left border-b"><th className="py-1.5">Nguyên liệu</th><th className="text-right">Hệ thống</th><th className="text-right">Thực tế</th></tr></thead>
            <tbody className="divide-y">
              {ings.map((i) => (
                <tr key={i.id}>
                  <td className="py-1.5">{i.name}</td><td className="text-right">{i.stock} {i.unit}</td>
                  <td className="text-right"><input type="number" value={takeVals[i.id] || ''} onChange={(e) => setTakeVals({ ...takeVals, [i.id]: e.target.value })} className="w-24 px-2 py-1 rounded border text-right" /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <button onClick={async () => {
            const lines = Object.entries(takeVals).filter(([, v]) => v !== '').map(([id, v]) => ({ ingredient_id: Number(id), actual: Number(v) }));
            await api('/api/stock/stocktake', { body: { lines } });
            setTakeOpen(false); toast('Đã lưu kiểm kê'); load();
          }} className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold">Lưu kiểm kê</button>
        </div>
      </Modal>

      <Modal open={!!batches} onClose={() => setBatches(null)} title="Các lô nhập (FEFO)">
        {batches && (
          <table className="w-full text-xs">
            <thead><tr className="text-left border-b"><th className="py-1.5">Ngày nhập</th><th>NCC</th><th className="text-right">Còn / Nhập</th><th className="text-right">Đơn giá</th><th>Hạn</th></tr></thead>
            <tbody className="divide-y">
              {batches.map((b) => <tr key={b.id}><td className="py-1.5">{b.received_at.slice(0, 16)}</td><td>{b.supplier || '-'}</td><td className="text-right">{b.qty_left} / {b.qty_in}</td><td className="text-right">{money(b.unit_cost)}</td><td>{b.expiry_date || '-'}</td></tr>)}
            </tbody>
          </table>
        )}
      </Modal>
    </div>
  );
}
