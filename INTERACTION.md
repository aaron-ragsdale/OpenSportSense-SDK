# REACH! interaction profile

This pilot separates tracker selection from contact scoring. Call evaluate on three post-warmup windows with both hands held steady. The profile uses 960 × 540 game pixels. For a different canvas, normalize coordinates before computing displacement. Each window supplies the 95th percentile of observed same-hand steps and median inference duration. Missing measurements fail qualification.

The default limits are 14 tracking updates/s, 90% two-hand coverage, 95 ms frame age, 18 px steady-hand step and four long render gaps per second. Frame age starts at browser delivery. A real movement during calibration can fail the steady-hand test. These thresholds are experimental. They do not measure absolute accuracy or physical latency.

REACH! Auto test starts with Pose Lite at 360p. When needed it tries one alternative, typically Lite at 240p for slow devices or Full at 360p for unstable positions with acceptable timing. preferCandidate compares measured inference time among passing configurations. If neither passes, the app keeps its baseline for manual use without saving a successful calibration. No heavier tracker loads during a round.

During play, tolerance reads up to three one-second samples. The slower of the cadence and frame-age tiers sets a 1 to 1.7 multiplier on a 22 px green radius. Adaptive red contact requires an observed endpoint within the target radius plus 8 px. Predicted points and adaptive frames older than 160 ms are ineligible. Apply entry, continuous identity, time-gap and travel guards before scoring. Fixed assessment preserves the existing 22 px green and 18 px red padding.

Compare adaptive and fixed rounds separately. Log eligible contact radii, observed age and assisted-only hits. Assisted-only labels describe the current segment under fixed geometry, not how a full alternative round would have played. To measure missed targets and false positives, compare against observed intended contacts. Do not infer success from tracking coverage alone.

## PhysicsLab placement

Use `opensportsense-sdk/placement` for a fixed three-tip center and one placementPoint instance per hand. Coordinates are 1000 × 650 scene pixels. At rest, suppress excursions up to 5 px while allowing a sustained 3–5 px correction after 100 ms. A movement of 12 px or more passes through immediately. PhysicsLab still caps virtual hand speed and uses the normal physics joint.

An incomplete observation cannot start a grab, push a body or trigger release by dwell. Keep an existing joint stationary for up to 120 ms from the last complete sample. Release without throwing on longer loss. Intentional throws remain manual. These pilot values need real device testing for both precision and response time.
