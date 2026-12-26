/**
 * Weapon catalogue. A weapon says how it is aimed and launched; a shell spec says how the projectile behaves;
 * a boom spec says what the explosion does. Most weapons are pure data. The odd ones name a behaviour in sim/shells.ts.
 */
export interface Boom {
  r: number;               // crater radius
  dmg: number;
  dr?: number;             // damage radius, default r * 1.35 + 1
  kb: number;              // knockback speed
  fx?: string;             // visual style
  fire?: number;           // burning droplets
  freeze?: number;
  poison?: number;
  leech?: number;
  pull?: boolean;          // drag towards the shooter instead of away
  noDig?: boolean;
  zap?: number;
}

export interface ShellSpec {
  r: number;
  g?: number;
  wind?: number;
  hit?: 'boom' | 'bounce' | 'roll' | 'drill' | 'pass' | 'brain';
  tank?: 'boom' | 'bounce' | 'pass' | 'brain';
  e?: number;
  f?: number;
  bounces?: number;
  each?: Boom;             // explosion on every bounce
  fuse?: number;
  life?: number;
  boom?: Boom;
  split?: { at: 'apex' | 'end'; k: string; n: number; speed: number; up: number; fan: number };
  brain?: string;
  model?: string;
  trail?: string;
  spin?: number;
  wet?: 'float' | 'boom';
}

export type AimKind = 'arc' | 'target' | 'self' | 'line';

export interface WeaponDef {
  id: string;
  name: string;
  desc: string;
  tier: 1 | 2 | 3 | 4;
  aim: AimKind;
  shell?: string;
  n?: number;
  spread?: number;
  delay?: number;
  spd?: number;
  free?: boolean;          // utility: does not end the turn
  range?: number;          // max distance for target aiming
  price: number;
  pack: number;
  stock: number;           // count in the full arsenal
  trigger?: string;        // label for the second press while the shell is live
  ai?: { k: 'arc' | 'strike' | 'line' | 'roll' | 'none'; dmg: number; r: number; w: number };
  icon?: string;           // model used for the icon, defaults to the shell model
  special?: boolean;       // never handed out by crates, hands or drafts
}

export const SHELLS: Record<string, ShellSpec> = {
  pea: { r: 0.55, boom: { r: 5.4, dmg: 28, kb: 15 } },
  big: { r: 0.9, boom: { r: 8.6, dmg: 44, kb: 24, fx: 'big' }, model: 'big' },
  tri: { r: 0.5, boom: { r: 4.2, dmg: 16, kb: 11 }, model: 'tri' },
  dart: { r: 0.4, g: 0.3, wind: 0, boom: { r: 2.6, dmg: 40, dr: 2.2, kb: 17, fx: 'spark' }, model: 'dart', trail: 'rail' },
  bounce: { r: 0.8, hit: 'bounce', e: 0.72, f: 0.96, bounces: 4, each: { r: 3.4, dmg: 13, kb: 13, fx: 'pop' }, boom: { r: 4.4, dmg: 20, kb: 16, fx: 'pop' }, life: 600, model: 'bounce', spin: 6 },
  cluster: { r: 0.8, boom: { r: 4, dmg: 14, kb: 12 }, split: { at: 'end', k: 'bomblet', n: 7, speed: 17, up: 18, fan: 1 }, model: 'cluster', spin: 4 },
  bomblet: { r: 0.45, boom: { r: 3.3, dmg: 11, kb: 10 }, model: 'bomblet', spin: 9 },
  drill: { r: 0.7, hit: 'drill', boom: { r: 7, dmg: 40, kb: 26, fx: 'big' }, model: 'drill', brain: 'drill' },
  roller: { r: 1.1, hit: 'roll', boom: { r: 6.4, dmg: 38, kb: 22 }, model: 'roller', spin: 1 },
  napalm: { r: 0.8, boom: { r: 2.6, dmg: 10, kb: 6, fx: 'fire', fire: 18 }, model: 'napalm', trail: 'fire' },
  mud: { r: 0.9, hit: 'brain', tank: 'brain', brain: 'mud', model: 'mud', trail: 'drip' },
  bomb: { r: 0.6, wind: 0.35, boom: { r: 4.8, dmg: 17, kb: 14 }, model: 'bomb' },
  homing: { r: 0.6, wind: 0.2, brain: 'homing', boom: { r: 5.2, dmg: 31, kb: 18 }, model: 'homing', trail: 'jet' },
  hole: { r: 0.8, hit: 'brain', tank: 'brain', brain: 'hole', boom: { r: 7, dmg: 34, kb: 26, fx: 'void' }, model: 'hole', trail: 'void' },
  warp: { r: 0.7, hit: 'brain', tank: 'brain', brain: 'warp', model: 'warp', trail: 'warp', wind: 0.5 },
  nade: { r: 0.75, hit: 'bounce', tank: 'bounce', e: 0.5, f: 0.86, bounces: 99, fuse: 180, boom: { r: 7.2, dmg: 46, kb: 28, fx: 'big' }, model: 'nade', spin: 8 },
  nuke: { r: 1.2, boom: { r: 17, dmg: 72, dr: 24, kb: 48, fx: 'nuke', poison: 2 }, model: 'nuke', trail: 'heavy' },
  orbital: { r: 0.1, brain: 'orbital', hit: 'brain', tank: 'pass', model: 'none' },
  tesla: { r: 0.7, boom: { r: 3, dmg: 18, kb: 9, fx: 'zap', zap: 3 }, model: 'tesla', trail: 'zap' },
  frost: { r: 0.8, boom: { r: 5.4, dmg: 20, kb: 9, fx: 'frost', freeze: 1 }, model: 'frost', trail: 'snow' },
  acid: { r: 0.8, hit: 'brain', tank: 'brain', brain: 'acid', boom: { r: 3.4, dmg: 12, kb: 6, fx: 'acid', poison: 3, dr: 8 }, model: 'acid', trail: 'acid' },
  boomer: { r: 0.7, g: 0.42, wind: 0, brain: 'boomer', boom: { r: 5, dmg: 36, kb: 19 }, model: 'boomer', spin: 16 },
  leech: { r: 0.7, boom: { r: 4.8, dmg: 27, kb: 12, fx: 'blood', leech: 0.7 }, model: 'leech', trail: 'blood' },
  chick: { r: 1, hit: 'brain', tank: 'boom', brain: 'chick', boom: { r: 7.2, dmg: 46, kb: 28, fx: 'feather' }, model: 'chick', wet: 'boom' },
  pinata: { r: 1.1, hit: 'brain', tank: 'brain', brain: 'pinata', boom: { r: 3.4, dmg: 14, kb: 14, fx: 'party' }, model: 'pinata', spin: 3 },
  candy: { r: 0.45, hit: 'bounce', e: 0.66, f: 0.94, bounces: 2, boom: { r: 2.8, dmg: 9, kb: 9, fx: 'candy' }, model: 'candy', spin: 10, life: 400 },
  piano: { r: 2.4, wind: 0, g: 1.3, boom: { r: 6.4, dmg: 48, dr: 7.5, kb: 24, fx: 'piano' }, model: 'piano' },
  quake: { r: 0.1, brain: 'quake', hit: 'brain', tank: 'pass', model: 'none' },
  minelayer: { r: 0.8, hit: 'brain', tank: 'brain', brain: 'mines', model: 'mines', spin: 4 },
  firework: { r: 0.6, wind: 0.6, boom: { r: 3.4, dmg: 14, kb: 12, fx: 'party' }, split: { at: 'apex', k: 'spark', n: 14, speed: 24, up: 5, fan: 2 }, model: 'firework', trail: 'party' },
  spark: { r: 0.35, g: 0.75, boom: { r: 2.7, dmg: 9, kb: 8, fx: 'party' }, model: 'spark', trail: 'party' },
  meteor: { r: 1, wind: 0, g: 0.5, boom: { r: 5, dmg: 18, kb: 15, fx: 'fire', fire: 2 }, model: 'meteor', trail: 'fire' },
  glove: { r: 1, g: 0.55, wind: 0.2, boom: { r: 2.4, dmg: 9, dr: 5, kb: 68, fx: 'punch' }, model: 'glove', trail: 'puff' },
  plunger: { r: 0.8, g: 0.55, wind: 0.2, boom: { r: 0.8, dmg: 8, dr: 5.5, kb: 60, fx: 'plop', pull: true, noDig: true }, model: 'plunger', trail: 'puff' },
  swap: { r: 0.7, hit: 'brain', tank: 'brain', brain: 'swap', model: 'swap', trail: 'warp' },
  snow: { r: 0.9, hit: 'roll', brain: 'snow', boom: { r: 3.4, dmg: 18, kb: 18, fx: 'frost' }, model: 'snow', trail: 'snow', spin: 1 },
  volcano: { r: 0.8, hit: 'brain', tank: 'brain', brain: 'volcano', boom: { r: 3.6, dmg: 12, kb: 10, fx: 'fire' }, model: 'volcano', trail: 'fire' },
  lava: { r: 0.5, wind: 0.4, boom: { r: 2.7, dmg: 8, kb: 7, fx: 'fire', fire: 1 }, model: 'lava', trail: 'fire' },
  disco: { r: 1, hit: 'bounce', tank: 'bounce', e: 0.5, f: 0.8, bounces: 99, fuse: 110, brain: 'disco', boom: { r: 4, dmg: 14, kb: 12, fx: 'party' }, model: 'disco', spin: 3 },
  pineapple: { r: 0.9, hit: 'bounce', tank: 'bounce', e: 0.45, f: 0.86, bounces: 99, fuse: 170, boom: { r: 5.4, dmg: 24, kb: 18, fx: 'big' }, split: { at: 'end', k: 'pine', n: 5, speed: 14, up: 26, fan: 1 }, model: 'pineapple', spin: 6 },
  pine: { r: 0.7, boom: { r: 6, dmg: 25, kb: 22, fx: 'big' }, model: 'pine', spin: 9 },
  ufo: { r: 0.1, brain: 'ufo', hit: 'brain', tank: 'pass', model: 'ufo' },
  hive: { r: 0.9, hit: 'brain', tank: 'brain', brain: 'hive', boom: { r: 2.6, dmg: 8, kb: 6, fx: 'honey' }, model: 'hive', spin: 5 },
  bee: { r: 0.4, g: 0, wind: 0, hit: 'pass', tank: 'brain', brain: 'bee', model: 'bee', life: 330 },
  twister: { r: 0.8, hit: 'brain', tank: 'pass', brain: 'twister', model: 'twister', trail: 'puff' },
  ghost: { r: 0.8, hit: 'pass', wind: 0.6, boom: { r: 4.6, dmg: 34, kb: 18, fx: 'ghost' }, model: 'ghost', trail: 'ghost' },
  moose: { r: 3.4, wind: 0, g: 1.4, hit: 'brain', tank: 'pass', brain: 'moose', boom: { r: 7, dmg: 27, dr: 8, kb: 24, fx: 'stone' }, model: 'moose' },
  saw: { r: 1.1, hit: 'brain', tank: 'brain', brain: 'saw', boom: { r: 2.4, dmg: 32, dr: 3.2, kb: 26, fx: 'spark' }, model: 'saw', spin: 20 },
  timebomb: { r: 1, hit: 'brain', tank: 'bounce', brain: 'timebomb', model: 'timebomb', spin: 4 },
  // Critter specials
  slam: { r: 2.2, g: 1, wind: 0, hit: 'brain', tank: 'pass', brain: 'slam', boom: { r: 7.4, dmg: 38, dr: 11, kb: 34, fx: 'stone' }, model: 'none' },
  firestorm: { r: 1.1, wind: 0, g: 0.5, boom: { r: 5.2, dmg: 17, kb: 14, fx: 'fire', fire: 6 }, model: 'meteor', trail: 'fire' },
  blizzard: { r: 0.8, wind: 0, g: 0.5, boom: { r: 4.4, dmg: 11, dr: 8, kb: 8, fx: 'frost', freeze: 1 }, model: 'icicle', trail: 'snow' },
  // Critter golf
  golf: { r: 1, hit: 'bounce', tank: 'pass', e: 0.5, f: 0.9, bounces: 999, brain: 'golf', model: 'golf', spin: 2, life: 1500 },
  // Enemy ammunition
  e_shell: { r: 0.6, boom: { r: 4.2, dmg: 13, kb: 12 }, model: 'e_shell' },
  e_mortar: { r: 0.8, boom: { r: 6, dmg: 19, kb: 17 }, model: 'e_mortar' },
  e_bolt: { r: 0.4, g: 0.12, wind: 0, boom: { r: 2.2, dmg: 17, dr: 2.4, kb: 13, fx: 'zap' }, model: 'e_bolt', trail: 'rail' },
  e_bomb: { r: 0.7, wind: 0.2, boom: { r: 4.8, dmg: 16, kb: 14 }, model: 'bomb' },
  e_fire: { r: 0.6, boom: { r: 2.4, dmg: 8, kb: 6, fx: 'fire', fire: 7 }, model: 'napalm', trail: 'fire' },
  e_ice: { r: 0.6, boom: { r: 4, dmg: 11, kb: 9, fx: 'frost', freeze: 1 }, model: 'frost', trail: 'snow' },
  e_rock: { r: 1.5, boom: { r: 6.6, dmg: 22, kb: 24, fx: 'stone' }, model: 'rock', spin: 4 },
  e_plasma: { r: 0.9, g: 0, wind: 0, brain: 'homing', boom: { r: 5, dmg: 20, kb: 17, fx: 'void' }, model: 'plasma', trail: 'void', life: 480 },
  e_ink: { r: 0.9, boom: { r: 4.4, dmg: 13, kb: 14, fx: 'acid', poison: 1 }, model: 'ink', trail: 'drip' },
};

const W = (d: WeaponDef): WeaponDef => d;

export const WEAPON_LIST: WeaponDef[] = [
  // ---- Everyday shells
  W({ id: 'pea', name: 'Pocket Shell', desc: 'Your trusty basic round. Never runs out.', tier: 1, aim: 'arc', shell: 'pea', price: 0, pack: 0, stock: -1, ai: { k: 'arc', dmg: 28, r: 5.4, w: 1 } }),
  W({ id: 'big', name: 'Big Bertha', desc: 'A fat shell with a wide blast and a deep crater.', tier: 2, aim: 'arc', shell: 'big', spd: 0.94, price: 150, pack: 2, stock: 3, ai: { k: 'arc', dmg: 44, r: 8.6, w: 1.2 } }),
  W({ id: 'tri', name: 'Triple Threat', desc: 'Three shells in a tidy fan.', tier: 1, aim: 'arc', shell: 'tri', n: 3, spread: 4, price: 100, pack: 3, stock: 4, ai: { k: 'arc', dmg: 28, r: 6, w: 1 } }),
  W({ id: 'dart', name: 'Rail Dart', desc: 'Flat, fast and ignores wind. Small but hits like a truck.', tier: 2, aim: 'arc', shell: 'dart', spd: 1.7, price: 150, pack: 2, stock: 3, ai: { k: 'arc', dmg: 40, r: 2.2, w: 1.1 } }),
  W({ id: 'bounce', name: 'Bouncy Betty', desc: 'Explodes on every bounce. Send her down a hill.', tier: 1, aim: 'arc', shell: 'bounce', price: 120, pack: 2, stock: 3, ai: { k: 'arc', dmg: 24, r: 4, w: 0.8 } }),
  W({ id: 'cluster', name: 'Cluster Muck', desc: 'Bursts into seven angry bomblets on impact.', tier: 2, aim: 'arc', shell: 'cluster', price: 180, pack: 2, stock: 2, ai: { k: 'arc', dmg: 40, r: 8, w: 1.2 } }),
  W({ id: 'drill', name: 'Mole Missile', desc: 'Digs straight through the ground, then goes off.', tier: 2, aim: 'arc', shell: 'drill', price: 180, pack: 2, stock: 2, trigger: 'Detonate', ai: { k: 'arc', dmg: 36, r: 6, w: 0.7 } }),
  W({ id: 'roller', name: 'Bowling Bomb', desc: 'Rolls downhill until it finds a tank. Strike!', tier: 1, aim: 'arc', shell: 'roller', price: 120, pack: 2, stock: 3, trigger: 'Detonate', ai: { k: 'roll', dmg: 36, r: 6.4, w: 1 } }),
  W({ id: 'nade', name: 'Fuse Grenade', desc: 'Bounces around for three seconds. Then: boom.', tier: 2, aim: 'arc', shell: 'nade', spd: 0.86, price: 150, pack: 2, stock: 3, ai: { k: 'arc', dmg: 34, r: 6, w: 0.6 } }),
  W({ id: 'boomer', name: 'Boomerang', desc: 'Curves back the way it came. Hit them from behind.', tier: 2, aim: 'arc', shell: 'boomer', price: 140, pack: 2, stock: 2, ai: { k: 'arc', dmg: 36, r: 5, w: 0.9 } }),
  W({ id: 'homing', name: 'Bloodhound', desc: 'A rocket that turns and sniffs out the nearest enemy.', tier: 3, aim: 'arc', shell: 'homing', price: 250, pack: 1, stock: 1, ai: { k: 'arc', dmg: 31, r: 5.2, w: 1.3 } }),
  W({ id: 'ghost', name: 'Boo! Shell', desc: 'Passes through terrain. Only tanks can stop it.', tier: 3, aim: 'arc', shell: 'ghost', price: 220, pack: 1, stock: 1, ai: { k: 'arc', dmg: 34, r: 4.6, w: 1.3 } }),
  W({ id: 'glove', name: 'Boxing Glove', desc: 'Barely hurts. Launches them into next week.', tier: 2, aim: 'arc', shell: 'glove', spd: 1.15, price: 130, pack: 2, stock: 2, ai: { k: 'arc', dmg: 20, r: 3.4, w: 0.9 } }),
  W({ id: 'plunger', name: 'Toilet Plunger', desc: 'Sticks and yanks the target towards you. Mind the gap.', tier: 2, aim: 'arc', shell: 'plunger', spd: 1.15, price: 130, pack: 2, stock: 1, ai: { k: 'arc', dmg: 14, r: 3.6, w: 0.5 } }),
  // ---- Elements
  W({ id: 'napalm', name: 'Hot Sauce', desc: 'Splashes burning sauce over everything nearby.', tier: 2, aim: 'arc', shell: 'napalm', price: 160, pack: 2, stock: 2, ai: { k: 'arc', dmg: 34, r: 6, w: 1 } }),
  W({ id: 'flame', name: "Dragon's Breath", desc: 'Point-blank flamethrower. Keep the marshmallows ready.', tier: 2, aim: 'line', range: 30, price: 150, pack: 2, stock: 2, icon: 'dragon', ai: { k: 'line', dmg: 36, r: 24, w: 1.2 } }),
  W({ id: 'frost', name: 'Snow Cone', desc: 'Freezes tanks to the spot for a turn and ices the ground.', tier: 2, aim: 'arc', shell: 'frost', price: 150, pack: 2, stock: 2, ai: { k: 'arc', dmg: 24, r: 5.4, w: 1 } }),
  W({ id: 'acid', name: 'Acid Reflux', desc: 'Melts the ground and poisons tanks for three turns.', tier: 2, aim: 'arc', shell: 'acid', price: 170, pack: 2, stock: 2, ai: { k: 'arc', dmg: 32, r: 6, w: 1 } }),
  W({ id: 'tesla', name: 'Thunder Jar', desc: 'Lightning jumps between tanks that stand too close.', tier: 2, aim: 'arc', shell: 'tesla', price: 160, pack: 2, stock: 2, ai: { k: 'arc', dmg: 38, r: 7, w: 1.1 } }),
  W({ id: 'leech', name: 'Vampire Shell', desc: 'Heals you for most of the damage it deals.', tier: 3, aim: 'arc', shell: 'leech', price: 220, pack: 1, stock: 1, ai: { k: 'arc', dmg: 34, r: 4.8, w: 1.2 } }),
  W({ id: 'snow', name: 'Snowball Effect', desc: 'Rolls, grows, and hits harder the further it goes.', tier: 2, aim: 'arc', shell: 'snow', price: 150, pack: 2, stock: 2, trigger: 'Burst', ai: { k: 'roll', dmg: 34, r: 5, w: 1 } }),
  W({ id: 'volcano', name: 'Pocket Volcano', desc: 'Plant it. Then stand very far back.', tier: 3, aim: 'arc', shell: 'volcano', price: 240, pack: 1, stock: 1, ai: { k: 'arc', dmg: 46, r: 7, w: 1.2 } }),
  // ---- Direct fire
  W({ id: 'shotgun', name: 'Boomstick', desc: 'Seven pellets, short range, big shove.', tier: 1, aim: 'line', range: 42, price: 120, pack: 2, stock: 3, icon: 'boomstick', ai: { k: 'line', dmg: 42, r: 26, w: 1.3 } }),
  W({ id: 'laser', name: 'Laser Pointer', desc: 'Burns straight through hills and everyone behind them.', tier: 3, aim: 'line', range: 150, price: 250, pack: 1, stock: 1, icon: 'laser', ai: { k: 'line', dmg: 36, r: 90, w: 1.3 } }),
  W({ id: 'saw', name: 'Buzzkill', desc: 'A saw blade that hugs the ground and cuts what it meets.', tier: 3, aim: 'arc', shell: 'saw', price: 220, pack: 1, stock: 1, ai: { k: 'roll', dmg: 32, r: 5, w: 1 } }),
  // ---- Called in from above
  W({ id: 'strike', name: 'Air Mail', desc: 'Tap a spot. Five parcels, express delivery.', tier: 2, aim: 'target', shell: 'bomb', price: 220, pack: 1, stock: 1, icon: 'plane', ai: { k: 'strike', dmg: 40, r: 9, w: 1.1 } }),
  W({ id: 'meteor', name: 'Meteor Shower', desc: 'Make a wish. Then duck.', tier: 3, aim: 'target', shell: 'meteor', price: 300, pack: 1, stock: 1, icon: 'meteor', ai: { k: 'strike', dmg: 44, r: 10, w: 1.1 } }),
  W({ id: 'piano', name: 'Grand Piano', desc: 'Drops a full-size concert grand. Encore optional.', tier: 2, aim: 'target', shell: 'piano', price: 200, pack: 1, stock: 1, icon: 'piano', ai: { k: 'strike', dmg: 48, r: 7, w: 1.2 } }),
  W({ id: 'orbital', name: 'Sky Laser', desc: 'A beam from orbit sweeps across the spot you pick.', tier: 3, aim: 'target', shell: 'orbital', price: 280, pack: 1, stock: 1, icon: 'satellite', ai: { k: 'strike', dmg: 44, r: 6, w: 1.2 } }),
  W({ id: 'ufo', name: 'Abduction', desc: 'They come in peace. They leave with your opponent.', tier: 3, aim: 'target', shell: 'ufo', price: 260, pack: 1, stock: 1, icon: 'ufo', ai: { k: 'strike', dmg: 32, r: 20, w: 1.1 } }),
  // ---- Weird science
  W({ id: 'hole', name: 'Black Hole', desc: 'Sucks everything in for three seconds, then burps.', tier: 3, aim: 'arc', shell: 'hole', price: 280, pack: 1, stock: 1, ai: { k: 'arc', dmg: 42, r: 9, w: 1.2 } }),
  W({ id: 'chick', name: 'Kamikaze Chicken', desc: 'Runs forward, hops over things and explodes on command.', tier: 3, aim: 'arc', shell: 'chick', spd: 0.8, price: 240, pack: 1, stock: 1, trigger: 'Cluck!', ai: { k: 'roll', dmg: 46, r: 7, w: 1.1 } }),
  W({ id: 'pinata', name: 'Piñata', desc: 'Exploding candy for everyone. Drops a crate too.', tier: 2, aim: 'arc', shell: 'pinata', price: 170, pack: 1, stock: 1, ai: { k: 'arc', dmg: 36, r: 7, w: 1 } }),
  W({ id: 'firework', name: 'Grand Finale', desc: 'Bursts at the top of its arc into fourteen sparks.', tier: 2, aim: 'arc', shell: 'firework', price: 170, pack: 2, stock: 2, trigger: 'Burst', ai: { k: 'arc', dmg: 26, r: 8, w: 0.6 } }),
  W({ id: 'hive', name: 'Bee Hive', desc: 'Ten furious bees. They remember faces.', tier: 3, aim: 'arc', shell: 'hive', price: 230, pack: 1, stock: 1, ai: { k: 'arc', dmg: 40, r: 14, w: 1.2 } }),
  W({ id: 'twister', name: 'Twister', desc: 'A tornado that picks tanks up and throws them away.', tier: 3, aim: 'arc', shell: 'twister', price: 240, pack: 1, stock: 1, ai: { k: 'roll', dmg: 30, r: 8, w: 1 } }),
  W({ id: 'disco', name: 'Disco Inferno', desc: 'Bounces, stops, then lasers go everywhere.', tier: 3, aim: 'arc', shell: 'disco', spd: 0.86, price: 250, pack: 1, stock: 1, ai: { k: 'arc', dmg: 34, r: 8, w: 0.8 } }),
  W({ id: 'quake', name: 'Earthshaker', desc: 'Everyone standing on the ground gets tossed. Except you.', tier: 3, aim: 'self', shell: 'quake', price: 260, pack: 1, stock: 1, icon: 'quake', ai: { k: 'strike', dmg: 26, r: 99, w: 0.8 } }),
  W({ id: 'mines', name: 'Mine Craft', desc: 'Scatters five proximity mines. Watch your step.', tier: 2, aim: 'arc', shell: 'minelayer', price: 150, pack: 2, stock: 2, ai: { k: 'arc', dmg: 24, r: 7, w: 0.6 } }),
  W({ id: 'timebomb', name: 'Time Bomb', desc: 'Goes off after the next turn. Run!', tier: 3, aim: 'arc', shell: 'timebomb', price: 220, pack: 1, stock: 1, ai: { k: 'arc', dmg: 40, r: 9, w: 0.8 } }),
  W({ id: 'mud', name: 'Mud Pie', desc: 'Buries the target under a pile of fresh dirt.', tier: 1, aim: 'arc', shell: 'mud', price: 80, pack: 3, stock: 3, ai: { k: 'arc', dmg: 8, r: 5, w: 0.25 } }),
  W({ id: 'gift', name: 'Mystery Gift', desc: 'Could be anything. Even a nuke. Even a mud pie.', tier: 2, aim: 'arc', price: 150, pack: 2, stock: 2, icon: 'gift', ai: { k: 'arc', dmg: 30, r: 5, w: 0.7 } }),
  // ---- Legendary
  W({ id: 'nuke', name: 'Sunrise', desc: 'A second sun, briefly. Leaves radiation behind.', tier: 4, aim: 'arc', shell: 'nuke', spd: 0.9, price: 500, pack: 1, stock: 0, ai: { k: 'arc', dmg: 72, r: 20, w: 1.6 } }),
  W({ id: 'pineapple', name: 'Pineapple Express', desc: 'One pineapple becomes five. All of them explode.', tier: 4, aim: 'arc', shell: 'pineapple', spd: 0.86, price: 450, pack: 1, stock: 0, ai: { k: 'arc', dmg: 54, r: 10, w: 1.2 } }),
  W({ id: 'moose', name: 'Concrete Moose', desc: 'Thirty tonnes of Norwegian wildlife, straight down.', tier: 4, aim: 'target', shell: 'moose', price: 480, pack: 1, stock: 0, icon: 'moose', ai: { k: 'strike', dmg: 60, r: 9, w: 1.6 } }),
  W({ id: 'flood', name: 'Bath Time', desc: 'Someone left the tap on. The water rises for good.', tier: 4, aim: 'self', price: 400, pack: 1, stock: 0, icon: 'flood', ai: { k: 'none', dmg: 0, r: 0, w: 0 } }),
  // ---- Utilities: free actions, one per turn
  W({ id: 'shield', name: 'Bubble Shield', desc: 'Soaks up the next 30 damage. Free action.', tier: 2, aim: 'self', free: true, price: 140, pack: 1, stock: 2, icon: 'shield' }),
  W({ id: 'repair', name: 'Duct Tape', desc: 'Fixes 25 HP and cures burns and poison. Free action.', tier: 2, aim: 'self', free: true, price: 160, pack: 1, stock: 1, icon: 'repair' }),
  W({ id: 'jet', name: 'Jetpack', desc: 'Hold jump to fly this turn. Free action.', tier: 2, aim: 'self', free: true, price: 130, pack: 1, stock: 2, icon: 'jet' }),
  W({ id: 'girder', name: 'Girder', desc: 'Place a steel beam. Bridge, roof or wall. Free action.', tier: 1, aim: 'target', free: true, range: 48, price: 80, pack: 2, stock: 3, icon: 'girder' }),
  W({ id: 'warp', name: 'Teleporter', desc: 'Tap somewhere. Be there. Free action.', tier: 3, aim: 'target', free: true, price: 160, pack: 1, stock: 1, icon: 'warp' }),
  W({ id: 'portal', name: 'Portal Pair', desc: 'Opens one portal at your muzzle and one where you tap. Free action.', tier: 3, aim: 'target', free: true, price: 200, pack: 1, stock: 1, icon: 'portal' }),
  W({ id: 'gust', name: 'Wind Machine', desc: 'Turns the wind to full strength the way you aim. Free action.', tier: 1, aim: 'self', free: true, price: 70, pack: 2, stock: 2, icon: 'gust' }),
  W({ id: 'sentry', name: 'Sentry Buddy', desc: 'Drops a little turret that shoots after each of your turns. Free action.', tier: 3, aim: 'self', free: true, price: 220, pack: 1, stock: 1, icon: 'sentry' }),
  W({ id: 'swap', name: 'Switcheroo', desc: 'Swaps places with the tank it hits.', tier: 2, aim: 'arc', shell: 'swap', price: 150, pack: 1, stock: 1, ai: { k: 'none', dmg: 0, r: 0, w: 0 } }),
  // ---- Mode specials
  W({ id: 'golf', name: 'Critter Cannonball', desc: 'You are the ball. Land it in the hole.', tier: 1, aim: 'arc', shell: 'golf', price: 0, pack: 0, stock: 0, special: true, ai: { k: 'arc', dmg: 20, r: 6, w: 1 } }),
  // ---- Critter specials
  W({ id: 'u_bear', name: 'Belly Flop', desc: 'Leap at a spot and flatten whatever is there.', tier: 4, aim: 'target', range: 60, price: 0, pack: 0, stock: 0, special: true, icon: 'slam', ai: { k: 'strike', dmg: 38, r: 11, w: 1.4 } }),
  W({ id: 'u_fox', name: 'Firestorm', desc: 'Rain burning comets on a spot.', tier: 4, aim: 'target', shell: 'firestorm', price: 0, pack: 0, stock: 0, special: true, icon: 'meteor', ai: { k: 'strike', dmg: 52, r: 11, w: 1.4 } }),
  W({ id: 'u_penguin', name: 'Blizzard', desc: 'Icicles freeze a whole area.', tier: 4, aim: 'target', shell: 'blizzard', price: 0, pack: 0, stock: 0, special: true, icon: 'icicle', ai: { k: 'strike', dmg: 40, r: 12, w: 1.4 } }),
  W({ id: 'u_hare', name: 'Double Time', desc: 'Fire twice this turn and refill your fuel.', tier: 4, aim: 'self', free: true, price: 0, pack: 0, stock: 0, special: true, icon: 'clock' }),
  W({ id: 'u_owl', name: 'Eagle Eye', desc: 'See the whole flight path, ignore wind, hit 50% harder.', tier: 4, aim: 'self', free: true, price: 0, pack: 0, stock: 0, special: true, icon: 'eye' }),
  W({ id: 'u_mole', name: 'Undermine', desc: 'Tunnel to a spot and leave three mines behind.', tier: 4, aim: 'target', free: true, price: 0, pack: 0, stock: 0, special: true, icon: 'drill' }),
  W({ id: 'u_frog', name: 'Toxic Rain', desc: 'Acid drops poison a wide area.', tier: 4, aim: 'target', shell: 'acid', price: 0, pack: 0, stock: 0, special: true, icon: 'acid', ai: { k: 'strike', dmg: 46, r: 12, w: 1.4 } }),
  W({ id: 'u_hamster', name: 'Build-a-Buddy', desc: 'Two sentry turrets, assembled in seconds.', tier: 4, aim: 'self', free: true, price: 0, pack: 0, stock: 0, special: true, icon: 'sentry' }),
  W({ id: 'u_cat', name: 'Cat Burglar', desc: 'Swap places with any tank you pick.', tier: 4, aim: 'target', free: true, price: 0, pack: 0, stock: 0, special: true, icon: 'swap' }),
  W({ id: 'u_moose', name: 'Family Reunion', desc: 'Call in a Concrete Moose.', tier: 4, aim: 'target', shell: 'moose', price: 0, pack: 0, stock: 0, special: true, icon: 'moose', ai: { k: 'strike', dmg: 60, r: 9, w: 1.6 } }),
  // ---- Enemy weapons
  W({ id: 'e_shell', name: 'Tin Shell', desc: '', tier: 1, aim: 'arc', shell: 'e_shell', price: 0, pack: 0, stock: 0, special: true, ai: { k: 'arc', dmg: 13, r: 4.2, w: 1 } }),
  W({ id: 'e_mortar', name: 'Mortar', desc: '', tier: 1, aim: 'arc', shell: 'e_mortar', price: 0, pack: 0, stock: 0, special: true, ai: { k: 'arc', dmg: 19, r: 6, w: 1 } }),
  W({ id: 'e_bolt', name: 'Bolt', desc: '', tier: 1, aim: 'arc', shell: 'e_bolt', spd: 1.6, price: 0, pack: 0, stock: 0, special: true, ai: { k: 'line', dmg: 17, r: 190, w: 1 } }),
  W({ id: 'e_fire', name: 'Fire Pot', desc: '', tier: 1, aim: 'arc', shell: 'e_fire', price: 0, pack: 0, stock: 0, special: true, ai: { k: 'arc', dmg: 16, r: 5, w: 1 } }),
  W({ id: 'e_ice', name: 'Ice Lob', desc: '', tier: 1, aim: 'arc', shell: 'e_ice', price: 0, pack: 0, stock: 0, special: true, ai: { k: 'arc', dmg: 12, r: 4, w: 1 } }),
  W({ id: 'e_rock', name: 'Boulder', desc: '', tier: 1, aim: 'arc', shell: 'e_rock', price: 0, pack: 0, stock: 0, special: true, ai: { k: 'arc', dmg: 22, r: 6.6, w: 1 } }),
  W({ id: 'e_ink', name: 'Ink', desc: '', tier: 1, aim: 'arc', shell: 'e_ink', price: 0, pack: 0, stock: 0, special: true, ai: { k: 'arc', dmg: 14, r: 4.4, w: 1 } }),
  W({ id: 'e_plasma', name: 'Plasma Orb', desc: '', tier: 1, aim: 'arc', shell: 'e_plasma', spd: 0.4, price: 0, pack: 0, stock: 0, special: true, ai: { k: 'strike', dmg: 20, r: 6, w: 1 } }),
  W({ id: 'e_volley', name: 'Rocket Volley', desc: '', tier: 1, aim: 'arc', shell: 'e_shell', n: 5, spread: 5, delay: 7, price: 0, pack: 0, stock: 0, special: true, ai: { k: 'arc', dmg: 26, r: 6, w: 1 } }),
  W({ id: 'e_bombs', name: 'Bomb Run', desc: '', tier: 1, aim: 'target', shell: 'e_bomb', price: 0, pack: 0, stock: 0, special: true, ai: { k: 'strike', dmg: 20, r: 6, w: 1 } }),
];

export const WEAPONS: Record<string, WeaponDef> = Object.fromEntries(WEAPON_LIST.map(w => [w.id, w]));

/** Weapons that hands, crates, drafts and the shop may offer. */
export const POOL: string[] = WEAPON_LIST.filter(w => !w.special && w.id !== 'pea').map(w => w.id);
export const TIER_WEIGHT = [0, 10, 8, 4, 1];
export const TIER_NAME = ['', 'Common', 'Fancy', 'Wild', 'Legendary'];

/** Weapons a Mystery Gift can turn into. */
export const GIFT_POOL = ['big', 'tri', 'cluster', 'napalm', 'mud', 'bounce', 'frost', 'homing', 'pinata', 'hive', 'nuke', 'chick', 'tesla', 'volcano', 'glove', 'hole', 'snow', 'firework'];

/** Order for the Arms Race mode. */
export const ARMS_LADDER = ['pea', 'tri', 'bounce', 'cluster', 'napalm', 'dart', 'boomer', 'chick', 'golden'];

/** Arsenal used in Boom Ball, where damage does not matter but shoves do. */
export const BALL_POOL = ['big', 'tri', 'bounce', 'glove', 'plunger', 'roller', 'cluster', 'dart', 'hole', 'nade', 'twister', 'boomer', 'shotgun', 'meteor', 'girder', 'jet', 'warp', 'gust', 'mud'];
