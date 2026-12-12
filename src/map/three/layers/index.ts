import type { NextLayer } from "../types";
import { birdsLayer } from "./birds";
import { bikesLayer } from "./bikes";
import { buildingsLayer } from "./buildings";
import { cityBuildingsLayer, farAreasLayer } from "./cityBuildings";
import { busesLayer } from "./buses";
import { focusGlowLayer } from "./focusGlow";
import { modelsLayer } from "./models";
import { nightLayer } from "./night";
import { planesLayer } from "./planes";
import { probeLayer } from "./probe";
import { shadowsLayer } from "./shadows";
import { skyLayer } from "./sky";
import { trainsLayer } from "./trains";
import { waterLayer } from "./water";
import { weatherLayer } from "./weather";

/**
 * @summary Every three.js layer of the map, in draw order (ground first, lights last).
 * Syntax: a plain array of objects that all implement `NextLayer`.
 * Logic: to add a layer, write one file here, add it to this list and add its switch to
 *   `layers` in src/map/nextConfig.ts. Transparent layers come after solid ones.
 *   Brief 21: buildingsLayer draws one area, cityBuildingsLayer the whole city (each says so in
 *   enabledFor); farAreasLayer draws nothing and exists so the watchdog can drop the far areas first.
 * Connection: three/host.ts attaches the ones whose switch is on.
 */
export const allLayers: NextLayer[] = [waterLayer, skyLayer, shadowsLayer, buildingsLayer, cityBuildingsLayer, modelsLayer, trainsLayer, busesLayer, bikesLayer, planesLayer, birdsLayer, probeLayer, nightLayer, focusGlowLayer, weatherLayer, farAreasLayer];
