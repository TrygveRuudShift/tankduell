/** Text that lives in the world: name tags, health bars, damage numbers and comic words. Plain DOM, moved with transforms. */
import type { Rig } from './camera.ts';
import './labels.css';

interface Floater { el: HTMLElement; x: number; y: number; t: number; life: number; vy: number; dx: number }
interface Tag { el: HTMLElement; bar: HTMLElement; lag: HTMLElement; sh: HTMLElement; hp: HTMLElement; st: HTMLElement; shown: number; last: string; hpNow: number; wait: number; seen: boolean; x: number; y: number }
export interface TagInfo { id: number; name: string; color: string; hp: number; max: number; shield: number; x: number; y: number; active: boolean; poison: number; frozen: number; burn: number; boss: boolean; hide: boolean; foe: boolean }

const el = (cls: string, parent?: HTMLElement, text = ''): HTMLElement => { const e = document.createElement('div'); e.className = cls; if (text) e.textContent = text; parent?.appendChild(e); return e; };

export class Labels {
  root: HTMLElement;
  private floats: Floater[] = [];
  private tags = new Map<number, Tag>();
  private stack = new Map<string, number>();
  visible = true;
  constructor(host: HTMLElement) { this.root = el('labels', host); }

  private float(e: HTMLElement, x: number, y: number, life: number, vy: number, dx = 0): void { this.floats.push({ el: e, x, y, t: 0, life, vy, dx }); if (this.floats.length > 26) { this.floats.shift()!.el.remove(); } }
  /** Numbers that pop out of whatever got hit. Several at once fan out so they stay readable. */
  number(x: number, y: number, text: string, kind: string, size = 1): void {
    const key = `${Math.round(x / 4)}`, n = this.stack.get(key) ?? 0;
    this.stack.set(key, n + 1); setTimeout(() => this.stack.set(key, Math.max(0, (this.stack.get(key) ?? 1) - 1)), 500);
    const e = el(`num num-${kind}`, this.root), i = el('num-in', e, text);
    i.style.fontSize = `${(1.35 * size).toFixed(2)}em`;
    this.float(e, x, y + 1.5 + n * 1.6, 1.15, 5, (n % 2 ? 1 : -1) * Math.min(3, n) * 1.4);
  }
  word(x: number, y: number, text: string, color: string, size = 1): void {
    const e = el('word', this.root), i = el('word-in', e, text);
    i.style.color = color; i.style.fontSize = `${(1.5 * size).toFixed(2)}em`; i.style.setProperty('--r', `${Math.round(Math.random() * 20 - 10)}deg`);
    this.float(e, x, y + 2, 0.95, 2.5);
  }
  note(x: number, y: number, text: string, color = '#ffffff'): void { const e = el('note', this.root), i = el('note-in', e, text); i.style.color = color; this.float(e, x, y + 3, 1.7, 3); }
  /** Speech bubble above a tank. */
  say(x: number, y: number, text: string, life = 1.9): void { const e = el('bubble', this.root); el('bubble-in', e, text); this.float(e, x, y + 7.4, life, 0); }

  tag(t: TagInfo, dt: number): void {
    let g = this.tags.get(t.id);
    if (!g) {
      const e = el(`tag${t.boss ? ' tag-boss' : ''}${t.foe ? ' tag-foe' : ''}`, this.root);
      el('tag-arrow', e); el('tag-name', e, t.name);
      const b = el('tag-bar', e);
      g = { el: e, lag: el('tag-lag', b), bar: el('tag-fill', b), sh: el('tag-shield', b), hp: el('tag-hp', e), st: el('tag-st', e), shown: t.hp, last: '', hpNow: t.hp, wait: 0, seen: true, x: 0, y: 0 };
      e.style.setProperty('--team', t.color);
      this.tags.set(t.id, g);
    }
    g.seen = true;
    if (t.hp < g.hpNow) g.wait = 0.55;
    g.hpNow = t.hp;
    g.wait -= dt;
    if (g.wait <= 0) g.shown += (t.hp - g.shown) * Math.min(1, dt * 6);
    if (t.hp > g.shown) g.shown = t.hp;
    const key = `${Math.ceil(t.hp)}|${Math.round(g.shown * 2)}|${t.shield}|${t.active}|${t.poison}|${t.frozen}|${t.burn > 0}|${t.hide}`;
    if (key !== g.last) {
      g.last = key;
      g.bar.style.transform = `scaleX(${Math.max(0, Math.min(1, t.hp / t.max))})`;
      g.lag.style.transform = `scaleX(${Math.max(0, Math.min(1, g.shown / t.max))})`;
      g.sh.style.transform = `scaleX(${Math.min(1, t.shield / t.max)})`;
      g.hp.textContent = String(Math.max(0, Math.ceil(t.hp))) + (t.shield > 0 ? ` +${Math.ceil(t.shield)}` : '');
      g.el.classList.toggle('on', t.active); g.el.classList.toggle('low', t.hp / t.max < 0.3); g.el.classList.toggle('gone', t.hide);
      g.st.className = `tag-st${t.poison > 0 ? ' psn' : ''}${t.frozen > 0 ? ' frz' : ''}${t.burn > 0 ? ' brn' : ''}`;
    }
    g.x = t.x; g.y = t.y;
  }
  reset(): void { for (const g of this.tags.values()) g.el.remove(); this.tags.clear(); for (const f of this.floats) f.el.remove(); this.floats = []; }

  update(dt: number, rig: Rig, w: number, h: number): void {
    this.root.style.display = this.visible ? '' : 'none';
    // Text scales a little with zoom, but never below what is readable.
    this.root.style.fontSize = `${Math.max(11.5, Math.min(22, (w / rig.w) * 1.75)).toFixed(1)}px`;
    this.floats = this.floats.filter(f => { f.t += dt; if (f.t < f.life) return true; f.el.remove(); return false; });
    for (const f of this.floats) {
      const u = f.t / f.life, s = rig.toScreen(f.x + f.dx * Math.min(1, u * 4), f.y + f.vy * (1 - (1 - u) * (1 - u)), 2);
      f.el.style.transform = `translate3d(${(s.u * w).toFixed(1)}px,${(s.v * h).toFixed(1)}px,0)`;
      f.el.style.opacity = u > 0.75 ? String((1 - u) * 4) : '1';
    }
    const list: Tag[] = [];
    for (const [id, g] of this.tags) { if (!g.seen) { g.el.remove(); this.tags.delete(id); continue; } g.seen = false; list.push(g); }
    // Keep tags of tanks that stand close together apart.
    const pos = list.map(g => { const s = rig.toScreen(g.x, g.y, 2); return { g, x: s.u * w, y: s.v * h }; }).sort((a, b) => b.y - a.y);
    const em = parseFloat(this.root.style.fontSize);
    for (let i = 0; i < pos.length; i++) for (let k = 0; k < i; k++) if (Math.abs(pos[i].x - pos[k].x) < em * 5 && Math.abs(pos[i].y - pos[k].y) < em * 2.5) pos[i].y = pos[k].y - em * 2.5;
    for (const p of pos) p.g.el.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`;
  }
  dispose(): void { this.root.remove(); }
}
