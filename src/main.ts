import './style.css';
import { ITEMS } from '../shared/data';
import { api } from './api';
import { audio } from './audio';
import { Game } from './game';
import { loadFigures } from './gfx/figures';
import { loadThings } from './gfx/things';
import { dressInterface } from './gfx/relics';
import { bindInput } from './input';
import { music } from './music';
import { isTouch, store } from './state';
import { h } from './ui/dom';
import { Hud } from './ui/hud';
import { bagIcon, icon, ironTexture, murkTexture } from './ui/icons';
import { Screens } from './ui/screens';
import { Social } from './ui/social';
import { Windows, type WinId } from './ui/windows';

document.documentElement.classList.toggle('touch', isTouch);
document.documentElement.style.setProperty('--iron-tile', `url(${ironTexture()})`);
document.documentElement.style.setProperty('--murk', `url(${murkTexture()})`);

const boot = document.querySelector<HTMLElement>('#boot');
const failed = (why: string) => { if (boot) { boot.classList.add('failed'); boot.lastElementChild!.textContent = why; } };
try { await Promise.all([loadFigures(), loadThings()]); } catch (e) {
  failed('The game could not be loaded. Check your connection, then reload the page.');
  throw e;
}
const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
let game: Game;
try { game = new Game(canvas, document.querySelector<HTMLCanvasElement>('#overlay')!); } catch (e) {
  // Search engines open the page without 3D graphics too, so this also says what the game is.
  failed('A free dark-fantasy action RPG that runs in your browser, on a phone or a computer. Pick a hero, hunt with others, trade what you find and forge better gear. It needs 3D graphics (WebGL), which this browser has switched off. Try another browser, or turn on hardware acceleration in its settings.');
  throw e;
}
dressInterface();
const stick = h('div', { id: 'stick', 'aria-hidden': 'true' }, h('i'));
const link = h('div', { id: 'link', role: 'status', hidden: true }, 'Connection lost. Reconnecting.');

const social: Social = new Social(game, {
  toast: (t, tone) => hud.toast(t, tone),
  openParty: () => windows.open('party'),
  openGuild: () => windows.open('guild'),
  covered: () => isTouch && windows.showing,
});
const hud: Hud = new Hud(game, social, (w) => windows.open(w), (place) => windows.openSkills(place));
const windows = new Windows({
  toast: (t, tone) => hud.toast(t, tone),
  send: (m) => game.net.send(m),
  me: () => game.meId,
  playing: () => game.playing >= 0,
  players: () => [...game.actors.values()].filter((a) => a.hero && !a.hero.bot && a !== game.self),
  mute: (n) => social.mute(n),
  speak: () => social.speak(),
  characterSelect: () => void toCharacters(),
  blaze: (how) => game.blaze(how),
  dock: (px) => { document.documentElement.style.setProperty('--dock', `${px}px`); game.dock = px; },
  signOut: async () => {
    await api.logout().catch(() => null);
    leaveGame();
    store.user = null;
    store.characters = [];
    screens.title();
  },
});
const note = h('div', { class: 'toasts lobby', 'aria-live': 'polite' });
const screens = new Screens(game, enter, (text, tone = 'good') => {
  const el = h('div', { class: `toast ${tone}` }, text);
  note.replaceChildren(el);
  setTimeout(() => el.remove(), 4500);
});
document.querySelector('#app')!.append(hud.root, stick, windows.root, social.over, hud.toasts, screens.root, note, link);

let refetch = 0;
game.hooks = {
  toast: (t, tone) => hud.toast(t, tone),
  banner: (t, s) => hud.showBanner(t, s),
  openNpc: (id) => { const w = (id === 'herald' ? 'events' : id) as WinId; if (windows.current !== w) windows.open(w); },
  prompt: (i) => hud.setPrompt(i),
  strayed: () => windows.leaveTown(),
  openStall: () => { if (windows.current !== 'stall') windows.open('stall'); },
  died: (until, duel) => { hud.died(until, duel); if (until) windows.close(); },
  inventoryChanged: () => { clearTimeout(refetch); refetch = window.setTimeout(() => void windows.refresh(), 120); },
  heard: (n, t, to) => social.heard(n, t, to),
  note: (t) => hud.toast(t),
  news: (t) => social.note(t),
  asked: (a) => social.ask(a),
  met: (a, x, y) => social.meet(a, x, y),
  openSkills: (place) => windows.openSkills(place),
  kicked: (why) => { leaveGame(); screens.message('Disconnected', why, 'Choose a hero', () => void toCharacters()); },
};
game.net.onStatus = (s) => {
  link.hidden = s !== 'retrying';
  if (s === 'lost') {
    leaveGame();
    screens.message('Connection lost', 'The server stopped answering. Your progress up to the last few seconds is saved.', 'Reconnect', () => location.reload());
  }
};
bindInput(canvas, game, stick, {
  bag: () => playing && windows.open('bag'),
  hero: () => playing && windows.open('hero'),
  skills: () => playing && windows.openSkills(),
  shop: () => playing && windows.open('astral'),
  map: () => playing && hud.map.toggle(),
  party: () => playing && windows.open('party'),
  guild: () => playing && windows.open('guild'),
  travel: () => playing && windows.open('travel'),
  stall: () => playing && windows.open('stall'),
  chat: () => playing && social.speak(),
  escape: () => {
    if (!playing) return;
    // The card of a clicked player closes first, then a window, then the map. With none of them, Escape opens the menu.
    if (social.dismiss()) return;
    if (hud.map.open && !windows.showing) hud.map.toggle(false); else windows.escape();
  },
});

let playing = false;
async function enter(id: string) {
  try {
    store.character = await api.character(id);
  } catch (e) { return screens.message('Could not enter', (e as Error).message, 'Try again', () => void enter(id)); }
  playing = true;
  screens.hide();
  hud.show(true);
  store.emit('character', 'user');
  game.play(id);
}
function leaveGame() {
  playing = false;
  windows.close();
  windows.close();
  hud.show(false);
  social.reset();
  hud.setPrompt(null);
  link.hidden = true;
  game.leave();
}
async function toCharacters() {
  if (playing) leaveGame();
  try {
    store.setSession(await api.me());
  } catch (e) { return screens.message('Server unreachable', (e as Error).message, 'Try again', () => void toCharacters()); }
  if (!store.user) screens.title(); else screens.characters();
}

const back = new URLSearchParams(location.search).get('checkout');
if (back) history.replaceState(null, '', location.pathname);
await toCharacters();
boot?.remove();
if (back === 'cancelled') hud.toast('Checkout cancelled. You were not charged.', 'bad');
else if (back && store.user) {
  // Back from the payment page: return to the game, then wait for the webhook to land.
  if (store.characters[0]) await enter(store.characters[0].id);
  void windows.settle(back);
}
// Paint the item pictures while the title is up, a few at a time, so opening the bag is instant.
const queue = Object.keys(ITEMS);
const paint = () => { const id = queue.pop(); if (id) { icon(id); bagIcon(id); setTimeout(paint, 60); } };
setTimeout(paint, 1500);
if (import.meta.env.DEV) Object.assign(window, { game, store, hud, windows, audio, music });
