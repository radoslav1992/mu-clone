import { audio } from './audio';
import type { Game } from './game';

export interface KeyActions { bag(): void; hero(): void; skills(): void; shop(): void; map(): void; party(): void; guild(): void; travel(): void; stall(): void; chat(): void; escape(): void }

/** Mouse, keyboard and touch. A left-side touch becomes a joystick once it moves; until then it is a tap. */
export function bindInput(canvas: HTMLCanvasElement, game: Game, stick: HTMLElement, keys: KeyActions) {
  const unlock = () => audio.unlock();
  addEventListener('pointerdown', unlock, { capture: true });
  addEventListener('keydown', unlock, { capture: true });

  const knob = stick.firstElementChild as HTMLElement;
  const R = 52;
  let joy: { id: number; x: number; y: number; live: boolean } | null = null;
  let hold: { id: number; x: number; y: number; at: number } | null = null;

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur?.();
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType !== 'mouse' && !joy && e.clientX < innerWidth * 0.5 && e.clientY > innerHeight * 0.35) {
      joy = { id: e.pointerId, x: e.clientX, y: e.clientY, live: false };
      return;
    }
    if (game.click(e.clientX, e.clientY, e.ctrlKey || e.metaKey)) hold = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now() + 220 };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (joy?.id === e.pointerId) {
      let dx = e.clientX - joy.x, dy = e.clientY - joy.y;
      const d = Math.hypot(dx, dy);
      if (!joy.live) {
        if (d < 10) return;
        joy.live = true;
        stick.style.left = `${joy.x}px`;
        stick.style.top = `${joy.y}px`;
        stick.classList.add('on');
      }
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      if (d > 12) game.joystick(dx / R, dy / R, true);
      return;
    }
    if (hold?.id === e.pointerId) { hold.x = e.clientX; hold.y = e.clientY; }
    else if (e.pointerType === 'mouse') canvas.style.cursor = game.hover(e.clientX, e.clientY) ? 'pointer' : 'default';
  });
  const end = (e: PointerEvent) => {
    if (joy?.id === e.pointerId) {
      if (joy.live) game.joystick(0, 0, false);
      else if (e.type === 'pointerup') game.click(e.clientX, e.clientY);
      stick.classList.remove('on');
      knob.style.transform = '';
      joy = null;
    }
    if (hold?.id === e.pointerId) hold = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  setInterval(() => { if (hold && performance.now() > hold.at) game.steer(hold.x, hold.y); }, 110);

  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') return keys.escape();
    const t = e.target as HTMLElement;
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || t.closest?.('input, textarea, select')) return;
    // Space and Enter keep their normal meaning while a button has focus.
    if ((e.code === 'Space' || e.key === 'Enter') && t.closest?.('button')) return;
    const act: Record<string, () => void> = {
      Digit1: () => game.cast(0), Digit2: () => game.cast(1), Digit3: () => game.cast(2), Digit4: () => game.cast(3), Digit5: () => game.cast(4),
      KeyQ: () => game.potion('hp'), KeyW: () => game.potion('mp'),
      Space: () => game.loot(), KeyH: () => game.toggleAuto(),
      KeyV: keys.bag, KeyI: keys.bag, KeyC: keys.hero, KeyK: keys.skills, KeyB: keys.shop, KeyM: keys.map, KeyP: keys.party, KeyG: keys.guild, KeyT: keys.travel, KeyS: keys.stall, Enter: keys.chat, NumpadEnter: keys.chat,
    };
    if (!act[e.code]) return;
    e.preventDefault();
    act[e.code]();
  });

  for (const type of ['gesturestart', 'gesturechange', 'contextmenu', 'dblclick']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
}
