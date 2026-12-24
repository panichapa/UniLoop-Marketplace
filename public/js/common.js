// common.js - helpers shared by every page (loaded before each page's own <script>).
const $ = (id) => document.getElementById(id);
let me = null;            // the signed-in user from GET /api/me

// ---- talking to the Express API (same shape as the Lab 11 helper) --------
async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  let data;
  try { data = await res.json(); } catch { data = {}; }
  if (res.status === 401 && !location.pathname.endsWith('login.html')) {
    location.href = 'login.html';          // session ended -> back to sign in
  }
  return { status: res.status, data };
}

// ---- small formatting helpers -------------------------------------------
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const money = (v) => '฿' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const param = (name) => new URLSearchParams(location.search).get(name);
const isStaff = () => me.role === 'admin' || me.role === 'developer';
const isDeveloper = () => me.role === 'developer';

// MySQL sends dates as text '2026-10-29 15:30:00' -> '29 Oct 2026, 15:30'
function when(text, withTime = true) {
  if (!text) return '—';
  const d = new Date(text.replace(' ', 'T'));
  return d.toLocaleString('en-GB', withTime
    ? { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: 'numeric', month: 'short', year: 'numeric' });
}
// '2026-10-29 15:30:00' -> '2026-10-29T15:30' for <input type="datetime-local">
const toInputTime = (text) => text.slice(0, 16).replace(' ', 'T');

const conditionText = { like_new: 'Like new', good: 'Good', fair: 'Fair' };
const roleText = { user: 'User', admin: 'Admin', developer: 'Developer' };

// status -> coloured pill (the word is always shown, colour is extra)
function pill(status) {
  const colour = {
    available: 'green', reserved: 'orange', sold: 'blue', hidden: '',
    pending: 'orange', accepted: 'blue', completed: 'green', cancelled: '',
    active: 'green', suspended: 'red',
  }[status] ?? '';
  return `<span class="pill ${colour}">${escapeHtml(status[0].toUpperCase() + status.slice(1))}</span>`;
}
function stars(n) {
  return `<span class="rating" aria-label="${n} out of 5 stars">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</span>`;
}

// cover photo, else a drawing for the category
const categoryArt = { 'Books': 'book', 'Electronics': 'audio', 'Dorm essentials': 'light', 'Study tools': 'calc' };
function photoTag(p, alt) {
  if (p.cover_image_id) return `<img src="/api/images/${p.cover_image_id}" alt="${escapeHtml(alt ?? p.title)}" loading="lazy">`;
  return `<img class="art" src="assets/${categoryArt[p.category] || 'book'}.svg" alt="" loading="lazy">`;
}

// ---- feedback ------------------------------------------------------------
function toast(message, isError = false) {
  let t = $('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.setAttribute('role', 'status');
    t.setAttribute('aria-live', 'polite');
    document.body.append(t);
  }
  t.className = 'toast' + (isError ? ' error' : '');
  t.textContent = message;
  requestAnimationFrame(() => t.classList.add('show'));
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 3200);
}

// Alert with Cancel + a red action button. Resolves true when confirmed.
function confirmAction(title, message, actionLabel = 'Delete') {
  let d = $('confirm');
  if (!d) {
    d = document.createElement('dialog');
    d.id = 'confirm';
    d.className = 'alert';
    d.innerHTML = `<div class="body"><h2 id="confirmTitle"></h2><p id="confirmText"></p></div>
      <div class="buttons"><button value="no">Cancel</button><button value="yes" class="destructive" id="confirmYes"></button></div>`;
    document.body.append(d);
  }
  $('confirmTitle').textContent = title;
  $('confirmText').textContent = message;
  $('confirmYes').textContent = actionLabel;
  d.showModal();
  return new Promise((resolve) => {
    d.querySelectorAll('button').forEach((b) => {
      b.onclick = () => { d.close(); resolve(b.value === 'yes'); };
    });
    d.oncancel = () => resolve(false);
  });
}

// Run an API call from a button: disables it, shows the result, then calls done().
async function runAction(button, method, url, body, done) {
  button.disabled = true;
  const { status, data } = await api(method, url, body);
  button.disabled = false;
  if (status >= 400) return toast(data.error || 'Something went wrong.', true);
  toast(data.message || 'Saved.');
  if (done) await done(data);
}

function emptyState(symbol, title, text, actionHtml = '') {
  return `<div class="empty"><div class="symbol" aria-hidden="true">${symbol}</div><h2>${escapeHtml(title)}</h2>
          <p>${escapeHtml(text)}</p>${actionHtml}</div>`;
}

// read a <form> into a plain object
const formData = (form) => Object.fromEntries(new FormData(form).entries());

// ---- page frame: top bar, role line, tab bar -----------------------------
const icons = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></svg>',
  bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg>',
  person: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" stroke-linecap="round"/></svg>',
  folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/></svg>',
  people: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 15c2 .6 3.2 2.2 3.8 5"/></svg>',
  db: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3 4.5 6v6c0 4.5 3.2 7.8 7.5 9 4.3-1.2 7.5-4.5 7.5-9V6z"/><path d="m9 12 2 2 4-4" stroke-linecap="round"/></svg>',
};
const homePage = () => (me.role === 'user' ? 'index.html' : 'workspace.html');

function drawFrame(active) {
  const links = [];
  if (isStaff()) links.push(['workspace.html', 'Workspace']);
  links.push(['index.html', 'Marketplace'], ['orders.html', 'Orders'], ['selling.html', 'Selling']);
  if (isStaff()) links.push(['categories.html', 'Categories'], ['people.html', 'People']);
  if (isDeveloper()) links.push(['developer.html', 'Database']);
  const current = (href) => (href === active ? ' aria-current="page"' : '');

  const header = document.createElement('header');
  header.className = 'topbar';
  header.innerHTML = `<div class="inner">
      <a class="brand" href="${homePage()}" aria-label="UniLoop home"><span class="mark" aria-hidden="true">∪</span>uniloop</a>
      <nav class="navlinks" aria-label="Main">${links.map(([h, t]) => `<a href="${h}"${current(h)}>${t}</a>`).join('')}</nav>
      <span class="spacer"></span>
      <a class="btn small primary sell-link" href="sell.html">Sell an item</a>
      <a class="account-link" href="account.html"${current('account.html')}>
        <span class="sr-only">Account: </span><span class="name-text">${escapeHtml(me.display_name)}</span>
        <span class="avatar" aria-hidden="true">${escapeHtml(me.display_name.trim()[0] || '?').toUpperCase()}</span></a>
    </div>`;
  document.body.prepend(header);

  const summary = {
    user: 'Buy, sell and manage your own items.',
    admin: 'Admin · manage categories and support student accounts.',
    developer: 'Developer · roles, the Database page and every staff tool.',
  }[me.role];
  const roleColour = { user: '', admin: 'orange', developer: 'blue' }[me.role];
  const rolebar = document.createElement('div');
  rolebar.className = 'rolebar';
  rolebar.innerHTML = `<span class="pill plain ${roleColour}">${roleText[me.role]}</span><span>${summary}</span>
    ${me.verified_at ? '' : '<span class="pill orange">Not verified yet</span>'}
    <a href="access.html">Roles &amp; access →</a>`;
  header.after(rolebar);

  const tabs = [
    [homePage(), me.role === 'user' ? 'Explore' : 'Workspace', me.role === 'user' ? icons.home : icons.grid],
    ['orders.html', 'Orders', icons.bag],
    ['selling.html', 'Selling', icons.tag],
    ['account.html', 'Account', icons.person],
  ];
  const tabbar = document.createElement('nav');
  tabbar.className = 'tabbar';
  tabbar.setAttribute('aria-label', 'Tabs');
  tabbar.innerHTML = tabs.map(([h, t, i]) => `<a href="${h}"${current(h)}>${i}<span>${t}</span></a>`).join('');
  document.body.append(tabbar);
  document.body.classList.add('with-tabs');
}

// Every signed-in page starts here: load me, draw the frame, then run the page.
async function startPage(active, render) {
  const { data } = await api('GET', '/api/me');
  if (!data.user) { location.href = 'login.html'; return; }
  me = data.user;
  drawFrame(active);
  try {
    await render();
  } catch (err) {
    console.error(err);
    $('main').innerHTML = emptyState('⚠️', 'This page could not load', 'Check your connection and try again.',
      '<button class="btn primary" onclick="location.reload()">Try Again</button>');
  }
}

// Show a friendly stop sign when a page needs a permission the role does not have.
function denied(text) {
  $('main').innerHTML = emptyState('🔒', 'Not available for your role', text,
    `<a class="btn primary" href="${homePage()}">Go to ${me.role === 'user' ? 'Marketplace' : 'Workspace'}</a>`);
}
