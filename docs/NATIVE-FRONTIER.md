# Native Frontier race rules

The platform's existing slot catalogue, clue timing and medal display live in
`src/native/browser/frontier-slots.ts`. This was already shipped to the browser.
It is not a trusted proof and does not expose a particular player's placement.

The authoritative placement, time and eligibility rules, advisory race audit,
and collectible ID mapping are open-source in `src/native/server/`. The native
consumer must use server-side randomness, a constant-time token comparison,
persisted reveal/timestamp data and a trusted clock. These modules are not
included in the worker or browser artifact. The host retains authenticated
identity, signature consumption, event activation, atomic Mongo updates,
reveal issuance, eligibility/ownership fences, and collectible grant/reconciliation.
The open audit algorithm is advisory; audit results and user data remain private.
No credentials, artwork, audio or user data belong in the repository.

`SOURCE.json` inventories the canonical shared and native TypeScript files.
Consumers verify the exact immutable revision and SHA-256 digests before build.

## Native presentation modules

`src/native/browser/ui/` contains the real React relic rendering, cloth,
concealment gestures, magnet, signature ink geometry/pad, letter gestures,
cinematic timeline and wallpaper controller. The signature pad receives
localized labels; wallpaper URLs and preference reads are passed through its
host interface. The components never access Sharpy sessions, persistence, the
network, or actual game grants. A consumer supplies the enclosing palette
and imports `frontier-concealments.css` before its host-specific stealth and
positioning overrides; the relic and signature components import their own CSS.
The native code is distinct from the sandboxed worker demo and is not included
in the worker artifact. No artwork files, fonts, sound recordings or other
third-party media have been copied to this repository.

## Native lifecycle ports

The real `FrontierActivity`, invitation, letter modal, quest layer, discovery
overlay and header-map composition are now part of this source. They accept
typed bindings in `src/native/browser/ui/frontier-host.ts`. Native hosts retain
session transport, semantic anchor lookup and observers, portals, localized
strings, theme operations, and authenticated account reads. The game specifies
which registered anchor ID it needs; the host resolves it, rather than allowing
the game to pass an arbitrary selector. The letter checks the account before and
after signing, and collection remains subject to server-verified run IDs and
reveal tokens. The browser worker package does not import these native modules.

These ports are **trusted native presentation** compatibility, not the public
worker privileges. Imported activities must use the isolated SDK worker bridge;
they cannot access the main document, current session identity, or raw native
transport. The worker preview remains a separately bundled example. The
existing native host adapter preserves legacy SBR progress and presentation
while the generic imported runtime continues to evolve.

## Owned operation contract

`frontier-operations.ts` defines the native activity's namespace (`sbr`)
and typed operations for actual signature, race, clues, discoveries and
results. A trusted host binds exactly those operations to authenticated
handlers using the SDK's local activity-operation mechanism. No dotted path,
dynamic endpoint, owner identity or generic remote execution is provided by
the activity. The host-provided client must already be bound to the exact
namespace; this check prevents accidental wiring, not unauthorized access.

The worker preview still uses the currently published SDK version and does
not receive the native operation client. The application session retains
the opaque reveal proof privately and projects only the part/slot to React;
only the authenticated find operation receives the proof. Ownership and
server-verified race completion remain enforced by the host. Native panel
grant context is deliberately outside this operation contract.

SDK 0.8's actual `ActivityOperationsClient` type now defines the operation
client. The canonical five JSON declarations and the shared TS condition
map are exercised through `achievements.createRuleCatalog`; a trusted host
may inject its validated evaluator into the native completion helper. The
helper still rejects a proposal changing the exact legacy medal or keys.
