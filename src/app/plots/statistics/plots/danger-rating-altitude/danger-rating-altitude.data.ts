import { bulletinDay, bulletinsForMicroRegion } from "../../core/bulletins";
import { dangerLevel } from "../../core/danger-rating";
import type { StatisticsData, StatisticsQuery } from "../../core/plot-definition";
import { DAY_MS } from "../../core/time-series";

/** Elevation assumed for `treeline` bounds. */
export const TREELINE_ELEVATION = 1800;
export const DEFAULT_LOWER_ELEVATION = 0;
export const DEFAULT_UPPER_ELEVATION = 3500;

export interface DangerRatingBand {
  /** Start and end of the time span the rating applies to (ms). AM/PM ratings cover half a day. */
  start: number;
  end: number;
  lower: number;
  upper: number;
  /** 1–5, 0 if unknown. */
  level: number;
}

export interface DangerRatingAltitudeData {
  microRegion: string | null;
  bands: DangerRatingBand[];
  maxElevation: number;
}

function parseElevation(bound: string | undefined, fallback: number): number {
  if (!bound) return fallback;
  if (bound === "treeline") return TREELINE_ELEVATION;
  const parsed = Number(bound);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function computeDangerRatingAltitude(data: StatisticsData, query: StatisticsQuery): DangerRatingAltitudeData {
  const microRegion = query.microRegions[0] ?? null;
  if (!microRegion) return { microRegion, bands: [], maxElevation: DEFAULT_UPPER_ELEVATION };

  const bands: DangerRatingBand[] = [];
  const seenDays = new Set<number>();
  for (const bulletin of bulletinsForMicroRegion(data.bulletins, microRegion)) {
    const day = bulletinDay(bulletin);
    if (day === null || seenDays.has(day)) continue;
    seenDays.add(day);

    const ratings = bulletin.dangerRatings ?? [];
    if (ratings.length === 0) {
      bands.push({
        start: day,
        end: day + DAY_MS,
        lower: DEFAULT_LOWER_ELEVATION,
        upper: DEFAULT_UPPER_ELEVATION,
        level: 0,
      });
      continue;
    }
    for (const rating of ratings) {
      const period = rating.validTimePeriod;
      bands.push({
        start: period === "later" ? day + DAY_MS / 2 : day,
        end: period === "earlier" ? day + DAY_MS / 2 : day + DAY_MS,
        lower: parseElevation(rating.elevation?.lowerBound, DEFAULT_LOWER_ELEVATION),
        upper: parseElevation(rating.elevation?.upperBound, DEFAULT_UPPER_ELEVATION),
        level: dangerLevel(rating.mainValue),
      });
    }
  }
  bands.sort((a, b) => a.start - b.start || a.lower - b.lower);
  const maxElevation = Math.max(DEFAULT_UPPER_ELEVATION, ...bands.map((band) => band.upper));
  return { microRegion, bands, maxElevation };
}
