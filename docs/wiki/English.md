# Frontier race: developer guide

[Русский](Russian.md) · [Home](Home.md)

## Run the example today

Install Git and Node.js 22 or later. No Sharpy account, credentials, Docker, or backend are necessary.

```sh
git clone https://github.com/Sharpy-Interactive/Activity.Sharpy.SBR.git
cd Activity.Sharpy.SBR
npm ci
npm test
npm run demo
npm run preview
```

Open `http://127.0.0.1:4174`. Accept the race contract, collect the nine numbered checkpoints in any order before the 15-minute clock ends. Duplicate checkpoints do not count. The clue stage advances every 20 seconds without a discovery, and the next discovery resets it. Completed times appear in a local leaderboard alongside two SDK achievement counters (first finish and three finishes); reloading the page loses local state. Press Ctrl+C in the terminal to stop the server. `npm run demo` runs a deterministic CLI scenario; `npm test` builds TypeScript and runs Node tests.

This is not the native SBR. Sharpy's native SBR uses its own authenticated routes, state and server-validated race progress. The public example has original generic content; no native maps, locations, art, music, lore, ranking records, or production reward authority. It is not a way of unlocking achievements in real Sharpy.

## Source tree and contract

| Path | Purpose |
| --- | --- |
| `sharpy.activity.json` | Localized, strict v1 manifest. |
| `src/race.ts` | Local race state and unique checkpoint handling. |
| `src/race-rules.ts`, `src/race-time.ts` | Generic timing/stage helpers and formats. |
| `src/discovery-physics.ts` | Generic visual motion physics. |
| `demo/activity.ts`, `demo/achievements.ts` | In-memory race host, manifest open adapter and read-only achievement counter catalog. |
| `demo/index.html`, `demo/style.css`, `demo/preview.mjs` | Local interactive UI, no backend credentials. |
| `demo/server.mjs` | Localhost static preview with a bounded file allowlist and restrictive CSP. |
| `dist/demo/activity.js` | Compiled manifest entrypoint, committed with corresponding build. |
| `tests/` | Node regression tests. |
| `SOURCE.json` | Source snapshot inventory for the generic shared helpers. |

Check out an exact Git commit when reproducing a build. Run `npm ci` to install the versions in the lockfile. `npm run build` compiles the source. Never execute arbitrary repository scripts on the platform server.

## Manifest and SDK

The manifest ID for this example is `frontier-race-example`; `sbr` and `all` are reserved. `schemaVersion: 1` is the wire format, `sdkVersion: "1"` is the host contract, and the npm package version and Git commit are different values. A `0.0.0` placeholder is not proof of installation or availability.

Manifest fields: `schemaVersion`, `id`, `name`, `description`, `sdkVersion`, `entrypoint`, `views`, optional `immersiveViews`, `requiresAccount`, and `availability`. Names and descriptions provide `en`, `ru`, `uk`, `be`. `entrypoint` is a relative `.js` or `.mjs` path, never a URL, traversal path, or symlink. Views use unique lowercase slugs, include `overview`, and immersive views are a subset. Availability is `{kind:"permanent"}` or a seasonal interval with UTC `startsAt` and `endsAt`, start strictly before end. A manifest is a declaration, not a permission grant.

```ts
import { sharpy } from '@sharpichka/sdk/activities';
import { readFile } from 'node:fs/promises';

const raw = JSON.parse(await readFile('sharpy.activity.json', 'utf8'));
const activity = sharpy.activities.openManifest(raw);
console.log(activity.getId(), activity.getName('en'));
console.log(activity.getViews(), activity.getAvailability());
console.log(activity.isAvailable(false));
```

`sharpy.activities.newActivity(id)` returns a fluent builder (`setName`, `setDescription`, `setEntrypoint`, `setViews`, `setImmersiveViews`, `setRequiresAccount`, `setPermanent` or `setSeasonal`, `build`). `openManifest()` validates existing JSON without launching its entrypoint. `tryOpenManifest()` returns null on invalid metadata. `toJSON()` returns a copy.

### Achievements and network declarations (SDK 0.4.0)

This example pins the publicly available `@sharpichka/sdk@0.4.0`. Its local preview demonstrates these APIs without connecting to the production runtime. Consult the lockfile for the exact installed version.

```ts
import { sharpy } from '@sharpichka/sdk/achievements';

const finished = sharpy.achievements.newAchievement('first-race')
  .title({ en: 'First finish', ru: 'Первый финиш' })
  .description({ en: 'Complete one race', ru: 'Завершите забег' })
  .counter(1).build();
const catalog = sharpy.achievements.catalog([finished] as const);
const reader = catalog.read({
  async getState() {
    // Demo only; a trusted authenticated host supplies production state.
    return { progress: 0, unlocked: false, unlockedAt: null };
  },
});
console.log(await reader.getAchievement('first-race'));
console.log(await reader.getProgress('first-race'));
console.log(await reader.isUnlocked('first-race'));
```

The read adapter is not an issuer. `connectHost()` is for trusted adapters; mutations need the host's independent authorization, operation IDs and idempotent persistence. Reaching a local threshold does not automatically award any platform achievement.

Activity SDK 0.4 declares optional `network` matching Panels: `images`, `media`, and `http` entries with exact `url` and allowed `methods` (`GET`, `POST`). The default is no network. Use `builder.setNetwork({images: [], media: [], http: []})`; `activity.getNetwork()` returns a defensive copy. Example manifest fragment:

```json
{"network":{"images":[],"media":[],"http":[]}}
```

A compatible host must separately validate and review exact HTTPS URLs and method categories. The declaration itself never authorizes fetch, scripts, media, or access to user data. The imported activity runtime remains disabled.

## Import metadata into Sharpy

1. Prepare and commit the root `sharpy.activity.json` and compiled entrypoint as ordinary Git files. Obtain the full 40-character lowercase commit SHA (`git rev-parse HEAD`). Do not supply a branch/tag or release URL.
2. A Sharpy operator must add `Sharpy-Interactive/Activity.Sharpy.SBR` to the server-side `SHARPY_ACTIVITY_GITHUB_REPOSITORIES` allowed-repository configuration. Repository names outside this organization are not currently admitted. Public repositories need no private credential; private import, when configured, uses a restricted server-side `SHARPY_ACTIVITY_GITHUB_TOKEN`, never a browser token.
3. Open Admin → Activities → Import repository. Unlock authorized super access, select the configured repository and paste the full SHA. Click **Import metadata**.
4. Check the draft's immutable repository/commit, manifest SHA-256, Git blob of the entrypoint, localization, account requirement and views. Enter a review reason and choose **Approve metadata** or **Reject**.
5. A successfully reviewed version still says **Runtime blocked**. No repository code is installed, built, loaded, or executed. The native bundled SBR remains available through its pre-existing launcher when its normal conditions allow.

If the repository does not appear, ask the operator to check the allowlist. If the SHA is rejected, confirm the commit exists in that repository and the manifest and entrypoint are ordinary files at that exact revision. If GitHub is unavailable or rate-limited, retry later; the importer fails closed. A reviewed metadata item is not an entitlement to publish or run unreviewed content.

## Next: isolated executable activities (design, not available yet)

The safe next milestone is importing a reviewed immutable **static browser artifact** from the exact commit, not a server-side clone or `npm install`. Until the full admission and isolation pipeline is implemented, runtime remains unavailable. See the [runtime design](Runtime-design.md).

## Testing and license

Use `npm test`, `npm run demo`, and the localhost preview. Try duplicate checkpoints, expiration, completed history and restart. Review `git diff` and package lock changes. The example has no production credential, account, persistent rank, or external file/API access. MIT applies to the example's own code, not to other Sharpy projects or third-party assets. [SDK repository](https://github.com/Sharpy-Interactive/App.Sharpy.SDK) · [Community activity template](https://github.com/Sharpy-Interactive/Template.Sharpy.Activity).
