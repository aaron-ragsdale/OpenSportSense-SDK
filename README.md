# OpenSportSense SDK

Shared development toolkit for the OpenSportSense ecosystem. The first version (0.1.0) is a dependency-free JavaScript storage library, not a hub server or cloud service.

## Interaction profiles

[Precision placement](src/placement.mjs) provides a fixed fingertip center and small-motion control for PhysicsLab. Import from `opensportsense-sdk/placement`.

[Target contact and tracker selection](INTERACTION.md) documents the REACH! pilot for low-performance devices. Import from `opensportsense-sdk/interaction` or use the dependency-free [browser module](src/interaction.mjs).

## v0.3 · Compare models

[Open the comparison locally](http://localhost:8000/playground/compare.html) · [Benchmark guide](docs/vision.md)

Choose a local clip or record eight seconds in the browser. Compare MediaPipe Pose Lite, Full and Heavy, MediaPipe Hands, MoveNet Lightning and Thunder using the same sampled frames. Review detections and export per-frame results. The two MoveNet models support one player.

## Computer vision

[Vision guide](docs/vision.md) · [CV Playground source](playground/) · [Open locally](http://localhost:8000/playground/)

The optional vision module provides camera controls, worker-based pose inference, hand tracking, basic calibration, general game settings and live benchmarks. Run the local server below to try it. Storage remains dependency-free. Vision loads MediaPipe or TensorFlow.js and the selected model on demand.

## Goal

Build an application once and let its users decide where their data lives: on their own browser, on a local OpenSportSense Hub, or with future opt-in cloud synchronization. Public browser tools do not require an account, a server, or a paid storage subscription.

## What works in v0.1

- Local IndexedDB storage for versioned sessions, anonymous/local profiles, projects and application settings.
- Filter session history by app and profile; store app-specific JSON summaries and events.
- Portable JSON workspace backup and merge-based restore, with duplicate detection and conflict reporting. A conflicting local record is kept; nothing is silently overwritten.
- Explicit deletion of records and optional browser persistence request.
- Storage adapter interface and ephemeral memory adapter for tests.
- Standalone test page and demonstration (no build or dependencies).

## Try it

Clone or download this repository, then from its root:

```sh
python3 -m http.server 8000
```

Open http://localhost:8000/ for the demo, or http://localhost:8000/tests/browser.html for the IndexedDB smoke test. If GitHub Pages is enabled for the repository, these pages can also be served from Pages. Do not open the HTML as file://: module loading and storage behavior may vary.

Run unit tests with Node.js 22 or newer:

```sh
npm test
```

## Integrate in an app

Copy the entire `src/` directory into your app's repository (for example, `vendor/oss/`), preserving the relative imports. Pin the source commit and update deliberately; no CDN is required.

```js
import { createWorkspace } from './vendor/oss/index.js';

const oss = createWorkspace();

const profile = await oss.saveProfile({ data: { label: 'Athlete 01' } });

await oss.saveSession({
  appId: 'reaction-time-cv',
  profileId: profile.id,
  data: {
    metrics: { meanReactionMs: 420, hits: 18, misses: 2 },
    durationSeconds: 30,
    events: [{ elapsedMs: 1000, reactionMs: 420 }]
  }
});

const sessions = await oss.getSessions({ appId: 'reaction-time-cv', profileId: profile.id });
const backup = await oss.exportBackup(); // JSON text
// In another browser or on another device, read the selected backup file:
const result = await oss.importBackup(backup);
console.log(result); // { imported, duplicates, conflicts }
```

Call saveSession once, after the app finalizes a session. Handle write errors before telling users a result was saved. Use stable globally unique IDs if the app retries a save; a duplicate session ID is rejected, not overwritten. Store actual game configuration, analysis version and units alongside metrics to make later comparisons meaningful.

## Important boundaries

- IndexedDB is scoped to the browser origin and profile. Apps hosted under different paths on the same origin can share the default database; different domains, subdomains, browser profiles and devices cannot. For example, GitHub Pages apps at aaron-ragsdale.github.io share that origin, but opensportsense.com is a separate origin. Import a backup to move data between origins.
- Do not assume browser storage is permanent. Request persistence where supported and keep backups outside the browser. Clearing site data removes local records.
- Local profiles are labels, not authentication or access control. All scripts on the same origin can access this data. Avoid names, sensitive student records or third-party scripts on a shared data origin until an appropriate privacy/access model is designed.
- Backups are unencrypted JSON containing saved data. Store and share them responsibly. No network requests are made by the SDK.
- v0.1 is for JSON data: maximum 2 MiB per record and 25 MiB per portable backup. Raw video/audio, large binary datasets and complete arbitrary existing app state are not supported yet. Large workspaces must use existing app-specific exports until streaming/media backup support is built.
- Import merges only; conflicts are listed, not resolved automatically. Profile references are optional and not enforced. Deleting a profile does not delete its sessions; applications should provide clear deletion flows.
- The SDK does not automatically migrate existing app storage. Each app needs an explicit migration and integration test.
- The storage module includes no hub backend, cloud backend, authentication, Bluetooth drivers or automatic cross-device synchronization.

## Roadmap

1. Integrate ReactionTimeCV: save completed rounds, show history, backup/restore and test across devices.
2. Define app manifests, metric conventions and migrate existing storage without deleting legacy records.
3. Integrate GameBallStudio, MotionCaptureHub, Reaction Pods, Speed Gates, PassRing and other tools.
4. Add common device discovery, direct Bluetooth/Wi-Fi and hub transport adapters.
5. Add an authenticated local hub storage API backed by SQLite, portable import/export and device assignment.
6. Add optional cloud storage only with explicit opt-in, access controls, deletion and clear usage costs.

See [data contract](docs/data-contract.md) for the record, backup and storage adapter API. The repository is public; a redistribution license has not been selected yet.

## Optional DataVis charts

DataVis is disabled by default. Existing apps need no changes. Import only in an application that offers charts. The local SVG renderer loads on explicit enablement. The SDK never loads the custom code editor, external packages or sample datasets.

```js
import { createDataVis } from 'opensportsense-sdk/datavis';
const vis = await createDataVis({ enabled: settings.dataVis === true });
if (vis) {
  const chart = vis.mount(document.querySelector('#chart'), rows, {
    kind: 'basketHeat', x: 'shot_x', y: 'shot_y', units: 'normalized', bins: 14
  });
  // chart.update(nextRows) or chart.destroy()
}
```

Use a dedicated empty container. vis.catalog lists the available presets. vis.renderSVG(rows, options) also returns a standalone SVG string. The renderer is vendored from [DataVis](https://github.com/aaron-ragsdale/DataVis/blob/main/charts.mjs) so apps have no runtime dependency on a hosted studio. See its README for field conventions, units and limitations.

For a number tile set `{kind:'number',value:'score',metric:'mean'}`. Use `cards` or `profile` for broader summaries. For a multivariate chart try `{kind:'multiLine',category:'week',fields:['score','defense','passing'],reduce:'mean'}`. The optional module also exposes stats(values), numericColumns(rows) and metrics.

### ReactionTimeCV results

After a round, pass the in-memory event array directly to the optional renderer. Each row has target_x and target_y in 960 × 540 game coordinates, outcome, and reaction_ms. The event and hand fields add detail to individual markers. No CSV conversion or network transfer is needed.

```js
const vis = await createDataVis({ enabled: true });
const { all, cells } = vis.reachSummary(events, 3);
if (all.attempts) {
  const options = { kind: 'reach', reachMetric: 'targets', grid: 3 };
  const chart = vis.mount(container, events, options);
  // When the player changes views
  chart.update(events, { ...options, reachMetric: 'relative' });
  // When leaving the results screen
  chart.destroy();
}
```

Use vis.reachMeasures for the available views. Only hit_green and miss_green events enter these maps. Timing uses positive hit times. A red penalty or incorrect choice is separate from a missed green target. The relative view compares each zone with the median of the supplied timed hits.

### Build a results dashboard

Pass one round of event objects to the optional DataVis module. It reads `game_mode` and available columns, calculates summary metrics and suggests views. For other tables it suggests charts from numeric, categorical and coordinate fields.

```js
import { createDataVis } from 'opensportsense-sdk/datavis';

const vis = await createDataVis({ enabled: true });
const board = vis.createDashboard({ data: events });
if (board.views.length) {
  const chart = board.mount(container);
  picker.replaceChildren(...board.views.map(v => new Option(v.title, v.id)));
  picker.onchange = () => chart.select(picker.value);
  // Call chart.exportSVG() for the current SVG and chart.destroy() on teardown.
}
```

Use `board.metrics` for number cards and `board.summary` for the scoring explanation. Only the selected chart renders. For a fixed view use `board.renderSVG(id, { title: 'Round 1' })`.

- To supply a mode when rows lack it, pass `sport: 'reaction', mode: 'memory'` or `preset: 'reaction-memory'`. See `vis.dashboardPresets` for all seven presets. Split mixed modes before building a dashboard.
- To add a chart, include `charts` as below. Omit `preset: 'custom'` to keep the suggested charts alongside it. Set `autoSuggest: false` to skip automatic suggestions.
- Set `allowCustomization: false` to ignore render overrides or `allowExport: false` to disable the mounted export helper. These options control the UI and do not restrict access to underlying data.

```js
const speed = vis.createDashboard({
  data: trials,
  preset: 'custom',
  charts: [{
    id: 'speed', title: 'Mean speed by player', kind: 'bar',
    category: 'player', value: 'speed', agg: 'mean',
    filter: row => row.speed > 0
  }]
});
```

Memory and Switch count correct selections divided by all correct and wrong selections, including retries. Their maps show wrong choices without changing source rows. Classic excludes red penalties from green hit rate. Shuffle logs completed reaches only, so its dashboard omits miss and hit-rate estimates. Reaction maps expect target coordinates in the 960 × 540 game space. Timing uses positive reaction_ms on correct hits.
