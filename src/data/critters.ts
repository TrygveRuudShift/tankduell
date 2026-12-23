/** Playable critters. Each has light stats, one passive and one special that charges from damage dealt and taken. */
export interface CritterDef {
  id: string;
  name: string;
  species: string;
  role: string;
  hp: number;
  fuel: number;
  passive: string;
  passiveDesc: string;
  ult: string;
  quote: string;
  taunts: string[];
  /** Voice pitch in Hz for the babble synthesiser. */
  voice: number;
  colors: { fur: string; belly: string; accent: string };
}

export const CRITTERS: CritterDef[] = [
  { id: 'fox', name: 'Rev', species: 'Fox', role: 'Pyro', hp: 100, fuel: 40, passive: 'Hot Shells', passiveDesc: 'Your explosions leave burning embers.', ult: 'u_fox', quote: 'Relax. I have done this at least twice.', taunts: ['Toasty!', 'Smell that? Victory.', 'Too slow!'], voice: 300, colors: { fur: '#e8762c', belly: '#fff1de', accent: '#3a2a26' } },
  { id: 'penguin', name: 'Pip', species: 'Penguin', role: 'Frost', hp: 100, fuel: 40, passive: 'Ice Rounds', passiveDesc: 'Hits drain half the fuel from the target. Never slips on ice.', ult: 'u_penguin', quote: 'I packed a scarf and forty shells.', taunts: ['Chill out!', 'Ice to meet you.', 'Brrr-illiant!'], voice: 420, colors: { fur: '#27344f', belly: '#ffffff', accent: '#ffb02e' } },
  { id: 'bear', name: 'Bjørn', species: 'Bear', role: 'Heavy', hp: 120, fuel: 32, passive: 'Thick Hide', passiveDesc: 'Takes 40% less knockback and no fall damage.', ult: 'u_bear', quote: 'I was asleep. This had better be good.', taunts: ['Rawr.', 'Is it lunch yet?', 'Tickles!'], voice: 150, colors: { fur: '#8a5a35', belly: '#dcb58a', accent: '#4a2e1c' } },
  { id: 'hare', name: 'Dash', species: 'Hare', role: 'Scout', hp: 90, fuel: 58, passive: 'Spring Legs', passiveDesc: 'Can jump again in mid-air and drives further.', ult: 'u_hare', quote: 'Are we going? Can we go? I am going.', taunts: ['Catch me!', 'Zoom!', 'Blink and you miss it.'], voice: 520, colors: { fur: '#d9c7ae', belly: '#fffaf0', accent: '#f29aa5' } },
  { id: 'owl', name: 'Hoot', species: 'Owl', role: 'Marksman', hp: 92, fuel: 36, passive: 'Keen Eye', passiveDesc: 'The aim guide reaches twice as far.', ult: 'u_owl', quote: 'Fourteen degrees left. Obviously.', taunts: ['Who? You.', 'Calculated.', 'As I predicted.'], voice: 230, colors: { fur: '#7d6a58', belly: '#e9d9bd', accent: '#ffc933' } },
  { id: 'mole', name: 'Digby', species: 'Mole', role: 'Sapper', hp: 105, fuel: 36, passive: 'Big Digger', passiveDesc: 'Craters are 25% wider.', ult: 'u_mole', quote: 'The ground and I have an understanding.', taunts: ['Dig it!', 'Going down!', 'Mind the hole.'], voice: 190, colors: { fur: '#4d4552', belly: '#7d7285', accent: '#ff8fa0' } },
  { id: 'frog', name: 'Croak', species: 'Frog', role: 'Swamp', hp: 100, fuel: 40, passive: 'Amphibian', passiveDesc: 'Bounces out of water for 20 damage instead of sinking.', ult: 'u_frog', quote: 'It is not easy being armoured.', taunts: ['Ribbit!', 'Hop to it!', 'Slimed!'], voice: 260, colors: { fur: '#5cb043', belly: '#e2f2a8', accent: '#ffd23e' } },
  { id: 'hamster', name: 'Nibbles', species: 'Hamster', role: 'Engineer', hp: 95, fuel: 42, passive: 'Hoarder', passiveDesc: 'Crates give a bonus item and 10 HP.', ult: 'u_hamster', quote: 'It has a wheel. I approve.', taunts: ['Mine!', 'Finders keepers!', 'Squeak!'], voice: 560, colors: { fur: '#e3a857', belly: '#fff6e6', accent: '#c4643a' } },
  { id: 'cat', name: 'Loki', species: 'Cat', role: 'Trickster', hp: 90, fuel: 44, passive: 'Nine Lives', passiveDesc: 'Once per round, survives a knockout with 1 HP.', ult: 'u_cat', quote: 'I knocked your base off the table.', taunts: ['Purrfect.', 'Did I do that?', 'Hiss!'], voice: 360, colors: { fur: '#5b5f73', belly: '#dfe3ee', accent: '#9ef0c0' } },
  { id: 'moose', name: 'Elg', species: 'Moose', role: 'Bruiser', hp: 112, fuel: 38, passive: 'Antlers', passiveDesc: 'Shoves tanks at full speed and hurts them doing it.', ult: 'u_moose', quote: 'I do not use the road. I am the road.', taunts: ['Move.', 'Uff da!', 'Skål!'], voice: 120, colors: { fur: '#6b4630', belly: '#a77e5c', accent: '#d9bd8b' } },
];
export const CRITTER: Record<string, CritterDef> = Object.fromEntries(CRITTERS.map(c => [c.id, c]));
