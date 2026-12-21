# Vision and game controls

Run `python3 -m http.server 8000` from the SDK root, then open [CV Playground](http://localhost:8000/playground/). Use localhost or HTTPS. Camera access requires permission. Video and pose processing stay on-device. MediaPipe Tasks Vision 0.10.21, TensorFlow.js 4.22.0, pose-detection 2.1.3 and model assets load as needed from jsDelivr, Google and TF Hub / Kaggle. Storage imports do not load them.

## Compare one clip across models

Open [Compare models](../playground/compare.html). Record a single player or choose a local video. Keep both wrists visible and still for three seconds. For the next five seconds, reach quickly, cross your arms and return to center. For unrelated footage select the appropriate still phase or None.

The browser samples the first eight seconds at up to 10 FPS. It fits each frame into a 640 × 360 image without stretching, then reuses the same in-memory JPEG samples for each run. The comparison uses anatomical wrist points in unmirrored image coordinates with no extra game filter. The separate live preview is mirrored by default. Internal model tracking can still affect results. This is a repeatability test, not a measurement of live input-to-display delay.

- Compare detected frames alongside RMS jitter. Jitter skips missing pairs and requires at least three consecutive-pair measurements. Long gaps can reduce apparent jitter.
- Losses count transitions from detected to missing. Recovery is the longest completed loss measured in clip time. The first model call is excluded from median and P95 inference times. Timings exclude video decoding, startup and rendering.
- Move the timeline and label one or both wrists directly on the image. Mean error uses matched manual labels only. A detection closer to the other wrist indicates a possible side mix-up. Crossed or occluded wrists need manual verification.
- Export JSON includes local frame times, coordinates, manual labels and results. It contains no video frames. Clear the clip or leave the page to release the sampled frames. Treat exported coordinates as potentially sensitive.
- Pose and MoveNet scores use a 0.55 visibility cutoff. Hands uses its own detector thresholds. Confidence scales differ. Compare results on the intended hardware.

The SDK exports `benchmark(frames,{model,processor,signal,progress})` and `scoreTrace(trace,stillMs,labels)` from `opensportsense-sdk/vision/benchmark`. Frames are ordered objects with `at` in milliseconds and `blob` containing one encoded image. Use the same 640 × 360 samples for each run. Model IDs are `lite`, `full`, `heavy`, `hands`, `lightning` and `thunder`. MoveNet SinglePose requires one player. Its live adapter exposes shoulders and wrists, and the Hands adapter exposes wrists. Both map to the standard SDK hand output. The game can use its own finger controls independently.

## Compare live tracking

1. Start with Lite, Auto resolution, worker preferred, fingers and Raw. Face the camera with both shoulders and at least one selected hand visible per player.
2. Enable the camera. The panel reports actual resolution, sampled camera FPS, accepted tracking FPS, render FPS, inference time, result age, skipped submissions, stale results and estimated image brightness (0–255). Result age measures submission to receipt, excluding camera and display lag.
3. Run a benchmark. Hold the indicated hand still for three seconds, then reach across the frame for five. The report compares RMS frame-to-frame movement in reference pixels (960 × 540) before and after filtering. A gap breaks the sequence. Missing hand samples count processed results without the chosen hand. Skipped camera frames are counted separately.
4. Stop the camera. Repeat with One Euro or EMA, keeping the framing, hand, resolution and model fixed. Compare reach, frame rates and missing hands alongside jitter. A stationary test cannot measure reaction latency. Export JSON before reloading. Reports contain settings and aggregate measurements, no images, camera IDs or landmark traces.

## Integration

Copy the complete `src/vision` directory, preserve filenames and pin the SDK commit. Serve the worker from the app origin. No bundler is required.

```js
import { createVision, mountSettings } from './src/vision/index.js';

const controls = mountSettings(document.querySelector('#controls'), {
  keys: ['device', 'model', 'processor', 'engine', 'resolution', 'light',
         'hand', 'point', 'filter', 'players', 'duration', 'countdown', 'radius']
});
let latest;
const session = createVision(document.querySelector('video'), controls.read(),
  frame => { latest = frame; }, error => console.error(error));
await session.start();
await controls.cameras();
function activeHands() {
  return latest?.ready && performance.now() - latest.at <= 250 ? latest.hands : [];
}
// Call session.stop() on exit. Create a fresh session after changing settings.
```

- Use one session per video. Camera callbacks run independently of the game's animation loop. At most one inference runs at a time. New frames are skipped while busy. The worker can retry on CPU or fall back to the main thread. Results older than 250 ms are discarded. Clear any cached contacts when stopping, pausing or resetting.
- The first ready frame requires at least 800 ms and four steady samples. This is a startup gate. During play use current hands, including an empty list when tracking is lost. For each new result, use its timestamp once for motion metrics. Keep animation interpolation separate from contact tests.
- Coordinates are normalized and mirrored by default. Render video with the same transform. Split-screen ownership follows screen half. The default centroid averages visible pinky, index and thumb landmarks with wrist fallback. Palm and wrist modes require a visible wrist. The adaptive filter uses a 640-wide reference space. Supply the display aspect ratio for speed limiting.
- Controls include optional gameplay choices. The host owns the countdown, timers, scoring, pause and persistence. Read the values before starting. Body scaling and per-player reach calibration are future extensions.
