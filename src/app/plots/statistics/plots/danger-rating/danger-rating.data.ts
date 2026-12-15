import type { Bulletin } from "app/models/CAAMLv6";

import { bulletinDay, bulletinsForMicroRegion, highestDangerLevel } from "../../core/bulletins";
import type { StatisticsData, StatisticsQuery } from "../../core/plot-definition";
import type { DailySeries } from "../../core/time-series";

export interface DangerRatingData {
  /** One series per selected micro-region, or a single series (`microRegion: null`) for all bulletins. */
  series: { microRegion: string | null; daily: DailySeries }[];
}

/** Highest danger level per day over the given bulletins. */
export function highestDangerLevelPerDay(bulletins: readonly Bulletin[]): DailySeries {
  const perDay = new Map<number, number>();
  for (const bulletin of bulletins) {
    const day = bulletinDay(bulletin);
    const level = highestDangerLevel(bulletin);
    if (day === null || level === 0) continue;
    perDay.set(day, Math.max(perDay.get(day) ?? 0, level));
  }
  const timestamps = [...perDay.keys()].sort((a, b) => a - b);
  return { timestamps, values: timestamps.map((t) => perDay.get(t)!) };
}

export function computeDangerRating(data: StatisticsData, query: StatisticsQuery): DangerRatingData {
  if (query.microRegions.length === 0) {
    return { series: [{ microRegion: null, daily: highestDangerLevelPerDay(data.bulletins) }] };
  }
  return {
    series: query.microRegions.map((microRegion) => ({
      microRegion,
      daily: highestDangerLevelPerDay(bulletinsForMicroRegion(data.bulletins, microRegion)),
    })),
  };
}
