// Axiom Coffee – QL10-D: phần mềm bán hàng & quản lý nguyên liệu quán cà phê tích hợp chatbot AI
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ---- đọc file .env (không cần thư viện ngoài) ----
const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) {
  fs.readFileSync(envFile, 'utf8').split(/\r?\n/).forEach(line => {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  });
}

const express = require('express');
const D = require('./src/db');
const L = require('./src/logic');
const bot = require('./src/chatbot');

const app = express();
app.use(express.json({ limit: '200kb' }));
app.use('/images', express.static(path.join(__dirname, 'public', 'images')));
app.use(express.static(path.join(__dirname, 'client', 'dist')));

// ---------------- phiên đăng nhập (lưu SQLite để không mất khi restart) ----------------
const COOKIE = 'axiom_sid';
function readCookie(req) {
  const m = (req.headers.cookie || '').match(new RegExp(COOKIE + '=([a-f0-9]+)'));
  return m ? m[1] : null;
}
function currentUser(req) {
  const sid = readCookie(req);
  if (!sid) return null;
  const s = D.get('SELECT u.id, u.username, u.full_name, u.role, s.exp FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND u.active=1', [sid]);
  if (!s || s.exp < Date.now()) {
    if (s) D.run('DELETE FROM sessions WHERE token=?', [sid]);
    return null;
  }
  return { id: s.id, username: s.username, full_name: s.full_name, phone: s.phone, role: s.role };
}
const STAFF = ['admin', 'thu_ngan', 'pha_che', 'kho'];
const SALES = ['admin', 'thu_ngan'];
const STOCK = ['admin', 'kho'];
const MANAGE = ['admin'];
const ADMIN = ['admin'];
function need(roles) {
  return (req, res, next) => {
    const u = currentUser(req);
    if (!u) return res.status(401).json({ error: 'Chưa đăng nhập' });
    if (!roles.includes(u.role)) return res.status(403).json({ error: 'Vai trò của bạn không có quyền này' });
    req.user = u; next();
  };
}
const h = fn => (req, res) => {
  const fail = e => { if (!res.headersSent) res.status(400).json({ error: e.message }); };
  try {
    const r = fn(req, res);
    if (r && typeof r.then === 'function') r.then(v => { if (!res.headersSent) res.json(v === undefined ? null : v); }, fail);
    else if (!res.headersSent) res.json(r === undefined ? null : r);
  } catch (e) { fail(e); }
};
const maskPhone = p => p.slice(0, 3) + '****' + p.slice(-3);

// ---------------- xác thực ----------------
app.post('/api/login', h((req, res) => {
  const { username, password } = req.body || {};
  const u = D.get('SELECT * FROM users WHERE username=? AND active=1', [String(username || '').trim().toLowerCase()]);
  if (!u || !D.checkPassword(String(password || ''), u.password_hash)) { res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu' }); return; }
  const token = crypto.randomBytes(24).toString('hex');
  const user = { id: u.id, username: u.username, full_name: u.full_name, phone: u.phone, role: u.role };
  D.run('DELETE FROM sessions WHERE exp < ?', [Date.now()]);
  D.run('INSERT INTO sessions(token, user_id, exp) VALUES (?,?,?)', [token, u.id, Date.now() + 12 * 3600 * 1000]);
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=43200`);
  L.audit(u.id, 'DANG_NHAP', u.username);
  return user;
}));
app.post('/api/register', h((req, res) => {
  const { username, password, full_name, phone } = req.body || {};
  const uname = String(username || '').trim().toLowerCase();
  if (!/^[a-z0-9_.]{3,30}$/.test(uname)) throw new Error('Tên đăng nhập 3–30 ký tự chữ thường, số, dấu chấm hoặc gạch dưới');
  if (String(password || '').length < 6) throw new Error('Mật khẩu tối thiểu 6 ký tự');
  if (!full_name || String(full_name).trim().length < 2) throw new Error('Vui lòng nhập họ tên');
  const ph = phone ? String(phone).trim() : null;
  if (ph && !/^0\d{9}$/.test(ph)) throw new Error('Số điện thoại phải gồm 10 số, bắt đầu bằng 0');
  if (D.get('SELECT id FROM users WHERE username=?', [uname])) throw new Error('Tên đăng nhập đã tồn tại');
  const id = D.run('INSERT INTO users(username,password_hash,full_name,phone,role) VALUES (?,?,?,?,?)',
    [uname, D.hashPassword(password), String(full_name).trim(), ph, 'khach_hang']);
  if (ph && !D.get('SELECT id FROM customers WHERE phone=?', [ph])) {
    D.run('INSERT INTO customers(phone,name,consent_at,created_at) VALUES (?,?,?,?)', [ph, String(full_name).trim(), D.nowLocal(), D.nowLocal()]);
  }
  const token = crypto.randomBytes(24).toString('hex');
  D.run('INSERT INTO sessions(token, user_id, exp) VALUES (?,?,?)', [token, id, Date.now() + 12 * 3600 * 1000]);
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=43200`);
  L.audit(id, 'DANG_KY', uname);
  return { id, username: uname, full_name: String(full_name).trim(), phone: ph, role: 'khach_hang' };
}));
app.post('/api/logout', (req, res) => { const sid = readCookie(req); if (sid) D.run('DELETE FROM sessions WHERE token=?', [sid]); res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; Max-Age=0`); res.json({ ok: true }); });
app.get('/api/me', (req, res) => { const u = currentUser(req); if (!u) return res.status(401).json({ error: 'Chưa đăng nhập' }); res.json({ ...u, shop_name: L.setting('shop_name'), ai: !!process.env.GEMINI_API_KEY, demo: process.env.DEMO_MODE !== 'false' }); });

// ---------------- công khai: khách gọi món qua QR tại bàn ----------------
app.get('/api/public/menu', h(() => ({ shop_name: L.setting('shop_name'), menu: L.getMenu(), tables: L.listTables() })));
app.get('/api/public/tables', h(() => L.listTables()));
app.get('/api/public/promotions', h(() => {
  const today = D.todayLocal();
  return L.listPromotions(true).filter(p => (!p.start_date || today >= p.start_date) && (!p.end_date || today <= p.end_date));
}));
app.post('/api/public/promo/check', h(req => L.validatePromo((req.body || {}).code, Number((req.body || {}).subtotal) || 0)));
app.get('/api/public/customer/:phone', h(req => L.lookupCustomer(req.params.phone)));
app.post('/api/public/feedback', h(req => L.createFeedback(req.body || {})));
app.post('/api/public/orders', h(req => {
  const { table_no, items, note, promo_code, customer } = req.body || {};
  if (!table_no || !/^[0-9A-Za-z]{1,4}$/.test(String(table_no))) throw new Error('Mã bàn không hợp lệ');
  const id = L.createOrder({ items, source: 'QR_BAN', table_no: String(table_no), note: note ? String(note).slice(0, 200) : null, promo_code });
  if (customer && customer.phone) L.attachCustomer(id, customer);
  const o = L.getOrder(id); L.emit('order', o);
  return { code: o.code, total: o.total, discount: o.discount, amount_due: o.amount_due };
}));
app.get('/api/public/orders/:code', h(req => {
  const o = L.getOrder(String(req.params.code));
  if (!o || o.source !== 'QR_BAN') throw new Error('Không tìm thấy đơn');
  return { code: o.code, status: o.status, prep_status: o.prep_status, total: o.total, discount: o.discount, amount_due: o.amount_due,
    items: o.items.map(i => ({ name: i.name, size: i.size, qty: i.qty, note: i.note })), qr: o.status === L.STATUS.PENDING ? L.qrInfo(o) : null };
}));
app.post('/api/chat', h(async req => {
  const u = currentUser(req);
  const { message, history } = req.body || {};
  return bot.ask(String(message || '').slice(0, 1000), Array.isArray(history) ? history : [], u ? u.role : 'khach');
}));

// ---------------- webhook SePay: ngân hàng báo có ----------------
app.post('/api/sepay/webhook', h((req, res) => {
  const key = process.env.SEPAY_API_KEY;
  if (key && req.headers.authorization !== 'Apikey ' + key) { res.status(401).json({ success: false }); return; }
  const b = req.body || {};
  const r = L.applyBankTransfer({ sepay_id: b.id, amount: Number(b.transferAmount), content: b.content || b.description, transferType: b.transferType || 'in', raw: b });
  return { success: true, result: r.result };
}));

// ---------------- thời gian thực (màn hình pha chế, thu ngân) ----------------
app.get('/api/events', need(STAFF), (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.write('retry: 3000\n\n');
  const fn = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
  L.listeners.add(fn);
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => { L.listeners.delete(fn); clearInterval(ping); });
});

// ---------------- thực đơn ----------------
app.get('/api/menu', need(STAFF), h(req => L.getMenu({ withCost: MANAGE.includes(req.user.role), includeInactive: req.query.all === '1' })));
app.get('/api/menu/:id/recipe', need(STAFF), h(req => L.getRecipe(Number(req.params.id), String(req.query.size || 'M'))));
app.post('/api/menu', need(ADMIN), h(req => ({ id: L.saveMenuItem(req.body || {}, req.user.id) })));
app.delete('/api/menu/:id', need(ADMIN), h(req => L.deleteMenuItem(Number(req.params.id), req.user.id)));

// ---------------- kho ----------------
app.get('/api/ingredients', need(STAFF), h(() => L.listIngredients()));
app.post('/api/ingredients', need(STOCK), h(req => {
  const { name, unit, min_stock, last_cost } = req.body || {};
  if (!name || !unit) throw new Error('Thiếu tên hoặc đơn vị');
  const id = D.run('INSERT INTO ingredients(name,unit,min_stock,last_cost) VALUES (?,?,?,?)', [name.trim(), unit.trim(), Number(min_stock) || 0, Number(last_cost) || 0]);
  L.audit(req.user.id, 'THEM_NGUYEN_LIEU', name); return { id };
}));
app.put('/api/ingredients/:id', need(STOCK), h(req => { L.updateIngredient(Number(req.params.id), req.body || {}, req.user.id); return { ok: true }; }));
app.delete('/api/ingredients/:id', need(STOCK), h(req => { L.deleteIngredient(Number(req.params.id), req.user.id); return { ok: true }; }));
app.get('/api/ingredients/:id/batches', need(STAFF), h(req => L.listBatches(Number(req.params.id))));
app.get('/api/suppliers', need(STAFF), h(() => D.all('SELECT * FROM suppliers ORDER BY name')));
app.post('/api/suppliers', need(STOCK), h(req => ({ id: L.saveSupplier(req.body || {}, req.user.id) })));
app.put('/api/suppliers/:id', need(STOCK), h(req => ({ id: L.saveSupplier({ ...(req.body || {}), id: Number(req.params.id) }, req.user.id) })));
app.delete('/api/suppliers/:id', need(STOCK), h(req => { L.deleteSupplier(Number(req.params.id), req.user.id); return { ok: true }; }));
app.get('/api/images/menu', need(ADMIN), h(() => {
  const dir = path.join(__dirname, 'public', 'images', 'menu');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => /\.(jpg|jpeg|png|webp)$/i.test(f)).map(f => '/images/menu/' + f);
}));
app.post('/api/stock/receive', need(STOCK), h(req => ({ id: L.receiveBatch({ ...req.body, qty: Number(req.body.qty), unit_cost: Number(req.body.unit_cost) }, req.user.id) })));
app.post('/api/stock/waste', need(STOCK), h(req => L.wasteStock({ ingredient_id: Number(req.body.ingredient_id), qty: Number(req.body.qty), reason: req.body.reason }, req.user.id)));
app.post('/api/stock/stocktake', need(STOCK), h(req => L.stocktake((req.body && req.body.lines) || [], req.user.id)));
app.get('/api/stock/moves', need(STOCK), h(() => D.all(`SELECT m.*, i.name, i.unit FROM stock_moves m JOIN ingredients i ON i.id=m.ingredient_id
  WHERE m.type<>'BAN' ORDER BY m.id DESC LIMIT 100`)));

// ---------------- đơn hàng & thanh toán ----------------
app.post('/api/orders', need(SALES), h(req => {
  const { items, table_no, note, customer, promo_code } = req.body || {};
  const id = L.createOrder({ items, source: 'QUAY', table_no: table_no || null, note: note || null, promo_code: promo_code || null, cashier_id: req.user.id });
  if (customer && customer.phone) L.attachCustomer(id, customer);
  const o = L.getOrder(id); L.emit('order', o); return o;
}));
app.get('/api/orders', need(STAFF), h(req => L.listOrders({ date: req.query.date, status: req.query.status, limit: req.query.limit })));
app.get('/api/orders/:id', need(STAFF), h(req => L.getOrder(Number(req.params.id))));
app.post('/api/orders/:id/customer', need(SALES), h(req => { const c = L.attachCustomer(Number(req.params.id), req.body || {}); return c ? { id: c.id, phone: maskPhone(c.phone), points: c.points } : null; }));
app.post('/api/orders/:id/pay-cash', need(SALES), h(req => L.payCash(Number(req.params.id), req.user.id)));
app.post('/api/orders/:id/cancel', need(SALES), h(req => L.cancelOrder(Number(req.params.id), req.user.id, (req.body || {}).reason)));
app.delete('/api/orders/:id', need(ADMIN), h(req => { L.deleteOrder(Number(req.params.id), req.user.id); return { ok: true }; }));
app.get('/api/orders/:id/qr', need(SALES), h(req => { const o = L.getOrder(Number(req.params.id)); if (!o) throw new Error('Không tìm thấy đơn'); return { order: o, qr: L.qrInfo(o) }; }));
app.post('/api/orders/:id/prep', need(['admin', 'thu_ngan', 'pha_che']), h(req => L.setPrep(Number(req.params.id), (req.body || {}).prep, req.user.id)));
app.get('/api/bar', need(STAFF), h(() => L.barQueue()));
// Giả lập ngân hàng báo có (thay cho SePay Test mode khi chạy trên máy cá nhân)
app.post('/api/demo/bank-transfer', need(SALES), h(req => {
  if (process.env.DEMO_MODE === 'false') throw new Error('Đã tắt chế độ demo');
  const { code, amount } = req.body || {};
  return L.applyBankTransfer({ sepay_id: 'DEMO-' + Date.now(), amount: Number(amount), content: `CT ${code} thanh toan`, transferType: 'in', raw: { demo: true } });
}));
app.get('/api/bank-tx', need(MANAGE), h(() => D.all('SELECT b.id,b.sepay_id,b.amount,b.content,b.result,b.created_at,o.code FROM bank_tx b LEFT JOIN orders o ON o.id=b.order_id ORDER BY b.id DESC LIMIT 50')));

// ---------------- ca làm ----------------
app.get('/api/shift', need(SALES), h(() => { const s = L.currentShift(); return s ? L.shiftSummary(s) : null; }));
app.post('/api/shift/open', need(SALES), h(req => L.openShift(req.user.id, Number((req.body || {}).opening_cash) || 0)));
app.post('/api/shift/close', need(SALES), h(req => L.closeShift(req.user.id, Number((req.body || {}).counted_cash), (req.body || {}).note)));
app.get('/api/shifts', need(MANAGE), h(() => D.all('SELECT s.*, u.full_name FROM shifts s JOIN users u ON u.id=s.user_id ORDER BY s.id DESC LIMIT 20')));

// ---------------- báo cáo ----------------
app.get('/api/reports/summary', need(MANAGE), h(req => L.salesSummary(req.query.period)));
app.get('/api/reports/by-item', need(MANAGE), h(req => L.salesByItem(req.query.period)));
app.get('/api/reports/by-day', need(MANAGE), h(req => L.salesByDay(Number(req.query.days) || 7)));
app.get('/api/reports/by-hour', need(MANAGE), h(req => L.salesByHour(req.query.period)));
app.get('/api/reports/alerts', need(STOCK), h(req => ({ ...L.stockAlerts(), margin: MANAGE.includes(req.user.role) ? L.marginAlerts() : [] })));
app.get('/api/reports/reorder', need(STOCK), h(() => L.reorderSuggestions(5)));
app.get('/api/reports/export.csv', need(MANAGE), (req, res) => {
  const rows = L.salesByItem(req.query.period || '30_ngay');
  const csv = '﻿Món,Size,Số lượng,Doanh thu,Giá vốn,Lãi gộp,Biên lãi %\n' + rows.map(r => [r.name, r.size, r.qty, r.revenue, r.cost, r.profit, r.margin_pct].join(',')).join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', 'attachment; filename="bao-cao-mon.csv"'); res.send(csv);
});

// ---------------- khách hàng, người dùng, cài đặt ----------------
app.get('/api/customers', need(ADMIN), h(() => D.all('SELECT * FROM customers ORDER BY points DESC')));
app.post('/api/customers', need(ADMIN), h(req => ({ id: L.saveCustomer(req.body || {}, req.user.id) })));
app.put('/api/customers/:id', need(ADMIN), h(req => ({ id: L.saveCustomer({ ...(req.body || {}), id: Number(req.params.id) }, req.user.id) })));
app.delete('/api/customers/:id', need(ADMIN), h(req => { L.deleteCustomer(Number(req.params.id), req.user.id); return { ok: true }; }));
app.get('/api/users', need(ADMIN), h(() => D.all('SELECT id,username,full_name,phone,role,active FROM users ORDER BY id')));
app.post('/api/users', need(ADMIN), h(req => {
  const { username, password, full_name, phone, role } = req.body || {};
  if (!/^[a-z0-9_.]{3,30}$/.test(String(username || ''))) throw new Error('Tên đăng nhập 3–30 ký tự a-z, 0-9');
  if (String(password || '').length < 6) throw new Error('Mật khẩu tối thiểu 6 ký tự');
  if (![...STAFF, 'khach_hang'].includes(role)) throw new Error('Vai trò không hợp lệ');
  const id = D.run('INSERT INTO users(username,password_hash,full_name,phone,role) VALUES (?,?,?,?,?)', [username, D.hashPassword(password), full_name || username, phone || null, role]);
  L.audit(req.user.id, 'THEM_NGUOI_DUNG', username); return { id };
}));
app.put('/api/users/:id', need(ADMIN), h(req => {
  const { full_name, phone, role, password, active } = req.body || {};
  const id = Number(req.params.id);
  if (full_name !== undefined) D.run('UPDATE users SET full_name=?, phone=? WHERE id=?', [String(full_name).trim(), phone || null, id]);
  if (role && [...STAFF, 'khach_hang'].includes(role)) D.run('UPDATE users SET role=? WHERE id=?', [role, id]);
  if (password) { if (String(password).length < 6) throw new Error('Mật khẩu tối thiểu 6 ký tự'); D.run('UPDATE users SET password_hash=? WHERE id=?', [D.hashPassword(password), id]); }
  if (active !== undefined) D.run('UPDATE users SET active=? WHERE id=?', [active ? 1 : 0, id]);
  L.audit(req.user.id, 'SUA_NGUOI_DUNG', id); return { ok: true };
}));
app.post('/api/users/:id', need(ADMIN), h(req => {
  const { password, active } = req.body || {};
  if (password) { if (String(password).length < 6) throw new Error('Mật khẩu tối thiểu 6 ký tự'); D.run('UPDATE users SET password_hash=? WHERE id=?', [D.hashPassword(password), Number(req.params.id)]); }
  if (active !== undefined) D.run('UPDATE users SET active=? WHERE id=?', [active ? 1 : 0, Number(req.params.id)]);
  L.audit(req.user.id, 'SUA_NGUOI_DUNG', req.params.id); return { ok: true };
}));
app.delete('/api/users/:id', need(ADMIN), h(req => {
  const id = Number(req.params.id);
  if (id === req.user.id) throw new Error('Không thể tự xóa tài khoản đang đăng nhập');
  D.run('DELETE FROM sessions WHERE user_id=?', [id]);
  D.run('DELETE FROM users WHERE id=?', [id]);
  L.audit(req.user.id, 'XOA_NGUOI_DUNG', id); return { ok: true };
}));
app.get('/api/settings', need(ADMIN), h(() => Object.fromEntries(D.all('SELECT * FROM settings').map(r => [r.key, r.value]))));
app.post('/api/settings', need(ADMIN), h(req => {
  ['shop_name', 'margin_alert', 'points_per_vnd', 'expiry_warn_days'].forEach(k => { if (req.body[k] !== undefined) D.run('INSERT OR REPLACE INTO settings VALUES (?,?)', [k, String(req.body[k])]); });
  L.audit(req.user.id, 'SUA_CAI_DAT', req.body); return { ok: true };
}));
app.get('/api/audit', need(ADMIN), h(() => D.all('SELECT a.*, u.username FROM audit_log a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 100')));

// ---------------- bàn, khuyến mãi, đánh giá (Admin & Staff) ----------------
app.get('/api/tables', need(STAFF), h(() => L.listTables()));
app.post('/api/tables', need(ADMIN), h(req => ({ id: L.saveTable(req.body || {}, req.user.id) })));
app.put('/api/tables/:id', need(ADMIN), h(req => ({ id: L.saveTable({ ...(req.body || {}), id: Number(req.params.id) }, req.user.id) })));
app.delete('/api/tables/:id', need(ADMIN), h(req => { L.deleteTable(Number(req.params.id), req.user.id); return { ok: true }; }));
app.get('/api/promotions', need(STAFF), h(() => L.listPromotions(false)));
app.post('/api/promotions', need(ADMIN), h(req => ({ id: L.savePromotion(req.body || {}, req.user.id) })));
app.put('/api/promotions/:id', need(ADMIN), h(req => ({ id: L.savePromotion({ ...(req.body || {}), id: Number(req.params.id) }, req.user.id) })));
app.delete('/api/promotions/:id', need(ADMIN), h(req => { L.deletePromotion(Number(req.params.id), req.user.id); return { ok: true }; }));
app.get('/api/feedbacks', need(ADMIN), h(() => L.listFeedbacks()));
app.delete('/api/feedbacks/:id', need(ADMIN), h(req => { L.deleteFeedback(Number(req.params.id), req.user.id); return { ok: true }; }));

app.get('/', (req, res) => res.redirect('/login'));
['/login.html', '/pos.html', '/bar.html', '/admin.html', '/order.html'].forEach(p => {
  app.get(p, (req, res) => {
    const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    res.redirect(p.replace('.html', '') + qs);
  });
});
app.get(/^\/(?!api\/).*/, (req, res) => {
  res.sendFile(path.join(__dirname, 'client', 'dist', 'index.html'));
});

// ---------------- khởi động ----------------
(async () => {
  const reset = process.argv.includes('--reset');
  const { created } = await D.init({ reset });
  if (created) console.log('Đã khởi tạo cơ sở dữ liệu sạch (100% dữ liệu thật)…');
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => {
    console.log(`\n☕ Rovix cà phê (Axiom Café POS) đang chạy: http://localhost:${port}`);
    console.log(`   Gọi món tại bàn (khách): http://localhost:${port}/order.html?ban=5`);
    console.log(`   Chatbot AI: ${process.env.GEMINI_API_KEY ? 'Gemini (' + (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite') + ')' : 'chế độ không cần mạng (chưa có GEMINI_API_KEY)'}\n`);
  });
  const bye = () => { D.saveNow(); process.exit(0); };
  process.on('SIGINT', bye); process.on('SIGTERM', bye);
})();
