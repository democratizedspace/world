"""No live GitHub requests. Mock Git blob API and LFS batch server using real git-lfs."""
import base64
from collections import Counter
import copy
import io
from contextlib import redirect_stdout, redirect_stderr
import gzip
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import tempfile
import threading
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("world_lfs_uploader", ROOT / ".github/workflows/lfs-object-uploader.py")
uploader = importlib.util.module_from_spec(spec)
spec.loader.exec_module(uploader)
TOKEN = "synthetic-test-token"
BASIC = "Basic " + base64.b64encode(("x-access-token:" + TOKEN).encode()).decode()


def object_record(path, data):
    chunks = [data[i:i + uploader.CHUNK] for i in range(0, len(data), uploader.CHUNK)]
    return {"path": path, "oid": hashlib.sha256(data).hexdigest(), "size": len(data),
            "chunks": [{"sha": uploader.git_blob_sha(c), "size": len(c)} for c in chunks]}


def manifest(mode="proof", data=uploader.FIXTURE, path=uploader.FIXTURE_PATH):
    return {"schema": 1, "mode": mode, "objects": [object_record(path, data)]}


def event(m=None):
    owner = {"id": uploader.OWNER_ID, "login": uploader.OWNER}
    url = f"{uploader.API}/repos/{uploader.REPO}/issues/1"
    return {"action": "created", "repository": {"id": uploader.REPO_ID, "full_name": uploader.REPO,
            "default_branch": "main"}, "sender": owner.copy(),
            "issue": {"number": 1, "state": "open", "title": uploader.QUEUE_TITLE, "url": url,
                      "user": owner.copy(), "locked": False},
            "comment": {"id": 2, "user": owner.copy(), "author_association": "MEMBER",
                        "issue_url": url, "body": uploader.PREFIX + json.dumps(m or manifest())}}


def context():
    return {"GITHUB_EVENT_NAME": "issue_comment", "GITHUB_REPOSITORY": uploader.REPO,
            "GITHUB_REPOSITORY_ID": str(uploader.REPO_ID), "GITHUB_ACTOR": uploader.OWNER,
            "GITHUB_ACTOR_ID": str(uploader.OWNER_ID), "GITHUB_TRIGGERING_ACTOR": uploader.OWNER,
            "GITHUB_REF": "refs/heads/main", "GITHUB_SHA": "a" * 40}


class PolicyTests(unittest.TestCase):
    def test_exact_actor_and_proof(self):
        self.assertEqual(uploader.event_manifest(event(), context()), manifest())

    def test_wrong_context_denied(self):
        for key in context():
            with self.subTest(key=key):
                changed = context()
                changed[key] = "wrong"
                with self.assertRaises(uploader.Rejected):
                    uploader.event_manifest(event(), changed)

    def test_fork_comment_and_queue_denied(self):
        mutations = [
            lambda e: e["repository"].update(id=99),
            lambda e: e["repository"].update(full_name="fork/world"),
            lambda e: e["repository"].update(default_branch="dev"),
            lambda e: e["sender"].update(id=99),
            lambda e: e["comment"]["user"].update(login="impostor"),
            lambda e: e["comment"].update(author_association="CONTRIBUTOR"),
            lambda e: e["comment"].update(issue_url="https://example.invalid"),
            lambda e: e["issue"]["user"].update(id=99),
            lambda e: e["issue"].update(pull_request={}),
            lambda e: e["issue"].update(state="closed"),
            lambda e: e["issue"].update(title="Other queue"),
            lambda e: e["issue"].update(locked=True),
            lambda e: e["issue"].update(url="https://example.invalid"),
            lambda e: e.update(action="edited"),
        ]
        for mutation in mutations:
            e = event()
            mutation(e)
            with self.assertRaises(uploader.Rejected):
                uploader.event_manifest(e, context())

    def test_strict_json_and_injection(self):
        for body in [
            "comment " + uploader.PREFIX + "{}",
            uploader.PREFIX + '{"schema":1,"schema":1,"mode":"proof","objects":[]}',
            uploader.PREFIX + '{"schema":NaN,"mode":"proof","objects":[]}',
            uploader.PREFIX + json.dumps(manifest()) + "\n$(echo injected)",
            uploader.PREFIX + "x" * (uploader.MAX_COMMENT + 1),
        ]:
            e = event()
            e["comment"]["body"] = body
            with self.assertRaises(uploader.Rejected):
                uploader.event_manifest(e, context())

    def test_manifest_limits_and_paths(self):
        data = b"BLENDER-v403" + b"x" * 5
        sample = manifest("assets", data, "assets/blender/example.blend")
        self.assertEqual(uploader.validate_manifest(sample), sample)
        for mutation in [
            lambda m: m.update(extra=True),
            lambda m: m.update(schema=True),
            lambda m: m["objects"][0].update(path="../../secret.blend"),
            lambda m: m["objects"][0].update(path="assets/blender/a;curl.blend"),
            lambda m: m["objects"][0].update(path="assets/blender/file.blend1"),
            lambda m: m["objects"][0].update(oid="x" * 64),
            lambda m: m["objects"][0].update(size=True),
            lambda m: m["objects"][0].update(size=uploader.MAX_OBJECT + 1),
            lambda m: m["objects"][0]["chunks"][0].update(url="https://evil.invalid"),
            lambda m: m["objects"][0]["chunks"][0].update(size=len(data) + 1),
            lambda m: m["objects"][0]["chunks"][0].update(sha="x" * 40),
            lambda m: m["objects"].append(copy.deepcopy(m["objects"][0])),
        ]:
            bad = copy.deepcopy(sample)
            mutation(bad)
            with self.assertRaises(uploader.Rejected):
                uploader.validate_manifest(bad)
        bad = manifest()
        bad["objects"][0]["oid"] = "a" * 64
        with self.assertRaises(uploader.Rejected):
            uploader.validate_manifest(bad)
        huge = []
        for i in range(3):
            size = uploader.MAX_OBJECT
            huge.append({"path": f"assets/blender/asset-{i}.blend", "size": size,
                "oid": str(i + 1) * 64, "chunks": [{"sha": "a" * 40, "size": uploader.CHUNK}] * (size // uploader.CHUNK)})
        with self.assertRaisesRegex(uploader.Rejected, "request-budget-limit"):
            uploader.validate_manifest({"schema": 1, "mode": "assets", "objects": huge})

    def test_credential_helper_scope(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            helper = root / "helper"
            uploader.credential_helper(helper)
            env = uploader.clean_env(root)
            env["WORLD_LFS_TOKEN"] = TOKEN
            def get(host, path, protocol="https"):
                return subprocess.run([str(helper), "get"], input=(
                    f"protocol={protocol}\nhost={host}\npath={path}\n\n").encode(),
                    stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True, env=env).stdout
            self.assertIn(TOKEN.encode(), get("github.com", "democratizedspace/world.git/info/lfs"))
            for args in [
                ("evil.invalid", "democratizedspace/world.git/info/lfs"),
                ("github.com", "another/repository.git"),
                ("github.com", "democratizedspace/world.git/info/lfs/../../other"),
                ("github.com", "democratizedspace/world.git/info/lfs-not-allowed"),
                ("github.com", "democratizedspace/world.git/info/lfs", "http"),
            ]:
                self.assertEqual(get(*args), b"")

    def test_blender_header_actual_formats(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for index, raw in enumerate([b"BLENDER-v403REND", b"BLENDER17-01v0502REND"]):
                source = root / f"raw-{index}.blend"
                source.write_bytes(raw)
                uploader.validate_blender_header(source, root)
                compressed = root / f"gzip-{index}.blend"
                compressed.write_bytes(gzip.compress(raw))
                uploader.validate_blender_header(compressed, root)
                zstd = root / f"zstd-{index}.blend"
                subprocess.run(["zstd", "-q", "-f", str(source), "-o", str(zstd)], check=True)
                uploader.validate_blender_header(zstd, root)
            for raw in [b"not a blend file", b"BLENDER nonsense", gzip.compress(b"not Blender"),
                        b"\x28\xb5\x2f\xfdinvalid"]:
                source = root / "wrong"
                source.write_bytes(raw)
                with self.assertRaises(uploader.Rejected):
                    uploader.validate_blender_header(source, root)


class MockServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self):
        super().__init__(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server_port}"
        self.blobs = {}
        self.lfs = {}
        self.puts = Counter()
        self.violations = []
        self.blob_override = None
        self.redirect = False


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def reply(self, status, data=b"", content_type="application/json", headers=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def json_reply(self, status, value):
        self.reply(status, json.dumps(value).encode(), "application/vnd.git-lfs+json")

    def do_GET(self):
        if self.path.startswith("/repos/democratizedspace/world/git/blobs/"):
            if self.headers.get("Authorization") != "Bearer " + TOKEN:
                self.server.violations.append("wrong-blob-auth")
                return self.reply(401)
            if self.server.redirect:
                return self.reply(302, headers={"Location": self.server.url + "/must-not-follow"})
            sha = self.path.rsplit("/", 1)[1]
            data = self.server.blobs.get(sha)
            if data is None:
                return self.reply(404)
            value = {"sha": sha, "size": len(data), "encoding": "base64",
                     "content": base64.b64encode(data).decode()}
            if self.server.blob_override:
                value.update(self.server.blob_override)
            return self.json_reply(200, value)
        if self.path.startswith("/download/"):
            # LFS batch-provided URLs use no helper credential.
            if self.headers.get("Authorization"):
                self.server.violations.append("credential-leaked-to-transfer")
            data = self.server.lfs.get(self.path.rsplit("/", 1)[1])
            return self.reply(200, data, "application/octet-stream") if data is not None else self.reply(404)
        self.server.violations.append("unexpected-get")
        return self.reply(404)

    def do_POST(self):
        if self.path != "/democratizedspace/world.git/info/lfs/objects/batch":
            self.server.violations.append("unexpected-post")
            return self.reply(404)
        if self.headers.get("Authorization") != BASIC:
            return self.reply(401, headers={"WWW-Authenticate": 'Basic realm="mock-lfs"'})
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        rows = []
        for obj in body["objects"]:
            oid, size = obj["oid"], obj["size"]
            row = {"oid": oid, "size": size, "authenticated": True}
            if body["operation"] == "upload":
                if oid not in self.server.lfs:
                    row["actions"] = {"upload": {"href": self.server.url + "/upload/" + oid}}
            elif body["operation"] == "download":
                if oid in self.server.lfs:
                    row["actions"] = {"download": {"href": self.server.url + "/download/" + oid}}
                else:
                    row["error"] = {"code": 404, "message": "object missing"}
            else:
                self.server.violations.append("unexpected-operation")
            rows.append(row)
        return self.json_reply(200, {"transfer": "basic", "objects": rows})

    def do_PUT(self):
        if not self.path.startswith("/upload/"):
            self.server.violations.append("unexpected-put")
            return self.reply(404)
        if self.headers.get("Authorization"):
            self.server.violations.append("credential-leaked-to-transfer")
        oid = self.path.rsplit("/", 1)[1]
        data = self.rfile.read(int(self.headers["Content-Length"]))
        if hashlib.sha256(data).hexdigest() != oid:
            self.server.violations.append("wrong-upload-identity")
            return self.reply(422)
        self.server.puts[oid] += 1
        self.server.lfs[oid] = data
        return self.reply(200)


class TransferTests(unittest.TestCase):
    def setUp(self):
        self.server = MockServer()
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.api = patch.object(uploader, "API", self.server.url)
        self.remote = patch.object(uploader, "REMOTE", self.server.url + "/democratizedspace/world.git")
        self.api.start()
        self.remote.start()

    def tearDown(self):
        self.api.stop()
        self.remote.stop()
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=3)

    def add(self, path, data):
        for i in range(0, len(data), uploader.CHUNK):
            chunk = data[i:i + uploader.CHUNK]
            self.server.blobs[uploader.git_blob_sha(chunk)] = chunk
        return object_record(path, data)

    def run_transfer(self, m):
        with tempfile.TemporaryDirectory() as temp:
            return uploader.transfer(uploader.event_manifest(event(m), context()), TOKEN, Path(temp))

    def test_actual_git_lfs_proof_cold_download_and_dedup(self):
        obj = self.add(uploader.FIXTURE_PATH, uploader.FIXTURE)
        m = manifest()
        self.assertEqual(self.run_transfer(m)["result"], "WORLD_LFS_COLD_TRANSFER_PASS")
        self.assertEqual(self.server.lfs[obj["oid"]], uploader.FIXTURE)
        self.assertEqual(self.run_transfer(m)["remoteRefWrites"], 0)
        self.assertEqual(self.server.puts[obj["oid"]], 1)
        self.assertEqual(self.server.violations, [])

    def test_assets_require_proof_and_all_bytes_verified_first(self):
        p = "assets/blender/example.blend"
        obj = self.add(p, b"BLENDER17-01v0502" + b"x" * (uploader.CHUNK + 12))
        m = {"schema": 1, "mode": "assets", "objects": [obj]}
        with self.assertRaises(uploader.Rejected):
            self.run_transfer(m)
        self.assertFalse(self.server.puts)
        self.server.lfs[uploader.FIXTURE_OID] = uploader.FIXTURE
        self.assertEqual(self.run_transfer(m)["result"], "WORLD_LFS_COLD_TRANSFER_PASS")
        self.assertEqual(self.server.puts[obj["oid"]], 1)
        self.assertEqual(self.server.violations, [])

        valid = self.add("assets/blender/a.blend", b"BLENDER-v403" + b"safe")
        invalid = self.add("assets/blender/z.blend", b"not a Blender source")
        bad = {"schema": 1, "mode": "assets", "objects": [valid, invalid]}
        with self.assertRaisesRegex(uploader.Rejected, "invalid-blender-header"):
            self.run_transfer(bad)
        self.assertNotIn(valid["oid"], self.server.puts)

    def test_cli_receipt_and_sanitized_rejection(self):
        self.add(uploader.FIXTURE_PATH, uploader.FIXTURE)
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "event.json"
            path.write_text(json.dumps(event()))
            env = {**context(), "GITHUB_EVENT_PATH": str(path), "WORLD_LFS_TOKEN": TOKEN}
            stdout, stderr = io.StringIO(), io.StringIO()
            with patch.dict(os.environ, env), redirect_stdout(stdout), redirect_stderr(stderr):
                self.assertEqual(uploader.main(), 0)
            self.assertEqual(json.loads(stdout.getvalue())["result"], "WORLD_LFS_COLD_TRANSFER_PASS")
            self.assertNotIn(TOKEN, stdout.getvalue() + stderr.getvalue())
            self.assertNotIn(uploader.FIXTURE.decode().strip(), stdout.getvalue())
            bad_event = event()
            bad_event["comment"]["body"] = uploader.PREFIX + json.dumps({"token": TOKEN})
            path.write_text(json.dumps(bad_event))
            stdout, stderr = io.StringIO(), io.StringIO()
            with patch.dict(os.environ, env), redirect_stdout(stdout), redirect_stderr(stderr):
                self.assertEqual(uploader.main(), 1)
            self.assertEqual(stdout.getvalue(), "")
            self.assertEqual(stderr.getvalue().strip(), "WORLD_LFS_UPLOAD_STOP=invalid-manifest-schema")
            self.assertNotIn(TOKEN, stderr.getvalue())

    def test_blob_identity_and_redirect_fail_closed(self):
        obj = self.add(uploader.FIXTURE_PATH, uploader.FIXTURE)
        chunk = obj["chunks"][0]
        self.server.blob_override = {"content": base64.b64encode(b"x" * len(uploader.FIXTURE)).decode()}
        with self.assertRaisesRegex(uploader.Rejected, "git-blob-hash-mismatch"):
            uploader.fetch_blob(chunk, TOKEN)
        self.server.blob_override = None
        self.server.redirect = True
        with self.assertRaisesRegex(uploader.Rejected, "blob-api-unavailable"):
            uploader.fetch_blob(chunk, TOKEN)
        self.assertEqual(self.server.violations, [])
        self.assertFalse(self.server.puts)


if __name__ == "__main__":
    unittest.main()
