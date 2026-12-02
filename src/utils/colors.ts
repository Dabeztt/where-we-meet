/**
 * 10 vibrant marker ink colors designed for high legibility on both
 * light Google-Maps-like tiles (OpenFreeMap Liberty) and cream sketchbook cards.
 */
export const PARTICIPANT_COLORS = [
  '#E85D75', // Strawberry Rose
  '#2E7CF6', // Sky Cobalt
  '#1F9D77', // Mint Emerald
  '#8B5CF6', // Taro Violet
  '#F27405', // Tangerine Apricot
  '#C98A00', // Honey Mustard
  '#D9468F', // Berry Pink
  '#0284C7', // Ocean Cyan
  '#65A30D', // Matcha Leaf
  '#B83B5E', // Plum Ink
] as const;

export function getParticipantColor(index: number): string {
  return PARTICIPANT_COLORS[index % PARTICIPANT_COLORS.length];
}
