import type { Metric } from "@/lib/city";

/**
 * Colour ramps for the My City layers. Priority, pollution and cover are single-hue sequential ramps (light = low,
 * dark = high). Heat is diverging around the city average: teal for cooler, a neutral grey at zero, red for hotter.
 */
export const RAMPS: Record<Metric, string[]> = {
  priority: ["#f6ece2", "#eec3a4", "#dd8a5f", "#c1653f", "#8a3a1c"],
  pollution: ["#f1eef5", "#d0c5de", "#a593c0", "#76619b", "#4a3470"],
  cover: ["#f3f1e3", "#cfe0bf", "#93bd8a", "#4f8a5b", "#1e4a2f"],
  heat: ["#2f6f86", "#8db7c4", "#e6e2da", "#e79a72", "#b3361f"],
};

/** Value–colour stops for a layer, spread over the data range (heat is centred on 0). */
export function rampStops(
  metric: Metric,
  min: number,
  max: number,
): [number, string][] {
  const ramp = RAMPS[metric];
  if (metric === "heat") {
    const lo = Math.min(min, -0.1);
    const hi = Math.max(max, 0.1);
    return [
      [lo, ramp[0]],
      [lo / 2, ramp[1]],
      [0, ramp[2]],
      [hi / 2, ramp[3]],
      [hi, ramp[4]],
    ];
  }
  const a = min;
  const b = max > min ? max : min + 1;
  return ramp.map((c, i) => [a + ((b - a) * i) / (ramp.length - 1), c]);
}

export function colorFor(
  metric: Metric,
  value: number,
  min: number,
  max: number,
) {
  const stops = rampStops(metric, min, max);
  let best = stops[0][1];
  for (const [v, c] of stops) if (value >= v) best = c;
  return best;
}

/** Colour range for a layer: the 5th to 95th percentile, so a few extreme squares do not wash out the rest. */
export function layerRange(values: number[]): [number, number] {
  const v = [...values].sort((a, b) => a - b);
  if (!v.length) return [0, 1];
  const q = (p: number) => v[Math.min(v.length - 1, Math.max(0, Math.round(p * (v.length - 1))))];
  return [q(0.05), q(0.95)];
}
