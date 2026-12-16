// Lớp truy cập dữ liệu: SQLite chạy bằng sql.js (WebAssembly), lưu ra file data/cafe.db
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const initSqlJs = require('sql.js');

const DB_FILE = path.join(__dirname, '..', 'data', 'cafe.db');
let db = null;
let saveTimer = null;

// ---------- thời gian theo giờ Việt Nam (UTC+7) ----------
function vnDate(d = new Date()) {
  return new Date(d.getTime() + 7 * 3600 * 1000);
}
function nowLocal(d = new Date()) {
  return vnDate(d).toISOString().replace('T', ' ').slice(0, 19);
}
function todayLocal(offsetDays = 0) {
  return vnDate(new Date(Date.now() + offsetDays * 86400000)).toISOString().slice(0, 10);
}

// ---------- truy vấn ----------
function all(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}
function get(sql, params = []) {
  return all(sql, params)[0] || null;
}
function run(sql, params = []) {
  db.run(sql, params);
  const id = get('SELECT last_insert_rowid() AS id').id;
  scheduleSave();
  return id;
}
function tx(fn) {
  db.run('BEGIN');
  try {
    const r = fn();
    db.run('COMMIT');
    scheduleSave();
    return r;
  } catch (e) {
    db.run('ROLLBACK');
    throw e;
  }
}
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 300);
}
function saveNow() {
  if (!db) return;
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  fs.writeFileSync(DB_FILE, Buffer.from(db.export()));
}

// ---------- mật khẩu ----------
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(pw, salt, 32).toString('hex');
  return `${salt}:${h}`;
}
function checkPassword(pw, stored) {
  const [salt, h] = String(stored).split(':');
  const test = crypto.scryptSync(pw, salt, 32).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(test, 'hex'));
}

const SCHEMA = `
CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL, phone TEXT, role TEXT NOT NULL CHECK(role IN ('admin','thu_ngan','pha_che','kho','khach_hang')),
  active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE menu_items (id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL,
  description TEXT, image_url TEXT, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE menu_sizes (id INTEGER PRIMARY KEY, item_id INTEGER NOT NULL, size TEXT NOT NULL, price INTEGER NOT NULL,
  UNIQUE(item_id, size));
CREATE TABLE ingredients (id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL, unit TEXT NOT NULL,
  min_stock REAL NOT NULL DEFAULT 0, last_cost REAL NOT NULL DEFAULT 0);
CREATE TABLE recipes (id INTEGER PRIMARY KEY, item_id INTEGER NOT NULL, size TEXT NOT NULL,
  ingredient_id INTEGER NOT NULL, qty REAL NOT NULL);
CREATE TABLE suppliers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT);
CREATE TABLE batches (id INTEGER PRIMARY KEY, ingredient_id INTEGER NOT NULL, supplier_id INTEGER,
  qty_in REAL NOT NULL, qty_left REAL NOT NULL, unit_cost REAL NOT NULL, expiry_date TEXT,
  received_at TEXT NOT NULL, invoice_ref TEXT);
CREATE TABLE stock_moves (id INTEGER PRIMARY KEY, ingredient_id INTEGER NOT NULL, batch_id INTEGER,
  type TEXT NOT NULL CHECK(type IN ('NHAP','BAN','HUY','KIEM_KE')), qty REAL NOT NULL, unit_cost REAL,
  ref TEXT, note TEXT, created_at TEXT NOT NULL, user_id INTEGER);
CREATE TABLE shifts (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, opened_at TEXT NOT NULL, closed_at TEXT,
  opening_cash INTEGER NOT NULL DEFAULT 0, counted_cash INTEGER, expected_cash INTEGER, expected_qr INTEGER, note TEXT);
CREATE TABLE customers (id INTEGER PRIMARY KEY, phone TEXT UNIQUE NOT NULL, name TEXT, points INTEGER NOT NULL DEFAULT 0,
  consent_at TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE orders (id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, source TEXT NOT NULL, table_no TEXT,
  status TEXT NOT NULL DEFAULT 'CHO_THANH_TOAN', prep_status TEXT NOT NULL DEFAULT 'MOI',
  total INTEGER NOT NULL, cost_total REAL NOT NULL DEFAULT 0, pay_method TEXT, paid_cash INTEGER NOT NULL DEFAULT 0,
  paid_qr INTEGER NOT NULL DEFAULT 0, discount INTEGER NOT NULL DEFAULT 0, customer_id INTEGER, note TEXT,
  created_at TEXT NOT NULL, paid_at TEXT, cashier_id INTEGER, shift_id INTEGER);
CREATE TABLE order_items (id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL, item_id INTEGER NOT NULL, name TEXT NOT NULL,
  size TEXT NOT NULL, qty INTEGER NOT NULL, unit_price INTEGER NOT NULL, unit_cost REAL NOT NULL DEFAULT 0, note TEXT);
CREATE TABLE bank_tx (id INTEGER PRIMARY KEY, sepay_id TEXT, amount INTEGER NOT NULL, content TEXT, order_id INTEGER,
  result TEXT NOT NULL, raw TEXT, created_at TEXT NOT NULL);
CREATE TABLE audit_log (id INTEGER PRIMARY KEY, user_id INTEGER, action TEXT NOT NULL, detail TEXT, created_at TEXT NOT NULL);
CREATE TABLE cafe_tables (id INTEGER PRIMARY KEY, table_no TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
  area TEXT NOT NULL DEFAULT 'Tầng trệt', seats INTEGER NOT NULL DEFAULT 4, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE promotions (id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('PERCENT','FIXED')), value INTEGER NOT NULL,
  min_order INTEGER NOT NULL DEFAULT 0, max_discount INTEGER NOT NULL DEFAULT 0,
  start_date TEXT, end_date TEXT, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE feedbacks (id INTEGER PRIMARY KEY, order_id INTEGER, table_no TEXT, rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
  comment TEXT, created_at TEXT NOT NULL);
CREATE TABLE sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, exp INTEGER NOT NULL);
`;

// ---------- dữ liệu mẫu ----------
function seed() {
  const users = [
    ['admin', 'admin123', 'Quản lý (Admin)', 'admin'],
    ['thungan', 'thungan123', 'Thu ngân', 'thu_ngan'],
    ['phache', 'phache123', 'Pha chế', 'pha_che'],
    ['kho', 'kho123', 'Nhân viên kho', 'kho'],
  ];
  users.forEach(u => run('INSERT INTO users(username,password_hash,full_name,role) VALUES (?,?,?,?)', [u[0], hashPassword(u[1]), u[2], u[3]]));
  const settings = { shop_name: 'Rovix cà phê', margin_alert: '0.62', points_per_vnd: '10000', expiry_warn_days: '3' };
  Object.entries(settings).forEach(([k, v]) => run('INSERT INTO settings VALUES (?,?)', [k, v]));

  const sup = [['Đại lý cà phê Tây Nguyên', '0901000001'], ['Nhà phân phối sữa', '0901000002'], ['Chợ đầu mối trái cây', '0901000003'], ['Cửa hàng bao bì', '0901000004']];
  sup.forEach(s => run('INSERT INTO suppliers(name,phone) VALUES (?,?)', s));

  // [tên, đơn vị, tồn tối thiểu, giá vốn/đơn vị (đồng), nhà cung cấp, tồn ban đầu, hạn dùng (ngày tới)]
  const ings = [
    ['Cà phê Robusta rang', 'g', 2000, 220, 1, 12000, 120],
    ['Cà phê Arabica rang', 'g', 1000, 420, 1, 5000, 120],
    ['Sữa đặc', 'g', 2000, 60, 2, 9000, 180],
    ['Sữa tươi', 'ml', 3000, 32, 2, 18000, 2],
    ['Kem béo (whipping)', 'ml', 1000, 110, 2, 2500, 5],
    ['Đường nước', 'ml', 1500, 20, 2, 8000, 200],
    ['Trà đen', 'g', 300, 300, 3, 1500, 300],
    ['Trà xanh lài', 'g', 300, 280, 3, 1200, 300],
    ['Đào ngâm', 'g', 1000, 120, 3, 6000, 60],
    ['Vải ngâm', 'g', 1000, 110, 3, 5000, 60],
    ['Cam tươi', 'g', 2000, 40, 3, 10500, 6],
    ['Sả cây', 'g', 200, 30, 3, 800, 7],
    ['Bột kem sữa', 'g', 1000, 120, 2, 4000, 240],
    ['Trân châu', 'g', 1000, 50, 3, 4000, 10],
    ['Bột matcha', 'g', 300, 1200, 3, 330, 200],
    ['Bơ sáp', 'g', 1500, 60, 3, 6000, 3],
    ['Đá viên', 'g', 20000, 1, 3, 200000, 30],
    ['Ly + nắp size M', 'cái', 100, 1000, 4, 900, 720],
    ['Ly + nắp size L', 'cái', 100, 1200, 4, 600, 720],
    ['Bánh croissant', 'cái', 10, 12000, 3, 40, 2],
  ];
  const ingId = {};
  ings.forEach(([n, u, mn, c, s, q, exp]) => {
    const id = run('INSERT INTO ingredients(name,unit,min_stock,last_cost) VALUES (?,?,?,?)', [n, u, mn, c]);
    ingId[n] = id;
    const rec = nowLocal(new Date(Date.now() - 8 * 86400000));
    const b = run('INSERT INTO batches(ingredient_id,supplier_id,qty_in,qty_left,unit_cost,expiry_date,received_at,invoice_ref) VALUES (?,?,?,?,?,?,?,?)',
      [id, s, q, q, c, todayLocal(exp), rec, 'HD-MAU-' + String(id).padStart(3, '0')]);
    run('INSERT INTO stock_moves(ingredient_id,batch_id,type,qty,unit_cost,ref,note,created_at,user_id) VALUES (?,?,?,?,?,?,?,?,?)',
      [id, b, 'NHAP', q, c, 'KHOI-TAO-' + String(id).padStart(3, '0'), 'Tồn kho ban đầu', rec, 1]);
  });

  // [tên, nhóm, mô tả, giá M, giá L, ảnh, công thức M {nguyên liệu: lượng}; L = M × 1,3 (ly L riêng)]
  const menu = [
    ['Cà phê đen đá', 'Cà phê', 'Robusta pha phin, đậm vị', 25000, 31000, '/images/menu/ca-phe-den-da.jpg', { 'Cà phê Robusta rang': 25, 'Đường nước': 15, 'Đá viên': 150 }],
    ['Cà phê sữa đá', 'Cà phê', 'Robusta pha phin với sữa đặc', 29000, 35000, '/images/menu/ca-phe-sua-da.jpg', { 'Cà phê Robusta rang': 25, 'Sữa đặc': 30, 'Đá viên': 150 }],
    ['Bạc xỉu', 'Cà phê', 'Nhiều sữa, ít cà phê', 32000, 38000, '/images/menu/bac-xiu.jpg', { 'Cà phê Robusta rang': 15, 'Sữa đặc': 30, 'Sữa tươi': 60, 'Đá viên': 150 }],
    ['Americano', 'Cà phê', 'Espresso Arabica pha nước', 35000, 41000, '/images/menu/americano.jpg', { 'Cà phê Arabica rang': 18, 'Đá viên': 150 }],
    ['Latte', 'Cà phê', 'Espresso Arabica với sữa tươi', 45000, 51000, '/images/menu/latte.jpg', { 'Cà phê Arabica rang': 18, 'Sữa tươi': 150, 'Đá viên': 100 }],
    ['Trà đào cam sả', 'Trà', 'Trà đen, đào ngâm, cam tươi, sả', 39000, 45000, '/images/menu/tra-dao-cam-sa.jpg', { 'Trà đen': 5, 'Đào ngâm': 60, 'Cam tươi': 40, 'Sả cây': 5, 'Đường nước': 25, 'Đá viên': 150 }],
    ['Trà vải', 'Trà', 'Trà xanh lài với vải ngâm', 39000, 45000, '/images/menu/tra-vai.jpg', { 'Trà xanh lài': 5, 'Vải ngâm': 70, 'Đường nước': 20, 'Đá viên': 150 }],
    ['Trà sữa trân châu', 'Trà', 'Trà đen, bột kem sữa, trân châu', 35000, 41000, '/images/menu/tra-sua-tran-chau.jpg', { 'Trà đen': 5, 'Bột kem sữa': 30, 'Trân châu': 50, 'Đường nước': 25, 'Đá viên': 120 }],
    ['Matcha latte', 'Trà', 'Bột matcha Nhật với sữa tươi', 49000, 55000, '/images/menu/matcha-latte.jpg', { 'Bột matcha': 4, 'Sữa tươi': 150, 'Đường nước': 15, 'Đá viên': 100 }],
    ['Sinh tố bơ', 'Sinh tố & nước ép', 'Bơ sáp xay với sữa đặc', 45000, 51000, '/images/menu/sinh-to-bo.jpg', { 'Bơ sáp': 150, 'Sữa đặc': 30, 'Sữa tươi': 50, 'Đá viên': 100 }],
    ['Nước cam ép', 'Sinh tố & nước ép', 'Cam tươi ép nguyên chất', 39000, 45000, '/images/menu/nuoc-cam-ep.jpg', { 'Cam tươi': 300, 'Đường nước': 10, 'Đá viên': 80 }],
    ['Bánh croissant', 'Bánh', 'Bánh croissant bơ nướng', 30000, null, '/images/menu/banh-croissant.jpg', { 'Bánh croissant': 1 }],
  ];
  menu.forEach(([n, cat, desc, pm, pl, img, rec]) => {
    const id = run('INSERT INTO menu_items(name,category,description,image_url) VALUES (?,?,?,?)', [n, cat, desc, img]);
    run('INSERT INTO menu_sizes(item_id,size,price) VALUES (?,?,?)', [id, 'M', pm]);
    Object.entries(rec).forEach(([ing, q]) => run('INSERT INTO recipes(item_id,size,ingredient_id,qty) VALUES (?,?,?,?)', [id, 'M', ingId[ing], q]));
    if (cat !== 'Bánh') run('INSERT INTO recipes(item_id,size,ingredient_id,qty) VALUES (?,?,?,?)', [id, 'M', ingId['Ly + nắp size M'], 1]);
    if (pl) {
      run('INSERT INTO menu_sizes(item_id,size,price) VALUES (?,?,?)', [id, 'L', pl]);
      Object.entries(rec).forEach(([ing, q]) => run('INSERT INTO recipes(item_id,size,ingredient_id,qty) VALUES (?,?,?,?)', [id, 'L', ingId[ing], Math.round(q * 1.3 * 10) / 10]));
      run('INSERT INTO recipes(item_id,size,ingredient_id,qty) VALUES (?,?,?,?)', [id, 'L', ingId['Ly + nắp size L'], 1]);
    }
  });
  seedExtras();
}

function seedExtras() {
  if (!get('SELECT COUNT(*) AS n FROM cafe_tables').n) {
    for (let i = 1; i <= 10; i++) {
      const area = i <= 6 ? 'Tầng trệt' : 'Sân vườn';
      const seats = i % 3 === 0 ? 6 : (i <= 2 ? 2 : 4);
      run('INSERT INTO cafe_tables(table_no,name,area,seats) VALUES (?,?,?,?)', [String(i), `Bàn ${i}`, area, seats]);
    }
  }
  if (!get('SELECT COUNT(*) AS n FROM promotions').n) {
    const promos = [
      ['CHAOMUNG10', 'Giảm 10% đơn từ 50.000đ', 'PERCENT', 10, 50000, 25000, todayLocal(-30), todayLocal(90), 1],
      ['GIAM15K', 'Giảm thẳng 15.000đ đơn từ 90.000đ', 'FIXED', 15000, 90000, 15000, todayLocal(-10), todayLocal(60), 1],
      ['ROVIX20', 'Ưu đãi thành viên 20% (tối đa 30k)', 'PERCENT', 20, 80000, 30000, todayLocal(-5), todayLocal(45), 1],
    ];
    promos.forEach(p => run('INSERT INTO promotions(code,name,type,value,min_order,max_discount,start_date,end_date,active) VALUES (?,?,?,?,?,?,?,?,?)', p));
  }
}

function migrate() {
  const uCols = all("PRAGMA table_info(users)").map(c => c.name);
  if (!uCols.includes('phone')) db.run('ALTER TABLE users ADD COLUMN phone TEXT');
  // Hợp nhất vai trò cũ chu_quan / quan_ly_ca -> admin nếu có
  const oldAdmin = get("SELECT COUNT(*) AS n FROM users WHERE role IN ('chu_quan','quan_ly_ca')").n;
  if (oldAdmin > 0) {
    db.run('PRAGMA foreign_keys=OFF');
    db.run(`CREATE TABLE users_new (id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL, phone TEXT, role TEXT NOT NULL CHECK(role IN ('admin','thu_ngan','pha_che','kho','khach_hang')),
      active INTEGER NOT NULL DEFAULT 1)`);
    db.run(`INSERT INTO users_new(id,username,password_hash,full_name,phone,role,active)
      SELECT id,username,password_hash,full_name,phone,CASE WHEN role IN ('chu_quan','quan_ly_ca') THEN 'admin' ELSE role END,active FROM users`);
    db.run('DROP TABLE users');
    db.run('ALTER TABLE users_new RENAME TO users');
  }
  const mCols = all("PRAGMA table_info(menu_items)").map(c => c.name);
  if (!mCols.includes('image_url')) db.run('ALTER TABLE menu_items ADD COLUMN image_url TEXT');
  const oiCols = all("PRAGMA table_info(order_items)").map(c => c.name);
  if (!oiCols.includes('note')) db.run('ALTER TABLE order_items ADD COLUMN note TEXT');
  db.run(`CREATE TABLE IF NOT EXISTS cafe_tables (id INTEGER PRIMARY KEY, table_no TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
    area TEXT NOT NULL DEFAULT 'Tầng trệt', seats INTEGER NOT NULL DEFAULT 4, active INTEGER NOT NULL DEFAULT 1)`);
  db.run(`CREATE TABLE IF NOT EXISTS promotions (id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('PERCENT','FIXED')), value INTEGER NOT NULL,
    min_order INTEGER NOT NULL DEFAULT 0, max_discount INTEGER NOT NULL DEFAULT 0,
    start_date TEXT, end_date TEXT, active INTEGER NOT NULL DEFAULT 1)`);
  db.run(`CREATE TABLE IF NOT EXISTS feedbacks (id INTEGER PRIMARY KEY, order_id INTEGER, table_no TEXT, rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    comment TEXT, created_at TEXT NOT NULL)`);
  db.run(`CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, exp INTEGER NOT NULL)`);
  const imgMap = {
    'Cà phê đen đá': '/images/menu/ca-phe-den-da.jpg', 'Cà phê sữa đá': '/images/menu/ca-phe-sua-da.jpg',
    'Bạc xỉu': '/images/menu/bac-xiu.jpg', 'Americano': '/images/menu/americano.jpg', 'Latte': '/images/menu/latte.jpg',
    'Trà đào cam sả': '/images/menu/tra-dao-cam-sa.jpg', 'Trà vải': '/images/menu/tra-vai.jpg',
    'Trà sữa trân châu': '/images/menu/tra-sua-tran-chau.jpg', 'Matcha latte': '/images/menu/matcha-latte.jpg',
    'Sinh tố bơ': '/images/menu/sinh-to-bo.jpg', 'Nước cam ép': '/images/menu/nuoc-cam-ep.jpg', 'Bánh croissant': '/images/menu/banh-croissant.jpg'
  };
  Object.entries(imgMap).forEach(([n, u]) => run('UPDATE menu_items SET image_url=? WHERE name=? AND (image_url IS NULL OR image_url="")', [u, n]));
  seedExtras();
}

async function init({ reset = false } = {}) {
  const SQL = await initSqlJs({ locateFile: f => path.join(path.dirname(require.resolve('sql.js')), f) });
  if (!reset && fs.existsSync(DB_FILE)) {
    db = new SQL.Database(fs.readFileSync(DB_FILE));
    migrate();
    saveNow();
    return { created: false };
  }
  db = new SQL.Database();
  db.exec(SCHEMA);
  db.run('BEGIN');
  seed();
  db.run('COMMIT');
  saveNow();
  return { created: true };
}

module.exports = { init, all, get, run, tx, saveNow, nowLocal, todayLocal, hashPassword, checkPassword, DB_FILE };
