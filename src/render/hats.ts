/** Hat names and prices. The models are in critterModel.ts. */
export interface HatDef { id: string; name: string; price: number }
export const HATS: HatDef[] = [
  { id: 'none', name: 'Bare Headed', price: 0 }, { id: 'helmet', name: 'Tin Helmet', price: 0 }, { id: 'beanie', name: 'Granny Knit', price: 50 }, { id: 'party', name: 'Birthday Cone', price: 50 },
  { id: 'cone', name: 'Borrowed Cone', price: 70 }, { id: 'cowboy', name: 'High Noon', price: 90 }, { id: 'chef', name: 'Head Chef', price: 90 }, { id: 'phones', name: 'Loud Music', price: 100 },
  { id: 'propeller', name: 'Spin Cycle', price: 120 }, { id: 'tophat', name: 'Old Money', price: 140 }, { id: 'pirate', name: 'Arr Class', price: 150 }, { id: 'viking', name: 'Horned Help', price: 160 },
  { id: 'santa', name: 'Off Season', price: 160 }, { id: 'wizard', name: 'Grand Vizier', price: 200 }, { id: 'flower', name: 'Pot Plant', price: 120 }, { id: 'halo', name: 'Allegedly', price: 280 }, { id: 'crown', name: 'Heavy Head', price: 400 },
];
