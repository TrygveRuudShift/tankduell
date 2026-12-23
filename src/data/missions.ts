/** The co-op campaign: five worlds, five missions each, a boss at the end of every world. */
import type { MapSpec, ThemeId } from '../sim/types.ts';

export interface Line { who: string; text: string }
export interface MissionDef {
  id: string;
  world: number;
  name: string;
  brief: string;
  goal: { k: 'kill' | 'survive' | 'protect' | 'destroy' | 'reach' | 'collect' | 'rescue' | 'boss'; n?: number; text: string };
  map: MapSpec;
  seed: number;
  spawn: [number, number];
  /** unit, x as a share of the map width, optional height above the water. */
  enemies: [string, number, number?][];
  waves?: { at: number; list: [string, number, number?][]; say?: Line }[];
  props?: [string, number, number?, string?][];
  kit: Record<string, number>;
  par: number;
  bonus: { k: 'nodeath' | 'acorn' | 'kos' | 'hp' | 'crates'; text: string; n?: number };
  rise?: number;
  crates?: number;
  wind?: number;
  intro: Line[];
  outro: Line[];
  reward: number;
}
export interface WorldDef { id: number; name: string; theme: ThemeId; blurb: string; color: string }

export const WORLDS: WorldDef[] = [
  { id: 0, name: 'Mossy Hills', theme: 'meadow', blurb: 'Rolling hills, apple trees and an alarming amount of scrap metal.', color: '#6dbb3c' },
  { id: 1, name: 'Dust Gulch', theme: 'canyon', blurb: 'Mesas, snipers and enough gunpowder to move all of it.', color: '#e0813a' },
  { id: 2, name: 'Frostfjord', theme: 'fjord', blurb: 'Steep, cold and slippery. Something is living in the water.', color: '#5fb4e6' },
  { id: 3, name: 'Cinder Peak', theme: 'cinder', blurb: 'The Baron needs a furnace. He found a volcano.', color: '#e2502f' },
  { id: 4, name: 'Moonbase Luna-9', theme: 'lunar', blurb: 'Low gravity, high stakes. The Baron is out of places to run.', color: '#9a8cf0' },
];

const Q = 'quill', B = 'baron', P1 = 'p1', P2 = 'p2';
const L = (who: string, text: string): Line => ({ who, text });

export const MISSIONS: MissionDef[] = [
  // ------------------------------------------------------------------ World 1
  {
    id: '1-1', world: 0, name: 'Wake-up Call', brief: 'Three Tin Cans are parked on the picnic hill. Un-park them.',
    goal: { k: 'kill', text: 'Destroy all robots' }, map: { type: 'hills', theme: 'meadow', w: 190, h: 100, water: 10 }, seed: 4107,
    spawn: [0.08, 0.3], enemies: [['grunt', 0.62], ['grunt', 0.76], ['grunt', 0.9]],
    kit: { big: 1, tri: 2, bounce: 1 }, par: 5, bonus: { k: 'nodeath', text: 'Lose no tanks' }, wind: 1, crates: 1,
    intro: [L(Q, 'Rise and shine, tankers! Commander Quill here. The Rust Legion landed overnight.'), L(P1, 'Before breakfast? Rude.'), L(Q, 'They want to melt our islands down for spare parts. You two are all we have.'), L(P2, 'Then it is a good thing we brought tanks.')],
    outro: [L(Q, 'Textbook! I am the one who wrote the textbook, so I would know.')], reward: 60,
  },
  {
    id: '1-2', world: 0, name: 'High Ground', brief: 'A Stovepipe is shelling the valley from a ridge. Someone left barrels next to it.',
    goal: { k: 'kill', text: 'Destroy all robots' }, map: { type: 'valley', theme: 'meadow', w: 210, h: 105, water: 9 }, seed: 881,
    spawn: [0.06, 0.24], enemies: [['mortar', 0.9], ['grunt', 0.8], ['grunt', 0.55], ['grunt', 0.7]], props: [['barrel', 0.86], ['barrel', 0.94], ['barrel', 0.5]],
    kit: { big: 2, roller: 2, dart: 1, shield: 1 }, par: 6, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 1,
    intro: [L(Q, 'That one is a Stovepipe. Slow, but its shells dig deep.'), L(Q, 'Red barrels explode. I mention this for no particular reason.')],
    outro: [L(P1, 'Who keeps leaving those barrels around?'), L(Q, 'Health and Safety has been informed.')], reward: 70,
  },
  {
    id: '1-3', world: 0, name: 'Save the Windmill', brief: 'The village flour mill is under attack. No mill, no pancakes.',
    goal: { k: 'protect', n: 6, text: 'Keep the windmill standing for 6 rounds' }, map: { type: 'hills', theme: 'meadow', w: 200, h: 100, water: 10 }, seed: 2212,
    spawn: [0.3, 0.48], enemies: [['grunt', 0.86], ['rusher', 0.94]], props: [['core', 0.24]],
    waves: [{ at: 1, list: [['rusher', 0.95], ['rusher', 0.05]] }, { at: 2, list: [['grunt', 0.92], ['rusher', 0.9]], say: L(Q, 'More Boombas! They run at things and explode. That is the whole plan.') }, { at: 3, list: [['mortar', 0.95], ['rusher', 0.06]] }, { at: 4, list: [['rusher', 0.94], ['rusher', 0.88], ['grunt', 0.05]] }],
    kit: { tri: 2, cluster: 1, girder: 2, mines: 1, shotgun: 1 }, par: 6, bonus: { k: 'hp', n: 60, text: 'Windmill above 60% health' }, crates: 2,
    intro: [L(Q, 'The Legion is going for the windmill. Pancake production is at risk.'), L(P2, 'Not on my watch.')],
    outro: [L(P1, 'Pancakes are safe.'), L(Q, 'I will put the coffee on.')], reward: 80,
  },
  {
    id: '1-4', world: 0, name: 'Jailbreak', brief: 'Three locals are locked in cages behind enemy turrets. Break the cages open.',
    goal: { k: 'rescue', n: 3, text: 'Break open 3 cages' }, map: { type: 'arches', theme: 'meadow', w: 230, h: 105, water: 9 }, seed: 5150,
    spawn: [0.05, 0.2], enemies: [['turret', 0.5], ['turret', 0.82], ['grunt', 0.66], ['grunt', 0.93]], props: [['cage', 0.43], ['cage', 0.7], ['cage', 0.89]],
    kit: { dart: 2, roller: 1, big: 2, jet: 1, homing: 1 }, par: 6, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 2,
    intro: [L(Q, 'They have taken prisoners. The cages are sturdy, so shoot them. Gently.'), L(P1, 'There is no gentle setting.')],
    outro: [L(Q, 'Everyone is out! One of them was the baker. Morale is up 400 percent.')], reward: 90,
  },
  {
    id: '1-5', world: 0, name: 'The Big Dig', brief: 'The ground is shaking. Something large is chewing through the hill.',
    goal: { k: 'boss', text: 'Destroy The Big Dig' }, map: { type: 'hills', theme: 'meadow', w: 210, h: 110, water: 10 }, seed: 640,
    spawn: [0.08, 0.32], enemies: [['b_digger', 0.76]], waves: [{ at: 3, list: [['grunt', 0.92]] }, { at: 6, list: [['grunt', 0.06], ['rusher', 0.94]] }],
    kit: { big: 3, tri: 2, dart: 2, drill: 1, shield: 1, napalm: 1 }, par: 8, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 3,
    intro: [L(B, 'At last! Baron von Bolt, at your disposal. By which I mean I will dispose of you.'), L(P1, 'Did you practise that?'), L(B, 'In the mirror, yes. MEET THE BIG DIG!'), L(Q, 'It tunnels! When the ground rumbles under you, move. Its boiler is on the back, hit that.')],
    outro: [L(B, 'That was my second-best digger! I will be in the desert if anyone needs me. Do not follow me!'), L(P2, 'He told us where he is going.'), L(Q, 'He always does.')], reward: 160,
  },
  // ------------------------------------------------------------------ World 2
  {
    id: '2-1', world: 1, name: 'Needle Point', brief: 'Snipers on the mesas. Keep your head down and your shells up.',
    goal: { k: 'kill', text: 'Destroy all robots' }, map: { type: 'mesa', theme: 'canyon', w: 220, h: 110, water: 9 }, seed: 733,
    spawn: [0.06, 0.22], enemies: [['sniper', 0.56], ['sniper', 0.78], ['sniper', 0.93], ['grunt', 0.68]],
    kit: { nade: 2, big: 2, mud: 2, girder: 2, boomer: 1 }, par: 6, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 1,
    intro: [L(Q, 'Those are Needles. They shoot fast and flat, so put something between you and them.'), L(P1, 'Like a mud pie?'), L(Q, 'Exactly like a mud pie.')],
    outro: [L(P2, 'I can still hear the whistling.')], reward: 90,
  },
  {
    id: '2-2', world: 1, name: 'A Bridge Too Loud', brief: 'The Legion hauls scrap over the gorge. Blow up the four generators that power the crossing.',
    goal: { k: 'destroy', n: 4, text: 'Destroy 4 generators' }, map: { type: 'bridge', theme: 'canyon', w: 240, h: 110, water: 9 }, seed: 1290,
    spawn: [0.04, 0.2], enemies: [['grunt', 0.46], ['mortar', 0.76], ['sniper', 0.92]], props: [['gen', 0.38], ['gen', 0.5], ['gen', 0.62], ['gen', 0.84], ['barrel', 0.44], ['barrel', 0.56]],
    waves: [{ at: 3, list: [['grunt', 0.95], ['grunt', 0.88]], say: L(B, 'Reinforcements! Also, please stop touching my bridge!') }, { at: 5, list: [['sniper', 0.9], ['rusher', 0.7]] }],
    kit: { big: 2, cluster: 2, strike: 1, drill: 1, nade: 1 }, par: 6, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 2,
    intro: [L(Q, 'Four generators keep that crossing running. I would like zero.')],
    outro: [L(P1, 'London Bridge is falling down.'), L(Q, 'Wrong bridge. Right idea.')], reward: 100,
  },
  {
    id: '2-3', world: 1, name: 'Powder Keg', brief: 'They built a camp inside a fireworks depot. Bring a match.',
    goal: { k: 'kill', text: 'Destroy all robots' }, map: { type: 'mesa', theme: 'canyon', w: 220, h: 105, water: 9 }, seed: 4242,
    spawn: [0.05, 0.2], enemies: [['grunt', 0.48], ['grunt', 0.58], ['mortar', 0.7], ['grunt', 0.8], ['miner', 0.9]],
    props: [['barrel', 0.45], ['barrel', 0.52], ['oil', 0.55], ['barrel', 0.6], ['barrel', 0.66], ['barrel', 0.68], ['oil', 0.73], ['barrel', 0.77], ['barrel', 0.83], ['barrel', 0.88], ['oil', 0.93]],
    kit: { tri: 2, firework: 2, dart: 1, roller: 2 }, par: 4, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 0,
    intro: [L(P2, 'Is that... all gunpowder?'), L(Q, 'Eleven barrels. Aim for the barrels.'), L(P1, 'This is the best day of my life.')],
    outro: [L(Q, 'They felt that in the next canyon.')], reward: 100,
  },
  {
    id: '2-4', world: 1, name: 'Dust Run', brief: 'Your cover is blown. Get both tanks to the extraction flag at the far end.',
    goal: { k: 'reach', n: 1, text: 'Drive every surviving tank to the flag' }, map: { type: 'arches', theme: 'canyon', w: 250, h: 105, water: 9 }, seed: 3021,
    spawn: [0.04, 0.12], enemies: [['grunt', 0.35], ['sniper', 0.62], ['miner', 0.5], ['mortar', 0.8]], props: [['exit', 0.94], ['mine', 0.3], ['mine', 0.45], ['mine', 0.68], ['spring', 0.26], ['spring', 0.56]],
    waves: [{ at: 2, list: [['rusher', 0.03]], say: L(Q, 'They are behind you. Keep moving!') }, { at: 4, list: [['rusher', 0.04], ['rusher', 0.1]] }],
    kit: { jet: 2, warp: 1, girder: 3, shotgun: 2, glove: 1 }, par: 7, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 2,
    intro: [L(Q, 'Too many of them. Drive for the flag and do not stop for souvenirs.'), L(P1, 'Not even a small cactus?')],
    outro: [L(P2, 'I got the cactus.')], reward: 110,
  },
  {
    id: '2-5', world: 1, name: 'Sir Stings-a-Lot', brief: 'The Baron has knighted a scorpion. It has a cannon for a tail.',
    goal: { k: 'boss', text: 'Destroy Sir Stings-a-Lot' }, map: { type: 'mesa', theme: 'canyon', w: 220, h: 110, water: 9 }, seed: 99,
    spawn: [0.06, 0.28], enemies: [['b_scorp', 0.78]], waves: [{ at: 3, list: [['sniper', 0.94]] }, { at: 6, list: [['miner', 0.9], ['rusher', 0.06]] }],
    kit: { big: 3, homing: 1, cluster: 2, frost: 1, shield: 1, piano: 1 }, par: 8, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 3,
    intro: [L(B, 'Kneel before Sir Stings-a-Lot!'), L(P1, 'You knighted a robot?'), L(B, 'The ceremony was lovely. There was cake.'), L(Q, 'Shoot the lamp on its tail. And when it crouches, it is about to jump on somebody.')],
    outro: [L(B, 'He had a FAMILY! Well. A warranty.'), L(Q, 'The Baron is heading north. Pack mittens.')], reward: 180,
  },
  // ------------------------------------------------------------------ World 3
  {
    id: '3-1', world: 2, name: 'Cold Open', brief: 'Cold Shoulders freeze your tracks and Oil Cans patch them up. Pick your order.',
    goal: { k: 'kill', text: 'Destroy all robots' }, map: { type: 'peak', theme: 'fjord', w: 220, h: 115, water: 11 }, seed: 1814,
    spawn: [0.06, 0.24], enemies: [['icer', 0.6], ['icer', 0.82], ['medic', 0.9], ['grunt', 0.72]],
    kit: { napalm: 2, snow: 2, drill: 1, big: 1, dart: 1 }, par: 6, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 1,
    intro: [L(Q, 'Welcome to Frostfjord. Population: robots.'), L(P2, 'I cannot feel my turret.'), L(Q, 'The one with the red cross repairs the others. Hint, hint.')],
    outro: [L(P1, 'Who wants hot chocolate?')], reward: 110,
  },
  {
    id: '3-2', world: 2, name: 'Shield Wall', brief: 'Lampshades wrap the whole camp in bubbles. Knock out the shield generators first.',
    goal: { k: 'destroy', n: 3, text: 'Destroy 3 shield generators' }, map: { type: 'fortress', theme: 'fjord', w: 230, h: 110, water: 10 }, seed: 2718,
    spawn: [0.04, 0.12], enemies: [['warden', 0.56], ['warden', 0.76], ['icer', 0.66], ['turret', 0.9]], props: [['shieldgen', 0.5], ['shieldgen', 0.7], ['shieldgen', 0.84]],
    waves: [{ at: 4, list: [['icer', 0.95], ['grunt', 0.6]] }],
    kit: { tesla: 2, laser: 1, cluster: 2, nade: 2, acid: 1 }, par: 7, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 2,
    intro: [L(B, 'You cannot break my beautiful bubbles!'), L(P1, 'Watch me.')],
    outro: [L(Q, 'Pop, pop, pop. Very satisfying.')], reward: 120,
  },
  {
    id: '3-3', world: 2, name: 'Avalanche', brief: 'Hold the slope while the ferry loads. They will come from both sides.',
    goal: { k: 'survive', n: 7, text: 'Survive 7 rounds' }, map: { type: 'peak', theme: 'fjord', w: 220, h: 115, water: 11 }, seed: 55,
    spawn: [0.42, 0.58], enemies: [['grunt', 0.08], ['icer', 0.92]],
    waves: [{ at: 1, list: [['rusher', 0.05], ['rusher', 0.95]] }, { at: 2, list: [['icer', 0.07], ['drone', 0.9, 60]] }, { at: 3, list: [['mortar', 0.94], ['rusher', 0.06]], say: L(Q, 'The ferry is half full. Somebody brought a piano.') }, { at: 4, list: [['drone', 0.1, 62], ['drone', 0.9, 62]] }, { at: 5, list: [['volley', 0.93], ['icer', 0.08]] }],
    kit: { snow: 4, roller: 2, piano: 1, big: 1, mines: 1 }, par: 7, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 2,
    intro: [L(Q, 'You have the high ground and a lot of snow. I trust you see where this is going.'), L(P2, 'Downhill. Quickly.')],
    outro: [L(Q, 'Ferry is away! They are waving. I think. It is quite far.')], reward: 130,
  },
  {
    id: '3-4', world: 2, name: 'Island Hopping', brief: 'Five golden acorns are scattered across the skerries. Collect them before the tide does.',
    goal: { k: 'collect', n: 5, text: 'Collect 5 golden acorns' }, map: { type: 'islands', theme: 'fjord', w: 230, h: 110, water: 9 }, seed: 1905,
    spawn: [0.05, 0.16], enemies: [['icer', 0.5], ['sniper', 0.9], ['drone', 0.7, 55]], props: [['acorn', 0.3], ['acorn', 0.42], ['acorn', 0.55], ['acorn', 0.72], ['acorn', 0.9]],
    waves: [{ at: 4, list: [['drone', 0.95, 60], ['grunt', 0.6]] }],
    kit: { jet: 3, warp: 2, girder: 4, dart: 2, glove: 2 }, par: 8, rise: 0.7, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 2,
    intro: [L(Q, 'Those acorns power our whole village. Do not ask how.'), L(P1, 'How?'), L(Q, 'Sigh.')],
    outro: [L(P2, 'Can we keep one?'), L(Q, 'Absolutely not.')], reward: 130,
  },
  {
    id: '3-5', world: 2, name: 'Krakenator', brief: 'The fishing boats stopped coming back. Now we know why.',
    goal: { k: 'boss', text: 'Destroy the Krakenator' }, map: { type: 'islands', theme: 'fjord', w: 220, h: 110, water: 13 }, seed: 20,
    spawn: [0.12, 0.42], enemies: [['b_kraken', 0.65, 4]], waves: [{ at: 4, list: [['drone', 0.9, 60]] }, { at: 7, list: [['drone', 0.1, 60], ['drone', 0.9, 60]] }],
    kit: { big: 3, homing: 2, tesla: 2, strike: 1, shield: 1, jet: 1, meteor: 1 }, par: 9, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 3,
    intro: [L(B, 'I built it in the bath! Then I needed a bigger bath.'), L(Q, 'It dives and comes up next to whoever it likes least. Do not stand near the edge.'), L(P1, 'On an island. Everything is the edge.')],
    outro: [L(B, 'Fine! FINE! I am moving somewhere warmer!'), L(P2, 'Calamari, anyone?')], reward: 200,
  },
  // ------------------------------------------------------------------ World 4
  {
    id: '4-1', world: 3, name: 'Hot Seat', brief: 'Hot Heads throw burning oil. The floor is, in fact, lava.',
    goal: { k: 'kill', text: 'Destroy all robots' }, map: { type: 'islands', theme: 'cinder', w: 220, h: 110, water: 11 }, seed: 666,
    spawn: [0.05, 0.18], enemies: [['pyro', 0.46], ['pyro', 0.68], ['pyro', 0.9], ['mortar', 0.8]],
    kit: { frost: 2, glove: 2, big: 2, boomer: 1, plunger: 1 }, par: 6, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 1,
    intro: [L(Q, 'A volcano. Of course. They always end up at a volcano.'), L(P1, 'The floor is lava!'), L(Q, 'Yes. Literally. A shove goes a long way here.')],
    outro: [L(P2, 'My eyebrows are gone.'), L(P1, 'Did you have eyebrows?')], reward: 130,
  },
  {
    id: '4-2', world: 3, name: 'Air Raid', brief: 'Buzzers. So many Buzzers. Look up.',
    goal: { k: 'kill', text: 'Destroy all robots' }, map: { type: 'towers', theme: 'cinder', w: 220, h: 115, water: 10 }, seed: 1337,
    spawn: [0.35, 0.65], enemies: [['drone', 0.1, 62], ['drone', 0.25, 74], ['drone', 0.75, 70], ['drone', 0.9, 60]],
    waves: [{ at: 1, list: [['drone', 0.05, 76]] }, { at: 2, list: [['drone', 0.95, 66], ['drone', 0.5, 85]], say: L(Q, 'More of them! Did they come in a multipack?') }, { at: 3, list: [['pyro', 0.08], ['drone', 0.9, 72]] }],
    kit: { shotgun: 3, homing: 2, firework: 2, tesla: 1, hive: 1 }, par: 6, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 2,
    intro: [L(Q, 'Incoming aircraft! Boomsticks work wonders up close.')], outro: [L(P1, 'The buzzing stopped. I miss it already.'), L(P2, 'I do not.')], reward: 140,
  },
  {
    id: '4-3', world: 3, name: 'The Forge', brief: 'This is where the Legion is built. Destroy the three smelters.',
    goal: { k: 'destroy', n: 3, text: 'Destroy 3 smelters' }, map: { type: 'fortress', theme: 'cinder', w: 240, h: 110, water: 10 }, seed: 808,
    spawn: [0.04, 0.1], enemies: [['turret', 0.36], ['pyro', 0.5], ['turret', 0.62], ['warden', 0.78], ['pyro', 0.88]], props: [['gen', 0.44], ['gen', 0.8], ['gen', 0.93], ['oil', 0.52], ['oil', 0.72], ['oil', 0.86]],
    waves: [{ at: 3, list: [['grunt', 0.8], ['grunt', 0.7]] }, { at: 5, list: [['pyro', 0.6], ['medic', 0.9]] }, { at: 7, list: [['volley', 0.7]] }],
    kit: { drill: 2, cluster: 2, strike: 1, laser: 1, big: 2, orbital: 1 }, par: 8, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 2,
    intro: [L(B, 'You found my forge! Please wipe your tracks.'), L(P2, 'We will redecorate.')],
    outro: [L(Q, 'Robot production is down 100 percent. I did the maths twice.')], reward: 150,
  },
  {
    id: '4-4', world: 3, name: 'Rising Heat', brief: 'The mountain is waking up. Climb to the airlift before the lava reaches you.',
    goal: { k: 'reach', n: 1, text: 'Get every surviving tank to the airlift' }, map: { type: 'towers', theme: 'cinder', w: 230, h: 120, water: 8 }, seed: 911,
    spawn: [0.05, 0.14], enemies: [['grunt', 0.4], ['drone', 0.6, 66], ['pyro', 0.72]], props: [['exit', 0.93], ['spring', 0.2], ['spring', 0.5], ['spring', 0.76]], rise: 2.2,
    waves: [{ at: 2, list: [['drone', 0.3, 70]] }, { at: 4, list: [['drone', 0.8, 74]] }],
    kit: { jet: 3, girder: 5, warp: 2, glove: 1, shotgun: 2 }, par: 7, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 2,
    intro: [L(Q, 'The volcano is erupting! Airlift is on the far side. Go, go, go!'), L(P1, 'Why is it always the far side?')],
    outro: [L(P2, 'I left my lunch down there.'), L(Q, 'It is well done by now.')], reward: 150,
  },
  {
    id: '4-5', world: 3, name: 'Hindenboom', brief: 'A flying fortress above an erupting volcano. Bring it down.',
    goal: { k: 'boss', text: 'Destroy the Hindenboom' }, map: { type: 'mesa', theme: 'cinder', w: 230, h: 110, water: 10 }, seed: 1937,
    spawn: [0.2, 0.5], enemies: [['b_zepp', 0.75, 62]], waves: [{ at: 5, list: [['pyro', 0.92]] }],
    kit: { homing: 3, big: 3, shotgun: 2, firework: 2, tesla: 1, shield: 2, orbital: 1 }, par: 9, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 3,
    intro: [L(B, 'Behold! It is full of hydrogen and ambition!'), L(Q, 'The little cabin underneath is the weak spot.'), L(P1, 'Who puts hydrogen over a volcano?'), L(B, 'VISIONARIES!')],
    outro: [L(B, 'You have not seen the last of me! I have a ROCKET!'), L(Q, 'He has a rocket. Of course he has a rocket.')], reward: 230,
  },
  // ------------------------------------------------------------------ World 5
  {
    id: '5-1', world: 4, name: 'One Small Stomp', brief: 'Half the gravity, twice the airtime. Saucers patrol the landing zone.',
    goal: { k: 'kill', text: 'Destroy all robots' }, map: { type: 'craters', theme: 'lunar', w: 230, h: 115, water: 8 }, seed: 1969,
    spawn: [0.06, 0.24], enemies: [['ufoling', 0.55, 58], ['ufoling', 0.85, 64], ['grunt', 0.66], ['grunt', 0.76], ['sniper', 0.92]],
    kit: { homing: 1, big: 2, shotgun: 2, jet: 1, tri: 2, tesla: 1 }, par: 6, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 1,
    intro: [L(P1, 'We are on the moon. We are ON THE MOON.'), L(Q, 'Shells fly slower and higher up here. So do you.')],
    outro: [L(P2, 'One giant leap for critterkind.')], reward: 150,
  },
  {
    id: '5-2', world: 4, name: 'Phone Home', brief: 'Our radio dish is the only line back to Earth. Guard it.',
    goal: { k: 'protect', n: 7, text: 'Keep the dish standing for 7 rounds' }, map: { type: 'craters', theme: 'lunar', w: 230, h: 115, water: 8 }, seed: 2001,
    spawn: [0.38, 0.56], enemies: [['grunt', 0.08], ['ufoling', 0.9, 64]], props: [['core', 0.47]],
    waves: [{ at: 1, list: [['rusher', 0.05], ['rusher', 0.95]] }, { at: 2, list: [['volley', 0.92]] }, { at: 3, list: [['ufoling', 0.08, 62], ['rusher', 0.95]], say: L(Q, 'I am losing you! No, wait, I was holding the phone upside down.') }, { at: 4, list: [['mortar', 0.06], ['rusher', 0.92]] }, { at: 5, list: [['ufoling', 0.9, 66], ['volley', 0.08]] }],
    kit: { shield: 2, cluster: 2, hole: 1, mines: 2, twister: 1, hive: 1 }, par: 7, bonus: { k: 'hp', n: 50, text: 'Dish above 50% health' }, crates: 3,
    intro: [L(Q, 'If that dish goes, so do my jokes.'), L(P1, 'Tempting...'), L(Q, 'I heard that.')],
    outro: [L(Q, 'Signal is clear! So, two robots walk into a bar...')], reward: 160,
  },
  {
    id: '5-3', world: 4, name: 'Pipe Dreams', brief: 'A battery of Pipe Organs is tuning up in the caverns. Interrupt the rehearsal.',
    goal: { k: 'kill', text: 'Destroy all robots' }, map: { type: 'cavern', theme: 'lunar', w: 230, h: 115, water: 7 }, seed: 1812,
    spawn: [0.05, 0.22], enemies: [['volley', 0.55], ['volley', 0.82], ['warden', 0.68], ['medic', 0.74], ['turret', 0.93]],
    kit: { drill: 3, ghost: 2, laser: 1, nade: 2, disco: 1, volcano: 1 }, par: 7, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 2,
    intro: [L(P2, 'Is that... music?'), L(Q, 'Rockets. In B flat.')], outro: [L(P1, 'I would like a refund.')], reward: 170,
  },
  {
    id: '5-4', world: 4, name: 'Scrapyard Rush', brief: 'The last of the Legion stands between you and the Baron. All of it.',
    goal: { k: 'kill', text: 'Destroy all robots' }, map: { type: 'mesa', theme: 'lunar', w: 240, h: 115, water: 8 }, seed: 1492,
    spawn: [0.05, 0.2], enemies: [['grunt', 0.42], ['icer', 0.52], ['pyro', 0.64], ['sniper', 0.8], ['mortar', 0.92]],
    waves: [{ at: 2, list: [['ufoling', 0.9, 64], ['rusher', 0.6]] }, { at: 4, list: [['volley', 0.94], ['warden', 0.86]], say: L(B, 'Send in the ones with the scratches! I was saving the shiny ones!') }],
    kit: { meteor: 1, nuke: 1, cluster: 2, homing: 1, big: 3, leech: 2, shield: 1 }, par: 8, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 3,
    intro: [L(Q, 'This is everything he has left. I put a Sunrise in your ammo rack. Do not point it at your feet.')],
    outro: [L(P1, 'That is all of them.'), L(P2, 'All but one.')], reward: 180,
  },
  {
    id: '5-5', world: 4, name: 'Baron von Bolt', brief: 'No more running. The Baron, his mech, and the two of you.',
    goal: { k: 'boss', text: 'Defeat Baron von Bolt' }, map: { type: 'arena', theme: 'lunar', w: 230, h: 115, water: 8 }, seed: 1,
    spawn: [0.14, 0.36], enemies: [['b_baron', 0.72]],
    kit: { nuke: 1, homing: 2, big: 4, meteor: 1, moose: 1, shield: 2, leech: 2, tesla: 2, jet: 1 }, par: 10, bonus: { k: 'nodeath', text: 'Lose no tanks' }, crates: 3,
    intro: [L(B, 'So. It comes to this. Two furry menaces and one very handsome robot.'), L(P1, 'Why do you even hate us?'), L(B, 'You are so LOUD! With your picnics! And your LAUGHING!'), L(P2, 'You could have just come to the picnic.'), L(B, '...Nobody invited me. PREPARE TO BE FLATTENED!')],
    outro: [L(B, 'Beaten. By a picnic.'), L(P1, 'There is one on Sunday. Bring something.'), L(B, '...I make a decent potato salad.'), L(Q, 'Mission accomplished, tankers. Come home. The pancakes are getting cold.')], reward: 400,
  },
];
export const MISSION: Record<string, MissionDef> = Object.fromEntries(MISSIONS.map(m => [m.id, m]));

/** Boss Rush: every boss in a row, each on its home ground. `x` is a share of the map width, `h` a height for the ones that fly or swim. */
export interface RushStage { boss: string; x: number; h?: number; map: MapSpec; help: [string, number, number?][] }
export const BOSS_RUSH: RushStage[] = [
  { boss: 'b_digger', x: 0.76, map: { type: 'hills', theme: 'meadow', w: 210, h: 110, water: 10 }, help: [] },
  { boss: 'b_scorp', x: 0.78, map: { type: 'mesa', theme: 'canyon', w: 220, h: 110, water: 9 }, help: [['rusher', 0.94]] },
  { boss: 'b_kraken', x: 0.65, h: 4, map: { type: 'islands', theme: 'fjord', w: 220, h: 110, water: 13 }, help: [['drone', 0.9, 60]] },
  { boss: 'b_zepp', x: 0.75, h: 62, map: { type: 'mesa', theme: 'cinder', w: 230, h: 110, water: 10 }, help: [['pyro', 0.92]] },
  { boss: 'b_baron', x: 0.72, map: { type: 'arena', theme: 'lunar', w: 230, h: 115, water: 8 }, help: [] },
];
