// Nghiệp vụ: đơn hàng, thanh toán, trừ kho theo lô (FEFO), ca làm, báo cáo
const D = require('./db');
const { all, get, run, tx, nowLocal, todayLocal } = D;

const STATUS = { PENDING: 'CHO_THANH_TOAN', PAID: 'DA_THANH_TOAN', CANCEL: 'DA_HUY' };
const listeners = new Set();
function emit(type, data) { listeners.forEach(fn => { try { fn(type, data); } catch (e) { /* bỏ qua */ } }); }

function setting(key, def) { const r = get('SELECT value FROM settings WHERE key=?', [key]); return r ? r.value : def; }
function audit(userId, action, detail) {
  run('INSERT INTO audit_log(user_id,action,detail,created_at) VALUES (?,?,?,?)', [userId || null, action, typeof detail === 'string' ? detail : JSON.stringify(detail), nowLocal()]);
}

// ---------------- KHO ----------------
function stockOf(ingId) {
  const b = get('SELECT COALESCE(SUM(qty_left),0) AS q FROM batches WHERE ingredient_id=?', [ingId]).q;
  const short = get("SELECT COALESCE(SUM(qty),0) AS q FROM stock_moves WHERE ingredient_id=? AND batch_id IS NULL", [ingId]).q;
  return Math.round((b + short) * 100) / 100;
}
function listIngredients() {
  const warnDays = Number(setting('expiry_warn_days', 3));
  const limit = todayLocal(warnDays);
  return all('SELECT * FROM ingredients ORDER BY name').map(i => {
    const stock = stockOf(i.id);
    const next = get("SELECT MIN(expiry_date) AS e FROM batches WHERE ingredient_id=? AND qty_left>0 AND expiry_date IS NOT NULL", [i.id]).e;
    const expiringQty = get("SELECT COALESCE(SUM(qty_left),0) AS q FROM batches WHERE ingredient_id=? AND qty_left>0 AND expiry_date<=?", [i.id, limit]).q;
    return { ...i, stock, next_expiry: next, expiring_qty: expiringQty, low: stock < i.min_stock, expiring: expiringQty > 0, expired: !!next && next < todayLocal() };
  });
}
function listBatches(ingId) {
  return all(`SELECT b.*, s.name AS supplier FROM batches b LEFT JOIN suppliers s ON s.id=b.supplier_id
              WHERE b.ingredient_id=? ORDER BY (b.qty_left<=0), b.expiry_date`, [ingId]);
}
// Xuất kho theo nguyên tắc hết hạn trước xuất trước (FEFO). Trả về tổng giá vốn.
function takeFEFO(ingId, qty, type, ref, note, userId, at) {
  let need = qty, cost = 0;
  const batches = all('SELECT * FROM batches WHERE ingredient_id=? AND qty_left>0 ORDER BY (expiry_date IS NULL), expiry_date, id', [ingId]);
  for (const b of batches) {
    if (need <= 0) break;
    const take = Math.min(need, b.qty_left);
    run('UPDATE batches SET qty_left=qty_left-? WHERE id=?', [take, b.id]);
    run('INSERT INTO stock_moves(ingredient_id,batch_id,type,qty,unit_cost,ref,note,created_at,user_id) VALUES (?,?,?,?,?,?,?,?,?)',
      [ingId, b.id, type, -take, b.unit_cost, ref, note, at, userId]);
    cost += take * b.unit_cost; need -= take;
  }
  if (need > 0.0001) { // âm kho: ghi nhận phần thiếu để kiểm kê xử lý
    const ing = get('SELECT last_cost FROM ingredients WHERE id=?', [ingId]);
    run('INSERT INTO stock_moves(ingredient_id,batch_id,type,qty,unit_cost,ref,note,created_at,user_id) VALUES (?,?,?,?,?,?,?,?,?)',
      [ingId, null, type, -need, ing.last_cost, ref, (note ? note + ' • ' : '') + 'Âm kho', at, userId]);
    cost += need * ing.last_cost;
  }
  return cost;
}
function receiveBatch({ ingredient_id, supplier_id, qty, unit_cost, expiry_date, invoice_ref }, userId) {
  if (!(qty > 0) || !(unit_cost >= 0)) throw new Error('Số lượng và đơn giá phải lớn hơn 0');
  return tx(() => {
    const at = nowLocal();
    const id = run('INSERT INTO batches(ingredient_id,supplier_id,qty_in,qty_left,unit_cost,expiry_date,received_at,invoice_ref) VALUES (?,?,?,?,?,?,?,?)',
      [ingredient_id, supplier_id || null, qty, qty, unit_cost, expiry_date || null, at, invoice_ref || null]);
    run('INSERT INTO stock_moves(ingredient_id,batch_id,type,qty,unit_cost,ref,note,created_at,user_id) VALUES (?,?,?,?,?,?,?,?,?)',
      [ingredient_id, id, 'NHAP', qty, unit_cost, invoice_ref || null, 'Nhập kho', at, userId]);
    run('UPDATE ingredients SET last_cost=? WHERE id=?', [unit_cost, ingredient_id]);
    audit(userId, 'NHAP_KHO', { ingredient_id, qty, unit_cost, expiry_date });
    return id;
  });
}
function wasteStock({ ingredient_id, qty, reason }, userId) {
  if (!(qty > 0)) throw new Error('Số lượng hủy phải lớn hơn 0');
  if (!reason) throw new Error('Cần ghi lý do hủy');
  return tx(() => {
    const cost = takeFEFO(ingredient_id, qty, 'HUY', null, reason, userId, nowLocal());
    audit(userId, 'HUY_HANG', { ingredient_id, qty, reason, cost });
    return { cost: Math.round(cost) };
  });
}
// Kiểm kê: nhập số thực tế, hệ thống tính chênh lệch và điều chỉnh tồn
function stocktake(lines, userId) {
  return tx(() => {
    const at = nowLocal(); const ref = 'KK-' + at.slice(0, 10);
    const report = [];
    for (const { ingredient_id, actual } of lines) {
      if (actual === '' || actual === null || actual === undefined) continue;
      const ing = get('SELECT * FROM ingredients WHERE id=?', [ingredient_id]);
      const sys = stockOf(ingredient_id); const diff = Math.round((Number(actual) - sys) * 100) / 100;
      if (diff < 0) takeFEFO(ingredient_id, -diff, 'KIEM_KE', ref, 'Kiểm kê thiếu', userId, at);
      if (diff > 0) {
        const id = run('INSERT INTO batches(ingredient_id,qty_in,qty_left,unit_cost,received_at,invoice_ref) VALUES (?,?,?,?,?,?)', [ingredient_id, diff, diff, ing.last_cost, at, ref]);
        run('INSERT INTO stock_moves(ingredient_id,batch_id,type,qty,unit_cost,ref,note,created_at,user_id) VALUES (?,?,?,?,?,?,?,?,?)', [ingredient_id, id, 'KIEM_KE', diff, ing.last_cost, ref, 'Kiểm kê thừa', at, userId]);
      }
      report.push({ name: ing.name, unit: ing.unit, system: sys, actual: Number(actual), diff, diff_pct: sys ? Math.round(diff / sys * 1000) / 10 : null, value: Math.round(diff * ing.last_cost) });
    }
    audit(userId, 'KIEM_KE', { lines: report.length });
    return report;
  });
}

// ---------------- THỰC ĐƠN & GIÁ VỐN ----------------
function recipeCost(itemId, size) {
  return all('SELECT r.qty, i.last_cost FROM recipes r JOIN ingredients i ON i.id=r.ingredient_id WHERE r.item_id=? AND r.size=?', [itemId, size])
    .reduce((s, r) => s + r.qty * r.last_cost, 0);
}
function getMenu({ withCost = false, includeInactive = false } = {}) {
  const items = all(`SELECT * FROM menu_items ${includeInactive ? '' : 'WHERE active=1'} ORDER BY category, id`);
  return items.map(it => ({
    ...it,
    sizes: all('SELECT size, price FROM menu_sizes WHERE item_id=? ORDER BY price', [it.id]).map(s => {
      const out = { ...s };
      if (withCost) { const c = recipeCost(it.id, s.size); out.cost = Math.round(c); out.margin = s.price ? Math.round((1 - c / s.price) * 1000) / 10 : null; }
      return out;
    }),
  }));
}
function getRecipe(itemId, size) {
  return all('SELECT r.id, r.ingredient_id, i.name, i.unit, r.qty, i.last_cost FROM recipes r JOIN ingredients i ON i.id=r.ingredient_id WHERE r.item_id=? AND r.size=? ORDER BY r.id', [itemId, size]);
}
function saveMenuItem({ id, name, category, description, image_url = null, active = 1, sizes = [], recipes = {} }, userId) {
  if (!name || !category) throw new Error('Thiếu tên hoặc nhóm món');
  if (!sizes.length) throw new Error('Món cần ít nhất 1 size có giá');
  return tx(() => {
    if (id) run('UPDATE menu_items SET name=?,category=?,description=?,image_url=?,active=? WHERE id=?', [name, category, description || '', image_url || null, active ? 1 : 0, id]);
    else id = run('INSERT INTO menu_items(name,category,description,image_url,active) VALUES (?,?,?,?,?)', [name, category, description || '', image_url || null, active ? 1 : 0]);
    run('DELETE FROM menu_sizes WHERE item_id=?', [id]);
    sizes.forEach(s => run('INSERT INTO menu_sizes(item_id,size,price) VALUES (?,?,?)', [id, s.size, Math.round(s.price)]));
    run('DELETE FROM recipes WHERE item_id=?', [id]);
    Object.entries(recipes).forEach(([size, lines]) => (lines || []).forEach(l => {
      if (l.ingredient_id && l.qty > 0) run('INSERT INTO recipes(item_id,size,ingredient_id,qty) VALUES (?,?,?,?)', [id, size, l.ingredient_id, l.qty]);
    }));
    audit(userId, 'LUU_MON', { id, name });
    return id;
  });
}

// ---------------- ĐƠN HÀNG ----------------
function priceOf(itemId, size) {
  const r = get('SELECT s.price, m.name, m.active FROM menu_sizes s JOIN menu_items m ON m.id=s.item_id WHERE s.item_id=? AND s.size=?', [itemId, size]);
  if (!r || !r.active) throw new Error('Món hoặc size không tồn tại');
  return r;
}
function validatePromo(code, subtotal) {
  if (!code) return null;
  const c = String(code).trim().toUpperCase();
  const p = get('SELECT * FROM promotions WHERE code=? AND active=1', [c]);
  if (!p) throw new Error('Mã khuyến mãi không tồn tại hoặc đã ngừng áp dụng');
  const today = todayLocal();
  if (p.start_date && today < p.start_date) throw new Error('Mã khuyến mãi chưa đến thời gian áp dụng');
  if (p.end_date && today > p.end_date) throw new Error('Mã khuyến mãi đã hết hạn');
  if (subtotal < p.min_order) throw new Error(`Đơn tối thiểu ${p.min_order.toLocaleString('vi-VN')}đ để dùng mã ${p.code}`);
  let discount = p.type === 'PERCENT' ? Math.round(subtotal * p.value / 100) : p.value;
  if (p.max_discount > 0) discount = Math.min(discount, p.max_discount);
  discount = Math.min(discount, subtotal);
  return { ...p, discount };
}
function createOrder({ items, source = 'QUAY', table_no = null, note = null, promo_code = null, cashier_id = null, at = null }) {
  if (!Array.isArray(items) || !items.length) throw new Error('Đơn chưa có món');
  return tx(() => {
    const created = at || nowLocal();
    let total = 0;
    const lines = items.map(l => {
      const qty = Math.max(1, Math.min(50, parseInt(l.qty, 10) || 1));
      const p = priceOf(l.item_id, l.size || 'M');
      total += p.price * qty;
      return { item_id: l.item_id, name: p.name, size: l.size || 'M', qty, price: p.price, note: l.note ? String(l.note).slice(0, 100) : null };
    });
    const promo = promo_code ? validatePromo(promo_code, total) : null;
    const discount = promo ? promo.discount : 0;
    const fullNote = promo ? ((note ? note + ' · ' : '') + `Mã ${promo.code} (-${discount.toLocaleString('vi-VN')}đ)`) : note;
    const id = run('INSERT INTO orders(code,source,table_no,total,discount,note,created_at,cashier_id) VALUES (?,?,?,?,?,?,?,?)',
      ['TMP' + Date.now() + Math.random(), source, table_no, total, discount, fullNote, created, cashier_id]);
    const code = 'AX' + String(100000 + id);
    run('UPDATE orders SET code=? WHERE id=?', [code, id]);
    lines.forEach(l => run('INSERT INTO order_items(order_id,item_id,name,size,qty,unit_price,note) VALUES (?,?,?,?,?,?,?)', [id, l.item_id, l.name, l.size, l.qty, l.price, l.note]));
    return id;
  });
}
function getOrder(idOrCode) {
  const o = typeof idOrCode === 'number' || /^\d+$/.test(String(idOrCode))
    ? get('SELECT * FROM orders WHERE id=?', [Number(idOrCode)])
    : get('SELECT * FROM orders WHERE code=?', [String(idOrCode).toUpperCase()]);
  if (!o) return null;
  o.items = all('SELECT * FROM order_items WHERE order_id=?', [o.id]);
  o.amount_due = Math.max(0, o.total - o.discount - o.paid_qr - o.paid_cash);
  return o;
}
function currentShift() { return get('SELECT * FROM shifts WHERE closed_at IS NULL ORDER BY id DESC LIMIT 1'); }

// Hoàn tất thanh toán: trừ kho theo công thức, tính giá vốn thực tế, cộng điểm
function finalizePaid(orderId, method, userId, at) {
  const o = getOrder(orderId);
  const when = at || nowLocal();
  let costTotal = 0;
  for (const it of o.items) {
    let itemCost = 0;
    for (const r of getRecipe(it.item_id, it.size)) itemCost += takeFEFO(r.ingredient_id, r.qty * it.qty, 'BAN', o.code, it.name + ' ' + it.size, userId, when);
    run('UPDATE order_items SET unit_cost=? WHERE id=?', [itemCost / it.qty, it.id]);
    costTotal += itemCost;
  }
  const shift = currentShift();
  run('UPDATE orders SET status=?, pay_method=?, paid_at=?, cost_total=?, shift_id=COALESCE(shift_id,?), cashier_id=COALESCE(cashier_id,?) WHERE id=?',
    [STATUS.PAID, method, when, costTotal, shift ? shift.id : null, userId || null, orderId]);
  if (o.customer_id) {
    const per = Number(setting('points_per_vnd', 10000));
    run('UPDATE customers SET points=points+? WHERE id=?', [Math.floor((o.total - o.discount) / per), o.customer_id]);
  }
}
function attachCustomer(orderId, { phone, name, consent }) {
  if (!phone) return null;
  if (!/^0\d{9}$/.test(phone)) throw new Error('Số điện thoại không hợp lệ (10 số, bắt đầu bằng 0)');
  let c = get('SELECT * FROM customers WHERE phone=?', [phone]);
  if (!c) {
    if (!consent) throw new Error('Khách chưa đồng ý cho lưu số điện thoại');
    const id = run('INSERT INTO customers(phone,name,consent_at,created_at) VALUES (?,?,?,?)', [phone, name || null, nowLocal(), nowLocal()]);
    c = get('SELECT * FROM customers WHERE id=?', [id]);
  }
  run('UPDATE orders SET customer_id=? WHERE id=?', [c.id, orderId]);
  return c;
}
function payCash(orderId, userId, at) {
  return tx(() => {
    const o = getOrder(orderId);
    if (!o) throw new Error('Không tìm thấy đơn');
    if (o.status !== STATUS.PENDING) throw new Error('Đơn không ở trạng thái chờ thanh toán');
    run('UPDATE orders SET paid_cash=? WHERE id=?', [o.amount_due, o.id]);
    finalizePaid(o.id, o.paid_qr > 0 ? 'QR+TIEN_MAT' : 'TIEN_MAT', userId, at);
    audit(userId, 'THANH_TOAN_TIEN_MAT', { code: o.code, amount: o.amount_due });
    const r = getOrder(o.id); emit('order', r); return r;
  });
}
function cancelOrder(orderId, userId, reason) {
  return tx(() => {
    const o = getOrder(orderId);
    if (!o || o.status !== STATUS.PENDING) throw new Error('Chỉ hủy được đơn đang chờ thanh toán');
    if (o.paid_qr > 0) throw new Error('Đơn đã nhận một phần chuyển khoản, cần hoàn tiền trước khi hủy');
    run("UPDATE orders SET status=?, note=COALESCE(note,'')||? WHERE id=?", [STATUS.CANCEL, ' [Hủy: ' + (reason || 'không ghi lý do') + ']', o.id]);
    audit(userId, 'HUY_DON', { code: o.code, reason });
    const r = getOrder(o.id); emit('order', r); return r;
  });
}
// Đối soát chuyển khoản (webhook SePay): chỉ xác nhận khi nhận ĐỦ tiền
function applyBankTransfer({ sepay_id, amount, content, transferType = 'in', raw }) {
  return tx(() => {
    if (sepay_id && get('SELECT id FROM bank_tx WHERE sepay_id=?', [String(sepay_id)])) return { result: 'DA_XU_LY' };
    const at = nowLocal();
    const m = String(content || '').toUpperCase().match(/AX\d{6}/);
    const o = m ? getOrder(m[0]) : null;
    let result;
    if (transferType !== 'in' || !(amount > 0)) result = 'BO_QUA';
    else if (!o) result = 'KHONG_KHOP_DON';
    else if (o.status !== STATUS.PENDING) result = 'DON_DA_DONG';
    else {
      run('UPDATE orders SET paid_qr=paid_qr+? WHERE id=?', [amount, o.id]);
      const after = getOrder(o.id);
      if (after.amount_due <= 0) { finalizePaid(o.id, 'QR', null, at); result = 'DU_TIEN'; }
      else result = 'THIEU_TIEN';
    }
    run('INSERT INTO bank_tx(sepay_id,amount,content,order_id,result,raw,created_at) VALUES (?,?,?,?,?,?,?)',
      [sepay_id ? String(sepay_id) : null, amount, content, o ? o.id : null, result, raw ? JSON.stringify(raw) : null, at]);
    const r = o ? getOrder(o.id) : null;
    if (r) emit('order', r);
    emit('bank', { result, amount, code: m ? m[0] : null });
    return { result, order: r };
  });
}
function qrInfo(order) {
  const bank = process.env.BANK_ID || 'MB';
  const acc = process.env.BANK_ACCOUNT || '0000000000';
  const name = process.env.BANK_ACCOUNT_NAME || 'AXIOM COFFEE DEMO';
  const amount = order.amount_due;
  const url = `https://img.vietqr.io/image/${encodeURIComponent(bank)}-${encodeURIComponent(acc)}-compact2.png?amount=${amount}&addInfo=${encodeURIComponent(order.code)}&accountName=${encodeURIComponent(name)}`;
  return { url, bank, account: acc, account_name: name, amount, content: order.code, demo: !process.env.BANK_ACCOUNT };
}
function listOrders({ date, status, limit = 200 } = {}) {
  const where = []; const p = [];
  if (date) { where.push('substr(created_at,1,10)=?'); p.push(date); }
  if (status) { where.push('status=?'); p.push(status); }
  return all(`SELECT * FROM orders ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT ${Number(limit) || 200}`, p)
    .map(o => ({ ...o, items: all('SELECT name,size,qty,unit_price,note FROM order_items WHERE order_id=?', [o.id]) }));
}
function barQueue() {
  return all(`SELECT * FROM orders WHERE status<>? AND prep_status<>'XONG' AND substr(created_at,1,10)>=? ORDER BY id`, [STATUS.CANCEL, todayLocal(-1)])
    .map(o => ({ ...o, items: all('SELECT name,size,qty,note FROM order_items WHERE order_id=?', [o.id]) }));
}
function setPrep(orderId, prep, userId) {
  if (!['MOI', 'DANG_LAM', 'XONG'].includes(prep)) throw new Error('Trạng thái pha chế không hợp lệ');
  run('UPDATE orders SET prep_status=? WHERE id=?', [prep, orderId]);
  audit(userId, 'PHA_CHE', { orderId, prep });
  const r = getOrder(orderId); emit('order', r); return r;
}

// ---------------- CA LÀM ----------------
function openShift(userId, openingCash) {
  if (currentShift()) throw new Error('Đang có ca chưa chốt');
  const id = run('INSERT INTO shifts(user_id,opened_at,opening_cash) VALUES (?,?,?)', [userId, nowLocal(), Math.round(openingCash || 0)]);
  audit(userId, 'MO_CA', { id, openingCash });
  return get('SELECT * FROM shifts WHERE id=?', [id]);
}
function shiftSummary(shift) {
  const s = get('SELECT COALESCE(SUM(paid_cash),0) AS cash, COALESCE(SUM(paid_qr),0) AS qr, COUNT(*) AS n FROM orders WHERE shift_id=? AND status=?', [shift.id, STATUS.PAID]);
  return { ...shift, sales_cash: s.cash, sales_qr: s.qr, orders: s.n, expected_cash_now: shift.opening_cash + s.cash };
}
function closeShift(userId, countedCash, note) {
  const sh = currentShift();
  if (!sh) throw new Error('Chưa mở ca');
  const sum = shiftSummary(sh);
  run('UPDATE shifts SET closed_at=?, counted_cash=?, expected_cash=?, expected_qr=?, note=? WHERE id=?',
    [nowLocal(), Math.round(countedCash), sum.expected_cash_now, sum.sales_qr, note || null, sh.id]);
  audit(userId, 'CHOT_CA', { id: sh.id, countedCash });
  const closed = get('SELECT * FROM shifts WHERE id=?', [sh.id]);
  return { ...closed, sales_cash: sum.sales_cash, sales_qr: sum.sales_qr, orders: sum.orders, diff: closed.counted_cash - closed.expected_cash };
}

// ---------------- BÁO CÁO ----------------
function range(period) {
  if (period === 'hom_qua') return [todayLocal(-1), todayLocal(-1)];
  if (period === '7_ngay') return [todayLocal(-6), todayLocal()];
  if (period === '30_ngay') return [todayLocal(-29), todayLocal()];
  return [todayLocal(), todayLocal()];
}
function salesSummary(period = 'hom_nay') {
  const [from, to] = range(period);
  const s = get(`SELECT COUNT(*) AS orders, COALESCE(SUM(total-discount),0) AS revenue, COALESCE(SUM(cost_total),0) AS cost,
      COALESCE(SUM(paid_cash),0) AS cash, COALESCE(SUM(paid_qr),0) AS qr
      FROM orders WHERE status=? AND substr(paid_at,1,10) BETWEEN ? AND ?`, [STATUS.PAID, from, to]);
  const cups = get(`SELECT COALESCE(SUM(oi.qty),0) AS n FROM order_items oi JOIN orders o ON o.id=oi.order_id
      WHERE o.status=? AND substr(o.paid_at,1,10) BETWEEN ? AND ?`, [STATUS.PAID, from, to]).n;
  return { period, from, to, ...s, cost: Math.round(s.cost), gross_profit: Math.round(s.revenue - s.cost),
    margin_pct: s.revenue ? Math.round((1 - s.cost / s.revenue) * 1000) / 10 : 0, items_sold: cups,
    avg_order: s.orders ? Math.round(s.revenue / s.orders) : 0 };
}
function salesByItem(period = '7_ngay') {
  const [from, to] = range(period);
  return all(`SELECT oi.name, oi.size, SUM(oi.qty) AS qty, SUM(oi.qty*oi.unit_price) AS revenue, SUM(oi.qty*oi.unit_cost) AS cost
      FROM order_items oi JOIN orders o ON o.id=oi.order_id WHERE o.status=? AND substr(o.paid_at,1,10) BETWEEN ? AND ?
      GROUP BY oi.name, oi.size ORDER BY revenue DESC`, [STATUS.PAID, from, to])
    .map(r => ({ ...r, cost: Math.round(r.cost), profit: Math.round(r.revenue - r.cost), margin_pct: r.revenue ? Math.round((1 - r.cost / r.revenue) * 1000) / 10 : 0 }));
}
function salesByDay(days = 7) {
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = todayLocal(-i);
    const r = get('SELECT COALESCE(SUM(total-discount),0) AS revenue, COALESCE(SUM(cost_total),0) AS cost, COUNT(*) AS orders FROM orders WHERE status=? AND substr(paid_at,1,10)=?', [STATUS.PAID, d]);
    out.push({ date: d, revenue: r.revenue, cost: Math.round(r.cost), orders: r.orders });
  }
  return out;
}
function salesByHour(period = '7_ngay') {
  const [from, to] = range(period);
  return all(`SELECT CAST(substr(paid_at,12,2) AS INTEGER) AS hour, COUNT(*) AS orders, SUM(total-discount) AS revenue
      FROM orders WHERE status=? AND substr(paid_at,1,10) BETWEEN ? AND ? GROUP BY hour ORDER BY hour`, [STATUS.PAID, from, to]);
}
function marginAlerts() {
  const th = Number(setting('margin_alert', 0.55)) * 100;
  const out = [];
  getMenu({ withCost: true }).forEach(m => m.sizes.forEach(s => { if (s.margin !== null && s.margin < th) out.push({ name: m.name, size: s.size, price: s.price, cost: s.cost, margin_pct: s.margin, threshold_pct: th }); }));
  return out;
}
function stockAlerts() {
  const ings = listIngredients();
  return { low: ings.filter(i => i.low).map(i => ({ name: i.name, unit: i.unit, stock: i.stock, min_stock: i.min_stock })),
    expiring: ings.filter(i => i.expiring).map(i => ({ name: i.name, unit: i.unit, qty: i.expiring_qty, next_expiry: i.next_expiry, expired: i.expired })) };
}
// Gợi ý nhập hàng: lượng dùng trung bình 7 ngày × số ngày cần dự trữ − tồn hiện tại
function reorderSuggestions(coverDays = 5) {
  const from = todayLocal(-7) + ' 00:00:00';
  return listIngredients().map(i => {
    const used = -get("SELECT COALESCE(SUM(qty),0) AS q FROM stock_moves WHERE ingredient_id=? AND type='BAN' AND created_at>=?", [i.id, from]).q;
    const perDay = used / 7;
    const need = Math.max(0, Math.ceil(perDay * coverDays + i.min_stock - i.stock));
    return { name: i.name, unit: i.unit, stock: i.stock, per_day: Math.round(perDay * 10) / 10, suggest: need };
  }).filter(r => r.suggest > 0).sort((a, b) => b.suggest - a.suggest);
}

// ---------------- BÀN, KHUYẾN MÃI, NHÀ CUNG CẤP, ĐÁNH GIÁ ----------------
function listTables() {
  const today = todayLocal();
  const activeOrders = all(`SELECT table_no, code, status, prep_status, total, discount FROM orders
    WHERE table_no IS NOT NULL AND status<>? AND prep_status<>'XONG' AND substr(created_at,1,10)>=? ORDER BY id DESC`, [STATUS.CANCEL, today]);
  const byTable = {};
  activeOrders.forEach(o => { if (!byTable[o.table_no]) byTable[o.table_no] = o; });
  return all('SELECT * FROM cafe_tables WHERE active=1 ORDER BY CAST(table_no AS INTEGER), table_no')
    .map(t => ({ ...t, occupied: !!byTable[t.table_no], current_order: byTable[t.table_no] || null }));
}
function saveTable({ id, table_no, name, area = 'Tầng trệt', seats = 4 }, userId) {
  const no = String(table_no || '').trim();
  if (!/^[0-9A-Za-z]{1,4}$/.test(no)) throw new Error('Mã bàn 1–4 ký tự chữ/số');
  if (id) {
    run('UPDATE cafe_tables SET table_no=?,name=?,area=?,seats=? WHERE id=?', [no, name || `Bàn ${no}`, area, Number(seats) || 4, id]);
  } else {
    id = run('INSERT INTO cafe_tables(table_no,name,area,seats) VALUES (?,?,?,?)', [no, name || `Bàn ${no}`, area, Number(seats) || 4]);
  }
  audit(userId, 'LUU_BAN', { id, table_no: no });
  return id;
}
function deleteTable(id, userId) {
  run('UPDATE cafe_tables SET active=0 WHERE id=?', [id]);
  audit(userId, 'XOA_BAN', id);
}
function listPromotions(onlyActive = false) {
  return all(`SELECT * FROM promotions ${onlyActive ? 'WHERE active=1' : ''} ORDER BY id DESC`);
}
function savePromotion({ id, code, name, type = 'PERCENT', value, min_order = 0, max_discount = 0, start_date = null, end_date = null, active = 1 }, userId) {
  const c = String(code || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{3,20}$/.test(c)) throw new Error('Mã khuyến mãi 3–20 ký tự A-Z, 0-9');
  if (!name || !(Number(value) > 0)) throw new Error('Thiếu tên hoặc giá trị giảm');
  if (id) run('UPDATE promotions SET code=?,name=?,type=?,value=?,min_order=?,max_discount=?,start_date=?,end_date=?,active=? WHERE id=?',
    [c, name.trim(), type, Number(value), Number(min_order) || 0, Number(max_discount) || 0, start_date || null, end_date || null, active ? 1 : 0, id]);
  else id = run('INSERT INTO promotions(code,name,type,value,min_order,max_discount,start_date,end_date,active) VALUES (?,?,?,?,?,?,?,?,?)',
    [c, name.trim(), type, Number(value), Number(min_order) || 0, Number(max_discount) || 0, start_date || null, end_date || null, active ? 1 : 0]);
  audit(userId, 'LUU_KHUYEN_MAI', { id, code: c });
  return id;
}
function saveSupplier({ id, name, phone }, userId) {
  if (!name || !String(name).trim()) throw new Error('Thiếu tên nhà cung cấp');
  if (id) run('UPDATE suppliers SET name=?,phone=? WHERE id=?', [name.trim(), phone || null, id]);
  else id = run('INSERT INTO suppliers(name,phone) VALUES (?,?)', [name.trim(), phone || null]);
  audit(userId, 'LUU_NCC', { id, name });
  return id;
}
function createFeedback({ order_code, table_no, rating, comment }) {
  const r = Math.max(1, Math.min(5, parseInt(rating, 10) || 5));
  const o = order_code ? getOrder(order_code) : null;
  if (o && get('SELECT id FROM feedbacks WHERE order_id=?', [o.id])) throw new Error('Bạn đã đánh giá đơn này rồi');
  const id = run('INSERT INTO feedbacks(order_id,table_no,rating,comment,created_at) VALUES (?,?,?,?,?)',
    [o ? o.id : null, table_no || (o ? o.table_no : null), r, comment ? String(comment).slice(0, 400) : null, nowLocal()]);
  return { id, rating: r };
}
function listFeedbacks() {
  const rows = all('SELECT f.*, o.code AS order_code FROM feedbacks f LEFT JOIN orders o ON o.id=f.order_id ORDER BY f.id DESC LIMIT 100');
  const avg = get('SELECT ROUND(AVG(rating),1) AS avg_rating, COUNT(*) AS total FROM feedbacks');
  return { avg_rating: avg ? (avg.avg_rating || 0) : 0, total: avg ? avg.total : 0, rows };
}
function lookupCustomer(phone) {
  const p = String(phone || '').trim();
  if (!/^0\d{9}$/.test(p)) throw new Error('Số điện thoại không hợp lệ (10 số, bắt đầu bằng 0)');
  const c = get('SELECT id, name, points, created_at FROM customers WHERE phone=?', [p]);
  if (!c) return null;
  const orders = all('SELECT code, total, discount, status, created_at FROM orders WHERE customer_id=? ORDER BY id DESC LIMIT 5', [c.id]);
  return { ...c, phone_masked: p.slice(0, 3) + '****' + p.slice(-3), orders };
}

function deleteMenuItem(id, userId) {
  const used = get('SELECT COUNT(*) AS n FROM order_items WHERE item_id=?', [id]).n;
  if (used > 0) {
    run('UPDATE menu_items SET active=0 WHERE id=?', [id]);
    audit(userId, 'NGUNG_BAN_MON', id);
    return { soft: true };
  }
  tx(() => {
    run('DELETE FROM recipes WHERE item_id=?', [id]);
    run('DELETE FROM menu_sizes WHERE item_id=?', [id]);
    run('DELETE FROM menu_items WHERE id=?', [id]);
  });
  audit(userId, 'XOA_MON', id);
  return { soft: false };
}
function updateIngredient(id, { name, unit, min_stock, last_cost }, userId) {
  if (!name || !unit) throw new Error('Thiếu tên hoặc đơn vị');
  run('UPDATE ingredients SET name=?,unit=?,min_stock=?,last_cost=? WHERE id=?', [name.trim(), unit.trim(), Number(min_stock) || 0, Number(last_cost) || 0, id]);
  audit(userId, 'SUA_NGUYEN_LIEU', { id, name });
}
function deleteIngredient(id, userId) {
  const used = get('SELECT COUNT(*) AS n FROM recipes WHERE ingredient_id=?', [id]).n;
  if (used > 0) throw new Error('Nguyên liệu đang có trong công thức món, hãy gỡ khỏi công thức trước khi xóa');
  tx(() => {
    run('DELETE FROM stock_moves WHERE ingredient_id=?', [id]);
    run('DELETE FROM batches WHERE ingredient_id=?', [id]);
    run('DELETE FROM ingredients WHERE id=?', [id]);
  });
  audit(userId, 'XOA_NGUYEN_LIEU', id);
}
function deleteSupplier(id, userId) {
  run('UPDATE batches SET supplier_id=NULL WHERE supplier_id=?', [id]);
  run('DELETE FROM suppliers WHERE id=?', [id]);
  audit(userId, 'XOA_NCC', id);
}
function deletePromotion(id, userId) {
  run('DELETE FROM promotions WHERE id=?', [id]);
  audit(userId, 'XOA_KHUYEN_MAI', id);
}
function deleteOrder(id, userId) {
  const o = getOrder(id);
  if (!o) throw new Error('Không tìm thấy đơn');
  if (o.status === STATUS.PAID) throw new Error('Không thể xóa đơn đã thanh toán');
  tx(() => {
    run('DELETE FROM order_items WHERE order_id=?', [o.id]);
    run('DELETE FROM orders WHERE id=?', [o.id]);
  });
  audit(userId, 'XOA_DON', o.code);
}
function deleteFeedback(id, userId) {
  run('DELETE FROM feedbacks WHERE id=?', [id]);
  audit(userId, 'XOA_DANH_GIA', id);
}
function saveCustomer({ id, phone, name, points }, userId) {
  const p = String(phone || '').trim();
  if (!/^0\d{9}$/.test(p)) throw new Error('Số điện thoại phải gồm 10 số, bắt đầu bằng 0');
  if (id) {
    run('UPDATE customers SET phone=?, name=?, points=? WHERE id=?', [p, name || null, Math.max(0, Number(points) || 0), id]);
    audit(userId, 'SUA_KHACH_HANG', { id, phone: p });
    return id;
  }
  const nid = run('INSERT INTO customers(phone,name,points,consent_at,created_at) VALUES (?,?,?,?,?)', [p, name || null, Math.max(0, Number(points) || 0), nowLocal(), nowLocal()]);
  audit(userId, 'THEM_KHACH_HANG', { id: nid, phone: p });
  return nid;
}
function deleteCustomer(id, userId) {
  run('UPDATE orders SET customer_id=NULL WHERE customer_id=?', [id]);
  run('DELETE FROM customers WHERE id=?', [id]);
  audit(userId, 'XOA_KHACH_HANG', id);
}

module.exports = {
  STATUS, listeners, emit, setting, audit, stockOf, listIngredients, listBatches, receiveBatch, wasteStock, stocktake,
  recipeCost, getMenu, getRecipe, saveMenuItem, deleteMenuItem, updateIngredient, deleteIngredient, deleteSupplier,
  createOrder, getOrder, deleteOrder, payCash, cancelOrder, applyBankTransfer, qrInfo,
  attachCustomer, listOrders, barQueue, setPrep, currentShift, openShift, closeShift, shiftSummary, salesSummary,
  salesByItem, salesByDay, salesByHour, marginAlerts, stockAlerts, reorderSuggestions, finalizePaid,
  listTables, saveTable, deleteTable, listPromotions, validatePromo, savePromotion, deletePromotion, saveSupplier,
  createFeedback, listFeedbacks, deleteFeedback, lookupCustomer, saveCustomer, deleteCustomer,
};
