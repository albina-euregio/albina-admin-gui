import { highestDangerLevel, microRegionSharePerDay } from "../../core/bulletins";
import { DANGER_LEVELS, type DangerLevel } from "../../core/danger-rating";
import type { StatisticsData, StatisticsQuery } from "../../core/plot-definition";

export interface DangerRatingMicroRegionsData {
  timestamps: number[];
  /** Share (%) of micro-regions per highest danger level and day. */
  shares: Record<DangerLevel, number[]>;
}

/** Shared by `danger-rating-micro-regions` (lines) and `danger-rating-micro-regions-bars` (stacked bars). */
export function computeDangerRatingMicroRegions(
  data: StatisticsData,
  query: StatisticsQuery,
): DangerRatingMicroRegionsData {
  return microRegionSharePerDay(data.bulletins, query.regionCodes, DANGER_LEVELS, (bulletin) => {
    const level = highestDangerLevel(bulletin);
    return level ? [level as DangerLevel] : [];
  });
}
