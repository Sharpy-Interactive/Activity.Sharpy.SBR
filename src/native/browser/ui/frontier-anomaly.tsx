import React, { useEffect, useRef, useState } from 'react';
import { FrontierRelicArt } from './frontier-relic-art.js';
import type { FrontierTranslate, RelicId } from './frontier-types.js';
import type { FrontierConcealment } from '../frontier-slots.js';
import { ClothConcealment } from './frontier-dimension-cloth.js';
import {
  BallConcealment, LoveConcealment, MandomConcealment, MonstersConcealment, SpinConcealment,
  TelegraphConcealment, TicketConcealment, TuskConcealment, type ConcealmentProps,
} from './frontier-concealments.js';
import { useCorpseMagnet } from './use-corpse-magnet.js';

import './frontier-anomaly.css';

interface AnomalyProps {
  t: FrontierTranslate;
  reduced: boolean;
  part: RelicId;
  concealment: FrontierConcealment;
  busy: boolean;
  onCollect: () => Promise<void>;
}

const HOTSPOTS: Record<Exclude<FrontierConcealment, 'cloth'>, (props: ConcealmentProps) => React.JSX.Element> = {
  spin: SpinConcealment, tusk: TuskConcealment, mandom: MandomConcealment, monsters: MonstersConcealment,
  telegraph: TelegraphConcealment, ball: BallConcealment, love: LoveConcealment, ticket: TicketConcealment,
};

/** The relic that appears once a concealment is opened. It is pulled to the pointer and swallowed. */
function OpenRelic({ part, busy, onCollect, t, reduced }: Pick<AnomalyProps, 'part' | 'busy' | 'onCollect' | 't' | 'reduced'>): React.JSX.Element {
  const relic = useRef<HTMLSpanElement>(null);
  const [swallowed, setSwallowed] = useState(false);
  const collect = (): void => {
    if (busy || swallowed) return;
    setSwallowed(true);
    void onCollect();
  };
  useCorpseMagnet(relic, { enabled: !reduced && !busy && !swallowed, onCatch: collect });
  const label = t('secret_quest.part_discover');
  return <span className="frontier-open-relic" data-swallowed={swallowed || undefined}>
    <button type="button" className="frontier-relic-pickup" disabled={busy && !swallowed}
      aria-label={label} data-tooltip={label} data-tooltip-pos="top" onClick={collect}>
      <span ref={relic} className="frontier-magnet-relic">
        <FrontierRelicArt id={part} size={46} />
      </span>
    </button>
    {swallowed && <span className="frontier-gogogo" aria-hidden="true">ゴゴゴ</span>}
  </span>;
}

/** One anomaly: the concealment of its slot first, the pickable relic after it is opened. */
export function FrontierAnomaly({ part, concealment, busy, onCollect, t, reduced }: AnomalyProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [part, concealment]);
  if (open) return <OpenRelic t={t} reduced={reduced} part={part} busy={busy} onCollect={onCollect} />;
  const label = t(`secret_quest.conceal_${concealment}`);
  const props: ConcealmentProps = { label, reduced, onOpen: () => setOpen(true) };
  if (concealment === 'cloth') return <ClothConcealment part={part} {...props} />;
  const Hotspot = HOTSPOTS[concealment];
  return <Hotspot {...props} />;
}
