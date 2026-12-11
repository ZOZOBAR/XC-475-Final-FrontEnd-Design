import type { WalkInput } from "./walk/engine";
import type { GamepadConfig, PadAction } from "./gamepadConfig";

/**
 * @summary Reads a game controller through the browser's Gamepad API and turns it into the same
 *   analogue input the keyboard gives the walk engine, plus a list of button presses.
 * Syntax: `navigator.getGamepads()` returns a snapshot of every controller (it must be asked
 *   again each frame; the objects do not update by themselves). `pad` is a small module-level
 *   record of the latest reading; `pollPad` refreshes it and returns the actions whose buttons
 *   went DOWN since the previous poll; `padSource` adds the sticks and triggers to a WalkInput.
 * Logic: the first connected controller with the standard mapping is used (any maker). Sticks
 *   pass through a round dead zone and a response curve: under `deadZone` reads as zero (a
 *   resting stick never drifts), and the rest is stretched back to 0..1 and raised to `curve`
 *   so small pushes are gentle. Triggers give forward minus back by pressure. Nothing here
 *   touches the map: with no controller the module does nothing and costs nothing.
 * Connection: GamepadUi.tsx polls once a frame while a controller is connected and sends the
 *   presses to actions.ts; walk/engine.ts reads `padSource` as one of its input sources.
 */
export const pad = {
  connected: false,
  name: "",
  /** True once any button or stick has been used: the fly engine waits for that. */
  used: false,
  input: { forward: 0, strafe: 0, turn: 0, tilt: 0, zoom: 0, fast: 0 } as WalkInput,
};
let wasDown: boolean[] = [];

/** Syntax: (x, y) in -1..1. Logic: the round dead zone and curve described above, per stick. */
function shape(x: number, y: number, config: GamepadConfig): [number, number] {
  const mag = Math.hypot(x, y);
  if (mag < config.deadZone) return [0, 0];
  const out = Math.min(1, (mag - config.deadZone) / (1 - config.deadZone)) ** config.curve;
  return [(x / mag) * out, (y / mag) * out];
}

function firstPad(): Gamepad | null {
  if (typeof navigator === "undefined" || !navigator.getGamepads) return null;
  for (const g of navigator.getGamepads()) if (g && g.connected && g.buttons.length >= 16 && g.axes.length >= 4) return g;
  return null;
}

export function pollPad(config: GamepadConfig): PadAction[] {
  const g = firstPad();
  const i = pad.input;
  if (!g) {
    pad.connected = false;
    i.forward = i.strafe = i.turn = i.tilt = i.zoom = i.fast = 0;
    wasDown = [];
    return [];
  }
  pad.connected = true;
  pad.name = g.id;
  const [lx, ly] = shape(g.axes[0] ?? 0, g.axes[1] ?? 0, config);
  const [rx, ry] = shape(g.axes[2] ?? 0, g.axes[3] ?? 0, config);
  const axis = [lx, ly, rx, ry];
  i.turn = axis[config.axes.turn.axis] * config.axes.turn.sign;
  i.tilt = axis[config.axes.tilt.axis] * config.axes.tilt.sign;
  i.strafe = axis[config.axes.strafe.axis] * config.axes.strafe.sign;
  i.zoom = axis[config.axes.zoom.axis] * config.axes.zoom.sign;
  const trigger = (n: number) => {
    const v = g.buttons[n]?.value ?? 0;
    return v < config.triggerDeadZone ? 0 : v;
  };
  i.forward = trigger(config.triggers.forward) - trigger(config.triggers.back);
  i.fast = g.buttons[config.fast]?.pressed ? 1 : 0;
  const pressed: PadAction[] = [];
  g.buttons.forEach((b, n) => {
    if (b.pressed && !wasDown[n] && config.press[n]) pressed.push(config.press[n]);
    wasDown[n] = b.pressed;
  });
  if (!pad.used && (pressed.length || i.forward || i.turn || i.tilt || i.strafe || i.zoom)) pad.used = true;
  return pressed;
}

/** Syntax: an engine input source. Logic: adds the controller's part; zero when none is connected. */
export function padSource(into: WalkInput) {
  const i = pad.input;
  into.forward += i.forward;
  into.strafe += i.strafe;
  into.turn += i.turn;
  into.tilt += i.tilt;
  into.zoom += i.zoom;
  into.fast += i.fast;
}

/** Syntax: the Gamepad API's rumble, where it exists. Logic: a short, weak pulse; any failure is ignored. */
export function rumble(ms = 70, strength = 0.35) {
  const g = firstPad() as (Gamepad & { vibrationActuator?: { playEffect?: (type: string, params: object) => Promise<unknown> } }) | null;
  try {
    void g?.vibrationActuator?.playEffect?.("dual-rumble", { duration: ms, strongMagnitude: strength, weakMagnitude: strength })?.catch(() => {});
  } catch {
    /* no haptics on this browser or controller */
  }
}

/** Syntax: true when a usable controller is connected now. Connection: GamepadUi.tsx's first render. */
export const padPresent = () => Boolean(firstPad());
