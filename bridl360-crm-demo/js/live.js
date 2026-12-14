/* Bridl360 CRM — minimal live interface */
{
const NAV = [
  ['leads', 'Leads', 'users'],
  ['properties', 'Properties', 'building'],
  ['team', 'Team', 'team', 'admin'],
  ['settings', 'Settings', 'sliders'],
];
const ROLE = { admin: 'Admin', manager: 'Manager', sales: 'Sales' };
const LOGO = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5" stroke="currentColor" stroke-width="1.75"/><circle cx="12" cy="12" r="4.5" stroke="var(--brand)" stroke-width="1.75"/><path d="M12 2V5.5M12 18.5V22M2 12H5.5M18.5 12H22" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
const SOURCE_TABS = [
  ['all', 'All'],
  ['project_enquiry', 'Project Enquiry'],
  ['consultation', 'Consultation'],
  ['callback', 'Callback'],
];

const LV = {
  me: null,
  users: [],
  props: [],
  route: null,
  seq: 0,
  leads: { source: 'all', status: '', q: '', cursors: [null], page: 0, next: null },
  drawerId: null,
  editing: null,
};

const isMgr = () => LV.me && (LV.me.role === 'admin' || LV.me.role === 'manager');
const ms = (d) => (d ? new Date(d).getTime() : null);
const fmtPh = (p) => (p && /^\+91\d{10}$/.test(p) ? `+91 ${p.slice(3, 8)} ${p.slice(8)}` : p || '—');
const num = (n) => Number(n || 0).toLocaleString('en-IN');
const badge = (map, k) => (map[k] ? `<span class="b ${map[k].cls}">${esc(map[k].label)}</span>` : '');
const ph = (title, sub, act = '') => `<div class="ph"><div><h1>${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>${act ? `<div class="ph-act">${act}</div>` : ''}</div>`;
const opts = (list, val, blank) =>
  (blank ? `<option value="">${esc(blank)}</option>` : '') +
  list.map((o) => {
    const [v, l] = Array.isArray(o) ? o : [o, o];
    return `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(l)}</option>`;
  }).join('');
const empty = (icon, text) => `<div class="empty">${ic(icon)}<p>${text}</p></div>`;

function propArt(p) {
  if (!p) return art(PROPERTIES[0]);
  const known = PROPERTIES.find((x) => x.code === p.code || x.title === p.title);
  if (known) return art(known);
  const hue = [...(p.code || 'X')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return art({ id: p.code, hue, style: p.type === 'villa' ? 'villa' : p.type === 'commercial' ? 'glass' : 'tower' });
}

/* ---------- Toasts & overlays ---------- */
window.toast = function (msg, { type = 'ok', action } = {}) {
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  t.innerHTML = `${ic(type === 'err' ? 'alert' : type === 'info' ? 'spark' : 'checkCircle')}<span>${esc(msg)}</span>${action ? `<button data-act="${action.act}" data-id="${esc(action.id || '')}">${esc(action.label)}</button>` : ''}`;
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 5000);
};
const fail = (e) => toast(e?.message || 'Something went wrong.', { type: 'err' });

const head = (t) => `<div class="dlg-h"><h2>${t}</h2><button class="x" data-act="close-modal" aria-label="Close">${ic('x')}</button></div>`;
function openModal(html, cls = '') {
  $('#modal').innerHTML = `<div class="scrim" data-scrim><div class="dlg ${cls}" role="dialog" aria-modal="true">${html}</div></div>`;
  setTimeout(() => {
    const f = $('#modal [autofocus]') || $('#modal input:not([type=hidden]),#modal select');
    f?.focus();
  }, 40);
}
function closeModal() {
  $('#modal').innerHTML = '';
}
const showErr = (form, name, msg) => {
  const i = form.elements[name];
  if (i) {
    i.classList.add('bad');
    const e = document.createElement('div');
    e.className = 'err';
    e.textContent = msg;
    i.after(e);
  }
};
const clearErr = (form) => {
  $$('.err', form).forEach((e) => e.remove());
  $$('.bad', form).forEach((e) => e.classList.remove('bad'));
};
const busy = (form, on) => {
  const b = form.querySelector('.dlg-f .btn.pri, button.pri');
  if (b) b.disabled = on;
};

let confirmFn = null;
function confirmBox({ title, body, ok, danger, onOk }) {
  confirmFn = onOk;
  openModal(
    `${head(esc(title))}<div class="dlg-b"><p style="color:var(--ink2)">${esc(body)}</p></div><div class="dlg-f"><button class="btn out" data-act="close-modal">Cancel</button><button class="btn ${danger ? 'danger' : 'pri'}" data-act="confirm-ok" autofocus>${esc(ok)}</button></div>`,
    'sm',
  );
}

/* ---------- Auth ---------- */
function showLogin(msg = '', email = '') {
  LV.me = null;
  LV.drawerId = null;
  $('#drawer').innerHTML = '';
  closeModal();
  document.body.classList.add('signed-out');
  let box = $('#auth');
  if (!box) {
    box = document.createElement('div');
    box.id = 'auth';
    document.body.prepend(box);
  }
  box.innerHTML = `<div class="auth-card card">
    <div class="auth-logo">${LOGO}<b>Bridl360 CRM</b></div>
    <form data-form="login" novalidate>
      <h1 style="font-size:22px;margin-bottom:4px">Sign in</h1>
      <p class="small muted" style="margin-bottom:18px">Access your Bridl360 website leads and property catalogue.</p>
      ${msg ? `<div class="auth-err">${ic('alert')}<span>${esc(msg)}</span></div>` : ''}
      <label class="field"><span>Email</span><input class="inp" name="email" type="email" autocomplete="username" required value="${esc(email)}"></label>
      <label class="field" style="margin-top:12px"><span>Password</span><input class="inp" name="password" type="password" autocomplete="current-password" required></label>
      <button class="btn pri block" style="margin-top:18px">Sign in</button>
    </form>
  </div>`;
  setTimeout(() => box.querySelector(email ? 'input[name=password]' : 'input')?.focus(), 30);
}

const pwProblem = (pw) =>
  pw.length < 10
    ? 'Use at least 10 characters.'
    : pw.length > 200
      ? 'That is too long.'
      : !/[A-Za-z]/.test(pw) || !/\d/.test(pw)
        ? 'Include at least one letter and one digit.'
        : null;

async function signedIn(user) {
  LV.me = user;
  document.body.classList.remove('signed-out');
  $('#auth')?.remove();
  const [props, users] = await Promise.all([
    API.get('/v1/properties').catch(() => []),
    API.get('/v1/users').catch(() => []),
  ]);
  LV.props = props;
  LV.users = users;
  LV.route = null;
  render();
}
API.onSignedOut(() => showLogin('Your session ended. Please sign in again.'));

/* ---------- Router & shell ---------- */
function parseHash() {
  const h = decodeURIComponent(location.hash.slice(1)) || 'leads';
  return PAGES[h] ? h : 'leads';
}
const go = (to) => {
  if (location.hash.slice(1) === to) render();
  else location.hash = to;
};

function renderSide() {
  $('#side').innerHTML = `<a class="logo" href="#leads">${LOGO}<b>Bridl360</b></a>
  <nav class="nav">${NAV.filter((n) => !n[3] || LV.me.role === n[3])
    .map(([id, label, icon]) => `<a href="#${id}" class="${LV.route === id ? 'on' : ''}">${ic(icon)}<span>${label}</span></a>`)
    .join('')}</nav>
  <div class="me">${avatar(LV.me.name)}<div><b>${esc(LV.me.name)}</b><span>${esc(ROLE[LV.me.role] || LV.me.role)}</span></div></div>`;
  $('.me-top').textContent = initials(LV.me.name);
}

async function render() {
  if (!LV.me) return;
  const r = parseHash();
  const changed = r !== LV.route;
  LV.route = r;
  renderSide();
  if (changed) {
    window.scrollTo(0, 0);
    document.body.classList.remove('nav-open');
    $('#main').innerHTML = '<p class="muted">Loading…</p>';
  }
  const mySeq = ++LV.seq;
  try {
    const html = await PAGES[r]();
    if (mySeq === LV.seq) $('#main').innerHTML = html;
  } catch (e) {
    if (mySeq !== LV.seq) return;
    $('#main').innerHTML = ph(
      'Could not load page',
      esc(e.message),
      `<button class="btn out" data-act="reload">${ic('refresh')}Try again</button>`,
    );
  }
}

/* ---------- Leads Page ---------- */
function leadQuery() {
  const f = LV.leads;
  return {
    limit: 25,
    source: f.source !== 'all' ? f.source : undefined,
    status: f.status || undefined,
    q: f.q.trim() || undefined,
    cursor: f.cursors[f.page] || undefined,
  };
}

async function pLeads() {
  const f = LV.leads;
  const [stats, page] = await Promise.all([API.get('/v1/leads/stats'), API.get('/v1/leads', leadQuery())]);
  f.next = page.nextCursor;
  const s = stats.byStatus || {};
  const src = stats.bySource || {};
  const kpis = [
    { lbl: 'Total Leads', v: stats.total || 0, sub: 'Unified website inbox', icon: 'users', col: 'var(--blue)', st: '' },
    { lbl: 'New', v: s.new || 0, sub: 'Awaiting first response', icon: 'spark', col: 'var(--brand)', st: 'new' },
    { lbl: 'Contacted & Visits', v: (s.contacted || 0) + (s.site_visit || 0), sub: `${num(s.site_visit || 0)} site visits`, icon: 'phone', col: 'var(--green)', st: 'site_visit' },
    { lbl: 'Closed', v: s.closed || 0, sub: 'Completed or closed', icon: 'checkCircle', col: 'var(--purple)', st: 'closed' },
  ];

  return (
    ph(
      'Leads',
      `${num(stats.total)} ${stats.total === 1 ? 'lead' : 'leads'} from Bridl360 website`,
      `<button class="btn ghost" data-act="sim-website">${ic('globe')}Simulate website enquiry</button><button class="btn pri" data-act="add-lead">${ic('plus')}Add Lead</button>`,
    ) +
    `<div class="kpis">${kpis
      .map(
        (k) =>
          `<button class="kpi" data-act="kpi-status" data-v="${k.st}"><span class="tile" style="background:${k.col}">${ic(k.icon)}</span><div class="lbl">${k.lbl}</div><div class="val"><b>${num(k.v)}</b></div><small>${k.sub}</small></button>`,
      )
      .join('')}</div>
    <section class="card">
      <div class="tools">
        <div class="chips">${SOURCE_TABS.map(([v, label]) => {
          const cnt = v === 'all' ? stats.total || 0 : src[v] || 0;
          return `<button class="chip ${f.source === v ? 'on' : ''}" data-act="source-tab" data-v="${v}">${label}<em>${num(cnt)}</em></button>`;
        }).join('')}</div>
        <div class="r">
          <label class="mini-search">${ic('search')}<input data-in="leads-q" value="${esc(f.q)}" placeholder="Search name, phone, summary…" aria-label="Search leads"></label>
          <select class="inp" data-ch="lead-filter-status" style="height:38px;width:auto;font-size:13.5px" aria-label="Filter by status">
            ${opts([['', 'All statuses'], ...Object.entries(STATUS).map(([k, v]) => [k, v.label])], f.status)}
          </select>
        </div>
      </div>
      <div id="leadsTable">${leadsTable(page)}</div>
    </section>`
  );
}

function leadsTable(page) {
  const f = LV.leads;
  const L = page.items;
  if (!L.length) {
    return (
      empty('search', 'No leads match these filters.') +
      (f.source !== 'all' || f.status || f.q
        ? `<p style="text-align:center"><button class="btn out sm" data-act="clear-filters">Clear filters</button></p>`
        : '')
    );
  }

  return `<div class="tablewrap"><table class="stack">
    <thead>
      <tr>
        <th>Lead</th>
        <th>Source</th>
        <th>Requirement Summary</th>
        <th>Status</th>
        <th>Received</th>
      </tr>
    </thead>
    <tbody>
      ${L.map((l) => {
        const t = ms(l.created_at);
        return `<tr data-lead="${l.id}">
          <td>
            <div class="nm-cell">${avatar(l.name, 'sm')}<div><b>${esc(l.name)}</b><small>${esc(fmtPh(l.phone))}</small></div></div>
          </td>
          <td>${badge(SOURCES, l.source)}</td>
          <td class="summary-cell">${esc(l.summary)}</td>
          <td class="status-cell">
            <select class="status-sel s-${esc(l.status)}" data-ch="row-status" data-id="${l.id}" aria-label="Status for ${esc(l.name)}">
              ${opts(Object.entries(STATUS).map(([k, v]) => [k, v.label]), l.status)}
            </select>
          </td>
          <td class="nowrap muted small" title="${esc(fmtDateTime(t))}">${ago(t)}</td>
        </tr>`;
      }).join('')}
    </tbody>
  </table></div>
  <div class="pager">
    <span>Page ${f.page + 1} · ${L.length} shown</span>
    <div class="pages">
      <button data-act="lpage" data-v="-1" ${f.page === 0 ? 'disabled' : ''} aria-label="Previous page">${ic('chevL')}</button>
      <button data-act="lpage" data-v="1" ${page.nextCursor ? '' : 'disabled'} aria-label="Next page">${ic('chevR')}</button>
    </div>
  </div>`;
}

let qTimer;
function refetchLeads() {
  clearTimeout(qTimer);
  qTimer = setTimeout(async () => {
    const mySeq = ++LV.seq;
    try {
      const page = await API.get('/v1/leads', leadQuery());
      if (mySeq === LV.seq && $('#leadsTable')) {
        LV.leads.next = page.nextCursor;
        $('#leadsTable').innerHTML = leadsTable(page);
      }
    } catch (e) {
      fail(e);
    }
  }, 200);
}
const resetPaging = () => {
  LV.leads.cursors = [null];
  LV.leads.page = 0;
};

/* ---------- Side Drawer (lead details from details JSONB, notes, history) ---------- */
async function openDrawer(id) {
  LV.drawerId = id;
  $('#drawer').innerHTML = `<div class="drawer-scrim" data-drawer-scrim><aside class="drawer" role="dialog" aria-modal="true" aria-label="Lead details"><div class="drawer-h"><h2>Loading…</h2><button class="x" data-act="close-drawer" aria-label="Close">${ic('x')}</button></div><div class="drawer-b"><p class="muted">Loading lead details…</p></div></aside></div>`;
  try {
    const L = await API.get(`/v1/leads/${encodeURIComponent(id)}`);
    if (String(LV.drawerId) !== String(id)) return;
    renderDrawer(L);
  } catch (e) {
    closeDrawer();
    fail(e);
  }
}

function closeDrawer() {
  LV.drawerId = null;
  $('#drawer').innerHTML = '';
}

function formatDetailRows(details) {
  const d = details && typeof details === 'object' ? details : {};
  const fields = [
    ['Project', d.projectName],
    ['Project ID', d.projectId],
    ['Property Type', d.propertyType],
    ['Configuration', d.bhk],
    ['Budget', d.budgetLabel || d.budgetRange],
    ['Location', d.location],
    ['Country Code', d.countryCode],
    ['Chat Message', d.message],
    ['Page', d.page],
  ].filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '');

  if (d.utm && typeof d.utm === 'object' && Object.keys(d.utm).length) {
    const utmStr = Object.entries(d.utm)
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ');
    fields.push(['Campaign / UTM', utmStr]);
  }
  return fields;
}

function renderDrawer(L) {
  const d = L.details && typeof L.details === 'object' ? L.details : {};
  const detailRows = formatDetailRows(d);
  const enquiries = Array.isArray(d.enquiries) ? [...d.enquiries].reverse() : [];
  const notes = L.notes || [];
  const history = L.history || [];

  $('#drawer').innerHTML = `<div class="drawer-scrim" data-drawer-scrim>
    <aside class="drawer" role="dialog" aria-modal="true" aria-label="${esc(L.name)}">
      <div class="drawer-h">
        <div style="display:flex;align-items:center;gap:12px;min-width:0">
          ${avatar(L.name)}
          <div style="min-width:0">
            <h2 style="font-size:18px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(L.name)}</h2>
            <div class="small muted">${esc(fmtPh(L.phone))}${L.email ? ` · ${esc(L.email)}` : ''}</div>
          </div>
        </div>
        <button class="x" data-act="close-drawer" aria-label="Close">${ic('x')}</button>
      </div>
      <div class="drawer-b">
        <div class="drawer-top">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            ${badge(SOURCES, L.source)}
            <select class="status-sel s-${esc(L.status)}" data-ch="drawer-status" data-id="${L.id}" aria-label="Update status">
              ${opts(Object.entries(STATUS).map(([k, v]) => [k, v.label]), L.status)}
            </select>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            <a class="btn out sm" href="tel:${esc(L.phone)}">${ic('phone')}Call</a>
            ${isMgr() ? `<button class="btn out sm" data-act="del-lead" data-id="${L.id}" data-name="${esc(L.name)}" aria-label="Delete lead">${ic('trash')}</button>` : ''}
          </div>
        </div>

        <div class="summary-box">
          <span class="small muted">Requirement summary</span>
          <b>${esc(L.summary)}</b>
          <small class="muted">Received ${fmtDateTime(ms(L.created_at))} · Updated ${ago(ms(L.updated_at))}</small>
        </div>

        <div class="drawer-sec">
          <h3>Enquiry Details</h3>
          ${detailRows.length
            ? `<div class="detail-grid">${detailRows
                .map(([k, v]) => `<div class="dg-item"><span>${esc(k)}</span><b>${esc(v)}</b></div>`)
                .join('')}</div>`
            : `<p class="small muted">No extra source details stored.</p>`}
        </div>

        ${enquiries.length > 1
          ? `<div class="drawer-sec">
              <h3>All Website Enquiries (${enquiries.length})</h3>
              <div class="enq-list">${enquiries
                .map(
                  (en) => `<div class="enq-item">
                    <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
                      ${badge(SOURCES, en.source)}
                      <span class="small muted">${fmtDateTime(ms(en.receivedAt))}</span>
                    </div>
                    <div style="margin-top:6px;font-weight:600;font-size:13.5px">${esc(en.summary)}</div>
                  </div>`,
                )
                .join('')}</div>
            </div>`
          : ''}

        <div class="drawer-sec">
          <h3>Notes (${notes.length})</h3>
          <form data-form="note" data-id="${L.id}" class="fcol" style="gap:8px;margin-bottom:12px">
            <textarea class="inp" name="body" maxlength="2000" style="min-height:76px" placeholder="Add a follow-up note…"></textarea>
            <div style="display:flex;justify-content:flex-end"><button class="btn pri sm">${ic('check')}Save note</button></div>
          </form>
          ${notes.length
            ? `<div class="note-list">${notes
                .map(
                  (n) => `<div class="note-item"><div style="white-space:pre-line">${esc(n.body)}</div><small class="muted">${esc(n.author_name)} · ${fmtDateTime(ms(n.created_at))}</small></div>`,
                )
                .join('')}</div>`
            : `<p class="small muted">No notes yet.</p>`}
        </div>

        <div class="drawer-sec">
          <h3>Status &amp; Activity History</h3>
          ${history.length
            ? `<ol class="tl">${history
                .map((h) => {
                  const icon = h.kind === 'status' ? 'refresh' : h.kind === 'note' ? 'note' : h.kind === 'enquiry' ? 'repeat' : 'globe';
                  const cls = h.kind === 'status' ? 'o' : h.kind === 'enquiry' ? 'p' : h.kind === 'created' ? 'b' : '';
                  return `<li><span class="tic ${cls}">${ic(icon)}</span><div><div class="h">${esc(h.summary)}<time>${fmtDateTime(ms(h.created_at))}</time></div>${h.actor_name ? `<div class="small muted">by ${esc(h.actor_name)}</div>` : ''}</div></li>`;
                })
                .join('')}</ol>`
            : `<p class="small muted">No history recorded yet.</p>`}
        </div>
      </div>
    </aside>
  </div>`;
}

/* ---------- Properties Page ---------- */
async function pProperties() {
  const list = await API.get('/v1/properties').catch(() => []);
  LV.props = list;
  const items = list.length ? list : PROPERTIES;
  const can = isMgr();
  const PTYPE = { apartment: 'Apartment', villa: 'Villa', independent_house: 'Independent house', plot: 'Plot', commercial: 'Commercial' };
  const PSTATUS = { available: ['Available', 'b-green'], upcoming: ['Upcoming', 'b-blue'], sold_out: ['Sold out', 'b-gray'] };

  return (
    ph(
      'Properties',
      `${items.length} Bridl360 ${items.length === 1 ? 'project' : 'projects'}`,
      can ? `<button class="btn pri" data-act="add-prop">${ic('plus')}Add property</button>` : '',
    ) +
    `<div class="pgrid">${items
      .map(
        (p) => `<article class="card pcard">
          <div class="pa">${propArt(p)}<span class="b ${PSTATUS[p.status]?.[1] || 'b-green'}">${esc(PSTATUS[p.status]?.[0] || p.status)}</span></div>
          <div class="pb">
            <h3 style="font-size:17px">${esc(p.title)}</h3>
            <div class="small muted" style="display:flex;gap:4px;align-items:center">${ic('pin')}${esc(p.location)}, ${esc(p.city || 'Hyderabad')}</div>
            <div class="price">${p.price > 0 ? inrShort(p.price) : 'Price on request'}</div>
            <div class="specs"><span>${esc(PTYPE[p.type] || p.type)}</span>${p.bhk ? `<span>${esc(p.bhk)}</span>` : ''}<span>Code ${esc(p.code)}</span></div>
            ${can && list.length ? `<div class="mrow"><button class="btn out sm" data-act="edit-prop" data-id="${p.id}">${ic('edit')}Edit</button></div>` : ''}
          </div>
        </article>`,
      )
      .join('')}</div>`
  );
}

/* ---------- Team Page (admin) ---------- */
async function pTeam() {
  if (LV.me.role !== 'admin') {
    go('leads');
    return '';
  }
  LV.users = await API.get('/v1/users');
  return (
    ph('Team', 'CRM user accounts', `<button class="btn pri" data-act="add-member">${ic('plus')}Add user</button>`) +
    `<div class="tgrid">${LV.users
      .map((u) => {
        const me = u.id === LV.me.id;
        return `<article class="card">
          <div style="display:flex;gap:12px;align-items:center">${avatar(u.name, 'lg')}<div><h3 style="font-size:17px">${esc(u.name)}${me ? ' <span class="small muted">(you)</span>' : ''}</h3><div class="small muted">${esc(ROLE[u.role] || u.role)}</div></div></div>
          <div class="small" style="margin-top:14px;display:flex;flex-direction:column;gap:6px">
            <div>${ic('mail')} ${esc(u.email)}</div>
            ${u.phone ? `<div>${ic('phone')} ${fmtPh(u.phone)}</div>` : ''}
            <div>${u.active ? '<span class="b b-green">Active</span>' : '<span class="b b-gray">Inactive</span>'}</div>
            <div class="muted">Last sign-in: ${u.last_login_at ? ago(ms(u.last_login_at)) : 'never'}</div>
          </div>
          <div class="mrow">
            <button class="btn out sm" data-act="edit-member" data-id="${u.id}">${ic('edit')}Edit</button>
            ${!me ? `<button class="btn out sm" data-act="member-active" data-id="${u.id}" data-v="${!u.active}">${u.active ? 'Deactivate' : 'Reactivate'}</button>` : ''}
          </div>
        </article>`;
      })
      .join('')}</div>`
  );
}

/* ---------- Settings Page ---------- */
async function pSettings() {
  return (
    ph('Settings', 'Your account') +
    `<div class="g2">
      <section class="card"><h2 style="margin-bottom:14px">Signed in as</h2>
        <div style="display:flex;gap:12px;align-items:center">${avatar(LV.me.name, 'lg')}<div><b>${esc(LV.me.name)}</b><div class="small muted">${esc(LV.me.email)} · ${esc(ROLE[LV.me.role] || LV.me.role)}</div></div></div>
        <button class="btn out" style="margin-top:18px" data-act="logout">${ic('logout')}Sign out</button>
      </section>
      <section class="card"><h2 style="margin-bottom:4px">Change password</h2>
        <p class="small muted" style="margin-bottom:14px">Updates your password and signs out other sessions.</p>
        <form data-form="chpw" novalidate class="fcol">
          <label class="field"><span>Current password</span><input class="inp" name="current" type="password" autocomplete="current-password"></label>
          <label class="field"><span>New password</span><input class="inp" name="password" type="password" autocomplete="new-password"></label>
          <label class="field"><span>Confirm new password</span><input class="inp" name="confirm" type="password" autocomplete="new-password"></label>
          <p class="small muted">At least 10 characters, with a letter and a digit.</p>
          <div><button class="btn pri">${ic('check')}Change password</button></div>
        </form>
      </section>
    </div>`
  );
}

const PAGES = { leads: pLeads, properties: pProperties, team: pTeam, settings: pSettings };

/* ---------- Modals ---------- */
function mAddLead() {
  openModal(
    `${head('Add Lead')}<form data-form="lead" novalidate><div class="dlg-b fcol">
      <div class="frow">
        <label class="field"><span>Full name <i>*</i></span><input class="inp" name="name" autofocus></label>
        <label class="field"><span>Phone <i>*</i></span><input class="inp" name="phone" inputmode="tel" placeholder="98xxx xxxxx"></label>
      </div>
      <div class="frow">
        <label class="field"><span>Email</span><input class="inp" name="email" type="email"></label>
        <label class="field"><span>Source</span><select class="inp" name="source">${opts(Object.entries(SOURCES).map(([k, v]) => [k, v.label]), 'project_enquiry')}</select></label>
      </div>
      <label class="field"><span>Requirement summary</span><input class="inp" name="summary" maxlength="300" placeholder="e.g. Brigade Barcelona · Kokapet"></label>
    </div><div class="dlg-f"><button type="button" class="btn out" data-act="close-modal">Cancel</button><button class="btn pri">${ic('plus')}Add lead</button></div></form>`,
  );
}

function mSimWebsite(kind = 'project_enquiry') {
  const projList = LV.props.length ? LV.props : PROPERTIES;
  const sampleNames = ['Aarav Mehta', 'Diya Kapoor', 'Ishaan Rao', 'Myra Reddy', 'Vihaan Shah'];
  const name = sampleNames[Math.floor(Math.random() * sampleNames.length)];
  const phone = '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0');

  let extra = '';
  if (kind === 'project_enquiry') {
    extra = `<label class="field"><span>Project</span><select class="inp" name="projectCode">${opts(projList.map((p) => [p.code, `${p.title} · ${p.location}`]), projList[0]?.code)}</select></label>`;
  } else if (kind === 'consultation') {
    extra = `<div class="frow">
      <label class="field"><span>Property Type</span><select class="inp" name="propertyType">${opts(['Apartments', 'Villas', 'Commercial Spaces'], 'Apartments')}</select></label>
      <label class="field"><span>BHK</span><select class="inp" name="bhk">${opts(['2 BHK', '3 BHK', '4 BHK', '5+ BHK'], '3 BHK')}</select></label>
    </div>
    <div class="frow">
      <label class="field"><span>Budget Range</span><select class="inp" name="budgetRange">${opts(BUDGETS.map((b) => [b.id, b.label]), '1.3-3')}</select></label>
      <label class="field"><span>Preferred Location</span><input class="inp" name="location" value="Kokapet"></label>
    </div>`;
  } else {
    extra = `<label class="field"><span>Chatbot question / message</span><textarea class="inp" name="message" style="min-height:72px">3 BHK apartments in Kokapet under 3 Cr</textarea></label>`;
  }

  openModal(
    `${head('Simulate Website Enquiry')}<form data-form="website" data-kind="${kind}" novalidate><div class="dlg-b fcol">
      <div class="seg seg-wrap">${SOURCE_TABS.slice(1).map(([k, l]) => `<button type="button" class="${k === kind ? 'on' : ''}" data-act="sim-kind" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="frow">
        <label class="field"><span>Name <i>*</i></span><input class="inp" name="name" value="${esc(name)}"></label>
        <label class="field"><span>Phone <i>*</i></span><input class="inp" name="phone" value="${esc(phone)}"></label>
      </div>
      ${kind !== 'callback' ? `<label class="field"><span>Email</span><input class="inp" name="email" type="email" value="${esc(name.toLowerCase().replace(/\s+/g, '.') + '@example.com')}"></label>` : ''}
      ${extra}
      <label class="chk"><input type="checkbox" name="consent" checked> I authorize Bridl360 consultants to contact me via phone, WhatsApp, or email.</label>
    </div><div class="dlg-f"><button type="button" class="btn out" data-act="close-modal">Cancel</button><button class="btn pri">${ic('globe')}Send to /v1/ingest/website</button></div></form>`,
  );
}

function mProperty(P) {
  LV.editing = P || null;
  const v = (k, d = '') => esc(P?.[k] ?? d);
  const PTYPE = { apartment: 'Apartment', villa: 'Villa', independent_house: 'Independent house', plot: 'Plot', commercial: 'Commercial' };
  const PSTATUS = { available: 'Available', upcoming: 'Upcoming', sold_out: 'Sold out' };
  const codeFrom = (t) => t.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

  openModal(
    `${head(P ? `Edit ${esc(P.title)}` : 'Add Property')}<form data-form="prop" novalidate><div class="dlg-b fcol">
      <label class="field"><span>Project name <i>*</i></span><input class="inp" name="title" value="${v('title')}" maxlength="160" data-in="prop-title" autofocus></label>
      <div class="frow">
        <label class="field"><span>Location <i>*</i></span><input class="inp" name="location" value="${v('location')}" maxlength="120"></label>
        <label class="field"><span>City</span><input class="inp" name="city" value="${v('city', 'Hyderabad')}" maxlength="80"></label>
      </div>
      <div class="frow">
        <label class="field"><span>Type</span><select class="inp" name="type">${opts(Object.entries(PTYPE), P?.type || 'apartment')}</select></label>
        <label class="field"><span>BHK</span><input class="inp" name="bhk" value="${v('bhk')}" maxlength="40" placeholder="e.g. 3 & 4 BHK"></label>
      </div>
      <div class="frow">
        <label class="field"><span>Starting price (₹, 0 = on request)</span><input class="inp" name="price" inputmode="numeric" value="${v('price', 0)}"></label>
        <label class="field"><span>Status</span><select class="inp" name="status">${opts(Object.entries(PSTATUS), P?.status || 'available')}</select></label>
      </div>
      <label class="field"><span>Code <i>*</i></span><input class="inp" name="code" value="${v('code')}" maxlength="40" ${P ? '' : 'data-auto="1"'} placeholder="${codeFrom('brigade-barcelona')}"></label>
    </div><div class="dlg-f"><button type="button" class="btn out" data-act="close-modal">Cancel</button><button class="btn pri">${ic('check')}${P ? 'Save changes' : 'Add property'}</button></div></form>`,
  );
}

function mMember(U) {
  LV.editing = U || null;
  const me = U && U.id === LV.me.id;
  openModal(
    `${head(U ? `Edit ${esc(U.name)}` : 'Add User')}<form data-form="member" novalidate><div class="dlg-b fcol">
      <div class="frow">
        <label class="field"><span>Full name <i>*</i></span><input class="inp" name="name" value="${esc(U?.name || '')}" autofocus></label>
        <label class="field"><span>Mobile</span><input class="inp" name="phone" value="${esc(U?.phone || '')}"></label>
      </div>
      ${U ? `<p class="small muted">Email: <b>${esc(U.email)}</b></p>` : `<label class="field"><span>Email <i>*</i></span><input class="inp" name="email" type="email"></label>`}
      <label class="field"><span>Role</span><select class="inp" name="role" ${me ? 'disabled' : ''}>${opts(Object.entries(ROLE), U?.role || 'sales')}</select></label>
      <label class="field"><span>${U ? 'New password (leave blank to keep current)' : 'Password *'}</span><input class="inp" name="password" type="password" autocomplete="new-password"></label>
      <p class="small muted">At least 10 characters, with a letter and a digit.</p>
    </div><div class="dlg-f"><button type="button" class="btn out" data-act="close-modal">Cancel</button><button class="btn pri">${U ? 'Save changes' : 'Create user'}</button></div></form>`,
  );
}

/* ---------- Form handlers ---------- */
const FORMS = {
  async login(f) {
    busy(f, true);
    try {
      const s = await API.login(f.email.value.trim(), f.password.value);
      await signedIn(s.user);
    } catch (e) {
      showLogin(e.status === 401 ? 'Wrong email or password.' : e.message, f.email.value.trim());
    }
  },
  async chpw(f) {
    clearErr(f);
    const cur = f.current.value;
    const pw = f.password.value;
    const problem = pwProblem(pw);
    if (!cur) return showErr(f, 'current', 'Enter your current password.');
    if (problem) return showErr(f, 'password', problem);
    if (f.confirm.value !== pw) return showErr(f, 'confirm', 'Passwords do not match.');
    busy(f, true);
    try {
      API.useSession(await API.post('/v1/auth/password', { currentPassword: cur, newPassword: pw }));
      f.reset();
      busy(f, false);
      toast('Password updated');
    } catch (e) {
      busy(f, false);
      showErr(f, /current/i.test(e.message) ? 'current' : 'password', e.message);
    }
  },
  async lead(f) {
    clearErr(f);
    const name = f.name.value.trim();
    const phone = f.phone.value.trim();
    const email = f.email.value.trim();
    const summary = f.summary.value.trim();
    if (!name) return showErr(f, 'name', 'Enter a name.');
    if (!phone) return showErr(f, 'phone', 'Enter a phone number.');
    busy(f, true);
    try {
      const created = await API.post('/v1/leads', {
        name,
        phone,
        email: email || undefined,
        source: f.source.value,
        summary: summary || undefined,
      });
      closeModal();
      toast('Lead saved');
      if (LV.route === 'leads') render();
      openDrawer(created.id);
    } catch (e) {
      busy(f, false);
      showErr(f, /phone/i.test(e.message) ? 'phone' : 'name', e.message);
    }
  },
  async website(f) {
    clearErr(f);
    if (!f.consent.checked) return toast('Consent checkbox is required.', { type: 'err' });
    const kind = f.dataset.kind;
    const body = {
      formType: kind,
      name: f.name.value.trim(),
      phone: f.phone.value.trim(),
      email: f.email?.value.trim() || undefined,
      consent: true,
      submissionId: crypto.randomUUID(),
      page: '/crm-simulator',
    };
    if (kind === 'project_enquiry') {
      const projList = LV.props.length ? LV.props : PROPERTIES;
      const proj = projList.find((p) => p.code === f.projectCode.value);
      if (proj) {
        body.projectId = proj.code.toLowerCase();
        body.projectName = proj.title;
        body.location = proj.location;
      }
    } else if (kind === 'consultation') {
      body.countryCode = '+91';
      body.propertyType = f.propertyType.value;
      body.bhk = f.bhk.value;
      body.budgetRange = f.budgetRange.value;
      body.location = f.location.value.trim();
    } else {
      body.message = f.message.value.trim();
    }
    busy(f, true);
    try {
      await API.post('/v1/ingest/website', body, { headers: { 'x-site-key': window.B360?.siteKey || '' }, retry: false });
      closeModal();
      toast('Website lead received');
      if (LV.route === 'leads') render();
    } catch (e) {
      busy(f, false);
      toast(e.status === 401 ? 'Invalid site key. Check WEBSITE_FORM_KEY.' : e.message, { type: 'err' });
    }
  },
  async note(f) {
    const body = f.body.value.trim();
    if (!body) return toast('Write a note first.', { type: 'err' });
    const id = f.dataset.id;
    try {
      await API.post(`/v1/leads/${id}/notes`, { body });
      toast('Note added');
      const L = await API.get(`/v1/leads/${id}`);
      renderDrawer(L);
      if (LV.route === 'leads') render();
    } catch (e) {
      fail(e);
    }
  },
  async prop(f) {
    clearErr(f);
    const P = LV.editing;
    const g = (k) => f[k].value.trim();
    const price = Number(g('price') || 0);
    const code = g('code').toUpperCase().replace(/[^A-Z0-9-]+/g, '-').replace(/^-|-$/g, '');
    if (!g('title')) return showErr(f, 'title', 'Enter the project name.');
    if (!g('location')) return showErr(f, 'location', 'Enter the location.');
    if (!Number.isFinite(price) || price < 0) return showErr(f, 'price', 'Enter 0 or a valid amount.');
    if (code.length < 2) return showErr(f, 'code', 'Enter a code (e.g. BRIGADE-BARCELONA).');
    const body = {
      title: g('title'),
      location: g('location'),
      city: g('city') || 'Hyderabad',
      type: f.type.value,
      bhk: g('bhk') || null,
      price: Math.round(price),
      status: f.status.value,
      code,
    };
    busy(f, true);
    try {
      const saved = P ? await API.patch(`/v1/properties/${P.id}`, body) : await API.post('/v1/properties', body);
      closeModal();
      toast(P ? `${saved.title} updated` : `${saved.title} added`);
      render();
    } catch (e) {
      busy(f, false);
      showErr(f, /code|exists/i.test(e.message) ? 'code' : 'title', e.message);
    }
  },
  async member(f) {
    clearErr(f);
    const U = LV.editing;
    const name = f.name.value.trim();
    const email = f.email?.value.trim();
    const phone = f.phone.value.trim();
    const pw = f.password.value;
    if (!name) return showErr(f, 'name', 'Enter a name.');
    if (!U && !/^\S+@\S+\.\S+$/.test(email)) return showErr(f, 'email', 'Enter a valid email.');
    if (!U || pw) {
      const p = pwProblem(pw);
      if (p) return showErr(f, 'password', p);
    }
    busy(f, true);
    try {
      if (U) {
        await API.patch(`/v1/users/${U.id}`, {
          name,
          phone: phone || null,
          ...(f.role.value !== U.role && { role: f.role.value }),
          ...(pw && { password: pw }),
        });
        toast(`${name} updated`);
      } else {
        await API.post('/v1/users', { name, email, phone: phone || undefined, role: f.role.value, password: pw });
        toast(`${name} created`);
      }
      closeModal();
      render();
    } catch (e) {
      busy(f, false);
      showErr(f, /email|exists/i.test(e.message) ? 'email' : 'name', e.message);
    }
  },
};

/* ---------- Actions ---------- */
const A = {
  nav: () => document.body.classList.toggle('nav-open'),
  go: (el) => go(el.dataset.to),
  reload: () => render(),
  'source-tab': (el) => {
    LV.leads.source = el.dataset.v;
    resetPaging();
    render();
  },
  'kpi-status': (el) => {
    LV.leads.status = el.dataset.v || '';
    resetPaging();
    render();
  },
  'clear-filters': () => {
    Object.assign(LV.leads, { source: 'all', status: '', q: '' });
    resetPaging();
    render();
  },
  lpage: (el) => {
    const f = LV.leads;
    const d = +el.dataset.v;
    if (d > 0 && f.next) {
      f.cursors[f.page + 1] = f.next;
      f.page++;
    } else if (d < 0 && f.page > 0) {
      f.page--;
    }
    refetchLeads();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },
  'open-lead': (el) => {
    $('#sres').hidden = true;
    $('#q').value = '';
    openDrawer(el.dataset.id);
  },
  'close-drawer': () => closeDrawer(),
  'add-lead': () => mAddLead(),
  'sim-website': () => mSimWebsite(),
  'sim-kind': (el) => mSimWebsite(el.dataset.v),
  'del-lead': (el) => {
    const id = el.dataset.id;
    const name = el.dataset.name;
    confirmBox({
      title: 'Delete lead?',
      body: `${name} and all its notes and history will be removed.`,
      ok: 'Delete',
      danger: true,
      onOk: async () => {
        try {
          await API.del(`/v1/leads/${id}`);
          closeDrawer();
          toast(`${name} deleted`);
          if (LV.route === 'leads') render();
        } catch (e) {
          fail(e);
        }
      },
    });
  },
  'add-prop': () => mProperty(),
  'edit-prop': (el) => mProperty(LV.props.find((p) => p.id === el.dataset.id)),
  'add-member': () => mMember(),
  'edit-member': (el) => mMember(LV.users.find((u) => u.id === el.dataset.id)),
  'member-active': (el) => {
    const U = LV.users.find((u) => u.id === el.dataset.id);
    const active = el.dataset.v === 'true';
    API.patch(`/v1/users/${U.id}`, { active })
      .then(() => {
        toast(active ? `${U.name} reactivated` : `${U.name} deactivated`);
        render();
      })
      .catch(fail);
  },
  logout: async () => {
    await API.logout().catch(() => {});
    location.hash = '';
    showLogin();
  },
  'close-modal': () => closeModal(),
  'confirm-ok': () => {
    const f = confirmFn;
    confirmFn = null;
    closeModal();
    f?.();
  },
};

const IN = {
  'leads-q': (el) => {
    LV.leads.q = el.value;
    resetPaging();
    refetchLeads();
  },
  'prop-title': (el) => {
    const c = el.form.code;
    if (c.dataset.auto) c.value = el.value.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  },
};

const CH = {
  'lead-filter-status': (el) => {
    LV.leads.status = el.value;
    resetPaging();
    render();
  },
  'row-status': async (el) => {
    const id = el.dataset.id;
    const status = el.value;
    el.className = `status-sel s-${status}`;
    try {
      const updated = await API.patch(`/v1/leads/${id}`, { status });
      toast(`Status updated to ${STATUS[status].label}`);
      if (String(LV.drawerId) === String(id)) renderDrawer(updated);
      if (LV.route === 'leads') render();
    } catch (e) {
      fail(e);
      render();
    }
  },
  'drawer-status': async (el) => {
    const id = el.dataset.id;
    const status = el.value;
    el.className = `status-sel s-${status}`;
    try {
      const updated = await API.patch(`/v1/leads/${id}`, { status });
      toast(`Status updated to ${STATUS[status].label}`);
      renderDrawer(updated);
      if (LV.route === 'leads') render();
    } catch (e) {
      fail(e);
    }
  },
};

let sTimer;
function searchLeads() {
  clearTimeout(sTimer);
  const q = $('#q').value.trim();
  const box = $('#sres');
  if (q.length < 2) {
    box.hidden = true;
    return;
  }
  sTimer = setTimeout(async () => {
    try {
      const r = await API.get('/v1/leads', { q, limit: 7 });
      if ($('#q').value.trim() !== q) return;
      box.hidden = false;
      box.innerHTML = r.items.length
        ? r.items
            .map(
              (l, i) =>
                `<button data-act="open-lead" data-id="${l.id}" class="${i === 0 ? 'hl' : ''}">${avatar(l.name, 'sm')}<div><b>${esc(l.name)}</b><div class="small muted">${esc(fmtPh(l.phone))} · ${esc(l.summary)}</div></div></button>`,
            )
            .join('')
        : `<div class="empty small">No leads match “${esc(q)}”.</div>`;
    } catch (e) {
      fail(e);
    }
  }, 200);
}

/* ---------- Events ---------- */
document.addEventListener('click', (e) => {
  if (e.target.matches('[data-scrim]')) return closeModal();
  if (e.target.matches('[data-drawer-scrim]')) return closeDrawer();
  if (!e.target.closest('.search')) $('#sres').hidden = true;
  if (e.target.closest('.toast button')) e.target.closest('.toast').remove();
  if (e.target.closest('select.status-sel')) return;
  const el = e.target.closest('[data-act]');
  if (el && A[el.dataset.act]) {
    e.preventDefault();
    A[el.dataset.act](el, e);
    return;
  }
  const row = e.target.closest('tr[data-lead]');
  if (row) openDrawer(row.dataset.lead);
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'q') return searchLeads();
  const k = e.target.dataset.in;
  if (k && IN[k]) IN[k](e.target);
});
document.addEventListener('change', (e) => {
  const k = e.target.dataset.ch;
  if (k && CH[k]) CH[k](e.target);
});
document.addEventListener('submit', (e) => {
  const f = e.target.dataset.form;
  if (f && FORMS[f]) {
    e.preventDefault();
    FORMS[f](e.target);
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if ($('#modal').innerHTML) closeModal();
    else if ($('#drawer').innerHTML) closeDrawer();
    $('#sres').hidden = true;
  }
  if (e.target.id === 'q' && e.key === 'Enter') {
    const b = $('#sres button');
    if (b) b.click();
  }
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
    e.preventDefault();
    $('#q').focus();
  }
});
window.addEventListener('hashchange', render);

/* ---------- Boot ---------- */
(async function start() {
  const s = await API.resume();
  if (s) await signedIn(s.user).catch((e) => showLogin(e.message));
  else showLogin();
})();
}
