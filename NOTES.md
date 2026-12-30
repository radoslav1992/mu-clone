# Notes

Assumptions and decisions made while building Vaelmoor. Setup and deployment are in [README.md](README.md).

## Names and setting

- The game, places, monsters, items and skills all have original names. Nothing is taken from MU Online beyond the genre conventions in the brief.

## Who decides what

- One Durable Object per zone (`haven`, `ashen`, `barrow` and so on) owns positions, health, cooldowns, spawns, damage and drops. Clients send intentions ("walk here", "cast Falling Star at that monster") and never results.
- D1 owns everything of lasting value: gold, shards, items, upgrades, levels. The zone holds unsaved changes and writes them as deltas every 10 seconds, when a player leaves, and before the Worker spends anything.
- Before a purchase, forge attempt or stat change, the Worker asks the zone to save the character. Afterwards it tells the zone to reload it. The D1 write is one transaction, and `CHECK` constraints and a unique index on bag cells stop overdrafts and duplicated items when requests race.
- Each session stamps the character with a random value. A second window takes over cleanly, and a stale zone cannot overwrite newer data.
- The client predicts only its own movement, with the same `step()` function the server uses.

## Hibernation and running cost

- Zones use the WebSocket Hibernation API, but a running simulation needs a timer, and a timer keeps the object awake. Haven therefore stops its simulation after 3 minutes without input and wakes on the next click. The Ashen Plains and the Spire run while anyone is inside, because Auto-Hunt is meant to work while the player is away. Each player who leaves Auto-Hunt on keeps that zone's object active.
- An empty zone does nothing.
- `GuildHall` wakes when a member of a guild enters or leaves an area, when a guild changes, when someone speaks to their guild, and for every point in a war.
- `PartyHall` wakes when a hero enters or leaves an area, when a party changes, and when someone speaks to their party.
- Each zone is a single room. There is no sharding, so one busy zone is limited by one Durable Object.

## Game rules I chose

- **Levels:** the maximum is 400, with 5 stat points per level. Level 100 is where a hero may ascend. In simulation, a solo hero on Auto-Hunt who always hunts at a suitable camp gets there in about 8 hours. That run assumes gear is upgraded along the way and potions never run out.
- **Ascend:** from level 100 on, returns the hero to level 1 with base stats. Each ascension leaves 120 stat points for good, and 2 more for every level above 100, so 720 at level 400. All gear, skills, trials and the second class are kept, and gear can still be worn, whatever its level requirement.
- **Forge:** +1 to +6 always succeed. The chances for +7 to +11 are 75%, 65%, 55%, 45% and 35%. A failure costs 1 to 4 levels, and at +10 and +11 it can also destroy the item. A Forge Charm is used up only when an attempt fails, and then the item is untouched.
- **Room in the bag:** a piece covers a block of squares, as in the classics. Jewels, rings and pendants take 1 square, books and quivers 1×2, helmets, gloves, trousers, boots and shields 2×2, armor 2×3, swords and staffs 1×3 up to 2×4, bows 2×3 or 2×4, and wings 3×2 or 4×2. The bag is 8 squares wide and 8 rows deep, and the vault has 15 rows.
- **Moving pieces:** a piece can trade places with one other piece. If it would cover two or more, the move is refused. The client and the server work this out with the same code (`shared/bag.ts`), so the green or red outline under a dragged piece matches what the server will do.
- **Tidy:** puts equal jewels in one stack and packs the rest from the top, with pieces of a kind side by side. It works anywhere for the bag, and in Haven or Elmhallow for the vault. A bag packed by hand can be tighter than anything the packer finds, so Tidy never uses more rows than before.
- **Dropping:** drag a piece from the bag or the body out of the window, or pick it and press Drop. The whole stack goes. It lies beside the hero for two minutes: for the first 12 seconds only that hero can take it back, then anyone can, so it is a quick way to hand something over but not a safe one. Trading is. Jewels, wings and anything at +3 or above ask first. Space, Auto-Hunt and the Imp leave alone what their own hero threw away; clicking it, or its name, picks it up. Pieces in the vault must be taken out first. A dropped piece is lost if nobody takes it, or if the zone restarts while it lies there.
- **A full bag:** a hero with no room for a sword still picks up jewels. The larger piece stays on the ground until there is room or it vanishes.
- **Jewels:** stack in one square for each type.
- **Drops:** belong for 12 seconds to the player who dealt the most damage, then to anyone, and vanish after 45. Experience is split by damage dealt. A party counts as one (see Playing together).
- **Death:** costs nothing. The hero returns to the zone entrance after 4 seconds, or to Haven from the Spire. Auto-Hunt turns itself off after three deaths in two minutes.
- **Morgrath:** the zone boss appears 45 seconds after the plains wake and returns 3 minutes after dying.
- **Rimewold:** a snow land for heroes of about level 15 and up. Nothing stops a lower level from entering; the monsters by the gate are the warning. Its six monsters run from level 15 to 80, and Ysmira the Pale Queen, level 92, holds the frozen court on the same timer as Morgrath. The lakes are scenery to walk across and change nothing.
- **Crimson Spire:** opens every 10 minutes for 3 minutes. Both numbers are in `wrangler.jsonc`. It has 7 waves matched to the party's average level. Spire monsters have half the health of wild ones and hit 35% harder; with normal health, solo heroes ran out of time however well they played.
- **Adventurer bots:** 4 join a zone with 1 or 2 real players and 3 join a zone with 3 or 4. They leave when 5 real players are present, and they never enter the Spire. They carry an "Adventurer" label so nobody mistakes them for people. Damage from bots earns no credit, so a player who fights beside one still gets all the experience and loot. A monster killed only by bots drops nothing.
- **Inventory scroll:** adds one row of 8 squares to one character, up to 4 extra rows, which makes 12.
- **VIP and cosmetics:** belong to the account. Charms and scrolls belong to the character that bought them.

## Gear

- **Eleven places on the body for gear** (a twelfth holds a companion, see below): helmet, armor, gloves, trousers, boots, weapon, off-hand, wings, pendant and two rings. The off-hand is a shield for knights, a tome for warlocks and a quiver for rangers.
- **Sets:** five armour pieces of the same tier add 6% defence, 11% once all five are at least +10, and 16% at +11.
- **Options** come with a drop and are never bought. Luck (22% of drops) adds 3% critical chance and 20% to the chance of any upgrade that can fail. A bonus (28%) adds attack, defence or recovery at levels 1 to 4. Exalted pieces (2% of drops, 5% in the Spire, 20% from bosses) have 15% better base numbers and one to three of six special properties.
- **Exalted hits** always use the top of the attack range, a fifth more, and the critical multiplier. They show in green.
- **Vital Jewel:** raises the bonus on a piece by one level at the forge, with a 60% chance and 5,000 gold. Failure takes the bonus away and changes nothing else. It drops from monsters of level 15 and up.
- **Rings and pendants** cannot be upgraded. They are found, never sold.
- **Limits** keep stacked options in check: 40% attack speed, 30% exalted hits, 30% block, 20% dodge, 30% damage returned, 65% damage absorbed, 50% critical chance. Returned damage never strikes the last blow, so nobody can hunt by standing still.
- **Balance:** a full set lets a hero stand about 1.7 times as many blows as helmet and armor alone. To answer that, monsters hit up to 20% harder with level, and gear drops from 7.5% of kills instead of 5%.
- **Heroes from before** get gloves, trousers and boots of the tier of the armor they wear, once, the next time their list of heroes is read (`kit` in `characters`).
- **How options are stored:** a short string on the item, such as `La2x5` (`shared/options.ts`). Two pieces are the same exactly when their strings are, which keeps the checks in trades and drops simple.

## Growth

- **Beyond 100:** a hero can ascend at level 100 or go on to 400. Reaching level 150 takes about 3 times all the experience up to level 100, and level 400 about 100 times. A kill always pays at least 30% of its experience, however far the hero has outgrown it, because the strongest camp is at level 376. Reckoned at one suitable kill every 7 seconds, level 200 comes about 16 hours after level 100, level 300 after 36, and level 400 after 60.
- **Sister Averil** stands by the bell shrine in the south-east of Haven and sets three trials. Each asks for a level, gold and proof, and leaves stat points that outlast every ascension.

| Trial | Level | Proof | Gold | Reward |
| --- | --- | --- | --- | --- |
| The sealed writ | 80 | Sealed Writ | 20,000 | 10 points |
| What was broken | 100 | Broken Oathblade, Cracked Soulglass or Frozen Moontear | 60,000 | 40 points, the second class and its skill |
| Two crowns | 150 | Shard of the Ashen Crown and Heart of the Pale Queen | 150,000 | 50 points, and 6 points a level instead of 5 |

- **Proof** drops only for a hero who is on that trial and has its level. Everyone who helped with the kill has their own chance, and so do party members close by. Writs come from monsters of level 65 and up (5%), the class keepsakes from level 70 and up (3%), and the crown and the heart always from Morgrath and Ysmira. It is an ordinary item that takes one square and can be traded.
- **Second classes:** Iron Warlord, Astral Magister and Moon Warden. Each has a look that others can see (war cloak and fur, a small orrery, a moon and feathers) and one strong skill: Warlord's Tempest, Dying Star and Silver Flock. The four turns of the Tempest count as one step of a combo.
- **Riftblade:** a fourth class, for accounts with a hero who has reached level 100 or has ascended. It gains 7 points a level, starts with 26 in every stat, uses the weapons and off-hands of knights and warlocks, and learns some of their skills. Its attack grows with strength while it holds a sword and with energy while it holds a staff. It wears no helmet, so its armour set is the other four pieces. It has no trials.
- **Five heroes** for each account instead of three.
- **Crimson Spire above level 100:** its monsters gain seven levels for every ten of the party's, because better gear is rarer than levels are.

## Lands

- **Three lands lie beyond the first fields.** The Barrowdeep is a crypt of sixteen chambers behind the far gate of the Ashen Plains (monsters from 84 to 134). Thalmere is a drowned city behind the far gate of Rimewold (132 to 198). The Sunscar Wastes lie behind Thalmere (204 to 285). Each has six kinds of monster and a lord on Morgrath's timer: Veshkar the Unburied (145), Oruun the Deep Maw (212) and Khepraan the Sun-Eater (300).
- **Elmhallow** is where rangers begin, and the second place with a forge, a shop and a vault. Nothing wild comes under the elm, and a hero there heals as fast as in Haven. The rest of the wood is hunting ground for levels 3 to 50, with Old Harrowroot (66) at its far end. Because town and wild share one land, the forge and the vault check only that the hero is in Elmhallow, not how close to the elm. The client closes the town windows of a hero who wanders off. Sister Averil and the Crimson Spire are in Haven only.
- **The Wyrmgaol** is a tower of seven round floors behind the far gate of Rimewold (56 to 118), with Baldrak the Chained (132) on the last. All floors lie side by side on one map, so a stair is a gate that leads back into the same land and nothing in the protocol had to change. Nobody sees, aims, blinks or picks things up across the gaps, and adventurer bots keep to the floors players are on. Each stair asks for ten levels more than the one before: 60 for the second floor, 110 for the last.
- **The Firmament** lies above the clouds, behind a gate in the Sunscar Wastes (290 to 376), with Vaerisyx the Storm Wyrm (392). It is open only to heroes who wear wings or ride a Cloudrake. The last thing that holds a hero up cannot be taken off, dropped or sold there, but another can take its place. A hero who is there without either all the same is set down in the desert and told why.
- **They open by level:** 50 (the Wyrmgaol), 80, 125, 190 and 270. A Riftblade needs two thirds of that. The gates say so to anyone below it. Haven, Elmhallow, the Ashen Plains and Rimewold have no such rule.
- **Travel** is a list, not a place. It works anywhere except in the Spire, for 200 to 15,000 gold, and Haven and Elmhallow are free. A hero who was hurt in the last five seconds cannot leave this way. The fee is taken by the database in one guarded step, so asking twice pays once.
- **Walls in the Barrowdeep are real.** Nobody walks, sees, aims or blinks through them. Monsters and Auto-Hunt go round by the doors, which are listed with the map (`doors` in `shared/world.ts`). In the open lands ruins only block the way, not the view.
- **Four tiers of gear** go with them: Tombgilt from level 110, Tideglass from 170, Sunforged from 240 and Starwrought from 310. They drop and are never sold.
- **Some monsters strike from afar:** poachers, mages, wraiths, sirens, dunemaws, storm rocs and dusk phoenixes. Their bolts cannot be dodged by walking; the blow is settled when it is cast, as with every other attack.
- **Balance** comes from arithmetic, not from long play: a hero with a full set of the right tier at +6 to +9 stands 6 to 20 blows of a monster a little below their level and needs 3 to 15 seconds to kill it. Below level 60 it is gentler: 14 blows or more, and 4 seconds or less. A monster's attack grows by a fixed step past level 140, because the older curve outran what armour can take.
- **The Spire** climbs with its heroes a little faster than before past level 100, now that there is gear for those levels.
- **Under water nothing changes but the look.** There is no swimming, no breath to hold and no slower walking.

## Raids, lords and caskets

- **Raids run by the clock.** Every 12 minutes one begins and lasts 6 (`RAID_PERIOD_MIN` and `RAID_OPEN_MIN` in `wrangler.jsonc`, a period of 0 turns them off). The Gilded Host and the red wyrm Scaurn take turns. Which lands they visit follows from the time alone (`shared/raids.ts`), so all rooms and all screens agree without a message between them. The timer under the name of the land, the banner and the tags in the travel list all come from that one function.
- **The Gilded Host** marches in three lands at once, one for each stretch of levels: six of the ranks behind a captain, between the camps of their own kin. Ranks have 2.2 times the health of their plain kin and pay 2.5 times the experience and gold. A captain has 8 times the health and pays 9 times as much. When the captain falls, the next in line leads.
- **Scaurn** hunts over one low and one high land under open sky. He crosses his prey twice, breathing fire on marked ground, and then lands. On the wing nothing can touch him. He goes up again after 23 seconds or once he has lost 22% of his health, until he falls or the raid ends. By arithmetic a lone hero 12 levels above him needs about 2 to 4.5 of the 6 minutes.
- **A land that falls asleep remembers.** The seats of the host that were emptied are kept in the room's own storage, so leaving and coming back does not bring the dead ones back.
- **Lords do more than swing.** Every 8 to 11 seconds a lord marks one large ring around itself or three smaller ones under its foes. Whoever is still inside when the ring has filled takes 1.5 to 1.7 times a normal blow. The Crimson Warden does this too, and so does Scaurn while he is on the ground. At two thirds and at one third of its health a lord calls three and then four helpers. They have 60% of the usual health, give 40% of the experience, drop nothing, and go when the lord falls or gives up the chase. When its foe falls or leaves, a lord turns on the nearest other hero who has hurt it, and only gives up when there is none.
- **The server decides** who is inside a ring when the time is up, so on a slow connection a hero who left the ring on their own screen at the very last moment can still be struck.
- **Caskets** come in five kinds, for levels 35, 75, 130, 215 and 340. Three fall from Scaurn, two from a captain, one from 35% of the ranks, 25% of the lords and 0.2% of everything else. A casket opens in the bag, anywhere. It holds a piece of gear (50%, of which 30% are exalted), jewels (35%) or gold (15%). What is inside is decided when it is opened, not when it drops, so it always suits the hero who opens it. It asks for a free space of two by four squares first, because a large piece may be inside.
- **Auto-Hunt and bots** treat gilded monsters like any other and leave Scaurn alone while he flies. A hero sent after him waits below.
- **Damage by bots** earns nothing here either, but bots can thin out a host before a player gets there.

## The Rift Crucible

- **Two of them**, north-west of the fountain in Haven with Ossian Quill, and by the water in Elmhallow with Isolde Fenwick. Both do the same work. The wings tab at the forge is gone.
- **Eight works.** The rules are in `shared/crucible.ts`, so the window shows the odds the server rolls against.

| Work | Made from | Gold | Chance before gear is fed | Highest |
| --- | --- | --- | --- | --- |
| Rift weapon | 1 Rift Jewel, gear with at least one piece at +4 | 15,000 | 0% | 85% |
| Duskfeather Wings | A rift weapon, 1 Umbral, 1 Rift | 25,000 | 45% | 90% |
| Astral Seraph Wings | Duskfeather Wings, 5 Ember, 5 Umbral, 2 Rift | 150,000 | 40% | 90% |
| Great wings | Seraph Wings, 3 Umbral, 3 Rift, a Stormcrest Feather, one exalted piece for level 50 or higher | 600,000 | 20% | 90% |
| Cloudrake | Three Duskmare Reins, 1 Umbral, 1 Rift | 80,000 | 25% (65% with the two spare mares in it) | 85% |
| Fruit | 1 Rift, 1 Verdant | 40,000 | 90% | 90% |
| Mourning Veil | A Torn Elegy, a Bone Clasp, 1 Rift | 6,000 | 80% | 80% |
| Grey Tabard | A Grey Thread, a Captain's Seal, 1 Rift | 6,000 | 80% | 80% |

- **Feeding it:** up to eight pieces of gear raise the chance by what they are worth, counting upgrades and options. Each upgrade on the weapon or the wings in the middle adds 4% too.
- **When it fails,** everything fed to it is lost, and the piece in the middle falls to +0. The classics destroy that piece as well. Keeping it seemed fairer in a game with fewer players to trade with.
- **Great wings** need level 180 and belong to one class: Wyrmhide (knight), Soulglass (warlock), Moonveil (ranger) and Eclipse (Riftblade). They add 32% damage and take 25% off what hits the hero.
- **Rift weapons** need level 65, and what comes out is random among the three. Any of them can become wings.
- **Fruit** adds 1, 2 or 3 points to one stat for good (50%, 35% and 15%). A hero can hold 10 points and 3 more for every ten levels. The points outlast an ascension.
- **Where the parts fall:** the Verdant Jewel from half of all lords and 0.4% of monsters from level 60 up, a little more with each level. The Stormcrest Feather from a quarter of Scaurn's falls, 15% of lords from level 130, 0.8% of the flying hunters of the late lands, and some of the finest caskets.
- **Left for later slices:** upgrades past +11 are on the list for the seasons.

## Companions

- **A twelfth place on the body** holds one companion at a time. Perrin Oake sells three of them at the hitching rail in Haven, and now and then a monster drops one. The looting Imp from the astral shop is a thing of its own and can come along as well.

| Companion | Level | Price | What it does | Strength |
| --- | --- | --- | --- | --- |
| Candle Warden | 12 | 9,000 | Takes 20% of every blow on itself, health +5% | 80% of its hero's health |
| Cinder Spite | 18 | 14,000 | Damage +25%, but each blow costs 0.8% of its hero's health | 50% |
| Duskmare | 25 | 24,000 | Carries its hero 35% faster | 80% |
| Cloudrake | 110 | Made in the Rift Crucible | Carries its hero 45% faster, damage +15%, takes 10% of every blow, flies in the Firmament | 120% |

- **They tire and never die.** Every blow against the hero costs a companion a tenth of it, or the part it takes. When its strength is gone it leaves for a minute and comes back with half. It recovers 3% a second when nobody strikes and 20% in a town. In the classics it is lost for good once its life runs out.
- **Its strength is not saved.** It is whole again after leaving a land or the game. Taking the token off and on does not hurry one that is resting.
- **The Spite never kills.** It leaves its hero at least one point of health, and drinks once for a blow, however many monsters that lands on.
- **Riding is for everywhere but two places.** A Duskmare stays below when its hero flies up to the Firmament, and nobody has a companion in the Grey Muster, where all fighters must look alike.
- **A tired Cloudrake does not drop anybody.** Only what is worn counts for staying up, not whether the creature is there.
- **Fighting from the saddle** works like fighting on foot, with the same reach and the same speed of blows.
- **No upgrades and no bonus levels.** One Cloudrake in six comes out of the crucible with an exalted option.
- **Adventurer bots** bring companions too, about half of them.
- **The look** is in `gfx/mates.ts`: two animals with a gait, a gallop, a rear and, for the Cloudrake, wings that work, and two spirits that hover at the shoulder.

## Events

- **Three halls on one clock.** The Crimson Spire opens every 10 minutes for 3. The Widow's Keep and the Grey Muster open every 20 minutes for 5, a quarter and three quarters of the way in, so something is always about to begin. All six numbers are in `wrangler.jsonc`.
- **Tickets.** The Keep asks for a Mourning Veil and the Muster for a Grey Tabard. Monsters from level 10 up drop one of the four halves 1.6% of the time, and bosses 60%. The seat is kept before the ticket is torn, so a full or closed hall never costs one.
- **Brackets.** Both halls take heroes from level 15 on, split at 50, 90, 140, 200 and 280. Each bracket is a room of its own (`keep:2`), so heroes far apart in level never meet. The classics have seven such squares; six fit our levels.
- **The Widow's Keep** is five tasks in ten minutes, for one to eight heroes. The garrison grows with the number of heroes and takes the average level of the party. Latecomers get in until the bridge is taken. The fallen wake at the landing. Whoever carries the Dawnbrand drops it when they fall or leave, and most of the garrison goes for them. Bots do not help here. Everyone gets three quarters of a level and the jewels; the bearer gets a full level's worth and a Vital Jewel too.
- **The Grey Muster** always has fourteen fighters. Seats without a player are filled by the muster's own dead, who use the skills of a real class at a level near the players'. Everyone wears the same veil and tabard and is called "Grey fighter", so nobody can tell who is a player. This is the one place where heroes hurt each other. Blows sometimes throw a fighter back, and over the edge counts as felled by whoever struck last. The slab shrinks after 45, 85 and 120 seconds, with eight seconds of warning, and the fight ends after 200.
- **Fighters hurt each other for about a tenth of what they would do to a monster,** a little less at high levels, and one blow never takes more than a tenth of a fighter's health (`RIVAL` in `shared/data.ts`). Otherwise most bouts would end with one blow.
- **Falling costs nothing** but the ticket. A hero sent home hears which place they took.
- **Joining the Spire** still takes no ticket, as before.
- **The look** is in `gfx/halls.ts` (both halls) and `gfx/oathless.ts` (the garrison, the grey fighters, the Widow, the herald and the tickets). In software rendering the Keep takes 86 to 94 draw calls with 0.5 million triangles on touch and 0.9 to 1.1 million on desktop, and the Muster 56 calls and 0.5 million on touch.

## Skills

- **Ten for each of the first three classes:** three from the start, six learned from orbs (knights and rangers) or scrolls (warlocks), and one that comes with the weapon. The second class adds an eleventh. The Riftblade has two of its own and borrows the rest (see Growth). They are listed with their numbers in `shared/skills.ts`, which the client and the server both read.
- **Learning** uses up the orb or scroll. The shops sell the ones up to level 32. The rest are found: 1.2% of kills and 60% of zone bosses leave one, more often than not for the hero it belongs to.
- **Weapon skills:** 35% of the weapons that drop carry the skill of their class, and exalted ones always do. It can be cast only while that weapon is worn.
- **The bar** has five places and is saved with the hero. A new skill takes the first free place. The skills page opens with `K`, by right-clicking a place, or by pressing an empty one.
- **One at a time:** 0.42 seconds pass between two skills, whatever their own waiting times are.
- **Combo:** from level 50, a knight who lands three different attack skills within 4 seconds of each other sets off a burst for 150% damage around the last target. Dots over the hero's name count the steps.
- **Songs and vigor** last a minute, help every hero close by, and grow with the caster's stats. Two of the same do not add up; the stronger one stays.
- **Poison** hurts once a second, and what it kills is credited to whoever cast it.
- **Blink** goes to the pointer, or straight ahead on a touch screen, up to 9 paces. It passes over walls but never ends inside one, and it does not work in Haven.
- **The called beast** is the kind of monster that suits the ranger's level. It follows, fights, draws attacks, and earns its master the experience and loot. It stays until it falls or its master leaves the area, and catches up at once if it is left far behind.
- **Auto-Hunt** uses only what is on the bar, so the player decides what it spends mana on.
- **Balance:** worked out for one enemy at a time, a full bar at level 80 does 1.5 to 2 times the damage of the three starting skills, and costs two to three times the mana. To answer that, monsters above level 30 have more health, up to 30% more from level 80. The Spire is left out, because its waves run against the clock. Heroes from about level 50 therefore level faster than before if they learn what they find, and slower if they do not.
- **Adventurer bots** carry two attacks and one or two songs. They neither make combos nor call beasts, and they leave alone what a player is fighting.

## Playing together

- **Chat** has three channels. "Everyone" reaches all players in the same area and shows the words over the speaker's head. "Party" and "Guild" reach the party or the guild wherever its members are. A line holds 120 characters. A player can send five lines at once, then one every second and a half; faster lines are refused with a message, and nobody is disconnected for it. There is no word filter, no whispering between two players, and nothing is stored on the server.
- **Mute** works per browser. It hides a player's words and their requests.
- **Parties** hold up to five heroes. The first member leads: only the leader invites and removes, and the next in line takes over when the leader leaves. A party survives travel, reloads and a restart of the server. A member who stays away for ten minutes is taken out.
- **Sharing.** Members within 30 steps of a kill share it. Experience is 10% higher for each extra member and is split by level, so a strong hero cannot be drained by a weak one and a weak one still gains. Gold is split evenly when it is picked up. Gear and jewels are dealt out in turn, each with the usual 12 seconds for its owner.
- **Trading** needs both heroes within 12 steps in the same area, and ends if they move more than 20 apart. Each side has a tray of 8 by 4 squares and a field for gold, and part of a stack of jewels can be offered. Worn and stored pieces cannot. Offered pieces stay in the bag, dimmed, until the end.
- **What makes a trade safe.** Any change to either side takes back both acceptances. Accepting names the version of the offer that was on screen, so a swap at the last moment is refused by the server, and the Accept button also waits about two seconds after the other side changes something. The exchange is one database transaction that first checks that every offered piece, amount and coin is still exactly as it was offered. If one was sold, dropped, worn or spent meanwhile, or if a bag has no room, nothing moves and both players are told. Leaving, falling, reloading or closing the window calls the trade off.
- **Requests** wait 30 seconds for an answer. After a refusal the same player cannot be asked again for 15 seconds.
- **Adventurer bots** travel alone. They do not chat, join parties or guilds, or trade, and their card says so. They do fight duels.
- **Where it lives.** One small Durable Object, `PartyHall`, holds all parties and tells the zone rooms about changes. Trades live in the memory of the zone room, since both heroes stand in it. Neither needed a change to the database.

## Heroes against heroes

The numbers are in `shared/rivalry.ts`, and the server decides everything in `worker/rivalry.ts` and `worker/guild.ts`.

- **Who may fight.** From level 50, outside towns and events. Nobody can be struck in the first 12 seconds after they arrive or get up, unless they strike first. Party members and guild mates never hurt each other. A skill that covers an area only hurts heroes who are already at odds with its caster, so nobody becomes an outlaw by accident.
- **Attacking on purpose** takes `Ctrl` and a click, or the Attack button on a player's card. The two are then each other's enemies until 20 seconds after the last blow, and Auto-Hunt strikes back.
- **Law.** Striking an innocent lets anyone strike back for a minute, and shows as a yellow name. Killing one adds 20 minutes of infamy, up to ten times over. One makes a hero marked, two an outlaw and four a reaver, with names in orange to red. Infamy runs out only while the hero is in the wilds, 8 seconds faster for each monster killed.
- **What an outlaw loses.** When another hero brings them down they drop 10, 20 or 30% of the gold they carry. An outlaw also drops a random piece of gear out of the bag one time in four, a reaver one time in two. Worn gear, jewels and the vault are never touched. In the original an outlaw can lose what they wear, and is refused by shops and by travel. I left both out as too harsh for a game this small.
- **Damage between heroes** is scaled down to about a tenth, since gear is made for killing monsters, and one blow never takes more than a tenth of the victim's health. The Grey Muster uses the same rule.
- **Duels** need level 15 and two heroes within 14 steps of each other. The first to three falls wins, or whoever is ahead after four minutes. Both start each round whole, on their marks, inside a ring of 13 steps. Five seconds outside it, leaving the land or a lost connection loses the duel. Monsters and everyone else ignore the two. Nothing is won but the news, which the whole land hears.
- **Hollowring.** Inside the rail everyone is everyone's enemy, and nothing done there counts against anyone. The crowd throws the winner 40 gold and 12 more for each level of the loser, and pays for the same loser once in 45 seconds, so two friends cannot milk it. Adventurers fill the ranks up to eight.
- **Guilds** cost 100,000 gold and need level 60 or an ascended hero. A guild holds ten heroes and one more for every ten levels of its master, so fifty at most. The master names officers, hands the guild over, changes the crest, declares war and disbands. Officers invite, and send members away. The crest is eight by eight squares in fifteen dyes, painted in the window.
- **Guild war.** A member is worth 1 point, an officer 2 and the master 5. The first guild with 20 points wins, or whoever is ahead after 20 minutes. Wars are fought in every land outside towns and never count as murder. The same rules hold in the arena. Alliances and Castle Siege are not built.
- **Where it lives.** Members and ranks are in the database. One Durable Object, `GuildHall`, is the only one that writes them, so two changes at once cannot contradict each other. Where members are and how wars stand is in its own storage and survives a restart.
- **The camera** steps back in the arena and in duels, so both sides fit on the screen.
- **Not tested by people.** Two and four scripted players have fought through all of this, but whether damage between classes is fair has only been measured in short simulated fights.

## Hollowball

A ball game between two guilds in the pit of Hollowring. The numbers and the flight of the ball are in `shared/ball.ts`, the server plays the game in `worker/ball.ts`, and `src/gfx/ballfield.ts` draws it.

- **Calling a game.** An officer or the master calls it at Odo Bram's window. Every officer of another guild in the arena is asked, and the rest of the guild too, in other lands by a message. If nobody answers within a minute, or as soon as the caller wants, the pitmaster's own side plays: the Ringhands. There is one ball, so one game at a time.
- **Sides** have three to five players from level 50 on. Adventurers fill the empty places, so one hero alone can play. A member who joins later takes the place of an adventurer.
- **The pit belongs to the players** while a game is on. The gates shut, whoever has no business inside is shown out, and the rail holds from both sides. Only the other side can be struck. Falls cost nothing and count for nothing, and whoever falls gets up in front of their own goal.
- **Rules.** Five goals win, or whoever is ahead after six minutes of rolling ball. A draw stays a draw. After a goal everyone returns to their marks, whole again. A ball that nobody touches for 15 seconds goes back to the middle. A guild with nobody left on the field loses.
- **The ball** runs before the feet of whoever walks into it, bounces off heroes who stand in its way, off the rail and off the posts, and flies over the bar if it is kicked too high. The further away the target, the harder the kick. A shot counts for whoever took it last, if that was within two and a half seconds.
- **Pay.** Winners get 12 purses of their level, losers 4, and 7 each for a draw. The whole of it comes after three minutes of play and a part before that. Only those who kicked the ball or ran with it are paid.
- **The book.** Games between two guilds are counted beside their wars. The `GuildHall` object keeps them in its own storage, so they needed no change to the database. Games against the Ringhands are not counted.
- **Balance.** In 40 simulated games with one player as good as an adventurer the guild won 24, the Ringhands 10 and 6 ended even, with about five goals in six minutes. With a player who does nothing the Ringhands won 36. A script that is always on the ball and never misses won all 40, in about two minutes each. Nobody has played it with people yet.

## Stalls

Any hero from level 6 on can sell to other players in Haven. The rules are in `shared/market.ts`, and the server side is `worker/market.ts`.

- **Opening one:** `S`, or Menu and Your stall. The player writes a sign of 3 to 24 letters and puts up to 24 pieces from the bag on the counter, each with a price of 1 to 2,000,000,000 gold. A stack is sold whole. Sign and prices are remembered in the browser.
- **Goods stay in the bag** until somebody pays. Whatever leaves the bag or changes in it comes off the counter, and the keeper is told.
- **A sale** is one database transaction, the same one that trades use: the piece and the gold move together or not at all. Every offer has a number that changes with the piece and the price, and the buyer names the number they saw. Nobody can swap a sword or raise a price under a buyer's finger.
- **Keeping it:** the keeper stands still, cannot trade or duel, and has to stay connected. A stall waits 5 minutes for a keeper who lost the connection. There is no selling while away, and the original has none either.
- **Where:** in Haven only, 3.5 steps from the next stall and clear of townspeople, gates, walls and the place where travellers arrive. The counter does not block anyone's way. Players can walk through it.
- **Buyers** stand within 14 steps. The window shows what a piece does, colours each price by its size and says long numbers in words, because one digit too many is easy to miss.
- **What the room remembers:** open stalls are in the zone's own storage, so they are still there after Haven has been asleep.
- **Left out:** a list of everything for sale in town, prices in jewels, and stalls kept by adventurers.
- **The look** is in `gfx/booth.ts`: a counter with the five best pieces lying on it, a striped cloth in the two main dyes of the keeper's guild crest, or in a colour that goes with their name, and a painted sign over it. A muted player's sign only says "Stall".

## Closer to the classics

The request was to feel more like MU Online without using its names, art or music, so these are borrowed habits rather than borrowed content.

- **The bag** docks to the right edge with a paper doll above the grid, and opens with `V` as well as `I`. On a phone it also opens with a second finger while the first is still on the joystick; browsers send no click for that second finger, so buttons now react to the touch itself.
- **Dragging on a phone:** hold a piece for a moment, or pull it sideways, to pick it up. A swipe up or down scrolls instead. The piece floats just above the finger so it stays visible.
- **The map** is turned to match the camera, so up on the map is up on the screen. Red dots are monsters, a pulsing red dot is a zone boss, green dots are other players, turquoise dots are the player's party, gold diamonds are the townspeople, pale diamonds are your loot, and blue rings are gates. Gates out of range wait on the rim. The large map lets clicks through, so the fight can go on beneath it.
- **The camera** sits close and low, at the same fixed angle.
- **Haven** is a green town on a hazy afternoon: thick grass between paving of rounded stones, garden fences with flowers, street lamps, trees and hay carts, with leaves on the wind and a flock of birds now and then. The title and hero screens keep the night. Whatever stands between the camera and the hero, be it leaves, a roof or a lamp post, opens up so that it never hides them.
- **Forged gear** from +7 up turns to liquid chrome in the colour of the set, with bright bands that slide over it as the hero turns. From +9 it runs to gold. Exalted pieces wear a film like oil on water. Each worn piece is lit on its own.
- **Names** of heroes, townspeople and things on the ground stand on dark strips. Names of things that lie close together step aside for each other.
- **Walls and fences:** a hero who walks into one now takes the shortest way round it. Before, a goal straight behind a wall could leave them stuck in front of it.

## Music

- **Original.** The pieces (the title and one for each place) were written for this game. Nothing is quoted or transcribed from MU Online, whose soundtrack is under copyright.
- **Written as notes, played live.** `src/music.ts` holds each piece as melody lines and one chord a bar. Harp and lute are modelled strings, drums and bells are computed once, and the rest is oscillators through a shared hall reverb. No audio is downloaded.
- **When it plays.** It starts with the first click or tap, because browsers block sound before that. It cross-fades between places, loops, and pauses in a hidden tab. The music switch is separate from the sound switch; turning sound off silences both.
- **Phones** use fewer oscillators for each note and a shorter reverb.

## Accounts and payments

- Passwords use PBKDF2-SHA-256 with a random salt and 100,000 iterations, the most the Workers runtime allows. Hashing may exceed the CPU limit of the Workers free plan, so use the paid plan for real sign-ups.
- The session is a signed JWT in an `HttpOnly` cookie.
- A guest account becomes a full account in place and keeps its heroes and shards.
- A payment is credited only by a signed webhook, once per transaction, and only if the amount collected covers the bundle price.

## Rendering

Four files hold what code alone did badly: human bodies, faces, a skeleton and scanned objects (`public/models/`, 2.7 MB, all CC0, see `art/README.md`). The rest is made in code at start-up.

- **Light.** The scene is drawn in high dynamic range, then bloom and a film-style grade are applied (`gfx/post.ts`). Each zone has its own moon, sky, mist and reflection map. Fires cast real light near the player, and the glow of every other fire is baked into one floor-plan texture (`gfx/shading.ts`).
- **Surfaces.** Stone, wood, bark, earth and iron are small shader recipes that the GPU renders once into tiling colour, relief, roughness and cavity maps (`gfx/surfaces.ts`). The ground blends two of them by height, with worn paths, damp patches and contact shadows (`gfx/ground.ts`).
- **Grass** is one carpet of about 15,000 small cards (5,000 on touch) that wraps around whoever the camera follows (`lawn` in `gfx/nature.ts`). Each card looks up what lies beneath it, so paths and floors stay bare, and the cost is the same in any zone: one draw call.
- **The later lands** have builders of their own (`gfx/lands.ts`, `gfx/sea.ts`, `gfx/desert.ts`, `gfx/grove.ts`, `gfx/gaol.ts`, `gfx/heaven.ts`). Thalmere throws a moving net of light on everything that is lit, and its kelp, shafts of light and shoals of fish are moved by the GPU. The walls of the Barrowdeep are split by chamber, so only those in view are drawn. Monsters with other than two legs have skeletons and gaits of their own (`gfx/beasts.ts`, `gfx/wilds.ts`, `gfx/gaits.ts`). The clouds of the Firmament are one rolling sheet that follows the hero and thins out where there is marble to stand on. Heroes hover there instead of walking.
- **Characters.** People, and monsters shaped like people, are one human mesh in nine builds, from an old warlock to a goblin (`gfx/figures.ts`). Each build carries a table of how far out its surface lies, and every plate, robe and strap is cut to that table (`gfx/forge.ts`, `gfx/armoury.ts`, `gfx/helms.ts`, `gfx/tailor.ts`), so armour fits whoever wears it. Beasts are still sculpted from blended shapes (`gfx/sculpt.ts`) and get fur, scales or feathers on top. A figure is one skinned mesh with one material, so it costs one draw call plus its shadow.
- **The Ranger is a woman** and the Riftblade wears no helmet, so that the four classes can be told apart from afar. Nobody is ever shown undressed: a hero without gear wears linen.
- **Scanned objects** (`gfx/things.ts`) are used as they are for barrels, crates, trunks and doors, and as raw material for others: a golem is made of real rock, a brute wears a real bull's skull.
- **Gold** is a switch in the shader of a figure (`uGild` in `gfx/rig.ts`), not another model, so a gilded monster costs the same to draw as a plain one.
- **Items and interface.** Bag icons, dropped gear, window frames, slot rims and the orb settings are rendered from those same models (`gfx/relics.ts`). Icons are painted a few at a time while the title screen is up.
- **Skill effects** are made of a few pooled parts, such as rings, flames, falling rock, ice and mist, each with its own small shader (`gfx/fx.ts`). `gfx/spells.ts` puts them together for every skill.
- **Speed.** About once a second the median frame time is checked. If it runs long, the resolution drops first, then bloom, then half the grass, then shadows, then resolution once more. The ground is drawn after what stands on it, so hidden ground is never shaded. Trees, rocks and grass are split into 26 m squares so only the visible ones are drawn. Touch devices use smaller textures, coarser models, fewer lights and less grass. Bodies are thinned there by merging nearby corners (`fewer` in `gfx/figures.ts`).
- Measured with 3 heroes and 10 monsters in view, counting the shadow pass: about 160 draw calls and 0.9 million triangles in the Ashen Plains on desktop, 130 and 0.5 million on touch. The grass carpet, fences and lamps came later and add about 0.03 million triangles in the Ashen Plains and 0.08 million in Haven, with at most five more draw calls. In the later lands the same count gives 75 to 180 draw calls, with 0.8 to 1.5 million triangles on desktop and 0.5 to 0.9 million on touch. The upper figures come from ten Chainbound Knights at once, who are among the heaviest monsters. With the human bodies and fitted armour a frame costs about a fifth more on touch than before: 0.64 million triangles in the Ashen Plains, and 1.0 million with ten Chainbound Knights in the Barrowdeep. On desktop these are 1.1 and 2.3 million. Frame rate has not been measured on real hardware, because the build machine has no GPU. Each frame does clearly more pixel work than the first version did, so check a mid-range phone first.

## Database

- `vaelmoor-db` was created in Eastern Europe (`EEUR`) and holds the schema of `0001_init.sql` to `0006_rivalry.sql`, all but the first applied on 26 December 2026. The fifth adds the column that counts the points a hero has eaten, and the sixth is described below. All are recorded in `d1_migrations`, so `npm run db:migrate:remote` will not apply them twice. Any other database needs all six before this version goes live, or no hero can be loaded.
- `0002_gear.sql` adds the options of items and the `kit` mark on heroes. It only adds columns, so the release before it keeps working on the new schema. The other way round does not work.
- `0004_growth.sql` adds the calling, the trials passed and the lasting points of a hero (`calling`, `trial`, `boon`). It only adds columns too. `class` was created with a list of three classes, and changing that list would mean rebuilding a table that others refer to. So a Riftblade is stored as a knight with `calling = 'riftblade'`, and `asHero` in `worker/characters.ts` puts the right class back on every row it reads.
- `0003_skills.sql` adds the learned skills and the bar to heroes. It only adds columns too. Heroes from before start with the three skills they had, in the same places.
- `0006_rivalry.sql` adds the infamy of a hero (`infamy`) and two tables, `guilds` and `guild_members`. It changes nothing that exists, so the release before it keeps working on the new schema. The other way round does not work: every hero is read with their guild, so entering the game would fail.
- Pieces that take several squares needed no migration. `slot` now means the top-left square, and `bag_rows` still counts from 4, with 4 more rows added in code (`BAG_EXTRA_ROWS`).
- Bags filled before pieces had sizes are packed again the first time they are read. If everything no longer fits, the rest goes into shaded rows below the bag. Those pieces can be worn, sold, stored or moved up, and nothing is deleted.
