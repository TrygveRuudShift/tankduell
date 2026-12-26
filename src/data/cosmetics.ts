/** Shell trails players can unlock. Hats live in render/critterModel.ts and paints in render/toy.ts, next to their models. */
export interface TrailDef { id: string; name: string; price: number; icon: string }
export const TRAILS: TrailDef[] = [
  { id: 'smoke', name: 'Classic Smoke', price: 0, icon: 'puff' },
  { id: 'sparks', name: 'Sparkler', price: 60, icon: 'star' },
  { id: 'bubbles', name: 'Bubble Bath', price: 70, icon: 'bubble' },
  { id: 'hearts', name: 'Tough Love', price: 80, icon: 'heart' },
  { id: 'notes', name: 'Marching Band', price: 90, icon: 'note' },
  { id: 'leaves', name: 'Leaf Blower', price: 90, icon: 'leaf' },
  { id: 'fire', name: 'Afterburner', price: 130, icon: 'flame' },
  { id: 'rainbow', name: 'Double Rainbow', price: 180, icon: 'rainbow' },
  { id: 'pixels', name: 'Dial-up', price: 180, icon: 'pixel' },
  { id: 'spooky', name: 'Haunted', price: 200, icon: 'skull' },
];
export const TRAIL: Record<string, TrailDef> = Object.fromEntries(TRAILS.map(t => [t.id, t]));
