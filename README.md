# DSPACE World

The immersive 3D world of [DSPACE](https://democratized.space/), built with [Blender](https://www.blender.org/) and [Three.js](https://threejs.org/).

DSPACE is a game about building sustainable environments, starting with everyday life on Earth and eventually progressing toward habitats in orbit, on the Moon, and on Mars. World brings that progression into an explorable, interactive 3D simulation.

## Vision

World will turn DSPACE's existing items, processes, and quests into tangible objects and interactions within a shared virtual environment. Rather than replacing the existing interface, it will provide an additional way to play the same game.

Our first milestone is an immersive base-building MVP for DSPACE v3.3.0, tentatively accessible at `/play`.

## Architecture

- **Blender** is the source of truth for 3D art: editable scenes, models, materials, rigs, and animations.
- **glTF/GLB** provides the interchange format between Blender and the browser.
- **Three.js** assembles and renders the world, manages lighting and cameras, handles input, and connects scene interactions to game actions.
- **DSPACE** remains the source of truth for item, process, and quest definitions, resource quantities, player progress, and simulation state.

World will be developed independently and consumed as a versioned dependency by [democratizedspace/dspace](https://github.com/democratizedspace/dspace). A typed integration layer will associate scene objects with existing entity IDs and translate interactions into the same operations used by the text-based game. Game rules and persistent player state must not be duplicated in World.

## MVP goals

- An explorable, modular terrestrial base with realistic materials and lighting.
- Top-down orthographic, first-person, and third-person camera modes.
- Mouse and keyboard, touch, and gamepad controls.
- Placeable, interactive 3D representations of existing DSPACE items.
- Animated machines and processes that reflect actual simulation state.
- Compatible inventory, process execution, and quest progression across both interfaces.

## Asset workflow

1. Model and animate assets in Blender.
2. Associate each asset with a stable DSPACE entity ID where applicable.
3. Export optimized GLB assets through a reproducible pipeline.
4. Assemble the scene in Three.js and verify its appearance, interaction, and performance.
5. Publish compatible, versioned assets and rendering code for consumption by DSPACE.

Editable Blender sources should be retained alongside their export settings. Large binary assets will have an explicit storage strategy, and exported assets should be reproducible from source.

## Status

Early development. The initial focus is establishing the asset pipeline, scene architecture, and DSPACE integration contract before expanding the world.
