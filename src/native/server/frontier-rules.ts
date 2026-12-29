import {FRONTIER_CONCEALMENTS, FRONTIER_SLOTS, FRONTIER_SLOT_IDS, FRONTIER_RUN_MS,
  type FrontierSlotId, frontierClueKey, frontierClueStage, frontierClueSwitchInMs, frontierMedal} from '../browser/frontier-slots.js';

/** The host supplies authoritative persisted timestamps, authenticated owner and atomic write fences.
 * These rules never read or write storage, and must not run in a browser. */
export function secureShuffle<T>(values:readonly T[],randomInt:(upperExclusive:number)=>number):T[] {
  const result=[...values];
  for(let i=result.length-1;i>0;i--){
    const j=randomInt(i+1);
    [result[i],result[j]]=[result[j]!,result[i]!];
  }
  return result;
}
export function createFrontierPlacements<Part extends string>(parts:readonly Part[],randomInt:(upperExclusive:number)=>number) {
  const byConcealment=FRONTIER_CONCEALMENTS.map(concealment=>{
    const options=FRONTIER_SLOTS.filter(slot=>slot.concealment===concealment);
    return options[randomInt(options.length)]!.id;
  });
  const slots=secureShuffle(byConcealment,randomInt);
  return secureShuffle(parts,randomInt).map((part,i)=>({part,slotId:slots[i]!}));
}
export function presentFrontierSlotIds(placements:ReadonlyArray<{slotId:FrontierSlotId}>):FrontierSlotId[] {
  return FRONTIER_SLOT_IDS.filter(id=>placements.some(place=>place.slotId===id));
}
export function frontierStartEligibility(last:{finishedAt?:Date|undefined;startedAt:Date}|null,signedAt:Date|undefined,nowMs:number):'fresh_signature_required'|'cooldown'|null {
  if(!last)return null;
  const previous=(last.finishedAt??last.startedAt).getTime();
  if(!signedAt||signedAt.getTime()<=previous)return 'fresh_signature_required';
  return nowMs<previous+30_000?'cooldown':null;
}
export function frontierDeadline(startedAt:Date,eventEndsAt?:Date|null):Date {
  return new Date(Math.min(startedAt.getTime()+FRONTIER_RUN_MS,eventEndsAt?.getTime()??Infinity));
}
export function frontierDiscoveryEligibility(
  reveal:{token:string;issuedAt:Date}|undefined, givenToken:string,
  previous:Date, findingCount:number, now:Date, tokenMatches:(given:string,issued:string)=>boolean,
):'unverified'|'too_fast'|null {
  if(!reveal||!tokenMatches(givenToken,reveal.token)||now.getTime()-reveal.issuedAt.getTime()<1_200)return 'unverified';
  return findingCount&&now.getTime()-previous.getTime()<900?'too_fast':null;
}
export function frontierFinding<Part extends string,Slot extends string>(part:Part,slotId:Slot,now:Date,startedAt:Date,previous:Date,findingCount:number) {
  return {part,slotId,foundAt:now,order:findingCount+1,elapsedMs:now.getTime()-startedAt.getTime(),sincePreviousMs:now.getTime()-previous.getTime()};
}
export function frontierWhisper<Part extends string>(
  placements:ReadonlyArray<{part:Part;slotId:FrontierSlotId}>,
  findings:ReadonlyArray<{part:Part;foundAt:Date}>,startedAt:Date,nowMs:number,
) {
  const next=placements.find(place=>!findings.some(found=>found.part===place.part));
  if(!next||!FRONTIER_SLOTS.some(slot=>slot.id===next.slotId))return null;
  const lastFind=findings.reduce((latest,found)=>Math.max(latest,found.foundAt.getTime()),startedAt.getTime());
  const sinceMs=nowMs-lastFind,stage=frontierClueStage(sinceMs);
  return {part:next.part,slotId:next.slotId,stage,key:frontierClueKey(next.slotId,stage),remaining:9-findings.length,switchInMs:frontierClueSwitchInMs(sinceMs)};
}
export function frontierCompletion(startedAt:Date,finishedAt:Date){
  const elapsedMs=finishedAt.getTime()-startedAt.getTime();
  return {elapsedMs,medal:frontierMedal(elapsedMs)};
}
