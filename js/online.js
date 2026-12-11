// Player names and the leaderboard. Uses the same player account as
// Powder Rush, Crown Racers and Crown Chess (saved on this site as 'pr2_me'),
// so a player's name is the same in every game.
const LB = { url: 'https://qcwrkqcoehmpftdwwkwj.supabase.co', key: 'sb_publishable_S1aFNRGCgsl8yxPbBEGd6g_g6iJyaj9' };
const shared = {
  get(k, d) { try { const v = localStorage.getItem('pr2_' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('pr2_' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};

export const online = { me: null, joinFailed: false, boardOk: false };
{ const m = shared.get('me', null); online.me = m && m.id && m.token ? m : null; }
const listeners = [];
export function onOnline(fn) { listeners.push(fn); }
const changed = () => listeners.forEach(f => { try { f(online); } catch { /* ignore */ } });

// Test runs (?manual) use a pretend server, so they never make real players.
const TEST = typeof location !== 'undefined' && location.search.includes('manual');
const fake = { names: ['Ada', 'Zed', 'Mo'], me: null };
function fakeRpc(fn, a) {
  if (fn === 'pr_join') return { id: 9001, token: 'test', name: 'Player 9001' };
  if (fn === 'pr_me') return { ok: true, name: fake.me || 'Player 9001', verified: false };
  if (fn === 'pr_rename') { if (fake.names.includes(a.p_name)) return { ok: false, error: 'taken' }; fake.me = a.p_name; return { ok: true, name: a.p_name }; }
  if (fn === 'mc_submit') return { ok: true };
  if (fn === 'mc_board') {
    const col = a.p_tab === 'hide' ? 1 : a.p_tab === 'seek' ? 2 : 0;
    const rows = [[1, 'Ada', [940, 31, 12], true], [2, 'Zed', [610, 22, 8], false], [9001, fake.me || 'Player 9001', [120, 3, 1], false], [3, 'Mo', [90, 2, 1], false]]
      .map(([id, name, v, verified]) => ({ id, name, value: v[col], verified }));
    rows.sort((x, y) => y.value - x.value); rows.forEach((r, i) => { r.rank = i + 1; });
    const me = a.p_id ? rows.find(r => r.id === a.p_id) : null;
    return { rows: rows.slice(0, a.p_limit || 50), me, total: rows.length };
  }
  return null;
}

async function rpc(fn, args) {
  if (TEST) { await new Promise(r => setTimeout(r, 30)); return fakeRpc(fn, args || {}); }
  const h = { 'Content-Type': 'application/json', apikey: LB.key };
  if (LB.key.startsWith('eyJ')) h.Authorization = 'Bearer ' + LB.key;
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(LB.url + '/rest/v1/rpc/' + fn, { method: 'POST', headers: h, body: JSON.stringify(args || {}), signal: ctl.signal });
    if (!r.ok) throw new Error(fn + ' ' + r.status);
    return await r.json();
  } finally { clearTimeout(to); }
}

let joining = null;
export function ensureJoined() {
  if (online.me) return Promise.resolve(online.me);
  if (joining) return joining;
  joining = rpc('pr_join').then(r => {
    if (r && r.id && r.token) { online.me = { id: r.id, token: r.token, name: r.name }; shared.set('me', online.me); online.joinFailed = false; changed(); }
    return online.me;
  }).catch(() => { online.joinFailed = true; changed(); return null; }).finally(() => { joining = null; });
  return joining;
}

export async function syncMe() {
  if (!online.me) return ensureJoined();
  try {
    const r = await rpc('pr_me', { p_id: online.me.id, p_token: online.me.token });
    if (r && r.ok) { online.me.name = r.name; online.me.verified = !!r.verified; shared.set('me', online.me); online.joinFailed = false; changed(); }
    else if (r && r.error === 'auth') { online.me = null; shared.set('me', null); changed(); return ensureJoined(); }
  } catch { online.joinFailed = true; changed(); }
  return online.me;
}

export async function probeBoard() {
  try { const r = await rpc('mc_board', { p_tab: 'coins', p_limit: 1 }); online.boardOk = !!(r && Array.isArray(r.rows)); }
  catch { online.boardOk = false; }
  changed();
}

export const isDefaultName = (n) => /^player\s*\d+$/i.test(n || '');

// Name rules: the database checks these again, so they can't be skipped
const BAD_SUB = ['fuck', 'fuk', 'fck', 'fvck', 'phuck', 'shit', 'bitch', 'biatch', 'cunt', 'dick', 'cocksuck', 'pussy', 'penis', 'vagina', 'porn', 'sex', 'nigg', 'nigr', 'faggot', 'fagot', 'retard', 'raper', 'rapist', 'whore', 'slut', 'bastard', 'asshole',
  'dumbass', 'jackass', 'fatass', 'smartass', 'motherf', 'wank', 'twat', 'hitler', 'nazi', 'boob', 'nude', 'naked', 'horny', 'dildo', 'blowjob', 'jerkoff', 'jizz', 'testicle', 'butthole', 'milf', 'hentai', 'xxx', 'kkk',
  'blyat', 'blyad', 'bljad', 'pizd', 'ebat', 'ebal', 'yebat', 'eblan', 'mudak', 'pidor', 'pidar', 'pidr', 'gandon', 'zalupa', 'shluh', 'dolboeb', 'jalab', 'qotaq'];
const BAD_WHOLE = ['ass', 'arse', 'cum', 'tit', 'tits', 'hoe', 'hoes', 'sexy', 'damn', 'crap', 'cock', 'cocks', 'anal', 'anus', 'rape', 'fag', 'fags', 'piss', 'suka', 'hui', 'huy', 'kos', 'kir', 'sik', 'poo', 'butt'];
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i', '|': 'i', 8: 'b' };
const normName = t => t.toLowerCase().replace(/[013457@$!|8]/g, c => LEET[c]).replace(/[^a-z]/g, '');
const squash = s => s.replace(/(.)\1+/g, '$1');
export const cleanName = n => String(n || '').replace(/\s+/g, ' ').trim();
const KEYMAP = { 0: 'o', 1: 'i', '!': 'i', '|': 'i', 3: 'e', '@': 'a', 4: 'a', $: 's', 5: 's', 7: 't', 8: 'b' };
const nameKey = t => t.toLowerCase().replace(/[01!|3@4$578]/g, c => KEYMAP[c]).replace(/[^a-z0-9]/g, '');
export function nameError(n) {
  const t = cleanName(n), lo = t.toLowerCase();
  if (t.length < 3) return 'short';
  if (t.length > 16) return 'long';
  if (!/^[A-Za-z0-9 _.-]+$/.test(t) || !/[A-Za-z]/.test(t)) return 'chars';
  const key = nameKey(t);
  if (key.startsWith('player') || ['admin', 'owner', 'moderator', 'mod', 'system', 'powderrush', 'hexracers', 'crownracers', 'crownchameleon'].includes(key)) return 'reserved';
  const flat = normName(t), sq = squash(flat);
  if (BAD_SUB.some(w => flat.includes(w) || sq.includes(w))) return 'rude';
  if (BAD_WHOLE.includes(flat) || BAD_WHOLE.includes(sq)) return 'rude';
  for (const w of lo.split(/[ _.-]+/)) { const nw = normName(w); if (BAD_WHOLE.includes(nw) || BAD_WHOLE.includes(squash(nw))) return 'rude'; }
  return null;
}
export const NAME_MSG = {
  short: 'Names need at least 3 characters.', long: 'Names can be up to 16 characters.', chars: 'Use letters and numbers. Spaces, - _ and . are OK too.',
  reserved: 'That name is saved for something else. Pick another!', rude: "Let's keep it friendly. Pick another name!", taken: 'Someone already has that name. Try another one!',
  auth: 'Something went wrong. Try again in a moment.', net: "Can't reach the internet right now. Try again later.",
};

export async function rename(v) {
  const err = nameError(v); if (err) return { ok: false, error: err };
  const p = await ensureJoined(); if (!p) return { ok: false, error: 'net' };
  try {
    const r = await rpc('pr_rename', { p_id: p.id, p_token: p.token, p_name: cleanName(v) });
    if (!r || !r.ok) return { ok: false, error: (r && r.error) || 'auth' };
    online.me.name = r.name; shared.set('me', online.me); changed();
    return { ok: true, name: r.name };
  } catch { return { ok: false, error: 'net' }; }
}

// returns your rank on the coins board, or null
export async function submitRound(mode, win, coins, found) {
  if (!online.boardOk) return null;
  const p = await ensureJoined(); if (!p) return null;
  try {
    const r = await rpc('mc_submit', { p_id: p.id, p_token: p.token, p_mode: mode, p_win: !!win, p_coins: Math.max(0, Math.min(200, Math.round(coins))), p_found: found || 0 });
    if (!r || !r.ok) return null;
    const b = await rpc('mc_board', { p_tab: 'coins', p_limit: 1, p_id: p.id });
    return b && b.me ? b.me.rank : null;
  } catch { return null; }
}

export async function loadBoard(tab) {
  try { return await rpc('mc_board', { p_tab: tab, p_limit: 50, p_id: online.me ? online.me.id : null }); }
  catch { return null; }
}
