"""Synthetic negatives and real pack proof, no registry writes."""
import copy
import base64
import hashlib
import gzip
import importlib.util
import io
import json
import os
import textwrap
from pathlib import Path
import subprocess
import tarfile
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location("qualify_npm_release", ROOT / "scripts/qualify-npm-release.py")
release = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(release)


class ReleaseContract(unittest.TestCase):
    def test_metadata(self):
        p = json.loads((ROOT / "package.json").read_text())
        lock = json.loads((ROOT / "package-lock.json").read_text())
        self.assertEqual(release.package_contract(p, lock), p["version"])
        for field, value in (
            ("name", "@wrong/world"), ("private", True), ("version", "0.16.0-rc.1"),
            ("files", p["files"] + ["assets/blender/secret.blend"]),
            ("files", p["files"][:-1] + ["web/**"]),
            ("files", p["files"][:-1] + [p["files"][0]]),
            ("publishConfig", {"access": "restricted", "registry": release.REGISTRY}),
            ("publishConfig", {"access": "public", "registry": "https://elsewhere.invalid/"}),
            ("repository", {"type": "git", "url": "git+https://github.com/other/world.git"}),
            ("scripts", {**p["scripts"], "prepare": "some-script"}),
            ("exports", {".": "./wrong.mjs"}), ("bundleDependencies", ["three"]),
        ):
            with self.subTest(field=field, value=value), self.assertRaises(ValueError):
                release.package_contract({**p, field: value}, lock)
        for field, value in (("name", "other"), ("version", "0.0.1"), ("dependencies", {})):
            changed = copy.deepcopy(lock)
            changed["packages"][""][field] = value
            with self.subTest(lock=field), self.assertRaises(ValueError):
                release.package_contract(p, changed)

        for field, value in (
            ("optionalDependencies", {"fixture": "https://example.invalid/fixture.tgz"}),
            ("peerDependencies", {"fixture": "*"}), ("peerDependenciesMeta", {"fixture": {"optional": True}}),
            ("overrides", {"three": "0.0.1"}), ("bin", {"fixture": "web/world-package.mjs"}),
            ("bundledDependencies", ["three"]), ("directories", {"bin": "web"}), ("man", ["README.md"]),
        ):
            with self.subTest(manifest=field), self.assertRaises(ValueError):
                release.package_contract({**p, field: value}, lock)
            changed = copy.deepcopy(lock)
            changed["packages"][""][field] = value
            with self.subTest(root_lock=field), self.assertRaises(ValueError):
                release.package_contract(p, changed)
            nested = copy.deepcopy(lock)
            nested["packages"]["node_modules/three"][field] = value
            with self.subTest(nested=field), self.assertRaises(ValueError):
                release.package_contract(p, nested)
        for field, value in (("dependencies", {"fixture": "1.0.0"}), ("hasInstallScript", True), ("link", True)):
            nested = copy.deepcopy(lock)
            nested["packages"]["node_modules/three"][field] = value
            with self.subTest(nested=field), self.assertRaises(ValueError):
                release.package_contract(p, nested)
        changed = copy.deepcopy(lock)
        changed["packages"]["node_modules/fixture"] = {"version": "1.0.0"}
        with self.assertRaisesRegex(ValueError, "dependency graph"):
            release.package_contract(p, changed)
        for field, value in (("resolved", "https://other.invalid/three.tgz"), ("resolved", release.REGISTRY + "other/-/other.tgz"), ("integrity", "sha1-wrong"), ("version", "0.0.1")):
            changed = copy.deepcopy(lock)
            changed["packages"]["node_modules/three"][field] = value
            with self.subTest(dependency=field), self.assertRaises(ValueError):
                release.package_contract(p, changed)

    def test_real_pack_reproduces_exact_runtime_only_members(self):
        p = json.loads((ROOT / "package.json").read_text())
        with tempfile.TemporaryDirectory() as temp:
            first, second = Path(temp) / "a", Path(temp) / "b"
            first.mkdir()
            second.mkdir()
            results = []
            for dest in (first, second):
                [receipt] = json.loads(subprocess.check_output(
                    ["npm", "pack", "--ignore-scripts", "--json", "--pack-destination", str(dest)],
                    cwd=ROOT, timeout=120))
                archive = dest / receipt["filename"]
                proof = release.verify_archive(ROOT, archive)
                release.validate_pack_receipt(receipt, proof, p["version"])
                results.append(proof)
                # Run the exact credential-bearing job's inline verifier on an
                # actual npm pack here. Only the read-only Python block runs,
                # never the shell's npm stage command or any OIDC capability.
                workflow = (ROOT / ".github/workflows/npm-stage.yml").read_text()
                inline = textwrap.dedent(workflow.split("<<'PYTHON'\n", 1)[1].split("          PYTHON\n", 1)[0])
                source, tree = "a" * 40, "b" * 40
                actual_receipt = {"schemaVersion": 1, "source": source, "tree": tree, "name": release.NAME,
                                  "version": p["version"], "filename": receipt["filename"], "node": release.NODE,
                                  "npm": release.NPM, "reproduced": True, "consumer": "PASS_EXACT_TARBALL", **proof}
                receipt_file = dest / "reviewed-receipt.json"
                receipt_file.write_text(json.dumps(actual_receipt))
                env = {**os.environ, "EXPECTED_SOURCE": source, "EXPECTED_VERSION": p["version"], "EXPECTED_SHA256": proof["sha256"]}
                checked = subprocess.run(["python3", "-I", "-B", "-", str(receipt_file), str(archive)], input=inline,
                                         text=True, capture_output=True, timeout=20, env=env)
                self.assertEqual(checked.returncode, 0, checked.stderr)
                self.assertEqual(checked.stdout.strip(), "WORLD_STAGE_ARTIFACT=PASS_ACTUAL_MEMBERS")
                tampered = copy.deepcopy(actual_receipt)
                tampered["members"][0]["sha256"] = "f" * 64
                receipt_file.write_text(json.dumps(tampered))
                rejected = subprocess.run(["python3", "-I", "-B", "-", str(receipt_file), str(archive)], input=inline,
                                          text=True, capture_output=True, timeout=20, env=env)
                self.assertNotEqual(rejected.returncode, 0)
                self.assertIn("Receipt does not match actual archive member", rejected.stderr)
                for field, value in (("integrity", "different"), ("shasum", "different"), ("size", 0), ("entryCount", 0), ("files", [])):
                    with self.subTest(receipt=field), self.assertRaises(ValueError):
                        release.validate_pack_receipt({**receipt, field: value}, proof, p["version"])
            self.assertEqual(results[0], results[1])
            self.assertEqual(len(results[0]["members"]), 48)

    def test_natural_main_gate_requires_both_current_exact_runs(self):
        workflow = (ROOT / ".github/workflows/npm-stage.yml").read_text()
        shell = textwrap.dedent(workflow.split("      - name: Verify source and natural exact-main gates\n        run: |\n", 1)[1].split("      - run: npm ci", 1)[0])
        subprocess.run(["bash", "-n"], input=shell, text=True, check=True)
        source = "a" * 40
        good = {"head_sha": source, "head_branch": "main", "event": "push", "status": "completed", "conclusion": "success", "run_number": 5, "id": 50,
                "path": ".github/workflows/design.yml", "workflow_id": 467761902,
                "repository": {"id": 1511045917}, "head_repository": {"id": 1511045917}}
        good_asset = {**good, "path": ".github/workflows/assets.yml", "workflow_id": 467897215, "id": 51}
        with tempfile.TemporaryDirectory() as temp:
            binpath = Path(temp)
            for name, script in {
                "git": """#!/bin/bash
case "$*" in
  "rev-parse HEAD") printf '%s\\n' "$MOCK_CHECKOUT" ;;
  "ls-remote --exit-code origin refs/heads/main") printf '%s\\trefs/heads/main\\n' "$MOCK_MAIN" ;;
  *) exit 99 ;;
esac
""",
                "npm": """#!/bin/bash
[[ "$*" == "--version" ]] || exit 99
printf '11.21.3\\n'
""",
                "curl": """#!/bin/bash
case "${!#}" in
  *"/design.yml/runs?head_sha="*) printf '%s\\n' "$MOCK_DESIGN" ;;
  *"/assets.yml/runs?head_sha="*) printf '%s\\n' "$MOCK_ASSETS" ;;
  *) exit 99 ;;
esac
""",
            }.items():
                executable = binpath / name
                executable.write_text(script)
                executable.chmod(0o755)

            def check(*, design=None, assets=None, env_changes=None, passes=False):
                design_rows = [good] if design is None else design
                asset_rows = [good_asset] if assets is None else assets
                env = {**os.environ, "PATH": str(binpath) + os.pathsep + os.environ["PATH"],
                       "EXPECTED_SOURCE": source, "EXPECTED_VERSION": "0.16.0", "EXPECTED_SHA256": "b" * 64,
                       "MOCK_CHECKOUT": source, "MOCK_MAIN": source,
                       "MOCK_DESIGN": json.dumps({"workflow_runs": design_rows, "total_count": len(design_rows)}),
                       "MOCK_ASSETS": json.dumps({"workflow_runs": asset_rows, "total_count": len(asset_rows)})}
                env.update(env_changes or {})
                result = subprocess.run(["bash", "-c", shell], env=env, capture_output=True, timeout=20, text=True)
                if passes:
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertEqual(result.stdout.count("EXACT_MAIN_GATE=PASS"), 2)
                else:
                    self.assertNotEqual(result.returncode, 0)

            check(passes=True)
            check(design=[])
            check(assets=[])
            check(assets=[{**good_asset, "head_sha": "c" * 40}])
            check(design=[{**good, "head_branch": "other"}])
            check(assets=[{**good_asset, "status": "in_progress", "conclusion": None}])
            check(assets=[good_asset, {**good_asset, "run_number": 6, "conclusion": "failure"}])
            check(design=[{**good, "event": "pull_request"}])
            check(design=[{**good, "workflow_id": 467897215}])
            check(design=[{**good, "path": ".github/workflows/other.yml"}])
            check(design=[{**good, "repository": {"id": 1}}])
            check(assets=[{**good_asset, "head_repository": {"id": 1}}])
            check(assets=[good_asset, {**good_asset, "id": 53}])
            check(env_changes={"MOCK_ASSETS": json.dumps({"workflow_runs": [good_asset], "total_count": 2})})
            check(env_changes={"MOCK_MAIN": "c" * 40})
            check(env_changes={"MOCK_CHECKOUT": "c" * 40})

    def test_exact_stage_shell_guard_with_inert_commands(self):
        text = (ROOT / ".github/workflows/npm-stage.yml").read_text()
        stage = text.split("      - name: Check exact approved bytes and stage once through OIDC\n        run: |\n", 1)[1]
        shell = textwrap.dedent(stage)
        subprocess.run(["bash", "-n"], input=shell, text=True, check=True)
        source = "a" * 40
        contents = {path: path.encode() for path in release.MEMBERS}
        contents["package.json"] = json.dumps({
            "name": release.NAME, "version": "0.16.0", "private": False,
            "publishConfig": {"access": "public", "registry": release.REGISTRY},
        }).encode()

        def synthetic_pack(files):
            output = io.BytesIO()
            with tarfile.open(fileobj=output, mode="w", format=tarfile.USTAR_FORMAT) as bundle:
                for path, value in sorted(files.items()):
                    info = tarfile.TarInfo("package/" + path)
                    info.mode = 0o644
                    info.size = len(value)
                    bundle.addfile(info, io.BytesIO(value))
            return gzip.compress(output.getvalue(), mtime=0)

        with tempfile.TemporaryDirectory() as temp:
            top = Path(temp)
            binaries = top / "bin"
            binaries.mkdir()
            # The shell runs unmodified. All git/npm commands are inert fixtures;
            # the stage branch writes a marker, never contacts a registry.
            for name, content in {
                "git": """#!/bin/bash
set -euo pipefail
[[ "$*" == "ls-remote --exit-code https://github.com/democratizedspace/world.git refs/heads/main" ]]
[[ "${MOCK_GIT_EXIT:-0}" == 0 ]] || exit 1
printf '%s\\trefs/heads/main\\n' "$MOCK_HEAD"
""",
                "npm": """#!/bin/bash
set -euo pipefail
case "$*" in
  "--version") printf '11.21.3\\n' ;;
  "view @democratizedspace/world versions --json --registry https://registry.npmjs.org/ --prefix $RUNNER_TEMP/world-stage-run")
    [[ "${MOCK_VIEW_EXIT:-0}" == 0 ]] || exit 1
    printf '%s\\n' "$MOCK_VERSIONS" ;;
  "stage publish "*)
    [[ "$#" == 14 && "$3" == "$RUNNER_TEMP/world-stage-input/democratizedspace-world-$EXPECTED_VERSION.tgz" ]]
    [[ "$4 $5 $6 $7 $8 $9 ${10} ${11} ${12} ${13} ${14}" == "--access public --ignore-scripts --registry https://registry.npmjs.org/ --prefix $RUNNER_TEMP/world-stage-run --provenance --fetch-retries=0 --fetch-timeout=30000 --json" ]]
    [[ "$GITHUB_ACTIONS" == true && "$RUNNER_ENVIRONMENT" == github-hosted &&
       -n "$ACTIONS_ID_TOKEN_REQUEST_URL" && -n "$ACTIONS_ID_TOKEN_REQUEST_TOKEN" ]]
    printf WOULD_STAGE > "$MOCK_MARKER"
    ;;
  *) exit 99 ;;
esac
""",
            }.items():
                script = binaries / name
                script.write_text(content)
                script.chmod(0o755)

            def attempt(label, *, env_changes=None, receipt_changes=None, absent=False, receipt_symlink=False, artifact_contents=None, valid=False):
                run = top / label
                run.mkdir()
                artifact = run / "world-stage-input"
                artifact.mkdir()
                marker = run / "marker"
                files = contents if artifact_contents is None else artifact_contents
                data = synthetic_pack(files)
                digest = release.digest(data)
                exact_members = [{"path": path, "size": len(value), "sha256": release.digest(value)} for path, value in sorted(files.items())]
                if not absent:
                    (artifact / "democratizedspace-world-0.16.0.tgz").write_bytes(data)
                receipt = {
                    "schemaVersion": 1, "name": release.NAME, "source": source, "tree": "c" * 40,
                    "version": "0.16.0", "filename": "democratizedspace-world-0.16.0.tgz",
                    "sha256": digest, "sha1": release.digest(data, "sha1"), "size": len(data),
                    "integrity": "sha512-" + base64.b64encode(hashlib.sha512(data).digest()).decode(),
                    "unpackedSize": sum(m["size"] for m in exact_members), "members": exact_members,
                    "node": release.NODE, "npm": release.NPM,
                    "reproduced": True, "consumer": "PASS_EXACT_TARBALL",
                }
                receipt_path = artifact / "release-receipt.json"
                text = json.dumps({**receipt, **(receipt_changes or {})})
                if receipt_symlink:
                    target = run / "elsewhere.json"
                    target.write_text(text)
                    receipt_path.symlink_to(target)
                else:
                    receipt_path.write_text(text)
                # Isolated synthetic runner environment: no existing token or
                # npm config is inherited. Fake OIDC values are never requested.
                env = {key: value for key, value in os.environ.items()
                       if not key.lower().startswith("npm_config_") and key.lower() not in
                       {"node_auth_token", "npm_token", "npm_auth_token", "npm_id_token", "sigstore_id_token"}}
                env.update({"PATH": str(binaries) + os.pathsep + os.environ["PATH"],
                            "RUNNER_TEMP": str(run), "EXPECTED_SOURCE": source, "EXPECTED_VERSION": "0.16.0",
                            "EXPECTED_SHA256": digest, "MOCK_HEAD": source, "MOCK_VERSIONS": '["0.15.0"]', "MOCK_MARKER": str(marker),
                            "GITHUB_ACTIONS": "true", "RUNNER_ENVIRONMENT": "github-hosted",
                            "ACTIONS_ID_TOKEN_REQUEST_URL": "https://oidc.example.invalid/request",
                            "ACTIONS_ID_TOKEN_REQUEST_TOKEN": "synthetic-never-sent"})
                env.update(env_changes or {})
                result = subprocess.run(["bash", "-c", shell], env=env, stdout=subprocess.PIPE,
                                        stderr=subprocess.PIPE, timeout=20, text=True)
                if valid:
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertEqual(marker.read_text(), "WOULD_STAGE")
                else:
                    self.assertNotEqual(result.returncode, 0, label)
                    self.assertFalse(marker.exists(), label)

            attempt("valid", valid=True)
            for label, env in (
                ("wrong-digest", {"EXPECTED_SHA256": "b" * 64}),
                ("invalid-sha", {"EXPECTED_SOURCE": "not-a-source"}),
                ("invalid-version", {"EXPECTED_VERSION": "0.16.0-rc.1"}),
                ("stale-main", {"MOCK_HEAD": "b" * 40}),
                ("legacy-token", {"NPM_TOKEN": "synthetic-not-a-token"}),
                ("legacy-config", {"npm_config_//registry.npmjs.org/:_authToken": "synthetic-not-a-token"}),
                ("mixed-auth-config", {"NpM_CoNfIg__AUTH": "synthetic"}),
                ("ambient-userconfig", {"NPM_CONFIG_USERCONFIG": "/not-used"}),
                ("ambient-certfile", {"npm_config_certfile": "/not-used"}),
                ("alternate-id-token", {"NPM_ID_TOKEN": "synthetic-never-sent"}),
                ("alternate-provenance-token", {"SIGSTORE_ID_TOKEN": "synthetic-never-sent"}),
                ("not-github-actions", {"GITHUB_ACTIONS": "false"}),
                ("self-hosted", {"RUNNER_ENVIRONMENT": "self-hosted"}),
                ("no-oidc-url", {"ACTIONS_ID_TOKEN_REQUEST_URL": ""}),
                ("no-oidc-token", {"ACTIONS_ID_TOKEN_REQUEST_TOKEN": ""}),
                ("insecure-oidc-url", {"ACTIONS_ID_TOKEN_REQUEST_URL": "http://oidc.example.invalid/request"}),
                ("placeholder-only", {"MOCK_VERSIONS": '["0.0.0-stage"]'}),
                ("already-exists", {"MOCK_VERSIONS": '["0.16.0"]'}),
                ("future-version", {"MOCK_VERSIONS": '["0.17.0"]'}),
                ("malformed-version", {"MOCK_VERSIONS": '["0.15.0", null]'}),
                ("duplicated-version", {"MOCK_VERSIONS": '["0.15.0","0.15.0"]'}),
                ("registry-failure", {"MOCK_VIEW_EXIT": "1"}),
                ("git-failure", {"MOCK_GIT_EXIT": "1"}),
            ):
                attempt(label, env_changes=env)
            attempt("wrong-receipt", receipt_changes={"source": "b" * 40})
            attempt("unqualified-receipt", receipt_changes={"consumer": "unknown"})
            for label, changed in (
                ("bad-schema", {"schemaVersion": 2}), ("bad-tree", {"tree": "unknown"}),
                ("wrong-filename", {"filename": "other.tgz"}), ("wrong-size", {"size": 1}),
                ("wrong-sha512", {"integrity": "sha512-wrong"}), ("wrong-sha1", {"sha1": "f" * 40}),
                ("no-members", {"members": []}),
                ("duplicate-member", {"members": [{"path": "README.md", "size": 1, "sha256": "d" * 64}] * 48}),
                ("bad-unpacked-size", {"unpackedSize": 100}),
            ):
                attempt(label, receipt_changes=changed)
            receipt_members = [{"path": path, "size": len(value), "sha256": release.digest(value)} for path, value in sorted(contents.items())]
            wrong_hash = copy.deepcopy(receipt_members)
            wrong_hash[0]["sha256"] = "f" * 64
            attempt("changed-member-digest", receipt_changes={"members": wrong_hash})
            wrong_path = copy.deepcopy(receipt_members)
            wrong_path[0]["path"] = "web/unreviewed.mjs"
            attempt("changed-member-path", receipt_changes={"members": wrong_path})
            wrong_size = copy.deepcopy(receipt_members)
            wrong_size[0]["size"] += 1
            wrong_size[1]["size"] -= 1
            attempt("changed-member-size-same-sum", receipt_changes={"members": wrong_size})
            altered_package = json.loads(contents["package.json"])
            altered_package["publishConfig"]["_authToken"] = "synthetic-not-a-token"
            attempt("unexpected-package-auth-config", artifact_contents={**contents, "package.json": json.dumps(altered_package).encode()})
            attempt("oversized-receipt", receipt_changes={"extra": "a" * (1024 * 1024)})
            attempt("symlink-receipt", receipt_symlink=True)
            attempt("missing-archive", absent=True)

    def test_archive_negatives(self):
        # Minimal synthetic files with the exact names. A valid GLB header is
        # sufficient for archive checks, but not a renderer/geometry claim.
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            source = directory / "source"
            archive = directory / "archive.tgz"
            originals = {
                path: b"glTF" + (2).to_bytes(4, "little") + (12).to_bytes(4, "little")
                if path.endswith(".glb") else path.encode()
                for path in release.MEMBERS
            }
            for path, data in originals.items():
                f = source / path
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_bytes(data)

            def create(*, omit=None, extra=None, corrupt=None, symlink=None, trailing=b"", concatenated=False):
                buffer = io.BytesIO()
                with tarfile.open(fileobj=buffer, mode="w", format=tarfile.USTAR_FORMAT) as bundle:
                    for path, data in originals.items():
                        if path == omit:
                            continue
                        info = tarfile.TarInfo("package/" + path)
                        info.mode = 0o644
                        if path == symlink:
                            info.type = tarfile.SYMTYPE
                            info.linkname = "README.md"
                            bundle.addfile(info)
                        else:
                            data = b"wrong" if path == corrupt else data
                            info.size = len(data)
                            bundle.addfile(info, io.BytesIO(data))
                    if extra is not None:
                        info = tarfile.TarInfo(extra)
                        info.mode = 0o644
                        bundle.addfile(info)
                archive.write_bytes(gzip.compress(buffer.getvalue() + trailing, mtime=0) +
                                    (gzip.compress(b"extra stream", mtime=0) if concatenated else b""))

            create()
            self.assertEqual(len(release.verify_archive(source, archive)["members"]), 48)
            for kwargs in (
                {"omit": "README.md"}, {"corrupt": "LICENSE"}, {"symlink": "LICENSE"},
                {"extra": "package/README.md"}, {"extra": "package/../escape"},
                {"extra": "package/assets/blender/example.blend"}, {"extra": "outside"},
                {"trailing": b"secret"}, {"concatenated": True},
            ):
                with self.subTest(kwargs=kwargs), self.assertRaises(ValueError):
                    create(**kwargs)
                    release.verify_archive(source, archive)
            # Hidden bytes not reported as normal members must also fail.
            create()
            raw = archive.read_bytes()
            tar_bytes = gzip.decompress(raw)
            with tarfile.open(fileobj=io.BytesIO(tar_bytes), mode="r:") as bundle:
                first = bundle.getmembers()[0]
                padded = next(m for m in bundle.getmembers() if m.size % 512)
            end = padded.offset_data + padded.size
            hidden_pad = bytearray(tar_bytes)
            hidden_pad[end] = 1
            archive.write_bytes(gzip.compress(hidden_pad, mtime=0))
            with self.assertRaisesRegex(ValueError, "data padding"):
                release.verify_archive(source, archive)
            # The GNU long-name extension resolves to a perfectly approved
            # member name; extra bytes after its NUL are not a separate member.
            extension = tarfile.TarInfo("././@LongLink")
            extension.type = tarfile.GNUTYPE_LONGNAME
            extension_data = first.name.encode() + b"\0hidden"
            extension.size = len(extension_data)
            ordinary = extension.tobuf(format=tarfile.GNU_FORMAT)
            ordinary += extension_data.ljust(512, b"\0")
            archive.write_bytes(gzip.compress(ordinary + tar_bytes, mtime=0))
            with self.assertRaisesRegex(ValueError, "member framing"):
                release.verify_archive(source, archive)
            for flag, field in ((0x10, b"hidden comment\0"), (0x08, b"hidden name\0"), (0x04, b"\x06\x00hidden")):
                archive.write_bytes(raw[:3] + bytes([flag]) + raw[4:10] + field + raw[10:])
                with self.subTest(gzip_flag=flag), self.assertRaisesRegex(ValueError, "gzip header"):
                    release.verify_archive(source, archive)
            # Raw header names and reserved bytes can contain ignored payload
            # while still having valid checksums. Preserve the real checksum path.
            for position, message in ((len(first.name) + 1, "raw tar name"), (265, "owner, link"), (500, "owner, link")):
                hidden_header = bytearray(tar_bytes)
                hidden_header[position] = 65
                hidden_header[148:156] = b" " * 8
                checksum = sum(hidden_header[:512])
                hidden_header[148:156] = f"{checksum:06o}\0 ".encode()
                archive.write_bytes(gzip.compress(hidden_header, mtime=0))
                with self.subTest(position=position), self.assertRaisesRegex(ValueError, message):
                    release.verify_archive(source, archive)

            glb = next(path for path in originals if path.endswith(".glb"))
            originals[glb] = b"version https://git-lfs.github.com/spec/v1\n"
            (source / glb).write_bytes(originals[glb])
            create()
            with self.assertRaisesRegex(ValueError, "Not a complete GLB"):
                release.verify_archive(source, archive)


if __name__ == "__main__":
    unittest.main()
