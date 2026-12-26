# Rendering techniques reference

**Status:** Proposed, post-MVP reference only. This is a learning and evaluation
catalog, not a feature commitment. The [floating homestead MVP](floating-homestead-mvp.md)
remains the scope authority. None of the techniques below is a new prerequisite
for the starter module, avatar, quest slice, or DSPACE integration.

## Why name the technique?

The short [Say these 12 things instead of “make it realistic”](https://www.youtube.com/watch?v=FGpDUv2Lark)
by AugmentClaude (December 24, 2026) illustrates the value of specifying the
visual effect instead of giving an ambiguous realism prompt. The catalog below
uses the techniques named in its transcript; the applications, trade-offs and
validation ideas are World-specific editorial suggestions, not claims that the
video's rendering implementation was inspected or that any technique is already
implemented in World.

## Materials, surface detail and light transport

| Technique | Rendering principle | Possible World application | Trade-off / validation |
| --- | --- | --- | --- |
| Procedural noise | Vary surface properties spatially using reproducible functions. | Break up weathering on deck panels or variation in soil. | Compare repeated tiles at near and far distances; avoid unstable grain or heavy per-pixel work. |
| Normal mapping | Perturb shading normals without adding mesh triangles or changing silhouettes. | Fine texture on wood, fasteners and painted metal. | Verify tangent-space convention, UVs, lighting direction and GLB round trip. |
| Roughness mapping | Vary microfacet roughness rather than painting bright highlights. | Distinguish brushed metal, polished controls and matte furniture. | Compare the same surface under multiple light angles; keep data maps linear. |
| Ambient occlusion | Approximate the reduction in indirect light near contacts and crevices. | Desk joints, railings and floor contacts. | Avoid excessive darkening or counting baked and dynamic AO twice. |
| Soft directional shadows | Model softer shadow boundaries from a finite apparent light source. | Make the room's objects feel grounded in daylight. | Check contact, shadow-map bias, flicker and range; shadow quality costs GPU time. |
| Subsurface scattering | Approximate light traveling beneath translucent surfaces. | Leaves, fabrics or skin where appropriate. | Material-specific; start with a cheap approximation rather than assuming custom transmission is needed. |

## Water, atmosphere and display

| Technique | Rendering principle | Possible World application | Trade-off / validation |
| --- | --- | --- | --- |
| Planar reflections | Render a reflected view for approximately flat reflective surfaces. | A calm ocean patch or suitable interior mirror. | Extra scene rendering can be expensive; moving waves are not planar. Compare with environment-map alternatives before implementing. |
| Water caustics | Concentrate refracted light into patterns on submerged surfaces. | Shallow-water or submerged foundation views, if gameplay later warrants them. | Not necessary for open-ocean views; prefer an inexpensive approximation if selected. |
| Fresnel edge lighting | Reflectance varies with the angle between view direction and surface normal. | Water, glass and polished edges. | Use physically grounded material reflectance first; a decorative rim effect is not equivalent to physical light transport. |
| Volumetric fog | Scatter/attenuate light with a participating medium. | Marine mist, distant visibility or sunlight through damp air. | Distinguish simple distance fog from costly volumetric scattering; protect contrast and readable silhouettes. |
| Emissive bloom | Spread bright image intensity to suggest glare; emissive material is not itself a scene light. | Monitor accents, status LEDs and future lamps. | Use subtle thresholds and exposure; do not obscure UI or rely on color/glare for accessibility. |
| ACES-style filmic tone mapping | Compress high dynamic range into displayable output while preserving perceived contrast. | Consistent interior/exterior lighting balance. | Evaluate exposure and color management across monitors and device tiers; do not apply tone mapping twice. |

## How to evaluate a technique when needed

- Start from a specific visual defect or gameplay readability objective. Do not
  enable all twelve at once; the best result may need only one or none.
- Keep Blender the editable source of truth and GLB the reproducible runtime
  artifact. For new PBR texture maps, preserve UVs, material assignments, color
  space, original or rights-cleared provenance, and export verification. Three.js
  runtime effects must not become an alternative source of gameplay state.
- Compare fixed-camera before/after captures under the same lighting and
  exposure; inspect both third-person and orthographic views when relevant.
  Record the exact commit, asset and settings and explain what changed.
- Profile frame time, memory and loading on representative desktop and mobile
  devices; prefer simpler/baked effects, adjustable quality and graceful
  fallbacks as needed. Establish measurable budgets with the actual project
  baseline before committing to numeric targets.
- Keep visual polish separate from physics, collisions, item placement,
  entity identity, quest progression and the shared DSPACE save model. Retain
  keyboard, touch and gamepad accessibility and reduced-motion behavior.
- Only advance a candidate into a scoped implementation after the maintainer
  chooses it and the intended performance and visual evidence are defined.

This document intentionally introduces no dependencies, rendering implementation,
new art, version milestone or requirement to complete the MVP.
