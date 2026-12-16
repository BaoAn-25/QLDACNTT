import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Clock, Play, QrCode, Store } from 'lucide-react';
import { api } from '../lib/api';
import { toast } from '../stores/useToastStore';
import { TopNav } from '../components/ui/TopNav';
import type { Order } from '../types';

export function BarPage() {
  const [queue, setQueue] = useState<Order[]>([]);
  const [done, setDone] = useState<Order[]>([]);

  const load = async () => {
    try {
      const qs = await api<Order[]>('/api/bar');
      setQueue(qs);
    } catch (e: any) {
      toast(e.message, true);
    }
  };

  useEffect(() => {
    load();
    const es = new EventSource('/api/events');
    es.addEventListener('order', () => load());
    return () => es.close();
  }, []);

  const advance = async (id: number, next: 'DANG_LAM' | 'XONG') => {
    try {
      const r = await api<Order>(`/api/orders/${id}/prep`, { body: { prep: next } });
      if (next === 'XONG') {
        setDone((d) => [r, ...d].slice(0, 10));
      }
      load();
    } catch (e: any) {
      toast(e.message, true);
    }
  };

  const cols = [
    { title: 'Chờ pha chế', badgeClass: 'bg-amber-100 text-amber-800', list: queue.filter((o) => o.prep_status === 'MOI'), next: 'DANG_LAM' as const, btnLabel: 'Bắt đầu làm', icon: <Clock className="w-4 h-4 text-amber-600" /> },
    { title: 'Đang thực hiện', badgeClass: 'bg-blue-100 text-blue-800', list: queue.filter((o) => o.prep_status === 'DANG_LAM'), next: 'XONG' as const, btnLabel: 'Hoàn tất pha chế', icon: <Play className="w-4 h-4 text-blue-600" /> },
    { title: 'Đã xong gần đây', badgeClass: 'bg-emerald-100 text-emerald-800', list: done, next: null, btnLabel: '', icon: <CheckCircle2 className="w-4 h-4 text-emerald-600" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-espresso-50">
      <TopNav />
      <main className="flex-1 grid md:grid-cols-3 gap-4 p-5 max-w-[1600px] w-full mx-auto">
        {cols.map((col) => (
          <div key={col.title} className="bg-espresso-100/80 rounded-2xl p-4 border border-espresso-200/80 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 font-bold text-espresso-900">
                {col.icon}
                <span>{col.title}</span>
              </div>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${col.badgeClass}`}>{col.list.length}</span>
            </div>

            <div className="space-y-3 flex-1">
              <AnimatePresence>
                {col.list.map((o) => (
                  <motion.div
                    layout
                    key={o.id}
                    initial={{ opacity: 0, y: 12, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.94 }}
                    className={`bg-white rounded-xl p-4 shadow-sm border border-espresso-200 border-l-4 ${
                      o.source === 'QR_BAN' ? 'border-l-blue-600' : 'border-l-caramel-500'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="font-extrabold text-espresso-900">
                        {o.code} · {o.table_no ? `Bàn ${o.table_no}` : 'Mang về'}
                      </span>
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        o.source === 'QR_BAN' ? 'bg-blue-50 text-blue-700' : 'bg-espresso-100 text-espresso-700'
                      }`}>
                        {o.source === 'QR_BAN' ? <QrCode className="w-3 h-3" /> : <Store className="w-3 h-3" />}
                        {o.source === 'QR_BAN' ? 'QR Bàn' : 'Tại quầy'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs mb-2.5">
                      <span className={`px-2 py-0.5 rounded-full font-bold ${
                        o.status === 'DA_THANH_TOAN' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {o.status === 'DA_THANH_TOAN' ? 'Đã thu tiền' : 'Chờ thu tiền'}
                      </span>
                      <span className="text-espresso-400 font-medium">{o.created_at.slice(11, 16)}</span>
                    </div>

                    <ul className="space-y-1.5 text-sm border-t border-espresso-100 pt-2">
                      {o.items.map((it, idx) => (
                        <li key={idx}>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-espresso-900">{it.qty}× {it.name}</span>
                            <span className="px-1.5 py-0.5 rounded bg-espresso-100 text-espresso-700 text-[11px] font-bold">{it.size}</span>
                          </div>
                          {it.note && <div className="text-xs text-amber-700 italic pl-2">↳ {it.note}</div>}
                        </li>
                      ))}
                    </ul>

                    {o.note && (
                      <div className="mt-2.5 p-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                        <b>Ghi chú:</b> {o.note}
                      </div>
                    )}

                    {col.next && (
                      <motion.button
                        whileTap={{ scale: 0.97 }}
                        onClick={() => advance(o.id, col.next!)}
                        className={`w-full mt-3 py-2 rounded-xl text-xs font-bold text-white shadow-sm ${
                          col.next === 'XONG' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-espresso-800 hover:bg-espresso-900'
                        }`}
                      >
                        {col.btnLabel}
                      </motion.button>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
              {col.list.length === 0 && (
                <div className="text-center py-10 text-xs text-espresso-400">Chưa có đơn trong cột này</div>
              )}
            </div>
          </div>
        ))}
      </main>
    </div>
  );
}
