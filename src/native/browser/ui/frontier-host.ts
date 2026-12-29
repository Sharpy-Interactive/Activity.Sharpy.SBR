import type React from 'react';
import type { FrontierProgress, FrontierReveal, FrontierStamp, FrontierWhisper } from '../frontier-session.js';
import type { FrontierSlotId } from '../frontier-slots.js';
import type { FrontierHeaderMapProps } from './frontier-header-map.js';
import type { FrontierTranslate, RelicId, SignaturePoint } from './frontier-types.js';

/**
 * Native presentation ports, for a host which has explicitly trusted this
 * source. Never expose DOM nodes, raw reveal tokens, or these callbacks to an
 * imported activity worker. That runtime has its own restricted bridge.
 */
export interface FrontierActivityHost<Stamp extends FrontierStamp> {
  t: FrontierTranslate;
  useProgress(): FrontierProgress<Stamp>;
  setSessionOwner(owner: string): void;
  refresh(): Promise<unknown>;
  setSecretUnlocked(enabled: boolean): void;
}

export interface FrontierLetterHost<Stamp extends FrontierStamp> {
  t: FrontierTranslate;
  useProgress(): FrontierProgress<Stamp>;
  useReducedMotion(): boolean;
  currentAccount(): { owner: string; displayName: string };
  sign(strokes: SignaturePoint[][], share: boolean): Promise<unknown>;
  start(): Promise<unknown>;
  renderPortal(element: React.JSX.Element, target: HTMLElement): React.ReactPortal;
  CloseButton: React.ComponentType<{ onClick: () => void }>;
  LetterScene: React.ComponentType<React.ComponentProps<typeof import('./frontier-letter-scene.js').FrontierLetterScene>>;
}

export interface FrontierActiveHost<Stamp extends FrontierStamp> {
  t: FrontierTranslate;
  useProgress(): FrontierProgress<Stamp>;
  useReveals(): readonly FrontierReveal[];
  useWhisper(): FrontierWhisper | null;
  useReducedMotion(): boolean;
  /** Resolve only pre-registered semantic anchors in the host, never arbitrary selectors. */
  resolveAnchor(id: FrontierSlotId): HTMLElement | null;
  anchorReady(id: FrontierSlotId, element: HTMLElement): boolean;
  observeAnchors(callback: () => void): () => void;
  resolveHeaderTarget(): HTMLElement | null;
  observeHeaderTarget(callback: () => void): () => void;
  renderPortal(element: React.JSX.Element, target: HTMLElement): React.ReactPortal;
  reportSuccess(message: string): void;
  reportInfo(message: string): void;
  reportError(message: string): void;
  currentWhisper(): FrontierWhisper | null;
  developerReveal(): FrontierReveal | undefined;
  reveal(slotId: string): Promise<void>;
  find(part: RelicId, slotId: string, expectedRunId?: string): Promise<void>;
  map: Pick<FrontierHeaderMapProps<Stamp>,
    'HeaderMenuPopover' | 'readDismissedRace' | 'writeDismissedRace' | 'refresh' | 'abandon' |
    'assembleRace' | 'setSecretUnlocked' | 'activateQuestTheme' | 'myRank' | 'openLetter' | 'theme'>;
}
