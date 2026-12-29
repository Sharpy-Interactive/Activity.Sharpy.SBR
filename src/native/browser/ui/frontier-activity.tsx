import React, { useLayoutEffect, useState } from 'react';
import type { FrontierProgress, FrontierStamp } from '../frontier-session.js';
import type { FrontierTranslate } from './frontier-types.js';

export interface FrontierActivityViewHost<Stamp extends FrontierStamp> {
  t: FrontierTranslate;
  useProgress(): FrontierProgress<Stamp>;
  setSessionOwner(owner: string): void;
  Button: React.ComponentType<{ appearance: 'primary'; onClick: () => void; children: React.ReactNode }>;
  LetterModal: React.ComponentType<{ onClose: () => void }>;
  Leaderboard: React.ComponentType;
  RaceHistory: React.ComponentType;
}

export function FrontierActivity<Stamp extends FrontierStamp>({ ownerId, view, onClose, openView, host }: {
  ownerId: string; view: string; onClose: () => void; openView(view: string): void;
  host: FrontierActivityViewHost<Stamp>;
}): React.JSX.Element {
  const state = host.useProgress();
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    host.setSessionOwner(ownerId);
    setReady(true);
  }, [ownerId, host.setSessionOwner]);
  if (!ready) return <></>;
  if (view === 'letter') return <host.LetterModal onClose={onClose} />;
  return <div className="space-y-4">
    <host.Button appearance="primary" onClick={() => openView('letter')}>
      {host.t(state.signedAt ? 'secret_quest.contract_archive' : 'secret_quest.contract_invitation')}
    </host.Button>
    <host.Leaderboard />
    <host.RaceHistory />
  </div>;
}
