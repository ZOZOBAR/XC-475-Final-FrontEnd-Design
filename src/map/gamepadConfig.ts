import type { ActionName } from "./actions";

/**
 * @summary The game controller mapping, in one object (brief 18 §2). Change a number here to
 *   remap a button; nothing else needs to change.
 * Syntax: button and axis numbers are the browser Gamepad API's "standard mapping", which every
 *   common controller reports the same way over USB-C or Bluetooth: axes 0 and 1 are the left
 *   stick (x, y), 2 and 3 the right stick; buttons 6 and 7 are the left and right triggers (their
 *   `value` is how far they are pressed, 0 to 1). `press` maps a button number to an action name
 *   from actions.ts and, where needed, a detail (+1 / -1).
 * Logic (Ved's mapping): left stick turns and looks around; right trigger walks forward and
 *   left trigger walks back, with pressure as speed. The rest: right stick steps sideways and
 *   zooms; the face buttons open and close a building, start a walk and the tour; the shoulder
 *   buttons step through "Colour by"; the D-pad changes the hour and the weather preview.
 *   `deadZone` ignores a resting stick so nothing ever drifts; `curve` makes small pushes gentle.
 *   Labels are plain words (no console maker's symbols or logos), so they suit any controller.
 * Connection: read by gamepad.ts (polling) and GamepadUi.tsx (the notice and the help overlay).
 */
export type PadAction = { action: ActionName; detail?: number; label: string };
export const gamepadConfig = {
  deadZone: 0.16,
  curve: 1.7,
  triggerDeadZone: 0.04,
  /** Stick axes: which input each one drives, and its direction. */
  axes: {
    turn: { axis: 0, sign: 1, label: "Left stick, left and right" },
    tilt: { axis: 1, sign: 1, label: "Left stick, up and down" },
    strafe: { axis: 2, sign: 1, label: "Right stick, left and right" },
    zoom: { axis: 3, sign: -1, label: "Right stick, up and down" },
  },
  triggers: { forward: 7, back: 6 },
  /** Held buttons. */
  fast: 10,
  /** Pressed buttons. */
  press: {
    0: { action: "open", label: "Bottom button" },
    1: { action: "close", label: "Right button" },
    2: { action: "walkToggle", label: "Left button" },
    3: { action: "tour", label: "Top button" },
    4: { action: "colour", detail: -1, label: "L1" },
    5: { action: "colour", detail: 1, label: "R1" },
    8: { action: "walkMode", label: "Create / Share button" },
    9: { action: "help", label: "Options button" },
    11: { action: "resetView", label: "Right stick press" },
    12: { action: "time", detail: 1, label: "D-pad up" },
    13: { action: "time", detail: -1, label: "D-pad down" },
    14: { action: "weather", detail: -1, label: "D-pad left" },
    15: { action: "weather", detail: 1, label: "D-pad right" },
  } as Record<number, PadAction>,
  /** A short rumble when a building opens, where the browser supports it. */
  haptics: true,
  /** The lines of the help overlay, in reading order. */
  help: [
    ["R2 (right trigger)", "Move forward; press harder to go faster"],
    ["L2 (left trigger)", "Move back"],
    ["Left stick", "Turn and look around; up and down tilts the view"],
    ["Right stick", "Step sideways; up and down zooms"],
    ["Left stick press (hold)", "Go faster"],
    ["Bottom button", "Open the building ahead or at the centre"],
    ["Right button", "Close the card, or leave the walk"],
    ["Left button", "Start or leave “Walk freely”"],
    ["Create / Share button", "While walking: stay on the street, or walk freely"],
    ["Top button", "Start or stop the tour"],
    ["L1 and R1", "Step through “Colour by”"],
    ["D-pad up and down", "Time of day"],
    ["D-pad left and right", "Weather preview"],
    ["Right stick press", "Back to the area’s opening view"],
    ["Options button", "Show or hide this list"],
  ] as [string, string][],
};
export type GamepadConfig = typeof gamepadConfig;
