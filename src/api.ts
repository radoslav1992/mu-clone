import type { StatId } from '../shared/data';
import type { CasketResult, CharacterView, ClientMsg, CrucibleResult, ForgeResult, ServerMsg, Session, UserView } from '../shared/protocol';

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new HttpError(0, 'Cannot reach the server. Check your connection and try again.');
  }
  const data = await res.json().catch(() => null) as (T & { error?: string }) | null;
  if (!res.ok || !data) throw new HttpError(res.status, data?.error ?? 'The server did not answer. Try again.');
  return data;
}

export interface CharacterReply { character: CharacterView; user: UserView; gold?: number; forge?: ForgeResult; found?: CasketResult; made?: CrucibleResult; ate?: { stat: StatId; n: number; word: string }; /** The name of the class a trial brought. */ rose?: string | null }

export const api = {
  me: () => call<Session | (Omit<Session, 'user'> & { user: null })>('GET', 'me'),
  guest: () => call<Session>('POST', 'auth/guest', {}),
  register: (email: string, password: string) => call<Session>('POST', 'auth/register', { email, password }),
  login: (email: string, password: string) => call<Session>('POST', 'auth/login', { email, password }),
  upgrade: (email: string, password: string) => call<Session>('POST', 'auth/upgrade', { email, password }),
  logout: () => call<{ ok: true }>('POST', 'auth/logout', {}),
  createCharacter: (name: string, cls: string) => call<Session>('POST', 'characters', { name, class: cls }),
  character: (id: string) => call<CharacterView>('GET', `characters/${id}`),
  act: (id: string, action: string, body: object) => call<CharacterReply>('POST', `characters/${id}/${action}`, body),
  checkout: (bundleId: string) => call<{ transactionId: string; sandbox: boolean; url: string | null }>('POST', 'checkout/create', { bundleId }),
  sandboxPay: (transactionId: string) => call<{ received: boolean }>('POST', 'checkout/sandbox-complete', { transactionId }),
  checkoutStatus: (id: string) => call<{ status: string; shards: number }>('GET', `checkout/status/${encodeURIComponent(id)}`),
};

/** Zone socket. Reconnects by itself, and again whenever the server moves the character to another zone. */
export class Net {
  private ws: WebSocket | null = null;
  private charId = '';
  private tries = 0;
  private wanted = false;
  private retry = 0;
  private beat = 0;
  /** True in zones where the room must keep simulating while the player is idle. */
  keepAwake = false;
  onMessage: (m: ServerMsg) => void = () => {};
  onStatus: (s: 'open' | 'retrying' | 'lost') => void = () => {};

  connect(charId: string) {
    this.charId = charId;
    this.wanted = true;
    this.tries = 0;
    this.open();
    clearInterval(this.beat);
    this.beat = window.setInterval(() => {
      if (this.ws?.readyState !== WebSocket.OPEN) return;
      // The plain ping is answered at the edge without waking a sleeping town room.
      if (this.keepAwake) this.send({ t: 'hb' }); else this.ws.send('ping');
    }, 20_000);
  }
  private open() {
    clearTimeout(this.retry);
    const old = this.ws;
    this.ws = null;
    old?.close();
    const ws = (this.ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/ws?char=${encodeURIComponent(this.charId)}`));
    ws.onopen = () => { if (ws === this.ws) this.onStatus('open'); };
    ws.onmessage = (e) => {
      if (ws !== this.ws || e.data === 'pong') return;
      const m = JSON.parse(e.data) as ServerMsg;
      if (m.t === 'welcome') this.tries = 0;
      if (m.t === 'zone') { this.open(); if (!m.why) return; }
      if (m.t === 'kick') this.close();
      this.onMessage(m);
    };
    ws.onclose = () => {
      if (ws !== this.ws || !this.wanted) return;
      this.ws = null;
      if (++this.tries > 8) {
        this.wanted = false;
        return this.onStatus('lost');
      }
      this.onStatus('retrying');
      this.retry = window.setTimeout(() => this.open(), Math.min(8000, 400 * 2 ** (this.tries - 1)));
    };
  }
  send(m: ClientMsg) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  close() {
    this.wanted = false;
    clearTimeout(this.retry);
    clearInterval(this.beat);
    const ws = this.ws;
    this.ws = null;
    ws?.close();
  }
}
