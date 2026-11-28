// Arkana · aplicación web progresiva
// Tres apartados sobre la misma API:
//   1. Sitio de presencia (#inicio, #cartas, #servicios): datos públicos en vivo.
//   2. Portal del jugador (#jugador): cuenta, galería, escaneo NFC, historial y clasificación.
//   3. Panel de administración (#admin): indicadores, usuarios, chips NFC y partidas.
// Todo el contenido que llega del servidor se inserta como texto (nunca como HTML).
import { api, session } from './api.js';
import { ELEMENTS, ELEMENT_CYCLE, RARITIES } from './config.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Crea un elemento DOM. Los hijos de tipo texto se agregan como nodos de texto. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'style') for (const [p, v] of Object.entries(value)) node.style.setProperty(p, v);
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node && key !== 'list') node[key] = value;
    else node.setAttribute(key, value);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
const fmtDateTime = (iso) =>
  iso ? new Date(iso).toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
const fmtNum = (n) => (typeof n === 'number' ? n.toLocaleString('es-MX') : '—');
const normalizeUid = (v) => String(v ?? '').replace(/[^0-9a-f]/gi, '').toUpperCase();

let toastTimer;
function toast(message, isError = false) {
  const t = $('#toast');
  t.textContent = message;
  t.classList.toggle('error', isError);
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 4200);
}

function emptyRow(tbody, cols, text) {
  tbody.replaceChildren(el('tr', {}, el('td', { class: 'empty', colSpan: cols }, text)));
}

/* =====================================================================
   Cartas
   ===================================================================== */
const state = { catalog: null, me: null, gallery: [] };

function cardArt(card) {
  const meta = ELEMENTS[card.element] || { label: card.element, color: '#B894FF' };
  const wrap = el('div', { class: 'tcg-art' });
  const glyph = () => el('span', { class: 'tcg-glyph', 'aria-hidden': 'true' }, (card.name || '?').charAt(0));
  const key = card.art || card.slug;
  if (key && /^[a-z0-9_]+$/.test(key)) {
    const img = el('img', { src: `assets/cards/${key}.jpg`, alt: `Ilustración de ${card.name}`, loading: 'lazy', width: 320, height: 320 });
    img.addEventListener('error', () => img.replaceWith(glyph()), { once: true });
    wrap.append(img);
  } else {
    wrap.append(glyph());
  }
  wrap.style.setProperty('--el', meta.color);
  return wrap;
}

function cardTile(card, { locked = false } = {}) {
  const meta = ELEMENTS[card.element] || { label: card.element, color: '#B894FF' };
  const rarity = RARITIES[Math.max(0, Math.min(3, card.rarity ?? 0))];
  const tile = el(
    'button',
    { class: `tcg${locked ? ' locked' : ''}`, type: 'button', 'aria-label': `${card.name}, ${meta.label}, ${rarity.label}${locked ? ', bloqueada' : ''}`, onclick: () => openCard(card) },
    cardArt(card),
    el('span', { class: 'tcg-name' }, card.name),
    el('span', { class: 'tcg-meta' }, el('span', { class: 'chip' }, meta.label), el('span', { class: 'rarity' }, rarity.label)),
    el('span', { class: 'tcg-stats' },
      el('span', {}, el('b', {}, card.hp), 'PV'),
      el('span', {}, el('b', {}, card.attack), 'ATQ'),
      el('span', {}, el('b', {}, card.defense), 'DEF'),
      el('span', {}, el('b', {}, card.speed), 'VEL')),
  );
  tile.style.setProperty('--el', meta.color);
  tile.style.setProperty('--rc', rarity.color);
  return tile;
}

function openCard(card) {
  const meta = ELEMENTS[card.element] || { label: card.element, color: '#B894FF' };
  const rarity = RARITIES[Math.max(0, Math.min(3, card.rarity ?? 0))];
  const stat = (label, value) => el('div', {}, el('small', {}, label), el('b', {}, value));
  const body = el('div', { class: 'dlg-grid' },
    cardArt(card),
    el('div', {},
      el('p', { class: 'eyebrow' }, `${meta.label} · ${rarity.label}`),
      el('h2', { id: 'dlg-name' }, card.name),
      card.lore ? el('p', { class: 'muted' }, card.lore) : null,
      el('div', { class: 'dlg-stats' },
        stat('Puntos de vida', card.hp), stat('Ataque', card.attack), stat('Defensa', card.defense),
        stat('Velocidad', card.speed), stat('Maná', card.mana ?? '—'), stat('Elemento', meta.label)),
      card.skill_name
        ? el('div', { class: 'skill' },
            el('h3', {}, card.skill_name),
            el('p', { class: 'muted' }, `Costo de maná: ${card.skill_mana_cost} · Poder: ${card.skill_power}`))
        : null),
  );
  body.style.setProperty('--el', meta.color);
  body.style.setProperty('--rc', rarity.color);
  $('#dlg-body').replaceChildren(body);
  $('#card-dialog').showModal();
}

async function loadCatalog() {
  if (state.catalog) return state.catalog;
  const { cards } = await api.publicCatalog();
  state.catalog = cards;
  return cards;
}

/* =====================================================================
   Sitio de presencia
   ===================================================================== */
async function checkApi() {
  const box = $('#api-status');
  const text = $('.api-status-text', box);
  try {
    const h = await api.health();
    const up = h && h.status === 'up';
    box.classList.toggle('up', up);
    box.classList.toggle('down', !up);
    text.textContent = up ? 'Servidor en línea en Microsoft Azure' : 'El servidor no respondió correctamente';
  } catch {
    box.classList.add('down');
    text.textContent = 'Servidor fuera de línea por el momento';
  }
}

async function loadPublicStats() {
  try {
    const stats = await api.publicStats();
    for (const node of $$('[data-stat]')) node.textContent = fmtNum(stats[node.dataset.stat]);
  } catch { /* las cifras se quedan en guion */ }
}

async function renderElements() {
  const box = $('#element-cycle');
  let table = [];
  try { ({ effectiveness: table } = await api.publicEffectiveness()); } catch { /* se usa el ciclo conocido */ }
  const mult = (a, d) => table.find((r) => r.attacker === a && r.defender === d)?.multiplier;
  box.replaceChildren(...ELEMENT_CYCLE.map((key, i) => {
    const strong = ELEMENT_CYCLE[(i + 1) % ELEMENT_CYCLE.length];
    const weak = ELEMENT_CYCLE[(i + ELEMENT_CYCLE.length - 1) % ELEMENT_CYCLE.length];
    const x2 = mult(key, strong) ?? 2;
    const x05 = mult(key, weak) ?? 0.5;
    const card = el('article', { class: 'elem' },
      el('h3', {}, ELEMENTS[key].label),
      el('p', {}, 'Fuerte contra ', el('b', {}, ELEMENTS[strong].label), ` (x${x2})`),
      el('p', {}, 'Débil contra ', el('b', {}, ELEMENTS[weak].label), ` (x${x05})`));
    card.style.setProperty('--el', ELEMENTS[key].color);
    return card;
  }));
}

async function renderFeatured() {
  const box = $('#featured-cards');
  try {
    const cards = await loadCatalog();
    const featured = cards
      .filter((c) => c.art || c.slug)
      .sort((a, b) => (b.rarity ?? 0) - (a.rarity ?? 0) || a.id - b.id)
      .slice(0, 6);
    box.replaceChildren(...featured.map((c) => cardTile(c)));
  } catch (e) {
    box.replaceChildren(el('p', { class: 'muted' }, `No se pudo cargar el catálogo: ${e.message}`));
  }
}

function setupCatalogFilters() {
  const elSel = $('#catalog-element');
  const rSel = $('#catalog-rarity');
  for (const [key, meta] of Object.entries(ELEMENTS)) elSel.append(el('option', { value: key }, meta.label));
  RARITIES.forEach((r, i) => rSel.append(el('option', { value: String(i) }, r.label)));
  for (const node of [$('#catalog-search'), elSel, rSel]) node.addEventListener('input', renderCatalog);
}

async function renderCatalog() {
  const grid = $('#catalog-grid');
  try {
    const cards = await loadCatalog();
    const q = $('#catalog-search').value.trim().toLowerCase();
    const elem = $('#catalog-element').value;
    const rar = $('#catalog-rarity').value;
    const list = cards.filter((c) =>
      (!q || c.name.toLowerCase().includes(q) || (c.skill_name || '').toLowerCase().includes(q)) &&
      (!elem || c.element === elem) &&
      (rar === '' || String(c.rarity ?? 0) === rar));
    $('#catalog-count').textContent = `${list.length} de ${cards.length} cartas`;
    grid.replaceChildren(...list.map((c) => cardTile(c)));
  } catch (e) {
    grid.replaceChildren(el('p', { class: 'muted' }, `No se pudo cargar el catálogo: ${e.message}`));
  }
}

/* =====================================================================
   Sesión y portal del jugador
   ===================================================================== */
async function refreshSession() {
  if (!session.token) {
    state.me = null;
  } else {
    try { state.me = await api.me(); } catch { state.me = null; }
  }
  $('.admin-link').hidden = !state.me?.is_admin;
  return state.me;
}

function bindTabs(container, onChange) {
  const tabs = $$('[role="tab"]', container);
  tabs.forEach((tab) => tab.addEventListener('click', () => {
    tabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
    onChange(tab.dataset.tab, tab);
  }));
}

function showPanel(scope, name) {
  for (const panel of $$('[data-panel]', scope)) panel.hidden = panel.dataset.panel !== name;
}

function setupAuthForms() {
  const loginForm = $('#login-form');
  const registerForm = $('#register-form');
  bindTabs($('#auth-panel .tabs'), (_, tab) => {
    loginForm.hidden = tab.id !== 'tab-login';
    registerForm.hidden = tab.id !== 'tab-register';
  });

  const submit = (form, action) => form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!form.reportValidity()) return;
    const btn = $('button[type="submit"]', form);
    btn.disabled = true;
    try {
      const data = Object.fromEntries(new FormData(form));
      const res = await action(data);
      session.token = res.token;
      form.reset();
      await refreshSession();
      toast(`Bienvenido, ${res.user.username}`);
      renderPlayer();
    } catch (e) {
      toast(e.message, true);
    } finally {
      btn.disabled = false;
    }
  });
  submit(loginForm, (d) => api.login(d.email, d.password));
  submit(registerForm, (d) => api.register(d.username, d.email, d.password));

  $('#logout-btn').addEventListener('click', () => {
    session.token = null;
    state.me = null;
    $('.admin-link').hidden = true;
    toast('Sesión cerrada');
    renderPlayer();
  });
}

async function renderPlayer() {
  const me = state.me;
  $('#auth-panel').hidden = Boolean(me);
  $('#player-panel').hidden = !me;
  if (!me) return;

  $('#player-name').textContent = me.username;
  $('#player-since').textContent = `Jugador desde ${fmtDate(me.created_at)}${me.is_admin ? ' · Administrador' : ''}`;
  const total = me.wins + me.losses;
  $('#stat-wins').textContent = fmtNum(me.wins);
  $('#stat-losses').textContent = fmtNum(me.losses);
  $('#stat-rate').textContent = total ? `${Math.round((me.wins / total) * 100)}%` : '—';

  const current = $('#player-tabs [aria-selected="true"]').dataset.tab;
  await loadPlayerTab(current);
}

async function loadPlayerTab(name) {
  showPanel($('#player-panel'), name);
  try {
    if (name === 'galeria') await renderGallery();
    if (name === 'historial') await renderHistory();
    if (name === 'clasificacion') await renderLeaderboard();
  } catch (e) {
    toast(e.message, true);
    if (e.status === 401) { await refreshSession(); renderPlayer(); }
  }
}

async function renderGallery() {
  const [catalog, { cards }] = await Promise.all([loadCatalog(), api.gallery()]);
  state.gallery = cards;
  const owned = new Set(cards.map((c) => c.id));
  $('#stat-gallery').textContent = fmtNum(owned.size);
  $('#gallery-progress').textContent = `Has desbloqueado ${owned.size} de ${catalog.length} cartas. Las cartas en gris aún no las escaneas.`;
  $('#gallery-bar').style.width = `${catalog.length ? (owned.size / catalog.length) * 100 : 0}%`;
  const sorted = [...catalog].sort((a, b) => Number(owned.has(b.id)) - Number(owned.has(a.id)) || a.id - b.id);
  $('#gallery-grid').replaceChildren(...sorted.map((c) => cardTile(c, { locked: !owned.has(c.id) })));
}

async function renderHistory() {
  const rows = await api.history(30);
  const tbody = $('#history-table tbody');
  if (!rows.length) return emptyRow(tbody, 3, 'Aún no tienes partidas. Juega desde la aplicación móvil.');
  tbody.replaceChildren(...rows.map((r) => el('tr', {},
    el('td', {}, fmtDateTime(r.played_at)),
    el('td', {}, r.opponent_username),
    el('td', { class: r.result === 'WIN' ? 'win' : 'loss' }, r.result === 'WIN' ? 'Victoria' : 'Derrota'))));
}

async function renderLeaderboard() {
  const { players } = await api.leaderboard(20);
  const tbody = $('#leader-table tbody');
  if (!players.length) return emptyRow(tbody, 4, 'Todavía no hay partidas registradas.');
  tbody.replaceChildren(...players.map((p, i) => el('tr', {},
    el('td', {}, `${i + 1}`),
    el('td', {}, p.username, state.me && p.username === state.me.username ? ' (tú)' : ''),
    el('td', {}, fmtNum(p.wins)),
    el('td', {}, fmtNum(p.losses)))));
}

/* ---------- Escaneo de cartas (módulo principal) ---------- */
// Web NFC solo funciona en Chrome para Android (en escritorio el objeto existe pero no lee chips)
const nfcSupported = 'NDEFReader' in window && /Android/i.test(navigator.userAgent);

/** Lee el número de serie de un chip con Web NFC (Chrome para Android). */
async function readNfcSerial(ring) {
  const reader = new window.NDEFReader();
  const controller = new AbortController();
  ring?.classList.add('reading');
  try {
    await reader.scan({ signal: controller.signal });
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('No se detectó ningún chip. Intenta de nuevo.')), 20000);
      reader.addEventListener('reading', (ev) => { clearTimeout(timer); resolve(ev.serialNumber); }, { once: true });
      reader.addEventListener('readingerror', () => { clearTimeout(timer); reject(new Error('No se pudo leer el chip.')); }, { once: true });
    });
  } finally {
    controller.abort();
    ring?.classList.remove('reading');
  }
}

async function validateCard(uid) {
  const out = $('#scan-result');
  const nfc = normalizeUid(uid);
  if (nfc.length < 8) { toast('Escribe un UID válido (hexadecimal).', true); return; }
  out.replaceChildren(el('p', { class: 'muted' }, 'Validando con el servidor…'));
  try {
    const { card, newly_unlocked: isNew } = await api.scan(nfc);
    out.replaceChildren(
      el('p', { class: isNew ? 'badge-new' : 'muted' }, isNew ? 'Carta nueva desbloqueada' : 'Carta auténtica: ya estaba en tu galería'),
      cardTile(card));
    if (isNew) $('#stat-gallery').textContent = fmtNum(Number($('#stat-gallery').textContent.replace(/\D/g, '') || 0) + 1);
  } catch (e) {
    out.replaceChildren(el('p', { class: 'loss' }, e.message));
  }
}

function setupScan() {
  const btn = $('#nfc-btn');
  btn.hidden = !nfcSupported;
  if (nfcSupported) $('#nfc-hint').textContent = 'Toca el botón y acerca la carta a la parte trasera del teléfono.';
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    try {
      const serial = await readNfcSerial($('.scan-ring'));
      $('#scan-form [name="nfc"]').value = serial;
      await validateCard(serial);
    } catch (e) {
      toast(e.message || 'No se pudo usar NFC en este dispositivo.', true);
    } finally {
      btn.disabled = false;
    }
  });
  $('#scan-form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    validateCard($('#scan-form [name="nfc"]').value);
  });
}

/* =====================================================================
   Panel de administración
   ===================================================================== */
async function renderAdmin() {
  const isAdmin = Boolean(state.me?.is_admin);
  $('#admin-denied').hidden = isAdmin;
  $('#admin-panel').hidden = !isAdmin;
  if (!isAdmin) return;
  try {
    const kpi = await api.adminOverview();
    for (const node of $$('[data-kpi]')) {
      const key = node.dataset.kpi;
      node.textContent = key.endsWith('_last_7_days') ? `+${fmtNum(kpi[key])} en 7 días` : fmtNum(kpi[key]);
    }
  } catch (e) {
    toast(e.message, true);
    if (e.status === 401 || e.status === 403) { await refreshSession(); return renderAdmin(); }
  }
  await loadAdminTab($('#admin-tabs [aria-selected="true"]').dataset.tab);
}

async function loadAdminTab(name) {
  showPanel($('#admin-panel'), name);
  try {
    if (name === 'usuarios') await renderUsers($('#user-search [name="q"]').value);
    if (name === 'chips') await renderTags();
    if (name === 'uso') await renderUsage();
    if (name === 'partidas') await renderMatches();
  } catch (e) {
    toast(e.message, true);
  }
}

async function renderUsers(q = '') {
  const { users } = await api.adminUsers(q.trim());
  const tbody = $('#users-table tbody');
  if (!users.length) return emptyRow(tbody, 6, 'No hay usuarios que coincidan con la búsqueda.');
  tbody.replaceChildren(...users.map((u) => {
    const isSelf = u.id === state.me.id;
    const next = u.role === 'admin' ? 'player' : 'admin';
    const toggle = isSelf ? el('span', { class: 'muted' }, '(tu cuenta)') : el('button', {
      class: 'btn btn-ghost btn-small', type: 'button',
      onclick: async (ev) => {
        ev.currentTarget.disabled = true;
        try {
          await api.adminSetRole(u.id, next);
          toast(`${u.username} ahora es ${next === 'admin' ? 'administrador' : 'jugador'}`);
          await renderUsers($('#user-search [name="q"]').value);
        } catch (e) { toast(e.message, true); }
      },
    }, next === 'admin' ? 'Hacer administrador' : 'Quitar administrador');
    return el('tr', {},
      el('td', {}, el('strong', {}, u.username)),
      el('td', {}, u.email),
      el('td', {}, `${u.wins} / ${u.losses}`),
      el('td', {}, fmtNum(u.cards_unlocked)),
      el('td', {}, fmtDate(u.created_at)),
      el('td', {}, el('span', { class: `role${u.is_admin ? ' admin' : ''}` }, u.is_admin ? 'Administrador' : 'Jugador'), ' ', toggle));
  }));
}

async function renderTags() {
  const [{ tags }, catalog] = await Promise.all([api.adminTags(), loadCatalog()]);
  const select = $('#tag-form [name="card"]');
  if (!select.options.length) {
    select.append(...catalog.map((c) => el('option', { value: String(c.id) }, `${c.id} · ${c.name} (${ELEMENTS[c.element]?.label ?? c.element})`)));
  }
  const tbody = $('#tags-table tbody');
  if (!tags.length) return emptyRow(tbody, 5, 'No hay chips registrados.');
  tbody.replaceChildren(...tags.map((t) => el('tr', {},
    el('td', { class: 'mono' }, t.nfc_id),
    el('td', {}, t.card_name),
    el('td', {}, ELEMENTS[t.element]?.label ?? t.element),
    el('td', {}, fmtDate(t.registered_at)),
    el('td', {}, el('button', {
      class: 'btn btn-danger btn-small', type: 'button',
      onclick: async (ev) => {
        const btn = ev.currentTarget;
        if (btn.dataset.confirm !== '1') { btn.dataset.confirm = '1'; btn.textContent = 'Confirmar baja'; return; }
        btn.disabled = true;
        try {
          await api.adminDeleteTag(t.nfc_id);
          toast(`Chip ${t.nfc_id} dado de baja`);
          await renderTags();
        } catch (e) { toast(e.message, true); btn.disabled = false; }
      },
    }, 'Dar de baja')))));
}

async function renderUsage() {
  const { cards } = await api.adminCards();
  $('#usage-table tbody').replaceChildren(...cards.map((c) => el('tr', {},
    el('td', {}, c.id),
    el('td', {}, el('strong', {}, c.name)),
    el('td', {}, ELEMENTS[c.element]?.label ?? c.element),
    el('td', {}, RARITIES[c.rarity ?? 0]?.label ?? ''),
    el('td', {}, fmtNum(c.chips)),
    el('td', {}, fmtNum(c.unlocked_by)))));
}

async function renderMatches() {
  const { matches } = await api.adminMatches();
  const tbody = $('#matches-table tbody');
  if (!matches.length) return emptyRow(tbody, 4, 'Todavía no hay partidas registradas.');
  tbody.replaceChildren(...matches.map((m) => el('tr', {},
    el('td', {}, fmtDateTime(m.played_at)),
    el('td', {}, m.player1),
    el('td', {}, m.player2),
    el('td', { class: 'win' }, m.winner))));
}

function setupAdmin() {
  $('#user-search').addEventListener('submit', (ev) => {
    ev.preventDefault();
    renderUsers($('#user-search [name="q"]').value).catch((e) => toast(e.message, true));
  });
  $('#tag-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    const uid = normalizeUid(form.nfc.value);
    if (uid.length < 8) return toast('Escribe un UID válido (hexadecimal).', true);
    try {
      const { tag } = await api.adminSaveTag(uid, Number(form.card.value));
      toast(`Chip ${tag.nfc_id} vinculado a ${tag.card_name}`);
      form.nfc.value = '';
      await renderTags();
    } catch (e) { toast(e.message, true); }
  });
  const nfcBtn = $('#admin-nfc-btn');
  nfcBtn.hidden = !nfcSupported;
  nfcBtn.addEventListener('click', async () => {
    try { $('#tag-form [name="nfc"]').value = normalizeUid(await readNfcSerial()); } catch (e) { toast(e.message, true); }
  });
}

/* =====================================================================
   Navegación, instalación y modo sin conexión
   ===================================================================== */
const ROUTES = ['inicio', 'cartas', 'servicios', 'jugador', 'admin'];

async function route() {
  const name = ROUTES.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'inicio';
  for (const view of $$('.view')) view.hidden = view.dataset.view !== name;
  for (const link of $$('.nav a')) {
    if (link.dataset.route === name) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  $('#nav').classList.remove('open');
  $('.menu-toggle').setAttribute('aria-expanded', 'false');
  window.scrollTo({ top: 0 });
  document.title = {
    inicio: 'Arkana · Juego de cartas con NFC',
    cartas: 'Catálogo de cartas · Arkana',
    servicios: 'Servicios desarrollados · Arkana',
    jugador: 'Portal del jugador · Arkana',
    admin: 'Administración · Arkana',
  }[name];

  if (name === 'cartas') renderCatalog();
  if (name === 'jugador') renderPlayer();
  if (name === 'admin') renderAdmin();
}

function setupShell() {
  $('.menu-toggle').addEventListener('click', (ev) => {
    const open = $('#nav').classList.toggle('open');
    ev.currentTarget.setAttribute('aria-expanded', String(open));
  });
  $('#dlg-close').addEventListener('click', () => $('#card-dialog').close());
  $('#card-dialog').addEventListener('click', (ev) => { if (ev.target === ev.currentTarget) ev.currentTarget.close(); });

  bindTabs($('#player-tabs'), (name) => loadPlayerTab(name));
  bindTabs($('#admin-tabs'), (name) => loadAdminTab(name));

  const updateOnline = () => { $('#offline-banner').hidden = navigator.onLine; };
  window.addEventListener('online', updateOnline);
  window.addEventListener('offline', updateOnline);
  updateOnline();

  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (ev) => {
    ev.preventDefault();
    deferredPrompt = ev;
    $('#install-btn').hidden = false;
  });
  $('#install-btn').addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    $('#install-btn').hidden = true;
  });
  window.addEventListener('appinstalled', () => toast('Arkana se instaló en tu dispositivo'));

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* el sitio funciona igual sin modo sin conexión */ });
  }
}

async function main() {
  setupShell();
  setupCatalogFilters();
  setupAuthForms();
  setupScan();
  setupAdmin();
  window.addEventListener('hashchange', route);

  checkApi();
  loadPublicStats();
  renderElements();
  renderFeatured();
  await refreshSession();
  route();
}

main();
