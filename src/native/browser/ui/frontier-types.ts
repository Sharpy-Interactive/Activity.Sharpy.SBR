export const RELIC_IDS = ['heart', 'left_arm', 'right_arm', 'eyes', 'ears', 'spine', 'ribcage', 'legs', 'head'] as const;
export type RelicId = (typeof RELIC_IDS)[number];
export interface SignaturePoint { x: number; y: number; t: number }

/** Host translates UI keys using its active locale. No platform service is required. */
export type FrontierTranslate = (key: string, params?: Record<string, string | number>) => string;
