import type { IrrigationMethod, MonthlyClimate, Species, WaterSource, WaterSourceType } from "./types";

export const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** Share of roof or paved runoff that reaches a tank after first-flush losses. */
export const RUNOFF_COEFFICIENT = 0.8;
/** Share of applied water that reaches the roots, by method (FAO and common design values). */
export const METHOD_EFFICIENCY: Partial<Record<IrrigationMethod, number>> = {
  subsurface_drip: 0.92,
  drip: 0.9,
  deep_pipe: 0.88,
  micro_catchment: 0.8,
  basin: 0.65,
  furrow: 0.55,
};

export const SOURCE_TYPES: WaterSourceType[] = ["well", "municipal", "network", "seasonal", "rainwater", "other"];
export const ALL_MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

export function defaultSource(type: WaterSourceType, id = `w${Date.now().toString(36)}`): WaterSource {
  switch (type) {
    case "well":
      return { id, type, flowLps: 2, hoursPerWeek: 6, months: ALL_MONTHS };
    case "municipal":
      return { id, type, m3PerMonth: 15, months: ALL_MONTHS };
    case "network":
      return { id, type, flowLps: 15, hoursPerTurn: 2, daysBetweenTurns: 12, months: [3, 4, 5, 6, 7, 8, 9, 10] };
    case "seasonal":
      return { id, type, m3PerMonth: 40, months: [2, 3, 4, 5] };
    case "rainwater":
      return { id, type, catchmentM2: 100, tankM3: 5, months: ALL_MONTHS };
    default:
      return { id, type, m3PerMonth: 10, months: ALL_MONTHS };
  }
}

/** Water each source delivers per month (m³), before any tank storage. Rainwater is counted as it falls. */
export function monthlySupply(sources: WaterSource[], climate: MonthlyClimate[]): number[] {
  const out = Array(12).fill(0) as number[];
  for (const s of sources) {
    for (let i = 0; i < 12; i++) {
      if (!s.months.includes(i + 1)) continue;
      const days = DAYS_IN_MONTH[i];
      let v = 0;
      switch (s.type) {
        case "well":
          v = (s.flowLps ?? 0) * 3.6 * (s.hoursPerWeek ?? 0) * (days / 7);
          break;
        case "network":
          v = (s.flowLps ?? 0) * 3.6 * (s.hoursPerTurn ?? 0) * (days / Math.max(1, s.daysBetweenTurns ?? 1));
          break;
        case "rainwater":
          v = ((s.catchmentM2 ?? 0) * (climate[i]?.precipitationMm ?? 0) * RUNOFF_COEFFICIENT) / 1000;
          break;
        default:
          v = s.m3PerMonth ?? 0;
      }
      out[i] += Math.max(0, v);
    }
  }
  return out.map((v) => Math.round(v * 10) / 10);
}

export const tankCapacity = (sources: WaterSource[]) =>
  sources.filter((s) => s.type === "rainwater").reduce((t, s) => t + (s.tankM3 ?? 0), 0);

export interface BalanceMonth {
  month: number;
  demandM3: number;
  supplyM3: number;
  /** Water drawn from storage (rain tanks) this month. */
  fromTankM3: number;
  deficitM3: number;
}

/**
 * Monthly balance between gross irrigation demand and supply. Rainwater beyond each month's demand is stored up to
 * the tank size and used in later months (two passes so the store carries over the new year).
 */
export function waterBalance(demand: number[], sources: WaterSource[], climate: MonthlyClimate[]): BalanceMonth[] {
  const supply = monthlySupply(sources, climate);
  const tank = tankCapacity(sources);
  const rain = monthlySupply(
    sources.filter((s) => s.type === "rainwater"),
    climate,
  );
  let store = 0;
  let out: BalanceMonth[] = [];
  for (let pass = 0; pass < 2; pass++) {
    out = [];
    for (let i = 0; i < 12; i++) {
      const d = demand[i] ?? 0;
      const s = supply[i];
      let fromTank = 0;
      let deficit = 0;
      if (s >= d) {
        // Only rainwater can be stored; pumped or piped water is not wasted into a tank in this model.
        store = Math.min(tank, store + Math.min(rain[i], s - d));
      } else {
        fromTank = Math.min(store, d - s);
        store -= fromTank;
        deficit = d - s - fromTank;
      }
      out.push({ month: i + 1, demandM3: round1(d), supplyM3: s, fromTankM3: round1(fromTank), deficitM3: round1(deficit) });
    }
  }
  return out;
}

const round1 = (x: number) => Math.round(x * 10) / 10;

/** Best water-efficient method a species supports, used for its gross demand. */
export function bestMethod(s: Species): IrrigationMethod {
  const order: IrrigationMethod[] = ["drip", "subsurface_drip", "deep_pipe", "micro_catchment", "basin", "furrow"];
  return order.find((m) => s.irrigation.includes(m)) ?? (s.irrigation.includes("rainfed") ? "rainfed" : "drip");
}

export const efficiencyOf = (s: Species) => METHOD_EFFICIENCY[bestMethod(s)] ?? 0.9;

export interface EmitterDesign {
  speciesId: string;
  method: IrrigationMethod;
  /** Drippers per plant (or metres of drip tape per m² of bed for crops). */
  emitters: number;
  emitterLph: number;
  /** Minutes per watering session in the peak month for a mature plant. */
  minutesPeak: number;
  litresPerSessionPeak: number;
}

/**
 * Drip layout per plant: about one 4 L/h dripper per 4 m² of mature crown (2 to 12 for trees, 1 to 3 for shrubs),
 * and drip tape with 2 L/h emitters every 30 cm for beds.
 */
export function emitterDesign(s: Species, peakLitresPerMonth: number, intervalDays: number | null): EmitterDesign {
  const method = bestMethod(s);
  const crown = Math.PI * (s.canopyDiameterM / 2) ** 2;
  const sessions = intervalDays ? 30 / intervalDays : 4;
  const perSession = peakLitresPerMonth / Math.max(1, sessions);
  if (s.form === "crop" || s.form === "groundcover") {
    const emitters = 1;
    const lph = 2;
    return { speciesId: s.id, method, emitters, emitterLph: lph, minutesPeak: Math.round((perSession / (emitters * lph)) * 60), litresPerSessionPeak: Math.round(perSession) };
  }
  const emitters = s.form === "tree" ? clamp(Math.round(crown / 4), 2, 12) : clamp(Math.round(crown / 3), 1, 3);
  const lph = s.form === "tree" && crown > 40 ? 8 : 4;
  return {
    speciesId: s.id,
    method,
    emitters,
    emitterLph: lph,
    minutesPeak: Math.round((perSession / (emitters * lph)) * 60),
    litresPerSessionPeak: Math.round(perSession),
  };
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** Hours per week a well or canal must run in a month to deliver a volume. */
export function pumpHoursPerWeek(volumeM3: number, flowLps: number, month: number): number {
  if (flowLps <= 0) return Infinity;
  return volumeM3 / (flowLps * 3.6) / (DAYS_IN_MONTH[month - 1] / 7);
}

/** Smallest tank that covers peak demand between two network turns. */
export function turnTankM3(peakDemandM3: number, daysBetweenTurns: number, month: number): number {
  return (peakDemandM3 / DAYS_IN_MONTH[month - 1]) * daysBetweenTurns;
}
