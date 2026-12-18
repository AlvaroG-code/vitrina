// Temas de la portada. Cada tema decide cómo se pintan la cabecera y los juegos;
// el resto (datos, ficha del juego, guías, estadísticas) es común y solo cambia el CSS.
// El tema se elige con <html data-tema="estanteria|album">.
const n = (x) => Number(x || 0).toLocaleString('es');

export function crearTema(nombre, u) {
  const { esc, cover, fmtDate, fmtH, unlockItem } = u;
  const completo = (g) => g.total > 0 && g.unlocked === g.total;
  const ultimaPieza = (D) => D.sets.completados.filter(completo).sort((a, b) => b.lastUnlock - a.lastUnlock)[0];
  const estado = (g) => {
    if (g._auto) return 'Muévelo a COMPLETADOS';
    if (!g.total) return `Sin logros, ${fmtH(g.playtime)}`;
    if (completo(g)) return g.total === 1 ? 'Su único logro' : `Los ${g.total} logros`;
    if (g._missing) return `Faltan ${g._missing} logros`;
    return `${g.unlocked} de ${g.total} logros`;
  };
  const etiqueta = (g) => `${g.name}. ${estado(g)}`;

  // ---------- A: estantería ----------
  const caja = (g, guia) => `<a class="caja ${completo(g) ? 'done' : ''}" href="#/juego/${g.appid}">
      <span class="caja-img">${cover(g)}${guia ? '<span class="cinta" title="Tiene guía">Guía</span>' : ''}</span>
      <span class="placa"><b>${esc(g.name)}</b><small>${esc(estado(g))}</small></span></a>`;
  const lomo = (g, guia) => {
    const ancho = Math.round(Math.min(66, 27 + Math.sqrt(g.total || 0) * 2.5));
    const pct = Math.floor(g.pct || 0);
    const ficha = `<span class="peek">${cover(g)}</span><b>${esc(g.name)}</b>${esc(estado(g))}`;
    return `<a class="lomo ${completo(g) ? 'done' : ''}" href="#/juego/${g.appid}" style="--w:${ancho}px" aria-label="${esc(etiqueta(g))}" data-tip="${esc(ficha)}">
      ${cover(g)}<span class="lomo-t">${esc(g.name.replace(/[™®©]/g, '').replace(/\s+([:,])/g, '$1'))}</span>
      <span class="lomo-p">${g.total ? `${pct}<i style="width:${pct}%"></i>` : ''}</span>${guia ? '<span class="cinta" aria-hidden="true"></span>' : ''}</a>`;
  };
  const estanteria = {
    heat: ['rgba(232,244,238,.09)', '#4d6a4a', '#8a8442', '#c99a3d', '#ffd98a'],
    hero(D, recientes) {
      const t = D.totals, p = ultimaPieza(D);
      return `<section class="expo">
        <div class="expo-t"><h1>La Vitrina de Álvaro</h1>
          <p>${n(t.completados)} juegos completados, ${n(t.acompletar)} esperando turno y ${n(t.logros)} logros en ${n(t.horas)} horas de partida.</p></div>
        ${p ? `<a class="expo-caja" href="#/juego/${p.appid}"><span class="caja-img">${cover(p).replace('loading="lazy"', '')}</span>
          <span class="placa"><b>${esc(p.name)}</b><small>La última pieza, del ${fmtDate(p.lastUnlock)}</small></span></a>` : ''}
      </section>
      ${recientes.length ? `<section class="section"><div class="section-head"><h2>Últimos logros</h2><a class="hint" href="#/actividad">Ver toda la actividad</a></div><div class="strip">${recientes.map(unlockItem).join('')}</div></section>` : ''}`;
    },
    nota: (key) => (key === 'acompletar' || key === 'buenos' ? 'Cuanto más grueso es el lomo, más logros tiene' : ''),
    lista: (list, key, guias) => (key === 'completados' || key === 'encurso'
      ? `<div class="balda cajas">${list.map((g) => caja(g, guias.has(g.appid))).join('')}</div>`
      : `<div class="balda lomos">${list.map((g) => lomo(g, guias.has(g.appid))).join('')}</div>`),
  };

  // ---------- B: álbum de cromos ----------
  const cromo = (g, guia) => {
    const pct = g.total ? Math.max(0, Math.min(100, g.pct || 0)) : 0;
    const tipo = completo(g) ? 'brillante' : pct > 0 ? 'a-medias' : 'hueco';
    return `<a class="cromo ${tipo}" href="#/juego/${g.appid}" style="--pct:${pct}" aria-label="${esc(etiqueta(g))}">
      <span class="cromo-img"><span class="gris">${cover(g)}</span>${pct > 0 ? `<span class="color">${cover(g)}</span>` : ''}${guia ? '<span class="cinta">Guía</span>' : ''}</span>
      <span class="cromo-pie"><b>${esc(g.name)}</b><small>${esc(estado(g))}</small></span></a>`;
  };
  const album = {
    heat: ['#e6e8f4', '#bcc5fb', '#8494f6', '#4a60ee', '#2030a8'],
    hero(D, recientes) {
      const t = D.totals;
      const brillantes = D.sets.completados.filter(completo).sort((a, b) => b.lastUnlock - a.lastUnlock);
      const total = t.completados + t.acompletar;
      return `<section class="portada">
        <div class="portada-t"><h1>La Vitrina de Álvaro</h1>
          <p>${n(t.logros)} logros en ${n(t.horas)} horas de juego, pegados uno a uno.</p>
          <div class="llenado" role="img" aria-label="${brillantes.length} de ${total} juegos al 100 %"><i style="width:${(brillantes.length / total) * 100}%"></i></div>
          <p class="llenado-t"><b>${brillantes.length} de ${total}</b> juegos al 100 %</p></div>
        <div class="abanico">${brillantes.slice(0, 3).map((g) => cromo(g, false).replaceAll('loading="lazy"', '')).join('')}</div>
      </section>
      ${recientes.length ? `<section class="sobre"><div class="section-head"><h2>Últimos logros</h2><a class="hint" href="#/actividad">Ver toda la actividad</a></div><div class="strip">${recientes.map(unlockItem).join('')}</div></section>` : ''}`;
    },
    // Los cromos brillantes se inclinan y reflejan la luz siguiendo el ratón
    activar(app) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const soltar = (el) => { el.classList.remove('viva'); ['--rx', '--ry'].forEach((v) => el.style.removeProperty(v)); };
      app.addEventListener('pointermove', (e) => {
        const el = e.pointerType === 'mouse' && e.target.closest('.brillante');
        app.querySelectorAll('.viva').forEach((x) => { if (x !== el) soltar(x); });
        if (!el) return;
        const r = el.getBoundingClientRect();
        const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
        el.classList.add('viva');
        el.style.setProperty('--mx', `${x * 100}%`); el.style.setProperty('--my', `${y * 100}%`);
        el.style.setProperty('--ry', `${(x - 0.5) * 18}deg`); el.style.setProperty('--rx', `${(0.5 - y) * 14}deg`);
      });
      app.addEventListener('pointerleave', () => app.querySelectorAll('.viva').forEach(soltar));
    },
    nota: (key) => (key === 'acompletar' ? 'Cada cromo se colorea a medida que consigues sus logros' : ''),
    lista: (list, key, guias) => `<div class="cromos">${list.map((g) => cromo(g, guias.has(g.appid))).join('')}</div>`,
  };

  return { estanteria, album }[nombre] || null;
}
