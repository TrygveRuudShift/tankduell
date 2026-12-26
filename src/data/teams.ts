/** Team colours. In co-op each player gets their own so partners can tell each other apart. */
export interface TeamDef { name: string; color: string; deep: string; soft: string }
export const TEAMS: TeamDef[] = [
  { name: 'Orange', color: '#ff7a2f', deep: '#c94f12', soft: '#ffd9bf' },
  { name: 'Teal', color: '#19b8c4', deep: '#0c7f8c', soft: '#c3f0f2' },
  { name: 'Berry', color: '#c4539f', deep: '#8c2f70', soft: '#f3cfe6' },
  { name: 'Lime', color: '#7fb52b', deep: '#557d14', soft: '#e0f0bd' },
];
export const FOE_COLOR = '#d5493f';
