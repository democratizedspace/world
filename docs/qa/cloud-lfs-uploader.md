# Trusted cloud LFS object uploader

Status: proposed CI transport. **Local mock qualification is not a hosted GitHub LFS
proof.** Do not publish a pointer for any new source until its exact remote object
has been independently downloaded and verified.

## Purpose and boundaries

The editable Blender file remains the art authority. This workflow removes the
need to run the LFS object upload on a contributor's Mac when the authorized
cloud connector can create ordinary Git blobs but cannot authenticate a Git LFS
push. It does not commit Blender bytes, push Git refs, merge a PR, deploy World,
replace a source, or qualify arbitrary Blender code. It never starts Blender.

Only the immutable numeric owner account 80668851 (`futuroptimist`) in the exact
World repository (`democratizedspace/world`, ID 1511045917) can request a transfer.
The request is a newly created comment on an open, owner-created **issue** titled
`World LFS upload queue`, excluding PR comments and edits. The workflow's job
checks repository/actor/queue before running; the script independently checks the
trusted event/context, including sender, author, exact issue URL, default ref,
association and triggering actor. Keep the queue issue open only while this
workflow is needed. Close it to stop future requests; never use comments from a
different account, a fork, or a PR as instructions.

GitHub documents that
[`issue_comment` uses the default branch](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#issue_comment)
and that
[`GITHUB_TOKEN` is job-scoped](https://docs.github.com/en/actions/tutorials/authenticate-with-github_token).
The only write-capable job checks out the exact trusted event SHA on the fixed
repository, with LFS and persisted credentials disabled, using the pinned
official checkout action. It does not check out PR code, use a cache, evaluate
comment text as a shell command, install npm dependencies or use any persistent
secret. Job permissions are `contents: write`; all other scopes are none.
There is no PAT, additional repository setting, deploy key, custom credential
or manual browser login involved. The ephemeral Git credential helper serves
only the fixed HTTPS repository's LFS endpoint and never stores or prints the
secret to logs.

The
[Git blob REST endpoints](https://docs.github.com/en/rest/git/blobs?apiVersion=2022-11-28)
document content-addressed blobs and base64 retrieval. **They do not establish
that newly created, unreferenced blobs will be reachable by this runner's token,
nor that this token can upload to this repository's Git LFS endpoint.** The
bounded synthetic remote test below is the gate for those open questions.

## On-wire request

Only send rights-cleared, repository-intended, non-sensitive files. The
ordinary Git staging blobs are unreferenced content-addressed objects in a
public repository, not private storage. Their retention is controlled by
GitHub; do not rely on them for deletion, confidentiality, or indefinite
availability. Do not make a temporary public branch that commits raw art to
ordinary Git. Do not upload internal saves, credentials, metadata containing
personal data, or any other private material.

Create a Git blob for each consecutive chunk (512 KiB, last chunk may be
shorter) through the authorized repository connector's **base64** create-blob
operation. Recompute each expected Git SHA-1 over
`b"blob " + ASCII(decimal byte count) + b"\0" + chunk_bytes` and require the
connector receipt to match. Compute the whole file SHA-256 and count
independently. Submit one owner comment with exactly the first line
`@world-lfs-upload-v1` and then a JSON object:

```json
{"schema":1,"mode":"assets","objects":[{"path":"assets/blender/example.blend","oid":"<64 lowercase hex>","size":123,"chunks":[{"sha":"<40 lowercase hex>","size":123}]}]}
```

The example placeholders are not valid coordinates. Paths are identifiers only;
no event-supplied path is written to the checkout or used as a shell argument.
The format requires exact fields, sorted unique object paths, unique whole
OIDs, positive exact integer sizes, ordered full chunks, and lowercase hashes.
Unknown/duplicate JSON keys, unsupported values and commands, arbitrary paths,
URLs, symlinks, wrong actors and oversize requests fail closed. Bounds per
request: 8 files, 8 MiB per source, 16 MiB aggregate, at most 40 chunks,
512 KiB per chunk, 16 KiB comment, 128 KiB event. There is one active transfer
job at a time, one Git LFS transfer worker, bounded API/command timeouts and
an 8-minute job timeout. Do not enqueue concurrent comments; the platform's
concurrency group retains at most one pending run. A fresh request is necessary
after a failed/ambiguous run; do not blindly replay. These bounds limit a
single authorized request, not the account's overall monthly budget. Review
the repository owner's
[Git LFS storage/bandwidth usage](https://docs.github.com/en/billing/concepts/product-billing/git-lfs)
and stop on quota/rate errors rather than change billing or credentials.

The runner reads only GitHub's fixed same-repo blob endpoint (no redirects),
bounds and decodes base64, recomputes every Git SHA-1 and complete LFS
SHA-256/size, and validates actual Blender magic in raw/gzip/zstd inputs.
Compression checks read only a bounded prefix; they deliberately do not
assert that the file is loadable, safe to execute, or correctly modeled. Every
object is checked before any write. In fresh isolated Git repos with no local
refs or normal Git pushes, `git lfs push --object-id` submits only the listed
OIDs. The [LFS batch protocol](https://github.com/git-lfs/git-lfs/blob/main/docs/api/batch.md#successful-responses) omits uploads for already stored objects; the test
suite verifies a replay does not repeat object storage. A separate isolated
and initially empty LFS cache then hydrates every pointer and checks exact
size and SHA-256. Only a matching complete receipt is success; logs expose
validated paths/OIDs/sizes, not tokens, raw event/object contents, signed URLs
or raw remote error responses. All scratch data is discarded at job exit.
The job does not prevent unrelated concurrent owner Git ref changes; it never
performs a remote ref write itself.

## First hosted proof (only after the owner merges this workflow)

Use its single fixed harmless synthetic input, which is **not** a Blender
source:

```python
import hashlib, json
data = b"DSPACE World trusted LFS uploader synthetic transport proof v1\n"
blob = hashlib.sha1(b"blob " + str(len(data)).encode("ascii") + b"\0" + data).hexdigest()
oid = hashlib.sha256(data).hexdigest()
print(json.dumps({"schema":1,"mode":"proof","objects":[
    {"path":"synthetic/world-lfs-uploader-proof.bin","oid":oid,"size":len(data),
     "chunks":[{"sha":blob,"size":len(data)}]}]}, separators=(",",":")))
```

Create and verify only this Git blob via the authorized connector, then create
(or reuse) the exact owner queue issue and submit the command. Verify a
successful workflow for the newly merged default-branch commit; read its
receipt and independently fetch the synthetic LFS OID using a clean cache.
The fixed proof is also a prerequisite for every future asset request: the
runner first cold-downloads that fixture and validates its bytes before
uploading any actual sources. The maintainer must see a successful first
hosted receipt before authorizing a real art batch. If the Git blob fetch or
LFS token fails, report its fixed stop code and do not create a source pointer
or weaken permissions. Do not use a PAT or different host as a workaround.

Then, for each authorized art request, check the exact successful receipt
against the local source hashes and use an independent cold Git LFS client
verification before adding pointers through the normal PR workflow. Keep
source/GLB qualification, screenshots, version gates, full CI and human merge
separate. The existing local LFS test does not replace this hosted receipt.

## Offline tests

`python3 -B tests/lfs-uploader/test_uploader.py -v` is wrapped by normal
`npm test`. It uses Python standard library, Git LFS and zstd; a local HTTP
mock verifies API integrity, authorization and actual Git LFS upload/download
calls with fake credentials, never the real repository. It checks hostile
input rejection, credential scope, malformed/redirected blobs, actual raw and
compressed Blender header forms, proof-gate absence, multi-chunk hashes,
all-before-upload checks, separate cold caches, server-side deduplication and
sanitized CLI receipts. On trusted CI these tests use a synthetic local server
only, with read-only repository permissions. Passing them proves the uploader
contract locally, **not** that GitHub grants LFS access to the workflow token.
