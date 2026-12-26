import { className } from '../../shared/trials';
import type { AskView, PartyView } from '../../shared/protocol';
import { ASK_MS, CHAT_MAX, PARTY_MAX } from '../../shared/social';
import { ZONES } from '../../shared/world';
import { audio } from '../audio';
import type { Game } from '../game';
import type { Actor } from '../gfx/actor';
import { isTouch, store } from '../state';
import { h, press } from './dom';
import { icon } from './icons';

const KEEP = 80;
const FADE_MS = 9000;
const img = (id: string) => h('img', { src: icon(id), alt: '', draggable: 'false' });

export interface SocialHooks {
  toast(text: string, tone?: 'good' | 'bad' | 'rare'): void;
  openParty(): void;
  /** Whether a window hides the chat, as every window does on a phone. */
  covered(): boolean;
}

/** Everything on screen that has to do with other players, apart from the party and trade windows. */
export class Social {
  /** Sits above the health orb on a desktop, and in the column under the area's name on a phone. */
  chat = h('section', { class: 'chat', 'aria-label': 'Chat' });
  /** The other members of the party, with their health. */
  mates = h('div', { class: 'mates', role: 'group', 'aria-label': 'Party', hidden: true });
  /** Lies above the windows: requests, the card of a clicked player and, on a phone, the line to type in. */
  over = h('div', { class: 'over' });
  private asks = h('div', { class: 'asks', 'aria-live': 'polite' });
  private card = h('div', { class: 'card', role: 'dialog', hidden: true });
  /** The two buttons that open chat and the party window. */
  doors: HTMLElement;

  private lines = h('ol', { class: 'lines', 'aria-live': 'polite' });
  private field = h('input', { type: 'text', maxlength: CHAT_MAX, autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'send', 'aria-label': 'Message' });
  private to: 'all' | 'party' = 'all';
  private channel = h('button', { type: 'button', class: 'btn to' });
  private form = h('form', { class: 'talk', hidden: true }, this.channel, this.field, h('button', { type: 'submit', class: 'btn gold' }, 'Send'));
  private last: PartyView | null = null;
  private bars = new Map<string, HTMLElement>();
  private shown = 0;

  constructor(private game: Game, private hooks: SocialHooks) {
    const door = (id: string, label: string, key: string) => (isTouch
      ? h('button', { class: 'nav', 'aria-label': label }, img(id))
      : h('button', { class: 'nav door', title: `${label} (${key})` }, img(id), label, h('kbd', null, key)));
    // Phones only bring up the keyboard for a plain click.
    const talk = door('chat', 'Chat', 'Enter');
    talk.addEventListener('click', () => this.speak());
    this.doors = h('div', { class: 'doors' }, talk, press(door('party', 'Party', 'P'), () => hooks.openParty()));
    this.chat.append(this.lines);
    if (isTouch) this.over.append(this.form); else this.chat.append(this.form, this.doors);
    this.over.append(this.asks, this.card);

    this.channel.addEventListener('click', () => { this.aim(this.to === 'all' ? 'party' : 'all'); this.field.focus(); });
    this.form.addEventListener('submit', (e) => { e.preventDefault(); this.send(); });
    this.field.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') this.hush(true);
      // Tab changes who hears you, but only while there is a choice to make.
      else if (e.key === 'Tab' && !e.shiftKey && store.party) { e.preventDefault(); this.aim(this.to === 'all' ? 'party' : 'all'); }
    });
    // On a phone the keyboard's own button for closing it takes the field's focus and nothing else.
    this.field.addEventListener('blur', () => setTimeout(() => { if (this.typing && !this.form.contains(document.activeElement)) this.hush(); }, 150));
    document.querySelector('#world')!.addEventListener('pointerdown', () => { this.card.hidden = true; });
    this.aim('all');

    store.on('party', () => this.partyChanged());
    store.on('zone', () => { this.asks.replaceChildren(); this.card.hidden = true; this.frames(); });
    store.on('people', () => { if (!this.card.hidden && !game.actors.has(this.shown)) this.card.hidden = true; });
    setInterval(() => this.health(), 250);
  }

  // ================================================================ chat

  get typing() { return !this.form.hidden; }
  speak() {
    this.card.hidden = true;
    this.form.hidden = false;
    this.chat.classList.add('open');
    this.lines.scrollTop = 1e6;
    this.field.focus();
  }
  /** Puts the line away. What was typed waits for the next time, unless it was sent or given up. */
  hush(clear = false) {
    this.form.hidden = true;
    this.chat.classList.remove('open');
    if (clear) this.field.value = '';
    this.field.blur();
    this.lines.scrollTop = 1e6;
  }
  private aim(to: 'all' | 'party') {
    if (to === 'party' && !store.party) { this.hooks.toast('You are not in a party.', 'bad'); to = 'all'; }
    this.to = to;
    this.channel.textContent = to === 'all' ? 'Everyone' : 'Party';
    this.channel.setAttribute('aria-label', to === 'all' ? 'Everyone here will hear you. Switch to your party' : 'Only your party will hear you. Switch to everyone');
    this.channel.classList.toggle('party', to === 'party');
    this.field.placeholder = !isTouch && store.party ? `Tab switches to ${to === 'all' ? 'your party' : 'everyone'}` : '';
  }
  private send() {
    const text = this.field.value.trim();
    if (text) this.game.net.send({ t: 'say', to: this.to, text });
    this.hush(true);
  }

  heard(name: string, text: string, to: 'all' | 'party') {
    if (store.muted.has(name)) return;
    this.line(to, h('b', null, name), ` ${text}`);
    // Behind a window on a phone, only the words of friends and of the partner in a trade come through.
    if (this.hooks.covered() && name !== this.game.self?.name && (to === 'party' || store.deal?.n === name)) this.hooks.toast(`${name}: ${text}`);
  }
  reset() {
    this.hush(true);
    this.last = null;
    this.lines.replaceChildren();
    this.asks.replaceChildren();
    this.card.hidden = true;
    this.frames();
  }
  /** News from the game itself. */
  note(text: string) { this.line('news', text); }
  private line(kind: string, ...body: (Node | string)[]) {
    const low = this.lines.scrollHeight - this.lines.scrollTop - this.lines.clientHeight < 30, li = h('li', { class: kind }, body);
    this.lines.append(li);
    while (this.lines.childElementCount > KEEP) this.lines.firstElementChild!.remove();
    if (low || !this.typing) this.lines.scrollTop = 1e6;
    setTimeout(() => li.classList.add('old'), FADE_MS);
  }

  // ================================================================ requests

  ask(a: AskView) {
    if (store.muted.has(a.n)) return;
    const key = `${a.k}${a.id}`;
    this.asks.querySelector(`[data-ask="${key}"]`)?.remove();
    const answer = (yes: boolean) => { el.remove(); this.game.net.send({ t: 'answer', k: a.k, id: a.id, yes }); };
    const el = h('div', { class: 'ask', 'data-ask': key, style: `--ms:${ASK_MS}ms` }, h('p', null, h('b', null, a.n), a.k === 'party' ? ' invites you to a party.' : ' would like to trade.'),
      press(h('button', { class: 'btn gold' }, a.k === 'party' ? 'Join' : 'Trade'), () => answer(true)), press(h('button', { class: 'btn' }, 'Decline'), () => answer(false)), h('i'));
    this.asks.append(el);
    audio.ding();
    setTimeout(() => el.remove(), ASK_MS);
  }

  // ================================================================ another player

  /** A small card beside a player who was clicked. */
  meet(a: Actor, x: number, y: number) {
    const e = a.hero!, send = this.game.net, act = (label: string, fn: () => void, gold = false) => press(h('button', { class: `btn${gold ? ' gold' : ''}` }, label), () => { this.card.hidden = true; fn(); });
    const mine = store.party?.m.some((m) => m.n === a.name), full = (store.party?.m.length ?? 0) >= PARTY_MAX, leads = !store.party || store.party.lead === this.game.self?.name;
    this.shown = a.id;
    this.card.setAttribute('aria-label', a.name);
    this.card.replaceChildren(h('strong', null, a.name), h('span', { class: 'dim' }, `Level ${a.level} ${className(e.c, e.a.g)}`),
      ...(e.bot ? [h('p', null, 'An adventurer who travels alone. Only other players can join a party or trade.')] : [
        act('Trade', () => send.send({ t: 'ask', k: 'trade', id: a.id }), true),
        ...(!mine && !full && leads ? [act('Invite to party', () => send.send({ t: 'ask', k: 'party', id: a.id }))] : []),
        act(store.muted.has(a.name) ? 'Unmute' : 'Mute', () => this.mute(a.name)),
      ]));
    this.card.hidden = false;
    const r = this.card.getBoundingClientRect(), m = 8;
    this.card.style.left = `${Math.max(m, Math.min(innerWidth - this.game.dock - r.width - m, x + 14))}px`;
    this.card.style.top = `${Math.max(m, Math.min(innerHeight - r.height - m, y - r.height / 2))}px`;
  }
  /** Closes the card, and says whether there was one. */
  dismiss() {
    const open = !this.card.hidden;
    this.card.hidden = true;
    return open;
  }
  mute(name: string) {
    const on = !store.muted.has(name);
    store.mute(name, on);
    this.hooks.toast(on ? `You no longer hear ${name}, and their requests are ignored.` : `You can hear ${name} again.`);
  }

  // ================================================================ party frames

  private partyChanged() {
    const was = this.last, now = (this.last = store.party), me = this.game.self?.name;
    const names = (p: PartyView | null) => p?.m.map((m) => m.n) ?? [], list = (n: string[]) => (n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n.at(-1)}`);
    if (!was && now) this.note(`You are in a party with ${list(names(now).filter((n) => n !== me))}.`);
    else if (was && !now) this.note('You are no longer in a party.');
    else if (was && now) {
      for (const n of names(now)) if (!names(was).includes(n)) this.note(`${n} joined the party.`);
      for (const n of names(was)) if (!names(now).includes(n)) this.note(`${n} left the party.`);
      if (was.lead !== now.lead) this.note(now.lead === me ? 'You lead the party now.' : `${now.lead} leads the party now.`);
    }
    if (!now && this.to === 'party') this.to = 'all';
    this.aim(this.to);
    this.frames();
  }
  private frames() {
    const p = store.party, me = this.game.self?.name;
    this.mates.hidden = !p;
    this.bars.clear();
    this.mates.replaceChildren(...(p?.m ?? []).filter((m) => m.n !== me).map((m) => {
      const bar = h('i'), here = m.z === store.zone;
      this.bars.set(m.n, bar);
      return press(h('button', { class: `mate${m.z ? '' : ' away'}`, disabled: isTouch, title: isTouch ? null : `${className(m.c, m.g)}, level ${m.l}` },
        h('span', null, p!.lead === m.n && h('img', { src: icon('lead'), alt: 'Leader', draggable: 'false' }), h('b', null, m.n), h('small', null, m.l)),
        here ? h('div', { class: 'hp' }, bar) : h('small', { class: 'dim' }, m.z ? ZONES[m.z].name : 'Away')), () => this.hooks.openParty());
    }));
    this.health();
  }
  private health() {
    if (!this.bars.size) return;
    const at = new Map([...this.game.actors.values()].filter((a) => a.hero && !a.hero.bot).map((a) => [a.name, a]));
    for (const [n, bar] of this.bars) { const a = at.get(n); bar.style.transform = `scaleX(${(a?.hp ?? 0) / 100})`; }
  }
}
