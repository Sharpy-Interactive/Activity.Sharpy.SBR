import React, { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FrontierStamp } from '../frontier-session.js';
import type { FrontierActivityHost } from './frontier-host.js';

/** Keep the status refresh and unlock semantics on every main page, without
 * loading the relic, map and discovery UI before a contract is signed. */
export function FrontierQuestLayer<Stamp extends FrontierStamp>({ ownerId, host, ActiveLayer }: { ownerId: string; host: FrontierActivityHost<Stamp>; ActiveLayer: React.ComponentType<{ onSettled: (raceId: string) => void }> }): React.JSX.Element {
  const hostRef = useRef(host);
  hostRef.current = host;
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    hostRef.current.setSessionOwner(ownerId);
    setReady(true);
    return () => hostRef.current.setSessionOwner('');
  }, [ownerId]);
  const state=host.useProgress();
  const runningRace = useRef<string | null>(null);
  const [settledRace, setSettledRace] = useState<string | null>(null);
  if (state.race?.status === 'running') runningRace.current = state.race.id;
  const {setSecretUnlocked}=host;
  useEffect(()=>{
    if (!ready) return;
    void hostRef.current.refresh();
    const onFocus=()=>{void hostRef.current.refresh();};
    window.addEventListener('focus',onFocus);
    return ()=>window.removeEventListener('focus',onFocus);
  },[ready]);
  useEffect(()=>{
    if(ready && state.race?.status==='completed')setSecretUnlocked(true);
  },[ready,state.race?.status,setSecretUnlocked]);
  if(!state.signedAt)return <></>;
  if (!ready || !state.race || settledRace === state.race.id) return <></>;
  // A past completed race only unlocks its theme. The live overlay survives
  // a just-completed run long enough to show its existing result cinematic.
  if (state.race.status === 'completed' && runningRace.current !== state.race.id) return <></>;
  return <Suspense fallback={null}><ActiveLayer onSettled={setSettledRace}/></Suspense>;
}
