# World npm staged release

Package identity: `@democratizedspace/world`, public registry
https://registry.npmjs.org/, canonical source
https://github.com/democratizedspace/world. The renderer remains read-only
against a host-authorized projection; packaging does not change gameplay,
canonical inventory or DSPACE persistence.

## 1. Qualify source and archive without registry writes

Use a clean exact reviewed checkout. Keep the Node version in `.nvmrc` and npm
11.21.3 (bundled with Node 24.24.0) pinned for byte-reproducible packaging.

1. Review the source, version/changelog contract, exact PR checks and reviews.
   The complete natural Design and Asset push gates must be green on merged
   main before any staging action.
2. The ordinary Design push workflow qualifies a runtime-only archive from
   exact merged main. It creates two independent `npm pack --ignore-scripts`
   archives, compares compressed and member SHA-256/SHA-512 integrity, verifies
   each member against that exact Git source, rejects hidden gzip/tar metadata or
   nonzero padding, and installs the retained first
   archive into a fresh offline consumer with locked public dependencies.
   The consumer imports the inert ESM root, resolves CSS and package metadata,
   and verifies installed declaration/runtime/asset bytes. The existing
   package browser suite separately exercises actual ESM views and GLBs.
3. Retain the tarball, `npm-pack.json` and `release-receipt.json` together.
   The latter records source commit/tree, exact version, toolchain, digest,
   integrity and every member's SHA-256 and size. The literal member allowlist
   must match `package.json`; no globs, editable Blender sources, authoring
   fixtures, private saves, credentials or unrelated assets may enter it. Runtime
   dependencies are exact public registry packages with locked integrity; no
   unqualified transitive, optional, peer, executable or lifecycle surface.
4. For a local read-only reproduction, after installing pinned dependencies and
   passing the required repository checks:

   ```sh
   source_sha="$(git rev-parse HEAD)"
   version="$(node -p "require('./package.json').version")"
   python3 -B scripts/qualify-npm-release.py --source "$source_sha" --version "$version" \
     --output ".build/npm-release-$source_sha"
   ```

   The directory must not exist. Compare the resulting SHA-256 and integrity to
   the retained exact-main CI artifact. Do not stage from a PR/synthetic merge
   checkout or a dirty tree.

## 2. First package bootstrap (maintainer only)

This is separate from merging a source PR. Read current
[npm staged publishing instructions](https://docs.npmjs.com/staged-publishing/).
A first staging of a previously absent package can create a public
`0.0.0-stage` placeholder; the real tarball remains pending explicit approval.
Confirm public scope ownership and required 2FA first. The maintainer must
separately approve that placeholder action and the exact archive identity before
using their own authenticated npm session. Do not provide credentials to CI,
create a long-lived automation token, or invoke a direct publish.

For that individually authorized bootstrap, the maintainer uses the retained
exact archive with `npm stage publish <reviewed-archive.tgz> --access public
--ignore-scripts --registry https://registry.npmjs.org/ --fetch-retries=0`. Record the stage ID.
Inspect staged metadata and download the staged tarball using the maintainer's
session; compare its compressed SHA-256, SHA-512 integrity and member manifest
against the approved receipt. Only the maintainer approves the staged version
with 2FA. Verify the resulting public package/version and downloaded registry
archive against the same receipt before pinning a consumer. A local bootstrap
is not a trusted-publisher provenance claim.

## 3. Configure stage-only trusted publishing later

Use the official [trusted publisher documentation](https://docs.npmjs.com/trusted-publishers/).
After the first real approved package exists and a subsequent exact reviewed
release is ready to exercise the connection within npm's two-day initial
validation window, the maintainer configures:

- GitHub Actions, organization `democratizedspace`, repository `world`.
- Workflow filename `npm-stage.yml`, environment `world-npm-stage`.
- Require a protected GitHub environment limited to main and maintainer approval
  for the credential-bearing stage job; verify its rules before enabling npm
  trust. Do not create or configure these settings as part of this source PR.
- Allow stage-only; do not allow direct publishing or dist-tag management.
  Do not add a traditional npm token. Once trusted publishing is independently
  verified, the maintainer can separately opt into requiring 2FA and disallowing
  traditional tokens.

The workflow is manual only and binds immutable GitHub repository and owner IDs
(1511045917 and 111105866) and the maintainer actor ID 80668851. Its read-only
job requires the exact current main
SHA, stable package version, previously reviewed tarball SHA-256 and explicit
`STAGE_ONLY` confirmation; both Design and Asset natural main runs must be
successful on that source. It reproduces the exact archive before passing it
to the isolated environment-gated job. Only the latter receives OIDC
permission; it neither checks out source nor installs dependencies or runs
lifecycle scripts. It rejects all inherited npm configuration and alternate
credentials, requires GitHub-hosted OIDC capability, and uses fresh isolated
npm configuration and an empty prefix. The pinned npm CLI must obtain its
registry credential via OIDC; absent that exchange it has no credential to
fall back to. Provenance is explicitly required for this trusted stage. The exact
tarball SHA-256, size, SHA-512 and bounded member receipt are rechecked;
every actual tar member is independently parsed and matched to its receipt hash
and size before submission, without extracting or executing any member.
An existing real package must have a lower stable version. Main is checked
again immediately before submission; this reduces but cannot eliminate the race
with unrelated GitHub changes. The approved archive itself stays immutable. A
missing/placeholder-only package is intentionally rejected by this
workflow. The dispatch is a single attempt; reconcile an uncertain server
response against the stage list before considering a new approved dispatch. A
pending or previously released version must not be forced or restaged with a tag
workaround; the registry enforces stage/version uniqueness.
The workflow never approves the stage.

The maintainer again inspects/downloads the staged archive, compares exact
bytes, and approves individually using 2FA. For trusted publishing, verify the
public provenance attestation binds the package bytes to the intended public
repository and source/workflow after approval; do not infer provenance from a
successful local pack. A failed, duplicate or uncertain stage is not approval.
Only the verified released version can be handed to the separate DSPACE v3.3
consumer/Dependabot work. No automatic merge, tag, or deployment follows.
