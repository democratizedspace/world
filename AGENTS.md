# World contributor and agent guide

World is the Blender/Three.js presentation package for DSPACE. Read the
[floating homestead design](docs/design/floating-homestead-mvp.md) before making changes that
affect its architecture, worldbuilding, asset format or gameplay integration.

## Repository and validation

- Use a clean working branch, verify the actual repository and base commit, and preserve other
  contributors' changes. Use your own verified commit identity; never invent or overwrite it.
- Make small, reviewable changes. Run `npm test` and `git diff --check` before requesting a PR
  review. The same tests run in CI. Add focused regression tests for new contracts. Maintain the
  [MVP acceptance matrix](docs/qa/mvp-acceptance.md) as behavior lands and qualify measured
  coverage with `bash tests/node-coverage/run.sh`; never lower the baseline silently or
  count unmeasured browser/Blender behavior as covered.
- Keep design Markdown in `docs/design/` and register each document in `docs/design/index.json`.
  Missing or malformed index entries, missing documents or unregistered Markdown fail validation.
- Do not claim a build, asset round trip, integration, release or deployment passed without actual
  scope-specific evidence. Do not merge, deploy, change credentials or weaken checks without
  the maintainer's separate authorization.

## Blender and browser assets

- Original editable `.blend` sources are the art authority. GLB is the reproducible runtime
  artifact; preserve source files, texture provenance, material assignments, rig and animation
  names, dimensions, origins and entity mapping. Use only original or rights-cleared assets.
- Verify the expected branch and input asset before editing. With repository LFS tracking,
  check that the needed binary is hydrated and not an LFS pointer. Never edit a pointer as
  though it were a Blender file. Avoid staging Blender backup files or generated caches.
- Use module/asset-family Blender sources and a modular Three.js composition. Pin the export
  toolchain and verify a cold import, dimensions, pivots, materials, clip names and browser
  rendering. Don't recreate exported files by hand if a deterministic exporter is available.
- Run the depth-conflict geometry audit and real browser suite for authored geometry, module
  composition or camera changes. Fix exposed coincident/near-coincident surfaces; do not
  silence conflicts with mesh-name allowlists or loosen depth precision thresholds.
- Preserve canonical DSPACE entity IDs and per-instance identity. World renders state and sends
  intents; DSPACE owns rules, inventory, process timing, quests and persistence.
- Use `npm run build:fixture`, `npm run test:lfs`, and `npm run test:browser` for the first asset pipeline proof. The local LFS round trip does not establish a GitHub upload; verify a cold authenticated clone before committing real art.
- Use synthetic fixtures for standalone testing; no credentials, private saves, metadata or
  production mutations. Keep versioned integration and avatar migration separate from art
  iterations.

For a visual-tool session, explicitly provide this guide if automatic discovery is not
documented. Ask the tool to review the local checkout and exact asset, make a bounded visual
change, save the source on a separate working branch and show the result; keep commits, export
qualification and publication as deliberate subsequent steps.

## Versioned milestones

One minor World version increase per new feature, patch for fixes. Keep
`package.json` and both root lockfile version fields identical. Add a structured
[unreleased changelog entry](docs/changelog.json) for each release-relevant change;
visible milestones require genuine captured screenshots and captions with verified
bytes, while internal work records a reason for no new screenshot. Finalize an
unreleased entry only with its actual merged PR receipt and UTC merge timestamp.
Never fabricate a date or retroactive version. The design CI validates the exact
PR target base/head and changed path policy; do not weaken the guard or add
an exemption for runtime/assets.
