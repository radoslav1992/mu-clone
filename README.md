# Vaelmoor

A dark-fantasy 3D action RPG for desktop and mobile browsers. The server runs on Cloudflare Workers, Durable Objects and D1. The bodies, faces and some of the props start from free (CC0) human models and scans, listed with their sources in [art/README.md](art/README.md). Armour, monsters, lands, icons, sounds and music are generated in code.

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
| Skills | `1` to `5` | The five skill buttons |
| Choose the skills on the bar | `K`, or right-click a place on the bar | Hero, then Skills, or press an empty place |
| Learn from an orb or scroll | Double-click it | Tap it twice |
| Health and mana potions | `Q` `W` | The two flask buttons |
| Loot | `Space` | The chest button |
| Auto-Hunt | `H` | The crossed swords button |
| Bag, Hero, Astral shop | `V` or `I`, `C`, `B` | The buttons at the top right |
| Map of the whole area | `M`, or click the round map | Tap the round map |
| Travel to another land | `T` | Menu, then Travel |
| Move a piece in the bag or vault | Drag it | Hold it, then drag |
| Drop a piece on the ground | Drag it out of the window, or pick it and press Drop | Pick it and press Drop, or drag it out where the ground shows |
| Pack the bag or vault neatly | The Tidy button | The Tidy button |
| Wear, store or take a piece | Double-click it | Tap it twice |
| Open a casket or eat a fruit | Double-click it in the bag | Tap it, then Open or Eat |
| Chat | `Enter`, then `Tab` to switch between everyone, your party and your guild | The speech button on the left |
| Party | `P` | The button with three heads |
| Guild | `G` | The button with the red flag |
| Trade, duel, invite or mute | Click another player | Tap another player |
| Look at a stall | Click it | Tap it |
| Keep a stall of your own | `S` in Haven | Menu, then Your stall |
| Attack another hero | `Ctrl` and click, or click and press Attack | Tap them and press Attack |
| Shoot at hollowball | Click the ball. `Space` kicks it to the pointer | Tap the ball. The large button kicks it the way you are going |
| Offer a piece in a trade | Drag it to your tray, or double-click it | Tap it twice, or hold it and drag |
| Menu, or close a window | `Esc` | The menu button |

Sound and music have separate switches in the menu. Browsers only allow sound after the first click or tap.

## Places

| Place | Suggested levels | How to get there |
| --- | --- | --- |
| Haven Citadel | Safe town | Knights, warlocks and Riftblades start here |
| Elmhallow | 3 to 50, with a safe grove around the elm | Rangers start here. South gate of Haven |
| Ashen Plains | 1 and up | North gate of Haven |
| Rimewold | 15 and up | West gate of Haven |
| The Wyrmgaol | 56 to 118, opens at 50. Each floor up asks for ten levels more | Far north-east gate of Rimewold |
| The Barrowdeep | 84 to 134, opens at 80 | Far north-west gate of the Ashen Plains |
| Thalmere | 132 to 198, opens at 125 | Far south-east gate of Rimewold |
| Sunscar Wastes | 204 to 285, opens at 190 | Gate at the far end of Thalmere |
| The Firmament | 290 to 376, opens at 270, and only to heroes with wings or a Cloudrake | North-east gate of the Sunscar Wastes |
| Hollowring | From 50, for heroes who fight heroes | Travel list |
| Crimson Spire | Matched to the party | East gate of Haven, every 10 minutes |
| The Widow's Keep | From 15, in six brackets | Tamsin Larke in Haven, or Events in the menu, with a Mourning Veil |
| The Grey Muster | From 15, in the same six brackets | The same, with a Grey Tabard |

The travel list carries a hero to any land that is open to them, for gold. The ways to Haven and Elmhallow are free. A Riftblade gets into every land that opens at a level at two thirds of it.

## The Rift Crucible

A great bronze bowl stands in Haven and another in Elmhallow. Talk to its keeper to turn gear and jewels into things nobody sells: rift weapons, wings, fruit that adds stat points and the tickets to two of the events. The window shows the exact chance, and spare gear fed to the bowl raises it. The longest road runs from a rift weapon through two pairs of wings to a last pair made for each class.

## Companions

Perrin Oake keeps a stable east of the fountain in Haven. One companion goes with a hero at a time, in its own place on the body.

- **Candle Warden**, from level 12: takes a fifth of every blow on itself.
- **Cinder Spite**, from level 18: a quarter more damage, for a little of your health.
- **Duskmare**, from level 25: carries you 35% faster.
- **Cloudrake**, from level 110: carries you 45% faster and up into the Firmament. It is not for sale. The Rift Crucible makes one from three Duskmares.

The picture at the top left shows how much more your companion can bear. When it has had enough it leaves for a minute and comes back by itself.

## Raids

Every 12 minutes a raid comes and stays for 6. The timer is at the top left, and the travel list shows which lands it has come to.

- **The Gilded Host** marches through three lands at a time. Its captain drops two caskets.
- **Scaurn the Red Raider** hunts over two lands from the air. Step out of the rings his fire marks, and strike when he lands. He drops three.

A casket holds gear, jewels or gold, and opens with a double-click in the bag. The lords of the lands mark the ground too, and call for help when they are losing.

Set `RAID_PERIOD_MIN` and `RAID_OPEN_MIN` in `wrangler.jsonc` to change the times. A period of 0 turns raids off.

## Events

Three events run by the clock. Tamsin Larke, who stands south-east of the fountain in Haven, lists them, and so does Events in the menu. The next one to open is always shown at the top left.

- **Crimson Spire**, every 10 minutes: seven waves in an arena. It needs no ticket.
- **The Widow's Keep**, every 20 minutes, for up to eight heroes: take the bridge, break the gate, clear the hall, and carry the Dawnbrand back to the Widow within ten minutes.
- **The Grey Muster**, every 20 minutes, for fourteen fighters who all look the same. Everyone fights everyone while the ground falls away from the edges, and the last one standing wins.

Monsters from level 10 up drop the halves of the tickets. The Rift Crucible joins two halves and a Rift Jewel into one, four times out of five.

The times are in `wrangler.jsonc` as `SPIRE_`, `KEEP_` and `MUSTER_`, each with `PERIOD_MIN` and `OPEN_MIN`.

## Heroes against heroes

- **Duels**, from level 15: click a player and choose Duel. Three falls win it, and nobody loses anything. Adventurers take up a challenge too, if you are a match for them.
- **Hollowring** is an arena on the travel list. Inside the rail anyone may strike anyone, and the crowd throws gold to whoever wins.
- **Hollowball** is played there by two guilds, with the west and east gates for goals. An officer calls a game at Odo Bram, who stands south-east of the pit. If no other guild answers, his own side plays yours, and adventurers fill the empty places. Five goals win.
- **In the wilds**, from level 50, heroes can attack each other. Whoever strikes an innocent can be struck by anyone for a minute. Whoever kills one is marked, then an outlaw, then a reaver, and loses more and more when they fall.
- **Guilds** are written into the rolls by Ysolde Marrick, south-west of the fountain in Haven, from level 60 and for 100,000 gold. You paint the crest yourself. A guild has its own chat, officers and room for ten to fifty heroes.
- **Guild wars** last 20 minutes or until one side has 20 points. The master of one guild declares it, and the master of the other has a minute to accept.

## Stalls

From level 6 on you can sell to other players in Haven. Open Your stall, write a sign, press the pieces in your bag that you want to sell and give each one a price. They stay in your bag until somebody pays. While your stall is open you stand behind the counter, and you see who bought what.

To buy, press somebody's stall, choose a piece to see what it does, and pay.

## Growing beyond the start

- From level 80 on, Sister Averil in the south-east of Haven sets three trials. The second, at level 100, brings a second class with a skill of its own.
- From level 100 on a hero can ascend, on the Hero page, or go on up to level 400. Every level above 100 makes the ascension worth more.
- Once one of your heroes has reached level 100, you can create a Riftblade.

## Deploy

The D1 database `vaelmoor-db` already exists, and migrations `0001` to `0006` have been applied to it. Its ID is in `wrangler.jsonc`. Later migrations have to be applied with `npm run db:migrate:remote` before the version that needs them is deployed. To deploy to a different Cloudflare account, run `npx wrangler d1 create vaelmoor-db`, replace the ID, then run `npm run db:migrate:remote`.

```sh
npx wrangler login
openssl rand -hex 32 | npx wrangler secret put JWT_SECRET
npm run deploy
```

Sign-in does not work until `JWT_SECRET` is set. If Wrangler offers to create the Worker when you set the secret, accept.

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
worker/       index.ts (REST routes), auth, characters, forge, crucible, shop, payments
              zone.ts (the authoritative Durable Object), entities.ts,
              arts.ts (what every skill does), raids.ts and lords.ts,
              contest.ts with spire.ts, keep.ts and muster.ts (the events),
              social.ts and trade.ts (chat, invitations, trades), party.ts (all parties),
              rivalry.ts (who may strike whom, duels), guild.ts (all guilds and wars),
              ball.ts (hollowball)
src/          game.ts (rendering loop, prediction, events), api, input, audio, music
  gfx/        Surfaces, models, lighting, scenery, effects, item pictures
              figures.ts and things.ts read public/models/, forge.ts, armoury.ts,
              helms.ts and tailor.ts dress the bodies, rig.ts puts a figure together
              lands.ts, sea.ts and desert.ts build the three lands past Rimewold,
              ring.ts the arena and ballfield.ts what a game of hollowball puts in it
  ui/         HUD, windows and menus
art/          The scripts that make public/models/, with sources and licences
```
