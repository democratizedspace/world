# MVP acceptance and automated evidence

This is a living coverage inventory, not a release receipt. Its initial audit is tied to
World [main after PR #15](https://github.com/democratizedspace/world/tree/a6726f5e4ebdfd5bc29369bccb4538c77db52fd4),
v0.5.0. See the [MVP design](../design/floating-homestead-mvp.md). A row qualifies only
when the corresponding actual implementation and tests pass at the candidate's exact revision.
The asset and inspection tests were established before playable state, quests or locomotion.
The v0.6.0 candidate adds locomotion and ocean geometry evidence below; hosted qualification
remains a separate gate, with no claim of physical device, player save or live deployment proof.

## Acceptance matrix

| Capability | Existing merged automated evidence at audit revision | Remaining acceptance (not yet qualified at audit revision) |
| --- | --- | --- |
| Asset pipeline / version | `tests/assets/starter-asset.test.mjs`: "independent cold starter export reproduces exact approved bytes"; `tests/assets/item-family-export.test.mjs`: scalar fixture, unused UV, packed texture negative cases; `tests/assets/smart-plug-asset.test.mjs`: variants preserve mesh/material identity and invalid material rejected; `tests/blender-download.test.mjs`: checksum before extraction; `tests/release-version.test.mjs`: exact version and changelog/PNG proof, history immutability; `npm run test:lfs`, cold item and module exports in Asset CI. | Continue source hash, LFS hydration, repeated deterministic export, real GLB/material/scale/pivot checks for every new family; exercise animations when introduced. Exact candidate version, image evidence and provenance stay mandatory. |
| Connected layout, camera and ocean | `tests/homestead-layout.test.mjs`: "actual six-location technical layout, named ports, metre scale and independent runtime geometry", rejects bad connections/overlap; `tests/browser/homestead.spec.mjs`: "real modular layout and dock horizon render; waves pause and restart"; mobile compact layout/reduced motion. `tests/starter-camera.test.mjs`: isometric orientation, continuous projection, pan/zoom; `tests/browser/starter.spec.mjs`: actual authored starter, camera return, pinch, reduced motion, real pixel proof. | v0.6.0 candidate: `tests/explore-motion.test.mjs` measures spawn, exact physical bounds, raised sill, furniture, six-room connected collider graph, bounded delta, diagonal normalization and easing; `tests/browser/explore.spec.mjs` walks the real six modules, verifies deliberate F-only garage reveal, all five familiar interiors before reveal (no dock, ocean or external foundation), animated open/close, collider traversal in both directions, gaze/range gating and pose-preserving return. `tests/visual-ocean.test.mjs` measures bounded, time-dependent actual vertex displacement, continuous world-space motion across the former boundary, single indexed grid with no interior unshared edges, and exact desktop/mobile triangle budgets, real transformed-module underside clearance for every overlapping water triangle independent of phase, and a deterministic 3.77s legacy-overlap positive control plus sampled actual desktop/compact depth audits; 0.8.1 verifies directional nonperiodicity at 36 headings and six long lags, broad spatial coherence with smaller ripples, continuous shading normals, visible open-leaf nose and depth/collision at closed, intermediate and open poses; homestead browser comparison checks enabled versus static pixels; actual desktop and compact Play journeys confirm zero water before deliberate garage reveal and exact profile after reveal. A future cinematic, dynamic item physics and marine suspension are not MVP exploration gates. |
| Input / interaction accessibility | Existing starter inspection tests include pointer/keyboard, real browser multitouch pinch and screen-relative panning. No player interaction or gamepad tests in audited main. | v0.6.0 candidate: `tests/browser/explore.spec.mjs` covers keyboard focus/blur, stale repeat suppression, reduced motion, view toggle and immediate redraw after an interrupted tab-visibility transition; `tests/browser/explore-inputs.spec.mjs` covers click-to-lock/Escape/drag, late grants after Escape/blur, preconnected virtual standard gamepad discovery, simultaneous sticks, neutral after focus, disconnect and God View, real Chromium two-touch move/look and independent cancel/exit/re-entry. `tests/explore-motion.test.mjs` covers analog deadzone and normalized inputs. v0.7.0 candidate adds `tests/browser/navigation.spec.mjs`: desktop/mobile route disclosure with active state/focus, Play settings from gear/Escape/standard Start edge, held input neutralization, page-level recognized keyboard input without canvas focus, untouched modified shortcut events, free-cursor drag default and explicit native mouse lock, free-cursor cancellation without an overlay, touch toggle and real optional stats.js sample/persistence/unmount; `tests/favicon.test.mjs` checks exact icon MIME/dimensions/routes, and `tests/performance-overlay.test.mjs` verifies pinned 0.17.0 integrity and bundled MIT notice. v0.7.1 adds `tests/browser/settings-backdrop.spec.mjs`: desktop and touch outside dismissal, inside click/drag rejection, no background control activation or capture, preserved pose, Escape and native-size transparent icon pixel parity. Local combined door candidate adds `tests/door-motion.test.mjs` for swept obstruction, opening/reopening and gaze/range, `tests/browser/door-inputs.spec.mjs` for gamepad A, touch, repeat/reduced motion and settings pause, and real geometry depth proof at closed, halfway and open poses. Browser and virtual-controller tests remain separate from Node coverage. Still verify physical controllers/devices separately and accessible quest/terminal interaction when implemented; emulation does not prove hardware behavior. |
| Canonical asset identity and visual closure | `tests/item-catalog.test.mjs`: every item-family manifest and variant represented once in inspection registry; `npm run qualify:item-families` validates seven families/nine variants, canonical definitions/usage against pinned DSPACE, actual GLB bytes and dimensions; `tests/browser/items.spec.mjs`: all variants render, canonical mapping, smart plug mounted/loose. `tests/portable-solar-frame.test.mjs`: canonical item and geometry. | Derive required tangible/abstract/implied-machine classification and coverage from three quest graphs, check canonical IDs/counts, missing/unmapped/unknown assets and truthful placeholder, actual installed/loose states and support volumes; don't equate all catalog content with the three-quest MVP. |
| Tutorial, Solar and Charge Controller quest progression | No merged gameplay/quest/host adapter tests. Existing art/ID validators are not quest proof. | Data-driven synthetic host based on exact pinned canonical quest graph, then real host at integration. Test `welcome/howtodoquests` ordinary and expert branches, smart plug grant/process `outlet-dWatt-1e3`, prerequisite/finish/reward counts; `energy/solar` locked until tutorial, four tangible grants, `setup-solar-enclosure-200Wh` and `solar-200Wh`; `energy/charge-controller-setup` locked until solar, canonical grants and `wire-portable-solar-kit`, `configure-charge-controller-profile`, `harvest-200Wh-portable`, rollback/recovery alternatives and finish. Verify available/active/locked/completed quest list, switching quests/reload, invalid actions and duplicate completion. These are simulated game actions, not physical instructions. |
| Inventory, authoritative intents and placement | Starter tests verify real desk support and empty conservative volume, furniture proxies, physical door/deck bounds; item manifests have stable canonical IDs. No gameplay transactions, physics settling or per-instance persistence in audited main. | From authoritative synthetic state, create one stable instance per accepted tangible output, reject duplicate/retried/late/rejected action without new resource; abstract quantities do not become fictitious physical objects. Two identical items remain distinct, occupied space selects legal alternative or explicit pending/overflow, no first-frame clipping/fall-through, static installed fixtures immovable. Text/World actions converge at integration. |
| Process timing and durable state | No merged state/persistence behavior. Ocean motion is visual and is not a process clock. | Host clock, finite process progress and completion/collection, no duplication from scene, camera, animation, visibility or reload. Switch quests, resume place/heading and host state; malformed/incompatible state safely rejected, valid schema restored; stale/gap updates resnapshot. Simulate time in tests, keep World free of a parallel gameplay ledger. |
| Failure/resilience, accessibility and performance | `tests/browser/fixture.spec.mjs` rejects malformed/missing version and wrong geometry/material/pivot; `tests/proof-server.test.mjs` checks owned server startup and malformed URL; browser tests cover some responsive/reduced-motion behavior. | Missing/corrupt assets, WebGL failure/restore, slow/late loads, mount/dispose resource and listener lifecycle; text alternative, keyboard/touch access and measured desktop/mobile loading/rendering budgets. Tests must prove behavior, not merely DOM presence. Record performance baseline before enforcing budgets. |
| DSPACE integration (separate gate) | [Upstream read-only package contract](../design/embeddable-world-integration.md) and synthetic packed-consumer tests in the upstream package candidate. Actual DSPACE package selection, host mount and gameplay integration remain separate. | Packed package installation excludes Blender source and includes runtime manifest/resources; base path, full `/play` and compact read-only quest viewport, shared authoritative host snapshot and action outcomes, two concurrent independent mounts, stale/session updates, reload/rollback, original text routes and accessible fallback. Recheck canonical definitions against the integrated DSPACE revision. |

Source for the three canonical quest contracts (not a supplied synthetic rule implementation):
[DSPACE pinned catalog](https://github.com/democratizedspace/dspace/tree/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json).
Do not certify user-created saves, physical hardware or live deployments with synthetic tests.
Avatar creation, rendered humanoid, third person, cinematic reveal, recursive in-universe
DSPACE and full game catalog parity are separate post-MVP work.

## Camera cutaway presentation

The cutaway feature reuses the existing authored-geometry-derived player wall/ceiling infill in
technical overview and God View. A shared camera-ray classifier culls only enclosing panels
that obstruct sampled interior points, retaining non-obstructing far walls; first person is
always enclosed, and a separate Full shell preference restores all enclosing surfaces in inspection
without moving the player or bypassing the exterior reveal. Maintenance cabinet supports and
original furnishings are not shell-classified. Node tests verify direction, top-down,
cross-room occlusion, grazing stability, explicit infill candidates and preference lifecycle;
actual browser tests exercise opposite orbit views, top-down, full/cutaway, keyboard/touch,
pose and spoiler boundaries and the unchanged depth tolerance. This is render-only: no collision,
source geometry, door state, placement or player ownership changes.
The canonical shell material is opaque DoubleSide (one pass); only transition
clones are transparent. Technical inspection clones its starter presentation and
removes exactly zero-area triangle indices only, preserving every nonzero
triangle and authoritative source/collision geometry. The actual source currently
contains 128 zero-area soil triangles; the absolute desktop/mobile draw budgets
remain unchanged in both technical Full and Cutaway views.

## Depth-conflict regression gate

`tests/depth-audit.test.mjs` audits all six authored room GLBs, the actual generated first-person
infill/gate, sealed and revealed visibility, static and sampled animated ocean, and all nine item
variants including the installed smart plug/outlet pair. It checks transformed triangles and
positive projected overlap (not just shared edges), with spatial broad-phase and a conservative
0.25 mm floor, enlarged for two quantized depth bins at the tested camera range. Opposing outward
faces of genuinely closed opaque solids and overlaps strictly enclosed inside a third closed convex
opaque solid are reported separately; neither is a mesh-name exemption. Negative controls reject
open, translucent and exposed variants, duplicate and near planes, shallow tilted overlaps,
non-indexed and instanced transformed geometry. Failure identifies the pair, material, area,
depth gap and world location. The original bedroom doorway overlap is a dedicated positive fixture.

`tests/browser/depth-audit.spec.mjs` runs the same geometry audit against the composed visible scene
and actual WebGL camera/depth buffer, not a parallel mock scene. Camera movement and inspection
mode changes use real input and failure screenshots are retained. The browser-only hook is enabled
by an explicit test query parameter; the ordinary render loop does not run this exhaustive audit.
Adaptive clipping improves technical overview depth resolution without clipping close player views.
The audit is deterministic sampled evidence, not a proof of every possible grazing angle or future
shader, animated mesh, decal, or renderer. Extend the audit with explicit material/deformation
handling when introducing those features; do not waive unresolved overlaps with a name list.

## Node measurement and no-regression gate

Run ordinary contributor checks with `npm test`. To execute those same stages once with
coverage enabled (the Design workflow's entry point):

```sh
bash tests/node-coverage/run.sh
```

Node 24.24.0's built-in V8 runner produces LCOV data for authored JavaScript modules under
`web/`, `scripts/` and future `src/`, including unexecuted files. No vendored dependencies,
tests (including the standalone LFS test driver `scripts/test-lfs.mjs`) or generated assets are counted. The exact pinned Node version is required. This is
**Node unit/contract-test coverage**, not browser execution, Blender Python coverage, or
acceptance completeness. Separate actual browser and Blender suites remain mandatory; do
not combine unlike percentages. Node does not instrument child processes in this mode.
Its native report displays 100% branch/function for an unexecuted file whose V8 denominator
is zero; the checked per-file summary explicitly calls these N/A, not full coverage.

[Baseline](../../tests/node-coverage/baseline.json) was measured from two independent runs of
the exact audited 52-test Node suite. Per-file line, branch and function hit/total counters were
identical. The v0.6.0 candidate adds floors measured for its new direct unit-tested modules;
existing floors remain unchanged. Each directly measured module with nonzero counters has its exact measured ratios
gated, not an aspirational whole-repo threshold. The checker compares ratios without rounding
and rejects missing files, lost denominators, wrong pinned Node version and malformed evidence.
Unexecuted modules are displayed as report-only and remain gaps; new modules are automatically
included, but their floors must be established with their feature tests. No aggregate percentage
constitutes an MVP gate. The upstream package candidate adds direct measured floors for the World asset, lifetime, passive host projection and exported package lifecycle modules. Browser-only modules remain report-only for Node; the packed-consumer browser suite separately exercises real WebGL, focus and resource loss. No earlier baseline is reduced. For a changed measured module, add tests to preserve or improve its
baseline; if a deliberate removal or instrumentation change makes the old ratio inapplicable,
explain it in the PR, measure again and review any baseline change explicitly, never silently
lower it. Add measured floors as gameplay behavior lands. Negative controls for the gate
exercise each metric, missing records and a zero denominator.

## Upstream package qualification (read-only candidate)

- `tests/world-package.test.mjs` verifies the actual runtime-only local npm tarball
  and a fresh offline installation using exact dependency-lock tarball integrity,
  every installed file against its source byte, inert ESM import with ambient
  browser/timer access poisoned, exact catalog-to-asset mapping and SHA checks,
  actual GLTF decode and resource disposal, malformed/foreign asset rejection,
  locked/unmapped/unsupported projection, ordered snapshots, session rotation,
  subscription teardown, late completion cancellation and DOM-only wrapper fallback.
- `tests/browser/package-lifecycle.spec.mjs` serves the actual installed tarball
  from a nested synthetic host path. It exercises passive ortho views, immersive
  focus isolation, current host-projected doors and narrative visibility, actual
  WebGL context loss, independent renderers, selection/generation replacement,
  and stalled asset responses. Hosted Chromium execution is mandatory before
  calling the package qualified; a Node result is not evidence of rendered pixels.
- This is a renderer package boundary, not a DSPACE action dispatcher or gameplay
  integration. No real profiles, inventory persistence, placement receipts, registry
  publication or release deployment are covered by the synthetic package fixture.

## Evidence retention

Existing Design and Asset CI still run the applicable validations, real Blender pinned cold
build/LFS tests, asset qualifiers and Chromium suite once. Both workflows retain exact checked-out
commit and tree, tool versions, test/build logs, plus LCOV/summary for Design and asset hashes,
JUnit results, failed-test screenshots/traces for Asset. The public workflows use an immutable
official upload-artifact action pin and seven-day retention. Failed checks are not converted into
passes by log capture. Artifact identity includes the workflow SHA and run attempt; PR merge-test
checkout can differ from the head, so use the recorded checked-out tree and exact version-contract
base/head output. Existing hosted step conclusions remain authoritative, including if an early
failure precludes an artifact.

Only public repository/synthetic test evidence is retained. No credentials, actual player saves,
environment dumps, complete checkout, raw browser profile, private image source or production
traffic in artifacts. Do not add secret-bearing fixtures/traces to these workflows. Do not treat
failure screenshots as visual release evidence; the genuine changelog captures and separate
release qualification remain required. A new feature should add its focused acceptance tests
alongside the implementation and update this matrix, without expanding unrelated scope.

### Maintenance cabinet supports

The three wall-adjacent upper cabinets are unchanged original meshes at their
original positions. Four editable uprights seat into the finished floor and
existing north header, two horizontal rails seat into the uprights and cabinet
backs, and six triangular graphite gussets seat into the lower rail and cabinet
bases. This is a visual, geometry-verified mounting arrangement, not a certified
load rating or real-world structural design.

`tests/maintenance-support.test.mjs` checks the actual exported meshes' seated
joints using an interior witness within both triangle meshes (not merely nearby
origins or touching AABBs); removal of the authored supports must fail. It also
checks the twelve new solids contribute real collision proxies only within the
rear furniture envelope without closing the common-to-maintenance passage.
The twelve supports add exactly 248 triangles (four single-chamfer uprights,
two crisp box rails and six triangular prisms), while all 7,240 original
maintenance triangles remain. The original absolute desktop/mobile draw
budgets and independent ocean triangle counts remain unchanged.
The existing full depth audit still measures all six rooms and actual browser
views with no new exemptions or loosened tolerances.

### God View player locomotion and physical interaction

The Play God View candidate uses the same real player position and swept
collision controller as first person, with movement aligned to the fixed
isometric camera rather than the suspended first-person yaw. WASD / arrow keys,
standard left stick and the touch movement pad move the same body. A small
glowing sphere and halo track that body only when the God View transition has
settled; this is a nonphysical map marker, not a character asset, inventory
item, light source or extra collider. Full shell intentionally keeps the
marker legible over roofs without changing actual walls or colliders. God View
does not implement camera rotation, avatar progression or quests.

F, standard gamepad A/✕ and the touch action choose the nearest unobstructed
door within the same physical range. The real eye-height scene ray includes
presentation-hidden wall panels, and excludes concealed exterior geometry;
opening still uses the existing swept leaf and deliberate garage reveal. No
remote door control, no Q/E aliases and no automatic ocean unlock. First
person retains gaze targeting and previous yaw/pitch, including after moving,
modal pause, native capture release, or reduced-motion view changes.

Acceptance evidence: `tests/explore-motion.test.mjs` tests camera-relative
movement with unchanged first-person orientation and actual closed/open dock
collision; `tests/door-motion.test.mjs` tests nearby, distant, occluded and
deterministically tied portals; `tests/shell-presentation.test.mjs` proves hidden
panel physical occlusion and the bounded nonphysical sphere/halo.
`tests/browser/god-locomotion.spec.mjs` exercises the visible marker, real
bedroom → common → garage → dock path, intentional F reveal, full-shell marker,
modal neutralization and return to first person. Existing
`explore-inputs.spec.mjs` and `door-inputs.spec.mjs` extend virtual standard
controller and actual Chromium touch tests to both views and preserve
first-person regression cases. Physical controller acceptance remains
version/device-specific; simulation tests are not hardware acceptance.

### Phone viewport look and contextual prompt

Physical mobile feedback on the owner-private v0.9.0 build is recorded in
[the mobile Play incident](../../outages/2026-12-28-mobile-look-door-interaction.md).
The proposed follow-up keeps the movement joystick unchanged, uses the bare
viewport as a first-person touch look surface on compact/coarse displays,
and makes the contextual door prompt an explicit, accessible button.
`tests/browser/mobile-look.spec.mjs` exercises direct phone touch drag,
tap/drag rejection on a nearby real door, preserved pose, and capture when
a look gesture crosses the prompt. The existing simultaneous touch test
exercises independent joystick and viewport look contacts, cancellation,
God View movement and switching, and re-entry state. Desktop keyboard/mouse
and standard gamepad behaviors remain separate regression gates.
No physical iPhone acceptance is inferred from Chromium emulation; the
owner must retest the original problem on the corrected private preview.

### Hold-to-sprint and touch HUD gesture isolation

In first person and settled God View, holding either Shift key while moving
with the keyboard multiplies ordinary movement speed by 1.7. Release returns
to walking; releasing one Shift while the other remains held keeps sprint
active. First-person arrow look never counts as movement. With touch enabled,
independent Sprint hold and joystick contacts use the same speed; a third
contact can look without releasing movement or sprint. A tap is non-latching.
Pointer release, cancel, lost capture, focus loss, modal open/close, view
changes and reset clear the relevant sprint input. A held-frame capture-state
check also handles Chromium failing to deliver the capture-loss event; stale repeats cannot
re-arm keyboard sprint. Gamepad and mixed movement sources retain walking
speed. The same normalized, time-clamped swept controller, collider, physical
threshold, door operations and deliberate ocean reveal remain authoritative.

Touch long presses on the actual gameplay controls do not select text or open
a touch callout; descriptions and text remain selectable, and native desktop
keyboard and mouse interactions are unchanged.

`tests/explore-motion.test.mjs` qualifies exact sprint speed, source
isolation, normalized diagonals, time clamp, narrow obstacles, closed/open dock
traversal and preserved first-person orientation. `tests/browser/sprint.spec.mjs`
qualifies active keyboard input, independent Shift releases, arrow look, modal
recovery, God View, three-contact touch sprint/move/look, cancellation and
scoped HUD selection. Physical phone acceptance is not inferred.

### Directional wave packets and localized crest foam

World 0.12.0 preserves the adaptive ocean's original bounded water mesh and
fixed structure. Broad 4.2m, metre and 0.6m visual noise bands travel in
different directions with wavelength-related nominal phase speeds
(sqrt(g/k)) and half-speed travelling group modulation. The bounded smooth
packet displacement changes local crest speed in space and time, not one
global time multiplier. This is a visual wave-field approximation, not a
marine dynamics or safety simulation.

A crest/steepness-driven deterministic visual emitter creates only sparse
local foam clusters on the moving water. Particles drift with bounded finite
lifetimes and fade; their height uses the actual displaced indexed triangle
interpolation. Full-lifetime drift plus sprite extent stays outside the six
actual transformed hull/dock footprint envelopes. One transparent depth-tested
point draw has hard 168 desktop / 84 compact point caps and no added water
triangles. Deliberate reveal, reduced motion, pause and reset suppress foam
when water has no animated amplitude. No gameplay state or process timing changes.

`tests/visual-ocean.test.mjs` verifies spatially varying band speeds, bounded
phase/group propagation, unchanged long-lag and spatial coherence, GPU/CPU
field terms and all-phase transformed module clearance.
`tests/crest-foam.test.mjs` verifies actual crest/steepness criteria, deterministic
birth buckets and independent stepping/seek, exact triangle interpolation,
full-lifetime footprint exclusion and capped point geometry/disposal. The
existing strict actual geometry audit checks the modified water field without
relaxing its tolerance. Actual homestead/explore Chromium tests verify rendered
point counts, old water/triangle caps, disabled motion and pre-reveal concealment.
A live compact media-preference change must stop the visible foam and wave clock
and leave the actual water pixels exactly still, including when a render observes
the new preference before the media-change callback.
Browser emulation is not physical-device acceptance; no new MVP authority gate.

Matched actual Chromium 139 software-renderer captures against merged 0.11.0
retain the same geometry counts (170,890 desktop overview, 92,608 desktop
horizon, 61,988 compact horizon). The candidate submitted 100–142/168 points
in desktop overview, 114–118/168 at desktop horizon and 46–80/84 at compact
horizon in the recorded capture interval, with no console/page errors.
Descriptive 12-frame median intervals were 1367→1200ms, 600→833ms and
267→317ms on that software host respectively; these small, variable software
samples do not establish unchanged FPS, a hardware benchmark, or mobile device
acceptance. All original absolute geometric/render budget checks remain gates.
The 20-minute asset job allowance follows the 15-minute natural #30 cap
exhaustion ([run 52460990062](https://github.com/democratizedspace/world/actions/runs/52460990062))
after 55 of 57 browser cases passed; all asset steps and individual test limits
remain unchanged.

Bounded sampler profiling at 360 sequential 60Hz phases per profile confirmed
crest candidate work occurs only on 26 new fixed birth-bucket frames. The
same-frame vertex cache reduced actual height evaluations from 111,939 to 56,568
(desktop) and 63,114 to 30,612 (compact); complete particle frame JSON SHA-256
digests were byte-identical before and after the optimization in both profiles.
Descriptive Node sampler medians changed from 0.434 to 0.318ms and 0.192 to
0.136ms respectively, with variable tails; not a browser/hardware FPS result.
The actual crest, seed, drift, fade, geometry and sprite visual contract is unchanged.
The final-cache desktop horizon replay independently rendered 116–144/168
points with the exact same 92,608 scene triangles and no errors; its 12-frame
software median was 450ms (p95 500ms), compared with the earlier 600ms baseline
and 833ms pre-cache candidate samples. This variation reinforces the need for
a real hardware/device benchmark before drawing FPS conclusions.


### Grounded jump, actual headroom and pre-swimming recovery

The earlier prototype design's historical no-jump limitation is superseded for
this grounded slice only; the other design limits remain.

World 0.13.0 adds one grounded impulse (4.2 m/s upward and 9.81 m/s²
constant downward acceleration) for an unobstructed approximately 0.899 m
metre-scale arc. The first-person camera and nonphysical God View marker share
the same physical feet, body and gravity state. The 1.74 m logical body uses
actual transformed author-mesh overhead bounds and the existing generated
ceiling planes; the raised authored sill remains floor support. No camera
shake, optional bobbing, double jump or flight. Reduced motion preserves direct
essential input and gravity rather than changing the collision contract.

The previous grounded horizontal solver, closed/open swept doors, sprint and
all interior furniture/room constraints remain authoritative at every jump
height. Only a jump begun on the dry dock may clear its actual east, north or
south guard rail if swept foot height exceeds the real rail top plus clearance.
An airborne descent that cannot safely land on the narrow guard/outer ledge
recovers to the last valid dry checkpoint. A physically overboard body falls
to the conservative highest water envelope before the same dry recovery. A
blocked checkpoint resolves to the exact spawn; recovery clears held inputs and
does not reset the deliberate reveal or open doors. No swimming, death screen
or generalized parkour/rigid-body physics is introduced.

`tests/grounded-jump.test.mjs` exercises actual authored overheads, exact
ballistic apex, unchanged movement/sprint, raised support and closed/open door
collision, physically crossing the actual dock rail to water and recovery.
`tests/browser/jump.spec.mjs` uses real desktop keyboard and Chromium touch
contacts (move/look/Sprint/Jump independently), native focus/pause, standard
virtual gamepad B/○ without replacing A/✕ or Y/△, and a real connected route
under the lintel to deliberate dock reveal and overboard recovery. The Jump
button is a momentary accessible action; held keys/contacts do not relaunch.
Physical device acceptance remains separate from browser emulation. All
original render, wave/foam, depth, asset and gameplay gates remain unchanged.

### Canonical standalone authority (local candidate)

The local candidate pins the exact six canonical DSPACE source blobs, verified
at both `f8f458d70e5c156cd6b6c0d8418025067a4e6afd` and the later reviewed
`a7f55f6d2aba65c101315ece08a0803945e8260b`. The same six Git blob IDs
match DSPACE main `064ae1865a8f620137522da38e2da083c6097498` and v3.3
`b55714c604e0bb6cbd717eea9d0aee530a0351ce`; this is source parity, not
runtime integration. Re-run the read-only check with
`node scripts/verify-standalone-catalog.mjs <DSPACE-checkout> <full-SHA>`.
`node --test tests/standalone-quest-host.test.mjs` exercises all 57 dialogue
options through real accepted host transitions from empty state, all six
processes, ordinary and expert tutorial, the cumulative solar gate, same-run
controls, exact resource and instance reservations, atomic concurrent/replayed
receipts, interrupted storage transaction, exact claim/accepted-grant receipt
correlation, and corrupt state/receipt failures including present nullish
memory records, quest finish/step history, active process lifecycle, materialized
inventory/instance identities and reservation identity.
This is synthetic host authority evidence, not actual DSPACE integration.

The new store adapter is isolated from the renderer and production saves. The
memory checkpoint reconstruction tests exercise retained state and receipts.
`tests/browser/standalone-host.spec.mjs` qualifies actual pinned Chromium
IndexedDB: complete browser-profile restart, paused timer and replay, two-tab
transaction ordering, interrupted native put, persisted malformed receipt,
retained grant receipt with missing claim, present null/undefined IndexedDB
keys, corrupted finish flags and restored collected runs/fabricated inventory,
and all 57 accepted canonical options (198 expanded states, 370 accepted actions).
Node V8 coverage floors are measured separately: host 229/229 lines, 305/328
branches and 80/82 functions; store 38/83 lines, 23/24 branches and 13/18
functions. Browser-only IndexedDB lines are not counted as covered by Node.
The accepted receipt sequence is replayed through the same canonical transition
logic to verify materialized quest progress, one-time grants and finishes,
inventory amounts, exact pending/reserved instance IDs and active process
identity/lifecycle. Rejected receipts do not mutate history. Verification
replays the retained history (bounded to 4,096 receipts; no silent eviction or
reset); transition work also depends on the materialized inventory/instances.
This is a standalone fixture contract, not a production performance claim.
Runtime timers still enforce the recorded monotonic clock and finite duration; historical
receipts contain no timestamps, so replay checks active/paused lifecycle and
structural timing bounds, not exact historical elapsed time or adversarial
tamper authentication. No monitor UI, placement/collision, avatar or new render
behavior is qualified by this increment. Existing gameplay and deployment gates remain.
