import React, { Suspense, useEffect, useState } from 'react';
import type { FrontierProgress, FrontierStamp } from '../frontier-session.js';
import type { FrontierTranslate } from './frontier-types.js';
import './frontier-quest.css';

export interface FrontierInvitationHost<Stamp extends FrontierStamp> {
  t: FrontierTranslate;
  useProgress(): FrontierProgress<Stamp>;
  openLetter(): void;
  subscribeOpenLetter(listener: () => void): () => void;
  LetterModal: React.ComponentType<{ onClose: () => void }>;
}

/** Listen before the lazy letter component is loaded, so the first gesture works. */
export function FrontierInvitation<Stamp extends FrontierStamp>({ modalOnly = false, host }: {
  modalOnly?: boolean; host: FrontierInvitationHost<Stamp>;
}): React.JSX.Element {
  if (modalOnly) return <InvitationHost host={host} />;
  return <InvitationTrigger host={host} />;
}
function InvitationHost<Stamp extends FrontierStamp>({ host }: { host: FrontierInvitationHost<Stamp> }): React.JSX.Element | null {
  const [open, setOpen] = useState(false);
  useEffect(() => host.subscribeOpenLetter(() => setOpen(true)), [host.subscribeOpenLetter]);
  return open ? <Suspense fallback={null}><host.LetterModal onClose={() => setOpen(false)} /></Suspense> : null;
}
function InvitationTrigger<Stamp extends FrontierStamp>({ host }: { host: FrontierInvitationHost<Stamp> }): React.JSX.Element {
  const state = host.useProgress();
  return <section className="frontier-invitation">
    <button type="button" className="frontier-envelope-trigger" onClick={host.openLetter}>
      <span className="frontier-envelope-icon" aria-hidden="true">✉</span>
      <span>{host.t(state.signedAt ? 'secret_quest.contract_archive' : 'secret_quest.contract_invitation')}</span>
      <span aria-hidden="true">✦</span>
    </button>
  </section>;
}
