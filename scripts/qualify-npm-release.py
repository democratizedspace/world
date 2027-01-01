"""Local and hosted read-only npm archive qualification; never stages or publishes."""
import argparse
import base64
import hashlib
import io
import json
import re
import shutil
import subprocess
import tarfile
import tempfile
import zlib
from pathlib import Path

NAME = "@democratizedspace/world"
REGISTRY = "https://registry.npmjs.org/"
NODE = "v24.24.0"
NPM = "11.21.3"
# Independently reviewed literal members. A new runtime file requires review here
# and in package.json; directories, globs and editable assets are never allowed.
ALLOWED = frozenset("""
web/world-package.mjs
web/world-package.d.ts
web/world-projection.mjs
web/world-lifetime.mjs
web/world-assets.mjs
web/world-embed-shell.mjs
web/world-embed.css
web/quest-preview.mjs
web/explore-runtime.mjs
web/semver.mjs
web/explore-motion.mjs
web/grounded-jump.mjs
web/explore-layout.mjs
web/starter-camera.mjs
web/visual-ocean.mjs
web/crest-foam.mjs
web/performance-overlay.mjs
web/explore-shell.mjs
web/door-motion.mjs
web/shell-presentation.mjs
assets/manifests/battery-pack-200wh.json
assets/manifests/floating-homestead.json
assets/manifests/fused-cable-kit.json
assets/manifests/homestead-layout.json
assets/manifests/portable-solar-panel.json
assets/manifests/small-solar-enclosure.json
assets/manifests/smart-plug.json
assets/manifests/solar-charge-controller.json
assets/manifests/wall-outlet.json
assets/runtime/battery-pack-200wh-default.glb
assets/runtime/floating_homestead.glb
assets/runtime/fused-cable-kit-default.glb
assets/runtime/homestead-common.glb
assets/runtime/homestead-dock.glb
assets/runtime/homestead-garage.glb
assets/runtime/homestead-garden.glb
assets/runtime/homestead-maintenance.glb
assets/runtime/portable-solar-panel-deployed.glb
assets/runtime/small-solar-enclosure-closed.glb
assets/runtime/small-solar-enclosure-open-empty.glb
assets/runtime/smart-plug-loose.glb
assets/runtime/smart-plug-mounted.glb
assets/runtime/solar-charge-controller-default.glb
assets/runtime/wall-outlet-default.glb
docs/licenses/stats.js.txt
""".split())
MEMBERS = ALLOWED | {"package.json", "README.md", "LICENSE"}
MAX_ARCHIVE = 32 * 1024 * 1024
MAX_UNPACKED = 64 * 1024 * 1024
UNQUALIFIED_FIELDS = {"optionalDependencies", "peerDependencies", "peerDependenciesMeta",
                      "bundledDependencies", "bundleDependencies", "overrides", "bin", "directories", "man"}
LIFECYCLE = {"preinstall", "install", "postinstall", "prepack", "postpack", "prepare", "prepublish",
             "prepublishOnly", "publish", "postpublish", "preprepare", "postprepare"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def run(root, *args):
    return subprocess.check_output(args, cwd=root, timeout=180)


def digest(data, algorithm="sha256"):
    return hashlib.new(algorithm, data).hexdigest()


def package_contract(package, lock):
    require(package.get("name") == NAME, "Unexpected package name")
    version = package.get("version")
    require(isinstance(version, str) and re.fullmatch(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)", version), "Expected stable exact version")
    require(package.get("private") is False and package.get("type") == "module" and package.get("license") == "MIT", "Public ESM package metadata required")
    require(not any(package.get(key) for key in UNQUALIFIED_FIELDS | {"imports", "main", "module", "browser"}), "Unqualified package surface")
    require(package.get("publishConfig") == {"access": "public", "registry": REGISTRY}, "Unexpected registry or publishing configuration")
    require(package.get("repository") == {"type": "git", "url": "git+https://github.com/democratizedspace/world.git"}, "Unexpected source repository")
    files = package.get("files")
    require(isinstance(files, list) and len(files) == len(ALLOWED) and set(files) == ALLOWED, "Package files must equal reviewed literal allowlist")
    require(package.get("exports") == {
        ".": {"types": "./web/world-package.d.ts", "import": "./web/world-package.mjs"},
        "./package.json": "./package.json", "./style.css": "./web/world-embed.css",
    } and package.get("types") == "./web/world-package.d.ts", "Unexpected exported entry points")
    root_lock = lock.get("packages", {}).get("", {})
    require(not any(root_lock.get(key) for key in UNQUALIFIED_FIELDS), "Unqualified lock root surface")
    require(package.get("devDependencies") == root_lock.get("devDependencies"), "Developer dependency lock mismatch")
    require(lock.get("name") == root_lock.get("name") == NAME and lock.get("version") == root_lock.get("version") == version, "Lock root identity mismatch")
    deps = package.get("dependencies")
    require(isinstance(deps, dict) and deps == root_lock.get("dependencies"), "Runtime dependency lock mismatch")
    runtime_records = {path for path, record in lock["packages"].items() if path and not record.get("dev")}
    require(runtime_records == {"node_modules/" + name for name in deps}, "Unexpected runtime dependency graph")
    for name, pinned in deps.items():
        record = lock["packages"].get("node_modules/" + name, {})
        require(re.fullmatch(r"(?:@[a-z0-9][a-z0-9._-]*/)?[a-z0-9][a-z0-9._-]*", name) and
                isinstance(pinned, str) and re.fullmatch(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)", pinned), "Runtime dependency must be exact")
        expected_url = REGISTRY + name + "/-/" + name.split("/")[-1] + "-" + pinned + ".tgz"
        require(record.get("version") == pinned and record.get("resolved") == expected_url and
                isinstance(record.get("integrity"), str) and re.fullmatch(r"sha512-[A-Za-z0-9+/]{86}==", record["integrity"]),
                "Runtime dependency must be exact public registry integrity: " + name)
        require(not any(record.get(key) for key in UNQUALIFIED_FIELDS | {"dependencies", "hasInstallScript", "hasShrinkwrap", "link", "optional", "peer"}),
                "Unqualified nested runtime dependency or executable: " + name)
    scripts = package.get("scripts", {})
    require(not LIFECYCLE.intersection(scripts), "Package lifecycle scripts forbidden")
    return version


def source_bytes(root, path, source):
    file = root / path
    require(file.is_file() and not file.is_symlink(), "Expected regular source member: " + path)
    value = file.read_bytes()
    if source:
        tree = run(root, "git", "ls-tree", "-z", source, "--", path).decode()
        require(re.fullmatch(r"100644 blob [0-9a-f]{40}\t" + re.escape(path) + r"\x00", tree), "Expected exact tracked regular member: " + path)
        require(value == run(root, "git", "cat-file", "blob", source + ":" + path), "Working source differs from commit: " + path)
    if path.endswith(".glb"):
        require(len(value) >= 12 and value[:4] == b"glTF" and int.from_bytes(value[4:8], "little") == 2 and int.from_bytes(value[8:12], "little") == len(value), "Not a complete GLB: " + path)
    return value


def verify_archive(root, archive, source=None):
    require(archive.is_file() and not archive.is_symlink() and 0 < archive.stat().st_size <= MAX_ARCHIVE, "Archive size outside bound")
    raw = archive.read_bytes()
    # The pinned npm gzip stream is ordinary deflate with zero flags/mtime:
    # no optional extra field, filename, comment, header CRC or hidden stream.
    require(raw[:8] == b"\x1f\x8b\x08\x00\x00\x00\x00\x00", "Unexpected gzip header")
    # Bound decompression and reject extra gzip members or trailing compressed data.
    decoder = zlib.decompressobj(wbits=31)
    tar_bytes = decoder.decompress(raw, MAX_UNPACKED + 1024 * 1024)
    require(decoder.eof and not decoder.unused_data and not decoder.unconsumed_tail, "Unexpected gzip stream framing")
    require(len(tar_bytes) % 512 == 0, "Tar stream is not block aligned")
    found = {}
    total = 0
    cursor = 0
    with tarfile.open(fileobj=io.BytesIO(tar_bytes), mode="r:") as bundle:
        for member in bundle:
            name = member.name
            require(name.startswith("package/"), "Unexpected archive prefix")
            path = name[len("package/"):]
            require(path in MEMBERS and path not in found, "Unexpected or duplicate archive member: " + path)
            require(member.isfile() and not member.issparse() and not member.linkname and not member.pax_headers and member.mode == 0o644, "Non-regular or unexpected mode: " + path)
            # tarfile may hide GNU/PAX extension records. Verify the actual
            # ordinary USTAR frame and its exact byte offsets, not just names
            # exposed by the parser. Names in this explicit allowlist fit 100B.
            require(member.offset == cursor and member.offset_data == cursor + 512, "Unexpected tar member framing")
            header = tar_bytes[cursor:cursor + 512]
            require(header[:100] == name.encode("ascii").ljust(100, b"\0") and
                    header[156:157] == b"0" and header[257:265] == b"ustar\0" + b"00",
                    "Unexpected raw tar name/type/magic")
            require(not any(header[157:257]) and not any(header[265:329]) and not any(header[345:512]) and
                    member.uid == member.gid == member.devmajor == member.devminor == 0,
                    "Unexpected tar owner, link, prefix or reserved bytes")
            for start, end in ((100, 108), (108, 116), (116, 124), (124, 136), (136, 148), (148, 156), (329, 337), (337, 345)):
                require(re.fullmatch(rb"[0-7]*[ \x00]*", header[start:end]), "Unexpected tar numeric field")
            total += member.size
            require(member.size >= 0 and total <= MAX_UNPACKED, "Unpacked archive outside bound")
            data_end = member.offset_data + member.size
            cursor = (data_end + 511) // 512 * 512
            require(cursor <= len(tar_bytes) and not any(tar_bytes[data_end:cursor]), "Unexpected tar data padding")
            data = bundle.extractfile(member).read()
            require(data == source_bytes(root, path, source), "Archive/source bytes differ: " + path)
            found[path] = {"path": path, "size": len(data), "sha256": digest(data)}
        require(bundle.offset == cursor and len(tar_bytes) - cursor >= 1024 and not any(tar_bytes[cursor:]), "Unexpected tar end framing")
    require(set(found) == MEMBERS, "Missing reviewed archive members")
    return {"sha256": digest(raw), "sha1": digest(raw, "sha1"), "integrity": "sha512-" + base64.b64encode(hashlib.sha512(raw).digest()).decode(),
            "size": len(raw), "unpackedSize": total, "members": [found[path] for path in sorted(found)]}


def validate_pack_receipt(receipt, proof, version):
    require(receipt.get("name") == NAME and receipt.get("version") == version, "Pack identity mismatch")
    require(receipt.get("filename") == "democratizedspace-world-" + version + ".tgz", "Unexpected pack filename")
    require(receipt.get("shasum") == proof["sha1"], "Pack legacy shasum mismatch")
    for field in ("integrity", "size", "unpackedSize"):
        require(receipt.get(field) == proof[field], "Pack receipt mismatch: " + field)
    expected = {m["path"]: m["size"] for m in proof["members"]}
    files = receipt.get("files", [])
    require(receipt.get("entryCount") == len(expected) == len(files) and
            {f["path"]: f["size"] for f in files} == expected, "Pack member receipt mismatch")


def qualify(root, output, source, version):
    require(re.fullmatch(r"[0-9a-f]{40}", source), "Expected exact source SHA")
    require(run(root, "git", "rev-parse", "HEAD").decode().strip() == source, "Source HEAD mismatch")
    require(not run(root, "git", "status", "--porcelain", "--untracked-files=all"), "Checkout must be clean")
    require(run(root, "node", "--version").decode().strip() == NODE and run(root, "npm", "--version").decode().strip() == NPM, "Exact toolchain required")
    actual = package_contract(json.loads((root / "package.json").read_text()), json.loads((root / "package-lock.json").read_text()))
    require(actual == version, "Expected release version mismatch")
    tree = run(root, "git", "rev-parse", "HEAD^{tree}").decode().strip()
    require(not output.exists(), "Output must be new")
    output.mkdir(parents=True)
    try:
        with tempfile.TemporaryDirectory(prefix="world-npm-repeat-") as second:
            receipts = []
            proofs = []
            for destination in (output, Path(second)):
                [receipt] = json.loads(run(root, "npm", "pack", "--ignore-scripts", "--json", "--pack-destination", str(destination)))
                filename = "democratizedspace-world-" + version + ".tgz"
                require(receipt.get("filename") == filename, "Unexpected pack filename")
                proof = verify_archive(root, destination / filename, source)
                validate_pack_receipt(receipt, proof, version)
                receipts.append(receipt)
                proofs.append(proof)
            require(proofs[0] == proofs[1], "Archive reproduction mismatch")
            archive = output / filename
            pack_receipt = output / "npm-pack.json"
            pack_receipt.write_text(json.dumps(receipts[0], indent=2) + "\n")
            # The installed smoke consumes the exact retained tarball, not a new pack.
            smoke = run(root, "node", "tests/fixtures/packed-world.mjs", "--archive", str(archive), "--receipt", str(pack_receipt)).decode().strip()
            require(smoke == "WORLD_PACKED_CONSUMER=PASS", "Installed consumer smoke did not pass")
            proof = {"schemaVersion": 1, "source": source, "tree": tree, "name": NAME, "version": version, "node": NODE, "npm": NPM,
                     "filename": filename, "reproduced": True, "consumer": "PASS_EXACT_TARBALL", **proofs[0]}
            (output / "release-receipt.json").write_text(json.dumps(proof, indent=2) + "\n")
            print("WORLD_NPM_QUALIFICATION=PASS " + json.dumps({key: proof[key] for key in ("source", "tree", "version", "sha256", "integrity", "size")}))
    except Exception:
        shutil.rmtree(output)
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", required=True)
    parser.add_argument("--version", required=True)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    qualify(Path.cwd(), args.output.resolve(), args.source, args.version)


if __name__ == "__main__":
    main()
