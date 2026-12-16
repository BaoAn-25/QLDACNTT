import { useEffect, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, CreditCard, Download, DollarSign, TrendingUp } from 'lucide-react';
import { api, money } from '../../lib/api';
import { toast } from '../../stores/useToastStore';

const PERIODS = [
  { key: 'hom_nay', label: 'Hôm nay' },
  { key: 'hom_qua', label: 'Hôm qua' },
  { key: '7_ngay', label: '7 ngày' },
  { key: '30_ngay', label: '30 ngày' },
];

export function OverviewTab() {
  const [per, setPer] = useState('hom_nay');
  const [summary, setSummary] = useState<any>(null);
  const [days, setDays] = useState<any[]>([]);
  const [hours, setHours] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any>({ low: [], expiring: [], margin: [] });

  useEffect(() => {
    Promise.all([
      api(`/api/reports/summary?period=${per}`),
      api('/api/reports/by-day?days=7'),
      api(`/api/reports/by-item?period=${per}`),
      api('/api/reports/alerts'),
      api('/api/reports/by-hour?period=7_ngay'),
    ])
      .then(([s, d, it, al, h]) => {
        setSummary(s);
        setDays(d.map((x: any) => ({ ...x, label: `${x.date.slice(8)}/${x.date.slice(5, 7)}`, profit: x.revenue - x.cost })));
        setItems(it);
        setAlerts(al);
        setHours(h.map((x: any) => ({ ...x, label: `${x.hour}h` })));
      })
      .catch((e) => toast(e.message, true));
  }, [per]);

  if (!summary) return <div className="py-12 text-center text-sm text-espresso-400">Đang tải số liệu thực tế...</div>;

  const alertCount = alerts.low.length + alerts.expiring.length + alerts.margin.length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              onClick={() => setPer(p.key)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                per === p.key ? 'bg-espresso-800 text-white shadow-sm' : 'bg-white border border-espresso-200 text-espresso-700 hover:bg-espresso-100'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <a
          href={`/api/reports/export.csv?period=${per}`}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-caramel-500 hover:bg-caramel-600 text-white text-xs font-bold shadow-sm"
        >
          <Download className="w-3.5 h-3.5" /> Xuất CSV
        </a>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-espresso-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-espresso-500">
            <span>Doanh thu</span>
            <span className="p-2 rounded-xl bg-espresso-100 text-espresso-800"><DollarSign className="w-4 h-4" /></span>
          </div>
          <div className="text-2xl font-extrabold text-espresso-900 mt-1">{money(summary.revenue)}</div>
          <div className="text-xs text-espresso-500 mt-1">{summary.orders} đơn · TB {money(summary.avg_order)}/đơn</div>
        </div>

        <div className="bg-white rounded-2xl border border-espresso-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-espresso-500">
            <span>Lãi gộp</span>
            <span className="p-2 rounded-xl bg-emerald-50 text-emerald-700"><TrendingUp className="w-4 h-4" /></span>
          </div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">{money(summary.gross_profit)}</div>
          <div className="text-xs text-espresso-500 mt-1">Biên lãi {summary.margin_pct}% · vốn {money(summary.cost)}</div>
        </div>

        <div className="bg-white rounded-2xl border border-espresso-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-espresso-500">
            <span>Tiền mặt / Chuyển khoản</span>
            <span className="p-2 rounded-xl bg-blue-50 text-blue-700"><CreditCard className="w-4 h-4" /></span>
          </div>
          <div className="text-lg font-extrabold text-espresso-900 mt-2">{money(summary.cash)} / {money(summary.qr)}</div>
          <div className="text-xs text-espresso-500 mt-1">{summary.items_sold} ly đã bán</div>
        </div>

        <div className="bg-white rounded-2xl border border-espresso-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-espresso-500">
            <span>Cảnh báo vận hành</span>
            <span className={`p-2 rounded-xl ${alertCount ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>
          <div className={`text-2xl font-extrabold mt-1 ${alertCount ? 'text-red-600' : 'text-emerald-700'}`}>{alertCount}</div>
          <div className="text-xs text-espresso-500 mt-1">{alerts.low.length} sắp hết · {alerts.expiring.length} hạn dùng · {alerts.margin.length} biên lãi</div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-espresso-200 p-5 shadow-sm">
          <h3 className="font-bold text-sm text-espresso-900 mb-4">Doanh thu &amp; Lãi gộp 7 ngày gần nhất</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={days}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#c86d2d" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#c86d2d" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#efe7dc" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#756358' }} />
                <YAxis tick={{ fontSize: 11, fill: '#756358' }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(val: any) => money(val)} />
                <Area type="monotone" dataKey="revenue" name="Doanh thu" stroke="#c86d2d" strokeWidth={2.5} fill="url(#revGrad)" />
                <Area type="monotone" dataKey="profit" name="Lãi gộp" stroke="#15803d" strokeWidth={2} fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-espresso-200 p-5 shadow-sm">
          <h3 className="font-bold text-sm text-espresso-900 mb-4">Khung giờ cao điểm (7 ngày)</h3>
          <div className="h-60">
            {hours.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hours}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#efe7dc" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#756358' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#756358' }} />
                  <Tooltip />
                  <Bar dataKey="orders" name="Số đơn" fill="#4a2511" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-espresso-400">Chưa có giao dịch thực tế</div>
            )}
          </div>
        </div>
      </div>

      {/* Top items + Alerts */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-espresso-200 p-5 shadow-sm">
          <h3 className="font-bold text-sm text-espresso-900 mb-3">Top món theo doanh thu</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-espresso-500 border-b border-espresso-200">
                  <th className="py-2">Món</th><th className="text-right">SL</th><th className="text-right">Doanh thu</th><th className="text-right">Biên lãi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-espresso-100">
                {items.slice(0, 8).map((i, idx) => (
                  <tr key={idx}>
                    <td className="py-2 font-semibold">{i.name} <span className="text-xs px-1.5 py-0.5 rounded bg-espresso-100">{i.size}</span></td>
                    <td className="text-right">{i.qty}</td>
                    <td className="text-right font-bold">{money(i.revenue)}</td>
                    <td className="text-right">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${i.margin_pct < 60 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                        {i.margin_pct}%
                      </span>
                    </td>
                  </tr>
                ))}
                {items.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-xs text-espresso-400">Chưa có đơn hàng thực tế</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-espresso-200 p-5 shadow-sm">
          <h3 className="font-bold text-sm text-espresso-900 mb-3">Chi tiết cảnh báo</h3>
          <div className="space-y-2 text-xs">
            {alerts.low.map((x: any, i: number) => (
              <div key={`l${i}`} className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-900">
                <b className="mr-1">[Sắp hết]</b> {x.name}: còn {x.stock} {x.unit} (tối thiểu {x.min_stock})
              </div>
            ))}
            {alerts.expiring.map((x: any, i: number) => (
              <div key={`e${i}`} className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                <b className="mr-1">[{x.expired ? 'Đã hết hạn' : 'Sắp hết hạn'}]</b> {x.name}: {x.qty} {x.unit}, hạn {x.next_expiry}
              </div>
            ))}
            {alerts.margin.map((x: any, i: number) => (
              <div key={`m${i}`} className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                <b className="mr-1">[Biên lãi thấp]</b> {x.name} {x.size}: {x.margin_pct}% (ngưỡng {x.threshold_pct}%)
              </div>
            ))}
            {alertCount === 0 && <div className="py-6 text-center text-espresso-400">Mọi chỉ số đều ổn định</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
