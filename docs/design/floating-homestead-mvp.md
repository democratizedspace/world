# Floating homestead MVP

Status: proposed design for World and eventual DSPACE v3.3 or later. This is a design contract,
not a deployed feature or release acceptance result. Existing DSPACE text interfaces remain
available alongside World; existing avatar functionality remains until the separately qualified
post-MVP avatar migration.

## Vision and scope

World is a standalone, versioned Blender and Three.js package consumed by
[DSPACE](https://github.com/democratizedspace/dspace). It makes the same game playable in an
immersive environment, tentatively at `/play`. The goal is 1:1 gameplay parity: a player can
use either interface, switch freely, and continue the same inventory, quests and processes.
It does not create a parallel game economy,
quest system, inventory, or save format. DSPACE remains the authority for item, process and quest
definitions and their state.
The separate [embeddable World integration design](embeddable-world-integration.md) extends
this presentation contract to selectively mounted views such as a read-only orthographic
viewport in a text quest page; it does not expand the standalone MVP.

The standalone MVP uses first-person exploration and interaction, with toggleable orthographic
God View. The player has a logical position and collision representation, not a required rendered
character, rig, customization flow or visible hands/body. Third-person/over-the-shoulder exploration
and inclusive character creation remain post-MVP goals; they are not prerequisites for the three-quest
playable slice or its host-authoritative state contract.

The initial setting is a large modular floating homestead in the Pacific Ocean: an optimistic,
roughly 2040s solarpunk future in which energy is inexpensive and abundant. This is a fictional
setting, not a prediction or a certified marine engineering design. The architecture, furnishings
and activities should emerge naturally from the real technologies already represented by DSPACE
rather than from arbitrary science-fiction decoration. Energy abundance makes comfortable
homes, gardening, transport and maintenance plausible; it is not a free-resource cheat.
Generation, storage, consumption, prices and prerequisites still belong to DSPACE.

Long-term progression takes the player from an Earth home through sustainable resource systems
toward habitats in orbit, on the Moon and on Mars. The first release is deliberately a single
home and a single starting scenario, not an open-world ocean exploration game. Multiple
backstories and starting locations, high-end photorealistic characters, a full building catalog,
and additional habitats are incremental future work.

## Canon and source-grounded worldbuilding

The following links pin DSPACE source at
`f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282`. Treat these as design evidence, not a frozen dependency
version or permission to alter live quest data. Recheck the canonical catalog at integration time.

| Canonical evidence | World interpretation |
| --- | --- |
| [How to do quests](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/welcome/howtodoquests.json) | The player's garage and dChat's drone-delivered arrival are already in the tutorial. Keep the garage and honor the existing dialogue and learning goals. |
| [Solar](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/energy/solar.json), [portable solar panel](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/energy/portable-solar-panel.json), [energy tree](https://github.com/democratizedspace/dspace/tree/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/energy) | Solar collection, storage and energy literacy should be visible and interactable; they are the foundation for the setting's abundant energy. |
| [Hydroponic lettuce](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/hydroponics/lettuce.json), [hydroponics tree](https://github.com/democratizedspace/dspace/tree/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/hydroponics) | Gardening space and plants should resemble the actual equipment and cultivation activities represented in the catalog. |
| [Woodworking workbench](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/woodworking/workbench.json), [robotics tree](https://github.com/democratizedspace/dspace/tree/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/robotics) | Maintenance and garage furniture should support the existing hands-on skills and recognizable tools. |
| [Item catalog](https://github.com/democratizedspace/dspace/tree/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/inventory/json), [process definitions](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/processes/base.json) | Bind models and interactions to stable canonical IDs, not display names; actual availability, inputs, outputs and progress come from the host. |
| [Miscellaneous items](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/inventory/json/items/misc.json) | Verified portable solar panel (`02b32152-a7b2-458e-9643-7b754c722165`), 200 Wh battery pack (`cfe87611-623a-45b0-9243-422cd8a73a16`), sink (`799ace33-1336-46c0-904a-9f16778230f1`) and workbench (`af77fbf2-30bc-499c-a95c-5daa47a47509`) inform the initial asset families. The existing `solar-200Wh` and `outlet-dWatt-1e3` definitions represent generation and electricity acquisition, not arbitrary free-energy props. |
| [Hydroponics items](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/inventory/json/items/hydroponics.json) | The hydroponics kit (`92261497-d605-4db1-8710-953cf73d765c`) gives the garden a concrete model target. |
| [Continuous process design](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/docs/design/continuous-processes-aquarium-pilot-v3.2.md) | Future animated aquaria and maintenance can show continuous resource changes, including water evaporation and discrete top-off. That design is not proof of implemented gameplay. |
| [Model-rocketry quest tree](https://github.com/democratizedspace/dspace/tree/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/rocketry) | Preserve the fiction of travel to approved activity locations and existing educational intent. This design specifies only the travel experience, not rocket design or operation. |

For each newly modelled built-in entity, record its canonical ID, source revision and definition
link, scale, pivot, material/animation metadata and provenance. Generate an asset coverage report
from the canonical catalog plus the asset manifest, so new technologies become visible gaps rather
than arbitrary invented objects. Where a visual mapping is not designed, use an explicit
placeholder, never a substitute with different mechanics. The catalog does not automatically
supply a 3D mesh, and generated geometry still requires visual review.

Amazing is the existing fictional peer-to-peer, decentralized package-delivery system. Preserve
that premise without assuming a blockchain or changing its game economics.

## Onboarding and future avatar creation

The first-person MVP begins in the starting bedroom at the designated player spawn near the bed.
No character creator, rendered humanoid rig, customization or avatar migration is needed to start.
Returning players resume the host-authorized saved location and existing progress without resetting
the tutorial; standalone tests use synthetic state. A logical player collision representation is
required for navigation, but rendering a body is not.

### Character creation (post-MVP)

A later first load can present a character creator. The player chooses appearance, confirms one
character, then wakes in the starting home. Returning players resume their existing character
and saved location without restarting the tutorial. An appearance change is independent of item
ownership, quest rewards, skills and progression.

The later creator can start with a deliberately modest, original low-poly humanoid rig. Provide meaningful
variation of skin tones and ethnic appearances without caricatures, hair types/textures and styles,
body shapes and sizes, clothing and gender expression. Avoid forcing hairstyles, body shapes,
colors or clothing into gender-locked bundles. Support combinations and readable labels rather
than inferring an ethnicity or gender from a preset. Offer neutral defaults and equivalent choices
across input modes. Seek more detailed facial rigs, hair, clothing, skin and lighting over time,
with MetaHuman-like fidelity as a quality aspiration, not imported proprietary assets, a vendor
dependency or an MVP promise.

The existing [avatar page](https://democratized.space/profile/avatar) will eventually be replaced
by the integrated creator. Before that migration, inventory the actual PFP fields/options and
define an explicit versioned mapping, retaining legacy selections and any unmapped data. Validate
existing profiles, new profiles, partial/corrupt data, reload, export/import and rollback. Preserve
a compatible fallback until the new path is accepted. Never destroy a prior profile merely
because a 3D equivalent is not yet available. Standalone World uses synthetic fixtures only; the
host owns persistence and account permissions.

### Future narrative reveal (post-MVP)

After character creation, the player wakes in an ordinary, cozy room. Give them time to
acclimate and explore adjoining modules without revealing the larger setting in an opening
cinematic. The first ocean reveal is player-initiated: when the player opens the front door
or garage door, let the threshold view establish that the home is surrounded by ocean. A
future optional short cinematic may then pull back from that door to reveal the floating
homestead. Do not spoil the discovery with an earlier exterior or aerial establishing shot.

Apply spoiler-free framing to the future playable onboarding: starting camera, room/window
sightlines and player-facing text should not disclose the ocean before the threshold. An
ordinary static horizon view and accessible text at the door can communicate the discovery
without a cinematic. Skipping the cinematic or using reduced motion reaches the same state
without mutating host gameplay progress. The canonical garage tutorial and dChat dialogue
remain independent: neither the cinematic nor its skip is a new quest prerequisite.

This is a future narrative/cinematics beat, not an additional MVP acceptance requirement.
It does not change current starter inspection art or its controls, character creation or quest
mechanics; it also does not hide technical design documentation or changelog evidence. See
the [visual asset production workflow](asset-production-workflow.md#future-cinematics-post-mvp)
for authoring and acceptance guidance.

## Starting homestead

The starter home is already built. It is not a claim that the player has fabricated its entire
foundation or acquired all the represented item capabilities. Distinguish furnished scenery
from owned items and installed machines that the player may use or move.

| Module | Initial purpose |
| --- | --- |
| Sleeping quarters | A bed, spawn point and private dressing/character view. |
| Common living space | A welcoming living/dining area, a place to rest, explain the setting and interact with ordinary objects. |
| Garage | Canonical tutorial location for dChat, storage and general household hands-on tasks. |
| Gardening | Outdoor or sheltered plants, planters and hydroponics suitable for the game’s existing growing quests. |
| Maintenance | Weather-sheltered work surface, tools and hardware-related activities distinct from casual living. |
| Shared dock and paths | Accessible circulation and a connection point for future visiting modules. |

Modules share a buoyant foundation and clearly connected walkable routes. Establish consistent
meter-scale dimensions, local origins, dock/interface connection points, door clearances and
collision volumes. The art direction uses realistic PBR materials and lighting: timber, metal,
glass, fabric and greenery, warm interior light, and an unobstructed Pacific horizon. The
foundation and modules are intentionally very stable in the fiction: autonomous sensors and
active hydraulic actuators would compensate for wave perturbations. Actual suspension dynamics
and control are post-MVP lore/design only, not simulated or engineering-validated. The living deck
and all module connections stay fixed while the visual ocean moves.
For the MVP, surrounding ocean, a visible horizon, pronounced but bounded visual waves and comprehensible
deck-relative movement are sufficient. The [modular homestead layout](modular-homestead-layout.md)
provides a technical blockout; don't simulate or prescribe a real offshore structure, hydraulic controller or
ocean safety system. Reduced-motion settings should keep navigation comfortable.

A future building system lets players buy/build, place, connect and expand modules only through
believable prerequisites in the existing item/process/quest tech tree. A module being visually
available is not authorization to acquire it. Proposed recipes, prerequisites and resource costs
require host-side design and validation; no arbitrary unlock or real-world engineering claim.
Demonstrate one representative placed item in the MVP before generalizing to all buildings.

## Raftshare mobility

A fictional 2040s company, **Raftshare**, rents approximately 7 × 7 m floating modules that steer
themselves and can be ordered from an in-game smartphone-like device. This is a mobile
waterborne room rather than a land vehicle. Players can eventually request a rental, select an
eligible destination, see a module arrive at the dock, board, travel and return it. The concept
connects existing mentions of driving, EVs and traveling to appropriate hobbyist model-rocketry
locations to the floating-home setting without losing their educational purpose.

The transport concept should not silently retcon existing quest IDs, alter completion status or
give free travel. Audit each actual quest and its prerequisites before adapting prose or
interactions; keep existing progression compatible. An EV-related lesson may be contextualized
through electric mobility, energy accounting and charging, not a new game economy. The starter
experience can show a dock and a nonfunctional or fixture-backed phone UI; real rental mechanics,
navigation and broader destination content are subsequent scoped work. No real-world autonomous
navigation, vehicle control, launch control or operational guidance is required.

## Interaction and state boundaries

World renders a projection of DSPACE state and sends typed intents to a host adapter.

- A catalog entity has a stable ID and type (item, process, quest); a placed instance has its own
  stable ID and module-relative transform. The same asset can render many instances.
- A module definition has a version, connector slots, bounds, collision proxies and supported
  placements. A module instance has its own identity and transform. The authoritative host
  validates ownership, availability, placement and resource transactions.
- World receives snapshots or state updates from the host and submits explicit actions, such as
  place/move item, interact, initiate an existing process or select an existing quest dialogue
  choice. A rejected or interrupted action changes no host state. Preview and camera movements
  never consume resources. Do not invent a parallel storage ledger in Three.js or localStorage.
- Animation represents actual authoritative process state. Render clock, frame rate, camera
  switching, browser suspension and reload must not advance or reset a process. Durable timing,
  inventory changes and idempotence remain host responsibilities.
- Default to first-person exploration, movement and inspection/action targeting in the MVP, with
  a toggleable orthographic isometric God View for overview/placement. The current Orbit
  inspection mode remains an interim technical art viewer, not a substitute for player movement.
  Camera transitions preserve the same logical player position and heading, interaction context,
  host progress and placed instances; returning to first person does not teleport the player or
  reset the view. Use a walkable collision representation and prevent clipping through walls,
  floors or fixtures. No visible avatar is necessary. Post-MVP, over-the-shoulder third-person
  exploration can use the same player state and camera/interaction boundaries.
- Keyboard/mouse, touch (including pinch), and gamepad should be first-class; preserve predictable
  axis inversion options, keyboard focus, reduced motion and accessible text alternatives for
  interactions. Entering or leaving monitor UI must not leave movement/look input stuck. The
  existing text-based DSPACE routes remain usable.
- Isolated browser development uses deterministic synthetic host fixtures. Production integration
  uses a versioned package and contract with compatible schema versions, error fallback,
  backwards-compatible save handling and separately verified release QA.

### Bounded connected locomotion prototype

The first locomotion slice enters `/explore/` through the Play link on the existing
`/homestead/` technical inspection. It composes the same six authored GLBs at their manifest
origins. Static square-expanded proxies and the body-safe union of room interiors and matched
connector corridors derive from actual floor, wall posts, door jambs, furnishing and raised
threshold geometry. Unmatched edges are not traversable; the body cannot fall into the ocean.
Movement is a bounded logical controller, not a general rigid-body or structural solver. Player-view
wall/ceiling/window/door infill is temporary prototype scenery, not a canonical item or source-asset
edit. Before the deliberate exterior action, ocean, dock and flotation/exterior foundation
meshes are not rendered. God View shows the **whole connected familiar interior** (bedroom,
common, garage, garden and maintenance), not a room discovery or fog-of-war mechanic. Every
paired connection has a reversible sliding leaf, initially open inside and closed at the
garage-to-dock portal. Exact port width and authored threshold/lintel heights determine the
leaf's metre-scale geometry. The same moving leaf pose drives body collision; obstruction
stops opening or safely reopens a closing leaf, including reduced-motion transitions.
In first person, gaze at an unobstructed nearby portal to see `Open door [F]` or `Close door [F]`
and interact by F, the contextual button, touch or the standard gamepad action. No context
prompt or interaction from God View, out of range, or through walls. Q/E remain unassigned;
future leaning or UI cycling is a possible post-MVP input design, not implemented or committed.
Only deliberately opening the garage exterior door reveals the dock and ocean; closing it
again does not erase the learned setting. The full revealed God View retains camera and player
pose when switching. This is
non-cinematic exploration, not final narrative onboarding.

WASD with free-cursor drag by default, explicit optional mouse lock (Escape releases) and keyboard look, simultaneous
on-screen touch movement/look pads, and standard gamepad axes with radial deadzone use the same
logical displacement/look controller. Input ceases on focus loss, cancellation, disconnection or
exit; interrupted gamepad inputs require a neutral sample before resuming. God View remains a
separate toggle, preserving exact position/heading and reduced-motion behavior across changes.
Keyboard, touch and gamepad tests cover the actual browser and virtual Gamepad API; physical
controller hardware verification remains separate. The existing `/starter`, `/homestead/` and
`/items` remain technical inspection surfaces. No jump, avatar, quest, host integration, actual
monitor operation or dynamic item physics is introduced. Local reload resets the synthetic spawn,
not a canonical player save.

### Future third-person camera transition (post-MVP)

The eventual camera system supports first-person, over-the-shoulder third-person and a separate
orthographic God View. In third person, scrolling the mouse wheel changes the camera distance
behind the player; zooming fully inward transitions seamlessly to first person (inspired by
Guild Wars 2), and scrolling outward reversibly brings the camera back to the over-the-shoulder
view. A wall or obstacle may shorten third-person camera distance temporarily; that collision
response alone must not switch modes. Only deliberate zoom input reaching the minimum desired
camera distance triggers first person, not a collision-clamped actual distance. Use synchronized, interruptible easing for position, orientation, distance and field of view
so a camera does not reach its position while its attitude is still settling. The player position,
heading and host interaction state remain continuous. God View is a distinct toggle, not the far
end of the third-person zoom range. Design equivalent touch and gamepad gestures and reduced-motion
behavior later. This is future camera behavior, not an MVP locomotion, avatar or transition gate.

## Starter quest station and multi-quest vertical slice

The initial module includes an approachable desk, monitor, compact NUC-style computer,
keyboard and mouse. The monitor is the first immersive quest terminal; dChat still serves
the canonical tutorial in the garage. These furnishing models do not confer inventory
ownership or new capabilities. Interacting with the screen opens the same quest interface
and host actions available in text mode, with accessible keyboard/touch/controller paths.
Preserve camera and selection on close; never require physical cursor precision for a
game action.
The [post-MVP recursive DSPACE terminal design](recursive-dspace-terminal.md) explores a
separately unlocked, in-game Pi-hosted full DSPACE instance, including immersive
`/play`; the starter quest terminal does not grant hosting or create a separate save.

The MVP must complete the real `welcome/howtodoquests` quest, including ordinary dialogue,
item grants, the existing smart-plug process `outlet-dWatt-1e3`, host prerequisite checks,
and the final canonical reward; the existing expert route must remain available. Currency
and energy stay abstract; tangible grants such as the smart plug receive a validated
physical placement. The source-cited starting follow-up sequence is `energy/solar`
(whose prerequisite is the tutorial) and [`energy/charge-controller-setup`](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/energy/charge-controller-setup.json)
(whose prerequisite is solar). These are in-game interactions only; they are not
real-world electrical instructions. Confirm the exact quest manifests and prerequisites
again at integration time; no unlock shortcuts or invented rewards.

The quest list supports available, active, locked and completed states, details, switching
between quests without losing progress, and reload. Exercise multiple quest records in
the standalone fixture and verify the available set against the real host at integration.
As the room fills, validate each new tangible output against the existing floor/fixture
occupancy before rendering; preserve it across reload and switching interfaces. Add
screenshots of the workstation, starter room and visible item placements to README
as their actual browser implementations land.

### Standalone quest authority contract

The bounded standalone host is separate from the renderer and from a DSPACE
save. It pins the three quest definitions, six process definitions and fifteen
item UUIDs to [DSPACE source `f8f458d`](https://github.com/democratizedspace/dspace/tree/f8f458d70e5c156cd6b6c0d8418025067a4e6afd).
The six exact source blobs also match the reviewed later v3.3 revision
[`a7f55f6`](https://github.com/democratizedspace/dspace/tree/a7f55f6d2aba65c101315ece08a0803945e8260b).
Use the local read-only provenance verifier against an authorized DSPACE Git
checkout; it fails on changed source bytes or unreviewed semantic fields.
There is no network fetch or implied authority to modify the source catalog.

`web/standalone-host/host.mjs` implements a versioned standalone-only boundary:
`createStandaloneQuestHost({session, store, now})` exposes `snapshot()` and
`dispatch(intent)`. An intent includes the exact contract, explicit session,
request ID, expected revision, action type and source-specific fields. Quest
start/choose and process start require the actual authorized canonical choice;
process collect/cancel/pause/resume identify a host-owned run and work even if
quest navigation has changed. The generic DSPACE process controls already
support finite pause/resume, finish and cancel; the standalone host captures
these without extending the six canonical processes or enabling QA cheats.

The host serializes accepted mutations and request receipts in one storage
transaction. A retried identical intent returns its original immutable receipt
plus the latest authoritative projection; a conflicting reused ID, stale
revision, wrong session, unknown action, incomplete prerequisite or duplicate
claim cannot grant/consume twice. The projection is not the receipt and may be
newer on replay. Rejected valid intents retain the same outcome on retry. The
bounded 4096-receipt session refuses new intents when full rather than erase
replay protection. Unsupported or corrupt stored records fail closed, without
silently resetting the save. This is a local synthetic trust boundary, not
account authentication or authorization for production data.

Quantities use exact integer millionths for canonical fractional costs. Process
start reserves consumed tangible identities, cancel restores those same IDs,
and explicit collection consumes reservations and grants outputs once. The
host clock owns elapsed time, pause and readiness; camera, renderer clock,
visibility, a read-only snapshot and reload do not advance or collect anything.
Tangible inventory has unique stable **pending** instance identities; there are
no inferred locations, collision bodies, fabricated abstract meshes or new
placement gates in this increment. The separate placement integration must
resolve pending identities without duplicating grants or changing host rules.

The memory transaction store enables deterministic synthetic tests. The
standalone IndexedDB adapter uses a separate explicit session namespace and
one record transaction for state plus receipt; it is not DSPACE's IndexedDB
schema. Real Chromium tests qualify standalone IndexedDB durability and cross-tab
transactions independently of the renderer. Monitor and physical placement
wiring remain separate acceptance gates. Do not deploy or publish a package
based on standalone synthetic storage evidence alone.

## Physical output spawning and collision semantics

Default tangible created items have a concrete location in the home, including items created
while using the text-only UI. A host mutation must create the resource exactly once and record
a stable identity plus a pending or resolved placement, never manufacture another inventory
copy when Three.js loads. Existing stack-based inventory may need an instance/batch mapping at
the integration boundary. Abstract currency, measurements, notes and other nonphysical items
retain their canonical quantities and receive an explicit appropriate presentation instead of
inventing fictitious physical volume. No gameplay resource is lost if its mesh or world is
not loaded.

For a tangible output, choose a deterministic legal spawn location, normally a free floor
region in the appropriate room. Record deterministic ordering for simultaneous outputs, with
stable IDs separating two copies of the same item. Before the player sees the newly loaded
viewport, materialize applicable collision bodies and run a bounded settling pass in the
module-local simulation frame: drop the item into the selected region, let it settle, validate
support/no penetration against surrounding geometry and bounds, and only then present the
result. A bounded failure or full floor uses an explicit safe staging surface/overflow
placement or pending-placement state, never clip through geometry, silently destroy an item
or require an arbitrary new gameplay prerequisite. Text-only users can continue using their
inventory; reconcile pending placement on next immersive load. Persist the accepted placement
once through the host and preserve it across reloads. Re-entering a scene must not rerun a
creation transaction or scatter previously placed belongings.

Select a browser-compatible physics implementation (in-house or third-party with compatible
licensing) only after validating constraints on low-end devices. Use consistent simplified
collision shapes independent of render mesh detail. Installed fixtures, walls, floor and a
mounted sink are static collision bodies; bumping them does not move them. Movable loose items
use dynamic bodies; intended animation and permitted constrained motion use appropriate
kinematic or other explicitly designed bodies. A catalog item such as the sink can have
different materialized states (uninstalled movable object versus installed fixed fixture), not
different game item IDs solely to support rendering. Host-authorized placement and removal
are deliberate actions, not incidental collisions. Runtime physics is presentation and
placement candidate generation, not an alternate source of inventory, quest or process truth.

Qualification includes one output produced through each interface, both resolving to the
same host-owned state; duplicate/load/retry cases, two identical items, an occupied landing
spot, impossible placement and reload, floor/object intersection checks and a static sink
that remains unchanged under contact. A browser test must verify the first rendered frame
does not show a clipping or falling-through-floor transient. Validate performance and
failure recovery separately from visual quality.

## Critical path: editable Blender → GLB → Three.js

Choose **GLB (binary glTF)** as the runtime interchange format, not OBJ. It can carry geometry,
PBR materials, texture images, skinning and animation clips together. Blender `.blend` files are
the editable art authority; GLBs are versioned, reproducible outputs. Do not treat an exported
mesh as the only editable source. Separate texture files are appropriate when reuse, compression
or caching wins justify them; declare every external dependency and verify a cold load.

Proposed source layout, not yet implemented:

```text
assets/
  blender/             # reusable original asset/module .blend sources
  textures/            # original shared maps where needed
  manifests/           # IDs, provenance and export metadata
  exported/            # reproducibly generated runtime GLB artifacts (policy below)
src/                   # future Three.js renderer and typed host adapter
scripts/               # pinned headless export and validation tools
docs/design/           # reviewable design docs and machine-readable index
tests/                 # unit, export and browser compatibility fixtures
```

Use one editable scene per module or reusable asset family, with an optional master assembly scene
for artist previews and checking connections. Use reusable collections and named roots rather
than a monolithic exported world. Export each asset/module separately and compose them at runtime.
Use meters, agreed up/forward axes, applied transforms, local anchor and pivot conventions;
document coordinate conversion once rather than fixing every model ad hoc. Track collision
proxies and clip names deliberately; material parameters should survive export. Export with a
pinned Blender version and options, a stable source hash and manifest entry; validate geometry
bounds, transforms, references, animation and visible appearance. Track source texture paths
relative to the project or pack originals into the blend; reject missing resources and pointer-only
inputs. No copyrighted third-party models or textures are copied. Generate original assets,
procedural materials and textures; record author/tool, provenance and license. Use only assets
whose rights permit intended MIT distribution; licensing unknowns block inclusion.

Git remains suitable for text and initial small fixtures. Adopt Git LFS for editable binary
`.blend` sources before the first sizable asset commit, with repository-level
`.gitattributes` (e.g. `*.blend filter=lfs diff=lfs merge=lfs -text`). Ordinary Git contains
the LFS pointer; the binary lives in GitHub's managed LFS object storage, hydrated to the same
checkout path using ordinary GitHub authentication. Track original sources, not .blend backup
files, caches or scratch work. Do not use LFS to hide missing source or bypass storage limits.
GitHub warns above 50 MiB and blocks regular Git files above 100 MiB
([limits](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github));
LFS version storage and download usage are metered
([billing](https://docs.github.com/en/billing/concepts/product-billing/git-lfs)).
Avoid fetching large art in docs-only CI; explicitly hydrate assets in asset pipeline tests.
Choose a reproducible generated-GLB policy (checked-in small fixtures, versioned package/release
artifacts or LFS for large binaries) before committing substantial outputs. Do not introduce a
second world-assets repository unless independent release cadence or measured scale merits it.

Visual sessions may use Blender directly or Skydive. Begin from a verified local checkout and
working branch; explicitly show the shared agent guide to a visual tool if it does not load
repository instructions automatically. Review changes visually, save original editable source,
then use deterministic background exports and browser checks. Do not mutate main from a visual
session or leave an interactive tool executing between discrete tasks.

## Incremental delivery and acceptance

1. **Design foundation (this PR).** Markdown design, machine-readable document index, validator,
   negative fixtures and PR CI. A design is not implementation evidence.
2. **Asset round trip.** Create one original small asset with an editable .blend, a reproducible
   pinned GLB export and a minimal Three.js browser fixture. Cold-clone/hydrate source, reopen it,
   export, load it and check dimensions, pivot, material, animation and resource references.
   Proof uses a real browser and visible render; no placeholder export or bypassed large-file check.
3. **Modular scene.** Build a bedroom, living space, garage, gardening and maintenance layout
   connected to shared paths and dock; representative fixtures remain stable through camera changes
   and reload. Establish initial performance budgets on desktop/mobile and screenshot coverage.
4. **First-person locomotion and interaction.** Spawn at the designated bedroom point near the
   bed with no avatar or creator dependency; navigate the connected rooms with a collision
   representation, inspect fixtures and operate the desk UI. Toggle smoothly to orthographic
   God View and back to the same player location/heading, with reduced-motion fallback. Verify
   keyboard/mouse, touch and controller input, focus handoff at the monitor, wall/floor/fixture
   collision, reload/resume and no progress reset or duplicate item placement from camera/input
   changes. No existing player data modified by the standalone fixture.
5. **Interactive vertical slice.** Map representative existing item/process/quest IDs to a
   visual action and synthetic state. Demonstrate a placed object or solar setup, an actual
   process-state animation, and a quest interaction with one authoritative transition, no
   duplication, and unchanged progress across camera transitions and reload. Verify text and 3D
   output creation converge on one stable placement, settled before presentation, and static
   installed fixtures remain immovable. Expand only after
   this contract is proven. Complete the canonical `welcome/howtodoquests`, `energy/solar` and
   `energy/charge-controller-setup` vertical slice; creator/rig/third-person work is not a gate.
6. **Separate DSPACE integration.** After preceding release prerequisites, consume an exact
   version of World from DSPACE, exercise the actual host state and original text-based routes,
   keep the post-MVP avatar migration separate and check compatibility across the full /play surface
   and selectively mounted text-page viewports, accessibility, offline/reload, resource
   accounting and rollback. See the separate embeddable integration acceptance design above.
   Do not replace the existing avatar until the later migration is accepted. That migration is
   not an MVP or initial World integration prerequisite. Version target remains v3.3 or later.

Keep tested source/asset hashes, commands, browser evidence and limitations near acceptance
records. Never treat a model rendering, a unit test, or a merge as proof of integrated live
behavior. No production deployment or real-world marine or rocketry engineering is implied.

## Open design decisions

- Initial home footprint, module interfaces, visual wave motion and camera framing; start with
  modular proportions and test them with a simple mockup before elaborate details.
- First-person controller, viewpoint and collision geometry, input focus and camera transitions.
- Post-MVP: character data schema, legacy-avatar mapping, exact rig, third-person camera and
  accessible customization controls.
- Canonical host adapter methods, placement persistence and conflict/rejection handling.
- Export pinned Blender version, material handling, GLB size budgets and artifact storage policy.
- Raftshare rental costs, destinations and quest-by-quest adaptation; decide minimum visible
  representation for the MVP separately from full travel mechanics.
- Initial energy scenario and progression through the existing resource graph; cheap energy must
  coexist with meaningful conservation, resource costs, and the continuous-process pilot.
