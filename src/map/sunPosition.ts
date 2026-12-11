/**
 * @summary Where the sun is in Boston's sky at a given moment: pure arithmetic, no libraries.
 * Syntax: angles in radians; `azimuth` is measured clockwise from north (east = π/2), `altitude`
 *   above the horizon (negative at night).
 * Logic: the standard low-precision solar position: days since J2000 -> the sun's mean anomaly
 *   and ecliptic longitude -> declination and right ascension -> hour angle at this longitude ->
 *   altitude and azimuth. Good to a fraction of a degree, which is plenty for shadows.
 * Connection: three/host.ts turns it into the shared light direction for the shadows, water and
 *   night layers. src/live/sun.ts stays the source for sunrise and sunset times.
 */
const rad = Math.PI / 180;
export function sunPosition(date: Date, latitude: number, longitude: number): { azimuth: number; altitude: number } {
  const days = date.getTime() / 86400000 - 10957.5; // days since 2000-01-01 12:00 UTC
  const meanAnomaly = rad * (357.5291 + 0.98560028 * days);
  const centre = rad * (1.9148 * Math.sin(meanAnomaly) + 0.02 * Math.sin(2 * meanAnomaly) + 0.0003 * Math.sin(3 * meanAnomaly));
  const eclipticLongitude = meanAnomaly + centre + rad * 102.9372 + Math.PI;
  const obliquity = rad * 23.4397;
  const declination = Math.asin(Math.sin(obliquity) * Math.sin(eclipticLongitude));
  const rightAscension = Math.atan2(Math.cos(obliquity) * Math.sin(eclipticLongitude), Math.cos(eclipticLongitude));
  const siderealTime = rad * (280.16 + 360.9856235 * days) + rad * longitude;
  const hourAngle = siderealTime - rightAscension;
  const phi = rad * latitude;
  const altitude = Math.asin(Math.sin(phi) * Math.sin(declination) + Math.cos(phi) * Math.cos(declination) * Math.cos(hourAngle));
  const southAzimuth = Math.atan2(Math.sin(hourAngle), Math.cos(hourAngle) * Math.sin(phi) - Math.tan(declination) * Math.cos(phi));
  return { azimuth: (southAzimuth + Math.PI) % (2 * Math.PI), altitude };
}
