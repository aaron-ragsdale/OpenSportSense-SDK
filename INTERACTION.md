# REACH! interaction profile

This pilot separates tracker selection from contact scoring. Call evaluate on three post-warmup windows with both hands held steady. The profile uses 960 × 540 game pixels. For a different canvas, normalize coordinates before computing displacement. Each window supplies the 95th percentile of observed same-hand steps and median inference duration. Missing measurements fail qualification.

The default limits are 14 tracking updates/s, 90% two-hand coverage, 95 ms frame age, 18 px steady-hand step and four long render gaps per second. Frame age starts at browser delivery. A real movement during calibration can fail the steady-hand test. These thresholds are experimental. They do not measure absolute accuracy or physical latency.

REACH! Auto test starts with Pose Lite at 360p. When needed it tries one alternative, typically Lite at 240p for slow devices or Full at 360p for unstable positions with acceptable timing. preferCandidate compares measured inference time among passing configurations. If neither passes, the app keeps its baseline for manual use without saving a successful calibration. No heavier tracker loads during a round.

During play, tolerance reads up to three one-second samples. The slower of the cadence and frame-age tiers sets a 1 to 1.7 multiplier on a 22 px green radius. Adaptive red contact requires an observed endpoint within the target radius plus 8 px. Predicted points and adaptive frames older than 160 ms are ineligible. Apply entry, continuous identity, time-gap and travel guards before scoring. Fixed assessment preserves the existing 22 px green and 18 px red padding.

Compare adaptive and fixed rounds separately. Log eligible contact radii, observed age and assisted-only hits. Assisted-only labels describe the current segment under fixed geometry, not how a full alternative round would have played. To measure missed targets and false positives, compare against observed intended contacts. Do not infer success from tracking coverage alone.

## PhysicsLab placement

Use `createPlacementFilter(mode)` from `opensportsense-sdk/placement` once per hand. Feed the fixed three-tip center in 1000 × 650 scene pixels, a monotonic millisecond timestamp and optional responsiveness to the returned function. Reinitialize on reacquisition. Keep these filters out of REACH! hit timing.

- `adaptive` (default) applies One Euro smoothing. The responsiveness input ranges from 0.1 to 0.85 and defaults to 0.35.
- `kalman` estimates position and velocity per axis. It may overshoot an abrupt stop. Only observed samples update velocity.
- `direct` retains the original placementPoint shake guard with a 5 px rest threshold, sustained fine corrections and immediate pass-through at 12 px.

Two agreeing fingertips can continue an existing drag for 180 ms from a complete reference. Incomplete observations cannot start a grab, push or throw. Missing data pauses dwell for up to 250 ms, then releases the joint without throwing. These are exploratory values.
