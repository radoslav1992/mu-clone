import {
  ASCEND_BONUS_POINTS, ASCEND_LEVEL, ASTRAL_SHOP, BAG_COLS, BAG_MAX_ROWS, BUNDLES, CHARM_FROM, CLASSES, ENRICH, EQUIP_SLOTS, ITEMS, MAX_LEVEL, MAX_UPGRADE, UPGRADES,
  SET_NAMES, SET_SLOTS, VAULT_ROWS, ascendExtra, canTemper, goldShop, isSold, sellPrice, suits, usersOf, type AstralItem, type EquipSlot, type ItemBase, type ItemRow, type JewelId, type StatId, type Stats,
  MOBS } from '../../shared/data';
import { STABLE, mateOf } from '../../shared/companions';
import { afterMove, colOf, planMove, planTidy, rowOf, rowsUsed, sizeOf, wearProblem, type Loc, type Rows } from '../../shared/bag';
import { FRUITS, MAX_FED, RIFT_WEAPONS, STAT_WORD, WORK, WORKS, canFeed, chanceOf, feedWorth, fruitCap, makes, workProblem, type WorkId } from '../../shared/crucible';
import { PLACES, derive, expToNext, gearFrom, mainStat, setBonus, setSlots, upgradeMult, type Derived } from '../../shared/formulas';
import { ADD_MAX, EXALTED, EXALTED_BASE, LUCK_FORGE, optLines, optWorth, pieceName, readOpts, takesOpts, writeOpts } from '../../shared/options';
import type { CharacterView, ClientMsg, CrucibleResult, DealSide, DealView, ForgeResult } from '../../shared/protocol';
import { BAR, CLASS_SKILLS, COMBO, SKILLS, buffPower, learned, rankSkill, type SkillDef } from '../../shared/skills';
import { EVENT_LIST, EVENTS, bracketName, eventWindow, isEvent } from '../../shared/events';
import { RAID_NAME, raidAt } from '../../shared/raids';
import { STANDING, STANDING_COLOR, standingOf } from '../../shared/rivalry';
import { PARTY_BONUS, PARTY_MAX, SHARE_RANGE, TRADE_ROWS } from '../../shared/social';
import { BEARERS, TRIALS, canSwear, className, isGrown, pointsPerLevel, proofs, trialOf } from '../../shared/trials';
import { TRAVEL, ZONES, entryLevel, isTown } from '../../shared/world';
import { api, HttpError, type CharacterReply } from '../api';
import { audio } from '../audio';
import type { Actor } from '../gfx/actor';
import { music } from '../music';
import { isTouch, store } from '../state';
import { clock, h, num, pct } from './dom';
import { GuildHall } from './guildhall';
import { bagIcon, icon } from './icons';
import { landPicture } from './minimap';
import { StallDesk } from './stalls';

export type WinId = 'bag' | 'hero' | 'forge' | 'shop' | 'vault' | 'oath' | 'crucible' | 'stable' | 'astral' | 'party' | 'guild' | 'pit' | 'trade' | 'stall' | 'wares' | 'travel' | 'events' | 'menu' | 'account';
interface PieceOptions {
  quick?: (i: ItemRow) => void;
  /** Replaces selecting, and keeps the piece where it is. */
  pick?: (i: ItemRow) => void;
  /** What a double-click does, when it is not wearing or storing. */
  hint?: (i: ItemRow) => string;
  /** The piece lies on a trade tray. Only the player's own can be moved. */
  tray?: 'mine' | 'theirs';
}
/** Where a dragged piece can land. The tray only exists while trading. */
type Landing = { loc: Loc | 'tray'; slot: number };

const TITLE: Record<WinId, string> = {
  bag: 'Bag', hero: 'Hero', forge: 'Forge', shop: 'Shop', vault: 'Vault', oath: 'Sister Averil', crucible: 'The Rift Crucible', stable: 'Stable', astral: 'Astral shop', party: 'Party', guild: 'Guild', pit: 'The pit', trade: 'Trade', stall: 'Your stall', wares: 'Stall', travel: 'Travel', events: 'Events', menu: 'Menu', account: 'Create your account',
};
const TOWN: WinId[] = ['forge', 'shop', 'vault', 'oath', 'crucible', 'stable', 'pit'];
const WARES = { forge: 'forge', shop: 'wares', stable: 'stable' };
/** The forge, the shop and the stable go by the name of whoever keeps them here. */
const titleOf = (w: WinId) => { const who = w in WARES && ZONES[store.zone].npcs.find((n) => n.id === w); return who ? `${who.name.replace('Old ', '').split(' ')[0]}'s ${WARES[w as keyof typeof WARES]}` : TITLE[w]; };
const SLOT_NAME: Record<EquipSlot, string> = { helmet: 'Helmet', armor: 'Armor', weapon: 'Weapon', wings: 'Wings', gloves: 'Gloves', pants: 'Trousers', boots: 'Boots', offhand: 'Off-hand', pendant: 'Pendant', ring: 'Ring', companion: 'Companion' };
const OFFHAND_NAME = { knight: 'Shield', warlock: 'Tome', ranger: 'Quiver', riftblade: 'Off-hand' };
const STAT_NAME: Record<StatId, string> = { str: 'Strength', agi: 'Agility', vit: 'Vitality', ene: 'Energy' };
const STAT_TEXT: Record<StatId, string> = { str: 'Attack with a sword', agi: 'Defence and critical hits, attack with a bow', vit: 'Health', ene: 'Mana, attack with a staff' };

const img = (id: string) => h('img', { src: icon(id), alt: '', draggable: 'false' });
const glowClass = (up: number) => (up >= 9 ? ' g9' : up >= 7 ? ' g7' : '');
/** Names are coloured by how far the piece has been tempered, so a good drop reads at a glance. */
type Shown = Pick<ItemRow, 'base_id' | 'upgrade'> & { opts?: string };
const nameColor = (i: Shown) => {
  const b = ITEMS[i.base_id];
  return readOpts(i.opts).ex ? EXALTED : b.kind !== 'gear' || b.slot === 'wings' || b.slot === 'companion' ? b.color : i.upgrade >= 9 ? '#ffb43c' : i.upgrade >= 7 ? '#ffe27a' : i.upgrade >= 5 ? '#8fb6ff' : i.upgrade >= 3 ? '#ff9a6a' : '#ece2cc';
};
const itemName = (i: Shown) => pieceName(i.base_id, i.upgrade, i.opts);
const kindName = (id: string) => { const b = ITEMS[id]; return b.kind === 'jewel' ? 'Jewel' : b.kind === 'token' ? 'Proof' : b.kind === 'casket' ? 'Casket' : b.kind === 'part' ? 'Crucible part' : b.kind === 'fruit' ? 'Fruit' : b.kind === 'ticket' ? 'Lets you in once' : b.kind === 'relic' ? 'Relic' : b.kind === 'lesson' ? (b.cls === 'warlock' ? 'Scroll' : 'Orb') : b.slot === 'offhand' ? OFFHAND_NAME[b.cls!] : SLOT_NAME[b.slot!]; };
const rareClass = (i: Shown) => (readOpts(i.opts).ex ? ' ex' : '');
const cost = (s: SkillDef) => `${s.mana} mana, every ${s.cooldown / 1000} seconds`;
const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export interface WindowHooks {
  toast(text: string, tone?: 'good' | 'bad' | 'rare'): void;
  characterSelect(): void;
  signOut(): void;
  send(m: ClientMsg): void;
  /** The other players in this zone. */
  players(): Actor[];
  /** The hero's number in this land, and whether they are on the field at hollowball. */
  me(): number;
  playing(): boolean;
  mute(name: string): void;
  /** Opens the line for chat, which a window covers on a phone. */
  speak(): void;
  /** How many pixels at the right edge the open window covers. */
  dock(px: number): void;
  /** The crucible outside flares up: while it works, and when it has made up its mind. */
  blaze(how: 'work' | 'good' | 'bad'): void;
}

export class Windows {
  root = h('div', { id: 'windows' });
  current: WinId | null = null;
  private tab = '';
  private picked: string | null = null;
  private anvil: string | null = null;
  private charm = false;
  private hammering = false;
  private forged: ForgeResult | null = null;
  private alloc: Stats = { str: 0, agi: 0, vit: 0, ene: 0 };
  private confirmAscend = false;
  /** The piece that is about to be thrown away, while the player is asked about it. */
  private parting: string | null = null;
  private busy = false;
  private sig = '';
  private dragging = false;
  private stale = false;
  private requests = new Map<string, string>();
  private seq = 0;
  private modal: HTMLElement | null = null;
  /** How many of the chosen stack the player means to offer. */
  private amount = 0;
  /** What the other side put down or changed a moment ago, and until when that holds back the Accept button. */
  private fresh = new Set<string>();
  private freshUntil = 0;
  /** Until when the button that takes an acceptance back stays off, so a double-click on Accept does not undo itself. */
  private acceptedUntil = 0;
  private lastDeal: DealView | null = null;
  private goldTimer = 0;
  /** The place on the bar that the next chosen skill goes to. */
  private place = 0;
  private tip = h('div', { class: 'tip', role: 'tooltip', hidden: true });
  private hall = new GuildHall({
    button: (label, fn, o) => this.button(label, fn, o), tabs: (names) => this.tabs(names), tab: () => this.tab, render: () => this.render(),
    toast: (t, tone) => this.hooks.toast(t, tone), send: (m) => this.hooks.send(m), players: () => this.hooks.players(), me: () => this.hooks.me(),
    found: async (name, crest) => { const ok = !!(await this.act('found', { name, crest })); if (ok) audio.forgeWin(); return ok; },
  });

  private desk = new StallDesk({
    button: (label, fn, o) => this.button(label, fn, o), render: () => this.render(), close: () => this.close(), toast: (t, tone) => this.hooks.toast(t, tone), send: (m) => this.hooks.send(m),
    act: async (action, body) => !!(await this.act(action, body)), grid: (c, pick, hint) => this.grid(c, 'bag', { pick, hint }),
    lines: (i) => this.lines(i), color: nameColor, kind: kindName,
  });

  constructor(private hooks: WindowHooks) {
    store.on('stall', () => this.stallChanged());
    store.on('character', () => this.render());
    store.on('user', () => this.render());
    store.on('me', () => {
      const m = store.me;
      const sig = m ? `${m.gold}|${m.lv}|${m.pts}|${this.current === 'hero' ? `${m.exp},${m.inf}` : ''}|${m.hpp}|${m.mpp}` : '';
      if (sig !== this.sig) { this.sig = sig; this.render(); }
    });
    store.on('deal', () => this.dealChanged());
    for (const t of ['party', 'people'] as const) store.on(t, () => { if (this.current === 'party') this.render(); });
    for (const t of ['guild', 'people'] as const) store.on(t, () => { if (this.current === 'guild') this.render(); });
    store.on('zone', () => { if (this.current && TOWN.includes(this.current) && !ZONES[store.zone].npcs.some((n) => n.id === this.current)) this.close(); else if (this.current === 'travel' || this.current === 'events' || this.current === 'menu' || this.current === 'guild') this.render(); });
    store.on('ball', () => { if (this.current === 'pit') this.render(); });
    for (const t of ['guild', 'people'] as const) store.on(t, () => { if (this.current === 'pit') this.render(); });
    store.on('event', () => { if (this.current === 'events') this.render(); });
    setInterval(() => { this.tickHalls(); if (this.current === 'guild' || this.current === 'pit') this.hall.tick(this.root); }, 500);
  }

  /** Forge, shop and vault are only for those who stand in front of them. */
  leaveTown() { if (this.current && TOWN.includes(this.current)) this.close(); }
  open(w: WinId, tab = '') {
    if (this.current === w && !tab) return this.close();
    this.leaveTrade(w);
    audio.click();
    this.current = w;
    this.tab = tab;
    this.picked = null;
    this.forged = null;
    this.confirmAscend = false;
    this.parting = null;
    this.alloc = { str: 0, agi: 0, vit: 0, ene: 0 };
    this.hall.opened();
    this.desk.opened();
    this.root.replaceChildren();
    this.render();
    this.root.querySelector<HTMLElement>('.win')?.focus({ preventScroll: true });
    if (store.character) void this.refresh();
  }
  openSkills(place?: number) {
    if (place === undefined && this.current === 'hero' && this.tab === 'skills') return this.close();
    if (place !== undefined) this.place = place;
    this.open('hero', 'skills');
  }
  close() {
    if (this.modal) return this.closeModal();
    this.leaveTrade(null);
    this.current = null;
    this.tip.hidden = true;
    this.root.replaceChildren();
    this.hooks.dock(0);
  }
  /** Esc closes the top layer, or opens the menu when nothing is open. */
  get showing() { return !!(this.modal || this.current); }
  escape() { if (this.showing) this.close(); else this.open('menu'); }

  /** Reads the character again, ignoring the answer if an action finished in the meantime. */
  async refresh() {
    const id = store.character?.id, seq = ++this.seq;
    if (!id) return;
    try {
      const c = await api.character(id);
      if (seq === this.seq && store.character?.id === id) { store.character = c; store.emit('character'); }
    } catch (e) { if (!(e instanceof HttpError && e.status === 0)) throw e; }
  }

  private apply(r: CharacterReply) {
    this.seq++;
    store.character = r.character;
    store.user = r.user;
  }
  /** Runs one server action. With `hold`, the caller applies the reply itself later. */
  private async act(action: string, body: object, hold = false): Promise<CharacterReply | null> {
    if (this.busy || !store.character) return null;
    this.busy = true;
    this.root.classList.add('busy');
    try {
      const r = await api.act(store.character.id, action, body);
      if (!hold) this.apply(r);
      return r;
    } catch (e) {
      this.hooks.toast((e as Error).message, 'bad');
      return null;
    } finally {
      this.busy = false;
      this.root.classList.remove('busy');
      if (!hold) store.emit('character', 'user');
    }
  }

  // ================================================================ shell

  render() {
    if (!this.current) return;
    if (this.dragging) { this.stale = true; return; }
    this.tip.hidden = true;
    const old = this.root.querySelector<HTMLElement>('.win > .body');
    const lists = () => [...this.root.querySelectorAll('.win > .body, .pane')], scroll = lists().map((l) => l.scrollTop);
    const was = document.activeElement, focus = (was as HTMLElement | null)?.dataset?.k, caret = was instanceof HTMLInputElement && was.type === 'text' ? was.selectionStart : null;
    // Never wipe a half-typed form.
    if (this.current === 'account' && old && store.user?.guest) return;
    if (this.current === 'guild' && this.hall.keep(old)) return;
    if (this.current === 'stall' && this.desk.typing(old)) return;
    // The trade is brought up to date in place, so a finger on the gold field keeps its keyboard.
    if (this.current === 'trade' && this.root.querySelector('.win.trade')) { this.laid(); if (focus) this.root.querySelector<HTMLElement>(`[data-k="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true }); return; }
    const body = h('div', { class: 'body' }, this.content(this.current));
    const win = h('section', { class: `win ${this.current}`, role: 'dialog', 'aria-label': titleOf(this.current), tabindex: '-1' },
      h('header', null, h('h2', null, titleOf(this.current)), h('button', { class: 'x', 'aria-label': 'Close', 'data-k': 'x', onclick: () => this.close() }, '✕')), body);
    const prev = this.root.querySelector('.win');
    if (prev) { win.classList.add('still'); prev.replaceWith(win); } else this.root.prepend(win);
    if (!prev) this.root.append(this.tip);
    if (this.current === 'trade') this.laid();
    this.hooks.dock(innerWidth >= 900 && innerHeight > 480 ? win.offsetWidth + 10 : 0);
    lists().forEach((l, i) => { l.scrollTop = scroll[i] ?? 0; });
    if (focus) { const f = win.querySelector<HTMLElement>(`[data-k="${CSS.escape(focus)}"]`); f?.focus({ preventScroll: true }); if (caret !== null && f instanceof HTMLInputElement) f.setSelectionRange(caret, caret); }
    else if (prev?.contains(document.activeElement)) win.focus({ preventScroll: true });
  }
  private content(w: WinId): Node[] {
    if (w === 'menu') return this.menu();
    if (w === 'account') return this.account();
    const c = store.character;
    if (!c) return [h('p', null, 'Loading your hero.')];
    switch (w) {
      case 'bag': return this.bag(c);
      case 'hero': return this.hero(c);
      case 'forge': return this.forge(c);
      case 'shop': return this.shop(c);
      case 'vault': return this.vault(c);
      case 'oath': return this.oath(c);
      case 'crucible': return this.crucible(c);
      case 'stable': return this.stable(c);
      case 'astral': return this.astral(c);
      case 'party': return this.party();
      case 'guild': return this.hall.view();
      case 'pit': return this.hall.pit(this.wearer.level);
      case 'trade': return this.trade();
      case 'stall': return this.desk.view(c);
      case 'wares': return this.desk.wares();
      case 'travel': return this.travel(c);
      case 'events': return this.halls(c);
    }
  }
  private tabs(names: [id: string, label: string][]) {
    if (!names.some(([id]) => id === this.tab)) this.tab = names[0][0];
    return h('div', { class: 'tabs', role: 'tablist' }, names.map(([id, label]) => h('button', {
      role: 'tab', 'aria-selected': String(this.tab === id), 'data-k': `tab-${id}`, onclick: () => { this.tab = id; this.picked = null; this.forged = null; this.render(); },
    }, label)));
  }
  private button(label: string, fn: () => void, o: { gold?: boolean; off?: boolean; k?: string; cls?: string } = {}) {
    return h('button', { class: `btn${o.gold ? ' gold' : ''} ${o.cls ?? ''}`, disabled: !!o.off || this.busy, 'data-k': o.k ?? label, onclick: fn }, label);
  }

  // ================================================================ item cells

  private get rows(): Rows { return { bag: store.character!.bag_rows, vault: VAULT_ROWS }; }
  /** The hero as the item rules see them. A level gained a moment ago counts even if the stored hero is older. */
  private get wearer() { const c = store.character!; return { class: c.class, resets: c.resets, level: Math.max(c.level, store.me?.lv ?? 0) }; }

  /** One square slot: a place on the body, or a tile in the forge's list. */
  private cell(item: ItemRow | undefined, loc: Loc, slot: number, o: PieceOptions & { ghost?: string; label?: string } = {}) {
    const at = { 'data-loc': loc, 'data-slot': slot };
    if (!item) return h('div', { class: 'cell', ...at, title: o.label }, o.ghost && h('img', { class: 'ghost', src: icon(o.ghost), alt: '', draggable: 'false' }));
    const el = this.piece(item, 'cell', icon(item.base_id), o);
    Object.entries(at).forEach(([k, v]) => el.setAttribute(k, String(v)));
    return el;
  }
  private piece(item: ItemRow, cls: string, src: string, o: PieceOptions) {
    const b = ITEMS[item.base_id], no = b.kind === 'gear' ? wearProblem(this.wearer, b.id, EQUIP_SLOTS.indexOf(b.slot!)) : b.kind === 'lesson' && this.unlearnable(b);
    const el = h('button', {
      class: `${cls} full${glowClass(item.upgrade)}${rareClass(item)}${this.picked === item.id ? ' on' : ''}${no ? ' no' : ''}`,
      style: `--c:${b.color}`, 'data-k': `${o.tray ?? 'i'}-${item.id}`, 'aria-label': itemName(item),
    }, h('img', { src, alt: '', draggable: 'false' }), item.upgrade > 0 && h('b', null, `+${item.upgrade}`), item.quantity > 1 && h('em', null, item.quantity));
    const pick = o.pick ?? ((i: ItemRow) => { this.picked = i.id; this.render(); });
    let last = 0;
    this.handle(el, item, !o.pick && o.tray !== 'theirs', o.tray === 'mine', () => {
      // Double tap runs the quick action (equip, store, take).
      const t = performance.now(), twice = this.lastTap.id === item.id && t - this.lastTap.at < 380;
      this.lastTap = { id: item.id, at: t };
      last = t;
      if (twice && o.quick) { this.lastTap.at = 0; o.quick(item); } else pick(item);
    });
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !isTouch && !this.dragging) this.showTip(el, item, o.quick, o.hint?.(item)); });
    el.addEventListener('pointerleave', () => { this.tip.hidden = true; });
    // Keyboard activation arrives as a click without a pointer.
    el.addEventListener('click', (e) => { if (e.detail === 0 && performance.now() - last > 50) pick(item); });
    return el;
  }
  private lastTap = { id: '', at: 0 };
  /** The dark card that hangs beside an item while the mouse rests on it. */
  private showTip(el: HTMLElement, item: ItemRow, quick?: unknown, told?: string) {
    const b = ITEMS[item.base_id], kind = kindName(b.id);
    const hint = told ? told : b.kind === 'jewel' || !quick ? null : this.current === 'vault' ? (item.location === 'vault' ? 'Double-click to take' : 'Double-click to store') : b.kind === 'lesson' ? 'Double-click to learn' : b.kind === 'fruit' ? 'Double-click to eat' : b.kind === 'part' ? null : b.kind === 'ticket' ? 'Double-click to see when it opens' : b.kind === 'casket' ? 'Double-click to open' : item.location === 'equip' ? 'Double-click to take off' : 'Double-click to wear';
    this.tip.replaceChildren(h('strong', { style: `color:${nameColor(item)}` }, itemName(item)), h('span', { class: 'dim' }, kind), h('div', null, this.lines(item)), hint ? h('span', { class: 'dim' }, hint) : '');
    this.tip.hidden = false;
    const r = el.getBoundingClientRect(), t = this.tip.getBoundingClientRect();
    this.tip.style.left = `${r.left - t.width - 10 > 4 ? r.left - t.width - 10 : Math.min(innerWidth - t.width - 4, r.right + 10)}px`;
    this.tip.style.top = `${Math.max(4, Math.min(innerHeight - t.height - 4, r.top + r.height / 2 - t.height / 2))}px`;
  }

  /** Tells a tap from a drag. On a touch screen a finger that slides up or down scrolls, and one that rests first or moves sideways picks the piece up. */
  private handle(el: HTMLElement, item: ItemRow, drag: boolean, offered: boolean, tap: () => void) {
    el.addEventListener('touchmove', (e) => { if (this.dragging) e.preventDefault(); }, { passive: false });
    el.addEventListener('pointerdown', (e) => {
      if (e.button || this.dragging) return;
      const sx = e.clientX, sy = e.clientY, touch = e.pointerType !== 'mouse', box = el.closest('.pane, .body'), scrolls = touch && !!box && box.scrollHeight > box.clientHeight + 2;
      let x = sx, y = sy, held: ReturnType<Windows['lift']> | null = null;
      const lift = () => { held = this.lift(el, item, sx, sy, touch); held.to(x, y); };
      const timer = drag && touch ? window.setTimeout(lift, 170) : 0;
      const move = (m: PointerEvent) => {
        if (m.pointerId !== e.pointerId) return;
        x = m.clientX;
        y = m.clientY;
        if (held) return held.to(x, y);
        const dx = Math.abs(x - sx), dy = Math.abs(y - sy);
        if (Math.hypot(dx, dy) < (touch ? 9 : 5)) return;
        clearTimeout(timer);
        if (drag && (!scrolls || dx > dy)) lift(); else stop();
      };
      const stop = () => {
        clearTimeout(timer);
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
        removeEventListener('pointercancel', up);
      };
      const up = (u: PointerEvent) => {
        if (u.pointerId !== e.pointerId) return;
        stop();
        const drop = held?.drop();
        if (u.type !== 'pointerup') return;
        if (!held || (drop === 'home' && !offered)) tap();
        else if (drop === 'home') this.takeBack(item);
        else if (drop === 'ground') this.part(item);
        else if (drop?.loc === 'tray') { if (!offered) this.offer(item); }
        else if (drop) {
          if (offered) this.takeBack(item);
          if (!offered || drop.slot !== item.slot) void this.move(item, drop.loc, drop.slot);
        }
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
      addEventListener('pointercancel', up);
    });
  }
  /** Picks a piece up. It hangs from the pointer at the size it has in the bag, over an outline that shows where it would land and whether it fits. */
  private lift(el: HTMLElement, item: ItemRow, sx: number, sy: number, touch: boolean) {
    const [w, t] = sizeOf(item.base_id), sq = (this.root.querySelector('.pack:not(.tray)')?.clientWidth ?? 320) / BAG_COLS, r = el.getBoundingClientRect(), flat = el.classList.contains('piece');
    const gx = flat ? sx - r.left : (w * sq) / 2, gy = flat ? sy - r.top : (t * sq) / 2;
    const ghost = h('img', { src: bagIcon(item.base_id), class: 'drag', alt: '', style: `width:${w * sq}px;height:${t * sq}px` }), land = h('i');
    let x = sx, y = sy, key = '', hit: HTMLElement | null = null, aim: Landing | 'ground' | null = null, raf = 0;
    const chip = h('b', { class: 'drag chip', hidden: true }, 'Drop'), loose = item.location !== 'vault' && this.current !== 'trade';
    document.body.append(ghost, chip);
    el.classList.add('lifted');
    this.tip.hidden = true;
    this.dragging = true;
    const clear = () => { land.remove(); hit?.classList.remove('over', 'bar'); };
    const look = () => {
      // Held a little above a finger, so the finger does not hide it.
      const left = x - gx, top = y - gy - (touch ? 30 : 0);
      ghost.style.transform = `translate(${left}px, ${top}px)`;
      chip.style.transform = `translate(${left + (w * sq) / 2}px, ${top + t * sq + 4}px) translateX(-50%)`;
      const under = document.elementFromPoint(left + (w * sq) / 2, top + (t * sq) / 2), at = under?.closest<HTMLElement>('[data-loc]') ?? null;
      // Past the edge of the window lies the world itself.
      const out = loose && !!under?.closest('#world, #stick');
      const loc = at?.dataset.loc as Landing['loc'] | undefined;
      let col = 0, row = 0;
      if (at && loc !== 'equip' && loc !== 'tray') {
        const p = at.getBoundingClientRect(), snap = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v / sq)));
        col = snap(left - p.left, BAG_COLS - w);
        row = snap(top - p.top, Math.round(p.height / sq) - t);
      }
      const slot = loc === 'equip' ? Number(at!.dataset.slot) : row * BAG_COLS + col, now = at ? `${loc}${slot}` : out ? 'ground' : '';
      if (now === key) return;
      clear();
      key = now;
      hit = at;
      aim = at ? { loc: loc!, slot } : out ? 'ground' : null;
      chip.hidden = !out;
      if (!at) return;
      if (loc === 'tray') return at.classList.add('over');
      const bad = typeof planMove(store.character!.items, item, loc as Loc, slot, this.rows, this.wearer) === 'string';
      if (loc === 'equip') return at.classList.add(bad ? 'bar' : 'over');
      land.className = bad ? 'land bar' : 'land';
      land.style.gridArea = `${row + 1} / ${col + 1} / span ${t} / span ${w}`;
      at.append(land);
    };
    // Near the top or bottom edge, a list that has more to show moves along.
    const roll = () => {
      raf = requestAnimationFrame(roll);
      const box = document.elementFromPoint(x, y)?.closest('.pane, .body');
      if (!box) return;
      const b = box.getBoundingClientRect(), d = y < b.top + 40 ? -6 : y > b.bottom - 40 ? 6 : 0;
      if (d) { box.scrollTop += d; look(); }
    };
    raf = requestAnimationFrame(roll);
    return {
      to: (nx: number, ny: number) => { x = nx; y = ny; look(); },
      drop: () => {
        cancelAnimationFrame(raf);
        clear();
        ghost.remove();
        chip.remove();
        el.classList.remove('lifted');
        this.dragging = false;
        if (this.stale) { this.stale = false; this.render(); }
        return aim && aim !== 'ground' && aim.loc === item.location && aim.slot === item.slot ? 'home' as const : aim;
      },
    };
  }
  private async move(item: ItemRow, to: Loc, slot?: number) {
    const c = store.character, it = c && this.find(c, item.id);
    if (!c || !it || this.busy) return;
    const m = planMove(c.items, it, to, slot, this.rows, this.wearer);
    if (typeof m === 'string') return this.hooks.toast(m, 'bad');
    // Shown at once. The server has the last word, and its answer replaces this.
    c.items = afterMove(c.items, it, to, m);
    audio.click();
    this.render();
    if (!(await this.act('move', slot === undefined ? { itemId: it.id, to } : { itemId: it.id, to, slot }))) void this.refresh();
  }

  /** Throws a piece on the ground. Anything hard to replace is asked about first. */
  private part(item: ItemRow, sure = false) {
    const b = ITEMS[item.base_id];
    if (!sure && (b.kind === 'jewel' || b.kind === 'part' || b.kind === 'fruit' || b.kind === 'ticket' || b.slot === 'wings' || item.upgrade >= 3 || readOpts(item.opts).ex)) {
      this.picked = this.parting = item.id;
      return this.render();
    }
    this.parting = null;
    void this.act('drop', { itemId: item.id }).then((r) => r && this.hooks.toast(`Dropped ${itemName(item)}`));
  }
  private async tidy(loc: 'bag' | 'vault') {
    const c = store.character;
    if (!c || this.busy) return;
    const next = planTidy(c.items.filter((i) => i.location === loc));
    if (!next) return this.hooks.toast(`Your ${loc} is already tidy.`, 'good');
    c.items = [...c.items.filter((i) => i.location !== loc), ...next];
    if (!this.find(c, this.picked)) this.picked = null;
    audio.click();
    this.render();
    if (!(await this.act('tidy', { loc }))) void this.refresh();
  }
  private tidyButton(loc: 'bag' | 'vault') {
    const b = this.button('Tidy', () => void this.tidy(loc), { k: `tidy-${loc}`, cls: 'tidy' });
    b.setAttribute('aria-label', `Tidy the ${loc}`);
    if (!isTouch) b.title = 'Stacks jewels and packs everything from the top';
    return b;
  }

  private grid(c: CharacterView, loc: 'bag' | 'vault', o: PieceOptions = {}) {
    const items = c.items.filter((i) => i.location === loc), open = this.rows[loc], rows = Math.max(open, rowsUsed(items));
    return h('div', { class: 'packed' }, h('div', { class: 'pack', 'data-loc': loc, style: `--rows:${rows}` },
      rows > open && h('i', { class: 'spill', style: `grid-row:${open + 1} / span ${rows - open}` }),
      items.map((i) => {
        const el = this.piece(i, 'piece', bagIcon(i.base_id), o), [w, t] = sizeOf(i.base_id);
        el.style.gridArea = `${rowOf(i.slot) + 1} / ${colOf(i.slot) + 1} / span ${t} / span ${w}`;
        return el;
      })), rows > open && h('p', { class: 'dim' }, `Pieces in the shaded rows no longer fit. ${loc === 'bag' ? 'Wear, store or sell them' : 'Take them'} to make room.`));
  }

  private lines(item: Shown) {
    const b = ITEMS[item.base_id], c = store.character!;
    if (b.kind === 'jewel') return [h('p', null, JEWEL_USE[b.id as JewelId])];
    if (b.kind === 'ticket') { const e = EVENT_LIST.find((x) => x.ticket === b.id)!; return [h('p', null, `Opens ${e.name.replace('The ', 'the ')}, once.`), h('p', { class: this.wearer.level < entryLevel(e.id, c.class) ? 'bad' : 'dim' }, `Requires level ${entryLevel(e.id, c.class)}`)]; }
    const into = b.kind === 'part' && WORKS.find((w) => w.parts.includes(b.id) && w.id !== 'great');
    if (into) return [h('p', null, `Half of a ${into.name}. The other half is a ${ITEMS[into.parts.find((id) => id !== b.id)!].name}.`), h('p', { class: 'dim' }, 'Bring both to the Rift Crucible with a Rift Jewel. Monsters from about level 10 on drop them.')];
    if (b.kind === 'part') return [h('p', null, 'The Rift Crucible needs one for the last and strongest pair of wings.'), h('p', { class: 'dim' }, 'Winged beasts shed it, and great lords hoard it.')];
    if (b.kind === 'fruit') return [h('p', null, `Eating it adds 1 to 3 points of ${STAT_WORD[b.stat!]} for good.`), h('p', { class: 'dim' }, `You have eaten ${c.fruit ?? 0} of the ${fruitCap(this.wearer.level)} points a hero of your level can hold.`)];
    if (b.kind === 'casket') return [h('p', null, 'Sealed by raiders. It may hold a piece of gear, jewels or a heap of gold.'), h('p', { class: 'dim' }, `Filled for heroes of about level ${b.level}`)];
    if (b.kind === 'token') return [h('p', null, 'Proof for Sister Averil in Haven Citadel.'), b.cls && h('p', { class: c.class === b.cls ? 'dim' : 'bad' }, `It belonged to ${/^[AEIOU]/.test(CLASSES[b.cls].name) ? 'an' : 'a'} ${CLASSES[b.cls].name}.`)].filter(Boolean) as Node[];
    if (b.kind === 'lesson') {
      const s = SKILLS[b.skill!], no = this.unlearnable(b);
      return [h('p', null, s.text), h('p', { class: 'dim' }, cost(s)), h('p', { class: no ? 'bad' : 'dim' }, no || `Requires level ${b.level}`)];
    }
    const out: Node[] = [], say = (t: string, cls: string | null = null) => out.push(h('p', { class: cls }, t)), grow = b.plain ? 0 : item.upgrade;
    const m = (b.plain ? 1 : upgradeMult(item.upgrade)) * (readOpts(item.opts).ex ? EXALTED_BASE : 1);
    if (b.atkMin) say(`Attack ${Math.round(b.atkMin * m)} to ${Math.round(b.atkMax! * m)}`);
    if (b.def) say(`Defence ${Math.round(b.def * m)}`);
    if (b.block) say(`${b.block}% chance to block half the damage`);
    if (b.dmgPct) say(`Damage +${b.dmgPct + grow}%${b.absorbPct ? `, damage taken -${b.absorbPct + grow}%` : ''}`);
    for (const [k, label] of [['hpPct', 'Health'], ['mpPct', 'Mana'], ['defPct', 'Defence'], ['spdPct', 'Attack speed'], ['crit', 'Critical chance']] as const) if (b[k]) say(`${label} +${b[k]}%`);
    for (const t of mateOf(b.id)?.does ?? []) say(t);
    for (const l of optLines(b.id, item.opts)) say(l.text, l.kind);
    if ((SET_SLOTS as readonly string[]).includes(b.slot!)) {
      const gear = gearFrom(c.items.filter((i) => i.location === 'equip')), all = setSlots(c.class), n = all.filter((k) => gear[k] && ITEMS[gear[k].base_id].tier === b.tier).length, { set, setPct } = setBonus(gear, c.class);
      if (n > 1) say(set === b.tier ? `${SET_NAMES[b.tier - 1]} set complete: defence +${setPct}%` : `${SET_NAMES[b.tier - 1]} set: ${n} of ${all.length} worn`, set === b.tier ? 'set' : 'dim');
    }
    const next = WORKS.find((w) => w.core?.takes({ base_id: b.id, upgrade: 0, opts: '' }));
    if (next) say(`The Rift Crucible can turn it into ${next.id === 'great' ? ITEMS[makes(next, c.class)!].name : next.name}.`, 'dim');
    const low = c.level < b.level && !c.resets;
    if (b.level > 1) say(`Requires level ${b.level}`, low ? 'bad' : 'dim');
    if (!suits(c.class, b)) say(b.cls || b.hero ? `Only for ${usersOf(b)}` : `A ${CLASSES[c.class].name} wears no helmet`, 'bad');
    return out;
  }
  private detail(item: ItemRow | undefined, empty: string, actions: (i: ItemRow) => (Node | false)[] = () => []) {
    if (!item) return h('div', { class: 'detail empty' }, empty);
    // On a phone the card lies over other pieces. A tap on it puts it away.
    const away = this.current === 'bag' && ((e: Event) => { if (isTouch && !(e.target as HTMLElement).closest('button')) { this.picked = null; this.render(); } });
    const el = h('div', { class: `detail${item.location === 'equip' ? ' worn' : ''}`, onclick: away || undefined }, h('div', { class: `pic${glowClass(item.upgrade)}${rareClass(item)}`, style: `--c:${ITEMS[item.base_id].color}` }, img(item.base_id)),
      h('div', { class: 'info' }, h('h3', { style: `color:${nameColor(item)}` }, itemName(item)), this.lines(item)), h('div', { class: 'acts' }, actions(item)));
    // The card can open right under the finger that asked for it. A click that ends a tap begun elsewhere is not meant for it.
    let pressed = false;
    el.addEventListener('pointerdown', () => { pressed = true; });
    el.addEventListener('click', (e) => { if (isTouch && !pressed && performance.now() - this.lastTap.at < 350) e.stopPropagation(); }, true);
    return el;
  }
  /** Astral pieces sit beside the armour. They are worn from the Astral shop, so the slot leads there. */
  private charmSlot(at: string, label: string, sku: string | null, short = label) {
    return h('button', { class: `cell at ${at}`, title: `${label} (Astral shop)`, 'aria-label': `${label}, open the Astral shop`, 'data-k': at, onclick: () => this.open('astral', 'goods') }, sku ? img(sku) : h('small', null, short));
  }
  /** Why this hero cannot read an orb or scroll, or null when they can. */
  private unlearnable(b: ItemBase) {
    const c = store.character!, w = this.wearer;
    if (!suits(c.class, b)) return `Only ${usersOf(b)} can learn this`;
    if (learned(c.skills, c.class).includes(b.skill!)) return 'You already know this skill';
    return w.level < b.level && !w.resets ? `Requires level ${b.level}` : null;
  }
  private async learn(i: ItemRow) {
    const b = ITEMS[i.base_id], no = this.unlearnable(b);
    if (no) return this.hooks.toast(`${no}.`, 'bad');
    if (!(await this.act('learn', { itemId: i.id }))) return;
    audio.levelUp();
    const at = store.bar.indexOf(b.skill!);
    this.hooks.toast(`You learned ${SKILLS[b.skill!].name}.${at < 0 ? ' Put it on the bar in the Hero window.' : isTouch ? ' It is on the bar.' : ` It is on key ${at + 1}.`}`, 'rare');
  }
  private async unseal(i: ItemRow) {
    const had = new Map(store.character!.items.map((x) => [x.id, x.quantity])), r = await this.act('open', { itemId: i.id });
    if (!r?.found) return;
    const { b, up, op, q } = r.found, got = b ? r.character.items.find((x) => x.base_id === b && had.get(x.id) !== x.quantity) : null;
    audio.chest();
    this.hooks.toast(b ? `Inside: ${pieceName(b, up, op)}${q > 1 ? ` x${q}` : ''}` : `Inside: ${num(q)} gold`, 'rare');
    if (!got || this.current !== 'bag') return;
    this.picked = got.id;
    this.render();
    this.root.querySelector(`[data-k="i-${got.id}"]`)?.classList.add('found');
  }
  private async eat(i: ItemRow) {
    const r = await this.act('eat', { itemId: i.id });
    if (!r?.ate) return;
    audio.levelUp();
    this.hooks.toast(`+${r.ate.n} ${r.ate.word}, for good`, 'rare');
  }
  private find(c: CharacterView, id: string | null) { return c.items.find((i) => i.id === id); }

  // ================================================================ bag

  private bag(c: CharacterView) {
    const lesson = (i: ItemRow) => ITEMS[i.base_id].kind === 'lesson', wearable = (i: ItemRow) => ITEMS[i.base_id].kind === 'gear';
    const sealed = (i: ItemRow) => ITEMS[i.base_id].kind === 'casket', pass = (i: ItemRow) => ITEMS[i.base_id].kind === 'ticket', edible = (i: ItemRow) => ITEMS[i.base_id].kind === 'fruit';
    const quick = (i: ItemRow) => { if (pass(i)) this.open('events'); else if (sealed(i)) void this.unseal(i); else if (edible(i)) void this.eat(i); else if (lesson(i)) void this.learn(i); else if (wearable(i)) void this.move(i, i.location === 'equip' ? 'bag' : 'equip'); };
    return [
      h('div', { class: 'doll' }, EQUIP_SLOTS.map((s, n) => {
        const ghost = s === 'weapon' || s === 'offhand' ? `${s}_${CLASSES[c.class].arms[0]}_1` : s === 'wings' ? 'wings_dusk' : s === 'ring' ? 'ring_rime' : s === 'pendant' ? 'pendant_tide' : s === 'companion' ? 'mate_duskmare' : `${s}_1`;
        const cell = this.cell(c.items.find((i) => i.location === 'equip' && i.slot === n), 'equip', n, { quick, ghost, label: s === 'offhand' ? OFFHAND_NAME[c.class] : SLOT_NAME[s] });
        cell.classList.add('at', PLACES[n]);
        return cell;
      }), this.charmSlot('pet', 'Familiar', c.pet_active ? 'imp_pet' : null, 'Imp'), this.charmSlot('aura', 'Aura', c.aura_skin)),
      this.grid(c, 'bag', { quick }),
      this.parting && this.parting === this.picked && this.find(c, this.parting) ? this.farewell(this.find(c, this.parting)!)
        : this.detail(this.find(c, this.picked), isTouch ? 'Tap a piece to see what it does, twice to wear it. Hold it to move it.' : 'Drag a piece to move it, or out of the window to drop it. Double-click to wear it.', (i) => [
          pass(i) ? this.button('Use', () => quick(i), { gold: true }) : sealed(i) ? this.button('Open', () => quick(i), { gold: true }) : edible(i) ? this.button('Eat', () => quick(i), { gold: true }) : lesson(i) ? this.button('Learn', () => quick(i), { gold: true, off: !!this.unlearnable(ITEMS[i.base_id]) }) : wearable(i) && (i.location === 'equip' ? this.button('Take off', () => quick(i)) : this.button('Wear', () => quick(i), { gold: true })),
          this.button('Drop', () => this.part(i), { k: 'drop' })]),
      h('div', { class: 'carry' }, h('span', null, img('gold'), num(store.me?.gold ?? c.gold), h('small', null, 'gold')), c.forge_charms > 0 && h('span', null, img('forge_charm'), c.forge_charms, h('small', null, c.forge_charms === 1 ? 'charm' : 'charms')), this.tidyButton('bag')),
    ];
  }

  private farewell(i: ItemRow) {
    const what = i.quantity > 1 ? `${i.quantity} ${ITEMS[i.base_id].name}s` : itemName(i);
    return h('div', { class: 'detail part' }, h('div', { class: 'info' }, h('h3', null, `Drop ${what}?`), h('p', null, 'It lies beside you for two minutes. After 12 seconds anyone can take it.')),
      h('div', { class: 'acts' }, this.button('Keep', () => { this.parting = null; this.render(); }, { k: 'keep' }), this.button('Drop', () => this.part(i, true), { gold: true, k: 'part' })));
  }

  // ================================================================ trade

  /** Closing the window, or opening another one, calls the trade off. */
  private leaveTrade(to: WinId | null) {
    if (this.current === 'trade' && to !== 'trade' && store.deal) this.hooks.send({ t: 'deal', do: 'close' });
    if (this.current === 'wares' && to !== 'wares' && store.stall) { store.stall = null; this.hooks.send({ t: 'look', id: 0 }); }
  }
  /** A stall came into view, changed, or closed. */
  private stallChanged() {
    if (store.stall && this.current !== 'wares') return this.open('wares');
    if (!store.stall && this.current === 'wares') return this.close();
    if (this.current === 'stall' || this.current === 'wares') this.render();
  }
  private dealChanged() {
    const d = store.deal, was = this.lastDeal;
    this.lastDeal = d;
    if (!d) {
      this.fresh.clear();
      this.freshUntil = 0;
      clearTimeout(this.goldTimer);
      if (this.current === 'trade') this.close();
      return;
    }
    if (!was) { this.closeModal(); this.counted = ''; if (this.current !== 'trade') this.open('trade'); return; }
    // A swap at the last moment must not slip under a finger that is already on its way to Accept.
    const before = new Map(was.theirs.items.map((i) => [i.id, i.q])), now = new Set(d.theirs.items.map((i) => i.id));
    const changed = d.theirs.items.filter((i) => before.get(i.id) !== i.q).map((i) => i.id);
    if (d.theirs.gold !== was.theirs.gold) changed.push('gold');
    if (changed.length || was.theirs.items.some((i) => !now.has(i.id))) {
      this.fresh = new Set(changed);
      this.freshUntil = performance.now() + 1800;
      audio.click();
      setTimeout(() => { if (this.current === 'trade' && performance.now() >= this.freshUntil) { this.fresh.clear(); this.render(); } }, 1850);
    }
    if (this.current === 'trade') this.render();
  }
  private offer(i: ItemRow, q?: number) {
    const own = this.find(store.character!, i.id);
    if (own) this.hooks.send({ t: 'deal', do: 'put', id: i.id, q: q ?? own.quantity });
  }
  private takeBack(i: ItemRow) { this.hooks.send({ t: 'deal', do: 'take', id: i.id }); }

  private goldField = (() => {
    const el = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 9, 'aria-label': 'Gold you offer', 'data-k': 'gold' });
    const send = () => { clearTimeout(this.goldTimer); const g = Number(el.value || 0); if (store.deal && g !== store.deal.mine.gold) this.hooks.send({ t: 'deal', do: 'gold', g }); };
    el.addEventListener('input', () => {
      const digits = el.value.replace(/\D/g, '');
      el.value = digits && String(Math.min(Number(digits), store.me?.gold ?? 0));
      clearTimeout(this.goldTimer);
      this.goldTimer = window.setTimeout(send, 450);
    });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.stopPropagation(); el.blur(); } });
    el.addEventListener('blur', () => { send(); if (!el.value) el.value = '0'; });
    el.addEventListener('focus', () => el.select());
    return el;
  })();

  /** The frame of the trade window. `laid` fills it, and fills it again whenever something changes. */
  private trade() {
    this.goldField.value = '0';
    const part = (cls: string) => h('div', { class: cls });
    return [h('div', { class: 'halves' },
      h('div', { class: 'pane deal' }, part('side them'), h('div', { class: 'side us' }, part('goods-out'), h('label', { class: 'pay' }, img('gold'), 'Gold', this.goldField)), h('p', { class: 'state', role: 'status' }), part('acts row')),
      h('div', { class: 'pane purse-side' }, h('header', null, h('h3', null, 'Your bag'), h('span', { class: 'carry' })), part('hold'))), part('about')];
  }
  private tray(side: DealSide, who: 'mine' | 'theirs') {
    const quick = who === 'mine' ? (i: ItemRow) => this.takeBack(i) : undefined;
    return h('div', { class: 'pack tray', 'data-loc': who === 'mine' ? 'tray' : null, style: `--rows:${TRADE_ROWS}` }, side.items.map((d) => {
      const own = who === 'mine' ? store.character!.items.find((i) => i.id === d.id) : undefined;
      const row: ItemRow = { ...own, id: d.id, base_id: d.b, upgrade: d.up, opts: d.op, quantity: d.q, location: 'bag', slot: own?.slot ?? 0 } as ItemRow;
      const el = this.piece(row, 'piece', bagIcon(d.b), { quick, tray: who, hint: who === 'mine' ? () => 'Double-click to take back' : undefined }), [w, t] = sizeOf(d.b);
      if (who === 'theirs' && this.fresh.has(d.id)) el.classList.add('fresh');
      el.style.gridArea = `${rowOf(d.slot) + 1} / ${colOf(d.slot) + 1} / span ${t} / span ${w}`;
      return el;
    }));
  }
  private laid() {
    const d = store.deal, c = store.character, win = this.root.querySelector<HTMLElement>('.win.trade');
    if (!d || !c || !win) return;
    const at = (q: string) => win.querySelector<HTMLElement>(q)!, out = new Map(d.mine.items.map((i) => [i.id, i.q])), wait = performance.now() < this.freshUntil;
    win.classList.toggle('settling', d.busy);
    at('.them').classList.toggle('ok', d.theirs.ok);
    at('.them').replaceChildren(h('header', null, h('h3', null, `${d.n} offers`), h('span', { class: 'dim' }, `Level ${d.l} ${className(d.c, d.g)}`)), this.tray(d.theirs, 'theirs'),
      h('div', { class: `pay${this.fresh.has('gold') ? ' fresh' : ''}` }, img('gold'), 'Gold', h('output', null, num(d.theirs.gold))));
    at('.us').classList.toggle('ok', d.mine.ok);
    at('.goods-out').replaceChildren(h('header', null, h('h3', null, 'You offer')), this.tray(d.mine, 'mine'));
    if (document.activeElement !== this.goldField) this.goldField.value = String(d.mine.gold);
    this.goldField.disabled = d.busy;

    const nothing = !d.mine.items.length && !d.theirs.items.length && !d.mine.gold && !d.theirs.gold;
    const say = d.busy ? 'The goods are changing hands.' : d.mine.ok ? `Waiting for ${d.n} to accept.` : wait ? `${d.n} changed the offer. Check it before you accept.`
      : d.theirs.ok ? `${d.n} accepts this trade.` : nothing ? 'Offer pieces or gold. Nothing changes hands until you both accept.' : 'Accept when both sides are right.';
    if (at('.state').textContent !== say) at('.state').textContent = say;
    at('.acts').replaceChildren(
      ...(isTouch ? [h('button', { class: 'btn', onclick: () => this.hooks.speak() }, 'Chat')] : []),
      this.button('Cancel trade', () => this.close(), { off: d.busy }),
      d.mine.ok ? this.button('Not yet', () => this.hooks.send({ t: 'deal', do: 'wait' }), { off: d.busy || performance.now() < this.acceptedUntil, k: 'accept' })
        : this.button('Accept', () => { this.acceptedUntil = performance.now() + 700; setTimeout(() => this.current === 'trade' && this.render(), 750); this.hooks.send({ t: 'deal', do: 'accept', rev: d.rev }); }, { gold: true, off: d.busy || wait || nothing }));

    // Offered pieces stay in the bag until the end, dimmed. A stack shows what would be left.
    const quick = (i: ItemRow) => { if (out.get(i.id) === this.find(c, i.id)?.quantity) this.takeBack(i); else this.offer(i); };
    const shown: CharacterView = { ...c, items: c.items.map((i) => (out.has(i.id) ? { ...i, quantity: i.quantity - out.get(i.id)! } : i)) };
    at('.purse-side .carry').replaceChildren(img('gold'), num(Math.max(0, (store.me?.gold ?? c.gold) - d.mine.gold)));
    at('.hold').replaceChildren(this.grid(shown, 'bag', { quick, hint: (i) => (out.get(i.id) === this.find(c, i.id)?.quantity ? 'Double-click to take back' : 'Double-click to offer') }));
    for (const [id] of out) if (!shown.items.find((i) => i.id === id)?.quantity) at(`[data-k="i-${CSS.escape(id)}"]`)?.classList.add('offered');

    const mine = this.find(c, this.picked), theirs = d.theirs.items.find((i) => i.id === this.picked);
    if (mine && mine.quantity > 1 && (this.amount < 1 || this.amount > mine.quantity || this.counted !== mine.id)) { this.amount = out.get(mine.id) ?? mine.quantity; this.counted = mine.id; }
    const n = mine && mine.quantity > 1 ? this.amount : 1, step = (by: number) => { this.amount = Math.max(1, Math.min(mine!.quantity, this.amount + by)); this.render(); };
    at('.about').replaceChildren(mine && mine.location === 'bag' ? this.detail(mine, '', (i) => [
      i.quantity > 1 && h('div', { class: 'step' }, h('button', { class: 'btn', 'aria-label': 'One less', 'data-k': 'less', disabled: n <= 1, onclick: () => step(-1) }, '−'), h('output', null, `${n} of ${i.quantity}`), h('button', { class: 'btn', 'aria-label': 'One more', 'data-k': 'more', disabled: n >= i.quantity, onclick: () => step(1) }, '+')),
      (!out.has(i.id) || out.get(i.id) !== n) && this.button('Offer', () => this.offer(i, n), { gold: true, off: d.busy }),
      out.has(i.id) && this.button('Take back', () => this.takeBack(i), { off: d.busy })])
      : this.detail(theirs && { id: theirs.id, base_id: theirs.b, upgrade: theirs.up, opts: theirs.op, quantity: theirs.q, location: 'bag', slot: 0 } as ItemRow,
        isTouch ? 'Tap a piece to see what it does, twice to offer it.' : 'Drag a piece onto your tray, or double-click it, to offer it.'));
  }
  private counted = '';

  // ================================================================ party

  private party() {
    const p = store.party, me = store.character?.name, lead = p?.lead === me, here = this.hooks.players(), inside = new Set(p?.m.map((m) => m.n)), full = (p?.m.length ?? 0) >= PARTY_MAX;
    const others = here.filter((a) => !inside.has(a.name)).sort((a, b) => a.name.localeCompare(b.name)), gone = [...store.muted].filter((n) => !here.some((a) => a.name === n)).sort();
    const row = (name: string, sub: string, ...acts: (Node | false)[]) => h('li', null, h('div', null, h('b', null, name), h('small', null, sub)), acts);
    const mute = (n: string) => this.button(store.muted.has(n) ? 'Unmute' : 'Mute', () => this.hooks.mute(n), { k: `mute-${n}` });
    return [
      p ? h('ul', { class: 'folk' }, p.m.map((m) => row(m.n, `${m.n === p.lead ? 'Leader, level' : 'Level'} ${m.l} ${className(m.c, m.g)}, ${m.n === me ? 'you' : m.z === store.zone ? 'here' : m.z ? `in ${ZONES[m.z].name}` : 'away'}`,
        lead && m.n !== me && this.button('Remove', () => this.hooks.send({ t: 'party', do: 'remove', n: m.n }), { k: `out-${m.n}` })))) : h('p', null, 'You are not in a party. Invite a player below to start one.'),
      h('p', { class: 'dim' }, `Up to ${PARTY_MAX} heroes. Members within ${SHARE_RANGE} steps of a kill share its experience and gold, with ${Math.round(PARTY_BONUS * 100)}% more experience for each extra member. Gear and jewels go to each in turn.`),
      p && this.button('Leave party', () => this.hooks.send({ t: 'party', do: 'leave' }), { cls: 'wide' }),
      h('h3', null, `Players in ${ZONES[store.zone].name}`),
      others.length ? h('ul', { class: 'folk' }, others.map((a) => row(a.name, `Level ${a.level} ${className(a.hero!.c, a.hero!.a.g)}`,
        !full && (!p || lead) && this.button('Invite', () => this.hooks.send({ t: 'ask', k: 'party', id: a.id }), { gold: true, k: `ask-${a.name}` }),
        this.button('Trade', () => this.hooks.send({ t: 'ask', k: 'trade', id: a.id }), { k: `trade-${a.name}` }), mute(a.name))))
        : h('p', { class: 'dim' }, `${inside.size > 1 && here.length ? 'Nobody else is here right now.' : 'No other players are here right now.'} The adventurers you meet travel alone and cannot join.`),
      p && !lead && !full && others.length > 0 && h('p', { class: 'dim' }, `Only ${p.lead} can invite.`),
      gone.length > 0 && h('h3', null, 'Muted'),
      gone.length > 0 && h('ul', { class: 'folk' }, gone.map((n) => row(n, 'Not here', mute(n)))),
    ].filter(Boolean) as Node[];
  }

  // ================================================================ hero

  private hero(c: CharacterView) {
    const tabs = this.tabs([['stats', 'Stats'], ['skills', 'Skills']]);
    return [tabs, ...(this.tab === 'skills' ? this.skills(c) : this.stats(c))];
  }
  private skills(c: CharacterView): Node[] {
    const bar = store.bar, open = this.place;
    const set = async (id: string) => {
      const next = [...bar], at = next.indexOf(id);
      // Taking the skill from another place leaves behind whatever was in this one.
      if (at === open) next[open] = ''; else { if (at >= 0) next[at] = next[open]; next[open] = id; }
      if (!(await this.act('bar', { bar: next }))) return;
      audio.click();
      const free = next.indexOf('');
      if (at !== open && free >= 0) { this.place = free; this.render(); }
    };
    const row = (s: SkillDef) => {
      const can = store.can(s.id), at = bar.indexOf(s.id), weapon = s.from === 'weapon', rank = s.from === 'rank', b = ITEMS[Object.keys(ITEMS).find((k) => ITEMS[k].skill === s.id) ?? ''];
      const how = weapon ? (can ? 'From the weapon in your hand.' : `Some ${s.cls === 'knight' ? 'swords' : s.cls === 'warlock' ? 'staves' : 'bows'} carry it. You can use it while you hold one.`) : rank ? (can ? `Given to every ${className(c.class, true)}.` : `Comes with the second class, ${className(c.class, true)}. Ask Sister Averil in Haven Citadel.`) : can ? null : `${b.name}, level ${b.level}. ${isSold(b) ? 'Mirelle sells it, and monsters drop it.' : 'Monsters of about that level drop it.'}`;
      const now = s.id === 'vigor' || s.id === 'ward' || s.id === 'might' ? `, now +${buffPower(s.id, c)}%` : '';
      return h('li', { class: can ? '' : 'far' }, h('div', { class: 'pic', style: `--c:${s.color}` }, img(s.id)),
        h('div', { class: 'info' }, h('h3', null, s.name), h('p', null, s.text), h('p', { class: 'dim' }, `${cost(s)}${now}`), how && h('p', { class: 'how' }, how)),
        (can || at >= 0) && this.button(at === open ? 'Take off' : at >= 0 ? `Move to ${open + 1}` : `Put in ${open + 1}`, () => void set(s.id), { gold: at < 0, k: `sk-${s.id}` }));
    };
    return [
      h('p', { class: 'dim' }, 'Choose a place on the bar, then the skill that goes there.'),
      h('div', { class: 'bar', role: 'radiogroup', 'aria-label': 'Place on the bar' }, Array.from({ length: BAR }, (_, i) => h('button', {
        class: `cell${i === open ? ' on' : ''}${bar[i] && !store.can(bar[i]) ? ' no' : ''}`, role: 'radio', 'aria-checked': String(i === open), 'aria-label': `Place ${i + 1}, ${SKILLS[bar[i]]?.name ?? 'empty'}`, 'data-k': `place-${i}`,
        onclick: () => { this.place = i; this.render(); },
      }, bar[i] && img(bar[i]), h('b', null, i + 1)))),
      h('ul', { class: 'goods book' }, CLASS_SKILLS[c.class].map(row)),
      c.class === 'knight' && h('p', { class: 'dim' }, `From level ${COMBO.level}, three different attacks that hit one after another end in a burst of ${Math.round(COMBO.mult * 100)}% damage around the last enemy.`),
    ].filter(Boolean) as Node[];
  }
  private stats(c: CharacterView): Node[] {
    const lv = store.me?.lv ?? c.level, pts = store.me?.pts ?? c.stat_points;
    const spent = Object.values(this.alloc).reduce((a, b) => a + b, 0), left = Math.max(0, pts - spent);
    const gear = gearFrom(c.items.filter((i) => i.location === 'equip'));
    const now = derive(c.class, lv, c, gear);
    const next = derive(c.class, lv, { str: c.str + this.alloc.str, agi: c.agi + this.alloc.agi, vit: c.vit + this.alloc.vit, ene: c.ene + this.alloc.ene }, gear);
    const row = (label: string, a: number | string, b: number | string) => h('div', null, h('dt', null, label), h('dd', null, a, b !== a && h('ins', null, ` ${b}`)));
    const atk = (d: typeof now) => `${Math.round(d.atkMin * (1 + d.dmgPct / 100))} to ${Math.round(d.atkMax * (1 + d.dmgPct / 100))}`;
    const vip = (store.user?.vipUntil ?? 0) - store.serverNow();
    const step = (k: StatId, n: number) => { this.alloc[k] += Math.min(n, left); this.render(); };
    return [
      h('div', { class: 'who' }, h('strong', null, c.name), h('span', null, `${className(c.class, isGrown(c.class, c.trial))}, level ${lv}${c.resets ? `, ascended ${c.resets} ${c.resets === 1 ? 'time' : 'times'}` : ''}`),
        h('span', { class: 'dim' }, lv >= MAX_LEVEL ? 'Highest level reached' : `${num(store.me?.exp ?? c.exp)} of ${num(expToNext(lv))} experience`),
        store.me?.inf ? h('span', { style: `color:${STANDING_COLOR[standingOf(store.me.inf * 60)]}` }, `${STANDING[standingOf(store.me.inf * 60)]}, for ${store.me.inf} more ${store.me.inf === 1 ? 'minute' : 'minutes'} in the wilds`) : '',
        vip > 0 && h('span', { class: 'gold' }, `VIP Seal active for ${vip > 86_400_000 ? `${Math.ceil(vip / 86_400_000)} days` : `${Math.ceil(vip / 3_600_000)} hours`}`)),
      h('div', { class: 'stats' }, (['str', 'agi', 'vit', 'ene'] as StatId[]).map((k) => h('div', { class: `stat${mainStat(c.class, gear) === k ? ' main' : ''}` },
        h('div', null, h('b', null, STAT_NAME[k]), h('small', null, STAT_TEXT[k])), h('output', null, c[k] + this.alloc[k]),
        h('button', { class: 'btn', 'aria-label': `Add 1 ${STAT_NAME[k]}`, 'data-k': `${k}1`, disabled: !left, onclick: () => step(k, 1) }, '+1'),
        h('button', { class: 'btn', 'aria-label': `Add 10 ${STAT_NAME[k]}`, 'data-k': `${k}10`, disabled: !left, onclick: () => step(k, 10) }, '+10')))),
      h('div', { class: 'row' }, h('span', null, left ? `${left} ${left === 1 ? 'point' : 'points'} to spend` : spent ? 'All points placed' : 'No points to spend'),
        spent > 0 && this.button('Undo', () => { this.alloc = { str: 0, agi: 0, vit: 0, ene: 0 }; this.render(); }),
        spent > 0 && this.button('Spend points', async () => { const a = this.alloc; this.alloc = { str: 0, agi: 0, vit: 0, ene: 0 }; if (await this.act('stats', a)) audio.forgeWin(); }, { gold: true })),
      h('dl', { class: 'derived' }, row('Attack', atk(now), atk(next)), row('Defence', now.def, next.def), row('Health', now.maxHp, next.maxHp), row('Mana', now.maxMp, next.maxMp),
        row('Critical chance', `${(now.crit * 100).toFixed(1)}%`, `${(next.crit * 100).toFixed(1)}%`), row('Damage absorbed', `${now.absorbPct}%`, `${next.absorbPct}%`),
        // Gear can add these. They are listed once something does.
        GEAR_STATS.filter(([, k]) => now[k]).map(([label, k, unit]) => row(label, unit(now[k]), unit(now[k]))),
        c.fruit > 0 && row('Points from fruit', `${c.fruit} of ${fruitCap(lv)}`, `${c.fruit} of ${fruitCap(lv)}`)),
      this.ascension(c, lv),
    ];
  }
  private ascension(c: CharacterView, lv: number) {
    const ready = lv >= ASCEND_LEVEL, town = store.zone === 'haven', worth = ASCEND_BONUS_POINTS + ascendExtra(lv);
    const text = `From level ${ASCEND_LEVEL} on you can ascend: return to level 1, keep every item, and gain ${ASCEND_BONUS_POINTS} permanent stat points. Each level beyond ${ASCEND_LEVEL} adds ${ascendExtra(ASCEND_LEVEL + 1)} more.${ready ? ` At level ${lv} it is worth ${worth}.` : ''}`;
    return h('div', { class: `ascend${ready ? ' ready' : ''}` }, h('h3', null, 'Ascension'), h('p', null, text),
      ready && !town && h('p', { class: 'dim' }, 'Return to Haven Citadel to ascend.'),
      ready && town && (this.confirmAscend
        ? h('div', { class: 'row' }, h('span', null, `Your stats reset and you start with ${c.resets * ASCEND_BONUS_POINTS + c.boon + worth} points.`), this.button('Stay', () => { this.confirmAscend = false; this.render(); }),
          this.button('Ascend now', async () => { this.confirmAscend = false; if (await this.act('ascend', {})) { audio.levelUp(); this.hooks.toast('You have ascended.', 'rare'); } }, { gold: true }))
        : this.button('Ascend', () => { this.confirmAscend = true; this.render(); }, { gold: true, k: 'ascend' })));
  }

  // ================================================================ the trials

  private oath(c: CharacterView): Node[] {
    const lv = store.me?.lv ?? c.level, gold = store.me?.gold ?? c.gold, t = trialOf(c.class, c.trial), says = (...text: string[]) => h('blockquote', null, text.map((x) => h('p', null, x)));
    if (!canSwear(c.class)) return [says('A Riftblade swears to nobody. You came through the rift already whole, and I have nothing to teach you.'), h('p', { class: 'dim' }, `You gain ${CLASSES[c.class].points} stat points for every level, more than any sworn hero.`)];
    const steps = h('ol', { class: 'trials' }, TRIALS.map((x, i) => h('li', { class: i < c.trial ? 'done' : i === c.trial ? 'now' : '' }, h('b', null, x.title), h('small', null, `Level ${x.level}. ${x.gives}`))));
    if (!t) return [says(`You have sworn all there is to swear, ${c.name}. Go and be ${className(c.class, true)}.`), h('p', { class: 'dim' }, `You gain ${pointsPerLevel(c.class, c.trial)} stat points for every level.`), steps];
    const need = proofs(c.class, c.trial), have = need.map((id) => c.items.some((i) => i.location === 'bag' && i.base_id === id)), ok = lv >= t.level && gold >= t.gold && have.every(Boolean);
    const skill = isGrown(c.class, c.trial + 1) && !isGrown(c.class, c.trial) ? rankSkill(c.class) : undefined;
    return [
      says(lv < t.level ? `You are not ready, ${c.name}. Come back at level ${t.level}.` : ok ? 'You have it. Give it here, and stand still.' : t.ask),
      h('ul', { class: 'cost' }, need.map((id, i) => h('li', { class: have[i] ? '' : 'bad' }, img(id), h('span', null, ITEMS[id].name), h('small', null, have[i] ? 'In your bag' : lv < t.level ? `From level ${t.level}` : BEARERS[id].text))),
        h('li', { class: gold < t.gold ? 'bad' : '' }, img('gold'), h('span', null, `${num(t.gold)} gold`), h('small', null, `You have ${num(gold)}`))),
      skill && h('div', { class: 'promise' }, img(skill.id), h('div', null, h('h3', null, className(c.class, true)), h('p', null, `${skill.name}: ${skill.text}`))),
      this.button('Finish the trial', async () => {
        const r = await this.act('swear', {});
        if (!r) return;
        audio.levelUp();
        this.hooks.toast(r.rose ? `You are ${/^[AEIOU]/.test(r.rose) ? 'an' : 'a'} ${r.rose} now.` : `${t.title} is behind you. ${t.points} stat points are yours.`, 'rare');
      }, { gold: true, off: !ok, cls: 'wide', k: 'swear' }),
      steps,
    ].filter(Boolean) as Node[];
  }

  // ================================================================ forge

  private jewels(c: CharacterView, id: JewelId) { return c.items.filter((i) => i.location === 'bag' && i.base_id === id).reduce((m, i) => Math.max(m, i.quantity), 0); }
  private cost(c: CharacterView, jewels: Partial<Record<JewelId, number>>, gold: number, parts: string[] = []) {
    const have = store.me?.gold ?? c.gold;
    let ok = have >= gold;
    const rows = (Object.entries(jewels) as [JewelId, number][]).map(([id, n]) => {
      const mine = this.jewels(c, id);
      if (mine < n) ok = false;
      return h('li', { class: mine < n ? 'bad' : '' }, img(id), h('span', null, `${n} ${ITEMS[id].name}${n > 1 ? 's' : ''}`), h('small', null, `You have ${mine}`));
    });
    for (const id of parts) {
      const mine = c.items.filter((i) => i.location === 'bag' && i.base_id === id).length;
      if (!mine) ok = false;
      rows.push(h('li', { class: mine ? '' : 'bad' }, img(id), h('span', null, `1 ${ITEMS[id].name}`), h('small', null, `You have ${mine}`)));
    }
    rows.push(h('li', { class: have < gold ? 'bad' : '' }, img('gold'), h('span', null, `${num(gold)} gold`), h('small', null, `You have ${num(have)}`)));
    return { ok, el: h('ul', { class: 'cost' }, rows) };
  }
  private forge(c: CharacterView) {
    const tabs = this.tabs([['temper', 'Upgrade'], ['enrich', 'Add bonus']]);
    const enrich = this.tab === 'enrich';
    const gear = c.items.filter((i) => i.location !== 'vault' && (enrich ? takesOpts : canTemper)(i.base_id)).sort((a, b) => (a.location === 'equip' ? 0 : 1) - (b.location === 'equip' ? 0 : 1));
    const item = gear.find((i) => i.id === this.anvil);
    const list = h('div', { class: 'grid' }, gear.map((i) => this.cell(i, i.location, i.slot, { pick: (x) => { if (this.hammering) return; this.anvil = x.id; this.picked = x.id; this.forged = null; this.charm = false; this.render(); } })));
    const verdict = this.forged && !this.hammering && h('p', { class: `verdict ${this.forged.outcome === 'success' || this.forged.outcome === 'enriched' ? 'good' : this.forged.outcome === 'protected' ? 'gold' : 'bad'}`, role: 'status' }, {
      success: `Success. Now +${this.forged.upgrade}.`,
      protected: 'The upgrade failed. Your charm shattered and the item is unharmed.',
      downgrade: `The upgrade failed. The item fell to +${this.forged.upgrade}.`,
      break: 'The upgrade failed and the item was destroyed.',
      enriched: `Success. The bonus is now level ${this.forged.upgrade}.`,
      spoiled: 'It did not take. The piece has no bonus now.',
    }[this.forged.outcome]);
    if (!item) return [tabs, verdict || h('p', { class: 'dim' }, 'Choose a piece of gear to lay on the anvil.'), list];
    const target = item.upgrade + 1, u = UPGRADES[target], o = readOpts(item.opts);
    const anvil = h('div', { class: `anvil${this.hammering ? ' hot' : ''}` }, h('div', { class: `pic big${glowClass(item.upgrade)}${rareClass(item)}`, style: `--c:${ITEMS[item.base_id].color}` }, img(item.base_id)),
      h('div', { class: 'info' }, h('h3', { style: `color:${nameColor(item)}` }, itemName(item)), this.lines(item)));
    if (enrich) {
      const next = optLines(item.base_id, writeOpts({ luck: false, skill: false, add: o.add + 1, ex: 0 }))[0]?.text;
      if (o.add >= ADD_MAX) return [tabs, anvil, verdict || '', h('p', null, 'This bonus is as high as it goes.'), list] as Node[];
      const cost = this.cost(c, ENRICH.jewels, ENRICH.gold);
      return [tabs, anvil, h('div', { class: 'odds' }, h('span', null, next), h('strong', { class: 'gold' }, `${pct(ENRICH.chance)} chance`)),
        h('p', { class: 'dim' }, o.add ? 'On failure the piece loses its bonus. Nothing else about it changes.' : 'On failure only the jewel and the gold are lost.'), cost.el, verdict,
        this.button(this.hammering ? 'Hammering' : 'Add bonus', () => void this.temper(item, 'enrich'), { gold: true, off: !cost.ok || this.hammering, k: 'temper', cls: 'wide' }), list].filter(Boolean) as Node[];
    }
    if (!u) return [tabs, anvil, verdict || '', h('p', null, `+${MAX_UPGRADE} is as far as steel can go.`), list] as Node[];
    const odds = u.chance + (u.chance < 1 && o.luck ? LUCK_FORGE : 0), cost = this.cost(c, u.jewels, u.gold), risky = target >= CHARM_FROM;
    const loss = !u.drop ? '' : `On failure the item drops to +${Math.max(0, item.upgrade - u.drop)}${u.breakChance ? `, or is destroyed ${pct(u.breakChance)} of the time` : ''}.`;
    const charm = risky && h('label', { class: 'charm' }, (() => {
      const box = h('input', { type: 'checkbox', 'data-k': 'charm', checked: this.charm && c.forge_charms > 0, disabled: !c.forge_charms || this.hammering, onchange: () => { this.charm = box.checked; this.render(); } });
      return box;
    })(), img('forge_charm'), h('span', null, h('b', null, 'Use a Forge Protection Charm'), h('small', null, c.forge_charms ? `You have ${c.forge_charms}. It is used up only if the upgrade fails.` : 'You have none.')),
      !c.forge_charms && this.button('Get one', () => this.open('astral', 'goods'), { k: 'getcharm' }));
    return [tabs, anvil,
      h('div', { class: 'odds' }, h('span', null, `Upgrade to +${target}`), h('strong', { class: u.chance === 1 ? 'good' : odds < 0.5 ? 'bad' : 'gold' }, `${pct(odds)} chance`)),
      risky && h('p', { class: this.charm ? 'dim strike' : 'dim' }, loss), cost.el, charm, verdict,
      this.button(this.hammering ? 'Hammering' : `Upgrade to +${target}`, () => void this.temper(item), { gold: true, off: !cost.ok || this.hammering, k: 'temper', cls: 'wide' }), list].filter(Boolean) as Node[];
  }
  private strike(n: number) { for (let i = 0; i < n; i++) setTimeout(() => audio.hammer(), i * 330); }
  private async temper(item: ItemRow, action: 'upgrade' | 'enrich' = 'upgrade') {
    this.hammering = true;
    this.forged = null;
    this.strike(3);
    this.render();
    // The result is settled on the server at once; the hammering just builds up to it.
    const [r] = await Promise.all([
      this.act(action, action === 'enrich' ? { itemId: item.id } : { itemId: item.id, useCharm: this.charm && item.upgrade + 1 >= CHARM_FROM }, true),
      new Promise((f) => setTimeout(f, 1050)),
    ]);
    this.hammering = false;
    if (r) this.apply(r);
    if (r?.forge) {
      this.forged = r.forge;
      if (r.forge.outcome === 'success' || r.forge.outcome === 'enriched') audio.forgeWin(); else audio.forgeFail();
      if (r.forge.outcome === 'success' && r.forge.upgrade >= 7) this.hooks.toast(`${itemName({ ...item, upgrade: r.forge.upgrade })} glows`, 'rare');
    }
    store.emit('character');
  }

  // ================================================================ the Rift Crucible

  private work: WorkId = 'weapon';
  /** Ids of what lies in the ring: the piece that will change, and the gear that only burns. */
  private core: string | null = null;
  private fed: string[] = [];
  private burning = false;
  private made: CrucibleResult | null = null;
  private crucible(c: CharacterView) {
    const w = WORK[this.work], bag = c.items.filter((i) => i.location === 'bag'), of = (id: string | null) => bag.find((i) => i.id === id);
    const core = of(this.core), fed = this.fed.map(of).filter((i): i is ItemRow => !!i), made = this.made, out = makes(w, c.class);
    const chance = chanceOf(w, core, fed), problem = workProblem(w, core, fed), cost = this.cost(c, w.jewels, w.gold, w.parts);
    const change = (fn: () => void) => () => { if (this.burning) return; fn(); this.made = null; audio.click(); this.render(); };
    const works = h('div', { class: 'works', role: 'tablist' }, WORKS.map((x) => h('button', { role: 'tab', 'aria-selected': String(x === w), 'data-k': `work-${x.id}`, onclick: change(() => { this.work = x.id; this.core = null; this.fed = []; }) },
      img(x.id === 'weapon' ? `weapon_${CLASSES[c.class].arms[0]}_rift` : makes(x, c.class) ?? FRUITS[0]), h('span', null, x.short))));

    // The ring: what has to go in, what was put in, and a free place while there is room.
    const full = (i: ItemRow, cls: string, remove: () => void) => h('button', { class: `in ${cls}${glowClass(i.upgrade)}${rareClass(i)}`, style: `--c:${ITEMS[i.base_id].color}`, 'data-k': `in-${i.id}`, 'aria-label': `Take out ${itemName(i)}`, title: `Take out ${itemName(i)}`, onclick: change(remove) }, img(i.base_id), i.upgrade > 0 && h('b', null, `+${i.upgrade}`));
    const need = (id: string, n: number, mine: number) => h('div', { class: `in need${mine < n ? ' short' : ''}`, style: `--c:${ITEMS[id].color}`, title: `${n} ${ITEMS[id].name}` }, img(id), n > 1 && h('em', null, n));
    const ring = [
      w.core && (core ? full(core, 'core', () => { this.core = null; }) : h('div', { class: 'in core empty', title: `Place for ${w.core.ask}` }, img(w.core.from))),
      ...(Object.entries(w.jewels) as [JewelId, number][]).map(([id, n]) => need(id, n, this.jewels(c, id))), ...w.parts.map((id) => need(id, 1, bag.filter((i) => i.base_id === id).length)),
      ...Array.from({ length: Math.max(0, (w.feed?.need ?? 0) - fed.filter(w.feed?.must ?? canFeed).length) }, () => h('div', { class: 'in empty', title: `Place for more ${ITEMS[w.core!.from].name}` }, img(w.core!.from))),
      ...fed.map((i) => full(i, 'fed', () => { this.fed = this.fed.filter((x) => x !== i.id); })),
      w.feed && fed.length < MAX_FED && h('div', { class: 'in empty', title: 'Place for spare gear' }, '+'),
    ].filter(Boolean) as HTMLElement[];
    ring.forEach((el, n) => el.style.setProperty('--a', `${(n / ring.length) * 360 - 90}deg`));
    const won = made?.b ? ITEMS[made.b] : null;
    const pot = h('div', { class: `kettle${this.burning ? ' burn' : ''}${made ? (won ? ' won' : ' lost') : ''}${ring.length > 10 ? ' many' : ''}` }, h('i'), made ? [] : ring,
      h('div', { class: 'heart' }, won ? img(won.id) : made ? h('span', null, 'Ash') : this.burning ? '' : [h('strong', { class: chance >= 0.7 ? 'good' : chance >= 0.4 ? 'gold' : 'bad' }, pct(chance)), h('span', null, 'chance')]));
    const verdict = made ? h('p', { class: `verdict ${won ? 'good' : 'bad'}`, role: 'status' }, won ? `You made ${pieceName(won.id, made.up, made.op)}. It is in your bag.` : made.core ? `It failed. ${ITEMS[made.core].name} came out${w.id === 'steed' ? ' unharmed' : ' at +0'}. The rest is gone.` : 'It failed. Everything you put in is gone.')
      : h('p', { class: 'dim say' }, problem ?? (w.id === 'steed' ? 'If it fails, one Duskmare comes back to you and the rest is lost.' : w.core ? `If it fails, ${w.id === 'dusk' ? 'the weapon falls' : 'the wings fall'} to +0 and the rest is lost.` : 'If it fails, everything you put in is lost.'));
    const yields = h('div', { class: 'makes' }, (out ? [out] : w.id === 'fruit' ? FRUITS : RIFT_WEAPONS).map((id) => h('div', { class: 'pic', style: `--c:${ITEMS[id].color}`, title: ITEMS[id].name }, img(id))),
      h('div', { class: 'info' }, h('h3', null, out ? ITEMS[out].name : w.name), h('p', null, w.text), out && ITEMS[out].kind === 'gear' && h('p', { class: 'dim' }, `Damage +${ITEMS[out].dmgPct}%${ITEMS[out].absorbPct ? `, damage taken -${ITEMS[out].absorbPct}%` : ''}. Requires level ${ITEMS[out].level}.`)));
    const can = (i: ItemRow) => !!w.core?.takes(i) || (!!w.feed && canFeed(i)), rank = (i: ItemRow) => (w.core?.takes(i) ? 0 : w.feed?.must?.(i) ? 1 : 2);
    const gear = bag.filter(can).sort((a, b) => rank(a) - rank(b) || feedWorth(b) - feedWorth(a));
    const pick = (i: ItemRow) => {
      if (this.burning) return;
      const inside = this.core === i.id || this.fed.includes(i.id);
      if (!inside && !(w.core?.takes(i) && !core) && fed.length >= MAX_FED) return this.hooks.toast(`The crucible takes ${MAX_FED} pieces at a time.`, 'bad');
      change(() => {
        if (this.core === i.id) this.core = null;
        else if (inside) this.fed = this.fed.filter((x) => x !== i.id);
        else if (w.core?.takes(i) && !core) this.core = i.id;
        else this.fed = [...fed.map((x) => x.id), i.id];
      })();
    };
    const hint = (i: ItemRow) => (this.core === i.id || this.fed.includes(i.id) ? 'Click to take it out' : w.core?.takes(i) && !core ? 'Click to put it in' : `Click to put it in. It adds ${feedWorth(i) / w.full < 0.01 ? 'less than 1%' : pct(feedWorth(i) / w.full)} to the chance`);
    const list = (w.core || w.feed) && (gear.length ? h('div', { class: 'grid' }, gear.map((i) => { const el = this.cell(i, 'bag', i.slot, { pick, hint }); el.classList.toggle('on', this.core === i.id || this.fed.includes(i.id)); return el; })) : h('p', { class: 'dim' }, 'There is no gear in your bag to put in.'));
    return [works, yields, pot, verdict, cost.el, this.button(this.burning ? 'Burning' : 'Combine', () => void this.combine(core, fed), { gold: true, off: !cost.ok || !!problem || this.burning, k: 'combine', cls: 'wide' }), list && h('p', { class: 'dim' }, w.core ? 'Gear in your bag. The better the piece, the more it adds to the chance.' : 'Gear in your bag. The better the pieces, the higher the chance.'), list].filter(Boolean) as Node[];
  }
  private async combine(core: ItemRow | undefined, fed: ItemRow[]) {
    this.burning = true;
    this.made = null;
    audio.brew();
    this.hooks.blaze('work');
    this.render();
    // As at the forge, the result is settled at once and the fire builds up to it.
    const [r] = await Promise.all([this.act('combine', { work: this.work, ...(core ? { core: core.id } : {}), fed: fed.map((i) => i.id) }, true), new Promise((f) => setTimeout(f, 1500))]);
    this.burning = false;
    if (r?.made) {
      this.apply(r);
      this.made = r.made;
      this.fed = [];
      this.hooks.blaze(r.made.b ? 'good' : 'bad');
      if (r.made.b) { this.core = null; audio.chest(); audio.forgeWin(); this.hooks.toast(`You made ${pieceName(r.made.b, r.made.up, r.made.op)}`, 'rare'); } else audio.forgeFail();
    }
    store.emit('character');
  }

  // ================================================================ gold shop and vault

  private shop(c: CharacterView) {
    const gold = store.me?.gold ?? c.gold;
    const purse = h('div', { class: 'carry' }, h('span', null, img('gold'), `${num(gold)} gold`));
    const tabs = this.tabs([['buy', 'Buy'], ['sell', 'Sell']]);
    if (this.tab === 'sell') {
      const price = (i: ItemRow) => sellPrice(i.base_id, i.upgrade, i.quantity, optWorth(i.opts));
      const sell = async (i: ItemRow) => { const r = await this.act('sell', { itemId: i.id }); if (r) { audio.coin(); this.hooks.toast(`Sold for ${num(r.gold!)} gold`); } };
      return [tabs, purse, this.grid(c, 'bag'), this.detail(this.find(c, this.picked), 'Choose something from your bag to sell.', (i) => (i.location === 'bag' ? [this.button(`Sell for ${num(price(i))}`, () => void sell(i), { gold: true, k: 'sell' })] : []))];
    }
    const known = (o: { item?: string }) => !!o.item && ITEMS[o.item].kind === 'lesson' && learned(c.skills, c.class).includes(ITEMS[o.item].skill!);
    return [tabs, purse, h('ul', { class: 'goods' }, goldShop(c.class).map((o) => h('li', null,
      h('div', { class: 'pic', style: `--c:${o.item ? ITEMS[o.item].color : '#8a8078'}` }, img(o.item ?? o.potions!)),
      h('div', { class: 'info' }, h('h3', null, o.potions ? `${o.name}, ${o.qty}` : o.name), o.item ? this.lines({ base_id: o.item, upgrade: 0 }) : h('p', null, `${o.text} You carry ${o.potions === 'hp' ? store.me?.hpp : store.me?.mpp}.`)),
      this.button(known(o) ? 'Known' : `${num(o.price)} gold`, async () => { if (await this.act('buy', { sku: o.sku })) { audio.coin(); this.hooks.toast(`${o.name} bought`); } }, { gold: true, off: gold < o.price || known(o), k: o.sku }))))];
  }
  private stable(c: CharacterView) {
    const gold = store.me?.gold ?? c.gold, rake = ITEMS.mate_cloudrake;
    const row = (id: string, text: (Node | null | false)[], act: Node | null) => h('li', null, h('div', { class: 'pic', style: `--c:${ITEMS[id].color}` }, img(id)), h('div', { class: 'info' }, h('h3', null, ITEMS[id].name), text), act);
    return [h('div', { class: 'carry' }, h('span', null, img('gold'), `${num(gold)} gold`)),
      h('p', { class: 'dim' }, 'One goes with you at a time. When it has taken more than it can bear it slips away for a minute, then comes back by itself.'),
      h('ul', { class: 'goods' }, STABLE.map((o) => row(o.item!, this.lines({ base_id: o.item!, upgrade: 0 }),
        this.button(`${num(o.price)} gold`, async () => { if (await this.act('buy', { sku: o.sku })) { audio.coin(); this.hooks.toast(`${o.name} bought. Wear it from your bag.`); } }, { gold: true, off: gold < o.price, k: o.sku }))),
      row(rake.id, [...this.lines({ base_id: rake.id, upgrade: 0 }), h('p', { class: 'dim' }, 'Not for sale. The Rift Crucible makes one from three Duskmare Reins.')], null))];
  }
  private vault(c: CharacterView) {
    const quick = (i: ItemRow) => void this.move(i, i.location === 'vault' ? 'bag' : 'vault');
    return [h('div', { class: 'halves' }, h('section', { class: 'pane' }, h('header', null, h('h3', null, 'Vault'), this.tidyButton('vault')), this.grid(c, 'vault', { quick })),
      h('section', { class: 'pane' }, h('header', null, h('h3', null, 'Bag'), this.tidyButton('bag')), this.grid(c, 'bag', { quick }))),
      this.detail(this.find(c, this.picked), isTouch ? 'Tap a piece twice to send it across, or hold it to move it.' : 'Drag pieces between vault and bag, or double-click to send them across.', (i) => (i.location === 'equip' ? [] : [this.button(i.location === 'vault' ? 'Take' : 'Store', () => quick(i), { gold: true, k: 'xfer' })]))];
  }

  // ================================================================ astral shop

  private astral(c: CharacterView) {
    const u = store.user!;
    const tabs = this.tabs([['goods', 'Items'], ['shards', 'Get shards']]);
    const purse = h('div', { class: 'carry' }, h('span', null, img('shard'), `${num(u.shards)} Astral Shards`), this.tab === 'goods' && this.button('Get shards', () => { this.tab = 'shards'; this.render(); }, { k: 'get' }));
    if (this.tab === 'shards') {
      return [tabs, purse,
        store.config.sandbox && h('p', { class: 'sandbox' }, 'Sandbox payments are on. Purchases are simulated and no card is charged.'),
        u.guest && h('p', { class: 'note' }, 'You are playing as a guest. If this browser loses its cookies, your shards go with them. ', this.button('Create account', () => this.open('account'), { k: 'acct' })),
        h('ul', { class: 'bundles' }, BUNDLES.map((b, n) => h('li', null, h('div', { class: 'heap' }, Array.from({ length: n + 1 }, () => img('shard'))), h('h3', null, b.name), h('p', null, `${num(b.shards)} shards`),
          this.button(usd(b.cents), () => void this.checkout(b.id), { gold: true, k: b.id }))))].filter(Boolean) as Node[];
    }
    return [tabs, purse, h('ul', { class: 'goods' }, ASTRAL_SHOP.map((s) => h('li', null, h('div', { class: 'pic', style: `--c:${s.color}` }, img(s.sku)),
      h('div', { class: 'info' }, h('h3', { class: 'tint', style: `--c:${s.color}` }, s.name), h('p', null, s.text), this.astralNote(c, s)), this.astralButton(c, s))))];
  }
  private astralNote(c: CharacterView, s: AstralItem) {
    if (s.kind === 'charm') return c.forge_charms > 0 && h('p', { class: 'dim' }, `You have ${c.forge_charms}.`);
    if (s.kind === 'bag') return h('p', { class: 'dim' }, `Your bag has ${c.bag_rows} of ${BAG_MAX_ROWS} rows.`);
    if (s.kind === 'vip' && store.user!.vipUntil > store.serverNow()) return h('p', { class: 'dim' }, 'Active. Buying again adds 7 days.');
    return null;
  }
  private astralButton(c: CharacterView, s: AstralItem) {
    if (s.unique && store.user!.owned.includes(s.sku)) {
      const worn = s.kind === 'pet' ? !!c.pet_active : s.kind === 'wings' ? c.wing_skin === s.sku : c.aura_skin === s.sku;
      const body = s.kind === 'pet' ? { petActive: !worn } : s.kind === 'wings' ? { wingSkin: worn ? null : s.sku } : { auraSkin: worn ? null : s.sku };
      return this.button(s.kind === 'pet' ? (worn ? 'Dismiss' : 'Summon') : worn ? 'Take off' : 'Wear', () => void this.act('cosmetics', body), { k: s.sku });
    }
    if (s.kind === 'bag' && c.bag_rows >= BAG_MAX_ROWS) return this.button('Full size', () => {}, { off: true, k: s.sku });
    return this.button(`${s.price} shards`, () => void this.purchase(s), { gold: true, k: s.sku });
  }
  private async purchase(s: AstralItem) {
    if (store.user!.shards < s.price) {
      this.hooks.toast(`You need ${num(s.price - store.user!.shards)} more Astral Shards.`, 'bad');
      this.tab = 'shards';
      return this.render();
    }
    // Reuse the id after a lost reply, so a retry can never charge twice.
    const requestId = this.requests.get(s.sku) ?? crypto.randomUUID();
    this.requests.set(s.sku, requestId);
    const before = store.user!.shards;
    const r = await this.act('purchase', { sku: s.sku, requestId });
    if (!r && store.user!.shards === before && !navigator.onLine) return;
    this.requests.delete(s.sku);
    if (r) { audio.ding(); this.hooks.toast(`${s.name} is yours`, 'rare'); }
  }

  private async checkout(bundleId: string) {
    if (this.busy) return;
    this.busy = true;
    this.render();
    try {
      const r = await api.checkout(bundleId);
      if (r.url) { location.href = r.url; return; }
      this.sandboxModal(bundleId, r.transactionId);
    } catch (e) { this.hooks.toast((e as Error).message, 'bad'); } finally { this.busy = false; this.render(); }
  }
  private sandboxModal(bundleId: string, txId: string) {
    const b = BUNDLES.find((x) => x.id === bundleId)!;
    const pay = h('button', { class: 'btn gold wide', onclick: async () => {
      pay.disabled = true;
      pay.textContent = 'Sending test webhook';
      try {
        await api.sandboxPay(txId);
        this.closeModal();
        await this.settle(txId);
      } catch (e) { this.hooks.toast((e as Error).message, 'bad'); pay.disabled = false; pay.textContent = 'Simulate successful payment'; }
    } }, 'Simulate successful payment');
    this.modal = h('div', { class: 'veil' }, h('section', { class: 'win modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Sandbox checkout' },
      h('header', null, h('h2', null, 'Sandbox checkout'), h('button', { class: 'x', 'aria-label': 'Close', onclick: () => this.closeModal() }, '✕')),
      h('div', { class: 'body' }, h('p', { class: 'sandbox' }, 'This is a test payment. No card is needed and no money moves.'),
        h('div', { class: 'row' }, h('span', null, `${b.name}, ${num(b.shards)} shards`), h('strong', null, usd(b.cents))), pay,
        h('p', { class: 'dim' }, 'The button sends a signed webhook to this server, the same path a real payment takes.'))));
    this.root.append(this.modal);
    pay.focus();
  }
  private closeModal() { this.modal?.remove(); this.modal = null; }

  /** Waits for the webhook to credit a checkout, then refreshes the balance. */
  async settle(txId: string) {
    for (let i = 0; i < 20; i++) {
      const s = await api.checkoutStatus(txId).catch(() => null);
      if (s?.status === 'completed') {
        const me = await api.me();
        if (me.user) store.setSession(me);
        audio.ding();
        return this.hooks.toast(`${num(s.shards)} Astral Shards added`, 'rare');
      }
      if (s?.status === 'failed') return this.hooks.toast('The payment did not go through. You were not charged.', 'bad');
      await new Promise((f) => setTimeout(f, 1500));
    }
    this.hooks.toast('Your payment is still being confirmed. The shards will appear once it clears.', 'bad');
  }

  // ================================================================ menu and account

  /** Every land a hero can be carried to, from the first to the last. */
  private travel(c: CharacterView): Node[] {
    const lv = store.me?.lv ?? c.level, gold = store.me?.gold ?? c.gold, raid = raidAt(store.serverNow(), store.config.raidPeriodMs, store.config.raidOpenMs);
    return [
      h('ul', { class: 'lands' }, TRAVEL.map((z) => {
        const from = entryLevel(z.id, c.class), fee = z.fee ?? 0, here = z.id === store.zone, shut = lv < from, levels = z.camps.map((k) => MOBS[k.mob].level);
        return h('li', { class: here ? 'here' : shut ? 'far' : '' }, landPicture(z.id, 62), h('div', null,
          h('h3', null, z.name),
          h('p', { class: 'dim' }, [isTown(z.id) && 'Forge, shop and vault', levels.length && `Levels ${Math.min(...levels)} to ${Math.max(...levels)}`, z.wings && 'Wings or a Cloudrake needed', z.pit && 'Heroes against heroes, for the gold the crowd throws'].filter(Boolean).join('. ')),
          raid?.lands.includes(z.id) && h('p', { class: 'raid' }, `${raid.kind === 'wyrm' ? 'Scaurn' : RAID_NAME.host} ${raid.open ? 'is here now' : 'comes here next'}`),
          here ? h('p', { class: 'good' }, 'You are here') : shut ? h('p', { class: 'bad' }, `Opens at level ${from}`)
            : this.button(fee ? `Go for ${num(fee)} gold` : 'Go for free', () => { this.hooks.send({ t: 'ride', to: z.id }); this.close(); }, { gold: gold >= fee, off: gold < fee, k: `ride-${z.id}` })));
      })),
      h('p', { class: 'dim' }, `You carry ${num(gold)} gold. Nobody can be carried off in the middle of a fight, and the gates between the lands are free.`),
    ];
  }

  // ================================================================ events

  /** Which halls stood open when the window was drawn. */
  private doors = '';
  private get openDoors() { const now = store.serverNow(); return EVENT_LIST.map((e) => eventWindow(now, store.config.hours[e.id]).open).join(); }
  private when(id: string) { const e = EVENT_LIST.find((x) => x.id === id)!, now = store.serverNow(), w = eventWindow(now, store.config.hours[e.id]); return w.open ? `Open, closes in ${clock(w.closesAt - now)}` : `Opens in ${clock(w.nextAt - now)}`; }
  /** The clocks run without drawing the window again, until a door opens or shuts. */
  private tickHalls() {
    if (this.current !== 'events' || !store.character) return;
    if (this.openDoors !== this.doors) return this.render();
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-hall]')) el.textContent = this.when(el.dataset.hall!);
  }
  private halls(c: CharacterView): Node[] {
    const me = this.wearer, now = store.serverNow(), held = (id: string) => c.items.filter((i) => i.location === 'bag' && i.base_id === id).reduce((n, i) => n + i.quantity, 0);
    this.doors = this.openDoors;
    return [
      h('ul', { class: 'halls' }, EVENT_LIST.map((e) => {
        const from = entryLevel(e.id, c.class), low = me.level < from, open = eventWindow(now, store.config.hours[e.id]).open, here = store.zone === e.id, away = isEvent(store.zone);
        const work = WORKS.find((w) => e.ticket && makes(w, c.class) === e.ticket), mine = e.ticket ? held(e.ticket) : 0;
        const no = here ? 'You are here' : away ? `Leave ${EVENTS[store.zone as 'keep'].name} first` : low ? `Opens at level ${from}` : !open ? 'Closed' : !mine ? `Needs a ${ITEMS[e.ticket ?? 'ticket_keep'].name}` : '';
        return h('li', { class: `${open && !low ? 'lit' : ''}` }, landPicture(e.id, 84),
          h('div', { class: 'info' }, h('h3', null, e.name), h('p', { class: open ? 'when good' : 'when', 'data-hall': e.id }, this.when(e.id)), h('p', null, e.text), h('p', { class: 'dim' }, e.pays)),
          e.ticket && work && h('div', { class: 'pass' },
            h('div', { class: `pic${mine ? '' : ' none'}`, style: `--c:${ITEMS[e.ticket].color}`, title: ITEMS[e.ticket].name }, img(e.ticket), mine > 0 && h('em', null, mine)),
            h('p', null, mine ? `You carry ${mine === 1 ? 'a' : mine} ${ITEMS[e.ticket].name}${mine > 1 ? 's' : ''}. ${mine > 1 ? 'One' : 'It'} is used up at the door.` : `The Rift Crucible makes a ${ITEMS[e.ticket].name} from these:`),
            !mine && h('ul', { class: 'bits' }, [...work.parts.map((id) => [id, held(id)] as const), ...(Object.keys(work.jewels) as JewelId[]).map((id) => [id, this.jewels(c, id)] as const)].map(([id, n]) => h('li', { class: n ? '' : 'bad', title: ITEMS[id].name }, img(id), h('span', null, ITEMS[id].name)))),
            this.button(no || 'Enter', () => { this.hooks.send({ t: 'enter', to: e.id }); this.close(); }, { gold: !no, off: !!no, k: `enter-${e.id}` })));
      })),
      h('p', { class: 'dim' }, `At level ${me.level} you share the Keep and the Muster with heroes of ${bracketName(me.level)}.`),
    ];
  }

  private menu() {
    const u = store.user!;
    const keys = isTouch
      ? [['Left thumb', 'Drag to walk'], ['Tap', 'Walk, attack, pick up, talk'], ['Swords', 'Auto-Hunt on or off'], ['Chest', 'Pick up nearby loot'], ['Tap a player', 'Trade, duel, invite or mute'], ['Tap a stall', 'See what they sell']]
      : [['Left click', 'Walk, attack, pick up, talk'], ['1 2 3', 'Skills'], ['Q W', 'Health and mana potions'], ['Space', 'Pick up nearby loot'], ['H', 'Auto-Hunt on or off'], ['V or I', 'Bag'], ['C', 'Hero'], ['B', 'Astral shop'], ['Enter', 'Chat'], ['P', 'Party'], ['G', 'Guild'], ['S', 'Your stall'], ['Click a player', 'Trade, duel, invite or mute'], ['Ctrl click', 'Attack another hero'], ['M', 'Map of the whole area'], ['T', 'Travel to another land'], ['Esc', 'Close a window, or open this menu']];
    return [
      h('div', { class: 'who' }, h('strong', null, u.guest ? 'Guest' : u.email), u.guest && h('span', { class: 'dim' }, 'Progress lives in this browser until you create an account.')),
      u.guest ? this.button('Create account', () => this.open('account'), { gold: true, cls: 'wide' }) : '',
      this.hooks.playing() ? this.button('Give up your place in the game', () => { this.hooks.send({ t: 'ball', do: 'leave' }); this.close(); }, { cls: 'wide', k: 'bench' }) : '',
      ...(isEvent(store.zone) ? [this.button('Leave for Haven Citadel', () => { this.hooks.send({ t: 'portal', to: 'haven' }); this.close(); }, { cls: 'wide', k: 'leave' })]
        : [this.button('Travel', () => this.open('travel'), { cls: 'wide' }), this.button('Events', () => this.open('events'), { cls: 'wide' }), ...(store.zone === 'haven' ? [this.button('Your stall', () => this.open('stall'), { cls: 'wide' })] : [])]),
      this.button(audio.muted ? 'Turn sound on' : 'Turn sound off', () => { audio.toggle(); this.render(); }, { cls: 'wide', k: 'sound' }),
      this.button(music.on ? 'Turn music off' : 'Turn music on', () => { music.toggle(); this.render(); }, { cls: 'wide', k: 'music', off: audio.muted }),
      this.button('Change character', () => this.hooks.characterSelect(), { cls: 'wide' }),
      u.guest ? '' : this.button('Sign out', () => this.hooks.signOut(), { cls: 'wide' }),
      h('dl', { class: 'keys' }, keys.map(([k, t]) => h('div', null, h('dt', null, k), h('dd', null, t)))),
    ].filter(Boolean) as Node[];
  }
  private account() {
    if (!store.user?.guest) return [h('p', null, `Signed in as ${store.user?.email}. Your characters and shards are safe.`)];
    return [h('p', null, 'Everything on this guest carries over: characters, items and shards.'), credentials('Create account', async (email, password) => {
      store.setSession(await api.upgrade(email, password));
      this.hooks.toast('Account created');
      this.current = null;
      this.root.replaceChildren();
    }, 'new-password')];
  }
}

const share = (n: number) => `${+(n * 100).toFixed(1)}%`, percent = (n: number) => `${+n.toFixed(1)}%`;
const GEAR_STATS: [label: string, k: keyof Derived, unit: (n: number) => string][] = [
  ['Set defence', 'setPct', (n) => `+${n}%`], ['Attack speed', 'spd', (n) => `+${n}%`], ['Exalted hit', 'exalted', share], ['Block', 'block', share], ['Dodge', 'dodge', share], ['Damage returned', 'thorns', share],
  ['Health per kill', 'killHp', percent], ['Mana per kill', 'killMp', percent], ['Recovery', 'recover', (n) => `${n}% / 5 s`], ['Gold found', 'goldPct', (n) => `+${n}%`],
];

const JEWEL_USE: Record<JewelId, string> = {
  jewel_ember: 'A forge master uses it to upgrade gear to +6.',
  jewel_umbral: 'Needed for upgrades from +7, and for wings.',
  jewel_rift: 'Needed for +10 and +11, and for everything the Rift Crucible makes.',
  jewel_vital: 'A forge master uses it to add a bonus to a piece of gear, or to raise the one it has.',
  jewel_verdant: 'The Rift Crucible turns it into fruit that raises a stat for good.',
};

export function credentials(label: string, submit: (email: string, password: string) => Promise<void>, autocomplete: string) {
  const email = h('input', { type: 'email', autocomplete: 'email', required: true, maxlength: 254, name: 'email' });
  const pass = h('input', { type: 'password', autocomplete, required: true, minlength: autocomplete === 'new-password' ? 8 : 1, maxlength: 128, name: 'password' });
  const err = h('p', { class: 'bad', role: 'alert' });
  const go = h('button', { class: 'btn gold wide', type: 'submit' }, label);
  return h('form', { class: 'cred', onsubmit: async (e: Event) => {
    e.preventDefault();
    err.textContent = '';
    go.disabled = true;
    try { await submit(email.value, pass.value); } catch (x) { err.textContent = (x as Error).message; } finally { go.disabled = false; }
  } }, h('label', null, 'Email', email), h('label', null, 'Password', pass, autocomplete === 'new-password' && h('small', null, 'At least 8 characters')), err, go);
}
