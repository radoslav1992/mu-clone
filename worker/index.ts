import type { ServerConfig, Session } from '../shared/protocol';
import { isEvent } from '../shared/events';
import { clearCookie, createGuest, login, register, requireUser, sessionCookie, sessionUserId, upgradeGuest } from './auth';
import {
  allocate, ascend, buyWithGold, characterList, characterView, createCharacter, dropItem, learn, openCasket, loadCharacter, moveItem, sellItem, setBar, setCosmetics, swear, tidyItems, userView, zoneOf,
} from './characters';
import { raidTiming, sandboxEnabled, timetable, type Env } from './env';
import { combine, eat } from './crucible';
import { enrichItem, upgradeItem } from './forge';
import { foundGuild } from './guild';
import { buyFromStall, openStall } from './market';
import { ApiError, json, readJson } from './http';
import { checkoutStatus, createCheckout, paymentWebhook, sandboxComplete } from './payments';
import { purchase } from './shop';

export { GuildHall } from './guild';
export { PartyHall } from './party';
export { ZoneRoom } from './zone';

export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      return await route(env, url, req);
    } catch (e) {
      if (e instanceof ApiError) return json({ error: e.message }, { status: e.status });
      console.error('Unhandled error', req.method, url.pathname, e);
      return json({ error: 'Something went wrong on the server. Try again.' }, { status: 500 });
    }
  },
} satisfies ExportedHandler<Env>;

async function route(env: Env, url: URL, req: Request): Promise<Response> {
  const path = url.pathname.slice(5).split('/').filter(Boolean);
  const key = `${req.method} ${path[0]}${path[0] === 'characters' ? '' : path[1] ? `/${path[1]}` : ''}`;

  switch (key) {
    case 'GET me': return session(env, url, await sessionUserId(env, req));
    case 'POST auth/guest': return signedIn(env, url, await createGuest(env));
    case 'POST auth/register': {
      const b = await readJson(req);
      return signedIn(env, url, await register(env, b.email, b.password));
    }
    case 'POST auth/login': {
      const b = await readJson(req);
      return signedIn(env, url, await login(env, b.email, b.password));
    }
    case 'POST auth/logout': return json({ ok: true }, { headers: { 'set-cookie': clearCookie(url) } });
    case 'POST auth/upgrade': {
      const user = await requireUser(env, req);
      const b = await readJson(req);
      await upgradeGuest(env, user, b.email, b.password);
      return session(env, url, user.id);
    }
    case 'GET ws': return openSocket(env, url, req);
    case 'POST webhooks/payment': return paymentWebhook(env, url, req);
    case 'POST checkout/create': return json(await createCheckout(env, url, req, await requireUser(env, req), await readJson(req)));
    case 'POST checkout/sandbox-complete': return sandboxComplete(env, url, await requireUser(env, req), await readJson(req));
    case 'GET checkout/status': return json(await checkoutStatus(env, await requireUser(env, req), path[2] ?? ''));
    case 'POST characters': return characterPost(env, url, req, path);
    case 'GET characters': return json(await characterView(env, await requireUser(env, req), path[1] ?? ''));
  }
  throw new ApiError(404, 'Not found.');
}

async function characterPost(env: Env, url: URL, req: Request, path: string[]) {
  const user = await requireUser(env, req);
  const body = await readJson(req);
  if (!path[1]) {
    await createCharacter(env, user, body.name, body.class);
    return session(env, url, user.id);
  }
  const c = await loadCharacter(env, user, path[1]);
  let extra: object = {};
  switch (path[2]) {
    case 'move': await moveItem(env, c, body); break;
    case 'tidy': await tidyItems(env, c, body); break;
    case 'drop': await dropItem(env, c, body); break;
    case 'sell': extra = await sellItem(env, c, body); break;
    case 'buy': await buyWithGold(env, c, body); break;
    case 'learn': await learn(env, c, body); break;
    case 'open': extra = { found: await openCasket(env, c, body) }; break;
    case 'bar': await setBar(env, c, body); break;
    case 'stats': await allocate(env, c, body); break;
    case 'ascend': await ascend(env, c); break;
    case 'found': await foundGuild(env, c, body); break;
    case 'stall': await openStall(env, c, body); break;
    case 'haggle': await buyFromStall(env, c, body); break;
    case 'swear': extra = await swear(env, c); break;
    case 'upgrade': extra = { forge: await upgradeItem(env, c, body) }; break;
    case 'enrich': extra = { forge: await enrichItem(env, c, body) }; break;
    case 'combine': extra = { made: await combine(env, c, body) }; break;
    case 'eat': extra = { ate: await eat(env, c, body) }; break;
    case 'purchase': await purchase(env, user, c, body); break;
    case 'cosmetics': await setCosmetics(env, c, (await userView(env, user.id)).owned, body); break;
    default: throw new ApiError(404, 'Not found.');
  }
  const [character, view] = await Promise.all([characterView(env, user, c.id), userView(env, user.id)]);
  return json({ character, user: view, ...extra });
}

async function session(env: Env, url: URL, userId: string | null, headers?: HeadersInit) {
  const raids = raidTiming(env);
  const config: ServerConfig = { sandbox: sandboxEnabled(env, url), hours: timetable(env), raidPeriodMs: raids.periodMs, raidOpenMs: raids.openMs, now: Date.now() };
  const exists = userId && (await env.DB.prepare('SELECT 1 FROM users WHERE id = ?').bind(userId).first());
  if (!exists) return json({ user: null, characters: [], config });
  const [user, characters] = await Promise.all([userView(env, userId), characterList(env, userId)]);
  return json({ user, characters, config } satisfies Session, { headers });
}

const signedIn = async (env: Env, url: URL, userId: string) =>
  session(env, url, userId, { 'set-cookie': await sessionCookie(env, url, userId) });

/** The zone comes from D1, never from the client, so nobody can walk into a room they have not reached. */
async function openSocket(env: Env, url: URL, req: Request) {
  if (req.headers.get('upgrade') !== 'websocket') throw new ApiError(426, 'Expected a WebSocket.');
  const user = await requireUser(env, req);
  const c = await loadCharacter(env, user, url.searchParams.get('char') ?? '');
  const zone = zoneOf(c), at = (name: string) => env.ZONE_ROOM.get(env.ZONE_ROOM.idFromName(name));
  // An event may be over by the time a hero comes back to it, or they may be out of it.
  const name = isEvent(zone) && !(await at(c.zone).admits(c.zone, c.id)) ? 'haven' : zone === 'haven' ? zone : c.zone;
  const room = at(name);
  const inner = new URL('https://room/join');
  inner.searchParams.set('room', name);
  inner.searchParams.set('char', c.id);
  return room.fetch(new Request(inner, req));
}
