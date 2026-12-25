# Editable Blender assets

Store original module or asset-family `.blend` files here. Git LFS tracks all `.blend`
files through the root `.gitattributes`. Use a separate working branch, hydrate the
source before editing, and preserve source provenance and named pivots. The first
pipeline fixture is generated locally under `.build/` and is not a committed art asset.
Do not commit an LFS pointer until the actual LFS object has been uploaded and verified
by a clean authenticated clone.
