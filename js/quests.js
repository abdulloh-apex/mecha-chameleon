// Daily quests and player levels. Everything is saved on this device.

const Q = [
  { id: 'survive', text: n => `Survive ${n} Hide rounds`, goals: [2, 3], reward: 60 },
  { id: 'find', text: n => `Find ${n} hiders in Seek`, goals: [8, 12], reward: 50 },
  { id: 'taunt', text: n => `Taunt the seekers ${n} times`, goals: [3, 5], reward: 40 },
  { id: 'escape', text: n => n === 1 ? 'Escape from a chasing seeker' : `Escape from chasing seekers ${n} times`, goals: [1, 2], reward: 70 },
  { id: 'camo', text: n => n === 1 ? 'Reach 80% camo before seekers wake up' : `Reach 80% camo in ${n} rounds`, goals: [1, 2], reward: 50 },
  { id: 'party', text: n => `Play ${n} rounds with friends`, goals: [2, 3], reward: 80 },
  { id: 'big', text: n => `Play ${n} rounds on a big map`, goals: [2, 3], reward: 50 },
  { id: 'runner', text: n => n === 1 ? 'Catch a hider while it runs away' : `Catch ${n} hiders while they run away`, goals: [1, 2], reward: 60 },
  { id: 'pick', text: n => `Copy ${n} colors with the Picker`, goals: [10, 15], reward: 30 },
  { id: 'coins', text: n => `Earn ${n} coins`, goals: [150, 250], reward: 50 },
  { id: 'stars', text: n => `Win ${n} stars`, goals: [3, 5], reward: 50 },
  { id: 'sprint', text: n => `Sprint for ${n} seconds`, goals: [20, 40], reward: 30 },
];

const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function seeded(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }

export class Quests {
  constructor(save, persist) { this.save = save; this.persist = persist; this.listeners = []; this.refresh(); }
  onDone(fn) { this.listeners.push(fn); }

  // three quests a day, the same for everyone on that date
  refresh() {
    const day = today(); const s = this.save;
    if (s.quest && s.quest.day === day && Array.isArray(s.quest.list)) return;
    const r = seeded('cc' + day); const pool = Q.slice(); const list = [];
    while (list.length < 3) {
      const q = pool.splice(Math.floor(r() * pool.length), 1)[0];
      list.push({ id: q.id, goal: q.goals[Math.floor(r() * q.goals.length)], n: 0, claimed: false });
    }
    s.quest = { day, list }; this.persist();
  }
  get list() { this.refresh(); return this.save.quest.list.map(x => { const q = Q.find(d => d.id === x.id); return { ...x, text: q.text(x.goal), reward: q.reward, done: x.n >= x.goal }; }); }
  get ready() { return this.list.filter(q => q.done && !q.claimed).length; }

  add(id, amount = 1) {
    this.refresh();
    for (const x of this.save.quest.list) {
      if (x.id !== id || x.n >= x.goal) continue;
      x.n = Math.min(x.goal, x.n + amount);
      if (x.n >= x.goal) { const q = Q.find(d => d.id === x.id); this.listeners.forEach(f => f({ ...x, text: q.text(x.goal), reward: q.reward })); }
    }
    this.persist();
  }

  claim(i) {
    const x = this.save.quest.list[i]; if (!x || x.claimed || x.n < x.goal) return 0;
    x.claimed = true; const q = Q.find(d => d.id === x.id);
    this.save.coins += q.reward; this.persist();
    return q.reward;
  }
}

// ---------- levels ----------
export const needFor = (lv) => 100 + (lv - 1) * 40;
export function levelInfo(xp) {
  let lv = 1, left = xp;
  while (left >= needFor(lv)) { left -= needFor(lv); lv++; }
  return { lv, into: left, need: needFor(lv) };
}
export const levelReward = (lv) => 40 + lv * 10;
