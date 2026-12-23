/**
 * Everything on screen while a match runs. Layout and labels re-render when something changes; numbers, bars and the
 * clock are written straight to the page every frame.
 */
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { audio } from '../audio/audio.ts';
import { CRITTER, CRITTERS } from '../data/critters.ts';
import { MISSION } from '../data/missions.ts';
import { MODE } from '../data/modes.ts';
import { PERK } from '../data/perks.ts';
import { TEAMS } from '../data/teams.ts';
import { UNIT_LIST, UNITS } from '../data/units.ts';
import { ARMS_LADDER, WEAPONS } from '../data/weapons.ts';
import { save } from '../game/progress.ts';
import { isUlt, type Session } from '../game/session.ts';
import { Controls } from '../input/controls.ts';
import { crew } from '../sim/mission.ts';
import type { Tank } from '../sim/types.ts';
import { useApp, type App } from './app.ts';
import { Btn, Ic, Po, type Mood, type Style } from './bits.tsx';
import { G } from './glyphs.tsx';

// ---------------------------------------------------------------- fast writes
const memo = new WeakMap<Element, Record<string, string>>();
/** Sets a style, an attribute (`@name`) or the text (`text`) of an element, but only when it is different. */
export function put(e: Element | undefined | null, k: string, v: string): void {
  if (!e) return;
  let m = memo.get(e); if (!m) memo.set(e, (m = {}));
  if (m[k] === v) return;
  m[k] = v;
  if (k === 'text') e.textContent = v; else if (k[0] === '@') e.setAttribute(k.slice(1), v); else (e as HTMLElement).style.setProperty(k, v);
}

/** A button that keeps going while it is held. */
function Hold({ class: c, g, label, run }: { class: string; g: string; label: string; run: (first: boolean) => void }): JSX.Element {
  const t = useRef(0), n = useRef(0), stop = (): void => { clearTimeout(t.current); t.current = 0; };
  useEffect(() => stop, []);
  const go = (first: boolean): void => { run(first); n.current++; t.current = setTimeout(() => go(false), first ? 260 : Math.max(28, 90 - n.current * 6)) as unknown as number; };
  return <button type="button" class={`btn ${c}`} aria-label={label} title={label} onPointerDown={e => { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); n.current = 0; stop(); go(true); audio.ui('tick'); }} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onClick={e => { if (e.detail === 0) run(true); }}><G n={g} /></button>;
}

const points = (m: string): boolean => ['boomball', 'king', 'rush', 'brawl', 'arms'].includes(m);
/** Angle above the horizon, whichever way the gun points. */
export const elevation = (a: number): number => { const e = a > 180 ? a - 360 : a; return Math.round(Math.abs(e) > 90 ? Math.sign(e) * 180 - e : e); };

// ---------------------------------------------------------------- who is playing
function mood(s: Session, slot: number): Mood { const l = s.world.s.tanks.filter(t => t.slot === slot), hp = l.reduce((a, t) => a + (t.dead ? 0 : t.hp / t.maxHp), 0) / Math.max(1, l.length); return !l.some(t => !t.dead) ? 'ko' : hp < 0.34 ? 'worry' : s.world.s.phase === 'over' && s.world.s.winner === s.choice.slots[slot].team ? 'happy' : 'calm'; }
function Extras({ s, slot }: { s: Session; slot: number }): JSX.Element | null {
  const w = s.world, p = w.s.players[slot], m = s.choice.mode, r = s.rules;
  if (m === 'arms') return <span class="num">Weapon {Math.min(p.gun + 1, ARMS_LADDER.length)} of {ARMS_LADDER.length}</span>;
  if (m === 'golf') { const n = p.score - (w.s.m[`base${slot}`] ?? 0); return <span class="num">{w.s.m.done?.[slot] ? `In ${n}` : `${n} stroke${n === 1 ? '' : 's'}`}{s.round > 0 && `, ${p.score} total`}</span>; }
  if (w.coop) { const n = new Map<string, number>(); for (const k of p.perks) n.set(k, (n.get(k) ?? 0) + 1); return n.size ? <>{[...n].slice(-7).map(([k, c]) => PERK[k] && <span key={k} class="pk" title={PERK[k].name}><Ic id={PERK[k].icon} s="1.5rem" />{c > 1 && <b>{c}</b>}</span>)}</> : null; }
  return <>{(m === 'duel' || m === 'showdown') && r.rounds > 1 && Array.from({ length: r.rounds }, (_, i) => <i key={i} class={`pip${i < s.wins[p.team] ? ' on' : ''}`} />)}{r.weapons === 'shop' && <span class="num"><Ic id="coin" s="1.2rem" />{p.money}</span>}</>;
}
function Card({ app, s, slot, right, small }: { app: App; s: Session; slot: number; right: boolean; small: boolean }): JSX.Element {
  const w = s.world, p = w.s.players[slot], tanks = w.s.tanks.filter(t => t.slot === slot), on = s.planSlot === slot || (w.controller() === slot) || (w.active()?.slot === slot && w.s.phase !== 'over');
  return <div class={`pcard ${right ? 'r' : 'l'}${on ? ' on' : ''}${small ? ' small' : ''}`} style={{ '--t': app.view.slotColor(slot) } as Style}>
    <span class="face"><Po id={p.critter} mood={mood(s, slot)} /></span>
    <div class="inf">
      <div class="nm">{p.name}{s.net && s.local.has(slot) && <em>you</em>}{s.covered.has(slot) && <em>bot</em>}</div>
      {tanks.map(t => <div key={t.id} class={`hp${tanks.length > 1 || small ? ' thin' : ''}`}><u data-k={`lag${t.id}`} /><i data-k={`hp${t.id}`} /><s data-k={`sh${t.id}`} /><b data-k={`hn${t.id}`} /></div>)}
      {s.choice.mode !== 'golf' && s.choice.mode !== 'arms' && s.choice.mode !== 'boomball' && <div class="sup" data-k={`up${slot}`}><i /></div>}
      <div class="bits"><Extras s={s} slot={slot} /></div>
    </div>
  </div>;
}

/** One line on how to win, or how it is going. */
function Goal({ s }: { s: Session }): JSX.Element | null {
  const w = s.world, st = w.s, m = s.choice.mode, r = s.rules, n = r.length || 0;
  const mission = s.choice.mission ? MISSION[s.choice.mission] : null;
  if (mission) {
    const g = mission.goal, left = st.tanks.filter(t => !t.dead && t.team === 1 && t.unit !== 'decoy').length, round = Math.min(st.m.rounds + 1, 99);
    const how = g.k === 'collect' || g.k === 'rescue' ? `${st.m.got} of ${g.n}` : g.k === 'destroy' ? `${st.m.broke} of ${g.n}` : g.k === 'survive' || g.k === 'protect' ? `round ${Math.min(round, g.n ?? 5)} of ${g.n}` : g.k === 'reach' ? `${crew(w).filter(t => st.m.out.includes(t.id)).length} of ${crew(w).length} out` : g.k === 'boss' ? '' : `${left} left`;
    return <>{g.text}{how && <b> {how}</b>}{g.k !== 'survive' && g.k !== 'protect' && <small>{round <= mission.par ? `Round ${round}. Star if done by ${mission.par}` : `Round ${round}`}</small>}</>;
  }
  if (m === 'horde') { const left = st.tanks.filter(t => !t.dead && t.team === 1).length; return <>{s.world.s.cfg.mission === 'bossrush' ? <b>Boss {Math.max(1, st.m.wave)} of 5</b> : <><b>Wave {Math.max(1, st.m.wave)}</b>{left > 0 && `, ${left} left`}</>}</>; }
  if (m === 'king') { const z = 3 - (Math.max(0, st.cycle) % 3); return <>First to <b>{n}</b>. Ring moves in {z}</>; }
  if (m === 'rush') return <>First to <b>{n}</b> acorns</>;
  if (m === 'boomball') return <>First to <b>{n}</b> {n === 1 ? 'goal' : 'goals'}</>;
  if (m === 'brawl') return <>Round <b>{Math.min(n, Math.max(0, st.cycle) + 1)}</b> of {n}{st.m.frenzy ? ', double points' : ''}</>;
  if (m === 'arms') return <>Deal 5 damage to get the next weapon</>;
  if (m === 'golf') return <>Hole <b>{s.round + 1}</b> of {n}, par <b>{st.m.par}</b></>;
  if (m === 'tutorial') return null;
  const wet = r.sudden > 0 ? r.sudden - st.cycle : 99;
  return wet <= 0 ? <>The water is rising</> : wet <= 3 ? <>Water rises in <b>{wet}</b> {wet === 1 ? 'round' : 'rounds'}</> : r.rounds > 1 ? <>Round <b>{s.round + 1}</b></> : null;
}

// ---------------------------------------------------------------- weapon cards
/** The cards at the bottom. A big arsenal shows recent favourites and puts the rest one tap away. */
function hand(app: App, s: Session, slot: number, max: number): { list: string[]; more: number } {
  const all = Controls.order(s, slot);
  if (all.length <= max) return { list: all, more: 0 };
  const cur = s.aim[slot]?.w, want = [...new Set([...(cur && !isUlt(cur) ? [cur] : []), ...[...app.fresh].filter(k => k.startsWith(`${slot}:`)).map(k => k.slice(2)), 'pea', ...(app.recent[slot] ?? []), ...all])].filter(k => all.includes(k)).slice(0, max - 1);
  return { list: all.filter(k => want.includes(k)), more: all.length };
}
/** How many cards fit between the drive controls and the fire button. */
function fits(touch: boolean, tall: boolean): number {
  const fine = matchMedia('(pointer: fine) and (min-aspect-ratio: 1/1)').matches, rem = parseFloat(getComputedStyle(document.documentElement).fontSize) * (fine ? 0.84 : 1), css = getComputedStyle(document.body), notch = parseFloat(css.paddingLeft) + parseFloat(css.paddingRight);
  return Math.max(4, Math.min(10, Math.floor(((innerWidth - notch) / rem - (tall ? 5.3 : touch ? 33 : 33.5)) / 4.9) + 1));
}
function Weapons({ app, s, tall, quiet }: { app: App; s: Session; tall: boolean; quiet: boolean }): JSX.Element | null {
  const t = s.actor, slot = t?.slot ?? [...s.local][0], a = s.aim[slot], p = s.world.s.players[slot], touch = app.controls.touch;
  if (!p) return null;
  const { list, more } = hand(app, s, slot, fits(touch, tall)), d = a ? WEAPONS[a.w] : null, plan = s.planSlot >= 0;
  const text = d ? (d.aim === 'target' && a.w !== 'girder' ? `${d.desc} ${touch ? 'Tap' : 'Click'} where it should go.` : d.desc) : '';
  return <div class="wbar ctl">
    {d && !quiet && <div class="wname" key={touch ? a.w : ''}><b>{d.name}</b><span>{text}{d.free && !plan ? ' Free action.' : ''}</span></div>}
    {(list.length > 1 || more > 0) && <div class="hand">
      {list.map((k, i) => { const q = WEAPONS[k], n = p.ammo[k]; return <button key={k} type="button" class={`wc t${q.tier}${a?.w === k ? ' on' : ''}`} aria-label={`${q.name}${n > 0 ? `, ${n} left` : ''}`} aria-pressed={a?.w === k} onClick={() => { if (s.select(k)) { audio.ui('tick'); app.bump(); } }}><Ic id={k} />{q.free && !plan && <span class="fr">Free</span>}{app.fresh.has(`${slot}:${k}`) && <span class="new">New</span>}{!touch && !app.controls.pad && i < 9 && <kbd>{i + 1}</kbd>}{n > 1 && <u>{n}</u>}</button>; })}
      {more > 0 && <button type="button" class="wc more" aria-label="All weapons" onClick={() => { audio.ui('tap'); app.open('arsenal'); }}><G n="grid" /><u>{more}</u>{app.controls.pad && <kbd>X</kbd>}</button>}
    </div>}
    {touch && <Dial app={app} s={s} />}
  </div>;
}

// ---------------------------------------------------------------- fire, special, aim numbers
function Dial({ app, s }: { app: App; s: Session }): JSX.Element | null {
  const a = s.aim[s.actor?.slot ?? [...s.local][0]], d = a ? WEAPONS[a.w] : null, turn = a?.w === 'girder', c = app.controls;
  if (!a || !d || !(turn || d.aim === 'arc' || d.aim === 'line')) return null;
  return <div class="dial">
    <div><Hold class="slate" g="left" label={turn ? 'Turn left' : 'Turn the gun left'} run={f => c.nudge(f ? 1 : 1.2, 0)} /><span><b data-k="ang" /><small>{turn ? 'turn' : 'angle'}</small></span><Hold class="slate" g="right" label={turn ? 'Turn right' : 'Turn the gun right'} run={f => c.nudge(f ? -1 : -1.2, 0)} /></div>
    {d.aim === 'arc' && <div><Hold class="slate" g="minus" label="Less power" run={f => c.nudge(0, f ? -1 : -1.4)} /><span><b data-k="pow" /><small>power</small></span><Hold class="slate" g="plus" label="More power" run={f => c.nudge(0, f ? 1 : 1.4)} /></div>}
  </div>;
}
function Act({ app, s }: { app: App; s: Session }): JSX.Element {
  const w = s.world, t = s.actor, slot = t?.slot ?? [...s.local][0], a = s.aim[slot], d = a ? WEAPONS[a.w] : null, plan = s.planSlot >= 0, c = app.controls, p = w.s.players[slot], ult = p ? CRITTER[p.critter].ult : '';
  const trig = s.turnSlot >= 0 && w.canTrigger(), label = plan ? 'Lock in' : trig ? WEAPONS[w.s.shells.find(k => k.own === t?.id && WEAPONS[k.w]?.trigger)?.w ?? '']?.trigger ?? 'Now!' : !d ? 'Fire' : a.w === 'golf' ? 'Swing' : a.w === 'girder' ? 'Build' : d.aim === 'self' ? 'Use' : 'Fire';
  const special = p && s.choice.mode !== 'golf' && s.choice.mode !== 'boomball' && s.choice.mode !== 'arms' && !plan, off = !plan && !trig && w.s.phase !== 'aim';
  return <div class="act ctl">
    {!c.touch && <Dial app={app} s={s} />}
    {special ? <button type="button" class={`ult${a?.w === ult ? ' sel' : ''}`} data-k="ult" aria-label={`Special: ${WEAPONS[ult].name}`} title={WEAPONS[ult].name} onClick={() => c.ult()}><Ic id={ult} />{!c.touch && <kbd>{c.pad ? 'Y' : 'R'}</kbd>}</button> : <i />}
    <button type="button" class={`btn firebtn${trig ? ' trig' : ''}${plan ? ' green' : ''}`} disabled={off} data-k="fire" onPointerDown={e => { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); c.fireDown(); }} onPointerUp={() => c.fireUp()} onPointerCancel={() => c.fireUp()} onClick={e => { if (e.detail === 0) { c.fireDown(); c.fireUp(); } }}>
      <span>{off && w.s.phase === 'act' && w.s.retreat > 0 ? 'Move!' : label}</span>{!c.touch && !off && <kbd>{c.pad ? 'A' : 'Space'}</kbd>}
      {c.charge >= 0 && <svg class="chg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" pathLength={100} data-k="chg" /></svg>}
    </button>
  </div>;
}
function Drive({ app, s }: { app: App; s: Session }): JSX.Element {
  const c = app.controls, plan = s.planSlot >= 0, jet = (s.actor?.jet ?? 0) > 0;
  const side = (d: -1 | 1, g: string, label: string): JSX.Element => <button type="button" class="btn teal" aria-label={label} onPointerDown={e => { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); c.press(e.pointerId, d); }} onPointerUp={e => c.press(e.pointerId, 0)} onPointerCancel={e => c.press(e.pointerId, 0)} onLostPointerCapture={e => c.press(e.pointerId, 0)}><G n={g} /></button>;
  if (!c.touch) return <div class="pad keys ctl"><div class="fuel"><i data-k="fuel" /></div><span>{c.pad ? <kbd>Left stick</kbd> : <><kbd>A</kbd><kbd>D</kbd></>} {plan ? 'move' : 'drive'}</span><span><kbd>{c.pad ? 'B' : 'W'}</kbd> {jet ? 'fly' : plan ? (app.planning.jump ? 'jump: yes' : 'jump: no') : 'jump'}</span></div>;
  return <div class="pad ctl">
    <div class="fuel"><i data-k="fuel" /></div>
    {side(-1, 'left', 'Drive left')}{side(1, 'right', 'Drive right')}
    <button type="button" class={`btn jump ${plan && app.planning.jump ? 'gold' : 'cream'}`} aria-label="Jump" onPointerDown={e => { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); c.jumpDown(); }} onPointerUp={() => c.jumpUp()} onPointerCancel={() => c.jumpUp()}><G n="jump" />{plan && <span class="t">Jump</span>}{jet && <span class="t">Fly</span>}</button>
    
  </div>;
}

// ---------------------------------------------------------------- first-time hints
function hint(app: App, s: Session): [string, string] | null {
  const seen = save.seen, t = s.actor, a = s.cur, st = s.world.s, touch = app.controls.touch, pad = app.controls.pad, tap = touch ? 'Tap' : 'Click';
  if (!save.opt.hints || app.tutor || !t || !a || app.busy) return null;
  const d = WEAPONS[a.w];
  if (s.planSlot >= 0) return seen.plan ? null : ['plan', touch ? 'Drag to aim and hold the arrows to plan a move. Then lock it in. Everyone moves at once.' : pad ? 'Aim with the right stick, plan a move with the left one, then lock it in with A. Everyone moves at once.' : 'Drag to aim, plan a move with A and D, then lock it in. Everyone moves at once.'];
  if (st.phase === 'aim') {
    if (d.aim === 'target' && !seen.target) return ['target', pad ? 'Move the marker with the right stick, then fire.' : `${tap} the spot where it should go, then fire.`];
    if (!seen.aim) return ['aim', pad ? 'Point the right stick where you want to shoot. The triggers change the power.' : s.choice.mode === 'golf' ? 'You are the ball. Drag to aim, further away for more power.' : save.opt.aim === 'sling' ? 'Pull back anywhere on the battlefield, like a slingshot.' : `${touch ? 'Drag' : 'Click and drag'} on the battlefield to aim. Further from your tank means more power.`];
    if (!seen.fire) return ['fire', touch ? 'Looking good. Press FIRE.' : `Looking good. Press ${pad ? 'A' : 'Space'}.`];
    if (d.free && !seen.free) return ['free', 'Free actions do not end your turn. Use it, then still take your shot.'];
    if (st.players[t.slot].ult >= 100 && !seen.ult && !isUlt(a.w)) return ['ult', touch ? 'Your special is ready. Tap the glowing button.' : `Your special is ready. Press ${pad ? 'Y' : 'R'}.`];
    if (!seen.jump && st.turn > 2 && s.choice.mode !== 'golf') return ['jump', touch ? 'Hold the arrows to drive. The top one jumps.' : pad ? 'The left stick drives, B jumps.' : 'A and D drive, W jumps.'];
  }
  if (s.world.canTrigger() && !seen.trigger) return ['trigger', touch ? 'Press the button again to set it off!' : `Press ${pad ? 'A' : 'Space'} again to set it off!`];
  if (st.phase === 'act' && st.retreat > 40 && !seen.retreat) return ['retreat', 'You can still drive for a moment. Get out of there!'];
  return null;
}
function Hint({ app, h }: { app: App; h: [string, string] | null }): JSX.Element | null {
  const k = h?.[0] ?? '';
  // Hints about things you do go away when you do them. The rest have been read after a while.
  useEffect(() => { if (!k || ['aim', 'fire', 'plan'].includes(k)) return; const t = setTimeout(() => app.seen(k), k === 'retreat' || k === 'trigger' ? 1800 : 6500); return () => clearTimeout(t); }, [k]);
  return h && <div class="hint" key={k}><Ic id="star" s="1.9rem" />{h[1]}</div>;
}
function Coach({ app }: { app: App }): JSX.Element | null {
  const t = app.tutor;
  if (!t || !t.text || app.sheet) return null;
  return <div class="coach"><i class="quill" /><div class="tin"><p>{t.text}</p><div class="row sp"><span class="dots">{Array.from({ length: t.steps }, (_, i) => <i key={i} class={i <= t.i ? 'on' : ''} />)}</span>{t.step?.tap && <Btn class="sm" g="next" onTap={() => t.tap()}>Continue</Btn>}</div></div></div>;
}

// ---------------------------------------------------------------- markers for things off the edge of the screen
class Marks {
  /** Buttons along the edges. A marker behind one of them would be no use. */
  static keep: DOMRect[] = [];
  root: HTMLElement; private pool: { e: HTMLElement; i: HTMLElement; a: HTMLElement }[] = [];
  constructor(root: HTMLElement) { this.root = root; }
  private at(n: number): { e: HTMLElement; i: HTMLElement; a: HTMLElement } { while (this.pool.length <= n) { const e = document.createElement('div'), a = document.createElement('b'), i = document.createElement('i'); e.className = 'mk'; e.append(a, i); this.root.append(e); this.pool.push({ e, i, a }); } return this.pool[n]; }
  update(app: App): void {
    const s = app.session!, st = s.world.s, R = app.view.rig, W = innerWidth, H = innerHeight, m = Math.max(26, H * 0.055);
    // Stay clear of the player cards and the controls, and next to each other rather than on top of each other.
    const top = R.safe.t * H + m * 0.8, bot = H - Math.max(m, R.safe.b * H + m * 0.8), put2: [number, number][] = [];
    let n = 0;
    const add = (x: number, y: number, kind: string, id: string, color: string): void => {
      const p = R.toScreen(x, y), px = p.u * W, py = p.v * H;
      if (px > -m * 0.4 && px < W + m * 0.4 && py > -m * 0.2 && py < H + m * 0.4) return;
      const q = this.at(n++), cx = Math.max(m, Math.min(W - m, px)); let cy = Math.max(top, Math.min(bot, py));
      for (let k = 0; k < 4 && put2.some(o => Math.abs(o[0] - cx) < m * 1.5 && Math.abs(o[1] - cy) < m * 1.75); k++) cy += (cy > (top + bot) / 2 ? -1 : 1) * m * 1.8;
      for (const r of Marks.keep) if (cx > r.left - m * 0.7 && cx < r.right + m * 0.7 && cy > r.top - m * 0.7 && cy < r.bottom + m * 0.7) cy = r.top + r.bottom > H ? r.top - m * 0.8 : r.bottom + m * 0.8;
      put2.push([cx, cy]);
      put(q.e, 'display', 'block'); q.e.style.transform = `translate3d(${cx.toFixed(1)}px,${cy.toFixed(1)}px,0)`;
      put(q.e, '--t', color); put(q.a, 'transform', `rotate(${Math.round(Math.atan2(py - cy, px - cx) * 57.3)}deg)`);
      put(q.i, '@class', kind);
      if (kind === 'po') { put(q.i, '--x', String(CRITTERS.findIndex(c => c.id === id))); put(q.i, '--y', '0'); }
      if (kind === 'un') { const u = Math.max(0, UNIT_LIST.findIndex(k => k.id === id)); put(q.i, '--x', String(u % 7)); put(q.i, '--y', String(Math.floor(u / 7))); }
    };
    if (st.phase === 'aim' || st.phase === 'ready' || st.phase === 'barrier') {
      for (const t of st.tanks) if (!t.dead && t.y > -20 && s.choice.mode !== 'golf') add(t.x, t.y, t.slot >= 0 ? 'po' : 'un', t.slot >= 0 ? st.players[t.slot].critter : t.unit, app.view.colorOf(t));
      for (const p of st.props) if (p.k === 'hole' || p.k === 'ball' || p.k === 'zone' || p.k === 'exit' || p.k === 'core') add(p.x, p.y, 'dot', '', '#ffd23e');
    }
    for (let i = n; i < this.pool.length; i++) put(this.pool[i].e, 'display', 'none');
  }
}

// ---------------------------------------------------------------- the whole thing
const shown = new Map<number, { hp: number; wait: number }>();
function frame(app: App, E: Map<string, HTMLElement>, marks: Marks | null, dt: number): string {
  const s = app.session;
  if (!s) return '';
  const w = s.world, st = w.s, t = s.actor, a = s.cur, plan = s.planSlot >= 0;
  for (const k of st.tanks) {
    const e = E.get(`hp${k.id}`);
    if (!e) continue;
    const hp = k.dead ? 0 : Math.max(0, k.hp), q = shown.get(k.id) ?? { hp, wait: 0 };
    if (hp > q.hp) q.hp = hp; if (hp < q.hp && (q.wait += dt) > 0.6) { q.hp = Math.max(hp, q.hp - dt * 90); } if (hp === q.hp) q.wait = 0;
    shown.set(k.id, q);
    put(e, 'transform', `scaleX(${Math.min(1, hp / k.maxHp).toFixed(3)})`); put(E.get(`lag${k.id}`), 'transform', `scaleX(${Math.min(1, q.hp / k.maxHp).toFixed(3)})`);
    put(E.get(`sh${k.id}`), 'transform', `scaleX(${Math.min(1, k.shield / k.maxHp).toFixed(3)})`);
    put(E.get(`hn${k.id}`), 'text', k.dead ? 'out' : `${Math.ceil(hp)}${k.shield > 0 ? ` +${Math.ceil(k.shield)}` : ''}`);
  }
  for (const p of st.players) { const e = E.get(`up${p.slot}`); put(e, '--v', (Math.min(100, p.ult) / 100).toFixed(2)); put(e, '@data-ok', p.ult >= 100 ? '1' : '0'); }
  for (const i of [0, 1]) put(E.get(`score${i}`), 'text', String(Math.round(st.score[i])));
  // The clock: seconds to aim, seconds to get away, or seconds to plan.
  const run = st.phase === 'act' && st.retreat > 0 && w.controller() >= 0, sec = plan || (st.phase === 'barrier' && app.planning.left > 0) ? Math.ceil(app.planning.left) : run ? Math.ceil(st.retreat / 60) : st.phase === 'aim' && w.controller() >= 0 && st.timer >= 0 ? Math.ceil(st.timer / 60) : -1;
  const of = run ? 2.5 : s.rules.turn || 30, k = sec < 0 ? 0 : Math.min(1, (plan ? app.planning.left : run ? st.retreat / 60 : st.timer / 60) / of), hot = !run && sec >= 0 && sec <= 5;
  put(E.get('clock'), 'text', sec >= 0 ? String(sec) : ''); put(E.get('arc'), 'stroke-dashoffset', String(100 - Math.round(k * 200) / 2)); put(E.get('dialface'), '@data-s', hot ? 'hot' : run ? 'run' : sec < 0 ? 'off' : 'on');
  if (hot && sec !== app.lastSec && sec > 0 && (t || plan)) audio.ui('count');
  app.lastSec = sec;
  const wind = st.wind, big = Math.min(1, Math.abs(wind) / 12);
  put(E.get('windn'), 'text', Math.abs(wind) < 0.5 ? 'Calm' : String(Math.round(Math.abs(wind)))); put(E.get('windv'), 'transform', `scaleX(${(Math.sign(wind) * (0.35 + big * 0.65)).toFixed(2)})`); put(E.get('windv'), 'opacity', Math.abs(wind) < 0.5 ? '0.25' : '1'); put(E.get('wind'), '--wc', big > 0.7 ? '#ff8a6a' : big > 0.4 ? '#ffd23e' : '#bfe9ff');
  const boss = st.tanks.find(q => !q.dead && UNITS[q.unit]?.boss);
  if (boss) { put(E.get('boss'), 'transform', `scaleX(${Math.max(0, boss.hp / boss.maxHp).toFixed(3)})`); put(E.get('bossn'), 'text', `${Math.max(0, Math.ceil(boss.hp))}`); }
  if (t) put(E.get('fuel'), 'transform', plan ? `translateX(${(app.planning.mv < 0 ? app.planning.mv * 50 : 0) + 50}%) scaleX(${(Math.abs(app.planning.mv) / 2).toFixed(3)})` : `scaleX(${Math.max(0, Math.min(1, t.fuel / Math.max(1, t.maxFuel))).toFixed(3)})`);
  if (a) { put(E.get('ang'), 'text', a.w === 'girder' ? `${(Math.round(a.p / 25) % 4) * 45}°` : `${elevation(a.a)}°`); put(E.get('pow'), 'text', String(Math.round(a.p))); }
  const ue = E.get('ult'), up = t ? st.players[t.slot] : null;
  if (ue && up) { put(ue, '--v', `${Math.min(100, up.ult) * 3.6}deg`); put(ue, '@data-ok', up.ult >= 100 && st.phase === 'aim' ? '1' : '0'); }
  put(E.get('chg'), 'stroke-dashoffset', String(100 - app.controls.charge * 100));
  marks?.update(app);
  // Anything that changes which controls are shown. A difference means a re-render.
  return `${st.phase}|${s.turnSlot}|${s.planSlot}|${s.turnSlot >= 0 && w.canTrigger()}|${a?.w}|${st.retreat > 0}|${app.controls.touch}|${app.controls.pad}|${app.controls.charge >= 0}|${st.tanks.length}|${st.m.wave ?? ''}|${st.cycle}|${boss?.id}|${st.tanks.reduce((n, q) => n + (q.dead ? 0 : q.hp / q.maxHp < 0.34 ? 1 : 100), 0)}|${(t?.jet ?? 0) > 0}|${app.busy}`;
}

/** Tells the camera how much of the screen the controls take, so nobody has to aim from behind a button. */
function room(app: App, e: HTMLElement | null): void {
  const R = app.view.rig, H = innerHeight, top = (q: string): number => { const r = e?.querySelector(q)?.getBoundingClientRect(); return r && r.height ? r.top : H; }, card = e?.querySelector('.pcard')?.getBoundingClientRect();
  Marks.keep = [...(e?.querySelectorAll('.corner, .dial, .firebtn, .wname') ?? [])].map(q => q.getBoundingClientRect()).filter(r => r.height > 0).sort((a, b) => b.bottom - a.bottom);
  const aiming = !!e && !e.classList.contains('idle') && !e.classList.contains('acting');
  R.safe = { t: Math.min(0.2, (card?.bottom ?? 0) / H), b: aiming ? Math.min(0.42, 1 - Math.min(top('.pad'), top('.hand'), top('.wbar .dial'), top('.firebtn')) / H + 0.015) : 0.05 };
}
const useSize = (): [number, number] => { const [s, set] = useState<[number, number]>([innerWidth, innerHeight]); useEffect(() => { const f = (): void => set([innerWidth, innerHeight]); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []); return s; };

export function Hud(): JSX.Element | null {
  const app = useApp(), s = app.session, root = useRef<HTMLDivElement>(null), mk = useRef<HTMLDivElement>(null), els = useRef(new Map<string, HTMLElement>()), marks = useRef<Marks | null>(null), key = useRef(''), [vw, vh] = useSize();
  useLayoutEffect(() => { els.current = new Map([...(root.current?.querySelectorAll<HTMLElement>('[data-k]') ?? [])].map(e => [e.dataset.k!, e])); if (app.session) frame(app, els.current, marks.current, 0); room(app, root.current); });
  useEffect(() => { shown.clear(); marks.current = mk.current && new Marks(mk.current); app.hudFrame = dt => { const k = frame(app, els.current, marks.current, dt); if (k !== key.current) { key.current = k; app.bump(); } }; return () => { app.hudFrame = null; app.view.rig.safe = { t: 0, b: 0 }; }; }, []);
  if (!s) return null;
  const w = s.world, st = w.s, coop = w.coop, slots = st.players.map(p => p.slot), left = coop ? slots.filter(i => i % 2 === 0) : slots.filter(i => st.players[i].team === 0), right = coop ? slots.filter(i => i % 2 === 1) : slots.filter(i => st.players[i].team === 1);
  const mine = !!s.actor && !app.busy, tall = vw < vh, m = s.choice.mode, boss = st.tanks.find(q => !q.dead && UNITS[q.unit]?.boss), goal = <Goal s={s} />, robots = !s.net && s.turnSlot < 0 && s.planSlot < 0 && st.phase !== 'intro' && st.phase !== 'over' && st.phase !== 'barrier', windy = s.rules.wind > 0 || Math.abs(st.wind) >= 0.5 || (m === 'tutorial' && !!st.flags.tutWind);
  const mark = app.tutor?.step?.mark, tip = hint(app, s), acting = st.phase === 'act' && !(s.turnSlot >= 0 && w.canTrigger());
  return <>
    <div class="marks" ref={mk} />
    <div ref={root} class={`hud${mine ? '' : ' idle'}${acting ? ' acting' : ''}${save.opt.lefty ? ' lefty' : ''}${app.controls.touch ? ' touch' : ' mouse'}`} data-mark={mark ?? ''}>
      <div class="side l">{left.map(i => <Card key={i} app={app} s={s} slot={i} right={false} small={left.length > 1 && i !== left[0]} />)}</div>
      <div class="side r">{right.map(i => <Card key={i} app={app} s={s} slot={i} right small={right.length > 1 && i !== right[0]} />)}</div>
      <div class={`mid-top${boss ? ' boss' : ''}`}>
        <div class="score">
          {points(m) && !coop && <b class="sc" style={{ '--t': TEAMS[0].color } as Style} data-k="score0" />}
          <div class="clock" data-k="dialface"><svg viewBox="0 0 48 48"><circle class="bg" cx="24" cy="24" r="21" /><circle class="ar" cx="24" cy="24" r="16.5" pathLength={100} data-k="arc" /><circle class="in" cx="24" cy="24" r="12.4" /></svg><b data-k="clock" /></div>
          {points(m) && !coop && <b class="sc" style={{ '--t': TEAMS[1].color } as Style} data-k="score1" />}
        </div>
        {windy && <div class="wind" data-k="wind"><svg viewBox="0 0 52 20" data-k="windv"><path d="M2 6h30M2 13h24" /><path class="hd" d="M34 1.500 50 9.500 34 17.500z" /></svg><i data-k="windn" /></div>}
        {boss ? <div class="bossbar"><div class="bn">{boss.name}</div><div class="hp"><i data-k="boss" /><b data-k="bossn" /></div></div> : goal && <div class="goal">{goal}</div>}
      </div>
      <div class="corner">
        <Btn class="cream sm" g="pause" label={s.net ? 'Menu' : 'Pause'} onTap={() => app.open('pause')} />
        {s.net && <Btn class="cream sm" g="chat" label="Say something" onTap={() => app.open(app.sheet === 'emote' ? null : 'emote')} />}
        <Btn class="cream sm" g="eye" label="Camera" onTap={() => app.camera()} />
        {robots && <button type="button" class="btn slate sm sq" aria-label="Hold to fast-forward" title="Hold to fast-forward" onPointerDown={e => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); app.controls.ff = true; }} onPointerUp={() => { app.controls.ff = false; }} onPointerCancel={() => { app.controls.ff = false; }}><G n="skip" /></button>}
      </div>
      <Drive app={app} s={s} />
      <Act app={app} s={s} />
      <Weapons app={app} s={s} tall={tall} quiet={!!tip && app.controls.touch} />
      <Hint app={app} h={tip} />
      <Coach app={app} />
    </div>
  </>;
}
export { MODE, type Tank };
