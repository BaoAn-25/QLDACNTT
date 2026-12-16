import { useEffect, useState } from 'react';
import { Edit2, Plus, Trash2 } from 'lucide-react';
import { api, FALLBACK_IMG, money } from '../../lib/api';
import { toast } from '../../stores/useToastStore';
import { Modal } from '../ui/Modal';
import type { Ingredient, MenuItem, RecipeLine } from '../../types';

export function MenuTab() {
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [ings, setIngs] = useState<Ingredient[]>([]);
  const [imgs, setImgs] = useState<string[]>([]);

  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Cà phê');
  const [desc, setDesc] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [active, setActive] = useState(true);
  const [sizes, setSizes] = useState<{ size: string; price: number }[]>([{ size: 'M', price: 30000 }, { size: 'L', price: 36000 }]);
  const [recipes, setRecipes] = useState<Record<string, RecipeLine[]>>({});

  const load = async () => {
    const [m, i, im] = await Promise.all([
      api<MenuItem[]>('/api/menu?all=1'),
      api<Ingredient[]>('/api/ingredients'),
      api<string[]>('/api/images/menu'),
    ]);
    setMenu(m); setIngs(i); setImgs(im);
  };

  useEffect(() => { load().catch((e) => toast(e.message, true)); }, []);

  const openModal = async (m?: MenuItem) => {
    if (m) {
      setEditId(m.id); setName(m.name); setCategory(m.category); setDesc(m.description || '');
      setImageUrl(m.image_url || imgs[0] || FALLBACK_IMG); setActive(!!m.active);
      setSizes(m.sizes.map((s) => ({ size: s.size, price: s.price })));
      const rec: Record<string, RecipeLine[]> = {};
      for (const s of m.sizes) {
        rec[s.size] = await api<RecipeLine[]>(`/api/menu/${m.id}/recipe?size=${s.size}`);
      }
      setRecipes(rec);
    } else {
      setEditId(null); setName(''); setCategory('Cà phê'); setDesc('');
      setImageUrl(imgs[0] || FALLBACK_IMG); setActive(true);
      setSizes([{ size: 'M', price: 30000 }, { size: 'L', price: 36000 }]);
      setRecipes({ M: [], L: [] });
    }
    setOpen(true);
  };

  const save = async () => {
    try {
      await api('/api/menu', {
        body: {
          id: editId, name, category, description: desc, image_url: imageUrl, active, sizes,
          recipes: Object.fromEntries(
            Object.entries(recipes).map(([sz, lines]) => [sz, lines.filter((l) => l.ingredient_id && l.qty > 0)])
          ),
        },
      });
      setOpen(false);
      toast('Đã lưu món & công thức');
      load();
    } catch (e: any) { toast(e.message, true); }
  };

  const del = async (id: number) => {
    if (!confirm('Xóa món này khỏi thực đơn?')) return;
    try {
      const r = await api<{ soft: boolean }>(`/api/menu/${id}`, { method: 'DELETE' });
      toast(r.soft ? 'Món đã có đơn nên chuyển sang Ngừng bán' : 'Đã xóa món');
      load();
    } catch (e: any) { toast(e.message, true); }
  };

  return (
    <div className="bg-white rounded-2xl border border-espresso-200 p-5 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-extrabold text-espresso-900">Thực đơn &amp; Công thức ({menu.length} món)</h2>
        <button onClick={() => openModal()} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-caramel-500 hover:bg-caramel-600 text-white text-xs font-bold">
          <Plus className="w-4 h-4" /> Thêm món mới
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-espresso-500 bg-espresso-50 border-b border-espresso-200">
              <th className="p-3">Ảnh</th><th className="p-3">Tên món</th><th className="p-3">Nhóm</th><th className="p-3">Size · Giá · Vốn · Biên lãi</th><th className="p-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-espresso-100">
            {menu.map((m) => (
              <tr key={m.id} className="hover:bg-espresso-50/50">
                <td className="p-3 w-20">
                  <img src={m.image_url || FALLBACK_IMG} alt={m.name} onError={(e) => { (e.currentTarget as HTMLImageElement).src = FALLBACK_IMG; }} className="w-14 h-14 rounded-xl object-cover border border-espresso-200" />
                </td>
                <td className="p-3">
                  <div className="font-bold text-espresso-900">
                    {m.name} {!m.active && <span className="ml-1 px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[11px]">Ngừng bán</span>}
                  </div>
                  <div className="text-xs text-espresso-500">{m.description}</div>
                </td>
                <td className="p-3"><span className="px-2.5 py-1 rounded-full bg-espresso-100 text-espresso-800 text-xs font-bold">{m.category}</span></td>
                <td className="p-3 text-xs space-y-1">
                  {m.sizes.map((s) => (
                    <div key={s.size}>
                      <b>{s.size}</b>: {money(s.price)} · vốn {money(s.cost)} ·{' '}
                      <span className={`px-1.5 py-0.5 rounded-full font-bold ${(s.margin || 0) < 62 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                        {s.margin}%
                      </span>
                    </div>
                  ))}
                </td>
                <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                  <button onClick={() => openModal(m)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-espresso-200 text-xs font-bold hover:bg-espresso-100">
                    <Edit2 className="w-3.5 h-3.5" /> Sửa
                  </button>
                  <button onClick={() => del(m.id)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold">
                    <Trash2 className="w-3.5 h-3.5" /> Xóa
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={editId ? `Sửa: ${name}` : 'Thêm món mới'} maxWidth="max-w-2xl">
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="block text-xs font-bold text-espresso-600 mb-1">Tên món</label><input value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-espresso-200" /></div>
            <div><label className="block text-xs font-bold text-espresso-600 mb-1">Nhóm</label><input value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-espresso-200" /></div>
          </div>
          <div><label className="block text-xs font-bold text-espresso-600 mb-1">Mô tả ngắn</label><input value={desc} onChange={(e) => setDesc(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-espresso-200" /></div>
          <div className="grid grid-cols-[80px_1fr] gap-3 items-center">
            <img src={imageUrl || FALLBACK_IMG} alt="Preview" className="w-20 h-16 rounded-xl object-cover border border-espresso-200" />
            <div className="space-y-1.5">
              <select value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} className="w-full px-3 py-1.5 rounded-xl border border-espresso-200 text-xs">
                {imgs.map((u) => <option key={u} value={u}>{u.split('/').pop()}</option>)}
              </select>
              <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="URL ảnh..." className="w-full px-3 py-1.5 rounded-xl border border-espresso-200 text-xs" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Đang bán</label>

          {sizes.map((s, si) => (
            <div key={s.size} className="p-3 rounded-xl bg-espresso-50 border border-espresso-200 space-y-2">
              <div className="flex items-center gap-3">
                <b className="text-xs">Size {s.size}</b>
                <input
                  type="number"
                  step={1000}
                  value={s.price}
                  onChange={(e) => setSizes((prev) => prev.map((x, i) => (i === si ? { ...x, price: Number(e.target.value) } : x)))}
                  className="px-3 py-1 rounded-lg border border-espresso-200 text-xs w-36 bg-white"
                />
              </div>
              <div className="space-y-1.5">
                {(recipes[s.size] || []).map((r, ri) => (
                  <div key={ri} className="flex gap-2">
                    <select
                      value={r.ingredient_id}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setRecipes((prev) => ({
                          ...prev,
                          [s.size]: prev[s.size].map((x, idx) => (idx === ri ? { ...x, ingredient_id: val } : x)),
                        }));
                      }}
                      className="flex-1 px-2.5 py-1 rounded-lg border border-espresso-200 text-xs bg-white"
                    >
                      {ings.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
                    </select>
                    <input
                      type="number"
                      step={0.1}
                      value={r.qty}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setRecipes((prev) => ({
                          ...prev,
                          [s.size]: prev[s.size].map((x, idx) => (idx === ri ? { ...x, qty: val } : x)),
                        }));
                      }}
                      className="w-24 px-2.5 py-1 rounded-lg border border-espresso-200 text-xs bg-white"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setRecipes((prev) => ({
                      ...prev,
                      [s.size]: [...(prev[s.size] || []), { ingredient_id: ings[0]?.id || 1, qty: 1 }],
                    }))
                  }
                  className="px-2.5 py-1 rounded-lg border border-espresso-200 bg-white text-xs font-bold"
                >+ nguyên liệu</button>
              </div>
            </div>
          ))}
          <button onClick={save} className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm">Lưu món &amp; Công thức</button>
        </div>
      </Modal>
    </div>
  );
}
