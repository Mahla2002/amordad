import outline from "@/data/iran-outline.json";
import { zones } from "./data";
import type { MonthlyClimate, ZoneId } from "./types";

/**
 * Köppen-Geiger class from monthly normals, following the definitions in Beck et al. (2018, 2023):
 * B threshold uses the 70% summer/winter precipitation rule, C/D boundary at 0 °C.
 * Northern hemisphere: summer is April–September.
 */
export function koppen(climate: MonthlyClimate[]): string {
  const t = climate.map((m) => (m.meanMaxTempC + m.meanMinTempC) / 2);
  const p = climate.map((m) => m.precipitationMm);
  const mat = t.reduce((s, x) => s + x, 0) / 12;
  const map = p.reduce((s, x) => s + x, 0);
  const tHot = Math.max(...t);
  const tCold = Math.min(...t);
  const summer = [3, 4, 5, 6, 7, 8];
  const winter = [9, 10, 11, 0, 1, 2];
  const pSummer = summer.reduce((s, i) => s + p[i], 0);
  const pWinter = winter.reduce((s, i) => s + p[i], 0);
  const pth = pWinter >= 0.7 * map ? 2 * mat : pSummer >= 0.7 * map ? 2 * mat + 28 : 2 * mat + 14;

  if (map < 10 * pth) {
    return (map < 5 * pth ? "BW" : "BS") + (mat >= 18 ? "h" : "k");
  }
  if (tCold >= 18) {
    const pDry = Math.min(...p);
    if (pDry >= 60) return "Af";
    return pDry >= 100 - map / 25 ? "Am" : "Aw";
  }
  const main = tHot <= 10 ? "E" : tCold > 0 ? "C" : "D";
  if (main === "E") return tHot > 0 ? "ET" : "EF";

  const pSdry = Math.min(...summer.map((i) => p[i]));
  const pWdry = Math.min(...winter.map((i) => p[i]));
  const pSwet = Math.max(...summer.map((i) => p[i]));
  const pWwet = Math.max(...winter.map((i) => p[i]));
  const second = pSdry < 40 && pSdry < pWwet / 3 ? "s" : pWdry < pSwet / 10 ? "w" : "f";
  const warmMonths = t.filter((x) => x >= 10).length;
  const third = tHot >= 22 ? "a" : warmMonths >= 4 ? "b" : main === "D" && tCold < -38 ? "d" : "c";
  return main + second + third;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const r = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

/** Assigns the climate zone of the nearest reference place. Zone edges in nature are gradual, so this is a guide. */
export function nearestZone(lat: number, lon: number): { zone: ZoneId; distanceKm: number } {
  let best = { zone: zones[0].id, distanceKm: Infinity };
  for (const z of zones) {
    for (const c of z.cities) {
      const d = haversineKm(lat, lon, c.lat, c.lon);
      if (d < best.distanceKm) best = { zone: z.id, distanceKm: d };
    }
  }
  return best;
}

function inRing(lon: number, lat: number, ring: number[][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function isInIran(lat: number, lon: number): boolean {
  return (outline.geometry.coordinates as number[][][][]).some((poly) => inRing(lon, lat, poly[0]));
}
