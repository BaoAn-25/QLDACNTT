// Hàm dùng chung cho mọi trang
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const money = n => Math.round(Number(n) || 0).toLocaleString('vi-VN') + 'đ';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ROLE = { admin: 'Quản lý (Admin)', thu_ngan: 'Thu ngân', pha_che: 'Pha chế', kho: 'Kho', khach_hang: 'Khách hàng' };
const ST = { CHO_THANH_TOAN: ['Chờ thanh toán', 'warn'], DA_THANH_TOAN: ['Đã thanh toán', 'ok'], DA_HUY: ['Đã hủy', 'bad'] };
const PREP = { MOI: 'Mới', DANG_LAM: 'Đang làm', XONG: 'Xong' };
const FALLBACK_IMG = '/images/menu/ca-phe-sua-da.jpg';

async function api(url, opt = {}) {
  const res = await fetch(url, {
    method: opt.method || (opt.body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json' },
    body: opt.body ? JSON.stringify(opt.body) : undefined,
  });
  if (res.status === 401 && !opt.public) { location.href = '/login.html'; throw new Error('Chưa đăng nhập'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Lỗi ' + res.status);
  return data;
}

function toast(msg, bad) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), bad ? 4500 : 2600);
}
const tryRun = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message, true); } };

// Thanh điều hướng theo vai trò
const PAGES = [
  ['pos.html', '🛒 Bán hàng', ['admin', 'thu_ngan']],
  ['bar.html', '☕ Pha chế', ['admin', 'thu_ngan', 'pha_che']],
  ['admin.html', '📊 Quản lý', ['admin', 'kho']],
];

async function initTop(allowed) {
  const me = await api('/api/me');
  if (allowed && !allowed.includes(me.role)) { location.href = homeOf(me.role); return null; }
  const here = location.pathname.split('/').pop();
  $('#top').innerHTML = `<span class="logo">☕ ${esc(me.shop_name)}</span>` +
    PAGES.filter(p => p[2].includes(me.role)).map(p => `<a href="${p[0]}" class="${p[0] === here ? 'on' : ''}">${p[1]}</a>`).join('') +
    `<span class="sp"></span>` +
    `<span class="user-pill"><b>${esc(me.full_name)}</b> <span style="opacity:.75">· ${ROLE[me.role]}</span></span>` +
    `<button class="link" id="logout">Đăng xuất</button>`;
  $('#logout').onclick = async () => { await api('/api/logout', { body: {} }); location.href = '/login.html'; };
  return me;
}

function homeOf(role) {
  if (role === 'khach_hang') return '/order.html';
  if (role === 'pha_che') return '/bar.html';
  if (role === 'kho') return '/admin.html#kho';
  if (role === 'admin') return '/admin.html';
  return '/pos.html';
}

function listen(onEvent) {
  const es = new EventSource('/api/events');
  ['order', 'bank'].forEach(t => es.addEventListener(t, e => onEvent(t, JSON.parse(e.data))));
  return es;
}

function modal(html) {
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="box">${html}</div>`;
  m.addEventListener('click', e => { if (e.target === m) m.remove(); });
  document.body.appendChild(m);
  return m;
}

// Khung chat AI dùng chung (kèm gợi ý câu hỏi nhanh)
function chatBox(el, { onCart, hello, suggestions = [] } = {}) {
  const history = [];
  el.innerHTML = `<div class="chat">
    ${suggestions.length ? `<div class="chips">${suggestions.map(s => `<button type="button" data-q="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
    <div class="log"></div>
    <form class="row" style="margin-top:10px"><input placeholder="Nhập câu hỏi cho trợ lý AI…" maxlength="500"><button class="fit accent">Gửi</button></form>
    <div class="small muted src" style="margin-top:4px"></div>
  </div>`;
  const log = $('.log', el);
  const input = $('input', el);
  const add = (cls, text) => {
    const d = document.createElement('div');
    d.className = 'msg ' + cls;
    d.textContent = text;
    log.appendChild(d);
    log.scrollTop = 1e9;
    return d;
  };
  if (hello) add('bot', hello);

  const sendMsg = async q => {
    add('me', q);
    const wait = add('bot', 'Đang suy nghĩ…');
    try {
      const r = await api('/api/chat', { body: { message: q, history }, public: true });
      wait.textContent = r.reply;
      history.push({ role: 'user', text: q }, { role: 'model', text: r.reply });
      $('.src', el).textContent = (r.source === 'offline' ? '⚡ Trợ lý nội bộ (Offline)' : '✨ AI: ' + r.source) + (r.tools_used.length ? ' · Dữ liệu: ' + r.tools_used.join(', ') : '');
      (r.actions || []).forEach(a => { if (a.type === 'cart' && onCart) onCart(a.items, log); });
    } catch (err) { wait.textContent = 'Lỗi: ' + err.message; }
  };

  $$('.chips button', el).forEach(b => b.onclick = () => sendMsg(b.dataset.q));
  $('form', el).onsubmit = async e => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    input.value = '';
    await sendMsg(q);
  };
}
