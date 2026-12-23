/** Puts the right screen, sheet and notices on top of the 3D view. */
import type { JSX } from 'preact';
import { useApp } from './app.ts';
import { Btn, Ic, type Style } from './bits.tsx';
import { Hud } from './hud.tsx';
import { Arsenal, Between, Draft, Emotes, Help, Leave, Pause, Peek, Perks, Results, SettingsSheet, Talk, Waiting } from './overlays.tsx';
import { Campaign, Garage, Home, Partner, Settings, Stand, Title, Together, Trophies, Versus } from './screens.tsx';

const SCREENS: Record<string, () => JSX.Element> = { title: Title, home: Home, versus: Versus, campaign: Campaign, stand: Stand, garage: Garage, together: Together, settings: Settings, trophies: Trophies };
const SHEETS: Record<string, () => JSX.Element | null> = { partner: Partner, pause: Pause, settings: SettingsSheet, help: Help, leave: Leave, arsenal: Arsenal, emote: Emotes };

export function Root(): JSX.Element {
  const app = useApp(), Screen = SCREENS[app.screen], Sheet = app.sheet ? SHEETS[app.sheet] : null, match = app.screen === 'match' && app.session, b = app.banner;
  return <>
    {Screen && <Screen key={app.screen} />}
    {match && <>
      {!app.results && <Hud key={app.session!.choice.seed} />}
      {b && !app.results && <div class="banner" key={b.id} style={b.color ? { '--t': b.color } as Style : undefined}><div><b>{b.text}</b>{b.sub && <span>{b.sub}</span>}</div></div>}
      <Waiting /><Perks /><Draft /><Between /><Talk /><Results /><Peek />
    </>}
    {Sheet && <Sheet key={app.sheet} />}
    <div class="toast" role="status">{app.toasts.map(t => <div key={t.id} class={t.act ? 'pe' : ''}>{t.icon && <Ic id={t.icon} s="1.9rem" />}<span>{t.text}</span>{t.act && <><Btn class="green sm" onTap={() => { app.dropToast(t); t.act!.run(); }}>{t.act.label}</Btn><Btn class="slate sm" g="close" label="Dismiss" onTap={() => app.dropToast(t)} /></>}</div>)}</div>
    <div class={`curtain${app.curtain ? ' on' : ''}`} aria-hidden={!app.curtain}><div class="tip"><Ic id="big" /><span>{app.tip}</span></div></div>
  </>;
}
