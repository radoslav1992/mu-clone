# Vaelmoor

A dark-fantasy 3D action RPG for desktop and mobile browsers. The server runs on Cloudflare Workers, Durable Objects and D1. Every model, texture, icon and sound is generated in code, so the repository contains no asset files.

Design decisions and assumptions are in [NOTES.md](NOTES.md).

## Run it locally

You need Node 22 or newer.

```sh
npm install
npm run dev
```

Open http://localhost:5173. The first run creates `.dev.vars` with a random `JWT_SECRET` and applies the migrations to a local D1 database. Vite serves the client and proxies `/api` (including the WebSocket) to `wrangler dev` on port 8787.

To play from a phone on the same network, open the "Network" address that Vite prints.

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite and Wrangler together, with local D1 and Durable Objects |
| `npm run build` | Type-checks client and Worker, then builds `dist/` |
| `npm run db:migrate:local` | Applies migrations to the local database |
| `npm run db:migrate:remote` | Applies migrations to the Cloudflare database |
| `npm run deploy` | Builds and deploys with sandbox payments switched off |

## Controls

| Action | Desktop | Touch |
| --- | --- | --- |
| Move | Click the ground | Drag on the left half of the screen, or tap the ground |
| Attack | Click a monster | Tap a monster, or the large sword button |
| Skills | `1` `2` `3` | The three skill buttons |
| Health and mana potions | `Q` `W` | The two flask buttons |
| Loot | `Space` | The chest button |
| Auto-Hunt | `H` | The crossed swords button |
| Bag, Hero, Astral shop | `I` `C` `B` | The buttons at the top right |
| Menu, or close a window | `Esc` | The menu button |

## Deploy

The D1 database `vaelmoor-db` already exists and `migrations/0001_init.sql` has been applied to it. Its ID is in `wrangler.jsonc`. To deploy to a different Cloudflare account, run `npx wrangler d1 create vaelmoor-db`, replace the ID, then run `npm run db:migrate:remote`.

The live Worker is named `mu-clone`; Vaelmoor is only the game's display name. The `name` in `wrangler.jsonc` must stay `mu-clone`, because Wrangler uses it to choose which Worker to deploy to and set secrets on.

### Automatic deploys

Cloudflare Workers Builds is connected to this repository. Every push to `main` builds the site and deploys it to `mu-clone`, so you do not need to run anything locally.

### Set `JWT_SECRET`

Sign-in does not work until `JWT_SECRET` is set. You only need to set it once, because deploys keep it. Changing it later signs everyone out.

Generate a value with `openssl rand -hex 32`. Then, in the Cloudflare dashboard:

1. Go to **Workers & Pages**, **mu-clone**, **Settings**, **Variables and Secrets**, and select **Add**.
2. Choose the type **Secret**, enter `JWT_SECRET` as the name and paste the value.
3. Select **Deploy**.

Do not put it in **Build variables and secrets**, which is under the **Build** settings. Those values exist only while the site is being built, so the running Worker cannot read them.

Or from the command line:

```sh
npx wrangler login
openssl rand -hex 32 | npx wrangler secret put JWT_SECRET
```

If Wrangler offers to create a new Worker, it did not find `mu-clone`. Decline and check that you are logged in to the right account, unless you are setting up a new one.

### Deploy by hand

`npm run deploy` builds your local checkout and deploys it to the same `mu-clone` Worker, replacing what is live. The next push to `main` replaces it again.

## Payments

### Local sandbox

`DEV_SANDBOX_PAYMENTS` in `wrangler.jsonc` is `"true"` so that you can test purchases without any keys. Checkout shows a simulated payment, and finishing it sends a signed event through the same webhook handler that real payments use.

The sandbox needs both the flag and a local or private-network hostname. A deployed Worker therefore ignores the flag, and `npm run deploy` also sets it to `"false"`.

### Stripe

1. Create a restricted key with write access to Checkout Sessions only. Use a [Stripe sandbox](https://docs.stripe.com/sandboxes) until you are ready to take real payments.
2. Add a webhook endpoint at `https://<your-domain>/api/webhooks/payment` for these events:
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded`
   - `checkout.session.async_payment_failed`
3. Store both secrets:

```sh
npx wrangler secret put STRIPE_SECRET_KEY
npx wrangler secret put STRIPE_WEBHOOK_SECRET
```

The webhook is required. It is the only thing that credits Astral Shards; returning to the success page does not.

### Lemon Squeezy

Set `PAYMENT_PROVIDER` to `"lemonsqueezy"` in `wrangler.jsonc`. Create one product variant (the Worker sets the price for each bundle) and a webhook for `order_created` at the same URL. Then set `LEMONSQUEEZY_API_KEY`, `LEMONSQUEEZY_STORE_ID`, `LEMONSQUEEZY_VARIANT_ID` and `LEMONSQUEEZY_WEBHOOK_SECRET` with `npx wrangler secret put`.

## Where things are

```
migrations/   D1 schema
shared/       Rules used by both sides: items, formulas, maps, movement, wire protocol
worker/       index.ts (REST routes), auth, characters, forge, shop, payments
              zone.ts (the authoritative Durable Object), entities.ts
src/          game.ts (rendering loop, prediction, events), api, input, audio
  gfx/        Procedural textures, character rigs, wings, scenery, effects
  ui/         HUD, windows and menus
```
