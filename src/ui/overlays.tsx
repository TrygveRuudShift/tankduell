/** Panels that open on top of a match: dialogue, upgrade cards, draft, shop, round card, pause, arsenal and results. */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { audio } from '../audio/audio.ts';
import { CRITTER } from '../data/critters.ts';
import { MISSION } from '../data/missions.ts';
import { MODE } from '../data/modes.ts';
import { PERK } from '../data/perks.ts';
import { TEAMS } from '../data/teams.ts';
import { WEAPON_LIST, WEAPONS } from '../data/weapons.ts';
import { levelAt, rankName, save, xpFor } from '../game/progress.ts';
import { EMOTES } from '../game/session.ts';
import { missionStars } from '../sim/mission.ts';
import { Controls } from '../input/controls.ts';
import { useApp } from './app.ts';
import { Btn, Chip, Coins, Ic, Modal, Po, Stars, Un, type Style } from './bits.tsx';
import { G } from './glyphs.tsx';
import { SettingsBody } from './screens.tsx';

const TIER = ['', 'Common', 'Uncommon', 'Rare', 'Legendary'];

// ---------------------------------------------------------------- dialogue
export function Talk(): JSX.Element | null {
  const app = useApp(), t = app.talk, l = t?.lines[t.i], [n, setN] = useState(0), len = l?.text.length ?? 0;
  useEffect(() => { setN(0); if (!l) return; let i = 0; const k = setInterval(() => { i += 2; setN(i); if (i >= len) clearInterval(k); }, 26); return () => clearInterval(k); }, [l]);
  if (!t || !l) return null;
  const pl = l.who === 'p1' || l.who === 'p2', c = pl ? app.critterOf(l.who) : '', slot = l.who === 'p2' ? 1 : 0, name = l.who === 'quill' ? 'Commander Quill' : l.who === 'baron' ? 'Baron von Bolt' : app.session?.choice.slots[slot]?.name ?? CRITTER[c]?.name ?? '';
  return <div class={`talk${t.hold ? '' : ' brief'}`} onClick={() => { if (n < len) setN(len); else app.nextLine(); }}>
    <span class="who">{pl ? <Po id={c} mood={/[!?]$/.test(l.text) ? 'happy' : 'calm'} /> : <i class={`quill ${l.who === 'baron' ? 'baron' : ''}`} />}</span>
    <div class="tin" style={{ '--c': l.who === 'baron' ? '#a81d1f' : pl ? TEAMS[slot].deep : '#503797' } as Style}><h4>{name}</h4><p><span>{l.text.slice(0, n)}</span><span class="rest">{l.text.slice(n)}</span></p>{t.hold && <G n="next" class="nxt" />}</div>
    {t.hold && t.lines.length > 1 && <span class="skip"><Btn class="cream sm" g="skip" onTap={() => app.skipTalk()}>Skip</Btn></span>}
  </div>;
}

/** Keeps a secret plan secret when two people share a screen. */
export function Peek(): JSX.Element | null {
  const app = useApp(), s = app.session;
  if (app.peek < 0 || !s) return null;
  const p = s.world.s.players[app.peek];
  return <div class="peek" style={{ '--t': app.view.slotColor(app.peek) } as Style}><Po id={p.critter} s="12rem" /><h2>Pass to {p.name}</h2><p>{p.name} plans next. No looking!</p><Btn class="big cream" g="eye" onTap={() => app.ready()}>I am {p.name}</Btn></div>;
}

export function Waiting(): JSX.Element | null {
  const app = useApp(), s = app.session;
  if (!s || !s.net) return null;
  const name = app.link.them?.p.name ?? 'the other player';
  if (app.waitT > 0) return <div class="wait"><Ic id="clock" s="1.8rem" class="spin" /><span>{s.lost ? `Lost ${name}. Reconnecting...` : `Waiting for ${name}...`}</span>{app.waitT > 9 && <><Btn class="sm teal" g="bot" onTap={() => app.coverForThem()}>Let a bot play</Btn><Btn class="sm red" onTap={() => app.quit()}>Leave</Btn></>}</div>;
  const b = s.world.s.barrier;
  if (b && b.kind === 'plan' && s.planSlot < 0 && s.world.s.phase === 'barrier') return <div class="wait"><Ic id="clock" s="1.8rem" class="spin" /><span>{name} is still planning...</span></div>;
  return null;
}

// ---------------------------------------------------------------- upgrades between waves
export function Perks(): JSX.Element | null {
  const app = useApp(), s = app.session, b = s?.world.s.barrier;
  if (!s || b?.kind !== 'perk' || s.stage !== 'play') return null;
  const slot = [...s.local].find(i => s.waitsFor(i)), st = s.world.s;
  if (slot === undefined) return <div class="modal clear"><div class="wait still"><Ic id="clock" s="1.8rem" class="spin" /><span>{app.link.them?.p.name ?? 'Your friend'} is choosing...</span></div></div>;
  const p = st.players[slot], list = (b.data as Record<number, string[]>)[slot] ?? [];
  return <div class="modal clear" key={`${slot}${st.tick}`}><div class="deal">
    <h2>{st.cfg.mission === 'bossrush' ? 'Boss down!' : `Wave ${st.m.wave} cleared!`}</h2>
    <p class="who2" style={{ '--t': app.view.slotColor(slot) } as Style}><Po id={p.critter} mood="happy" s="3.2rem" />{p.name}, pick an upgrade</p>
    <div class="perks">{list.map(id => { const k = PERK[id], n = p.perks.filter(q => q === id).length; return k && <button key={id} type="button" class={`perk t${k.tier}`} onClick={() => { audio.ui('perk'); s.answer(slot, id); }}><Ic id={k.icon} /><div><b>{k.name}</b><p>{k.desc}</p></div>{k.max > 1 && k.max < 9 && <span class="lv2">{Array.from({ length: k.max }, (_, i) => <i key={i} class={`pip${i < n ? ' on' : ''}`} />)}</span>}</button>; })}</div>
  </div></div>;
}

// ---------------------------------------------------------------- draft
export function Draft(): JSX.Element | null {
  const app = useApp(), s = app.session, st = s?.world.s, d = st?.m.draft as { pool: string[]; taken: number[]; order: number[]; i: number } | undefined, [sel, setSel] = useState(-1);
  if (!s || !st || !d || d.i >= d.order.length || s.stage !== 'play') return null;
  const slot = d.order[d.i], mine = s.local.has(slot) && st.barrier?.kind === 'draft' && s.waitsFor(slot), id = d.pool[sel], k = sel >= 0 && d.taken[sel] < 0 ? WEAPONS[id] : null;
  const take = (): void => { if (!k || !mine) return; audio.ui('perk'); s.answer(slot, sel); setSel(-1); };
  return <div class="modal clear"><div class="tin draft">
    <div class="row sp"><span class="ttl">Draft</span><span class="turns">{d.order.slice(d.i, d.i + 6).map((q, i) => <i key={i} class={i ? '' : 'now'} style={{ '--t': app.view.slotColor(q) } as Style}><Po id={st.players[q].critter} s="2.4rem" /></i>)}</span></div>
    <p class="lead">{mine ? `${st.players[slot].name}, take a weapon.` : `${st.players[slot].name} is choosing...`}</p>
    <div class="scroll grow"><div class="grid">{d.pool.map((q, i) => { const t = d.taken[i]; return <button key={i} type="button" class={`wc t${WEAPONS[q].tier}${sel === i ? ' on' : ''}${t >= 0 ? ' gone' : ''}`} style={t >= 0 ? { '--t': app.view.slotColor(t) } as Style : undefined} disabled={t >= 0} aria-label={WEAPONS[q].name} onClick={() => { audio.ui('tick'); if (sel === i) take(); else setSel(i); }}><Ic id={q} />{t >= 0 ? <Po id={st.players[t].critter} s="2.4rem" /> : WEAPONS[q].tier <= 2 && <u>2</u>}</button>; })}</div></div>
    <div class="winfo">{k ? <><Ic id={id} /><div class="grow"><b class="ttl">{k.name}</b><p>{k.desc}</p></div></> : <p class="sub grow">Tap a weapon to read about it. The good stuff is at the top.</p>}<Btn class="green big" disabled={!k || !mine} onTap={take}>Take it</Btn></div>
  </div></div>;
}

// ---------------------------------------------------------------- between rounds
function Pips({ n, of, color }: { n: number; of: number; color: string }): JSX.Element { return <span class="pips" style={{ '--t': color } as Style}>{Array.from({ length: of }, (_, i) => <i key={i} class={i < n ? 'on' : ''} />)}</span>; }
export function Between(): JSX.Element | null {
  const app = useApp(), s = app.session, [sel, setSel] = useState('');
  if (!s || s.stage !== 'between') return null;
  const st = s.world.s, golf = s.choice.mode === 'golf', done = [...s.local].every(i => s.ready.has(i)), l = s.last, side = (t: number): string => s.choice.slots.filter(q => q.team === t).map(q => q.name).join(' and '), col = (t: number): string => app.view.slotColor(s.choice.slots.findIndex(q => q.team === t));
  if (done) return <div class="modal clear"><div class="wait still"><Ic id="clock" s="1.8rem" class="spin" /><span>Waiting for {app.link.them?.p.name ?? 'the others'}...</span></div></div>;
  if (s.rules.weapons === 'shop') {
    const locals = [...s.local], slot = locals.includes(app.shopFor) ? app.shopFor : locals[0], p = st.players[slot], cart = app.shopCart[slot] ??= {}, left = s.purse(slot) - Object.entries(cart).reduce((a, [k, n]) => a + WEAPONS[k].price * n, 0), items = WEAPON_LIST.filter(w => w.price > 0 && !w.special && !w.id.startsWith('u_') && w.id !== 'pea').sort((a, b) => a.price - b.price), k = WEAPONS[sel], last = slot === locals[locals.length - 1];
    const add = (id: string, d: number): void => { const n = (cart[id] ?? 0) + d; if (n < 0 || (d > 0 && left < WEAPONS[id].price)) { audio.ui('no'); return; } cart[id] = n; if (!n) delete cart[id]; audio.ui(d > 0 ? 'buy' : 'back'); app.bump(); };
    return <div class="modal clear"><div class="tin draft">
      <div class="row sp"><span class="ttl" style={{ color: TEAMS[p.team].deep }}>{p.name}'s shopping</span><Pips n={s.wins[0]} of={s.rules.rounds} color={TEAMS[0].color} /><Pips n={s.wins[1]} of={s.rules.rounds} color={TEAMS[1].color} /><span class="pill"><Coins n={left} /></span></div>
      <div class="scroll grow"><div class="grid shop">{items.map(w => { const own = Math.max(0, p.ammo[w.id] ?? 0), n = cart[w.id] ?? 0; return <button key={w.id} type="button" class={`wc t${w.tier}${sel === w.id ? ' on' : ''}${n ? ' has' : ''}`} aria-label={`${w.name}, ${w.price} coins`} onClick={() => { audio.ui('tick'); if (sel === w.id) add(w.id, 1); else setSel(w.id); }}><Ic id={w.id} />{(own > 0 || n > 0) && <u>{own + n * (w.pack ?? 1)}</u>}<small class={left < w.price ? 'poor' : ''}><Coins n={w.price} /></small></button>; })}</div></div>
      <div class="winfo pay2">{k ? <><Ic id={sel} /><div class="grow"><b class="ttl">{k.name}{(k.pack ?? 1) > 1 && ` x${k.pack}`}</b><p>{k.desc}</p></div><Btn class="cream" g="minus" label="Put one back" sound="" disabled={!cart[sel]} onTap={() => add(sel, -1)} /><Btn class="gold" sound="" disabled={left < k.price} onTap={() => add(sel, 1)}>Buy</Btn></> : <p class="sub grow">Damage pays. Tap a weapon to see what it does, tap again to buy. Coins you keep carry over.</p>}
        <Btn class="green big done" g="check" onTap={() => { if (last) app.nextRound(); else { app.shopFor = locals[locals.indexOf(slot) + 1]; setSel(''); app.bump(); } }}>{last ? 'Ready' : 'Done'}</Btn></div>
    </div></div>;
  }
  const best = golf ? Math.min(...st.players.map(p => p.score)) : 0;
  return <div class="modal clear" onClick={() => { audio.ui('tap'); app.nextRound(); }}><div class="round">
    <h2>{golf ? `Hole ${s.round + 1} done` : l && l.winner >= 0 ? `${side(l.winner)} ${s.choice.slots.filter(q => q.team === l.winner).length > 1 ? 'take' : 'takes'} round ${s.round + 1}` : 'Nobody wins that one'}</h2>
    <div class="tin row vsr">{[0, 1].map(t => { const c = s.choice.slots.find(q => q.team === t)!, i = s.choice.slots.indexOf(c), p = st.players[i]; return <div key={t} class={`col mid${t ? ' rr' : ''}`} style={{ '--t': col(t) } as Style}><Po id={c.critter} mood={golf ? (p.score === best ? 'happy' : 'calm') : l?.winner === t ? 'happy' : 'ko'} s="7rem" /><b class="ttl">{side(t)}</b>{golf ? <span class="big2 d">{p.score}</span> : <Pips n={s.wins[t]} of={s.rules.rounds} color={col(t)} />}</div>; })}</div>
    <p class="out">{golf ? 'Fewest strokes wins. ' : ''}Tap for the next {golf ? 'hole' : 'round'}</p>
  </div></div>;
}

// ---------------------------------------------------------------- sheets
export function Pause(): JSX.Element {
  const app = useApp(), s = app.session!;
  return <Modal title={s.net ? 'Menu' : 'Paused'} onClose={() => app.open(null)} w="24rem">
    <Btn class="big green" g="play" onTap={() => app.open(null)}>Keep playing</Btn>
    <Btn class="teal" g="pad" onTap={() => app.open('help')}>How to play</Btn>
    <Btn class="teal" g="gear" onTap={() => app.open('settings')}>Settings</Btn>
    {!s.net && s.choice.mode !== 'tutorial' && <Btn class="cream" g="redo" onTap={() => { app.open(null); app.rematch(); }}>Start over</Btn>}
    <Btn class="red" g="out" onTap={() => (s.net ? app.open('leave') : app.quit())}>{s.choice.mode === 'tutorial' ? 'Leave Boot Camp' : 'Leave the match'}</Btn>
    {s.net && <p class="sub mid">The match keeps running while this is open.</p>}
  </Modal>;
}
export function Leave(): JSX.Element { const app = useApp(); return <Modal title="Leave the match?" onClose={() => app.open(null)} w="26rem"><p>{app.link.them?.p.name ?? 'Your friend'} goes back to the menu too. You stay connected.</p><div class="row"><Btn class="cream grow" onTap={() => app.open(null)}>Stay</Btn><Btn class="red grow" onTap={() => app.quit()}>Leave</Btn></div></Modal>; }
export function SettingsSheet(): JSX.Element { const app = useApp(); return <Modal title="Settings" onClose={() => app.open(app.session && !app.results ? 'pause' : null)} w="40rem"><SettingsBody /></Modal>; }
export function Help(): JSX.Element {
  const app = useApp(), t = app.controls.touch, [touch, set] = useState(t), m = app.session ? MODE[app.session.choice.mode] : null;
  const rows: [string, string][] = touch ? [['Aim', 'Drag on the battlefield. Further from your tank means more power.'], ['Fine aim', 'Use the small arrows above the fire button.'], ['Drive and jump', 'The buttons in the corner. Fuel is the yellow bar.'], ['Look around', 'Pinch to zoom, two fingers to move the view. When it is not your turn, one finger does it.'], ['Special', 'The round button glows when it is ready.'], ['Hurry the robots', 'Hold the double arrow.']]
    : [['Aim', 'Click and drag, or the arrow keys. Hold Shift for small steps.'], ['Fire', 'Space, Enter or the button.'], ['Drive and jump', 'A and D, W to jump.'], ['Weapons', '1 to 9, Q and E, or X for all of them.'], ['Special', 'R when it glows.'], ['Look around', 'Mouse wheel to zoom, right mouse button to move the view, C to change camera.'], ['Other keys', 'P pause, M mute, V say something. Hold Space to hurry the robots.'], ['Gamepad', 'Left stick drives, B jumps. Right stick aims, the triggers set the power, A fires. X shows all weapons, Y is the special. Two gamepads are fine.']];
  return <Modal title="How to play" onClose={() => app.open(app.session ? 'pause' : null)} w="38rem">
    {m && m.how.length > 0 && <><b class="ttl2">{m.name}</b><ul class="how">{m.how.map(h => <li key={h}>{h}</li>)}</ul></>}
    <div class="row"><Chip on={touch} onTap={() => set(true)}>Touch</Chip><Chip on={!touch} onTap={() => set(false)}>Keyboard and mouse</Chip></div>
    {rows.map(([k, v]) => <div key={k} class="opt"><b>{k}</b><span>{v}</span></div>)}
  </Modal>;
}
export function Arsenal(): JSX.Element | null {
  const app = useApp(), s = app.session, t = s?.actor, a = s?.cur, [sel, setSel] = useState(a?.w ?? 'pea');
  if (!s || !t || !a) return null;
  const p = s.world.s.players[t.slot], list = Controls.order(s, t.slot), k = WEAPONS[sel], use = (id: string): void => { if (s.select(id)) { audio.ui('tap'); app.open(null); } };
  return <div class="arsenal" onClick={e => { if (e.target === e.currentTarget) app.open(null); }}><div class="tin">
    <div class="winfo"><Ic id={sel} /><div class="grow"><b class="ttl">{k?.name}</b><p>{k?.desc}</p><small class={`tier t${k?.tier}`}>{TIER[k?.tier ?? 1]}{k?.free && ', free action'}</small></div><Btn class="green big" onTap={() => use(sel)}>Use</Btn><Btn class="cream sm" g="close" label="Close" onTap={() => app.open(null)} /></div>
    <div class="scroll grow"><div class="grid">{list.map(id => <button key={id} type="button" class={`wc t${WEAPONS[id].tier}${sel === id ? ' on' : ''}`} aria-label={WEAPONS[id].name} onClick={() => { audio.ui('tick'); if (sel === id) use(id); else setSel(id); }} onDblClick={() => use(id)}><Ic id={id} />{WEAPONS[id].free && <span class="fr">Free</span>}{p.ammo[id] > 0 && <u>{p.ammo[id]}</u>}</button>)}</div></div>
  </div></div>;
}
export function Emotes(): JSX.Element { const app = useApp(), s = app.session!; return <div class="emo tin">{EMOTES.map((e, i) => <Chip key={e} onTap={() => { s.emote(s.net ? app.mySlot : s.turnSlot >= 0 ? s.turnSlot : 0, i); app.open(null); }}>{e}</Chip>)}</div>; }

// ---------------------------------------------------------------- results
const STATS: [string, (p: { stats: { dmg: number; shots: number; hits: number; kos: number; best: number; longest: number; taken: number; crates: number } }) => string][] = [['Damage', p => String(Math.round(p.stats.dmg))], ['Knockouts', p => String(p.stats.kos)], ['Accuracy', p => (p.stats.shots ? `${Math.round((p.stats.hits / p.stats.shots) * 100)}%` : '-')], ['Best shot', p => String(Math.round(p.stats.best))], ['Longest hit', p => `${Math.round(p.stats.longest)} m`], ['Damage taken', p => String(Math.round(p.stats.taken))]];
export function Results(): JSX.Element | null {
  const app = useApp(), s = app.session, r = s?.report, pay = app.payout, [grown, grow] = useState(false);
  useEffect(() => { if (!app.results) { grow(false); return; } const t = setTimeout(() => grow(true), 120); return () => clearTimeout(t); }, [app.results]);
  if (!app.results || !s || !r || !pay) return null;
  const me = r.players[app.mySlot] ?? r.players[0], m = MISSION[r.mission], won = r.winner === me.team, name = (t: number): string => r.players.filter(p => p.team === t).map(p => p.name).join(' and '), camp = r.mode === 'tutorial';
  const title = camp ? 'Boot Camp complete' : r.bossRush ? (won ? 'Boss Rush beaten!' : `${r.wave} of 5 bosses`) : r.mode === 'horde' ? `You reached wave ${r.wave}` : m ? (won ? m.name : 'Mission failed') : r.winner < 0 ? 'It is a draw!' : `${name(r.winner)} ${r.players.filter(p => p.team === r.winner).length > 1 ? 'win' : 'wins'}!`;
  const rival = app.party === 'net' ? app.link.them?.id.split('-')[0] : app.party === 'local' ? `local:${r.players[1]?.name}` : undefined, rv = rival ? save.rivals[rival] : undefined, before = save.xp - pay.xp, l0 = levelAt(grown ? save.xp : before), a = xpFor(l0), b = xpFor(l0 + 1), next = app.nextMission, net = app.party === 'net', them = app.link.them?.p.name ?? 'them';
  // A single round needs no score. The winner's name says it all.
  const rounds = r.mode === 'duel' || r.mode === 'showdown', score = !r.versus || r.mode === 'golf' || (rounds && r.wins[0] + r.wins[1] < 2) ? null : (rounds ? r.wins : r.score).map(Math.round);
  return <div class="modal results"><div class="tin">
    <div class="row sp hd"><div><span class="ttl big3" style={{ color: r.coop ? undefined : r.winner < 0 ? undefined : TEAMS[r.winner].deep }}>{title}</span>{m && won && <Stars n={r.stars} />}{pay.record && <span class="rec">{pay.record}</span>}</div>
      <span class="duo">{r.players.slice(0, 2).map((p, i) => <Po key={i} id={p.critter} mood={r.coop ? (won ? 'happy' : 'ko') : r.winner < 0 ? 'calm' : p.team === r.winner ? 'happy' : 'ko'} s="5.4rem" />)}</span></div>
    <div class="scroll grow fade"><div class="res">
      <div class="col">
        {camp && <div class="grad"><i class="quill" /><p>"You can drive, aim and mostly survive. I ask no more of anyone."</p><small>Commander Quill</small></div>}
        {!camp && <table class="stats"><thead><tr>{r.players.length > 2 ? <th /> : null}{r.players.length > 2 ? r.players.map((p, i) => <th key={i} style={{ color: TEAMS[r.coop ? i : p.team].deep }}>{p.name}</th>) : <><th style={{ color: TEAMS[0].deep }}>{r.players[0].name}</th><th>{score && r.players.length === 2 ? <span class="sc2 d">{score[0]} : {score[1]}</span> : ''}</th><th style={{ color: TEAMS[1].deep }}>{r.players[1]?.name}</th></>}</tr></thead>
          <tbody>{(r.mode === 'golf' ? [['Strokes', (p: { score: number }) => String(p.score)] as const] : STATS).map(([k, f]) => r.players.length > 2 ? <tr key={k}><td>{k}</td>{r.players.map((p, i) => <th key={i}>{f(p as never)}</th>)}</tr> : <tr key={k}><th>{f(r.players[0] as never)}</th><td>{k}</td><th>{r.players[1] ? f(r.players[1] as never) : ''}</th></tr>)}</tbody></table>}
        {m && won && <ul class="goals">{missionStars(s.world).map((ok, i) => <li key={i} class={ok ? '' : 'miss'}><G n={ok ? 'check' : 'close'} />{[m.goal.text, `Finish within ${m.par} rounds`, m.bonus.text][i]}</li>)}</ul>}
        {rv && <div class="rivalry"><b>{r.coop ? `Co-op games with ${rv.name}` : rv.w === rv.l ? `You and ${rv.name} are even` : rv.w > rv.l ? `You lead ${rv.name}` : `${rv.name} leads`}</b>{r.coop ? <span class="d">{rv.coop}</span> : rv.w + rv.l > 0 && <span class="d">{Math.max(rv.w, rv.l)} : {Math.min(rv.w, rv.l)}</span>}</div>}
      </div>
      <div class="col">
        {r.awards.slice(0, 4).map(k => <div key={k.slot} class="award"><Ic id={k.icon} /><span class="grow"><b>{k.title}</b><small>{r.players[k.slot].name}: {k.desc}</small></span></div>)}
        <div class="pay"><div class="row sp"><b class="d">Level {l0}, {rankName(l0)}</b><span class="d">+{pay.xp} XP</span></div><div class="xpbar"><i style={{ width: `${Math.min(100, (((grown ? save.xp : before) - a) / (b - a)) * 100)}%` }} /></div><div class="row sp"><span class="sub">{pay.level[1] > pay.level[0] ? 'Level up!' : 'Earned this match'}</span><b><Coins n={pay.coins} /></b></div></div>
        {pay.ach.map(k => <div key={k.id} class="award new"><Ic id={k.icon} /><span class="grow"><b>{k.name}</b><small>{k.desc}</small></span><Coins n={k.coins} /></div>)}
      </div>
    </div></div>
    <div class="row wrap foot"><Btn class="cream" g="home" onTap={() => app.quit()}>Menu</Btn><div class="grow" />
      {camp ? <Btn class="big green" g="two" onTap={() => app.quit(true, app.party === 'none' ? 'partner' : null)}>Find a friend</Btn> : <>
        {next && <Btn class="big green" g="next" disabled={app.asked} onTap={() => app.goNext()}>{app.asked ? `Asked ${them}` : 'Next mission'}</Btn>}
        <Btn class={`${next ? 'cream' : 'big'}${net && app.again.them ? ' pulse' : ''}`} g="redo" disabled={net && app.again.me} onTap={() => app.rematch()}>{net && app.again.me ? `Waiting for ${them}...` : net && app.again.them ? (r.coop ? `${them} wants another go!` : `${them} wants a rematch!`) : r.coop ? 'Try again' : 'Rematch'}</Btn></>}
    </div>
  </div></div>;
}
