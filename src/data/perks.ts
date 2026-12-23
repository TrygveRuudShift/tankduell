/** Upgrade cards offered between waves in Last Stand. */
import type { Mods } from '../sim/types.ts';

export interface PerkDef {
  id: string;
  name: string;
  desc: string;
  tier: 1 | 2 | 3;
  max: number;
  mods?: Partial<Record<keyof Mods, number>>;       // added
  mul?: Partial<Record<keyof Mods, number>>;        // multiplied
  hp?: number;
  heal?: number;
  ammo?: string[];
  icon: string;
}

export const PERKS: PerkDef[] = [
  { id: 'plating', name: 'Extra Plating', desc: '+25 max HP, and heals you for it.', tier: 1, max: 5, hp: 25, icon: 'shield' },
  { id: 'powder', name: 'Double Powder', desc: '+15% damage.', tier: 1, max: 5, mul: { dmg: 1.15 }, icon: 'big' },
  { id: 'wide', name: 'Bigger Booms', desc: '+15% blast radius.', tier: 1, max: 4, mul: { rad: 1.15 }, icon: 'nuke' },
  { id: 'tank', name: 'Second Tank', desc: '+30% fuel.', tier: 1, max: 3, mul: { fuel: 1.3 }, icon: 'jet' },
  { id: 'tough', name: 'Riveted Hull', desc: 'Take 12% less damage.', tier: 1, max: 4, mul: { armor: 0.88 }, icon: 'girder' },
  { id: 'repairs', name: 'Pit Crew', desc: 'Repair 6 HP at the start of each turn.', tier: 1, max: 3, mods: { regen: 6 }, icon: 'repair' },
  { id: 'lucky', name: 'Rabbit Foot', desc: 'Rarer weapons turn up more often.', tier: 1, max: 3, mods: { luck: 0.6 }, icon: 'gift' },
  { id: 'patch', name: 'Full Service', desc: 'Heals you completely right now.', tier: 1, max: 9, heal: 999, icon: 'repair' },
  { id: 'supply', name: 'Care Package', desc: 'Three random weapons right now.', tier: 1, max: 9, ammo: ['?', '?', '?'], icon: 'gift' },
  { id: 'crit', name: 'Weak Spots', desc: '+15% chance to hit for 70% more.', tier: 2, max: 4, mods: { crit: 0.15 }, icon: 'eye' },
  { id: 'leech', name: 'Vampire Plating', desc: 'Heal for 12% of damage dealt.', tier: 2, max: 3, mods: { leech: 0.12 }, icon: 'leech' },
  { id: 'multi', name: 'Extra Barrel', desc: 'Every shell brings a friend. Each does a little less.', tier: 3, max: 2, mods: { shells: 1 }, icon: 'tri' },
  { id: 'ember', name: 'Hot Shells', desc: 'Explosions leave more burning embers.', tier: 2, max: 3, mods: { ember: 2 }, icon: 'napalm' },
  { id: 'chain', name: 'Static Charge', desc: '30% chance that a hit arcs lightning onwards.', tier: 2, max: 3, mods: { chain: 0.3 }, icon: 'tesla' },
  { id: 'venom', name: 'Rusty Shells', desc: 'Hits poison enemies for two turns.', tier: 2, max: 1, mods: { poison: 1 }, icon: 'acid' },
  { id: 'spring', name: 'Coil Springs', desc: 'One extra mid-air jump, and no fall damage.', tier: 1, max: 2, mods: { jumps: 1, nofall: 1 }, icon: 'bounce' },
  { id: 'stomper', name: 'Steel Boots', desc: 'Landing on enemies hurts twice as much.', tier: 1, max: 2, mul: { stomp: 2 }, icon: 'moose' },
  { id: 'bubble', name: 'Morning Bubble', desc: 'Start every wave with a 25 point shield.', tier: 2, max: 3, mods: { shieldStart: 25 }, icon: 'shield' },
  { id: 'hype', name: 'Main Character', desc: 'Your special charges 40% faster.', tier: 2, max: 3, mul: { ultGain: 1.4 }, icon: 'firework' },
  { id: 'shove', name: 'Heavy Rounds', desc: '+35% knockback.', tier: 1, max: 3, mul: { kb: 1.35 }, icon: 'glove' },
  { id: 'rubber', name: 'Rubber Shells', desc: 'Shells bounce once before they blow.', tier: 2, max: 1, mods: { bounce: 1 }, icon: 'bounce' },
  { id: 'hoard', name: 'Deep Pockets', desc: 'Crates give a bonus weapon and 10 HP.', tier: 2, max: 1, mods: { crateBonus: 1 }, icon: 'gift' },
  { id: 'arsenal', name: 'Heavy Delivery', desc: 'A Sunrise, a Black Hole and a Grand Piano.', tier: 3, max: 1, ammo: ['nuke', 'hole', 'piano'], icon: 'nuke' },
  { id: 'glass', name: 'Glass Cannon', desc: '+50% damage, but take 25% more.', tier: 3, max: 1, mul: { dmg: 1.5, armor: 1.25 }, icon: 'dart' },
];
export const PERK: Record<string, PerkDef> = Object.fromEntries(PERKS.map(p => [p.id, p]));
