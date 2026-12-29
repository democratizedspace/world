# Outage: Mobile Play look and door interaction usability regression

## Incident metadata

- **Date**: 2026-12-28 (UTC; reported on December 27 Pacific time)
- **Severity**: minor (owner-private prototype; mobile Play interaction)
- **Status**: Open; physical phone retest pending
- **Component**: World Play mobile/touch controls and contextual door interaction
- **Incident ID**: `2026-12-28-mobile-look-door-interaction`

## Impact and detection

A maintainer exercising the owner-private World v0.9.0 preview on a physical
iPhone reported difficulty using the dedicated look pad and could not reliably
open a door. The previously accepted physical gamepad journey was on v0.8.2;
it does not establish mobile usability or v0.9.0 controller acceptance.
No general outage, production DSPACE impact, hardware model, browser version
or frequency of failures was established. The maintainer requested retaining
the movement joystick, allowing look drag anywhere else in the viewport, and
an explicitly tappable contextual door action.

## Root cause and evidence

The exact published v0.9.0 source is [World PR #27's merged
commit](https://github.com/democratizedspace/world/commit/d4835e87623a6aed5fd162df910f645ea209e303).
In its [Play implementation](https://github.com/democratizedspace/world/blob/d4835e87623a6aed5fd162df910f645ea209e303/web/explore.js),
the viewport pointerdown handler accepts only mouse pointers and the dedicated
small `#look-pad` handles touch camera motion. The
[HTML and CSS](https://github.com/democratizedspace/world/blob/d4835e87623a6aed5fd162df910f645ea209e303/web/explore.html)
render the contextual prompt as an aria-hidden span with
`pointer-events:none`, labelled with the keyboard F control. Touch users must
instead reach the separate header button after aligning the gaze. These
structural limitations are directly visible in the source and explain the
reported ergonomic friction. They do not establish a lower-level iOS touch
event or hardware failure; no device event trace was captured. Prior emulated
touch tests exercised the small look pad and header button successfully,
which left the physical interaction ergonomics uncovered.

A subsequent provisional-fix Chromium diagnostic reproduced a separate
compatibility event failure: after dragging on the contextual prompt, a fresh
tap emitted a valid touch pointerdown and pointerup on the same prompt and
physical door, followed by lost capture/leave and touchend, but **no click**.
Relying on a synthetic compatibility click therefore lost a deliberate tap.
The diagnostic turned the viewport by 1.1856 radians and returned exactly to
the original aim; the failure was not missing gaze targeting. A later corrected
run passed the no-click recovery but exposed an additional focus handoff
regression: the garage door was fully open and the ocean revealed, yet the
player pose remained unchanged across a 25-second keyboard traversal wait,
and the failure screenshot showed the prompt focus ring. This indicates
compatibility focus can supersede the earlier viewport focus handoff; the
follow-up suppresses touch default focus and restores viewport focus only
if a suppressed touch click leaves the prompt focused. This is observed
in Chromium, not an assertion about the original physical iPhone event trace.

## Resolution candidate and verification

Keep the existing movement joystick, size, normalization and movement
controller. On compact/touch displays, enable first-person camera drag over
the bare viewport and hide the redundant look pad. Exclude the joystick,
buttons and UI from look capture; independently track two touch contacts and
release/cancel capture correctly. Make the context-sensitive door prompt an
accessible, direct tap target invoking the exact same door operation as the
header control. Reject drag/cancel/changed-target gestures. A valid touch pointerup invokes
the action directly, with duplicate compatibility-click suppression; preserve
native accessible keyboard and mouse activation. Keep F and gamepad behavior intact, and do not change physical door, collision, ocean
reveal or quest mechanics.

The fix is a separately scoped follow-up after the God View locomotion
increment. Qualify real Chromium portrait touch drag, simultaneous move/look,
independent pointer cancellation, actual prompt tap and drag rejection,
physical doorway traversal, desktop/native keyboard and virtual gamepad
regressions. Browser emulation demonstrates the code path only. Keep this
incident open until the corrected owner-private build is published and the
maintainer verifies the original interaction on the physical phone.

Exact merged-base v0.10.1 local qualification passed 106/106 Node tests,
the unchanged V8 baseline, 5/5 focused real Chromium door/touch tests and
53/53 full Chromium tests. All actual depth gates report zero exposed
conflicts, and the original technical triangle limits remain enforced.
The previously failing physical doorway traversal and viewport-focus
regression now pass with unchanged swept collider and reveal behavior.
Owner merge, private publication and actual physical phone retest remain
pending; the incident status stays Open.
