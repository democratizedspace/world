# Embeddable World integration

Status: upstream read-only renderer package contract and local packed-consumer
qualification candidate. DSPACE v3.3 integration, gameplay commands, distribution,
registry publication, and deployment remain separate and unapproved by this document.
The standalone [floating homestead MVP](floating-homestead-mvp.md) continues to
use its own route adapter; the reusable renderer is not a new game-state authority.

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
Do not assume an npm registry publication exists: the package metadata prepares a public-scoped
archive, while the private preview still builds from an exact merged Git source. The separate
[npm staged release runbook](npm-staged-release.md) requires an exact archive and maintainer
approval before any registry version can be consumed. For local development, a pinned checkout
and a local package link or file dependency can verify the same public API.

The package entry is the named ESM export `mountWorld`, with accompanying
TypeScript declarations. Importing it creates no DOM, subscription, GPU, timer,
listener, storage access or asset request. Three.js is imported lazily only after
the authorized projection needs a renderer. Qualification uses an exact local tarball
installed in a fresh consumer; it never implies an npm publication.

```ts
import { mountWorld } from '@democratizedspace/world';

const viewport = mountWorld(container, readOnlyQuestAdapter, {
  mode: 'quest-preview', // or 'immersive-preview'
  scene: { questId: 'welcome/howtodoquests' },
  signal: routeAbortController.signal,
});
const outcome = await viewport.ready; // 'active' | 'fallback'
// A selection change is visual only and replaces the subscription generation.
viewport.setScene({ questId: 'energy/solar' });
// Always dispose on component/route teardown or logout.
viewport.dispose();
```

The host adapter is deliberately read-only in both modes:
`subscribe(onSnapshot, selection): () => void`. It atomically registers the
callback and emits its first full snapshot synchronously. Every later snapshot
is complete, not a partial diff. The renderer neither expects nor invokes any
command, storage, save, grant, placement, identity or database API. The host must
bind the subscription to the selected quest and its own authorized player/session.
It adds an opaque, mount-scoped `sessionId`, rotated on reset/import/logout or
principal change, and a positive integer `revision` increasing within that
session. Neither identifier is exposed in DOM or storage. Duplicate/older
revisions are ignored, and retired session IDs do not re-enter. A malformed
envelope or unsupported schema closes that subscription generation and displays
fallback; the host can explicitly select again. There is no replay of an old save.
Complete newer snapshots can safely cross revision gaps.

The supported initial quest IDs are `welcome/howtodoquests`, `energy/solar`,
and `energy/charge-controller-setup`. Schema v1 accepts only the selected
`questId`, status (`locked`, `available`, `active`, or `completed`),
optional dialogue step ID (not rendered here), and positive host-authorized
item counts with exact canonical item/asset IDs and explicit
`placement: 'unresolved'`. Unknown mappings produce a text fallback. The compact
view frames one authorized example in a passive orthographic view; the
optional selection `itemId` chooses it. It is not a placed physical item, a
quest-completion animation, or evidence of a durable inventory transaction.

An immersive preview additionally needs explicit
`scene: { homesteadAllowed: true, revealOcean: boolean, openDoors: string[] }`.
Door IDs are the exact connected-layout pairs (for example
`bedroom:rear-door~common:south`); no arbitrary resources or scene paths are
accepted. Only these authorized projections control doors and the ocean reveal.
Local spectator locomotion, jump, cameras, settings and touch are presentation,
not commands. On doorway/narrative revocation the spectator returns to the safe
spawn when needed rather than overriding host-owned geometry. The existing
standalone route uses the very same immersive runtime with its separate existing
page input and local prototype door/reveal behavior. The standalone quest/inventory
host remains outside the distributed package.

A full gameplay viewport may eventually use a separately reviewed host-authorized
command capability. That is intentionally absent in this first renderer boundary;
canonical progression, processed receipts, placement identities and game
transactions remain DSPACE's responsibility.

The packed artifact's explicit files list includes only the ESM modules,
declarations, scoped stylesheet, qualified runtime GLBs, manifests, package metadata and licenses
(plus npm's README). Each GLB is resolved relative to the module URL, verified
against the expected SHA-256 and required to be self-contained. No arbitrary
host resolver or absolute root asset path is needed. Deploy the exact installed
artifact and its pinned dependencies on the consumer's permitted origin, with
standard ESM/bundler resolution and relative script/stylesheet/asset support (see the nested
packed-consumer qualification fixture). Do not expose a raw private save or serve
the source checkout as a substitute for the packed artifact. The current local tarball
must be pinned by immutable Git source and artifact integrity before DSPACE adopts it;
registry consumption requires the separately approved and verified public release.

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

Mount only selected surfaces; compact views defer loading and GPU creation until visible (where IntersectionObserver is available). In the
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

These are future host/gameplay integration requirements, not a claim of DSPACE integration. The upstream package fixture qualifies the narrower read-only mounts; the ordinary standalone browser and asset gates remain required. Keep
the avatar migration, package publication, live deployment, and wider content coverage as
separate acceptance and approval decisions. A proposal, package version bump or merge does
not establish real DSPACE integration.
