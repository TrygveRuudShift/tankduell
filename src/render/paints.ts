/** Paint jobs: name, price, pattern number and colours. The patterns are drawn by the shader in toy.ts. */
export interface PaintDef { id: string; name: string; pat: number; b: string; c: string; price: number; r?: number; m?: number }
/** b and c are the extra colours next to the team colour. */
export const PAINTS: PaintDef[] = [
  { id: 'classic', name: 'Factory Fresh', pat: 0, b: '#fff3df', c: '#2b2f3a', price: 0 },
  { id: 'stripes', name: 'Racing Stripes', pat: 1, b: '#ffffff', c: '#2b2f3a', price: 60 },
  { id: 'camo', name: 'Hide and Seek', pat: 2, b: '#6f8f4a', c: '#3c4a34', price: 80 },
  { id: 'dots', name: 'Polka Panzer', pat: 3, b: '#ffffff', c: '#ffffff', price: 80 },
  { id: 'checker', name: 'Checkmate', pat: 4, b: '#ffffff', c: '#23262f', price: 100 },
  { id: 'candy', name: 'Candy Cane', pat: 5, b: '#ffffff', c: '#ffd7e8', price: 100, r: 0.18 },
  { id: 'flames', name: 'Hot Rod', pat: 6, b: '#ffcf33', c: '#ff4b1f', price: 140, r: 0.2 },
  { id: 'tiger', name: 'Tiger Tiger', pat: 7, b: '#ffb347', c: '#241a16', price: 140 },
  { id: 'rust', name: 'Barn Find', pat: 8, b: '#9a5230', c: '#5b3524', price: 120, r: 0.8 },
  { id: 'wood', name: 'Flat Pack', pat: 9, b: '#c98f55', c: '#8e5c30', price: 160 },
  { id: 'circuit', name: 'Mainframe', pat: 10, b: '#7dffea', c: '#141a2c', price: 220 },
  { id: 'chrome', name: 'Mirror Mirror', pat: 11, b: '#ffffff', c: '#dfe8f5', price: 260, r: 0.08, m: 1 },
  { id: 'gold', name: 'Solid Gold', pat: 12, b: '#ffd35c', c: '#ffb020', price: 400, r: 0.16, m: 1 },
  { id: 'galaxy', name: 'Milky Way', pat: 13, b: '#a06bff', c: '#0d0b26', price: 400, r: 0.2 },
];
