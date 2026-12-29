export const RELIC_IDS = ['heart', 'left_arm', 'right_arm', 'eyes', 'ears', 'spine', 'ribcage', 'legs', 'head'] as const;
export type RelicId = (typeof RELIC_IDS)[number];
export interface SignaturePoint { x: number; y: number; t: number }
