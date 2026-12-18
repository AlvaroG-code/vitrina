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
    heat: ['#e3e6f5', '#b9c3fb', '#7f90f5', '#3f58ea', '#1a2a9c'],
    hero(D, recientes) {
      const t = D.totals;
      return `<section class="portada">
        <div class="portada-t"><h1>La Vitrina de Álvaro</h1>
          <p>Un álbum de ${n(t.completados + t.acompletar)} juegos. Ya hay ${n(t.completados)} pegados y ${n(t.logros)} logros conseguidos en ${n(t.horas)} horas.</p></div>
        ${recientes.length ? `<div class="sobre"><h2>Recién salidos del sobre</h2><div class="sobre-c">${recientes.slice(0, 6).map((r) => `<a class="mini" href="#/juego/${r.appid}">
          <img src="${esc(r.icon)}" alt=""><b>${esc(r.name)}</b><small>${esc(r.game)}</small></a>`).join('')}</div><a class="hint" href="#/actividad">Ver toda la actividad</a></div>` : ''}
      </section>`;
    },
    nota: (key) => (key === 'acompletar' ? 'Cada cromo se colorea a medida que consigues sus logros' : ''),
    lista: (list, key, guias) => `<div class="cromos">${list.map((g) => cromo(g, guias.has(g.appid))).join('')}</div>`,
  };

  return { estanteria, album }[nombre] || null;
}
