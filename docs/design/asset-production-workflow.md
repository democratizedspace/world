# Visual asset production workflow

Status: proposed contributor workflow. This guide coordinates asset authoring, reproducible
export and review; it does not implement a collision engine, catalog integration, or DSPACE
gameplay. Read the [floating homestead MVP](floating-homestead-mvp.md) and
[rendering techniques reference](rendering-techniques-reference.md) first.

## Working agreement

Blender is the art authority; Three.js consumes the qualified, versioned GLB. DSPACE is the
authority for gameplay definitions and state. Use the same small handoff loop for every asset
family. Kepler's cloud-based procedural production is the default for first-pass asset
authoring across the catalog (potentially hundreds of items); Skydive is optional for owner
art direction and refinement, not a mandatory manual step for each asset:

| Stage | Owner and input | Output and acceptance |
| --- | --- | --- |
| Select | Designer/Kepler: exact World base, pinned DSPACE catalog, missing coverage and current milestone | One bounded asset brief. Define what player's interaction it supports and what is out of scope. |
| Author | Kepler (cloud procedural first pass); maintainer/Skydive optionally refines: hydrated editable source or new original family, naming and scale contract | Reviewable .blend in an isolated branch, original materials/textures, dimensions, named roots, anchors and proxy shapes; authoring preview and known limitations. Do not commit or push from the visual session. |
| Qualify | Kepler/contributor: exact source, brief, exporter | Cold-open and export; pin hashes/settings; inspect runtime GLB, manifest and genuine browser screenshots; compare visuals to authoring preview, check performance and named contract. Reject missing data rather than inventing a mapping. |
| Review | Contributor + reviewer: evidence and narrow diff | Version/changelog when warranted, LFS proof, tests, exact-hosted CI and fresh review. Return any art defect to the same editable source. |
| Accept | Maintainer: qualified PR | Only the maintainer merges; then verify cold clone, published source/runtime coordinates and changelog receipt. No DSPACE integration/deployment follows automatically. |

Keep the asset brief, open questions, authoring evidence and acceptance receipt together. The
handoff includes the actual branch, base and asset paths; a screenshot is evidence of appearance,
not a substitute for a source file or a test. Keep tasks independently reviewable and work in
parallel only where their asset families and manifests do not overlap. Batch independent
asset-family briefs by canonical coverage and reuse common procedural components; each
asset still receives its own editable source, provenance, manifest and qualification evidence.
Do not treat automated generation of hundreds of models as acceptance of hundreds of models.
Use Skydive or human Blender review where useful for art direction, refinement or gaps; return
the edited source to the same cold-export and validation loop.

## Reusable brief and coverage

Pin a real DSPACE commit before planning catalog-linked art. Trace item IDs, quest grants and
requirements, all process required/consumed/created items, plus any explicitly described or
implied equipment. Cite exact definitions (file links at that commit, not only a display name).
Record each machine in coverage even if no item ID exists: a machine implied by a process title
or dialogue is a visually required fixture candidate, not a new canonical item or prerequisite.
If the relationship is uncertain, mark it unresolved and ask for a mapping decision before
treating it as interactive. A scene can contain ordinary decorative scenery without conferring
inventory ownership or gameplay capabilities.

For each planned asset or family, record:

- World base SHA, DSPACE source SHA, canonical entity type/ID/path and relevant process/quest
  IDs; explicit classification for scenery, catalog-mapped asset, implied fixture, nonphysical
  presentation or unmapped placeholder.
- Intended visible silhouette, plausible dimensions in meters, material/texture palette, scale
  reference, articulation/animation state and performance target (with measured budget).
- Named objects/collections/root, floor-contact pivot and module-local placement/attachment
  anchors; collider, support, motion and interaction expectations.
- Editable source path, source/texture rights and provenance, intended runtime artifact path,
  exporter/settings and test/evidence checklist.
- Scope, dependencies, acceptance criteria and unresolved limitations. Avoid bundling unrelated
  scene redesign or speculative host behavior.

A future catalog coverage generator should compare the pinned DSPACE catalog and dependency graph
against qualified manifests. Emit deterministic rows keyed by entity type/ID (or stable
source-cited implied fixture key), with revision, source, matching asset/variant, usage and
status: qualified, planned, explicit placeholder, nonphysical, scenery/implied fixture, or
unresolved. Show the missing physical and implied-machine coverage explicitly. Distinguish a
catalog entry planned for a later milestone from a required MVP gap. Do not claim full coverage
because a similar unnamed prop exists. A placeholder must be visibly identified as such and
preserve the exact canonical identity and available actions; it may not simulate unrelated
mechanics. No host resource depends on a loaded mesh.

### First backlog: tutorial, then energy

These source links pin DSPACE commit
`f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282`, verified against the canonical
[item definitions](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/inventory/json/items/misc.json)
and [process definitions](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/processes/base.json).
Recheck the catalog at integration time; no dependency or real-world electrical procedure is
prescribed here.

1. [`welcome/howtodoquests`](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/welcome/howtodoquests.json):
   start with the **smart plug** (`a5395e29-1862-4eb7-8517-5d161635e032`), the first
   tangible tutorial grant in ordinary and expert branches. It should appear as a plausible
   portable plug-sized household object in a safe placement, with a distinct installed visual
   state. A wall outlet is an implied fixed fixture for the canonical
   `outlet-dWatt-1e3` process; do not invent an outlet item ID. dChat
   (`4910a316-5019-4fcd-b185-1d6ce1c0040b`) serves the canonical tutorial and its existing
   dialogue in the garage, separate from the monitor's immersive quest interface. dWatt, dCarbon
   and dUSD remain abstract host-owned amounts. The desk, monitor, compact computer, mouse and
   keyboard are authored scenery unless explicitly mapped.
2. [`energy/solar`](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/energy/solar.json)
   (prerequisite: tutorial): create original, compatible reusable models for portable solar panel
   (`02b32152-a7b2-458e-9643-7b754c722165`), 200 Wh battery pack
   (`cfe87611-623a-45b0-9243-422cd8a73a16`), solar charge controller
   (`67a682f8-a8a4-4a14-8806-5ccd3620fd3b`) and small solar enclosure
   (`3720a674-e205-4950-aa1d-b10dca1885ca`). Compose them into the distinct canonical Solar
   setup (200 Wh) (`e0590418-22c7-4885-9c9e-1d1cdafb78d6`) visual variant; preserve the
   existing `setup-solar-enclosure-200Wh` and `solar-200Wh` processes. dSolar is abstract.
3. [`energy/charge-controller-setup`](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/energy/charge-controller-setup.json)
   (prerequisite: solar): reuse the panel, battery and controller, add fused cable kit
   (`0ccc4a37-b719-4f7c-ba73-9e4becdcd778`) and the canonical portable solar kit (wired)
   (`8e540f94-91e0-47a1-b6ca-78e8b48aefac`) visual assembly. The charge controller profile set
   (`22a50cfd-4433-4ce7-bbed-e4038338191b`) is a record, not an additional physical machine.
   Bind symbolic display/animation to host state for `wire-portable-solar-kit`,
   `configure-charge-controller-profile` and `harvest-200Wh-portable`; no wiring diagrams,
   voltages, connection sequence or real electrical instructions are part of this art task.

Eventual full 1:1 parity covers all canonical items, quests, processes and implied machines;
the MVP is limited to exact parity for these three prerequisite-valid quests and their
dependencies. These are priority design targets, not completed models. Check every other canonical reward,
process dependency and implied machine for the vertical slice in the coverage report; a missing
model is a gap, not permission to change the quest or invent another item. The tutorial smart
plug is the first full end-to-end proof before expanding the set.

## Authoring and placement contract

Use original, rights-cleared geometry, textures, materials and animations whose rights permit
the intended distribution. Record author/tool, original source or rights/license citation and
any reusable texture dependency. Do not copy proprietary models or unknown-license reference
images. Visual inspiration is not provenance. A tool-generated artifact needs review and
documented origin like any other asset.

Create one editable Blender source per module or reusable asset family, not one source per
placed instance. Use reusable named collections and explicit export roots. A master assembly
scene may preview connections; it must not become a second source of truth. Respect the existing
meter scale, Blender Z-up/glTF Y-up conversion, floor-contact pivot (or documented attachment
pivot for mounted assets), applied transforms, axis/forward convention and stable names.
Keep physically plausible proportions and clearances, not dimensionless miniatures; document
measured visual bounds and support/interaction points. Use PBR materials inside established art
direction; limit texture size/mesh density to the measured device budget. Preserve known names,
clip identities, origins, material assignments and rigs between revisions. Pack original
textures or declare project-relative sources for a cold export.

Use simple, named collision proxies independent of rendering detail and record local bounds,
support surfaces, contact/attachment anchors and permitted motion. Walls, floor and installed
fixtures (including a mounted sink/outlet) are static: contact cannot dislodge them. Loose,
movable items are dynamic; animations or constrained movement may be kinematic. An item's
installed/uninstalled visual or physics state is a variant of the same canonical entity ID,
not a new catalog item. Attachment to a fixture is a host-validated action, not an implicit
inventory transaction triggered by a collision. Decorative props do not become owned items.

For tangible creation, the host creates a stable instance (or batch-to-instance mapping) once
and records a pending or accepted module-local placement. The renderer chooses a deterministic
candidate in an appropriate free floor/surface region, materializes collision proxies, settles
privately before presentation, checks support, bounds and lack of penetration, and submits a
proposed settled transform with bounded validation evidence. The proposal is not accepted
ownership or an authoritative location. The host checks the current state revision, target
module, instance identity, idempotency and placement constraints, then accepts and stores the
canonical placement or rejects the proposal without changing ownership or existing placements.
Only render the confirmed stored placement; never show a speculative placement as accepted.
Use deterministic ordering for simultaneous creations. If settling fails, a proposal is stale,
or all spots are occupied, preserve the resource and propose an explicit safe staging/overflow
surface or leave it pending under host authority; never overlap, lose, duplicate or silently
move existing objects. Text-only users still have their inventory; reconciliation occurs when
the immersive view is ready. On reload use the stored host-approved placement, not new random
spawns. Currency, records, measurements and other nonphysical entities have an appropriate
UI/display rather than fabricated volume. These are required future runtime semantics, not
claims that a physics engine or host placement contract already exists.

## Manifest, export and qualification receipt

Keep the existing [starter manifest](../../assets/manifests/floating-homestead.json) contract
where present (source/generator/runtime paths and digests, Blender version, dimensions,
mesh/material/triangle counts, anchors, furniture proxies, limitations). The following is a
proposed reusable extension for future catalog-linked families; adopt it together with a
validator and fixtures, not by silently changing the current schema.

```yaml
assetId: <stable-world-asset-family-id>
assetVersion: <world release coordinate>
mapping:
  kind: <item | implied-fixture | scenery | nonphysical | placeholder>
  canonicalId: <exact entity ID or null for implied / scenery>
  dspaceRevision: <40-character DSPACE commit>
  definition: <exact source link>
  usage: [<quest/process IDs with exact links>]
provenance:
  authorOrTool: <recorded>
  rights: <original or compatible license with evidence>
  textureSources: [<relative source path/license/digest or packed source>]
source:
  path: assets/blender/<family>.blend
  sha256: <hydrated file hash, not pointer hash>
  generator: <optional source + hash>
export:
  blenderVersion: <pinned version>
  exporter: <script path + hash>
  settings: <explicit options/export roots>
  runtimePath: assets/runtime/<family>.glb
  runtimeSha256: <cold-export hash>
geometry:
  units: meter
  coordinateSystem: glTF Y-up
  dimensions: [<width>, <height>, <depth>]
  pivot: <named local origin/contact>
  roots: [<stable names>]
  anchors: [<name, local transform, intended use>]
  proxies: [<name, body type, shape/bounds, support/attachment constraints>]
  variants: [<installed/uninstalled and host-state mappings>]
  materials: [<stable name>]
  clips: [<stable name, host-state trigger>]
  counts: <meshes/materials/triangles, texture bytes, GLB size>
evidence: <actual commands/results, genuine screenshots/captions, limitations>
```

Source files are large binary assets: use Git LFS for original `.blend`, and the configured
runtime GLB policy; keep deterministic generated scratch files, caches and Blender backups
out of Git. Install LFS in the authorized checkout, verify `git check-attr filter -- <file>`,
`git lfs ls-files`, hydrate with `git lfs pull`, assert the file isn't a text LFS pointer, and
verify SHA-256 equals the intended manifest/LFS OID. Use the pinned Blender executable to
cold-open the approved editable source in a fresh isolated directory, disable autoexec, export
with the checked-in script/options and compare output digests with the designated tracked
runtime GLB. Reopen the actual exported GLB and inspect the named mesh/material/clip/anchor
contract, geometry/bounds and dependencies. An authoring render or regenerated similar model
is not the approved source or cold-export proof.

Before publishing an art PR, confirm the authenticated GitHub LFS upload, then clone the exact
remote candidate to a fresh directory without smudge, confirm the pointer matches its expected
OID and size, hydrate with LFS and verify the actual source hash, reopen/export and compare the
exact GLB. Local isolated LFS tests do not prove remote storage. Do not leave a PR with only
an unhydrated pointer, transfer a credential, or assume a push succeeded. Repeat cold-clone
readback at an accepted merge/release coordinate. Keep actual evidence and failures.

## Test and release gates

Existing baseline commands, where applicable from the exact branch:

```sh
npm ci --ignore-scripts
npm run build:fixture
npm run test:lfs
npm test
npm run test:browser
git diff --check
npm run check:version -- --base <exact-target-base-sha> --head <exact-committed-head-sha>
```

The fixture commands prove the existing toy pipeline. Starter-specific build, asset test and
screenshot capture commands are documented in [README](../../README.md) on branches that
contain the starter implementation. Follow the actual checked-out instructions. Pure documentation
changes may run the docs/design/release gates without pulling binary assets; report tests that
cannot run and why. Do not weaken checks or mislabel a fixture as gameplay.

As catalog-linked asset support is implemented, require focused automated CI tests and a
coverage report for new/changed asset families: schema and canonical ID/revision/usage checks;
missing or duplicate IDs and unresolved references; source/resource provenance, pointer-only
negative control, cold export digest match; bounds/pivot/anchors and motion/proxy constraints;
GLB import, material/animation references and browser render on desktop/mobile; memory, triangle,
draw-call, texture and loading budgets appropriate to the actual scene. Also test later runtime
contracts separately: stable duplicate-instance identity, text/3D creation convergence, occupied
surface, no valid fit/overflow, retry/reload, contact with static fixture, and no first-frame
falling/clipping. Verify existing quest dialogue/options and host state in integration, including
rejected intents and no duplicate resources. These additional checks do not exist merely
because this document lists them.

Show the actual result in the browser (including the relevant camera views and interactions);
capture genuine new browser screenshots for user-visible milestones and record captions,
tracked PNG hashes and evidence. Include authoring preview if useful to diagnose fidelity,
but never label it a browser screenshot. Keep older changelog records/image paths intact.
Use one minor World version increase for new features/asset milestones, patch for fixes, and
maintain package/root lockfile identity. Follow the existing exact-base/head version and
changelog contract; docs-only maintenance may retain the version. Record why no screenshot is
needed for internal work. Add an unreleased changelog entry for a version increase and finalize
only with the real merged PR receipt and UTC merge timestamp. A merge or a Site preview is not
a DSPACE deployment or an integration sign-off.

## Future cinematics (post-MVP)

Introductory cutscenes immediately after character creation may be prototyped in Blender with
authored cameras, scene timing and animation clips. The opening must not reveal the floating
homestead or ocean: let the player first acclimate to an ordinary, cozy room and explore
other modules. Opening the front or garage door is the player-initiated threshold reveal;
a future optional short cinematic may then pull back to reveal the house surrounded by ocean.
Avoid early aerial or exterior establishing shots that spoil this discovery. Spoiler-free
starting camera framing, room/window sightlines and player-facing text apply to the future
playable onboarding, not to the current inspection preview, technical docs or changelog.
The door's static horizon view and accessible text may convey the reveal without any
cinematic. See the [future narrative reveal](floating-homestead-mvp.md#future-narrative-reveal-post-mvp).
This is future cinematics/exploration intent, not a change to current starter art or MVP
mechanics; the canonical garage quest remains independent.

In a later runtime slice, use the actual selected avatar and versioned scene, not an unrelated
fixed character model. Provide a skip action, reduced-motion option and accessible dialogue/text
alternatives; returning players should not be forced to rewatch. Playing, skipping or reloading
a cutscene must not create resources, change quest progress, or advance host simulation state.
Skip and reduced-motion alternatives must reach the same state.
Keep this separate from the MVP asset acceptance gate; no cinematic implementation or new MVP
requirement is added.

## Bounded Skydive prompt

Copy this prompt into a visual-tool session after replacing the placeholders with verified
coordinates and the actual asset brief. Supply the contributor guide explicitly when the tool
does not automatically read it.

```text
You are authoring one original asset family for democratizedspace/world.
Read AGENTS.md and docs/design/asset-production-workflow.md, then the relevant design/manifest.
Checkout: <absolute local World checkout>
Expected base commit: <exact SHA>; working branch: <new isolated branch>
Editable source: <asset path>; expected hydrated SHA-256: <hash or new source>
Brief: <canonical entity ID or classified scenery/implied fixture, pinned DSPACE source links,
        intended visual, meter dimensions, pivot/anchors, colliders, variants, and acceptance>
First verify the repository, clean status, exact base/branch, LFS tracking and hydration.
If the source is missing, only a pointer, or conflicts with another contributor's work, stop
and report the blocker; do not overwrite or reset anything. Create or edit only the named asset
family. Preserve existing object/collection/root, material, rig/clip, scale, origin and anchor
contracts unless the brief explicitly changes them. Use original or documented rights-cleared
geometry/textures; no external copied model or unknown-license assets. Create named simple
physical proxies where requested; keep clearances and contact/attachment pivots plausible.
Save the actual editable .blend on the separate working branch, not a Blender backup.
Show an authoring preview, changed paths, dimensions, source/texture provenance and unresolved
limitations. No commit, push, publish, deployment, credentials, or unrelated files.
Stop after the bounded authoring session; Kepler will perform cold export, hash/manifest
verification, browser qualification, tests, version/changelog work and review.
```

## PR checklist

- Exact latest target base, own verified commit identity, clean separate branch, named changed
  files and no unrelated binary/backup edits. Check that another asset PR has not advanced the
  same shared lock, manifest or release entry; refresh against the actual base if needed.
- Brief, source links, original assets/provenance, editable source and runtime coordinate
  match; evidence reflects actual scope; coverage and unresolved placeholders documented.
- For visual changes, embed or link genuine browser screenshots in the PR description with
  captions/description identifying the changed state. Include a short actual browser video
  or clip when motion, transitions or input are material and capture is feasible; provide
  accessible descriptive text or screenshot sequences as alternatives. Never label an
  authoring render as browser evidence. Keep existing changelog screenshot/version gates;
  docs-only changes need no unnecessary capture.
- Local applicable checks pass. Open a narrowly scoped PR and request fresh reviews after
  initial focused checks; hosted Actions and AI reviews may proceed concurrently. Draft/ready
  is not merge-ready. Report environmental blocks, not fabricated passes.
- Before the maintainer decides, exact-head required CI, third-party checks where applicable,
  fresh reviews and addressed findings must be verified. No bypass or merge by the tool.
- After merge verify actual receipt and cold source/runtime readback. Update the milestone
  with the verified artifact and remaining integration gaps. DSPACE package integration,
  gameplay/host validation, avatar migration and deployment remain separate approvals.

### Initial physical-family qualification scaffold (static assets only)

The initial local tooling deliberately keeps the starter module manifest and exporter intact.
The item-family schema v1 is implemented separately in
`scripts/validate-item-family.mjs`. It covers physical catalog items and process-cited
implied fixtures only. Scenery, presentation-only records and gameplay state do not become
new physical items through this manifest. No host rules, ownership, progression, physics or
persistence are implemented by this developer tool.

A manifest at `assets/manifests/<asset-id>.json` has these required fields:

- `schemaVersion: 1`, `assetId` (lowercase kebab case), and `assetVersion` (World release
  coordinate). One physical family maps to one canonical entity; visual variants do not create
  inventory IDs. A fixture mapping has `canonicalId: null` and a real defining process.
- `mapping`: `kind` (item/implied-fixture), `canonicalId`, `dspaceRevision`, `definition`
  and `usage`. Each reference specifies `kind`, exact `id`, repository-relative JSON
  `path` and exact GitHub blob `url` at that revision. Usage must resolve to a real quest or
  process and reference the item; implied fixture usage includes the defining process.
- `provenance`: `authorOrTool`, `rights`, `textureSources` (each name, SHA-256, license,
  optional repo-relative exact texture source path). The first exporter requires texture data
  packed in Blender; no external URI is emitted. Packed image bytes are checked against the
  declared receipt. Original solid-color art records an empty texture list.
- `source`: `path: assets/blender/<asset-id>.blend`, actual hydrated `sha256`,
  `authoringBlenderVersion`, optional generator path/digest. A Git LFS pointer is not a source.
- `export`: `blenderVersion: 5.2.2`, exact `exporter` path/digest
  (`scripts/blender/export-item-family.py`), `runtimeCollection`, `anchorCollection`, and
  single named identity `root`. Default `uvPolicy` is `retain`; `omit-unused` is an
  explicit per-family choice restricted to scalar Principled/Output material graphs (original
  and evaluated mesh material and object-linked slots), without image dependencies. The exporter verifies no UVs or
  texture references escaped the guard and never strips UVs from textured art. Editable sources
  are never rewritten. Export collections contain only direct meshes and named marker empties;
  studio objects/proxies do not enter runtime.
- `geometry`: `units: meter`, `coordinateSystem: glTF Y-up`, and `variants`. Each variant
  specifies a stable `id`, exact `runtime` path/digest at
  `assets/runtime/<asset-id>-<variant-id>.glb`, `dimensions`, axis-aligned `bounds` min/max,
  `pivot` (kind floor-contact/attachment plus existing named anchor), `anchors` (name,
  position, purpose), `proxy` (name, static/dynamic/kinematic body kind, box min/max), and
  `counts` (meshes, materials, triangles, bytes). Optional `sourcePose` entries rotate
  declared non-root marker empties using finite unit **Blender-local WXYZ quaternions**, never
  executable instructions. Render bounds, dimensions and anchor positions are measured from
  actual GLB vertices in glTF Y-up coordinates, not from descriptive prose. The first scaffold
  is intentionally limited to static triangle mesh assets and a single conservative box per
  variant; animated/skinned assets and multipart proxy sets need a separately reviewed contract.
- `evidence`: explicit `limitations` and real `screenshots` with path, SHA-256 and
  caption. PNG structural validation is reused from the release-history gate; this cannot
  independently prove that a screenshot depicts the claimed scene. Capture real browser output
  and review it visually rather than fabricating screenshots.

Qualification is deliberately offline against an existing DSPACE Git object at the supported
pinned catalog SHA (`f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282`). It reads exact Git blobs,
not mutable working-tree JSON or the network. Advance the supported catalog pin deliberately
when qualifying a newer DSPACE release. The test catalog is synthetic, injected only inside
fixture tests; no synthetic identity may become a real manifest. The CLI requires real files
and a known catalog commit, fails on unknown keys/missing/duplicate identities, and validates
actual hydrated source and GLB digests plus shape/bounds/anchors and proxy coverage:

```sh
# Run after the repository's 5.2.2 migration, with an actual pinned binary.
BLENDER_BIN=/absolute/path/to/blender node --test tests/assets/item-family-export.test.mjs

# Use the existing checked-out exact DSPACE catalog, not a network fetch or fake item list.
node scripts/qualify-item-families.mjs --catalog /path/to/dspace \
  assets/manifests/<asset-id>.json

# Run from a reviewed hydrated source, using a fresh output path each time.
blender --background --factory-startup --disable-autoexec --python-exit-code 1 \
  assets/blender/<asset-id>.blend --python scripts/blender/export-item-family.py -- \
  assets/manifests/<asset-id>.json <variant-id> /fresh/output.glb
```

For an actual asset feature, run at least three independent cold exports and compare exact
runtime bytes; one matching pair is not conclusive for stochastic UV export defects. The CLI
checks manifest/runtime consistency, not remote LFS transfer proof or cold-generation receipt.
Both are separately required before the asset PR can be handed off. The synthetic fixture also
exercises default UV retention and a genuine packed texture, explicit texture-free omission,
fail-closed unsafe nodes, missing identities, digest mismatches and collider/anchor/bounds
violations. The schema and tests do not authorize any first real item assets or change the
existing World release coordinate by themselves.


### First energy-family qualification (World 0.3.0 candidate)

The original 4.3.2 editable sources and authoring generators are retained; they
are not resaved under 5.2.2. Two historical generator scripts have only their
extra terminal blank lines removed for the repository whitespace gate. The portable enclosure supersedes the unshipped
upright cabinet draft; its two rigid states share one source and canonical item
ID. The historical second-family generator also contains the rejected cabinet
branch, but no cabinet `.blend` or GLB is shipped. This is equipment inspection,
not a connected circuit or proof of real-world electrical suitability.

- [Canonical catalog revision](https://github.com/democratizedspace/dspace/tree/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282): all five item IDs and their referenced process/quest IDs are validated against exact source JSON. The outlet cites `outlet-dWatt-1e3` and has no invented item ID.
- Existing [production-source artwork](https://github.com/democratizedspace/dspace/tree/bfb910201e23119cb26902d8ca6787070150b695/frontend/public/assets) was used only as loose reference: `portable_solar_panel_200w_foldable`, `200wh_lifepo4_battery_pack`, `fused_cable_kit_8awg`, `solar_charge_controller_30a_pwm`, and `small_solar_enclosure` paired JPG/JSON. The reference blobs match the pinned catalog revision, not a claim about currently served production bytes. No photo pixels or prompts are embedded or copied as textures.
- Retained UVs for the solar family were observed to differ by 96 bytes across nineteen `TEXCOORD_0` accessors with identical GLB JSON. Each of the six scalar-only families explicitly opts into the guarded UV omission policy after effective original/evaluated material graph validation. The generic default still retains UVs, including the packed-texture positive test. Each of seven final runtime variants reproduced exactly in three independent cold exports under the pinned Linux binary.
- Runtime bounds are computed from **actual transformed POSITION vertices**, not conservative transformed mesh bounding boxes. The solar deployed and open-empty enclosure loose boxes differed by millimeters; conservative physics proxy containment is verified independently. Mounted controller and outlet attachment poses are static metadata; loose controller/drop and folded-panel variants, assembly fit, usable electrical connection, host placement, collision resolution and gameplay remain unqualified.
- `npm run build:item-families` repeats two cold exports per registered variant and compares both to the tracked GLB digest. `npm run test:item-families` tests positive packed textures, negative slot overrides, pose and manifest contracts. `npm run qualify:item-families -- --catalog <DSPACE checkout> assets/manifests/<family>.json ...` checks actual source, catalog, runtime geometry and image bytes. CI uses a separate read-only checkout of the exact catalog revision. Browser proof is the same `/items` route contributors can inspect locally; every variant must render actual geometry at the declared size.
- The original maintainer-authored smart plug stays separate until its original editable source is safely hydrated and qualified. No substitute art is introduced.


### Maintainer-authored smart plug source adapter (World 0.4.0 candidate)

The source is the original owner-provided Skydive model, exact SHA-256
`c99f82041cbac4c5a599baf7b7108b2cf36de480f8b9de1fac0580134deb1060`
(124,313 bytes). The maintainer uploaded the object only and independently
cold-hydrated it before a separate isolated cloud LFS cache retrieved the same
bytes. No source resave, generated replacement or copied texture. The canonical
[item ID](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/inventory/json/items/misc.json)
`a5395e29-1862-4eb7-8517-5d161635e032` is cited in the tutorial and
`outlet-dWatt-1e3` process. The source contains four art meshes in one collection,
`Outlet_mount`, an excluded hidden collision reference, and default stage
camera/light. All four material graphs are scalar PBR; the housing's second
material slot is empty and unused (all 142 polygons use slot zero).

The narrow `export-smart-plug.py` adapter accepts only the exact original source,
expected object/collection/slot structure and its explicit manifest. In an
isolated cold Blender 5.2.2 process, it creates the identity root/required runtime
collections and removes only the unused null material slot in memory. Every
source vertex, polygon index and used material assignment is checked unchanged.
It retains the authored mount reference, rotates the face toward glTF +Z and
aligns the mounted root to the original attachment marker. Its loose pose
translates the same rotated geometry to an actual housing-side floor contact
with prongs parallel to and clear of the floor. Original stage and collision
reference never enter GLB. The generic item-family exporter remains unchanged;
its default retain-UV/textured positive path remains enforced.

The original conservative authored collision box only encloses the housing. New
manifest boxes cover the actual complete variant geometry, including prongs;
the old source box remains preserved and excluded. The mounted preview uses the
same exact registered outlet GLB, independently verifies symbolic marker
alignment, checks housing clearance at the fixture face, and leaves the lower
socket visually accessible. The smart plug housing overhangs the outlet plate
by about 1.5 mm on one side, within the explicitly checked illustrative limit.
The prongs occupy the symbolic socket insertion region; outlet recesses are
not modeled as physical cavities, so this is not literal mesh/socket acceptance
or an electrical engineering claim. Host collision and attachment-state handling
remain separate future integration gates. The gallery shows the fixture only as
context and reports the plug triangle count independently. The owner source
remains one canonical item in both variants; there is no gameplay grant.
