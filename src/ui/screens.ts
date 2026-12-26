import { CLASSES, MAX_CHARACTERS, RIFTBLADE_LEVEL, type ClassId } from '../../shared/data';
import { CLASS_SKILLS } from '../../shared/skills';
import type { Appearance } from '../../shared/protocol';
import { className } from '../../shared/trials';
import { ZONES } from '../../shared/world';
import { api } from '../api';
import type { Game } from '../game';
import { store } from '../state';
import { h } from './dom';
import { icon } from './icons';
import { credentials } from './windows';

const look = (tier: number, up: number, wings: string | null, aura: string | null): Appearance =>
  ({ helmet: [tier, up], armor: [tier, up], weapon: [tier, up], gloves: [tier, up], pants: [tier, up], boots: [tier, up], offhand: [tier, up], wings, wingUp: up, aura, pet: false });
/** What each class can grow into, shown on the title and creation screens. */
const SHOWCASE: Record<ClassId, Appearance> = {
  knight: look(5, 9, 'wings_dusk', null),
  warlock: look(4, 9, 'wings_seraph', 'skin_aura_azure'),
  ranger: look(5, 7, 'wings_seraph', null),
  riftblade: { ...look(5, 9, 'wings_dusk', null), helmet: null, wc: 'knight', oc: 'warlock' },
};
const ORDER: ClassId[] = ['warlock', 'knight', 'ranger'];

/** Title, sign-in, and character screens. All of them sit beside heroes standing on the plaza. */
export class Screens {
  root = h('div', { id: 'screen' });
  private cls: ClassId = 'knight';
  constructor(private game: Game, private enter: (id: string) => void, private toast: (t: string, tone?: 'good' | 'bad' | 'rare') => void) {}

  hide() { this.root.replaceChildren(); }
  private put(cls: string, ...kids: (Node | string | false | null)[]) {
    this.root.replaceChildren(h('main', { class: `screen ${cls}` }, kids));
    this.root.querySelector<HTMLElement>('input, .btn.gold')?.focus({ preventScroll: true });
  }

  title() {
    this.game.showLobby(ORDER.map((c) => ({ cls: c, look: { ...SHOWCASE[c], g: 1 as const } })));
    const guest = h('button', { class: 'btn gold wide', onclick: async () => {
      guest.disabled = true;
      try { store.setSession(await api.guest()); this.create(); } catch (e) { this.toast((e as Error).message, 'bad'); guest.disabled = false; }
    } }, 'Play as guest');
    this.put('title', h('h1', null, 'Vaelmoor'), h('p', null, 'The gate to the Ashen Plains stands open tonight.'),
      h('div', { class: 'stack' }, guest,
        h('button', { class: 'btn wide', onclick: () => this.auth('register') }, 'Create account'),
        h('button', { class: 'btn wide', onclick: () => this.auth('login') }, 'Sign in')));
  }

  private auth(mode: 'login' | 'register') {
    const login = mode === 'login', label = login ? 'Sign in' : 'Create account';
    this.put('panel', h('h2', null, label), credentials(label, async (email, password) => {
      store.setSession(await (login ? api.login(email, password) : api.register(email, password)));
      this.characters();
    }, login ? 'current-password' : 'new-password'),
    h('button', { class: 'link', onclick: () => this.auth(login ? 'register' : 'login') }, login ? 'No account yet? Create one' : 'Already have an account? Sign in'),
    h('button', { class: 'link', onclick: () => this.title() }, 'Back'));
  }

  characters(selected = 0) {
    const list = store.characters;
    if (!list.length) return this.create();
    const c = list[Math.min(selected, list.length - 1)];
    this.game.showLobby([{ cls: c.class, look: c.look }]);
    this.put('panel', h('h2', null, 'Choose your hero'),
      h('ul', { class: 'heroes' }, list.map((x, i) => h('li', null, h('button', { class: x === c ? 'on' : '', 'aria-pressed': String(x === c), onclick: () => this.characters(i), ondblclick: () => this.enter(x.id) },
        h('strong', null, x.name), h('span', null, `Level ${x.level} ${className(x.class, x.look.g)}`), h('small', null, `${x.resets ? `Ascended ${x.resets}. ` : ''}Resting in ${ZONES[x.zone].name}`))))),
      h('button', { class: 'btn gold wide', onclick: () => this.enter(c.id) }, `Enter as ${c.name}`),
      list.length < MAX_CHARACTERS && h('button', { class: 'btn wide', onclick: () => this.create() }, 'New hero'),
      h('button', { class: 'link', onclick: async () => {
        if (store.user?.guest) return this.title();
        await api.logout().catch(() => null);
        store.user = null;
        store.characters = [];
        this.title();
      } }, store.user?.guest ? 'Back to title' : 'Sign out'));
  }

  create() {
    const c = CLASSES[this.cls], shut = this.cls === 'riftblade' && !store.characters.some((x) => x.level >= RIFTBLADE_LEVEL || x.resets);
    this.game.showLobby([{ cls: this.cls, look: SHOWCASE[this.cls] }]);
    const name = h('input', { name: 'hero', maxlength: 14, minlength: 3, required: true, autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', pattern: '[A-Za-z][A-Za-z0-9]{2,13}', value: this.root.querySelector<HTMLInputElement>('input[name=hero]')?.value ?? '' });
    const err = h('p', { class: 'bad', role: 'alert' });
    const go = h('button', { class: 'btn gold wide', type: 'submit', disabled: shut }, `Create ${c.name}`);
    this.put('panel make', h('h2', null, 'Create a hero'),
      h('div', { class: 'classes', role: 'radiogroup', 'aria-label': 'Class' }, (Object.keys(CLASSES) as ClassId[]).map((k) => h('button', { role: 'radio', 'aria-checked': String(k === this.cls), onclick: () => { this.cls = k; this.create(); } }, h('img', { src: icon(k === 'riftblade' ? 'rend' : `weapon_${k}_4`), alt: '' }), CLASSES[k].name))),
      h('p', null, c.blurb),
      h('ul', { class: 'skills' }, CLASS_SKILLS[this.cls].filter((s) => s.from === 'birth').map((s) => h('li', null, h('img', { src: icon(s.id), alt: '' }), h('div', null, h('b', null, s.name), h('small', null, s.text))))),
      shut ? h('p', { class: 'note' }, `Bring any hero to level ${RIFTBLADE_LEVEL}, and a Riftblade will answer you.`)
        : h('p', { class: 'dim' }, `Six more are learned from orbs and scrolls, and some weapons carry one of their own.${c.grown ? ` In time, ${/^[AEIOU]/.test(c.grown) ? 'an' : 'a'} ${c.grown}.` : ''}`),
      h('form', { class: 'cred', onsubmit: async (e: Event) => {
        e.preventDefault();
        err.textContent = '';
        go.disabled = true;
        try {
          const before = new Set(store.characters.map((x) => x.id));
          store.setSession(await api.createCharacter(name.value, this.cls));
          this.enter(store.characters.find((x) => !before.has(x.id))!.id);
        } catch (x) { err.textContent = (x as Error).message; go.disabled = false; }
      } }, h('label', null, 'Name', name, h('small', null, '3 to 14 letters and digits')), err, go),
      h('button', { class: 'link', onclick: () => (store.characters.length ? this.characters() : this.title()) }, 'Back'));
  }

  message(title: string, text: string, label: string, fn: () => void) {
    this.put('panel', h('h2', null, title), h('p', null, text), h('button', { class: 'btn gold wide', onclick: fn }, label));
  }
}
