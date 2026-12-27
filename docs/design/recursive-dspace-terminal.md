# Recursive DSPACE terminal (post-MVP)

Status: proposed future design, not part of standalone MVP acceptance or the
initial v3.3 host integration. No runtime implementation, release, real
infrastructure provisioning or credentials are authorized by this document.

## Diegetic progression

The starter homestead has a furnished NUC-style PC, monitor, keyboard and mouse.
Like the desk, these are scenery and a usable quest terminal, not free inventory
items, a canonical computing capability or a DSPACE server. The
[floating homestead MVP](floating-homestead-mvp.md) requires the initial quest
station to work without any infrastructure quest investment.

Later, the player builds a Sugarkube-inspired Raspberry Pi cluster through
DSPACE's existing infrastructure and DevOps progression. Their monitor can
then connect to a **full in-universe DSPACE instance hosted on those in-game
Pis**, including its text interface and its immersive `/play` route. A player
can enter the nested homestead from the monitor in the outer homestead, play
there, and return to the same outer world. The nested scene is another actual
World renderer with its own simulation instance, not just a screenshot, canned
animation, or simplified minigame. The visual fiction is that the starter NUC
remains the client while the built cluster provides hosting.

The intended nested simulation runs at twice the speed of its immediate parent.
It gives players a way to explore future technology, test designs and anticipate
build order before attempting the same work in their outer world. This mirrors
DSPACE's role in our own world: a simulation can teach us what to try without
manufacturing the physical outcome. The playable recursion makes that
relationship diegetic.

## Canonical grounding and unlock

The evidence below is pinned to DSPACE
[`f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282`](https://github.com/democratizedspace/dspace/tree/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282).
The names, IDs, dependencies and process outputs are existing catalog data.
The nested-instance capability is new proposed host-side behavior, not an
existing reward, quest, item or process. Recheck the catalog at implementation.

| Existing quest | Exact directly declared prerequisite | Proposed visual relation |
| --- | --- | --- |
| [Learn Basic Linux Commands](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/sysadmin/basic-commands.json) (`sysadmin/basic-commands`) | `welcome/howtodoquests` | Shell and command artifacts teach fundamentals. |
| [Plan Your Pi Cluster](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/devops/pi-cluster-hardware.json) (`devops/pi-cluster-hardware`) | `sysadmin/basic-commands` | Hardware planning and readiness records precede node preparation. |
| [Prepare the First Node](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/devops/prepare-first-node.json) (`devops/prepare-first-node`) | `devops/pi-cluster-hardware` | Node boot and preparation. |
| [Boot from SSD](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/devops/ssd-boot.json) (`devops/ssd-boot`) | `devops/prepare-first-node` | Parallel quest branch that exercises SSD migration and node assembly; not a declared prerequisite of the Docker or k3s quests. |
| [Launch DSPACE in Docker](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/devops/docker-compose.json) (`devops/docker-compose`) | `devops/prepare-first-node` | Existing deployment lesson includes launch, tunnel verification and recovery. |
| [Deploy with k3s](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/devops/k3s-deploy.json) (`devops/k3s-deploy`) | `devops/docker-compose` | Cluster deployment, health evidence and recovery; the finish dialogue says the cluster is ready for DSPACE workloads. |
| [Set Up Monitoring](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/quests/json/devops/monitoring.json) (`devops/monitoring`) | `devops/k3s-deploy` | Later observability may expose in-world service health; not proposed as an initial mandatory gate. |

The [process catalog](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/processes/base.json)
and [miscellaneous item catalog](https://github.com/democratizedspace/dspace/blob/f2ba0e95e7bfe17dcfea64f1c691c8fdafb88282/frontend/src/pages/inventory/json/items/misc.json)
already define the following representative state, independent of the 3D art:

- `assemble-pi-node` consumes the Raspberry Pi 5 board
  (`ce140453-c7ef-42c9-b9f9-38acfb4219cf`), M.2 PoE+ HAT
  (`926cd4e3-3704-423b-96d9-d3da0421b67a`), bootable 1TB SSD
  (`4af856b5-b5c1-494f-8037-9b6559785633`) and fan case
  (`231ad01a-fa78-46a7-a590-827bd0c84dec`) to create one Pi cluster node
  (`df7e94e2-76b9-4865-b843-2ec21feb258e`).
- `run-docker-compose` and `join-k3s-cluster` each require one Pi cluster
  node and create their respective completion notes
  (`706914bf-3a54-5dfc-86fd-4ee0504dbd88`,
  `0aa3fa16-e283-547b-921d-a2846487452c`). Neither note is a physical
  computer, a second node, or an existing nested-host service capability.

The proposed unlock is completion of `devops/k3s-deploy` under the canonical
host rules, plus a validated installed and available in-game hosting setup.
The existing quest narrative describes multiple Pis, while the current
process requires one Pi cluster node. Do not silently invent a node count,
change a quest prerequisite, infer a service-health guarantee from a note,
or grant extra hardware. A follow-up host design must define the exact
availability predicate (including any real in-game resource requirements)
and its compatibility with the prior quest graph before implementation.
The terminal can show a locked state and the canonical missing prerequisites;
being able to view the monitor or finish the starter tutorial is not the unlock.

## State, time and transfer

The [embeddable World integration design](embeddable-world-integration.md)
makes the same outer game available through text, `/play` and read-only
quest-page viewports. That is one state presented in several places; the nested
game is a **different simulation instance**, not another projection of the
outer save. Within each instance, its text and immersive views still share
that instance's authoritative game state.

A future host implementation must bind each simulation to an explicit instance
identity, parent identity, authenticated player and pinned schema/catalog
revision. All inventory, process queues, time, dialogue, rewards, avatar
appearance, placed object identities and persistence stay scoped to that
instance, even with repeated canonical item IDs. A child may begin from a
purpose-designed scenario or a read-only snapshot of its parent's starting
context, but a snapshot is not inventory ownership. Creating, restoring,
resetting, entering or leaving a child cannot execute an outer resource
transaction. World remains a renderer and submits instance-scoped intents to
the relevant authoritative DSPACE state adapter; it must not invent a second
rule engine.

The proposed clock is domain-relative: for an elapsed amount of authoritative
simulation time in a parent, its running child accrues twice that amount. One
hour in the parent is two hours in its child. Recursive application would
make a grandchild advance at 4× relative to the root (`2^depth`); cap and
maximum supported depth are design decisions to validate, not yet accepted
limits. Begin qualification with one nested level including a full immersive
renderer, then extend deeper only if clock semantics, playability and runtime
budgets permit it. Display level and relative clock rate, and avoid misleading
the player about real elapsed time or outer process timing.

Do not accelerate the root world simply because the nested view is opened.
Clock anchors, pause/host-unavailable policy, rate and accumulated elapsed time
must be explicit per instance and persist over reload. Backgrounding,
navigation, camera transitions or different render frame rates cannot create
extra ticks, rewards or elapsed-time credit. Bound catch-up work and make
resume/replay idempotent. Whether time continues while the cluster is unavailable,
the instance is unmounted, or the player is offline is an open gameplay policy;
use the same documented policy in text and immersive views. Do not multiply
wall-clock time from multiple tabs. Use monotonic progress within an active
interval and reconcile durable timestamps once at resume.

The proposed first transfer mechanism is a reviewed design or blueprint,
not an automatic outer reward. A player can preview technology or a build
inside the child, select a plan and deliberately return it to the parent
as a versioned, validated, data-only design. The parent may display a preview,
missing canonical requirements and a construction checklist. Actual unlock,
materials, resource cost, placement and process execution remain subject to
outer rules. Reject unknown IDs, schema mismatches, forbidden spoilers and
oversized or executable payloads; avoid duplicate transfers through a stable
receipt. No arbitrary script, credential, save replacement or inventory import.
This is a proposed interpretation of bringing knowledge back up a level;
the user has not yet approved exact blueprint representation or transfer
economics. Keeping nested progress separate also avoids a multiplier exploit.

## Immersive interaction and resource limits

Start with the physical monitor showing the nested full DSPACE interface and
an explicit action to enter its `/play`. The nested homestead can continue in a
focused view with a clear depth indicator and back action; the display may be
a render-to-texture or accessible host overlay instead of a literal browser
frame. The intended visual experience is a playable World scene within World,
whether viewed on the monitor or focused at full size. Returning restores
the parent's camera, location, terminal focus and progression. No new
outer quest start, NPC dialogue, item grant, or scene reveal is triggered by
entry or exit alone.

Reuse immutable decoded assets when safe, but isolate mutable scene and
simulation state. Avoid rendering every ancestor at full resolution: inactive
terminal displays can use static captures, throttled previews or a paused
render, with visibility-driven rendering and disposal. Budget active WebGL
contexts, memory, draw calls, simulation work, viewport resolution and
nesting depth; do not allow a live infinite feedback image or unbounded child
creation. Child unavailable/loading/error and WebGL loss have an accessible
text fallback and a retry/return path; resource failures never corrupt either
save. Follow current character/location spoiler rules in each instance;
opening the terminal before the outer reveal cannot expose hidden outer
geometry through an unrelated camera.

Keyboard, touch and controller navigation, focus ownership, screen-reader
labels, reduced motion, explicit back/exit, and text alternatives must survive
the nested boundary. A depth cap terminates further immersion with a clear
message while preserving the current instance's normal play and text
navigation.

All hosting, cluster state, addresses, logs, routes and process outcomes in
this feature are simulated game entities. No actual container launch, cluster
provisioning, remote shell, network tunnel, new service account, API key,
browser credential or external request should be caused by an in-game action.
Do not forward real host credentials into a nested view. Do not interpret
a canonical instructional quest command as an operational request.

## Proposed incremental acceptance (post-MVP only)

1. Preserve the base terminal and onboarding on a new save. Confirm it works
   before infrastructure completion and does not create computer inventory.
   Qualify the unlock against the exact canonical prerequisite/availability
   predicate, including locked, eligible, unavailable and recovery states.
2. Start one nested full DSPACE instance; exercise its text interface, then
   enter its actual immersive `/play` homestead through the outer monitor,
   interact and return. Confirm both presentations see the same child state,
   and the outer camera, player and resources remain intact.
3. Exercise deterministic 2× child time, parent/child pause and resume,
   backgrounding, reload, dual tabs, repeated entry, clock corrections and
   bounded catch-up. Confirm no root acceleration and no duplicate processes
   or rewards. If deeper recursion is allowed, qualify the agreed rate and
   depth cap explicitly, including a nested instance hosting its own game.
4. Validate one knowledge/design transfer, rejected or repeated transfers,
   schema drift, missing outer prerequisites and ordinary outer construction.
   Child progress must never bypass authorized outer progression.
5. Qualify resource budgets and fallback on target devices, accessibility,
   input focus, navigation and failure recovery. Pin the exact compatible
   host/renderer/catalog versions and use synthetic fixtures before integrated
   qualification. Capture actual browser screenshots/video of the nested
   immersive entry, play, return and relevant transfer; do not claim a playable
   nested system based on render-only evidence.

## Open decisions

- The exact host availability predicate, cluster capacity, servicing resources
  and how to represent uptime, power, persistence and recovery in gameplay.
- Child initial scenario and version compatibility with the parent's tech tree;
  whether independent or copied starting context is desirable.
- Offline, pause and failure clock semantics; whether 2× compounds at every
  deeper level and the eventual budget/depth ceiling.
- Blueprint versus journal/knowledge transfer, identity, validation and
  resource-cost semantics; root/child save migration and reset rules.
- Terminal rendering approach, viewport focus behavior, technical performance
  budget and accessible alternatives across supported input devices.

Keep these decisions out of the standalone MVP gate and the initial v3.3
embedding release unless separately scoped and approved.
