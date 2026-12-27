# Embeddable World integration

Status: proposed design for DSPACE v3.3 or later, after the standalone
[floating homestead MVP](floating-homestead-mvp.md). This is not a shipped feature,
an additional MVP milestone, or authorization to publish a package or alter DSPACE.

## One game, multiple surfaces

World is a presentation package, not an application tied to one route. DSPACE can mount a
full immersive viewport at `/play`, and selectively mount a compact orthographic viewport
within an existing text-based quest page, item page or other host-controlled surface. The
quest example is a small scene that shows the physical objects and real progress of the quest
as the player performs its text-mode actions. An energy quest might show the host-approved
placement of the panel, battery or installed machinery as each step completes. Neither a
viewport's appearance nor a particular mesh establishes ownership, an unlock or a reward.

The full immersive MVP surface supports first-person exploration/interaction and toggleable
orthographic God View, retaining a smooth camera transition and the same logical player state.
It does not require a rendered avatar or rig. Over-the-shoulder third-person exploration and
inclusive avatar customization remain post-MVP goals. The current orbit camera is a useful
standalone asset-inspection mode, not the final player camera. The compact view uses a bounded, deliberately framed orthographic camera akin to a
small diorama; readable scale, stable bounds and optional focus on the selected object take
priority over walking or free movement. It is read-only by default, with the existing text
controls remaining the actionable interface. Camera changes do not change gameplay state.

## Package and mount boundary

DSPACE should eventually consume an exact compatible version of
`@democratizedspace/world` rather than copy its source or depend on an unpinned branch.
The package should provide an ESM renderer entry point, a documented host adapter contract
and known runtime assets (GLBs, required texture/material resources, manifest, license and
version metadata). Editable Blender sources remain in World with Git LFS and are not needed
at runtime. A candidate package must be built from a qualified immutable revision and
verified from the packed installation, including asset resolution at the consumer's base path.
Do not assume an npm registry publication exists: the package currently has `"private": true`,
and the private preview builds from an exact merged Git commit. For local development, a
pinned checkout and a local package link or file dependency can verify the same public API
before a publishing/distribution decision.

The component must not assume the route, pathname, global canvas, global document listeners,
DSPACE storage layout, a particular DSPACE framework or a single instance per page. The host
supplies a container, an explicit presentation mode and scene selection, and an adapter
bound to the current authoritative player/session context. For illustration, the following
is a shape to qualify, not a committed API:

```ts
const viewport = await mountWorld(container, {
  mode: 'quest-preview',
  scene: { questId, moduleInstanceId },
  host: readOnlyQuestAdapter
});
// The host may change the selected scene without remounting the game.
viewport.setScene(nextSelection);
// Route/component unmount, logout, or session change:
viewport.dispose();
```

A full viewport uses the same underlying renderer and a host-authorized command capability;
a compact quest viewport receives only the read capability it needs. The modes should share
asset lookup, entity projection and camera primitives, while independently containing camera
pose, selection, input focus, viewport size, lifecycle and rendering state. The actual API,
types and compatible schema versions must be agreed during integration rather than imposed
on the standalone MVP. Dynamic client-side loading lets a non-WebGL or server-rendered host
page remain functional without accessing browser globals during server rendering.

## Authoritative state, access and identity

DSPACE alone owns quest definitions, inventory, process scheduling, placement and persistence.
The host supplies an initial authorized snapshot and subsequent updates (with compatible
schema/version, revision ordering and resynchronization semantics). A subscription must
converge on the latest authoritative projection without a gap between initial snapshot
and updates. Ignore stale updates and resnapshot on a gap or incompatible revision; on
logout, account change or teardown, cancel the old subscription and invalidate pending
work. A late asset load or old session update must not restore a prior player's scene.

Text actions and immersive actions use the same host rules and canonical state. A full
viewport's typed gameplay intent goes through the existing host validation, permissions,
idempotency and persistence, and the renderer reflects the accepted update; asynchronous,
rejected or interrupted commands cannot grant a reward, mutate inventory or independently
advance a process. A read-only preview does not receive a mutation capability, and a camera,
hover, remount, visibility change or animation can never dispatch a gameplay command.
Use host-projected progress/timestamps for animation, not a separate process timer, save
file, inventory ledger or browser-local copy of quest state.

Resolve visuals through stable DSPACE catalog item IDs and explicit placed instance IDs
(and module instance IDs); retain the immutable asset revision and variant information from
the asset manifest. A visual variant is not a new item or inventory copy. Implied scenery or
machines with no catalog item ID need explicit World entity identity and documented canonical
references, not invented host item IDs. Tangible grants performed via text or immersion share
the same pending/resolved placement record and safe spawn rules defined by the MVP. Rendering
a quest summary, switching between surfaces or opening two viewports must not make duplicate
placement requests or rerun creation transactions; any unmaterialized object can remain a
pending placement in the host until the authorized placement workflow is ready. Render an
explicit placeholder for an absent visual mapping, without implying different mechanics.

The host controls which quest, module, instances and facts are visible, including progression
and narrative disclosure. The compact viewport consumes only an authorized projection and
must not use a broad private save, preload unrelated scene state or reveal locked/unowned
things as unlocked. Honor the future player-initiated ocean reveal: neither an automatic
quest camera, a preview model nor fallback image should reveal the wider setting before the
appropriate narrative gate. The renderer is not an authority for access control; validate
commands and state access in DSPACE regardless of UI. Do not expose credentials, private
data or ambient account state to WebGL resources or untrusted asset URLs. Use only the
release-qualified asset manifest and host-approved resource origins, and do not evaluate
arbitrary data as code.

## Lifecycle, performance and accessibility

The compact view is optional enhancement: text quest content and controls should load and
remain usable immediately, even when WebGL is absent, disabled, slow, lost or disallowed.
Show an accessible static illustration or descriptive placeholder with truthful host state,
not an indefinite loading overlay or a misleading simulated success. Retain accessible
labels and a text alternative independent of canvas content. Do not steal focus, scroll,
touch gestures, keyboard shortcuts or gamepad navigation from the text page. A passive
preview should not require input; any opt-in camera controls must be bounded and have
keyboard/touch equivalents. Respect reduced motion; snap camera transitions or render a
static current-state view as appropriate.

Mount only selected surfaces; lazy-load visible scenes and defer offscreen canvases. In the
compact orthographic mode, use modest pixel ratio, resolution, lighting and animation
budgets. Pause or render on demand when hidden or idle; limit simultaneous contexts with
measured desktop/mobile budgets and fall back gracefully under pressure. Share immutable
asset decoding/caching where safe, not session-specific state or mutable GPU objects with
ambiguous ownership. Reference-count shared resources or otherwise establish clear
ownership so disposing one viewport cannot break another.

On scene change, navigation, unmount, WebGL loss, logout or session switch, unsubscribe,
cancel superseded loads, remove instance-specific listeners and observers, stop animation
loops, and release renderer, GPU resources and asset references at the appropriate lifecycle
boundary. Repeated mounts/unmounts must not accumulate WebGL contexts or listeners, advance
game timers, reserve resources or mutate state. Context restoration resynchronizes from
the current host snapshot, rather than reconstructing gameplay from render state.

## Future integration acceptance

After the standalone MVP and separate v3.3 host integration are ready, qualify the packed
version and exact compatible host revision with synthetic tests and real browser journeys:

- Mount full view at `/play` and a mini view in a text quest page under its actual host
  route/base path, including direct navigation, nested paths, SSR/client hydration, reload
  and scene selection; verify both from the same package without route-specific forks.
- Complete a canonical text quest step and observe its authorized orthographic representation;
  complete an equivalent immersive step and observe the text UI/mini view update from the
  same host state. Verify canonical item IDs, stable instance/placement IDs, correct
  prerequisite/reward counts and persisted state on reload. Retry or duplicate events to
  confirm no duplicate grant or placement; reject prohibited intents without state changes.
- Exercise snapshot/update races, stale and missing revisions, incompatible schema, rejected
  commands and session switch while loading; confirm read-only mounts cannot dispatch
  gameplay intents (even when interacting with camera or loading and unloading).
- Display two compact viewports or a full and compact view of the same state concurrently.
  Change selection, camera mode and viewport size independently, dispose one, and verify the
  other still renders and synchronizes without shared mutable state or resource leaks.
- Test the compact overlay with real keyboard/touch, reduced motion, screen-reader text,
  narrow layouts, disabled/unavailable/lost WebGL and failure recovery. Verify existing text
  actions still work before/without loading the renderer; measure loading, frame/render
  costs, active contexts and memory across repeated mounts on supported desktop/mobile.
- Confirm host visibility and narrative gates for locked/unowned items, concealed scenes,
  pending placements and fallbacks. Use a missing-asset negative fixture and verify truthful
  placeholder behavior and no change to progress. No real player data in standalone tests.
- Verify the packed package, exact version and runtime assets/licenses;
  no editable .blend sources or credentials in distribution. Retain screenshots of actual
  quest-page and full-view implementations and exact test/build evidence when they exist.

These are future integration requirements, not a claim of existing playable behavior. Keep
the avatar migration, package publication, live deployment, and wider content coverage as
separate acceptance and approval decisions. A proposal, package version bump or merge does
not establish real DSPACE integration.
