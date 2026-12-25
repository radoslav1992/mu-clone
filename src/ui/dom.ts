type Child = Node | string | number | false | null | undefined | Child[];
type Props = Record<string, unknown>;

/** Minimal element builder. `on*` keys are listeners, everything else is an attribute. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props | null, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  add(el, kids);
  return el;
}
function add(el: Node, kids: Child[]) {
  for (const k of kids) {
    if (k === false || k === null || k === undefined) continue;
    if (Array.isArray(k)) add(el, k);
    else el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
let swallow = 0;
addEventListener('click', (e) => { if (performance.now() < swallow) { e.stopPropagation(); e.preventDefault(); } }, true);
/**
 * Runs `fn` when a button is pressed. Browsers send no click for a second finger, so a player who is
 * walking with the joystick could press a plain button and see nothing happen. Touches act on release
 * instead, and the click that may follow is dropped so it cannot land on whatever just opened.
 */
export function press<T extends HTMLElement>(b: T, fn: () => void): T {
  b.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') return;
    const r = b.getBoundingClientRect();
    if (e.clientX < r.left - 8 || e.clientX > r.right + 8 || e.clientY < r.top - 8 || e.clientY > r.bottom + 8) return;
    swallow = performance.now() + 400;
    fn();
  });
  b.addEventListener('click', fn);
  return b;
}
export const num = (n: number) => Math.floor(n).toLocaleString('en');
export const pct = (n: number) => `${Math.round(n * 100)}%`;
export const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
