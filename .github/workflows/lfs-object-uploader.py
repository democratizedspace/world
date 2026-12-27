"""Trusted default-branch object-only uploader. Neither source files nor refs are written."""
import base64
import binascii
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import select
import shlex
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

REPO = "democratizedspace/world"
REPO_ID = 1511045917
OWNER = "futuroptimist"
OWNER_ID = 80668851
QUEUE_TITLE = "World LFS upload queue"
PREFIX = "@world-lfs-upload-v1\n"
API = "https://api.github.com"
REMOTE = "https://github.com/democratizedspace/world.git"
CHUNK = 512 * 1024
MAX_OBJECT = 8 * 1024 * 1024
MAX_TOTAL = 16 * 1024 * 1024
MAX_CHUNKS = 40
MAX_OBJECTS = 8
MAX_COMMENT = 16_384
MAX_EVENT = 128 * 1024
MAX_BLOB_RESPONSE = CHUNK * 2 + 4096
FIXTURE_PATH = "synthetic/world-lfs-uploader-proof.bin"
FIXTURE = b"DSPACE World trusted LFS uploader synthetic transport proof v1\n"
FIXTURE_OID = hashlib.sha256(FIXTURE).hexdigest()
SHA1 = re.compile(r"[0-9a-f]{40}\Z")
SHA256 = re.compile(r"[0-9a-f]{64}\Z")
SOURCE_PATH = re.compile(r"assets/blender/[a-z0-9][a-z0-9_-]{0,79}\.blend\Z")


class Rejected(Exception):
    """Only known, fixed diagnostic codes are logged."""


def require(condition, code):
    if not condition:
        raise Rejected(code)


def no_duplicates(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, "duplicate-json-key")
        result[key] = value
    return result


def invalid_constant(_):
    raise Rejected("non-finite-json")


def parse_json(raw):
    try:
        return json.loads(raw, object_pairs_hook=no_duplicates, parse_constant=invalid_constant)
    except (ValueError, UnicodeError, RecursionError):
        raise Rejected("invalid-json") from None


def fields(value, names):
    return type(value) is dict and set(value) == set(names)


def matches(pattern, value):
    return type(value) is str and pattern.fullmatch(value) is not None


def owner(value):
    return type(value) is dict and type(value.get("id")) is int and value["id"] == OWNER_ID and value.get("login") == OWNER


def event_manifest(event, context):
    require(context.get("GITHUB_EVENT_NAME") == "issue_comment" and
            context.get("GITHUB_REPOSITORY") == REPO and
            context.get("GITHUB_REPOSITORY_ID") == str(REPO_ID) and
            context.get("GITHUB_ACTOR") == OWNER and
            context.get("GITHUB_ACTOR_ID") == str(OWNER_ID) and
            context.get("GITHUB_TRIGGERING_ACTOR") == OWNER and
            context.get("GITHUB_REF") == "refs/heads/main" and
            matches(SHA1, context.get("GITHUB_SHA")), "untrusted-workflow-context")
    require(type(event) is dict and event.get("action") == "created", "untrusted-event")
    repo = event.get("repository")
    require(type(repo) is dict and type(repo.get("id")) is int and repo["id"] == REPO_ID and
            repo.get("full_name") == REPO and repo.get("default_branch") == "main", "wrong-repository")
    require(owner(event.get("sender")), "wrong-actor")
    issue, comment = event.get("issue"), event.get("comment")
    require(type(issue) is dict and owner(issue.get("user")) and
            "pull_request" not in issue and issue.get("title") == QUEUE_TITLE and
            issue.get("state") == "open" and not issue.get("locked") and
            type(issue.get("number")) is int and issue["number"] > 0 and
            issue.get("url") == f"{API}/repos/{REPO}/issues/{issue['number']}", "wrong-queue")
    require(type(comment) is dict and owner(comment.get("user")) and
            comment.get("author_association") in ("OWNER", "MEMBER") and
            type(comment.get("id")) is int and comment["id"] > 0 and
            comment.get("issue_url") == issue["url"], "wrong-comment-owner")
    body = comment.get("body")
    require(type(body) is str and len(body.encode("utf-8")) <= MAX_COMMENT and
            body.startswith(PREFIX), "invalid-command")
    return validate_manifest(parse_json(body[len(PREFIX):]))


def validate_manifest(manifest):
    require(fields(manifest, ("schema", "mode", "objects")) and
            type(manifest["schema"]) is int and manifest["schema"] == 1 and
            manifest["mode"] in ("proof", "assets"), "invalid-manifest-schema")
    objects = manifest["objects"]
    require(type(objects) is list and 1 <= len(objects) <= MAX_OBJECTS, "object-count-limit")
    total = count = 0
    seen_paths, seen_oids = set(), set()
    for obj in objects:
        require(fields(obj, ("path", "oid", "size", "chunks")), "invalid-object-fields")
        path, oid, size, chunks = obj["path"], obj["oid"], obj["size"], obj["chunks"]
        require(matches(SHA256, oid) and type(size) is int and 1 <= size <= MAX_OBJECT, "invalid-object-identity")
        if manifest["mode"] == "proof":
            require(len(objects) == 1 and path == FIXTURE_PATH and oid == FIXTURE_OID and size == len(FIXTURE),
                    "wrong-proof-fixture")
        else:
            require(matches(SOURCE_PATH, path) and oid != FIXTURE_OID and size >= 12, "invalid-source-path")
        require(path not in seen_paths and oid not in seen_oids, "duplicate-object")
        seen_paths.add(path)
        seen_oids.add(oid)
        require(type(chunks) is list and len(chunks) == (size + CHUNK - 1) // CHUNK, "invalid-chunk-count")
        for index, chunk in enumerate(chunks):
            expected = min(CHUNK, size - index * CHUNK)
            require(fields(chunk, ("sha", "size")) and matches(SHA1, chunk["sha"]) and
                    type(chunk["size"]) is int and chunk["size"] == expected, "invalid-chunk")
        total += size
        count += len(chunks)
    require(total <= MAX_TOTAL and count <= MAX_CHUNKS, "request-budget-limit")
    require([o["path"] for o in objects] == sorted(seen_paths), "unsorted-objects")
    return manifest


def git_blob_sha(data):
    return hashlib.sha1(b"blob " + str(len(data)).encode("ascii") + b"\0" + data).hexdigest()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def fetch_blob(chunk, token):
    # Fixed repository and validated hexadecimal coordinate: no user URLs.
    require(matches(SHA1, chunk["sha"]), "invalid-blob-sha")
    url = f"{API}/repos/{REPO}/git/blobs/{chunk['sha']}"
    req = urllib.request.Request(url, headers={"Accept": "application/vnd.github+json",
        "Authorization": f"Bearer {token}", "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "World-LFS-uploader/1"})
    try:
        with urllib.request.build_opener(NoRedirect()).open(req, timeout=15) as response:
            require(response.status == 200, "blob-http-status")
            raw = response.read(MAX_BLOB_RESPONSE + 1)
    except (urllib.error.URLError, TimeoutError, OSError):
        raise Rejected("blob-api-unavailable") from None
    require(len(raw) <= MAX_BLOB_RESPONSE, "blob-response-limit")
    result = parse_json(raw)
    require(type(result) is dict and result.get("sha") == chunk["sha"] and
            type(result.get("size")) is int and result["size"] == chunk["size"] and
            result.get("encoding") == "base64" and type(result.get("content")) is str, "blob-response-contract")
    try:
        encoded = result["content"].replace("\n", "").replace("\r", "")
        data = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error):
        raise Rejected("invalid-blob-base64") from None
    require(len(data) == chunk["size"] and git_blob_sha(data) == chunk["sha"], "git-blob-hash-mismatch")
    return data


def clean_env(home):
    return {"PATH": os.environ["PATH"], "HOME": str(home), "XDG_CONFIG_HOME": str(home),
            "LANG": "C.UTF-8", "LC_ALL": "C.UTF-8", "GIT_CONFIG_NOSYSTEM": "1",
            "GIT_CONFIG_GLOBAL": "/dev/null", "GIT_TERMINAL_PROMPT": "0"}


def zstd_header(path, home):
    # Bounded prefix only; no Blender execution or full decompression.
    try:
        p = subprocess.Popen(["zstd", "-d", "-c", "--memory=64MB", "--", str(path)],
                             stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=clean_env(home))
    except OSError:
        raise Rejected("zstd-unavailable") from None
    try:
        deadline = time.monotonic() + 5
        result = b""
        while len(result) < 32:
            remaining = deadline - time.monotonic()
            require(remaining > 0 and select.select([p.stdout], [], [], remaining)[0], "zstd-header-timeout")
            part = os.read(p.stdout.fileno(), 32 - len(result))
            if not part:
                break
            result += part
        return result
    finally:
        p.kill()
        p.wait(timeout=5)
        p.stdout.close()


def validate_blender_header(path, home):
    with path.open("rb") as source:
        prefix = source.read(32)
    if prefix.startswith(b"\x28\xb5\x2f\xfd"):
        prefix = zstd_header(path, home)
    elif prefix.startswith(b"\x1f\x8b"):
        try:
            with gzip.open(path, "rb") as source:
                prefix = source.read(32)
        except (OSError, EOFError):
            raise Rejected("invalid-gzip-header") from None
    # Actual Blender 4.x and 5.x file headers differ; this is only a magic
    # smoke check, not an assertion that the complete source is loadable.
    require(len(prefix) >= 12 and prefix.startswith(b"BLENDER") and
            (re.match(rb"BLENDER[-_][vV][0-9]{3}", prefix) or
             re.match(rb"BLENDER[0-9]{2}[-_][0-9]{2}[vV][0-9]{4}", prefix)),
            "invalid-blender-header")


def assemble(obj, destination, token, mode, home):
    digest = hashlib.sha256()
    with destination.open("xb") as output:
        for chunk in obj["chunks"]:
            data = fetch_blob(chunk, token)
            output.write(data)
            digest.update(data)
    require(destination.stat().st_size == obj["size"] and digest.hexdigest() == obj["oid"], "lfs-object-hash-mismatch")
    if mode == "proof":
        require(destination.read_bytes() == FIXTURE, "wrong-proof-fixture")
    else:
        validate_blender_header(destination, home)


def credential_helper(path):
    # The helper never stores credentials or sends them to any other host.
    # The URL is a module constant, not event data. Tests patch it in-process.
    parsed = urllib.parse.urlsplit(REMOTE)
    allowed_path = parsed.path.lstrip("/")
    script = """#!/usr/bin/env python3
import os, sys
from urllib.parse import unquote
values = dict(line.rstrip('\\n').split('=', 1) for line in sys.stdin if '=' in line)
if len(sys.argv) == 2 and sys.argv[1] == 'get':
    path = unquote(values.get('path', '')).lstrip('/')
    if (values.get('protocol') == SCHEME and values.get('host') == HOST and
            not any(piece in ('.', '..') for piece in path.split('/')) and
            (path in REPO_PATHS or any(path == p + '/info/lfs' or path.startswith(p + '/info/lfs/') for p in REPO_PATHS))):
        token = os.environ.get('WORLD_LFS_TOKEN', '')
        if token and '\\n' not in token and '\\r' not in token:
            print('username=x-access-token')
            print('password=' + token)
            print()
"""
    constants = f"SCHEME = {parsed.scheme!r}\nHOST = {parsed.netloc!r}\nREPO_PATHS = {tuple({allowed_path, allowed_path.removesuffix('.git')})!r}\n"
    path.write_text(script.replace("import os, sys\n", "import os, sys\n" + constants))
    path.chmod(0o700)


def run_git(repo, env, args, code, *, pointer=None, output=None):
    try:
        result = subprocess.run(["git", "-C", str(repo), *args], input=pointer,
            stdout=output if output is not None else subprocess.PIPE,
            stderr=subprocess.DEVNULL, env=env, timeout=90, check=False)
    except (OSError, subprocess.TimeoutExpired):
        raise Rejected(code) from None
    require(result.returncode == 0, code)
    return result.stdout


def new_repo(root, name, token):
    repo, home = root / name, root / (name + "-home")
    repo.mkdir()
    home.mkdir()
    helper = home / "credential-helper"
    credential_helper(helper)
    env = clean_env(home)
    env["WORLD_LFS_TOKEN"] = token
    run_git(repo, env, ["init", "-q", "--template="], "git-init")
    values = {"remote.origin.url": REMOTE, "remote.origin.pushurl": REMOTE,
              "lfs.url": REMOTE + "/info/lfs", "lfs.pushurl": REMOTE + "/info/lfs",
              "remote.origin.lfsurl": REMOTE + "/info/lfs", "remote.origin.lfspushurl": REMOTE + "/info/lfs",
              "lfs.storage": str(repo / ".git/lfs"), "lfs.concurrenttransfers": "1",
              "lfs.transfer.maxretries": "1", "lfs.skipdownloaderrors": "false",
              "credential.helper": "!" + shlex.quote(str(helper)), "credential.useHttpPath": "true"}
    for k, v in values.items():
        run_git(repo, env, ["config", "--local", k, v], "git-local-config")
    # No worktree checkout, ref, hooks, global config, or ambient git credentials.
    require(run_git(repo, env, ["for-each-ref"], "git-ref-check") == b"", "unexpected-local-ref")
    endpoint = run_git(repo, env, ["lfs", "env"], "git-lfs-env").decode("utf-8", "strict")
    require(any(line.split(" (", 1)[0] == "Endpoint=" + REMOTE + "/info/lfs" for line in endpoint.splitlines()),
            "wrong-lfs-endpoint")
    return repo, env


def store_object(repo, obj):
    oid = obj["oid"]
    return repo / ".git/lfs/objects" / oid[:2] / oid[2:4] / oid


def pointer(obj):
    return f"version https://git-lfs.github.com/spec/v1\noid sha256:{obj['oid']}\nsize {obj['size']}\n".encode("ascii")


def cold_verify(repo, env, obj, destination):
    require(not store_object(repo, obj).exists() and not destination.exists(), "non-cold-lfs-cache")
    with destination.open("xb") as output:
        run_git(repo, env, ["lfs", "smudge"], "lfs-cold-download-failed", pointer=pointer(obj), output=output)
    require(destination.stat().st_size == obj["size"], "cold-size-mismatch")
    with destination.open("rb") as source:
        require(hashlib.file_digest(source, "sha256").hexdigest() == obj["oid"], "cold-hash-mismatch")
    require(run_git(repo, env, ["for-each-ref"], "git-ref-check") == b"", "unexpected-local-ref")


def transfer(manifest, token, root):
    # Validate all objects before any upload. A malformed later object cannot
    # authorize a partially checked earlier one.
    writer, writer_env = new_repo(root, "writer", token)
    cold, cold_env = new_repo(root, "cold", token)
    for obj in manifest["objects"]:
        dest = store_object(writer, obj)
        dest.parent.mkdir(parents=True, exist_ok=True)
        assemble(obj, dest, token, manifest["mode"], root)
    if manifest["mode"] == "assets":
        proof = {"oid": FIXTURE_OID, "size": len(FIXTURE)}
        cold_verify(cold, cold_env, proof, root / "prior-proof")
        require((root / "prior-proof").read_bytes() == FIXTURE, "prior-proof-mismatch")
    # Git LFS batch protocol asks the endpoint which objects need uploading;
    # objects already present are not transferred again. No git push/ref write.
    run_git(writer, writer_env, ["lfs", "push", "--object-id", "origin",
                                *[o["oid"] for o in manifest["objects"]]], "lfs-object-upload-failed")
    require(run_git(writer, writer_env, ["for-each-ref"], "git-ref-check") == b"", "unexpected-local-ref")
    for index, obj in enumerate(manifest["objects"]):
        cold_verify(cold, cold_env, obj, root / f"hydrated-{index}")
    # Only validated paths and public content-addressed coordinates, never
    # object contents, token, signed URLs, remote error output, or raw event.
    return {"mode": manifest["mode"], "objects": [{k: o[k] for k in ("path", "oid", "size")}
                                                for o in manifest["objects"]],
            "result": "WORLD_LFS_COLD_TRANSFER_PASS", "remoteRefWrites": 0}


def main():
    try:
        event_path = Path(os.environ["GITHUB_EVENT_PATH"])
        with event_path.open("rb") as source:
            raw = source.read(MAX_EVENT + 1)
        require(len(raw) <= MAX_EVENT, "event-size-limit")
        manifest = event_manifest(parse_json(raw), os.environ)
        token = os.environ.get("WORLD_LFS_TOKEN", "")
        require(bool(token) and "\n" not in token and "\r" not in token, "missing-workflow-token")
        with tempfile.TemporaryDirectory(prefix="world-lfs-uploader-") as work:
            result = transfer(manifest, token, Path(work))
        print(json.dumps(result, sort_keys=True))
    except Rejected as error:
        print("WORLD_LFS_UPLOAD_STOP=" + str(error), file=sys.stderr)
        return 1
    except Exception:
        # Untrusted input and tooling errors can contain secrets; never echo.
        print("WORLD_LFS_UPLOAD_STOP=unexpected-error", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
