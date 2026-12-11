// Rooms for playing with friends. Players in a room send each other small
// messages through Supabase Realtime (broadcast only: nothing is stored).
// Test runs with ?localnet in the address use the browser's BroadcastChannel,
// so two tabs on the same computer can play without the internet.
const URL = 'https://qcwrkqcoehmpftdwwkwj.supabase.co';
const KEY = 'sb_publishable_S1aFNRGCgsl8yxPbBEGd6g_g6iJyaj9';
const LOCAL = typeof location !== 'undefined' && location.search.includes('localnet');

// no vowels, so a code never spells a word
export const CODE_CHARS = 'BCDFGHJKLMNPQRSTVWXZ';
export function newCode() { let c = ''; for (let i = 0; i < 4; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return c; }
export const cleanCode = (s) => String(s || '').toUpperCase().split('').filter(ch => CODE_CHARS.includes(ch)).join('').slice(0, 4);

let rtClient = null;
async function client() {
  if (rtClient) return rtClient;
  const { RealtimeClient } = await import('./lib/realtime.min.js');
  rtClient = new RealtimeClient(URL + '/realtime/v1', { params: { apikey: KEY } });
  return rtClient;
}

export class Room {
  constructor(code) { this.code = code; this.handlers = new Map(); this.ok = false; this.closed = false; }
  on(ev, fn) { this.handlers.set(ev, fn); return this; }
  emit(ev, data) { const f = this.handlers.get(ev); if (f) { try { f(data); } catch (e) { console.error(e); } } }

  // resolves true when connected
  connect() {
    if (LOCAL) {
      this.bc = new BroadcastChannel('cc-room-' + this.code);
      this.bc.onmessage = (e) => { if (!this.closed) this.emit(e.data.ev, e.data.d); };
      this.ok = true;
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      let done = false; const finish = (v) => { if (!done) { done = true; resolve(v); } };
      setTimeout(() => finish(false), 12000);
      client().then((c) => {
        if (this.closed) return finish(false);
        this.ch = c.channel('cc-room-' + this.code, { config: { broadcast: { self: false, ack: false } } });
        this.ch.on('broadcast', { event: '*' }, (m) => { if (!this.closed) this.emit(m.event, m.payload); });
        this.ch.subscribe((status) => {
          if (status === 'SUBSCRIBED') { this.ok = true; this.emit('_status', 'ok'); finish(true); }
          else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            const was = this.ok; this.ok = false;
            if (!this.closed) this.emit('_status', was ? 'lost' : 'fail');
            finish(false);
          }
        });
      }).catch(() => finish(false));
    });
  }

  send(ev, d) {
    if (this.closed || !this.ok) return;
    if (this.bc) { this.bc.postMessage({ ev, d }); return; }
    this.ch.send({ type: 'broadcast', event: ev, payload: d }).catch(() => {});
  }

  close() {
    this.closed = true; this.ok = false;
    if (this.bc) this.bc.close();
    if (this.ch && rtClient) rtClient.removeChannel(this.ch).catch(() => {});
  }
}
