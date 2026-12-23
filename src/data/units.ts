/** Robot enemies of the Rust Legion, plus bosses. Heroes use critters instead. */
export interface Hull { dx: number; dy: number; r: number; m: number }
export interface UnitDef {
  id: string;
  name: string;
  hp: number;
  r: number;
  speed: number;
  fuel: number;
  fly?: number;
  armor?: number;          // share of damage ignored
  kbRes?: number;          // share of knockback ignored
  guns: string[];
  ai: 'gunner' | 'sniper' | 'rusher' | 'bomber' | 'medic' | 'shield' | 'turret' | 'miner' | 'boss';
  skill: number;           // aim error in degrees at normal difficulty
  hull?: Hull[];           // extra hit circles, m multiplies damage
  score: number;
  boss?: string;
  blurb: string;
}

const U = (d: UnitDef): UnitDef => d;
export const UNIT_LIST: UnitDef[] = [
  U({ id: 'grunt', name: 'Tin Can', hp: 42, r: 2.1, speed: 9, fuel: 18, guns: ['e_shell'], ai: 'gunner', skill: 5, score: 10, blurb: 'Rolls up, lobs a shell, hopes for the best.' }),
  U({ id: 'mortar', name: 'Stovepipe', hp: 55, r: 2.3, speed: 6, fuel: 10, guns: ['e_mortar'], ai: 'gunner', skill: 5.5, score: 15, blurb: 'Slow, but its shells dig deep.' }),
  U({ id: 'sniper', name: 'Needle', hp: 34, r: 2, speed: 8, fuel: 14, guns: ['e_bolt'], ai: 'sniper', skill: 2.6, score: 18, blurb: 'Flat, fast shots. Hide behind a hill.' }),
  U({ id: 'rusher', name: 'Boomba', hp: 26, r: 1.8, speed: 15, fuel: 60, guns: [], ai: 'rusher', skill: 0, score: 12, blurb: 'Runs at you and explodes. Vacuum optional.' }),
  U({ id: 'drone', name: 'Buzzer', hp: 24, r: 1.7, speed: 16, fuel: 60, fly: 20, guns: ['e_bombs'], ai: 'bomber', skill: 4, score: 14, blurb: 'Hovers over you and drops bombs.' }),
  U({ id: 'pyro', name: 'Hot Head', hp: 48, r: 2.2, speed: 10, fuel: 24, guns: ['e_fire'], ai: 'gunner', skill: 5, score: 16, blurb: 'Throws pots of burning oil.' }),
  U({ id: 'icer', name: 'Cold Shoulder', hp: 46, r: 2.2, speed: 8, fuel: 18, guns: ['e_ice', 'e_shell'], ai: 'gunner', skill: 5, score: 16, blurb: 'Freezes your tracks solid.' }),
  U({ id: 'medic', name: 'Oil Can', hp: 38, r: 2, speed: 8, fuel: 20, guns: ['e_shell'], ai: 'medic', skill: 7, score: 20, blurb: 'Repairs its friends. Take it out first.' }),
  U({ id: 'warden', name: 'Lampshade', hp: 50, r: 2.4, speed: 6, fuel: 12, guns: ['e_shell'], ai: 'shield', skill: 7, score: 22, blurb: 'Wraps its friends in bubble shields.' }),
  U({ id: 'miner', name: 'Dropsy', hp: 40, r: 2.1, speed: 11, fuel: 30, guns: ['mines', 'e_shell'], ai: 'miner', skill: 6, score: 16, blurb: 'Leaves mines everywhere it goes.' }),
  U({ id: 'turret', name: 'Pillbox', hp: 70, r: 2.5, speed: 0, fuel: 0, armor: 0.2, kbRes: 1, guns: ['e_mortar', 'e_bolt'], ai: 'turret', skill: 4, score: 18, blurb: 'Bolted down and stubborn.' }),
  U({ id: 'volley', name: 'Pipe Organ', hp: 60, r: 2.6, speed: 5, fuel: 8, guns: ['e_volley'], ai: 'gunner', skill: 5, score: 24, blurb: 'Five rockets at once. In tune, too.' }),
  U({ id: 'ufoling', name: 'Saucer', hp: 36, r: 2, speed: 14, fuel: 60, fly: 26, guns: ['e_plasma'], ai: 'bomber', skill: 3, score: 20, blurb: 'Fires slow homing plasma. Shoot it down.' }),
  U({ id: 'decoy', name: 'Dummy', hp: 30, r: 2.2, speed: 0, fuel: 0, kbRes: 0.2, guns: [], ai: 'turret', skill: 0, score: 5, blurb: 'Made of plywood. Has feelings.' }),
  // ---- Bosses
  U({ id: 'b_digger', name: 'The Big Dig', hp: 260, r: 4.6, speed: 7, fuel: 40, armor: 0.1, kbRes: 0.94, guns: ['e_rock', 'e_mortar'], ai: 'boss', boss: 'digger', skill: 4, hull: [{ dx: -4.2, dy: 1.4, r: 2.4, m: 1.7 }], score: 120, blurb: 'A mining machine with a grudge. The boiler on its back is soft.' }),
  U({ id: 'b_scorp', name: 'Sir Stings-a-Lot', hp: 300, r: 4.4, speed: 10, fuel: 50, armor: 0.1, kbRes: 0.92, guns: ['e_bolt', 'e_volley'], ai: 'boss', boss: 'scorp', skill: 3, hull: [{ dx: 3.4, dy: 5.6, r: 1.9, m: 1.8 }], score: 140, blurb: 'Mechanical scorpion. Aim for the tail lamp.' }),
  U({ id: 'b_kraken', name: 'Krakenator', hp: 340, r: 5.2, speed: 12, fuel: 90, kbRes: 1, guns: ['e_ink', 'e_ice'], ai: 'boss', boss: 'kraken', skill: 4, hull: [{ dx: 0, dy: 3.6, r: 2.6, m: 1.5 }], score: 160, blurb: 'Rises from the fjord where you least want it.' }),
  U({ id: 'b_zepp', name: 'Hindenboom', hp: 360, r: 5.4, speed: 11, fuel: 90, fly: 40, kbRes: 0.95, guns: ['e_bombs', 'e_fire'], ai: 'boss', boss: 'zepp', skill: 3, hull: [{ dx: -5.4, dy: 0.4, r: 3.4, m: 1 }, { dx: 5.4, dy: 0.4, r: 3.4, m: 1 }, { dx: 0, dy: -4.8, r: 1.9, m: 1.8 }], score: 180, blurb: 'A burning airship. The gondola is the weak spot.' }),
  U({ id: 'b_baron', name: 'Baron von Bolt', hp: 520, r: 5, speed: 9, fuel: 60, armor: 0.12, kbRes: 0.95, guns: ['e_volley', 'e_plasma', 'e_rock', 'e_bolt'], ai: 'boss', boss: 'baron', skill: 3, hull: [{ dx: 0, dy: 5, r: 2.4, m: 1.7 }], score: 300, blurb: 'The Baron himself, in a mech with a glass dome.' }),
];
export const UNITS: Record<string, UnitDef> = Object.fromEntries(UNIT_LIST.map(u => [u.id, u]));
