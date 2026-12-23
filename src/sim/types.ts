/** Shared simulation types. Everything reachable from WorldState must stay plain JSON data. */
export type Dir = -1 | 0 | 1;

export type ThemeId = 'meadow' | 'canyon' | 'fjord' | 'cinder' | 'lunar' | 'candy' | 'autumn' | 'neon';
export type MapType =
  | 'hills' | 'valley' | 'mesa' | 'peak' | 'islands' | 'sky' | 'cavern' | 'arena' | 'towers' | 'bridge'
  | 'fortress' | 'craters' | 'tiers' | 'arches' | 'golf' | 'flat';
export type ModeId =
  | 'duel' | 'showdown' | 'king' | 'brawl' | 'arms' | 'rush' | 'boomball' | 'golf'
  | 'horde' | 'mission' | 'tutorial';
export type MutatorId =
  | 'lowgrav' | 'giant' | 'tiny' | 'bouncy' | 'glass' | 'vampire' | 'night' | 'barrels' | 'mines' | 'tide'
  | 'swap' | 'double' | 'gale' | 'crates' | 'ice' | 'meteor' | 'bighead' | 'jumpy';

/** Hand-placed terrain and object stamps used by missions. Coordinates are world units. */
export type Stamp =
  | { k: 'box'; x: number; y: number; w: number; h: number; mat?: number; r?: number }
  | { k: 'disc'; x: number; y: number; r: number; mat?: number }
  | { k: 'cut'; x: number; y: number; w: number; h: number }
  | { k: 'hole'; x: number; y: number; r: number }
  | { k: 'beam'; x0: number; y0: number; x1: number; y1: number; r: number; mat?: number }
  | { k: 'flat'; x: number; w: number; y?: number };

export interface MapSpec {
  type: MapType;
  theme: ThemeId;
  w: number;
  h: number;
  water: number;
  stamps?: Stamp[];
  /** 0..1, how many tunnels and overhangs to cut. */
  caves?: number;
}

export interface Rules {
  squad: number;
  hp: number;
  turn: number;            // seconds, 0 = no limit
  rounds: number;          // round wins needed
  weapons: 'hand' | 'arsenal' | 'draft' | 'shop' | 'basic';
  wind: number;            // 0..3
  crates: number;          // 0..3
  sudden: number;          // full turn cycles before the water rises, 0 = never
  preview: number;         // seconds of flight shown by the aim guide
  props: number;           // 0..3 barrels and mines
  length: number;          // mode-specific match length (turns, goals, holes, points)
}

export interface Carry {
  ammo: Record<string, number>;
  money: number;
  wins: number;
  up: Record<string, number>;
  score?: number;
}

export interface SlotConfig {
  name: string;
  team: number;
  critter: string;
  paint: string;
  hat: string;
  trail: string;
  ai: number;              // 0 = human, 1..4 = bot level
  carry?: Carry;
}

export interface MatchConfig {
  seed: number;
  mode: ModeId;
  map: MapSpec;
  rules: Rules;
  slots: SlotConfig[];
  mutators: MutatorId[];
  round: number;
  mission?: string;
  hard?: number;           // campaign / survival difficulty 0..2
  first?: number;          // slot that starts
}

export interface Mods {
  dmg: number; rad: number; kb: number; armor: number; kbRes: number; fuel: number; crit: number; leech: number;
  regen: number; shieldStart: number; ember: number; shells: number; jumps: number; crateBonus: number; preview: number;
  chain: number; frost: number; poison: number; bounce: number; thorns: number; luck: number; stomp: number; ultGain: number; nofall: number;
}

export interface Stats {
  shots: number; hits: number; dmg: number; taken: number; self: number; kos: number; crates: number; best: number;
  longest: number; dug: number; fell: number; combo: number; heal: number; stomps: number; ults: number;
}

export interface Player {
  slot: number; name: string; team: number; critter: string; paint: string; hat: string; trail: string; ai: number;
  ammo: Record<string, number>;
  money: number;
  score: number;
  wins: number;
  ult: number;
  sel: string;
  gun: number;
  turns: number;
  next: number;
  perks: string[];
  up: Record<string, number>;
  mods: Mods;
  stats: Stats;
  used: Record<string, number>;
}

export interface Brain {
  st: number; t: number; i: number;
  best: number; w: string; a: number; p: number; x: number; y: number;
  mv: number; until: number; jump: number; tries: number; tgt: number;
  miss: number;            // consecutive shots at the same target, bots zero in
  cd: number; phase: number; n: number;
}

export interface Tank {
  id: number; slot: number; team: number; unit: string; name: string;
  x: number; y: number; vx: number; vy: number; r: number;
  ground: boolean; face: number; mv: number;
  aim: number; pow: number;
  hp: number; maxHp: number; shield: number;
  fuel: number; maxFuel: number; airJumps: number;
  dead: boolean; dying: number;
  burn: number; poison: number; frozen: number;
  air: number; hitBy: number; hurt: number; sx: number; sy: number;
  jet: number; shots: number; eagle: boolean; saved: number; chute: number; drill: number;
  fired: boolean; freeUsed: number;
  pc: number;              // portal cooldown
  thr: boolean;            // jetpack thrust held
  brain: Brain | null;
  fly: number;             // hover height for flying units, 0 = ground unit
  st: number; stT: number; // unit-specific state (bosses)
  carry: number;           // prop id carried or -1
  ax: number; ay: number; an: number; // where it got wedged and for how long, -1 = holds its grip
  ring: number;            // life rings left
}

export interface Shell {
  id: number; k: string; w: string; own: number; slot: number;
  x: number; y: number; vx: number; vy: number;
  age: number; t: number; st: number; n: number; d: number; tgt: number;
  mul: number; rad: number; sx: number; sy: number; hitIds: number[]; b: number; pc: number; eagle: boolean;
}

export type PropKind =
  | 'barrel' | 'oil' | 'crate' | 'mine' | 'portal' | 'bumper' | 'fan' | 'sentry' | 'acorn' | 'ball' | 'zone' | 'hole'
  | 'gen' | 'shieldgen' | 'tnt' | 'target' | 'exit' | 'spring' | 'core' | 'cage';

export interface Prop {
  id: number; k: PropKind; x: number; y: number; vx: number; vy: number; r: number; ground: boolean;
  hp: number; maxHp: number; t: number; st: number; a: number; slot: number; team: number; v: string; n: number;
  rest: number; chute: boolean; fixed: boolean;
  ax: number; ay: number; an: number;
  go: number;              // ticks since it first touched the ground on this trip
}

export interface Flame { id: number; x: number; y: number; vx: number; vy: number; t: number; slot: number; st: number }
export interface Cloud { id: number; k: 'acid' | 'frost'; x: number; y: number; r: number; t: number; slot: number }

export type Queued =
  | { t: number; k: 'launch'; tank: number; w: string; a: number; p: number; i: number; x: number; y: number }
  | { t: number; k: 'shell'; s: Shell }
  | { t: number; k: 'boom'; x: number; y: number; spec: string; slot: number; w: string; mul: number; rad: number }
  | { t: number; k: 'zap'; x: number; y: number; slot: number; w: string; dmg: number; from: number; left: number; hit: number[] };

export type Phase =
  | 'intro' | 'ready' | 'aim' | 'act' | 'settle' | 'close' | 'barrier' | 'over';

export interface Barrier { kind: 'plan' | 'perk' | 'draft'; need: number[]; data: unknown }

export interface PlanCmd { mv: number; jump: number; w: string; a: number; p: number; x: number; y: number }

export interface WorldState {
  tick: number;
  rng: number;
  cfg: MatchConfig;
  phase: Phase;
  pt: number;              // ticks spent in the current phase
  turn: number;            // turns started
  cycle: number;           // full rotations of the turn order
  order: number[];         // slots in turn order; -1 = the enemy team acts
  ptr: number;             // index in order
  actors: number[];        // tank ids acting now
  timer: number;           // ticks left to act, -1 = unlimited
  retreat: number;         // ticks left to move after firing
  wind: number;
  waterY: number;
  waterTo: number;
  grav: number;
  nextId: number;
  players: Player[];
  tanks: Tank[];
  shells: Shell[];
  props: Prop[];
  flames: Flame[];
  clouds: Cloud[];
  queue: Queued[];
  winner: number;          // team index, -1 = none yet, -2 = draw
  reason: string;
  barrier: Barrier | null;
  score: number[];         // per team, mode-specific
  m: Record<string, any>;  // mode data
  flags: Record<string, number>;
}

/** Commands issued by whoever controls the active tank. */
export type Cmd =
  | { c: 'mv'; d: Dir; id?: number }
  | { c: 'jump'; d: Dir; id?: number }
  | { c: 'fire'; w: string; a: number; p: number; x: number; y: number; id?: number }
  | { c: 'act'; id?: number }
  | { c: 'thr'; on: number; id?: number }
  | { c: 'ult'; a: number; p: number; x: number; y: number; id?: number }
  | { c: 'skip'; id?: number };

/** Transient events for the view, sound and stats. Not part of the state. */
export interface Ev { e: string; x?: number; y?: number; [key: string]: any }
