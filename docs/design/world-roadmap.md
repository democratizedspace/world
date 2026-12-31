# World roadmap

World turns the existing DSPACE game into a place to live, learn and build. Begin
with a modest floating Pacific home, make its first quests genuinely playable,
then grow its computing, construction and exploration possibilities. This is an
order-of-work roadmap, not a release schedule. Future items are proposed until
their own design and acceptance criteria are reviewed; no dates or new game
rules are promised here.

## At a glance

| Milestone | What a player should be able to do | Gate before proceeding |
| --- | --- | --- |
| 1. Floating homestead MVP | Explore a furnished home, discover the ocean, use a real quest terminal and finish three canonical quests. | Prove the whole slice, not just the scene or a mock monitor. |
| 2. A computer that feels usable | Open the DSPACE homepage on the in-world monitor and navigate a small virtual operating system. | Accessible input, genuine quest state, persistent app/navigation behavior. |
| 3. Build, test and deploy | Learn actual DSPACE DevOps concepts through a simulated terminal and assemble an in-game Pi cluster. | Canonical prerequisites, reproducible command outcomes and isolated simulated services. |
| 4. A world within the world | Connect to a separately hosted playable DSPACE instance, enter its immersive world, then return to the outer home. | Explicit instance identity, isolated progress, a correct 2× child clock and resource budgets. |
| Parallel future tracks | Improve the home, expand its modules, deepen its art and interactions, and eventually explore other habitats. | Scope each feature independently; none silently enlarges the MVP. |

## 1. Floating homestead MVP

The [MVP design](floating-homestead-mvp.md) and
[acceptance matrix](../qa/mvp-acceptance.md) remain authoritative. The initial
setting is one habitable, modular home with a bedroom, common space, garage,
gardening and maintenance spaces, and a connected dock. The reveal is deliberate:
explore inside first, then open the exterior door to discover the Pacific.
The current bounded, visual wave and horizon baseline is sufficient for MVP;
seamless ocean-to-horizon rendering, swimming and dynamic marine physics are
later work. Keep first-person and orthographic God View on the same logical
body, with mouse/keyboard, touch and gamepad input. An avatar rig, character
creation and third-person camera are not MVP prerequisites.

The first playable vertical slice uses the exact canonical quest sequence,
not lookalike quests or a second reward system:

| Quest | In-world experience | Proof |
| --- | --- | --- |
| `welcome/howtodoquests` | Meet dChat in the garage, complete the existing dialogue (including the expert route), use the represented wall outlet/smart plug and `outlet-dWatt-1e3` where the canonical route requires it. | Quest result, consumed/granted quantities and physical tangible identities match the host; replay never duplicates rewards. |
| `energy/solar` | Learn the actual solar equipment and energy concepts; present real equipment and the host's authorized actions around the home. | Tutorial prerequisite, process outcomes and quest completion match the catalog; visible items correspond to host-owned identities. |
| `energy/charge-controller-setup` | Use the represented charge-controller equipment and follow the canonical assembly, configuration and charging verification sequence. | Solar prerequisite, resource reservation/collection and completion are correct; no arbitrary placement or shortcut grants. |

The [standalone quest authority contract](floating-homestead-mvp.md#standalone-quest-authority-contract)
provides pinned definitions, scoped intents, idempotent receipts, persisted
revision and process timing, and failure-closed save validation. Finish wiring
its real interactions to the workstation and physical props, with accessible
quest list, details, available/active/locked/completed states, switching quests,
focus handoff and reload. Prove all three quests through the visible interface,
including rejected actions, replay, cancel/pause/resume and persisted tangible
placement. Scenery and tooling are not free inventory; quantities such as energy
remain host abstractions. A real rendered monitor and canonical interactions are
the goal, not a static checklist or a fabricated completion screen.

The World package and DSPACE integration are related but distinct deliverables.
World v0.15.0 contains the upstream mount/dispose package boundary; the
[embeddable integration design](embeddable-world-integration.md) describes
how the DSPACE host should consume it. Qualifying the package alone does not
establish DSPACE integration. The initial v3.3-or-later target still needs
host-owned adapters, the same text/immersive state, and acceptance of immersive
and read-only orthographic mounts. The standalone fixture is not a production
save or proof of cross-interface parity.

## 2. The homestead computer

Make the existing furnished NUC-style workstation enjoyable and believable.
The planned visual polish includes a full-layout keyboard with numeric keypad,
legible key groups, restrained configurable RGB backlighting, and a right-hand
RGB mouse placed naturally next to it. These are authored, dimensioned original
models, not granted computing items. Preserve desk collision, meaningful
monitor interaction distance, mouse orientation/controls and realistic hand
reach when avatars are later introduced. Lighting should look intentional,
remain readable in daylight and have reduced-motion and low-cost alternatives.

Start with the in-world screen showing the DSPACE homepage and quest interface.
Build a small virtual operating system in a later milestone: an app launcher,
window/focus management and a handful of useful apps, starting with a Browser
and Terminal. Possible subsequent apps include a file viewer/editor and a
system/cluster monitor; select those only when the gameplay requires them.
The Browser initially opens approved in-game pages, including the familiar
DSPACE interface. It is not an unrestricted real-world network browser.
The Terminal is a local, deterministic simulation interface, not a real shell.

Match keyboard, pointer, touch and gamepad UI pathways; entering a screen must
release locomotion/look capture, leaving must restore the previous world view,
and modal dismissal must cancel held input. Preserve app state across ordinary
navigation and save only the explicitly modeled persistent state. No real OS,
account, external URL fetching, remote command execution or privileged browser
access is necessary to create this experience.

## 3. Diegetic computing, DevOps and a Pi cluster

Use the existing computing quest graph instead of inventing new requirements
for the starter three quests. The [recursive terminal design](recursive-dspace-terminal.md#canonical-grounding-and-unlock)
pins the real Linux and DevOps quest sequence and representative item/process
records. Recheck the live catalog revision when implementing a new slice.

- Teach the existing Linux command concepts through an interactive simulated
  filesystem and shell. Support only modeled commands and arguments; examples
  such as `pwd`, `ls`, `cd` and reading an in-game file have deterministic local
  effects. Unknown commands, external paths and requests outside the simulation
  fail safely and understandably.
- Make the source/build/test lesson meaningful: the player can navigate a
  versioned fictional workspace, inspect source, run a supported build/test
  operation, see accurate simulated success or failure and repair representative
  modeled issues. Build logs, test outcomes and artifact identity should come
  from the simulated state, never a prerecorded success animation. Use actual
  DSPACE concepts and commands where the corresponding lesson requires them.
- Represent the existing hardware planning, node preparation, SSD branch,
  Docker launch and k3s deployment activities with tangible Pi components and
  host-authorized process receipts. A later monitoring app can show real
  *simulation* health, not fabricated green checks. Do not invent a node count
  or derive installed/healthy capacity solely from a completion note.
- Deployment is simulated to the player's in-game cluster. No real SSH,
  kubectl, Docker daemon, GitHub workflows, network tunnel, real credential or
  external cluster is accessed. Keep terminal files, environment, commands,
  test runs, deployment artifacts and cluster lifecycle scoped and bounded to
  the game instance. A repeated/rejected operation must not grant duplicate
  items or bypass canonical costs, requirements or resource timing.

The initial quest terminal does not require a cluster. The cluster hosting
capability is a new post-MVP host behavior following the existing
`devops/k3s-deploy` progression and a validated installed/available hosting
setup; the exact availability predicate needs a follow-up design. The desktop
NUC remains the in-world client.

## 4. Full playable nested DSPACE

Eventually the Browser can connect to a full in-universe DSPACE instance hosted
on the assembled in-game Pis. The player can use that instance's real text
interface and enter its immersive `/play` environment from the monitor, then
return to the exact outer homestead. This is a genuine separate DSPACE
simulation, not a screenshot or a simplified minigame.

Qualify **one nested level first**, with two explicit simulation identities.
The child clock advances at 2× its immediate parent's authoritative elapsed
simulation time, without speeding up the parent or relying on render frames.
Each instance owns its own quest state, inventory, process queues, recipes,
reward receipts, avatar and placements. Entering, leaving, reloading or resetting
the child cannot mutate outer inventory; each instance's own text and immersive
views still share its authoritative state. Persist explicit clock anchors,
bound catch-up, prevent multiple-tab double-ticks and define pause/offline/host
unavailable policy before release. Returning restores the outer camera and
state; inactive renderers must dispose resources and input cleanly.

A potential later knowledge-transfer mechanic is a validated, versioned
blueprint/data-only plan, never automatic item or reward transfer. Exact transfer
semantics and deeper recursion remain open design decisions. See the
[recursive terminal design](recursive-dspace-terminal.md) for identity, clock,
security, catalog and lifecycle requirements. Measure memory, rendering cost,
input and time behavior on desktop and mobile before extending depth.

## Parallel future tracks

| Area | Proposed direction |
| --- | --- |
| Pacific exploration | Extend visually continuous water to the horizon without obvious chunk edges; add swimming with believable buoyancy, recovery and shoreline/dock interactions rather than treating water as an immediate failure plane. Simulated physics remains a separate design, not an engineering claim. |
| Raftshare | Fictional cooperative/open-standards modular construction and waterborne rentals, roughly 7 × 7 m rooms, ordered from an in-game device. Add a player-initiated arrival cinematic (overhead, propulsion, docking), then resource-authorized attachment, expansion and eventual disconnection with safe circulation, no stranded progression, reversible transitions and deliberate engineering-inspired interfaces. Keep the starter layout fixed for MVP; Raftshare is not inherently a villain. See [layout/reveal design](modular-homestead-layout.md). |
| Fabricated homes | Investigate parametric printed shell geometry, structural modules, wall cavities for wiring and plumbing, and staged construction affordances. Author dimensions, joints, cutaway details and process requirements with source-grounded rationale; distinguish visual plausibility from a certified marine/structural/electrical design. |
| Physical items and machines | Expand original Blender-to-GLB catalog one canonical item/process at a time. Real dimensions, anchor/pose, collision and visible input/output map to canonical IDs and instance identity; no duplicated quest engine. Qualify source, export, render and performance under the [asset workflow](asset-production-workflow.md). |
| Exploration and presentation | Add third-person/over-the-shoulder view, visible avatars with inclusive creation, smooth camera transitions, more deliberate onboarding and cinematic sequences. Consider optional path guidance and distinct future habitats, without hiding the actual host state or taking control from the player. |
| Rendering and accessibility | Measurable quality tiers: safe default, optional higher shadow/material/reflection effects, efficient mobile fallback, adjustable waves/labels and reduced motion; preserve legible UI and actual scene depth/collision. Apply specific techniques from the [rendering reference](rendering-techniques-reference.md) only with real before/after evidence and device budgets. |
| NPCs | Future token.place-backed character dialogue and helpful context-aware interactions, subject to a separately designed privacy, moderation, fallback and performance boundary. No NPC model output may silently grant items or progress, and NPCs are not required for the three-quest MVP. |
| VR | Explore WebXR/other suitable immersive interfaces when representative hardware is available and accessibility, comfort, locomotion and frame-time budgets can be tested. This is exploratory, not a committed release. |
| Beyond the starter home | Expand sustainable systems and destinations progressively toward orbital, lunar and Martian habitats while preserving the same canonical DSPACE progression. |

## How to read progress

The [structured changelog](../changelog.json) is the release history. This
roadmap is not evidence that work has shipped. Use the acceptance matrix and
exact source/asset/CI evidence to distinguish merged code, verified behavior,
preview and host integration. Each scoped feature should identify its canonical
state boundary, measured acceptance, device evidence and release/version policy
before implementation. Keep planned work here or in linked design proposals;
update the roadmap when decisions change rather than promising release dates.
