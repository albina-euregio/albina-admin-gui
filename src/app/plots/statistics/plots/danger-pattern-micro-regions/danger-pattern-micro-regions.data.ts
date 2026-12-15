import type { Bulletin } from "app/models/CAAMLv6";

import { microRegionSharePerDay } from "../../core/bulletins";
import type { StatisticsData, StatisticsQuery } from "../../core/plot-definition";

export const DANGER_PATTERNS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export type DangerPattern = (typeof DANGER_PATTERNS)[number];

export interface DangerPatternMicroRegionsData {
  timestamps: number[];
  /** Share (%) of the micro-regions with danger patterns per danger pattern (DP1–DP10) and day. */
  shares: Record<DangerPattern, number[]>;
}

/** Danger patterns (`DP1`…`DP10`) are stored in the Tyrolean custom data of the bulletin. */
export function dangerPatterns(bulletin: Bulletin): DangerPattern[] {
  const patterns: unknown = bulletin.customData?.["LWD_Tyrol"]?.["dangerPatterns"];
  if (!Array.isArray(patterns)) return [];
  return patterns
    .map((pattern) => Number.parseInt(String(pattern).replace(/^DP/i, ""), 10))
    .filter((pattern): pattern is DangerPattern => (DANGER_PATTERNS as readonly number[]).includes(pattern));
}

export function computeDangerPatternMicroRegions(
  data: StatisticsData,
  query: StatisticsQuery,
): DangerPatternMicroRegionsData {
  // only some regions assign danger patterns: the others must not dilute the shares
  return microRegionSharePerDay(data.bulletins, query.regionCodes, DANGER_PATTERNS, dangerPatterns);
}
