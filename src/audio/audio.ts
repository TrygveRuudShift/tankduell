/** Sound front desk. The rest of the game only talks to this object. */
import type { Options } from '../game/progress.ts';
import type { Ev } from '../sim/types.ts';
import type { World } from '../sim/world.ts';

export const audio = {
  unlock(): void {},
  ui(_name: string): void {},
  music(_track: string | null): void {},
  events(_ev: readonly Ev[], _w: World, _x: number, _width: number): void {},
  voice(_critter: string, _text: string): void {},
  levels(_o: Options): void {},
  frame(_dt: number, _w: World | null): void {},
};
