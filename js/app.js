// La Vitrina de Álvaro — web estática que lee data/*.json (generados por scripts/sync-steam.mjs)
import { crearTema } from './temas.js';

const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');
const modal = $('#modal');
const modalBody = $('#modal-body');
const tip = $('#tooltip');

const CDN = 'https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps';
const SECTIONS = [
  { key: 'completados', title: 'Completados', emoji: '🏆' },
  { key: 'encurso', title: 'Completando ahora', emoji: '🎮' },
  { key: 'acompletar', title: 'A completar', emoji: '🎯' },
  { key: 'buenos', title: 'Juegos buenos', emoji: '⭐' },
];
const SORTS = {
  progreso: ['Progreso', (a, b) => (b.pct || 0) - (a.pct || 0) || a.name.localeCompare(b.name)],
  reciente: ['Jugado hace poco', (a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0)],
  logro: ['Último logro', (a, b) => (b.lastUnlock || 0) - (a.lastUnlock || 0)],
  horas: ['Horas jugadas', (a, b) => (b.playtime || 0) - (a.playtime || 0)],
  nombre: ['Nombre', (a, b) => a.name.localeCompare(b.name, 'es')],
  logros: ['Nº de logros', (a, b) => (b.total || 0) - (a.total || 0)],
};

const state = {
  filter: localStorage.getItem('filter') || 'todos',
  sort: localStorage.getItem('sort') || 'logro',
  q: '',
  spoilers: localStorage.getItem('spoilers') === '1',
  achView: 'todos',
};
let D = null; // datos cargados
const achCache = new Map();

// ---------- utilidades ----------
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtH = (min) => (min >= 60 ? `${Math.round(min / 60).toLocaleString('es')} h` : `${min || 0} min`);
const fmtDate = (t) => new Date(t * 1000).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
const fmtDay = (t) => new Date(t * 1000).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const pctTxt = (p) => (p == null ? '' : `${p < 1 ? p.toFixed(1) : Math.round(p)}%`);
function ago(t) {
  const s = Date.now() / 1000 - t;
  if (s < 90) return 'hace un momento';
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  return `hace ${Math.round(s / 86400)} d`;
}
async function getJson(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}
function repoUrl() {
  const m = location.hostname.match(/^([^.]+)\.github\.io$/);
  const repo = location.pathname.split('/').filter(Boolean)[0];
  return m ? `https://github.com/${m[1]}/${repo || m[1] + '.github.io'}` : null;
}

// ---------- datos ----------
async function load() {
  const [games, cols, activity] = await Promise.all([
    getJson('data/games.json'),
    getJson('data/collections.json'),
    getJson('data/activity.json').catch(() => ({ recent: [], byDay: {}, rarest: [], guides: [], dlc: [] })),
  ]);
  const G = games.games || {};
  const get = (id) => G[id] || { appid: id, name: `App ${id}`, total: 0, unlocked: 0, pct: 0 };
  const c = cols.collections || {};
  const inCompl = new Set(c.completados || []);

  const auto = Object.values(G).filter((g) => g.total > 0 && g.unlocked === g.total && !inCompl.has(g.appid));
  const completados = [...(c.completados || []).map(get).map((g) => (g.total > g.unlocked ? { ...g, _missing: g.total - g.unlocked } : g)),...auto.map((g) => ({ ...g, _auto: true }))];
  const doneIds = new Set(completados.map((g) => g.appid));
  const twoWeeks = Date.now() / 1000 - 14 * 86400;
  const encursoIds = new Set([
    ...(c.completando || []),
    ...Object.values(G).filter((g) => g.lastPlayed > twoWeeks && g.total > 0 && g.unlocked < g.total).map((g) => g.appid),
  ]);
  const sets = {
    completados,
    encurso: [...encursoIds].filter((id) => !doneIds.has(id)).map(get),
    acompletar: (c.acompletar || []).filter((id) => !doneIds.has(id)).map(get),
    buenos: (c.buenos || []).map(get),
  };
  const all = Object.values(G);
  const withAch = all.filter((g) => g.total > 0);
  D = {
    games: G, sets, activity, profile: games.profile, updated: games.updated,
    guides: new Set(activity.guides || []), dlc: new Set(activity.dlc || []),
    totals: {
      completados: completados.length,
      acompletar: sets.acompletar.length,
      buenos: sets.buenos.length,
      logros: withAch.reduce((s, g) => s + (g.unlocked || 0), 0),
      media: withAch.length ? Math.round(withAch.reduce((s, g) => s + g.pct, 0) / withAch.length) : 0,
      horas: Math.round(all.reduce((s, g) => s + (g.playtime || 0), 0) / 60),
    },
  };
}

// ---------- tarjetas ----------
function cover(g) {
  const alt = g.header || `${CDN}/${g.appid}/header.jpg`;
  return `<img class="cover" loading="lazy" alt="" src="${CDN}/${g.appid}/library_600x900.jpg"
    onerror="if(!this.dataset.f){this.dataset.f=1;this.classList.add('wide');this.src='${esc(alt)}';this.parentElement.style.backgroundImage='url(${esc(alt)})'}else{this.remove()}">
    <div class="fallback-title">${esc(g.name)}</div>`;
}
function card(g, i) {
  const has = g.total > 0;
  const done = has && g.unlocked === g.total;
  const live = g.lastPlayed > Date.now() / 1000 - 3 * 86400 && !done;
  let badges = '';
  if (done) badges += `<span class="badge gold">100%</span>`;
  else if (live) badges += `<span class="badge live">Jugando</span>`;
  if (g._auto) badges += `<span class="badge warn" title="Lo has completado pero no está en la colección COMPLETADOS">Muévelo a COMPLETADOS</span>`;
  if (g._missing) badges += `<span class="badge warn" style="top:10px" title="Está en COMPLETADOS pero le faltan logros (p. ej. de un DLC o una actualización)">Faltan ${g._missing}</span>`;
  if (D.guides.has(g.appid)) badges += `<span class="badge right" title="Tiene guía">📖</span>`;
  return `<a class="card ${done ? 'done' : ''}" href="#/juego/${g.appid}" style="animation-delay:${Math.min(i, 20) * 25}ms">
    ${cover(g)}${badges}
    <div class="card-info">
      <h3>${esc(g.name)}</h3>
      ${has ? `<div class="bar"><i style="width:${g.pct}%"></i></div>
      <div class="card-meta"><span>${g.unlocked}/${g.total} logros</span><span>${Math.floor(g.pct)}%</span></div>`
        : `<div class="no-ach">Sin logros · ${fmtH(g.playtime)}</div>`}
    </div></a>`;
}

const TEMA = crearTema(document.documentElement.dataset.tema, { esc, cover, fmtDate, fmtH, unlockItem });

// ---------- vistas ----------
function viewVitrina() {
  const t = D.totals;
  const p = D.profile;
  const q = state.q.toLowerCase();
  const sorter = SORTS[state.sort]?.[1] || SORTS.logro[1];
  const visible = SECTIONS.filter((s) => state.filter === 'todos' || state.filter === s.key);

  const recent = (D.activity.recent || []).slice(0, 14);
  const cabecera = TEMA ? TEMA.hero(D, recent) : `
    <section class="hero">
      ${p?.avatar ? `<img class="hero-avatar" src="${esc(p.avatar)}" alt="">` : ''}
      <div><h1>La Vitrina <span>de Álvaro</span></h1>
      <p>${esc(p?.name || 'Álvaro')} · ${t.logros.toLocaleString('es')} logros conseguidos en Steam</p></div>
    </section>
    <section class="stats">
      <div class="stat gold"><b>${t.completados}</b><small>Completados</small></div>
      <div class="stat"><b>${t.acompletar}</b><small>A completar</small></div>
      <div class="stat"><b>${t.buenos}</b><small>Juegos buenos</small></div>
      <div class="stat"><b>${t.logros.toLocaleString('es')}</b><small>Logros</small></div>
      <div class="stat"><b>${t.media}%</b><small>Progreso medio</small></div>
      <div class="stat"><b>${t.horas.toLocaleString('es')}</b><small>Horas jugadas</small></div>
    </section>
    ${recent.length ? `<section class="section"><div class="section-head"><h2>Últimos logros</h2><a class="hint" href="#/actividad">Ver toda la actividad →</a></div>
      <div class="strip">${recent.map(unlockItem).join('')}</div></section>` : ''}`;
  app.innerHTML = `${cabecera}
    <div class="controls">
      <div class="chips">
        <button class="chip ${state.filter === 'todos' ? 'active' : ''}" data-f="todos">Todos</button>
        ${SECTIONS.map((s) => `<button class="chip ${state.filter === s.key ? 'active' : ''}" data-f="${s.key}">${s.title}<span class="n">${D.sets[s.key].length}</span></button>`).join('')}
      </div>
      <input class="search" type="search" placeholder="Buscar juego…" value="${esc(state.q)}" aria-label="Buscar juego">
      <select class="sort" aria-label="Ordenar">${Object.entries(SORTS).map(([k, [l]]) => `<option value="${k}" ${k === state.sort ? 'selected' : ''}>${l}</option>`).join('')}</select>
    </div>
    <div id="sections">${visible.map((s) => {
      const list = D.sets[s.key].filter((g) => !q || g.name.toLowerCase().includes(q)).sort(sorter);
      if (!list.length && (q || s.key === 'encurso')) return s.key === 'encurso' && !q ? `<section class="section"><div class="section-head"><h2>${TEMA ? '' : `${s.emoji} `}${s.title}</h2></div><div class="empty">Ahora mismo no estás con ningún juego. Cuando juegues a uno, aparecerá aquí solo.</div></section>` : '';
      const nota = TEMA?.nota(s.key);
      return `<section class="section" id="sec-${s.key}">
        <div class="section-head"><h2>${TEMA ? '' : `${s.emoji} `}${s.title}</h2><span class="count">${list.length}</span>${nota ? `<span class="hint">${nota}</span>` : ''}</div>
        ${list.length ? (TEMA ? TEMA.lista(list, s.key, D.guides) : `<div class="grid">${list.map(card).join('')}</div>`) : '<div class="empty">Nada por aquí todavía.</div>'}
      </section>`;
    }).join('')}</div>`;

  app.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => {
    state.filter = b.dataset.f; localStorage.setItem('filter', state.filter); viewVitrina();
  }));
  const search = $('.search', app);
  search.addEventListener('input', () => {
    state.q = search.value;
    const pos = search.selectionStart;
    viewVitrina();
    const s2 = $('.search', app); s2.focus(); s2.setSelectionRange(pos, pos);
  });
  $('.sort', app).addEventListener('change', (e) => { state.sort = e.target.value; localStorage.setItem('sort', state.sort); viewVitrina(); });
  bindTips();
}

function unlockItem(u) {
  return `<a class="unlock" href="#/juego/${u.appid}">
    <img src="${esc(u.icon)}" alt="" loading="lazy">
    <div><b>${esc(u.name)}</b><small>${esc(u.game)}</small><small>${ago(u.time)}${u.global != null ? ` · ${pctTxt(u.global)} lo tiene` : ''}</small></div></a>`;
}

function viewActividad() {
  const list = D.activity.recent || [];
  let lastDay = '';
  const items = list.map((u) => {
    const day = new Date(u.time * 1000).toDateString();
    const head = day !== lastDay ? `<li class="day">${fmtDay(u.time)}</li>` : '';
    lastDay = day;
    return `${head}<li class="ach done"><img src="${esc(u.icon)}" alt="" loading="lazy">
      <div><b>${esc(u.name)}</b><p>${esc(u.desc)}</p><a class="game-link" href="#/juego/${u.appid}">${esc(u.game)}</a></div>
      <div class="right"><span class="pct ${u.global != null && u.global < 5 ? 'rare' : ''}">${pctTxt(u.global)}</span>${new Date(u.time * 1000).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}</div></li>`;
  }).join('');
  app.innerHTML = `<h1 class="page-title">Actividad</h1>
    <div class="panel"><h3>Calendario de logros</h3><p class="sub">Logros conseguidos cada día durante el último año.</p>${heatmap(D.activity.byDay || {})}</div>
    <div class="panel"><h3>Últimos logros</h3><p class="sub">Los ${list.length} logros más recientes.</p>
      ${list.length ? `<ul class="timeline">${items}</ul>` : '<div class="empty">Todavía no hay logros sincronizados.</div>'}</div>`;
  bindTips();
}

function viewEstadisticas() {
  const byDay = D.activity.byDay || {};
  // Logros por mes (últimos 12)
  const months = [];
  const now = new Date();
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    months.push({ label: d.toLocaleDateString('es', { month: 'short' }), full: d.toLocaleDateString('es', { month: 'long', year: 'numeric' }), v: 0, key });
  }
  for (const [day, n] of Object.entries(byDay)) { const m = months.find((x) => day.startsWith(x.key)); if (m) m.v += n; }
  // Juegos completados por año (fecha del último logro de cada juego al 100 %)
  const years = {};
  for (const g of D.sets.completados) if (g.lastUnlock && g.unlocked === g.total) { const y = new Date(g.lastUnlock * 1000).getFullYear(); years[y] = (years[y] || 0) + 1; }
  const yearData = Object.keys(years).sort().map((y) => ({ label: y, full: y, v: years[y] }));
  // Juegos más cerca de completarse
  const close = [...D.sets.acompletar, ...D.sets.encurso].filter((g) => g.total > 0 && g.unlocked < g.total).sort((a, b) => b.pct - a.pct).slice(0, 8);
  const rarest = D.activity.rarest || [];

  app.innerHTML = `<h1 class="page-title">Estadísticas</h1>
    <div class="two">
      <div class="panel chart"><h3>Logros por mes</h3><p class="sub">Últimos 12 meses.</p>${barChart(months, 'logros')}</div>
      <div class="panel chart"><h3>Juegos completados por año</h3><p class="sub">Según la fecha del último logro.</p>${yearData.length ? barChart(yearData, 'juegos') : '<div class="empty">Sin datos todavía.</div>'}</div>
    </div>
    <div class="panel"><h3>${TEMA ? '' : '💎 '}Tus logros más raros</h3><p class="sub">Los que menos jugadores de Steam tienen.</p>
      <div class="rare-grid">${rarest.map((u) => `<a class="unlock" href="#/juego/${u.appid}"><img src="${esc(u.icon)}" alt="" loading="lazy"><div><b>${esc(u.name)}</b><small>${esc(u.game)}</small></div><span class="pct">${pctTxt(u.global)}</span></a>`).join('') || '<div class="empty">Sin datos todavía.</div>'}</div></div>
    <div class="panel"><h3>${TEMA ? '' : '🎯 '}A punto de caer</h3><p class="sub">Los juegos por completar con más progreso.</p>
      <div class="grid">${TEMA && close.length ? TEMA.lista(close, 'encurso', D.guides) : close.map(card).join('') || '<div class="empty">Nada por ahora.</div>'}</div></div>`;
  bindTips();
}

// ---------- gráficos (SVG con tooltip) ----------
const HEAT = TEMA?.heat || ['rgba(255,255,255,.06)', '#3b3378', '#5a4cc0', '#8b7bff', '#c9c0ff'];
function heatmap(byDay) {
  const cell = 12, gap = 3, step = cell + gap;
  const end = new Date(); end.setHours(0, 0, 0, 0);
  const start = new Date(end); start.setDate(start.getDate() - 364);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7)); // lunes
  const max = Math.max(1, ...Object.values(byDay));
  const lvl = (n) => (n <= 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4)));
  let rects = '', monthLabels = '', week = 0, lastMonth = -1;
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const dow = (d.getDay() + 6) % 7;
    if (dow === 0 && d > start) week++;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const n = byDay[key] || 0;
    if (d.getDate() <= 7 && dow === 0 && d.getMonth() !== lastMonth) {
      lastMonth = d.getMonth();
      monthLabels += `<text x="${30 + week * step}" y="10" class="heat-t" font-size="10">${d.toLocaleDateString('es', { month: 'short' })}</text>`;
    }
    rects += `<rect x="${30 + week * step}" y="${18 + dow * step}" width="${cell}" height="${cell}" rx="3" fill="${HEAT[lvl(n)]}"
      data-tip="<b>${n} logro${n === 1 ? '' : 's'}</b>${d.toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}"/>`;
  }
  const w = 30 + (week + 1) * step, h = 18 + 7 * step;
  const days = ['L', '', 'X', '', 'V', '', ''].map((l, i) => (l ? `<text x="12" y="${18 + i * step + 10}" class="heat-t" font-size="10">${l}</text>` : '')).join('');
  return `<div class="heatmap"><svg width="${w}" height="${h}" role="img" aria-label="Calendario de logros por día">${monthLabels}${days}${rects}</svg></div>
    <div class="heat-legend">Menos ${HEAT.map((c) => `<i style="background:${c}"></i>`).join('')} Más</div>`;
}
function barChart(data, unit) {
  const W = 560, H = 220, pl = 32, pb = 24, pt = 10;
  const max = Math.max(1, ...data.map((d) => d.v));
  const nice = Math.ceil(max / 4) * 4 || 4;
  const bw = (W - pl) / data.length;
  const barW = Math.max(6, Math.min(36, bw - 8));
  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const y = pt + (H - pt - pb) * (1 - i / 4);
    grid += `<line class="grid-line" x1="${pl}" x2="${W}" y1="${y}" y2="${y}"/><text x="${pl - 6}" y="${y + 4}" text-anchor="end">${Math.round((nice * i) / 4)}</text>`;
  }
  const bars = data.map((d, i) => {
    const h = ((H - pt - pb) * d.v) / nice;
    const x = pl + i * bw + (bw - barW) / 2;
    const y = H - pb - h;
    const r = Math.min(4, h);
    const path = h > 0 ? `M${x},${H - pb} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${H - pb} Z` : '';
    return `<g data-tip="<b>${d.v} ${unit}</b>${esc(d.full)}"><rect x="${pl + i * bw}" y="${pt}" width="${bw}" height="${H - pt - pb}" fill="transparent"/>
      ${path ? `<path class="bar-rect" d="${path}"/>` : ''}<text x="${x + barW / 2}" y="${H - 6}" text-anchor="middle">${esc(d.label)}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de barras de ${unit}">${grid}${bars}</svg>`;
}
function bindTips() {
  app.querySelectorAll('[data-tip]').forEach((el) => {
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch') return; tip.innerHTML = el.dataset.tip; tip.hidden = false; });
    el.addEventListener('pointermove', (e) => {
      const r = tip.getBoundingClientRect();
      tip.style.left = `${Math.min(innerWidth - r.width - 8, Math.max(8, e.clientX - r.width / 2))}px`;
      tip.style.top = `${Math.max(8, e.clientY - r.height - 12)}px`;
    });
    el.addEventListener('pointerleave', () => { tip.hidden = true; });
  });
}

// ---------- detalle de juego ----------
async function loadGame(appid) {
  if (achCache.has(appid)) return achCache.get(appid);
  const ach = await getJson(`data/achievements/${appid}.json`).catch(() => null);
  if (ach) { // sin prototipo: hay logros con id "constructor", "toString"...
    ach.player = Object.assign(Object.create(null), ach.player);
    ach.global = Object.assign(Object.create(null), ach.global);
  }
  const dlc = D.dlc.has(appid) ? await getJson(`data/dlc/${appid}.json`).catch(() => null) : null;
  const res = { ach, dlc };
  achCache.set(appid, res);
  return res;
}
function groupAchievements(ach, dlc) {
  const list = ach.schema.map((s) => ({ ...s, time: ach.player[s.id] || 0, global: ach.global[s.id] ?? null }));
  if (!dlc?.groups?.length) return [{ name: 'Juego base', items: list }];
  const used = new Set();
  const groups = dlc.groups.map((gr) => {
    // "ids": lista exacta; "match": expresión regular sobre el id interno del logro
    const re = gr.match ? new RegExp(gr.match) : null;
    const items = list.filter((a) => !used.has(a.id) && ((gr.ids || []).includes(a.id) || (re && re.test(a.id))));
    items.forEach((a) => used.add(a.id));
    return { name: gr.name, isDlc: true, tag: gr.tag || 'DLC', items };
  });
  return [{ name: dlc.baseName || 'Juego base', items: list.filter((a) => !used.has(a.id)) }, ...groups].filter((g) => g.items.length);
}
function achRow(a) {
  const hiddenLocked = a.hidden && !a.time && !state.spoilers;
  const rare = a.global != null && a.global < 5;
  return `<li class="ach ${a.time ? 'done' : 'locked'}">
    <img src="${esc(a.time ? a.icon : a.icongray)}" alt="" loading="lazy">
    <div><b class="${hiddenLocked ? 'spoiler' : ''}">${esc(a.name)}</b>
      <p class="${hiddenLocked ? 'spoiler' : ''}">${esc(a.desc || (a.hidden ? 'Logro oculto' : ''))}</p></div>
    <div class="right"><span class="pct ${rare ? 'rare' : ''}" title="Jugadores que lo tienen">${pctTxt(a.global)}</span>${a.time ? fmtDate(a.time) : ''}</div></li>`;
}

async function openGame(appid, tab = 'logros') {
  const g = D.games[appid] || { appid, name: `App ${appid}`, total: 0, unlocked: 0, pct: 0 };
  tip.hidden = true;
  if (!modal.open) modal.showModal();
  modalBody.innerHTML = `<div class="loading"><div class="spinner"></div></div>`;
  const { ach, dlc } = await loadGame(appid);
  const done = g.total > 0 && g.unlocked === g.total;
  const head = `<button class="close" aria-label="Cerrar">×</button>
    <div class="g-hero"><img class="bg" src="${esc(g.header || `${CDN}/${appid}/header.jpg`)}" alt="" onerror="this.remove()">
      <h2>${esc(g.name)}</h2>
      <div class="g-stats">
        ${g.total ? `<div class="ring ${done ? 'gold' : ''}" style="--p:${g.pct}"><span>${Math.floor(g.pct)}%</span></div>
        <div><b>${g.unlocked}/${g.total}</b>logros</div>` : '<div><b>—</b>sin logros</div>'}
        <div><b>${fmtH(g.playtime)}</b>jugadas</div>
        ${g.lastPlayed ? `<div><b>${fmtDate(g.lastPlayed)}</b>última partida</div>` : ''}
      </div></div>
    <div class="g-actions">
      <a class="btn ${tab === 'guia' ? '' : 'primary'}" href="#/juego/${appid}/guia">${TEMA ? '' : '📖 '}${D.guides.has(appid) ? 'Ver guía de logros' : 'Generar guía de logros'}</a>
      ${tab === 'guia' ? `<a class="btn" href="#/juego/${appid}">${TEMA ? '' : '🏅 '}Ver logros</a>` : ''}
      <a class="btn" href="https://store.steampowered.com/app/${appid}" target="_blank" rel="noopener">Tienda</a>
      <a class="btn" href="steam://run/${appid}">${TEMA ? '' : '▶ '}Jugar</a>
    </div>`;

  if (tab === 'guia') {
    modalBody.innerHTML = head + (await guideHtml(appid, g));
  } else {
    const groups = ach?.schema?.length ? groupAchievements(ach, dlc) : [];
    const next = g.next && !done ? `<div class="next-tip"><img src="${esc(g.next.icon)}" alt=""><div>Siguiente más fácil: <b>${esc(g.next.name)}</b> · lo tiene el ${pctTxt(g.next.global)} de los jugadores</div></div>` : '';
    const renderGroups = () => groups.map((gr, i) => {
      const got = gr.items.filter((a) => a.time).length;
      const items = gr.items.filter((a) => state.achView === 'todos' || (state.achView === 'pendientes' ? !a.time : a.time))
        .sort((a, b) => (b.time ? 1 : 0) - (a.time ? 1 : 0) || (a.time && b.time ? b.time - a.time : (b.global || 0) - (a.global || 0)));
      const p = gr.items.length ? (got / gr.items.length) * 100 : 0;
      return `<details class="group" ${i === 0 || groups.length < 4 ? 'open' : ''}><summary>
        <h4>${gr.isDlc ? `<span class="tag-dlc">${esc(gr.tag)}</span>` : ''}${esc(gr.name)}</h4><small>${got}/${gr.items.length}</small>
        <div class="bar ${got === gr.items.length ? 'gold' : ''}"><i style="width:${p}%"></i></div></summary>
        <ul class="ach-list">${items.map(achRow).join('') || '<li class="ach"><div></div><p>Nada en este filtro.</p></li>'}</ul></details>`;
    }).join('');
    modalBody.innerHTML = head + next + (groups.length ? `<div class="g-section">
        <div class="toolbar">
          ${['todos', 'pendientes', 'conseguidos'].map((v) => `<button class="chip ${state.achView === v ? 'active' : ''}" data-v="${v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('')}
          <label class="toggle"><input type="checkbox" id="spoil" ${state.spoilers ? 'checked' : ''}> Mostrar ocultos</label>
        </div><div id="groups">${renderGroups()}</div></div>`
      : `<div class="g-section"><div class="empty">${ach ? 'Este juego no tiene logros en Steam.' : 'Todavía no se han sincronizado los logros de este juego.'}</div></div>`);
    modalBody.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => {
      state.achView = b.dataset.v;
      modalBody.querySelectorAll('[data-v]').forEach((x) => x.classList.toggle('active', x === b));
      $('#groups', modalBody).innerHTML = renderGroups();
    }));
    $('#spoil', modalBody)?.addEventListener('change', (e) => {
      state.spoilers = e.target.checked; localStorage.setItem('spoilers', state.spoilers ? '1' : '0');
      $('#groups', modalBody).innerHTML = renderGroups();
    });
  }
  $('.close', modalBody).addEventListener('click', closeModal);
  modalBody.addEventListener('click', (e) => { if (e.target.classList.contains('spoiler')) e.target.classList.toggle('show'); });
  modalBody.scrollTop = 0;
}

async function guideHtml(appid, g) {
  const r = await fetch(`guides/${appid}.md`, { cache: 'no-cache' }).catch(() => null);
  if (r?.ok) return `<article class="guide">${markdown(await r.text())}</article>`;
  const prompt = `Genera la guía de logros de ${g.name} (appid ${appid}) para La Vitrina`;
  return `<div class="guide-empty">
    <h3>Esta guía todavía no existe</h3>
    <p>Las guías las escribe Claude a partir de tus logros pendientes (separadas por juego base y DLC, con orden recomendado y logros perdibles). Copia esto y pídeselo en Claude Code:</p>
    <div class="prompt"><span>${esc(prompt)}</span><button class="btn" id="copy">Copiar</button></div>
    <p>Mientras tanto, puedes mirar las guías de la comunidad:</p>
    <a class="btn" target="_blank" rel="noopener" href="https://steamcommunity.com/app/${appid}/guides/?browsefilter=toprated&requiredtags%5B%5D=Achievements">Guías de logros en Steam ↗</a>
    <a class="btn" target="_blank" rel="noopener" href="https://steamcommunity.com/stats/${appid}/achievements">Logros globales ↗</a>
  </div>`.replace('id="copy"', `id="copy" onclick="navigator.clipboard.writeText(${esc(JSON.stringify(prompt))});this.textContent='¡Copiado!'"`);
}

// Markdown sencillo: títulos, listas, tablas, citas, negrita, cursiva, código, enlaces e imágenes
function markdown(md) {
  const inline = (s) => esc(s)
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img src="$2" alt="$1" loading="lazy">')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?=[^*\w]|$)/g, '$1<em>$2</em>')
    .replace(/(^|\W)_([^_]+)_(?=\W|$)/g, '$1<em>$2</em>');
  const lines = md.replace(/\r/g, '').split('\n');
  let out = '', i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^#{1,4}\s/.test(l)) { const n = l.match(/^#+/)[0].length; out += `<h${n}>${inline(l.slice(n + 1))}</h${n}>`; i++; }
    else if (/^\s*[-*]\s/.test(l)) { out += '<ul>'; while (i < lines.length && /^\s*[-*]\s/.test(lines[i])) out += `<li>${inline(lines[i++].replace(/^\s*[-*]\s/, ''))}</li>`; out += '</ul>'; }
    else if (/^\s*\d+\.\s/.test(l)) { out += '<ol>'; while (i < lines.length && /^\s*\d+\.\s/.test(lines[i])) out += `<li>${inline(lines[i++].replace(/^\s*\d+\.\s/, ''))}</li>`; out += '</ol>'; }
    else if (/^>\s?/.test(l)) { let q = ''; while (i < lines.length && /^>\s?/.test(lines[i])) q += lines[i++].replace(/^>\s?/, '') + ' '; out += `<blockquote>${inline(q)}</blockquote>`; }
    else if (/^\|/.test(l)) {
      const rows = []; while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
      const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const body = rows.filter((r) => !/^\|[\s:|-]+\|$/.test(r));
      out += `<table><thead><tr>${cells(body[0]).map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body.slice(1).map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    }
    else if (/^---+$/.test(l.trim())) { out += '<hr>'; i++; }
    else if (!l.trim()) i++;
    else { let p = ''; while (i < lines.length && lines[i].trim() && !/^(#|\s*[-*]\s|\s*\d+\.\s|>|\|)/.test(lines[i])) p += lines[i++] + ' '; out += `<p>${inline(p)}</p>`; }
  }
  return out;
}

function closeModal() {
  if (modal.open) modal.close();
  if (location.hash.startsWith('#/juego/')) location.hash = `#/${currentPage || ''}`;
}
modal.addEventListener('cancel', (e) => { e.preventDefault(); closeModal(); });
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

// ---------- router ----------
let currentPage = null;
function route() {
  if (!D) return;
  const [, page = '', id, sub] = location.hash.split('/');
  const pageName = page === 'juego' ? currentPage || '' : page;
  if (pageName !== currentPage) {
    currentPage = pageName;
    if (pageName === 'actividad') viewActividad();
    else if (pageName === 'estadisticas') viewEstadisticas();
    else viewVitrina();
    if (page !== 'juego') scrollTo(0, 0);
  }
  const tab = pageName === 'actividad' || pageName === 'estadisticas' ? pageName : 'vitrina';
  document.querySelectorAll('[data-tab]').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
  if (page === 'juego' && id) { openGame(+id, sub === 'guia' ? 'guia' : 'logros'); }
  else if (modal.open) modal.close();
}
window.addEventListener('hashchange', route);

function renderSync() {
  if (!D.updated) return;
  const old = Date.now() / 1000 - D.updated > 3 * 3600;
  const repo = repoUrl();
  $('#sync').innerHTML = `<span class="dot ${old ? 'old' : ''}"></span><span class="txt">Sincronizado ${ago(D.updated)}</span>
    ${repo ? `<a href="${repo}/actions/workflows/sync.yml" target="_blank" rel="noopener" title="Lanzar la sincronización ahora en GitHub">↻</a>` : ''}`;
}

(async function init() {
  try {
    await load();
  } catch (e) {
    app.innerHTML = `<div class="empty" style="margin-top:60px">Aún no hay datos sincronizados.<br><small>${esc(e.message)}</small></div>`;
    return;
  }
  TEMA?.activar?.(app);
  renderSync();
  setInterval(renderSync, 60000);
  route();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
})();
