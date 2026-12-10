import type { NextLayer } from "../types";
import { focusGlowLayer } from "./focusGlow";
import { probeLayer } from "./probe";

/**
 * @summary The list of three.js layers the host may attach, in draw order.
 * Syntax: an array of `NextLayer` objects. Logic: adding a layer = one new file and one line
 *   here, plus its on/off entry in nextConfig.ts. Connection: three/host.ts loops over it.
 */
export const allLayers: NextLayer[] = [probeLayer, focusGlowLayer];
