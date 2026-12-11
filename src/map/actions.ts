/**
 * @summary A tiny message bus for the map upgrade: one part asks for something by name, another
 *   part that knows how answers. No React, no MapLibre.
 * Syntax: `onAction(name, handler)` registers a handler and returns the function that removes it;
 *   `act(name, detail)` calls every handler for that name and returns true when one of them
 *   returned true ("handled"). `Map<string, Set<...>>` holds the handlers.
 * Logic: the game controller, the keyboard and CityMap's own buttons all need to reach features
 *   that live in separate components (step "Colour by", start the tour, start a street walk,
 *   change the hour). Passing callbacks through every component would tie them together; a name
 *   and a payload does not. Nothing happens when no handler is registered, so a feature that is
 *   switched off simply does not answer.
 * Connection: CityMap.tsx calls act("streetWalk", ...) from "Walk this street"; Gamepad.tsx calls
 *   act() for every controller button; Walk.tsx, ColourBy.tsx, Tour.tsx, TimeWeather.tsx and
 *   MapNext.tsx register handlers.
 */
export type ActionName =
  | "streetWalk" // detail: StreetWalkRequest
  | "walkToggle" // start or leave "Walk freely"
  | "walkMode" // switch between street and free while walking
  | "open" // open the building ahead or at the centre
  | "close" // close the open card, or leave the walk
  | "colour" // detail: +1 | -1, step through "Colour by"
  | "time" // detail: +1 | -1, step through the hours
  | "weather" // detail: +1 | -1, step through the weather previews
  | "tour" // start or stop the tour
  | "help" // show or hide the controller help
  | "resetView" // camera back to the area's opening view
  | "zoom"; // detail: +1 | -1, CityMap's + and - buttons; a walk answers it with its own smooth zoom (brief 21)

/** What CityMap hands over when the visitor presses "Walk this street". */
export type StreetWalkRequest = {
  point: [number, number];
  /** "What lies that way" lines for a point and a compass heading, from data CityMap already has. */
  facts?: (point: [number, number], heading: number) => string[];
};

/**
 * Syntax: `WALK_MOVE` is passed as MapLibre's "event data": `map.jumpTo(camera, WALK_MOVE)` copies
 *   its fields onto the move events it fires. `isWalkMove(e)` tests an event for the mark.
 * Logic: `jumpTo` fires "moveend" on every call. The walk engine calls it every frame, and the
 *   map's "the camera stopped" work (marker layout, pin clustering, a React re-render of the
 *   whole map component) then ran sixty times a second: that was the stutter in both walks.
 *   Marked moves let those listeners skip the frames in between; when the walker stops the
 *   engine fires one plain "moveend", so everything settles exactly as after any other move.
 * Connection: walk/engine.ts marks its moves; CityMap.tsx, MapNext.tsx and focus.ts check them.
 */
export const WALK_MOVE = { nxWalk: true };
export const isWalkMove = (e: unknown): boolean => typeof e === "object" && e !== null && (e as { nxWalk?: boolean }).nxWalk === true;

type Handler = (detail: unknown) => boolean | void;
const handlers = new Map<string, Set<Handler>>();

export function onAction(name: ActionName, handler: Handler): () => void {
  let set = handlers.get(name);
  if (!set) handlers.set(name, (set = new Set()));
  set.add(handler);
  return () => {
    set.delete(handler);
  };
}

export function act(name: ActionName, detail?: unknown): boolean {
  let handled = false;
  for (const handler of [...(handlers.get(name) ?? [])]) if (handler(detail) === true) handled = true;
  return handled;
}
