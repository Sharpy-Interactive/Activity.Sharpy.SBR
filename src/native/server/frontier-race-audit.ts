/** Advisory only: browser events are not trusted proof of legitimate play.
 * Flags are private server metadata and never silently strip a medal. */
export type FrontierAuditFlag = 'rapid_reveal_burst' | 'rapid_collection_burst' | 'wide_slot_probe';

export function assessFrontierRace(
  reveals: ReadonlyArray<{ slotId: string; issuedAt: Date }>,
  findings: ReadonlyArray<{ foundAt: Date }>,
): FrontierAuditFlag[] {
  const flags: FrontierAuditFlag[] = [];
  const timestamps = reveals.map((item) => item.issuedAt.getTime()).sort((a, b) => a - b);
  // Five or more distinct slot probes in <= 2 seconds indicate an automated scan.
  for (let i = 0; i + 4 < timestamps.length; i++) {
    if (timestamps[i + 4]! - timestamps[i]! <= 2_000) {
      flags.push('rapid_reveal_burst');
      break;
    }
  }
  const uniqueSlots = new Set(reveals.map((item) => item.slotId));
  if (uniqueSlots.size >= 16) flags.push('wide_slot_probe');
  const found = findings.map((item) => item.foundAt.getTime()).sort((a, b) => a - b);
  for (let i = 0; i + 3 < found.length; i++) {
    if (found[i + 3]! - found[i]! < 5_000) {
      flags.push('rapid_collection_burst');
      break;
    }
  }
  return flags;
}
