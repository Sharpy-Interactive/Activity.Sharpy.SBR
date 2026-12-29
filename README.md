# Frontier race · Sharpy Activity example

[Русский](README.ru.md) · [Developer guide](docs/wiki/English.md)

A standalone, original checkpoint-race example inspired by the established Sharpy race activity. It demonstrates the public Activities and Achievements SDKs pinned to npm 0.7.0. It is not the production activity, does not reproduce its story or artwork, and has no access to its host, locations, user sessions, ranking database or secrets.

## Run

Node.js 22+:

```sh
npm ci
npm test
npm run demo
npm run preview
```

Open http://127.0.0.1:4174 for the local interactive preview. Accept the contract, collect nine numbered demonstration checkpoints within 15 minutes, and watch the local race history. Clues become easier every 20 seconds. The mock host keeps state in memory only. The sample displays two achievement counters (first finish and three finishes) through a read-only SDK catalog. There are no external requests or effective platform permissions; the preview server binds only to localhost and serves a fixed file allowlist.

## Immutable static package

`npm run artifact` compiles a **single classic Worker bundle** from the pinned SDK 0.7.0, with no runtime imports. `sharpy.activity.package.json` contains exactly two files: `dist/worker/activity.js` and an inert `worker/document.html`, with MIME, size, SHA-256, and the SDK worker runtime marker. The generated `sdk/` modules are copied byte-for-byte for the separate localhost demo; do not edit them. A compatible Sharpy admin host can stage/review this package and explicitly preview it when the reviewed-worker preview gate is enabled. Public launch remains blocked; no server build, credential or award authority is granted.

## Integration boundaries

- `sharpy.activity.json`: strict localized manifest, validated with `activities.openManifest()` (default import from `@sharpichka/sdk/activities`). The example ID is deliberately different from the reserved built-in activity ID. Sharpy launches this activity only for an authenticated account; the separate localhost demonstration simulates the host in memory and needs no real account.
- `src/`: shared generic timing and physics helpers plus a local race model. `src/native/` contains the published native SBR pure rule modules; these are intentionally not bundled into the preview Worker.
- `demo/`: isolated preview/adapter, never a production implementation. `achievements.ts` defines two achievements using the fluent builder, then reads host-confirmed progress using `catalog.read()`.
- Manifest network policy explicitly declares empty image, media and HTTP allowlists. A new exact HTTPS URL or GET/POST request requires a separately reviewed host policy. Metadata does not grant network access.
- `worker/activity.ts`: SDK Worker app with local race, bounded host-rendered buttons and read-only achievements. `dist/worker/activity.js` is the manifest entrypoint; `dist/demo/activity.js` stays the localhost demo adapter. Commit refreshed artifacts together with source changes.
- Git import is restricted to approved immutable organization commits. Metadata approval is separate from artifact approval; reviewed-worker preview is admin-only and off by default. The native production activity still uses its authenticated host integration. The separate Worker has local state only.

The MIT license covers only this example's code and original assets, not any other Sharpy project or third-party intellectual property. No third-party art, videos, music or lore are distributed here.

The production session transition model `src/native/browser/frontier-session.ts` is also public. Each instance accepts a typed trusted host transport, clock, cancellable schedule and authentication-failure predicate. It retains existing progress, reveals and whispers, and does not import React, DOM globals or the platform API. Owner is an opaque local session key, not sent through transport. The host remains responsible for authorization, signed race cooldowns, tokens, persistence and grants; no run IDs or reveal tokens are exposed to the reviewed preview Worker.

The v2 example manifest declares only account launch and its own two local achievement definitions, self progress and unlock. Its exact sensitive-scope explanations are reviewed metadata, not grants; the Worker never reads or writes real user progress. No all-activity or authorized-other-user scopes are requested. The separate first-party declaration `src/native/server/frontier-achievement-declaration.ts` preserves the existing portable `frontier-race` slug → stored `frontier_race` key, medal-rank target and completion-without-medal semantics; it is not included in the example Worker. The host must explicitly bind it to the existing protected race transaction and preserve collectible reward keys. Do not register a new achievement or migrate records merely because this declaration exists.
