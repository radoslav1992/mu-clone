import { GUILD_FEE, GUILD_LEVEL, MARK_S, FORFEIT, PURSE_MS, RANK, RIVAL_LEVEL, STANDING, STANDING_COLOR, WAR, WRATH_MS, guildCap, isCrest, isGuildName, purse, type Rank } from '../../shared/rivalry';
import { BALL } from '../../shared/ball';
import type { BallView, ClientMsg, GuildMember, GuildView } from '../../shared/protocol';
import { className } from '../../shared/trials';
import { ZONES } from '../../shared/world';
import type { Actor } from '../gfx/actor';
import { store } from '../state';
import { Painter, crestImg } from './crest';
import { clock, h, num } from './dom';

export interface HallHooks {
  button(label: string, fn: () => void, o?: { gold?: boolean; off?: boolean; k?: string; cls?: string }): HTMLElement;
  tabs(names: [id: string, label: string][]): HTMLElement;
  tab(): string;
  render(): void;
  toast(text: string, tone?: 'good' | 'bad' | 'rare'): void;
  send(m: ClientMsg): void;
  players(): Actor[];
  /** The hero's number in this land. */
  me(): number;
  /** Writes a new guild into the book, and says whether that worked. */
  found(name: string, crest: string): Promise<boolean>;
}

/** The guild window, at Ysolde Marrick's desk and anywhere else, and what the Pitmaster has to say. */
export class GuildHall {
  /** Whose row is open, with what can be done about them. */
  private member = '';
  /** What the player is being asked to confirm. */
  private sure = '';
  private foe = '';
  private form: { el: HTMLElement; name: HTMLInputElement; paint: Painter; count: () => void } | null = null;
  private recrest: { from: string; paint: Painter } | null = null;
  constructor(private at: HallHooks) {}

  opened() { this.member = this.sure = ''; this.recrest = null; }
  /** A form that is being filled in stays as it is. Only the price is counted again. */
  keep(body: HTMLElement | null) {
    if (store.guild || !this.form || !body?.contains(this.form.el) || !this.desk) return false;
    this.form.count();
    return true;
  }
  /** Brings the clock of a war up to date without drawing the window again. */
  tick(root: HTMLElement) {
    const el = root.querySelector('[data-war]'), w = store.guild?.war;
    if (el && w) el.textContent = this.left(w.until);
    const ball = root.querySelector('[data-ball]');
    if (ball && store.ball) ball.textContent = this.course(store.ball);
  }
  private left(until: number) { return `${clock(Math.max(0, until - store.serverNow()))} left`; }
  private get desk() { return ZONES[store.zone].npcs.some((n) => n.id === 'guild'); }
  private get old() { return Math.max(store.character?.level ?? 0, store.me?.lv ?? 0) >= GUILD_LEVEL || (store.character?.resets ?? 0) > 0; }

  // ================================================================ without a guild

  private founding(): Node[] {
    const about = h('p', null, 'A guild shares a crest over its heads, a chat that reaches every land, and its wars. Its members never hurt each other.');
    if (!this.desk) { this.form = null; return [about, h('p', null, 'You are not in a guild. Ysolde Marrick writes new ones into the rolls at her desk in Haven Citadel, and officers of a guild can invite you wherever you meet.')]; }
    if (!this.old) { this.form = null; return [about, h('p', null, `You can found a guild from level ${GUILD_LEVEL} on, for ${num(GUILD_FEE)} gold. Until then, an officer of a guild can invite you wherever you meet.`)]; }
    if (this.form) { this.form.count(); return [about, this.form.el]; }
    const name = h('input', { type: 'text', maxlength: 16, autocomplete: 'off', 'data-k': 'guild-name' }), paint = new Painter(), err = h('p', { class: 'bad', role: 'alert' });
    const fee = h('p', { class: 'dim' }), go = h('button', { type: 'submit', class: 'btn gold wide' }, `Found the guild for ${num(GUILD_FEE)} gold`);
    let busy = false;
    const count = () => { const gold = store.me?.gold ?? store.character?.gold ?? 0; go.disabled = busy || gold < GUILD_FEE; fee.textContent = gold < GUILD_FEE ? `You carry ${num(gold)} gold, which is ${num(GUILD_FEE - gold)} too little.` : `You carry ${num(gold)} gold.`; };
    name.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    const el = h('form', { class: 'cred founding' }, h('label', null, 'Name', name, h('small', null, '3 to 16 letters, digits and spaces')), h('div', null, 'Crest', paint.el), err, fee, go);
    el.addEventListener('submit', async (e) => {
      e.preventDefault();
      const n = name.value.trim().replace(/ +/g, ' ');
      err.textContent = !isGuildName(n) ? 'Guild names are 3 to 16 letters, digits and spaces, starting with a letter.' : !isCrest(paint.crest) ? 'Paint a crest first.' : '';
      if (err.textContent) return;
      busy = true;
      count();
      const ok = await this.at.found(n, paint.crest);
      busy = false;
      count();
      if (ok) { this.form = null; this.at.toast(`${n} is founded, and you are its master.`, 'rare'); }
    });
    this.form = { el, name, paint, count };
    count();
    return [about, el];
  }

  // ================================================================ in a guild

  view(): Node[] {
    const g = store.guild;
    if (!g) return this.founding();
    this.form = null;
    const me = g.m.find((m) => m.n === store.character?.name), rank = me?.r ?? 0;
    const tabs = this.at.tabs([['roll', 'Members'], ['war', g.war || rank !== 2 ? 'War' : 'Declare war'], ...(rank === 2 ? [['crest', 'Crest'] as [string, string]] : [])]), tab = this.at.tab();
    const fought = g.won + g.lost;
    return [
      h('div', { class: 'house' }, crestImg(g.crest, 64, g.name), h('div', null, h('strong', null, g.name), h('span', null, `${g.m.length} of ${g.cap} places taken, ${g.m.filter((m) => m.z).length} here now`), h('span', { class: 'dim' }, `${fought ? `${g.won} ${g.won === 1 ? 'war' : 'wars'} won, ${g.lost} lost` : 'No wars yet'}${g.ball.won + g.ball.lost ? `. ${g.ball.won} at hollowball, ${g.ball.lost} lost` : ''}`))),
      tabs, ...(tab === 'war' ? this.war(g, rank) : tab === 'crest' ? this.crest(g) : this.roll(g, rank)),
    ];
  }

  private roll(g: GuildView, rank: Rank): Node[] {
    const me = store.character?.name, b = this.at.button, tell = (m: ClientMsg) => { this.sure = ''; this.at.send(m); };
    const place = (m: GuildMember) => (m.n === me ? 'you' : m.z === store.zone ? 'here' : m.z ? `in ${ZONES[m.z].name}` : 'away');
    const row = (m: GuildMember) => {
      const mine = m.n !== me && rank > m.r, open = mine && this.member === m.n, sure = this.sure === `hand-${m.n}`;
      const text = h('div', null, h('b', null, m.n), h('small', null, `${RANK[m.r]}, level ${m.l} ${className(m.c, m.g)}, ${place(m)}`));
      return h('li', { class: `${m.z ? '' : 'away'}${open ? ' open' : ''}` }, text,
        mine && b(open ? 'Close' : 'Manage', () => { this.member = open ? '' : m.n; this.sure = ''; this.at.render(); }, { k: `more-${m.n}` }),
        open && h('div', { class: 'deeds' },
          sure ? [h('p', null, `${m.n} becomes the master, and you an officer.`), b('Keep the guild', () => { this.sure = ''; this.at.render(); }), b('Hand it over', () => tell({ t: 'guild', do: 'rank', n: m.n, r: 2 }), { gold: true })]
            : [rank === 2 && b(m.r ? 'Make a member' : 'Make an officer', () => tell({ t: 'guild', do: 'rank', n: m.n, r: m.r ? 0 : 1 })), rank === 2 && b('Hand over the guild', () => { this.sure = `hand-${m.n}`; this.at.render(); }), b('Remove', () => tell({ t: 'guild', do: 'remove', n: m.n }), { k: `out-${m.n}` })]));
    };
    const near = this.at.players().filter((a) => !a.hero!.gd), room = g.m.length < g.cap, end = rank === 2 ? 'disband' : 'leave';
    return ([
      h('ul', { class: 'folk roll' }, g.m.map(row)),
      rank > 0 && room && h('h3', null, 'Players here without a guild'),
      rank > 0 && room && (near.length ? h('ul', { class: 'folk' }, near.map((a) => h('li', null, h('div', null, h('b', null, a.name), h('small', null, `Level ${a.level} ${className(a.hero!.c, a.hero!.a.g)}`)), b('Invite', () => this.at.send({ t: 'ask', k: 'guild', id: a.id }), { gold: true, k: `join-${a.name}` }))))
        : h('p', { class: 'dim' }, 'Nobody. Officers and the master can invite players they meet in any land.')),
      !room && h('p', { class: 'dim' }, `The guild is full. It holds ${guildCap(0)}, and one more for every ten levels of its master.`),
      this.sure === end
        ? h('div', { class: 'row' }, h('span', null, rank === 2 ? `${g.name} and its crest will be gone.` : `You will leave ${g.name}.`), b('Stay', () => { this.sure = ''; this.at.render(); }), b(rank === 2 ? 'Disband it' : 'Leave it', () => tell({ t: 'guild', do: end }), { gold: true }))
        : b(rank === 2 ? 'Disband the guild' : 'Leave the guild', () => { this.sure = end; this.at.render(); }, { cls: 'wide', k: 'end' }),
    ] as (Node | false)[]).filter((n): n is Node => !!n);
  }

  private war(g: GuildView, rank: Rank): Node[] {
    const b = this.at.button, w = g.war;
    const rules = h('p', { class: 'dim' }, `Bringing down a member of the other guild is worth ${WAR.worth[0]} point, an officer ${WAR.worth[1]} and the master ${WAR.worth[2]}. The first to ${WAR.points} wins, or whoever is ahead after ${WAR.ms / 60_000} minutes. Nobody becomes an outlaw over it, and towns stay safe.`);
    if (w) {
      const side = (name: string, crest: string, n: number) => h('div', null, crestImg(crest, 72, name), h('b', null, name), h('strong', null, n));
      return [h('div', { class: 'field' }, side(g.name, g.crest, w.mine), h('span', { 'data-war': '' }, this.left(w.until)), side(w.n, w.crest, w.theirs)), rules,
        ...(rank !== 2 ? [] : this.sure === 'yield'
          ? [h('div', { class: 'row' }, h('span', null, `${w.n} will win the war.`), b('Fight on', () => { this.sure = ''; this.at.render(); }), b('Give up', () => { this.sure = ''; this.at.send({ t: 'guild', do: 'yield' }); }, { gold: true, k: 'yield' }))]
          : [b('Give up the war', () => { this.sure = 'yield'; this.at.render(); }, { cls: 'wide' })])];
    }
    if (rank !== 2) return [rules, h('p', null, `Only ${g.m.find((m) => m.r === 2)?.n ?? 'the master'} can declare war.`)];
    const name = h('input', { type: 'text', maxlength: 16, autocomplete: 'off', value: this.foe, 'data-k': 'foe' });
    name.addEventListener('input', () => { this.foe = name.value; });
    name.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    const form = h('form', { class: 'cred' }, h('label', null, 'Name of the other guild', name, h('small', null, `Its master has to be in the game, and has ${WAR.askMs / 1000} seconds to answer.`)), h('button', { type: 'submit', class: 'btn gold wide' }, 'Declare war'));
    form.addEventListener('submit', (e) => { e.preventDefault(); const n = this.foe.trim().replace(/ +/g, ' '); if (!isGuildName(n)) return this.at.toast('Write the name of a guild first.', 'bad'); this.at.send({ t: 'guild', do: 'war', n }); });
    return [rules, form];
  }

  private crest(g: GuildView): Node[] {
    if (this.recrest?.from !== g.crest) this.recrest = { from: g.crest, paint: new Painter(g.crest) };
    const { paint } = this.recrest!;
    return [paint.el, this.at.button('Fly this crest', () => {
      if (!isCrest(paint.crest)) return this.at.toast('Paint a crest first.', 'bad');
      if (paint.crest === g.crest) return this.at.toast('That is your crest already.');
      this.at.send({ t: 'guild', do: 'crest', crest: paint.crest });
      this.at.toast(`${g.name} flies a new crest.`);
    }, { gold: true, cls: 'wide' })];
  }

  // ================================================================ the pitmaster

  pit(level: number): Node[] {
    const tabs = this.at.tabs([['ball', 'Hollowball'], ['law', 'Fights and the law']]);
    return [tabs, ...(this.at.tab() === 'law' ? this.law(level) : this.game(level))];
  }
  /** What can be done about a game of hollowball, by this hero and now. */
  private game(level: number): Node[] {
    const g = store.guild, v = store.ball, b = this.at.button, go = (what: Extract<ClientMsg, { t: 'ball' }>['do']) => () => this.at.send({ t: 'ball', do: what });
    const chief = (g?.m.find((m) => m.n === store.character?.name)?.r ?? 0) >= BALL.rank, mine = v && g ? v.a.findIndex((t) => t && !t.house && t.n === g.name) : -1, on = mine >= 0 && v!.a[mine]!.m.includes(this.at.me());
    const rules = h('p', null, `Two guilds, one ball, and my west and east gates for goals. The first side with ${BALL.goals} goals wins, or whoever is ahead after ${BALL.ms / 60_000} minutes. You may knock the others down, and nobody holds it against you.`);
    const pay = h('p', { class: 'dim' }, `Winners get ${num(purse(level) * BALL.purses[0])} gold at your level, losers ${num(purse(level) * BALL.purses[2])}, once a game has gone on for ${BALL.fullMs / 60_000} minutes. You have to have kicked the ball.`);
    const side = (t: BallView['a'][1], n: number) => h('div', null, t ? crestImg(t.crest, 56, t.n) : h('i', { class: 'none', 'aria-hidden': 'true' }), h('b', null, t?.n ?? 'Nobody yet'), v!.p === 'call' || v!.p === 'gather' ? h('small', null, t ? `${t.m.length} ready to play` : '') : h('strong', null, n));
    const board = v && h('div', { class: 'field' }, side(v.a[0], v.s[0]), h('span', { 'data-ball': '' }, this.course(v)), side(v.a[1], v.s[1]));
    const acts: (Node | false)[] = !g ? [h('p', null, 'Hollowball is played by guilds, and you are not in one. Watch from the rail for now.')]
      : !v ? (chief ? [b(`Call a game for ${g.name}`, go('call'), { gold: true, cls: 'wide', k: 'call' }), h('p', { class: 'dim' }, `Any guild in the arena has ${BALL.callMs / 1000} seconds to answer. If none does, my Ringhands play you.`)]
        : [h('p', null, `An officer of ${g.name} has to call the game.`)])
      : mine >= 0 ? [
        v.p !== 'over' && (on ? b('Give up your place', go('leave'), { cls: 'wide', k: 'bench' }) : b(`Play for ${g.name}`, go('join'), { gold: true, cls: 'wide', k: 'join' })),
        chief && v.p === 'call' && b('Play the Ringhands now', go('house'), { cls: 'wide', k: 'house' })]
      : v.p === 'call' ? [chief ? b(`Take it up for ${g.name}`, go('meet'), { gold: true, cls: 'wide', k: 'meet' }) : h('p', null, `An officer of ${g.name} can take this up.`)]
      : [h('p', null, 'Your guild can call the next game when this one is over.')];
    return [rules, board, ...acts, pay].filter((n): n is Node => !!n);
  }
  private course(v: BallView) {
    const left = clock(Math.max(0, v.u - store.serverNow()));
    return v.p === 'call' ? `${left} to answer` : v.p === 'gather' ? `Begins in ${left}` : v.p === 'over' ? 'Over' : v.p === 'on' ? `${left} left` : 'On now';
  }

  private law(level: number): Node[] {
    const law = (s: 1 | 2 | 3, text: string) => h('div', null, h('dt', { style: `color:${STANDING_COLOR[s]}` }, STANDING[s]), h('dd', null, text));
    const lose = (s: 1 | 2 | 3) => `${Math.round(FORFEIT[s].gold * 100)}% of the gold carried${FORFEIT[s].piece ? `, and ${FORFEIT[s].piece === 0.5 ? 'every second' : 'every fourth'} time a piece out of the bag` : ''}`;
    return [
      h('p', null, 'Inside my rail anyone may strike anyone, and nobody asks who started it. Outside it nobody may. You lose nothing down there but your pride.'),
      h('p', null, `Bring somebody down and the crowd throws you gold: ${num(purse(level))} for a hero of your own level, more for a better one. They pay for the same loser once in ${PURSE_MS / 1000} seconds.`),
      h('h3', null, 'Beyond my gates'),
      h('p', null, `From level ${RIVAL_LEVEL} on, heroes can fight each other anywhere outside the towns. Strike somebody who did nothing to you and anyone may strike you for ${WRATH_MS / 1000} seconds. Kill them and it stays with you, longer with every one:`),
      h('dl', { class: 'law' }, law(1, `One innocent. If you fall you lose ${lose(1)}.`), law(2, `Two or three. You lose ${lose(2)}.`), law(3, `Four or more. You lose ${lose(3)}.`)),
      h('p', { class: 'dim' }, `Each one is forgotten after ${MARK_S / 60} minutes in the wilds, and sooner if you hunt monsters there. Duels, the pit and guild wars never count.`),
    ];
  }
}
