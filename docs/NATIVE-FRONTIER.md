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
