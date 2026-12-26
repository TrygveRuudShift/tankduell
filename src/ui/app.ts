/** The application: which screen is up, who is playing with whom, and the match that is running. */
import { useEffect, useReducer } from 'preact/hooks';
import { audio } from '../audio/audio.ts';
import { CRITTER, CRITTERS } from '../data/critters.ts';
import { MAPS } from '../data/maps.ts';
import { MISSION, MISSIONS, type Line } from '../data/missions.ts';
import { MODE, OPTIONS, VERSUS } from '../data/modes.ts';
import { UNITS } from '../data/units.ts';
import { WEAPONS } from '../data/weapons.ts';
import { dailyChoice, rulesFor, type MatchChoice } from '../game/config.ts';
import { predictMove } from '../game/predict.ts';
import { cleanName, keep, loadSave, save, settle, slotFor, type Payout, type Profile } from '../game/progress.ts';
import type { Report } from '../game/report.ts';
import { Session } from '../game/session.ts';
import { Tutor } from '../game/tutor.ts';
import { Controls, type Action } from '../input/controls.ts';
import { lanInfo, lanRoom, type LanInfo } from '../net/lan.ts';
import { Link } from '../net/link.ts';
import type { LobbyMsg, Tagged } from '../net/peer.ts';
import { Gfx } from '../render/gfx.ts';
import { Stage } from '../render/stage.ts';
import { GameView } from '../render/view.ts';
import type { Ev, ModeId, MutatorId, Rules, SlotConfig } from '../sim/types.ts';
import type { World } from '../sim/world.ts';

export type Screen = 'title' | 'home' | 'versus' | 'campaign' | 'stand' | 'garage' | 'together' | 'settings' | 'trophies' | 'match';
export type Sheet = 'partner' | 'pause' | 'arsenal' | 'settings' | 'emote' | 'help' | 'leave';
export type PartyKind = 'none' | 'local' | 'bot' | 'net';
export interface Toast { id: number; text: string; icon?: string; act?: { label: string; run: () => void }; /** Stays until used, dismissed or out of date. */ keep?: boolean }
export interface Banner { id: number; text: string; sub: string; color: string }
export interface Talk { lines: Line[]; i: number; hold: boolean; until: number; done?: () => void }

export const today = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const BOT_NAMES: Record<string, string> = Object.fromEntries(CRITTERS.map(c => [c.id, c.name]));
export const BOT_LEVELS = ['Easy', 'Normal', 'Hard', 'Ruthless'];
const pick = <T>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)];
/** Internet play is loaded when somebody asks for it. */
const online = (): Promise<Pick<typeof import('../net/online.ts'), 'hostOnline' | 'joinOnline'>> => (import.meta.env.VITE_PAGE ? import('../net/page.ts') : import('../net/online.ts')).catch(() => { throw new Error(navigator.onLine ? 'Online play could not be loaded. Reload the page and try again.' : 'This device is offline. Check the connection and try again.'); });
const COOP: ModeId[] = ['mission', 'horde', 'tutorial'];
const TIPS = [
  'Drag further from your tank for more power.', 'Crates float down between turns. Weapons, repairs or a full special.', 'Falling hurts. Blow the ground out from under someone.',
  'Your special charges when you deal damage, and when you take it.', 'You can still drive for a moment after firing. Use it.', 'Red barrels are a suggestion.', 'Water ends a round quickly. Push.', 'Rail Darts ignore the wind.',
  'Gadgets such as the shield and the jetpack do not end your turn.', 'A Boomerang hits from behind.', 'Land on a tank from above. It counts.', 'The faint line shows your last shot. Correct from it.', 'In Showdown, think about where they will be.',
];

export class App {
  screen: Screen = 'title';
  private trail: Screen[] = [];
  gfx!: Gfx; view!: GameView; stage!: Stage; controls!: Controls;
  session: Session | null = null;
  private attract: Session | null = null;
  party: PartyKind = 'none';
  botLevel = 2;
  botCritter = 'penguin';
  link = new Link(() => ({ id: this.netId, p: save.me, up: save.up, playing: !!this.session && this.session.stage !== 'over' }));
  sheet: Sheet | null = null;
  /** Where to go once a second player has been found. */
  private after: (() => void) | null = null;
  toasts: Toast[] = [];
  banner: Banner | null = null;
  private banners: Banner[] = [];
  private bannerT = 0;
  talk: Talk | null = null;
  curtain = false; tip = '';
  /** Match setup, remembered between visits. */
  vs = { mode: 'duel' as ModeId, map: 'random', mutators: [] as MutatorId[], team: false, rules: {} as Partial<Record<ModeId, Partial<Rules>>> };
  camp = { world: 0, mission: '1-1', hard: 1 };
  stand = { kind: 'endless' as 'endless' | 'rush' | 'daily', map: 'random', hard: 1, rules: {} as Partial<Rules> };
  payout: Payout | null = null;
  /** Results panel visible, after the outro lines. */
  results = false;
  again = { me: false, them: false };
  /** The guest asked the host for the next mission. */
  asked = false;
  ideas: Extract<LobbyMsg, { k: 'idea' }> | null = null;
  /** What the host has selected, shown to the guest. */
  hostSet: Extract<LobbyMsg, { k: 'set' }> | null = null;
  lan: LanInfo | null = null;
  /** Showdown on one device: the player who has just picked up the phone. */
  peek = -1;
  /** Freshly drawn weapons, highlighted until the next turn. */
  fresh = new Set<string>();
  tutor: Tutor | null = null;
  shopCart: Record<number, Record<string, number>> = {};
  shopFor = 0;
  waitT = 0;
  lastSec = -1;
  private subs = new Set<() => void>();
  private queued = false;
  private last = 0;
  private uid = 1;
  private muted = false;
  /** Set by the HUD: runs every frame and updates numbers without a re-render. */
  hudFrame: ((dt: number) => void) | null = null;

  // ------------------------------------------------------------ change notification
  watch(f: () => void): () => void { this.subs.add(f); return () => this.subs.delete(f); }
  bump(): void { if (this.queued) return; this.queued = true; queueMicrotask(() => { this.queued = false; for (const f of [...this.subs]) f(); }); }

  // ------------------------------------------------------------ start
  boot(world: HTMLElement, canvas: HTMLCanvasElement, labels: HTMLElement): void {
    loadSave();
    try { const o = JSON.parse(localStorage.getItem('tankduell.setup') ?? 'null'); if (o) { if (VERSUS.includes(o.vs?.mode)) Object.assign(this.vs, o.vs); if (MISSION[o.camp?.mission]) Object.assign(this.camp, o.camp); this.botLevel = o.bot ?? 2; } } catch { /* start fresh */ }
    this.gfx = new Gfx(canvas);
    this.view = new GameView(this.gfx, labels);
    this.view.hooks.say = (slot, text) => { const c = this.view.world?.s.players[slot]?.critter; if (c && this.screen === 'match') audio.voice(c, text); };
    this.stage = new Stage(this.view);
    const app = this;
    this.controls = new Controls(world, {
      get session() { return app.session; }, view: this.view, get opt() { return save.opt; }, get busy() { return app.busy; },
      act: a => this.act(a), aimed: () => this.bumpAim(), planMove: (d, j) => this.planMove(d, j),
      clicked: k => { if (k === 'menu') { audio.unlock(); audio.ui('tick'); return; } if (k === 'weapon' || k === 'no') audio.ui(k === 'no' ? 'no' : 'tick'); if (k === 'fire') this.remember(); this.seen(k); if (k === 'weapon') this.bump(); },
    });
    this.applyOptions();
    this.gfx.onTier = () => { this.view.rebuild(); };
    addEventListener('resize', () => this.resize()); this.resize();
    document.addEventListener('visibilitychange', () => { this.last = 0; if (document.hidden) keep(true); });
    addEventListener('pagehide', () => keep(true));
    const wake = (): void => { audio.unlock(); };
    for (const k of ['pointerdown', 'keydown', 'touchend']) addEventListener(k, wake, { capture: true, passive: true });
    this.link.onchange = () => this.bump();
    this.link.onlobby = m => this.lobby(m);
    this.link.onmatch = m => { if (this.session) this.session.receive(m); else if (m.k === 'snap') void this.rejoin(m); };
    this.link.onjoin = again => this.joined(again);
    this.link.onlost = () => { this.waitT = 0; this.session?.drop(); };
    this.startAttract();
    requestAnimationFrame(t => this.loop(t));
    void lanInfo(5).then(i => { this.lan = i; this.bump(); });
    const tag = (): string | undefined => /^#join-([a-z0-9]{4,5})$/i.exec(location.hash)?.[1], code = new URLSearchParams(location.search).get('join') ?? tag(), old = this.oldRoom();
    addEventListener('hashchange', () => { const c = tag(); if (c && !this.link.paired) { history.replaceState(null, '', location.pathname); this.enter(); void this.join(c); } });
    if (code) { history.replaceState(null, '', location.pathname); this.enter(); void this.join(code); }
    else if (old) { this.enter(); this.toast('You were in a room with a friend.', 'heart', { label: 'Go back in', run: () => { if (!old.host) void this.join(old.code); else { this.go('together'); void (old.via === 'lan' ? this.hostLan(old.code) : this.hostOnline(old.code)); } } }, true); }
  }
  private resize(): void {
    const w = innerWidth, h = innerHeight;
    this.gfx.resize(w, h);
    this.bump();
  }
  applyOptions(): void {
    const o = save.opt;
    this.view.calm = o.shake;
    audio.levels(this.muted ? { ...o, sfx: 0, music: 0, voice: 0 } : o);
    this.gfx.auto = o.quality === 'auto';
    if (o.quality !== 'auto' && this.gfx.tier !== o.quality) this.gfx.setTier(o.quality);
    keep(); this.bump();
  }

  private loop(t: number): void {
    requestAnimationFrame(n => this.loop(n));
    const ms = this.last ? t - this.last : 16.7;
    this.last = t;
    const dt = Math.min(0.1, ms / 1000);
    this.link.tick(dt);
    if (this.curtain && !this.session) { /* the scene is being swapped behind the curtain */ }
    this.controls.frame(dt);
    if (this.session) {
      this.session.frame(dt);
      this.matchFrame(dt);
      audio.frame(dt, this.session.world);
    } else if (this.stage.on) { this.stage.frame(); this.view.frame(dt, 1); audio.frame(dt, null); }
    else if (this.attract) { this.attract.frame(dt); audio.frame(dt, null); if (this.attract.stage === 'over') this.startAttract(); }
    audio.charge(this.session ? this.controls.charge : 0); audio.muffle(!!this.session && this.sheet !== null && !this.results);
    this.hudFrame?.(dt);
    if (!document.hidden && ms < 400) this.gfx.govern(ms);
  }

  // ------------------------------------------------------------ screens
  /** Bots fighting it out behind the logo. */
  private startAttract(): void {
    this.stage.leave();
    const [a, b] = [...CRITTERS].sort(() => Math.random() - 0.5), map = pick(MAPS.filter(m => ['apple', 'oak', 'sugar', 'troll', 'needle', 'luna'].includes(m.id))).id;
    const mk = (c: (typeof CRITTERS)[number], team: number): SlotConfig => ({ name: c.name, team, critter: c.id, paint: 'classic', hat: 'none', trail: 'smoke', ai: 4 });
    this.view.tags = false;
    this.attract = new Session({ choice: { mode: 'duel', map, rules: { rounds: 1, weapons: 'arsenal', turn: 15 }, mutators: [], seed: (Math.random() * 1e9) | 0, slots: [mk(a, 0), mk(b, 1)] }, local: [], host: true, peer: null, view: this.view, friend: false }).start();
  }
  /** Leaves the title screen. */
  enter(): void { if (this.screen !== 'title') return; this.screen = 'home'; this.trail = []; this.toStage(); audio.music('menu'); this.bump(); }
  private toStage(): void { this.attract = null; this.session = null; this.refreshStage(); }
  /** The partner standing next to us, if any. */
  get pal(): Profile | null { return this.party === 'local' ? save.pal : this.party === 'bot' ? { name: BOT_NAMES[this.botCritter] ?? 'Bot', critter: this.botCritter, paint: 'classic', hat: 'none', trail: 'smoke' } : this.party === 'net' ? this.link.them?.p ?? null : null; }
  refreshStage(): void { if (this.session || this.screen === 'title') return; this.stage.show(save.me, this.pal, 'meadow'); this.stage.set(this.screen === 'home' ? 'home' : this.screen === 'garage' ? 'garage' : 'back', this.garageWho); }
  garageWho = 0;
  go(s: Screen): void { this.trail.push(this.screen); this.screen = s; this.sheet = null; this.refreshStage(); this.tellSetup(); this.bump(); }
  back(): void { this.screen = this.trail.pop() ?? 'home'; if (this.screen === 'title' || this.screen === 'match') this.screen = 'home'; this.sheet = null; this.refreshStage(); this.bump(); }
  /** Opens something that needs two players, finding the second one first if necessary. */
  need(run: () => void): void { if (this.party !== 'none') { run(); return; } this.after = run; this.sheet = 'partner'; this.bump(); }
  setParty(k: PartyKind): void {
    this.toasts = this.toasts.filter(t => !t.keep);
    if (k !== 'net' && this.link.status !== 'off') this.link.close();
    this.party = k;
    if (k === 'bot') { const l = CRITTERS.filter(c => c.id !== save.me.critter); this.botCritter = pick(l).id; }
    if (k === 'local' && save.pal.critter === save.me.critter) save.pal.critter = pick(CRITTERS.filter(c => c.id !== save.me.critter)).id;
    this.sheet = null;
    this.refreshStage(); keep();
    const f = this.after; this.after = null;
    if (f && k !== 'none') f(); else this.bump();
  }
  open(s: Sheet | null): void { this.sheet = s; if (s !== 'partner') this.after = null; if (this.session && !this.session.net) this.session.paused = s === 'pause' || s === 'settings' || s === 'help' || s === 'leave'; this.bump(); }

  get busy(): boolean { return this.curtain || (!!this.sheet && this.sheet !== 'emote') || (!!this.talk && this.talk.hold) || this.results || this.peek >= 0 || (this.session?.stage ?? 'play') !== 'play' || ['perk', 'draft'].includes(this.session?.world.s.barrier?.kind ?? ''); }
  private act(a: Action): void {
    switch (a) {
      case 'back':
        if (this.sheet) this.open(null);
        else if (this.screen === 'match' && !this.results) this.open('pause');
        else if (this.screen !== 'match' && this.screen !== 'home' && this.screen !== 'title') this.back();
        break;
      case 'pause': this.open(this.sheet === 'pause' ? null : 'pause'); break;
      case 'confirm': if (this.screen === 'title') this.enter(); else if (this.talk) this.nextLine(); break;
      case 'arsenal': if (this.session?.actor) this.open(this.sheet === 'arsenal' ? null : 'arsenal'); break;
      case 'emote': this.open(this.sheet === 'emote' ? null : 'emote'); break;
      case 'camera': this.camera(); break;
      case 'lock': this.lock(); break;
      case 'mute': this.muted = !this.muted; this.applyOptions(); this.toast(this.muted ? 'Sound off' : 'Sound on'); break;
    }
  }
  camera(): void { const m = ['auto', 'self', 'all'] as const, c = this.view.cam; c.mode = m[(m.indexOf(c.mode) + 1) % 3]; this.view.rig.recenter(); this.toast(c.mode === 'auto' ? 'Camera: follow the action' : c.mode === 'self' ? 'Camera: close to the tank' : 'Camera: whole map'); }
  get isMuted(): boolean { return this.muted; }
  toggleMute(): void { this.act('mute'); }

  toast(text: string, icon?: string, action?: Toast['act'], keep = false): void { const t: Toast = { id: this.uid++, text, icon, act: action, keep }; this.toasts = [...this.toasts.filter(q => q.text !== text), t].slice(-3); if (!keep) setTimeout(() => { this.toasts = this.toasts.filter(q => q !== t); this.bump(); }, action ? 12000 : 2600); this.bump(); }
  dropToast(t: Toast): void { this.toasts = this.toasts.filter(q => q !== t); this.bump(); }
  say(text: string, sub = '', color = ''): void { this.banners.push({ id: this.uid++, text, sub, color }); if (this.banners.length > 3) this.banners.splice(1, 1); }

  /** Covers the screen while something heavy happens. */
  private async cover(work: () => void): Promise<void> {
    this.curtain = true; this.tip = pick(TIPS); this.bump();
    await new Promise(r => setTimeout(r, 380));
    await new Promise(r => requestAnimationFrame(() => r(0)));
    try { work(); } finally { await new Promise(r => setTimeout(r, 120)); this.curtain = false; this.last = 0; this.bump(); }
  }

  // ------------------------------------------------------------ setting up a match
  get mySlot(): number { return this.party === 'net' && !this.link.host ? 1 : 0; }
  /** Online guests can look around and suggest, but the host starts the match. */
  get guest(): boolean { return this.party === 'net' && !this.link.host; }
  rulesOf(m: ModeId): Rules { return rulesFor(m, this.vs.rules[m]); }
  setRule(m: ModeId, k: keyof Rules, v: number | string): void { (this.vs.rules[m] ??= {})[k] = v as never; this.keepSetup(); }
  keepSetup(): void { try { localStorage.setItem('tankduell.setup', JSON.stringify({ vs: this.vs, camp: this.camp, bot: this.botLevel })); } catch { /* fine */ } this.tellSetup(); this.bump(); }
  private slots(mode: ModeId): SlotConfig[] {
    const coop = COOP.includes(mode) && mode !== 'tutorial', up = (u: object): Partial<SlotConfig> => (coop ? { carry: { ammo: {}, money: 0, wins: 0, up: { ...u } as Record<string, number> } } : {});
    const me = { ...slotFor(save.me, 0), ...up(save.up) };
    if (mode === 'tutorial') return [me];
    const pal = this.pal, out = [me];
    if (pal) out.push({ ...slotFor(pal, coop || this.vs.team ? 0 : 1, this.party === 'bot' ? this.botLevel : 0), ...up(this.party === 'net' ? this.link.them!.up : save.up) });
    if (!coop && this.vs.team) { const used = out.map(s => s.critter), l = CRITTERS.filter(c => !used.includes(c.id)).sort(() => Math.random() - 0.5); for (let i = 0; i < 2; i++) out.push(slotFor({ name: l[i].name, critter: l[i].id, paint: pick(['camo', 'rust', 'tiger', 'checker']), hat: pick(['none', 'helmet', 'viking', 'pirate']), trail: 'smoke' }, 1, this.botLevel)); }
    // Two players with the same name would be confusing in every label.
    if (out[1] && out[0].name === out[1].name) out[1].name = `${out[1].name.slice(0, 12)} 2`;
    return out;
  }
  versusChoice(): Omit<MatchChoice, 'slots'> { const m = this.vs.mode, no = MODE[m].noMutators ?? []; return { mode: m, map: this.vs.map, rules: { ...this.vs.rules[m] }, mutators: this.vs.mutators.filter(k => !no.includes(k)), seed: this.seed() }; }
  private seed(): number { return (Math.random() * 0x7fffffff) | 0; }
  startVersus(): void { this.need(() => this.launch(this.versusChoice())); }
  /** Picks a random mode, map and one mutator. For when nobody can decide. */
  surprise(): void {
    const m = pick(VERSUS), no = MODE[m].noMutators ?? [];
    this.vs.mode = m; this.vs.map = 'random';
    this.vs.mutators = Math.random() < 0.6 ? [pick((['lowgrav', 'giant', 'bouncy', 'vampire', 'night', 'barrels', 'swap', 'gale', 'crates', 'ice', 'meteor', 'jumpy', 'tiny', 'bighead'] as MutatorId[]).filter(k => !no.includes(k)))] : [];
    this.keepSetup();
  }
  startMission(id: string): void { this.camp.mission = id; this.keepSetup(); this.launch({ mode: 'mission', map: '', mission: id, hard: this.camp.hard, rules: {}, mutators: [], seed: this.seed() }); }
  startStand(): void {
    const s = this.stand;
    if (s.kind === 'daily') { this.launch(dailyChoice(today())); return; }
    this.launch({ mode: 'horde', map: s.map, hard: s.hard, bossRush: s.kind === 'rush', rules: s.kind === 'rush' ? { ...s.rules, crates: 3 } : s.rules, mutators: [], seed: this.seed() });
  }
  startTutorial(): void { this.launch({ mode: 'tutorial', map: '', rules: {}, mutators: [], seed: 7 }); }

  private launch(base: Omit<MatchChoice, 'slots'>): void {
    if (this.guest) { this.suggest(base); return; }
    if (this.curtain) return;
    const choice: MatchChoice = { ...base, slots: this.slots(base.mode) };
    if (this.party === 'net' && base.mode !== 'tutorial') this.link.send({ k: 'go', choice });
    void this.run(choice);
  }
  private suggest(b: Omit<MatchChoice, 'slots'>): void { this.link.send({ k: 'idea', mode: b.mode, map: b.map, mission: b.mission }); this.toast(`Suggested to ${this.link.them?.p.name ?? 'your friend'}`, 'heart'); }

  private async run(choice: MatchChoice, intro = true): Promise<void> {
    while (this.curtain) await new Promise(r => setTimeout(r, 60));
    try { await this.raise(choice, intro); }
    catch (e) { console.error(e); this.session = null; this.tutor = null; this.screen = 'home'; this.trail = []; this.refreshStage(); this.toast('That match could not start. Try another map or mode.', 'no'); }
  }
  private raise(choice: MatchChoice, intro: boolean): Promise<void> {
    return this.cover(() => {
      this.attract = null; this.stage.leave();
      const net = this.party === 'net' && choice.mode !== 'tutorial', local = net ? [this.mySlot] : choice.slots.map((s, i) => (s.ai ? -1 : i)).filter(i => i >= 0);
      if (this.screen !== 'match') this.trail.push(this.screen);
      this.screen = 'match'; this.sheet = null; this.payout = null; this.results = false; this.again = { me: false, them: false }; this.asked = false; this.ideas = null; this.talk = null; this.peek = -1; this.banners = []; this.banner = null; this.fresh.clear(); this.shopCart = {}; this.shopFor = local[0]; this.waitT = 0; this.recent = {}; this.betweenT = 0; this.planSeen = -1; this.planning = { slot: -1, mv: 0, jump: false, left: -1 };
      this.view.cam.mode = 'auto'; this.view.tags = true;
      this.session = new Session({ choice, local, host: !net || this.link.host, peer: net ? this.link.peer : null, view: this.view, friend: choice.mode !== 'tutorial' && (this.party === 'net' || this.party === 'local'), events: (e, w) => this.events(e, w), changed: () => this.changed(), finished: r => this.finished(r) });
      this.tutor = choice.mode === 'tutorial' ? new Tutor(this) : null;
      this.session.start();
      this.stats0 = 0;
      const m = choice.mission ? MISSION[choice.mission] : null;
      if (!intro) { /* straight back into the action */ }
      else if (m) { this.speak(m.intro, true, () => { if (this.session) this.session.hold = false; }); this.session.hold = true; }
      else this.say(choice.bossRush ? 'Boss Rush' : MODE[choice.mode].name, choice.bossRush ? 'Five bosses. No breaks.' : MODE[choice.mode].tag, MODE[choice.mode].color);
      audio.music(choice.mode === 'horde' ? (choice.bossRush ? 'boss' : this.session.world.s.cfg.map.theme) : this.session.world.s.cfg.map.theme);
      this.tutor?.begin();
    });
  }
  private stats0 = 0;

  // ------------------------------------------------------------ dialogue
  speak(lines: Line[], hold: boolean, done?: () => void): void { if (!lines.length) { done?.(); return; } this.talk = { lines, i: 0, hold, until: hold ? 0 : 5.5, done }; this.babble(); this.bump(); }
  private babble(): void { const l = this.talk?.lines[this.talk.i]; if (l) audio.voice(l.who === 'p1' || l.who === 'p2' ? this.critterOf(l.who) : l.who, l.text); }
  critterOf(who: string): string { const s = this.session?.choice.slots; return (who === 'p2' ? s?.[1]?.critter : s?.[0]?.critter) ?? (who === 'p2' ? (save.me.critter === 'bear' ? 'fox' : 'bear') : save.me.critter); }
  nextLine(): void { const t = this.talk; if (!t) return; audio.ui('tick'); if (++t.i >= t.lines.length) { this.talk = null; t.done?.(); } else { t.until = 5.5; this.babble(); } this.bump(); }
  skipTalk(): void { const t = this.talk; if (!t) return; this.talk = null; t.done?.(); this.bump(); }

  // ------------------------------------------------------------ while a match runs
  private changed(): void {
    const s = this.session;
    if (s) {
      if (s.planSlot !== this.planning.slot) this.planning = { slot: s.planSlot, mv: 0, jump: false, left: s.planSlot >= 0 && s.rules.turn > 0 ? s.rules.turn : -1 };
      // On a shared screen, Showdown plans are made one at a time behind a "pass the device" card.
      if (s.local.size > 1 && s.world.s.barrier?.kind === 'plan') { const p = s.planSlot; if (p >= 0 && p !== this.planSeen) this.peek = p; } else { this.peek = -1; this.planSeen = -1; }
      if (s.stage === 'between' && s.rules.weapons !== 'shop' && this.betweenT <= 0 && ![...s.local].every(k => s.ready.has(k))) this.betweenT = s.choice.mode === 'golf' ? 6 : 4.5;
    }
    this.bump();
  }
  planSeen = -1;
  betweenT = 0;
  /** The privacy card has been dismissed: this player is looking at the screen now. */
  ready(): void { this.planSeen = this.peek; this.peek = -1; this.bump(); }

  /** Showdown plan being made on this device. `left` is in seconds, -1 for no limit. */
  planning = { slot: -1, mv: 0, jump: false, left: -1 };
  private planAt = 0; private planDirty = false;
  planMove(d: number, jump: boolean): void {
    const p = this.planning;
    if (jump) { p.jump = !p.jump; audio.ui('tick'); }
    p.mv = Math.max(-1, Math.min(1, p.mv + d));
    this.planDirty = true;
    if (jump || !d) this.replan();
  }
  /** Shows where the planned move would end. */
  replan(): void { const s = this.session, p = this.planning; if (!s || s.planSlot < 0) return; const a = s.aim[s.planSlot]; if (a) a.from = predictMove(s.world, s.planSlot, Math.abs(p.mv) < 0.05 ? 0 : p.mv, p.jump ? 1 : 0); this.planAt = performance.now(); this.planDirty = false; this.bump(); }
  lock(): void {
    const s = this.session, p = this.planning; if (!s || s.planSlot < 0 || this.peek >= 0) return;
    const slot = s.planSlot, a = s.aim[slot];
    if (a) { a.from = null; this.view.aims.delete(a.id); }
    this.remember(); this.seen('plan'); audio.ui('lock');
    s.plan(slot, Math.abs(p.mv) < 0.05 ? 0 : p.mv, p.jump ? 1 : 0);
  }
  /** Weapons each player used lately, so big arsenals show the useful ones first. */
  recent: Record<number, string[]> = {};
  private remember(): void { const s = this.session, t = s?.actor, a = s?.cur; if (!t || !a || a.w.startsWith('u_')) return; this.recent[t.slot] = [a.w, ...(this.recent[t.slot] ?? []).filter(k => k !== a.w)].slice(0, 12); }

  nameOf(slot: number): string { return this.session?.world.s.players[slot]?.name ?? ''; }
  private who(slot: number): string { const s = this.session!; return s.net && s.local.has(slot) ? 'Your turn!' : `${this.nameOf(slot)}'s turn`; }
  private side(team: number): string { const s = this.session!, l = s.choice.slots.filter(k => k.team === team); return l.map(k => k.name).join(' and '); }

  private events(ev: readonly Ev[], w: World): void {
    const s = this.session!, R = this.view.rig;
    audio.events(ev, w, R.x, R.w);
    for (const e of ev) {
      this.tutor?.event(e);
      switch (e.e) {
        case 'turn': {
          if (e.slot < 0) { if (w.coop && !w.s.actors.some(id => UNITS[w.tank(id)?.unit ?? '']?.boss)) this.say("Robots' turn", '', '#5a4a6a'); break; }
          const mine = s.local.has(e.slot);
          if (mine) { this.fresh = new Set([...this.fresh].filter(k => k.startsWith(`${e.slot}:`))); if (save.opt.vibrate && s.net) navigator.vibrate?.(60); }
          if (w.s.players.length > 1 || w.s.turn < 2) this.say(this.who(e.slot), w.s.cfg.mode === 'golf' ? `Stroke ${(w.s.players[e.slot].score - (w.s.m[`base${e.slot}`] ?? 0)) + 1}` : '', this.view.slotColor(e.slot));
          break;
        }
        case 'draw': if (s.local.has(e.slot)) this.fresh.add(`${e.slot}:${e.w}`); break;
        case 'pick': if (s.local.has(e.slot) && e.v && WEAPONS[e.v]) this.fresh.add(`${e.slot}:${e.v}`); break;
        case 'sudden': this.say('The water is rising!', 'Find higher ground', '#2a7fc0'); break;
        case 'overtime': this.say('Overtime!', 'Next point wins', '#d5493f'); break;
        case 'frenzy': this.say('Double points!', 'Last two rounds', '#d8453c'); break;
        case 'flood': break;
        case 'meteors': this.say('Meteors!', 'Nobody is to blame', '#e2502f'); break;
        case 'shuffled': this.say('Musical chairs!', 'Everybody swapped places', '#7a5bd0'); break;
        case 'zone': if (w.s.turn > 1) this.say('The ring has moved', '', '#e6a21c'); break;
        case 'wave':
          if (e.say) { this.speak([e.say], false); break; }
          if (w.s.cfg.mode === 'mission') this.say('Reinforcements!', '', '#5a4a6a');
          else if (e.boss) { const b = w.s.tanks.find(t => UNITS[t.unit]?.boss && !t.dead); this.say(b?.name ?? 'Boss!', b ? UNITS[b.unit].blurb ?? '' : '', '#a81d1f'); audio.music('boss'); }
          else { this.say(`Wave ${e.n}`, '', '#7a5bd0'); if (e.n % 5 === 1) audio.music(w.s.cfg.map.theme); }
          break;
        case 'cleared': this.say('Wave cleared!', 'Pick an upgrade', '#62b93a'); break;
        case 'goal': this.say(e.own ? 'Own goal!' : 'GOAL!', `${w.s.score[0]} to ${w.s.score[1]}`, this.view.slotColor(s.choice.slots.findIndex(k => k.team === e.team))); break;
        case 'holed': this.say(e.strokes === 1 ? 'HOLE IN ONE!' : e.strokes < e.par ? 'Under par!' : `In ${e.strokes}`, this.nameOf(e.slot), this.view.slotColor(e.slot)); break;
        case 'promote': if (s.local.has(e.slot) || w.s.players.length < 3) this.toast(`${this.nameOf(e.slot)}: next up, ${WEAPONS[e.w]?.name ?? 'the final shell'}`, e.w); break;
        case 'objective': this.toast(`${e.n} of ${e.of} done`, 'check'); break;
        case 'over': this.ending(e.winner, e.reason, w); break;
      }
    }
  }
  private ending(winner: number, reason: string, w: World): void {
    const s = this.session!;
    if (w.coop) { if (s.choice.mode === 'tutorial') this.say('Dismissed!', 'Well driven', '#5aa9a0'); else this.say(winner === 0 ? (s.choice.bossRush ? 'All bosses beaten!' : 'Mission complete!') : s.choice.mode === 'horde' ? 'Overrun!' : 'Mission failed', winner === 0 ? '' : reason === 'overrun' ? `You held until wave ${w.s.m.wave}` : 'Give it another go', winner === 0 ? '#62b93a' : '#a81d1f'); }
    else if (s.choice.mode === 'golf') this.say('Hole complete', '', '#5aa9a0');
    else this.say(winner < 0 ? 'Draw!' : s.net ? (s.choice.slots[this.mySlot].team === winner ? 'You win!' : `${this.side(winner)} wins!`) : `${this.side(winner)} ${s.choice.slots.filter(k => k.team === winner).length > 1 ? 'win' : 'wins'}!`, '', winner < 0 ? '#5a6480' : this.view.slotColor(s.choice.slots.findIndex(k => k.team === winner)));
    const mine = s.choice.slots[this.mySlot].team;
    audio.music(null); audio.ui(winner === mine || (winner >= 0 && s.local.size > 1 && !w.coop) ? 'win' : winner < 0 ? 'draw' : 'lose');
  }

  private finished(r: Report): void {
    const s = this.session!, me = s.choice.slots[this.mySlot], other = s.choice.slots[1 - this.mySlot];
    const rival = this.party === 'net' && this.link.them ? { id: this.link.them.id.split('-')[0], name: this.link.them.p.name, critter: other?.critter ?? 'fox' } : this.party === 'local' && other ? { id: `local:${other.name}`, name: other.name, critter: other.critter } : undefined;
    void me;
    this.payout = settle(r, this.mySlot, rival);
    if (r.mode === 'tutorial') save.seen.camp = 1;
    if (r.mode === 'horde' && this.stand.kind === 'daily' && s.choice.mutators.length === 2 && r.wave) { const d = today(); if (save.best.daily !== d || r.wave > save.best.dailyWave) { save.best.daily = d; save.best.dailyWave = r.wave; } }
    keep(true);
    const show = (): void => { this.results = true; audio.ui(r.winner === me.team ? 'fanfare' : 'tap'); audio.music('menu'); this.bump(); };
    const m = r.mission && r.winner === 0 && MISSION[r.mission] ? MISSION[r.mission] : null;
    if (m) this.speak(m.outro, true, show); else show();
  }

  private matchFrame(dt: number): void {
    const s = this.session!;
    this.bannerT -= dt;
    if (this.bannerT <= 0 && (this.banner || this.banners.length)) { this.banner = this.banners.shift() ?? null; this.bannerT = this.banner ? 1.5 : 0; this.bump(); }
    if (this.talk && !this.talk.hold && (this.talk.until -= dt) <= 0) this.nextLine();
    if (this.betweenT > 0 && (this.betweenT -= dt) <= 0) this.nextRound();
    this.tutor?.frame(dt);
    const p = this.planning;
    if (s.planSlot >= 0 && this.peek < 0) {
      if (this.planDirty && performance.now() - this.planAt > 70) this.replan();
      if (p.left > 0 && !s.paused && (p.left -= dt) <= 0) { p.left = -1; this.lock(); }
    }
    const was = this.waitT;
    this.waitT = s.net && (s.lost || (s.waiting > 1.2 && s.world.s.phase !== 'barrier')) ? this.waitT + dt : 0;
    if ((was > 0) !== (this.waitT > 0) || (was < 10 && this.waitT >= 10)) this.bump();
  }
  private aimT = 0;
  /** Aim changes many times a second; the readouts update in the frame loop and the rest a few times a second. */
  private bumpAim(): void { const n = performance.now(); if (n - this.aimT > 200) { this.aimT = n; this.tutor?.aimed(); } }
  seen(k: string): void { if (k && !save.seen[k]) { save.seen[k] = 1; keep(); this.bump(); } }

  /** Everyone on this device is ready for the next round. */
  nextRound(): void { this.betweenT = 0; this.session?.next(this.shopCart); this.shopCart = {}; this.shopFor = [...this.session!.local][0]; }

  // ------------------------------------------------------------ after a match
  rematch(): void {
    const s = this.session; if (!s) return;
    if (this.party === 'net') { this.again.me = true; this.link.send({ k: 'again' }); if (this.link.host && this.again.them) this.relaunch(); this.bump(); return; }
    this.relaunch();
  }
  private relaunch(): void { const c = this.session!.choice; this.launch({ ...c, seed: c.mode === 'tutorial' ? c.seed : c.mode === 'horde' && this.stand.kind === 'daily' ? c.seed : this.seed() }); }
  get nextMission(): string | null { const id = this.session?.choice.mission; if (!id) return null; const i = MISSIONS.findIndex(m => m.id === id); return this.session!.report?.winner === 0 && MISSIONS[i + 1] ? MISSIONS[i + 1].id : null; }
  goNext(): void { const n = this.nextMission; if (!n) return; this.camp.world = MISSION[n].world; if (this.guest) { this.link.send({ k: 'idea', mode: 'mission', mission: n }); this.asked = true; this.bump(); return; } this.startMission(n); }
  /** Back to the menus. The party stays together. */
  quit(tell = true, sheet: Sheet | null = null): void {
    if (tell && this.party === 'net') this.link.send({ k: 'menu' });
    void this.cover(() => { const s = this.session; this.session = null; this.tutor = null; this.talk = null; this.results = false; this.sheet = sheet; this.banner = null; this.banners = []; this.peek = -1; void s; this.screen = this.trail.pop() ?? 'home'; if (this.screen === 'match' || this.screen === 'title') this.screen = 'home'; this.refreshStage(); audio.music('menu'); });
  }

  // ------------------------------------------------------------ playing on two devices
  private get card(): { id: string; name: string; critter: string } { return { id: this.netId, name: save.me.name, critter: save.me.critter }; }
  /** One id per tab, so two tabs in the same browser can play each other. It survives a reload. */
  private get netId(): string { try { const k = 'tankduell.tab', v = sessionStorage.getItem(k) ?? Math.random().toString(36).slice(2, 7); sessionStorage.setItem(k, v); return `${save.id}-${v}`; } catch { return save.id; } }
  async hostLan(code = ''): Promise<void> { await this.link.open('lan', () => lanRoom({ ...this.card, code, host: true }), false); this.noteRoom(); }
  async hostOnline(code = ''): Promise<void> { const me = this.card; await this.link.open('online', async () => (await online()).hostOnline(me, code), false); this.noteRoom(); }
  /** Remembers the room for a while, so a reloaded page can get back in. */
  private noteRoom(): void { try { const r = this.link.room; if (r) sessionStorage.setItem('tankduell.room', JSON.stringify({ code: r.code, host: r.host, via: this.link.via, t: Date.now() })); } catch { /* fine */ } }
  private oldRoom(): { code: string; host: boolean; via: string } | null { try { const o = JSON.parse(sessionStorage.getItem('tankduell.room') ?? 'null'); return o && Date.now() - o.t < 15 * 60_000 ? o : null; } catch { return null; } }
  private forgetRoom(): void { try { sessionStorage.removeItem('tankduell.room'); } catch { /* fine */ } }
  /** Four letters are a Wi-Fi room, five an internet one. */
  async join(raw: string): Promise<void> {
    const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (this.screen !== 'together') this.go('together');
    const me = this.card;
    if (code.length === 4) await this.link.open('lan', () => lanRoom({ ...me, code, host: false }), true);
    else await this.link.open('online', async () => (await online()).joinOnline(code, me), true);
    this.noteRoom();
  }
  /** We came back to a match that is still running on the other device. */
  private async rejoin(m: Extract<Tagged, { k: 'snap' }>): Promise<void> {
    this.party = 'net';
    await this.run(m.choice, false);
    this.session?.adopt(m);
  }
  private joined(again: boolean): void {
    this.party = 'net'; this.toasts = this.toasts.filter(t => !t.keep);
    // Whoever sits down in the empty seat takes over the match that is running, also from another browser.
    if (this.session && (again || this.session.lost) && this.session.net) { this.session.o.peer = this.link.peer; this.session.back(!this.link.them?.playing); this.toast(`${this.link.them?.p.name} is back!`, 'heart'); this.waitT = 0; return; }
    audio.ui('join');
    this.toast(`${this.link.them?.p.name} joined!`, 'heart');
    if (this.session) return;
    if (this.screen === 'together') { this.trail = []; this.screen = 'home'; }
    if (this.screen === 'title') this.screen = 'home';
    this.refreshStage();
    const f = this.after; this.after = null;
    if (f && this.link.host) f();
    this.tellSetup(); this.bump();
  }
  private tellSetup(): void { if (this.party === 'net' && this.link.host && this.link.joined && !this.session) this.link.send({ k: 'set', screen: this.screen, choice: this.screen === 'campaign' ? { mode: 'mission', map: '', mission: this.camp.mission, hard: this.camp.hard, rules: {}, mutators: [], seed: 0 } : { ...this.versusChoice(), mode: this.screen === 'stand' ? 'horde' : this.vs.mode } }); }
  private lobby(m: LobbyMsg): void {
    const name = this.link.them?.p.name ?? 'Your friend';
    switch (m.k) {
      case 'go': this.party = 'net'; void this.run(m.choice); break;
      case 'me': this.refreshStage(); break;
      case 'set': this.hostSet = m; break;
      case 'idea': {
        const what = m.mission && MISSION[m.mission] ? MISSION[m.mission].name : MODE[m.mode]?.name;
        if (what) this.toast(`${name} wants to play ${what}`, MODE[m.mode].icon, { label: 'Play', run: () => { if (m.mission) { this.camp.world = MISSION[m.mission].world; this.startMission(m.mission); } else if (m.mode === 'horde') this.startStand(); else { this.vs.mode = m.mode as ModeId; if (m.map) this.vs.map = m.map; this.keepSetup(); this.startVersus(); } } });
        break;
      }
      case 'again': this.again.them = true; if (this.again.me && this.link.host && this.session) this.relaunch(); else if (this.session?.stage === 'over') this.toast(`${name} wants ${this.session.report?.coop ? 'another go' : 'a rematch'}!`, 'heart'); break;
      case 'menu': if (this.session) { this.toast(`${name} went back to the menu`); this.quit(false); } break;
      case 'bye': this.forgetRoom(); this.toast('Your friend left'); if (this.party === 'net') { this.party = 'none'; if (this.session) this.quit(false); else this.refreshStage(); } break;
      default: break;
    }
    this.bump();
  }
  /** Lets a bot take over for someone who dropped out. */
  coverForThem(): void { this.session?.cover(3); this.waitT = 0; if (this.session) this.session.lost = true; this.toast('A bot is filling in until they are back', 'robot'); this.bump(); }
  leaveParty(): void { this.link.close(); this.forgetRoom(); this.setParty('none'); }

  // ------------------------------------------------------------ profile
  setProfile(who: number, p: Partial<Profile>): void { const t = who ? save.pal : save.me; Object.assign(t, p); if (p.name !== undefined) t.name = cleanName(p.name, who ? 'Player 2' : 'Player 1'); keep(); this.refreshStage(); if (!who && this.link.joined) this.link.tellMe(); this.bump(); }
}

export const app = new App();
export function useApp(): App { const [, f] = useReducer((n: number) => n + 1, 0); useEffect(() => app.watch(() => f(undefined)), []); return app; }
export { CRITTER, OPTIONS };
