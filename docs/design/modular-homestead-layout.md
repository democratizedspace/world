# Modular homestead layout

Status: technical cutaway layout and visual environment prototype for the
[floating homestead MVP](floating-homestead-mvp.md). The surrounding ocean belongs to
the environment MVP. The Play prototype uses a deliberate interactive garage doorway action; the polished
narrative reveal and any cinematic remain separate work, not an additional MVP acceptance gate.

## Layout and source contract

The existing bedroom receives only a narrow front header alignment correction;
all other mesh geometry, port locations and placement anchors are unchanged. Five adjacent locations are
original authored scenery in one editable Blender 5.2.2 family:
common living room, garage, garden, maintenance and dock. Each collection is arranged
for editing in the design assembly, then cold-exported as its own GLB with the module
root at local origin. The browser composes the original bedroom and five independent
GLBs from the [layout manifest](../../assets/manifests/homestead-layout.json).
No asset is a new canonical inventory item. Furnishings here are visual blockouts; the
existing [energy equipment gallery](asset-production-workflow.md) remains separate.
Future host-provided item instances must use their canonical asset IDs and
placed-instance IDs, not the module scenery identifiers.

Every nominal deck measures 7.32 × 6.12 m with floor surface Y=0.125 m in runtime
glTF Y-up coordinates. Blender is metres with Z-up; conversion is (X, Z, -Y).
Root translation is local to authoring placement; renderer applies the manifest
origin exactly once. Modular ports are named empty objects at matching deck-edge
coordinates with opposite normals, 1.48 m declared width and floor-level landing
panels. The common room south landing extends 0.37 m toward the original bedroom
door threshold to meet the starter's existing exterior deck without changing its threshold. Actual mesh bounds and named marker coordinates, graph reachability,
no overlapping nominal decks and matching port pairs are verified by tests.

| From | To |
| --- | --- |
| Bedroom rear door | Common room south |
| Common east | Garage west |
| Common west | Garden east |
| Common north | Maintenance south |
| Garage east | Dock west |

All connections in the MVP are fixed. Later, optional modules may disconnect,
but the gameplay-critical core must remain connected: a future topology change
must preserve access to essential progression locations and systems before it
can be accepted. The actual core membership and disconnect rules will be
defined with gameplay integration; this blockout introduces neither moving
modules nor a disconnect mechanic.

The room shell is intentionally cutaway for technical inspection. Dimensions,
openings and fixture placement are a blockout for later walkability and collision
review, not validated accessible door geometry, an occupied-floor solve, or
structural/marine engineering. The slight bedroom threshold height step and
future solid player-facing walls/doors need later player-collision qualification.
The simple locations establish the architectural and scale relationship before
additional detailed art, physical item placement, first-person locomotion and quests.
A rendered avatar is not a prerequisite for the MVP.

## Visual Pacific setting

A single browser-only, indexed ocean surface spans 1,800 m, with fine central
cells and smoothly coarsened outer cells: desktop 86,528 triangles, compact/mobile
56,448 triangles. Shared grid edges eliminate duplicate seams, overlap and T junctions.
A common world-space shader uses visual-only displacement bounded at 0.22 m, with
a smooth radial fade to the stationary horizon rather than a visible square seam.
The ocean is not baked into any modular asset. The visual wave amplitude near
actual transformed module bounds is smoothly damped (conservative full-cell
diagonal guard) so every overlapping interpolated triangle preserves at least
20 mm clearance below the lowest authored underside at every phase. This is
render-only clearance, not water clipping, a geometry exception, or buoyancy. Three independently advected, rotated value-noise scales combine broad, spatially coherent swell patches (approximately 3.85–4.65 m lattice scale expressed through the coordinate transform), one-metre ripples, and shorter wind chop. Continuous field normals avoid exposing the regular triangle grid; the unchanged amplitude envelope and geometry budget bound every phase. Calm mode
sets displacement and moving-crest shading to zero; the ocean level and all connected deck
poses remain fixed. No buoyancy, hydraulic simulation, real marine
design or gameplay movement is simulated. The view provides a static fallback
when reduced motion is requested, a pause toggle and stopped animation while
the tab is hidden. The existing inspection fixtures and starter room remain
available, with only the header correction above. Technical layout inspection deliberately displays the
setting and is labelled as a spoiler-bearing development view.

The Play prototype now keeps the interior overview independent of dock, external
foundations and ocean disclosure: God View shows all five familiar interiors
before disclosure, and deliberately opening the garage exterior door reveals the
dock and ocean. Interacting with interior doors or switching cameras cannot reveal
the surroundings. A 44 mm sliding leaf nose remains visible in the open aperture; the same solid pose feeds swept collision and leaves the central passage clear. Technical Homestead inspection remains explicitly spoiler-bearing.
Honor the [embeddable integration design](embeddable-world-integration.md) for scoped
host-authorized projections. Cinematic playback remains post-MVP. No lore
condition or camera control modifies quests, resources or state.

### Future Raftshare arrival cinematic (post-MVP)

After the player has discovered the Pacific setting and chosen to order a
fictional [Raftshare rental module](floating-homestead-mvp.md#raftshare-mobility),
a short optional sequence could start from a bird's-eye view of the homestead
and incoming autonomous module, cut underwater to its propellers, then show
its docking connection seating against the homestead in the spirit of an
orbital docking shot. This is a visual storytelling concept, not a specification
for real marine navigation, propulsion or docking. The player chooses whether
to watch or skip; reduced-motion alternatives reach the same host-authoritative
state, with no early ocean reveal or separate cinematic progression. The MVP
retains its fixed module layout; no animation or autonomous docking mechanics
are introduced here.

## Reproduce and qualify

The original source path, generator and exporter SHA-256s, runtime hashes and
mesh/triangle counts are recorded in the manifest. All five independent GLBs
are explicitly opted into guarded unused-UV omission for this scalar-only PBR
family; the generic textured exporter remains unchanged. The exporter rejects
unqualified material graphs, image resources and unexpected nodes and never
saves back into the authoring source. Source generation is an editable authoring
recipe, not a promise of identical regenerated .blend serialization. Normal
qualification cold-opens the exact saved source, exports all five local-root
modules twice in independent Blender 5.2.2 processes and byte-compares each
against the approved tracked GLB. Source is checked again after each cold pass.

Run the usual exact package, asset and browser checks after Git LFS hydration:
`npm test`, `npm run build:homestead-layout`, `npm run build:fixture`,
`npm run build:starter` and `npm run test:browser`. Use the explicit capture
command `npm run capture:homestead -- --output docs/images/unique.png` or the
`--dock` flag to record real browser results rather than images of unrelated
asset mockups. Verify GitHub LFS upload/hydration separately before publication.
This is inspection evidence only, not integration, gameplay, collision or
deployment qualification.
