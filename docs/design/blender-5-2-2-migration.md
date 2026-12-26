# Blender 5.2.2 LTS migration receipt

This proposed toolchain migration updates the canonical Linux x64 cold exporter, not the
original starter art or DSPACE gameplay. The original authoring generator and source bytes
are unchanged.

## Pinned toolchain

[Blender 5.2 LTS](https://www.blender.org/releases/5-2/) identifies 5.2.2 (September 15,
2026). The official [archive directory](https://download.blender.org/release/Blender5.2/)
and [5.2.2 SHA-256 manifest](https://download.blender.org/release/Blender5.2/blender-5.2.2.sha256)
identify `blender-5.2.2-linux-x64.tar.xz`, 383,295,504 bytes, SHA-256
`84098912789dc450e95697c4184fb8a90acbe5111c2ba4aede3fecb57806a168`.
Downloaded through the official mirror service, verified size and digest before extraction,
then observed `Blender 5.2.2 LTS`, build hash `d13f752e3b9c`, branch
`blender-v5.2-release`. CI retains the bounded mirror fallback, with verification before
extraction. The canonical exact-byte export uses this official Linux x64 build; the local
comparison used the same computer and binary with isolated Blender configurations and makes
no claim about Mac/Windows cross-platform byte equivalence.

## Immutable original and repeatability diagnosis

The hydrated original Blender 4.3.2 source, LFS OID and manifest source hash are
`9da23bde5d67f6494e2ab3c51811e307059e7eaeef18d3f55c7b2ca12ac5edfb`
(2,300,512 bytes). The original generator retains its digest. No source save,
regeneration, LFS object change or new source upload occurred. A separate cold 4.3.2
export matched the existing tracked GLB byte-for-byte:
`f2565b58e90683a2cd08cf8f9fc2c736d871cf9a8bd7c1a851ca076794467a1c`.

Two default 5.2.2 cold exports, each 1,742,728 bytes, had different hashes:

| Isolated cold export | SHA-256 |
| --- | --- |
| 5.2.2 default #1 | `c250acbc63a8467d0b030a3185c9ea879bf1a5479111df9cc3e31cd98378680b` |
| 5.2.2 default #2 | `affa327a2175f5ff66c19acb1996b43811aded54fae993e8eb530077b8bd21b9` |

The JSON layout/order was identical between 5.2.2 repetitions, as were POSITION,
NORMAL and indices. All 1,655 differing bytes were within TEXCOORD_0 accessors (162
affected accessors, maximum float difference 1.1920928955078125e-7). First difference:
file offset 177632 (zero-based), BIN offset 17024, Back wall east pier / Cube.032 /
Warm ceramic composite, TEXCOORD_0 accessor 6 float 296
(`0.3756248354911804` vs `0.3756248652935028`). Three single-thread cold exports also
varied. This is consistent with minor evaluated bevel UV floating-point differences,
not evidence of geometry or cross-platform mismatch.

Every selected original and evaluated starter material uses a scalar Principled BSDF
directly linked to Material Output, without texture images or UV-dependent nodes. The
guard validates both mesh data materials and object-linked material overrides.
Only this explicit untextured starter export sets `export_texcoords=False`, rejecting
other node dependencies and output texture resources/UV attributes instead of silently
dropping required UVs. Editable source UVs are retained. Generic export explicitly
retains texcoords; future untextured families require their own verified opt-in policy,
never blanket removal. Tests cover linked texture, UV node and object-linked UV override negative controls,
plus a truly textured generic positive control. An in-memory unused UV node on an
object-linked material override evaded the original mesh-only guard; the corrected
guard rejects it before export without saving or mutating the editable source.

Six isolated 5.2.2 cold exports (three option experiments and three guarded exports)
reproduced the same candidate, and the independent asset-test repeat matched its bytes:

- SHA-256 `f658cbd2d6beec7755ff50713a79673454be5191cd78ddd31751eadbca8b0655`
- 1,284,156 bytes; 188 named mesh nodes, 21 materials, 35,980 triangles.

The exact tracked runtime hash and byte comparison in `npm run build:starter` remain
mandatory; the asset test adds a separate cold export and isolated config. No approximate
digest check substitutes for exact bytes.

## Geometry and actual browser evidence

Across old 4.3.2 and guarded 5.2.2 GLBs, the exporter generator (4.3.47 to 5.2.40),
object/mesh/material order and accessor/index layout changed. Compared by stable names,
all 188 names, transforms and material assignments match; all 21 material parameter
objects match by name. Expanded indexed triangles have equal per-mesh triangle
position multisets at six decimal places in meters. All 35,980 triangles remain. Two
meshes (Headboard and NUC status LED) have tiny normal differences, maximum Euclidean
delta 9.9994e-5; other measured per-position normal sets match. Actual Three.js meter
dimensions, floor, door clearance, seven anchors, proxies and empty support-volume tests
passed.

Same-view Playwright browser captures before the version bump changed only the GLB.
Both were 960×777. The old capture matched historical tracked screenshot SHA exactly
(`fe60c4bcbab2d65e021c4b3cc6c9ae6be394f7595c1107e1a45329fd72cdfb61`); new capture
SHA `eebdb0037dc7511485aeb2a4d31a9e9526925cc675969d7d6d5550b9adea8079`.
14 of 745,920 pixels changed, mean absolute 8-bit RGB channel delta 0.0001787502,
maximum 16. This measured view is not a universal pixel-equivalence guarantee.

![World 0.2.1 room after Blender 5.2.2 cold export](../images/starter-blender-522-v0.2.1.png)

![World 0.2.1 God View after Blender 5.2.2 cold export](../images/starter-god-blender-522-v0.2.1.png)

The 5.2.2 fixture and local LFS cold clone passed with normal UV export; all 8 actual
starter asset tests and all 18 pinned Playwright browser tests passed, including God View,
mobile pinch and screen-relative pan. These are cloud local results, not hosted CI, merge,
Mac qualification or deployment. The source is the previously verified unchanged hydrated
LFS object; no new remote LFS transfer was needed.
