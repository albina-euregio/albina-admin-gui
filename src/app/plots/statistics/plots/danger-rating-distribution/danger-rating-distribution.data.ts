import { bulletinsInRegions, highestDangerLevel } from "../../core/bulletins";
import { DANGER_LEVELS } from "../../core/danger-rating";
import type { StatisticsData, StatisticsQuery } from "../../core/plot-definition";

/** Long-term reference distribution (%) used when the user does not enter one. */
export const DEFAULT_DANGER_RATING_REFERENCE = [19, 42, 37, 2.2, 0.1] as const;

export interface DangerRatingDistributionData {
  /** Number of bulletins per highest danger level 1–5. */
  counts: number[];
  /** Same as `counts`, in % of all bulletins. */
  percentages: number[];
  /** Reference distribution (%) for levels 1–5. */
  reference: number[];
  total: number;
}

export function computeDangerRatingDistribution(
  data: StatisticsData,
  query: StatisticsQuery,
): DangerRatingDistributionData {
  const counts = DANGER_LEVELS.map(() => 0);
  for (const bulletin of bulletinsInRegions(data.bulletins, query.regionCodes)) {
    const level = highestDangerLevel(bulletin);
    if (level) counts[level - 1]++;
  }
  const total = counts.reduce((a, b) => a + b, 0);
  const reference = query.dangerRatingReference.length ? query.dangerRatingReference : DEFAULT_DANGER_RATING_REFERENCE;
  return {
    counts,
    percentages: counts.map((count) => (total ? (count / total) * 100 : 0)),
    reference: DANGER_LEVELS.map((_, index) => reference[index] ?? 0),
    total,
  };
}
