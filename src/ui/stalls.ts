import { ITEMS, sellPrice, type ItemRow } from '../../shared/data';
import { PRICE_MAX, SIGN_MAX, SIGN_MIN, STALL_GOODS, STALL_LEVEL, isPrice, priceColor } from '../../shared/market';
import { optWorth, pieceName } from '../../shared/options';
import type { CharacterView, ClientMsg, Sale, StallGood } from '../../shared/protocol';
import { className } from '../../shared/trials';
import { audio } from '../audio';
import { isTouch, store } from '../state';
import { crestImg } from './crest';
import { h, num } from './dom';
import { icon } from './icons';

export interface DeskHooks {
  button(label: string, fn: () => void, o?: { gold?: boolean; off?: boolean; k?: string; cls?: string }): HTMLElement;
  render(): void;
  close(): void;
  toast(text: string, tone?: 'good' | 'bad' | 'rare'): void;
  send(m: ClientMsg): void;
  /** Runs one server action. Says whether it worked. */
  act(action: string, body: object): Promise<boolean>;
  /** The bag, where a press calls `pick`. */
  grid(c: CharacterView, pick: (i: ItemRow) => void, hint: (i: ItemRow) => string): HTMLElement;
  lines(i: Shown): (Node | null | false)[];
  color(i: Shown): string;
  kind(id: string): string;
}
type Shown = Pick<ItemRow, 'base_id' | 'upgrade'> & { opts?: string };

const shownAs = (g: Pick<StallGood, 'b' | 'up' | 'op'>): Shown => ({ base_id: g.b, upgrade: g.up, opts: g.op });
const nameOf = (g: { b: string; up: number; op: string; q: number }) => `${pieceName(g.b, g.up, g.op)}${g.q > 1 ? ` x${g.q}` : ''}`;
/** Long numbers are also said in words, because one digit too many is easy to miss. */
const inWords = (g: number) => (g >= 1e9 ? `${+(g / 1e9).toFixed(2)} billion` : g >= 1e6 ? `${+(g / 1e6).toFixed(2)} million` : g >= 1e4 ? `${+(g / 1e3).toFixed(1)} thousand` : '');
const pic = (id: string) => h('div', { class: 'pic', style: `--c:${ITEMS[id].color}` }, h('img', { src: icon(id), alt: '', draggable: 'false' }));

/** Both sides of a stall: the keeper's own counter, and what a visitor sees of it. */
export class StallDesk {
  /** Whose prices these are. They are remembered between visits. */
  private owner = '';
  private sign = '';
  private prices: Record<string, number> = {};
  private put: string[] = [];
  /** The piece a visitor is looking at. */
  private eye = 0;
  constructor(private at: DeskHooks) {}

  opened() { this.eye = 0; }
  /** Nothing is drawn over a price that is being typed. */
  typing(body: HTMLElement | null) { return !store.own && !!body && document.activeElement instanceof HTMLInputElement && body.contains(document.activeElement); }

  private load(c: CharacterView) {
    if (this.owner === c.id) return;
    this.owner = c.id;
    this.sign = '';
    this.prices = {};
    this.put = [];
    try {
      const v = JSON.parse(localStorage.getItem(`stall:${c.id}`) ?? '{}');
      if (typeof v.sign === 'string') this.sign = v.sign.slice(0, SIGN_MAX);
      if (Array.isArray(v.put)) this.put = v.put.filter((x: unknown) => typeof x === 'string');
      for (const [id, p] of Object.entries(v.prices ?? {})) if (isPrice(p)) this.prices[id] = p;
    } catch { /* A fresh stall, then. */ }
  }
  private save(c: CharacterView) {
    // Only what the hero still has is worth remembering.
    this.prices = Object.fromEntries(Object.entries(this.prices).filter(([id]) => c.items.some((i) => i.id === id)));
    try { localStorage.setItem(`stall:${c.id}`, JSON.stringify({ sign: this.sign, put: this.put, prices: this.prices })); } catch { /* Kept for this visit only. */ }
  }

  // ================================================================ the keeper's side

  view(c: CharacterView): Node[] {
    this.load(c);
    return store.own ? this.running() : this.setUp(c);
  }

  private setUp(c: CharacterView): Node[] {
    const bag = c.items.filter((i) => i.location === 'bag');
    this.put = this.put.filter((id) => bag.some((i) => i.id === id));
    if (c.level < STALL_LEVEL && (store.me?.lv ?? 0) < STALL_LEVEL && !c.resets) return [h('p', null, `From level ${STALL_LEVEL} on you can keep a stall in Haven Citadel and sell to other players.`)];
    const sign = h('input', { type: 'text', value: this.sign, maxlength: String(SIGN_MAX), placeholder: 'What do you sell?', autocomplete: 'off', enterkeyhint: 'done', 'data-k': 'sign', 'aria-label': 'Words on your sign', oninput: () => { this.sign = sign.value; }, onchange: () => this.save(c), onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') sign.blur(); } });
    const goods = this.put.map((id) => bag.find((i) => i.id === id)!);
    const grid = this.at.grid(c, (i) => this.toggle(c, i), (i) => (this.put.includes(i.id) ? 'Click to take it off your stall' : 'Click to put it on your stall'));
    for (const id of this.put) grid.querySelector(`[data-k="i-${CSS.escape(id)}"]`)?.classList.add('put');
    return [
      h('label', { class: 'sign' }, h('span', null, 'Sign'), sign),
      goods.length ? h('ul', { class: 'shelf' }, goods.map((i) => this.priced(c, i))) : h('p', { class: 'bare' }, `${isTouch ? 'Tap' : 'Click'} pieces in your bag to put them on the stall. They stay in your bag until somebody pays.`),
      h('div', { class: 'pane' }, grid),
      h('div', { class: 'foot' }, h('span', null, `${goods.length} of ${STALL_GOODS} places`), this.at.button('Open the stall', () => void this.open(c), { gold: true, off: !goods.length, k: 'open-stall' })),
    ];
  }
  private priced(c: CharacterView, i: ItemRow) {
    const worth = sellPrice(i.base_id, i.upgrade, i.quantity, optWorth(i.opts)), said = h('small'), field = h('input', {
      type: 'text', inputmode: 'numeric', autocomplete: 'off', enterkeyhint: 'done', placeholder: 'Price', maxlength: '13', 'data-k': `p-${i.id}`, 'aria-label': `Price of ${nameOf({ b: i.base_id, up: i.upgrade, op: i.opts, q: i.quantity })} in gold`,
      value: this.prices[i.id] ? num(this.prices[i.id]) : '',
      oninput: () => {
        // The caret keeps its place among the digits while the commas move.
        const after = field.value.slice(field.selectionStart ?? 0).replace(/\D/g, '').length, digits = field.value.replace(/\D/g, '').replace(/^0+/, ''), p = Math.min(PRICE_MAX, Number(digits || 0));
        if (p) this.prices[i.id] = p; else delete this.prices[i.id];
        field.value = p ? num(p) : '';
        let at = field.value.length;
        for (let left = after; left > 0 && at > 0; at--) if (/\d/.test(field.value[at - 1])) left--;
        field.setSelectionRange(at, at);
        tell();
      },
      onchange: () => this.save(c), onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') field.blur(); },
    });
    const tell = () => { const p = this.prices[i.id] ?? 0; field.style.color = p ? priceColor(p) : ''; field.classList.remove('wrong'); said.textContent = p && inWords(p) ? inWords(p) : `A shop gives ${num(worth)}`; said.classList.toggle('bad', p > 0 && p < worth); };
    tell();
    return h('li', null, pic(i.base_id), h('div', { class: 'info' }, h('h3', { style: `color:${this.at.color(i)}` }, nameOf({ b: i.base_id, up: i.upgrade, op: i.opts, q: i.quantity })), said), field,
      h('button', { class: 'off', 'aria-label': 'Take it off the stall', title: 'Take it off the stall', 'data-k': `off-${i.id}`, onclick: () => this.toggle(c, i) }, '✕'));
  }
  private toggle(c: CharacterView, i: ItemRow) {
    if (this.put.includes(i.id)) this.put = this.put.filter((id) => id !== i.id);
    else if (this.put.length >= STALL_GOODS) return this.at.toast(`A stall holds ${STALL_GOODS} pieces.`, 'bad');
    else this.put.push(i.id);
    audio.click();
    this.save(c);
    (document.activeElement as HTMLElement | null)?.blur();
    this.at.render();
    const row = document.querySelector<HTMLElement>(`.win.stall [data-k="p-${CSS.escape(i.id)}"]`);
    row?.scrollIntoView({ block: 'nearest' });
    // With a keyboard at hand, the price comes next. On a phone the keys would cover the bag.
    if (!isTouch) row?.focus({ preventScroll: true });
  }
  private async open(c: CharacterView) {
    const field = (k: string) => document.querySelector<HTMLInputElement>(`.win.stall [data-k="${CSS.escape(k)}"]`);
    const bare = this.put.find((id) => !isPrice(this.prices[id]));
    if ([...this.sign.trim()].length < SIGN_MIN) { field('sign')?.focus(); return this.at.toast(`Write at least ${SIGN_MIN} letters on your sign.`, 'bad'); }
    if (bare) { const f = field(`p-${bare}`); f?.classList.add('wrong'); f?.scrollIntoView({ block: 'nearest' }); f?.focus(); return this.at.toast('Every piece needs a price.', 'bad'); }
    this.save(c);
    (document.activeElement as HTMLElement | null)?.blur();
    if (await this.at.act('stall', { sign: this.sign, goods: this.put.map((id) => ({ id, p: this.prices[id] })) })) {
      audio.forgeWin();
      this.at.toast('Your stall is open');
      // A phone shows either the window or the world, and there is something new to see out there.
      if (isTouch) this.at.close();
    }
  }

  private running(): Node[] {
    const s = store.own!;
    return [
      h('p', { class: 'board' }, s.sign),
      h('ul', { class: 'shelf' }, s.goods.map((g) => h('li', { 'data-k': `g-${g.k}` }, pic(g.b), h('div', { class: 'info' }, h('h3', { style: `color:${this.at.color(shownAs(g))}` }, nameOf(g))), this.price(g.p)))),
      s.sold.length > 0 && h('section', { class: 'sold' }, h('h3', null, 'Sold'), h('ul', null, s.sold.map((g) => h('li', null, h('span', null, `${nameOf(g)} to ${g.n}`), this.price(g.p))))),
      h('div', { class: 'foot' }, h('span', { class: 'takings' }, h('img', { src: icon('gold'), alt: '' }), s.taken ? `${num(s.taken)} taken` : 'Nothing sold yet'),
        this.at.button('Close the stall', () => { this.put = s.goods.map((g) => g.id); if (store.character) this.save(store.character); this.at.send({ t: 'shut' }); audio.click(); }, { k: 'shut' })),
    ].filter(Boolean) as Node[];
  }
  private price(p: number) { return h('b', { class: 'price', style: `color:${priceColor(p)}` }, num(p)); }

  // ================================================================ the visitor's side

  wares(): Node[] {
    const s = store.stall;
    if (!s) return [h('p', null, 'The stall is closed.')];
    const gold = store.me?.gold ?? store.character?.gold ?? 0;
    if (!s.goods.some((g) => g.k === this.eye)) this.eye = 0;
    return [
      h('p', { class: 'board' }, s.sign),
      h('div', { class: 'keeper' }, s.gd && crestImg(s.gd[1], 18, s.gd[0]), h('span', null, `${s.n}, level ${s.l} ${className(s.c, s.g)}`), h('span', { class: 'purse' }, h('img', { src: icon('gold'), alt: '' }), num(gold))),
      h('ul', { class: 'shelf' }, s.goods.map((g) => {
        const on = g.k === this.eye, i = shownAs(g), short = gold < g.p;
        return h('li', { class: on ? 'on' : null }, h('button', { class: 'ware', 'aria-expanded': String(on), 'data-k': `w-${g.k}`, onclick: () => { this.eye = on ? 0 : g.k; audio.click(); this.at.render(); document.querySelector(`.win.wares [data-k="w-${g.k}"]`)?.parentElement?.scrollIntoView({ block: 'nearest' }); } },
          pic(g.b), h('div', { class: 'info' }, h('h3', { style: `color:${this.at.color(i)}` }, nameOf(g)), h('small', null, this.at.kind(g.b))), this.price(g.p)),
          on && h('div', { class: 'about' }, h('div', { class: 'info' }, this.at.lines(i)), h('div', { class: 'pay' },
            h('small', { class: short ? 'bad' : null }, short ? `You are ${num(g.p - gold)} gold short` : inWords(g.p)),
            this.at.button(`Buy for ${num(g.p)} gold`, () => void this.buy(s.n, g), { gold: true, off: short, k: `buy-${g.k}` }))));
      })),
    ];
  }
  private async buy(from: string, g: StallGood) {
    if (!(await this.at.act('haggle', { from, k: g.k, p: g.p }))) return;
    audio.coin();
    this.at.toast(`You bought ${nameOf(g)} for ${num(g.p)} gold`, 'rare');
  }
}

/** Tells the keeper what has just gone over the counter. */
export const soldText = (s: Sale) => `${s.n} bought ${nameOf(s)} for ${num(s.p)} gold`;
