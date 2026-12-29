# Steel Ball Run · native source and SDK example

[Русский](README.ru.md) · [Developer guide](docs/wiki/English.md)

This is the public canonical source for the real Sharpy Steel Ball Run rules, session, and native presentation, plus a separate isolated checkpoint-race example. Both use the public SDK contract; the runnable example pins npm `@sharpichka/sdk@0.8.0` and uses only local state. The production integration still requires explicit trusted host adapters for semantic DOM anchors, authenticated operations, and grants. Importing the example's Git artifact does not replace the real native activity or authorize production rewards.

## Run

Node.js 22+:

```sh
npm ci
npm test
npm run demo
npm run preview
```

Open http://127.0.0.1:4174 for the local interactive preview. Accept the contract, collect nine numbered demonstration checkpoints within 15 minutes, and watch the local race history. Clues become easier every 20 seconds. The mock host keeps state in memory only. The sample displays the five real Frontier achievement definitions through a read-only SDK catalog and projects only its local race history. There are no external requests or effective platform permissions; the preview server binds only to localhost and serves a fixed file allowlist.

## Immutable static package

`npm run artifact` compiles a **single classic Worker bundle** from the pinned SDK 0.8.0, with no runtime imports. `sharpy.activity.package.json` contains exactly two files: `dist/worker/activity.js` and an inert `worker/document.html`, with MIME, size, SHA-256, and the SDK worker runtime marker. The generated `sdk/` modules are copied byte-for-byte for the separate localhost demo; do not edit them. A compatible Sharpy admin host can stage/review this package and explicitly preview it when the reviewed-worker preview gate is enabled. Public launch remains blocked; no server build, credential or award authority is granted.

## Integration boundaries

- `activity.config.mjs`, `locales/{en,ru,uk,be}.json`: author configuration and separate translations (edit these; generated JSON is checked for drift).
- `sharpy.activity.json`: strict localized manifest, validated with `activities.openManifest()` (default import from `@sharpichka/sdk/activities`). The example ID is deliberately different from the reserved built-in activity ID. Sharpy launches this activity only for an authenticated account; the separate localhost demonstration simulates the host in memory and needs no real account.
- `src/`: shared generic timing and physics helpers plus a local race model. `src/native/` contains the published native SBR pure rule modules; these are intentionally not bundled into the preview Worker.
- `demo/`: isolated preview/adapter, never a production implementation. `achievements.ts` reads the real declarative JSON catalog and projects local results through `catalog.read()`.
- Manifest network policy explicitly declares empty image, media and HTTP allowlists. A new exact HTTPS URL or GET/POST request requires a separately reviewed host policy. Metadata does not grant network access.
- `worker/activity.ts`: SDK Worker app with local race, bounded host-rendered buttons and read-only achievements. `dist/worker/activity.js` is the manifest entrypoint; `dist/demo/activity.js` stays the localhost demo adapter. Commit refreshed artifacts together with source changes.
- Git import is restricted to approved immutable organization commits. Metadata approval is separate from artifact approval; reviewed-worker preview is admin-only and off by default. The native production activity still uses its authenticated host integration. The separate Worker has local state only.

The MIT license covers this repository's code and original assets, not any other Sharpy project or third-party intellectual property. No third-party art, videos, music or lore are distributed here.

The production session transition model `src/native/browser/frontier-session.ts` is also public. Each instance accepts a typed trusted host transport, clock, cancellable schedule and authentication-failure predicate. It retains existing progress, reveals and whispers, and does not import React, DOM globals or the platform API. Owner is an opaque local session key, not sent through transport. The host remains responsible for authorization, signed race cooldowns, tokens, persistence and grants; no run IDs or reveal tokens are exposed to the reviewed preview Worker.

The **real author configuration** lives in `activity.config.mjs`: five stable achievement IDs and counter targets. Edit the four independent `locales/en.json`, `ru.json`, `uk.json`, `be.json` resources for the activity name/description and achievement titles/descriptions. Each file declares its locale and exactly the same achievement IDs. `npm run metadata` deterministically generates both `src/frontier-achievements.json` and `sharpy.activity.json`; do not edit the generated files. `npm run metadata:check` fails on drift, and `npm test` checks before rebuilding. The config has the SDK 0.9 author shape, including Date objects for seasonal availability; SBR itself remains permanent and uses the published SDK 0.8 validation until repinned. Entrypoint `dist/worker/activity.js` is generated, not author-configurable. TypeScript in `src/frontier-achievements.ts` declares one condition function per JSON ID; `achievements.createRuleCatalog()` validates and evaluates this exact map in the example. Trusted native evaluation can receive the same SDK evaluator, or use the same pure conditions directly with the existing source-vendored host. `src/race-rules.ts` and `src/native/server/frontier-achievement-declaration.ts` retain the actual timing and verified completion gates. The first valid finish unlocks the global race achievement even with no medal (progress 0/3); bronze, silver and gold are ranks 1–3, only a strictly improved rank updates the native record, and each event medal achievement requires its exact medal. The nine relics are collectible items, not achievements.

The portable example activity's ID remains `frontier-race-example`; its read-only projection is not a real grant. The existing native global storage key `frontier_race` and event collectible keys `frontier_completed`, `frontier_bronze`, `frontier_silver`, `frontier_gold` are mapped only in trusted native server source. The host must authorize the actual race transition and compare-and-set the legacy row before granting or notifying. No storage migration or duplicate grants follow from metadata publication.

## Native operation integration

The activity defines its exact `sbr` operation namespace and types in
`src/native/browser/frontier-operations.ts`, using the actual published
`ActivityOperationsClient` type from `@sharpichka/sdk/activity-operations`.
A trusted host binds the exact authenticated handlers through the SDK; this is
an in-process API, not an imported worker permission. The native session keeps
the reveal proof private and exposes only the immutable part/slot projection
to presentation. No raw proof, session, arbitrary API, or main document access
is supplied to the isolated Worker.

See [native compatibility ports](docs/NATIVE-FRONTIER.md) and
[isolated runtime design](docs/wiki/Runtime-design.md).
