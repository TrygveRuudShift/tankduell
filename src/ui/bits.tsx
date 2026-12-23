/** Shared pieces: sprites from the rendered sheets, buttons, chips, stars and modals. */
import type { ComponentChildren, CSSProperties, JSX } from 'preact';
import ids from '../../public/art/icons.json';
import { CRITTERS } from '../data/critters.ts';
import { UNIT_LIST } from '../data/units.ts';
import { audio } from '../audio/audio.ts';
import { HATS } from '../render/hats.ts';
import { PAINTS } from '../render/paints.ts';
import { G } from './glyphs.tsx';

type Style = CSSProperties & Record<`--${string}`, string | number>;
const at = new Map((ids as string[]).map((k, i) => [k, i]));
const ROWS = Math.ceil((ids as string[]).length / 12) - 1;
const HAT_AT = new Map(HATS.filter(h => h.id !== 'none').map((h, i) => [h.id, i]));

/** Weapon, crate or trophy icon. */
export function Ic({ id, s, class: c = '' }: { id: string; s?: string; class?: string }): JSX.Element { const i = at.get(id) ?? at.get('pea')!; return <i class={`ic ${c}`} style={{ '--x': i % 12, '--y': Math.floor(i / 12), '--rows': ROWS, ...(s ? { '--s': s } : {}) } as Style} />; }
export type Mood = 'calm' | 'happy' | 'worry' | 'ko';
export function Po({ id, mood = 'calm', s, class: c = '' }: { id: string; mood?: Mood; s?: string; class?: string }): JSX.Element { return <i class={`po ${c}`} style={{ '--x': Math.max(0, CRITTERS.findIndex(k => k.id === id)), '--y': ['calm', 'happy', 'worry', 'ko'].indexOf(mood), ...(s ? { '--s': s } : {}) } as Style} />; }
export function Un({ id, s }: { id: string; s?: string }): JSX.Element { const i = Math.max(0, UNIT_LIST.findIndex(u => u.id === id)); return <i class="un" style={{ '--x': i % 7, '--y': Math.floor(i / 7), ...(s ? { '--s': s } : {}) } as Style} />; }
export function Ha({ id, s }: { id: string; s?: string }): JSX.Element { const i = HAT_AT.get(id); return i === undefined ? <i class="ha" style={{ background: 'none', ...(s ? { '--s': s } : {}) } as Style} /> : <i class="ha" style={{ '--x': i % 8, '--y': Math.floor(i / 8), ...(s ? { '--s': s } : {}) } as Style} />; }
export function Pt({ id, s }: { id: string; s?: string }): JSX.Element { const i = Math.max(0, PAINTS.findIndex(p => p.id === id)); return <i class="pt" style={{ '--x': i % 7, '--y': Math.floor(i / 7), ...(s ? { '--s': s } : {}) } as Style} />; }

export interface BtnProps { class?: string; onTap?: () => void; children?: ComponentChildren; disabled?: boolean; g?: string; label?: string; sound?: string; style?: Style }
/** Enamel button. Icon-only ones need a `label` for screen readers. */
export function Btn({ class: c = '', onTap, children, disabled, g, label, sound = 'tap', style }: BtnProps): JSX.Element {
  return <button type="button" class={`btn ${c}${!children ? ' sq' : ''}`} disabled={disabled} aria-label={label} title={label} style={style} onClick={() => { audio.ui(sound); onTap?.(); }}>{g && <G n={g} />}{children && <span>{children}</span>}</button>;
}
export function Chip({ on, onTap, children, disabled }: { on?: boolean; onTap?: () => void; children: ComponentChildren; disabled?: boolean }): JSX.Element { return <button type="button" class={`chip${on ? ' on' : ''}`} disabled={disabled} aria-pressed={!!on} onClick={() => { audio.ui('tick'); onTap?.(); }}>{children}</button>; }
export function Stars({ n, of = 3 }: { n: number; of?: number }): JSX.Element { return <span class="stars" aria-label={`${n} of ${of} stars`}>{Array.from({ length: of }, (_, i) => <G key={i} n="star" class={i < n ? 's1' : 's0'} />)}</span>; }
export function Coins({ n }: { n: number }): JSX.Element { return <span class="coin"><Ic id="coin" />{n}</span>; }
export function Top({ title, onBack, children }: { title: string; onBack: () => void; children?: ComponentChildren }): JSX.Element { return <div class="top"><Btn class="cream" g="back" label="Back" sound="back" onTap={onBack} /><h1>{title}</h1><div class="grow gap" />{children}</div>; }
export function Modal({ title, onClose, children, w, foot }: { title?: string; onClose?: () => void; children: ComponentChildren; w?: string; foot?: ComponentChildren }): JSX.Element {
  return <div class="modal" role="dialog" aria-modal="true" aria-label={title} onClick={e => { if (e.target === e.currentTarget) onClose?.(); }}>
    <div class="tin" style={w ? { '--mw': w } as Style : undefined}>
      {(title || onClose) && <div class="row sp"><span class="ttl">{title}</span>{onClose && <Btn class="cream sm" g="close" label="Close" sound="back" onTap={onClose} />}</div>}
      <div class="scroll col grow">{children}</div>
      {foot}
    </div>
  </div>;
}
export type { Style };
