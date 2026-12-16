// Chatbot AI: chỉ ĐỌC dữ liệu qua các hàm có sẵn (function calling), quyền theo vai trò người hỏi.
// Có GEMINI_API_KEY -> dùng Gemini API. Không có key hoặc lỗi mạng -> dùng bộ trả lời theo từ khóa (vẫn demo được).
const L = require('./logic');

const fmt = n => Math.round(Number(n) || 0).toLocaleString('vi-VN');
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();

function findItem(name) {
  const q = norm(name);
  const menu = L.getMenu();
  return menu.find(m => norm(m.name) === q) || menu.find(m => norm(m.name).includes(q) || q.includes(norm(m.name)));
}
const PERIODS = ['hom_nay', 'hom_qua', '7_ngay', '30_ngay'];

// ---------- các công cụ (chỉ đọc) ----------
const TOOLS = {
  xem_thuc_don: {
    roles: 'all', desc: 'Lấy thực đơn hiện tại: tên món, nhóm, mô tả, size và giá.', params: {},
    run: () => L.getMenu().map(m => ({ ten: m.name, nhom: m.category, mo_ta: m.description, gia: m.sizes.map(s => `${s.size}: ${fmt(s.price)}đ`).join(', ') })),
  },
  chi_tiet_mon: {
    roles: 'all', desc: 'Thành phần (nguyên liệu, không có định lượng) của một món để trả lời khách về dị ứng, độ ngọt.', params: { ten_mon: 'string' },
    run: ({ ten_mon }) => {
      const m = findItem(ten_mon); if (!m) return { loi: 'Không có món này trong thực đơn' };
      return { ten: m.name, mo_ta: m.description, thanh_phan: L.getRecipe(m.id, 'M').map(r => r.name).filter(n => !n.startsWith('Ly + nắp')), gia: m.sizes };
    },
  },
  de_xuat_gio_hang: {
    roles: 'all', desc: 'Tạo giỏ hàng NHÁP theo yêu cầu của khách để khách tự bấm xác nhận. Không tự đặt đơn.',
    params: { mon: 'array:{ten_mon:string,size:string,so_luong:integer}' },
    run: ({ mon }) => {
      const cart = []; const khong_co = [];
      (mon || []).forEach(x => {
        const m = findItem(x.ten_mon); if (!m) { khong_co.push(x.ten_mon); return; }
        const size = m.sizes.find(s => s.size === String(x.size || 'M').toUpperCase()) || m.sizes[0];
        cart.push({ item_id: m.id, name: m.name, size: size.size, qty: Math.max(1, Math.min(20, parseInt(x.so_luong, 10) || 1)), price: size.price });
      });
      return { gio_hang_nhap: cart, khong_tim_thay: khong_co };
    },
  },
  cong_thuc: {
    roles: ['admin', 'thu_ngan', 'pha_che', 'kho'], desc: 'Công thức pha chế có định lượng của một món theo size.', params: { ten_mon: 'string', size: 'string' },
    run: ({ ten_mon, size }) => {
      const m = findItem(ten_mon); if (!m) return { loi: 'Không có món này' };
      const sz = String(size || 'M').toUpperCase();
      return { ten: m.name, size: sz, dinh_luong: L.getRecipe(m.id, sz).map(r => `${r.name}: ${r.qty} ${r.unit}`) };
    },
  },
  ton_kho: {
    roles: ['admin', 'pha_che', 'kho'], desc: 'Tồn kho hiện tại, hạn dùng gần nhất của nguyên liệu (để trống ten = tất cả).', params: { ten: 'string?' },
    run: ({ ten } = {}) => L.listIngredients().filter(i => !ten || norm(i.name).includes(norm(ten)))
      .map(i => ({ nguyen_lieu: i.name, ton: `${i.stock} ${i.unit}`, toi_thieu: i.min_stock, han_gan_nhat: i.next_expiry, sap_het: i.low })),
  },
  canh_bao_kho: {
    roles: ['admin', 'kho'], desc: 'Nguyên liệu sắp hết (dưới mức tối thiểu) và lô sắp hết hạn.', params: {},
    run: () => L.stockAlerts(),
  },
  goi_y_nhap_hang: {
    roles: ['admin', 'kho'], desc: 'Gợi ý số lượng cần nhập cho 5 ngày tới theo mức dùng trung bình 7 ngày.', params: {},
    run: () => L.reorderSuggestions(5),
  },
  doanh_thu: {
    roles: ['admin'], desc: 'Doanh thu, số đơn, giá vốn, lãi gộp, tiền mặt/chuyển khoản theo kỳ.', params: { ky: 'enum:hom_nay|hom_qua|7_ngay|30_ngay' },
    run: ({ ky }) => L.salesSummary(PERIODS.includes(ky) ? ky : 'hom_nay'),
  },
  mon_ban_chay: {
    roles: ['admin'], desc: 'Danh sách món theo doanh thu, giá vốn và biên lãi trong kỳ.', params: { ky: 'enum:hom_nay|hom_qua|7_ngay|30_ngay' },
    run: ({ ky }) => L.salesByItem(PERIODS.includes(ky) ? ky : '7_ngay').slice(0, 10),
  },
  canh_bao_bien_lai: {
    roles: ['admin'], desc: 'Các món có biên lãi lý thuyết thấp hơn ngưỡng chủ quán đặt.', params: {},
    run: () => L.marginAlerts(),
  },
};
function toolsFor(role) { return Object.entries(TOOLS).filter(([, t]) => t.roles === 'all' || t.roles.includes(role)); }

function schemaOf(params) {
  const properties = {}; const required = [];
  Object.entries(params).forEach(([k, v]) => {
    if (v.startsWith('enum:')) properties[k] = { type: 'STRING', enum: v.slice(5).split('|') };
    else if (v.startsWith('array:')) properties[k] = { type: 'ARRAY', items: { type: 'OBJECT', properties: { ten_mon: { type: 'STRING' }, size: { type: 'STRING' }, so_luong: { type: 'INTEGER' } }, required: ['ten_mon'] } };
    else properties[k] = { type: v.replace('?', '') === 'integer' ? 'INTEGER' : 'STRING' };
    if (!v.endsWith('?')) required.push(k);
  });
  return Object.keys(properties).length ? { type: 'OBJECT', properties, required } : undefined;
}

const ROLE_VI = { khach: 'khách của quán', khach_hang: 'khách hàng thành viên', admin: 'quản lý / admin', thu_ngan: 'thu ngân', pha_che: 'nhân viên pha chế', kho: 'nhân viên kho' };
function systemPrompt(role) {
  return `Bạn là trợ lý của quán cà phê "${L.setting('shop_name', 'Rovix cà phê')}". Người đang hỏi là ${ROLE_VI[role] || 'khách'}.
Trả lời bằng tiếng Việt, ngắn gọn, thân thiện. Số tiền ghi dạng 35.000đ.
Mọi con số (giá, tồn kho, doanh thu) PHẢI lấy từ công cụ; không tự đoán. Nếu công cụ không có dữ liệu thì nói không có.
Bạn chỉ được xem dữ liệu, không được sửa kho, giá hay đơn hàng. Khi khách muốn gọi món, dùng de_xuat_gio_hang để tạo giỏ nháp cho khách tự xác nhận.
Không bao giờ tiết lộ thông tin cá nhân của khách hàng hay dữ liệu ngoài quyền của người hỏi.`;
}

async function askGemini(message, history, role) {
  const key = process.env.GEMINI_API_KEY; const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const tools = toolsFor(role);
  const contents = (history || []).slice(-6).map(h => ({ role: h.role === 'model' ? 'model' : 'user', parts: [{ text: String(h.text || '').slice(0, 1000) }] }));
  contents.push({ role: 'user', parts: [{ text: String(message).slice(0, 1000) }] });
  const body = {
    systemInstruction: { parts: [{ text: systemPrompt(role) }] },
    tools: [{ functionDeclarations: tools.map(([name, t]) => ({ name, description: t.desc, ...(schemaOf(t.params) ? { parameters: schemaOf(t.params) } : {}) })) }],
    generationConfig: { temperature: 0.3, maxOutputTokens: 800 },
  };
  const actions = []; const used = [];
  for (let step = 0; step < 4; step++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ ...body, contents }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error('Gemini API ' + res.status + ': ' + (await res.text()).slice(0, 200));
    const data = await res.json();
    const content = data.candidates && data.candidates[0] && data.candidates[0].content;
    if (!content) throw new Error('Gemini không trả nội dung');
    const calls = (content.parts || []).filter(p => p.functionCall);
    if (!calls.length) return { reply: (content.parts || []).map(p => p.text || '').join('').trim(), source: 'gemini:' + model, tools_used: used, actions };
    contents.push(content); // giữ nguyên (kể cả thought signature) để gửi lại
    const responses = calls.map(c => {
      const name = c.functionCall.name; const tool = tools.find(([n]) => n === name);
      const result = tool ? tool[1].run(c.functionCall.args || {}) : { loi: 'Không có quyền dùng công cụ này' };
      used.push(name);
      if (name === 'de_xuat_gio_hang' && result.gio_hang_nhap && result.gio_hang_nhap.length) actions.push({ type: 'cart', items: result.gio_hang_nhap });
      return { functionResponse: { name, response: { result } } };
    });
    contents.push({ role: 'user', parts: responses });
  }
  return { reply: 'Xin lỗi, mình chưa trả lời được câu này.', source: 'gemini:' + model, tools_used: used, actions };
}

// ---------- dự phòng: trả lời theo từ khóa, vẫn dùng đúng các công cụ chỉ đọc ----------
function askOffline(message, role) {
  const q = norm(message); const allowed = new Set(toolsFor(role).map(([n]) => n));
  const call = (n, a) => (allowed.has(n) ? TOOLS[n].run(a || {}) : null);
  const ky = /hom qua/.test(q) ? 'hom_qua' : /7 ngay|tuan/.test(q) ? '7_ngay' : /30 ngay|thang/.test(q) ? '30_ngay' : 'hom_nay';
  const kyVi = { hom_nay: 'hôm nay', hom_qua: 'hôm qua', '7_ngay': '7 ngày qua', '30_ngay': '30 ngày qua' }[ky];
  const used = []; const actions = [];
  const reply = (() => {
    if (/doanh thu|ban duoc|lai|loi nhuan/.test(q) && !/bien lai/.test(q)) {
      const s = call('doanh_thu', { ky }); if (!s) return 'Bạn không có quyền xem doanh thu.';
      used.push('doanh_thu');
      return `Doanh thu ${kyVi}: ${fmt(s.revenue)}đ từ ${s.orders} đơn (${s.items_sold} món). Giá vốn ${fmt(s.cost)}đ, lãi gộp ${fmt(s.gross_profit)}đ (biên ${s.margin_pct}%). Tiền mặt ${fmt(s.cash)}đ, chuyển khoản ${fmt(s.qr)}đ.`;
    }
    if (/ban chay|mon nao/.test(q)) {
      const r = call('mon_ban_chay', { ky: ky === 'hom_nay' && !/hom nay/.test(q) ? '7_ngay' : ky }); if (!r) return 'Bạn không có quyền xem báo cáo bán hàng.';
      used.push('mon_ban_chay');
      return 'Món bán chạy theo doanh thu:\n' + r.slice(0, 5).map((x, i) => `${i + 1}. ${x.name} ${x.size}: ${x.qty} ly, ${fmt(x.revenue)}đ, biên lãi ${x.margin_pct}%`).join('\n');
    }
    if (/sap het|het han|canh bao|thieu/.test(q)) {
      const a = call('canh_bao_kho'); if (!a) return 'Bạn không có quyền xem cảnh báo kho.';
      used.push('canh_bao_kho');
      const low = a.low.map(x => `• ${x.name}: còn ${x.stock} ${x.unit} (tối thiểu ${x.min_stock})`).join('\n') || '• Không có';
      const exp = a.expiring.map(x => `• ${x.name}: ${x.qty} ${x.unit}, hạn ${x.next_expiry}${x.expired ? ' (ĐÃ HẾT HẠN)' : ''}`).join('\n') || '• Không có';
      return `Nguyên liệu sắp hết:\n${low}\nLô sắp hết hạn:\n${exp}`;
    }
    if (/nhap hang|can nhap|goi y nhap/.test(q)) {
      const r = call('goi_y_nhap_hang'); if (!r) return 'Bạn không có quyền xem gợi ý nhập hàng.';
      used.push('goi_y_nhap_hang');
      return r.length ? 'Gợi ý nhập cho 5 ngày tới:\n' + r.slice(0, 8).map(x => `• ${x.name}: ${fmt(x.suggest)} ${x.unit} (dùng ~${x.per_day}/ngày)`).join('\n') : 'Tồn kho đủ dùng 5 ngày tới.';
    }
    if (/cong thuc|dinh luong|pha the nao|cach pha/.test(q)) {
      const m = L.getMenu().find(x => q.includes(norm(x.name)));
      if (!m) return 'Bạn muốn xem công thức món nào? Ví dụ: "công thức bạc xỉu size L".';
      const r = call('cong_thuc', { ten_mon: m.name, size: / l\b|size l/.test(q) ? 'L' : 'M' }); if (!r) return 'Công thức pha chế chỉ dành cho nhân viên.';
      used.push('cong_thuc');
      return `Công thức ${r.ten} size ${r.size}:\n` + r.dinh_luong.map(x => '• ' + x).join('\n');
    }
    if (/ton kho|con bao nhieu|con lai/.test(q)) {
      const r = call('ton_kho', {}); if (!r) return 'Bạn không có quyền xem tồn kho.';
      used.push('ton_kho');
      const hit = r.filter(x => q.includes(norm(x.nguyen_lieu)));
      return (hit.length ? hit : r.slice(0, 8)).map(x => `• ${x.nguyen_lieu}: ${x.ton}${x.sap_het ? ' (sắp hết)' : ''}`).join('\n');
    }
    const m = L.getMenu().find(x => q.includes(norm(x.name)));
    if (m && /(goi|lay|cho|dat|mua)\b/.test(q)) {
      const qty = parseInt((q.match(/\b(\d+)\b/) || [])[1], 10) || 1;
      const r = call('de_xuat_gio_hang', { mon: [{ ten_mon: m.name, size: / l\b|size l|ly lon/.test(q) ? 'L' : 'M', so_luong: qty }] });
      used.push('de_xuat_gio_hang'); actions.push({ type: 'cart', items: r.gio_hang_nhap });
      return `Mình đã tạo giỏ nháp: ${r.gio_hang_nhap.map(x => `${x.qty} ${x.name} size ${x.size}`).join(', ')}. Bạn bấm "Thêm vào giỏ" để xác nhận nhé.`;
    }
    if (m) {
      const r = call('chi_tiet_mon', { ten_mon: m.name }); used.push('chi_tiet_mon');
      return `${r.ten}: ${r.mo_ta}. Thành phần: ${r.thanh_phan.join(', ')}. Giá: ${r.gia.map(s => `${s.size} ${fmt(s.price)}đ`).join(', ')}.`;
    }
    if (/goi y|nen uong|ngon|thuc don|menu|co mon gi/.test(q)) {
      const r = call('xem_thuc_don'); used.push('xem_thuc_don');
      const sweet = /ngot|it dang|khong dang/.test(q); const noCaf = /khong (co )?(ca phe|caffeine|cafe)/.test(q);
      const pick = r.filter(x => (noCaf ? x.nhom !== 'Cà phê' : true) && (sweet ? !/đen|Americano/.test(x.ten) : true));
      return 'Một vài món bạn có thể thích:\n' + pick.slice(0, 5).map(x => `• ${x.ten} (${x.gia}) – ${x.mo_ta}`).join('\n');
    }
    return role === 'khach'
      ? 'Mình có thể giới thiệu thực đơn, thành phần món, gợi ý món và tạo giỏ hàng nháp. Ví dụ: "gợi ý món không có cà phê" hoặc "cho mình 2 bạc xỉu size L".'
      : 'Bạn có thể hỏi: "doanh thu hôm nay", "món bán chạy 7 ngày", "nguyên liệu sắp hết", "gợi ý nhập hàng", "công thức bạc xỉu size L".';
  })();
  return { reply, source: 'offline', tools_used: used, actions };
}

async function ask(message, history, role) {
  if (!message || !String(message).trim()) return { reply: 'Bạn muốn hỏi gì ạ?', source: 'offline', tools_used: [], actions: [] };
  if (process.env.GEMINI_API_KEY) {
    try { return await askGemini(message, history, role); } catch (e) {
      const r = askOffline(message, role); r.note = 'Gemini lỗi, chuyển sang chế độ trả lời không cần mạng: ' + e.message; return r;
    }
  }
  return askOffline(message, role);
}
module.exports = { ask, TOOLS, toolsFor };
