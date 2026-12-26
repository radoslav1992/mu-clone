import { mateOf } from '../../shared/companions';
import { expToNext } from '../../shared/formulas';
import { BAR, BUFF_MS, SKILLS } from '../../shared/skills';
import { RAID_NAME, raidAt, raidPlaces } from '../../shared/raids';
import { EVENTS, EVENT_LIST, KEEP_STEPS, MUSTER_WARNING, eventWindow, isEvent } from '../../shared/events';
import { BALL } from '../../shared/ball';
import type { BallSide, BallView, EventView } from '../../shared/protocol';
import { ZONES } from '../../shared/world';
import { audio } from '../audio';
import type { Game, Interactable } from '../game';
import { isTouch, store } from '../state';
import { clock, h, num, press } from './dom';
import { icon } from './icons';
import { MiniMap } from './minimap';
import { DUEL, WAR } from '../../shared/rivalry';
import { crestImg } from './crest';
import type { Social } from './social';
import type { WinId } from './windows';

const img = (id: string, cls = '') => h('img', { src: icon(id), alt: '', draggable: 'false', class: cls });

export class Hud {
  root: HTMLElement;
  private hp = orb('hp');
  private mp = orb('mp');
  private exp = h('i');
  private expText = h('span');
  private level = h('b');
  private skills: HTMLButtonElement[] = [];
  private hpPot: HTMLButtonElement;
  private mpPot: HTMLButtonElement;
  private auto: HTMLButtonElement;
  private gold = h('span');
  private shards = h('span');
  private zone = h('b');
  private coords = h('span', { class: 'coords' });
  /** Which timed event is open or due, and inside one how it goes. Outside it opens the window with all of them. */
  private event = press(h('button', { class: 'spire', 'data-k': 'events' }, h('span', { role: 'status' })), () => { if (!isEvent(store.zone)) this.openEvents(); });
  private openEvents = () => {};
  private raid = h('div', { class: 'spire raid', role: 'status' });
  /** The raid that was still to come when we last looked, so its arrival can be announced. */
  private coming = -1;
  private prompt = h('div', { class: 'prompt' });
  /** Mounted above the windows, so messages stay visible while one is open. */
  toasts = h('div', { class: 'toasts', 'aria-live': 'polite' });
  private banner = h('div', { class: 'banner', role: 'status' });
  private death = h('div', { class: 'death', hidden: true });
  /** The score of the duel at hand, or else of the guild's war. */
  private bout = h('div', { class: 'bout', role: 'status', hidden: true });
  private boutSig = '';
  private heroBtn: HTMLButtonElement;
  map: MiniMap;
  private deathAt = 0;
  private bannerTimer = 0;

  private buffs = h('div', { class: 'buffs' });
  /** Who goes with the hero, how much more they can bear, and when they come back once they have had enough. */
  private mate = h('div', { class: 'aide', role: 'img', hidden: true }, h('i'), h('span'));

  constructor(private game: Game, social: Social, open: (w: WinId) => void, openSkills: (place: number) => void) {
    const slot = (cls: string, id: string, label: string, key: string, fn: () => void) => {
      const b = h('button', { class: `slot ${cls}`, 'aria-label': label, title: isTouch ? null : `${label} (${key})`, onclick: fn }, id && img(id), h('i', { class: 'cd' }), h('span', { class: 'n' }), !isTouch && h('kbd', null, key));
      // Touch players hold the joystick with one thumb, so buttons must answer to the second finger at once.
      if (isTouch) {
        // An empty place opens a window, which must wait for the finger to lift, or the same tap would land in it.
        b.addEventListener('pointerdown', (e) => { if (b.classList.contains('none')) return; e.preventDefault(); b.dataset.t = '1'; fn(); });
        b.addEventListener('click', (e) => { if (b.dataset.t) { e.stopImmediatePropagation(); delete b.dataset.t; } }, true);
      }
      return b;
    };
    for (let i = 0; i < BAR; i++) {
      const b = slot(`sk sk${i + 1}`, '', `Skill ${i + 1}`, String(i + 1), () => game.cast(i));
      b.addEventListener('contextmenu', () => { if (!isTouch) openSkills(i); });
      this.skills.push(b);
    }
    this.hpPot = slot('pot php', 'hp', 'Drink health potion', 'Q', () => game.potion('hp'));
    this.mpPot = slot('pot pmp', 'mp', 'Drink mana potion', 'W', () => game.potion('mp'));
    this.auto = slot('act auto', 'hunt', 'Auto-Hunt', 'H', () => game.toggleAuto());
    const loot = slot('act loot', 'loot', 'Pick up loot', 'Space', () => game.loot());
    const attack = this.attack = slot('strike', 'attack', 'Attack nearest enemy', '', () => game.strike());

    // On a desktop the window buttons sit in the bottom bar. On a phone the thumbs own that corner, so they go to the top.
    const nav = (w: WinId, id: string, label: string, key: string) => press(isTouch
      ? h('button', { class: 'nav', 'aria-label': label }, img(id))
      : h('button', { class: 'slot win-btn', 'aria-label': label, title: `${label} (${key})` }, img(id), h('span', { class: 'cap' }, label), h('kbd', null, key)), () => open(w));
    this.heroBtn = nav('hero', 'hero', 'Hero', 'C');
    const doors = [this.heroBtn, nav('bag', 'bag', 'Bag', 'V'), nav('menu', 'menu', 'Menu', 'Esc')];

    this.map = new MiniMap(game);
    this.root = h('div', { id: 'hud', hidden: true },
      this.map.sheet,
      h('div', { class: 'top-left' }, h('div', { class: 'plate' }, h('div', { class: 'place' }, this.zone, this.coords), h('div', { class: 'purse' }, img('gold'), this.gold)), h('div', { class: 'aides' }, this.mate, this.buffs), this.event, this.raid, isTouch && this.bout, isTouch && social.doors, social.mates, isTouch && social.chat),
      !isTouch && social.chat,
      h('nav', { class: 'top-right', 'aria-label': 'Windows' },
        press(h('button', { class: 'nav shards', 'aria-label': 'Astral shop', title: isTouch ? null : 'Astral shop (B)' }, img('shard'), this.shards), () => open('astral')), isTouch && doors, this.map.el),
      !isTouch && this.bout, this.banner, this.prompt,
      h('div', { class: 'console' },
        this.hp.el,
        h('div', { class: 'deck' }, h('div', { class: 'slots' }, this.hpPot, this.mpPot, h('u'), this.skills, h('u'), this.auto, loot, isTouch ? attack : [h('u'), doors]), h('div', { class: 'exp' }, this.level, h('div', { class: 'track' }, this.exp), this.expText)),
        this.mp.el),
      this.death);

    store.on('me', () => this.vitals());
    store.on('cooldown', () => this.vitals());
    store.on('zone', () => { this.zone.textContent = ZONES[store.zone].name; this.tickSlow(); this.died(0); });
    store.on('event', () => this.tickSlow());
    store.on('duel', () => this.tickBout());
    store.on('ball', () => this.tickBout());
    store.on('guild', () => this.tickBout());
    this.openEvents = () => open('events');
    store.on('user', () => { this.shards.textContent = num(store.user?.shards ?? 0); });
    store.on('character', () => this.setSkills());
    store.on('buffs', () => this.setBuffs());
    setInterval(() => this.tickSlow(), 500);
    const loop = () => { this.cooldowns(); if (!this.root.hidden) this.map.tick(performance.now()); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  show(on: boolean) { this.root.hidden = !on; if (!on) this.map.toggle(false); }

  private setSkills() {
    const bar = store.bar;
    this.skills.forEach((b, i) => {
      const id = bar[i] ?? '', s = SKILLS[id];
      b.classList.toggle('off', !!s && !store.can(id));
      if (b.dataset.id === id) return;
      b.dataset.id = id;
      b.querySelector('img')?.remove();
      if (s) b.prepend(img(s.id));
      b.classList.toggle('none', !s);
      b.setAttribute('aria-label', s?.name ?? 'Empty place. Choose a skill');
      if (!isTouch) b.title = s ? `${s.name} (${i + 1}): ${s.text} ${s.mana} mana. Right-click to change it.` : `Choose a skill for key ${i + 1}`;
    });
    this.vitals();
  }

  private setMate(pal: number) {
    const id = store.character?.items.find((i) => i.location === 'equip' && mateOf(i.base_id))?.base_id, m = mateOf(id), el = this.mate, away = pal < 0;
    el.hidden = !m || !pal;
    if (!m || !pal) return;
    if (el.dataset.id !== id) { el.dataset.id = id; el.querySelector('img')?.remove(); el.prepend(img(id!)); }
    el.classList.toggle('away', away);
    el.classList.toggle('low', !away && pal <= 30);
    el.style.setProperty('--k', String(away ? 0 : pal / 100));
    el.lastElementChild!.textContent = away ? String(-pal) : '';
    const say = away ? `${m.name} comes back in ${-pal} seconds` : `${m.name}, ${pal}% of its strength left`;
    if (el.getAttribute('aria-label') !== say) { el.setAttribute('aria-label', say); if (!isTouch) el.title = say; }
  }

  private setBuffs() {
    this.buffs.replaceChildren(...store.buffs.map(({ id }) => h('div', { class: 'buff', role: 'img', 'data-id': id, title: isTouch ? null : `${SKILLS[id].name}: ${SKILLS[id].text}` }, img(id), h('i', { class: 'cd' }), h('span'))));
    this.tickBuffs();
  }
  private tickBuffs() {
    const now = performance.now();
    if (store.buffs.some((b) => b.until <= now)) { store.buffs = store.buffs.filter((b) => b.until > now); return this.setBuffs(); }
    store.buffs.forEach(({ id, until }, i) => {
      const el = this.buffs.children[i] as HTMLElement, left = Math.ceil((until - now) / 1000);
      el.style.setProperty('--cd', (1 - (until - now) / BUFF_MS[id]).toFixed(2));
      el.lastElementChild!.textContent = String(left);
      el.setAttribute('aria-label', `${SKILLS[id].name}, ${left} seconds left`);
    });
  }

  private vitals() {
    const m = store.me;
    if (!m) return;
    this.hp.set(m.hp, m.mhp);
    this.mp.set(m.mp, m.mmp);
    const need = expToNext(m.lv), k = Math.min(1, m.exp / need);
    this.exp.style.transform = `scaleX(${k})`;
    this.expText.textContent = `${(k * 100).toFixed(1)}%`;
    this.level.textContent = `Level ${m.lv}`;
    this.gold.textContent = num(m.gold);
    this.setMate(m.pal ?? 0);
    count(this.hpPot, m.hpp);
    count(this.mpPot, m.mpp);
    this.auto.classList.toggle('on', !!m.auto);
    this.auto.setAttribute('aria-pressed', String(!!m.auto));
    this.heroBtn.classList.toggle('due', m.pts > 0);
    this.skills.forEach((b) => b.classList.toggle('dry', m.mp < (SKILLS[b.dataset.id ?? '']?.mana ?? 0)));
  }

  private cooldowns() {
    if (this.root.hidden) return;
    const now = performance.now();
    this.skills.forEach((b) => {
      const id = b.dataset.id ?? '', left = (store.ready[id] ?? 0) - now, shown = b.dataset.cd;
      if (left <= 0) {
        if (shown) { delete b.dataset.cd; b.style.setProperty('--cd', '0'); b.querySelector('.n')!.textContent = ''; }
        return;
      }
      b.dataset.cd = '1';
      b.style.setProperty('--cd', (left / SKILLS[id].cooldown).toFixed(3));
      const t = left > 950 ? String(Math.ceil(left / 1000)) : '', n = b.querySelector('.n')!;
      if (n.textContent !== t) n.textContent = t;
    });
    const { x, z } = this.game.where, at = `${x}, ${z}`;
    if (this.coords.textContent !== at) this.coords.textContent = at;
    if (this.deathAt) this.death.querySelector('span')!.textContent = `Rising in ${Math.max(1, Math.ceil((this.deathAt - now) / 1000))}`;
  }

  private tickSlow() {
    if (this.root.hidden) return;
    this.tickBuffs();
    const now = store.serverNow(), e = store.event, inside = isEvent(store.zone);
    let text = '', hot = false;
    if (inside && e?.id === store.zone) { [text, hot] = this.course(e, now); }
    else if (!inside) {
      // The hall that is open longest comes first, and otherwise the one that opens next.
      const all = EVENT_LIST.map((d) => ({ d, w: eventWindow(now, store.config.hours[d.id]) })), open = all.filter((x) => x.w.open).sort((a, b) => b.w.closesAt - a.w.closesAt)[0], next = all.sort((a, b) => a.w.nextAt - b.w.nextAt)[0];
      hot = !!open;
      text = open ? `${open.d.name} is open, closes in ${clock(open.w.closesAt - now)}` : `${next.d.name} opens in ${clock(next.w.nextAt - now)}`;
    }
    this.event.hidden = !text;
    this.event.toggleAttribute('data-inside', inside);
    if (this.event.firstElementChild!.textContent !== text) this.event.firstElementChild!.textContent = text;
    this.event.classList.toggle('hot', hot);
    this.tickRaid(now);
    this.tickBout();
  }

  /** The score of a game of hollowball, for everyone in the ring. */
  private tickBall(b: BallView) {
    const [p, q] = b.a, open = b.p === 'call', sig = `ball|${p.n}|${q?.n}|${b.s}|${b.p === 'over' ? b.w : ''}|${this.game.playing}`;
    this.bout.hidden = false;
    if (sig !== this.boutSig || !this.bout.childElementCount) {
      this.boutSig = sig;
      this.bout.classList.add('war');
      const name = (t: BallSide, i: number) => h('b', { class: b.w === i ? 'won' : '' }, t.n);
      this.bout.replaceChildren(...(q
        ? [crestImg(p.crest, 22, p.n), name(p, 0), h('strong', null, b.s[0]), h('time'), h('strong', null, b.s[1]), name(q, 1), crestImg(q.crest, 22, q.n)]
        : [crestImg(p.crest, 22, p.n), name(p, 0), h('span', null, 'looks for a game'), h('time')]));
    }
    const now = store.serverNow(), t = this.bout.querySelector('time')!, text = b.p === 'over' ? 'Over' : b.p === 'goal' ? 'Goal' : b.p === 'ready' ? String(Math.max(1, Math.ceil((b.u - now) / 1000))) : clock(Math.max(0, b.u - now));
    if (t.textContent !== text) t.textContent = text;
    if (!isTouch) this.bout.title = open ? 'Any guild in the arena can take this up' : `The first side with ${BALL.goals} goals wins`;
  }

  private attack: HTMLElement;
  private tickBout() {
    this.attack.classList.toggle('ball', this.game.kicks);
    if (store.ball) return this.tickBall(store.ball);
    const d = this.game.duel, w = store.guild?.war, now = store.serverNow(), left = (at: number) => clock(Math.max(0, at - now));
    const pips = (n: number) => h('span', { class: 'pips', role: 'img', 'aria-label': `${n} of ${DUEL.falls}` }, Array.from({ length: DUEL.falls }, (_, i) => h('i', { class: i < n ? 'on' : '' })));
    this.bout.hidden = !d && !w;
    if (!d && !w) return;
    const sig = d ? `${d.id}|${d.s}|${d.p}` : `${w!.n}|${w!.crest}|${store.guild!.crest}|${w!.mine}|${w!.theirs}`;
    if (sig !== this.boutSig || !this.bout.childElementCount) {
      this.boutSig = sig;
      this.bout.classList.toggle('war', !d);
      const time = h('time');
      this.bout.replaceChildren(...(d
        ? [h('b', { class: d.w === d.a[0].id ? 'won' : '' }, d.a[0].n), pips(d.s[0]), time, pips(d.s[1]), h('b', { class: d.w === d.a[1].id ? 'won' : '' }, d.a[1].n)]
        : [crestImg(store.guild!.crest, 22, store.guild!.name), h('b', null, store.guild!.name), h('strong', null, w!.mine), time, h('strong', null, w!.theirs), h('b', null, w!.n), crestImg(w!.crest, 22, w!.n)]));
    }
    const t = this.bout.querySelector('time')!, text = !d ? left(w!.until) : d.p === 'on' ? left(d.u) : d.p === 'ready' ? String(Math.max(1, Math.ceil((d.u - now) / 1000))) : d.p === 'over' ? 'Over' : 'Down';
    if (t.textContent !== text) t.textContent = text;
    if (!isTouch) this.bout.title = d ? `The first to ${DUEL.falls} falls wins` : `The first to ${WAR.points} points wins the war`;
  }

  /** How the event the hero is in is going, and whether it is pressing. */
  private course(e: EventView, now: number): [string, boolean] {
    const t = e.until ? clock(e.until - now) : '';
    if (e.phase === 'lobby') return [e.id === 'spire' ? `First wave in ${t}` : e.id === 'keep' ? `The bell rings in ${t}` : `The horn sounds in ${t}. ${e.left} of ${EVENTS.muster.seats} here`, false];
    if (e.phase === 'won') return [e.id === 'muster' ? `${e.who} won. Leaving in ${t}` : `Victory. Leaving in ${t}`, false];
    if (e.phase === 'lost') return [`Defeated. Leaving in ${t}`, false];
    if (e.phase !== 'on') return ['', false];
    if (e.id === 'spire') return [`Wave ${e.step} of ${e.steps}. ${e.left} left. ${t}`, true];
    if (e.id === 'keep') return [`${{ bridge: `Clear the bridge: ${e.left} left`, gate: 'Break the gate', hall: `Clear the hall: ${e.left} left`, reliquary: 'Break the reliquary', carry: e.who ? `${e.who === this.game.self?.name ? 'Carry' : `${e.who} carries`} the Dawnbrand to the Widow` : 'Pick up the Dawnbrand' }[KEEP_STEPS[e.step - 1]]}. ${t}`, true];
    const falls = e.next ? e.next[1] - now : 0;
    return [falls > 0 ? `${e.left} standing. The edge falls in ${clock(falls)}` : `${e.left} standing. ${t}`, falls > 0 && falls < MUSTER_WARNING];
  }

  private tickRaid(now: number) {
    const { raidPeriodMs, raidOpenMs } = store.config, r = isEvent(store.zone) ? null : raidAt(now, raidPeriodMs, raidOpenMs);
    let text = '';
    if (r) {
      const here = r.lands.includes(store.zone), left = here && r.open ? this.game.raiders : 0;
      const name = r.kind === 'wyrm' ? 'Scaurn' : 'Gilded Host';
      if (!r.open) text = `${name} in ${clock(r.from - now)}`;
      else if (left) text = r.kind === 'wyrm' ? `Scaurn is here, ${clock(r.until - now)}` : `Gilded Host: ${left} left, ${clock(r.until - now)}`;
      else text = here ? '' : `${name} raiding, ${clock(r.until - now)}`;
      this.raid.classList.toggle('hot', left > 0);
      if (r.open && this.coming === r.n) {
        this.showBanner(r.kind === 'wyrm' ? 'Scaurn is on the wing' : `${RAID_NAME.host} marches`, `${r.kind === 'wyrm' ? 'He was seen over' : 'Gold was seen in'} ${raidPlaces(r.lands)}.`);
        if (r.kind === 'wyrm') audio.roar(); else audio.horn();
      }
      this.coming = r.open ? -1 : r.n;
    }
    this.raid.hidden = !text;
    if (this.raid.textContent !== text) this.raid.textContent = text;
  }

  setPrompt(i: Interactable | null) {
    this.prompt.replaceChildren();
    if (!i) return;
    const label = i.kind === 'own' ? 'Your stall is open' : i.kind === 'stall' ? `See what ${i.keeper.name} sells` : i.kind === 'npc' ? `Talk to ${i.npc.name}` : i.portal.land ? i.portal.name : `Enter ${ZONES[i.portal.to].name}`;
    this.prompt.append(press(h('button', { class: 'btn gold' }, label), () => this.game.interact(i)));
  }

  toast(text: string, tone: 'good' | 'bad' | 'rare' = 'good') {
    const last = this.toasts.lastElementChild as HTMLElement | null;
    if (last?.dataset.text === text) last.remove();
    const el = h('div', { class: `toast ${tone}`, 'data-text': text }, text);
    this.toasts.append(el);
    while (this.toasts.childElementCount > 4) this.toasts.firstElementChild!.remove();
    setTimeout(() => el.classList.add('out'), 3400);
    setTimeout(() => el.remove(), 3800);
  }
  showBanner(title: string, sub?: string) {
    clearTimeout(this.bannerTimer);
    this.banner.replaceChildren(h('strong', null, title), sub ? h('span', null, sub) : '');
    this.banner.classList.remove('on');
    void this.banner.offsetWidth;
    this.banner.classList.add('on');
    this.bannerTimer = window.setTimeout(() => this.banner.classList.remove('on'), 3600);
  }
  died(until: number, duel = false) {
    this.deathAt = until;
    this.death.classList.toggle('light', duel);
    this.death.hidden = !until;
    if (until) this.death.replaceChildren(h('strong', null, duel ? 'You are down' : 'You have fallen'), h('span'));
  }
}

function count(b: HTMLElement, n: number) {
  const el = b.querySelector('.n')!, t = String(n);
  if (el.textContent !== t) el.textContent = t;
  b.classList.toggle('dry', n < 1);
}
function orb(kind: 'hp' | 'mp') {
  const liq = h('i'), text = h('span');
  const el = h('div', { class: `orb ${kind}`, role: 'meter', 'aria-label': kind === 'hp' ? 'Health' : 'Mana', 'aria-valuemin': '0' }, h('div', { class: 'glass' }, liq), text);
  return {
    el,
    set(v: number, max: number) {
      liq.style.transform = `translateY(${(1 - Math.max(0, Math.min(1, v / max))) * 100}%)`;
      text.textContent = num(Math.max(0, Math.ceil(v)));
      el.setAttribute('aria-valuenow', String(Math.round(v)));
      el.setAttribute('aria-valuemax', String(max));
      el.classList.toggle('low', kind === 'hp' && v > 0 && v / max < 0.3);
    },
  };
}
