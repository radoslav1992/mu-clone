import { CREST, DYES } from '../../shared/rivalry';
import { anyCrest, crestPicture } from '../gfx/crest';
import { h, press } from './dom';

const urls = new Map<string, string>();
/** A guild's crest as a picture for windows and cards. */
export function crestImg(crest: string, size: number, name = ''): HTMLImageElement {
  let url = urls.get(crest);
  if (!url) {
    if (urls.size > 200) urls.clear();
    urls.set(crest, (url = crestPicture(crest, CREST * 8).toDataURL()));
  }
  return h('img', { class: 'crest', src: url, alt: name && `Crest of ${name}`, width: size, height: size, draggable: 'false' });
}

const DYE_NAME = ['Bare cloth', 'Bone', 'Ash', 'Iron', 'Soot', 'Red', 'Oxblood', 'Orange', 'Gold', 'Moss', 'Pine', 'Verdigris', 'Blue', 'Navy', 'Violet', 'Rose'];

/** Eight by eight squares and sixteen dyes. Paints under a mouse or finger that is dragged, and with the keyboard one square at a time. */
export class Painter {
  crest: string;
  private dye = 8;
  private mirror = true;
  private cells: HTMLButtonElement[] = [];
  private pots: HTMLButtonElement[] = [];
  el: HTMLElement;
  constructor(from?: string) {
    this.crest = from ?? anyCrest();
    for (let i = 0; i < CREST * CREST; i++) this.cells.push(h('button', { type: 'button', tabindex: i ? '-1' : '0', 'data-i': i }));
    const cloth = h('div', { class: 'cloth', role: 'group', 'aria-label': 'Crest, eight by eight squares' }, this.cells);
    let laying = false;
    const at = (e: PointerEvent) => { const c = document.elementFromPoint(e.clientX, e.clientY); if (c instanceof HTMLElement && c.dataset.i && cloth.contains(c)) this.lay(+c.dataset.i); };
    cloth.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); laying = true; cloth.setPointerCapture(e.pointerId); at(e); });
    cloth.addEventListener('pointermove', (e) => { if (laying) at(e); });
    for (const t of ['pointerup', 'pointercancel']) cloth.addEventListener(t, () => { laying = false; });
    cloth.addEventListener('keydown', (e) => {
      const i = this.cells.indexOf(document.activeElement as HTMLButtonElement), x = i % CREST, y = Math.floor(i / CREST);
      const to = ({ ArrowLeft: [x - 1, y], ArrowRight: [x + 1, y], ArrowUp: [x, y - 1], ArrowDown: [x, y + 1] } as Record<string, [number, number]>)[e.key];
      if (i < 0 || (!to && e.key !== ' ' && e.key !== 'Enter')) return;
      e.preventDefault();
      if (!to) return this.lay(i);
      if (to[0] < 0 || to[1] < 0 || to[0] >= CREST || to[1] >= CREST) return;
      this.cells[i].tabIndex = -1;
      const next = this.cells[to[1] * CREST + to[0]];
      next.tabIndex = 0;
      next.focus();
    });
    this.pots = DYES.map((c, i) => press(h('button', { type: 'button', role: 'radio', 'aria-label': DYE_NAME[i], title: DYE_NAME[i], style: c ? `--c:${c}` : null, class: c ? '' : 'bare' }), () => this.dip(i)));
    const both = h('input', { type: 'checkbox', checked: true });
    both.addEventListener('change', () => { this.mirror = both.checked; });
    this.el = h('div', { class: 'paint' }, cloth, h('div', { class: 'dyes' }, h('div', { class: 'pots', role: 'radiogroup', 'aria-label': 'Dye' }, this.pots), h('label', null, both, 'Paint both halves'),
      press(h('button', { type: 'button', class: 'btn' }, 'Try another'), () => { this.crest = anyCrest(); this.show(); }), press(h('button', { type: 'button', class: 'btn' }, 'Clear'), () => { this.crest = '0'.repeat(CREST * CREST); this.show(); })));
    this.dip(this.dye);
    this.show();
  }
  private dip(i: number) {
    this.dye = i;
    this.pots.forEach((b, n) => b.setAttribute('aria-checked', String(n === i)));
  }
  private lay(i: number) {
    const s = [...this.crest], twin = Math.floor(i / CREST) * CREST + CREST - 1 - (i % CREST);
    s[i] = this.dye.toString(16);
    if (this.mirror) s[twin] = s[i];
    this.crest = s.join('');
    this.show();
  }
  private show() {
    this.cells.forEach((b, i) => { const n = parseInt(this.crest[i], 16); b.style.background = DYES[n]; b.setAttribute('aria-label', `Row ${Math.floor(i / CREST) + 1}, column ${(i % CREST) + 1}: ${DYE_NAME[n]}`); });
  }
}
