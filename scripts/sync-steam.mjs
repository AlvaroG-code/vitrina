// Sincroniza juegos y logros de Steam en data/*.json.
// Necesita la variable de entorno STEAM_API_KEY (secreto de GitHub o fichero .env en local).
//   node scripts/sync-steam.mjs          -> incremental (solo juegos jugados desde la última vez)
//   FULL=1 node scripts/sync-steam.mjs   -> pasada completa
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');
const ACH_DIR = join(DATA, 'achievements');
const STEAMID = process.env.STEAM_ID || '76561198124408238';
const LANG = 'spanish';

// Carga .env local si existe (nunca se sube: está en .gitignore)
if (existsSync(join(ROOT, '.env'))) {
  for (const line of readFileSync(join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const KEY = process.env.STEAM_API_KEY;
if (!KEY) {
  console.error('Falta STEAM_API_KEY');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = async (p, def) => {
  try { return JSON.parse(await readFile(p, 'utf8')); } catch { return def; }
};
const writeJson = (p, o) => writeFile(p, JSON.stringify(o) + '\n');

async function api(path, params = {}, { key = true, retries = 3 } = {}) {
  const url = new URL(`https://api.steampowered.com/${path}`);
  if (key) url.searchParams.set('key', KEY);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  for (let i = 0; i <= retries; i++) {
    const res = await fetch(url);
    if (res.ok) return res.json();
    if (res.status === 400 || res.status === 403 || res.status === 404) return null; // juego sin logros, etc.
    await sleep(1500 * (i + 1));
  }
  return null;
}

async function storeInfo(appid) {
  try {
    const res = await fetch(`https://store.steampowered.com/api/appdetails?appids=${appid}&l=spanish&filters=basic`);
    if (!res.ok) return null;
    const j = await res.json();
    const d = j?.[appid]?.data;
    return d ? { name: d.name, header: d.header_image } : null;
  } catch { return null; }
}

async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) { const it = items[i++]; await fn(it); await sleep(150); }
  }));
}

async function main() {
  await mkdir(ACH_DIR, { recursive: true });
  const prev = await readJson(join(DATA, 'games.json'), { games: {} });
  const collections = (await readJson(join(DATA, 'collections.json'), { collections: {} })).collections;
  const now = Math.floor(Date.now() / 1000);
  const full = process.env.FULL === '1' || !prev.lastFull || now - prev.lastFull > 20 * 3600;

  // Perfil
  const prof = (await api('ISteamUser/GetPlayerSummaries/v2/', { steamids: STEAMID }))?.response?.players?.[0];

  // Biblioteca
  const ownedRes = await api('IPlayerService/GetOwnedGames/v1/', {
    steamid: STEAMID, include_appinfo: 1, include_played_free_games: 1, skip_unvetted_apps: 0, language: LANG,
  });
  const owned = new Map((ownedRes?.response?.games || []).map((g) => [g.appid, g]));
  if (!owned.size) console.warn('Aviso: GetOwnedGames vacío. ¿Perfil o detalles de juegos privados?');

  const recent = (await api('IPlayerService/GetRecentlyPlayedGames/v1/', { steamid: STEAMID, count: 50 }))
    ?.response?.games || [];

  // Juegos a seguir: colecciones + jugados recientemente
  const tracked = new Set([...Object.values(collections).flat(), ...recent.map((g) => g.appid)]);

  const games = {};
  const targets = [];
  for (const appid of tracked) {
    const o = owned.get(appid);
    const r = recent.find((g) => g.appid === appid);
    const p = prev.games?.[appid] || {};
    const g = {
      ...p,
      appid,
      name: o?.name || r?.name || p.name || `App ${appid}`,
      playtime: o?.playtime_forever ?? r?.playtime_forever ?? p.playtime ?? 0,
      playtime2w: r?.playtime_2weeks || 0,
      lastPlayed: o?.rtime_last_played || p.lastPlayed || 0,
      owned: !!o,
    };
    games[appid] = g;
    const changed = g.playtime !== p.playtime || g.lastPlayed !== p.lastPlayed;
    if (full || changed || !existsSync(join(ACH_DIR, `${appid}.json`))) targets.push(appid);
  }
  console.log(`${full ? 'Pasada completa' : 'Incremental'}: ${targets.length} de ${tracked.size} juegos`);

  let storeCalls = 0;
  await pool(targets, 4, async (appid) => {
    const g = games[appid];
    const file = join(ACH_DIR, `${appid}.json`);
    const old = await readJson(file, null);

    let schema = old?.schema;
    if (full || !schema) {
      const s = await api('ISteamUserStats/GetSchemaForGame/v2/', { appid, l: LANG });
      const list = s?.game?.availableGameStats?.achievements;
      if (list) {
        schema = list.map((a) => ({
          id: a.name, name: a.displayName, desc: a.description || '', hidden: !!a.hidden,
          icon: a.icon, icongray: a.icongray,
        }));
        if (s.game.gameName && g.name.startsWith('App ') && !g.storeName) g.name = s.game.gameName;
      } else schema = schema || [];
    }

    let global = old?.global;
    if (schema.length && (full || !global)) {
      const gp = await api('ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/', { gameid: appid }, { key: false });
      global = Object.fromEntries((gp?.achievementpercentages?.achievements || []).map((a) => [a.name, +(+a.percent).toFixed(2)]));
    }

    let player = {};
    if (schema.length) {
      const pa = await api('ISteamUserStats/GetPlayerAchievements/v1/', { steamid: STEAMID, appid });
      for (const a of pa?.playerstats?.achievements || []) if (a.achieved) player[a.apiname] = a.unlocktime;
    }

    // Tienda: imagen de cabecera y nombre real (el del esquema puede ser un nombre interno, p. ej. "Texas")
    const rawName = /^(App |ValveTestApp)\d+$/.test(g.name);
    if ((!g.header || ((!g.owned || rawName) && !g.storeName)) && storeCalls < 150) {
      storeCalls++;
      const si = await storeInfo(appid);
      if (si) { g.header = si.header; g.storeName = si.name; }
      await sleep(400);
    }
    if ((!g.owned || /^(App |ValveTestApp)\d+$/.test(g.name)) && g.storeName) g.name = g.storeName;

    await writeJson(file, { appid, name: g.name, schema, global: global || {}, player });
  });

  // Resúmenes a partir de todos los ficheros de logros
  const allUnlocks = [];
  for (const f of await readdir(ACH_DIR)) {
    const a = await readJson(join(ACH_DIR, f), null);
    if (!a || !games[a.appid]) continue;
    // Sin prototipo: hay juegos con logros llamados "constructor", "toString"...
    a.player = Object.assign(Object.create(null), a.player);
    a.global = Object.assign(Object.create(null), a.global);
    const g = games[a.appid];
    const total = a.schema.length;
    const times = Object.values(a.player);
    g.total = total;
    g.unlocked = a.schema.filter((s) => a.player[s.id]).length;
    g.pct = total ? Math.round((g.unlocked / total) * 1000) / 10 : 0;
    g.lastUnlock = times.length ? Math.max(...times) : 0;
    g.firstUnlock = times.length ? Math.min(...times) : 0;
    // Siguiente logro más fácil (mayor % global entre los pendientes)
    const next = a.schema.filter((s) => !a.player[s.id]).sort((x, y) => (a.global[y.id] || 0) - (a.global[x.id] || 0))[0];
    g.next = next ? { name: next.hidden ? 'Logro oculto' : next.name, global: a.global[next.id] || 0, icon: next.icongray } : null;
    for (const s of a.schema) {
      if (a.player[s.id]) allUnlocks.push({ appid: a.appid, game: g.name, name: s.name, desc: s.desc, icon: s.icon, time: a.player[s.id], global: a.global[s.id] ?? null });
    }
  }
  allUnlocks.sort((x, y) => y.time - x.time);

  const byDay = {};
  for (const u of allUnlocks) {
    const d = new Date(u.time * 1000).toISOString().slice(0, 10);
    byDay[d] = (byDay[d] || 0) + 1;
  }
  const rarest = allUnlocks.filter((u) => u.global != null).sort((x, y) => x.global - y.global).slice(0, 24);

  // Guías disponibles
  let guides = [];
  try { guides = (await readdir(join(ROOT, 'guides'))).filter((f) => f.endsWith('.md')).map((f) => +f.replace('.md', '')).filter(Boolean); } catch {}
  let dlc = [];
  try { dlc = (await readdir(join(DATA, 'dlc'))).filter((f) => f.endsWith('.json')).map((f) => +f.replace('.json', '')).filter(Boolean); } catch {}

  await writeJson(join(DATA, 'games.json'), {
    updated: now,
    lastFull: full ? now : prev.lastFull,
    profile: prof ? { name: prof.personaname, avatar: prof.avatarfull, url: prof.profileurl } : prev.profile,
    games,
  });
  await writeJson(join(DATA, 'activity.json'), {
    updated: now,
    recent: allUnlocks.slice(0, 60),
    byDay,
    rarest,
    totalUnlocks: allUnlocks.length,
    guides,
    dlc,
  });
  console.log(`Listo: ${Object.keys(games).length} juegos, ${allUnlocks.length} logros conseguidos.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
