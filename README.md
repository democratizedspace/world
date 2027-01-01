# DSPACE World

The immersive 3D world of [DSPACE](https://democratized.space/), built with [Blender](https://www.blender.org/) and [Three.js](https://threejs.org/).

DSPACE is a game about building sustainable environments, starting with everyday life on Earth and eventually progressing toward habitats in orbit, on the Moon, and on Mars. World brings that progression into an explorable, interactive 3D simulation.

## Vision

World will turn DSPACE's existing items, processes, and quests into tangible objects and interactions within a shared virtual environment. Rather than replacing the existing interface, it will provide a 1:1 alternative way to play the same game and share the same progress.

Our first milestone is an immersive base-building MVP for DSPACE v3.3 or later, tentatively accessible at `/play`. See the [floating homestead MVP design](docs/design/floating-homestead-mvp.md).

The [World roadmap](docs/design/world-roadmap.md) traces the planned progression from the
first three playable quests to an in-world computer, simulated DevOps and Pi
cluster, full nested DSPACE, and future homestead and exploration work.

## Architecture

- **Blender** is the source of truth for 3D art: editable scenes, models, materials, rigs, and animations.
- **glTF/GLB** provides the interchange format between Blender and the browser.
- **Three.js** assembles and renders the world, manages lighting and cameras, handles input, and connects scene interactions to game actions.
- **DSPACE** remains the source of truth for item, process, and quest definitions, resource quantities, player progress, and simulation state.

World will be developed independently and consumed as a versioned dependency by [democratizedspace/dspace](https://github.com/democratizedspace/dspace). A typed integration layer will associate scene objects with existing entity IDs and translate interactions into the same operations used by the text-based game. Game rules and persistent player state must not be duplicated in World.

## MVP goals

- An explorable, modular floating Pacific homestead with realistic materials and lighting.
- A single starting scenario in the home, with first-person player movement and interaction.
- A garage, common living space, bedroom, gardening and maintenance modules.
- First-person exploration and toggleable orthographic isometric God View.
- Mouse and keyboard, touch, and gamepad controls.
- Placeable, interactive 3D representations of existing DSPACE items, including safe physical spawning and static fixtures.
- Animated machines and processes that reflect actual simulation state.
- Compatible inventory, process execution, and quest progression across both interfaces.

Third-person/over-the-shoulder exploration, inclusive character creation and rendered avatar
rigs are planned post-MVP, alongside separate DSPACE avatar migration. They do not block the
first three playable canonical quests or the initial integration.

## Asset workflow

See the [visual asset production workflow](docs/design/asset-production-workflow.md) for
asset briefs, Skydive handoffs, canonical coverage, export and review gates.

1. Model and animate assets in Blender.
2. Associate each asset with a stable DSPACE entity ID where applicable.
3. Export optimized GLB assets through a reproducible pipeline.
4. Assemble the scene in Three.js and verify its appearance, interaction, and performance.
5. Publish compatible, versioned assets and rendering code for consumption by DSPACE.

Editable Blender sources should be retained alongside their export settings. Large binary assets will have an explicit storage strategy, and exported assets should be reproducible from source.

## Contributor setup

Install Git, Git LFS and the Node.js version in `.nvmrc`. Clone and work from a new branch
using your own Git identity:

```sh
git clone https://github.com/democratizedspace/world.git
cd world
git lfs install --local
git status --short
git switch -c my-change
npm ci --ignore-scripts
npm test
git diff --check
```

If an existing checkout has changes, preserve them before switching branches. To update a clean
main checkout before opening a new working branch, use `git switch main` and
`git pull --ff-only`. Do not force-push or reset another contributor's work.

The repository tracks `*.blend` with Git LFS. Use
`git lfs pull` to hydrate needed binaries, then `git lfs ls-files` and `git check-attr filter -- <asset-path>`
to verify tracking before opening an editable file in Blender. Never modify a pointer as an asset.
Use `git status --short` to review changes before staging named files.

See [AGENTS.md](AGENTS.md) for visual-tool and agent workflow. Design documents go in
`docs/design/` and must be registered in [index.json](docs/design/index.json).
`npm test` validates the index and its Markdown and exercises missing/malformed input cases.
See the [MVP acceptance and coverage matrix](docs/qa/mvp-acceptance.md) for measured
Node coverage, gameplay acceptance gaps and retained CI evidence.
The first pipeline proof is a reproducible original deck-panel fixture, not the
starter homestead. Install Blender 5.2.2 LTS, run the fixture build, and start the
loopback-only preview to inspect it:

```sh
npm ci --ignore-scripts
npm run build:fixture
npm run test:lfs
npx playwright install chromium
npm run test:browser
npm run serve
```

Visit http://127.0.0.1:4173. The editable generated `.blend` and exported GLB
are under `.build/`; they are not committed art. The local LFS test pushes a real
binary to an isolated bare repository, clones without hydration, then pulls and
checks the SHA-256 of the actual Blender file. It reopens the hydrated file and compares the resulting GLB against the original export. It does **not** prove GitHub LFS
upload access. Before committing the first real source asset, verify its actual
GitHub LFS upload and a cold authenticated clone. Store editable originals under
[assets/blender](assets/blender/README.md). Export an asset explicitly with:

```sh
blender --background --factory-startup --disable-autoexec --python-exit-code 1 \
  assets/blender/example.blend --python scripts/blender/export-glb.py -- .build/example.glb
```

After passing the browser proof, `npm run capture:proof -- --output docs/images/unique-milestone.png`
captures the actual synthetic fixture screenshot; it is an explicit contributor action,
not CI write-back. New captures never overwrite existing historical screenshots.

## Visual progress

![Actual browser render of the first Blender-to-Three.js fixture](docs/images/pipeline-proof.png)

*Asset-pipeline smoke proof: the original two-meter deck panel and supports,
exported from a cold-opened Blender file and rendered in Three.js. Starter
module, quest workstation and character screenshots will be added as implemented.*

[Technical modular layout](docs/design/modular-homestead-layout.md) (local inspection route `/homestead`): the original bedroom and five separate modules surrounded by a visual ocean.

![Actual browser modular homestead layout](docs/images/homestead-layout-v0.5.0.png)

![Actual browser dock horizon](docs/images/homestead-dock-v0.5.0.png)

*Technical cutaway, not playable onboarding. No collision or marine simulation, ownership or quests. The horizon is part of the environment MVP. The separate Play prototype supports a deliberate exterior reveal; the actual cinematic remains future work.*

## Play exploration prototype

![Actual v0.6.0 first-person spawn with keyboard and mouse controls](docs/images/play-spawn-v0.6.0.png)

*Starter bedroom spawn in the playable prototype; ocean intentionally concealed.*

From the technical homestead inspection (`/homestead/`), select **Play** to spawn in the
starter bedroom (`/explore/`). Walk the connected authored rooms without a rendered avatar.
WASD (hold either Shift key to sprint in either view), Space to jump from a grounded surface, free-cursor drag or keyboard look (explicit Lock mouse is optional), onscreen touch joystick/look with independent Sprint and Jump buttons, and standard gamepad sticks/B/○ jump are supported. Toggle orthographic God View with `V`, its button or gamepad Y/△;
first-person return retains the logical player pose. Escape, gamepad Start/Menu, or the gear button opens the settings menu and releases mouse lock. Click or tap outside the settings dialog to resume without activating controls behind it. Resume preserves the pose and requires a fresh lock gesture. The default free-cursor drag mode supports mouse use without capturing the pointer. Recognized unmodified gameplay shortcuts work across the active Play page without focusing the canvas; interactive controls, text entry and native shortcuts retain their normal behavior. Press `M` in Play to release optional mouse lock without the pause overlay for screenshots; modifier shortcuts are left to the browser or OS. Use F,
Interact or gamepad A/✕ at the garage exterior doorway for the deliberate dock reveal.
Return to inspection from the settings menu or reset the synthetic spawn at any time. The menu also toggles touch controls and an opt-in FPS panel using the pinned MIT-licensed [stats.js 0.17.0](docs/licenses/stats.js.txt); FPS reflects actual rendered frames, not a simulated value. The preference persists locally; the panel is hidden during pause and off by default.

![Actual Play settings over the bedroom](docs/images/navigation-play-settings-v0.7.0.png)

*Settings are accessible via gear, Escape or standard gamepad Start/Menu.*

![Actual free mouse cursor Play HUD](docs/images/navigation-free-cursor-v0.7.0.png)

*Free cursor mode with the explicit Lock mouse control; the screenshot uses a deterministic simulated lock/release in real Chromium.*

Collision is limited to static conservative player-body bounds, real matched connector
corridors and raised threshold support. Temporary room infill is prototype-only; there is
no avatar, quest/monitor interaction, host-state integration or dynamic item physics. Grounded jumping uses a bounded gravity arc, actual overhead/floor support and the unchanged conservative door/furniture collision. An intentional airborne clearance of the dock guard rail can lead to a fall; before post-MVP swimming, it returns the logical player to a safe dry checkpoint and clears held contacts. Holding Jump does not fly or double-jump.

![Actual v0.13.0 God View airborne location marker](docs/images/god-view-airborne-v0.13.0.png)

Mouse/keyboard and touch are browser-tested; gamepad tests use a virtual standard
Gamepad API, not physical hardware. Visual ocean waves use bounded tessellated vertex
displacement, coherent crossed components, and calm/reduced-motion mode; connected deck
pose and collision remain fixed. Actual suspension and hydraulic stabilization are future lore.

## Status

Early development. The initial focus is establishing the asset pipeline, scene architecture, and DSPACE integration contract before expanding the world.

## Versions and changelog

[The structured changelog](docs/changelog.json) is the canonical milestone history
for the future in-world monitor. The historical design and fixture milestones
really merged while the package was still 0.0.0; 0.1.0 assigns the first release
coordinate without retroactively inventing versions. Unreleased entries have no
merge time or commit until an actual merged PR receipt is available. Finalize the
last entry using the verified UTC merge timestamp, PR number and merge SHA; do not
guess dates or rewrite merged history. CI verifies the actual public GitHub PR merge receipt, exact main first-parent ancestry, the prior target version/entry and release introduced by the actual PR head. Normal merge commits from the repository or forks are supported when the exact source commit is available locally (even if the fork was deleted); no external source fetch is attempted; for squash/single-commit rebase, the original head must remain available and the exact predecessor/base and trees must match. Ambiguous multi-commit rebases, missing source history and concurrent squash drift fail closed; unavailable receipt data fails closed without requesting credentials. Only a prior final unreleased entry may be finalized; a new entry must initially be unreleased. Each receipt is externally verified once, on the exact PR that finalizes it. Subsequent PRs structurally validate all history and screenshot bytes, retain prior merged entries immutably from the exact target base, and never re-query their old receipts or source commits. Head-only push checks validate structure/identity, not historical receipt provenance; the PR base/head gate is mandatory.

Use one minor SemVer increase for a new feature or asset milestone, a patch for
fixes/internal changes and a major only for an explicitly reviewed breaking release (kind `breaking`, with human approval required before merge). Feature and major releases reset lower components; stable milestone versions require the exact increment. Change the
package and both root lockfile version fields together. The app's version label
is generated from checked package metadata by `npm run build:fixture`; it does
not expose the package manifest in the browser. Static preview packaging should
include this generated `.build/world-version.json` and keep its exact World
source commit separately from the preview-host deployment version.

All changed paths require a strict version increase except the explicit
maintenance allowlist (docs, tests, workflow/issue templates, contributor
documentation and release/design validator scripts). Runtime, asset and package
changes always require it, including deletions and renamed paths. For a true
docs/test/CI-only change the same version is allowed, but a regression relative
to the current target base is not. Every version increase appends an unreleased
changelog entry. A visible scene/milestone requires a real tracked browser
PNG screenshot (8-bit RGB/RGBA, non-interlaced, as produced by the capture command), SHA-256 and caption; internal changes state why a new screenshot is
unnecessary. The guard checks paths, image chunk integrity, decoded scanline structure and metadata, not visual
authenticity. Capture genuine evidence, never invent a screenshot.

`npm test` checks release metadata and history locally. The existing design CI
also compares the exact event PR base/head version and changelog and the actual
changed paths relative to their merge base; missing Git history is a failure.
For a committed branch with the target base fetched:

```sh
npm run check:version -- --base "$(git rev-parse origin/main)" --head "$(git rev-parse HEAD)"
```

## Starter-room inspection (introduced in World 0.2.0)

The floating homestead module originated in Blender 4.3.2; v0.5.0 revises only
the front header alignment in Blender 5.2.2. It is an editable asset,
not a gameplay implementation. The [asset manifest](assets/manifests/floating-homestead.json)
pins source, generator and cold-export GLB digests, meter dimensions, seven
inspection/placement anchors and three conservative furniture proxies. The
starter viewer is at `/starter`; the original asset-pipeline proof remains at
`/`. Perspective orbit inspection is not an avatar-driven third-person mode.
God View is a true orthographic isometric projection, with smooth transition,
pan, quarter-turn rotation, zoom and restored orbit view. Keyboard, mouse and
multitouch are supported. The next playable slices target first-person movement/interaction,
collision and host-owned items and quests. Third-person/over-the-shoulder exploration,
character creation and rendered avatars are post-MVP.

![Starter room in actual perspective browser inspection](docs/images/starter-room-v0.2.0.png)
![Same authored module in actual orthographic God View](docs/images/starter-god-view-v0.2.0.png)
![Previous front header offset in World 0.4.1](docs/images/starter-header-before-v0.4.1.png)
![Corrected header and post alignment in World 0.5.0](docs/images/starter-header-v0.5.0.png)

*The two original captures show v0.2.0 historical art; the final pair compares the previous v0.4.1 header with the v0.5.0 correction.*

The authoring generator in `scripts/blender/generate-homestead.py` reflects
the same front-header alignment correction. If rerunning it, copy it to an
isolated scratch directory first: the generator writes a Blender source, GLB
and authoring render beside itself. The editable, approved source is the art
authority; cold export (not regenerating geometry) reproduces its exact GLB.
The canonical exporter is the SHA-256-pinned official Blender 5.2.2 LTS Linux x64
build. The [toolchain migration receipt](docs/design/blender-5-2-2-migration.md)
documents the repeated export and appearance comparison. Only this known
untextured scalar-PBR starter explicitly omits unused runtime UV attributes;
the editable .blend retains them and generic textured exports retain UVs.

Once the original source is committed through verified GitHub LFS and hydrated,
the normal qualification is:

```sh
npm ci --ignore-scripts
npm run build:fixture
npm run test:lfs
npm run build:starter
npm run test:starter-asset
npm test
npm run test:browser
npm run serve
```

For local preparation before remote LFS qualification, point
`WORLD_STARTER_BLEND` at the exact hydrated original file in private scratch.
The build rejects a pointer or digest mismatch. The single designated, digest-pinned runtime GLB in `assets/runtime/` is tracked
for downstream rendering; cold export must match it byte-for-byte. Never commit
transient generated GLBs, Blender backups, or an unverified remote LFS pointer. The actual GitHub
fixture upload/cold authenticated clone gate remains distinct from local LFS
proof. Capture additional genuine browser screenshots into *new* paths with
`npm run capture:starter -- --output docs/images/unique-name.png` (or add
`--god` before `--output`).


## Energy equipment inspection (World 0.3.0)

After the pinned fixture and starter builds, `npm run serve` serves the standalone
[/items](http://127.0.0.1:4173/items) inspection route. The six original asset
families represent five catalog items and one implied fixed outlet fixture, with
seven static visual variants. The closed and open-empty enclosure share one
canonical item ID and one editable source. All dimensions, anchors, hashes and
conservative proxy descriptors are in `assets/manifests/`; they are not host
collision simulation or a live electrical circuit. The separately qualified smart plug authored by the maintainer is documented below.

![Actual browser inspection of the first energy equipment asset](docs/images/wall-outlet-default-v0.3.0.png)
![Actual browser inspection of the open empty portable enclosure](docs/images/small-solar-enclosure-open-empty-v0.3.0.png)

The [structured changelog](docs/changelog.json) contains all seven genuine
captures. See the [asset workflow](docs/design/asset-production-workflow.md)
for exact source and export validation, including per-family UV policy.


### Original smart plug (World 0.4.0)

The maintainer's original Skydive-authored source is preserved byte for byte.
The inspection gallery now presents the smart plug as the canonical tutorial
item in two poses. The mounted view aligns the original `Outlet_mount` marker
to the existing symbolic upper wall outlet marker; the loose view rests on a
housing side with its prongs clear of the floor. Neither pose creates inventory
or claims socket engineering, electrical safety, or running physics.

![Actual mounted original smart plug in outlet context](docs/images/smart-plug-mounted-v0.4.0.png)
![Actual loose original smart plug](docs/images/smart-plug-loose-v0.4.0.png)

### Depth-conflict repair

The authored room surfaces and generated first-person doorway infill no longer overlap
at the reproduced bedroom jamb. The same geometry-first regression covers the other
five rooms, technical overview and all current item-gallery variants. See the
[depth audit contract](docs/qa/mvp-acceptance.md#depth-conflict-regression-gate).
The static captures illustrate the repair; real-camera movement and depth diagnostics
are the regression evidence.

![Actual v0.7.2 repaired doorway after mouse movement](docs/images/depth-doorway-oblique-v0.7.2.png)

### Interactive homestead and Pacific reveal

Explore all five familiar connected interiors before discovering the exterior. Aim
at an unobstructed nearby door and press **F** (or use the contextual touch/gamepad
action). Interior and exterior sliding leaves share their actual render/collision
pose. God View shows the connected interior without revealing the dock or ocean.

![Actual pre-reveal all-interior God View](docs/images/interior-god-v0.8.0.png)
![Actual closed garage door and contextual F reminder](docs/images/garage-door-closed-v0.8.0.png)

<details>
<summary>Exterior reveal screenshots (spoilers)</summary>

![Actual garage threshold after the deliberate F reveal](docs/images/garage-door-open-v0.8.0.png)
![Actual revealed Play dock and adaptive Pacific horizon](docs/images/adaptive-play-dock-v0.8.0.png)

World 0.8.1 broadens the irregular swell patches while retaining smaller wind chop
and the same amplitude, adaptive mesh budget, and all-phase foundation clearance.

![Actual v0.8.1 broad irregular ocean overview](docs/images/ocean-broad-swells-overview-v0.8.1.png)
![Actual v0.8.1 rotated dock horizon](docs/images/ocean-broad-swells-horizon-v0.8.1.png)

The same sliding leaf now remains visibly engaged in its open pocket. The actual
dock-side interaction and collision remain reversible.

![Actual open exterior sliding door from the dock](docs/images/dock-door-visible-open-v0.8.1.png)
![Actual same exterior door closed from the dock](docs/images/dock-door-visible-closed-v0.8.1.png)

</details>

The visual water surface adapts mesh density for desktop and compact screens, and
its wave envelope preserves clearance beneath the authored module foundations.
It is render-only ocean scenery, not marine or structural physics. See the
[layout and reveal contract](docs/design/modular-homestead-layout.md).

## npm distribution (maintainer-reviewed staging)

The public-scoped package is prepared for an explicitly approved staged release.
Repository merges do not themselves publish or stage a package. The first real
release and trusted publishing configuration are separate maintainer actions.

See the [npm release runbook](docs/design/npm-staged-release.md) for the exact
runtime-only archive, local qualification, immutable receipt, staged bootstrap,
OIDC-only workflow and owner approval boundaries. Do not move a consumer to a
registry version before its approved public archive and receipt have been
verified.
