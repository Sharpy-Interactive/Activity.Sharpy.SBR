# Frontier race · Sharpy Activity example

[Русский](README.ru.md) · [Developer guide](docs/wiki/English.md)

A standalone, original checkpoint-race example inspired by the established Sharpy race activity. It demonstrates the public Activities and Achievements SDKs using an immutable npm version. It is not the production activity, does not reproduce its story or artwork, and has no access to its host, locations, user sessions, ranking database or secrets.

## Run

Node.js 22+:

```sh
npm ci
npm test
npm run demo
npm run preview
```

Open http://127.0.0.1:4174 for the local interactive preview. Accept the contract, collect nine numbered demonstration checkpoints within 15 minutes, and watch the local race history. Clues become easier every 20 seconds. The mock host keeps state in memory only. The sample displays two achievement counters (first finish and three finishes) through a read-only SDK catalog. There are no external requests or permissions; the preview server binds only to localhost and serves a fixed file allowlist.

## Immutable static package

`npm run artifact` compiles the activity and generates `sharpy.activity.package.json`: the exact paths, media types, byte sizes and SHA-256 hashes of the checked-in browser assets. The generated `sdk/` modules are copied byte-for-byte from the pinned MIT SDK npm package; do not edit them. This package can be staged for separate artifact review on a compatible host. It cannot yet be launched from Sharpy. No build scripts or npm packages need to run on the platform server.

## Integration boundaries

- `sharpy.activity.json`: strict localized manifest, validated with `sharpy.activities.openManifest()`. The example ID is deliberately different from the reserved built-in activity ID.
- `src/`: shared generic timing constants, progressive clue stages, countdown and elapsed formatting, visual physics, plus a local standalone race model.
- `demo/`: isolated preview/adapter, never a production implementation. `achievements.ts` defines two achievements using the fluent builder, then reads host-confirmed progress using `catalog.read()`.
- Manifest network policy explicitly declares empty image, media and HTTP allowlists. A new exact HTTPS URL or GET/POST request requires a separately reviewed host policy. Metadata does not grant network access.
- `dist/demo/activity.js`: compiled example entrypoint. Commit refreshed build artifacts together with source changes.
- This is a metadata-import example. The current administrator Git import is restricted to approved immutable organization commits and never executes imported source. The actual production activity remains a separate native host integration.

The MIT license covers only this example's code and original assets, not any other Sharpy project or third-party intellectual property. No third-party art, videos, music or lore are distributed here.
