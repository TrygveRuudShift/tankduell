/** Battlefields for versus and party modes. */
import type { MapSpec, MapType, ThemeId } from '../sim/types.ts';

export interface MapInfo { id: string; name: string; blurb: string; spec: MapSpec }
const M = (id: string, name: string, blurb: string, type: MapType, theme: ThemeId, w: number, h: number, water: number, caves?: number): MapInfo =>
  ({ id, name, blurb, spec: { type, theme, w, h, water, ...(caves === undefined ? {} : { caves }) } });

export const MAPS: MapInfo[] = [
  M('apple', 'Apple Hills', 'Gentle slopes and clear sight lines. A good place to start.', 'hills', 'meadow', 190, 100, 10),
  M('pancake', 'Pancake Valley', 'Two high ledges and a bowl of trouble in between.', 'valley', 'meadow', 200, 105, 9),
  M('needle', 'Needle Point', 'Tall mesas. Great views, long way down.', 'mesa', 'canyon', 210, 110, 9),
  M('keyhole', 'Keyhole Canyon', 'Natural arches to shoot over, under and through.', 'arches', 'canyon', 210, 105, 9),
  M('troll', 'Troll Peak', 'One big mountain. Fight over it or through it.', 'peak', 'fjord', 210, 115, 11),
  M('skerries', 'The Skerries', 'Little icy islands. Everyone gets wet eventually.', 'islands', 'fjord', 210, 105, 11),
  M('kettle', 'Kettle Crater', 'Pockmarked ground over a lake of lava.', 'craters', 'cinder', 200, 105, 10),
  M('stairs', "Smith's Stairs", 'Stacked ledges. Whoever is on top drops things.', 'tiers', 'cinder', 190, 115, 9),
  M('luna', 'Luna-9', 'Half gravity. Double airtime.', 'craters', 'lunar', 220, 115, 8),
  M('cheese', 'Moon Cheese', 'Caverns and tunnels under the lunar crust.', 'cavern', 'lunar', 210, 110, 7),
  M('sugar', 'Sugar Rush', 'Bouncy jelly hills under a cotton candy sky.', 'hills', 'candy', 190, 105, 10),
  M('cloud', 'Cloud Nine', 'Floating islands with nothing underneath.', 'sky', 'candy', 210, 120, 7),
  M('gumdrop', 'Gumdrop Isles', 'Sweet, sticky and surrounded by syrup.', 'islands', 'candy', 200, 105, 11),
  M('oak', 'Old Oak Woods', 'Golden leaves, mossy ledges and deep roots.', 'tiers', 'autumn', 200, 110, 9),
  M('bridge', 'Rusty Bridge', 'A bridge that will not survive the first round.', 'bridge', 'autumn', 220, 108, 9),
  M('castle', 'Castle Crumble', 'Two forts, one moat, no survivors.', 'fortress', 'autumn', 220, 110, 10),
  M('neon', 'Neon Heights', 'Rooftops at midnight. Mind the gaps.', 'towers', 'neon', 200, 115, 9),
  M('grid', 'The Grid', 'A symmetrical arena for settling arguments.', 'arena', 'neon', 200, 110, 9),
];
export const MAP: Record<string, MapInfo> = Object.fromEntries(MAPS.map(m => [m.id, m]));

export const THEME_NAME: Record<ThemeId, string> = {
  meadow: 'Meadow', canyon: 'Canyon', fjord: 'Fjord', cinder: 'Volcano', lunar: 'Moon', candy: 'Candy', autumn: 'Autumn', neon: 'Neon',
};
