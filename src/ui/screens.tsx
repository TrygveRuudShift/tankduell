/** Menu screens. The 3D stage shows through behind them. */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { audio } from '../audio/audio.ts';
import { ACHIEVEMENTS } from '../data/achievements.ts';
import { TRAILS } from '../data/cosmetics.ts';
import { CRITTER, CRITTERS } from '../data/critters.ts';
import { MAPS, MAP } from '../data/maps.ts';
import { MISSION, MISSIONS, WORLDS } from '../data/missions.ts';
import { MODE, MODE_LIST, MUTATORS, OPTIONS, VERSUS, WEAPON_RULE_DESC } from '../data/modes.ts';
import { TEAMS } from '../data/teams.ts';
import { UNITS } from '../data/units.ts';
import { WEAPONS } from '../data/weapons.ts';
import { dailyChoice } from '../game/config.ts';
import { buy, buyUp, levelAt, owns, rankName, save, totalStars, upCost, UPGRADES, wipe, xpFor, type Kind, type Profile } from '../game/progress.ts';
import { lanInfo } from '../net/lan.ts';
import { HATS } from '../render/hats.ts';
import { PAINTS } from '../render/paints.ts';
import type { ModeId, Rules } from '../sim/types.ts';
import { BOT_LEVELS, today, useApp, type App } from './app.ts';
import { Btn, Chip, Coins, Ha, Ic, Modal, Po, Pt, Stars, Top, Un, type Style } from './bits.tsx';
import { Scan } from './scan.tsx';
import { G } from './glyphs.tsx';

/** Built to run as a Claude page: `VITE_PAGE=<its address> npx vite build --base ./`. */
const PAGE = !!import.meta.env.VITE_PAGE;
const bg = (f: string): Style => ({ backgroundImage: `url(${import.meta.env.BASE_URL}art/${f}.webp)` });

// ---------------------------------------------------------------- title
export function Logo({ small }: { small?: boolean }): JSX.Element { return <div class={`logo${small ? ' small' : ''}`}><b aria-label="Tankduell">{[...'TANKDUELL'].map((c, i) => <i key={i} style={{ animationDelay: `${i * 0.05}s` }}>{c}</i>)}</b>{!small && <em>Critters. Cannons. Craters.</em>}</div>; }
export function Title(): JSX.Element {
  const app = useApp();
  return <button type="button" class="screen title tap" onClick={() => { audio.ui('start'); app.enter(); }}><Logo /><span class="press">{app.controls.touch ? 'Tap to play' : app.controls.pad ? 'Press A to play' : 'Click to play'}</span></button>;
}

// ---------------------------------------------------------------- home
function Badge(): JSX.Element {
  const l = levelAt(save.xp), a = xpFor(l), b = xpFor(l + 1);
  return <div class="badge"><span class="lv d">{l}</span><div><b class="d">{rankName(l)}</b><i><u style={{ width: `${((save.xp - a) / (b - a)) * 100}%` }} /></i></div></div>;
}
/** Name plates that follow the tanks on the stage. They also tell the stage how much room there is. */
function Plates(): JSX.Element {
  const app = useApp(), a = useRef<HTMLDivElement>(null), b = useRef<HTMLDivElement>(null);
  const measure = (): void => { const q = (s: string): DOMRect | undefined => document.querySelector(s)?.getBoundingClientRect(), H = innerHeight, t = q('.home .roof'), f = q('.home .tiles'); if (t && f) app.stage.room = [t.bottom / H, (f.top - Math.max(a.current?.offsetHeight ?? 0, b.current?.offsetHeight ?? 0) - 6) / H]; };
  useLayoutEffect(measure);
  useEffect(() => {
    app.hudFrame = () => { const W = innerWidth, H = innerHeight; for (const [r, i] of [[a, 0], [b, 1]] as const) if (r.current) { const s = app.stage.foot(i); r.current.style.transform = `translate(${(s.u * W).toFixed(1)}px, ${(s.v * H).toFixed(1)}px) translateX(-50%)`; } };
    addEventListener('resize', measure);
    return () => { app.hudFrame = null; removeEventListener('resize', measure); };
  }, []);
  const p = app.pal, rtt = Math.round(app.link.peer?.rtt ?? 0);
  return <>
    <div class="plate" ref={a}><span class="nm">{save.me.name}</span><span class="rl">{CRITTER[save.me.critter].species}</span></div>
    <div class="plate" ref={b}>{p ? <><span class="nm">{p.name}</span><span class="rl">{app.party === 'local' ? 'Same device' : app.party === 'bot' ? `${BOT_LEVELS[app.botLevel - 1]} bot` : app.link.status === 'lost' ? 'Reconnecting...' : `${app.link.peer?.kind === 'relay' ? 'Online, relayed' : app.link.via === 'lan' ? 'Wi-Fi' : 'Online'}${rtt ? `, ${rtt} ms` : ''}`}</span><Btn class="cream sm" g="two" onTap={() => app.open('partner')}>Change</Btn></>
      : <Btn class="gold pulse" g="plus" onTap={() => app.open('partner')}>Add player 2</Btn>}</div>
  </>;
}
export function Home(): JSX.Element {
  const app = useApp(), set = app.guest ? app.hostSet : null;
  const tile = ({ id, name, sub, color, pic, run }: { id: string; name: string; sub: string; color: string; pic: string; run: () => void }): JSX.Element => <button key={id} type="button" class="tile" style={{ '--c': color } as Style} onClick={() => { audio.ui('tap'); run(); }}><span class="pic" style={bg(pic)} /><span class="cap"><b>{name}</b><span>{sub}</span></span></button>;
  return <div class="screen home">
    <div class="roof">
      <div class="top"><Badge /><span class="pill"><Coins n={save.coins} /></span><div class="grow" /><Btn class="cream" g="star" label="Trophies" onTap={() => app.go('trophies')} /><Btn class="cream" g="gear" label="Settings" onTap={() => app.go('settings')} /></div>
      <div class="mark"><Logo small />{!save.seen.camp && <Btn class="green pulse" g="star" onTap={() => app.startTutorial()}>New here? Boot Camp</Btn>}</div>
    </div>
    <Plates />
    <div class="grow" />
    {set && <div class="row mid"><span class="pill">{app.link.them?.p.name} is choosing: {set.choice.mission ? MISSION[set.choice.mission]?.name : MODE[set.choice.mode].name}</span></div>}
    <div class="tiles">
      {tile({ id: 'vs', name: 'Versus', sub: `${VERSUS.length} ways to settle it`, color: '#e8632c', pic: 'mode-duel', run: () => app.need(() => app.go('versus')) })}
      {tile({ id: 'camp', name: 'Campaign', sub: `${totalStars()} of 75 stars`, color: '#2f9e57', pic: 'mode-mission', run: () => app.go('campaign') })}
      {tile({ id: 'stand', name: 'Last Stand', sub: save.best.wave ? `Best: wave ${save.best.wave}` : 'Robots. All of them.', color: '#7a5bd0', pic: 'mode-horde', run: () => app.go('stand') })}
      {tile({ id: 'garage', name: 'Garage', sub: `${save.own.hats.length + save.own.paints.length + save.own.trails.length} things owned`, color: '#12949f', pic: 'mode-showdown', run: () => { app.garageWho = 0; app.go('garage'); } })}
    </div>
  </div>;
}

/** Who is the second player? */
export function Partner(): JSX.Element {
  const app = useApp();
  const row = ({ g, name, text, run, c }: { g: string; name: string; text: string; run: () => void; c: string }): JSX.Element => <button type="button" class="choice" style={{ '--c': c } as Style} onClick={() => { audio.ui('tap'); run(); }}><G n={g} /><span><b>{name}</b><span>{text}</span></span></button>;
  return <Modal title="Who is playing?" onClose={() => app.open(null)} w="34rem">
    {row({ g: 'pad', c: '#ef6a3a', name: 'Same device', text: 'Take turns on one screen.', run: () => app.setParty('local') })}
    {row({ g: 'globe', c: '#19a0ac', name: 'Two devices', text: PAGE ? 'Scan a code and play on two phones.' : 'Online with a code, or on the same Wi-Fi.', run: () => { const s = app.sheet; void s; app.sheet = null; app.go('together'); } })}
    {row({ g: 'bot', c: '#7a5bd0', name: 'A bot', text: 'Practice. It will not hold a grudge.', run: () => app.setParty('bot') })}
    <div class="row wrap"><span class="lbl">Bot skill</span>{BOT_LEVELS.map((l, i) => <Chip key={l} on={app.botLevel === i + 1} onTap={() => { app.botLevel = i + 1; app.keepSetup(); }}>{l}</Chip>)}</div>
    {app.party !== 'none' && <Btn class="cream" onTap={() => (app.party === 'net' ? app.leaveParty() : app.setParty('none'))}>{app.party === 'net' ? 'Leave this party' : 'Play alone'}</Btn>}
  </Modal>;
}

// ---------------------------------------------------------------- versus
export function MapStrip({ value, onPick, none }: { value: string; onPick: (id: string) => void; none?: string }): JSX.Element {
  return <div class="scroll x"><div class="maps">
    <button type="button" class={`map rnd${value === 'random' ? ' on' : ''}`} onClick={() => { audio.ui('tick'); onPick('random'); }}><Ic id="dice" s="3rem" /><b>{none ?? 'Random'}</b></button>
    {MAPS.map(m => <button key={m.id} type="button" class={`map${value === m.id ? ' on' : ''}`} style={bg(`map-${m.id}`)} onClick={() => { audio.ui('tick'); onPick(m.id); }}><b>{m.name}</b></button>)}
  </div></div>;
}
function Option({ k, mode, app }: { k: keyof Rules; mode: ModeId; app: App }): JSX.Element {
  const o = OPTIONS[k], m = MODE[mode], v = app.rulesOf(mode)[k], vals = k === 'length' && m.length ? m.length.values.map(n => ({ v: n as number | string, label: String(n) })) : o?.values ?? [];
  return <div class="opt"><b>{k === 'length' && m.length ? m.length.label : o?.label}</b><div class="row wrap">{vals.map(q => <Chip key={String(q.v)} on={q.v === v} onTap={() => app.setRule(mode, k, q.v)}>{q.label}</Chip>)}</div>{k === 'weapons' && <p class="sub note">{WEAPON_RULE_DESC[String(v)]}</p>}</div>;
}
export function Versus(): JSX.Element {
  const app = useApp(), vs = app.vs, m = MODE[vs.mode], [tab, setTab] = useState<'match' | 'rules' | 'chaos'>('match'), on = vs.mutators.filter(k => !m.noMutators?.includes(k)).length;
  const toggle = (id: (typeof MUTATORS)[number]['id']): void => { vs.mutators = vs.mutators.includes(id) ? vs.mutators.filter(k => k !== id) : [...vs.mutators, id].slice(-4); app.keepSetup(); };
  return <div class="screen dim">
    <Top title="Versus" onBack={() => app.back()}><Btn class="violet" g="dice" onTap={() => { app.surprise(); setTab('match'); }}>Surprise us</Btn></Top>
    <div class="split vs">
      <div class="scroll modes fade">{VERSUS.map(id => <button key={id} type="button" class={`mode${id === vs.mode ? ' on' : ''}`} style={{ '--c': MODE[id].color } as Style} onClick={() => { audio.ui('tap'); vs.mode = id; app.keepSetup(); }}><span class="pic" style={bg(`mode-${id}`)} /><b>{MODE[id].name}</b></button>)}</div>
      <div class="tin col fit">
        <div class="row sp"><span class="ttl">{m.name}</span></div>
        <p class="lead">{m.desc}</p>
        <div class="tabs"><Chip on={tab === 'match'} onTap={() => setTab('match')}>Match</Chip><Chip on={tab === 'rules'} onTap={() => setTab('rules')}>Rules</Chip><Chip on={tab === 'chaos'} onTap={() => setTab('chaos')}>{on ? `Mutators (${on})` : 'Mutators'}</Chip></div>
        <div class="scroll grow col">
          {tab === 'match' && <>
            <ul class="how">{m.how.map(h => <li key={h}>{h}</li>)}</ul>
            {vs.mode !== 'golf' ? <MapStrip value={vs.map} onPick={id => { vs.map = id; app.keepSetup(); }} /> : <p class="sub">Every hole is a new course.</p>}
            {m.options.filter(k => k === 'length' || k === 'rounds' || k === 'weapons').map(k => <Option key={k} k={k} mode={vs.mode} app={app} />)}
            <div class="opt"><b>Sides</b><div class="row wrap"><Chip on={!vs.team} onTap={() => { vs.team = false; app.keepSetup(); }}>Each other</Chip><Chip on={vs.team} onTap={() => { vs.team = true; app.keepSetup(); }}>Together against bots</Chip></div></div>
          </>}
          {tab === 'rules' && m.options.filter(k => k !== 'length' && k !== 'rounds' && k !== 'weapons').map(k => <Option key={k} k={k} mode={vs.mode} app={app} />)}
          {tab === 'chaos' && <><p class="sub">Pick up to four. They stack.</p><div class="muts">{MUTATORS.filter(q => !m.noMutators?.includes(q.id)).map(q => <button key={q.id} type="button" class={`mut${vs.mutators.includes(q.id) ? ' on' : ''}`} aria-pressed={vs.mutators.includes(q.id)} onClick={() => { audio.ui('tick'); toggle(q.id); }}><Ic id={q.icon} s="2.6rem" /><span><b>{q.name}</b><span>{q.desc}</span></span></button>)}</div></>}
        </div>
        <Btn class="big" g={app.guest ? 'heart' : 'play'} sound="start" onTap={() => app.startVersus()}>{app.guest ? `Suggest to ${app.link.them?.p.name}` : 'Start'}</Btn>
      </div>
    </div>
  </div>;
}

// ---------------------------------------------------------------- campaign
export const missionOpen = (id: string): boolean => { const i = MISSIONS.findIndex(m => m.id === id); return i === 0 || (save.stars[MISSIONS[i - 1].id] ?? 0) > 0; };
const SPOT = [[11, 66], [30, 42], [49, 64], [68, 38], [87, 58]], ART = ['apple', 'needle', 'troll', 'kettle', 'luna'], HARD = ['Relaxed', 'Normal', 'Tough'];
export function Campaign(): JSX.Element {
  const app = useApp(), c = app.camp, W = WORLDS[c.world], list = MISSIONS.filter(m => m.world === c.world), sel = list.find(m => m.id === c.mission) ?? list.find(m => !save.stars[m.id] && missionOpen(m.id)) ?? list[0], open = missionOpen(sel.id) || app.guest;
  const count = new Map<string, number>(); for (const [u] of sel.enemies) count.set(u, (count.get(u) ?? 0) + 1);
  return <div class="screen dim">
    <Top title="Campaign" onBack={() => app.back()}><div class="tabs worlds">{WORLDS.map(w => { const ok = missionOpen(`${w.id + 1}-1`); return <Chip key={w.id} on={w.id === c.world} disabled={!ok && !app.guest} onTap={() => { c.world = w.id; c.mission = ''; app.keepSetup(); }}>{w.name}</Chip>; })}</div><span class="pill"><Stars n={1} of={1} />{totalStars()} / 75</span><Btn class="teal" g="gear" label="Workshop" onTap={() => { app.garageWho = 0; tabMem = 'work'; app.go('garage'); }} /></Top>
    <div class="split camp">
      <div class="world" style={bg(`map-${ART[c.world]}`)}>
        <svg class="path" viewBox="0 0 100 100" preserveAspectRatio="none"><path d={`M${SPOT.map(p => p.join(' ')).join(' L')}`} vector-effect="non-scaling-stroke" /></svg>
        {list.map((m, i) => { const ok = missionOpen(m.id), boss = m.goal.k === 'boss'; return <button key={m.id} type="button" class={`node${m.id === sel.id ? ' on' : ''}${ok ? '' : ' off'}${boss ? ' boss' : ''}`} style={{ left: `${SPOT[i][0]}%`, top: `${SPOT[i][1]}%`, '--c': boss ? '#d5493f' : W.color } as Style} aria-label={m.name} onClick={() => { audio.ui('tick'); c.mission = m.id; app.keepSetup(); }}><span class="dot">{ok ? boss ? <Un id={m.enemies[0][0]} s="4.6rem" /> : i + 1 : <Ic id="lock" s="2.2rem" />}</span>{ok && <Stars n={save.stars[m.id] ?? 0} />}</button>; })}
      </div>
      <div class="tin col fit">
        <div class="row sp"><span class="ttl">{sel.name}</span><Stars n={save.stars[sel.id] ?? 0} /></div>
        <div class="scroll grow col">
          <p class="lead">{open ? sel.brief : 'Finish the mission before this one first.'}</p>
          {open && <><div class="row wrap foes">{[...count].map(([u, n]) => <span key={u} class="foe" title={UNITS[u].blurb}><Un id={u} s="3.4rem" />{n > 1 && <b class="d">x{n}</b>}</span>)}</div>
            <ul class="goals"><li><Stars n={1} of={1} />{sel.goal.text}</li><li><Stars n={1} of={1} />Finish within {sel.par} rounds</li><li><Stars n={1} of={1} />{sel.bonus.text}</li></ul></>}
          <div class="opt"><b>Difficulty</b><div class="row wrap">{HARD.map((h, i) => <Chip key={h} on={c.hard === i} onTap={() => { c.hard = i; app.keepSetup(); }}>{h}</Chip>)}</div></div>
          <p class="sub note">{app.party === 'none' ? 'Playing alone you drive both tanks.' : `You and ${app.pal?.name}, side by side.`}</p>
        </div>
        <div class="row"><Btn class="cream" g="two" label="Change partner" onTap={() => app.open('partner')} /><div class="grow" /><Btn class="big green" g={app.guest ? 'heart' : 'play'} sound="start" disabled={!open} onTap={() => app.startMission(sel.id)}>{app.guest ? 'Suggest' : 'Start'}</Btn></div>
      </div>
    </div>
  </div>;
}

// ---------------------------------------------------------------- last stand
export function Stand(): JSX.Element {
  const app = useApp(), s = app.stand, d = dailyChoice(today()), done = save.best.daily === today();
  const kind = ({ id, name, text, icon, best }: { id: typeof s.kind; name: string; text: string; icon: string; best: string }): JSX.Element => <button type="button" class={`choice${s.kind === id ? ' on' : ''}`} onClick={() => { audio.ui('tap'); s.kind = id; app.bump(); }}><Ic id={icon} s="4rem" /><span class="grow"><b>{name}</b><span>{text}</span></span><span class="pill">{best}</span></button>;
  return <div class="screen dim">
    <Top title="Last Stand" onBack={() => app.back()}><Btn class="teal tight" g="gear" onTap={() => { app.garageWho = 0; tabMem = 'work'; app.go('garage'); }}>Workshop</Btn></Top>
    <div class="split stand">
      <div class="scroll col">
        {kind({ id: 'endless', name: 'Endless', text: 'Wave after wave. A boss every fifth. Pick an upgrade after each one.', icon: 'shield', best: save.best.wave ? `Wave ${save.best.wave}` : 'New' })}
        {kind({ id: 'rush', name: 'Boss Rush', text: 'All five bosses in a row, each on its home turf.', icon: 'crown', best: save.best.bossRush ? `${save.best.bossRush} of 5` : 'New' })}
        {kind({ id: 'daily', name: 'Daily Challenge', text: 'Same map, same waves, same twists for everyone today.', icon: 'clock', best: done ? `Wave ${save.best.dailyWave}` : 'Today' })}
      </div>
      <div class="tin col fit">
        <span class="ttl">{s.kind === 'endless' ? 'Endless' : s.kind === 'rush' ? 'Boss Rush' : 'Daily Challenge'}</span>
        <div class="scroll grow col">
          {s.kind === 'daily' ? <><p class="lead">On {MAP[d.map].name}, with:</p>{d.mutators.map(k => { const m = MUTATORS.find(q => q.id === k)!; return <div key={k} class="mut on"><Ic id={m.icon} s="2.8rem" /><span><b>{m.name}</b><span>{m.desc}</span></span></div>; })}</>
            : <>{s.kind === 'endless' && <MapStrip value={s.map} onPick={id => { s.map = id; app.bump(); }} />}
              <div class="opt"><b>Difficulty</b><div class="row wrap">{HARD.map((h, i) => <Chip key={h} on={s.hard === i} onTap={() => { s.hard = i; app.bump(); }}>{h}</Chip>)}</div></div>
              {(['weapons', 'turn', 'preview'] as const).map(k => <div class="opt" key={k}><b>{OPTIONS[k].label}</b><div class="row wrap">{OPTIONS[k].values.filter(v => k !== 'weapons' || v.v === 'hand' || v.v === 'arsenal').map(v => <Chip key={String(v.v)} on={(s.rules[k] ?? app.rulesOf('horde')[k]) === v.v} onTap={() => { (s.rules as Record<string, unknown>)[k] = v.v; app.bump(); }}>{v.label}</Chip>)}</div></div>)}</>}
          <p class="sub note">Friends who fall come back on the next wave.</p>
        </div>
        <div class="row"><Btn class="cream" g="two" label="Change partner" onTap={() => app.open('partner')} /><div class="grow" /><Btn class="big violet" g={app.guest ? 'heart' : 'play'} sound="start" onTap={() => app.startStand()}>{app.guest ? 'Suggest' : 'Start'}</Btn></div>
      </div>
    </div>
  </div>;
}

// ---------------------------------------------------------------- garage
let tabMem: 'critter' | Kind | 'work' = 'critter';
export function Garage(): JSX.Element {
  const app = useApp(), [tab, setTab] = useState(tabMem), who = app.party === 'local' ? app.garageWho : 0, me = who ? save.pal : save.me, [look, setLook] = useState<Partial<Profile>>({}), [name, setName] = useState<string | null>(null), cur = { ...me, ...look };
  useEffect(() => { tabMem = tab; setLook({}); }, [tab, who]);
  // Try things on before buying them.
  useEffect(() => { const p = who ? { me: save.me, pal: cur } : { me: cur, pal: app.pal }; app.stage.show(p.me, p.pal); app.stage.set('garage', who); return () => { app.refreshStage(); }; }, [cur.critter, cur.paint, cur.hat, cur.trail, who]);
  const c = CRITTER[cur.critter];
  const item = (k: Kind, f: 'hat' | 'paint' | 'trail', { id, name: n, price }: { id: string; name: string; price: number }, children: ComponentChildren): JSX.Element => { const have = owns(k, id); return <button key={id} type="button" class={`card tap${cur[f] === id ? ' on' : ''}${have ? '' : ' no'}`} onClick={() => { audio.ui('tick'); if (have) { setLook({}); app.setProfile(who, { [f]: id }); } else setLook({ [f]: id }); }}>{children}<b>{n}</b>{have ? <small>{me[f] === id ? 'In use' : 'Owned'}</small> : <Coins n={price} />}</button>; };
  const want: { k: Kind; f: 'hat' | 'paint' | 'trail'; id: string; price: number; name: string } | null = look.hat ? { k: 'hats', f: 'hat', ...HATS.find(h => h.id === look.hat)! } : look.paint ? { k: 'paints', f: 'paint', ...PAINTS.find(h => h.id === look.paint)! } : look.trail ? { k: 'trails', f: 'trail', ...TRAILS.find(h => h.id === look.trail)! } : null;
  return <div class="screen">
    <Top title="Garage" onBack={() => app.back()}>{app.party === 'local' && <><Chip on={!who} onTap={() => { app.garageWho = 0; app.bump(); }}>{save.me.name}</Chip><Chip on={!!who} onTap={() => { app.garageWho = 1; app.bump(); }}>{save.pal.name}</Chip></>}<span class="pill"><Coins n={save.coins} /></span></Top>
    <div class="split garage">
      <div class="who"><input class="field" maxLength={14} aria-label="Name" value={name ?? me.name} onInput={e => setName((e.target as HTMLInputElement).value)} onBlur={() => { if (name !== null) app.setProfile(who, { name }); setName(null); }} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} /></div>
      <div class="tin col fit">
        <div class="tabs">{([['critter', 'Critter'], ['paints', 'Paint'], ['hats', 'Hats'], ['trails', 'Trails'], ['work', 'Workshop']] as const).map(([k, l]) => <Chip key={k} on={tab === k} onTap={() => setTab(k)}>{l}</Chip>)}</div>
        <div class="scroll grow fade">
          {tab === 'critter' && <><div class="grid crit">{CRITTERS.map(k => <button key={k.id} type="button" class={`card tap${cur.critter === k.id ? ' on' : ''}`} onClick={() => { audio.ui('tick'); audio.voice(k.id, k.quote); app.setProfile(who, { critter: k.id }); }}><Po id={k.id} s="4.6rem" /><b>{k.name}</b><small>{k.role}</small></button>)}</div>
            <div class="bio"><div class="row"><p class="quote grow">"{c.quote}"</p><span class="st"><Ic id="heart" s="1.8rem" /><b class="d">{c.hp}</b><Ic id="jet" s="1.8rem" /><b class="d">{c.fuel}</b></span></div><p><b class="d">{c.passive}.</b> {c.passiveDesc}</p><p class="row"><Ic id={c.ult} s="3rem" /><span><b class="d">{WEAPONS[c.ult].name}.</b> {WEAPONS[c.ult].desc}</span></p></div></>}
          {tab === 'paints' && <div class="grid">{PAINTS.map(p => item('paints', 'paint', p, <Pt id={p.id} s="5.4rem" />))}</div>}
          {tab === 'hats' && <div class="grid">{HATS.map(p => item('hats', 'hat', p, <Ha id={p.id} s="4.8rem" />))}</div>}
          {tab === 'trails' && <div class="grid">{TRAILS.map(p => item('trails', 'trail', p, <i class={`trail tr-${p.id}`} />))}</div>}
          {tab === 'work' && <div class="col"><p class="sub">Permanent upgrades for the campaign and Last Stand. Versus stays fair.</p>{UPGRADES.map(u => { const n = save.up[u.id], max = n >= u.max; return <div key={u.id} class="mut row"><Ic id={u.icon} s="3.2rem" /><span class="grow"><b>{u.name}</b><span>{u.desc} per level</span></span><span class="ups">{Array.from({ length: u.max }, (_, i) => <i key={i} class={`pip${i < n ? ' on' : ''}`} />)}</span><Btn class="gold sm" sound="buy" disabled={max || save.coins < upCost(u)} onTap={() => { if (buyUp(u)) { if (app.link.joined) app.link.tellMe(); app.bump(); } }}>{max ? 'Full' : <Coins n={upCost(u)} />}</Btn></div>; })}</div>}
        </div>
        {want && !owns(want.k, want.id) && <Btn class="gold big" sound="buy" disabled={save.coins < want.price} onTap={() => { if (buy(want.k, want.id, want.price)) { setLook({}); app.setProfile(who, { [want.f]: want.id }); app.view.cheer(who, 1.6); } }}>{save.coins < want.price ? <>You need <Coins n={want.price - save.coins} /> more</> : <>Buy for <Coins n={want.price} /></>}</Btn>}
      </div>
    </div>
  </div>;
}

// ---------------------------------------------------------------- two devices
function Qr({ text }: { text: string }): JSX.Element | null {
  const [svg, set] = useState('');
  useEffect(() => { let on = true; void import('qrcode-generator').then(m => { const q = (m.default ?? m)(0, 'M'); q.addData(text); q.make(); if (on) set(q.createSvgTag({ cellSize: 4, margin: 0, scalable: true })); }); return () => { on = false; }; }, [text]);
  return svg ? <div class="qr" aria-label="QR code with the link" dangerouslySetInnerHTML={{ __html: svg }} /> : <div class="qr" />;
}
/** Plain http addresses, such as the Wi-Fi server's, have no clipboard API. The old way still works there. */
async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* not available here */ }
  const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.append(t); t.select();
  try { return document.execCommand('copy'); } catch { return false; } finally { t.remove(); }
}
export function Together(): JSX.Element {
  const app = useApp(), L = app.link, [code, setCode] = useState(''), st = L.status, url = L.room?.url || (L.room ? `${location.origin}/?join=${L.room.code}` : ''), local = /^(localhost|127\.|\[::1)/.test(location.hostname);
  useEffect(() => { if (!app.lan) return; const t = setInterval(() => { void lanInfo().then(i => { app.lan = i ?? app.lan; app.bump(); }); }, 2000); return () => clearInterval(t); }, [!!app.lan]);
  // On the computer that runs the server, "localhost" is useless to a phone.
  const share = local && app.lan?.urls[0] && L.via === 'lan' ? url.replace(location.origin, app.lan.urls[0].replace(/:\d+$/, `:${location.port}`)) : url;
  const sheet = !PAGE && !!navigator.share && app.controls.touch;
  const send = async (): Promise<void> => {
    if (sheet) { try { await navigator.share({ title: 'Tankduell', text: `Play Tankduell with me. Code: ${L.room?.code}`, url: share }); } catch { /* they closed the share sheet */ } return; }
    if (await copyText(share)) app.toast('Link copied', 'check'); else app.toast(`Could not copy. The link is ${share}`);
  };
  const [cam, setCam] = useState<MediaStream | null>(null), [camErr, setCamErr] = useState('');
  const scan = async (): Promise<void> => {
    setCamErr('');
    try { setCam(await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })); }
    catch (e) { setCamErr((e as Error).name === 'NotFoundError' ? 'No camera found. Type the code instead.' : "The game may not use the camera here. Scan with your phone's own camera app, or type the code."); }
  };
  return <div class="screen dim">
    {cam && <Scan stream={cam} onClose={() => setCam(null)} onCode={c => { setCam(null); audio.ui('pop'); void app.join(c); }} />}
    <Top title="Two devices" onBack={() => { if (st !== 'joined' && st !== 'lost') L.close(); app.back(); }} />
    {st === 'off' || st === 'error' ? <div class="split together">
      <div class="tin col">
        <span class="ttl">Start a room</span>
        <p class="lead">You get a code. Your friend types it in, or scans it.</p>
        {app.lan && <Btn class="big green" g="wifi" onTap={() => void app.hostLan()}>On this Wi-Fi</Btn>}
        <Btn class={app.lan ? 'teal' : 'big teal'} g="globe" onTap={() => void app.hostOnline()}>{PAGE ? 'Get a code' : 'Online'}</Btn>
        {st === 'error' && <p class="err" role="alert">{L.error}</p>}
        <p class="sub note">{app.lan ? 'This page comes from a computer on your network, so Wi-Fi play works without internet.' : PAGE ? 'Your friend needs this page too: press Share at the top and invite them by email. Both of you must be signed in to Claude.' : 'On the same Wi-Fi, the two devices talk directly to each other. To play with no internet at all, run the Wi-Fi server from the project folder: npm start'}</p>
      </div>
      <div class="tin col">
        <span class="ttl">Join a room</span>
        <form class="col" onSubmit={e => { e.preventDefault(); if (code.length >= 4) void app.join(code); }}>
          <input class="field code" maxLength={5} autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck={false} placeholder="CODE" aria-label="Room code" value={code} onInput={e => setCode((e.target as HTMLInputElement).value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
          <Btn class="big" g="next" disabled={code.length < 4} onTap={() => void app.join(code)}>Join</Btn>
        </form>
        {!!navigator.mediaDevices?.getUserMedia && <Btn class="teal" g="cam" onTap={() => void scan()}>Scan a code</Btn>}
        {camErr && <p class="err" role="alert">{camErr}</p>}
        {app.lan?.rooms.map(r => <button key={r.code} type="button" class="choice" onClick={() => void app.join(r.code)}><Po id={r.critter || 'fox'} s="3.4rem" /><span><b>{r.name}</b><span>On this Wi-Fi, tap to join</span></span></button>)}
      </div>
    </div>
      : <div class="center"><div class="tin col mid wide">
        {(st === 'opening' || st === 'joining') && <><Ic id="clock" s="5rem" class="spin" /><span class="ttl">{st === 'opening' ? 'Opening a room...' : 'Looking for that room...'}</span></>}
        {st === 'waiting' && <><p class="lead">Scan this with the other phone, or enter</p><span class="code">{L.room?.code}</span><Qr text={share} /><div class="row wrap mid"><Btn class="teal" g={sheet ? 'share' : 'copy'} onTap={() => void send()}>{sheet ? 'Share the link' : 'Copy the link'}</Btn></div><p class="sub">Waiting for player 2...</p></>}
        {(st === 'joined' || st === 'lost') && <><Po id={L.them?.p.critter ?? 'fox'} mood="happy" s="7rem" /><span class="ttl">{st === 'lost' ? `Reconnecting to ${L.them?.p.name}...` : `You are playing with ${L.them?.p.name}`}</span><Btn class="red" onTap={() => app.leaveParty()}>Leave</Btn></>}
        {(st === 'opening' || st === 'joining' || st === 'waiting') && <Btn class="cream" onTap={() => L.close()}>Cancel</Btn>}
      </div></div>}
  </div>;
}

// ---------------------------------------------------------------- settings
export function SettingsBody(): JSX.Element {
  const app = useApp(), o = save.opt, [sure, setSure] = useState(false), set = (p: Partial<typeof o>): void => { Object.assign(o, p); app.applyOptions(); };
  const slide = ({ k, label }: { k: 'sfx' | 'music' | 'voice'; label: string }): JSX.Element => <label class="opt"><b>{label}</b><input type="range" min={0} max={1} step={0.05} value={o[k]} style={{ '--v': `${o[k] * 100}%` } as Style} onInput={e => set({ [k]: Number((e.target as HTMLInputElement).value) })} onChange={() => { if (k === 'sfx') audio.ui('pop'); if (k === 'voice') audio.voice(save.me.critter, 'Testing, testing!'); }} /></label>;
  const choose = <T,>({ label, v, of, on }: { label: string; v: T; of: [T, string][]; on: (v: T) => void }): JSX.Element => <div class="opt"><b>{label}</b><div class="row wrap">{of.map(([k, l]) => <Chip key={l} on={k === v} onTap={() => on(k)}>{l}</Chip>)}</div></div>;
  return <>
    {slide({ k: 'sfx', label: 'Sound' })}{slide({ k: 'music', label: 'Music' })}{slide({ k: 'voice', label: 'Voices' })}
    {choose({ label: 'Graphics', v: o.quality, of: [['auto', 'Auto'], [0, 'Low'], [1, 'Medium'], [2, 'High']], on: v => set({ quality: v }) })}
    {choose({ label: 'Screen shake', v: o.shake, of: [[1, 'Full'], [0.2, 'Calm']], on: v => set({ shake: v }) })}
    {choose({ label: 'Aiming', v: o.aim, of: [['drag', 'Point where to shoot'], ['sling', 'Pull back to shoot']] as [typeof o.aim, string][], on: v => set({ aim: v }) })}
    {choose({ label: 'Fire button', v: o.fire, of: [['tap', 'Tap'], ['hold', 'Hold to charge']] as [typeof o.fire, string][], on: v => set({ fire: v }) })}
    {choose({ label: 'Controls', v: o.lefty, of: [[false, 'Right-handed'], [true, 'Left-handed']], on: v => set({ lefty: v }) })}
    {choose({ label: 'Vibration', v: o.vibrate, of: [[true, 'On'], [false, 'Off']], on: v => set({ vibrate: v }) })}
    {choose({ label: 'Hints', v: o.hints, of: [[true, 'On'], [false, 'Off']], on: v => { if (v) save.seen = save.seen.camp ? { camp: 1 } : {}; set({ hints: v }); } })}
    <div class="row wrap">
      {document.fullscreenEnabled && <Btn class="teal" g="full" onTap={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => (screen.orientation as { lock?: (o: string) => Promise<void> }).lock?.('landscape')).catch(() => {}); }}>Full screen</Btn>}
      {!app.session && <Btn class="cream" g="star" onTap={() => { app.sheet = null; app.startTutorial(); }}>Boot Camp</Btn>}
      {!app.session && <Btn class={sure ? 'red' : 'cream'} onTap={() => { if (sure) { wipe(); app.applyOptions(); app.refreshStage(); } setSure(!sure); }}>{sure ? 'Yes, erase everything' : 'Erase progress'}</Btn>}
    </div>
  </>;
}
export function Settings(): JSX.Element { const app = useApp(); return <div class="screen dim"><Top title="Settings" onBack={() => app.back()} /><div class="center"><div class="tin col fit wide"><div class="scroll col grow"><SettingsBody /></div></div></div></div>; }

// ---------------------------------------------------------------- trophies
export function Trophies(): JSX.Element {
  const app = useApp(), s = save.stats, r = Object.values(save.rivals).sort((a, b) => b.last - a.last), got = ACHIEVEMENTS.filter(a => save.ach[a.id]).length;
  return <div class="screen dim">
    <Top title="Trophies" onBack={() => app.back()}><span class="pill"><Ic id="trophy" s="1.6rem" />{got} / {ACHIEVEMENTS.length}</span></Top>
    <div class="split tro">
      <div class="scroll tgrid fade">{ACHIEVEMENTS.map(a => { const ok = !!save.ach[a.id]; return <div key={a.id} class={`tr${ok ? ' ok' : ''}`}><Ic id={a.icon} s="3.2rem" /><span class="grow"><b>{a.name}</b><span>{a.desc}</span></span>{!ok && <Coins n={a.coins} />}</div>; })}</div>
      <div class="scroll col fade">
        <div class="tin col"><span class="ttl">Rivals</span>{r.length ? r.slice(0, 8).map(q => <div key={q.name} class="riv"><Po id={q.critter} s="3rem" /><b class="grow d">{q.name}</b><span class="d"><i style={{ color: TEAMS[0].deep }}>{q.w}</i> : <i style={{ color: TEAMS[1].deep }}>{q.l}</i></span></div>) : <p class="sub">Play a friend and the score is kept here. Forever.</p>}</div>
        <div class="tin col"><span class="ttl">Service record</span>{([['Matches', s.played], ['Wins', s.won], ['Knockouts', s.kos], ['Damage dealt', s.dmg], ['Shots fired', s.shots], ['Time in the tank', `${Math.floor(s.secs / 3600)} h ${Math.floor((s.secs % 3600) / 60)} min`]] as const).map(([k, v]) => <div key={k} class="row sp"><span>{k}</span><b class="d">{v}</b></div>)}</div>
      </div>
    </div>
  </div>;
}
void MODE_LIST;
